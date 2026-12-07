const hubs = [
    ["Napa", "CA", 38.3, -122.29],
    ["Paso Robles", "CA", 35.63, -120.69],
    ["Willamette", "OR", 45.21, -123.19],
    ["Walla Walla", "WA", 46.06, -118.34],
    ["Okanagan", "BC", 49.88, -119.5],
    ["Niagara", "ON", 43.16, -79.25],
    ["Finger Lakes", "NY", 42.66, -76.92],
    ["Shenandoah", "VA", 38.45, -78.87],
    ["Hill Country", "TX", 30.27, -98.87],
    ["Valle de Guadalupe", "BCN", 32.07, -116.62],
  ],
  types = ["Estate", "Cooperative", "Independent"],
  status = ["Customer", "Prospect"],
  rad = Math.PI / 180;
let seed = 2246,
  rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  accounts = hubs.flatMap(([name, state, y, x], i) =>
    Array.from({ length: 24 + (i % 4) * 9 }, (_, j) => {
      let r = rand() ** 1.5 * (j % 9 ? 1 : 2.8),
        a = rand() * 6.283;
      return {
        id: "T" + (i + 1) + "–" + (j + 1),
        i,
        state,
        country:
          i === 4 || i === 5 ? "Canada" : i === 9 ? "Mexico" : "United States",
        type: types[Math.floor(rand() * 3)],
        status:
          status[+(rand() > 0.22 - 0.01 * i + 0.42 * Math.sin(i + 1) ** 2)],
        potential: Math.round((5000 + rand() * 45000) / 500) * 500,
        y: y + r * Math.sin(a),
        x: x + r * Math.cos(a),
      };
    }),
  );
function km(a, b) {
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((a.y - b.y) * rad) / 2) ** 2 +
          Math.cos(a.y * rad) *
            Math.cos(b.y * rad) *
            Math.sin(((a.x - b.x) * rad) / 2) ** 2,
      ),
    )
  );
}
function dbscan(rows, eps, min) {
  let near = rows.map((a) =>
      rows.map((b, j) => (km(a, b) <= eps ? j : -1)).filter((j) => j >= 0),
    ),
    labels = rows.map(() => -2),
    k = 0;
  rows.forEach((_, i) => {
    if (labels[i] !== -2) return;
    if (near[i].length < min) {
      labels[i] = -1;
      return;
    }
    let q = new Set([i]);
    for (let j of q) {
      if (labels[j] >= 0) continue;
      labels[j] = k;
      if (near[j].length >= min) near[j].forEach((t) => q.add(t));
    }
    k++;
  });
  return labels;
}
$("body").innerHTML =
  '<div class="tools">' +
  sel("country", "Country", ["All", ...uniq(accounts.map((a) => a.country))]) +
  sel("region", "Market", []) +
  sel("type", "Account class", ["All", ...types]) +
  slider("radius", "Radius · km", 10, 200, 5, 65) +
  slider("minimum", "Minimum points", 2, 20, 1, 5) +
  '</div><div class="metrics" id="stats"></div><div class="split"><div class="panel night"><small>Simulated locations / select a point</small><h2 id="mapTitle"></h2><canvas id="map" class="plot" style="cursor:crosshair;touch-action:auto" aria-label="Synthetic account map. Use the territory and account selectors for equivalent detail."></canvas><div id="key" class="legend"></div><p>Locations are generated around market centers and can fall outside boundaries. Use the clusters to explore coverage. They do not define travel routes.</p><a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth · public-domain outlines</a></div><div><div class="panel"><h2>Territory drill-down</h2>' +
  sel("cluster", "Density cluster", []) +
  sel("paint", "Map colors", ["Relationship", "Cluster"]) +
  sel("status", "Display accounts", ["All", ...status]) +
  sel("account", "Inspect account", []) +
  '<div id="card"></div></div><div class="panel" id="mix"></div></div></div><div class="panel"><h2>Coverage by cluster</h2><p>Penetration divides customers by all eligible accounts. Country, market and class filters refit DBSCAN. Selecting a cluster narrows the metrics. The display filter only hides points, preserving the denominator.</p><div id="summary"></div><details><summary>Clustering and opportunity assumptions</summary><p>Great-circle distances use a 6,371 km Earth radius. A core point counts itself and every neighbor inside the radius. Connected core neighborhoods form a cluster. Border points join the first reachable cluster. Noise remains unassigned. Cluster numbers can change after filtering.</p><p>The starting 65 km and five-point settings follow the original demonstration. Open potential sums fictional annual USD estimates for prospects. Market assignments follow the generating hub. No historical account coordinates, customer lists or third-party venue records are embedded.</p></details></div><div class="panel"><small>Original work / hosted by ArcGIS</small><h2>Published territory studies</h2><p>Open the original maps alongside the simulation. Their underlying records remain with the host.</p><div class="tabs"><a target="_blank" rel="noopener" href="https://storymaps.arcgis.com/stories/ee621dfb74b143b3b832e47db541be3a">Winery territory development ↗</a><a target="_blank" rel="noopener" href="https://storymaps.arcgis.com/stories/0290431b48954b3c85348aa94dd5993c">Heaven Hill commercial intelligence ↗</a><a href="https://github.com/dandeelyon/N.America-TerrDev">Original clustering notebook ↗</a></div></div>';
let rows = [],
  shown = [],
  hits = [],
  keys = [],
  selected = [],
  name = (k) => (k < 0 ? "Noise" : "Cluster " + (k + 1)),
  customers = (a) => a.filter((r) => r.status === "Customer").length,
  open = (a) =>
    sum(a.filter((r) => r.status === "Prospect").map((r) => r.potential)),
  pen = (a) => (a.length ? pct(customers(a) / a.length) : "—"),
  color = (r) =>
    v("paint") === "Relationship"
      ? colors[status.indexOf(r.status)]
      : r.k < 0
        ? "#a9b5b4"
        : colors[r.k % 8];
function fit(country) {
  if (country)
    $("region").innerHTML = opts([
      "All",
      ...hubs
        .map(([n, s], i) => [i, n + " · " + s])
        .filter(
          ([i]) =>
            v("country") === "All" ||
            accounts.find((r) => r.i === i).country === v("country"),
        ),
    ]);
  rows = accounts.filter(
    (r) =>
      (v("country") === "All" || r.country === v("country")) &&
      (v("region") === "All" || r.i === N("region")) &&
      (v("type") === "All" || r.type === v("type")),
  );
  let labels = dbscan(rows, N("radius"), N("minimum"));
  rows.forEach((r, i) => (r.k = labels[i]));
  keys = uniq(labels).sort((a, b) => a - b);
  $("cluster").innerHTML = opts(["All", ...keys.map((k) => [k, name(k)])]);
  update();
}
function choose(k) {
  $("cluster").value = k;
  update();
  $("stats").scrollIntoView();
}
function update() {
  selected = rows.filter((r) => v("cluster") === "All" || r.k === N("cluster"));
  shown = selected.filter(
    (r) => v("status") === "All" || r.status === v("status"),
  );
  $("stats").innerHTML = metrics([
    ["Eligible accounts", selected.length],
    ["Customers", customers(selected)],
    ["Penetration", pen(selected)],
    ["Open potential", usd(open(selected))],
    ["Noise points", selected.filter((r) => r.k < 0).length],
  ]);
  $("mapTitle").textContent =
    shown.length +
    " visible · " +
    keys.filter((k) => k >= 0).length +
    " clusters in scope";
  $("account").innerHTML = opts(
    shown.map((r) => [r.id, r.id + " · " + hubs[r.i][0]]),
    v("account"),
  );
  $("summary").innerHTML = table(
    [
      "Territory",
      "Markets",
      "Eligible",
      "Customers",
      "Penetration",
      "Open potential",
    ],
    keys.map((k) => {
      let a = rows.filter((r) => r.k === k);
      return [
        btn(name(k), "choose(" + k + ")"),
        uniq(a.map((r) => hubs[r.i][0])).join(", "),
        a.length,
        customers(a),
        pen(a),
        usd(open(a)),
      ];
    }),
  );
  $("mix").innerHTML =
    "<h3>Penetration by class</h3>" +
    types
      .map((t) => {
        let a = selected.filter((r) => r.type === t);
        return bar(t, customers(a), a.length || 1, pen(a));
      })
      .join("");
  $("key").innerHTML = legend(
    v("paint") === "Relationship"
      ? status.map((s, i) => [s, colors[i]])
      : uniq(shown.map((r) => r.k)).map((k) => [name(k), color({ k })]),
  );
  detail();
}
function detail() {
  let r = shown.find((r) => r.id === v("account"));
  $("card").innerHTML = r
    ? "<h3>" +
      r.type +
      " · " +
      r.status +
      "</h3><p>" +
      hubs[r.i][0] +
      " · " +
      r.country +
      " · " +
      name(r.k) +
      "</p><p>" +
      usd(r.potential) +
      " modeled annual potential · " +
      (rows.filter((q) => km(q, r) <= N("radius")).length - 1) +
      " other accounts within " +
      v("radius") +
      " km.</p>"
    : "No visible accounts. Widen the display filter.";
  draw();
}
function draw() {
  let { w, h, g, dot, label, line } = canvas("map"),
    xy = (x, y) => [x * 0.76, -y],
    a = selected.length ? selected.map((r) => xy(r.x, r.y)) : [[-95, -40]],
    mid = (i) =>
      (Math.min(...a.map((p) => p[i])) + Math.max(...a.map((p) => p[i]))) / 2,
    cx = mid(0),
    cy = mid(1),
    s = Math.min(
      (w - 65) / Math.max(3, ...a.map((p) => 2 * Math.abs(p[0] - cx))),
      (h - 80) / Math.max(3, ...a.map((p) => 2 * Math.abs(p[1] - cy))),
    ),
    P = (x, y) => [w / 2 + (x * 0.76 - cx) * s, h / 2 + (-y - cy) * s];
  for (let ring of coast) {
    g.beginPath();
    ring.forEach(([x, y]) => g.lineTo(...P(x, y)));
    g.closePath();
    g.fillStyle = "#304b56";
    g.fill();
    g.strokeStyle = "#78979d";
    g.stroke();
  }
  let step = s > 50 ? 1 : 5;
  for (let x = -140; x < -50; x += step) line(P(x, 15), P(x, 60), "#ffffff12");
  for (let y = 20; y < 60; y += step) line(P(-140, y), P(-50, y), "#ffffff12");
  hits = shown.map((r) => ({ r, p: P(r.x, r.y) }));
  for (let { r, p } of hits) dot(p, s > 25 ? 5 : 3, color(r) + "cf");
  for (let i of uniq(selected.map((r) => r.i))) {
    let [n, , y, x] = hubs[i],
      p = P(x, y);
    if (w > 550 || s > 25) {
      g.lineWidth = 3;
      g.strokeStyle = "#172b38";
      g.textAlign = "center";
      g.strokeText(n, p[0], p[1] - 15);
      label([p[0], p[1] - 15], n);
    }
  }
  let h1 = hits.find((o) => o.r.id === v("account"));
  if (h1) {
    dot(h1.p, 9, "white");
    dot(h1.p, 6, color(h1.r));
    label([Math.min(w - 35, Math.max(35, h1.p[0])), h1.p[1] + 24], h1.r.id);
  }
  let kmWide = s > 50 ? 50 : 500,
    len = (kmWide / 111) * s;
  line([18, h - 15], [18 + len, h - 15], "white", 2);
  label([18, h - 23], "≈ " + kmWide + " km N–S", "white", "left");
}
$("map").onclick = (e) => {
  let h = hits
    .map((o) => ({
      ...o,
      d: Math.hypot(o.p[0] - e.offsetX, o.p[1] - e.offsetY),
    }))
    .sort((a, b) => a.d - b.d)[0];
  if (h && h.d < 18) {
    $("account").value = h.r.id;
    detail();
  }
};
$("body").oninput = (e) => {
  let k = e.target.id;
  if (k === "account") detail();
  else if (["cluster", "paint", "status"].includes(k)) update();
  else fit(k === "country");
};
fit(true);
new ResizeObserver(draw).observe($("map"));
