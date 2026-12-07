const D = thesis,
  X = D.x,
  names = ["Ethanol %", "Tannin mg/L", "Fructose mg/L"],
  limits = [
    [0, 16],
    [500, 1500],
    [200, 2000],
  ],
  f = (x) => (x == null ? "—" : x.toFixed(3)),
  params = (p) =>
    Object.entries(p)
      .map(([k, x]) => (k === "model" ? x : k + " " + x))
      .join(" · ");
let fit,
  y,
  target,
  focus = 0,
  coords = [12, 1000, 200],
  hits = [],
  bounds;
$("inputs").innerHTML =
  sel(
    "target",
    "Response",
    D.names.map((s, i) => [i, s]),
    18,
  ) +
  sel("family", "Tune", ["Ridge + SVR", "Ridge", "SVR"]) +
  sel("folds", "Outer validation", [
    [6, "Six folds"],
    [36, "Leave one formulation out"],
  ]);
$("slice").innerHTML = sel(
  "fixed",
  "Hold constant",
  names.map((s, i) => [i, s]),
  2,
);
$("point").innerHTML =
  names
    .map(
      (s, i) =>
        `<label>${s} <output id="v${i}"></output><input type="range" id="p${i}" min="${limits[i][0]}" max="${limits[i][1]}" step="${i ? 1 : 0.1}" value="${coords[i]}"></label>`,
    )
    .join("") + '<h3 id="estimate"></h3>';
function values(id, zero = false) {
  let a = v(id)
    .split(",")
    .map((s) => (s.trim() ? Number(s) : NaN));
  if (a.some((x) => !Number.isFinite(x) || x < (zero ? 0 : 0.0001) || x > 100))
    throw Error("Use values from 0.0001 to 100. Epsilon may also be zero.");
  return [...new Set(a)];
}
function run(e) {
  e?.preventDefault();
  $("results").hidden = true;
  try {
    let grid = [];
    if (v("family") !== "SVR")
      for (let alpha of values("alpha")) grid.push({ model: "Ridge", alpha });
    if (v("family") !== "Ridge")
      for (let C of values("cost"))
        for (let gamma of values("gamma"))
          for (let epsilon of values("epsilon", true))
            grid.push({ model: "SVR", C, gamma, epsilon });
    if (grid.length > 40) throw Error("Use at most 40 combinations per run.");
    target = N("target");
    y = D.observed.map((r) => r[target]);
    focus = 0;
    fit = ML.train(X, y, grid, N("folds"), N("seed"));
    $("status").textContent =
      `${grid.length} candidates · ${fit.chosen.length} outer folds · seed ${N("seed")}`;
    $("results").hidden = false;
    $("summary").innerHTML =
      `<h2>${D.names[target]}</h2><p>Final fit · ${params(fit.ranking[0].p)}</p>` +
      '<div class="metrics">' +
      metrics([
        ["Held-out RMSE", f(fit.score.rmse)],
        ["Mean baseline RMSE", f(fit.baseline.rmse)],
        ["Held-out MAE", f(fit.score.mae)],
        ["Held-out R²", f(fit.score.r2)],
        ["Mean residual", f(fit.score.bias)],
      ]) +
      "</div>";
    $("diagnostics").innerHTML =
      `<div class="panel"><h3>What the panel mean hides · ${D.names[target]}</h3><p>Across the 36 formulations, the pooled standard deviation among 12 assessor means was <b>${panelSpread[target][0].toFixed(2)}</b> rating units. Each assessor mean combines two repeats. The pooled within-assessor repeat standard deviation was <b>${panelSpread[target][1].toFixed(2)}</b>.</p><p>Both summaries take the square root after averaging within-group sample variances. Differences among assessor means include repeat noise. Predicting the panel average leaves individual perception and transfer to a new panel open for investigation.</p></div><div class="panel"><h3>Same formulations, same test folds</h3>${table(
        ["Approach", "RMSE", "MAE", "R²"],
        [
          ["Training mean", fit.baseline],
          [
            "Thesis-style quadratic least squares",
            ML.metrics(y, fit.quadratic),
          ],
          ["Tuned procedure", fit.score],
        ].map(([s, m]) => [s, f(m.rmse), f(m.mae), f(m.r2)]),
      )}<p>The quadratic benchmark refits the historical polynomial family to panel means within each outer training fold. The squared scaled fructose term is constant at both measured levels and is absorbed by the intercept. Historical per-assessor fits appear separately below.</p></div><div class="panel"><h3>Model selection</h3><p>Each outer test formulation is excluded from fitting and tuning. Four shuffled inner folds select the lowest pooled RMSE across the chosen grid. The baseline predicts each outer training mean. Negative R² means squared error exceeds the constant full-sample mean reference. Compare baseline RMSE for a deployable benchmark.</p><p>For the surface, four-fold selection runs again on all 36 means. Its ranking is a tuning diagnostic. Outer predictions above evaluate the selection procedure. Repeatedly redesigning a search after inspecting outer results can introduce optimism.</p><div id="ranks">${table(
        ["Candidate", "Inner RMSE"],
        fit.ranking.map((a) => [params(a.p), f(a.rmse)]),
      )}</div><details><summary>Outer fold selections</summary>${table(
        ["Fold", "Training n", "Test n", "Selected", "Inner RMSE"],
        fit.chosen.map((a, i) => [
          i + 1,
          36 - a.test.length,
          a.test.length,
          params(a.p),
          f(a.rmse),
        ]),
      )}</details></div><div class="panel"><h3>Historical comparison · reconstructed training fit</h3>${table(
        [
          "Polynomial degree",
          "Rank / columns",
          "Training cosine",
          "Training RMSE",
        ],
        D.historical.map((a, i) => [
          i + 1,
          a.rank + " / " + a.columns,
          f(a.scores[0][target]),
          f(a.scores[2][target]),
        ]),
      )}<p>The historical SVD reconstruction fits each assessor separately and averages training metrics. The modern target is a formulation mean. These errors answer different questions and cannot rank the historical and modern models against each other. The archived scripts document an exploratory workflow with manual parameter changes. The exact settings behind each historical SVR figure cannot be established from this snapshot. The modern search records its folds and separates tuning from evaluation.</p><p>Modern inputs use fixed experimental bounds mapped to [−1, 1]. Ridge uses quadratic terms and interactions with an unpenalized intercept. Radial ε-SVR uses exp(−γ‖x−x′‖²). Responses remain in rating units. Validation does not test new panels, commercial wines or concentrations outside this design.</p></div><div class="panel"><h3>Held-out predictions</h3><button onclick="exportRows()">Download residuals CSV</button>${table(
        [
          "Formulation",
          "Fold",
          "Observed",
          "Predicted",
          "Residual",
          "Mean baseline",
        ],
        X.map((x, i) => [
          btn(x.join(" / "), "inspect(" + i + ")"),
          fold(i),
          f(y[i]),
          f(fit.oof[i]),
          f(y[i] - fit.oof[i]),
          f(fit.base[i]),
        ]),
      )}</div>`;
    paint();
  } catch (err) {
    $("status").textContent = err.message;
  }
}
function fold(i) {
  return 1 + fit.chosen.findIndex((z) => z.test.includes(i));
}
function inspect(i) {
  focus = i;
  coords = X[i].slice();
  paint();
}
function exportRows() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        [
          "ethanol,tannin,fructose,fold,observed,prediction,residual,baseline",
          ...X.map((x, i) =>
            [
              ...x,
              fold(i),
              y[i],
              fit.oof[i],
              y[i] - fit.oof[i],
              fit.base[i],
            ].join(","),
          ),
        ].join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = "formulation-residuals-" + target + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function paint() {
  if (!fit || $("results").hidden) return;
  let { g, w, h, label, dot } = canvas("surface"),
    k = N("fixed"),
    [i, j] = [0, 1, 2].filter((q) => q !== k),
    L = 58,
    T = 26,
    W = w - 82,
    H = h - 89,
    at = (q, u) => limits[q][0] + u * (limits[q][1] - limits[q][0]),
    unit = (q, x) => (x - limits[q][0]) / (limits[q][1] - limits[q][0]),
    P = (x) => [L + W * unit(i, x[i]), T + H * (1 - unit(j, x[j]))];
  bounds = (a, b) => {
    coords[i] = at(i, Math.max(0, Math.min(1, (a - L) / W)));
    coords[j] = at(j, Math.max(0, Math.min(1, 1 - (b - T) / H)));
    coords = coords.map((x, q) => (q ? Math.round(x) : +x.toFixed(1)));
  };
  let cells = [];
  for (let a = 0; a < 55; a++)
    for (let b = 0; b < 55; b++) {
      let x = coords.slice();
      x[i] = at(i, a / 54);
      x[j] = at(j, 1 - b / 54);
      cells.push([a, b, fit.predict(x)]);
    }
  let lo = Math.min(...cells.map((z) => z[2])),
    hi = Math.max(...cells.map((z) => z[2]));
  for (let [a, b, z] of cells) {
    let t = (z - lo) / (hi - lo || 1),
      left = t < 0.5 ? [36, 65, 89] : [55, 151, 151],
      right = t < 0.5 ? [55, 151, 151] : [244, 201, 125],
      u = t < 0.5 ? 2 * t : 2 * t - 1;
    g.fillStyle =
      "rgb(" +
      left.map((v, q) => Math.round(v + (right[q] - v) * u)).join(",") +
      ")";
    g.fillRect(L + (a * W) / 55, T + (b * H) / 55, W / 55 + 1, H / 55 + 1);
  }
  for (let x of X)
    if (x[k] === coords[k]) {
      dot(P(x), 4, "white");
      dot(P(x), 2, "#172b38");
    }
  dot(P(coords), 8, "#172b38");
  dot(P(coords), 5, "#fff");
  for (let t of [0, 0.5, 1]) {
    label([L + t * W, T + H + 18], at(i, t));
    label([L - 27, T + H * (1 - t) + 4], at(j, t));
  }
  label([w / 2, 14], names[j] + " ↑");
  label([w / 2, h - 25], names[i] + " →");
  label(
    [w / 2, h - 4],
    "Navy " + f(lo) + "   ·   Gold " + f(hi) + "   /   slice range",
  );
  coords.forEach((x, q) => {
    $("p" + q).value = x;
    $("v" + q).textContent = x;
  });
  $("estimate").textContent =
    "Predicted " +
    f(fit.predict(coords)) +
    " · " +
    (X.some((x) => x.every((z, q) => z === coords[q]))
      ? "measured design"
      : "unmeasured combination");
  let c = canvas("residual"),
    e = y.map((z, i) => z - fit.oof[i]),
    max = Math.max(0.01, ...e.map(Math.abs)),
    a = Math.min(...fit.oof),
    b = Math.max(...fit.oof),
    R = (x, y) => [
      47 + ((c.w - 73) * (x - a)) / (b - a || 1),
      c.h / 2 - (y * (c.h / 2 - 42)) / max,
    ];
  for (let t of [-max, 0, max]) {
    c.line(R(a, t), R(b, t), t ? "#dae4e4" : "#315d62");
    c.label([23, R(a, t)[1] + 4], t.toFixed(2), "#172b38");
  }
  hits = fit.oof.map((x, i) => R(x, e[i]));
  hits.forEach((p, i) => c.dot(p, 4, e[i] > 0 ? "#315d62" : "#af7146"));
  c.dot(hits[focus], 8, "#172b38");
  c.dot(hits[focus], 4, "white");
  c.label([c.w / 2, 14], "Observed − predicted", "#172b38");
  c.label(
    [c.w / 2, c.h - 7],
    f(a) + "   ← held-out prediction →   " + f(b),
    "#172b38",
  );
  $("detail").textContent =
    `${X[focus].join(" / ")} · fold ${fold(focus)} · observed ${f(y[focus])} · predicted ${f(fit.oof[focus])} · residual ${f(e[focus])}`;
}
$("setup").onsubmit = run;
$("setup").oninput = () => {
  $("results").hidden = true;
  $("status").textContent = "Settings changed. Train to refresh.";
};
$("fixed").onchange = paint;
coords.forEach(
  (_, i) =>
    ($("p" + i).oninput = () => {
      coords[i] = N("p" + i);
      paint();
    }),
);
$("surface").onclick = (e) => {
  bounds(e.offsetX, e.offsetY);
  paint();
};
$("residual").onclick = (e) => {
  let d = hits.map((p) => Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY));
  inspect(d.indexOf(Math.min(...d)));
};
window.addEventListener("resize", paint);
run();
