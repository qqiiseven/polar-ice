"use strict";

// Hold the summer date fixed while the globe and the rest of the atlas share a year.
(() => {
  const julySixth = cal[6] + 5;
  const readings = years.map((year) => daily[year][julySixth]);
  const slider = $("bayYear");
  const presets = [...$("bay").querySelectorAll("[data-july]")];
  const pct = (i) => readings[i].toFixed(1) + "%";
  const x = (i) => (100 * i) / (years.length - 1);
  const y = (i) => 100 - readings[i];

  // The native range spans just the plot. Labels and tick marks stay outside it.
  const points = readings.map((_, i) => x(i) + "," + y(i)).join(" ");
  $("bayCurve").innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><linearGradient id="julyFill" x2="0" y2="1">
        <stop stop-color="#30adfa" stop-opacity=".38"/>
        <stop offset="1" stop-color="#91ddff" stop-opacity=".04"/>
      </linearGradient></defs>
      <polygon fill="url(#julyFill)" points="0,100 ${points} 100,100"/>
      <polyline fill="none" stroke="#0571df" stroke-width="2.5"
        stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${points}"/>
    </svg>
    ${[100, 50, 0].map((v) => `<i style="bottom:${v}%">${v}%</i>`).join("")}
    ${[1979, 1990, 2000, 2010, 2025]
      .map((yr) => `<span style="left:${x(years.indexOf(yr))}%">${yr}</span>`)
      .join("")}
    <b></b>`;
  const cursor = $("bayCurve").querySelector("b");
  function annualCount() {
    const year = years[ix];
    const n = count(year);
    $("bayYearCount").textContent =
      n === null
        ? year + " 年有缺测，不计全年总数"
        : year + " 年有 " + n + " 个少冰日";
    $("bayRule").textContent =
      "当天海冰范围低于历史冬季峰值的 " + cut + "% 就算一天。";
  }
  function render() {
    slider.value = years[ix];
    slider.setAttribute(
      "aria-valuetext",
      years[ix] + " 年 7 月 6 日，" + pct(ix),
    );
    $("bayYearLabel").textContent = years[ix] + " 年";
    $("bayPct").textContent = pct(ix);
    cursor.style.left = x(ix) + "%";
    cursor.style.top = y(ix) + "%";
    for (const button of presets)
      button.setAttribute("aria-pressed", +button.dataset.july === years[ix]);
    annualCount();
  }
  const syncScene = () => window.dispatchEvent(new Event("atlas-observe"));
  function selectJuly(year) {
    chooseDay(year, julySixth);
    if ($("polar").dataset.source === "manual") syncScene();
  }
  for (const button of presets) {
    const year = +button.dataset.july;
    button.textContent = year + " 年　" + pct(years.indexOf(year));
    button.onclick = () => selectJuly(year);
  }
  slider.oninput = () => selectJuly(+slider.value);
  $("wildJump").addEventListener("click", syncScene);
  $("bayEnter").addEventListener("click", () => {
    chooseDay(years[ix], julySixth);
    syncScene();
  });
  $("bayLocate").onclick = () => {
    $("closePoint").click();
    Globe.locate();
    if (location.hash === "#ice") $("ice").scrollIntoView();
    else location.hash = "ice";
  };
  window.addEventListener("atlas-year", render);
  window.addEventListener("atlas-cut", annualCount);
  render();
})();

// Each part of the day pairs a personal choice with a campus-wide suggestion.
(() => {
  const scene = $("action").querySelector(".campus");
  const buttons = $("dayChoices").querySelectorAll("button");
  const clock = scene.querySelector("time");
  const moments = {
    morning: ["08:00", "去地铁站"],
    noon: ["12:00", "食堂午餐"],
    evening: ["21:00", "晚自习后"],
  };
  for (const button of buttons) {
    button.onclick = () => {
      const time = button.dataset.time;
      scene.dataset.time = time;
      [clock.textContent, clock.nextElementSibling.textContent] = moments[time];
      for (const option of buttons) {
        option.setAttribute("aria-pressed", option === button);
        $(option.getAttribute("aria-controls")).setAttribute("aria-hidden", option !== button);
      }
    };
  }
})();
