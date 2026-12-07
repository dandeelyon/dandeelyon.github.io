// One-sided Jacobi rotations avoid forming X'X, whose condition number is squared.
function singular(columns) {
  let a = columns.map((x) => x.slice()),
    dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
  for (let sweep = 0; sweep < 100; sweep++) {
    let changed = false;
    for (let i = 0; i < a.length; i++)
      for (let j = 0; j < i; j++) {
        let x = a[i],
          y = a[j],
          u = dot(x, x),
          v = dot(y, y),
          w = dot(x, y);
        if (!w || Math.abs(w) <= 1e-14 * Math.sqrt(u * v)) continue;
        let z = (v - u) / (2 * w),
          t = (z >= 0 ? 1 : -1) / (Math.abs(z) + Math.hypot(1, z)),
          c = 1 / Math.hypot(1, t),
          s = t * c;
        a[i] = x.map((b, k) => b * c - y[k] * s);
        a[j] = y.map((b, k) => b * c + x[k] * s);
        changed = true;
      }
    if (!changed) break;
  }
  return a.map((x) => Math.hypot(...x)).sort((x, y) => y - x);
}
function spectrum(raw, degree, scaled) {
  let x = scaled ? raw.map(ML.scale) : raw,
    cols = [];
  for (let a = 1; a <= degree; a++)
    for (let i = 0; i <= a; i++)
      for (let j = 0; j <= a - i; j++) {
        let col = x.map(([u, v, w]) => u ** i * v ** j * w ** (a - i - j)),
          m = col.reduce((s, x) => s + x, 0) / col.length;
        cols.push(col.map((v) => v - m));
      }
  return singular(cols);
}
function exploreSpectrum() {
  let s = spectrum(X, N("degree"), v("units") === "Scaled"),
    cut = 10 ** N("cut"),
    alpha = 10 ** N("penalty"),
    keep = s.filter((a) => a > s[0] * cut),
    gain = s.map((a) => (a * a) / (a * a + alpha));
  $("spectrumResult").innerHTML =
    `<p>Centered polynomial design · ${keep.length} of ${s.length} directions retained at relative cutoff ${cut.toExponential(0)}. Retained condition number ${(s[0] / keep.at(-1)).toExponential(2)}. Ridge α = ${alpha.toPrecision(3)} gives ${(1 + gain.reduce((a, b) => a + b, 0)).toFixed(2)} effective degrees of freedom including the intercept.</p><p>Each bar shows log₁₀(σ / σ₁) from −14 to 0. Gold marks directions below the cutoff. The last column shows the continuous ridge factor σ² / (σ² + α).</p>` +
    table(
      ["Mode", "Relative spectrum", "σ", "Ridge factor"],
      s.map((a, i) => [
        i + 1,
        `<div style="min-width:115px;background:#e5edef"><div style="height:9px;width:${Math.max(0, 100 * (1 + Math.log10(a / s[0]) / 14))}%;background:${a > s[0] * cut ? "#315d62" : "#b29b78"}"></div></div>`,
        a.toExponential(3),
        gain[i].toFixed(4),
      ]),
    );
}
if (typeof module !== "undefined") module.exports = spectrum;
else {
  $("spectral").innerHTML =
    '<h3>Which directions can the design distinguish?</h3><p>Change units or add polynomial terms. With only two fructose levels, some columns carry the same information. Truncation discards weak directions. Ridge shrinks them gradually. This experiment uses the 36 predictor rows alone and leaves the training settings above unchanged.</p><div class="tools">' +
    sel("degree", "Polynomial degree", [1, 2, 3], 2) +
    sel("units", "Concentrations", ["Scaled", "Original units"]) +
    slider("cut", "Log₁₀ relative cutoff", -14, -2, 1, -10) +
    slider("penalty", "Log₁₀ ridge α", -5, 6, 1, 0) +
    '</div><div id="spectrumResult"></div>';
  $("spectral").oninput = () => {
    for (let k of ["cut", "penalty"]) $(k + "Val").value = v(k);
    exploreSpectrum();
  };
  exploreSpectrum();
}
