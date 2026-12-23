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
  "three-chapters",
  offline ? "offline" : "release",
);
fs.mkdirSync(output, { recursive: true });
const errors = [];
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const option = (id, n) => id + ' [data-val="' + n + '"]';
const first = data.years[0];
const last = data.years.at(-1);
const decemberBase = 2015;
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
    "bay",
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

// The five exploration views now live in a modal. Exercise each view while
// visible, using the same deep links that an old bookmark would use.
const atlasViews = ["bear", "dayPair", "calendar", "analysis", "survey"];
async function atSection(p, id) {
  await p.waitForFunction(id => location.hash === "#" + id, id);
  await p.locator("#fieldGuide").waitFor({
    state: atlasViews.includes(id) ? "visible" : "hidden",
  });
  await p.locator(id === "bear" ? "#habitat" : "#" + id).waitFor();
  await settle(p);
}
async function gotoSection(p, id) {
  await p.evaluate(id => { location.hash = id; }, id);
  await atSection(p, id);
}
async function closeAtlas(p, touch = false) {
  await p.locator("#closeAtlas")[touch ? "tap" : "click"]();
  await p.locator("#fieldGuide").waitFor({ state: "hidden" });
  await settle(p);
}
async function bayView(p, map, metric = "loss") {
  const pane = map ? "bayMonthly" : "bayHistory";
  if (!(await p.locator("#" + pane).isVisible()))
    await p.locator('.bayViews [aria-controls="' + pane + '"]').click();
  await p.locator("#" + pane).waitFor();
  if (!map) {
    const button = p.locator('.bayModes [data-metric="' + metric + '"]');
    if (await button.getAttribute("aria-pressed") !== "true") await button.click();
    await p.locator("#" + await button.getAttribute("aria-controls")).waitFor();
  }
  await settle(p);
}
async function setLab(p, expanded) {
  if (await p.locator("#fullLab").evaluate(el => el.open) !== expanded)
    await p.locator("#fullLab > summary").click();
  await p.locator("#model").waitFor({ state: expanded ? "visible" : "hidden" });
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
  const bounds = async (...ids) => {
    for (const id of ids) {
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
  };
  if (name) await snapshot(p, name);
  await bounds("#globe", "#history");
  for (const [view, ...charts] of [
    ["calendar", "#seasonBars", "#season"],
    ["survey", "#bearChart"],
    ["analysis", "#scatter"],
    ["bear", "#habitat", "#wildFrame"],
    ["dayPair", "#bothCurves"],
  ]) {
    await gotoSection(p, view);
    await bounds(...charts);
    const issue = await p.locator("#fieldGuide").evaluate(el =>
      el.innerText.match(/\b(NaN|undefined|Infinity)\b/)?.[0]);
    assert.equal(issue, undefined);
  }
  await closeAtlas(p);
  await gotoSection(p, "future");
  await bounds("#period", "#freezePair", "#temp");
  await setLab(p, true);
  await bounds("#model", "#wheel");
  await setLab(p, false);
  await gotoSection(p, "bay");
  await bounds("#heat", "#bayEnter");
  await bayView(p, false, "season");
  await bounds("#earlierSeasons", "#recentSeasons");
  await bayView(p, false, "july");
  await bounds("#bayCurve");
  await bayView(p, false);
  await bounds("#bayColumns");
  await bayView(p, true);
  await bounds(".bayViewport", "#bayMonth");
  // The extra terrain can extend sideways, but the viewport must retain
  // the entire north–south span and the coasts on both sides of the bay.
  const frame = await p.locator(".bayViewport").boundingBox();
  const layer = await p.locator("#bayIce").boundingBox();
  assert(
    Math.abs(layer.y - frame.y) < 1 &&
      Math.abs(layer.height - frame.height) < 1 &&
      layer.x <= frame.x + 1 &&
      layer.x + layer.width >= frame.x + frame.width - 1,
    "Hudson Bay layer cropped vertically or not filling its frame",
  );
  for (const lon of [-97, -75]) {
    const x = layer.x + ((lon + 122) / 72) * layer.width;
    assert(x > frame.x && x < frame.x + frame.width, "Bay coast cropped at " + lon);
  }
  await bayView(p, false);
  await gotoSection(p, "ice");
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

function expectedCell(row, col) {
  const index = row * 304 + col;
  return data.ice.map((runs) => {
    for (let k = 0; k < runs.length; k += 2) {
      if (runs[k] > index) break;
      if (index < runs[k] + runs[k + 1]) return 1;
    }
    return 0;
  });
}

async function selectCell(p, lon, lat) {
  return p.evaluate(
    ([lon, lat]) => {
      let point = null;
      window.addEventListener(
        "polar-sample",
        (e) => {
          point = e.detail;
        },
        { once: true },
      );
      Globe.inspect(lon, lat);
      if (!point) throw Error("Missing sample event from globe");
      return point;
    },
    [lon, lat],
  );
}

async function iceFrequency(p, touch = false) {
  const panel = p.locator("#pointPanel"),
    toggle = p.locator("#frequency"),
    canvas = p.locator("#globe");
  const act = touch ? "tap" : "click";
  const current = await globe(p);
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await toggle[act]();
  assert.equal(await p.evaluate(() => Globe.getMode()), "frequency");
  assert.notEqual(
    await globe(p),
    current,
    "Changing to ice frequency did not affect the map",
  );
  // Start at the pole so an inert canvas cannot pass by leaving its preset open.
  await panel.locator('[data-site="2"]')[act]();
  assert.equal(await p.evaluate(() => Globe.getInspection().lat), 90);
  const { width, height } = await canvas.boundingBox();
  await canvas[act]({ position: { x: width * 0.397, y: height * 0.498 } });
  await panel.waitFor();
  const sample = await p.evaluate(() => Globe.getInspection());
  assert.equal(sample.kind, "ocean");
  assert(Math.abs(sample.lat - 74.7) < 1 && Math.abs(sample.lon + 145.6) < 1);
  assert.equal(sample.series.length, data.years.length);
  assert(sample.series.every((s) => s === 1 || s === 0));
  assert(sample.series.includes(1) && sample.series.includes(0));
  await expectNumbers(
    p,
    "#pointCount",
    sample.series.reduce((a, b) => a + b, 0),
  );
  const cells = p.locator("#pointYears [data-point-year]");
  assert.equal(await cells.count(), data.years.length);
  await settle(p);
  await snapshot(p, touch ? "phone-frequency" : "desktop-frequency");
  if (!touch) {
    // Static EPSG:3411 fixtures refer to the 25 km grid, counted from zero.
    // Read the original RLE directly instead of relying on the rendered palette.
    for (const [lon, lat, row, col] of [
      [-145.6, 74.7, 221, 88],
      [-90, 88, 240, 147],
      [-83, 59, 342, 69],
    ]) {
      const value = await selectCell(p, lon, lat);
      assert.equal(value.kind, "ocean");
      const expected = expectedCell(row, col);
      assert.deepEqual(
        value.series,
        expected,
        "Source-cell series differs at " + lon + ", " + lat,
      );
      const flags = await cells.evaluateAll((els) =>
        els.map((el) => Number(el.classList.contains("frozen"))),
      );
      assert.deepEqual(
        flags,
        expected,
        "Point chart must follow all 47 source years",
      );
      await expectNumbers(
        p,
        "#pointCount",
        expected.reduce((a, b) => a + b, 0),
      );
    }
    await saveMap(p, "frequency-" + first + "-" + last);
    for (const [lon, lat, kind] of [
      [-42, 71, "land"],
      [-30, 0, "outside"],
    ]) {
      const invalid = await selectCell(p, lon, lat);
      assert.equal(invalid.kind, kind);
      assert.equal(
        await cells.count(),
        0,
        "Non-marine cells must clear previous samples",
      );
      assert.deepEqual(
        invalid.series,
        [],
        "Land and areas outside the grid must not resemble zero-ice years",
      );
    }
    await p.locator("#reset").click();
    await settle(p);
    await selectCell(p, -145.6, 74.7);
  }
  await p.locator('#pointYears [data-point-year="' + minimum + '"]')[act]();
  await linkedYear(p, minimum);
  await expectNumbers(p, "#pointStatus", minimum);
  if (!touch) {
    await p.locator('#pointYears [aria-pressed="true"]').press("ArrowRight");
    await linkedYear(p, minimum + 1);
  }
  await p.locator("#closePoint")[act]();
  await panel.waitFor({ state: "hidden" });
  assert.equal(await p.evaluate(() => Globe.getInspection()), null);
  if (await p.evaluate(() => Globe.getMode() !== "frequency"))
    await toggle[act]();
  await p.locator("#compare")[act]();
  assert.equal(
    await p.evaluate(() => Globe.getMode()),
    "year",
    "Two-year comparison must leave frequency mode",
  );
  await p.locator("#compare")[act]();
  await p.locator("#reset")[act]();
  await p.locator("#year").fill(String(last));
  await linkedYear(p, last);
  await p.locator("#wildJump")[act]();
  await p.waitForFunction(() => location.hash === "#polar");
  await polarWorld(p, touch);
  await linkedYear(p, last);
  await p.locator('header nav a[href="#ice"]')[act]();
  await p.waitForFunction(() => location.hash === "#ice");
  console.log("Point history and ice frequency passed.");
}

async function linkedYear(p, year) {
  for (const id of ["#selectedYear", "#bearYear", "#bayYear"])
    assert.equal(
      Number(await p.locator(id).inputValue()),
      year,
      id + " does not match the selected year",
    );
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
  assert.match(await read(p, "#sameYear"), /哈德逊湾|海湾|月份|12 个月/);
  await expectNumbers(p, "#bayYearCount", last, low(last, 30));
  const analogy = () => read(p, "#spaceScale");
  assert.equal(await analogy(), "接近中国陆地面积的四分之一。");
  await year.fill("1979");
  assert.equal(await analogy(), "");
  await year.fill("1980");
  assert.match(await read(p, "#spaceDelta"), /多了 62/);
  assert.match(await analogy(), /6\.5%/);
  await year.fill(String(last));
  assert.equal(await analogy(), "接近中国陆地面积的四分之一。");
  const initial = await globe(p);
  // At the default view this pixel lies within the 1979 ice edge but outside 2025.
  const canvas = p.locator("#globe");
  await p.locator("#compare").click();
  await p.locator("#reference").selectOption(String(first));
  const { width, height } = await canvas.boundingBox();
  await canvas.click({ position: { x: width * 0.397, y: height * 0.498 } });
  assert(await p.locator("#compare").isChecked());
  assert.match(
    await canvas.getAttribute("data-reading"),
    /2025 未标冰.*1979 有冰/,
  );
  await canvas.press("Escape");
  assert.equal(await canvas.getAttribute("data-reading"), null);
  if (await p.locator("#pointPanel").isVisible())
    await p.locator("#closePoint").click();
  await p.locator("#compare").click();
  await p.locator(option("#snap", minimum)).click();
  await linkedYear(p, minimum);
  await expectNumbers(p, "#bayYearCount", minimum, low(minimum, 30));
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
  await linkedReference(p, minimum);
  assert.equal(await analogy(), "");
  assert.match(await read(p, "#delta"), /相同|持平|一致|0(?:\.0)?\s*%/);
  await ref.selectOption(String(first));
  await p.locator("#compare").click();
  await p.locator("#sameYear").click();
  await p.waitForFunction(() => location.hash === "#bay");
  await expectNumbers(p, "#bayYearCount", minimum, low(minimum, 30));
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
  await gotoSection(p, "calendar");
  const hy = p.locator("#hy");
  for (const yr of data.years.filter((y) => data.daily[y].includes(null))) {
    await hy.fill(String(yr));
    await linkedYear(p, yr);
    await expectNoCount(p);
  }
  await hy.fill(String(last));
  await p.locator("#calendar .calendarJump").click();
  await atSection(p, "bayCalendar");
  const heat = p.locator("#bay #heat");
  await heat.click();
  const row = Number(await hy.inputValue());
  assert(row !== last, "Heatmap row selection should change year.");
  await expectNumbers(p, "#heatReading", row);
  await expectNumbers(p, "#heatYearCount", row, low(row, 30));
  const selection = await read(p, "#heatReading");
  await heat.press("ArrowUp");
  assert.equal(+await hy.inputValue(), row - 1);
  await heat.press("ArrowDown");
  await heat.press("ArrowRight");
  assert.notEqual(await read(p, "#heatReading"), selection);
  await heat.press("ArrowLeft");
  assert.equal(await read(p, "#heatReading"), selection);
  await p.locator(".heatReadout a").click();
  await atSection(p, "calendar");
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
    assert.equal(await read(p, "#lowChange"), "+" + (decade(2016, q) - decade(1989, q)).toFixed(1));
    assert.equal(await read(p, "#highChange"), "−24.7");
    await expectNumbers(p, "#lowKey", q);
  }
  console.log("Missing observations, heatmap and threshold checks passed.");
}

// Check fitted summaries independently via sums of squares and cross-products.
async function relation(p, axis, q) {
  const sample = data.years.flatMap((year, i) =>
    data.daily[year].includes(null)
      ? []
      : [{ year, x: axis === "time" ? year : data.extent[i], y: low(year, q) }],
  );
  const sum = (fn) => sample.reduce((n, point) => n + fn(point), 0);
  const n = sample.length,
    sx = sum((v) => v.x),
    sy = sum((v) => v.y);
  const numerator = n * sum((v) => v.x * v.y) - sx * sy;
  const denominator = Math.sqrt(
    (n * sum((v) => v.x * v.x) - sx * sx) *
      (n * sum((v) => v.y * v.y) - sy * sy),
  );
  assert.equal(
    (await read(p, "#correlation b")).trim(),
    "r = " + (numerator / denominator).toFixed(2),
  );
  const points = await p
    .locator("#scatter [data-year]")
    .evaluateAll((els) =>
      els
        .map((el) => [
          Number(el.dataset.year),
          el.getAttribute("aria-label").match(/\d+/g).map(Number),
        ])
        .sort((a, b) => a[0] - b[0]),
    );
  assert.deepEqual(
    points,
    sample.map(({ year, y }) => [
      year,
      [year, Math.round(data.extent[year - first] * 100), y],
    ]),
    "Scatter plot must include complete years and recompute all values after changing cutoffs.",
  );
}
async function inspectAnalysis(p, touch = false) {
  const act = touch ? "tap" : "click";
  await gotoSection(p, "analysis");
  await p.locator('#analysis [data-axis="extent"]')[act]();
  await relation(p, "extent", 30);
  const sample = p.locator('#scatter [data-year="' + minimum + '"]');
  await sample[act]();
  await linkedYear(p, minimum);
  await expectNumbers(p, "#season", low(minimum, 30));
  await p.locator("#baseYear").selectOption("1990");
  await linkedReference(p, 1990);
  await p.locator("#baseYear").selectOption(String(first));
  await linkedReference(p, first);
  await p.locator(option("#analysisCuts", 40))[act]();
  await relation(p, "extent", 40);
  assert.equal(
    await p.locator(option("#cuts", 40)).getAttribute("aria-pressed"),
    "true",
  );
  await expectNumbers(p, "#season", low(minimum, 40));
  await expectNumbers(
    p,
    "#days",
    +(decade(2016, 40) - decade(1989, 40)).toFixed(1),
  );
  await p.locator("#analysis h2").scrollIntoViewIfNeeded();
  await snapshot(p, touch ? "phone-scatter" : "desktop-scatter");
  await p.locator('#analysis [data-axis="time"]')[act]();
  await relation(p, "time", 40);
  if (!touch)
    await p.locator('#scatter [data-year="' + last + '"]').press("Enter");
  else await p.locator("#selectedYear").selectOption(String(last));
  await linkedYear(p, last);
  if (!touch) {
    await p.locator("#paradox").click();
    await linkedReference(p, minimum);
    await expectNumbers(
      p,
      "#values",
      low(minimum, 40),
      low(last, 40),
      low(last, 40) - low(minimum, 40),
    );
    await p.locator("#swapYears").click();
    await linkedReference(p, last);
    await linkedYear(p, minimum);
    await p
      .locator('#scatter [data-year="2000"]')
      .click({ modifiers: ["Shift"] });
    await linkedReference(p, 2000);
    await linkedYear(p, minimum);
    await p.locator("#toMap").click();
    await atSection(p, "ice");
    assert(await p.locator("#compare").isChecked());
    await p.locator("#compare").click();
    await gotoSection(p, "analysis");
    await p.locator("#extremes").click();
    await linkedReference(p, first);
    await linkedYear(p, last);
  }
  await p.locator("#selectedYear").selectOption("1987");
  await linkedYear(p, 1987);
  await expectNoCount(p);
  assert.match(await read(p, "#values"), /缺测/);
  await p.locator("#selectedYear").selectOption(String(last));
  await gotoSection(p, "calendar");
  await p.locator(option("#cuts", 30))[act]();
  assert.equal(
    await p.locator(option("#analysisCuts", 30)).getAttribute("aria-pressed"),
    "true",
  );
  await gotoSection(p, "analysis");
  await p.locator('#analysis [data-axis="extent"]')[act]();
  console.log("Scatter plot, changing axes and shared cutoff passed.");
}
async function expectNoCount(p) {
  assert.match(await read(p, "#season"), /缺测|缺失|不完整|不计|无数据/);
}
async function linkedReference(p, year) {
  for (const id of ["#bearRef", "#reference", "#baseYear"]) {
    assert.equal(
      Number(await p.locator(id).inputValue()),
      year,
      id + " does not match the reference year",
    );
  }
}

// The wildlife slider is a hypothetical ice condition. It must never edit the
// daily observation, the year pair or the shared low-ice cutoff.
async function observedHabitat(p, year, day) {
  const value = data.daily[year][day];
  const mode = await p.locator("#habitat").getAttribute("data-mode");
  const label = (await read(p, "#habitatValue")).trim();
  if (value === null) {
    assert.equal(mode, "missing");
    assert.equal(label, "—");
    return;
  }
  assert.equal(mode, "observed");
  const input = Number(await p.locator("#iceShare").inputValue());
  const display = Number(label.match(/\d+(?:\.\d+)?/)?.[0]);
  // The slider can use whole percentage points but the readout keeps tenths.
  assert(Math.abs(input - value) <= 0.5, "Slider differs from daily ice");
  assert.equal(
    display,
    +value.toFixed(1),
    "Ice readout differs from daily ice",
  );
}

// Compare the rendered scene itself. Changing just a caption or a badge should
// not be enough to pass. Sample the interior to leave out controls near edges.
async function animalFrame(p, name, selector = "#wildFrame") {
  await p.waitForTimeout(340); // Scene transitions take up to 300 ms.
  const png = await p.locator(selector).screenshot({
    path: path.join(output, name + ".png"),
    scale: "css",
    animations: "disabled",
  });
  return p.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const sample = document.createElement("canvas");
      sample.width = 48;
      sample.height = 24;
      const ctx = sample.getContext("2d");
      ctx.drawImage(
        img,
        img.width * 0.12,
        img.height * 0.15,
        img.width * 0.76,
        img.height * 0.7,
        0,
        0,
        48,
        24,
      );
      return Array.from(ctx.getImageData(0, 0, 48, 24).data);
    },
    "data:image/png;base64," + png.toString("base64"),
  );
}

async function pickSpecies(p, species, touch) {
  const act = touch ? "tap" : "click";
  const trigger = p.locator("#pairPicker");
  await trigger[act]();
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await p.locator("#pairChoice-" + species)[act]();
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  assert.equal(await p.locator("#pairAnimal").inputValue(), species);
  assert.equal(await trigger.locator(".wildShot").getAttribute("data-animal"), species);
}

async function wildlife(p, touch) {
  await gotoSection(p, "bear");
  const root = p.locator("#habitat");
  const slider = p.locator("#iceShare");
  const melt = p.locator("#playMelt");
  const act = touch ? "tap" : "click";
  const tab = (species) =>
    p.locator('#animalTabs [data-animal="' + species + '"]');
  await observedHabitat(p, last, 186);
  assert.equal(await slider.getAttribute("min"), "0");
  assert.equal(await slider.getAttribute("max"), "100");

  // Reduced-motion pages still allow deliberate playback. Observe at least
  // two melt steps and verify that pausing really stops the 100 ms clock.
  await melt[act]();
  assert.equal(await melt.getAttribute("aria-pressed"), "true");
  const start = Number(await slider.inputValue());
  assert(start > 90 && start <= 100, "Melt must start at full ice");
  await p.waitForFunction(
    (start) => Number(document.querySelector("#iceShare").value) <= start - 2,
    start,
  );
  await melt[act]();
  assert.equal(await melt.getAttribute("aria-pressed"), "false");
  const paused = Number(await slider.inputValue());
  assert(paused > 0 && paused < start);
  await p.waitForTimeout(270);
  assert.equal(Number(await slider.inputValue()), paused);
  await expectNumbers(p, "#habitatValue", paused);

  await slider.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const { x, y, width, height } = await slider.boundingBox();
  if (touch) {
    await slider.tap({ position: { x: width * 0.4, y: height / 2 } });
  } else {
    await p.mouse.move(x + width * (paused / 100), y + height / 2);
    await p.mouse.down();
    await p.mouse.move(x + width * 0.4, y + height / 2, { steps: 6 });
    await p.mouse.up();
  }
  const dragged = Number(await slider.inputValue());
  assert(Math.abs(dragged - 40) < 5, "Ice slider ignored direct input");
  await expectNumbers(p, "#habitatValue", dragged);
  assert.equal(await melt.getAttribute("aria-pressed"), "false");
  assert.equal(await root.getAttribute("data-mode"), "manual");
  await linkedYear(p, last);
  assert.equal(await p.locator("#bearDay").inputValue(), "186");

  const scenes = [];
  const labels = new Set();
  const shares = [0, 23, 40, 65, 100];
  for (const species of ["bear", "seal", "beluga"]) {
    await tab(species)[act]();
    assert.equal(await root.getAttribute("data-animal"), species);
    labels.add(
      (await p.locator("#currentBear .stateLabel").innerText()).trim(),
    );
    const states = new Set(),
      impacts = new Set();
    for (const share of shares) {
      await slider.fill(String(share));
      await settle(p);
      assert.equal(await root.getAttribute("data-mode"), "manual");
      await expectNumbers(p, "#habitatValue", share);
      const status = tab(species).locator(".iceEffect");
      const pose = p.locator('#poseOptions [aria-pressed="true"] .iceEffect');
      const expected = {
        bear: ["limited", "limited", "mixed", "good", "good"],
        seal: ["limited", "limited", "mixed", "good", "good"],
        beluga: ["good", "good", "good", "good", "limited"],
      }[species][shares.indexOf(share)];
      assert.equal(await status.getAttribute("data-tone"), expected);
      assert.equal(await pose.getAttribute("data-tone"), expected);
      assert.equal(await status.textContent(), await pose.textContent());
      states.add((await p.locator("#animalState").innerText()).trim());
      impacts.add((await p.locator("#animalImpact").innerText()).trim());
      const name = (touch ? "phone-" : "desktop-") + species + "-" + share;
      const pixels = await animalFrame(p, name);
      assert.equal(await p.locator("#activeShot").getAttribute("data-rendered"), "3d");
      for (const previous of scenes) {
        const changed = pixels.filter(
          (v, i) => Math.abs(v - previous.pixels[i]) > 12,
        );
        assert(
          changed.length > pixels.length * 0.01,
          name + " looks unchanged from " + previous.name,
        );
      }
      scenes.push({ name, pixels });
    }
    assert(
      !states.has("") && states.size === shares.length,
      species + " needs five distinct states",
    );
    assert(
      !impacts.has("") && impacts.size === shares.length,
      species + " needs ice-specific impacts",
    );
  }
  assert(
    !labels.has("") && labels.size === 3,
    "Changing species must update the daily comparison label",
  );
  await linkedYear(p, last);
  await linkedReference(p, first);
  assert.equal(await p.locator("#bearDay").inputValue(), "186");
  for (const id of ["#bearCuts", "#analysisCuts", "#cuts"])
    assert.equal(
      await p.locator(option(id, 30)).getAttribute("aria-pressed"),
      "true",
    );
  await expectNumbers(
    p,
    "#currentBear .stateNumber",
    +data.daily[last][186].toFixed(1),
  );
  await p.locator("#resetHabitat")[act]();
  await observedHabitat(p, last, 186);
  await tab("bear")[act]();
  await gotoSection(p, "dayPair");
  await pickSpecies(p, "seal", touch);
  assert.equal(await root.getAttribute("data-animal"), "seal");
  await pickSpecies(p, "bear", touch);
  await gotoSection(p, "bear");
  await p.locator("#poseOptions button").last()[act]();
  assert.equal(await slider.inputValue(), "100");
  const observedThumb = await p.locator("#homeShot").getAttribute("data-pose");
  assert.equal(observedThumb, "1");
  // A day or year selection must also release a manual override.
  await slider.fill("0");
  await gotoSection(p, "dayPair");
  await p.locator("#bearDay").fill("15");
  await observedHabitat(p, last, 15);
  assert.equal(await p.locator("#activeShot").getAttribute("data-pose"), "3");
  assert.equal(await p.locator("#homeShot").getAttribute("data-pose"), observedThumb);
  await gotoSection(p, "bear");
  await slider.fill("50");
  await gotoSection(p, "dayPair");
  await p.locator("#bearYear").selectOption(String(first));
  await observedHabitat(p, first, 15);
  await p.locator("#bearYear").selectOption(String(last));
  await p.locator("#bearDay").fill("186");
  await observedHabitat(p, last, 186);
  console.log(
    "Ice melt playback, fifteen 3D wildlife scenes and observation reset passed.",
  );
}

async function impactStory(p, touch) {
  const act = touch ? "tap" : "click";
  await expectNumbers(p, "#sceneAnswer", 49.1);
  const day = p.locator("#bearDay");
  await day.fill("22");
  await p.locator("#fieldGuide").evaluate(el => { el.scrollTop = 0; });
  await p.waitForFunction(() =>
    document.querySelectorAll('#dayPair canvas[data-mode="hunt"]').length === 2);
  assert.match(await read(p, "#pairWhen"), /1 月 23 日/);
  const inView = () => p.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    return box("#dayPair h2").top >= box(".atlasBar").bottom - 1 &&
      box("#dayPair .storyNext").bottom <= box("#fieldGuide").bottom + 1;
  });
  assert(await inView(), "January 23 comparison should fit in one screen");
  await day.fill("186");
  await p.waitForFunction(() =>
    document.querySelector('#referenceBear canvas[data-mode="walk"]') &&
    document.querySelector('#currentBear canvas[data-mode="swim"]'));
  for (const [animal, effect] of [
    ["seal", /休息/], ["beluga", /换气/], ["bear", /捕猎/],
  ]) {
    await pickSpecies(p, animal, touch);
    assert.match(await read(p, "#pairFinding"), effect);
    assert(await inView(), "Species switch moved comparison out of view");
  }
  await expectNumbers(p, "#windowTitle", 47);
  await expectNumbers(p, "#windowLinks", 17, 30);
  await gotoSection(p, "analysis");
  await p.locator("#paradox")[act]();
  await expectNumbers(p, "#yearFinding", 2025, 20);
  await expectNumbers(p, "#windowLinks", 5, 15);
  await p.locator("#windowLinks button").last()[act]();
  await atSection(p, "dayPair");
  const selected = Number(await day.inputValue());
  assert(selected >= 243 && selected < 365);
  assert.notEqual(data.daily[2012][selected] < 30, data.daily[2025][selected] < 30);
  await p.locator("#pairExample")[act]();
  assert.equal(await day.inputValue(), "343");
  await linkedYear(p, last);
  await linkedReference(p, decemberBase);
  await expectNumbers(p, "#sceneAnswer", +(data.daily[decemberBase][343] - data.daily[last][343]).toFixed(1));
  // Both December observations describe breathing conditions, including
  // when the illustrated whale would previously have been marked absent.
  await pickSpecies(p, "beluga", touch);
  assert.match(await read(p, "#pairFinding"), /换气/);
  for (const id of ["#referenceBear", "#currentBear"]) {
    assert.equal(await p.locator(id + " .pairImpact").getAttribute("data-tone"), "good");
    assert.match(await read(p, id + " .pairImpact"), /冰隙|换气/);
  }
  await pickSpecies(p, "bear", touch);
  // Preserve the July fixture for the threshold and missing-year checks.
  await p.locator("#bearRef").selectOption(String(first));
  await day.fill("186");
  await linkedYear(p, last);
  await linkedReference(p, first);
  console.log("Animal impacts, same-date reading and seasonal comparison passed.");
}

async function habitat(p, touch = false) {
  await gotoSection(p, "dayPair");
  const day = p.locator("#bearDay"),
    current = p.locator("#bearYear"),
    base = p.locator("#bearRef");
  await current.selectOption(String(last));
  await base.selectOption(String(first));
  await day.fill("186");
  async function states(a, b) {
    assert.match(await read(p, "#wildStatus"), /夏季/);
    for (const [id, expected, selector] of [
      ["#currentBear", a, current],
      ["#referenceBear", b, base],
    ]) {
      const value =
        data.daily[await selector.inputValue()][+(await day.inputValue())];
      assert.equal(
        (await read(p, id + " .stateNumber")).trim(),
        value === null ? "—" : value.toFixed(1) + "%",
      );
      assert.equal(
        await p.locator(id).getAttribute("data-state"),
        expected,
        id + " mismatch on index " + (await day.inputValue()),
      );
    }
  }
  await linkedYear(p, last);
  await linkedReference(p, first);
  await states("shore", "break");
  await wildlife(p, touch);
  await impactStory(p, touch);
  assert.match(await read(p, "#bearSurvey"), /没有该年记录/);
  await p
    .locator(".bearDesk")
    .evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
  await snapshot(p, touch ? "phone-bear-day" : "desktop-bear-day");
  await p.locator(option("#bearCuts", 20))[touch ? "tap" : "click"]();
  await states("break", "break");
  await relation(p, "extent", 20);
  await p.locator(option("#bearCuts", 30))[touch ? "tap" : "click"]();
  await states("shore", "break");
  await current.selectOption("1987");
  await day.fill("356");
  await states("missing", "snow");
  await observedHabitat(p, 1987, 356);
  assert(await p.locator("#currentBear .bearArt canvas").isHidden());
  assert(await p.locator("#iceWindow").evaluate(el => el.hidden));
  assert.equal(await p.locator("#currentBear .pairImpact").getAttribute("data-tone"), "missing");
  await linkedYear(p, 1987);
  await expectNoCount(p);
  await current.selectOption(String(last));
  await observedHabitat(p, last, 356);
  if (!touch) {
    await day.fill("15");
    await states("snow", "snow");
    await day.fill("260");
    await states("shore", "shore");
    await p.locator('#dates [data-day="343"]').click();
    assert.equal(await day.inputValue(), "343");
    await day.fill("333");
    await states("shore", "freeze");
    await current.selectOption("2021");
    await linkedYear(p, 2021);
    await expectNumbers(p, "#bearSurvey", data.surveys[41].at(-1)[1]);
    await base.selectOption(String(minimum));
    await linkedReference(p, minimum);
    await day.fill("186");
    await states("break", "break");
    await p.locator("#bearPlay").click();
    await p.waitForFunction(
      () => document.querySelector("#bearDay").value !== "186",
    );
    await p.locator("#bearPlay").click();
    const pause = await day.inputValue();
    await p.waitForTimeout(550);
    assert.equal(await day.inputValue(), pause);
    await gotoSection(p, "calendar");
    await p.locator("#hy").fill(String(first));
    await linkedYear(p, first);
    assert.equal(
      await day.inputValue(),
      pause,
      "Changing the year should preserve the date",
    );
    // Cycle through years while the day and reference remain fixed.
    await gotoSection(p, "dayPair");
    await current.selectOption(String(last));
    const cycle = p.locator("#cycleYears");
    await cycle.click();
    assert.equal(await cycle.getAttribute("aria-pressed"), "true");
    await p.waitForFunction(
      (y) => Number(document.querySelector("#bearYear").value) === y,
      first,
    );
    await linkedYear(p, first);
    assert.equal(await day.inputValue(), pause);
    await linkedReference(p, minimum);
    await p.waitForFunction(
      (y) => Number(document.querySelector("#bearYear").value) === y,
      first + 1,
    );
    await cycle.click();
    assert.equal(await cycle.getAttribute("aria-pressed"), "false");
    await p.waitForTimeout(1050);
    await linkedYear(p, first + 1);
    await linkedReference(p, minimum);
    assert.equal(await day.inputValue(), pause);
  }
  await base.selectOption(String(first));
  await current.selectOption(String(last));
  await day.fill("186");
  console.log(
    "Bear calendar states, survey gaps, animation and date links passed.",
  );
}

async function populations(p) {
  const temperature = p.locator("#temp");
  assert.equal(await temperature.inputValue(), "0");
  assert.equal(await temperature.getAttribute("min"), "0");
  await gotoSection(p, "future");
  assert.equal(await read(p, "#degree"), "0°C 基准");
  assert.equal(await p.locator("#ticks button").count(), 9);
  assert.equal(await read(p, "#ticks button:first-child"), "0°");
  assert.equal(await read(p, "#actionDays strong"), "0");
  await p.locator(option("#ticks", 0.5)).click();
  await expectNumbers(p, "#period", 118, 125);
  await expectNumbers(p, "#breakDates", 7, 24, 20);
  await expectNumbers(p, "#freezeDates", 11, 19, 22);
  await expectNumbers(p, "#actionDays", 7);
  await expectNumbers(p, "#campusDelay", 3);
  await p.locator(option("#ticks", 2)).click();
  await expectNumbers(p, "#freezeDelta", 26);
  await expectNumbers(p, "#campusDelay", 26);
  await expectNumbers(p, "#actionDays", 53);
  await expectNumbers(p, "#breakDelta", 27);
  await expectNumbers(p, "#period", 118, 171);
  await expectNumbers(p, "#breakDates", 7, 24, 6, 27);
  await expectNumbers(p, "#freezeDates", 11, 19, 12, 15);
  assert.equal(await read(p, "#freezePair .freezeRow:first-of-type strong"), "已过 21 天");
  assert.equal(await read(p, "#freezePair .freezeRow:last-of-type strong"), "还差 5 天");
  for (const [level, month, date, pose] of [[0, 11, 19, "3"], [2, 12, 15, "0"]]) {
    const id = '#freezePair [data-temp="' + level + '"]';
    await p.locator(id).click();
    await expectNumbers(p, "#warmReading", month, date);
    assert.equal(await read(p, "#degree"), "0°C → +2°C");
    await expectNumbers(p, "#actionDays", 53);
    await expectNumbers(p, "#campusDelay", 26);
    assert.equal(await p.locator('.yearRow[aria-pressed="true"]').getAttribute("data-temp"), String(level));
    assert.equal(await p.locator(id).getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator("#warmPhoto").getAttribute("data-pose"), pose);
    assert.equal(await temperature.inputValue(), "2");
  }
  const axis = await read(p, ".freezeAxis");
  for (const region of [41, 42]) {
    if (region === 41) await gotoSection(p, "survey");
    await p
      .locator(option(region === 41 ? "#baymap" : "#fgroups", region))
      .click();
    if (region === 42) await gotoSection(p, "survey");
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
      await linkedYear(p, year === "2011–12" ? 2012 : Number(year));
    }
    const survey = await read(p, "#bearChart");
    await gotoSection(p, "future");
    await setLab(p, true);
    const base = data.scenario[region][0];
    assert.equal(base[0], 0);
    for (const [t, n, bc, wm, melt, freeze] of data.scenario[region]) {
      await temperature.fill(String(t));
      assert.equal(await read(p, "#degree"), t ? "0°C → +" + t + "°C" : "0°C 基准");
      await expectNumbers(p, "#projection", Math.round(bc), Math.round(wm));
      const increase = Math.round(bc - base[2]);
      assert.equal(await read(p, "#actionDays strong"), String(increase));
      assert.equal(await read(p, ".freezeAxis"), axis);
      if (t > 0) {
        await expectNumbers(p, "#breakDelta", Math.round(base[4] - melt));
        await expectNumbers(p, "#freezeDelta", Math.round(freeze - base[5]));
        await expectNumbers(p, "#campusDelay", Math.round(freeze - base[5]));
        await expectNumbers(p, "#freezeSummary", increase);
      } else {
        assert.equal(await read(p, "#breakDelta"), "退冰日不变");
        assert.equal(await read(p, "#freezeDelta"), "结冰日不变");
        assert.equal(await p.locator(".yearRow[aria-pressed=true]").count(), 1);
      }
      assert((await read(p, "#freezeSummary")).includes(region === 42 ? "西部" : "南部"));
      const expected = [0, t];
      for (const selector of [".freezeRow", ".yearRow"]) {
        const pair = await p.locator(selector).evaluateAll(rows => rows.map(r => Number(r.dataset.temp)));
        assert.deepEqual(pair, expected);
      }
      await expectNumbers(p, "#modelNote", n);
      await expectNumbers(p, "#tempSample", t, n);
      await expectNumbers(p, "#period", Math.round(bc));
      await expectNumbers(p, "#wheel", Math.round(bc));
      // December 10 is day 344 on the non-leap calendar.
      const diff = freeze - 344;
      assert.equal(
        await p.locator("#warmPhoto").getAttribute("data-pose"),
        diff > 0 ? "0" : "3",
      );
      if (Math.round(Math.abs(diff)))
        await expectNumbers(p, '.freezeRow[aria-pressed="true"] strong', Math.round(Math.abs(diff)));
      assert.equal((await read(p, "#warmReading")).includes("次年"), Math.round(freeze) > 365);
      const yearBar = p.locator('.yearRow[aria-pressed="true"] span');
      assert.equal(Number(await yearBar.getAttribute("data-start")), Math.round(melt));
      assert.equal(Number(await yearBar.getAttribute("data-end")), Math.round(freeze));
      assert.equal(
        await read(p, "#bearChart"),
        survey,
        "Warming must not alter survey records.",
      );
    }
  }
  await p.locator(".yearRow").first().click();
  assert.equal(await read(p, "#degree"), "0°C → +4°C");
  assert.equal(await temperature.inputValue(), "4");
  assert.equal(await read(p, "#actionDays strong"), "101");
  assert.match(await read(p, "#warmReading"), /^0°C/);
  await p.locator("#freezeDefault").click();
  assert.equal(await temperature.inputValue(), "0");
  assert.equal(await read(p, "#degree"), "0°C 基准");
  assert.equal(await read(p, "#actionDays strong"), "0");
  await expectNumbers(p, "#modelNote", 62);
  await p.locator(option("#ticks", 3)).click();
  assert.equal(await temperature.inputValue(), "3");
  await snapshot(p, "warming");
  await p.locator("#model").click();
  assert.equal(await temperature.inputValue(), "2");
  const plot = await p.locator("#model svg").boundingBox();
  for (const [fraction, level] of [[0.96, "4"], [0.07, "0"]]) {
    await p.mouse.click(plot.x + plot.width * fraction, plot.y + plot.height / 2);
    assert.equal(await temperature.inputValue(), level);
    assert.equal(await read(p, "#actionDays strong"), level === "4" ? "101" : "0");
  }
  console.log(
    "Both surveys, confidence intervals and 18 climate scenarios passed.",
  );
}

// Exercise the real controls. The scene is lazy-loaded and a first WebGL
// shader compilation may take longer than a subsequent button interaction.
async function polarReady(p) {
  await p.locator('#polar[data-ready="true"]').waitFor({ timeout: 30000 });
  const view = p.locator("#polarView");
  await view.waitFor();
  await settle(p);
  assert(
    await view.evaluate((el) => el.width > 100 && el.height > 80),
    "The 3D canvas has no drawing buffer",
  );
}
async function polarLayout(p, name) {
  await polarReady(p);
  const { width } = p.viewportSize();
  for (const id of [
    "#polarView",
    "#dec2015",
    "#dec2025",
    "#swimTogether",
    "#playYear",
    "#seasonStops",
    "#polar :is(#observationNote, #iceChallenge):not([hidden])",
    "#floes",
    "#pod [data-who=bear]",
    "#pod [data-who=seal]",
    "#pod [data-who=beluga]",
  ]) {
    const box = await p.locator(id).boundingBox();
    assert(
      box &&
        box.width > 0 &&
        box.height > 0 &&
        box.x >= -1 &&
        box.x + box.width <= width + 1,
      id + " clipped on " + width + "px screen: " + JSON.stringify(box),
    );
  }
  if (name) await snapshot(p, name);
}
async function polarWorld(p, touch) {
  const act = touch ? "tap" : "click";
  const prefix = touch ? "phone-polar-" : "desktop-polar-";
  const root = p.locator("#polar"),
    view = p.locator("#polarView");
  const slider = p.locator("#floes"),
    pause = p.locator("#polarPause"),
    melt = p.locator("#meltPlay");
  const state = (key) => root.getAttribute("data-" + key);
  const toggle = (id) => p.locator(id)[act]();
  const pauseAs = async (expected) => {
    if ((await pause.getAttribute("aria-pressed")) !== String(expected))
      await pause[act]();
    assert.equal(await pause.getAttribute("aria-pressed"), String(expected));
  };
  const iceAt = async (amount) => {
    await slider.fill(String(amount));
    await settle(p);
    await expectNumbers(p, "#polarValue", amount);
    assert.equal(await state("source"), "manual");
  };
  await polarReady(p);
  const expectedAnimals = ["bear", "seal", "beluga"];
  for (const [selector, attribute] of [
    ["#pod button", "data-who"],
    ["#animalPins button", "data-pin"],
    ["#animalTabs button", "data-animal"],
    ["#pairAnimal option", "value"],
  ]) {
    const ids = await p.locator(selector).evaluateAll(
      (nodes, attr) => nodes.map(node => node.getAttribute(attr)), attribute,
    );
    assert.deepEqual(ids, expectedAnimals, selector + " has the wrong animals");
  }
  assert.equal(await state("source"), "observed");
  await expectNumbers(p, "#polarValue", +data.daily[last][186].toFixed(1));
  assert.equal(await slider.getAttribute("min"), "0");
  assert.equal(await slider.getAttribute("max"), "100");
  await linkedYear(p, last);
  assert.equal(await p.locator("#bearDay").inputValue(), "186");

  // Ensure usable pointer hit areas on both mouse and touch devices.
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  const ratio = Number(await slider.inputValue()) > 50 ? 0.31 : 0.7;
  if (touch)
    await slider.tap({ position: { x: box.width * ratio, y: box.height / 2 } });
  else {
    await p.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * ratio, box.y + box.height / 2, {
      steps: 5,
    });
    await p.mouse.up();
  }
  assert(
    Math.abs(Number(await slider.inputValue()) - 100 * ratio) < 7,
    "3D ice slider ignored pointer input",
  );
  assert.equal(await state("source"), "manual");
  await pauseAs(false);
  await pauseAs(true);

  // On desktop, a standing bear's pin projects into the December date bar.
  // Its smaller marker must still be hit-testable and lead to the same animal.
  const bearPin = p.locator('#animalPins [data-pin="bear"]');
  for (const [amount, expected] of [
    [30, ["👿", "👿", "🥰"]],
    [45, ["😑", "😑", "🥰"]],
    [68, ["🥰", "🥰", "🥰"]],
    [78, ["🥰", "🥰", "😑"]],
    [90, ["🥰", "🥰", "👿"]],
  ]) {
    await iceAt(amount);
    for (const group of ["#animalPins", "#pod"]) {
      const icons = p.locator(group + " .activityEmoji");
      assert.deepEqual(await icons.allTextContents(), expected, group + " at " + amount + "%");
    }
    assert(await bearPin.isVisible(), "Missing bear marker at " + amount + "%");
    assert(await bearPin.locator(".activityEmoji").isVisible());
    assert(await bearPin.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), "Bear marker blocked at " + amount + "%");
  }
  await bearPin[act]();
  assert.equal(await state("selected"), "bear");
  assert.equal(await state("follow"), "true");
  await toggle("#overview");
  await pauseAs(false);

  for (const amount of [59.9, 60, 68, 75, 75.1]) {
    await iceAt(amount);
    const solved = amount >= 60 && amount <= 75;
    assert(await p.locator("#iceChallenge").isVisible());
    assert.equal(await p.locator("#iceChallenge").getAttribute("data-solved"), String(solved));
    for (const group of ["#pod", "#animalPins"]) {
      assert.equal(await p.locator(group + ' [data-effect="favorable"]').count(), solved ? 3 : 2);
    }
    assert.equal(await p.locator("#iceShare").inputValue(), String(amount));
    assert.equal(await p.locator('#animalTabs [data-tone="good"]').count(), solved ? 3 : 2);
    if (solved) assert.match(await read(p, "#iceChallenge"), /三种活动条件均满足/);
  }
  await toggle("#playYear");
  await p.waitForFunction(() => +document.getElementById("bearDay").value > 0);
  await toggle("#playYear");
  const held = await p.locator("#bearDay").inputValue();
  await p.waitForTimeout(220);
  assert.equal(await p.locator("#bearDay").inputValue(), held);
  await toggle("#playYear");
  await p.waitForFunction(day => +document.getElementById("bearDay").value > +day, held);
  await iceAt(68);
  assert.equal(await p.locator("#playYear").getAttribute("aria-pressed"), "false");
  // The March shortcut fixes the day to the 6th for the month picker.
  // Cover every month and restore July 6 for the following slider checks.
  await toggle('#pod [data-who="beluga"]');
  for (const month of [3, 4, 5, 6, 8, 9, 10, 11, 12, 1, 2, 7]) {
    const index = (Date.UTC(2001, month - 1, 6) - Date.UTC(2001, 0, 1)) / 86400000;
    if ([3, 7, 9, 12].includes(month))
      await toggle('#seasonStops [data-stop="' + month + '"]');
    else await p.locator("#ecoMonth").selectOption(String(month - 1));
    assert.equal(await state("source"), "observed");
    assert.equal(await state("selected"), "beluga");
    assert.equal(await state("follow"), "true");
    assert(await p.locator("#observationNote").isVisible());
    for (const id of ["#dive", "#lead", "#perform"])
      assert(await p.locator(id).isEnabled(), id + " disabled in month " + month);
    const effect = month >= 2 && month <= 6 ? "limited" : "favorable";
    assert.equal(await p.locator('#pod [data-who="beluga"]').getAttribute("data-effect"), effect);
    assert.equal(await p.locator('#animalTabs [data-animal="beluga"] .iceEffect').getAttribute("data-tone"),
      effect === "limited" ? "limited" : "good");
    if (month === 12) {
      // Winter interactions must act on the whale without advancing to July.
      await toggle("#perform");
      assert.equal(await state("action"), "call");
      await toggle("#dive");
      assert.equal(await state("submerged"), "true");
      await toggle("#perform");
      assert.equal(await state("action"), "roll");
      await toggle("#dive");
      assert.equal(await state("submerged"), "false");
    }
    assert.equal(await p.locator("#bearDay").inputValue(), String(index));
    await expectNumbers(p, "#polarValue", +data.daily[last][index].toFixed(1));
  }

  const reports = new Set();
  for (const species of ["bear", "seal", "beluga"]) {
    await toggle('#pod [data-who="' + species + '"]');
    assert.equal(await state("selected"), species);
    assert.equal(await state("follow"), "true");
    const states = [];
    for (const amount of [0, 42, 68, 100]) {
      await iceAt(amount);
      if (amount === 0 || amount === 100) {
        const helps = (species === "beluga") === (amount === 0);
        for (const button of [
          '#pod [data-who="' + species + '"]',
          '#animalPins [data-pin="' + species + '"]',
        ]) {
          assert.equal(await p.locator(button).getAttribute("data-effect"),
            helps ? "favorable" : "limited");
          assert.match(await read(p, button + " .iceOutcome"), /捕猎|休息|换气/);
        }
      }
      states.push((await p.locator("#zoneState").innerText()).trim());
    }
    assert(
      !states.includes("") && new Set(states).size > 1,
      species + " does not respond to changing ice",
    );
    reports.add(states.join("|"));
    await toggle("#perform");
    await p.waitForFunction(
      () => !!document.querySelector("#polar").dataset.action,
    );
    await p.waitForTimeout(230);
    await snapshot(p, prefix + species);
    await toggle("#overview");
    assert.notEqual(await state("follow"), "true");
  }
  assert.equal(reports.size, 3, "Animal states must be species-specific");

  // Read actual frames instead of drawing the WebGL canvas into a 2D context
  // after the browser has discarded its backbuffer.
  await iceAt(0);
  const openSea = await animalFrame(p, prefix + "open", "#polarView");
  await iceAt(100);
  const frozen = await animalFrame(p, prefix + "ice", "#polarView");
  const changes = frozen.filter((v, i) => Math.abs(v - openSea[i]) > 15).length;
  assert(
    changes > frozen.length * 0.02,
    "Ice change did not affect the 3D scene",
  );
  await toggle("#dive");
  await p.locator('#polar[data-submerged="true"]').waitFor();
  await snapshot(p, prefix + "underwater");
  await toggle("#dive");
  await p.waitForFunction(
    () => document.querySelector("#polar").dataset.submerged !== "true",
  );

  if (!touch) {
    const normal = await view.boundingBox();
    await toggle("#polarExpand");
    await settle(p);
    const large = await view.boundingBox();
    assert(
      large.width > normal.width + 1 || large.height > normal.height + 1,
      "Theatre mode must enlarge the view",
    );
    await snapshot(p, prefix + "theatre");
    await toggle("#polarExpand");
    await settle(p);
    assert(Math.abs((await view.boundingBox()).width - normal.width) < 2);
  }
  await iceAt(100);
  await melt[act]();
  assert.equal(await melt.getAttribute("aria-pressed"), "true");
  await p.waitForFunction(() => +document.querySelector("#floes").value <= 98);
  await melt[act]();
  assert.equal(await melt.getAttribute("aria-pressed"), "false");
  const stopped = await slider.inputValue();
  await p.waitForTimeout(300);
  assert.equal(await slider.inputValue(), stopped, "Melt playback should stop");
  await linkedYear(p, last);
  assert.equal(await p.locator("#bearDay").inputValue(), "186");

  // A manual ice experiment must not replace the observed year or date.
  // Compare two actual dates so a hard-coded initial value cannot pass.
  async function restoreObservation(year, day) {
    const actual = data.daily[year][day];
    await iceAt(0);
    await toggle("#polarObserve");
    await settle(p);
    assert.equal(await state("source"), "observed");
    const shown = Number(
      (await read(p, "#polarValue")).match(/\d+(?:\.\d+)?/)?.[0],
    );
    assert(
      Math.abs(shown - actual) <= 0.51 &&
        Math.abs(Number(await slider.inputValue()) - actual) <= 0.051,
      "3D view did not use the daily ice observation for " +
        year +
        " day " +
        day,
    );
  }
  if (!touch) {
    await gotoSection(p, "dayPair");
    await p.locator("#bearYear").selectOption(String(first));
    await p.locator("#bearDay").fill("15");
    await closeAtlas(p);
    await restoreObservation(first, 15);
    await gotoSection(p, "dayPair");
    await p.locator("#bearYear").selectOption(String(last));
    await p.locator("#bearDay").fill("186");
    await closeAtlas(p);
  }
  await restoreObservation(last, 186);
  await linkedYear(p, last);
  console.log("3D animals, ice, playback, viewpoints and observations passed.");
}

async function baySeasons(p, touch = false) {
  const action = touch ? "tap" : "click";
  const months = p.locator("#bayMonth"), play = p.locator("#bayPlay");
  const year = +await p.locator("#bayMapYear").inputValue();
  const ice = () => p.locator("#bayIce").evaluate(canvas => {
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 205 && pixels[i + 2] === 255) n++;
    return n;
  });
  assert(await p.locator("#baySeasons").isVisible());
  assert.equal(await months.inputValue(), "11");
  assert.equal(await read(p, "#lowChange"), "+21.4");
  assert.equal(await read(p, "#highChange"), "−24.7");
  await expectNumbers(p, "#seasonStory", 84, 7, 11);
  for (const [m, early, recent] of [[7, 13.2, 21.9], [9, 30, 30], [11, 16.6, 25.9]]) {
    const button = p.locator("#recentSeasons button").nth(m - 1);
    await button[action]();
    assert.equal(+await months.inputValue(), m);
    for (const id of ["#earlierSeasons", "#recentSeasons"]) {
      assert.equal(await p.locator(id + " button").count(), 12);
      assert.equal(await read(p, id + ' [aria-pressed="true"]'), String(m));
    }
    assert.equal(await read(p, "#lowDays"), early.toFixed(1) + " → " + recent.toFixed(1) + " 天");
  }
  assert.equal(await read(p, "#highDays"), "1.8 → 0.0 天");
  await bayView(p, false);
  assert.equal(await months.inputValue(), "12");
  const period = (start, month) => {
    const begin = (Date.UTC(2001, month - 1, 1) - Date.UTC(2001, 0, 1)) / 86400000;
    const end = (Date.UTC(2001, month, 1) - Date.UTC(2001, 0, 1)) / 86400000;
    const total = data.years.filter(y => y >= start && y < start + 10)
      .flatMap(y => data.daily[y].slice(begin, end)).reduce((a, b) => a + b);
    return total * data.peak / ((end - begin) * 10 * 1e6);
  };
  const loss = m => period(1989, m) - period(2016, m);
  await expectNumbers(p, "#bayMultiple", Math.round(loss(12) / loss(9)));
  for (const [mode, focus] of [["extent", 9], ["loss", 12]]) {
    await p.locator('.bayModes [data-metric="' + mode + '"]')[action]();
    assert.equal(+await months.inputValue(), focus);
    const chart = p.locator("#bayColumns button");
    assert.equal(await chart.count(), 12);
    for (let m = 1; m <= 12; m++) {
      const column = chart.nth(m - 1);
      const value = mode === "extent" ? period(2016, m) : loss(m);
      const label = await column.getAttribute("aria-label");
      assert(label.includes(value < 0 ? "增加" : value.toFixed(2)), label);
      if (!touch || m === 9 || m === 12) {
        await column[action]();
        assert.equal(+await months.inputValue(), m);
        assert.equal(await column.getAttribute("aria-pressed"), "true");
        await expectNumbers(p, "#bayEarly", +period(1989, m).toFixed(2));
        await expectNumbers(p, "#bayRecent", +period(2016, m).toFixed(2));
        assert.equal((await read(p, "#bayDifference")).trim(),
          Math.abs(loss(m)) < .01 ? "< 0.01" : Math.abs(loss(m)).toFixed(2));
      }
    }
  }
  await bayView(p, true);
  await p.locator('.bayCompare [data-month="9"]')[action]();
  const september = await ice();
  await p.locator('.bayCompare [data-month="3"]')[action]();
  assert((await ice()) > september + 50000, "The March map should show substantially more ice.");
  if (!touch) {
    for (let m = 1; m <= 12; m++) {
      await months.fill(String(m));
      const start = (Date.UTC(2001, m - 1, 1) - Date.UTC(2001, 0, 1)) / 86400000;
      const days = data.daily[year].slice(start, start + new Date(Date.UTC(2001, m, 0)).getUTCDate());
      const pct = days.reduce((a,b) => a+b) / days.length;
      await expectNumbers(p, "#bayMonthPct", +pct.toFixed(1));
      await expectNumbers(p, "#bayMonthLabel", m);
      await expectNumbers(p, "#bayPct", +data.daily[year][186].toFixed(1));
    }
    await play.click();
    await p.waitForFunction(() => document.getElementById("bayMonth").value === "2");
    await play.click();
    assert.equal(await play.getAttribute("aria-pressed"), "false");
    for (const [yr, m] of [[1987,12],[1988,1]]) {
      await p.locator("#bayMapYear").selectOption(String(yr));
      await months.fill(String(m));
      assert(await p.locator("#bayMissing").isVisible());
      assert.match(await read(p, "#bayMonthPct"), /缺测/);
    }
    await p.locator("#bayMapYear").selectOption(String(year));
    assert(await p.locator("#bayMissing").isHidden());
  }
  await p.locator('.bayCompare [data-month="9"]')[action]();
  assert.equal(await ice(), september);
  console.log("Hudson Bay month controls and rendered ice passed for", year);
}

// Check the real anchors, including the fixed header and active section state.
async function storyFlow(browser) {
  // Enter via the region before the 3D scene has initialized, then revisit it.
  const p = await open(browser);
  await expectNumbers(p, "#spaceDelta", last, first, Math.round((data.extent[0] - data.extent.at(-1)) * 100));
  await p.locator("#sameYear").click();
  await p.waitForFunction(() => location.hash === "#bay");
  await baySeasons(p);
  assert.match(await read(p, ".bayQuestion"), /12 月 10 日/);
  assert.equal(await p.locator("#heat").count(), 1);
  const sequence = await p.evaluate(() => [".bayBoard", "#heat", "#bayEnter", "#polar"]
    .map(selector => document.querySelector(selector).getBoundingClientRect())
    .every((rect, i, all) => !i || all[i - 1].bottom <= rect.top));
  assert(sequence, "The calendar should sit between the monthly charts and the 3D entry.");
  await p.locator("#bayMonth").fill("3");
  await p.locator(".bayBoard .calendarJump").click();
  await atSection(p, "bayCalendar");
  assert.equal(await p.locator("header nav [aria-current]").getAttribute("href"), "#bay");
  await p.locator("#bayEnter").click();
  await polarReady(p);
  assert.equal(await p.locator("#bearDay").inputValue(), "343");
  await linkedYear(p, last);
  await linkedReference(p, decemberBase);
  for (const [id, year, day] of [
    ["dec2015", decemberBase, 343],
    ["dec2025", last, 343],
    ["swimTogether", last, 186],
  ]) {
    await p.locator("#" + id).click();
    await linkedYear(p, year);
    assert.equal(await p.locator("#" + id).getAttribute("aria-pressed"), "true");
    await linkedReference(p, year === decemberBase ? last : decemberBase);
    if (day === 343) {
      const expected = year === decemberBase ? ["🥰", "🥰", "🥰"] : ["👿", "👿", "🥰"];
      for (const group of ["#animalPins", "#pod"]) {
        assert.deepEqual(await p.locator(group + " .activityEmoji").allTextContents(), expected);
      }
    }
    await observedHabitat(p, year, day);
    assert.equal(+await p.locator("#bearDay").inputValue(), day);
    for (const species of ["bear", "seal", "beluga"]) {
      const animal = p.locator('#pod [data-who="' + species + '"]');
      assert(await animal.isEnabled());
      assert.match(await animal.getAttribute("data-effect"), /^(limited|mixed|favorable)$/);
    }
    assert(await p.locator("#dive").isEnabled());
    await expectNumbers(p, "#polarValue", +data.daily[year][day].toFixed(1));
  }
  // These pins are projected from the actual Three.js root positions in
  // stage.js. Moving water alone should never pass the swimming regression.
  const expectSwimming = async () => {
    const previous = await p.locator("#animalPins button").evaluateAll(nodes =>
      nodes.map(node => node.style.transform));
    assert.equal(previous.length, 3);
    await p.waitForFunction(before =>
      [...document.querySelectorAll("#animalPins button")].every((node, i) =>
        node.style.transform && node.style.transform !== before[i]), previous);
  };
  await expectSwimming();
  await p.locator("#pairLink").click();
  await atSection(p, "dayPair");
  await p.keyboard.press("Escape");
  await p.locator("#fieldGuide").waitFor({ state: "hidden" });
  await expectSwimming();
  console.log("All three summer animals move before and after opening the comparison.");
  await gotoSection(p, "bay");
  await bayView(p, false, "july");
  await p.locator("#bayYear").fill("1987");
  await linkedYear(p, 1987);
  assert.match(await read(p, "#bayYearCount"), /缺测/);
  await p.locator("#bayMonth").fill("12");
  assert(await p.locator("#bayMissing").isVisible());
  await bayView(p, false, "july");
  await p.locator("#bayYear").press("ArrowRight");
  await linkedYear(p, 1988);
  await p.locator("#bayMonth").fill("1");
  assert(await p.locator("#bayMissing").isVisible());
  for (const year of [first, last]) {
    await gotoSection(p, "bay");
    await bayView(p, false, "july");
    await p.locator('[data-july="' + year + '"]').click();
    await linkedYear(p, year);
    const percentage = +data.daily[year][186].toFixed(1);
    await expectNumbers(p, "#bayPct", percentage);
    if (year === last) {
      await p.locator("#polar").scrollIntoViewIfNeeded();
      await expectNumbers(p, "#polarValue", percentage);
      await p.locator("#floes").fill("53");
    }
    await p.locator("#bayEnter").click();
    await polarReady(p);
    await p.waitForFunction(() => location.hash === "#polar");
    assert.equal(await p.locator("#polar").getAttribute("data-source"), "observed");
    await expectNumbers(p, "#polarValue", +data.daily[last][343].toFixed(1));
    assert.equal(await p.locator("#ecoYear").inputValue(), String(last));
    assert.equal(await p.locator("#ecoMonth").inputValue(), "11");
    assert.equal(await p.locator("#ecoDay").inputValue(), "10");
    await p.locator("#floes").fill("68");
    assert.equal(await p.locator("#polar").getAttribute("data-source"), "manual");
  }
  await p.locator('#pod [data-who="beluga"]').click();
  await p.locator("#guideLink").click();
  await atSection(p, "bear");
  assert.equal(await p.locator("#pairAnimal").inputValue(), "beluga");
  assert.equal(await p.locator("#habitat").getAttribute("data-mode"), "manual");
  await expectNumbers(p, "#habitatValue", 68);
  for (const share of [0, 14.9, 15, 35.9, 36, 55.9, 56, 59.9, 60, 68, 75, 75.1, 79.9, 80, 100]) {
    await p.locator("#iceShare").fill(String(share));
    assert.equal(await p.locator("#floes").inputValue(), String(share));
    for (const animal of ["bear", "seal", "beluga"]) {
      const card = p.locator('#animalTabs [data-animal="' + animal + '"] .iceEffect');
      const pod = p.locator('#pod [data-who="' + animal + '"]');
      const tone = await pod.getAttribute("data-effect");
      assert.equal(await card.getAttribute("data-tone"), tone === "favorable" ? "good" : tone);
      assert.equal(await card.textContent(), await pod.locator(".activityText").textContent());
    }
  }
  await p.locator("#resetHabitat").click();
  assert.equal(await p.locator("#polar").getAttribute("data-source"), "observed");
  assert.equal(await p.locator("#habitat").getAttribute("data-mode"), "observed");
  await p.locator('#habitat a[href="#dayPair"]').click();
  await atSection(p, "dayPair");
  await p.locator('#dayPair .storyNext').click();
  await atSection(p, "calendar");
  await p.locator("#seasonal").scrollIntoViewIfNeeded();
  for (const q of [20, 40, 30]) {
    await p.locator(option("#seasonCuts", q)).click();
    for (const id of ["#cuts", "#analysisCuts", "#bearCuts"])
      assert.equal(await p.locator(option(id, q)).getAttribute("aria-pressed"), "true");
    const total = decade(2016, q) - decade(1989, q);
    const byMonth = (m, start) => {
      const lo = (Date.UTC(2001, m - 1, 1) - Date.UTC(2001, 0, 1)) / 86400000;
      const hi = lo + new Date(Date.UTC(2001, m, 0)).getUTCDate();
      return data.years.filter(y => y >= start && y < start + 10)
        .reduce((n, y) => n + data.daily[y].slice(lo, hi).filter(v => v < q).length, 0) / 10;
    };
    let edges = 0;
    for (let m = 6; m <= 12; m++) {
      const a = byMonth(m, 1989), b = byMonth(m, 2016);
      if (m === 7 || m === 11) edges += b - a;
      const bar = '#seasonBars [data-month="' + m + '"]';
      await p.locator(bar).click();
      await expectNumbers(p, "#seasonDetail", a, b);
      assert.equal(+(await read(p, bar + " b")), +(b - a).toFixed(1));
    }
    await expectNumbers(p, "#seasonRate", +(100 * edges / total).toFixed(1));
    await expectNumbers(p, "#seasonGain", +edges.toFixed(1), +total.toFixed(1));
  }
  await snapshot(p, "seasonal");
  for (const [from, to] of [
    ["calendar", "analysis"],
    ["analysis", "survey"],
    ["survey", "future"],
    ["future", "action"],
  ]) {
    await p.locator("#" + from + " .storyNext").click();
    await atSection(p, to);
  }
  await p.locator("#campusActions summary").click();
  await p.locator("#actionResult").click();
  await p.waitForFunction(() => location.hash === "#future");
  await p.close();
  console.log("Regional selection, observed 3D entry, monthly contributions and chapter links passed.");
}

async function dailyActions(p, touch) {
  const activate = touch ? "tap" : "click";
  await p.locator('#earthAnimals [data-hour="3"]')[activate]();
  assert.match(await read(p, "#earthAnimal"), /北极熊/);
  await p.locator("#earthNow")[activate]();
  assert.equal(await read(p, "#earthMode"), "本地时间");
  await p.locator('#earthAnimals [data-hour="12"]')[activate]();
  assert.match(await read(p, "#earthAnimal"), /大西洋海鹦/);
  await p.locator("#campusActions summary")[activate]();
  const previous = await read(p, "#projection");
  for (const [time, id, hour] of [
    ["noon", "lunch", "12:00"],
    ["evening", "study", "21:00"],
    ["morning", "commute", "08:00"],
  ]) {
    const button = p.locator('#dayChoices [aria-controls="' + id + '"]');
    if (touch) await button.tap();
    else await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator('#dayChoices [aria-pressed="true"]').count(), 1);
    assert.equal(await p.locator(".dayIdeas > div:visible").getAttribute("id"), id);
    assert.equal(await p.locator(".campus").getAttribute("data-time"), time);
    assert.equal(await read(p, ".campusClock time"), hour);
    assert.equal(await read(p, "#projection"), previous);
  }
  const use = async selector => p.locator(selector)[touch ? "tap" : "click"]();
  const result = async (resource, carbon, context) => {
    assert.equal(await read(p, "#saveTotal"), resource);
    assert.equal(await read(p, "#carbonTotal"), carbon);
    assert.equal(await read(p, "#impactArea"), context);
  };
  await result("1.6 万升", "34.88 吨", "约 105 m²");
  await use("#classWeek");
  await result("33.6 升", "73.25 千克", "约 0.22 m²");
  await use('#dayChoices [aria-controls="lunch"]');
  await result("10.5 千克", "17.83 千克", "约 70 份");
  assert.match(await read(p, "#carbonLabel"), /CO₂e/);
  await p.locator("#dose").fill("30");
  await p.locator("#teamSize").fill("100");
  await p.locator("#teamDays").fill("30");
  await result("90 千克", "152.85 千克", "约 600 份");
  await use('#dayChoices [aria-controls="study"]');
  await result("300 度", "166.62 千克", "约 0.5 m²");
  await use('[data-for="teamSize"] [data-n="1"]');
  await use('[data-for="teamDays"] [data-n="1"]');
  await result("0.1 度", "55.54 克", "约 1.7 cm²");
  await use("#impactMethod");
  await p.locator("#sources").waitFor();
  assert.match(await read(p, "#teamFormula"), /55.54 克/);
  await use("#dismiss");
  await use('#dayChoices [aria-controls="lunch"]');
  assert.equal(await p.locator("#dose").inputValue(), "30");
  await p.locator("#dose").fill("50");
  await use('#dayChoices [aria-controls="commute"]');
  await use("#classWeek");
  await use("#classWeek");
  await result("1.6 万升", "34.88 吨", "约 105 m²");
  assert.equal(await read(p, "#projection"), previous);
  console.log("Campus calculator, units, methods, scene changes and unchanged warming data passed.");
}

async function anchors(p, touch) {
  const order = ["ice", "bay", "polar", "future", "action"];
  const action = touch ? "tap" : "click";
  const prefix = touch ? "phone-" : "desktop-";
  assert.deepEqual(
    await p.locator("main > section").evaluateAll(nodes => nodes.map(n => n.id)),
    order,
  );
  assert.deepEqual(
    await p.locator("header nav a").evaluateAll(nodes => nodes.map(n => n.hash.slice(1))),
    order,
  );
  for (const id of [...order.slice(1), "ice"]) {
    const link = id === "bay" ? "#sameYear" :
      id === "action" ? '#future a[href="#action"]' : 'header nav a[href="#' + id + '"]';
    await p.locator(link)[action]();
    await atSection(p, id);
    await p.waitForFunction(
      chapter => document.querySelector('header nav a[aria-current="location"]')?.hash === "#" + chapter,
      id,
    );
    if (id === "polar") await polarLayout(p);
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
    if (id !== "ice") await snapshot(p, prefix + id);
    if (id === "action") await dailyActions(p, touch);
  }
  await p.locator("#openAtlas")[action]();
  await p.locator("#fieldGuide[open]").waitFor();
  for (const id of atlasViews) {
    await p.locator('.atlasTabs a[href="#' + id + '"]')[action]();
    await atSection(p, id);
    for (const panel of atlasViews)
      assert.equal(await p.locator(panel === "bear" ? "#habitat" : "#" + panel).isVisible(),
        panel === id, "Unexpected visible panel in #" + id + " for " + panel);
    await snapshot(p, prefix + id);
  }
  await closeAtlas(p, touch);
  await p.locator("#openAtlas")[action]();
  await p.locator("#fieldGuide[open]").waitFor();
  await p.keyboard.press("Escape");
  await p.locator("#fieldGuide").waitFor({ state: "hidden" });
  console.log("Main story anchors, exploration links and scroll state passed.");
}

async function mobile(browser) {
  const p = await open(browser, true);
  await viewport(p, 390, 844, "phone");
  await anchors(p, true);
  await iceFrequency(p, true);
  const initial = await globe(p);
  await p.locator("#plus").tap();
  assert(initial !== (await globe(p)), "Touch zoom did not change the globe");
  await p.locator("#reset").tap();
  await p.locator(option("#snap", minimum)).tap();
  await linkedYear(p, minimum);
  await p.locator("#sameYear").tap();
  await p.waitForFunction(() => location.hash === "#bay");
  await baySeasons(p, true);
  await expectNumbers(p, "#bayYearCount", minimum, low(minimum, 30));
  await gotoSection(p, "calendar");
  await p.locator(option("#cuts", 40)).tap();
  await expectNumbers(p, "#season", low(minimum, 40));
  await p.locator(option("#cuts", 30)).tap();
  await inspectAnalysis(p, true);
  await habitat(p, true);
  await gotoSection(p, "survey");
  await p.locator(option("#groups", 41)).tap();
  await expectNumbers(p, "#bearChart", data.surveys[41][2][1]);
  await gotoSection(p, "future");
  await setLab(p, true);
  await p.locator("#temp").fill("4");
  await expectNumbers(
    p,
    "#projection",
    Math.round(data.scenario[41].at(-1)[2]),
  );
  await viewport(p, 320, 700);
  await p.locator('nav a[href="#polar"]').tap();
  await polarLayout(p, "phone-polar-compact");
  await viewport(p, 844, 390);
  await p
    .locator("#polar")
    .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await polarLayout(p, "phone-polar-landscape");
  // A resize and a scroll can enqueue exit and re-entry in one callback.
  // The date advances on the 3D render loop, even after rotating back.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("#polar").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
  await settle(p);
  await p.locator('[data-stop="7"]').tap();
  await p.locator("#playYear").tap();
  await p.waitForFunction(() => {
    const day = +document.getElementById("bearDay").value;
    return day > 2 && day < 186;
  });
  await p.locator("#playYear").tap();
  console.log("Touch controls and post-rotation playback passed.");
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
    await iceFrequency(p);
    await timeline(p);
    await calendar(p);
    await inspectAnalysis(p);
    await habitat(p);
    await populations(p);
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await viewport(p, 1024, 768);
    await p.locator('nav a[href="#polar"]').click();
    await polarLayout(p, "desktop-polar-compact");
    await p.locator('nav a[href="#ice"]').click();
    await viewport(p, 768, 1024, "tablet");
    await expandedView(p);
    await p.close();
    await mobile(browser);
    await storyFlow(browser);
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
