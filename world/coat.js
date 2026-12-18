// Share light across overlapping coats at an articulated joint. Deposit
// normals onto a small lattice centred on the moving bone and sample back
// only where both surfaces contribute. The meshes stay independent so the
// paw can rotate freely. Reuse the same storage for all eight joints.
export function coatBlender() {
  const size = 11,
    center = (size - 1) / 2;
  const cells = new Float32Array(size ** 3 * 5);
  const offsets = Array.from(
    { length: 8 },
    (_, i) => 5 * ((i & 1) + ((i >> 1) & 1) * size + (i >> 2) * size * size),
  );
  return function blendCoat(attributes, origin, a, b, spacing) {
    const p = attributes.position.array,
      n = attributes.normal.array;
    cells.fill(0);
    function visit([start, end], channel, gather) {
      for (let v = start; v < end; v += 3) {
        const x = center + (p[v] - origin.x) / spacing,
          y = center + (p[v + 1] - origin.y) / spacing,
          z = center + (p[v + 2] - origin.z) / spacing;
        if (
          x < 0 ||
          y < 0 ||
          z < 0 ||
          x >= size - 1 ||
          y >= size - 1 ||
          z >= size - 1
        )
          continue;
        const ix = x | 0,
          iy = y | 0,
          iz = z | 0;
        const base = 5 * (ix + size * (iy + size * iz));
        const fx = x - ix,
          fy = y - iy,
          fz = z - iz;
        let nx = 0,
          ny = 0,
          nz = 0,
          total = 0;
        for (let j = 0; j < 8; j++) {
          const k = base + offsets[j];
          const weight =
            (j & 1 ? fx : 1 - fx) *
            (j & 2 ? fy : 1 - fy) *
            (j & 4 ? fz : 1 - fz);
          if (gather) {
            cells[k + channel] += weight;
            cells[k] += n[v] * weight;
            cells[k + 1] += n[v + 1] * weight;
            cells[k + 2] += n[v + 2] * weight;
          } else {
            const amount = weight * cells[k + 3];
            total += amount;
            nx += cells[k] * amount;
            ny += cells[k + 1] * amount;
            nz += cells[k + 2] * amount;
          }
        }
        if (gather || total === 0) continue;
        nx += (1 - total) * n[v];
        ny += (1 - total) * n[v + 1];
        nz += (1 - total) * n[v + 2];
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len < 0.01) continue;
        n[v] = nx / len;
        n[v + 1] = ny / len;
        n[v + 2] = nz / len;
      }
    }
    visit(a, 3, true);
    visit(b, 4, true);
    for (let k = 0; k < cells.length; k += 5) {
      const overlap = Math.min(cells[k + 3], cells[k + 4]);
      cells[k + 3] = 0;
      if (!overlap) continue;
      const len = Math.sqrt(
        cells[k] ** 2 + cells[k + 1] ** 2 + cells[k + 2] ** 2,
      );
      if (len < 0.01) continue;
      cells[k] /= len;
      cells[k + 1] /= len;
      cells[k + 2] /= len;
      cells[k + 3] = Math.min(1, overlap * 2);
    }
    visit(a, 3, false);
    visit(b, 4, false);
  };
}
