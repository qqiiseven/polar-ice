"use strict";
// Shared selection. The globe, comparison plot, calendar and illustrated field
// guide all refer to the same observation year. The model has its own axis.
(() => {
  const places = [
    [-145.6, 74.7],
    [89, 80],
    [0, 90],
  ];
  let currentPoint = null,
    axis = "extent",
    seasonTimer = null,
    counts = [];
  function jumpTo(id) {
    if (location.hash === "#" + id) $(id).scrollIntoView();
    else location.hash = id;
  }
  function showMapMode(freq) {
    stop();
    if (freq && compare) {
      compare = false;
      $("compare").checked = false;
      document.querySelector(".base").hidden = true;
      selectYear(years[ix]);
    }
    Globe.setMode(freq ? "frequency" : "year");
    $("frequency").setAttribute("aria-pressed", freq);
    $("annualMap").setAttribute("aria-pressed", !freq);
    $("freqKey").hidden = !freq;
    $("diff").hidden = freq;
    if (freq && !currentPoint && $("globe").dataset.ready)
      Globe.inspect(...places[0]);
    if (!freq && currentPoint) closePoint();
  }
  $("frequency").onclick = () => showMapMode(Globe.getMode() !== "frequency");
  $("annualMap").onclick = () => showMapMode(false);
  $("compare").addEventListener("change", () => {
    if (compare && Globe.getMode() === "frequency") showMapMode(false);
  });
  function closePoint() {
    currentPoint = null;
    Globe.clearInspection();
    $("pointPanel").hidden = true;
    $("ice").classList.remove("probing");
  }
  $("closePoint").onclick = closePoint;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("sources").open && currentPoint) closePoint();
  });
  for (const b of $("pointPanel").querySelectorAll("[data-site]"))
    b.onclick = () => Globe.inspect(...places[+b.dataset.site]);
  function samplePoint(p) {
    currentPoint = p;
    $("ice").classList.add("probing");
    $("pointPanel").hidden = false;
    $("pointCoords").textContent =
      Math.abs(p.lat).toFixed(1) +
      "°" +
      (p.lat < 0 ? "S" : "N") +
      "　" +
      Math.abs(p.lon).toFixed(1) +
      "°" +
      (p.lon < 0 ? "W" : "E");
    const isOcean = p.kind === "ocean",
      hits = p.series.filter(Boolean).length;
    $("pointCount").innerHTML = isOcean
      ? "<strong>" + hits + "</strong> / 47 年有冰"
      : p.kind === "land"
        ? "陆地"
        : "网格范围外";
    $("timelineSpot").hidden = !isOcean;
    $("pointYears").replaceChildren();
    if (isOcean) {
      const frag = document.createDocumentFragment();
      years.forEach((y, j) => {
        const b = document.createElement("button");
        b.dataset.pointYear = y;
        b.className = p.series[j] ? "frozen" : "clear";
        b.setAttribute(
          "aria-label",
          y + " 年 9 月" + (p.series[j] ? "有冰" : "未标冰"),
        );
        b.addEventListener("click", () => chooseYear(y));
        b.addEventListener("pointermove", (e) =>
          inspectAt(e, b.getAttribute("aria-label")),
        );
        b.addEventListener("pointerleave", clearTip);
        b.addEventListener("keydown", (e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            const idx = clamp(j + (e.key === "ArrowLeft" ? -1 : 1), 0, 46);
            chooseYear(years[idx]);
            $("pointYears").children[idx].focus();
          }
        });
        frag.append(b);
      });
      $("pointYears").append(frag);
      const total = (a) => a.reduce((a, b) => a + b, 0);
      $("readPoint").innerHTML =
        "前 10 年中有 <b>" +
        total(p.series.slice(0, 10)) +
        "</b> 个九月有冰，最近 10 年中有 <b>" +
        total(p.series.slice(-10)) +
        "</b> 个。";
    } else
      $("readPoint").textContent = isOcean
        ? ""
        : "这个位置没有可用于统计的海冰网格，请点选北极海域。";
    pointSelection();
  }
  window.addEventListener("polar-sample", (e) => samplePoint(e.detail));
  function pointSelection() {
    if (!currentPoint) return;
    const st = $("pointStatus");
    st.hidden = currentPoint.kind !== "ocean";
    if (st.hidden) return;
    st.textContent =
      years[ix] + " 年 · " + (currentPoint.series[ix] ? "有冰" : "未标冰");
    for (const b of $("pointYears").children) {
      const active = Number(b.dataset.pointYear) === years[ix];
      b.setAttribute("aria-pressed", active);
      b.tabIndex = active ? 0 : -1;
    }
  }
  function setBase(y) {
    ref = +y - 1979;
    $("reference").value = y;
    chooseYear(years[ix]);
  }
  function setPair(base, selected) {
    ref = base - 1979;
    $("reference").value = base;
    chooseYear(selected);
  }
  for (const id of ["baseYear", "selectedYear", "bearRef", "bearYear"]) {
    for (const year of years) $(id).add(new Option(year, year));
    $(id).onchange = (e) => {
      if (id === "bearRef" || id === "baseYear") setBase(+e.target.value);
      else chooseYear(+e.target.value);
    };
  }
  $("swapYears").onclick = () => setPair(years[ix], years[ref]);
  $("paradox").onclick = () => setPair(2012, 2025);
  $("extremes").onclick = () => setPair(1979, 2025);
  $("toMap").onclick = () => {
    closePoint();
    showMapMode(false);
    Globe.home();
    $("compare").checked = true;
    $("compare").dispatchEvent(new Event("change"));
    jumpTo("ice");
  };
  for (const id of ["analysisCuts", "bearCuts"])
    group(
      id,
      [20, 30, 40].map((n) => [n + "%", n]),
      (v) =>
        $("cuts")
          .querySelector('[data-val="' + v + '"]')
          .click(),
    );
  function getCounts() {
    counts = years.map(count);
    for (const id of ["analysisCuts", "bearCuts"]) press(id, cut);
  }
  const metric = (j) => Math.round(extent[j] * 100);
  const sign = (n) => (n > 0 ? "+" : "") + n;
  // Plot the observed days themselves. Short returns above the cutoff must
  // remain gaps in the strip, not a single inferred "ice-free season".
  const firstDay = cal[5], yearEnd = cal[12];
  const trackLeft = (day) => ((day - firstDay) / (yearEnd - firstDay)) * 100;
  function iceBand(j) {
    const values = daily[years[j]];
    let blocks = "", start = null;
    for (let d = firstDay; d <= yearEnd; d++) {
      if (d < yearEnd && values[d] < cut) {
        if (start === null) start = d;
      } else if (start !== null) {
        blocks += `<i style="left:${trackLeft(start)}%;width:${trackLeft(d) - trackLeft(start)}%"></i>`;
        start = null;
      }
    }
    return `<div class="iceBand"><b>${years[j]}</b><div class="iceDays" aria-hidden="true">${blocks}</div><strong>${counts[j]} 天</strong></div>`;
  }
  const changeInDays = (n) => n === 0 ? "持平" : (n > 0 ? "多 " : "少 ") + Math.abs(n) + " 天";
  function compareWindows(delta) {
    $("iceWindow").hidden = delta == null || ix === ref;
    if ($("iceWindow").hidden) return;
    const earlier = daily[years[ref]], current = daily[years[ix]];
    let months = "";
    for (let m = 6; m <= 12; m++) {
      months += `<span style="left:${trackLeft(monthMid(m - 1))}%">${m}月</span>`;
    }
    $("windowBands").innerHTML =
      '<div class="iceBand"><div class="iceMonths">' + months + '</div></div>' + iceBand(ref) + iceBand(ix);
    $("windowTitle").textContent =
      delta === 0 ? "两年少冰日总数相同" : years[ix] + " 年的少冰日比 " + years[ref] + " 年" + changeInDays(delta);
    $("windowLinks").replaceChildren();
    const differences = [];
    for (const [name, from, to] of [["6–8 月", firstDay, cal[8]], ["9–12 月", cal[8], yearEnd]]) {
      let extra = 0, best = -1, example = null;
      for (let d = from; d < to; d++) {
        const a = earlier[d] < cut, b = current[d] < cut;
        extra += Number(b) - Number(a);
        const gap = Math.abs(earlier[d] - current[d]);
        if (a !== b && gap > best) {
          example = d;
          best = gap;
        }
      }
      differences.push(extra);
      const node = document.createElement(example == null ? "span" : "button");
      node.textContent = name + " " + changeInDays(extra);
      if (example != null) {
        node.type = "button";
        node.title = "对比 " + shortDate(example) + " 的动物场景";
        node.setAttribute("aria-label", node.textContent + "，" + node.title);
        node.innerHTML += icon("arrow");
        node.onclick = () => {
          moveDay(example);
          jumpTo("dayPair");
        };
      }
      $("windowLinks").append(node);
    }
    const [summer, fall] = differences;
    const subject = delta < 0 ? years[ref] : years[ix];
    const direction = Math.sign(delta);
    let why;
    if (delta === 0) why = "天数相同也要看日期。初夏的冰面关系到捕猎，入冬的冰面关系到何时能返回海上。";
    else if (summer * direction > 0 && fall * direction > 0)
      why = subject + " 年夏季和秋冬的少冰日都更多。若海冰早融晚冻，北极熊就可能在岸上等得更久，消耗更多储存的脂肪。";
    else if (summer * direction > 0)
      why = subject + " 年夏季少冰日更多。若海冰提早破碎，北极熊可能提前上岸，少了捕猎海豹的机会。";
    else
      why = subject + " 年秋冬少冰日更多。若可供捕猎的海冰迟迟未形成，北极熊可能要在岸上多等一段时间。";
    $("windowEffect").textContent = why;
  }
  function compareText() {
    const y = years[ix],
      base = years[ref],
      change = metric(ix) - metric(ref);
    const d =
      counts[ix] === null || counts[ref] === null
        ? null
        : counts[ix] - counts[ref];
    const row = (name, a, b, delta, unit) =>
      '<div class="valueSet"><div>' +
      name +
      " <small>（" +
      unit +
      "）</small></div><div><span>" +
      a +
      "</span><em>" +
      (delta === null ? "缺测" : sign(delta)) +
      "</em><span>" +
      b +
      "</span></div></div>";
    $("values").innerHTML =
      row("北极九月海冰范围", metric(ref), metric(ix), change, "万 km²") +
      row("哈德逊湾少冰日", counts[ref] ?? "—", counts[ix] ?? "—", d, "天");
    compareWindows(d);
    $("yearFinding").textContent =
      ix === ref
        ? "选两个不同年份，查看海冰范围和少冰日的变化。"
        : d === null
          ? "所选年份包含缺测，无法比较全年少冰日数。"
          : d === 0 ? "两年少冰日一样多，海冰的分布和厚度仍可能不同。"
          : change * d > 0
            ? (change > 0 ? y : base) + " 年是个例外。北极九月海冰范围更大，海湾却多了 " + Math.abs(d) + " 个少冰日。全北极一个月的冰况无法代表海湾全年。"
            : change === 0
              ? "北极九月海冰范围取整后相同，海湾的全年冰况却不同。"
              : (d > 0 ? y : base) + " 年北极九月的冰更少，海湾少冰日也更多，熊在冰上捕猎的时间可能更短。";
  }

  // Pearson's r and the least-squares line use the same complete-year subset.
  function scatter() {
    const time = axis === "time",
      mini = $("scatter").clientWidth < 510,
      w = mini ? 430 : 755,
      h = mini ? 326 : 378;
    const l = mini ? 41 : 48,
      r = w - 20,
      top = 24,
      bot = h - 42,
      sz = mini ? 14 : 15;
    const low = time ? 1979 : 330,
      high = time ? 2025 : 800;
    const x = (v) => l + ((v - low) * (r - l)) / (high - low),
      y = (d) => bot - ((d - 60) * (bot - top)) / 120;
    const samples = years.flatMap((yr, i) =>
      counts[i] === null
        ? []
        : [{ yr, i, v: time ? yr : metric(i), d: counts[i] }],
    );
    const xbar = mean(samples.map((p) => p.v)),
      ybar = mean(samples.map((p) => p.d));
    let xx = 0,
      yy = 0,
      xy = 0;
    for (const { v, d } of samples) {
      xx += (v - xbar) ** 2;
      yy += (d - ybar) ** 2;
      xy += (v - xbar) * (d - ybar);
    }
    const estimate = (v) => ybar + (xy / xx) * (v - xbar);
    const rho = xy / Math.sqrt(xx * yy);
    $("correlation").innerHTML =
      "<b>r = " +
      rho.toFixed(2) +
      "</b>　" +
      samples.length +
      " 年 · 虚线为线性拟合";
    $("scatterAxis").textContent = time ? "年份" : "北极九月海冰范围（万 km²）";
    $("analysisTitle").innerHTML = time
      ? "这些年，海湾的<span>少冰日变多了吗？</span>"
      : "北极海冰越少，<span>海湾少冰日就越多吗？</span>";
    document.querySelector(".analysisQuestion").innerHTML = time
      ? "<strong>总体在增加，年与年之间有波动。</strong>横轴是年份，点越高，海湾处于少冰状态的天数越多。"
      : "<strong>总体上是，但有例外。</strong>每个点代表一年。越往左，整个北极九月的冰越少。越往上，哈德逊湾全年的少冰日越多。";
    let s = "";
    for (let day = 60; day <= 180; day += 30)
      s +=
        line(l, y(day), r, y(day), "#dbe9f5", 1.25) +
        txt(l - 11, y(day) + 5, day, muted, sz, "end");
    const labels = time
      ? [1979, 1990, 2000, 2012, 2025]
      : [350, 450, 550, 650, 750];
    for (let tick of labels)
      s += txt(x(tick), h - 12, tick, muted, sz, "middle");
    const minX = Math.min(...samples.map((p) => p.v)),
      maxX = Math.max(...samples.map((p) => p.v));
    s += line(
      x(minX),
      y(estimate(minX)),
      x(maxX),
      y(estimate(maxX)),
      "#708ab0",
      2,
      "6 6",
    );
    // Render current and reference observations above neighbouring marks.
    const role = (p) => (p.i === ix ? 2 : p.i === ref ? 1 : 0);
    for (const p of samples.sort((a, b) => role(a) - role(b))) {
      const a = x(p.v),
        b = y(p.d),
        marked = role(p) > 0;
      const col =
        p.i === ix
          ? "#0666db"
          : p.i === ref
            ? "#eb6840"
            : "hsl(" +
              (191 + (25 * p.i) / 46) +
              " 77% " +
              (68 - (22 * p.i) / 46) +
              "%)";
      if (marked)
        s +=
          line(a, b, a, bot, col, 1.4, "3 5") +
          '<circle cx="' +
          a +
          '" cy="' +
          b +
          '" r="14" fill="' +
          col +
          '" opacity=".17" pointer-events="none"/>';
      const aria =
        p.yr +
        " 年，海冰 " +
        metric(p.i) +
        " 万平方千米，少冰日 " +
        p.d +
        " 天";
      s +=
        '<circle data-year="' +
        p.yr +
        '" role="button" aria-label="' +
        aria +
        '" aria-pressed="' +
        (ix === p.i) +
        '" tabindex="0" cx="' +
        a +
        '" cy="' +
        b +
        '" r="' +
        (marked ? 8 : mini ? 5.6 : 6.8) +
        '" fill="' +
        col +
        '" fill-opacity="' +
        (marked ? 1 : 0.81) +
        '" stroke="white" stroke-width="1.5"/>';
      if (marked) {
        const second = samples.find((q) => q.i !== p.i && role(q) > 0);
        const nearby =
          second &&
          Math.abs(x(second.v) - a) < 64 &&
          Math.abs(y(second.d) - b) < 40;
        const ty = nearby && p.i === ref ? b + 30 : b - 15;
        s +=
          '<g pointer-events="none" style="paint-order:stroke;stroke:white;stroke-width:4;stroke-linejoin:round">' +
          txt(clamp(a, l + 14, r - 14), ty, p.yr, col, sz + 1, "middle", 680) +
          "</g>";
      }
    }
    show(
      "scatter",
      h,
      s,
      "哈德逊湾年少冰日与" + (time ? "年份" : "北极九月海冰范围"),
      w,
    );
    $("scatter").firstElementChild.setAttribute("role", "group");
  }
  const dots = $("scatter");
  function selectDot(e) {
    const target = e.target.closest("[data-year]");
    if (!target) return;
    const yr = +target.dataset.year;
    clearTip();
    if (e.shiftKey) setBase(yr);
    else chooseYear(yr);
    if (e.type === "keydown")
      dots
        .querySelector('[data-year="' + yr + '"]')
        .focus({ preventScroll: true });
  }
  dots.onclick = selectDot;
  dots.onkeydown = (e) => {
    if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      selectDot(e);
    }
  };
  dots.onpointermove = (e) => {
    const el = e.target.closest("[data-year]");
    if (!el) {
      clearTip();
      return;
    }
    const yr = +el.dataset.year,
      j = yr - 1979;
    inspectAt(
      e,
      yr + " 年　" + metric(j) + " 万 km²  ·  " + counts[j] + " 个少冰日",
    );
  };
  dots.onpointerleave = clearTip;
  for (const b of $("axes").children)
    b.onclick = () => {
      axis = b.dataset.axis;
      for (const other of $("axes").children)
        other.setAttribute("aria-pressed", b === other);
      scatter();
    };
  new ResizeObserver(scatter).observe(dots);

  // These are illustrated ice conditions, never estimates of individual behaviour.
  const conditions = {
    snow: "广泛结冰",
    break: "退冰阶段",
    shore: "少冰日",
    freeze: "结冰阶段",
    missing: "无记录",
  };
  function classify(a, d) {
    const v = a[d];
    if (v == null) return "missing";
    if (v >= 80) return "snow";
    if (v < cut) return "shore";
    const prior = a.slice(Math.max(0, d - 7), d).filter((n) => n != null),
      later = a.slice(d + 1, d + 8).filter((n) => n != null);
    const falling =
      prior.length && later.length ? mean(later) < mean(prior) : d < 228;
    return falling ? "break" : "freeze";
  }
  function describe(id, j) {
    const a = daily[years[j]],
      v = a[dayIndex],
      state = classify(a, dayIndex),
      root = $(id);
    if (root.dataset.state !== state) {
      root.dataset.state = state;
      root.querySelector(".stateContext").textContent = conditions[state];
    }
    root.querySelector(".stateNumber").textContent =
      v === null ? "—" : v.toFixed(1) + "%";
    root.querySelector(".gauge i").style.width = (v || 0) + "%";
    return { state, v };
  }
  const shortDate = (d) => {
    const m = cal.findIndex((t) => t > d);
    return m + " 月 " + (d + 1 - cal[m - 1]) + " 日";
  };
  const questions = {
    bear: "的猎场有何不同？",
    seal: "有地方休息吗？",
    beluga: "上浮换气容易吗？",
  };
  // Keep the measured difference separate from the habitat illustration.
  function explainPair() {
    const species = $("pairAnimal").value;
    const a = daily[years[ref]][dayIndex], b = daily[years[ix]][dayIndex];
    const summary = $("sceneAnswer"), finding = $("pairFinding");
    $("pairWhen").textContent = "同是 " + shortDate(dayIndex);
    $("pairQuestion").textContent = questions[species];
    if (a == null || b == null) {
      summary.textContent = "当天记录不完整";
      finding.textContent = "有一侧缺少海冰观测，无法判断冰况差异。换个日期，或选择另一个年份。";
      return;
    }
    if (ix === ref) {
      summary.textContent = "两边都选了 " + years[ix] + " 年";
      finding.textContent = "换一个年份，或试试上面的 12 月 10 日示例，比较同一季节的冰况。";
      return;
    }
    const gap = Math.abs(b - a);
    const [less, more] = b < a ? [years[ix], years[ref]] : [years[ref], years[ix]];
    const equal = gap < 0.05;
    summary.textContent = equal
      ? "两年海冰占比相近"
      : less + " 年比 " + more + " 年低 " + gap.toFixed(1) + " 个百分点";
    const left = iceScene(a), right = iceScene(b);
    if (species === "beluga" && belugaSeason(dayIndex).away) {
      finding.textContent = belugaSeason(dayIndex).note + " 两图只比较假设白鲸在场时的换气条件。";
      return;
    }
    if (species === "beluga" && (left.balanced || right.balanced)) {
      const location = left.balanced && right.balanced ? "两幅图" :
        (left.balanced ? years[ref] : years[ix]) + " 年的图";
      finding.textContent = location + "假设水道连通，白鲸可以沿途换气。当天真实的冰隙分布还需局地观测。";
      return;
    }
    const bothLow = Math.max(a, b) < cut;
    const bothHigh = left.band === 4 && right.band === 4;
    if (left[species][1] === right[species][1]) {
      const shared = bothLow ? "这两天都属于少冰日。" : bothHigh
        ? "两年这一天的冰都很多。" : "两年这项活动的便利程度相近。";
      const reason = {
        bear: bothLow ? "熊可能都缺少能守候海豹的冰面。" : "能否伏击海豹，还要看当地冰面和海豹呼吸孔。",
        seal: bothLow ? "海豹上冰休息的地方可能都很少。" : "海豹需要稳固的冰面，春季育幼还需要积雪。",
        beluga: bothLow ? "开阔水面方便上浮，但不能说明白鲸更容易生存。" : "白鲸能否上浮，要看附近的水道和冰隙是否连通。",
      };
      finding.textContent = shared + reason[species];
      return;
    }
    const contrast = {
      bear: more + " 年海冰范围更大。" + less + " 年可供落脚的浮冰可能更少，北极熊也更难在冰上捕猎海豹。",
      seal: less + " 年能爬上去休息的浮冰可能更少。能否在冰上育幼还取决于季节、冰的稳定性和积雪。",
      beluga: less + " 年开阔水面可能更多，白鲸上浮换气更方便。" + more + " 年则更依赖畅通的冰隙。",
    };
    finding.textContent = contrast[species];
  }
  window.addEventListener("atlas-animal", explainPair);
  // A preset changes the observation and its reference as one selection.
  // Summer uses a date with all three animals in the estuary.
  function showRecord(year, summer = false) {
    pauseSeason();
    dayIndex = summer ? summerDay : winterDay;
    setPair(year === 2012 ? 2025 : 2012, year);
    window.dispatchEvent(new CustomEvent("atlas-observe", { detail: { summer } }));
  }
  $("pairExample").onclick = $("bayEnter").onclick = () => showRecord(2025);
  $("wildJump").onclick = $("swimTogether").onclick = () => showRecord(2025, true);
  for (const button of $("sceneChoices").querySelectorAll("[data-record]")) {
    const year = Number(button.dataset.record);
    const value = daily[year][winterDay].toFixed(1) + "%";
    button.querySelector("b").textContent = value;
    button.setAttribute("aria-label", year + " 年 12 月 10 日，海冰占历史冬季峰值的 " + value);
    button.onclick = () => showRecord(year);
  }
  function scene() {
    describe("referenceBear", ref);
    describe("currentBear", ix);
    const date = shortDate(dayIndex);
    $("bearDay").value = dayIndex;
    rangePaint("bearDay");
    $("bearDate").textContent = date;
    $("bearDay").setAttribute("aria-valuetext", date);
    window.dispatchEvent(new Event("atlas-scene"));
    explainPair();
    for (const b of $("dates").children)
      b.setAttribute("aria-pressed", +b.dataset.day === dayIndex);
    const marker = $("dayMarker");
    if (marker) marker.style.left = (100 * dayIndex) / 364 + "%";
  }
  function pairedCurves() {
    $("refKey").textContent = years[ref];
    $("obsKey").textContent = years[ix];
    $("cutKey").textContent = cut + "% 阈值";
    const c = $("bothCurves"),
      w = Math.max(280, c.clientWidth),
      h = 58;
    let s = "",
      x = (i) => (w * i) / 364,
      y = (v) => 53 - v * 0.48;
    for (const i of cal.slice(1, -1))
      s += line(x(i), 0, x(i), h, "#bed5eb", 1, "3 5");
    s += line(0, y(cut), w, y(cut), "#88a1ba", 1.5, "5 4");
    for (const j of [ref, ix]) {
      const data = daily[years[j]],
        clr = j === ix ? blue : alt;
      let run = [];
      for (let d = 0; d <= 365; d++) {
        if (data[d] == null) {
          if (run.length) s += path(run, clr, 2.65);
          run = [];
        } else run.push([x(d), y(data[d])]);
      }
    }
    show("bothCurves", h, s, "蓝线为观测年，橙线为对照年，虚线为阈值", w);
    c.insertAdjacentHTML("beforeend", '<b id="dayMarker"></b>');
    $("dayMarker").style.left = (100 * dayIndex) / 364 + "%";
  }
  let cycleTimer = null,
    advancing = false;
  function cycleLabel(playing) {
    $("cycleYears").setAttribute("aria-pressed", playing);
    $("cycleYears").innerHTML = playing
      ? icon("pause") + "暂停逐年播放"
      : icon("play") + "逐年看这天";
  }
  function pauseSeason() {
    if (cycleTimer !== null) {
      clearInterval(cycleTimer);
      cycleTimer = null;
      cycleLabel(false);
    }
    if (seasonTimer !== null) {
      clearInterval(seasonTimer);
      seasonTimer = null;
    }
    $("bearPlay").innerHTML = icon("play");
    $("bearPlay").setAttribute("aria-label", "播放一年");
  }
  function moveDay(d) {
    pauseSeason();
    chooseDay(years[ix], clamp(d, 0, 364));
  }
  $("bearPlay").onclick = () => {
    if (seasonTimer !== null) {
      pauseSeason();
      return;
    }
    pauseSeason();
    stop();
    if (dayIndex === 364) chooseDay(years[ix], 0);
    $("bearPlay").innerHTML = icon("pause");
    $("bearPlay").setAttribute("aria-label", "暂停日期播放");
    seasonTimer = setInterval(() => {
      chooseDay(years[ix], Math.min(364, dayIndex + 3));
      if (dayIndex === 364) pauseSeason();
    }, 140);
  };
  $("cycleYears").onclick = () => {
    const playing = cycleTimer !== null;
    pauseSeason();
    stop();
    if (playing) return;
    if (ix === years.length - 1) chooseYear(years[0]);
    cycleLabel(true);
    cycleTimer = setInterval(() => {
      advancing = true;
      try {
        if (ix < years.length - 1) chooseYear(years[ix + 1]);
      } finally {
        advancing = false;
      }
      if (ix === years.length - 1) pauseSeason();
    }, 900);
  };
  $("dayBefore").onclick = () => moveDay((dayIndex + 364) % 365);
  $("dayAfter").onclick = () => moveDay((dayIndex + 1) % 365);
  $("bearDay").oninput = (e) => moveDay(+e.target.value);
  for (let b of $("dates").children) b.onclick = () => moveDay(+b.dataset.day);
  for (let m = 0; m < 12; m++) {
    const b = document.createElement("button");
    b.textContent = m + 1 + "月";
    b.style.left = (100 * monthMid(m)) / 365 + "%";
    b.onclick = () => moveDay(Math.floor(monthMid(m)));
    $("months").append(b);
  }
  const dayFromChart = (p) =>
    clamp(
      Math.round((364 * p.x) / Math.max(280, $("bothCurves").clientWidth)),
      0,
      364,
    );
  scrub(
    "bothCurves",
    (p) => {
      const d = dayFromChart(p);
      const display = (j) => {
        const v = daily[years[j]][d];
        return years[j] + " 年 " + (v == null ? "缺测" : v.toFixed(1) + "%");
      };
      return shortDate(d) + "　" + display(ref) + " · " + display(ix);
    },
    (p) => moveDay(dayFromChart(p)),
  );
  new ResizeObserver(pairedCurves).observe($("bothCurves"));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseSeason();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && (seasonTimer !== null || cycleTimer !== null))
      pauseSeason();
  }).observe($("bearPlay"));
  function surveyForYear() {
    const yr = years[ix],
      first = region === 42 ? 2011 : 2012,
      index = [first, 2016, 2021].indexOf(yr);
    const match = POLAR.surveys[region][index];
    const status = $("bearSurvey");
    if (match) {
      status.innerHTML =
        "<b>" +
        regionName() +
        " · " +
        match[0] +
        " 年调查</b><span>估计 " +
        match[1] +
        " 只，95% 置信区间 " +
        match[2] +
        "–" +
        match[3] +
        " 只</span>";
      if (survey !== index) {
        survey = index;
        bear();
      }
    } else {
      status.innerHTML =
        "<b>" +
        yr +
        " 年 · " +
        regionName() +
        "</b><span>收录的调查中没有该年记录。点选下方调查行可切换年份。</span>";
    }
  }
  function sync() {
    if (!advancing) pauseSeason();
    $("selectedYear").value = $("bearYear").value = years[ix];
    $("baseYear").value = $("bearRef").value = years[ref];
    $("annualMap").textContent = compare ? "年份对比" : "单年海冰";
    compareText();
    scatter();
    pointSelection();
    pairedCurves();
    scene();
    surveyForYear();
  }
  window.addEventListener("atlas-day", scene);
  window.addEventListener("atlas-year", sync);
  window.addEventListener("atlas-region", surveyForYear);
  window.addEventListener("atlas-cut", () => {
    getCounts();
    sync();
  });
  getCounts();
  sync();
})();
