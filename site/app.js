"use strict";
const $ = (id) => document.getElementById(id),
  { years, extent, daily, scenario } = POLAR;
let ix = 46,
  ref = 0,
  compare = true,
  timer = null,
  hy = 2025,
  cut = 30,
  region = 42,
  temp = 2,
  exporting = location.search.includes("export");
if (exporting) document.documentElement.classList.add("export");
const dark = "#124976",
  blue = "#096fae",
  sky = "#48b4df",
  alt = "#565abb",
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
function historyPlot() {
  let x = (i) => L + ((R - L) * i) / 46,
    y = (a) => 250 - (a - 3) * 39,
    s = "";
  for (let k = 3; k <= 8; k++)
    s += line(L, y(k), R, y(k)) + txt(L - 12, y(k) + 6, k, muted, F, "end");
  for (let i of small
    ? [0, 11, 21, 33, 46]
    : [0, 6, 11, 16, 21, 26, 33, 41, 46])
    s += txt(x(i), 284, years[i], muted, F, "middle");
  s += path(
    extent.map((v, i) => [x(i), y(v)]),
    blue,
    3.5,
  );
  if (compare)
    s +=
      line(x(ref), 36, x(ref), 250, alt, 2, "5 4") +
      dot(x(ref), y(extent[ref]), alt, 6);
  s +=
    line(x(ix), 38, x(ix), 250, blue, 1.8) + dot(x(ix), y(extent[ix]), blue, 7);
  let k = clamp(x(ix), L + 45, R - 45);
  s += txt(
    k,
    24,
    years[ix] + "  /  " + extent[ix].toFixed(2),
    dark,
    F + 2,
    "middle",
    700,
  );
  show("history", 302, s, "北极九月月均海冰范围，1979 至 2025 年");
}
function selectYear(y) {
  ix = y - 1979;
  $("year").value = y;
  hy = y;
  $("hy").value = y;
  $("stamp").textContent = y + " 年 9 月";
  $("amount").innerHTML = extent[ix].toFixed(2) + "<span>百万平方千米</span>";
  let change = extent[ix] - extent[ref];
  $("delta").textContent = compare
    ? "相较 " +
      years[ref] +
      " 年" +
      (change === 0
        ? "，范围相同"
        : (change < 0 ? "减少 " : "增加 ") +
          Math.abs((100 * change) / extent[ref]).toFixed(1) +
          "%")
    : "所选年份的九月平均海冰范围";
  $("diff").innerHTML = compare
    ? '<i class="key" style="background:#53b5ec"></i> 仅对照年有冰　<i class="key" style="background:#6ee7e6"></i> 仅所选年有冰'
    : "白色代表所选年份的九月海冰。";
  Globe.set(ix, ref, compare);
  press("snap", y);
  historyPlot();
  season();
  highlight();
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "▶ 播放";
}
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (ix === 46) selectYear(1979);
  $("play").textContent = "Ⅱ 暂停";
  timer = setInterval(() => {
    selectYear(years[ix + 1]);
    if (ix === 46) stop();
  }, 460);
};
$("year").oninput = (e) => {
  stop();
  selectYear(+e.target.value);
};
for (let y of years) $("reference").add(new Option(y, y));
$("reference").onchange = (e) => {
  ref = +e.target.value - 1979;
  $("compare").checked = compare = true;
  selectYear(years[ix]);
};
$("compare").onchange = (e) => {
  compare = e.target.checked;
  selectYear(years[ix]);
};
group(
  "snap",
  [
    ["1979", 1979],
    ["2000", 2000],
    ["2012 · 最低", 2012],
    ["2025", 2025],
  ],
  (y) => {
    stop();
    selectYear(y);
  },
);
$("history").onclick = (e) => {
  stop();
  selectYear(
    1979 +
      clamp(Math.round(((coords("history", e).x - L) / (R - L)) * 46), 0, 46),
  );
};
function count(y) {
  let d = daily[y];
  return d.includes(null) ? null : d.filter((x) => x < cut).length;
}
const cal = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
function heat() {
  let rh = small ? 9 : 8,
    dx = (R - L) / 365,
    s = "",
    top = 36;
  const avg = (start) =>
    mean(Array.from({ length: 10 }, (_, i) => count(start + i)));
  let a = avg(1989),
    b = avg(2016);
  $("days").innerHTML =
    "从 1989–1998 年到 2016–2025 年，年均少冰日从 <b>" +
    a.toFixed(1) +
    "</b> 天增至 <b>" +
    b.toFixed(1) +
    "</b> 天，多了 <b>" +
    (b - a).toFixed(1) +
    "</b> 天。";
  for (let m = 0; m < 12; m++)
    s += txt(
      L + ((cal[m] + cal[m + 1]) / 2) * dx,
      23,
      m + 1 + "月",
      muted,
      small ? 16 : F,
      "middle",
    );
  const rgb = (v) =>
    v === null
      ? "#8999a7"
      : "rgb(" +
        [9, 98, 166]
          .map((k, i) => Math.round(k + (([233, 248, 255][i] - k) * v) / 100))
          .join(",") +
        ")";
  let c = document.createElement("canvas");
  c.width = 365;
  c.height = 47;
  let g = c.getContext("2d");
  years.forEach((year, j) => {
    daily[year].forEach((v, i) => {
      g.fillStyle = rgb(v);
      g.fillRect(i, j, 1, 1);
    });
    if ([0, 6, 11, 16, 21, 26, 31, 36, 41, 46].includes(j))
      s += txt(L - 10, top + (j + 0.5) * rh + 6, year, muted, F, "end");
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
    s += line(L, top + j * rh, R, top + j * rh, "#ffffff99", 0.6);
  for (let m of cal)
    s += line(L + m * dx, top, L + m * dx, top + 47 * rh, "#ffffff77", 1);
  s +=
    '<rect id="activeRow" x="' +
    L +
    '" width="' +
    (R - L) +
    '" height="' +
    rh +
    '" fill="none" stroke="#134472" stroke-width="2"/>';
  show(
    "heat",
    top + 47 * rh + 5,
    s,
    "哈德逊湾 47 年逐日海冰范围占冬季峰值的比例",
  );
  highlight();
}
function highlight() {
  if ($("activeRow"))
    $("activeRow").setAttribute("y", 36 + (hy - 1979) * (small ? 9 : 8));
}
$("sameYear").onclick = () => {
  stop();
  selectYear(years[ix]);
};
function season() {
  const d = count(years[ix]);
  $("sameYear").textContent =
    years[ix] +
    " 年哈德逊湾　" +
    (d === null ? "有缺测" : d + " 个少冰日（< " + cut + "%）") +
    " ↓";
  const a = daily[hy],
    n = count(hy),
    x = (d) => L + (d * (R - L)) / 365,
    y = (p) => 204 - 1.44 * p;
  $("hyv").textContent = hy + " 年";
  let s = txt(
    L,
    26,
    hy + " 年　" + (n === null ? "有缺测，全年不计" : n + " 个少冰日"),
    dark,
    F + 3,
    "start",
    650,
  );
  for (let t of [0, 50, 100])
    s +=
      line(L, y(t), R, y(t)) +
      txt(L - 8, y(t) + 5, t + "%", muted, F - 1, "end");
  let run = [];
  a.forEach((v, i) => {
    if (v === null) {
      s += path(run);
      run = [];
      s += rect(x(i), 60, x(1) - L + 0.1, 144, "#d6dfe7");
    } else {
      if (v < cut) s += rect(x(i), 60, x(1) - L + 0.3, 144, "#bcdef6");
      run.push([x(i), y(v)]);
    }
  });
  s += path(run);
  s +=
    line(L, y(cut), R, y(cut), alt, 2, "6 4") +
    txt(R, 25, "虚线为 " + cut + "% 阈值", alt, F, "end");
  for (let m = 0; m < 12; m++)
    s += txt(
      x((cal[m] + cal[m + 1]) / 2),
      232,
      m + 1 + "月",
      muted,
      small ? 16 : F,
      "middle",
    );
  show("season", 244, s, "选中年份的逐日曲线和少冰日阴影");
}
group(
  "cuts",
  [20, 30, 40].map((x) => [x + "%", x]),
  (v) => {
    cut = v;
    press("cuts", v);
    heat();
    season();
  },
);
$("hy").oninput = (e) => {
  stop();
  hy = +e.target.value;
  highlight();
  season();
};
$("heat").onclick = (e) => {
  stop();
  hy =
    1979 +
    clamp(Math.floor((coords("heat", e).y - 36) / (small ? 9 : 8)), 0, 46);
  $("hy").value = hy;
  highlight();
  season();
};

const regions = [
    ["西部", 42],
    ["南部", 41],
  ],
  regionName = () => (region === 42 ? "西部" : "南部");
for (let id of ["baymap", "groups", "fgroups"])
  group(id, regions, (v) => {
    region = v;
    bear();
    future();
  });
const labels = $("baymap").children;
labels[0].style.cssText = "left:30%;top:49%";
labels[1].style.cssText = "left:65%;top:79%";
$("baymap").insertAdjacentHTML(
  "beforeend",
  '<span class="geo" style="left:57%;top:33%">哈德逊湾</span>',
);
function bear() {
  for (let id of ["baymap", "groups", "fgroups"]) press(id, region);
  $("bearTitle").textContent =
    "哈德逊湾" + regionName() + "北极熊数量估计（只）";
  const x = (n) => 98 + (n * 434) / 1500;
  let s = "";
  for (let n = 0; n <= 1500; n += 500)
    s += line(x(n), 12, x(n), 220) + txt(x(n), 245, n, muted, 18, "middle");
  POLAR.surveys[region].forEach(([year, v, a, b], i) => {
    let y = 46 + i * 74;
    s +=
      txt(85, y + 6, year, dark, 18, "end", 550) +
      line(x(a), y, x(b), y, sky, 5) +
      line(x(a), y - 7, x(a), y + 7, blue, 2) +
      line(x(b), y - 7, x(b), y + 7, blue, 2) +
      dot(x(v), y, blue, 8);
    s +=
      txt(x(v), y - 15, v, dark, 22, "middle", 700) +
      txt(x(a), y + 22, a, muted, 16, "middle") +
      txt(x(b), y + 22, b, muted, 16, "middle");
  });
  show("bearChart", 258, s, "三次调查的数量估计与 95% 置信区间", 565);
  $("bearNote").textContent =
    region === 42
      ? "西部三次调查的点估计依次降低。专家组判断，2011 至 2021 年间该种群很可能减少。"
      : "南部的点估计先降后升，区间较宽。专家组判断，2012 至 2021 年间该种群可能保持稳定。";
}
function future() {
  calendarChange();
  const a = scenario[region],
    idx = Math.round(2 * (temp - 1)),
    [t, n, bc, wm] = a[idx],
    x = (i) => L + (i * (R - L)) / 6,
    y = (v) => 334 - (v - 120) * 1.45;
  $("temp").value = t;
  $("degree").textContent = "+" + t + "°C";
  $("projection").innerHTML =
    "哈德逊湾" +
    regionName() +
    "的连续薄冰或无冰期，偏差校正后约 <b>" +
    Math.round(bc) +
    "</b> 天，采用模型加权约 <b>" +
    Math.round(wm) +
    "</b> 天。";
  $("modelNote").textContent =
    "该温度组包含 " +
    n +
    " 个模拟年份。横轴为相对工业化前的全球升温幅度，纵轴为连续天数。";
  let s = txt(L, 28, "天", muted, F);
  for (let k = 120; k <= 280; k += 40)
    s += line(L, y(k), R, y(k)) + txt(L - 10, y(k) + 6, k, muted, F, "end");
  s += line(x(idx), 73, x(idx), 334, muted, 1.7, "6 4");
  for (let [j, c, label] of [
    [2, blue, "偏差校正"],
    [3, alt, "模型加权"],
  ]) {
    let l = R - (4 - j) * (small ? 159 : 200);
    s +=
      line(l, 23, l + 35, 23, c, 4, j === 3 ? "7 4" : "") +
      txt(l + 45, 29, label, c, F);
    s += path(
      a.map((r, i) => [x(i), y(r[j])]),
      c,
      3.7,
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
      366,
      "+" + t + "°C",
      i === idx ? blue : muted,
      small ? 16 : F,
      "middle",
      i === idx ? 700 : 450,
    );
  });
  s += txt(
    clamp(x(idx), L + 54, R - 54),
    68,
    bc.toFixed(1) + "  /  " + wm.toFixed(1),
    dark,
    F,
    "middle",
    650,
  );
  show("model", 380, s, regionName() + "随全球升温变化的连续天数");
}
$("temp").oninput = (e) => {
  temp = +e.target.value;
  future();
};
$("model").onclick = (e) => {
  temp =
    1 +
    0.5 * clamp(Math.round((6 * (coords("model", e).x - L)) / (R - L)), 0, 6);
  future();
};
function layout() {
  small = !exporting && innerWidth < 780;
  W = small ? 560 : 1080;
  L = small ? 62 : 72;
  R = W - (small ? 37 : 52);
  F = small ? 17 : 19;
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
  if (small !== (!exporting && innerWidth < 780)) layout();
});
// Compare the timing of the two transitions. FAD can fall in the next year.
function calendarChange() {
  const base = scenario[region][1],
    cur = scenario[region][(temp - 1) * 2];
  const x = (d) => L + ((d - 120) * (R - L)) / 277;
  let s = "";
  for (let [i, j] of [
    120, 151, 181, 212, 243, 273, 304, 334, 365, 396,
  ].entries()) {
    s +=
      line(x(j), 40, x(j), 157) +
      txt(
        x(j),
        24,
        i === 8 ? "次年1月" : ((i + 4) % 12) + 1 + "月",
        muted,
        small ? 15 : F - 1,
        "middle",
      );
  }
  for (let [j, r] of [base, cur].entries()) {
    let y = 45 + 62 * j;
    s += txt(L - 9, y + 28, "+" + r[0] + "°", muted, small ? 16 : F, "end");
    s +=
      rect(L, y, R - L, 44, "#fbfeff", 6) +
      rect(x(r[4]), y, x(r[5]) - x(r[4]), 44, j ? blue : "#4488b3", 6) +
      txt(
        (x(r[4]) + x(r[5])) / 2,
        y + 29,
        "约 " + Math.round(r[2]) + " 天",
        "white",
        F,
        "middle",
        650,
      );
  }
  show("period", 171, s, "偏差校正后，连续薄冰或无冰期在年历中的位置");
  const change = (a, b) =>
    Math.abs(a - b) < 0.5
      ? "基本不变"
      : (a > b ? "推后" : "提前") + "约 " + Math.round(Math.abs(a - b)) + " 天";
  $("periodNote").textContent =
    (temp === 1.5
      ? "已选中 +1.5°C 基准组。"
      : "与 +1.5°C 组相比，退冰时间" +
        change(cur[4], base[4]) +
        "，结冰时间" +
        change(cur[5], base[5]) +
        "。") +
    "蓝条按偏差校正后的平均退冰日和结冰日绘制，条内为独立汇总的连续天数，结冰可能跨年。";
}
function inspect(id, describe) {
  let a = $(id),
    b = document.createElement("span");
  a.after(b);
  b.className = "inspect";
  const clear = () => {
    b.hidden = true;
  };
  clear();
  a.addEventListener("pointermove", (e) => {
    const { x, y } = coords(id, e);
    if (x < L || x > R) return clear();
    b.textContent = describe(x, y);
    b.hidden = false;
    b.style.left =
      clamp(e.clientX + 14, 8, innerWidth - b.offsetWidth - 8) + "px";
    b.style.top = Math.max(4, e.clientY - 52) + "px";
  });
  a.addEventListener("pointerleave", clear);
  a.addEventListener("pointerup", clear);
  window.addEventListener("scroll", clear, { passive: true });
}
inspect("history", (x) => {
  let j = Math.round(((x - L) * 46) / (R - L));
  return years[j] + " 年  /  " + extent[j].toFixed(2) + " 百万平方千米";
});
function readDay(x, yr) {
  let i = Math.min(364, Math.floor(((x - L) * 365) / (R - L))),
    m = cal.findIndex((t) => t > i),
    v = daily[yr][i];
  return (
    yr +
    " 年 " +
    m +
    " 月 " +
    (i - cal[m - 1] + 1) +
    " 日　" +
    (v === null ? "缺测" : v.toFixed(1) + "%")
  );
}
inspect("heat", (x, y) =>
  readDay(x, 1979 + clamp(Math.floor((y - 36) / (small ? 9 : 8)), 0, 46)),
);
inspect("season", (x) => readDay(x, hy));
