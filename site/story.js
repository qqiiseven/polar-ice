"use strict";

// The map follows the selected year. The adjacent chart compares fixed
// decades so changing one example year cannot change the long-term finding.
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
  // The map uses monthly satellite grids. Its readout and bars are means
  // of the same daily bay series as the July comparison below.
  const monthSlider = $("bayMonth"), mapYear = $("bayMapYear");
  const play = $("bayPlay");
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const compareMonths = [...document.querySelectorAll(".bayCompare button")];
  let month = 11, averages, clock = null, resume = false;
  for (const yr of years) mapYear.add(new Option(yr + " 年", yr));
  const ticks = months.map((m) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = m;
    button.onclick = () => selectMonth(m);
    $("bayTicks").append(button);
    $("bayBars").append(document.createElement("i"));
    return button;
  });
  const bars = [...$("bayBars").children];
  const monthPct = (m) => averages[m - 1] == null ? "缺测" : averages[m - 1].toFixed(1) + "%";
  function monthlyMean(year, m) {
    const days = daily[year].slice(cal[m - 1], cal[m]);
    return days.includes(null) ? null : mean(days);
  }
  // Both periods contain ten complete years. Daily observations are in
  // percent of the historical peak (km²); display extents in 10,000 km².
  function decade(start, m) {
    const values = Array.from({ length: 10 }, (_, i) => monthlyMean(start + i, m));
    return mean(values) * POLAR.peak / 1e6;
  }
  const periods = months.map((m) => {
    const early = decade(1989, m), recent = decade(2016, m);
    return { early, recent, loss: early - recent };
  });
  $("bayMultiple").textContent = Math.round(periods[11].loss / periods[8].loss);
  const mapView = document.querySelector('.bayViews [aria-controls="bayMonthly"]');
  const modes = [...document.querySelectorAll(".bayModes button")];
  const columns = months.map((m) => {
    const column = document.createElement("button");
    column.type = "button";
    column.dataset.period = m;
    column.innerHTML = '<i><span></span></i><b>' + m + '</b>';
    column.onclick = () => selectMonth(m);
    $("bayColumns").append(column);
    return column;
  });
  // One horizontal strip per year, with the same calendar across both decades.
  // Count individual days, so an interrupted freeze is visible in the record.
  const highIce = 80;
  function calendarPeriod(container, start) {
    const strip = document.createElement("div");
    strip.className = "seasonStrip";
    const stats = months.map((m) => {
      const first = cal[m - 1], days = cal[m] - first;
      const button = document.createElement("button");
      button.type = "button";
      button.style.flexGrow = days;
      button.onclick = () => selectMonth(m);
      let low = 0, high = 0, blocks = "";
      for (let row = 0; row < 10; row++) {
        const series = daily[start + row].slice(first, first + days);
        const band = series.map(value =>
          value == null ? "" : value < cut ? "lowCount" : value >= highIce ? "highCount" : "midCount");
        let left = 0;
        band.forEach((kind, day) => {
          if (kind === "lowCount") low++;
          if (kind === "highCount") high++;
          if (kind === band[day + 1]) return;
          if (kind) blocks += '<rect class="' + kind + '" x="' + left + '" y="' + row +
            '" width="' + (day + 1 - left) + '" height=".9"/>';
          left = day + 1;
        });
      }
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 ' + days +
        ' 10" preserveAspectRatio="none">' + blocks + '</svg><span>' + m + '</span>';
      button.setAttribute("aria-label", start + "–" + (start + 9) + " 年 " + m +
        " 月，年均少冰 " + low / 10 + " 天，多冰 " + high / 10 + " 天");
      strip.append(button);
      return { button, low, high };
    });
    const total = key => stats.reduce((sum, m) => sum + m[key], 0);
    const low = total("low"), high = total("high");
    container.innerHTML = '<div class="periodHead"><b>' + start + '–' + (start + 9) + '</b>' +
      '<span class="lowCount">少冰 ' + (low / 10).toFixed(1) + ' 天</span>' +
      '<span class="highCount">多冰 ' + (high / 10).toFixed(1) + ' 天</span></div>';
    container.append(strip);
    return { low, high, stats };
  }
  let earlySeason, recentSeason;
  function showSeasonMonth(m) {
    for (const period of [earlySeason, recentSeason])
      period.stats.forEach(({ button }, i) => button.setAttribute("aria-pressed", i + 1 === m));
    const days = key => [earlySeason, recentSeason]
      .map(period => (period.stats[m - 1][key] / 10).toFixed(1)).join(" → ") + " 天";
    $("seasonMonth").textContent = m + " 月";
    $("lowDays").textContent = days("low");
    $("highDays").textContent = days("high");
  }
  function renderSeasons() {
    earlySeason = calendarPeriod($("earlierSeasons"), 1989);
    recentSeason = calendarPeriod($("recentSeasons"), 2016);
    const lowDiff = recentSeason.low - earlySeason.low;
    const signed = n => (n < 0 ? "−" : "+") + (Math.abs(n) / 10).toFixed(1);
    $("lowChange").textContent = signed(lowDiff);
    $("highChange").textContent = signed(recentSeason.high - earlySeason.high);
    $("lowKey").textContent = "少冰 < " + cut + "%";
    const extra = m => recentSeason.stats[m - 1].low - earlySeason.stats[m - 1].low;
    const share = Math.round(100 * (extra(7) + extra(11)) / lowDiff);
    $("seasonStory").textContent = "新增少冰日约 " + share + "% 集中在 7 月和 11 月。";
    showSeasonMonth(month);
  }
  let metric;
  function drawComparison(next) {
    metric = next;
    const july = metric === "july", loss = metric === "loss";
    for (const b of modes) b.setAttribute("aria-pressed", b.dataset.metric === metric);
    $("baySeasons").hidden = metric !== "season";
    $("bayDecades").hidden = july || metric === "season";
    $("lossRatio").hidden = !loss;
    $("bayJuly").hidden = !july;
    if (july || metric === "season") return;
    $("bayMetric").textContent = loss ? "各月海冰范围减少量" : "2016–2025 年月均海冰范围";
    const step = loss ? 10 : 50;
    $("bayGrid").innerHTML = [0, 1, 2].map(i =>
      '<div style="bottom:' + i * 40 + '%"><span>' + step * i + '</span></div>').join("");
    columns.forEach((button, i) => {
      const { recent, loss: delta } = periods[i];
      const value = loss ? delta : recent;
      // Negative differences in February and March are very small gains,
      // not losses. Show the signed changes on selection.
      const label = value < 0 ? "微增" : value.toFixed(2);
      const desc = value < 0 ? "增加不足 0.01" : (loss ? "减少 " : "月均 ") + label;
      button.setAttribute("aria-label", (i + 1) + " 月，" + desc + " 万平方千米");
      button.querySelector("i").style.height = Math.max(0, value) / step * 40 + "%";
      button.querySelector("span").textContent = label;
    });
  }
  function highlightMonth(m) {
    showSeasonMonth(m);
    columns.forEach((button, i) => button.setAttribute("aria-pressed", i + 1 === m));
    const { early, recent, loss } = periods[m - 1];
    $("bayPeriodMonth").textContent = m + " 月";
    $("bayEarly").textContent = early.toFixed(2);
    $("bayRecent").textContent = recent.toFixed(2);
    $("bayDirection").textContent = loss < 0 ? "增加" : "减少";
    $("bayDifference").textContent = Math.abs(loss) < 0.01 ? "< 0.01" : Math.abs(loss).toFixed(2);
  }
  function chooseMetric(next) {
    drawComparison(next);
    selectMonth({ season: 11, loss: 12, extent: 9, july: 7 }[next]);
  }
  for (const b of modes) b.onclick = () => chooseMetric(b.dataset.metric);
  drawComparison("season");
  function monthReading(m) {
    const value = averages[m - 1], prior = averages[m - 2];
    if (value == null) return "这个月缺少记录";
    if (value >= 95) return "海冰接近冬季峰值";
    if (value < 5) return "海湾几乎都是开阔水面";
    if (prior != null && prior - value > 2) return "海冰消退，水面扩大";
    if (prior != null && value - prior > 2) return "海冰正在扩展";
    return value >= 50 ? "大部分海湾仍有冰" : "海湾以开阔水面为主";
  }
  function showMonth(m) {
    month = m;
    monthSlider.value = m;
    rangePaint("bayMonth");
    const label = m + " 月";
    monthSlider.setAttribute("aria-valuetext", years[ix] + " 年 " + label + "，" + monthPct(m));
    $("bayMonthLabel").textContent = label;
    $("bayPhase").textContent = monthReading(m);
    $("bayMonthUnit").textContent = label + "平均海冰范围占冬季峰值的比例";
    $("bayMonthPct").textContent = monthPct(m);
    $("bayMissing").hidden = POLAR.bay.frames[ix][m - 1] != null;
    ticks.forEach((t, i) => {
      t.setAttribute("aria-pressed", i + 1 === m);
      bars[i].classList.toggle("current", i + 1 === m);
    });
    for (const b of compareMonths) b.setAttribute("aria-pressed", +b.dataset.month === m);
    if (metric === "july" && m !== 7) drawComparison("loss");
    highlightMonth(m);
    mapView.textContent = years[ix] + " 年 " + m + " 月地图";
    Globe.setBayMonth(ix, m);
  }
  function pauseMonths(keep = false) {
    clearInterval(clock);
    clock = null;
    resume = keep && month < 12;
    play.innerHTML = icon("play");
    play.setAttribute("aria-pressed", "false");
    play.title = resume ? "继续播放" : "从 1 月播放全年";
    play.setAttribute("aria-label", play.title);
  }
  function selectMonth(m) {
    stop();
    pauseMonths();
    showMonth(m);
  }
  function renderMonths() {
    pauseMonths();
    mapYear.value = years[ix];
    averages = months.map((m) => monthlyMean(years[ix], m));
    for (const m of months) {
      const i = m - 1;
      bars[i].style.height = (averages[i] ?? 0) + "%";
      bars[i].style.visibility = averages[i] == null ? "hidden" : "";
      ticks[i].title = m + " 月 · " + monthPct(m);
      ticks[i].setAttribute("aria-label", ticks[i].title);
    }
    for (const b of compareMonths)
      b.textContent = b.dataset.month + " 月 " + monthPct(+b.dataset.month);
    showMonth(month);
  }
  play.onclick = () => {
    if (clock !== null) return pauseMonths(true);
    stop();
    if (!resume) showMonth(1);
    play.innerHTML = icon("pause");
    play.setAttribute("aria-pressed", "true");
    play.title = "暂停逐月播放";
    play.setAttribute("aria-label", play.title);
    clock = setInterval(() => {
      showMonth(month + 1);
      if (month === 12) pauseMonths();
    }, 1000);
  };
  monthSlider.oninput = () => selectMonth(+monthSlider.value);
  for (const b of compareMonths) b.onclick = () => selectMonth(+b.dataset.month);
  mapYear.onchange = () => chooseYear(+mapYear.value);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && clock !== null) pauseMonths(true);
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && clock !== null) pauseMonths(true);
  }).observe($("bayTerrain"));
  const views = [...document.querySelectorAll(".bayViews button")];
  function selectView(selected) {
    for (const button of views) button.setAttribute("aria-pressed", button === selected);
    if (clock !== null) pauseMonths(true);
  }
  for (const button of views) button.onclick = () => selectView(button);
  function openSeasons() {
    selectView(views[0]);
    chooseMetric("season");
  }
  $("sameYear").addEventListener("click", openSeasons);
  document.querySelector('header nav a[href="#bay"]').addEventListener("click", openSeasons);
  function annualCount() {
    const year = years[ix];
    const n = count(year);
    $("bayYearCount").textContent =
      n === null
        ? year + " 年有缺测，不计全年总数"
        : year + " 年有 " + n + " 个少冰日";
    $("heatYearCount").textContent = $("bayYearCount").textContent;
    $("bayRule").textContent =
      "低于冬季峰值的 " + cut + "% 计为少冰日。";
  }
  function render() {
    renderMonths();
    slider.value = years[ix];
    slider.setAttribute(
      "aria-valuetext",
      years[ix] + " 年 7 月 6 日，" + pct(ix),
    );
    $("bayYearLabel").textContent = years[ix] + " 年 7 月 6 日";
    $("bayPct").textContent = pct(ix);
    const base = ix === 0 ? years.length - 1 : 0;
    const earlier = Math.min(ix, base), later = Math.max(ix, base);
    const diff = readings[later] - readings[earlier];
    const change = Math.abs(diff) < 0.05 ? "几乎不变"
      : (diff < 0 ? "下降了 " : "上升了 ") + Math.abs(diff).toFixed(1) + " 个百分点";
    $("bayFinding").textContent = "与 " + years[earlier] + " 年同日相比，" +
      years[later] + " 年的海冰占比" + change + "。";
    cursor.style.left = x(ix) + "%";
    cursor.style.top = y(ix) + "%";
    for (const button of presets)
      button.setAttribute("aria-pressed", +button.dataset.july === years[ix]);
    annualCount();
  }
  const syncScene = () => window.dispatchEvent(new Event("atlas-observe"));
  function selectJuly(year) {
    selectMonth(7);
    chooseDay(year, julySixth);
    if ($("polar").dataset.source === "manual") syncScene();
  }
  for (const button of presets) {
    const year = +button.dataset.july;
    button.textContent = year + " 年　" + pct(years.indexOf(year));
    button.onclick = () => selectJuly(year);
  }
  slider.oninput = () => selectJuly(+slider.value);
  $("bayEnter").addEventListener("click", () => pauseMonths());
  $("bayLocate").onclick = () => {
    $("closePoint").click();
    Globe.locate();
    if (location.hash === "#ice") $("ice").scrollIntoView();
    else location.hash = "ice";
  };
  window.addEventListener("atlas-year", render);
  window.addEventListener("atlas-cut", () => {
    annualCount();
    renderSeasons();
  });
  renderSeasons();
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
