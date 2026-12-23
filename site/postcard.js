// No sign-in, network submission or storage. The signature lives on the postcard.
(() => {
  const byId = id => document.getElementById(id);
  const letter = document.querySelector(".polarLetter");
  const options = byId("letterOptions").querySelectorAll("button");
  const plans = byId("dayChoices").querySelectorAll("button");
  const actions = byId("campusActions");
  const invite = byId("letterInvite"), prompt = invite.textContent;
  const pledge = byId("letterPledge"), signature = byId("letterName");
  const seal = byId("letterSeal"), save = byId("letterSave"), edit = byId("letterEdit");
  const status = byId("letterStatus"), paw = byId("letterPaw");
  const choices = {
    morning: "去地铁站，我会约同学一起骑车。",
    noon: "午饭先打一小碗米饭，不够再添。",
    evening: "晚自习后，我会让电脑也早点休眠。",
  };
  let time = "morning";
  let explored = false;
  function choose(value) {
    time = value;
    for (const button of options) button.setAttribute("aria-pressed", button.dataset.time === time);
    pledge.textContent = choices[time];
  }
  function syncPlan() {
    const target = Array.from(plans).find(b => b.dataset.time === time);
    if (target.getAttribute("aria-pressed") !== "true") target.click();
  }
  for (const button of options) {
    button.onclick = () => {
      choose(button.dataset.time);
      syncPlan();
    };
  }
  choose(time);

  function stamp(sealed) {
    letter.classList.toggle("sealed", sealed);
    invite.textContent = sealed ? "说好啦，这一周我会记得。" : prompt;
    seal.hidden = sealed;
    save.hidden = edit.hidden = !sealed;
    paw.toggleAttribute("hidden", !sealed);
    signature.readOnly = sealed;
    status.textContent = "";
    if (sealed) {
      signature.value = signature.value.trim() || signature.placeholder;
      syncPlan();
      if (!explored) document.querySelector('[data-for="teamDays"] [data-n="7"]').click();
      save.focus({ preventScroll: true });
    } else {
      if (signature.value === signature.placeholder) signature.value = "";
      seal.focus({ preventScroll: true });
    }
  }
  seal.onclick = () => stamp(true);
  edit.onclick = () => stamp(false);
  signature.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing && !signature.readOnly) stamp(true);
  };
  actions.addEventListener("toggle", () => {
    if (actions.open) explored = true;
    (actions.open ? actions : byId("action")).scrollIntoView({ block: "start" });
  });

  // Reuse the very same art and vector stamps in the downloadable keepsake.
  async function picture(source) {
    const image = new Image();
    image.src = source;
    await image.decode();
    return image;
  }
  function vector(node) {
    const svg = new XMLSerializer().serializeToString(node);
    return picture("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  }
  const artURL = getComputedStyle(byId("postcardArt")).backgroundImage.slice(4, -1).replace(/^["']|["']$/g, "");
  async function keepsake() {
    const name = signature.value, message = pledge.textContent;
    const [art, postage, mark] = await Promise.all([
      picture(artURL), vector(byId("letterPostage")), vector(paw),
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = 2200;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let x = -20; x < canvas.width; x += 48) {
      ctx.fillStyle = (x + 20) % 96 ? "#df7656" : "#356ea0";
      for (const y of [0, 1068]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 32, y);
        ctx.lineTo(x + 25, y + 12);
        ctx.lineTo(x - 7, y + 12);
        ctx.fill();
      }
    }
    ctx.drawImage(art, 25, 25, 1030, 1030);
    ctx.drawImage(postage, 1835, 75, 285, 167);
    ctx.drawImage(mark, 1135, 762, 220, 220);
    const ink = "#153f69";
    const serif = getComputedStyle(byId("actionTitle")).fontFamily;
    const pen = getComputedStyle(pledge).fontFamily;
    ctx.fillStyle = "#266692";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("校园    →    哈德逊湾", 1140, 164);
    ctx.fillStyle = ink;
    ctx.font = "bold 84px " + serif;
    ctx.fillText(byId("actionTitle").textContent, 1140, 344);
    ctx.font = "42px " + serif;
    document.querySelectorAll(".letterText p").forEach((p, i) => {
      ctx.fillText(p.textContent, 1140, 457 + i * 78, 980);
    });
    ctx.fillStyle = "#8a462c";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("这一周，我想这样少排一点碳", 1140, 650);
    ctx.fillStyle = "#105b91";
    ctx.font = "50px " + pen;
    ctx.fillText(message, 1140, 733, 975);
    ctx.fillStyle = "#afc3cd";
    ctx.fillRect(1140, 757, 970, 2);
    ctx.textAlign = "right";
    ctx.fillStyle = ink;
    ctx.font = "50px " + pen;
    ctx.fillText("—— " + name, 2100, 900, 680);
    ctx.font = "28px sans-serif";
    ctx.fillStyle = "#41617b";
    ctx.fillText(new Date().toLocaleDateString("zh-CN", { dateStyle: "long" }), 2100, 964);
    return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  }
  if (artURL.startsWith("file:")) {
    // Browsers block canvas exports of loose file:// images. The bundled HTML embeds them.
    save.lastChild.textContent = "打印明信片";
    save.onclick = () => window.print();
  } else {
    save.onclick = async () => {
      save.disabled = edit.disabled = true;
      status.textContent = "";
      try {
        const blob = await keepsake();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "给小熊的明信片.png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } catch {
        status.textContent = "图片生成失败，请重试或使用浏览器打印。";
      } finally {
        save.disabled = edit.disabled = false;
      }
    };
  }
})();
