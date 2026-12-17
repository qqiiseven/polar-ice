// Run after build.py. Set TEST_URL to check a deployed copy.
require("fs").mkdirSync("work", { recursive: true });
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  try {
    const p = await browser.newPage({
        viewport: { width: 1440, height: 980 },
        deviceScaleFactor: 1.7,
        reducedMotion: "reduce",
      }),
      errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    const get = (s) => p.locator(s),
      read = (s) => get(s).textContent(),
      click = (s) => get(s).click({ timeout: 4200 }),
      slider = (s, v) =>
        get(s).evaluate((el, v) => {
          el.value = v;
          el.dispatchEvent(new Event("input"));
        }, v);
    const base =
      process.env.TEST_URL ||
      pathToFileURL(process.cwd() + "/site/index.html").href;
    let res = await p.goto(base);
    console.log("Page", base, res?.status());
    await p.waitForSelector("#globe[data-ready]", { timeout: 9000 });
    await p.addStyleTag({
      content:
        "header{position:relative!important} *{transition:none!important}",
    });
    const snap = (s, name) =>
      get(s).screenshot({
        path: "work/" + name + ".png",
        animations: "disabled",
      });
    assert.match(await read("#amount"), /4.75/);
    assert.match(await read("#days"), /21.4/);
    await snap(".hero", "hero");
    await snap(".stage", "stage");
    await snap("#globe", "globe");
    await snap("#heat", "heat");
    await snap(".pair", "pair");
    await snap("#model", "model");
    await snap("#season", "season");
    await click('#snap [data-val="2012"]');
    assert.match(await read("#amount"), /3.57/);
    assert.match(await read("#hyv"), /2012/);
    assert.match(await read("#sameYear"), /142/);
    await click("#sameYear");
    assert.match(await read("#season"), /142/);
    await get("#reference").selectOption("2012");
    assert.match(await read("#delta"), /相同/);
    await click("#compare");
    await click("#locate");
    await p.waitForTimeout(350);
    await snap("#globe", "bay");
    await get("#globe").press("ArrowRight");
    await click("#plus");
    await click("#minus");
    await click("#reset");
    await click("#play");
    await p.waitForTimeout(760);
    await click("#play");
    assert(+(await get("#year").inputValue()) > 2012);
    await slider("#year", 1987);
    assert.match(await read("#season"), /缺测/);
    await slider("#hy", 2025);
    assert.match(await read("#season"), /162/);
    for (let [cut, n] of [
      [20, 28.6],
      [40, 22.7],
      [30, 21.4],
    ]) {
      await click('#cuts [data-val="' + cut + '"]');
      assert((await read("#days")).includes(n));
    }
    await click('#baymap [data-val="41"]');
    assert.match(await read("#bearChart"), /1119/);
    assert.match(await read("#projection"), /171/);
    await slider("#temp", 3);
    assert.match(await read("#projection"), /207/);
    await click('#fgroups [data-val="42"]');
    assert.match(await read("#projection"), /188/);
    assert.match(await read("#bearChart"), /618/);
    await snap("#model", "warm");
    assert.match(await read("#periodNote"), /提前约 18 天/);
    for (const v of [1, 1.5, 2, 2.5, 3, 3.5, 4]) {
      await slider("#temp", v);
      assert.equal(await read("#degree"), "+" + v + "°C");
    }
    await slider("#temp", 3);
    await get("#globe").scrollIntoViewIfNeeded();
    const box = await get("#globe").boundingBox();
    await p.mouse.move(box.x + 180, box.y + 285);
    await p.mouse.down();
    await p.mouse.move(box.x + 380, box.y + 290, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(520);
    assert.equal(await get("#globe").getAttribute("width"), "850");
    const series = await p.evaluate(async () => {
      const raw = JSON.stringify(
        ["extent", "daily", "ice", "scenario", "surveys"].map(
          (k) => window.POLAR[k],
        ),
      );
      return raw;
    });
    const local = JSON.parse(
      require("fs").readFileSync("site/polar.js", "utf8").trim().slice(13, -1),
    );
    assert.deepEqual(
      JSON.parse(series),
      ["extent", "daily", "ice", "scenario", "surveys"].map((k) => local[k]),
    );
    console.log("Numeric series match offline snapshot.");
    for (let width of [1440, 1024, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 840 });
      await p.waitForTimeout(200);
      const dw = await p.evaluate(() => document.documentElement.scrollWidth);
      console.log("width", width, dw);
      assert(dw <= width + 1);
      if (width === 390) {
        await snap(".hero", "phone");
        await snap(".stage", "small");
        await snap("#model", "mobilemodel");
      }
    }
    assert.equal(errors.length, 0);
    console.log("All checks passed.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
