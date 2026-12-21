"use strict";
// Only the regional ice series is measured. The five illustrated situations
// are examples of how each species uses ice and open water.
(() => {
  const animals = {
    bear: {
      name: "北极熊",
      poses: [
        [
          "北极熊在岸上很难接近海豹。若海湾迟迟不结冰，它就得靠储存的脂肪再撑一段时间。",
          "冰上捕猎的机会少了",
        ],
        [
          "当浮冰相隔很远，北极熊可能得游到下一块冰上去找猎物。游过同样的距离比在冰上走更耗能。",
          "游得越远，消耗越大",
        ],
        [
          "一小块冰能让北极熊暂时停下来观察。要沿着冰面追踪海豹，它还需要相互靠近、能连成一片的浮冰。",
          "有冰可站，猎场却很零散",
        ],
        [
          "大块浮冰能让北极熊落脚、搜寻海豹。冰块之间的水道如果太宽，它就得绕路或下水。",
          "能上冰寻找海豹，但要跨过冰缝",
        ],
        [
          "稳固的冰面让北极熊能守在海豹的呼吸孔旁。海豹上浮换气时，北极熊就有机会捕猎、补充脂肪。",
          "有了伏击海豹的平台",
        ],
      ],
    },
    seal: {
      name: "环斑海豹",
      poses: [
        [
          "海豹仍能下水觅食，但缺少能爬上去休息的冰面。若春季育幼时就已融冰，幼崽还可能失去雪穴的庇护。",
          "难找休息的冰面",
        ],
        [
          "开阔水面方便海豹探头换气。可如果只剩小块碎冰，能让它们爬上去休息的地方就少了。",
          "换气容易，上冰休息难",
        ],
        [
          "海豹可以从冰缝里探出头呼吸。要爬出水面休息，还得找到能承受身体重量的浮冰。",
          "换气容易，休息还得找浮冰",
        ],
        [
          "较大的浮冰能让海豹离水休息。到了换毛季，它们还会长时间趴在冰上晒太阳。",
          "能上冰休息、换毛",
        ],
        [
          "春季育幼时，稳定的冰面上还要有足够厚的积雪，母海豹才能挖出雪穴，让幼崽避寒、躲避天敌。",
          "能上冰休息，育幼还得有雪",
        ],
      ],
    },
    beluga: {
      name: "白鲸",
      poses: [
        [
          "夏季白鲸常在西哈德逊湾的河口聚集。开阔水面方便换气，但仅凭这一点，无法判断白鲸能否找到足够的食物。",
          "开阔水面方便换气",
        ],
        [
          "浮冰稀疏时，白鲸能在大片开阔水域巡游，沿途都有浮出水面换气的机会。",
          "巡游途中随时能换气",
        ],
        [
          "白鲸要定期上浮呼吸。浮冰间有足够的开口时，它能就近换气，再回到水下。",
          "浮冰之间就能上浮呼吸",
        ],
        [
          "只要冰间的水道相连，白鲸就能沿途游动、换气。全湾冰量相同，附近的水道也可能一条通畅、一条封闭。",
          "能否换气，要看水道",
        ],
        [
          "白鲸能在冰下游动，却不能穿过整块冰呼吸。若风把冰缝合拢，白鲸就可能因找不到换气口而受困。",
          "冰缝一合，换气就难了",
        ],
      ],
    },
  };
  const lab = $("habitat"),
    slider = $("iceShare"),
    shot = $("activeShot");
  const trial = window.iceTrial;
  let animal = "bear",
    meltTimer = null,
    lastObservation = null;
  const observed = () => daily[years[ix]][dayIndex];
  const selectedDate = () => {
    const m = cal.findIndex((end) => end > dayIndex);
    return (
      years[ix] + " 年 " + m + " 月 " + (dayIndex + 1 - cal[m - 1]) + " 日"
    );
  };
  function outcome(node, activity) {
    const tone = activity?.[1] ?? "missing";
    node.dataset.tone = tone === "favorable" ? "good" : tone;
    node.textContent = activity?.[2] ?? "无法判断";
  }
  const examples = [0, 23, 40, 68, 100];
  const poses = examples.map((percent) => {
    const b = document.createElement("button");
    b.innerHTML =
      '<span class="wildShot" data-pose="' + iceScene(percent).pose + '"></span><span class="iceEffect"></span>';
    b.firstElementChild.dataset.ice = percent;
    b.onclick = () => manualValue(percent);
    $("poseOptions").append(b);
    return b;
  });
  // A section through an illustrative ice edge. The extent of the ice strip
  // follows the slider at every input event, independently of the animation.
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
    const idx = iceScene(observed())?.pose ?? -1;
    $("homeShot").dataset.animal = animal;
    $("homeShot").dataset.pose = idx;
    $("homeShot").hidden = idx < 0;
    for (const [id, j] of [
      ["referenceBear", ref],
      ["currentBear", ix],
    ]) {
      const root = $(id),
        img = root.querySelector(".bearArt"),
        value = daily[years[j]][dayIndex],
        scene = estuaryScene(value, belugaSeason(dayIndex)),
        k = scene?.pose ?? -1;
      root.dataset.animal = animal;
      img.dataset.pose = k;
      img.dataset.ice = value ?? "";
      img.setAttribute(
        "aria-label",
        scene ? animals[animal].name + " · " + scene[animal][0] + "，场景示意" : "当日海冰缺测",
      );
      root.querySelector(".stateLabel").textContent = scene?.[animal][0] ?? "当日缺测";
      const impact = root.querySelector(".pairImpact");
      if (impact) outcome(impact, scene?.[animal]);
    }
  }
  function draw() {
    const manual = trial.value,
      value = manual ?? observed(),
      route = manual == null ? belugaSeason(dayIndex) : null,
      scene = estuaryScene(value, route),
      k = scene?.band ?? -1,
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
    const activity = scene?.[animal];
    const caption = document.querySelector("#habitat .dragCaption b");
    caption.textContent = scene?.balanced ? "✓ 三种活动条件均满足" : "← 拖动看变化 →";
    caption.style.color = scene?.balanced ? "var(--mint)" : "";
    poses.forEach((button, i) => {
      const example = iceScene(examples[i])[animal];
      button.setAttribute("aria-pressed", i === k);
      outcome(button.lastElementChild, i === k ? activity : example);
      button.title = examples[i] + "% · " + example[0];
      button.setAttribute("aria-label", button.title + "，" + example[2]);
    });
    for (const button of buttons) {
      outcome(button.querySelector(".iceEffect"), scene?.[button.dataset.animal]);
    }
    const channel = scene?.balanced && animal === "beluga";
    const away = activity?.[1] === "away";
    const headline = away ? "此时白鲸通常不在河口"
      : channel ? "水道相连，沿途都能换气" : pose?.[1] ?? "当天缺少记录";
    $("wildName").textContent = activity ? species.name + " · " + activity[0] : species.name;
    $("animalState").textContent = headline;
    $("photoIndex").textContent = pose ? "0" + (k + 1) + " / 05" : "";
    $("animalImpact").textContent = pose
      ? (away ? route.note + " 图中仅示意这种冰况下的换气条件。" : channel ? activity[3] : pose[0])
      : "这一天没有海冰记录。可以拖动滑块试验不同冰况，或在下方改选日期。";
    shot.setAttribute(
      "aria-label",
      pose ? species.name + " · " + activity[0] + "，" + headline + "，生态示意" : "当日冰况缺测",
    );
    shot.dataset.pose = scene?.pose ?? -1;
    shot.dataset.ice = value ?? "";
    window.dispatchEvent(new Event("atlas-wildlife"));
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
    trial.set(clamp(v, 0, 100), "habitat");
  }
  slider.addEventListener("input", () => manualValue(+slider.value));
  slider.addEventListener("pointerdown", stopMelt);
  $("playMelt").onclick = () => {
    if (meltTimer !== null) {
      stopMelt();
      return;
    }
    stop();
    trial.set(100, "habitat");
    $("playMelt").innerHTML = icon("pause") + "暂停退冰";
    $("playMelt").setAttribute("aria-pressed", "true");
    meltTimer = setInterval(() => {
      trial.set(Math.max(0, trial.value - 1), "habitat");
      if (trial.value === 0) stopMelt();
    }, 100);
  };
  $("resetHabitat").onclick = () => {
    stopMelt();
    trial.set(null, "habitat");
  };
  const buttons = [...$("animalTabs").children];
  for (const button of buttons) {
    const effect = document.createElement("span");
    effect.className = "iceEffect";
    button.append(effect);
  }

  // The comparison reads #pairAnimal. Keep it in sync whichever chapter
  // selected the animal, including the link from the 3D world.
  const select = $("pairAnimal"), picker = $("pairPicker"), menu = $("pairChoices");
  const portrait = picker.querySelector(".wildShot");
  const choices = Array.from(select.options, option => {
    const item = document.createElement("div");
    item.setAttribute("role", "option");
    item.dataset.animal = option.value;
    item.id = "pairChoice-" + option.value;
    const avatar = document.createElement("span");
    avatar.setAttribute("aria-hidden", "true");
    avatar.className = "wildShot";
    avatar.dataset.pose = { bear: 1, seal: 2, beluga: 0 }[option.value];
    item.append(avatar, option.text);
    item.onclick = () => changeAnimal(option.value);
    menu.append(item);
    return item;
  });
  let cursor;
  function closePicker() {
    menu.hidden = true;
    picker.setAttribute("aria-expanded", "false");
    picker.removeAttribute("aria-activedescendant");
  }
  function syncPicker() {
    closePicker();
    select.value = animal;
    const name = select.selectedOptions[0].text;
    picker.querySelector(".pickerName").textContent = name;
    picker.setAttribute("aria-label", "选择同日对照动物，当前为" + name);
    portrait.dataset.animal = animal;
    portrait.dataset.pose = choices[select.selectedIndex].firstElementChild.dataset.pose;
    for (const item of choices)
      item.setAttribute("aria-selected", item.dataset.animal === animal);
  }
  function highlight(index, keyboard) {
    cursor = (index + choices.length) % choices.length;
    picker.setAttribute("aria-activedescendant", choices[cursor].id);
    choices.forEach((item, i) => item.classList.toggle("keyFocus", keyboard && cursor === i));
  }
  function openPicker() {
    picker.focus({ preventScroll: true });
    picker.setAttribute("aria-expanded", "true");
    menu.hidden = false;
    highlight(select.selectedIndex, false);
    const box = picker.getBoundingClientRect();
    const head = menu.offsetParent.getBoundingClientRect();
    const left = box.left - head.left + (box.width - menu.offsetWidth) / 2;
    menu.style.left = Math.max(0, Math.min(left, head.width - menu.offsetWidth)) + "px";
    menu.classList.toggle("above", head.bottom + menu.offsetHeight + 10 > innerHeight);
  }
  picker.onclick = () => menu.hidden ? openPicker() : closePicker();
  picker.onkeydown = (e) => {
    const delta = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (delta || e.key === "Home" || e.key === "End") {
      if (menu.hidden) openPicker();
      highlight(delta ? cursor + delta : e.key === "Home" ? 0 : choices.length - 1, true);
    } else if (!menu.hidden && (e.key === "Enter" || e.key === " ")) {
      changeAnimal(choices[cursor].dataset.animal);
    } else if (!menu.hidden && e.key === "Escape") {
      closePicker();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  // Keep keyboard focus on the trigger while clicking an option.
  menu.onmousedown = e => e.preventDefault();
  picker.onblur = closePicker;
  document.addEventListener("pointerdown", e => {
    if (!menu.hidden && !picker.contains(e.target) && !menu.contains(e.target)) closePicker();
  });
  window.addEventListener("resize", () => {
    if (!menu.hidden) closePicker();
  });
  syncPicker();
  select.hidden = true;
  picker.hidden = false;
  function changeAnimal(id) {
    animal = id;
    for (const btn of buttons)
      btn.setAttribute("aria-pressed", btn.dataset.animal === animal);
    syncPicker();
    updatePair();
    draw();
    window.dispatchEvent(new Event("atlas-animal"));
  }
  for (const button of buttons)
    button.onclick = () => changeAnimal(button.dataset.animal);
  select.onchange = (e) => changeAnimal(e.target.value);
  $("guideLink").onclick = () => {
    stopMelt();
    changeAnimal($("polar").dataset.selected);
  };
  function syncObserved() {
    const point = years[ix] + "-" + dayIndex;
    if (point !== lastObservation) {
      stopMelt();
      lastObservation = point;
      trial.set(null, "habitat");
    }
    updatePair();
    draw();
  }
  window.addEventListener("atlas-scene", syncObserved);
  window.addEventListener("atlas-trial", ({ detail }) => {
    if (detail === "polar" && meltTimer !== null) stopMelt();
    draw();
  });
  new ResizeObserver(() => sea(trial.value ?? observed())).observe(strip);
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
