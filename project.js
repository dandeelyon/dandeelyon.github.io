// Extend one public record at a time. Omitted fields stay absent.
// Add problem, role, method, implementation, outcome, technologies,
// evidence (label/URL pairs) and related (two-digit IDs) after review.
const thesisThanks = [
  "2016 thesis · committee and acknowledgments, pp. ii–iii",
  "https://hdl.handle.net/2376/101297",
];
const drake = [
  "James A. Drake · biographical profile",
  "https://en.wikipedia.org/wiki/James_A._Drake_(ecologist)",
];
const detail = {
  "04": {
    problem:
      "A community has a history. Drake’s work showed how changing the order of arrival could change which species persisted. Our yeast research brought my interest in community assembly together with analytical chemistry.",
    method:
      "Gas chromatography–mass spectrometry supplied chemical measurements. Principal components summarized the main directions of variation across samples.",
    outcome:
      "Our 2012 conference abstract documents the collaboration. I returned to principal components years later when comparing sensory treatments in Smoke Sensory.",
    evidence: [
      [
        "University of Tennessee · Drake’s work on emergence and community assembly",
        "https://eeb.utk.edu/founding-eeb-department-member-jim-drake-retires/",
      ],
      drake,
      thesisThanks,
    ],
    related: ["07", "08", "24"],
  },
  "05": {
    problem:
      "A polynomial model can have more coefficients than the experiment can distinguish. Which combinations does the design actually support?",
    method:
      "I used singular value decomposition to examine the geometry of least squares. Projection gives the fitted response. The singular values show which directions carry independent information and which are weakly determined.",
    implementation:
      "In my thesis I explored model behavior by changing MATLAB parameters manually. With only two fructose levels, the squared fructose column is already a linear combination of the intercept and linear term. The workbench lets you inspect that dependence.",
    outcome:
      "Kevin served on my thesis committee. I singled out his team in my acknowledgments because their encouragement and our time programming together mattered to me. The modern workbench continues the mathematical questions I was exploring then.",
    evidence: [
      thesisThanks,
      ["Explore the singular spectrum", "workbench.html"],
      ["Research influences", "index.html#influences"],
    ],
    related: ["07", "09", "12"],
  },
  "07": {
    method:
      "A weighted sum and a threshold define a hyperplane in the input space. Combining units with nonlinear activations allows a network to represent more complicated boundaries. That geometric perspective connects my early interest in neural networks to later work on projection and kernels.",
    outcome:
      "In my 2016 acknowledgments I thanked Drake for our conversations about hyperplanes. My graduate thesis went on to investigate polynomial regression and support vector regression.",
    evidence: [thesisThanks, drake],
    related: ["04", "05", "09"],
  },
  "09": {
    evidence: [["The people behind the research", "index.html#influences"]],
    related: ["05", "07", "12", "24"],
  },
  31: {
    problem:
      "Production, orders and financial commitments lived in separate systems.",
    role: "As general manager of operations I managed operations staff, including the temporary workforce, and oversaw a $2 million operating budget and $10 million in inventory.",
    implementation:
      "I led the Vintrace migration, supported Commerce7 adoption and presented Power BI prototypes to ownership.",
    outcome:
      "I digitized 15 press programs. Sourcing and production changes contributed to reported annual portfolio cost reductions of 3–5%.",
  },
  45: {
    problem:
      "An executive reviewing sales could not see the corresponding cellar commitments in the same view.",
    role: "I led product design and built the commercial model for my MBA capstone.",
    implementation:
      "I prototyped in Figma and Power BI and wrote application code with AI assistance. A collaborator helped with development and AWS setup.",
    outcome:
      "The prototype and five-year business plan informed a separate, fictional decision laboratory. The plan’s projections are scenarios.",
  },
  49: {
    problem:
      "The tanks indicated the intended scale of production. Which equipment should the university prioritize, and how would it fit into the existing building?",
    role: "I advise Dean Volenberg, interim director of the Grape and Wine Institute, on equipment priorities. I reviewed and modified the existing architectural plans to reflect the winery’s operating needs.",
    implementation:
      "I obtain quotes, negotiate with vendors and recommend purchases for university approval. I also recommend safety improvements and equipment upgrades.",
    outcome:
      "Funding and the capital budget were approved before I joined the project. The chiller and much of the other equipment still await commissioning.",
  },
  25: {
    problem:
      "A winemaker raised a harvest concern that required a practical equipment response.",
    role: "I sourced components and collaborated with machinist Paul Critchet on design and fabrication.",
    implementation:
      "We built a prototype and I developed calculations for initial field guidance.",
    outcome: "The project reached six commercial winery trials.",
  },
};
(() => {
  const id = new URLSearchParams(location.search).get("id"),
    p = projects.find((x) => x.id === id);
  if (!p) return;
  const r = guide.records[id],
    d = detail[id] || {},
    lab = labs[id],
    c = catalog[id];
  const peers =
    d.related ||
    related[id] ||
    projects
      .filter((q) => q.id !== id && guide.records[q.id].chapter === r.chapter)
      .slice(0, 3)
      .map((q) => q.id);
  const refs = [
    ...p.links.map((u, i) => ["Original source " + (i + 1), u]),
    ...(extra[id] || []),
    ...(d.evidence || []),
  ];
  if (id === "09" || id === "26")
    refs.push([
      "Study figures in Selected Works",
      "portfolio.pdf#page=" + (id === "09" ? 9 : 14),
    ]);
  const section = (name, body) =>
    body
      ? "<article><h2>" + name + "</h2><div>" + body + "</div></article>"
      : "";
  const links = (a) =>
    a.map(([n, u]) => '<p><a href="' + u + '">' + n + " →</a></p>").join("");
  document.title = p.title + " · Daniel Archer Dycus";
  document.querySelector("main").innerHTML =
    '<a href="index.html#p' +
    id +
    '">← Return to record ' +
    id +
    "</a><p><small>" +
    guide.chapters[r.chapter] +
    " / Master p. " +
    r.page +
    "</small></p><h1>" +
    p.title +
    "</h1><p>" +
    p.copy +
    "</p>" +
    (lab
      ? '<a class="action" href="' +
        lab +
        '.html">Explore the related laboratory →</a><img src="' +
        lab +
        '-view.jpg" alt="Related modern laboratory interface">'
      : "") +
    section("Problem", d.problem) +
    section("My responsibilities", d.role) +
    section("Methodology", d.method || c.method) +
    section("Implementation", d.implementation || methods[id]) +
    section("Outcomes", d.outcome) +
    section("Technologies and tools", (d.technologies || c.tech).join(" · ")) +
    section(
      "Evidence",
      links(refs) ||
        "Personal project account. Master portfolio, page " + r.page + ".",
    ) +
    section(
      "Related projects",
      links(
        peers.map((i) => [
          projects.find((x) => x.id === i).title,
          "project.html?id=" + i,
        ]),
      ),
    );
})();
