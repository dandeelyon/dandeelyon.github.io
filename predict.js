const T = thesis,
  models = T.models,
  Z = T.x.map(([a, b, c]) => [(a - 8) / 8, (b - 1000) / 500, (c - 1100) / 900]);
$("body").innerHTML =
  '<div class="tools">' +
  sel(
    "attr",
    "Panel attribute",
    T.names.map((x, i) => [i, x]),
    18,
  ) +
  sel("model", "Prediction model", Object.keys(models), "Quadratic ridge") +
  sel("plane", "Surface axes", [
    [0, "Ethanol × tannin"],
    [1, "Ethanol × fructose"],
    [2, "Tannin × fructose"],
  ]) +
  '</div><div class="metrics" id="stats"></div><div class="split"><div class="panel night"><small>Fitted panel mean / rotate by dragging</small><h2 id="heading"></h2><canvas id="surface" class="plot" tabindex="0" aria-label="Prediction surface. Use arrow keys to rotate."></canvas><div id="scale"></div><p>Gold marks your prediction. White points show observed panel means on this slice. Color runs from deep teal at the low end to pale gold at the high end.</p>' +
  btn("Reset camera", "cam.reset()") +
  '</div><div class="panel"><h2>Formulation</h2>' +
  slider("e", "Ethanol · % v/v", 0, 16, 0.25, 12) +
  slider("t", "Tannin · mg/L", 500, 1500, 25, 1000) +
  slider("f", "Fructose · mg/L", 200, 2000, 50, 200) +
  '<p id="support"></p><h3>Held-out errors in rating units</h3><div id="errors"></div><p>Each fold withholds all 24 ratings for one formulation. The target is the panel mean. Lower error is better.</p></div></div><div class="split"><div class="panel"><h2>Observed and held-out panel means</h2><p>Select a formulation to inspect its fitted prediction above. Held-out estimates below exclude that formulation.</p><div id="folds" style="max-height:390px;overflow:auto"></div></div><div class="panel"><small>Historical reconstruction / separate analysis</small><h2>Assessor-level SVD</h2><div id="history"></div><p>Python replay of the thesis appendix across 12 assessors, each with 72 rows. The table averages within-assessor training metrics. The relative singular-value cutoff is 10⁻¹⁰. Two fructose levels limit independent polynomial terms.</p><p>The appendix substitutes cosine similarity for a residual before computing its final statistic. That statistic is distinct from conventional R². Neither training measure estimates performance on unseen formulations.</p><a href="https://github.com/dandeelyon/SVM-SVD">Original MATLAB and matrices ↗</a> · <a href="portfolio.pdf#page=9">Thesis figures</a></div></div><details><summary>Modern model specification and limits</summary><p>All 20 responses follow the thesis appendix column order. The modern models fit 36 formulation means, with inputs scaled to [−1,1] using fixed experimental bounds. Quadratic ridge includes squares and pairwise interactions, α = 1. Radial ε-SVR uses C = 2, γ = 1/3 and ε = 0.1. Settings are fixed across folds. MAE averages absolute errors and RMSE gives larger errors more weight. The surface uses the final fit on all formulations. The historical LIBSVM grid search was not rerun.</p><p>Only 200 and 2,000 mg/L fructose were measured. The ethanol design jumps from 0 to 8%. Intermediate values show model assumptions. These results describe this panel and model wine system.</p></details>';
function predict(z) {
  let k = v("model"),
    p = models[k].params[N("attr")],
    [a, b, c] = z;
  if (typeof p === "number") return p;
  if (k === "Quadratic ridge")
    return sum(
      [1, a, b, c, a * a, a * b, a * c, b * b, b * c, c * c].map(
        (x, i) => x * p[i],
      ),
    );
  return (
    p[0] +
    sum(
      p[1].map(
        (j, i) =>
          p[2][i] * Math.exp(-sum(z.map((x, l) => (x - Z[j][l]) ** 2)) / 3),
      ),
    )
  );
}
const cam = camera("surface", draw),
  ids = ["e", "t", "f"],
  names = ["Ethanol %", "Tannin mg/L", "Fructose mg/L"],
  z = () => [(N("e") - 8) / 8, (N("t") - 1000) / 500, (N("f") - 1100) / 900];
function draw() {
  let { w, h, g, line, dot, label } = canvas("surface"),
    [a, b, c] = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 2, 0],
    ][N("plane")],
    q = z(),
    j = N("attr"),
    grid = [],
    obs = Z.map((x, i) => [x, T.observed[i][j]]).filter(
      ([x]) => Math.abs(x[c] - q[c]) < 1e-8,
    );
  for (let i = 0; i <= 30; i++) {
    grid[i] = [];
    for (let l = 0; l <= 30; l++) {
      let x = q.slice();
      x[a] = i / 15 - 1;
      x[b] = l / 15 - 1;
      grid[i].push([x, predict(x)]);
    }
  }
  let vals = [...grid.flat(), ...obs].map((r) => r[1]),
    lo = Math.min(...vals),
    hi = Math.max(...vals),
    f = (x) => (x - lo) / (hi - lo || 1),
    P = (x, y) => cam.project(x[a], (f(y) - 0.5) * 1.35, x[b], w, h),
    faces = [];
  for (let i = 1; i <= 30; i++)
    for (let l = 1; l <= 30; l++) {
      let cells = [
          grid[i - 1][l - 1],
          grid[i][l - 1],
          grid[i][l],
          grid[i - 1][l],
        ],
        pts = cells.map((r) => P(...r));
      faces.push([
        avg(pts.map((p) => p[2])),
        pts,
        f(avg(cells.map((r) => r[1]))),
      ]);
    }
  for (let [, pts, t] of faces.sort((x, y) => x[0] - y[0])) {
    g.beginPath();
    pts.forEach((p) => g.lineTo(p[0], p[1]));
    g.closePath();
    g.fillStyle =
      "rgb(" +
      (25 + 222 * t) +
      "," +
      (99 + 120 * t) +
      "," +
      (118 + 35 * t) +
      ")";
    g.fill();
    g.strokeStyle = "#172b384d";
    g.stroke();
  }
  for (let [x, y] of obs) {
    line(P(x, y), P(x, predict(x)), "white");
    dot(P(x, y), 4, "white");
  }
  let mark = P(q, predict(q));
  dot(mark, 10, "#172b38");
  dot(mark, 7, "#ffbd53");
  for (let d of [a, b])
    for (let t of [-1, 1]) {
      let x = [0, 0, 0];
      x[d] = t * 1.22;
      let p = P(x, lo);
      label(
        [Math.max(54, Math.min(w - 54, p[0])), p[1] + 15],
        names[d] + " " + ([8, 1000, 1100][d] + t * [8, 500, 900][d]),
      );
    }
  $("heading").textContent =
    T.names[j] +
    " at " +
    ["ethanol", "tannin", "fructose"][c] +
    " " +
    v(ids[c]) +
    (c ? " mg/L" : "%");
  $("scale").textContent =
    "Vertical range " +
    lo.toFixed(2) +
    " to " +
    hi.toFixed(2) +
    " rating units · " +
    obs.length +
    " measured points on slice";
}
function choose(i) {
  ids.forEach((k, j) => {
    $(k).value = T.x[i][j];
    $(k + "Val").value = v(k);
  });
  update();
  $("stats").scrollIntoView();
}
function update() {
  let j = N("attr"),
    m = models[v("model")],
    i = T.x.findIndex((r) => r.every((x, l) => x === N(ids[l])));
  $("stats").innerHTML = metrics([
    ["Fitted mean", predict(z()).toFixed(2)],
    ["Observed mean", i < 0 ? "Unmeasured" : T.observed[i][j].toFixed(2)],
    ["Held-out estimate", i < 0 ? "—" : m.cv[i][j].toFixed(2)],
    ["36-fold RMSE", m.rmse[j].toFixed(3)],
  ]);
  $("support").textContent =
    i < 0
      ? "Interpolated formulation. Only the two fructose endpoints were measured."
      : "Measured formulation · 12 assessors, two ratings each.";
  $("errors").innerHTML = table(
    ["Model", "MAE", "RMSE"],
    Object.entries(models).map(([k, o]) => [
      k,
      o.mae[j].toFixed(3),
      o.rmse[j].toFixed(3),
    ]),
  );
  $("history").innerHTML = table(
    ["Degree", "Rank / terms", "Cosine", "Appendix statistic", "Fit RMSE"],
    T.historical.map((r, i) => [
      i + 1,
      r.rank + " / " + r.columns,
      ...r.scores.map((a) => a[j].toFixed(4)),
    ]),
  );
  $("folds").innerHTML = table(
    ["Ethanol / tannin / fructose", "Observed", "Held out", "Error"],
    T.x.map((x, i) => [
      btn(x.join(" / "), "choose(" + i + ")"),
      T.observed[i][j].toFixed(2),
      m.cv[i][j].toFixed(2),
      (m.cv[i][j] - T.observed[i][j]).toFixed(2),
    ]),
  );
  draw();
}
$("body").oninput = update;
update();
