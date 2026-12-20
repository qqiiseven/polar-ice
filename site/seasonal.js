"use strict";

// The daily calendar and this breakdown use the same non-leap months and cutoff.
(() => {
  const months = [6, 7, 8, 9, 10, 11, 12];
  $("seasonal").innerHTML = `
    <div class="season-heading row">
      <h3>多出的少冰日集中在哪几个月？</h3>
      <div class="choose">
        <span>少冰阈值</span>
        <div id="seasonCuts" class="segments" role="group" aria-label="月度分析的少冰阈值"></div>
      </div>
    </div>
    <div class="season-layout">
      <div class="season-finding">
        <p>7 月和 11 月合计占全年增量的</p>
        <strong id="seasonRate"></strong>
        <p id="seasonGain"></p>
        <p id="seasonLimit"></p>
      </div>
      <div>
        <div class="season-label">年均少冰日增量（天）</div>
        <div id="seasonBars" role="group" aria-label="按月查看两个十年的年均少冰日数">
          ${[0, 5, 10, 15].map((t) => `<span aria-hidden="true" style="bottom:${(t / 15) * 100}%">${t}</span>`).join("")}
          ${months
            .map(
              (m) => `
            <button type="button" data-month="${m}">
              <span class="season-bar"><b></b></span>
              <span class="season-month">${m} 月</span>
            </button>`,
            )
            .join("")}
        </div>
        <div id="seasonDetail" aria-live="polite" aria-atomic="true"></div>
        <p class="note" id="seasonMeaning"></p>
      </div>
    </div>`;

  group(
    "seasonCuts",
    [20, 30, 40].map((n) => [n + "%", n]),
    (v) =>
      $("cuts")
        .querySelector('[data-val="' + v + '"]')
        .click(),
  );

  // Tally in whole days over each complete decade. Divide by ten only for display.
  function totals(first) {
    const sums = Array(13).fill(0);
    for (let year = first; year < first + 10; year++) {
      for (let m = 1; m <= 12; m++) {
        for (let d = cal[m - 1]; d < cal[m]; d++) {
          const ice = daily[year][d];
          if (ice != null && ice < cut) sums[m]++;
        }
      }
    }
    return sums;
  }
  const days = (n) => (n / 10).toFixed(1);
  const bars = [...$("seasonBars").querySelectorAll("button")];
  let selected = 7,
    early,
    recent;

  function inspect(month) {
    selected = month;
    for (const bar of bars)
      bar.setAttribute("aria-pressed", Number(bar.dataset.month) === month);
    $("seasonDetail").innerHTML =
      `<b>${month} 月</b><span>1989–1998 年 <strong>${days(early[month])} 天</strong></span>` +
      `<span>2016–2025 年 <strong>${days(recent[month])} 天</strong></span>`;
    $("seasonMeaning").textContent = early[month] === recent[month]
      ? "少冰日数相同，不代表冰面一样大。点选其他月份，看看差异出现在什么时候。"
      : month <= 8
        ? "夏季少冰日增加。如果海冰更早破碎，北极熊可能更早上岸，少了在冰上捕猎的机会。"
        : "秋冬少冰日增加。如果适合捕猎的冰面更晚形成，北极熊可能要在岸上等得更久。";
  }
  bars.forEach((bar, i) => {
    const activate = () => {
      if (selected !== months[i]) inspect(months[i]);
    };
    bar.onclick = bar.onfocus = activate;
    bar.onpointerenter = (e) => {
      if (e.pointerType === "mouse") activate();
    };
    bar.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      bars[
        clamp(i + (e.key === "ArrowRight" ? 1 : -1), 0, bars.length - 1)
      ].focus();
    };
  });

  function render() {
    press("seasonCuts", cut);
    early = totals(1989);
    recent = totals(2016);
    const delta = recent.map((n, i) => n - early[i]);
    const total = delta.reduce((a, b) => a + b, 0),
      edges = delta[7] + delta[11];
    $("seasonRate").textContent = ((100 * edges) / total).toFixed(1) + "%";
    $("seasonGain").textContent =
      `全年多出 ${days(total)} 天，两个月合计增加 ${days(edges)} 天。`;
    $("seasonLimit").textContent =
      early[9] === 300 && recent[9] === 300
        ? "两个时期的 9 月都有 30 个少冰日。计数达到上限后，就看不出海冰范围的变化了。"
        : `9 月的年均少冰日从 ${days(early[9])} 天变为 ${days(recent[9])} 天。`;
    bars.forEach((bar, i) => {
      const m = months[i];
      const label = delta[m] ? "+" + days(delta[m]) : "0";
      bar.querySelector("b").textContent = label;
      bar.style.setProperty("--gain", (delta[m] / 150) * 100 + "%");
      bar.classList.toggle("is-zero", delta[m] === 0);
      bar.setAttribute("aria-label", `${m} 月，年均少冰日增量 ${label} 天`);
    });
    inspect(selected);
  }
  window.addEventListener("atlas-cut", render);
  render();
})();
