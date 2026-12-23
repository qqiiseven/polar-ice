"use strict";
const $ = (id) => document.getElementById(id),
  { years, extent, daily, scenario } = POLAR;
const [winterBase, winterCurrent] = Array.from(
  $("sceneChoices").querySelectorAll("[data-record]"),
  (button) => Number(button.dataset.record),
);
let ix = 46,
  ref = years.indexOf(winterBase),
  compare = false,
  timer = null,
  hy = 2025,
  cut = 30,
  region = 41,
  temp = 2,
  exporting = location.search.includes("export");
if (exporting) document.documentElement.classList.add("export");
const dark = "#123d68",
  blue = "#087ae8",
  sky = "#64caf5",
  alt = "#e26d47",
  muted = "#466986",
  pale = "#d3e6f1";
let W, L, R, small, F;
const txt = (x, y, s, c = muted, size = F, anchor = "start", bold = 450) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" text-anchor="' +
  anchor +
  '" font-size="' +
  size +
  '" fill="' +
  c +
  '" font-weight="' +
  bold +
  '">' +
  s +
  "</text>";
const line = (x, y, a, b, c = pale, w = 1, d = "") =>
  '<line x1="' +
  x +
  '" y1="' +
  y +
  '" x2="' +
  a +
  '" y2="' +
  b +
  '" stroke="' +
  c +
  '" stroke-width="' +
  w +
  '" stroke-dasharray="' +
  d +
  '"/>';
const rect = (x, y, w, h, c, r = 0) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  c +
  '" rx="' +
  r +
  '"/>';
const dot = (x, y, c, r = 5) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  c +
  '" stroke="white" stroke-width="2"/>';
const path = (ps, c = blue, w = 3) =>
  '<polyline points="' +
  ps.map((v) => v.join(",")).join(" ") +
  '" stroke="' +
  c +
  '" stroke-width="' +
  w +
  '" stroke-linejoin="round" fill="none"/>';
function show(id, h, s, label, width = W) {
  $(id).innerHTML =
    '<svg role="img" aria-label="' +
    label +
    '" viewBox="0 0 ' +
    width +
    " " +
    h +
    '">' +
    s +
    "</svg>";
}
function group(id, opts, fn) {
  for (let [label, v] of opts) {
    const b = document.createElement("button");
    b.textContent = label;
    b.dataset.val = v;
    b.onclick = () => fn(v);
    $(id).append(b);
  }
}
function press(id, v) {
  for (const b of $(id).querySelectorAll("button"))
    b.setAttribute("aria-pressed", Number(b.dataset.val) === v);
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length,
  clamp = (x, l, h) => Math.max(l, Math.min(h, x));
function coords(id, e) {
  let g = $(id).querySelector("svg");
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(
    g.getScreenCTM().inverse(),
  );
}
const first = mean(extent.slice(0, 10)),
  last = mean(extent.slice(-10));
$("trend").innerHTML =
  "1979–1988 年，北极九月海冰范围平均为 <b>" +
  first.toFixed(2) +
  "</b> 百万平方千米。2016–2025 年降至 <b>" +
  last.toFixed(2) +
  "</b>，减少约 <b>" +
  ((1 - last / first) * 100).toFixed(1) +
  "%</b>。";

const icon = (n) =>
  '<svg aria-hidden="true" class="icon i-' +
  n +
  '"><use href="#i-' +
  n +
  '"/></svg>';
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
const rangePaint = (id) => {
  let el = $(id);
  el.style.setProperty(
    "--ratio",
    (100 * (el.value - el.min)) / (el.max - el.min) + "%",
  );
};
const tip = $("tooltip");
function inspectAt(e, label) {
  tip.textContent = label;
  tip.hidden = false;
  tip.style.left =
    clamp(
      e.clientX - tip.offsetWidth / 2,
      10,
      innerWidth - tip.offsetWidth - 10,
    ) + "px";
  tip.style.top = Math.max(6, e.clientY - tip.offsetHeight - 16) + "px";
}
const clearTip = () => {
  tip.hidden = true;
};
window.addEventListener("scroll", clearTip, { passive: true });
function scrub(id, inspect, select) {
  const el = $(id);
  let held = false;
  function pointer(e) {
    const pos = coords(id, e);
    const info = inspect(pos, e);
    if (info) inspectAt(e, info);
    else clearTip();
    if (held) select(pos, e);
  }
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    held = true;
    el.setPointerCapture(e.pointerId);
    pointer(e);
  });
  el.addEventListener("pointermove", pointer);
  el.addEventListener("pointerup", () => {
    held = false;
    clearTip();
  });
  el.addEventListener("pointercancel", () => {
    held = false;
    clearTip();
  });
  el.addEventListener("pointerleave", clearTip);
}
function historyPlot() {
  const w = Math.max(170, $("history").clientWidth),
    h = $("history").clientHeight || 48;
  const x = (i) => (i * w) / 46,
    y = (v) => 6 + ((h - 12) * (8 - v)) / 5;
  const pts = extent.map((v, i) => [x(i), y(v)]),
    mn = extent.indexOf(Math.min(...extent));
  const curve = pts.map((p) => p.join(",")).join(" ");
  const grad =
    '<defs><linearGradient id="seaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#188ef6" stop-opacity=".31"/><stop offset="100%" stop-color="#168beb" stop-opacity=".025"/></linearGradient><clipPath id="through"><rect width="' +
    x(ix) +
    '" height="' +
    h +
    '"/></clipPath></defs>';
  let s = grad;
  for (let j of [0, 11, 21, 33, 41, 46])
    s += line(x(j), 6, x(j), h, "#abc7df", 0.8, "2 4");
  s +=
    '<polygon points="0,' +
    h +
    " " +
    curve +
    " " +
    w +
    "," +
    h +
    '" fill="url(#seaFill)"/>' +
    path(pts, "#8bb5d5", 1.8) +
    '<g clip-path="url(#through)">' +
    path(pts, blue, 2.25) +
    "</g>";
  s += dot(x(mn), y(extent[mn]), "#ff8055", 4.5);
  if (compare)
    s +=
      line(x(ref), 2, x(ref), h, "#f77752", 1.6, "4 3") +
      dot(x(ref), y(extent[ref]), "#ff8055", 5);
  s +=
    line(x(ix), 4, x(ix), h, blue, 1.8) +
    '<circle cx="' +
    x(ix) +
    '" cy="' +
    y(extent[ix]) +
    '" r="10" fill="#0078ed24"/>' +
    dot(x(ix), y(extent[ix]), blue, 5.2);
  show("history", h, s, "北极九月月均海冰范围，单位万平方千米", w);
}
// Compare the magnitude in 10,000 km². Use familiar fractions only within 5% of their size.
const chinaLandArea = 960;
const landFractions = [[3, "三分之一"], [4, "四分之一"], [5, "五分之一"], [10, "十分之一"]];
function describeArea(change) {
  if (!change) return "";
  for (const [denominator, fraction] of landFractions) {
    const target = chinaLandArea / denominator;
    if (Math.abs(change - target) > target * 0.05) continue;
    const prefix = change < target ? "接近" : change > target ? "略大于" : "相当于";
    return prefix + "中国陆地面积的" + fraction + "。";
  }
  const percent = (100 * change / chinaLandArea).toFixed(1);
  return "约占中国陆地面积的 " + percent + "%。";
}
function selectYear(yr) {
  ix = yr - 1979;
  hy = yr;
  $("year").value = $("hy").value = yr;
  rangePaint("year");
  rangePaint("hy");
  $("stamp").textContent = yr + " 年 9 月平均海冰范围";
  $("amount").textContent = Math.round(extent[ix] * 100);
  $("current").textContent = yr;
  const base = compare ? ref : 0,
    d = extent[ix] - extent[base];
  const areaChange = Math.round(Math.abs(d) * 100);
  $("spaceDelta").textContent = ix === base
    ? yr + " 年 9 月，海冰范围为 " + Math.round(extent[ix] * 100) + " 万 km²。"
    : areaChange
      ? yr + " 年 9 月的海冰比 " + years[base] + " 年同期" + (d < 0 ? "少了 " : "多了 ") + areaChange + " 万 km²，"
      : yr + " 年 9 月与 " + years[base] + " 年同期持平。";
  $("spaceScale").textContent = describeArea(areaChange);
  $("vs").textContent = "较 " + years[base] + " 年同期";
  $("delta").className = d > 0 ? "up" : d < 0 ? "" : "flat";
  $("delta").innerHTML =
    (d ? icon(d < 0 ? "drop" : "rise") : "") +
    Math.abs((d / extent[base]) * 100).toFixed(1) +
    "%";
  $("delta").setAttribute(
    "aria-label",
    (d < 0 ? "减少" : d > 0 ? "增加" : "持平") + $("delta").textContent,
  );
  $("diff").innerHTML = compare
    ? "<i></i>仅 " + years[ref] + " 年有冰<i></i>仅 " + yr + " 年有冰"
    : "轻点海面查冰况";
  Globe.set(ix, ref, compare);
  press("snap", yr);
  historyPlot();
  season();
  highlight();
  window.dispatchEvent(new Event("atlas-year"));
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").innerHTML = icon("play");
  $("play").setAttribute("aria-label", "播放年份");
}
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (ix === 46) selectYear(1979);
  $("play").innerHTML = icon("pause");
  $("play").setAttribute("aria-label", "暂停播放");
  timer = setInterval(() => {
    if (ix < 46) selectYear(years[ix + 1]);
    if (ix === 46) stop();
  }, 570);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
function chooseYear(y) {
  stop();
  selectYear(y);
}
$("year").oninput = (e) => chooseYear(+e.target.value);
$("prev").onclick = () => chooseYear(years[(ix + 46) % 47]);
$("next").onclick = () => chooseYear(years[(ix + 1) % 47]);
for (const y of years) $("reference").add(new Option(y, y));
$("reference").value = years[ref];
$("reference").onchange = (e) => {
  ref = +e.target.value - 1979;
  chooseYear(years[ix]);
};
$("compare").onchange = (e) => {
  compare = e.target.checked;
  document.querySelector(".base").hidden = !compare;
  chooseYear(years[ix]);
  historyPlot();
};
group(
  "snap",
  [
    ["1979", 1979],
    ["1990", 1990],
    ["2000", 2000],
    ["2012 · 最低", 2012],
    ["2020", 2020],
    ["2025", 2025],
  ],
  chooseYear,
);
for (let b of $("snap").children) {
  b.style.left = (100 * (+b.dataset.val - 1979)) / 46 + "%";
  if (b.dataset.val === "2012") b.className = "min";
}
const yearAt = (p) =>
  clamp(
    Math.round((p.x * 46) / Math.max(170, $("history").clientWidth)),
    0,
    46,
  );
scrub(
  "history",
  (p) =>
    years[yearAt(p)] +
    " 年 9 月　" +
    Math.round(extent[yearAt(p)] * 100) +
    " 万 km²",
  (p) => chooseYear(years[yearAt(p)]),
);
$("sameYear").onclick = () => {
  chooseYear(years[ix]);
  if (location.hash === "#bay") $("bay").scrollIntoView();
  else location.hash = "bay";
};
new ResizeObserver(historyPlot).observe($("history"));

// Each row describes one activity in the illustrated scene, not a survival score.
// Both 3D views share activity labels and scenario thresholds.
const iceActivities = {
  bear: [
    ["岸边休息", "limited", "捕猎受限", "海冰退远了，熊在岸上难以伏击海豹。"],
    ["入水游泳", "limited", "捕猎受限", "冰上猎场变少，游到下一块冰也更耗能。"],
    ["观察冰缘", "mixed", "猎场零散", "浮冰可供落脚，但冰缝阻隔了猎场。"],
    ["冰面行走", "favorable", "利于捕猎", "大块浮冰让熊能在冰上搜寻海豹。"],
    ["俯身守候", "favorable", "利于捕猎", "有了稳定冰面，熊可以守在海豹呼吸孔旁。"],
  ],
  seal: [
    ["水中游动", "limited", "休息受限", "离水休息难。春季冰雪早融还可能破坏育幼雪穴。"],
    ["探头换气", "limited", "休息受限", "探头换气容易，但能上去休息的浮冰少。"],
    ["冰缘探头", "mixed", "需找浮冰", "冰隙方便换气，休息还得找稳固的浮冰。"],
    ["浮冰休息", "favorable", "利于休息", "浮冰能让海豹离开水面，休息和换毛。"],
    ["冰上警戒", "favorable", "利于休息", "稳固的冰面可供休息，春季挖育幼雪穴还需厚雪。"],
  ],
  beluga: [
    ["畅游海湾", "favorable", "换气方便", "白鲸用肺呼吸，水面开阔就不必找冰隙。"],
    ["浅水巡游", "favorable", "换气方便", "浮冰之间有大片水面，白鲸容易上浮呼吸。"],
    ["浮出换气", "favorable", "换气方便", "冰间水道畅通，白鲸可沿途上浮呼吸。"],
    ["穿行冰道", "mixed", "依赖冰隙", "水道相连时能上浮，冰缝合拢就可能受困。"],
    ["冰下潜游", "limited", "换气受限", "连片海冰挡住水面，白鲸要找到开口才能呼吸。"],
  ],
};
const iceScenes = [0, 1, 1, 2, 3].map((pose, band) => ({
  pose, band, balanced: false,
  bear: iceActivities.bear[band],
  seal: iceActivities.seal[band],
  beluga: iceActivities.beluga[band],
}));
const openWaterScene = {
  ...iceScenes[3], balanced: true,
  beluga: ["穿行冰道", "favorable", "换气方便", "示意场景中水道相连，白鲸可以沿途上浮换气。"],
};
// Match the displayed tenths. The calendar cutoff counts days independently.
function iceScene(percent) {
  if (percent == null) return null;
  const n = Math.round(percent * 10);
  if (n >= 600 && n <= 750) return openWaterScene;
  return iceScenes[n < 150 ? 0 : n < 360 ? 1 : n < 560 ? 2 : n < 800 ? 3 : 4];
}

// Both sliders edit the same hypothetical percentage. Null follows the date.
window.iceTrial = {
  value: null,
  set(percent, source) {
    const next = percent == null ? null : Math.round(percent * 10) / 10;
    if (this.value === next) return;
    this.value = next;
    window.dispatchEvent(new CustomEvent("atlas-trial", { detail: source }));
  },
};

function count(y) {
  let d = daily[y];
  return d.includes(null) ? null : d.filter((x) => x < cut).length;
}
const cal = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];

const winterDay = cal[11] + 9, summerDay = cal[6] + 5;
let dayIndex = winterDay,
  survey = 2;
const monthMid = (i) => (cal[i] + cal[i + 1]) / 2;
const shortCalendar = matchMedia("(min-width: 760px) and (max-height: 530px)");
const heatRowHeight = () => small ? 10 : shortCalendar.matches ? 5 : 8;
shortCalendar.addEventListener("change", heat);
function heat() {
  const dx = (R - L) / 365,
    top = 35,
    rh = heatRowHeight();
  let s = "",
    a = mean(Array.from({ length: 10 }, (_, i) => count(1989 + i))),
    b = mean(Array.from({ length: 10 }, (_, i) => count(2016 + i)));
  $("days").innerHTML =
    "<div><strong>+" +
    (b - a).toFixed(1) +
    '</strong> 天 / 年</div><div class="annualchange"><span>' +
    a.toFixed(1) +
    " 天</span>" +
    icon("arrow") +
    "<span>" +
    b.toFixed(1) +
    " 天</span></div>";
  $("threshold").textContent =
    "橙色虚线标出 " +
    cut +
    "% 阈值。切换阈值时，浅蓝色标出的少冰日随之变化，蓝色观测曲线保持不变。";
  const colors = [
    [235, 248, 255],
    [161, 224, 250],
    [66, 187, 237],
    [20, 128, 226],
    [5, 77, 176],
  ];
  const rgb = (v) => {
    if (v == null) return "#9aabba";
    const t = v / 25,
      k = Math.min(3, Math.floor(t));
    return (
      "rgb(" +
      colors[k]
        .map((c, i) => Math.round(c + (colors[k + 1][i] - c) * (t - k)))
        .join(",") +
      ")"
    );
  };
  const c = document.createElement("canvas");
  c.width = 365;
  c.height = 47;
  const g = c.getContext("2d");
  for (let i = 0; i < 12; i += small ? 2 : 1)
    s += txt(L + monthMid(i) * dx, 21, i + 1 + "月", muted, F - 2, "middle");
  years.forEach((year, j) => {
    daily[year].forEach((v, i) => {
      g.fillStyle = rgb(v);
      g.fillRect(i, j, 1, 1);
    });
    if ([0, 6, 11, 16, 21, 26, 31, 36, 41, 46].includes(j))
      s += txt(L - 14, top + (j + 0.5) * rh + 5, year, muted, F - 2, "end");
  });
  s +=
    '<image x="' +
    L +
    '" y="' +
    top +
    '" width="' +
    (R - L) +
    '" height="' +
    47 * rh +
    '" preserveAspectRatio="none" style="image-rendering:pixelated" href="' +
    c.toDataURL() +
    '"/>';
  for (let j = 0; j <= 47; j++)
    s += line(L, top + j * rh, R, top + j * rh, "#ffffff9e", 0.85);
  for (let m of cal)
    s += line(L + m * dx, top, L + m * dx, top + 47 * rh, "#ffffff7c", 1);
  s +=
    '<g id="activeRow"><rect x="' +
    (L - 1) +
    '" width="' +
    (R - L + 2) +
    '" height="' +
    rh +
    '" fill="none" stroke="#fa7647" stroke-width="2"/><path fill="#fa7647" d="M' +
    (R + 5) +
    "," +
    rh / 2 +
    'l8 -6 v12z"/></g>';
  s +=
    '<g id="activeCol">' +
    line(0, top, 0, top + rh * 47, "#073d7566", 2.8, "4 4") +
    line(0, top, 0, top + rh * 47, "#ffffffdf", 1.5, "4 4") +
    '<circle id="cursor" r="6.3" fill="#ff7141" stroke="white" stroke-width="2"/></g>';
  show(
    "heat",
    top + 47 * rh + 12,
    s,
    "哈德逊湾 47 年逐日海冰范围占冬季峰值的比例",
  );
  highlight();
}
function dateInfo(i, y, label = "") {
  const m = cal.findIndex((d) => d > i),
    v = daily[y][i];
  return (
    m +
    " 月 " +
    (i - cal[m - 1] + 1) +
    " 日　" +
    (v === null ? "缺测" : label + v.toFixed(1) + "%")
  );
}
function highlight() {
  const rh = heatRowHeight();
  if (!$("activeRow")) return;
  $("activeRow").setAttribute(
    "transform",
    "translate(0 " + (35 + (hy - 1979) * rh) + ")",
  );
  $("activeCol").setAttribute(
    "transform",
    "translate(" + (L + ((dayIndex + 0.5) * (R - L)) / 365) + " 0)",
  );
  $("cursor").setAttribute("cy", 35 + (hy - 1979 + 0.5) * rh);
  $("probe").textContent = dateInfo(dayIndex, hy);
  $("heatReading").textContent = hy + " 年 " + dateInfo(dayIndex, hy, "海冰占比 ");
}
function season() {
  const a = daily[hy],
    n = count(hy),
    x = (i) => L + ((i + 0.5) * (R - L)) / 365,
    y = (v) => 202 - v * 1.42;
  $("hyv").textContent = hy + " 年";
  $("hy").value = hy;
  rangePaint("hy");
  let s = txt(
    L,
    26,
    hy + " 年 · " + (n === null ? "有缺测，全年不计" : n + " 个少冰日"),
    dark,
    F + 3,
    "start",
    680,
  );
  s += txt(R, 26, "阈值 " + cut + "%", alt, F - 1, "end", 520);
  for (let t of [0, 50, 100])
    s +=
      line(L, y(t), R, y(t)) +
      txt(L - 11, y(t) + 5, t + "%", muted, F - 2, "end");
  let run = [],
    start = -1;
  for (let i = 0; i <= 365; i++) {
    const v = a[i];
    if (v != null && v < cut) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      s += rect(x(start - 0.5), 60, x(i) - x(start), 142, "#d6f0ff");
      start = -1;
    }
    if (v == null) {
      if (run.length) s += path(run);
      run = [];
      if (i < 365)
        s += rect(x(i - 0.5), 60, (R - L) / 365 + 0.2, 142, "#bbc9d4");
    } else run.push([x(i), y(v)]);
  }
  s += line(L, y(cut), R, y(cut), alt, 2, "7 5");
  s += line(x(dayIndex), 54, x(dayIndex), 202, "#326eaf9e", 1.7, "4 4");
  if (a[dayIndex] != null)
    s += dot(x(dayIndex), y(a[dayIndex]), "#ff7645", 6.5);
  for (let i = 0; i < 12; i += small ? 2 : 1)
    s += txt(x(monthMid(i)), 233, i + 1 + "月", muted, F - 2, "middle");
  show("season", 244, s, hy + " 年每日海冰比例，阈值 " + cut + "%，" +
    (n === null ? "全年有缺测" : n + " 个少冰日"));
}
group(
  "cuts",
  [20, 30, 40].map((n) => [n + "%", n]),
  (v) => {
    cut = v;
    window.dispatchEvent(new Event("atlas-cut"));
    press("cuts", cut);
    heat();
    season();
  },
);
function chooseDay(y, d = dayIndex) {
  stop();
  dayIndex = d;
  if (y !== years[ix]) selectYear(clamp(y, 1979, 2025));
  else {
    highlight();
    season();
    window.dispatchEvent(new Event("atlas-day"));
  }
}
$("hy").oninput = (e) => chooseDay(+e.target.value);
$("earlier").onclick = () => chooseDay(hy === 1979 ? 2025 : hy - 1);
$("later").onclick = () => chooseDay(hy === 2025 ? 1979 : hy + 1);
const dayAt = (p) => clamp(Math.floor(((p.x - L) * 365) / (R - L)), 0, 364),
  rowAt = (p) => 1979 + clamp(Math.floor((p.y - 35) / heatRowHeight()), 0, 46);
scrub(
  "heat",
  (p) => rowAt(p) + " 年 " + dateInfo(dayAt(p), rowAt(p)),
  (p) => chooseDay(rowAt(p), dayAt(p)),
);
$("heat").addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const change = {
    ArrowLeft: [0, -1], ArrowRight: [0, 1],
    ArrowUp: [-1, 0], ArrowDown: [1, 0],
  }[event.key];
  if (!change) return;
  event.preventDefault();
  clearTip();
  chooseDay(clamp(hy + change[0], years[0], years.at(-1)), clamp(dayIndex + change[1], 0, 364));
});
scrub(
  "season",
  (p) => dateInfo(dayAt(p), hy),
  (p) => chooseDay(hy, dayAt(p)),
);
const regions = [
    ["西部", 42],
    ["南部", 41],
  ],
  regionName = () => (region === 42 ? "西部" : "南部");
for (const id of ["baymap", "groups", "fgroups"])
  group(id, regions, (n) => {
    region = n;
    window.dispatchEvent(new Event("atlas-region"));
    bear();
    future();
  });
const pins = $("baymap").querySelectorAll("button");
pins[0].style.cssText = "left:27%;top:49%";
pins[1].style.cssText = "left:65%;top:76%";
$("baymap").insertAdjacentHTML(
  "beforeend",
  '<span class="geo">哈德逊湾</span><span class="mapcap">CANADA</span>',
);
function bear() {
  for (const id of ["baymap", "groups", "fgroups"]) press(id, region);
  const data = POLAR.surveys[region],
    [yr, v, a, b] = data[survey];
  $("bearTitle").textContent = regionName() + " · " + yr + " 年估计";
  $("bearCount").innerHTML = "<strong>" + v + "</strong> 只";
  $("bounds").innerHTML =
    "<span>95% 置信区间</span><b>" + a + " – " + b + " 只</b>";
  const x = (n) => 91 + (430 * n) / 1500;
  let s = rect(0, 3 + survey * 79, 550, 75, "#ecf7ff", 12);
  for (let k = 0; k <= 1500; k += 500)
    s +=
      line(x(k), 8, x(k), 232, pale, 1.15, "4 5") +
      txt(x(k), 260, k, muted, 15, "middle");
  data.forEach(([yr, v, a, b], j) => {
    const y = 44 + j * 79,
      c = j === survey ? blue : "#6aa9cc";
    s +=
      '<g class="confidence" role="button" tabindex="0" data-sample="' +
      j +
      '" aria-label="查看 ' +
      yr +
      ' 年调查" aria-pressed="' +
      (j === survey) +
      '">' +
      rect(0, y - 41, 550, 77, "transparent", 9);
    s +=
      txt(81, y + 5, yr + " ", dark, 16, "end", 600) +
      line(x(a), y, x(b), y, c, 4) +
      line(x(a), y - 6, x(a), y + 6, c, 2) +
      line(x(b), y - 6, x(b), y + 6, c, 2) +
      dot(x(v), y, c, 7);
    s +=
      txt(x(v), y - 13, v + " ", dark, 18, "middle", 680) +
      txt(x(a), y + 22, a + " ", muted, 15, "middle") +
      txt(x(b), y + 22, b + " ", muted, 15, "middle") +
      "</g>";
  });
  show("bearChart", 267, s, "三次调查数量估计和置信区间", 550);
  $("bearNote").textContent =
    region === 42
      ? "西部的三次调查估计依次降低。专家组认为，2011 至 2021 年间该种群很可能减少。"
      : "南部的点估计先降后升，置信区间较宽。专家组认为，2012 至 2021 年间该种群可能保持稳定。";
}
function selectSurvey(e) {
  const el = e.target.closest("[data-sample]");
  if (!el) return;
  survey = +el.dataset.sample;
  chooseYear(
    survey === 0 ? (region === 42 ? 2011 : 2012) : survey === 1 ? 2016 : 2021,
  );
  bear();
  if (e.type === "keydown")
    $("bearChart").querySelectorAll("g")[survey].focus();
}
$("bearChart").onclick = selectSurvey;
$("bearChart").onkeydown = (e) => {
  if (["Enter", " "].includes(e.key)) {
    e.preventDefault();
    selectSurvey(e);
  }
};

let wheelId = 0,
  visibleDates;
function updateWheel(row) {
  cancelAnimationFrame(wheelId);
  if (reduce.matches || !visibleDates) {
    visibleDates = row.slice(4);
    wheel(row);
    return;
  }
  const start = performance.now(),
    from = visibleDates.slice();
  const step = (now) => {
    const t = 1 - Math.pow(1 - clamp((now - start) / 390, 0, 1), 3);
    visibleDates = from.map((v, i) => v + (row[4 + i] - v) * t);
    wheel([...row.slice(0, 4), ...visibleDates]);
    if (t < 1) wheelId = requestAnimationFrame(step);
  };
  wheelId = requestAnimationFrame(step);
}
function wheel(row) {
  const angle = (d) => 2 * Math.PI * (d / 365 - 0.25),
    xy = (r, d) => [193 + r * Math.cos(angle(d)), 193 + r * Math.sin(angle(d))];
  const arc = (r, start, end, color, w) =>
    '<path d="M' +
    xy(r, start).join(",") +
    " A" +
    r +
    " " +
    r +
    " 0 " +
    (end - start > 182.5 ? 1 : 0) +
    " 1 " +
    xy(r, end).join(",") +
    '" fill="none" stroke="' +
    color +
    '" stroke-width="' +
    w +
    '"/>';
  let s =
    '<defs><linearGradient id="cold" x2=".65" y2="1"><stop stop-color="#78d9fa"/><stop offset="1" stop-color="#0071dc"/></linearGradient><linearGradient id="warm" x2=".2" y2="1"><stop stop-color="#ff7856"/><stop offset="1" stop-color="#ffd18b"/></linearGradient></defs>';
  s +=
    '<circle cx="193" cy="193" r="131" fill="none" stroke="url(#cold)" stroke-width="38"/>' +
    arc(131, row[4] - 1, row[5] - 1, "url(#warm)", 38);
  for (let d = 0; d < 365; d += 5)
    s += line(...xy(154, d), ...xy(158, d), "#aac6da", 1.2);
  for (let m = 0; m < 12; m++) {
    let p = xy(176, monthMid(m));
    s +=
      line(...xy(111, cal[m]), ...xy(151, cal[m]), "#ffffffbb", 1.5) +
      txt(p[0], p[1] + 5, m + 1 + "月", muted, 13, "middle", 520);
  }
  for (let d of row.slice(4)) s += dot(...xy(131, d - 1), "#f77b51", 7);
  s +=
    txt(193, 150, regionName() + " · 偏差校正", muted, 14, "middle", 550) +
    txt(193, 214, Math.round(row[2]), dark, 64, "middle", 650) +
    txt(193, 242, "天连续薄冰或无冰", muted, 14, "middle", 520);
  show("wheel", 386, s, "蓝色冰期与橙色薄冰或无冰时段", 386);
}
function calendarChange() {
  const base = scenario[region][1],
    cur = scenario[region][(temp - 1) * 2];
  const x = (d) => 68 + ((d - 120) * 522) / 277;
  let s = "";
  for (let [i, d] of [
    120, 151, 181, 212, 243, 273, 304, 334, 365, 396,
  ].entries()) {
    s +=
      line(x(d), 36, x(d), 127, pale) +
      txt(
        x(d),
        23,
        i === 8 ? "次年1月" : ((i + 4) % 12) + 1 + "月",
        muted,
        13,
        "middle",
      );
  }
  for (let [j, r] of [base, cur].entries()) {
    let y = 43 + 44 * j;
    s +=
      txt(56, y + 21, "+" + r[0] + "°C", muted, 14, "end", 530) +
      rect(68, y, 522, 33, "#f2f7fc", 8) +
      rect(x(r[4]), y, x(r[5]) - x(r[4]), 33, j ? blue : "#4f94c7", 8) +
      txt(
        (x(r[4]) + x(r[5])) / 2,
        y + 22,
        "约 " + Math.round(r[2]) + " 天",
        "white",
        15,
        "middle",
        700,
      );
  }
  show("period", 133, s, "偏差校正后的退冰与结冰日期变化", 615);
  const change = (a, b) =>
    Math.abs(a - b) < 0.5
      ? "基本不变"
      : (a > b ? "推后" : "提前") + "约 " + Math.round(Math.abs(a - b)) + " 天";
  $("periodNote").textContent =
    temp === 1.5
      ? "已选中 +1.5°C 基准组，拖动滑块可与其他升温水平对比。"
      : "与 +1.5°C 组相比，退冰" +
        change(cur[4], base[4]) +
        "，结冰" +
        change(cur[5], base[5]) +
        "。";
}
function future() {
  const a = scenario[region],
    idx = Math.round(2 * (temp - 1)),
    [t, n, bc, wm] = a[idx],
    x = (i) => L + (i * (R - L)) / 6,
    y = (v) => 292 - (v - 120) * 1.53;
  $("temp").value = t;
  rangePaint("temp");
  press("ticks", t);
  $("degree").textContent = "+" + t + "°C";
  // Compare adjacent simulated groups, including the lowest slider position.
  const higher = a[Math.max(idx, 1)];
  const lower = a[Math.max(idx - 1, 0)];
  $("actionCase").textContent =
    "模型中，全球升温幅度从 " + lower[0] + "°C 增至 " + higher[0] +
    "°C，哈德逊湾" + regionName() + "的连续薄冰或无冰期";
  $("actionDays").textContent =
    "延长约 " + Math.round(higher[2] - lower[2]) + " 天";
  $("projection").innerHTML =
    "连续薄冰或无冰期　<span>偏差校正 <b>" +
    Math.round(bc) +
    "</b> 天</span><span>模型加权 <b>" +
    Math.round(wm) +
    "</b> 天</span>";
  $("modelNote").textContent =
    "哈德逊湾" +
    regionName() +
    " · 该组共 " +
    n +
    " 个模拟年份。点击曲线切换升温水平。";
  updateWheel(a[idx]);
  calendarChange();
  window.dispatchEvent(new CustomEvent("atlas-freeze", { detail: a[idx][5] }));
  let s = txt(L, 23, "天", muted, F - 1);
  for (let k = 120; k <= 280; k += 40)
    s += line(L, y(k), R, y(k)) + txt(L - 10, y(k) + 5, k, muted, F - 2, "end");
  s += line(x(idx), 42, x(idx), 292, "#7293b0", 1.8, "6 4");
  for (let [j, c] of [
    [2, blue],
    [3, alt],
  ]) {
    s += path(
      a.map((r, i) => [x(i), y(r[j])]),
      c,
      3.5,
    ).replace(
      "<polyline",
      j === 3 ? '<polyline stroke-dasharray="9 5"' : "<polyline",
    );
    a.forEach((r, i) => {
      s += dot(x(i), y(r[j]), c, i === idx ? 8 : 5);
    });
  }
  a.forEach(([t], i) => {
    s += txt(
      x(i),
      324,
      "+" + t + "°C",
      i === idx ? blue : muted,
      small ? 15 : F - 1,
      "middle",
      i === idx ? 700 : 450,
    );
  });
  const pos = clamp(x(idx), L + 105, R - 80);
  s +=
    txt(pos - 6, 25, bc.toFixed(1), blue, F + 2, "end", 680) +
    txt(pos + 6, 25, wm.toFixed(1), alt, F + 2, "start", 680);
  show("model", 340, s, regionName() + "随全球升温变化的连续天数");
}
function setTemp(t) {
  if (temp === t) return;
  temp = t;
  future();
}
group(
  "ticks",
  scenario[region].map(([t]) => ["+" + t + "°", t]),
  setTemp,
);
$("temp").oninput = (e) => setTemp(+e.target.value);
const modelAt = (p) => clamp(Math.round((6 * (p.x - L)) / (R - L)), 0, 6);
scrub(
  "model",
  (p) => {
    const [t, , b, w] = scenario[region][modelAt(p)];
    return (
      "+" +
      t +
      "°C　偏差校正 " +
      b.toFixed(1) +
      " 天 · 加权 " +
      w.toFixed(1) +
      " 天"
    );
  },
  (p) => setTemp(1 + 0.5 * modelAt(p)),
);
function layout() {
  small = !exporting && innerWidth < 760;
  W = small ? 540 : 1080;
  L = small ? 61 : 72;
  R = W - (small ? 36 : 42);
  F = small ? 18 : 17;
  press("cuts", cut);
  heat();
  historyPlot();
  season();
  bear();
  future();
}
layout();
selectYear(2025);
window.addEventListener("resize", () => {
  if (small !== (!exporting && innerWidth < 760)) layout();
});

function wheelRead(e) {
  const { x, y } = coords("wheel", e),
    r = Math.hypot(x - 193, y - 193);
  if (r < 94 || r > 191) {
    clearTip();
    return;
  }
  let d =
    1 +
    Math.floor(((Math.atan2(y - 193, x - 193) / Math.PI / 2 + 1.25) % 1) * 365);
  const row = scenario[region][(temp - 1) * 2];
  const month = cal.findIndex((v) => v >= d);
  const result =
    (d >= row[4] && d <= row[5]) || d + 365 <= row[5]
      ? "薄冰或无冰"
      : "冰厚 ≥ 10 cm";
  inspectAt(
    e,
    month + " 月 " + (d - cal[month - 1]) + " 日 · " + result + "（模拟均值）",
  );
}
$("wheel").addEventListener("pointermove", wheelRead);
$("wheel").addEventListener("pointerdown", wheelRead);
$("wheel").addEventListener("pointerleave", clearTip);

const navbar = document.querySelector("header"),
  chapters = navbar.querySelector("nav"),
  links = [...chapters.querySelectorAll("a")];
let currentChapter;
function positionChapter() {
  if (!currentChapter || !currentChapter.offsetWidth) return;
  chapters.style.setProperty("--tab-x", currentChapter.offsetLeft + "px");
  chapters.style.setProperty("--tab-width", currentChapter.offsetWidth + "px");
}
function follow() {
  const target =
    links
      .filter(
        (a) =>
          document.querySelector(a.hash).getBoundingClientRect().top <=
          innerHeight * 0.35,
      )
      .at(-1) || links[0];
  navbar.classList.toggle("frost", scrollY > 15);
  if (timer && $("bay").getBoundingClientRect().top < innerHeight * 0.35) stop();
  if (target === currentChapter) return;
  currentChapter = target;
  links.forEach((a) => {
    a.classList.toggle("active", a === target);
    if (a === target) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  });
  positionChapter();
}
follow();
const chapterLayout = new ResizeObserver(positionChapter);
chapterLayout.observe(chapters);
links.forEach((link) => chapterLayout.observe(link));
window.addEventListener("scroll", follow, { passive: true });
const sources = $("sources");
function info() {
  stop();
  clearTip();
  if (!sources.open) sources.showModal();
}
for (const b of document.querySelectorAll("[data-info]")) b.onclick = info;
$("dismiss").onclick = () => sources.close();
sources.onclick = (e) => {
  if (e.target === sources) sources.close();
};
for (const a of sources.querySelectorAll("a")) {
  a.target = "_blank";
  a.rel = "noreferrer";
}
if (location.hash === "#sources") info();
function expand() {
  const yes = document.body.classList.toggle("immersive");
  $("expand").innerHTML = icon(yes ? "shrink" : "expand");
  $("expand").title = yes ? "退出大图" : "放大地图视图";
  $("expand").setAttribute("aria-label", $("expand").title);
  if (yes) window.scrollTo({ top: 0, behavior: "instant" });
}
$("expand").onclick = expand;
document.addEventListener("keydown", (e) => {
  if (sources.open) return;
  if (e.key === "Escape" && document.body.classList.contains("immersive"))
    expand();
  if (
    (e.target === document.body || e.target === $("globe")) &&
    scrollY < 150 &&
    e.code === "Space"
  ) {
    e.preventDefault();
    $("play").click();
  }
});
// An optional, locally synthesized ocean wash. Nothing plays on page load.
let audio, volume;
$("sound").onclick = async () => {
  const el = $("sound"),
    on = el.getAttribute("aria-pressed") !== "true";
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    volume = audio.createGain();
    volume.gain.value = 0;
    volume.connect(audio.destination);
    const noise = audio.createBuffer(
      2,
      Math.floor(audio.sampleRate * 7),
      audio.sampleRate,
    );
    for (let j = 0; j < 2; j++) {
      let arr = noise.getChannelData(j),
        prev = 0;
      for (let i = 0; i < arr.length; i++) {
        prev = (prev + 0.018 * (Math.random() * 2 - 1)) / 1.018;
        arr[i] = prev * 3;
      }
    }
    const wave = audio.createBufferSource();
    wave.buffer = noise;
    wave.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 750;
    const swell = audio.createOscillator();
    swell.frequency.value = 0.11;
    const size = audio.createGain();
    size.gain.value = 490;
    swell.connect(size).connect(filter.frequency);
    swell.start();
    const amp = audio.createGain();
    amp.gain.value = 0.56;
    const mod = audio.createGain();
    mod.gain.value = 0.36;
    swell.connect(mod).connect(amp.gain);
    wave.connect(filter).connect(amp).connect(volume);
    wave.start();
  }
  if (on) await audio.resume();
  volume.gain.setTargetAtTime(on ? 0.29 : 0, audio.currentTime, 0.23);
  el.setAttribute("aria-pressed", on);
  el.setAttribute("aria-label", on ? "关闭海浪环境音" : "开启海浪环境音");
  if (!on)
    setTimeout(() => {
      if (el.getAttribute("aria-pressed") === "false") audio.suspend();
    }, 1300);
};

// Export uses the exact canvas camera, year selection and source series.
let saveNotice;
$("save").onclick = async () => {
  stop();
  const globe = $("globe"),
    notice = $("mapAction");
  clearTimeout(saveNotice);
  notice.hidden = false;
  notice.textContent = "正在生成海冰图…";
  try {
    for (let i = 0; i < 30 && (!globe.dataset.ready || globe.width < 1000); i++)
      await new Promise((done) => setTimeout(done, 60));
    if (!globe.dataset.ready) throw Error("Globe is loading");
    const image = document.createElement("canvas");
    image.width = 2160;
    image.height = 1350;
    const c = image.getContext("2d");
    c.scale(1.5, 1.5);
    const grad = c.createLinearGradient(0, 0, 1440, 900);
    grad.addColorStop(0, "#f8fcff");
    grad.addColorStop(1, "#c2e6ff");
    c.fillStyle = grad;
    c.fillRect(0, 0, 1440, 900);
    function write(v, x, y, size, color = dark, bold = 500, align = "left") {
      c.fillStyle = color;
      c.font =
        bold +
        " " +
        size +
        'px "Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif';
      c.textAlign = align;
      c.fillText(v, x, y);
    }
    write("极地档案    /    POLAR ATLAS", 84, 84, 19, blue, 650);
    const isFrequency = Globe.getMode() === "frequency";
    if (isFrequency) {
      write("九月海冰频率", 80, 200, 71, dark, 740);
      write("1979 — 2025 年   /   共 47 年", 84, 263, 27, muted);
      const sample = Globe.getInspection();
      if (sample?.kind === "ocean") {
        write($("pointCoords").textContent, 84, 339, 24, muted);
        write(
          sample.series.filter(Boolean).length + " / 47 年有冰",
          84,
          442,
          65,
          blue,
          680,
        );
      } else write("同一网格中有海冰的年份数", 84, 368, 26, muted);
      for (let i = 1; i <= 47; i++) {
        c.fillStyle = Globe.frequencyColor(i);
        c.fillRect(85 + (i - 1) * 10, 528, 10.1, 20);
      }
      write("1 年", 85, 586, 19, muted);
      write("47 年", 555, 586, 19, muted, 500, "right");
      write("零次覆盖保留原底色", 85, 628, 18, muted);
    } else {
      write(years[ix] + " 年 9 月", 80, 215, 76, dark, 750);
      write("北极海冰范围", 84, 276, 28, muted);
      write(Math.round(extent[ix] * 100) + "", 78, 424, 135, "#0064d7", 700);
      write("万 km²", 335, 418, 34);
      let r = compare ? ref : 0,
        delta = extent[ix] - extent[r];
      write(
        "较 " +
          years[r] +
          " 年同期" +
          (delta === 0
            ? "持平"
            : (delta < 0 ? "减少 " : "增加 ") +
              Math.abs((delta / extent[r]) * 100).toFixed(1) +
              "%"),
        86,
        496,
        31,
        delta < 0 ? "#d95032" : "#03867e",
        600,
      );
    }
    c.drawImage(globe, 677, 2, 674, 674);
    if (!isFrequency) {
      const keys = compare
        ? [
            ["white", "两年都有海冰"],
            ["#ff845f", "仅 " + years[ref] + " 年有冰"],
            ["#46e0ba", "仅 " + years[ix] + " 年有冰"],
          ]
        : [
            ["white", "九月海冰"],
            ["#bbd6e8", "陆地"],
            ["#156dbd", "海洋"],
          ];
      keys.forEach(([color, t], i) => {
        c.beginPath();
        c.arc(96, 586 + 34 * i, 8, 0, Math.PI * 2);
        c.fillStyle = color;
        c.fill();
        c.strokeStyle = "#7ea7cc";
        c.lineWidth = 0.9;
        c.stroke();
        write(t, 118, 593 + 34 * i, 19, muted);
      });
    }
    write("全北极九月海冰范围趋势", 85, 682, 16, muted);
    const px = (i) => 88 + (i * 1265) / 46,
      py = (v) => 785 - (v - 3) * 18;
    c.lineWidth = 3;
    c.strokeStyle = blue;
    c.beginPath();
    extent.forEach((n, i) => c.lineTo(px(i), py(n)));
    c.stroke();
    for (let i of [ix, ...(compare && ref !== ix ? [ref] : [])]) {
      c.beginPath();
      c.fillStyle = i === ix ? blue : "#ff754b";
      c.arc(px(i), py(extent[i]), 8, 0, Math.PI * 2);
      c.fill();
    }
    for (let i of [0, 11, 21, 33, 46])
      write(String(years[i]), px(i), 813, 19, muted, 550, "center");
    write("NSIDC Sea Ice Index v4   ·   Natural Earth", 84, 862, 17, muted);
    write("qqiiseven.github.io/polar-ice/", 1358, 862, 17, blue, 550, "right");
    const link = document.createElement("a"),
      blob = await new Promise((done) => image.toBlob(done, "image/png"));
    link.href = URL.createObjectURL(blob);
    link.download = isFrequency
      ? "Polar-Atlas-frequency-1979-2025.png"
      : "Polar-Atlas-" +
        years[ix] +
        (compare ? "-vs-" + years[ref] : "") +
        ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    notice.textContent = "海冰图已生成";
  } catch {
    notice.textContent = "请在地球完成加载后重试";
  }
  saveNotice = setTimeout(() => (notice.hidden = true), 2200);
};
