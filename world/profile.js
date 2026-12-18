// Shape-preserving cubic Hermite interpolation of cross sections. Keep every
// landmark, including skin weights, and never overshoot a narrow muzzle or fin.
export function refine(rows, steps = 3) {
  const last = rows.length - 1;
  const slope = rows.map((row, i) =>
    row.map((value, k) => {
      if (!i) return rows[1][k] - value;
      if (i === last) return value - rows[i - 1][k];
      const a = value - rows[i - 1][k],
        b = rows[i + 1][k] - value;
      return a * b > 0 ? (2 * a * b) / (a + b) : 0;
    }),
  );
  const result = [];
  for (let i = 0; i < last; i++) {
    result.push(rows[i]);
    for (let j = 1; j < steps; j++) {
      const t = j / steps,
        u = 1 - t;
      result.push(
        rows[i].map(
          (value, k) =>
            value +
            t * t * (3 - 2 * t) * (rows[i + 1][k] - value) +
            t * u * (u * slope[i][k] - t * slope[i + 1][k]),
        ),
      );
    }
  }
  result.push(rows[last]);
  return result;
}
