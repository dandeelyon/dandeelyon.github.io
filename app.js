"use strict";
const el = (id) => document.getElementById(id),
  money = (n) =>
    n.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }),
  val = (id) => +el(id).value;
const range = (id, label, min, max, step, v, unit = "usd") =>
  "<label>" +
  label +
  ' <output for="' +
  id +
  '"></output><input type="range" id="' +
  id +
  '" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  v +
  '" data-unit="' +
  unit +
  '"></label>';
const select = (id, label, values) =>
  "<label>" +
  label +
  '<select id="' +
  id +
  '">' +
  values.map((v) => "<option>" + v + "</option>").join("") +
  "</select></label>";
const table = (cols, rows) =>
  "<table><thead><tr>" +
  cols.map((x) => '<th scope="col">' + x + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table>";
const svg = (name, content) =>
  '<svg viewBox="0 0 530 256" role="img" aria-label="' +
  name +
  '" style="font:15px Inter;fill:#e2efee">' +
  content +
  "</svg>";
const txt = (x, y, s, a = "start") =>
  '<text x="' + x + '" y="' + y + '" text-anchor="' + a + '">' + s + "</text>";
const line = (x, y, x2, y2, c = "#587079") =>
  '<line x1="' +
  x +
  '" y1="' +
  y +
  '" x2="' +
  x2 +
  '" y2="' +
  y2 +
  '" stroke="' +
  c +
  '"/>';
const bar = (x, y, w, c) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="24" fill="' +
  c +
  '"/>';
function cashSeries(start, sales, margin, cost, cap) {
  return Array.from(
    { length: 13 },
    (_, m) => start + m * ((sales * margin) / 100 - cost) - (m ? cap : 0),
  );
}
function cash() {
  const s = cashSeries(...["start", "sales", "margin", "cost", "cap"].map(val)),
    low = Math.min(0, ...s),
    high = Math.max(1000, ...s),
    x = (i) => 90 + 34 * i,
    y = (v) => 207 - ((v - low) * 178) / (high - low);
  let plot = "";
  for (let i = 0; i <= 4; i++) {
    let v = low + ((high - low) * i) / 4;
    plot += line(90, y(v), 498, y(v)) + txt(83, y(v) + 5, money(v), "end");
  }
  plot +=
    line(90, y(0), 498, y(0), "#e2c18e") +
    '<polyline points="' +
    s.map((v, i) => x(i) + "," + y(v)).join(" ") +
    '" fill="none" stroke="#8fd4ce" stroke-width="3"/>';
  s.forEach((v, i) => {
    plot +=
      '<circle cx="' +
      x(i) +
      '" cy="' +
      y(v) +
      '" r="4" fill="#8fd4ce"><title>Month ' +
      i +
      " · " +
      money(v) +
      "</title></circle>";
    if (i % 3 === 0) plot += txt(x(i), 234, "M" + i, "middle");
  });
  let breach = s.findIndex((v) => v < 0);
  return (
    "<strong>" +
    money(s[12]) +
    " at year end</strong><p>Lowest balance " +
    money(Math.min(...s)) +
    ". " +
    (breach < 0
      ? "Cash stays at or above zero."
      : "First negative balance in month " + breach + ".") +
    "</p>" +
    svg("Month-end cash in US dollars. Values follow in the table.", plot) +
    "<details><summary>Monthly balances and assumptions</summary>" +
    table(
      ["Month", "Ending cash"],
      s.map((v, i) => [i || "Opening", money(v)]),
    ) +
    "<p>Cash changes by sales times gross margin less operating costs. The purchase is paid in month one. All sales settle immediately. Taxes, financing and payment delays are excluded.</p></details>"
  );
}
function allocation() {
  let q = val("q"),
    r = val("r"),
    a = q * val("a"),
    b = r * val("b"),
    total = val("total"),
    fraction = a + b ? a / (a + b) : q / (q + r),
    cents = Math.round(total * 100 * fraction),
    dollars = cents / 100;
  return (
    "<strong>" +
    money(total) +
    " across two products</strong><p>" +
    (a + b
      ? "Weights use quantity multiplied by catalog price."
      : "Both catalog values are zero, so the rule falls back to quantities.") +
    "</p>" +
    svg(
      "Share of order revenue by product",
      txt(15, 64, "A") +
        bar(46, 46, 450 * fraction, "#8fd4ce") +
        txt(15, 130, "B") +
        bar(46, 112, 450 * (1 - fraction), "#cfb78f") +
        txt(46, 197, "0%") +
        txt(496, 197, "100%", "end"),
    ) +
    table(
      ["Product", "Weight", "Allocated"],
      [
        ["A", (fraction * 100).toFixed(1) + "%", "$" + dollars.toFixed(2)],
        [
          "B",
          ((1 - fraction) * 100).toFixed(1) + "%",
          "$" + (total - dollars).toFixed(2),
        ],
      ],
    ) +
    "<p>This reconstruction assigns the rounding remainder to B. If the order contains excluded goods or charges, the eligible products can absorb too much revenue.</p>"
  );
}
function median(a) {
  let s = [...a].sort((a, b) => a - b),
    m = Math.floor(s.length / 2);
  return (s[m] + s[s.length - 1 - m]) / 2;
}
function muscat() {
  let data = samples.filter(
    (r) =>
      (el("cult").value === "All" || r[0] === el("cult").value) &&
      (el("condition").value === "Both" || r[1] === el("condition").value),
  );
  if (!data.length) return "<p>No published rows match these filters.</p>";
  let plot = "",
    rows = [];
  ["Control", "A · powder", "B · liquid"].forEach((label, j) => {
    let vals = data.map((r) => r[2 + j]),
      m = median(vals),
      y = 48 + j * 70,
      x = (v) => 128 + 380 * v,
      levels = {};
    plot += txt(5, y + 5, label) + line(128, y, 508, y);
    for (let v of vals) {
      let k = Math.round(v * 45),
        n = levels[k] || 0;
      levels[k] = n + 1;
      let offset = Math.ceil(n / 2) * (n % 2 ? 1 : -1) * 5;
      plot +=
        '<circle cx="' +
        x(v) +
        '" cy="' +
        (y + offset) +
        '" r="2.9" fill="#8fd4ce"><title>' +
        label +
        " · " +
        v +
        "</title></circle>";
    }
    plot +=
      '<rect x="' +
      (x(m) - 1.7) +
      '" y="' +
      (y - 20) +
      '" width="3.4" height="40" fill="#ebc18b"/>';
    rows.push([
      label,
      Math.min(...vals).toFixed(2),
      m.toFixed(3),
      Math.max(...vals).toFixed(2),
    ]);
  });
  for (let i = 0; i <= 4; i++) plot += txt(128 + 95 * i, 239, i / 4, "middle");
  return (
    "<strong>" +
    data.length +
    " published rows</strong><p>Each dot is a clarification index. Gold marks the median. Vertical offsets separate observations.</p>" +
    svg("Clarification index by formulation from zero to one", plot) +
    table(["Series", "Min", "Median", "Max"], rows) +
    '<p>The index measures fractional turbidity change. These descriptive summaries include repeated juice sources. Small groups are especially sensitive to individual observations.</p><p>Redrawn from Table 1, Ridge, Sommer &amp; Dycus (2021), <a href="https://doi.org/10.3390/fermentation7030198">Fermentation 7, 198</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>'
  );
}
function weights() {
  let w = val("weight") / 100,
    a = 5 + 4 * w,
    b = 8 - w;
  return (
    "<strong>" +
    (Math.abs(a - b) < 1e-8
      ? "The options tie"
      : a > b
        ? "Option A leads"
        : "Option B leads") +
    "</strong><p>Quality receives " +
    val("weight") +
    "% of the weight. Cost fit receives the remaining " +
    (100 - val("weight")) +
    "%.</p>" +
    svg(
      "Weighted scores out of ten",
      txt(12, 59, "A") +
        bar(40, 41, a * 43, "#8fd4ce") +
        txt(520, 59, a.toFixed(2), "end") +
        txt(12, 128, "B") +
        bar(40, 110, b * 43, "#cfb78f") +
        txt(520, 128, b.toFixed(2), "end") +
        txt(40, 193, "0") +
        txt(470, 193, "10", "end"),
    ) +
    table(
      ["Option", "Quality", "Cost fit", "Weighted score"],
      [
        ["A", 9, 5, a.toFixed(2)],
        ["B", 7, 8, b.toFixed(2)],
      ],
    ) +
    "<p>At 60% quality weight, both score 7.40. The decision changes because A gains two quality points and gives up three points of cost fit.</p>"
  );
}
const demos = {
  cash: [
    "Can the winery afford the purchase?",
    "Synthetic 12-month cash model · All amounts in USD. Move gross margin from 46% to 36% to compare the two portfolio scenarios.",
    range("start", "Opening cash", 0, 250000, 5000, 90000) +
      range("sales", "Monthly sales", 0, 150000, 1000, 70000) +
      range("margin", "Gross margin", 0, 100, 1, 46, "%") +
      range("cost", "Monthly operating costs", 0, 80000, 1000, 28000) +
      range("cap", "Month-one purchase", 0, 180000, 5000, 45000),
    cash,
  ],
  allocation: [
    "How should an order be split?",
    "Synthetic reconstruction of the OenoBI rule. Set both catalog prices to zero to see the fallback.",
    range("total", "Order revenue", 10, 2000, 10, 240) +
      range("q", "Units of A", 1, 20, 1, 2, "") +
      range("a", "Catalog price A", 0, 150, 1, 60) +
      range("r", "Units of B", 1, 20, 1, 1, "") +
      range("b", "Catalog price B", 0, 150, 1, 40),
    allocation,
  ],
  muscat: [
    "How much do responses vary?",
    "Published observations · Filter the original table by cultivar and processing history.",
    select("cult", "Cultivar", [
      "All",
      "Alexandria",
      "Canelli",
      "Orange",
      "Golden",
    ]) +
      select("condition", "Processing", [
        "Both",
        "pasteurized",
        "unpasteurized",
      ]),
    muscat,
  ],
  weights: [
    "When does the choice change?",
    "Synthetic comparison of two options. Both criteria run from zero to ten, with higher scores preferred.",
    range("weight", "Quality weight", 0, 100, 1, 50, "%"),
    weights,
  ],
};
function show(k) {
  const [title, desc, controls, draw] = demos[k];
  document
    .querySelectorAll(".switch a")
    .forEach((a) =>
      a.hash === "#" + k
        ? a.setAttribute("aria-current", "true")
        : a.removeAttribute("aria-current"),
    );
  el("exhibit").innerHTML =
    "<h3>" +
    title +
    "</h3><p>" +
    desc +
    '</p><div class="model"><div id="controls">' +
    controls +
    '<button type="button" id="reset">Reset example</button></div><div id="result" aria-live="polite"></div></div>';
  function update() {
    document.querySelectorAll("output").forEach((o) => {
      let i = el(o.getAttribute("for"));
      o.value =
        i.dataset.unit === "usd" ? money(+i.value) : i.value + i.dataset.unit;
    });
    el("result").innerHTML = draw();
  }
  el("controls").oninput = update;
  el("controls").onchange = update;
  el("reset").onclick = () => {
    show(k);
    el("reset").focus();
  };
  update();
}
const fields = ["query", "group", "chapter", "capability", "tech", "proof"],
  record = (id) => guide.records[id],
  title = (id) => projects.find((p) => p.id === id).title;
const methods = {
  "09": "I expanded ethanol, tannin and fructose into polynomial designs with 4, 10 and 20 columns including the intercept. The thesis compared least-squares fits with radial-kernel SVR across 72 observations per assessor. The appendix uses different scoring expressions. A reproducible comparison would hold out formulations, tune within each training split and compare errors in sensory units.",
  22: "The proof of concept used a 100 km search around starting accounts. DBSCAN used five samples and a 65 km neighborhood converted to radians for haversine distance. Connected neighborhoods can span more than a day’s travel. The later winery StoryMap used different data and supported staffing decisions.",
  45: "The MBA business case separated subscriptions, implementation and device revenue. Its five-year statement and downside analysis used different expense baselines. The companion cash model isolates margin and investment exposure with synthetic winery figures.",
  46: "The synchronization service matches batches by code. The order allocation uses positive quantities and catalog weights, with a quantity fallback when eligible catalog value is zero. The entire positive total can be assigned to selected lines, including amounts associated with excluded items. The historical AWS instance was retired.",
  40: "Python collected temperature and relative humidity from wireless monitors. A remote dashboard showed the history, while text alerts prompted inspection. A single excursion can fall between manual readings. Sensor position, calibration and transmission gaps matter when interpreting the record.",
  25: "A winemaker raised a harvest concern. I sourced components and co-developed the prototype with retired machinist Paul Critchet. I helped document the project and reported trials at six commercial wineries. Rémy Charest covered it in SevenFifty Daily in March 2022. Trial participation documents field exposure. Comparative performance and sales were not established.",
  31: "I linked production, commercial and financial review across brands. Remote laboratory review supported on-site work orders. The management record separates annual portfolio cost changes from a product-specific comparison over a different period. The figures cannot be summed.",
  24: "I joined Pigeonhole responses in Python. In R, I compared complete cases, nearest-neighbor estimates and DINEOF across 1,108 missing ratings. Similar leading principal-component variance shares supported the sensitivity check. The carbon term explained 4.138% of variation, with permutation p = .001. Sensory separation alone cannot establish chemical removal.",
  26: "The published index divides the drop from maximum to minimum turbidity by maximum turbidity. The interactive chart uses rounded values from all 60 rows of Table 1. Repeated juice sources and unequal cultivar representation limit independent group comparisons. I produced the original study figures.",
  49: "I coordinated equipment selection, procurement, contractor work and operational readiness. The design team authored the construction drawings. My decisions connected equipment footprints, service access and circulation to the research program.",
  28: "I collaborated with Bruce Zoecklein at the University of Virginia. The broader network connected academic and industry teams across the United States, France and Australia.",
  50: "The reporting program integrates three instruments and two multi-attribute datasets. MOXBox and sparkling wine pressure are ongoing studies. Their research questions remain separate from reporting platform outcomes.",
};
const extra = {
  "08": [
    [
      "Joint conference abstract",
      "https://www.asev.org/wp-content/uploads/2024/09/2012technicalabstracts_0.pdf#page=60",
    ],
  ],
  12: [
    ["Trained-panel thesis", "https://hdl.handle.net/2376/101297"],
    ["Virtual sensory study", "https://github.com/dandeelyon/SmokeSensory"],
  ],
  "09": [["Thesis code", "https://github.com/dandeelyon/SVM-SVD"]],
  22: [
    [
      "Geospatial analysis code",
      "https://github.com/dandeelyon/N.America-TerrDev",
    ],
  ],
  46: [
    [
      "Batch synchronization",
      "https://github.com/dandeelyon/OenoBI/blob/21a760fe8196092fc1e666aa5cf321de04d97dc2/backend/app/services/sync/vintrace_sync.py",
    ],
    [
      "Dashboard calculations",
      "https://github.com/dandeelyon/OenoBI/blob/21a760fe8196092fc1e666aa5cf321de04d97dc2/backend/app/services/dashboard_service.py",
    ],
  ],
};
const related = {
  "09": ["12", "24"],
  22: ["23", "31"],
  45: ["46", "31"],
  46: ["45", "34"],
  40: ["14", "31"],
  25: ["29", "30"],
  31: ["40", "45", "51"],
  24: ["09", "26"],
  26: ["10", "24"],
  49: ["50", "28"],
};
const options = (a) =>
  '<option value="All">All</option>' +
  a.map(([v, s]) => '<option value="' + v + '">' + s + "</option>").join("");
const labs = {
  "09": "predict",
  22: "territory",
  23: "territory",
  24: "smoke",
  45: "enterprise",
  46: "enterprise",
};
const evidence = (p) =>
  p.links.length || extra[p.id]?.length ? "Linked source" : "Summary only";
el("tech").innerHTML = options(
  [...new Set(Object.values(catalog).flatMap((x) => x.tech))]
    .sort()
    .map((x) => [x, x]),
);
el("chapter").innerHTML = options(
  guide.chapters.slice(1).map((s, i) => [i + 1, s]),
);
el("capability").innerHTML = options(Object.entries(guide.disc));
el("chapters").innerHTML = guide.chapters
  .slice(1)
  .map(
    (s, i) =>
      '<a href="#chapter-' +
      (i + 1) +
      '">0' +
      (i + 1) +
      " &nbsp; " +
      s +
      " →</a>",
  )
  .join("");
el("grid").innerHTML =
  "<thead><tr><th>Flagship case</th>" +
  Object.entries(guide.disc)
    .map(([k, v]) => '<th><a href="#cap-' + k + '">' + v + "</a></th>")
    .join("") +
  "<th>Master p.</th></tr></thead><tbody>" +
  guide.flags
    .map((id) => {
      const r = record(id),
        name = guide.names[r.home];
      return (
        '<tr><th scope="row"><a href="#p' +
        id +
        '">' +
        name +
        "</a></th>" +
        Object.keys(guide.disc)
          .map(
            (k) =>
              "<td>" +
              (r.disciplines.includes(k)
                ? '<a aria-label="' +
                  name +
                  " · " +
                  guide.disc[k] +
                  '" href="#p' +
                  id +
                  '">' +
                  (r.disciplines[0] === k ? "●" : "○") +
                  "</a>"
                : "") +
              "</td>",
          )
          .join("") +
        "<td>" +
        r.page +
        "</td></tr>"
      );
    })
    .join("") +
  "</tbody>";
el("compact").innerHTML = guide.flags
  .map(
    (id) =>
      '<article><a href="#p' +
      id +
      '">' +
      guide.names[record(id).home] +
      " →</a><div>" +
      record(id)
        .disciplines.split(" ")
        .map((k) => '<a href="#cap-' + k + '">' + guide.disc[k] + "</a>")
        .join(" · ") +
      "</div></article>",
  )
  .join("");
function clear() {
  fields.forEach((f) => (el(f).value = f === "query" ? "" : "All"));
}
function list() {
  const q = el("query").value.toLowerCase().trim(),
    match = (f, v) => el(f).value === "All" || v === el(f).value;
  const items = projects
    .filter((p) => {
      let r = record(p.id);
      return (
        match("proof", evidence(p)) &&
        (el("tech").value === "All" ||
          catalog[p.id].tech.includes(el("tech").value)) &&
        match("group", r.tier) &&
        match("chapter", String(r.chapter)) &&
        (el("capability").value === "All" ||
          r.disciplines.includes(el("capability").value)) &&
        q
          .split(/\s+/)
          .every((word) =>
            [
              p.id,
              p.title,
              catalog[p.id].method,
              ...catalog[p.id].tech,
              guide.names[r.home],
              p.id === "40" ? "IoT Internet of Things" : "",
              p.copy,
              methods[p.id],
              guide.chapters[r.chapter],
              ...r.disciplines.split(" ").map((k) => guide.disc[k]),
            ]
              .join(" ")
              .toLowerCase()
              .includes(word),
          )
      );
    })
    .sort((a, b) => record(a.id).page - record(b.id).page);
  chapterNote();
  el("count").textContent =
    items.length +
    " of 52 projects" +
    (!items.length ? " · Try another term or clear the filters." : "");
  el("list").innerHTML = items
    .map((p) => {
      const r = record(p.id),
        peers =
          related[p.id] ||
          guide.flags
            .filter(
              (id) =>
                id !== p.id &&
                record(id).disciplines.includes(r.disciplines[0]),
            )
            .slice(0, 2);
      return (
        '<details id="p' +
        p.id +
        '"><summary><span class="num">' +
        p.id +
        "</span>" +
        p.title +
        "</summary><p><small>" +
        r.tier +
        " · " +
        guide.chapters[r.chapter] +
        " · Master p. " +
        r.page +
        "</small></p>" +
        (labs[p.id]
          ? '<p><a class="action" href="' +
            labs[p.id] +
            '.html">Open related laboratory →</a></p>'
          : "") +
        "<p>" +
        p.copy +
        "</p><p><b>Methods</b> · " +
        catalog[p.id].method +
        "</p>" +
        (catalog[p.id].tech.length
          ? "<p><b>Technology</b> · " + catalog[p.id].tech.join(" · ") + "</p>"
          : "") +
        (evidence(p) === "Summary only"
          ? '<p class="sourceNote">Portfolio account · No public source attached</p>'
          : "") +
        (methods[p.id] ? "<p>" + methods[p.id] + "</p>" : "") +
        ({
          "09": '<p><a href="portfolio.pdf#page=3">Study figures and validation limits (PDF) →</a></p>',
          26: '<p><a href="portfolio.pdf#page=8">Published figures and analysis (PDF) →</a></p>',
        }[p.id] || "") +
        '<div class="links">' +
        r.disciplines
          .split(" ")
          .map((k) => '<a href="#cap-' + k + '">' + guide.disc[k] + "</a>")
          .join("") +
        "</div><p>" +
        (p.demo
          ? '<a href="#' + p.demo + '">Interactive example →</a> &nbsp; '
          : "") +
        p.links
          .map((u) => '<a href="' + u + '">Original source →</a>')
          .join(" ") +
        (extra[p.id] || [])
          .map(([s, u]) => ' &nbsp; <a href="' + u + '">' + s + " →</a>")
          .join("") +
        '</p><p>Related work</p><div class="links">' +
        peers
          .map((id) => '<a href="#p' + id + '">' + title(id) + "</a>")
          .join("") +
        "</div></details>"
      );
    })
    .join("");
}
function route() {
  let k = location.hash.slice(1);
  if (k === "all") {
    clear();
    list();
    el("projects").scrollIntoView();
  } else if (Object.hasOwn(demos, k)) {
    show(k);
    el("lab").scrollIntoView();
  } else if (/^p\d\d$/.test(k)) {
    if (!el(k)) {
      clear();
      list();
    }
    if (el(k)) {
      el(k).open = true;
      el(k).scrollIntoView();
    }
  } else if (/^(chapter|cap)-/.test(k)) {
    clear();
    let [f, v] = k.split("-");
    el(f === "cap" ? "capability" : "chapter").value = v;
    list();
    el("projects").scrollIntoView();
  }
}
const chapterNotes = [
  "",
  "I moved from computer services into food science, winery operations and scientific consulting. My Washington State thesis dates to 2016. At Bella I worked on production systems, then led technical programs at Laffort and operations at Blackbird. I founded Praxis Vinea in 2025. The executive profile on PDF pages 3–6 includes education, credentials and the career timeline.",
  "Compare the limits of a predictive model with the coverage limits of geospatial data. The thesis, winery maps and brand analysis use different units of observation.",
  "Follow a product from an operating question into a data model, then compare prototype, trial and deployment evidence.",
  "Connect management decisions to product cost, remote workflows and preventive quality controls. Test the sensitivity of a product choice in the weighting model.",
  "Compare missing-data methods, multivariate treatment tests and published clarification measurements. The interactive research exhibit exposes individual observations.",
  "Explore facility planning, instrument integration, university collaborations and consulting responsibilities.",
  "The publication record includes the Muscat study, the bioprotection paper and the electronic tongue study. The 2016 thesis, 2021 smoke study, 2025 MBA capstone and 2012 conference abstract are separate works.",
];
const chapterLinks = [
  [],
  [
    ["Credentials", "#credentials"],
    ["Nine-case matrix", "#matrix"],
    ["Interactive models", "#lab"],
  ],
  [
    ["Thesis repository", "https://github.com/dandeelyon/SVM-SVD"],
    ["Territory study", "https://github.com/dandeelyon/N.America-TerrDev"],
  ],
  [
    ["Application source", "https://github.com/dandeelyon/OenoBI"],
    ["Allocation rule", "#allocation"],
    ["Cash scenarios", "#cash"],
  ],
  [
    ["Weighted selection", "#weights"],
    ["Cash scenarios", "#cash"],
  ],
  [
    ["Published data explorer", "#muscat"],
    ["Smoke report and code", "https://github.com/dandeelyon/SmokeSensory"],
  ],
  [
    ["Missouri facility", "https://missouriwine.org/news/dive-deeper-gwi"],
    ["Analytical platform", "#p50"],
  ],
  [
    ["Publications", "#publications"],
    ["Muscat article", "https://doi.org/10.3390/fermentation7030198"],
    [
      "Bioprotection article",
      "https://www.ajevonline.org/content/4/Suppl_2/82",
    ],
    ["Electronic tongue article", "https://doi.org/10.1111/ijfs.13534"],
    ["Graduate thesis", "https://hdl.handle.net/2376/101297"],
    ["All 52 projects", "#all"],
  ],
];
function chapterNote() {
  let n = Number(el("chapter").value);
  el("context").innerHTML = n
    ? "<h3>" +
      guide.chapters[n] +
      "</h3><p>" +
      chapterNotes[n] +
      '</p><div class="links">' +
      chapterLinks[n]
        .map(([s, u]) => '<a href="' + u + '">' + s + " →</a>")
        .join("") +
      "</div>"
    : "";
}
chapterNote();
fields.forEach((f) => (el(f).oninput = list));
el("clear").onclick = () => {
  clear();
  list();
};
list();
show("cash");
window.addEventListener("hashchange", route);
document.addEventListener("click", (e) => {
  let a = e.target.closest("a");
  if (a && a.getAttribute("href")?.startsWith("#") && a.hash === location.hash)
    route();
});
route();
el("export").onclick = () => {
  const visible = Array.from(el("list").querySelectorAll("details"), (node) =>
    projects.find((p) => "p" + p.id === node.id),
  );
  const rows = [
    [
      "Project ID",
      "Project",
      "Chapter",
      "Tier",
      "Capabilities",
      "Contribution and context",
      "Methods",
      "Technology",
      "Case detail",
      "Public evidence",
      "Laboratory",
      "Master page",
    ],
    ...visible.map((p) => {
      const r = record(p.id),
        c = catalog[p.id];
      return [
        "P" + p.id,
        p.title,
        guide.chapters[r.chapter],
        r.tier,
        r.disciplines
          .split(" ")
          .map((k) => guide.disc[k])
          .join(", "),
        p.copy,
        c.method,
        c.tech.join(", "),
        methods[p.id] || "",
        [...p.links, ...(extra[p.id] || []).map((x) => x[1])].join(" "),
        labs[p.id] ? labs[p.id] + ".html" : "",
        r.page,
      ];
    }),
  ];
  const csv = rows
    .map((row) =>
      row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "Daniel-Dycus-projects.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
