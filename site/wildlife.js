"use strict";
// Only the regional ice series is measured. The four illustrated situations
// are examples of how each species uses ice and open water.
(() => {
  const animals = {
    bear: {
      name: "北极熊",
      poses: [
        [
          "上岸等待",
          "岸边休息",
          "岸边休息的北极熊",
          "北极熊在岸上很难接近海豹。若海湾迟迟不结冰，它就得靠储存的脂肪再撑一段时间。",
          { label: "捕猎受限", tone: "limited", headline: "冰上捕猎的机会少了" },
        ],
        [
          "游过海面",
          "入水游泳",
          "在开阔水域游泳的北极熊",
          "当浮冰相隔很远，北极熊可能得游到下一块冰上去找猎物。游过同样的距离比在冰上走更耗能。",
          { label: "游泳耗能", tone: "limited", headline: "游得越远，消耗越大" },
        ],
        [
          "跨越浮冰",
          "跨越浮冰",
          "跃过两块浮冰间隙的北极熊",
          "大块浮冰能让北极熊落脚、搜寻海豹。冰块之间的水道如果太宽，它就得绕路或下水。",
          { label: "有冰可站", tone: "good", headline: "能上冰寻找海豹，但要跨过冰缝" },
        ],
        [
          "守候猎物",
          "冰上伏猎",
          "俯身守在海豹呼吸孔旁的北极熊",
          "稳固的冰面让北极熊能守在海豹的呼吸孔旁。海豹上浮换气时，北极熊就有机会捕猎、补充脂肪。",
          { label: "利于捕猎", tone: "good", headline: "有了伏击海豹的平台" },
        ],
      ],
    },
    seal: {
      name: "环斑海豹",
      poses: [
        [
          "水下游动",
          "潜入水中",
          "开阔水面下游动的环斑海豹",
          "海豹仍能下水觅食，但缺少能爬上去休息的冰面。若春季育幼时就已融冰，幼崽还可能失去雪穴的庇护。",
          { label: "冰上休息难", tone: "limited", headline: "难找休息的冰面" },
        ],
        [
          "浮出水面",
          "水面换气",
          "在碎冰间探出头的环斑海豹",
          "开阔水面方便海豹探头换气。可如果只剩小块碎冰，能让它们爬上去休息的地方就少了。",
          { label: "休息地少", tone: "limited", headline: "换气容易，上冰休息难" },
        ],
        [
          "冰上换毛",
          "冰上休息",
          "趴在浮冰上晒太阳的环斑海豹",
          "较大的浮冰能让海豹离水休息。到了换毛季，它们还会长时间趴在冰上晒太阳。",
          { label: "能上冰休息", tone: "good", headline: "能上冰休息、换毛" },
        ],
        [
          "雪穴育幼",
          "冰上栖息",
          "环斑海豹与白色幼崽躲在雪穴中",
          "春季育幼时，稳定的冰面上还要有足够厚的积雪，母海豹才能挖出雪穴，让幼崽避寒、躲避天敌。",
          { label: "利于休息", tone: "good", headline: "能上冰休息，育幼还得有雪" },
        ],
      ],
    },
    beluga: {
      name: "白鲸",
      poses: [
        [
          "河口活动",
          "河口伴游",
          "在浅水河口游动的白鲸母子",
          "夏季白鲸常在西哈德逊湾的河口聚集。开阔水面方便换气，但仅凭这一点，无法判断白鲸能否找到足够的食物。",
          { label: "换气方便", tone: "good", headline: "开阔水面方便换气" },
        ],
        [
          "浮出换气",
          "浮出换气",
          "在零散浮冰间上浮喷气的白鲸",
          "白鲸用肺呼吸，必须定期回到水面。浮冰稀疏时，它能就近上浮换气，不必专门寻找冰层上的开口。",
          { label: "容易上浮", tone: "good", headline: "浮冰之间就能上浮呼吸" },
        ],
        [
          "穿行冰道",
          "穿行冰道",
          "沿浮冰之间的水道游动的白鲸",
          "只要冰间的水道相连，白鲸就能沿途游动、换气。全湾冰量相同，附近的水道也可能一条通畅、一条封闭。",
          { label: "需通畅水道", tone: "mixed", headline: "能否换气，要看水道" },
        ],
        [
          "寻找冰隙",
          "冰下寻隙",
          "游向冰层上方透光裂口的白鲸",
          "白鲸能在冰下游动，却不能穿过整块冰呼吸。若风把冰缝合拢，白鲸就可能因找不到换气口而受困。",
          { label: "换气受限", tone: "limited", headline: "冰缝一合，换气就难了" },
        ],
      ],
    },
  };
  const lab = $("habitat"),
    slider = $("iceShare"),
    frame = $("wildFrame");
  let animal = "bear",
    manual = null,
    meltTimer = null,
    lastObservation = null,
    previousSlide = "";
  const observed = () => daily[years[ix]][dayIndex];
  const selectedDate = () => {
    const m = cal.findIndex((end) => end > dayIndex);
    return (
      years[ix] + " 年 " + m + " 月 " + (dayIndex + 1 - cal[m - 1]) + " 日"
    );
  };
  const boundaries = () => [0, cut, 55, 80, 100];
  // Describe the task in this illustration, not the animal's survival odds.
  function outcome(node, pose) {
    node.dataset.tone = pose ? pose[4].tone : "missing";
    node.textContent = pose ? pose[4].label : "无法判断";
  }
  const poses = Array.from({ length: 4 }, (_, i) => {
    const b = document.createElement("button");
    b.innerHTML =
      '<span class="wildShot" data-pose="' + i + '"></span><span class="iceEffect"></span>';
    b.onclick = () => {
      const edges = boundaries();
      manualValue([0, Math.round((edges[1] + edges[2]) / 2), 67, 100][i]);
    };
    $("poseOptions").append(b);
    return b;
  });
  // A section through an illustrative ice edge. The extent of the ice strip
  // follows the slider at every input event, independently of the photo changes.
  const strip = $("iceStrip");
  function sea(v) {
    const w = strip.clientWidth,
      h = strip.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2),
      ctx = strip.getContext("2d");
    if (
      strip.width !== Math.round(w * dpr) ||
      strip.height !== Math.round(h * dpr)
    ) {
      strip.width = Math.round(w * dpr);
      strip.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (v === null) return;
    const r = v / 100,
      line = h * 0.47,
      extent = r * w;
    const gradient = (a, b, top, bottom) => {
      const grad = ctx.createLinearGradient(0, top, 0, bottom);
      grad.addColorStop(0, a);
      grad.addColorStop(1, b);
      return grad;
    };
    function fillPath(points, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const p of points.slice(1)) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = gradient("#d8effe", "#f1fbff", 0, line);
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w + 65; x += 63) {
      fillPath(
        [
          [x - 35, line],
          [x - 12, line - 3],
          [x, line - 10],
          [x + 8, line - 8],
          [x + 32, line],
        ],
        "#bce0f6",
      );
    }
    ctx.fillStyle = gradient("#44c2e6", "#1269bf", line, h);
    ctx.fillRect(0, line, w, h - line);
    for (let i = 0; i < 38; i++) {
      const x = (i * 73 + 11) % w,
        y = line + 2.5 + ((i * 31) % (h * 0.44));
      ctx.fillStyle = i % 3 ? "#eafaff66" : "#80e8ff66";
      ctx.fillRect(x, y, 4 + (i % 15), 1.1);
    }
    const widths = [0.27, 0.17, 0.22, 0.12, 0.08, 0.14];
    let x = 0;
    widths.forEach((amt, i) => {
      const end = x + extent * amt,
        gap = Math.min((end - x) * 0.26, Math.pow(1 - r, 2) * 13);
      const a = x + (i ? gap : 0),
        b = end,
        span = b - a,
        top = line - (4 + ((i * 11) % 6)),
        bottom = line + Math.min(h * 0.38, 3 + span * 0.23);
      if (span > 0.2) {
        fillPath(
          [
            [a, top],
            [b, top + 1],
            [b - span * 0.05, line + 3],
            [a + span * 0.79, bottom],
            [a + span * 0.24, bottom - 2],
            [a, line + 4],
          ],
          gradient("#b7f6ff", "#46cde4", top, bottom),
        );
        fillPath(
          [
            [a, top],
            [b, top + 1],
            [b - span * 0.25, bottom],
            [a + span * 0.47, line + 3],
          ],
          "#e8fdff64",
        );
        fillPath(
          [
            [a, top],
            [a + span * 0.23, top - 2],
            [a + span * 0.37, top - 1],
            [a + span * 0.64, top - 4],
            [b, top - 2],
            [b, top + 2],
            [a + span * 0.33, top + 4],
            [a, top + 2],
          ],
          "#fff",
        );
        ctx.fillStyle = "#007fc322";
        ctx.fillRect(a, line, span, 1);
      }
      x = end;
    });
  }
  function updatePair() {
    const idx = iceLevel(observed());
    $("homeShot").dataset.animal = animal;
    $("homeShot").dataset.pose = idx;
    $("homeShot").hidden = idx < 0;
    for (const [id, j] of [
      ["referenceBear", ref],
      ["currentBear", ix],
    ]) {
      const root = $(id),
        img = root.querySelector(".bearArt"),
        k = iceLevel(daily[years[j]][dayIndex]);
      const pose = animals[animal].poses[k];
      root.dataset.animal = animal;
      img.dataset.pose = k;
      img.setAttribute(
        "aria-label",
        pose ? pose[2] + "，场景示意" : "当日海冰缺测",
      );
      root.querySelector(".stateLabel").textContent = pose
        ? pose[1]
        : "当日缺测";
      const impact = root.querySelector(".pairImpact");
      if (impact) outcome(impact, pose);
    }
  }
  function draw() {
    const value = manual ?? observed(),
      k = iceLevel(value),
      species = animals[animal];
    const mode =
      manual != null ? "manual" : value == null ? "missing" : "observed";
    lab.dataset.mode = mode;
    lab.dataset.animal = animal;
    const reading =
      value == null
        ? "—"
        : (manual != null ? +value.toFixed(1) : value.toFixed(1)) + "%";
    $("habitatMode").textContent =
      mode === "manual"
        ? "假设冰况"
        : mode === "missing"
          ? "当日缺测"
          : "海冰观测";
    $("habitatValue").textContent = reading;
    slider.value = value ?? 0;
    rangePaint("iceShare");
    slider.setAttribute(
      "aria-valuetext",
      mode === "missing"
        ? "暂无观测，拖动进入假设模式"
        : reading + " · " + $("habitatMode").textContent,
    );
    $("habitatOrigin").textContent =
      selectedDate() +
      (observed() == null ? " · 缺测" : " · " + observed().toFixed(1) + "%");
    $("resetHabitat").disabled = manual == null;
    const pose = species.poses[k];
    const edges = boundaries();
    poses.forEach((button, i) => {
      const option = species.poses[i];
      button.setAttribute("aria-pressed", i === k);
      outcome(button.lastElementChild, option);
      button.title = option[0] + " · " + edges[i] + "% 至 " + edges[i + 1] + "%";
      button.setAttribute("aria-label", button.title + "，" + option[4].label);
    });
    for (const button of buttons) {
      outcome(button.querySelector(".iceEffect"), animals[button.dataset.animal].poses[k]);
    }
    $("wildName").textContent = pose ? species.name + " · " + pose[0] : species.name;
    $("animalState").textContent = pose ? pose[4].headline : "当天缺少记录";
    $("photoIndex").textContent = pose ? "0" + (k + 1) + " / 04" : "";
    $("animalImpact").textContent = pose
      ? pose[3]
      : "这一天没有海冰记录。可以拖动滑块试验不同冰况，或在下方改选日期。";
    frame.setAttribute(
      "aria-label",
      pose ? pose[2] + "，" + pose[4].headline + "，生态示意" : "当日冰况缺测",
    );
    const key = animal + k;
    if (previousSlide !== key) {
      const shot = $("activeShot");
      shot.dataset.pose = k;
      if (!reduce.matches && previousSlide && k >= 0)
        shot.animate([{ opacity: 0.32 }, { opacity: 1 }], {
          duration: 185,
          easing: "ease-out",
        });
      previousSlide = key;
    }
    sea(value);
  }
  function stopMelt() {
    clearInterval(meltTimer);
    meltTimer = null;
    $("playMelt").setAttribute("aria-pressed", "false");
    $("playMelt").innerHTML = icon("play") + "播放退冰";
  }
  function manualValue(v) {
    stopMelt();
    stop();
    manual = clamp(v, 0, 100);
    draw();
  }
  slider.addEventListener("input", () => manualValue(+slider.value));
  slider.addEventListener("pointerdown", stopMelt);
  $("playMelt").onclick = () => {
    if (meltTimer !== null) {
      stopMelt();
      return;
    }
    stop();
    manual = 100;
    draw();
    $("playMelt").innerHTML = icon("pause") + "暂停退冰";
    $("playMelt").setAttribute("aria-pressed", "true");
    meltTimer = setInterval(() => {
      manual = Math.max(0, manual - 1);
      draw();
      if (manual === 0) stopMelt();
    }, 100);
  };
  $("resetHabitat").onclick = () => {
    stopMelt();
    manual = null;
    draw();
  };
  const buttons = [...$("animalTabs").children];
  for (const button of buttons) {
    const effect = document.createElement("span");
    effect.className = "iceEffect";
    button.append(effect);
  }
  function changeAnimal(id) {
    animal = id;
    for (const btn of buttons)
      btn.setAttribute("aria-pressed", btn.dataset.animal === animal);
    $("pairAnimal").value = animal;
    updatePair();
    draw();
    window.dispatchEvent(new Event("atlas-animal"));
  }
  for (const button of buttons)
    button.onclick = () => changeAnimal(button.dataset.animal);
  $("pairAnimal").onchange = (e) => changeAnimal(e.target.value);
  $("guideLink").onclick = () => {
    stopMelt();
    manual = null;
    changeAnimal($("polar").dataset.selected);
  };
  function syncObserved() {
    const point = years[ix] + "-" + dayIndex;
    if (point !== lastObservation) {
      manual = null;
      stopMelt();
      lastObservation = point;
    }
    updatePair();
    draw();
  }
  window.addEventListener("atlas-scene", syncObserved);
  new ResizeObserver(() => sea(manual ?? observed())).observe(strip);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && meltTimer !== null) stopMelt();
  }).observe(slider);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && meltTimer !== null) stopMelt();
  });
  // This is an independent model illustration, anchored to December 10.
  function showFreeze(freeze) {
    const checkDay = cal[11] + 10;
    const difference = freeze - checkDay;
    const count = Math.round(Math.abs(difference));
    const waiting = difference > 0;
    $("warmPhoto").dataset.pose = waiting ? "0" : "3";
    $("warmPhoto").setAttribute(
      "aria-label",
      waiting ? "北极熊在岸边等待的示意图" : "北极熊在冰面捕猎的示意图",
    );
    $("warmReading").textContent =
      count === 0
        ? "接近模型平均结冰日"
        : waiting
          ? "距平均结冰日还有约 " + count + " 天"
          : "平均结冰日已过约 " + count + " 天";
    $("warmImpact").textContent = waiting
      ? "这一带仍处在模型的薄冰期。北极熊可能要在岸上等得更久。"
      : "这一带已过模型的薄冰期。可供捕猎的冰面还取决于当地的冰况。";
  }
  window.addEventListener("atlas-freeze", (e) => showFreeze(e.detail));
  showFreeze(scenario[region][Math.round(2 * (temp - 1))][5]);
  syncObserved();
})();
