// Both panels compare the selected scenario with the same regional 0°C baseline.
// Durations are ensemble statistics. Mean dates position the bands only.
(() => {
  const day = cal[11] + 10;
  const pair = $("freezePair");
  const yearRows = [...document.querySelectorAll(".yearRow")];
  const dateRows = [...pair.querySelectorAll(".freezeRow")];

  function dateName(ordinal) {
    const d = (ordinal - 1) % 365 + 1;
    const month = cal.findIndex(end => end >= d);
    return (ordinal > 365 ? "次年 " : "") + month + " 月 " + (d - cal[month - 1]) + " 日";
  }

  // Aligned month divisions, including the January tail of a cross-year season.
  for (let i = 0; i < 12; i++) {
    const label = document.createElement("span");
    label.textContent = i + 1;
    label.style.flex = cal[i + 1] - cal[i];
    $("yearMonths").append(label);
  }
  yearRows.forEach((button, i) => {
    const band = button.querySelector("span");
    if (i === 1) {
      // Highlight both extensions on the warmer row, wrapping past Dec 31.
      for (const part of ["early", "late", "january"]) {
        const added = document.createElement("em");
        added.className = part;
        band.append(added);
      }
    }
    for (const m of cal.slice(1, -1)) {
      const line = document.createElement("i");
      line.style.left = (100 * m / 365) + "%";
      band.append(line);
    }
    function inspect(e) {
      const box = band.getBoundingClientRect();
      const d = 1 + Math.floor(365 * clamp((e.clientX - box.left) / box.width, 0, .99999));
      const thin = (d >= +band.dataset.start && d < +band.dataset.end) || d + 365 < +band.dataset.end;
      inspectAt(e, warmingLabel(button.dataset.temp) + " · " + dateName(d) +
        (thin ? "　薄冰或无冰" : "　冰厚 ≥ 10 厘米") + "（模拟）");
    }
    band.addEventListener("pointermove", inspect);
    band.addEventListener("pointerleave", clearTip);
    band.addEventListener("pointercancel", clearTip);
  });

  function drawYear(cases) {
    const [a, b] = cases;
    const earlier = Math.round(a[4] - b[4]);
    const later = Math.round(b[5] - a[5]);
    const longer = Math.round(b[2] - a[2]);
    $("actionDays").innerHTML = "累计增加 <strong>" + longer + "</strong> 天";
    $("breakDelta").textContent = earlier ? "退冰早约 " + earlier + " 天" : "退冰日不变";
    $("freezeDelta").textContent = later ? "结冰晚约 " + later + " 天" : "结冰日不变";
    function dates(column) {
      const first = Math.round(a[column]), last = Math.round(b[column]);
      return first === last ? dateName(first) : dateName(first) + " → " + dateName(last);
    }
    $("breakDates").textContent = dates(4);
    $("freezeDates").textContent = dates(5);
    const added = (name, from, to) => {
      const addition = yearRows[1].querySelector("." + name);
      addition.style.left = 100 * from / 365 + "%";
      addition.style.width = 100 * Math.max(0, to - from) / 365 + "%";
    };
    added("early", Math.round(b[4]) - 1, Math.round(a[4]) - 1);
    added("late", Math.min(365, Math.round(a[5]) - 1), Math.min(365, Math.round(b[5]) - 1));
    added("january", Math.max(0, Math.round(a[5]) - 366), Math.round(b[5]) - 366);
    cases.forEach(([t, , duration, , melt, freeze], i) => {
      const band = yearRows[i].querySelector("span");
      const start = Math.round(melt), end = Math.round(freeze);
      band.dataset.start = start;
      band.dataset.end = end;
      band.style.setProperty("--start", (100 * (start - 1) / 365) + "%");
      band.style.setProperty("--end", (100 * (end - 1) / 365) + "%");
      yearRows[i].querySelector("strong").textContent = Math.round(duration) + " 天";
      yearRows[i].setAttribute("aria-label", warmingLabel(t) + "，薄冰或无冰期约 " +
        Math.round(duration) + " 天，平均 " + dateName(start) + "退冰，" + dateName(end) + "结冰");
    });
    const location = "哈德逊湾" + regionName();
    $("freezeSummary").innerHTML = temp === 0
      ? location + "在 0°C 基准下，每年约有 <strong>" + Math.round(a[2]) + " 天</strong>处于薄冰或无冰期。"
      : "全球升温 " + temp + "°C 时，" + location + "每年的薄冰或无冰期比 0°C 基准<strong>多约 " + longer + " 天</strong>。";
    $("campusRegion").textContent = "在" + location + "的模拟中，";
    $("campusDelay").textContent = temp === 0
      ? "0°C 基准下的平均结冰日为 " + dateName(Math.round(a[5])) + "。"
      : "升温 " + temp + "°C 时，平均结冰日比 0°C 基准晚约 " + later + " 天。";
  }

  // Keep December 10 and every day cell in the same position across both regions.
  const freezeDates = Object.values(scenario).flatMap(rows => rows.map(row => Math.round(row[5])));
  const start = Math.min(day, ...freezeDates) - 4;
  const end = Math.max(day, ...freezeDates) + 4;
  pair.style.setProperty("--today", (100 * (day - start + .5) / (end - start + 1)) + "%");
  const axis = pair.querySelector(".freezeAxis");
  axis.firstElementChild.textContent = dateName(start);
  axis.lastElementChild.textContent = dateName(end);

  function drawDecember(cases) {
    const days = cases.map(row => Math.round(row[5]));
    dateRows.forEach((button, i) => {
      const date = dateName(days[i]);
      const diff = days[i] - day;
      const distance = diff === 0 ? "正逢当天" :
        (diff > 0 ? "还差 " : "已过 ") + Math.abs(diff) + " 天";
      button.querySelector("strong").textContent = distance;
      button.dataset.waiting = String(diff > 0);
      button.setAttribute("aria-label", warmingLabel(cases[i][0]) + "，平均结冰日约为 " + date +
        "，12 月 10 日" + distance);
      const cells = document.createDocumentFragment();
      for (let d = start; d <= end; d++) {
        const cell = document.createElement("i");
        if (d >= days[i]) cell.className = "frozen";
        cell.title = dateName(d) + (d >= days[i] ? " · 冰厚 ≥ 10 厘米" : " · 薄冰或无冰");
        cells.append(cell);
      }
      button.querySelector("span").replaceChildren(cells);
    });
  }

  // Inspecting the baseline photo leaves the slider and both timelines unchanged.
  function showExample(index) {
    for (const rows of [yearRows, dateRows])
      rows.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    const row = scenario[region][index === 0 ? 0 : warmingIndex(temp)];
    const freeze = Math.round(row[5]);
    const waiting = freeze > day;
    $("warmPhoto").dataset.pose = waiting ? "0" : "3";
    $("warmPhoto").setAttribute("aria-label", waiting ? "岸边的北极熊，情景示意" : "冰上的北极熊，情景示意");
    $("warmReading").textContent = warmingLabel(row[0]) + " · 平均结冰日 " + dateName(freeze);
    $("warmImpact").textContent = waiting
      ? "海冰尚薄或未形成，北极熊可能仍在岸上等待。"
      : "冰面逐渐形成，北极熊有机会回到冰上捕猎。";
  }

  function draw() {
    const rows = scenario[region];
    const cases = [rows[0], rows[warmingIndex(temp)]];
    $("degree").textContent = temp === 0 ? "0°C 基准" : "0°C → " + warmingLabel(temp);
    $("temp").setAttribute("aria-valuetext", $("degree").textContent);
    for (const buttons of [yearRows, dateRows]) {
      buttons.forEach((button, i) => {
        const t = cases[i][0];
        button.dataset.temp = t;
        button.querySelector("b").textContent = warmingLabel(t);
      });
    }
    drawYear(cases);
    drawDecember(cases);
    showExample(1);
  }

  for (const rows of [yearRows, dateRows])
    rows.forEach((button, i) => button.onclick = () => showExample(i));
  $("freezeDefault").onclick = () => setTemp(0);
  window.addEventListener("atlas-freeze", draw);
  draw();
})();
