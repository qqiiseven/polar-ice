// Orthographic ray/sphere intersection. Use the inverse camera rotation to
// sample Natural Earth and the Hughes 1980 north polar stereographic grid.
const Globe = (() => {
  const C = document.getElementById("globe"),
    ctx = C.getContext("2d"),
    D = Math.PI / 180;
  const masks = POLAR.ice.map((a) => {
    let m = new Uint8Array(304 * 448);
    for (let i = 0; i < a.length; i += 2) m.fill(1, a[i], a[i] + a[i + 1]);
    return m;
  });
  let land,
    lon = -80,
    lat = 80,
    zoom = 1.03,
    drag = null,
    state = [46, 0, true],
    cache,
    queued = false;
  const e = Math.sqrt(2 / 298.279411123064 - 1 / 298.279411123064 ** 2);
  const ts = (phi) =>
    Math.tan(Math.PI / 4 - phi / 2) /
    Math.pow((1 - e * Math.sin(phi)) / (1 + e * Math.sin(phi)), e / 2);
  const f =
    (6378273 * Math.cos(70 * D)) /
    Math.sqrt(1 - e * e * Math.sin(70 * D) ** 2) /
    ts(70 * D) /
    25000;
  const rho = Float32Array.from(
    { length: 18001 },
    (_, i) => f * ts((i / 100 - 90) * D),
  );
  function isLand(lon, lat) {
    return (
      land[
        (Math.min(2159, Math.max(0, Math.floor((90 - lat) * 12))) * 4320 +
          Math.floor(((lon + 540) % 360) * 12)) *
          4
      ] > 128
    );
  }
  function raster() {
    // During a drag use a smaller framebuffer, then restore full resolution on release.
    const target = drag ? 388 : 850;
    if (C.width !== target) {
      C.width = C.height = target;
    }
    const w = C.width,
      H = w * w,
      rad = w * 0.432 * zoom,
      phi = lat * D,
      lambda = lon * D,
      sp = Math.sin(phi),
      cp = Math.cos(phi);
    const out = ctx.createImageData(w, w),
      a = out.data,
      map = new Int32Array(H).fill(-1),
      light = new Uint8Array(H);
    for (let j = 0; j < w; j++)
      for (let i = 0; i < w; i++) {
        let v = (w * 0.48 - j) / rad,
          u = (i - w * 0.5) / rad,
          q = 1 - u * u - v * v;
        if (q <= 0) continue;
        const z = Math.sqrt(q),
          y = v * cp + z * sp,
          p = Math.asin(Math.max(-1, Math.min(1, y))),
          l = lambda + Math.atan2(u, z * cp - v * sp);
        let L = l / D,
          P = p / D,
          k = w * j + i,
          b = k * 4;
        const sun = 0.87 + 0.13 * z - 0.09 * u + 0.08 * v,
          edge = 1 - z,
          grid =
            Math.abs(Math.sin(p * 18)) < 0.024 ||
            Math.abs(Math.sin(l * 6)) < 0.012 / Math.max(0.12, Math.cos(p))
              ? 12
              : 0;
        let col = isLand(L, P)
          ? [151, 186, 202]
          : [17 + 21 * edge, 113 + 33 * edge, 177 + 22 * edge];
        for (let h = 0; h < 3; h++)
          a[b + h] = col[h] * sun + grid + edge ** 5 * 45;
        a[b + 3] = 255;
        if (P > 38) {
          const r = rho[Math.round((P + 90) * 100)],
            t = l + Math.PI / 4,
            x = Math.floor(154 + r * Math.sin(t)),
            row = Math.floor(234 + r * Math.cos(t));
          if (x >= 0 && x < 304 && row >= 0 && row < 448) {
            map[k] = row * 304 + x;
            light[k] = Math.min(255, 248 * sun + grid * 0.45);
          }
        }
      }
    cache = { out, map, light, base: new Uint8ClampedArray(a) };
    paint();
  }
  function paint() {
    if (!cache) return;
    const { out, map, base, light } = cache,
      a = out.data,
      [year, ref, compare] = state,
      m = masks[year],
      old = masks[ref];
    a.set(base);
    for (let k = 0; k < map.length; k++) {
      const v = map[k];
      if (v < 0) continue;
      const b = k * 4;
      if (m[v]) {
        let shade = light[k];
        a[b] = shade - 6;
        a[b + 1] = shade + 3;
        a[b + 2] = 255;
        if (compare && !old[v]) {
          a[b] = 110;
          a[b + 1] = 231;
          a[b + 2] = 230;
        }
      } else if (compare && old[v]) {
        a[b] = 83;
        a[b + 1] = 181;
        a[b + 2] = 236;
      }
    }
    ctx.putImageData(out, 0, 0);
    const w = C.width;
    ctx.save();
    ctx.font =
      "600 " +
      Math.round(((C.clientWidth < 450 ? 28 : 21) * w) / 850) +
      'px "PingFang SC",sans-serif';
    ctx.textAlign = "center";
    for (let [name, l, p] of [
      ["格陵兰", -42, 74],
      ["加拿大", -112, 62],
      ["俄罗斯", 111, 63],
      ["北极点", 0, 90],
      ["哈德逊湾", -85, 59],
    ]) {
      if (location.search.includes("english"))
        name = {
          格陵兰: "Greenland",
          俄罗斯: "Russia",
          加拿大: "Canada",
          北极点: "North Pole",
          哈德逊湾: "Hudson Bay",
        }[name];
      let d = (l - lon) * D,
        t = p * D,
        g = lat * D,
        z = Math.sin(t) * Math.sin(g) + Math.cos(t) * Math.cos(d) * Math.cos(g);
      if (z < 0.2) continue;
      const x = w * (0.5 + 0.432 * zoom * Math.cos(t) * Math.sin(d)),
        y =
          w *
          (0.48 -
            0.432 *
              zoom *
              (Math.sin(t) * Math.cos(g) -
                Math.cos(t) * Math.cos(d) * Math.sin(g)));
      if (x < w * 0.082 || x > w * 0.918 || y < w * 0.054 || y > w * 0.904)
        continue;
      if (p === 90 || p === 59) {
        ctx.beginPath();
        ctx.arc(x, y, (6 * w) / 850, 0, Math.PI * 2);
        ctx.fillStyle = "#004b88";
        ctx.fill();
        ctx.strokeStyle = "white";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.lineWidth = (5 * w) / 850;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(245,253,255,.9)";
      ctx.strokeText(name, x, y - (14 * w) / 850);
      ctx.fillStyle = "#124a72";
      ctx.fillText(name, x, y - (14 * w) / 850);
    }
    ctx.restore();
  }
  function update() {
    if (!land || queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      raster();
    });
  }
  function view(l, p, z) {
    lon = ((((l + 540) % 360) + 360) % 360) - 180;
    lat = Math.min(90, Math.max(-88, p));
    zoom = Math.max(1, Math.min(4, z));
    update();
  }
  C.onpointerdown = (e) => {
    C.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, lon, lat];
  };
  C.onpointermove = (e) => {
    if (!drag) return;
    let s = 155 / C.clientWidth / zoom;
    view(
      drag[2] - (e.clientX - drag[0]) * s,
      drag[3] + (e.clientY - drag[1]) * s,
      zoom,
    );
  };
  C.onlostpointercapture =
    C.onpointercancel =
    C.onpointerup =
      () => {
        if (drag) {
          drag = null;
          update();
        }
      };
  C.onkeydown = (e) => {
    let a = {
      ArrowLeft: [-8, 0, 1],
      ArrowRight: [8, 0, 1],
      ArrowDown: [0, -5, 1],
      ArrowUp: [0, 5, 1],
      "+": [0, 0, 1.15],
      "-": [0, 0, 0.86],
    }[e.key];
    if (a) {
      e.preventDefault();
      view(lon + a[0], lat + a[1], zoom * a[2]);
    }
  };
  document.getElementById("plus").onclick = () => view(lon, lat, zoom * 1.25);
  document.getElementById("minus").onclick = () => view(lon, lat, zoom / 1.25);
  document.getElementById("reset").onclick = () => view(-80, 80, 1.03);
  C.ondblclick = document.getElementById("locate").onclick = () =>
    view(-85, 61, 3.8);
  function bay() {
    let c = document.createElement("canvas");
    c.width = 900;
    c.height = 676;
    const g = c.getContext("2d"),
      d = g.createImageData(c.width, c.height);
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        let i = (y * c.width + x) * 4,
          on = isLand(-98 + (x / c.width) * 24, 65 - (y / c.height) * 12);
        d.data.set(on ? [220, 235, 241, 255] : [141, 210, 241, 255], i);
      }
    g.putImageData(d, 0, 0);
    document.getElementById("baymap").prepend(c);
  }
  const img = new Image();
  img.onload = () => {
    let c = document.createElement("canvas");
    c.width = 4320;
    c.height = 2160;
    let g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    land = g.getImageData(0, 0, c.width, c.height).data;
    bay();
    raster();
    C.dataset.ready = "1";
  };
  img.src = POLAR.land;
  return {
    set: (...s) => {
      state = s;
      paint();
    },
    view,
  };
})();
