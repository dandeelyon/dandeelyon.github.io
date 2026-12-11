"use strict";
const F = Field,
  storeKey = "territory.field.v1",
  copy = (x) => JSON.parse(JSON.stringify(x)),
  money = (x) => usd(x),
  rate = (a, b) => (b ? pct(a / b) : "—"),
  total = (a, f) => sum(a.map(f)),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  B = (s, k, on = false) =>
    `<button data-c="${k}" class="${on ? "active" : ""}">${s}</button>`,
  panel = (s, b, c = "") => `<div class="panel ${c}"><h2>${s}</h2>${b}</div>`,
  row = (s, b) =>
    `<div class="fieldrow lineitem"><span>${s}</span><b>${b}</b></div>`,
  rail = (x) =>
    `<div class="rail"><i style="width:${100 * Math.max(0, Math.min(1, x))}%"></i></div>`,
  scroll = (h, a) => `<div class="scroll" tabindex="0">${table(h, a)}</div>`,
  range = (n) => Array.from({ length: n }, (_, i) => i),
  nums = (id, title, x, min, max) =>
    `<label>${title}<input type="number" required min="${min}" max="${max}" id="${id}" value="${x}"></label>`,
  marketList = F.bases.map((h, i) => [i, h.name]),
  clusterName = (k) => (k < 0 ? "Noise" : "Cluster " + (k + 1)),
  baseName = (i) => (i < 0 ? "Inactive" : hubs[i][0]),
  repName = (i) => "Rep " + (i + 1),
  ratio = (a, b) => (b ? a / b : 0);
let db = { mode: "plan", plan: F.defaults(), game: F.defaults(), saves: [] },
  persistent = true;
try {
  db = JSON.parse(localStorage.getItem(storeKey)) || db;
} catch {
  persistent = false;
}
let game,
  p,
  s,
  focus = "",
  zoom = -1,
  paint = "Assignments",
  filter = "All",
  cluster = "All",
  activeDay = "All",
  hits = [],
  history = [],
  message = "",
  tab = "Deployment";
const benchmark = F.solve(F.defaults(), true);
function rules() {
  return `<div class="tools">${game ? "" : sel("country", "Country", ["All", ...uniq(accounts.map((r) => r.country))], p.country) + sel("market", "Planning market", [[-1, "All markets"], ...marketList.filter(([i]) => p.country === "All" || F.bases[i].country === p.country)], p.market) + sel("type", "Account class", ["All", ...types], p.type) + nums("budget", "Field budget · USD", p.budget, 3400, 50000) + nums("days", "Available days", p.days, 1, 5) + nums("hours", "Hours / day", p.hours, 4, 10) + nums("radius", "Base radius · km", p.radius, 10, 500) + nums("speed", "Travel speed · km/h", p.speed, 25, 100)}${sel("goal", "Visit priority", ["Mixed", "Reach", "Contribution", "Acquisition", "Retention"], p.goal)}${nums("eps", "DBSCAN radius · km", p.eps, 1, 500)}${nums("min", "Minimum points", p.min, 2, 50)}${nums("density", "Cluster uplift %", p.density, 0, 150)}${nums("balance", "Balance weight · 0–100", p.balance, 0, 100)}</div>`;
}
function team() {
  return panel(
    "Representative allocation",
    `<div class="repgrid">${s.reps
      .map((r, j) => {
        let stops = r.days.flatMap((d) => d.stops),
          hours = r.home ? r.days.length * p.hours : 0;
        return `<div class="rep" style="--c:${colors[j]}"><b>${repName(j)}</b>${sel("base" + j, "Operating base", [[-1, "Stand down"], ...marketList], p.bases[j])}${sel(
          "cap" + j,
          "Day ceiling",
          range(p.days).map((i) => i + 1),
          Math.min(p.caps[j], p.days),
        )}<b>${stops.length} visits · ${fmt(r.minutes / 60)} h</b>${rail(ratio(r.minutes / 60, hours))}<div class="muted">${money(total(stops, (x) => x.value))} expected</div>${r.home ? B("Inspect base", "zoom/" + r.home.i) : ""}</div>`;
      })
      .join(
        "",
      )}</div><div class="tabs">${B("Search base locations", "locate")}${B("Save this strategy", "save")}${B("Undo", "undo")}${B("Reset allocation", "reset")}</div><p>Changing a base, day ceiling or priority rebuilds all routes. Search compares candidate allocations by the same score used in the challenge. Multiple reps may share a hub.</p>`,
  );
}
function score() {
  return panel(
    "Commercial mandate",
    `<div class="fieldrow"><div><small>Campaign score</small><div class="big">${s.score.toFixed(2)} / 100</div></div><div>Opening allocation　${benchmark.score.toFixed(2)}<br>Change　${(s.score - benchmark.score).toFixed(2)} points</div>${B("Submit campaign", "submit")}</div><p>Beat the opening allocation with four representatives, five eight-hour days and $12,500. Each base serves its own country within 180 estimated km at 66 km/h. The full ${s.a.length}-account market stays in the denominator. Every submission is saved for replay.</p>` +
      [
        ["Accounts visited", s.reach, 35],
        ["Share of expected contribution reached", s.share, 40],
        ["Markets reached", s.marketShare, 15],
        ["Existing customers visited", s.retention, 10],
      ]
        .map(
          ([k, v, w]) =>
            row(k + " · " + pct(v), (v * w).toFixed(2) + " / " + w) + rail(v),
        )
        .join("") +
      `<p>100 represents complete coverage and may be infeasible. The challenge rewards both breadth and commercial value. Compare your best feasible plans.</p>`,
  );
}
function candidates() {
  return s.a.filter(
    (r) =>
      (zoom < 0 || r.i === zoom) &&
      (cluster === "All" || r.k === +cluster) &&
      (filter === "All" ||
        filter === r.status ||
        filter === (s.owners[r.id] ? "Scheduled" : "Unserved")) &&
      (activeDay === "All" || routeId(s.owners[r.id]) === activeDay),
  );
}
const routeId = (o) => (o ? o.rep + "-" + o.day : ""),
  assigned = (r) => {
    let o = s.owners[r.id];
    return o ? repName(o.rep) + " · day " + (o.day + 1) : "Unserved";
  };
function accountCard(a) {
  let r = a.find((x) => x.id === focus) || a[0];
  focus = r?.id || "";
  if (!r)
    return "<p>No matching accounts. Clear the map filters to inspect the full plan.</p>";
  let nearest = s.reps
      .filter((z) => z.home && z.home.country === r.country)
      .map((z) => F.dist(z.home, r)),
    d = nearest.length ? fmt(Math.min(...nearest)) + " km" : "No domestic base";
  return (
    sel(
      "account",
      "Inspect account",
      a.map((x) => [x.id, x.id + " · " + baseName(x.i)]),
      r.id,
    ) +
    `<h3>${r.type} · ${r.status}</h3><p>${baseName(r.i)} · ${r.country} · ${clusterName(r.k)}<br>${r.tier} · ${r.minutes} minutes on site</p>` +
    row("Annual potential", money(r.potential)) +
    row("Margin × probability", pct(r.margin) + " × " + pct(r.prob)) +
    row("Expected contribution", money(r.value)) +
    row("Nearest base", d) +
    row("Assignment", assigned(r)) +
    sel(
      "rule",
      "Account instruction",
      [
        ["auto", "Automatic"],
        ["first", "High priority"],
        ["skip", "Exclude"],
        ...range(4).map((j) => ["rep" + j, "Only " + repName(j)]),
      ],
      p.policy[r.id] || "auto",
    ) +
    `<p>Instructions persist across plans in this mode until cleared. A restricted visit must still fit time and budget.</p>${B("Clear all instructions (" + Object.keys(p.policy).length + ")", "clear")}`
  );
}
function mapPanel() {
  let a = candidates(),
    days = s.reps.flatMap((r) =>
      r.days
        .filter((d) => d.stops.length)
        .map((d) => [r.j + "-" + d.i, repName(r.j) + " · day " + (d.i + 1)]),
    );
  return (
    `<div class="split"><div>` +
    panel(
      "Field coverage",
      `<div class="tools">${sel("zoom", "View market", [[-1, "All markets"], ...marketList], zoom)}${sel("paint", "Color by", ["Assignments", "Cluster", "Relationship", "Opportunity"], paint)}${sel("filter", "Show", ["All", "Scheduled", "Unserved", ...status], filter)}${sel("cluster", "Segment", ["All", ...uniq(s.a.map((r) => r.k)).map((k) => [k, clusterName(k)])], cluster)}${sel("activeDay", "Tour", ["All", ...days], activeDay)}</div><div id="legend" class="legend"></div><canvas id="fieldmap" class="fieldmap" aria-label="Account map. Select a point or use the account menu for the same details."></canvas><p>${a.length} accounts visible. Squares mark bases. Lines connect scheduled stops in visit order and show complete tours touching visible accounts. Select a market or tour for a closer view. Map filters leave the plan and score unchanged.</p>${B("Show full plan", "all")}`,
      "night",
    ) +
    `</div><div>` +
    panel("Account economics", accountCard(a)) +
    "</div></div>"
  );
}
function assignment() {
  let groups = [
    ...uniq(s.a.map((x) => x.i)).map((i) => ["i:" + i, baseName(i)]),
    ...uniq(s.a.map((x) => x.k)).map((k) => ["k:" + k, clusterName(k)]),
  ];
  return (
    panel(
      "Assign a market or cluster",
      '<p>Apply one instruction to every eligible account in the selected segment. Assignments follow these account IDs even if you later refit the clusters. Visits remain subject to travel, time and budget limits.</p><div class="tools">' +
        sel("batchGroup", "Current segment", groups) +
        sel("batchRule", "Instruction", [
          ["first", "Prioritize"],
          ["skip", "Exclude"],
          ["auto", "Return to automatic"],
          ...range(4).map((j) => ["rep" + j, "Only " + repName(j)]),
        ]) +
        B("Apply to segment", "assign") +
        B("Undo", "undo") +
        "</div>",
    ) +
    panel(
      "Highest unserved opportunities",
      scroll(
        [
          "Account",
          "Market",
          "Relationship",
          "Expected contribution",
          "Constraint",
        ],
        s.a
          .filter((x) => !s.owners[x.id])
          .sort((a, b) => b.value - a.value)
          .slice(0, 12)
          .map((x) => [
            B(x.id, "account/" + x.id),
            baseName(x.i),
            x.status,
            money(x.value),
            p.policy[x.id] === "skip"
              ? "Excluded"
              : s.reps.some(
                    (r) =>
                      r.home &&
                      (!p.policy[x.id]?.startsWith("rep") ||
                        p.policy[x.id] === "rep" + r.j) &&
                      F.reachable(s.p, x, r.home),
                  )
                ? "Schedule or budget"
                : "Base, travel or assignment",
          ]),
      ),
    )
  );
}
function costs() {
  let days = s.reps.flatMap((r) => r.days).filter((d) => d.stops.length),
    active = s.reps.filter((r) => r.home),
    exact = (x) =>
      x.toLocaleString("en-US", { style: "currency", currency: "USD" });
  return panel(
    "Field budget",
    row("Base assignments · " + active.length, exact(850 * active.length)) +
      row("Active field days · " + days.length, exact(185 * days.length)) +
      row(
        "Account visits · " + s.visited.length,
        exact(48 * s.visited.length),
      ) +
      row(
        "Travel · " + fmt(s.km) + " km",
        exact(total(days, (d) => Math.round(d.km * 72)) / 100),
      ) +
      row("Total committed", exact(s.spent)) +
      rail(s.spent / p.budget) +
      row("Unallocated", exact(s.remaining)),
  );
}
function segments() {
  let bucket = (key, label) =>
    scroll(
      [
        "Segment",
        "Eligible",
        "Customers",
        "Penetration",
        "Visited",
        "Coverage",
        "Expected wins",
        "Projected penetration",
        "Expected contribution",
      ],
      uniq(s.a.map(key)).map((k) => {
        let a = s.a.filter((r) => key(r) === k),
          b = a.filter((r) => s.owners[r.id]),
          n = a.filter((r) => r.customer).length,
          w = total(b, (r) => (r.customer ? 0 : r.prob));
        return [
          label(k),
          a.length,
          n,
          rate(n, a.length),
          b.length,
          rate(b.length, a.length),
          w.toFixed(2),
          rate(n + w, a.length),
          money(total(b, (r) => r.value)),
        ];
      }),
    );
  return (
    assignment() +
    panel(
      "Market penetration",
      bucket(
        (r) => r.i,
        (k) => B(baseName(k), "zoom/" + k),
      ),
    ) +
    panel(
      "Density segments",
      `<p>Each region below is a connected DBSCAN cluster. Noise remains eligible. Changing the radius or threshold refits the segmentation. The cluster uplift changes scheduling priority.</p>` +
        bucket(
          (r) => r.k,
          (k) => B(clusterName(k), "segment/" + k),
        ),
    ) +
    panel(
      "Customer classes",
      bucket(
        (r) => r.type,
        (k) => k,
      ),
    ) +
    panel(
      "Visit tiers",
      bucket(
        (r) => r.tier,
        (k) => k,
      ),
    )
  );
}
function routes() {
  return (
    costs() +
    panel(
      "Daily return tours",
      `<p>Each day starts and ends at the assigned base. The route search shortened insertion tours by ${fmt(s.saving)} km in cumulative local improvements. Distances approximate travel. Verify roads and border access separately.</p>` +
        scroll(
          [
            "Tour",
            "Base",
            "Visits",
            "Travel km",
            "Visit h",
            "Total h",
            "Day cost¹",
            "Expected contribution",
          ],
          s.reps.flatMap((r) =>
            r.days
              .filter((d) => d.stops.length)
              .map((d) => [
                B(repName(r.j) + " · " + (d.i + 1), "tour/" + r.j + "-" + d.i),
                r.home.name,
                d.stops.length,
                fmt(d.km),
                fmt(d.service / 60),
                fmt(d.service / 60 + d.km / p.speed),
                money(185 + 48 * d.stops.length + Math.round(d.km * 72) / 100),
                money(total(d.stops, (x) => x.value)),
              ]),
          ),
        ) +
        "<p>¹ Excludes the $850 assignment cost per active representative. Select a tour to inspect the map.</p>",
    ) +
    panel(
      "Visit sequence",
      scroll(
        [
          "Representative",
          "Day",
          "Stop",
          "Account",
          "Market",
          "Inbound km",
          "Visit min",
          "Expected",
        ],
        s.reps.flatMap((r) =>
          r.days.flatMap((d) =>
            d.stops.length
              ? [
                  ...d.stops.map((x, i) => [
                    repName(r.j),
                    d.i + 1,
                    i + 1,
                    B(x.id, "account/" + x.id),
                    baseName(x.i),
                    fmt(F.dist(d.stops[i - 1] || r.home, x)),
                    x.minutes,
                    money(x.value),
                  ]),
                  [
                    repName(r.j),
                    d.i + 1,
                    "Return",
                    r.home.name,
                    "",
                    fmt(F.dist(d.stops.at(-1), r.home)),
                    "",
                    "",
                  ],
                ]
              : [],
          ),
        ),
      ),
    ) +
    B("Export visit schedule CSV", "csv")
  );
}
function library() {
  let same = db.saves
    .map((z, i) => ({ ...z, i }))
    .filter((z) => z.mode === db.mode)
    .sort((a, b) => b.score - a.score);
  return panel(
    game ? "Campaign standings" : "Saved plans",
    `<p>${game ? "Compare submissions on the same fixed market." : "Planning filters may differ. Compare like scopes before ranking strategies."} Saved in this browser.</p>${B("Save current plan", "save")}` +
      scroll(
        [
          "Strategy",
          "Score",
          "Accounts in scope",
          "Visited",
          "Spend",
          "Net opportunity",
          "Bases",
          "",
        ],
        same.map((z) => [
          esc(z.name),
          z.score.toFixed(2),
          z.n,
          z.visits,
          money(z.spent),
          money(z.net),
          z.p.bases.map(baseName).join(" / "),
          B("Resume", "restore/" + z.i) + " " + B("Remove", "remove/" + z.i),
        ]),
      ),
  );
}
function render() {
  game = db.mode === "game";
  p = db[db.mode];
  s = F.solve(p, game);
  if (
    activeDay !== "All" &&
    !Object.values(s.owners).some((o) => routeId(o) === activeDay)
  )
    activeDay = "All";
  if (cluster !== "All" && !s.a.some((r) => r.k === +cluster)) cluster = "All";
  try {
    localStorage.setItem(storeKey, JSON.stringify(db));
  } catch {
    persistent = false;
  }
  $("modes").innerHTML =
    B("Open Laboratory", "plan", !game) +
    B("Guided Challenge", "game", game) +
    '<a href="territory.html">Explore historical context and clusters →</a>';
  $("notice").textContent =
    message +
    (persistent
      ? ""
      : " Browser storage unavailable. Plans last for this session.");
  $("results").innerHTML =
    (game ? score() : "") +
    `<div class="metrics">${metrics([
      ["Visits", s.visited.length + " / " + s.a.length],
      ["Budget left", money(s.remaining)],
      ["Expected contribution", money(s.value)],
      ["Net opportunity", money(s.net)],
      ["Penetration", pct(s.penetration)],
      ["Projected", pct(s.projected)],
    ])}</div>` +
    `<div class="tabs">${["Deployment", "Segments", "Routes", "Strategies"].map((k) => B(k, "tab/" + k, k === tab)).join("")}</div>` +
    (tab === "Deployment"
      ? panel(
          "Campaign settings",
          rules() +
            `<p>${money(s.spent)} of ${money(p.budget)} committed · ${fmt(s.km)} estimated km · ${s.wins.toFixed(1)} expected new accounts</p>${rail(s.spent / p.budget)}<p>Unserved · ${s.reasons.travel} outside feasible assignments · ${s.reasons.capacity} limited by schedule or budget · ${s.reasons.excluded} explicitly excluded.</p>`,
        ) +
        mapPanel() +
        team()
      : tab === "Segments"
        ? segments()
        : tab === "Routes"
          ? routes()
          : library());
  if (tab === "Deployment") drawMap();
}

function drawMap() {
  let c = $("fieldmap");
  if (!c) return;
  let { w, h, g, line, dot, label } = canvas("fieldmap"),
    a = candidates(),
    ids = new Set(a.map((r) => r.id)),
    tours = s.reps.flatMap((r) =>
      r.days
        .filter((d) => d.stops.some((x) => ids.has(x.id)))
        .map((d) => ({ j: r.j, path: [r.home, ...d.stops, r.home] })),
    ),
    extent = [...a, ...tours.flatMap((t) => t.path)];
  if (zoom < 0 && activeDay === "All" && cluster === "All")
    extent.push(...s.reps.map((r) => r.home).filter(Boolean));
  if (!extent.length) extent = zoom >= 0 ? [F.bases[zoom]] : F.bases;
  let mid = (k) =>
      (Math.max(...extent.map((z) => z[k])) +
        Math.min(...extent.map((z) => z[k]))) /
      2,
    cx = mid("x"),
    cy = mid("y"),
    cos = Math.cos((cy * Math.PI) / 180),
    scale = Math.min(
      (w - 65) /
        Math.max(0.08, ...extent.map((z) => 2 * cos * Math.abs(z.x - cx))),
      (h - 84) / Math.max(0.08, ...extent.map((z) => 2 * Math.abs(z.y - cy))),
    ),
    P = (r) => [w / 2 + (r.x - cx) * scale * cos, h / 2 - (r.y - cy) * scale];
  for (let ring of coast) {
    g.beginPath();
    for (let [x, y] of ring) g.lineTo(...P({ x, y }));
    g.closePath();
    g.fillStyle = "#284654";
    g.fill();
    g.strokeStyle = "#65848b";
    g.stroke();
  }
  let step =
    [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20].find(
      (x) => x * scale > 48,
    ) || 20;
  for (
    let i = Math.floor((cx - w / (2 * scale * cos)) / step);
    i * step < cx + w / (2 * scale * cos);
    i++
  ) {
    let x = P({ x: i * step, y: cy })[0];
    line([x, 0], [x, h], "#ffffff11");
  }
  for (
    let i = Math.floor((cy - h / (2 * scale)) / step);
    i * step < cy + h / (2 * scale);
    i++
  ) {
    let y = P({ x: cx, y: i * step })[1];
    line([0, y], [w, y], "#ffffff11");
  }
  for (let z of tours)
    for (let i = 1; i < z.path.length; i++)
      line(P(z.path[i - 1]), P(z.path[i]), colors[z.j] + "aa", 1.8);
  const bands = [
    ["Under $1k", "#9dafb7"],
    ["$1–3k", "#65d4c2"],
    ["$3k+", "#ffbf75"],
  ];
  function color(r) {
    if (paint === "Cluster") return r.k < 0 ? "#98a5ac" : colors[r.k % 8];
    if (paint === "Relationship") return colors[+!r.customer];
    if (paint === "Opportunity")
      return bands[r.value >= 3000 ? 2 : r.value >= 1000 ? 1 : 0][1];
    return s.owners[r.id] ? colors[s.owners[r.id].rep] : "#82969f";
  }
  $("legend").innerHTML = legend(
    paint === "Assignments"
      ? [
          ...s.reps
            .filter((r) => r.home)
            .map((r) => [repName(r.j), colors[r.j]]),
          ["Unserved", "#82969f"],
        ]
      : paint === "Relationship"
        ? status.map((z, i) => [z, colors[i]])
        : paint === "Opportunity"
          ? bands
          : uniq(a.map((r) => r.k)).map((k) => [
              clusterName(k),
              k < 0 ? "#98a5ac" : colors[k % 8],
            ]),
  );
  hits = a.map((r) => ({ r, pt: P(r) }));
  for (let { r, pt } of hits) dot(pt, scale > 45 ? 4.5 : 3, color(r));
  const placed = [];
  for (let i of uniq(
    a.map((r) => r.i).concat(s.reps.filter((r) => r.home).map((r) => r.home.i)),
  )) {
    let [x, y] = P(F.bases[i]);
    if (s.reps.some((r) => r.home?.i === i)) {
      g.fillStyle = "#fff";
      g.fillRect(x - 5, y - 5, 10, 10);
      g.fillStyle = "#172b38";
      g.fillRect(x - 3, y - 3, 6, 6);
    }
    if (x < 0 || x > w || y < 0 || y > h) continue;
    g.save();
    g.font = "12px Inter, sans-serif";
    const name = baseName(i),
      half = g.measureText(name).width / 2 + 4;
    const shift = w <= 520 && scale <= 25 ? (x < w/2 ? 1 : -1)*(half+18) : 0;
    const tx = Math.max(half, Math.min(w - half, x+shift));
    for (const offset of [-18, 23, -37, 42, -56, 61, -75, 80, -94, 99]) {
      const ty = y + offset;
      if (
        ty < 15 ||
        ty > h - 34 ||
        placed.some(
          ([px, py, r]) =>
            Math.abs(tx - px) < half + r && Math.abs(ty - py) < 17,
        )
      )
        continue;
      placed.push([tx, ty, half]);
      line([x, y], [tx-Math.sign(shift)*half, ty - 3], "#b3cccc", 0.7);
      g.strokeStyle = "#142b38";
      g.lineWidth = 4;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.strokeText(name, tx, ty);
      g.fillStyle = "#fff";
      g.fillText(name, tx, ty);
      break;
    }
    g.restore();
  }
  let pt = hits.find((z) => z.r.id === focus)?.pt;
  if (pt) {
    g.beginPath();
    g.arc(...pt, 10, 0, 7);
    g.lineWidth = 2;
    g.strokeStyle = "#fff";
    g.stroke();
  }
  let km =
    [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000]
      .filter((x) => (x * scale) / 111 < w * 0.22)
      .at(-1) || 1;
  line([15, h - 15], [15 + (km * scale) / 111, h - 15], "white", 2);
  label([15, h - 24], "≈ " + km + " km", "white", "left");
  if (activeDay !== "All" && tours.length === 1)
    tours[0].path.slice(1, -1).forEach((r, i) => {
      let [x, y] = P(r);
      label([x + 8, y - 6], i + 1);
    });
  c.onclick = (e) => {
    let best = hits
      .map((z) => ({
        ...z,
        d: Math.hypot(e.offsetX - z.pt[0], e.offsetY - z.pt[1]),
      }))
      .sort((a, b) => a.d - b.d)[0];
    if (best && best.d < 17) {
      focus = best.r.id;
      render();
    }
  };
}
function clearView() {
  zoom = -1;
  filter = cluster = activeDay = "All";
  focus = "";
}
function remember() {
  history.push(copy(db));
  if (history.length > 40) history.shift();
}
function save(name) {
  db.saves.push({
    mode: db.mode,
    p: copy(p),
    name,
    n: s.a.length,
    visits: s.visited.length,
    score: s.score,
    spent: s.spent,
    net: s.net,
  });
}
function csv() {
  let lines = [
    [
      "Synthetic account",
      "Base",
      "Representative",
      "Day",
      "Stop",
      "Market",
      "Status",
      "Segment",
      "Probability",
      "Margin",
      "Expected USD",
      "Inbound km",
      "Visit minutes",
    ],
  ];
  for (let rep of s.reps)
    for (let d of rep.days)
      if (d.stops.length) {
        d.stops.forEach((r, i) =>
          lines.push([
            r.id,
            rep.home.name,
            repName(rep.j),
            d.i + 1,
            i + 1,
            baseName(r.i),
            r.status,
            clusterName(r.k),
            r.prob,
            r.margin,
            r.value,
            F.dist(d.stops[i - 1] || rep.home, r).toFixed(2),
            r.minutes,
          ]),
        );
        lines.push([
          "Return",
          rep.home.name,
          repName(rep.j),
          d.i + 1,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          F.dist(d.stops.at(-1), rep.home).toFixed(2),
          0,
        ]);
      }
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([lines.map((z) => z.join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  a.download = "synthetic-field-routes.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
document.addEventListener("change", (e) => {
  if (e.target.id.startsWith("batch")) return;
  let el = e.target,
    k = el.id,
    x = el.value;
  if (!el.checkValidity()) {
    el.reportValidity();
    return;
  }
  message = "";
  if (k === "account") focus = x;
  else if (k === "zoom") {
    zoom = +x;
    activeDay = "All";
  } else if (k === "paint") paint = x;
  else if (k === "filter") filter = x;
  else if (k === "cluster") cluster = x;
  else if (k === "activeDay") {
    activeDay = x;
    zoom = -1;
    filter = cluster = "All";
  } else {
    remember();
    if (k.startsWith("base")) p.bases[+k.slice(4)] = +x;
    else if (k.startsWith("cap")) p.caps[+k.slice(3)] = +x;
    else if (k === "rule") {
      if (x === "auto") delete p.policy[focus];
      else p.policy[focus] = x;
    } else if (Object.hasOwn(p, k))
      p[k] = ["country", "type", "goal"].includes(k) ? x : +x;
    if (k === "country") p.market = -1;
    if (["country", "market", "type", "eps", "min"].includes(k)) clearView();
  }
  render();
  $(k)?.focus({ preventScroll: true });
});
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-c]");
  if (!b) return;
  let [a, k] = b.dataset.c.split("/");
  message = "";
  let scrollTo = "";
  if (a === "csv") return csv();
  if (a === "plan" || a === "game") {
    db.mode = a;
    tab = "Deployment";
    clearView();
  }
  if (a === "tab") tab = k;
  if (["zoom", "tour", "segment", "account", "all"].includes(a)) {
    clearView();
    tab = "Deployment";
    scrollTo = "fieldmap";
  }
  if (a === "zoom") zoom = +k;
  if (a === "tour") activeDay = k;
  if (a === "segment") cluster = k;
  if (a === "account") {
    focus = k;
    zoom = F.universe.find((r) => r.id === k).i;
  }
  if (a === "undo") {
    if (history.length) {
      db = history.pop();
      clearView();
    } else message = "No earlier changes in this session.";
  }
  if (a === "assign") {
    let [key, value] = v("batchGroup").split(":"),
      rule = v("batchRule"),
      group = s.a.filter((x) => x[key] === +value);
    remember();
    for (let x of group) {
      if (rule === "auto") delete p.policy[x.id];
      else p.policy[x.id] = rule;
    }
    message =
      group.length +
      " account instructions updated. Routes and expected outcomes recalculated.";
    scrollTo = "notice";
  }
  if (a === "clear") {
    remember();
    p.policy = {};
  }
  if (a === "reset") {
    remember();
    db[db.mode] = F.defaults();
    clearView();
  }
  if (a === "locate") {
    try {
      let r = F.locate(p, game);
      remember();
      p.bases = r.best.p.bases;
      message = `Evaluated ${r.tested} hub combinations and routed ${r.routed} plans including your original. Score ${s.score.toFixed(2)} → ${r.best.score.toFixed(2)}. Undo restores your bases.`;
      clearView();
      scrollTo = "notice";
    } catch (err) {
      message = err.message;
      scrollTo = "notice";
    }
  }
  if (a === "save" || a === "submit") {
    let label = prompt(
      "Strategy name",
      (game ? "Campaign " : "Plan ") + (db.saves.length + 1),
    );
    if (label === null) return;
    remember();
    save(label.trim().slice(0, 60) || "Untitled");
    tab = "Strategies";
    message = game
      ? `Campaign recorded at ${s.score.toFixed(2)} points. ${s.score > benchmark.score ? "You beat the opening allocation." : "Try another allocation to beat the opening score."}`
      : "Plan saved.";
    scrollTo = "notice";
  }
  if (a === "restore") {
    remember();
    db[db.mode] = copy(db.saves[+k].p);
    tab = "Deployment";
    clearView();
    scrollTo = "modes";
  }
  if (a === "remove") {
    remember();
    db.saves.splice(+k, 1);
  }
  render();
  if (scrollTo) $(scrollTo)?.scrollIntoView({ block: "center" });
});
window.addEventListener("resize", drawMap);
if (location.hash === "#challenge") db.mode = "game";
render();
