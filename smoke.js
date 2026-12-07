const models = study.models,
  pcs = study.names.map((_, i) => [i, "PC " + (i + 1)]),
  wines = {
    CabFranc: "Cabernet Franc",
    CabFrancNOBILE: "Cabernet Franc · oak",
    CabSauv: "Cabernet Sauvignon",
    CabSauvNOBILE: "Cabernet Sauvignon · oak",
    Merlot: "Merlot",
    PinotNoir: "Pinot Noir",
  },
  pretty = (s) =>
    s
      .replace(
        /(ghL|mLL|gL)$/,
        (unit) => ({ ghL: " g/hL", mLL: " mL/L", gL: " g/L" })[unit],
      )
      .replace(/([a-z])([0-9])/g, "$1 $2")
      .replace(/([a-z])([A-Z])/g, "$1 $2");
$("body").innerHTML =
  '<div class="tools">' +
  sel("scope", "Fit population", ["Within trial", "Pooled trials"]) +
  sel("method", "Missing ratings", Object.keys(models)) +
  sel("wine", "Trial", Object.entries(wines), "PinotNoir") +
  sel("treatment", "Show treatments", []) +
  sel("focus", "Profile against control", []) +
  '</div><div class="metrics" id="stats"></div><div class="split"><div><div class="panel night"><small id="basis"></small><h2>Where treatments separate</h2><div class="legend" id="key"></div><canvas class="plot" id="scene" tabindex="0" aria-label="Three-dimensional PCA. Rotate with arrow keys. Select a treatment using the profile menu."></canvas><div id="readout"></div><div class="tabs">' +
  btn("−", "cam.zoom(.82)") +
  btn("+", "cam.zoom(1.22)") +
  btn("Reset camera", "cam.reset()") +
  btn("Scores / loadings", "toggle()") +
  '</div>Drag or use arrow keys to rotate. Select a point to compare its treatment with the trial control. Large circles mark group means. Small circles summarize 5–9 nearby response rows each. Lines connect means to the control.</div><div class="panel"><h3>Projection axes</h3><div class="tools">' +
  ["x", "y", "z"].map((k, i) => sel(k, k.toUpperCase(), pcs, i)).join("") +
  '</div><h3>Scores in the selected X–Y plane</h3><p>Numbers identify treatment means. Select a row to update the profile and 3D view.</p><canvas id="plane" style="width:100%;height:320px;display:block"></canvas><div id="coordinates"></div><h3>Variance by component</h3><div id="scree"></div></div></div><div><div class="panel"><small>Linked sensory profile / 0–15</small><h2 id="title"></h2><p id="caption"></p><div id="profile"></div></div><div class="panel"><h3>Component loadings</h3>' +
  sel("loading", "Signed eigenvector coefficients", pcs, 0) +
  '<div id="loads"></div></div></div></div><div class="panel"><h2>How much does missingness change the result?</h2><p>Across all trials, 1,108 of 29,895 ratings are missing (3.71%). Complete-case analysis discards 386 whole rows. Compare the variance captured by the selected axes and the pooled error when observed ratings are hidden.</p><div id="compare"></div><p id="finding"></p><h3>Historical reference</h3><p>Page 8 of the original report gives PC1 / PC2 shares of 38.0% / 18.4% for complete cases, 38.6% / 18.4% for DINEOF and 37.7% / 18.2% for kNN. Select pooled trials and PC1 / PC2 for a direct comparison. The new fits use independently implemented imputation. Similar leading shares can coexist with different treatment profiles.</p><details><summary>Missing ratings by descriptor</summary><div id="gaps"></div></details><details><summary>Computation, masking and interpretation</summary><p>This Python reanalysis uses the archived ratings. The original R script used DINEOF, six-neighbor imputation and complete cases. These implementations differ. Six neighbors uses median ratings from the closest rows by RMS distance over at least three shared attributes. The iterative EOF reconstruction updates gaps only, stopping below 0.001 RMS change or at 150 iterations.</p><p>With seed 2401, ' +
  study.held +
  " observed cells were held out. A separate 5% mask on the remaining cells selected rank " +
  study.rank +
  " from ranks 1–8. Validation RMSE by rank was " +
  study.validation.join(", ") +
  '. The comparison uses the untouched first mask. Random gaps may differ from actual nonresponse. The display refits on all observed ratings.</p><p>Imputation uses the pooled data. Within-trial mode then centers, scales and fits the 15 attributes separately for each trial. Pooled mode uses one common coordinate system across trials. Treatment visibility never changes the fit. Signs are oriented by the largest absolute coefficient and may flip between fits. Compare variance and profiles before interpreting direction. Small circles average recursively partitioned groups in the first three components. No attendee identifiers are included. Sensory separation cannot establish chemical removal.</p></details><p>The original research archive is private. <a href="index.html#p24">View the project summary →</a></p></div>';
let m,
  groups,
  visible,
  focus,
  hits = [],
  axes = [0, 1, 2],
  vectors = false;
const cam = camera("scene", draw, (x, y) => {
  let h = hits
    .map((o) => ({ ...o, d: Math.hypot(x - o.p[0], y - o.p[1]) }))
    .filter((o) => o.d < 14)
    .sort((a, b) => a.d - b.d)[0];
  if (h) {
    $("focus").value = h.t;
    update();
  }
});
function toggle() {
  vectors = !vectors;
  draw();
}
function update(change = "") {
  const local = v("scope") === "Within trial";
  m = local ? models[v("method")].trials[v("wine")] : models[v("method")];
  $("basis").textContent = "Standardized PCA / " + v("scope");
  groups = m.groups.filter((g) => g.w === v("wine"));
  if (change === "wine" || !v("treatment"))
    $("treatment").innerHTML = opts([
      "All",
      ...groups.map((g) => [g.t, pretty(g.t)]),
    ]);
  visible = groups.filter(
    (g) =>
      v("treatment") === "All" || g.t === v("treatment") || g.t === "Control",
  );
  let old = v("focus");
  $("focus").innerHTML = opts(
    visible.map((g) => [g.t, pretty(g.t)]),
    visible.some((g) => g.t === old) && change !== "treatment"
      ? old
      : visible.find((g) => g.t !== "Control")?.t,
  );
  focus = visible.find((g) => g.t === v("focus"));
  let ctrl = groups.find((g) => g.t === "Control");
  $("stats").innerHTML = metrics([
    ["Visible rows", fmt(sum(visible.map((g) => g.n)))],
    ["PCA fit rows", fmt(m.n)],
    ["Selected variance", pct(sum(axes.map((i) => m.variance[i])))],
    ["Missing cells", fmt(1108)],
  ]);
  $("key").innerHTML = legend(
    visible.map((g) => [pretty(g.t), colors[groups.indexOf(g) % 8]]),
  );
  $("title").textContent = pretty(focus.t);
  $("caption").textContent =
    focus.n +
    " rows · Teal shows the mean. Gold marks control (" +
    ctrl.n +
    " rows).";
  $("profile").innerHTML = study.names
    .map((s, i) =>
      bar(s, focus.mean[i], 15, focus.mean[i].toFixed(2), ctrl.mean[i]),
    )
    .join("");
  let l = m.load[N("loading")];
  $("loads").innerHTML = l
    .map((x, i) => [x, i])
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    .map(
      ([x, i]) =>
        '<div class="barrow"><span>' +
        study.names[i] +
        '</span><div class="track"><i style="position:absolute;left:' +
        50 * (1 + Math.min(0, x)) +
        "%;width:" +
        50 * Math.abs(x) +
        "%;background:" +
        (x < 0 ? "#a57744" : "#315d62") +
        '"></i><em style="left:50%"></em></div><span>' +
        x.toFixed(3) +
        "</span></div>",
    )
    .join("");
  $("scree").innerHTML = m.variance
    .map((x, i) =>
      bar(
        (axes.includes(i) ? "● " : "") + "PC " + (i + 1),
        x,
        m.variance[0],
        pct(x),
      ),
    )
    .join("");
  $("compare").innerHTML = table(
    [
      "Method",
      "Fit rows",
      ...axes.map((i) => "PC " + (i + 1)),
      "Combined",
      "Pooled mask RMSE",
      "Profile rows",
    ],
    Object.entries(models).map(([k, base]) => {
      let o = local ? base.trials[v("wine")] : base;
      return [
        k,
        fmt(o.n),
        ...axes.map((i) => pct(o.variance[i])),
        pct(sum(axes.map((i) => o.variance[i]))),
        base.rmse ?? "No estimates",
        o.groups.find((g) => g.w === focus.w && g.t === focus.t).n,
      ];
    }),
  );
  let i = focus.mean
    .map((x, j) => j)
    .sort(
      (a, b) =>
        Math.abs(focus.mean[b] - ctrl.mean[b]) -
        Math.abs(focus.mean[a] - ctrl.mean[a]),
    )[0];
  $("finding").textContent =
    focus === ctrl
      ? "Select another treatment to compare its profile."
      : "Largest mean difference from control for " +
        pretty(focus.t) +
        " · " +
        study.names[i] +
        ". " +
        Object.entries(models)
          .map(([k, o]) => {
            let g = o.groups.filter((q) => q.w === focus.w);
            return (
              k +
              " " +
              (
                g.find((q) => q.t === focus.t).mean[i] -
                g.find((q) => q.t === "Control").mean[i]
              ).toFixed(2)
            );
          })
          .join(" · ") +
        ". Descriptive differences only.";
  plane();
  draw();
}
function draw() {
  if (!focus) return;
  let { w, h, line, dot, label } = canvas("scene"),
    P = (a) => cam.project(...a, w, h),
    O = P([0, 0, 0]);
  hits = [];
  for (let t = -1; t <= 1.01; t += 0.25) {
    line(P([t, -1, -1]), P([t, -1, 1]), "#304955");
    line(P([-1, -1, t]), P([1, -1, t]), "#304955");
  }
  let scale = vectors
    ? 1
    : Math.max(
        ...groups.flatMap((g) =>
          g.cloud.flatMap((c) => axes.map((i) => Math.abs(c[i + 1]))),
        ),
        0.01,
      );
  axes.forEach((i, j) => {
    let a = [0, 0, 0];
    a[j] = 1.14;
    line(P(a.map((x) => -x)), P(a), "#91aaad");
    label(P(a), "PC" + (i + 1) + " " + pct(m.variance[i]));
  });
  if (vectors) {
    study.names.forEach((s, i) => {
      let p = P(axes.map((k) => m.load[k][i] * 1.5));
      line(O, p, colors[Math.floor(i / 5)], 2);
      dot(p, 4, "white");
      label([p[0], p[1] - 6], i + 1);
    });
    $("readout").textContent = study.names
      .map((s, i) => i + 1 + " " + s)
      .join("  /  ");
    return;
  }
  let points = visible
    .flatMap((g) =>
      [...g.cloud.map((c) => [c.slice(1), false]), [g.score, true]].map(
        ([x, big]) => ({
          p: P(axes.map((i) => x[i] / scale)),
          big,
          t: g.t,
          c: colors[groups.indexOf(g) % 8],
          active: g === focus,
        }),
      ),
    )
    .sort((a, b) => a.big - b.big || a.p[2] - b.p[2]);
  let origin = points.find((o) => o.big && o.t === "Control");
  for (let o of points.filter((q) => q.big && q !== origin))
    line(origin.p, o.p, o.c + "aa", o.active ? 3 : 1);
  for (let o of points) {
    let r = o.big ? 9 : Math.max(2, 4 + o.p[2]);
    if (o.big) dot(o.p, r + (o.active ? 5 : 2), o.active ? "white" : "#172b38");
    dot(o.p, r, o.c + (o.big ? "ff" : o.active ? "df" : "70"));
    hits.push(o);
  }
  $("readout").textContent =
    pretty(focus.t) +
    " · " +
    axes
      .map((i) => "PC" + (i + 1) + " " + focus.score[i].toFixed(2))
      .join("  /  ") +
    " · Axis extent ±" +
    scale.toFixed(2);
}
$("body").onchange = (e) => {
  let id = e.target.id,
    j = ["x", "y", "z"].indexOf(id);
  if (j >= 0) {
    let i = axes.indexOf(N(id));
    if (i >= 0 && i !== j) {
      axes[i] = axes[j];
      $(["x", "y", "z"][i]).value = axes[j];
    }
    axes[j] = N(id);
    $("loading").value = axes[j];
  }
  update(id);
};
function selectGroup(i) {
  $("focus").value = visible[i].t;
  update();
  $("scene").scrollIntoView({ block: "center" });
}
function plane() {
  if (!focus) return;
  let { w, h, line, label, dot } = canvas("plane"),
    [i, j] = axes,
    bound = (k) =>
      Math.max(0.05, ...groups.map((g) => Math.abs(g.score[k]))) * 1.13,
    X = bound(i),
    Y = bound(j),
    P = (x, y) => [
      48 + ((w - 75) * (1 + x / X)) / 2,
      22 + ((h - 65) * (1 - y / Y)) / 2,
    ];
  for (let t of [-1, -0.5, 0, 0.5, 1]) {
    line(P(t * X, -Y), P(t * X, Y), t ? "#dce6e6" : "#78989b");
    line(P(-X, t * Y), P(X, t * Y), t ? "#dce6e6" : "#78989b");
    label([P(t * X, 0)[0], h - 23], (t * X).toFixed(2), "#315d62");
    label([24, P(0, t * Y)[1] + 4], (t * Y).toFixed(2), "#315d62");
  }
  label([w / 2, h - 3], "PC " + (i + 1), "#172b38");
  label([48, 14], "PC " + (j + 1), "#172b38");
  visible.forEach((g, k) => {
    let p = P(g.score[i], g.score[j]);
    dot(p, g === focus ? 15 : 11, g === focus ? "#b29b78" : "#315d62");
    label([p[0], p[1] + 4], k + 1, "white");
  });
  $("coordinates").innerHTML = table(
    ["Treatment", ...axes.map((k) => "PC " + (k + 1))],
    visible.map((g, k) => [
      btn(k + 1 + " · " + pretty(g.t), "selectGroup(" + k + ")", g === focus),
      ...axes.map((j) => g.score[j].toFixed(3)),
    ]),
  );
}
$("gaps").innerHTML = study.names
  .map((s, i) => bar(s, study.missing[i], 150, study.missing[i]))
  .join("");
new ResizeObserver(plane).observe($("plane"));
update();
cam.zoom(1.17);
$("scene").addEventListener("pointermove", (e) => {
  if (e.buttons || vectors) return;
  let h = hits
    .map((o) => ({
      ...o,
      d: Math.hypot(e.offsetX - o.p[0], e.offsetY - o.p[1]),
    }))
    .sort((a, b) => a.d - b.d)[0];
  $("scene").title =
    h && h.d < 15
      ? pretty(h.t) + (h.big ? " · treatment mean" : " · grouped scores")
      : "Drag to rotate";
});
