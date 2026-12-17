// Run after build.py. TEST_URL checks a release against the same local snapshot.
// Set CHROME to a browser path, or use the Playwright Chromium installation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createHash } = require("node:crypto");
const { chromium } = require("playwright");

const site = path.join(__dirname, "site");
const saved = fs.readFileSync(path.join(site, "polar.js"), "utf8");
const data = JSON.parse(
  saved
    .trim()
    .replace(/^window\.POLAR\s*=\s*/, "")
    .replace(/;$/, ""),
);
const url =
  process.env.TEST_URL || pathToFileURL(path.join(site, "index.html")).href;
const offline = url.startsWith("file:");
const output = path.join(
  __dirname,
  "work",
  "qa",
  offline ? "offline" : "release",
);
fs.mkdirSync(output, { recursive: true });
const errors = [];
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const option = (id, n) => id + ' [data-val="' + n + '"]';
const first = data.years[0];
const last = data.years.at(-1);
const minimum = data.years[data.extent.indexOf(Math.min(...data.extent))];
const low = (year, q) =>
  data.daily[year].filter((v) => v !== null && v < q).length;
const decade = (start, q) =>
  Array.from({ length: 10 }, (_, i) => low(start + i, q)).reduce(
    (a, b) => a + b,
  ) / 10;

async function settle(p) {
  await p.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
}
async function snapshot(p, name) {
  await settle(p);
  await p.screenshot({
    path: path.join(output, name + ".png"),
    animations: "disabled",
  });
}
// Keep adjacent SVG text nodes separate when extracting values from a chart.
const read = (p, selector) =>
  p.locator(selector).evaluate((el) => {
    const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let parts = [];
    while (nodes.nextNode()) parts.push(nodes.currentNode.textContent);
    return parts.join(" ").replaceAll(/[,，](?=\d{3}\b)/g, "");
  });
async function expectNumbers(p, id, ...values) {
  const text = await read(p, id);
  const seen = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  for (const n of values)
    assert(
      seen.includes(n),
      id + " missing " + n + " in " + text.slice(0, 360),
    );
}
async function open(browser, touch = false) {
  const p = await browser.newPage({
    viewport: touch
      ? { width: 390, height: 844 }
      : { width: 1440, height: 920 },
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1.25,
    reducedMotion: "reduce",
    offline,
  });
  p.setDefaultTimeout(8000);
  // Allow for a cold load from Pages without relaxing any interaction timeouts.
  p.setDefaultNavigationTimeout(60000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  p.on("requestfailed", (r) =>
    errors.push(r.url().slice(0, 150) + " " + r.failure()?.errorText),
  );
  const response = await p.goto(url);
  assert(response?.ok(), url + " HTTP " + response?.status());
  await p.locator("#globe[data-ready]").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await settle(p);
  const keys = [
    "years",
    "extent",
    "daily",
    "peak",
    "ice",
    "scenario",
    "surveys",
  ];
  const actual = await p.evaluate(
    (keys) => keys.map((k) => window.POLAR[k]),
    keys,
  );
  assert.equal(
    hash(actual),
    hash(keys.map((k) => data[k])),
    "Series differ from site/polar.js.",
  );
  return p;
}

async function viewport(p, width, height, name) {
  await p.setViewportSize({ width, height });
  await settle(p);
  const metrics = await p.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    invalid: document.body.innerText.match(/\b(NaN|undefined|Infinity)\b/)?.[0],
    broken: [...document.images]
      .filter((img) => img.complete && !img.naturalWidth)
      .map((img) => img.getAttribute("src")),
  }));
  assert(
    metrics.width <= width + 1,
    width + "px screen overflows to " + metrics.width,
  );
  assert.equal(metrics.invalid, undefined);
  assert.deepEqual(metrics.broken, []);
  for (const id of [
    "#globe",
    "#history",
    "#heat",
    "#season",
    "#bearChart",
    "#model",
    "#wheel",
  ]) {
    const box = await p.locator(id).boundingBox();
    assert(
      box &&
        box.width > 100 &&
        box.height > 20 &&
        box.x >= -1 &&
        box.x + box.width <= width + 1,
      id + " outside " + width + "px screen " + JSON.stringify(box),
    );
  }
  if (name) await snapshot(p, name);
  console.log("Layout", width, height);
}

// Read a small sample of the actual pixels, so inert view controls fail too.
async function globe(p) {
  await p.waitForFunction(() => document.getElementById("globe").width >= 1100);
  await settle(p);
  return p.locator("#globe").evaluate((el) => {
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const ctx = c.getContext("2d");
    ctx.drawImage(el, 0, 0, 96, 96);
    return c.toDataURL();
  });
}
async function controls(p) {
  const sound = p.locator("#sound");
  assert.equal(await sound.getAttribute("aria-pressed"), "false");
  for (const state of ["true", "false"]) {
    await sound.click();
    await p.locator('#sound[aria-pressed="' + state + '"]').waitFor();
  }
  await p.locator("header [data-info]").click();
  const dialog = p.locator("#sources");
  await dialog.waitFor();
  assert((await dialog.locator("a[href]").count()) >= 5);
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await expandedView(p);
  console.log("Audio toggle, source dialog and expanded view passed.");
}
async function expandedView(p) {
  const canvas = p.locator("#globe");
  const initial = await canvas.boundingBox();
  await p.locator("#expand").click();
  await settle(p);
  const large = await canvas.boundingBox();
  const dock = await p.locator(".dock").boundingBox();
  assert(large.width > initial.width, "Expanding should enlarge the globe");
  assert(
    large.y >= -1 && large.y + large.height <= dock.y + 1,
    "Timeline obscures the expanded globe",
  );
  await p.keyboard.press("Escape");
  await settle(p);
  assert(
    Math.abs((await canvas.boundingBox()).width - initial.width) < 1,
    "Escape should close the expanded view",
  );
}
async function navigation(p) {
  const canvas = p.locator("#globe");
  let previous = await globe(p);
  async function changed(label) {
    const current = await globe(p);
    assert(current !== previous, label + " did not change the rendered globe");
    previous = current;
  }
  for (const id of ["#plus", "#minus", "#locate", "#reset"]) {
    await p.locator(id).click();
    await changed(id);
  }
  await canvas.press("ArrowRight");
  await changed("arrow key");
  await canvas.scrollIntoViewIfNeeded();
  const { x, y, width: w, height: h } = await canvas.boundingBox();
  await p.mouse.move(x + w * 0.3, y + h * 0.5);
  await p.mouse.down();
  await p.mouse.move(x + w * 0.62, y + h * 0.54, { steps: 5 });
  await p.mouse.up();
  await changed("drag");
  await p.locator("#reset").click();
  console.log("Globe zoom, location, reset, keyboard and drag passed.");
}

async function linkedYear(p, year) {
  assert.equal(Number(await p.locator("#year").inputValue()), year);
  assert.equal(Number(await p.locator("#hy").inputValue()), year);
  await expectNumbers(
    p,
    "#amount",
    Math.round(data.extent[data.years.indexOf(year)] * 100),
  );
}
async function saveMap(p, year, reference) {
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.locator("#save").click(),
  ]);
  const name =
    "Polar-Atlas-" + year + (reference ? "-vs-" + reference : "") + ".png";
  assert.equal(download.suggestedFilename(), name);
  const file = path.join(output, name);
  await download.saveAs(file);
  const png = fs.readFileSync(file);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 2160);
  assert.equal(png.readUInt32BE(20), 1350);
}
async function timeline(p) {
  const year = p.locator("#year");
  await saveMap(p, last);
  await linkedYear(p, last);
  await expectNumbers(p, "#sameYear", low(last, 30));
  const initial = await globe(p);
  // At the default view this pixel lies within the 1979 ice edge but outside 2025.
  const canvas = p.locator("#globe");
  await p.locator("#compare").click();
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width * 0.397, y: height * 0.498 } });
  assert.match(
    await canvas.getAttribute("data-reading"),
    /2025 未标冰.*1979 有冰/,
  );
  await canvas.press("Escape");
  assert.equal(await canvas.getAttribute("data-reading"), null);
  await p.locator("#compare").click();
  await p.locator(option("#snap", minimum)).click();
  await linkedYear(p, minimum);
  await expectNumbers(p, "#sameYear", low(minimum, 30));
  const ice = await globe(p);
  assert(initial !== ice, "Switching years did not update the globe");
  const ref = p.locator("#reference");
  assert(!(await ref.isVisible()));
  await p.locator("#compare").click();
  await ref.waitFor();
  await ref.selectOption(String(first));
  assert(
    ice !== (await globe(p)),
    "Comparison failed to highlight the earlier ice edge",
  );
  await saveMap(p, minimum, first);
  await ref.selectOption(String(minimum));
  assert.match(await read(p, "#delta"), /相同|持平|一致|0(?:\.0)?\s*%/);
  await ref.selectOption(String(first));
  await p.locator("#compare").click();
  await p.locator("#sameYear").click();
  await p.waitForFunction(() => location.hash === "#calendar");
  await expectNumbers(p, "#season", low(minimum, 30));
  await p.locator("#history").click();
  const selected = Number(await year.inputValue());
  assert(
    selected > first && selected < last && selected !== minimum,
    "Clicking the trend should select an interior year.",
  );
  await linkedYear(p, selected);
  await p.locator("#prev").click();
  await linkedYear(p, selected - 1);
  await p.locator("#next").click();
  await linkedYear(p, selected);
  await year.press("Home");
  await linkedYear(p, first);
  await year.press("ArrowRight");
  await linkedYear(p, first + 1);
  await p.locator("#play").click();
  await p.waitForFunction(
    (start) => Number(document.querySelector("#year").value) > start,
    first + 1,
  );
  await p.locator("#play").click();
  const stopped = Number(await year.inputValue());
  await p.waitForTimeout(1000); // At least one playback interval must pass while paused.
  await linkedYear(p, stopped);
  await year.fill(String(last));
  console.log(
    "Year selection, ice masks, comparison, playback and linked calendar passed.",
  );
}

async function calendar(p) {
  const hy = p.locator("#hy");
  for (const yr of data.years.filter((y) => data.daily[y].includes(null))) {
    await hy.fill(String(yr));
    assert.match(await read(p, "#season"), /缺测|缺失|不完整|不计|无数据/);
  }
  await hy.fill(String(last));
  await p.locator("#heat").click();
  const row = Number(await hy.inputValue());
  assert(row !== last, "Heatmap row selection should change year.");
  await expectNumbers(p, "#season", low(row, 30));
  const probe = await read(p, "#probe");
  const season = p.locator("#season");
  const { width, height } = await season.boundingBox();
  await season.click({ position: { x: width * 0.28, y: height * 0.5 } });
  assert.notEqual(
    await read(p, "#probe"),
    probe,
    "Daily curve should update date",
  );
  assert.equal(Number(await hy.inputValue()), row);
  await p.locator("#earlier").click();
  assert.equal(Number(await hy.inputValue()), row - 1);
  await p.locator("#later").click();
  assert.equal(Number(await hy.inputValue()), row);
  await hy.fill(String(last));
  for (const q of [20, 40, 30]) {
    await p.locator(option("#cuts", q)).click();
    await expectNumbers(
      p,
      "#days",
      Number((decade(2016, q) - decade(1989, q)).toFixed(1)),
    );
    await expectNumbers(p, "#season", low(last, q));
  }
  console.log("Missing observations, heatmap and threshold checks passed.");
}

async function populations(p) {
  const temperature = p.locator("#temp");
  assert.equal(Number(await temperature.inputValue()), 2);
  for (const region of [41, 42]) {
    await p
      .locator(option(region === 41 ? "#baymap" : "#fgroups", region))
      .click();
    const intervals = data.surveys[region].flatMap(([, estimate, lo, hi]) => [
      estimate,
      lo,
      hi,
    ]);
    await expectNumbers(p, "#bearChart", ...intervals);
    for (const [index, [year, v, lo, hi]] of data.surveys[region].entries()) {
      const sample = p.locator('#bearChart [data-sample="' + index + '"]');
      if (index === 1) await sample.press("Enter");
      else await sample.click();
      assert.equal(await sample.getAttribute("aria-pressed"), "true");
      assert((await read(p, "#bearTitle")).includes(year));
      await expectNumbers(p, "#bearCount", v);
      await expectNumbers(p, "#bounds", lo, hi);
    }
    const survey = await read(p, "#bearChart");
    for (const [t, n, bc, wm] of data.scenario[region]) {
      await temperature.fill(String(t));
      await expectNumbers(p, "#degree", t);
      await expectNumbers(p, "#projection", Math.round(bc), Math.round(wm));
      await expectNumbers(p, "#modelNote", n);
      await expectNumbers(p, "#period", Math.round(bc));
      await expectNumbers(p, "#wheel", Math.round(bc));
      assert.equal(
        await read(p, "#bearChart"),
        survey,
        "Warming must not alter survey records.",
      );
    }
  }
  await p.locator(option("#ticks", 3)).click();
  assert.equal(await temperature.inputValue(), "3");
  await snapshot(p, "warming");
  await p.locator("#model").click();
  assert.notEqual(await temperature.inputValue(), "3");
  console.log(
    "Both surveys, confidence intervals and 14 climate scenarios passed.",
  );
}

// Check the real anchors, including the fixed header and active section state.
async function anchors(p, touch) {
  for (const id of ["calendar", "bear", "future", "ice"]) {
    const link = p.locator('nav a[href="#' + id + '"]');
    if (touch) await link.tap();
    else await link.click();
    await p.waitForFunction(
      (id) =>
        location.hash === "#" + id &&
        document.querySelector('nav a[aria-current="location"]')?.hash ===
          "#" + id,
      id,
    );
    const top = await p
      .locator("#" + id)
      .evaluate((el) => el.getBoundingClientRect().top);
    const bottom = await p
      .locator("header")
      .evaluate((el) => el.getBoundingClientRect().bottom);
    assert(
      Math.abs(top - (id === "ice" ? 0 : bottom)) < 3,
      "Header overlap or gap at #" + id + " (" + top + " vs " + bottom + ")",
    );
    if (id !== "ice") await snapshot(p, (touch ? "phone-" : "desktop-") + id);
  }
  console.log("Chapter anchors and scroll state passed.");
}

async function mobile(browser) {
  const p = await open(browser, true);
  await viewport(p, 390, 844, "phone");
  await anchors(p, true);
  const initial = await globe(p);
  await p.locator("#plus").tap();
  assert(initial !== (await globe(p)), "Touch zoom did not change the globe");
  await p.locator("#reset").tap();
  await p.locator(option("#snap", minimum)).tap();
  await linkedYear(p, minimum);
  await p.locator("#sameYear").tap();
  await p.waitForFunction(() => location.hash === "#calendar");
  await p.locator(option("#cuts", 40)).tap();
  await expectNumbers(p, "#season", low(minimum, 40));
  await p.locator(option("#groups", 41)).tap();
  await expectNumbers(p, "#bearChart", data.surveys[41][2][1]);
  await p.locator("#temp").fill("4");
  await expectNumbers(
    p,
    "#projection",
    Math.round(data.scenario[41].at(-1)[2]),
  );
  await viewport(p, 320, 700);
  await viewport(p, 844, 390);
  console.log("Touch controls passed.");
  await p.close();
}

(async () => {
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const executablePath =
    process.env.CHROME || (fs.existsSync(mac) ? mac : undefined);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--mute-audio"],
  });
  try {
    const p = await open(browser);
    console.log("Opened", url, "and matched numeric series.");
    await viewport(p, 1440, 920, "desktop");
    await anchors(p, false);
    await controls(p);
    await navigation(p);
    await timeline(p);
    await calendar(p);
    await populations(p);
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await viewport(p, 1024, 768);
    await viewport(p, 768, 1024, "tablet");
    await expandedView(p);
    await p.close();
    await mobile(browser);
    assert.deepEqual(errors, []);
    console.log("All checks passed.");
  } catch (e) {
    if (errors.length) console.error(errors);
    const failed = browser.contexts().at(-1)?.pages().at(-1);
    if (failed) await snapshot(failed, "failure").catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
