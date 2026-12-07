// Matrix square root by Cholesky. A unit circle or sphere maps to the quadratic contour.
function regionFactor(packed, indices, multiplier) {
  const S = indices.map((i) =>
    indices.map((j) => {
      let a = Math.max(i, j),
        b = Math.min(i, j);
      return packed[(a * (a + 1)) / 2 + b] * multiplier;
    }),
  );
  let L = S.map((row) => row.map(() => 0));
  for (let i = 0; i < L.length; i++)
    for (let j = 0; j <= i; j++) {
      let z = S[i][j];
      for (let k = 0; k < j; k++) z -= L[i][k] * L[j][k];
      if (i === j && !(z > 1e-9)) return null;
      L[i][j] = i === j ? Math.sqrt(z) : z / L[j][j];
    }
  return L;
}
function mapped(center, L, u) {
  return center.map((x, i) => x + L[i].reduce((s, a, j) => s + a * u[j], 0));
}
if (typeof module !== "undefined") module.exports = { regionFactor, mapped };
