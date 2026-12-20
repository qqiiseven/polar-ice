import { stage } from "./stage.js";
import { names } from "./actors.js";
import { clamp } from "./pack.js";
const by = (id) => document.getElementById(id),
  el = by("polar"),
  canvas = by("polarView"),
  slider = by("floes");
const pins = [...el.querySelectorAll("[data-pin]")],
  tabs = [...by("pod").children];
const state = {
  el,
  deck: by("polarDeck"),
  selected: "bear",
  follow: false,
  submerged: false,
  pointing: false,
  ice: 0.68,
  spin: 0,
  tilt: 0,
  zoom: 1,
  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
};
const s = state;
const pressed = (id, v) => by(id).setAttribute("aria-pressed", v);
const symbol = (id, key, label) => {
  const button = by(id),
    svg = button.querySelector("svg");
  svg.setAttribute("class", "icon i-" + key);
  svg.querySelector("use").setAttribute("href", "#i-" + key);
  button.title = label;
  button.setAttribute("aria-label", label);
};
let sim,
  failed = false,
  t = 0,
  paused = s.reduced,
  melting = false,
  observing = true,
  active = false,
  lastFrame = 0,
  frame,
  dirty = true,
  coast = 0,
  toastTimer;
// Each row describes one activity in the illustrated scene, not a survival score.
// Match the five animation bands in actors.js. Other animals stay comparable
// when the camera follows just one animal or the underwater view hides pins.
const content = {
  bear: [
    ["岸边休息", "limited", "捕猎受限", "海冰退远了，熊在岸上难以伏击海豹。"],
    ["入水游泳", "limited", "捕猎受限", "冰上猎场变少，游到下一块冰也更耗能。"],
    ["观察冰缘", "mixed", "猎场零散", "浮冰可供落脚，但冰缝阻隔了猎场。"],
    ["冰面行走", "favorable", "利于捕猎", "大块浮冰让熊能在冰上搜寻海豹。"],
    ["俯身守候", "favorable", "利于捕猎", "有了稳定冰面，熊可以守在海豹呼吸孔旁。"],
  ],
  seal: [
    ["水中游动", "limited", "休息受限", "离水休息难。春季冰雪早融还可能破坏育幼雪穴。"],
    ["探头换气", "limited", "休息受限", "探头换气容易，但能上去休息的浮冰少。"],
    ["冰缘探头", "mixed", "需找浮冰", "冰隙方便换气，休息还得找稳固的浮冰。"],
    ["浮冰休息", "favorable", "利于休息", "浮冰能让海豹离开水面，休息和换毛。"],
    ["冰上警戒", "favorable", "利于休息", "稳固的冰面可供休息，春季挖育幼雪穴还需厚雪。"],
  ],
  beluga: [
    ["畅游海湾", "favorable", "换气方便", "白鲸用肺呼吸，水面开阔就不必找冰隙。"],
    ["浅水巡游", "favorable", "换气方便", "浮冰之间有大片水面，白鲸容易上浮呼吸。"],
    ["浮出换气", "favorable", "换气方便", "冰间水道畅通，白鲸可沿途上浮呼吸。"],
    ["穿行冰道", "mixed", "依赖冰隙", "水道相连时能上浮，冰缝合拢就可能受困。"],
    ["冰下潜游", "limited", "换气受限", "连片海冰挡住水面，白鲸要找到开口才能呼吸。"],
  ],
};
const signs = { limited: "!", mixed: "≈", favorable: "✓" };
const indicators = [...tabs, ...pins].map((button) => {
  const species = button.dataset.who || button.dataset.pin;
  const label = document.createElement("span");
  label.className = "iceOutcome";
  const icon = document.createElement("i");
  icon.setAttribute("aria-hidden", "true");
  const text = document.createTextNode("");
  label.append(icon, text);
  if (button.dataset.pin) {
    button.querySelector("i").replaceWith(label);
  } else {
    const title = document.createElement("span");
    title.className = "podName";
    title.append(names[species], label);
    button.replaceChildren(button.querySelector(".wildShot"), title);
  }
  return { button, species, icon, text };
});
// This extra scenario assumes both stable floes and an open lead. It is
// an illustration, not a threshold inferred from the daily extent record.
const openLead = ["穿行冰道", "favorable", "换气方便", "示意场景中水道相连，白鲸可以沿途上浮换气。"];
const balanced = () => {
  const tenths = Math.round(s.ice * 1000); // Same precision as the slider.
  return tenths >= 600 && tenths <= 750;
};
const activity = (id, band) =>
  id === "beluga" && balanced() ? openLead : content[id][band];
let shownLevel = -1;
function showEffects(band) {
  const success = balanced();
  const key = success ? 5 : band;
  if (shownLevel === key) return;
  shownLevel = key;
  const challenge = by("iceChallenge");
  challenge.dataset.solved = String(success);
  challenge.querySelector("b").textContent = success ? "三种活动条件均满足" : "情景挑战";
  challenge.querySelector("span").textContent = success
    ? "示意中浮冰稳固，水道相连"
    : "拖动滑块，试着点亮三个绿勾";
  for (const { button, species, icon, text } of indicators) {
    const [, effect, impact, cause] = activity(species, band);
    button.dataset.effect = effect;
    icon.textContent = signs[effect];
    text.data = impact;
    button.title = cause;
    button.setAttribute("aria-label", "跟随" + names[species] + "，" + impact);
  }
}
const level = () =>
  s.ice < 0.15 ? 0 : s.ice < 0.36 ? 1 : s.ice < 0.56 ? 2 : s.ice < 0.8 ? 3 : 4;
const obs = () => {
  const y = by("bearYear").value || 2025,
    d = Number(by("bearDay").value);
  const stamp = new Date(Date.UTC(2001, 0, d + 1));
  return {
    date: y + "." + (stamp.getUTCMonth() + 1) + "." + stamp.getUTCDate(),
    amount: window.POLAR.daily[y][d],
  };
};
function toast(msg, ms = 2300) {
  const out = by("polarToast");
  clearTimeout(toastTimer);
  out.hidden = !msg;
  out.textContent = msg;
  if (ms > 0) toastTimer = setTimeout(() => (out.hidden = true), ms);
}
function updateUI() {
  const id = s.selected,
    band = level(),
    [name, , impact, desc] = activity(id, band);
  showEffects(band);
  const actor = sim?.actors.props[id];
  const guided = !!actor?.goal;
  let status = name,
    caption = desc;
  if (guided) {
    const doing = {
      jump: "跨越冰缝",
      walk: "走向目标",
      swim: "游向目标",
      rest: "停留休息",
      stand: "停在冰面",
      surface: "水面巡游",
      peek: "探头换气",
      dive: "下潜",
    };
    status = actor.hold > 0 ? "抵达目标" : doing[actor.mode] || "前往目标";
    caption =
      "模拟移动 " +
      actor.path.toFixed(1) +
      " 米 · 游泳 " +
      actor.wet.toFixed(1) +
      " 米";
  }
  if (s.submerged && !guided && id === "beluga") status = "水下伴游";
  by("zoneState").textContent = status;
  by("zoneText").textContent = caption;
  const label =
    id === "bear"
      ? actor?.mode === "swim" || (!actor && level() === 1)
        ? "拍水花"
        : "打招呼"
      : id === "seal"
        ? level() === 0
          ? "转个身"
          : "挥前鳍"
        : s.submerged
          ? "翻个身"
          : "喷水雾";
  by("perform").querySelector("span").textContent = label;
  by("perform").title = "和" + names[id] + "互动";
  by("guideLink").querySelector("span").textContent = names[id] + "图鉴";
  for (const b of tabs) b.setAttribute("aria-pressed", b.dataset.who === id);
  Object.assign(el.dataset, {
    selected: id,
    follow: String(s.follow),
    submerged: String(s.submerged),
    pointing: String(s.pointing),
    source: observing ? "observed" : "manual",
  });
  pressed("dive", s.submerged);
  pressed("lead", s.pointing);
  pressed("polarObserve", observing);
  by("dive").querySelector("span").textContent = s.submerged ? "水上" : "水下";
  by("polarHint").textContent = s.pointing
    ? "轻点冰面或海面指定位置"
    : s.follow
      ? "跟随" + names[id] + " · 拖动环绕 · 全景返回"
      : seasonHint();
  const { date, amount } = obs();
  by("ecoDate").textContent =
    date + " · " + (amount == null ? "缺测" : amount.toFixed(1) + "%");
  by("polarObserve").title = observing
    ? "退出同步"
    : "读取少冰日历当前日期的海冰比例";
  by("polarDates").hidden = false;
  datePanel();
  by("polarSource").textContent = observing
    ? "哈德逊湾观测 · 占冬季峰值"
    : "手动试验 · 海冰范围占冬季峰值";
  const text =
    (observing ? (s.ice * 100).toFixed(1) : +(s.ice * 100).toFixed(1)) + "%";
  by("polarValue").textContent = text;
  slider.value = (s.ice * 100).toFixed(1);
  slider.style.setProperty("--ratio", text);
  slider.setAttribute(
    "aria-valuetext",
    text + "，" + names[id] + impact + "，" + caption,
  );
  dirty = true;
}
function pause(v) {
  paused = v;
  pressed("polarPause", v);
  symbol(
    "polarPause",
    paused ? "play" : "pause",
    paused ? "继续场景" : "暂停场景",
  );
  if (paused && melting) melt(false);
  if (paused) pauseYear();
  dirty = true;
}
function melt(v) {
  melting = v;
  pressed("meltPlay", v);
  symbol("meltPlay", v ? "pause" : "play", v ? "暂停退冰" : "播放退冰");
  if (v) {
    pause(false);
    setIce(100);
  }
}
function setIce(value, fromRecord = false) {
  if (!fromRecord) yearState("idle");
  observing = fromRecord;
  s.pointing = false;
  s.ice = clamp(value / 100);
  sim?.actors.cancel();
  updateUI();
}
const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const stops = [...by("seasonStops").querySelectorAll("button")];
const dayOfYear = (month, date) =>
  days.slice(0, month).reduce((a, b) => a + b, 0) + date - 1;
const stopDays = stops.map(b => dayOfYear(+b.dataset.stop - 1, 6));
let calendarMode = "idle", advancing = false, nextDayAt = 0;
function seasonHint() {
  if (!observing) return "手动试验 · 轻点动物跟随";
  const stop = stopDays.indexOf(+by("bearDay").value);
  if (stop < 0) return "播放全年看冰况变化 · 轻点动物跟随";
  const month = +stops[stop].dataset.stop;
  const values = window.POLAR.daily[by("bearYear").value];
  const prior = values[dayOfYear(month - 2, 6)];
  if (prior == null) return "上月同日缺测 · 轻点动物跟随";
  const diff = values[stopDays[stop]] - prior;
  const label = (month - 1) + " 月 6 日";
  if (Math.abs(diff) < 0.05) return "海冰占比与 " + label + " 持平";
  return "比 " + label + (diff > 0 ? " 多 " : " 少 ") + Math.abs(diff).toFixed(1) + " 个百分点";
}
function yearState(mode) {
  if (calendarMode === mode) return;
  calendarMode = mode;
  const playing = mode === "playing";
  const label = { idle: "播放全年", playing: "暂停全年", paused: "继续播放", done: "重播全年" }[mode];
  pressed("playYear", playing);
  symbol("playYear", playing ? "pause" : "play", label);
  by("playYear").querySelector("span").textContent = label;
}
function pauseYear() {
  if (calendarMode === "playing") yearState("paused");
}
function advanceYear(now, start) {
  const year = +by("bearYear").value;
  const series = window.POLAR.daily[year];
  let day = start;
  while (day < series.length && series[day] == null) day++;
  if (day > start) toast(year + " 年有 " + (day - start) + " 天缺测，已跳过");
  if (day >= series.length) {
    yearState("done");
    return;
  }
  advancing = true;
  try {
    window.chooseDay(year, day);
  } finally {
    advancing = false;
  }
  if (day === series.length - 1) yearState("done");
  // The four classroom examples dwell long enough to read the animals' cues.
  nextDayAt = now + (stopDays.includes(day) ? 1650 : 48);
}
function toggleYear() {
  if (calendarMode === "playing") return pauseYear();
  const resume = calendarMode === "paused";
  melt(false);
  pause(false);
  toast("");
  observing = true;
  yearState("playing");
  advanceYear(performance.now(), resume ? +by("bearDay").value + 1 : 0);
}
function datePanel() {
  const y = +by("bearYear").value,
    d = +by("bearDay").value;
  const date = new Date(Date.UTC(2001, 0, d + 1)),
    month = date.getUTCMonth();
  stops.forEach((button, i) => {
    const missing = window.POLAR.daily[y][stopDays[i]] == null;
    button.disabled = missing;
    button.title = y + " 年 " + button.dataset.stop + " 月 6 日" + (missing ? "缺测" : "");
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", observing && d === stopDays[i]);
  });
  by("ecoYear").value = y;
  by("ecoMonth").value = month;
  if (by("ecoDay").options.length !== days[month]) {
    by("ecoDay").replaceChildren(
      ...Array.from(
        { length: days[month] },
        (_, i) => new Option(i + 1 + "日", i + 1),
      ),
    );
  }
  by("ecoDay").value = date.getUTCDate();
  by("lastMonth").disabled = y === 1979 && month === 0;
  by("nextMonth").disabled = y === 2025 && month === 11;
}
function pickDate(step = 0) {
  const changed = new Date(
    Date.UTC(+by("ecoYear").value, +by("ecoMonth").value + step, 1),
  );
  const month = changed.getUTCMonth(),
    d = Math.min(+by("ecoDay").value, days[month]);
  const index = dayOfYear(month, d);
  yearState("idle");
  const yr = changed.getUTCFullYear();
  if (window.POLAR.daily[yr]?.[index] == null) {
    toast("当天缺测，请另选日期");
    datePanel();
    return;
  }
  window.chooseDay(yr, index);
}
function observed() {
  if (!advancing) yearState("idle");
  const { amount } = obs();
  if (amount == null) {
    observing = false;
    toast("当天缺测，保留当前冰量并切回手动试验");
    updateUI();
    return;
  }
  if (melting) melt(false);
  setIce(amount, true);
}
function aim(on) {
  s.pointing = on;
  updateUI();
  if (on)
    toast(
      "点选附近" +
        (s.selected === "beluga" ? "水面" : "冰面或水面") +
        "，引导" +
        names[s.selected] +
        "移动",
      0,
    );
  else toast("");
}
function select(id) {
  if (s.selected !== id) sim.actors.cancel();
  s.selected = id;
  s.follow = true;
  s.pointing = false;
  if (id !== "beluga") s.submerged = false;
  sim.reset();
  coast = 1.8;
  toast("");
  updateUI();
}
function perform() {
  const a = sim.actors.props[s.selected];
  const key =
    s.selected === "bear"
      ? a.mode === "swim"
        ? "splash"
        : "wave"
      : s.selected === "seal"
        ? level() === 0
          ? "roll"
          : "wave"
        : s.submerged
          ? "roll"
          : "call";
  if (s.pointing) aim(false);
  if (a.goal) {
    a.goal = null;
    a.hold = 0;
  }
  sim.actors.perform(s.selected, key);
  pause(false);
  el.dataset.action = key;
}
function overview() {
  sim.actors.cancel();
  s.follow = false;
  s.pointing = false;
  s.submerged = false;
  sim.reset();
  coast = 1.8;
  toast("");
  updateUI();
}
function zoom(f) {
  s.zoom = clamp(s.zoom * f, 0.72, 2.18);
  coast = 1.5;
}
function theatre(on) {
  const requested = on ?? !document.body.classList.contains("polarCinema");
  document.body.classList.toggle("polarCinema", requested);
  pressed("polarExpand", requested);
  symbol(
    "polarExpand",
    requested ? "shrink" : "expand",
    requested ? "退出影院视图" : "影院视图",
  );
  if (!requested) el.scrollIntoView({ block: "start", behavior: "instant" });
  sim.resize();
  dirty = true;
}
function bind() {
  for (const year of window.POLAR.years)
    by("ecoYear").add(new Option(year + "年", year));
  days.forEach((_, i) => by("ecoMonth").add(new Option(i + 1 + "月", i)));
  by("playYear").onclick = toggleYear;
  stops.forEach((button, i) => {
    button.onclick = () => {
      observing = true;
      toast("");
      window.chooseDay(+by("bearYear").value, stopDays[i]);
    };
  });
  by("lastMonth").onclick = () => pickDate(-1);
  by("nextMonth").onclick = () => pickDate(1);
  for (const id of ["ecoYear", "ecoMonth", "ecoDay"]) {
    by(id).onpointerdown = pauseYear;
    by(id).onchange = () => pickDate();
  }
  for (const b of tabs) b.onclick = () => select(b.dataset.who);
  for (const b of pins)
    b.onclick = () => {
      select(b.dataset.pin);
      perform();
    };
  for (const b of el.querySelectorAll("[data-pct]"))
    b.onclick = () => {
      melt(false);
      setIce(+b.dataset.pct);
    };
  slider.oninput = () => {
    melt(false);
    setIce(+slider.value);
  };
  by("meltPlay").onclick = () => melt(!melting);
  by("polarPause").onclick = () => pause(!paused);
  by("polarPlus").onclick = () => zoom(1.22);
  by("polarMinus").onclick = () => zoom(1 / 1.22);
  by("perform").onclick = perform;
  by("overview").onclick = overview;
  by("polarObserve").onclick = () => {
    yearState("idle");
    if (observing) {
      observing = false;
      updateUI();
    } else observed();
  };
  by("lead").onclick = () => {
    pauseYear();
    melt(false);
    if (s.submerged) s.submerged = false;
    aim(!s.pointing);
  };
  by("dive").onclick = () => {
    const down = !s.submerged;
    select("beluga");
    s.submerged = down;
    sim.actors.props.beluga.action = "";
    sim.reset();
    coast = 1.7;
    updateUI();
  };
  by("polarExpand").onclick = () => theatre();
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (s.pointing) aim(false);
      else if (document.body.classList.contains("polarCinema")) theatre(false);
      else if (s.follow) overview();
    }
  });
  canvas.onkeydown = (e) => {
    if (e.key === "ArrowLeft") s.spin -= 0.2;
    else if (e.key === "ArrowRight") s.spin += 0.2;
    else if (e.key === "ArrowUp") s.tilt += 0.15;
    else if (e.key === "ArrowDown") s.tilt -= 0.15;
    else if (["1", "2", "3"].includes(e.key))
      select(["bear", "seal", "beluga"][e.key - 1]);
    else if (e.key === "+" || e.key === "=") zoom(1.22);
    else if (e.key === "-") zoom(1 / 1.22);
    else if (e.key === "Enter") perform();
    else if (e.key === " ") pause(!paused);
    else return;
    e.preventDefault();
    coast = 1.5;
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        document.body.classList.contains("polarCinema") ||
        document.activeElement === canvas ||
        e.shiftKey
      ) {
        e.preventDefault();
        zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0024));
      }
    },
    { passive: false },
  );
  const pointers = new Map();
  let drag = false,
    offset = 0;
  const distance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = pointers.size > 1;
    offset = 0;
  };
  canvas.onpointermove = (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x,
      dy = e.clientY - last.y;
    const before = pointers.size > 1 ? distance() : 0;
    last.x = e.clientX;
    last.y = e.clientY;
    if (before) {
      zoom(distance() / before);
      return;
    }
    offset += Math.abs(dx) + Math.abs(dy);
    if (offset > 5) drag = true;
    if (drag) {
      s.spin -= dx * 0.008;
      s.tilt = clamp(s.tilt + dy * 0.005, -0.48, 0.94);
      coast = 1.3;
    }
  };
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
  canvas.onlostpointercapture = canvas.onpointercancel;
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId) || drag || pointers.size) return;
    const hit = sim.locate(e.clientX, e.clientY, s.pointing);
    if (s.pointing) {
      if (!hit) {
        toast(
          hit === false ? "白鲸需要一处开阔水面" : "请在更靠近动物的位置点一下",
        );
        return;
      }
      if (typeof hit === "string") {
        toast(hit);
        return;
      }
      sim.actors.guide(s.selected, hit);
      aim(false);
      pause(false);
      return;
    }
    if (hit) {
      select(hit);
      perform();
    } else if (s.follow) overview();
  };
}

let lastMotion = "",
  lastIce = -1,
  wasSub = false;
function tick(now) {
  frame = 0;
  if (!active || document.hidden || failed) return;
  if (now - lastFrame < 14) {
    frame = requestAnimationFrame(tick);
    return;
  }
  const dt = Math.min(0.08, (now - lastFrame) / 1000 || 1 / 60);
  lastFrame = now;
  if (!paused || coast > 0 || dirty) {
    if (!paused) {
      t += dt;
      if (calendarMode === "playing" && now >= nextDayAt)
        advanceYear(now, +by("bearDay").value + 1);
      if (melting) {
        setIce(Math.max(0, s.ice * 100 - dt * 6.25));
        if (s.ice <= 0) melt(false);
      }
    }
    const snap = paused && (lastIce !== s.ice || wasSub !== s.submerged);
    wasSub = s.submerged;
    sim.render(t, paused ? (snap ? 1 : 0) : dt, dt, snap, dirty || coast > 0);
    coast -= dt;
    dirty = false;
    lastIce = s.ice;
    const actor = sim.actors.props[s.selected];
    const motion = actor.mode + !!actor.goal + (actor.hold > 0);
    if (motion !== lastMotion || (actor.goal && !paused)) {
      lastMotion = motion;
      updateUI();
    }
    if (!actor.action && el.dataset.action) el.dataset.action = "";
  }
  frame = requestAnimationFrame(tick);
}
function resume() {
  if (active && !document.hidden && !frame && !failed) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
}
function fallback() {
  failed = true;
  by("polarLoader").innerHTML =
    '需要 WebGL 2。<a href="#bear">打开可互动的动物图鉴 →</a>';
  by("polarDeck").hidden = true;

  el.dataset.ready = "unavailable";
  el.querySelector(".polarTools").hidden = true;
  el.querySelector(".polarZoom").hidden = true;
}
function launch() {
  if (sim || failed) return;
  if (
    !canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    })
  ) {
    fallback();
    return;
  }
  try {
    const { amount } = obs();
    if (amount != null) s.ice = clamp(amount / 100);
    sim = stage(canvas, pins, s);
    pause(paused);
    bind();
    observed();
    sim.render(0, 1, 0.01, true);
    lastIce = s.ice;
    el.dataset.ready = true;
  } catch (e) {
    fallback();
    console.error(e);
    return;
  }
  new ResizeObserver(() => {
    sim.resize();
    dirty = true;
  }).observe(el);
  new ResizeObserver(() => {
    sim.resize();
    dirty = true;
  }).observe(s.deck);
  window.addEventListener("atlas-scene", () =>
    observing ? observed() : updateUI(),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseYear();
    else resume();
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    active = false;
    el.dataset.ready = "restoring";
  });
  canvas.addEventListener("webglcontextrestored", () => {
    active = true;
    el.dataset.ready = true;
    dirty = true;
    resume();
  });
}
// First launch already reads the shared date. A return from another chapter
// also ends any manual experiment and brings the full scene back into view.
window.addEventListener("atlas-observe", () => {
  if (failed || !sim) return;
  overview();
  observed();
});

new IntersectionObserver(
  (entries) => {
    // One resize can queue both an exit and a re-entry. Only the last
    // observation describes whether the resized WebGL canvas needs drawing.
    const entry = entries[entries.length - 1];
    active = entry.isIntersecting && entry.intersectionRatio >= 0.01;
    if (active) {
      launch();
      resume();
    } else {
      pauseYear();
      if (melting) melt(false);
    }
  },
  { rootMargin: "0px", threshold: 0.01 },
).observe(el);
