// Use the same bias-corrected freeze dates and daily convention as the annual wheel.
(() => {
  const day = cal[11] + 10;
  const pair = $("freezePair");
  const rows = [...pair.querySelectorAll(".freezeRow")];
  let lower = 1;

  function dateName(ordinal) {
    const next = ordinal > 365;
    const d = next ? ordinal - 365 : ordinal;
    const month = cal.findIndex(end => end >= d);
    return (next ? "次年 " : "") + month + " 月 " + (d - cal[month - 1]) + " 日";
  }

  function draw() {
    const series = scenario[region];
    const index = series.findIndex(row => row[0] === temp);
    // Row selection keeps the same pair. Beyond it, show the nearest half-degree step.
    if (index < lower || index > lower + 1) lower = Math.max(0, index - 1);
    const cases = series.slice(lower, lower + 2);
    const days = cases.map(row => Math.round(row[5]));
    const difference = Math.round(cases[1][5] - cases[0][5]);
    const start = Math.min(day - 9, days[0] - 4);
    const end = Math.max(day + 9, days[1] + 4);
    const count = end - start + 1;
    const place = regionName();
    $("freezeRegionName").textContent = place;
    $("freezeDelta").textContent = "结冰晚约 " + difference + " 天";
    $("freezeDefault").hidden = lower === 1;
    $("warmSetting").textContent = "+" + temp + "°C";
    pair.style.setProperty("--today", (100 * (day - start + 0.5) / count) + "%");
    const axis = pair.querySelector(".freezeAxis");
    axis.firstElementChild.textContent = dateName(start);
    axis.lastElementChild.textContent = dateName(end);
    rows.forEach((button, i) => {
      const level = cases[i][0];
      const label = "+" + level + "°C";
      const date = dateName(days[i]);
      button.dataset.temp = level;
      button.setAttribute("aria-pressed", level === temp);
      button.setAttribute("aria-label", label + "，平均结冰日约为 " + date + "，查看 12 月 10 日的冰况");
      button.querySelector("b").textContent = label;
      const result = button.querySelector("strong");
      result.textContent = date.replace(/^次年 /, "");
      if (days[i] > 365) result.prepend("次年", document.createElement("br"));
      const strip = button.querySelector("span");
      const cells = document.createDocumentFragment();
      for (let d = start; d <= end; d++) {
        const cell = document.createElement("i");
        if (d >= days[i]) cell.className = "frozen";
        cells.append(cell);
      }
      strip.replaceChildren(cells);
    });
    $("freezeSummary").textContent = days[0] < day && days[1] > day
      ? `同一天，+${cases[0][0]}°C 组已过平均结冰日约 ${day - days[0]} 天，+${cases[1][0]}°C 组还要等约 ${days[1] - day} 天。`
      : "两种情景下，平均结冰日都" + (days[1] < day ? "早于" : "晚于") + " 12 月 10 日。";
    $("campusRegion").textContent = "在哈德逊湾" + place + "的模拟中，全球升温从 " +
      cases[0][0] + "°C 增至 " + cases[1][0] + "°C，";
    $("campusDelay").textContent = "平均结冰日晚约 " + difference + " 天。";
  }

  rows.forEach(button => {
    button.addEventListener("click", () => setTemp(Number(button.dataset.temp)));
  });
  $("freezeDefault").addEventListener("click", () => {
    lower = 1;
    if (temp === 2) draw();
    else setTemp(2);
    rows[1].focus({ preventScroll: true });
  });
  window.addEventListener("atlas-freeze", draw);
  draw();
})();
