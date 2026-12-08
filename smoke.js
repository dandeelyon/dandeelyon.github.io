const trials = study.trials,
  pcs = study.names.slice(0, 4).map((_, i) => [i, "PC " + (i + 1)]),
  wines = {
    CabFranc: "Cabernet Franc",
    CabSauv: "Cabernet Sauvignon",
    PinotNoir: "Pinot Noir",
  },
  pretty = (s) =>
    s
      .replace(
        /(ghL|mLL|gL)$/,
        (unit) => ({ ghL: " g/hL", mLL: " mL/L", gL: " g/L" })[unit],
      )
      .replace(/([a-z])([0-9])/g, "$1 $2")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/g\/h L$/, "g/hL")
      .replace(/m L\/L$/, "mL/L");
$("body").innerHTML =
  '<div class="tools">' +
  sel("wine", "Trial", Object.entries(wines), "PinotNoir") +
  sel("treatment", "Show treatments", []) +
  sel("focus", "Profile against control", []) +
  '</div><div class="metrics" id="stats"></div><div class="split"><div><div class="panel night"><small id="basis"></small><h2>Treatment variation and uncertainty</h2><div class="legend" id="key"></div><div class="tools"><label>3D surface<select id="renderMode"><option>Combined</option><option>Shaded</option><option>Wireframe</option></select></label><label>Surface opacity <output id="alphaLabel">38%</output><input id="opacity" type="range" min="0" max="100" value="38"></label></div><div style="font-size:13px">Solid boundaries show dispersion. Dashed boundaries show mean uncertainty. Shading helps separate groups. Rotate to inspect overlap in depth.</div><canvas class="plot" id="scene" tabindex="0" aria-label="Three-dimensional PCA. Rotate with arrow keys. Select a treatment using the profile menu."></canvas><div id="readout"></div><div class="tabs">' +
  btn("−", "cam.zoom(.82)") +
  btn("+", "cam.zoom(1.22)") +
  btn("Reset camera", "cam.reset()") +
  btn("Scores / loadings", "toggle()") +
  '</div>Drag or use arrow keys to rotate. Select a center to compare its treatment with the trial control. Solid contours show modeled response dispersion. Dashed contours show uncertainty in a mean. Switch to Mean for a closer view.</div><div class="panel"><h3>Projection axes</h3><div class="tools">' +
  ["x", "y", "z"].map((k, i) => sel(k, k.toUpperCase(), pcs, i)).join("") +
  '</div><h3>Scores in the selected X–Y plane</h3><p>Numbers identify centers. Centers and covariance entries are rounded to 0.1. Nominal regions are approximate. The plane uses its own two-dimensional critical value and equal axis units. Select a row to update the profile and 3D view.</p><canvas id="plane" style="width:100%;height:320px;display:block"></canvas><div id="coordinates"></div><h3>Variance by component</h3><div id="scree"></div></div></div><div><div class="panel"><small>Linked sensory profile / 0–15</small><h2 id="title"></h2><p id="caption"></p><div id="profile"></div></div><div class="panel"><h3>Component loadings</h3>' +
  sel("loading", "Signed eigenvector coefficients", pcs, 0) +
  '<div id="loads"></div></div></div></div><div class="panel"><h2>Missing ratings · pooled sensitivity</h2><p>1,108 of 29,895 ratings were missing. These study-wide summaries compare separate fits across all trials. The interactive regions above use complete cases within one trial. Imputation results are shared only at study level.</p><div id="compare"></div><p>Masked RMSE measures reconstruction of held-out observed ratings on the original scale. Actual missingness may differ. The historical report gave 38.0% and 18.4% for the first two complete-case components. The iterative EOF and neighbor methods are modern reimplementations.</p><details><summary>Missing ratings by descriptor</summary><div id="gaps"></div></details><a href="index.html#p24">Project summary →</a></div>';
$("stats").insertAdjacentHTML(
  "beforebegin",
  '<div class="panel"><div class="tools">' +
    sel(
      "region",
      "Region",
      ["Both", "Spread", "Mean", "Paired difference", "Centroids only"],
      "Both",
    ) +
    sel(
      "level",
      "Nominal level",
      [
        [0, "90%"],
        [1, "95%"],
        [2, "99%"],
      ],
      1,
    ) +
    '<label><input type="checkbox" checked id="centers"> Show centroids</label></div><div id="visibility" style="display:flex;flex-wrap:wrap;gap:12px"></div><p id="pairedNote"></p><details><summary>Dispersion, confidence and repeated assessors</summary><p>Solid contours model where individual responses vary under a multivariate normal approximation. Their squared radius uses the chi-square quantile for the displayed dimension d and the sample covariance S. The nominal percentage is model coverage, not an observed fraction or a tolerance guarantee.</p><p>Dashed contours estimate the population mean in this fitted score space. Each trial and treatment contributes one row per distinct assessor. With n assessors the shape matrix is S times d(n−1) F(d,n−d) / [n(n−d)], using the selected F quantile. Centers and covariance entries are rounded to 0.1. Nominal regions are approximate. The plane uses d = 2 and the rotating view uses d = 3. A projected 3D boundary therefore differs from the 2D contour.</p><p>Assessors recur across treatments. Marginal mean contours are dependent. For a comparison, select Paired difference. The calculation first subtracts control within each trial and assessor, then uses the sample covariance of those differences and the matched count. This preserves within-assessor dependence. Matched means may differ from the marginal profiles shown alongside.</p><p>Hotelling regions assume independent assessor blocks and approximately normal score vectors or differences. These exploratory, pointwise regions condition on fitted axes and complete-case selection. They omit uncertainty from fitting, missingness and selection across views. Small panels and bounded ratings warrant caution. Overlap alone is not a test. No individual points are displayed. Filters change visibility only. <a href="https://online.stat.psu.edu/stat505/Lesson07">Multivariate mean methods ↗</a></p></details></div>',
);
$("z").closest(".panel").querySelector(".tools").id = "axisTools";
$("stats").previousElementSibling.querySelector(".tools").after($("axisTools"));
document.querySelectorAll("h3").forEach((e) => {
  if (e.textContent === "Projection axes") e.remove();
});
let shown = new Set();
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
  if (change === "wine") $("treatment").value = "All";
  m = trials[v("wine")];
  $("basis").textContent =
    "Standardized PCA / complete cases / rounded estimates";
  groups = m.groups.filter((g) => g.w === v("wine"));
  if (change === "wine" || !$("treatment").options.length)
    $("treatment").innerHTML = opts([
      "All",
      ["custom", "Custom selection"],
      ...groups.map((g) => [g.t, pretty(g.t)]),
    ]);
  if (change === "wine" || !shown.size)
    $("treatment").value = groups.find((g) => g.t !== "Control").t;
  if (
    change === "wine" ||
    (change === "treatment" && v("treatment") !== "custom") ||
    !shown.size
  )
    shown = new Set(
      groups
        .filter(
          (g) =>
            v("treatment") === "All" ||
            g.t === v("treatment") ||
            g.t === "Control",
        )
        .map((g) => g.t),
    );
  visible = groups.filter((g) => shown.has(g.t));
  $("visibility").innerHTML = groups
    .map(
      (g, i) =>
        '<label><input type="checkbox" data-group="' +
        i +
        '" ' +
        (shown.has(g.t) ? "checked" : "") +
        " " +
        (shown.size === 1 && shown.has(g.t) ? "disabled" : "") +
        "> " +
        pretty(g.t) +
        "</label>",
    )
    .join("");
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
    ["Study missing cells", fmt(1108)],
  ]);
  $("key").innerHTML = legend(
    visible.map((g) => [pretty(g.t), colors[groups.indexOf(g) % 8]]),
  );
  $("title").textContent = pretty(focus.t);
  $("caption").textContent =
    focus.n +
    " rows · Marginal profile. Teal shows the mean. Gold marks control (" +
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
    ["Method", "Rows", "PC1", "PC2", "PC3", "PC4", "Masked RMSE"],
    study.comparison.map((o) => [
      o.method,
      o.n,
      ...o.variance.map(pct),
      o.rmse ?? "No estimates",
    ]),
  );
  plane();
  draw();
  document.dispatchEvent(new Event("projectionchange"));
}

const paired = () => v("region") === "Paired difference",
  centers = () => $("centers").checked;
function shapes(d) {
  let ix = axes.slice(0, d),
    critical = study.critical[d],
    out = [],
    skipped = [];
  for (let g of paired() ? [focus] : visible) {
    if (paired() && !g.paired) continue;
    let center = ix.map((i) => (paired() ? g.difference : g.score)[i]);
    for (let kind of v("region") === "Both"
      ? ["Spread", "Mean"]
      : v("region") === "Centroids only"
        ? []
        : [v("region")]) {
      let key = kind === "Spread" ? "spread" : paired() ? g.matched : g.n;
      let L = regionFactor(
        paired() ? g.paired : g.cov,
        ix,
        critical[key][N("level")],
      );
      if (L) out.push({ g, center, L, kind });
      else skipped.push(pretty(g.t));
    }
  }
  let dots = paired()
    ? focus.paired
      ? [{ g: focus, center: ix.map((i) => focus.difference[i]) }]
      : []
    : visible.map((g) => ({ g, center: ix.map((i) => g.score[i]) }));
  let extent = Math.max(
    0.05,
    ...dots.flatMap((o) => o.center.map(Math.abs)),
    ...out.flatMap((o) =>
      o.center.map((x, i) => Math.abs(x) + Math.hypot(...o.L[i])),
    ),
  );
  return { out, dots, extent, skipped };
}
const shade = (g) => colors[groups.indexOf(g) % 8],
  ink = (g) =>
    [
      "#00786f",
      "#aa5800",
      "#355fbe",
      "#b53754",
      "#7551a5",
      "#716100",
      "#00648b",
      "#a64a24",
    ][groups.indexOf(g) % 8];
function ring(ctx, project, shape, unit, color, dim, fill = false) {
  let mean = shape.kind !== "Spread";
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    let p = project(mapped(shape.center, shape.L, unit((i * Math.PI) / 48)));
    if (i) ctx.lineTo(p[0], p[1]);
    else ctx.moveTo(p[0], p[1]);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = color + (mean ? "25" : "0b");
    ctx.fill();
  }
  ctx.strokeStyle =
    color + (dim === 2 ? "ec" : shape.g === focus ? "ad" : "68");
  ctx.lineWidth = dim === 2 ? (shape.g === focus ? 2.6 : 1.8) : mean ? 1.3 : 1;
  if (mean) ctx.setLineDash(dim === 2 ? [6, 3] : [4, 2]);
  ctx.stroke();
  ctx.restore();
}
// Orthographic projection of the same Cholesky ellipsoid used by ring().
// The projected unit ball has shape A Aᵀ, where A is the two screen rows
// of the projected factor. Fill its exact silhouette once to avoid mesh seams.
function surface(ctx, Q, o) {
  const c = Q(o.center),
    cols = [0, 1, 2].map((i) =>
      Q(
        mapped(
          o.center,
          o.L,
          [0, 1, 2].map((j) => +(i === j)),
        ),
      ).map((x, j) => x - c[j]),
    );
  const dot = (i, j) => cols.reduce((s, v) => s + v[i] * v[j], 0);
  const a = Math.sqrt(dot(0, 0)),
    b = dot(0, 1) / a,
    d = Math.sqrt(Math.max(0, dot(1, 1) - b * b));
  if (!(a * d > 0)) return;
  const color = shade(o.g),
    mean = o.kind !== "Spread";
  ctx.save();
  ctx.translate(c[0], c[1]);
  ctx.transform(a, b, 0, d, 0, 0);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, 2 * Math.PI);
  const light = ctx.createRadialGradient(-0.34, -0.38, 0.02, 0, 0, 1);
  light.addColorStop(0, "#ffffff");
  light.addColorStop(0.32, color);
  light.addColorStop(0.78, color + "a8");
  light.addColorStop(1, color + "ee");
  ctx.globalAlpha =
    (N("opacity") / 100) * (o.g === focus ? 1 : 0.78) * (mean ? 1 : 0.83);
  ctx.fillStyle = light;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = o.g === focus ? 2 : 1.25;
  if (mean) ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.restore();
}

$("opacity").oninput = () => {
  $("alphaLabel").textContent = v("opacity") + "%";
  draw();
};
$("renderMode").onchange = (e) => {
  e.stopPropagation();
  $("opacity").disabled = v("renderMode") === "Wireframe";
  draw();
};
$("opacity").onchange = (e) => e.stopPropagation();
function draw() {
  if (!focus) return;
  let { g: ctx, w, h, line, dot, label } = canvas("scene"),
    P = (a) => cam.project(...a, w, h),
    O = P([0, 0, 0]),
    s = shapes(3),
    scale = s.extent * 1.08,
    Q = (a) => P(a.map((x) => x / scale));
  hits = [];
  for (let t = -1; t <= 1; t += 0.25) {
    line(P([t, -1, -1]), P([t, -1, 1]), "#304955");
    line(P([-1, -1, t]), P([1, -1, t]), "#304955");
  }
  axes.forEach((i, j) => {
    let a = [0, 0, 0];
    a[j] = 1.06;
    line(P(a.map((x) => -x)), P(a), "#91aaad");
    let p = P(a);
    label(
      [
        Math.min(w - 48, Math.max(48, p[0])),
        Math.min(h - 10, Math.max(15, p[1])),
      ],
      "PC" + (i + 1) + " " + pct(m.variance[i]),
    );
  });
  if (vectors) {
    let k =
      0.94 /
      Math.max(
        ...study.names.map((_, i) =>
          Math.hypot(...axes.map((j) => m.load[j][i])),
        ),
      );
    study.names.forEach((name, i) => {
      let p = P(axes.map((j) => m.load[j][i] * k)),
        a = Math.atan2(p[1] - O[1], p[0] - O[0]),
        c = colors[Math.floor(i / 5)];
      line(O, p, c, 2);
      for (let b of [-0.45, 0.45])
        line(p, [p[0] - 9 * Math.cos(a + b), p[1] - 9 * Math.sin(a + b)], c, 2);
      label([p[0], p[1] - 7], i + 1);
    });
    $("readout").textContent =
      "Eigenvector coefficients on a common loading scale. The plane below stays in score units. " +
      study.names.map((s, i) => i + 1 + " " + s).join(" / ");
    return;
  }
  const mode = v("renderMode");
  if (mode !== "Wireframe")
    for (const o of [...s.out].sort((a, b) => Q(a.center)[2] - Q(b.center)[2]))
      surface(ctx, Q, o);
  if (mode !== "Shaded")
    for (let o of s.out) {
      ctx.save();
      if (mode === "Combined") ctx.globalAlpha = 0.44;
      for (let j = 0; j < 8; j++) {
        let a = (j * Math.PI) / 8;
        ring(
          ctx,
          Q,
          o,
          (t) => [
            Math.cos(t) * Math.cos(a),
            Math.cos(t) * Math.sin(a),
            Math.sin(t),
          ],
          shade(o.g),
          3,
        );
      }
      for (let z of [-0.8, -0.5, 0, 0.5, 0.8])
        ring(
          ctx,
          Q,
          o,
          (t) => [
            Math.sqrt(1 - z * z) * Math.cos(t),
            Math.sqrt(1 - z * z) * Math.sin(t),
            z,
          ],
          shade(o.g),
          3,
        );
      ctx.restore();
    }
  if (paired()) {
    dot(O, 4, "white");
    label([O[0], O[1] + 18], "Zero");
  }
  if (centers())
    for (let o of s.dots) {
      let p = Q(o.center);
      dot(p, 8, o.g === focus ? "white" : "#172b38");
      dot(p, 6, shade(o.g));
      hits.push({ p, t: o.g.t, big: true });
    }
  $("readout").textContent =
    (paired() && !focus.paired
      ? "Paired region unavailable for this selection. "
      : pretty(focus.t) + " · ") +
    ["90", "95", "99"][N("level")] +
    "% · " +
    v("region") +
    " · axis scale ±" +
    scale.toFixed(2) +
    (s.skipped.length
      ? " · Singular regions withheld for " + s.skipped.join(", ")
      : "");
}
function plane() {
  if (!focus) return;
  let { g: ctx, w, h, line, label, dot } = canvas("plane"),
    s = shapes(2),
    X = s.extent * 1.08,
    k = Math.min(w - 88, h - 65) / (2 * X),
    P = ([x, y]) => [w / 2 + 12 + k * x, h / 2 - 9 - k * y];
  for (let t of [-1, -0.5, 0, 0.5, 1]) {
    line(P([t * X, -X]), P([t * X, X]), t ? "#dce6e6" : "#78989b");
    line(P([-X, t * X]), P([X, t * X]), t ? "#dce6e6" : "#78989b");
    label(
      [P([t * X, 0])[0], P([0, -X])[1] + 17],
      (t * X).toFixed(1),
      "#315d62",
    );
    label(
      [P([-X, 0])[0] - 23, P([0, t * X])[1] + 4],
      (t * X).toFixed(1),
      "#315d62",
    );
  }
  label(
    [w / 2, h - 3],
    "PC " + (axes[0] + 1) + " · " + pct(m.variance[axes[0]]),
    "#172b38",
  );
  label(
    [w / 2, 14],
    "PC " + (axes[1] + 1) + " · " + pct(m.variance[axes[1]]),
    "#172b38",
  );
  for (let o of s.out)
    ring(ctx, P, o, (t) => [Math.cos(t), Math.sin(t)], ink(o.g), 2, true);
  if (paired()) {
    dot(P([0, 0]), 4, "#172b38");
    if (!s.dots.length)
      label([w / 2, 48], "No eligible paired region", "#172b38");
  }
  if (centers())
    for (let o of s.dots) {
      let p = P(o.center);
      dot(p, 6, ink(o.g));
      label([p[0] + 10, p[1] - 7], visible.indexOf(o.g) + 1, ink(o.g));
    }
  $("coordinates").innerHTML =
    (s.skipped.length
      ? "Singular regions withheld for " + s.skipped.join(", ")
      : "") +
    table(
      ["Treatment", "Assessors", ...axes.map((k) => "PC " + (k + 1))],
      s.dots.map(({ g }) => [
        btn(
          visible.indexOf(g) + 1 + " · " + pretty(g.t),
          "selectGroup(" + visible.indexOf(g) + ")",
          g === focus,
        ),
        paired() ? g.matched : g.n,
        ...axes.map((j) => (paired() ? g.difference : g.score)[j].toFixed(1)),
      ]),
    );
  let packed = paired() ? focus.paired : focus.cov;
  if (packed) {
    let get = (i, j) =>
      packed[(Math.max(i, j) * (Math.max(i, j) + 1)) / 2 + Math.min(i, j)];
    let n = paired() ? focus.matched : focus.n;
    $("coordinates").innerHTML +=
      "<details><summary>Inspect covariance and region factors</summary><p>" +
      pretty(focus.t) +
      (paired()
        ? " minus control · matched differences"
        : " · response scores") +
      " · " +
      n +
      " assessors. Sample covariance uses n − 1. Multiply the selected submatrix by the factor below to obtain the contour shape matrix.</p>" +
      table(
        ["Score", ...axes.map((i) => "PC " + (i + 1))],
        axes.map((i) => [
          "PC " + (i + 1),
          ...axes.map((j) => get(i, j).toFixed(1)),
        ]),
      ) +
      table(
        ["Dimension", "Spread factor", "Mean factor"],
        [2, 3].map((d) => [
          d,
          paired() ? "—" : study.critical[d].spread[N("level")].toFixed(4),
          study.critical[d][n][N("level")].toFixed(4),
        ]),
      ) +
      "</details>";
  }
  $("pairedNote").textContent = !paired()
    ? "Solid contours show modeled response spread. Dashed contours show uncertainty in a mean. Choose Paired difference for a within-assessor comparison."
    : focus.t === "Control"
      ? "Select a non-control treatment for a paired difference."
      : focus.paired
        ? `${focus.matched} matched assessors. Paired difference shows the selected treatment minus control for those assessors only. Zero means no difference on the displayed axes.`
        : `This comparison is outside the reviewed paired subset. Choose one below.`;
  if (paired() && !focus.paired) {
    let choices = Object.values(trials)
      .flatMap((t) => t.groups)
      .filter((g) => g.paired);
    $("pairedNote").insertAdjacentHTML(
      "beforeend",
      '<br><label>Open an eligible matched comparison<select id="eligible">' +
        opts([
          ["", "Choose a trial and treatment"],
          ...choices.map((g) => [
            g.w + "|" + g.t,
            wines[g.w] + " · " + pretty(g.t),
          ]),
        ]) +
        "</select></label>",
    );
  }
}

$("body").onchange = (e) => {
  let id = e.target.id,
    j = ["x", "y", "z"].indexOf(id);
  if (id === "eligible" && v(id)) {
    let [wine, treatment] = v(id).split("|");
    $("wine").value = wine;
    update("wine");
    $("treatment").value = treatment;
    update("treatment");
    return;
  }
  if (e.target.dataset.group !== undefined) {
    let name = groups[+e.target.dataset.group].t;
    if (e.target.checked) shown.add(name);
    else shown.delete(name);
    $("treatment").value = "custom";
  }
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
$("gaps").innerHTML = study.names
  .map((s, i) => bar(s, study.missing[i], 150, study.missing[i]))
  .join("");
new ResizeObserver(plane).observe($("plane"));
update();
cam.zoom(1.3);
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
