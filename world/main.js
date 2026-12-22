import { stage } from "./stage.js";
import { mountGuide } from "./guide.js";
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
const trial = window.iceTrial;
const currentScene = () => window.estuaryScene(s.ice * 100, s.migration);
const signs = { limited: "!", mixed: "≈", favorable: "✓", away: "↗" };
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
let shownScene;
function showEffects(scene) {
  if (shownScene === scene) return;
  shownScene = scene;
  const success = scene.balanced;
  const challenge = by("iceChallenge");
  challenge.dataset.solved = String(success);
  challenge.querySelector("b").textContent = success ? "三种活动条件均满足" : "情景挑战";
  challenge.querySelector("span").textContent = success
    ? "示意中浮冰稳固，水道相连"
    : "拖动滑块，试着点亮三个绿勾";
  for (const { button, species, icon, text } of indicators) {
    const [, effect, impact, cause] = scene[species];
    button.dataset.effect = effect;
    icon.textContent = signs[effect];
    text.data = impact;
    button.title = cause;
    button.setAttribute("aria-label", (effect === "away" ? "查看" : "跟随") + names[species] + "，" + impact);
  }
}
const level = () => currentScene().band;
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
function updateMigration() {
  const route = observing ? window.belugaSeason(+by("bearDay").value) : null;
  s.migration = route;
  const away = !!route?.away;
  const absent = away && s.selected === "beluga";
  if (absent && (s.submerged || s.follow || s.pointing)) {
    s.submerged = s.follow = s.pointing = false;
    sim.reset();
    coast = 1.8;
    toast("");
  }
  el.dataset.migration = route?.phase ?? "trial";
  el.dataset.whaleLocal = String(!away);
  by("lead").disabled = absent;
  by("dive").disabled = away;
  by("dive").title = away ? "白鲸已离开河口，切到 7 月可水下跟随" : "切换水上和水下视角";
  by("iceChallenge").hidden = observing;
  const track = by("whaleRoute");
  track.hidden = !observing;
  if (route) {
    track.style.setProperty("--progress", (route.position * 100).toFixed(2) + "%");
    track.title = route.note + " 路线为季节示意。";
    by("whalePhase").textContent = "白鲸 · " + route.label;
  }
  return absent;
}
function updateUI() {
  const absent = updateMigration();
  const id = s.selected,
    scene = currentScene(),
    [name, , impact, desc] = scene[id];
  showEffects(scene);
  const actor = sim?.actors.props[id];
  const guided = !!actor?.goal;
  let status = name,
    caption = desc;
  if (id === "beluga" && s.migration && !absent) {
    if (s.migration.phase !== "summer") status = s.migration.label;
    caption = s.migration.phase === "summer" ? desc : s.migration.note;
  }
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
  by("perform").querySelector("span").textContent = absent ? "看7月" : label;
  by("perform").title = absent ? "切换到 7 月 6 日，在河口观察白鲸" : "和" + names[id] + "互动";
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
    ? "全湾海冰范围 / 历史冬季峰值"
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
  trial.set(fromRecord ? null : value, "polar");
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
  const day = +by("bearDay").value;
  if (day === dayOfYear(11, 10)) return "切换年份 · 点动物跟随";
  if (day === dayOfYear(6, 6)) return "白鲸回到河口 · 点动物互动";
  const stop = stopDays.indexOf(day);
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
  const passage = s.migration?.distance != null && !s.migration.away;
  nextDayAt = now + (stopDays.includes(day) ? 1650 : passage ? 135 : 48);
}
function toggleYear(start) {
  if (start == null && calendarMode === "playing") return pauseYear();
  const resume = start == null && calendarMode === "paused";
  melt(false);
  pause(false);
  toast("");
  observing = true;
  yearState("playing");
  advanceYear(performance.now(), resume ? +by("bearDay").value + 1 : start ?? 0);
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
  for (const button of by("sceneChoices").querySelectorAll("[data-record]")) {
    button.setAttribute("aria-pressed", observing && d === dayOfYear(11, 10) && y === +button.dataset.record);
  }
  pressed("swimTogether", observing && d === dayOfYear(6, 6) && y === 2025);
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
  if (s.selected === "beluga" && s.migration?.away) {
    window.chooseDay(+by("bearYear").value, dayOfYear(6, 6));
    select("beluga");
    return;
  }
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
  by("playYear").onclick = () => toggleYear();
  by("whaleTrip").onclick = () => {
    overview();
    s.selected = "beluga";
    toggleYear(dayOfYear(8, 1));
  };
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
      trial.set(s.ice * 100, "polar");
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
    if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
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
  wasSub = false,
  lastDistance;
function tick(now) {
  frame = 0;
  if (!active || document.hidden || failed || by("fieldGuide").open) return;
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
    const distance = s.migration?.distance;
    const snap = paused && (lastIce !== s.ice || wasSub !== s.submerged || distance !== lastDistance);
    lastDistance = distance;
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
    const amount = trial.value ?? obs().amount;
    if (amount != null) s.ice = clamp(amount / 100);
    sim = stage(canvas, pins, s);
    pause(paused);
    bind();
    if (trial.value == null) observed();
    else setIce(trial.value);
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
// The guide may be used before the 3D canvas has entered the viewport.
window.addEventListener("atlas-trial", ({ detail }) => {
  if (detail === "polar" || failed || !sim) return;
  if (melting) melt(false);
  if (trial.value == null) observed();
  else setIce(trial.value);
});
by("fieldGuide").addEventListener("close", resume);
by("fieldGuide").addEventListener("atlas-open", () => {
  pauseYear();
  if (melting) melt(false);
});
window.addEventListener("atlas-observe", ({ detail }) => {
  // The explicit summer shortcut starts the swimming animation even when
  // the user's system normally requests a still opening frame.
  if (detail?.summer) pause(false);
  trial.set(null, "polar");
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
mountGuide();
