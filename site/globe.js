// Polar stereographic sampling on an orthographic globe. Terrain and ice
// textures are lighting effects, never quantitative encodings of thickness.
const Globe = (() => {
  const C = document.getElementById("globe"),
    ctx = C.getContext("2d");
  const D = Math.PI / 180,
    R = 0.474,
    SIZE = 1280,
    PREVIEW = 452;
  const initial = { lon: -90, lat: 81, zoom: 1 };
  const english = location.search.includes("english");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const wrap = (n) => ((((n + 180) % 360) + 360) % 360) - 180;
  const center = { ...initial };
  const masks = POLAR.ice.map((runs) => {
    const m = new Uint8Array(304 * 448);
    for (let k = 0; k < runs.length; k += 2)
      m.fill(1, runs[k], runs[k] + runs[k + 1]);
    // Only shade the inner edge. Never dilate or smooth the observed mask.
    for (let i = 0; i < m.length; i++)
      if (m[i] && !(m[i - 1] && m[i + 1] && m[i + 304] && m[i - 304])) m[i] = 2;
    return m;
  });
  // An edge flag of 2 is also one occurrence. Count September masks, never
  // the displayed area, so zoom and camera orientation cannot affect frequency.
  const iceYears = new Uint8Array(304 * 448);
  for (const m of masks) {
    for (let cell = 0; cell < m.length; cell++) if (m[cell]) iceYears[cell]++;
  }
  const stops = [
    [255, 113, 90],
    [255, 191, 97],
    [67, 227, 191],
    [80, 204, 255],
    [243, 255, 255],
  ];
  const ramp = Array.from({ length: masks.length + 1 }, (_, count) => {
    if (!count) return null;
    const t = ((count - 1) / (masks.length - 1)) * (stops.length - 1);
    const j = Math.min(Math.floor(t), stops.length - 2);
    return stops[j].map((v, i) =>
      Math.round(v + (stops[j + 1][i] - v) * (t - j)),
    );
  });
  function frequencyColor(count) {
    const rgb = ramp[clamp(Math.round(count), 0, masks.length)];
    return rgb
      ? "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("")
      : "transparent";
  }
  let mode = "year",
    inspected = null,
    pending = null;
  let selection = [46, 0, true],
    atlas,
    cache,
    hit,
    queued = false,
    flight;
  const fingers = new Map();
  // Hughes 1980 ellipsoid, NSIDC northern grid. The geographic pole lies
  // at column 154, row 234. Numerical values come from the published CSV.
  const e = Math.sqrt(2 / 298.279411123064 - 1 / 298.279411123064 ** 2);
  const ts = (p) =>
    Math.tan(Math.PI / 4 - p / 2) /
    Math.pow((1 - e * Math.sin(p)) / (1 + e * Math.sin(p)), e / 2);
  const f =
    (6378273 * Math.cos(70 * D)) /
    Math.sqrt(1 - e * e * Math.sin(70 * D) ** 2) /
    ts(70 * D) /
    25000;
  const radius = Float32Array.from(
    { length: 52001 },
    (_, i) => f * ts((38 + i / 1000) * D),
  );
  // Use precisely the same lookup, cell edges and orientation for an
  // externally selected position and for the image sampled by raster().
  function gridAt(lon, lat) {
    if (lat <= 38) return -1;
    const rho = radius[Math.round((lat - 38) * 1000)],
      angle = lon * D + Math.PI / 4;
    const x = 154 + rho * Math.sin(angle),
      y = 234 + rho * Math.cos(angle);
    return x >= 0 && x < 304 && y >= 0 && y < 448
      ? (y | 0) * 304 + (x | 0)
      : -1;
  }
  // A fixed multiscale texture is sampled in projected coordinates. Rotating
  // the globe does not scramble details or cause flicker during playback.
  function iceGrain() {
    const texture = new Float32Array(512 * 512);
    let seed = 283;
    function rng() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    }
    for (const span of [64, 24, 12, 5, 2, 1]) {
      const side = Math.floor(512 / span),
        field = Float32Array.from({ length: side * side }, rng);
      for (let j = 0; j < 512; j++)
        for (let i = 0; i < 512; i++) {
          const u = (i * side) / 512,
            v = (j * side) / 512,
            x = u | 0,
            y = v | 0,
            dx = u - x,
            dy = v - y;
          const a = y * side,
            b = ((y + 1) % side) * side,
            x1 = (x + 1) % side;
          const val =
            (1 - dy) * ((1 - dx) * field[a + x] + dx * field[a + x1]) +
            dy * ((1 - dx) * field[b + x] + dx * field[b + x1]);
          texture[j * 512 + i] += val * (span === 1 ? 12 : 8);
        }
    }
    return texture;
  }
  const grain = iceGrain();
  function project(w) {
    const key = w * w;
    return {
      image: ctx.createImageData(w, w),
      base: new Uint8ClampedArray(4 * key),
      id: new Uint32Array(key),
      pixels: new Uint32Array(key),
      shade: new Uint8ClampedArray(key),
      n: 0,
    };
  }
  const views = new Map();
  function raster(preview) {
    if (!atlas) return;
    const w = preview ? PREVIEW : SIZE;
    if (C.width !== w || C.height !== w) C.width = C.height = w;
    if (!views.has(w)) views.set(w, project(w));
    cache = views.get(w);
    const { base, id, pixels, shade } = cache;
    const { lon, lat, zoom } = center;
    const rad = w * R * zoom,
      phi = lat * D,
      lambda = lon * D,
      sp = Math.sin(phi),
      cp = Math.cos(phi);
    let count = 0;
    base.fill(0);
    for (let j = 0; j < w; j++) {
      const v = (w * 0.5 - j - 0.5) / rad;
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5 - w * 0.5) / rad,
          q = 1 - u * u - v * v;
        if (q <= 0 || (zoom > 1 && (1 - q) * zoom * zoom > 1)) continue;
        const z = Math.sqrt(q);
        const p = Math.asin(clamp(v * cp + z * sp, -1, 1));
        const l = lambda + Math.atan2(u, z * cp - v * sp);
        const P = p / D,
          ax = clamp(((l / D + 540) % 360) * 12 - 0.5, 0, 4318.999),
          ay = clamp((90 - P) * 12 - 0.5, 0, 2158.999);
        const k = (j * w + i) * 4;
        const x0 = ax | 0,
          y0 = ay | 0,
          b = y0 * 4320 + x0;
        // Bilinear filtering applies to the decorative basemap only.
        let t = atlas[b],
          coverage = t >> 8;
        if (!preview) {
          const dx = ax - x0,
            dy = ay - y0,
            a = atlas[b + 1],
            c = atlas[b + 4320],
            d = atlas[b + 4321];
          coverage =
            (1 - dy) * (coverage * (1 - dx) + (a >> 8) * dx) +
            dy * ((c >> 8) * (1 - dx) + (d >> 8) * dx);
          t = (1 - dy) * (t * (1 - dx) + a * dx) + dy * (c * (1 - dx) + d * dx);
        }
        const ocean = 1 - coverage;
        const height = t - 256 * coverage;
        const sun = 0.77 * z - 0.39 * u + 0.5 * v;
        const edge = 1 - z,
          haze = edge * edge,
          glint = Math.max(0, sun);
        const focus = glint * glint;
        // The near and far sides use different blue hues to preserve relief
        // in shadow. The coast tint draws the eye to the irregular ice edge.
        const relief = height - 128;
        const light = 117 + 71 * sun + relief * (0.64 + 0.36 * z);
        const salt = grain[((ay | 0) & 511) * 512 + ((ax | 0) & 511)] * 0.39;
        const shelf = height - 50 + salt;
        const red =
          4 + 9 * glint + 12 * focus * focus + 20 * haze + 0.12 * shelf;
        const green =
          54 + 52 * sun + 24 * focus * focus + 0.54 * shelf + 55 * haze;
        const blue = 128 + 58 * sun + 16 * focus + 0.33 * shelf + 67 * haze;
        base[k] = coverage * (light + 21 * haze) + ocean * red;
        base[k + 1] =
          coverage * (light * 0.77 + 67 + 10 * haze) + ocean * green;
        base[k + 2] = coverage * (light * 0.59 + 118) + ocean * blue;
        base[k + 3] = Math.min(255, q * rad * 127.5);
        if (P <= 38) continue;
        const rho = radius[Math.round((P - 38) * 1000)],
          angle = l + Math.PI / 4;
        const x = 154 + rho * Math.sin(angle),
          y = 234 + rho * Math.cos(angle);
        if (x < 0 || x >= 304 || y < 0 || y >= 448) continue;
        id[count] = (y | 0) * 304 + (x | 0);
        pixels[count] = k;
        shade[count] =
          226 + 25 * sun + grain[((y * 8) & 511) * 512 + ((x * 8) & 511)] * 1.8;
        count++;
      }
    }
    cache.n = count;
    paint();
    C.dataset.ready = "1";
  }
  function paint() {
    if (!cache) return;
    const { image, base, id, pixels, shade, n } = cache,
      a = image.data;
    const [year, ref, compare] = selection,
      m = masks[year],
      old = masks[ref];
    a.set(base);
    for (let i = 0; i < n; i++) {
      const ix = id[i];
      if (mode === "frequency") {
        const rgb = ramp[iceYears[ix]];
        if (!rgb) continue;
        const k = pixels[i];
        a[k] = rgb[0];
        a[k + 1] = rgb[1];
        a[k + 2] = rgb[2];
        continue;
      }
      const v = m[ix],
        b = compare ? old[ix] : v;
      if (!v && !b) continue;
      const k = pixels[i],
        s = shade[i];
      if (v && b) {
        const delta = (v === 2 ? 21 : 0) + 255 - s;
        a[k] = 255 - 1.33 * delta;
        a[k + 1] = 255 - 0.42 * delta;
        a[k + 2] = 255 - 0.14 * delta;
      } else if (b) {
        a[k] = 255 - (255 - s) * 0.18;
        a[k + 1] = 132 + (s - 240) * 0.7;
        a[k + 2] = 95 + (s - 240) * 0.55;
      } else {
        a[k] = 70 + (s - 240) * 0.95;
        a[k + 1] = 224 + (s - 240) * 0.32;
        a[k + 2] = 186 + (s - 240) * 0.4;
      }
    }
    ctx.putImageData(image, 0, 0);
    decorate();
  }

  const labelSpace = () => Math.max(260, C.clientWidth || 590);
  function decorate() {
    const css = labelSpace(),
      s = C.width / css,
      r = css * R * center.zoom,
      half = css / 2;
    const phi = center.lat * D,
      sp = Math.sin(phi),
      cp = Math.cos(phi);
    function point(lon, lat) {
      const a = (lon - center.lon) * D,
        v = lat * D;
      const h = Math.cos(a) * Math.cos(v);
      return [
        half + r * Math.cos(v) * Math.sin(a),
        half - r * (Math.sin(v) * cp - h * sp),
        Math.sin(v) * sp + h * cp,
      ];
    }
    ctx.save();
    ctx.scale(s, s);
    // Fine curved graticule, clipped to the hemisphere facing the viewer.
    function curve(fn, start, end) {
      let pen = false;
      for (let i = start; i <= end; i += 1.5) {
        const [x, y, z] = fn(i);
        if (z <= 0.035) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        pen = true;
      }
    }
    ctx.beginPath();
    for (let p = -75; p <= 75; p += 15) curve((a) => point(a, p), -180, 180);
    for (let l = -180; l < 180; l += 30) curve((a) => point(l, a), -84, 84);
    ctx.strokeStyle = "rgba(216,247,255,.26)";
    ctx.lineWidth = 0.58;
    ctx.stroke();
    ctx.beginPath();
    curve((a) => point(a, 66.56), -180, 180);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(232,251,255,.5)";
    ctx.lineWidth = 0.88;
    ctx.stroke();
    ctx.setLineDash([]);
    // Optically thin atmosphere at the limb and a soft daylight reflection.
    {
      const frame = css * R;
      if (center.zoom > 1) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.beginPath();
        ctx.arc(half, half, frame, 0, 2 * Math.PI);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      const atmosphere = ctx.createRadialGradient(
        half,
        half,
        frame * 0.77,
        half,
        half,
        frame * 1.05,
      );
      for (const [x, color] of [
        [0, "#96eaff00"],
        [0.48, "#7acbfc25"],
        [0.71, "#b7f0ff6b"],
        [0.802, "#dbf9ffc7"],
        [0.82, "#f1ffffdc"],
        [0.827, "#8fdfff7d"],
        [1, "#96dcff00"],
      ])
        atmosphere.addColorStop(x, color);
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, css, css);
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, css * R, 0, Math.PI * 2);
    ctx.clip();
    const light = ctx.createRadialGradient(
      half - r * 0.44,
      half - r * 0.63,
      0,
      half - r * 0.44,
      half - r * 0.63,
      r * 0.81,
    );
    light.addColorStop(0, "#f1ffff6b");
    light.addColorStop(0.58, "#dcffff22");
    light.addColorStop(1, "#c8ecff00");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, css, css);
    ctx.restore();
    const size = clamp(css * 0.022, 11, 15);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const font = '"Avenir Next","PingFang SC","Microsoft YaHei",sans-serif';
    const [px, py, pz] = point(0, 90);
    // The active cell is geographical: project it afresh every frame and
    // hide it behind the limb, instead of pinning it to a screen pixel.
    const [sx, sy, sz] = inspected
      ? point(inspected.lon, inspected.lat)
      : [0, 0, -1];
    const visible = sz > 0 && Math.hypot(sx - half, sy - half) <= css * R;
    const nearPin = (x, y) => visible && Math.hypot(sx - x, sy - y) < 28;
    if (
      pz > 0.3 &&
      Math.hypot(px - half, py - half) < css * R - 28 &&
      !nearPin(px, py)
    ) {
      ctx.font = "650 " + size * 0.83 + "px " + font;
      ctx.fillStyle = "#154875";
      ctx.strokeStyle = "rgba(255,255,255,.75)";
      ctx.lineWidth = 2.3;
      ctx.strokeText("90° N", px, py + 13);
      ctx.fillText("90° N", px, py + 13);
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
    }
    // Subdued place names and one selectable callout for the study area.
    let [hx, hy, hz] = point(-85, 59);
    const sign = hx > css * 0.68 ? -1 : 1;
    let ly = hy + (hy > css * 0.78 ? -1 : 1) * Math.max(30, css * 0.086);
    let lx = clamp(hx + sign * Math.max(68, css * 0.157), 62, css - 62);
    if (Math.abs(lx - px) < 75 && Math.abs(ly - py) < 50) {
      lx = clamp(hx - sign * Math.max(68, css * 0.157), 62, css - 62);
      ly = hy + (hy > py ? 1 : -1) * Math.max(30, css * 0.086);
    }
    // Keep the entire label inside the circular canvas even on phones.
    ly = clamp(ly, css * 0.15, css * 0.85);
    const reach =
      Math.sqrt((half - 3) ** 2 - (Math.abs(ly - half) + 17) ** 2) -
      (english ? 60 : 49);
    lx = clamp(lx, half - reach, half + reach);
    for (const [name, label, lon, lat] of [
      ["俄罗斯", "Russia", 112, 57],
      ["加拿大", "Canada", -117, 55],
      ["格陵兰", "Greenland", -41, 71],
    ]) {
      let [x, y, z] = point(lon, lat);
      if (
        z < 0.5 ||
        nearPin(x, y) ||
        Math.hypot(x - half, y - half) > css * R - 34 ||
        Math.hypot(x - px, y - py) < 52 ||
        (hz > 0.3 &&
          (Math.hypot(x - hx, y - hy) < 42 ||
            (Math.abs(x - lx) < 80 && Math.abs(y - ly) < 38)))
      )
        continue;
      ctx.font = "600 " + size * 0.9 + "px " + font;
      ctx.fillStyle = "#19416d";
      ctx.shadowColor = "rgba(237,250,255,.94)";
      ctx.shadowBlur = 5 * s;
      ctx.fillText(english ? label : name, x, y);
      ctx.shadowBlur = 0;
    }
    hit = null;
    if (hz > 0.34 && Math.hypot(hx - half, hy - half) < css * R - 15) {
      ctx.font = "600 " + size + "px " + font;
      const label = english ? "Hudson Bay" : "哈德逊湾";
      const width = ctx.measureText(label).width + 38,
        height = size + 16;
      const gl = lx - Math.sign(lx - hx) * (width / 2 - 10);
      ctx.shadowColor = "rgba(8,38,88,.24)";
      ctx.shadowBlur = 4 * s;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(gl, ly);
      ctx.lineTo(lx, ly);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "white";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx, hy, 11, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(251,114,66,.33)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ff7348";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 9 * s;
      ctx.shadowOffsetY = 2 * s;
      ctx.beginPath();
      ctx.roundRect(lx - width / 2, ly - height / 2, width, height, height / 2);
      ctx.fillStyle = "rgba(251,254,255,.96)";
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = "#114577";
      ctx.fillText(label, lx - 7, ly + 1);
      ctx.strokeStyle = "#237ec0";
      ctx.lineWidth = 1.45;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      let tx = lx + width / 2 - 15,
        ty = ly;
      ctx.save();
      if (focused()) {
        ctx.translate(tx, ty);
        ctx.rotate(Math.PI);
        tx = ty = 0;
      }
      ctx.beginPath();
      ctx.moveTo(tx - 3, ty + 3);
      ctx.lineTo(tx + 3, ty - 3);
      ctx.moveTo(tx - 3, ty - 3);
      ctx.lineTo(tx + 3, ty - 3);
      ctx.lineTo(tx + 3, ty + 3);
      ctx.stroke();
      ctx.restore();
      hit = (x, y) =>
        Math.hypot(x - hx, y - hy) < 20 ||
        (Math.abs(x - lx) <= width / 2 + 5 &&
          Math.abs(y - ly) <= height / 2 + 5);
    }
    if (visible) {
      // A dark keyline and white rim retain contrast against both ice and sea.
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, 2 * Math.PI);
      ctx.fillStyle = "#06357335";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy, 5.3, 0, 2 * Math.PI);
      ctx.fillStyle = "#0a3a72";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.restore();
    if (probe && visible) drawReading(css, font, lx, ly, sx, sy);
  }
  // The location persists until explicitly cleared. The short label fades
  // independently, including when a gesture begins on the globe.
  let probe = false,
    probeTimer;
  const instructions =
    (C.getAttribute("aria-label") || "") +
    (english
      ? " Click for a reading or press Enter to sample the center."
      : " 单击查询冰况，回车查询中心点。");
  C.setAttribute("aria-label", instructions);
  function clearProbe() {
    if (!probe) return;
    probe = false;
    clearTimeout(probeTimer);
    C.setAttribute("aria-label", instructions);
    delete C.dataset.reading;
    paint();
  }
  function clearInspection() {
    pending = null;
    if (!inspected) return;
    inspected = null;
    if (probe) clearProbe();
    else paint();
  }
  function getInspection() {
    if (!inspected) return null;
    const { lon, lat, kind, series } = inspected;
    return { lon, lat, kind, series: series.slice() };
  }
  function sample(x, y) {
    if (!cache || Math.hypot(x - 0.5, y - 0.5) > R) return;
    // Sample the exact centre of the clicked raster pixel so a repeat
    // inspection by coordinates resolves to the same 25 km cell.
    const w = C.width;
    x = (Math.floor(x * w) + 0.5) / w;
    y = (Math.floor(y * w) + 0.5) / w;
    const u = (x - 0.5) / (R * center.zoom),
      v = (0.5 - y) / (R * center.zoom);
    const z = Math.sqrt(Math.max(0, 1 - u * u - v * v)),
      p = center.lat * D,
      sp = Math.sin(p),
      cp = Math.cos(p);
    const lat = Math.asin(clamp(v * cp + z * sp, -1, 1)) / D,
      lon = wrap(center.lon + Math.atan2(u, z * cp - v * sp) / D);
    inspect(lon, lat, false);
  }
  function inspect(lon, lat, bringIntoView = true) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90)
      return null;
    lon = wrap(lon);
    if (!atlas) {
      pending = [lon, lat];
      return null;
    }
    const id = gridAt(lon, lat);
    const land =
      atlas[
        Math.min(2159, Math.floor((90 - lat) * 12)) * 4320 +
          Math.min(4319, Math.floor((lon + 180) * 12))
      ] > 255;
    // A measured cell in any September wins over coastline rounding.
    // Blank/non-marine locations must never masquerade as 47 ice-free years.
    const kind =
      id >= 0 && iceYears[id] > 0
        ? "ocean"
        : land
          ? "land"
          : id < 0
            ? "outside"
            : "ocean";
    const series = kind === "ocean" ? masks.map((m) => (m[id] ? 1 : 0)) : [];
    const coords =
      Math.abs(lat).toFixed(1) +
      "°" +
      (lat >= 0 ? "N" : "S") +
      "   " +
      Math.abs(lon).toFixed(1) +
      "°" +
      (lon >= 0 ? "E" : "W");
    const z =
      Math.sin(lat * D) * Math.sin(center.lat * D) +
      Math.cos(lat * D) *
        Math.cos(center.lat * D) *
        Math.cos((lon - center.lon) * D);
    if (
      bringIntoView &&
      (flight || z <= 0 || (1 - z * z) * center.zoom ** 2 > 0.88)
    )
      view(lon, lat, center.zoom, 480);
    inspected = { lon, lat, kind, series, coords, id };
    probe = true;
    clearTimeout(probeTimer);
    probeTimer = setTimeout(clearProbe, 3200);
    paint();
    const detail = getInspection();
    window.dispatchEvent(new CustomEvent("polar-sample", { detail }));
    return detail;
  }
  function drawReading(css, font, ox, oy, px, py) {
    const { coords, kind, id } = inspected;
    const [selected, ref, compare] = selection;
    const value = (j) =>
      POLAR.years[j] +
      " " +
      (masks[j][id]
        ? english
          ? "Ice"
          : "有冰"
        : english
          ? "No mark"
          : "未标冰");
    let reading;
    if (kind === "land") reading = english ? "Land" : "陆地";
    else if (kind === "outside")
      reading = english ? "Outside grid" : "观测网格外";
    else if (mode === "frequency") {
      reading =
        (english ? "Sept. ice: " : "九月有冰 ") +
        iceYears[id] +
        " / " +
        masks.length +
        (english ? " years" : " 年");
    } else
      reading =
        value(selected) +
        (compare && selected !== ref ? "  ·  " + value(ref) : "");
    const details = coords + "  " + reading;
    C.dataset.reading = details;
    C.setAttribute("aria-label", instructions + " " + details);
    const pt = clamp(css * 0.021, 11, 15);
    ctx.save();
    ctx.scale(C.width / css, C.width / css);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 " + pt + "px " + font;
    const w =
        Math.max(
          ctx.measureText(reading).width,
          ctx.measureText(coords).width,
        ) + 27,
      h = pt * 2 + 27;
    const padding = w / 2 + Math.min(28, css * 0.036);
    let best = Infinity,
      bx,
      by;
    // Prefer a spot toward the center, away from the Hudson Bay callout.
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [-0.7, -1],
      [0.7, -1],
      [-0.7, 1],
      [0.7, 1],
      [-1, 0],
      [1, 0],
    ]) {
      const tx = clamp(px + padding * dx, padding, css - padding),
        ty = clamp(py + (h / 2 + 28) * dy, h / 2 + 8, css - h / 2 - 8);
      let score =
        Math.hypot(tx - css * 0.5, ty - css * 0.5) +
        0.45 * Math.hypot(tx - px, ty - py);
      if (
        Math.hypot(
          Math.abs(tx - css * 0.5) + w / 2,
          Math.abs(ty - css * 0.5) + h / 2,
        ) >
        css * 0.5
      )
        score += 1100;
      if (
        hit &&
        Math.abs(tx - ox) < w / 2 + 62 &&
        Math.abs(ty - oy) < h / 2 + 23
      )
        score += 500;
      if (Math.abs(tx - px) < w / 2 + 10 && Math.abs(ty - py) < h / 2 + 12)
        score += 900;
      if (score < best) {
        best = score;
        bx = tx;
        by = ty;
      }
    }
    ctx.shadowColor = "#0f487d55";
    ctx.shadowBlur = (7 * C.width) / css;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.fillStyle = "#073b71";
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(13,54,102,.96)";
    ctx.beginPath();
    ctx.roundRect(bx - w / 2, by - h / 2, w, h, 11);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ade3ff";
    ctx.fillText(coords, bx, by - pt * 0.72);
    ctx.fillStyle = "#fff";
    ctx.fillText(reading, bx, by + pt * 0.82);
    ctx.restore();
  }
  document.addEventListener("pointerdown", clearProbe, true);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") clearProbe();
  });

  function request() {
    if (queued) return;
    queued = true;
    requestAnimationFrame((now) => {
      queued = false;
      if (flight) {
        const t = clamp((now - flight.start) / flight.duration, 0, 1);
        const easing = t * t * (3 - 2 * t);
        center.lon = wrap(
          flight.from.lon + wrap(flight.to.lon - flight.from.lon) * easing,
        );
        center.lat =
          flight.from.lat + (flight.to.lat - flight.from.lat) * easing;
        center.zoom =
          flight.from.zoom + (flight.to.zoom - flight.from.zoom) * easing;
        if (t === 1) flight = null;
        else request();
      }
      raster(!!flight || fingers.size > 0);
    });
  }
  function view(lon, lat, zoom, duration = 0) {
    clearProbe();
    const target = {
      lon: wrap(lon),
      lat: clamp(lat, -88, 90),
      zoom: clamp(zoom, 1, 4.2),
    };
    if (duration > 0 && !reduced.matches)
      flight = {
        from: { ...center },
        to: target,
        start: performance.now(),
        duration,
      };
    else {
      flight = null;
      Object.assign(center, target);
    }
    request();
  }
  const home = () => view(initial.lon, initial.lat, initial.zoom, 520);
  const locate = () => view(-85, 60, 3.85, 560);
  const focused = () =>
    center.zoom >= 3 &&
    Math.abs(center.lon + 85) < 5 &&
    Math.abs(center.lat - 60) < 4;
  function step(ratio) {
    const dest = flight ? flight.to : center;
    view(dest.lon, dest.lat, dest.zoom * ratio, 230);
  }
  const connect = (name, fn) => {
    const el = document.getElementById(name);
    if (el) el.onclick = fn;
  };
  connect("plus", () => step(1.25));
  connect("minus", () => step(0.8));
  connect("reset", home);
  connect("locate", locate);
  let drag;
  function basis() {
    const first = Array.from(fingers.values());
    if (first.length < 2) return { x: first[0].x, y: first[0].y, d: 1 };
    const [a, b] = first;
    return {
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function over(e) {
    const box = C.getBoundingClientRect();
    return (
      hit &&
      hit(
        ((e.clientX - box.left) * labelSpace()) / box.width,
        ((e.clientY - box.top) * labelSpace()) / box.width,
      )
    );
  }
  C.onpointerdown = (e) => {
    if (e.button !== 0) return;
    C.setPointerCapture(e.pointerId);
    flight = null;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { ...center, ...basis(), click: fingers.size === 1 };
    C.style.cursor = "grabbing";
  };
  C.onpointermove = (e) => {
    if (!fingers.has(e.pointerId)) {
      C.style.cursor = over(e) ? "pointer" : "grab";
      return;
    }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { x, y, d } = basis();
    if (drag.click && Math.hypot(x - drag.x, y - drag.y) <= 4) return;
    drag.click = false;
    const sensitivity = 147 / C.clientWidth / drag.zoom;
    view(
      drag.lon - (x - drag.x) * sensitivity,
      drag.lat + (y - drag.y) * sensitivity,
      (drag.zoom * d) / drag.d,
    );
  };
  C.onpointerup =
    C.onpointercancel =
    C.onlostpointercapture =
      (e) => {
        if (!fingers.delete(e.pointerId)) return;
        if (fingers.size) {
          drag = { ...center, ...basis(), click: false };
          return;
        }
        C.style.cursor = "grab";
        if (e.type === "pointerup" && drag.click) {
          if (over(e)) {
            if (focused()) home();
            else locate();
          } else {
            const box = C.getBoundingClientRect();
            if (C.width !== SIZE) raster(false);
            sample(
              (e.clientX - box.left) / box.width,
              (e.clientY - box.top) / box.height,
            );
          }
        } else request();
      };
  C.ondblclick = locate;
  C.onkeydown = (e) => {
    const a = {
      ArrowLeft: [-8, 0, 1],
      ArrowRight: [8, 0, 1],
      ArrowDown: [0, -5, 1],
      ArrowUp: [0, 5, 1],
      "+": [0, 0, 1.15],
      "=": [0, 0, 1.15],
      "-": [0, 0, 0.86],
    }[e.key];
    if (a) {
      e.preventDefault();
      const dest = flight ? flight.to : center;
      view(dest.lon + a[0], dest.lat + a[1], dest.zoom * a[2], 150);
    }
    if (e.key === "Home") {
      e.preventDefault();
      home();
    }
    if (e.key === "Enter") sample(0.5, 0.5);
  };
  // The chapter can choose a month before the shared terrain texture is ready.
  let baySelection = null, drawBay = null;
  function setBayMonth(yearIndex, month) {
    const frame = POLAR.bay.frames[yearIndex][month - 1];
    baySelection = { frame, label: POLAR.years[yearIndex] + " 年 " + month + " 月" };
    if (drawBay) drawBay(baySelection);
  }
  // Both maps sample the same terrain. The survey markers use the original
  // extent. The monthly map keeps the whole bay inside its central area.
  function bayRaster(c, west, east, south, north, cells) {
    const image = c.getContext("2d").createImageData(c.width, c.height),
      a = image.data,
      { left, top, width, height } = POLAR.bay;
    for (let j = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++) {
        const idx = (j * c.width + i) * 4;
        const tx = (west + 180) * 12 + (i / c.width) * ((east - west) * 12),
          ty = (90 - north) * 12 + (j / c.height) * ((north - south) * 12);
        const x = tx | 0,
          y = ty | 0,
          dx = tx - x,
          dy = ty - y,
          k = y * 4320 + x;
        const t =
          atlas[k] * (1 - dx) * (1 - dy) +
          atlas[k + 1] * dx * (1 - dy) +
          atlas[k + 4320] * (1 - dx) * dy +
          atlas[k + 4321] * dx * dy;
        const cover =
          (atlas[k] >> 8) * (1 - dx) * (1 - dy) +
          (atlas[k + 1] >> 8) * dx * (1 - dy) +
          (atlas[k + 4320] >> 8) * (1 - dx) * dy +
          (atlas[k + 4321] >> 8) * dx * dy;
        const tone = t - 256 * cover,
          h = tone - 128;
        const m = clamp(cover * 1.44 - 0.22, 0, 1);
        a[idx + 3] = 255;
        if (!cells) {
          a[idx] = m * (204 + 0.56 * h) + (1 - m) * (23 + tone * 0.35);
          a[idx + 1] = m * (230 + 0.33 * h) + (1 - m) * (109 + 0.54 * tone);
          a[idx + 2] = m * (240 + 0.21 * h) + (1 - m) * (184 + 0.26 * tone);
          continue;
        }
        // On the monthly map keep land darker than the white observation layer.
        a[idx] = m * (151 + 0.8 * h) + (1 - m) * (4 + 0.2 * tone);
        a[idx + 1] = m * (187 + 0.65 * h) + (1 - m) * (72 + 0.58 * tone);
        a[idx + 2] = m * (207 + 0.5 * h) + (1 - m) * (156 + 0.34 * tone);
        if (m < 0.5) {
          const id = gridAt(tx / 12 - 180, 90 - ty / 12);
          const col = id % 304 - left, row = Math.floor(id / 304) - top;
          if (id >= 0 && col >= 0 && col < width && row >= 0 && row < height)
            cells[idx / 4] = row * width + col;
        }
      }
    return image;
  }
  function bay() {
    const survey = document.createElement("canvas");
    survey.width = 900;
    survey.height = 676;
    survey.getContext("2d").putImageData(bayRaster(survey, -98, -74, 53, 65), 0, 0);
    document.getElementById("baymap").prepend(survey);

    const locator = document.querySelector("#bayTerrain .bayViewport");
    const detail = document.createElement("canvas");
    detail.width = 1872;
    detail.height = 768;
    const previous = detail.cloneNode();
    detail.id = "bayIce";
    detail.setAttribute("role", "img");
    previous.setAttribute("aria-hidden", "true");
    previous.style.opacity = "0";
    locator.prepend(detail, previous);
    const map = detail.getContext("2d"), overlay = previous.getContext("2d");
    const cells = new Int16Array(detail.width * detail.height).fill(-1);
    const base = bayRaster(detail, -122, -50, 49, 68.5, cells).data;
    const pixels = map.createImageData(detail.width, detail.height);
    let lastLabel, hadGrid = false, fade;
    drawBay = ({ frame, label }) => {
      if (lastLabel === label) return;
      const mask = frame && atob(frame);
      const transition = mask && hadGrid && !reduced && previous.animate;
      fade?.cancel();
      if (transition) overlay.drawImage(detail, 0, 0);
      const dst = pixels.data;
      dst.set(base);
      if (mask) {
        for (let k = 0; k < cells.length; k++) {
          const cell = cells[k];
          if (cell < 0 || !(mask.charCodeAt(cell >> 3) & (128 >> (cell & 7)))) continue;
          const noise = grain[((Math.floor(k / detail.width) & 511) * 512) + ((k % detail.width) & 511)];
          dst[k * 4] = 232 + noise * 2;
          dst[k * 4 + 1] = 248 + noise;
          dst[k * 4 + 2] = 255;
        }
      }
      map.putImageData(pixels, 0, 0);
      if (transition) fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], 260);
      lastLabel = label;
      hadGrid = Boolean(mask);
      detail.setAttribute("aria-label", label + "哈德逊湾" + (mask ? "海冰分布，白色为海冰" : "海冰网格缺测"));
    };
    if (baySelection) drawBay(baySelection);
  }
  async function load() {
    const land = new Image(),
      texture = new Image();
    land.src = POLAR.land;
    if (POLAR.relief) texture.src = POLAR.relief;
    await Promise.all([
      land.decode(),
      POLAR.relief ? texture.decode().catch(() => {}) : null,
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = 4320;
    canvas.height = 2160;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    atlas = new Uint16Array(4320 * 2160);
    g.drawImage(land, 0, 0);
    let raw = g.getImageData(0, 0, 4320, 2160).data;
    for (let i = 0; i < atlas.length; i++)
      atlas[i] = raw[4 * i] > 128 ? 256 : 0;
    if (texture.naturalWidth) {
      g.drawImage(texture, 0, 0);
      raw = g.getImageData(0, 0, 4320, 2160).data;
      for (let i = 0; i < atlas.length; i++) atlas[i] += raw[4 * i];
    } else {
      for (let i = 0; i < atlas.length; i++) atlas[i] += atlas[i] ? 128 : 50;
    }
    canvas.width = canvas.height = 1;
    raster(false);
    bay();
    if (pending) {
      const p = pending;
      pending = null;
      inspect(...p);
    }
    new ResizeObserver(() => {
      if (!queued) paint();
    }).observe(C);
  }
  load();
  return {
    setBayMonth,
    set: (...s) => {
      selection = s;
      paint();
    },
    view,
    home,
    locate,
    getMode: () => mode,
    setMode(next) {
      if (next !== "frequency" && next !== "year")
        throw new RangeError("Expected year or frequency");
      if (mode !== next) {
        mode = next;
        paint();
      }
    },
    frequencyColor,
    inspect,
    clearInspection,
    getInspection,
    getView: () => ({ ...center }),
  };
})();
