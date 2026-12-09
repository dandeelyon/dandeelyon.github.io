(() => {
  const id = document.body.dataset.lab;
  const labs = {
    decision: [
      "Synthetic Cellars",
      ["45", "46"],
      "Run an 18-month winery plan. Protect cash while meeting demand.",
      "The MBA project connected sales and cellar data. Every transaction here is fictional. The monthly engine carries harvest yield through production delays, stock, shipments and collections. Expenses, investment and financing flow into the statements.",
      "Each browser scenario reruns the same ledger. Closing cash equals opening cash plus operating, investing and financing flows. Seeded trials apply mean-one lognormal shocks to annual yield and costs. The monthly demand shock has a latent lag correlation of 0.65. Tests reconcile inventory, cash and the balance sheet. Monte Carlo frequencies depend on assumed shocks. The score weights express management priorities.",
    ],
    workbench: [
      "Machine Learning Workbench",
      ["09"],
      "Does a nonlinear kernel improve prediction?",
      "My 2016 MATLAB scripts let me vary parameters by hand. The thesis explorer reconstructs selected training summaries. Here the singular spectrum shows weakly identified directions. Ridge shrinks coefficients. Radial support vector regression controls curvature through kernel width and penalizes errors beyond ε.",
      "Browser training uses the original formulation means. Inner folds tune each model inside each outer training set. Outer errors measure transfer to unseen formulations. Python reference checks cover all 20 responses. The surface refits all points. Two fructose levels and a single panel limit inference.",
    ],
    smoke: [
      "Smoke Sensory",
      ["24"],
      "Can the panel distinguish a treatment from its control?",
      "The original tasting compared missing-data methods. This reanalysis uses fixed standardized complete-case PCA axes. Only reviewed rounded summaries are loaded. Browser controls project covariance with a Cholesky factor. Spread describes variation among ratings. Hotelling regions describe uncertainty in a mean.",
      "For a contrast, differences are formed within assessor before estimating covariance. The zero check solves Lz = Δ for the selected confidence factor L. Zero lies inside when ‖z‖² ≤ 1. Checks cover 1,320 contour configurations. These pointwise comparisons condition on axes and complete cases. Repeated searches, rounding and missing ratings limit inference.",
    ],
    campaign: [
      "Territory Intelligence Lab",
      ["22", "23"],
      "Allocate four representatives under a fixed weekly budget.",
      "The historical ArcGIS study informed sales coverage. Here fictional accounts sit on Natural Earth geography. Browser calculations use great-circle distances. DBSCAN groups dense neighborhoods, including each point in its own neighbor count. Noise can still have commercial value.",
      "Base search and local route improvements trade coverage against opportunity within time and cost limits. Cluster assignments were checked against scikit-learn and plans tested under varied constraints. Distance estimates omit road networks and border delays. Search may miss better plans.",
    ],
  };
  const keys = Object.keys(labs),
    [, ids, goal, method, limit] = labs[id],
    el = (x) => document.getElementById(x);
  const extra = [...document.querySelectorAll("header a")].filter(
    (a) =>
      /^(enterprise|predict|territory)\.html|^https:/.test(
        a.getAttribute("href"),
      ) && id !== "smoke",
  );
  document.querySelector("header").innerHTML =
    '<div class="labbar" role="navigation" aria-label="Laboratories"><a href="index.html#lab">← Daniel Archer Dycus</a>' +
    keys
      .map(
        (k) =>
          `<a href="${k}.html" ${k === id ? 'aria-current="page"' : ""}>${labs[k][0]}</a>`,
      )
      .join("") +
    "</div>";
  document
    .querySelector("main")
    .insertAdjacentHTML(
      "afterbegin",
      `<aside class="labref"><div class="lablinks">${ids.map((i) => `<a href="index.html#p${i}">Project ${i}</a>`).join("")}<a href="portfolio.pdf#page=${3 + keys.indexOf(id)}">Selected Works</a>${extra.map((a) => a.outerHTML).join("")}</div><details><summary>Methods, data and validation</summary><div class="methodgrid"><p>${method}</p><p>${limit}</p></div></details></aside>`,
    );
  if (id === "decision" && el("caseTools")) {
    const ref = document.querySelector(".labref");
    const panel = document.createElement("details");
    panel.innerHTML = "<summary>OenoBI project and methods</summary>";
    const links = ref.querySelectorAll(".lablinks a");
    ["MBA capstone", "Application development"].forEach((label, i) => {
      links[i].textContent = label;
      links[i].href = "project.html?id=" + ids[i];
    });
    panel.append(ref);
    el("caseTools").prepend(panel);
  }
  if (!["workbench", "smoke"].includes(id)) return;
  const ml = id === "workbench";
  document
    .querySelector("h1")
    .insertAdjacentHTML(
      "afterend",
      `<div class="labmodes"><button aria-pressed="true">Open Laboratory</button> <button aria-pressed="false">Guided Challenge</button></div><section class="guided" hidden><h3>${goal}</h3><p>${ml ? "Choose a response and tuning ranges below. Compare both families on identical outer folds. Seek lower error than the training mean. Change the seed and check whether the advantage persists. Repeated tuning on these results makes them exploratory." : "Choose a matched comparison. Predict whether zero falls inside its region. Change confidence and axes below. Compare the plane with the volume and explain why their conclusions can differ."}</p><div id="exercise"></div><div aria-live="polite" id="finding"></div></section>`,
    );
  document.querySelectorAll(".labmodes button").forEach(
    (b, i, list) =>
      (b.onclick = () => {
        list.forEach((x) => x.setAttribute("aria-pressed", x === b));
        document.querySelector(".guided").hidden = !i;
      }),
  );
  if (ml) {
    let rows = [];
    el("exercise").innerHTML =
      '<button id="compareFits">Train both families</button> <button id="clearFits">Clear comparisons</button>';
    el("clearFits").onclick = () => {
      rows = [];
      el("finding").textContent = "";
    };
    el("compareFits").onclick = () => {
      try {
        if (!el("setup").reportValidity()) return;
        let a = values("alpha").map((alpha) => ({ model: "Ridge", alpha })),
          b = [];
        for (let C of values("cost"))
          for (let gamma of values("gamma"))
            for (let epsilon of values("epsilon", true))
              b.push({ model: "SVR", C, gamma, epsilon });
        if (a.length + b.length > 40) throw Error("Use at most 40 candidates.");
        let i = N("target"),
          seed = N("seed"),
          k = N("folds"),
          [r, s] = [a, b].map((grid) =>
            ML.train(
              X,
              D.observed.map((t) => t[i]),
              grid,
              k,
              seed,
            ),
          );
        rows.unshift([
          D.names[i],
          seed,
          k,
          f(r.baseline.rmse),
          f(r.score.rmse),
          f(s.score.rmse),
          ["alpha", "cost", "gamma", "epsilon"].map(v).join(" / "),
        ]);
        el("finding").innerHTML =
          "<p>Outer RMSE in rating units · lower is better. The plots below follow the separate training form.</p>" +
          table(
            [
              "Response",
              "Seed",
              "Folds",
              "Mean",
              "Ridge",
              "SVR",
              "α / C / γ / ε",
            ],
            rows,
          );
      } catch (e) {
        el("finding").textContent = e.message;
      }
    };
  } else {
    const pairs = Object.values(trials).flatMap((t) =>
      t.groups.filter((g) => g.paired),
    );
    function report() {
      el("finding").textContent =
        !paired() || !focus.paired
          ? "Load a matched contrast to evaluate zero."
          : wines[focus.w] +
            " · " +
            pretty(focus.t) +
            " · " +
            focus.matched +
            " matched · " +
            [90, 95, 99][N("level")] +
            "% · " +
            [2, 3]
              .map((d) => {
                let o = shapes(d).out[0];
                if (!o) return "Unavailable";
                let z = [];
                o.center.forEach((x, i) =>
                  z.push(
                    (x - z.reduce((s, t, j) => s + t * o.L[i][j], 0)) /
                      o.L[i][i],
                  ),
                );
                let q = z.reduce((s, t) => s + t * t, 0);
                return (
                  d +
                  "D " +
                  axes
                    .slice(0, d)
                    .map((i) => "PC" + (i + 1))
                    .join("/") +
                  " · zero " +
                  (q <= 1 ? "inside" : "outside") +
                  " (‖z‖² = " +
                  q.toFixed(3) +
                  ")"
                );
              })
              .join("   /   ");
    }
    pairs.forEach((g) => {
      let b = document.createElement("button");
      b.textContent = wines[g.w] + " · " + pretty(g.t);
      b.onclick = () => {
        el("wine").value = g.w;
        update("wine");
        el("treatment").value = g.t;
        el("region").value = "Paired difference";
        update("treatment");
        report();
      };
      el("exercise").append(b);
    });
    document.addEventListener("projectionchange", report);
    report();
  }
})();
