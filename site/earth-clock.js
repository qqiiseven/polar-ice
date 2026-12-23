// The hands run on local wall time. A chosen hour is a separate, temporary clock.
(() => {
  const id = name => document.getElementById("earth" + name);
  const art = document.querySelector(".earthArt");
  const slider = id("Set"), home = id("Now"), halo = id("Halo");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // Clockwise from noon. Center, rotation and hit radii are in the 1254 × 1254 artwork.
  const stories = [
    [620, 119, 10, 88, 106, "大西洋海鹦", "我叼着小鱼回来了，你也该去吃午饭了吧？", "今天先打一小碗米饭，不够再添。"],
    [861, 161, 68, 100, 133, "海象", "浮冰上挤一挤，还能再睡一个伙伴。", "午休前拉好窗帘，少开一会儿空调。"],
    [1028, 312, 33, 89, 112, "北极狐", "我把尾巴当围巾，裹着它过冬。", "旧围巾补一补，还能陪你一个冬天。"],
    [1084, 540, 7, 103, 124, "北极熊", "我和妈妈在岸边，等海面冻出一条路。", "下次出门，和同学一起骑车去地铁站吧。"],
    [1082, 805, -49, 76, 164, "虎鲸", "我和伙伴并肩游，你放学时也有人同行吗？", "今天约上朋友，一起坐公交回家吧。"],
    [898, 962, 8, 88, 116, "北极兔", "雪地里那串小脚印，是我回家时留下的。", "今天去食堂，和朋友散步过去吧。"],
    [621, 1092, 12, 85, 151, "白鲸", "我游过一道冰缝，探出头，换了一口气。", "你也去走走吧，今晚少开一趟车。"],
    [371, 998, -67, 110, 127, "麝牛", "风大的时候，大家靠在一起就暖和了。", "今晚和室友拼桌，商量好分量再点菜。"],
    [195, 816, 3, 106, 144, "驯鹿", "雪上有一条路，是我们一步一步走出来的。", "明早早点出门，慢慢走去上课吧。"],
    [149, 568, 37, 66, 191, "独角鲸", "我潜进深海，头顶的光慢慢暗下来。", "晚自习结束，让闲置的电脑也休眠。"],
    [189, 314, 30, 78, 103, "雪鸮", "我收起翅膀，静静地听雪落下的声音。", "睡前，记得关掉空房间里还亮着的灯。"],
    [368, 167, 69, 79, 117, "环斑海豹", "我在浮冰上打个盹。你也快午休了吧？", "去吃饭前，关掉屏幕，让它也歇一会儿。"],
  ];
  const dial = [613, 598];
  const svgNS = "http://www.w3.org/2000/svg";
  // Hand-lettered strokes keep the same numerals on every platform.
  const digits = [
    "M3-20C-14-25-21 24-1 21C15 19 19-26 1-20", "M-9-11 -1-21 0 21",
    "M-12-12C-7-27 14-22 11-7Q10 0-12 20L12 19", "M-11-18C14-31 17-5-1-2C19-6 16 29-12 18",
    "M9 21 8-21 -14 7 14 6", "M11-20 -8-19 -11-1C15-15 22 29-11 18",
    "M9-21C-12-16-21 20-1 21C17 22 15-10-8-1", "M-12-19 13-21Q-2 1-6 21",
    "M0 0C-37-21 26-31 5-4C2 0-15 3-12 14C-7 31 25 16 3 2Z", "M-6 21C19 4 14-27-3-21C-19-15-14 10 9-2",
  ];
  const buttons = stories.map(([x,y,angle,rx,ry,name], index) => {
    const h = index || 12;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.hour = h;
    button.setAttribute("aria-label", name + "，拨到" + h + "点");
    button.setAttribute("aria-pressed", "false");
    button.style.left = x / 12.54 + "%";
    button.style.top = y / 12.54 + "%";
    button.style.width = "max(44px, " + rx / 6.27 + "%)";
    button.style.height = "max(44px, " + ry / 6.27 + "%)";
    button.style.rotate = angle + "deg";
    button.onclick = () => select(index);
    id("Animals").append(button);

    const chars = String(h);
    const rad = index * Math.PI / 6;
    [...chars].forEach((char, i) => {
      const path = document.createElementNS(svgNS, "path");
      const dx = (i - (chars.length - 1) / 2) * 37;
      path.setAttribute("d", digits[+char]);
      path.setAttribute("transform", "translate(" + (287 * Math.sin(rad) + dx) + " " + (-287 * Math.cos(rad)) + ") scale(1.13)");
      id("Numbers").append(path);
    });
    return button;
  });
  for (let n = 0; n < 60; n++) {
    const mark = document.createElementNS(svgNS, "path");
    mark.setAttribute("d", n % 5 ? "M0-330v6" : "M0-333v11");
    mark.setAttribute("stroke-width", n % 5 ? "3" : "5");
    mark.setAttribute("transform", "rotate(" + (6 * n) + ")");
    id("Ticks").append(mark);
  }

  const hands = [id("Hour"), id("Minute"), id("Second")];
  const angles = [0,0,0];
  const two = n => String(n).padStart(2, "0");
  let selected = null, start = 0, transition = null, dragging = false;
  let frame, timer, visible = false, previousTime = "";
  function draw() {
    const now = performance.now();
    const live = selected === null;
    const date = live ? new Date() : new Date(selected * 3600000 + now - start);
    const hh = live ? date.getHours() : date.getUTCHours() % 12 || 12;
    const mm = live ? date.getMinutes() : date.getUTCMinutes();
    const ss = live ? date.getSeconds() : date.getUTCSeconds();
    const text = [hh,mm,ss].map(two).join(":");
    if (previousTime !== text) {
      id("Time").textContent = text;
      slider.setAttribute("aria-valuenow", hh % 12 || 12);
      slider.setAttribute("aria-valuetext", (live ? "本地时间 " : "体验时间 ") + text);
      previousTime = text;
    }
    const seconds = ss + (reduce.matches ? 0 : date.getMilliseconds() / 1000);
    const minutes = mm + seconds / 60;
    const targets = [30 * (hh % 12) + minutes / 2, 6 * minutes, 6 * seconds];
    if (transition && (now - transition.at >= 520 || reduce.matches)) transition = null;
    hands.forEach((hand, i) => {
      let angle = targets[i];
      if (transition) {
        const origin = transition.from[i];
        const delta = ((angle - origin) % 360 + 540) % 360 - 180;
        angle = origin + delta * (1 - (1 - (now - transition.at) / 520) ** 3);
      }
      angles[i] = angle;
      hand.setAttribute("transform", "rotate(" + angle + ")" + (i === 0 ? " scale(1.2 .72)" : ""));
    });
  }
  function tick() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (!visible || document.hidden) return;
    draw();
    if (reduce.matches) timer = setTimeout(tick, 1000);
    else frame = requestAnimationFrame(tick);
  }
  function select(index) {
    const live = index === null;
    const now = performance.now();
    transition = dragging || reduce.matches ? null : { at: now, from: [...angles] };
    selected = index;
    start = now;
    home.hidden = live;
    buttons.forEach((button,i) => button.setAttribute("aria-pressed", i === index));
    halo.setAttribute("visibility", live ? "hidden" : "visible");
    id("Mode").textContent = live ? "本地时间" : "体验时间";
    if (live) {
      const [, , , , , name, line, act] = stories[3];
      id("Animal").textContent = name;
      id("Line").textContent = line;
      id("Act").textContent = act;
    } else {
      const [x,y,angle,rx,ry,name,line,act] = stories[index];
      halo.setAttribute("transform", `translate(${x} ${y}) rotate(${angle}) scale(${rx/102} ${ry/134})`);
      id("Animal").textContent = (index || 12) + " 点 · " + name;
      id("Line").textContent = line;
      id("Act").textContent = act;
    }
    tick();
  }
  function point(event) {
    const rect = art.getBoundingClientRect();
    const x = (event.clientX - rect.left) * 1254 / rect.width - dial[0];
    const y = (event.clientY - rect.top) * 1254 / rect.height - dial[1];
    if (Math.hypot(x, y) < 46) return;
    const index = (Math.round(Math.atan2(x, -y) * 6 / Math.PI) + 12) % 12;
    if (index !== selected) select(index);
  }
  slider.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    slider.setPointerCapture(event.pointerId);
    point(event);
    dragging = true;
  };
  slider.onpointermove = event => {
    if (dragging && slider.hasPointerCapture(event.pointerId)) point(event);
  };
  slider.onlostpointercapture = () => { dragging = false; };
  slider.onkeydown = event => {
    const h = selected ?? new Date().getHours() % 12;
    const steps = { ArrowUp: (h+1)%12, ArrowRight: (h+1)%12, ArrowDown: (h+11)%12, ArrowLeft: (h+11)%12, Home: 1, End: 0 };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    select(steps[event.key]);
  };
  function reset() {
    select(null);
    slider.focus({preventScroll:true});
  }
  home.onclick = reset;
  document.querySelector(".earthPoster").addEventListener("keydown", event => {
    if (event.key === "Escape" && selected !== null) reset();
  });
  // The campus estimates keep their own settings, independent of the clock.
  const campus = document.getElementById("campusActions");
  if (campus) {
    campus.addEventListener("toggle", () => {
      const target = campus.open ? campus : document.getElementById("action");
      target.scrollIntoView({block: "start", behavior: reduce.matches ? "instant" : "smooth"});
    });
  }
  select(null);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    tick();
  }).observe(art);
  document.addEventListener("visibilitychange", tick);
  reduce.addEventListener("change", tick);
})();
