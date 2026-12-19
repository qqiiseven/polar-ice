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
          "海冰退到远处后，哈德逊湾的北极熊会在岸边等待结冰。能站在冰上捕猎海豹的机会也随之减少。",
        ],
        [
          "游过海面",
          "入水游泳",
          "在开阔水域游泳的北极熊",
          "浮冰相隔较远时，北极熊有时要下水游到下一块冰。同样的距离，游泳通常比在冰上行走更耗能。",
        ],
        [
          "跨越浮冰",
          "跨越浮冰",
          "跃过两块浮冰间隙的北极熊",
          "浮冰仍能提供落脚点。冰面一旦破碎，北极熊就需要在跨越冰缝、绕路和下水之间选择。",
        ],
        [
          "守候猎物",
          "冰上伏猎",
          "俯身守在海豹呼吸孔旁的北极熊",
          "成片的海冰提供捕猎平台。北极熊会守在海豹的呼吸孔旁，等待海豹浮出水面。",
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
          "环斑海豹可以在海中游动和觅食。但如果海冰在育幼期提前融化，幼崽可能失去雪穴的庇护。",
        ],
        [
          "浮出水面",
          "水面换气",
          "在碎冰间探出头的环斑海豹",
          "开阔水面方便海豹探头换气。周围只剩小块碎冰时，能让它爬上去休息的地方也少了。",
        ],
        [
          "冰上换毛",
          "冰上休息",
          "趴在浮冰上晒太阳的环斑海豹",
          "春季雪穴融化后，环斑海豹常趴在冰上晒太阳、换毛。浮冰给它们提供了离水休息的地方。",
        ],
        [
          "雪穴育幼",
          "雪穴育幼",
          "环斑海豹与白色幼崽躲在雪穴中",
          "冬末春初，稳定海冰上还要有足够的积雪，母海豹才能挖出雪穴。幼崽在里面避寒，也更不容易被发现。",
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
          "夏季，西哈德逊湾的白鲸常在河口聚集。浅水河口提供育幼和觅食的场所，白鲸的到来还与季节性迁徙有关。",
        ],
        [
          "浮出换气",
          "浮出换气",
          "在零散浮冰间上浮喷气的白鲸",
          "白鲸用肺呼吸，必须定期回到水面。海面较开阔时，它不必专门寻找冰层上的开口。",
        ],
        [
          "穿行冰道",
          "穿行冰道",
          "沿浮冰之间的水道游动的白鲸",
          "浮冰之间有相连的水道，白鲸能沿水道游动、换气。相同的海冰范围下，水道也可能有完全不同的形状。",
        ],
        [
          "寻找冰隙",
          "冰下寻隙",
          "游向冰层上方透光裂口的白鲸",
          "冰面下的白鲸要找到通向空气的裂隙。若风把冰缝合拢，白鲸可能受困。能否换气取决于附近有没有开口。",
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
  const iceLevel = (v) =>
    v == null ? -1 : v < cut ? 0 : v < 55 ? 1 : v < 80 ? 2 : 3;
  const observed = () => daily[years[ix]][dayIndex];
  const selectedDate = () => {
    const m = cal.findIndex((end) => end > dayIndex);
    return (
      years[ix] + " 年 " + m + " 月 " + (dayIndex + 1 - cal[m - 1]) + " 日"
    );
  };
  const boundaries = () => [0, cut, 55, 80, 100];
  const poses = Array.from({ length: 4 }, (_, i) => {
    const b = document.createElement("button");
    b.innerHTML =
      '<span class="wildShot" data-pose="' + i + '"></span><span></span>';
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
    const edges = boundaries();
    poses.forEach((button, i) => {
      const label = species.poses[i][0];
      button.setAttribute("aria-pressed", i === k);
      button.lastElementChild.textContent = label;
      button.title = label + " · " + edges[i] + "% 至 " + edges[i + 1] + "%";
    });
    $("wildName").textContent = species.name;
    const pose = species.poses[k];
    $("animalState").textContent = pose ? pose[0] : "当天缺少记录";
    $("photoIndex").textContent = pose ? "0" + (k + 1) + " / 04" : "";
    $("animalImpact").textContent = pose
      ? pose[3]
      : "这一天没有海冰记录。可以拖动滑块试验不同冰况，或在下方改选日期。";
    frame.setAttribute(
      "aria-label",
      pose ? pose[2] + "，生态示意" : "当日冰况缺测",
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
  function changeAnimal(id) {
    animal = id;
    for (const btn of buttons)
      btn.setAttribute("aria-pressed", btn.dataset.animal === animal);
    $("pairAnimal").value = animal;
    updatePair();
    draw();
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
