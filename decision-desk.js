(() => {
  const C = Challenge,
    storage = "northline.challenge.1",
    blank = () => ({ history: [], draft: null }),
    esc = (s) =>
      String(s).replace(
        /[&<>"']/g,
        (x) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[x],
      );
  const V = VintageWorld,
    randomSeed = () =>
      100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
    offset = (g) => (g?.world ? 24 * (C.cycle(g) - 1) : 0),
    date = (j) => W.date(j + offset(db.game)),
    dateOptions = (a, b, v) =>
      Array.from({ length: b - a }, (_, j) =>
        opt(j + a, date(j + a), j + a === v),
      ).join(""),
    news = (g, m) => C.build(g).news[m],
    worldCopy = (g) =>
      g.world ? { world: 1, root: g.root, carry: g.carry } : {};
  let db = { game: V.fresh(randomSeed()), saves: [] },
    mode = "planner",
    panel = "Inbox",
    source = "planner",
    msg = "",
    persist = true,
    selected = -1;
  let lastStored,
    conflict = false;
  try {
    lastStored = localStorage.getItem(storage);
    db = JSON.parse(lastStored) || db;
    const retired = db.saves.filter((z) => z.game?.world !== 1);
    const former = db.game?.world !== 1 ? db.game : null;
    db.saves = db.saves.filter((z) => z.game?.world === 1);
    if (former) db.game = V.fresh(randomSeed());
    if (former || retired.length) {
      // Retired runs stay on this device and never enter the active strategy list.
      const backup = { former, saves: retired };
      try {
        localStorage.setItem(
          storage + ".retired." + Date.now(),
          JSON.stringify(backup),
        );
      } catch {
        db.retiredBackup = backup;
      }
    }
  } catch {
    persist = false;
  }
  const button = (s, a, on = false) =>
      `<button data-d="${a}" ${on ? 'class="primary"' : ""}>${s}</button>`,
    num = (k, v, min, max, label) =>
      `<label>${label}<input required type="number" name="${k}" min="${min}" max="${max}" step="1" value="${v}"></label>`,
    names = {
      cover: "Cover · months",
      buffer: "Reserve $",
      marketing: "Marketing $",
      terms: "Collection months",
      priority: "Sales priority",
      first: "Cellar priority",
      outsourcing: "Mobile slots",
      preventive: "Preventive service · $6,000 once",
      gmBias: "Bottling target adjustment %",
      repair: "Repair",
      hotel: "Accept hotel",
      line: "Expansion",
      repay: "Repay credit $",
      bridgePay: "Repay bridge $",
      draw: "Credit draw $",
      capex: "Other capex $",
      discount0: "Tasting discount %",
      discount1: "Club discount %",
      discount2: "Wholesale discount %",
    };
  wines.forEach((w, i) => {
    for (let [k, s] of Object.entries({
      price: "list $",
      tons: "June tons",
      cap: "auto limit",
      spot: "spot bottles this month",
      batch: "batch",
    }))
      names[k + i] = w.short + " " + s;
  });
  const options = {
    priority: ["Club", "Tasting room", "Wholesale"],
    first: wines.map((w) => w.short),
    preventive: yn,
    repair: yn,
    hotel: yn,
    line: yn,
  };
  function describe(d) {
    return (
      Object.entries(d.changes)
        .map(([k, v]) =>
          k === "initiative"
            ? V.describe(v)
            : names[k] +
              " · " +
              (k.startsWith("batch") && v === -1
                ? "Team schedule"
                : (options[k]?.[v] ?? n(v))),
        )
        .join("　") || "Carry forward the incoming policy"
    );
  }
  function model(g) {
    let p = C.build(g),
      rows = W.run(p, 24);
    return { p, rows, ...C.score(rows) };
  }
  // Keep the board response separate from temporary cellar instructions.
  // Old drafts contain only changes, including any explicit preset batches.
  function legacyOrders(d) {
    if (d?.label !== "Custom policy") return {};
    return Object.fromEntries(
      wines.flatMap((_, i) =>
        d.changes["batch" + i] >= 0
          ? [[i, "qty:" + d.changes["batch" + i]]]
          : [],
      ),
    );
  }
  function orders(g, base, orders, teams = {}) {
    const m = g.history.length,
      changes = { ...base.changes, ...teamChanges(m, teams) };
    const rows = W.run(C.build(g, g.history, { changes }), m + 2);
    wines.forEach((_, i) => {
      const instruction = orders[i],
        key = "batch" + i;
      if (!instruction) return;
      if (instruction === "auto") {
        delete changes[key];
        return;
      }
      if (instruction.startsWith("qty:")) {
        changes[key] = Number(instruction.slice(4));
        return;
      }
      const now = rows[m].products[i],
        next = rows[m + 1].products[i];
      // This month's shortages cannot be filled by a batch released next month.
      const extra = Math.ceil(
        ((now.demand + next.demand) * Number(instruction)) / 100,
      );
      changes[key] = Math.min(
        W.limits[key][1],
        Math.max(0, next.demand + extra - now.fg),
      );
    });
    return { ...base, base, orders, teams, changes };
  }
  function cellar(g, m) {
    const d = g.draft;
    if (!d)
      return "<p>Choose a response above to brief your teams. You can accept their plan or adjust sales, cash, production and seasonal contracts.</p>";
    const rows = W.run(C.build(g, g.history, d), m + 2),
      r = rows[m];
    return (
      '<section class="cellar"><small>Cellar team · ' +
      date(m) +
      "</small><h3>Bottling orders</h3><p>Leave the schedule to your team or set a buffer for individual wines. These orders apply this month only. Bottles become available in " +
      date(m + 1) +
      ".</p>" +
      button("Check inventory by vintage", "panel/Inventory") +
      wines
        .map((w, i) => {
          const key = "batch" + i,
            order = (d.orders || legacyOrders(d))[i] || "",
            base = (d.base || d).changes[key],
            b = r.products[i],
            next = rows[m + 1].products[i],
            fixed = order.startsWith("qty:");
          const options = [
            [
              "",
              base >= 0
                ? "Follow response · " + n(base) + " bottles"
                : "Let the team schedule",
            ],
            ...(base >= 0 ? [["auto", "Let the team schedule"]] : []),
            ...[5, 10, 15, 20, 30].map((x) => [
              String(x),
              x + "% demand buffer",
            ]),
            ["qty:0", "Skip bottling"],
            ...(fixed && order !== "qty:0"
              ? [[order, "Order " + n(+order.slice(4)) + " bottles"]]
              : []),
          ];
          const shortfall =
            order && !fixed && order !== "auto"
              ? Math.max(
                  0,
                  next.demand +
                    Math.ceil(
                      ((b.demand + next.demand) * Number(order)) / 100,
                    ) -
                    b.fg -
                    b.packed,
                )
              : 0;
          return (
            '<div class="wineOrder"><label>' +
            esc(w.name) +
            '<select id="wine' +
            i +
            '" data-order="' +
            i +
            '">' +
            options.map(([k, label]) => opt(k, label, k === order)).join("") +
            "</select></label><div><strong>" +
            n(b.packed) +
            " bottles planned</strong><br>" +
            n(b.fg) +
            " left after forecast shipments · " +
            n(next.demand) +
            " expected next month</div>" +
            (b.requested > b.packed || shortfall
              ? '<p role="status">Supply or capacity limits this order. ' +
                n(Math.max(shortfall, b.requested - b.packed)) +
                " bottles beyond the plan.</p>"
              : "") +
            (b.lost
              ? "<p>Current orders exceed ready stock. This batch arrives next month.</p>"
              : "") +
            '<details><summary>Specify bottles</summary><form data-exact="' +
            i +
            '"><label>One-time order for ' +
            esc(w.short) +
            '<input type="number" required min="0" max="9000" step="1" value="' +
            b.requested +
            '"></label><button>Set quantity</button></form></details></div>'
          );
        })
        .join("") +
      "<details><summary>How the team sizes a batch</summary><p>A buffer adds a percentage of this month’s and next month’s combined forecast to next month’s needs. The team subtracts ready stock left after this month’s shipments and rounds up to whole bottles. A 15% buffer is a demand allowance, not a probability. Wine availability and line capacity limit actual output.</p><p>Changing strategy recalculates buffer orders. Exact quantities stay fixed. Choosing Follow response uses the batch specified in that response.</p></details></section>"
    );
  }
  // Each instruction changes the same policy fields used by the monthly engine.
  // An empty selection inherits the current response, including carried policy.
  function departments(m) {
    return [
      [
        "Sales",
        "Prices, marketing and customers",
        "Price and discounts affect orders and contribution. Longer wholesale terms delay collections. Hotel commitments take precedence.",
        [
          [
            "prices",
            "List prices",
            [
              ["Encourage volume", { price0: 44, price1: 30, price2: 62 }],
              ["Opening prices", { price0: 48, price1: 32, price2: 68 }],
              ["Premium positioning", { price0: 55, price1: 37, price2: 76 }],
              [
                "Reserve pricing · $72 / $50 / $90",
                { price0: 72, price1: 50, price2: 90 },
              ],
            ],
          ],
          [
            "reach",
            "Monthly marketing",
            [
              ["Reduce spending", { marketing: 2800 }],
              ["Opening budget", { marketing: 4800 }],
              ["Acquire customers", { marketing: 9500 }],
            ],
          ],
          [
            "channels",
            "Channel emphasis",
            [
              ["Reward members", { priority: 0, discount1: 23 }],
              ["Favor the tasting room", { priority: 1, discount0: 4 }],
              ["Expand wholesale", { priority: 2, discount2: 48 }],
            ],
          ],
          [
            "terms",
            "Wholesale collection",
            [1, 2, 3].map((terms) => [30 * terms + " days", { terms }]),
          ],
        ],
      ],
      [
        "Finance",
        "Cash reserve and borrowing",
        "The credit line can draw automatically to meet the reserve. Debt instructions apply once. Repayment is limited to outstanding debt and can trigger another draw.",
        [
          [
            "reserve",
            "Target cash reserve",
            [25000, 45000, 95000].map((buffer) => [
              "Hold $" + n(buffer),
              { buffer },
            ]),
          ],
          [
            "fund",
            "Debt this month",
            [
              ["No voluntary transaction", { draw: 0, repay: 0, bridgePay: 0 }],
              ["Draw $50,000", { draw: 50000, repay: 0, bridgePay: 0 }],
              ["Draw $100,000", { draw: 100000, repay: 0, bridgePay: 0 }],
              ["Clear the revolver", { draw: 0, repay: 200000, bridgePay: 0 }],
              [
                "Clear emergency debt",
                { draw: 0, repay: 0, bridgePay: 400000 },
              ],
              [
                "Clear both facilities",
                { draw: 0, repay: 200000, bridgePay: 400000 },
              ],
            ],
          ],
        ],
      ],
      [
        "Operations",
        "Stock, line capacity and priorities",
        (db.game.world
          ? "Spot bottles ship immediately and are invoiced next month. These purchases are additional to any event order. Opening cash of $200,000 or more can unlock preferred quotes. "
          : "") +
          "Stock cover guides automatic bottling. Mobile capacity costs $2.75 per bottle used. Cellar priority determines which wine gets scarce processing capacity first.",
        [
          [
            "cover",
            "Ongoing stock target",
            [1, 2, 3].map((cover) => [
              cover + " month" + (cover === 1 ? "" : "s"),
              { cover },
            ]),
          ],
          [
            "priority",
            "Process first",
            wines.map((w, first) => [w.short, { first }]),
          ],
          [
            "mobile",
            "Mobile bottling",
            [0, 1500, 2500, 4000].map((outsourcing) => [
              outsourcing
                ? n(outsourcing) + " slots per month"
                : "In-house only",
              { outsourcing },
            ]),
          ],
          ...(db.game.world
            ? wines.map((w, i) => {
                const q = V.quote(db.game, m, i);
                return [
                  "buy" + i,
                  w.short +
                    " · optional finished stock at " +
                    money(q.price) +
                    " each" +
                    (q.abundant ? " · cash-backed preferred quote" : ""),
                  [0, 300, 600, 1200].map((qty) => [
                    qty
                      ? n(qty) +
                        " ready bottles · " +
                        money(qty * q.price) +
                        " due next month"
                      : "No additional purchase",
                    { ["spot" + i]: qty },
                  ]),
                ];
              })
            : []),
          ...(db.game.world
            ? [
                [
                  "maintenance",
                  "Preventive maintenance this month",
                  [
                    ["Skip additional service", { preventive: 0 }],
                    [
                      "Service the line · $6,000 once, reduce future wear",
                      { preventive: 1 },
                    ],
                  ],
                ],
              ]
            : []),
          ...((
            db.game.world
              ? W.shock(C.build(db.game), "failure", m) > 0
              : m >= 6 && m <= 8
          )
            ? [
                [
                  "service",
                  "Line repair",
                  [
                    ["Authorize repair if needed", { repair: 1 }],
                    ["Defer repair", { repair: 0 }],
                  ],
                ],
              ]
            : []),
          ...(db.game.world || m >= 13
            ? [
                [
                  "expand",
                  "Capital this month",
                  [
                    ["No new line", { line: 0 }],
                    [
                      "Install 1,500 extra slots next month · $115,000",
                      { line: 1 },
                    ],
                  ],
                ],
              ]
            : []),
        ],
      ],
      ...(m % 12 === 5
        ? [
            [
              "Growers",
              "Sign fruit commitments",
              "June contracts bind this harvest. September Pinot and Chardonnay share crush capacity. Cabernet arrives in October. Rejected fruit still costs money.",
              [
                [
                  "fruit",
                  "Contract mix",
                  [
                    ["Smaller harvest", { tons0: 16, tons1: 15, tons2: 11 }],
                    ["Balanced supply", { tons0: 21, tons1: 20, tons2: 15 }],
                    ["Emphasize Pinot", { tons0: 27, tons1: 18, tons2: 17 }],
                    [
                      "Emphasize Chardonnay",
                      { tons0: 19, tons1: 28, tons2: 14 },
                    ],
                    [
                      "Use existing Cabernet · 12 / 17 / 0 t",
                      { tons0: 12, tons1: 17, tons2: 0 },
                    ],
                    [
                      "Light crush · 10 / 15 / 0 t",
                      { tons0: 10, tons1: 15, tons2: 0 },
                    ],
                  ],
                ],
              ],
            ],
          ]
        : []),
    ];
  }
  function teamChanges(m, teams) {
    const changes = {};
    for (const [, , , groups] of departments(m))
      for (const [id, , choices] of groups) {
        const choice = choices[teams[id]];
        if (!choice) continue;
        // Only the selected channel discount changes. Other channels retain their terms.
        Object.assign(changes, choice[1]);
      }
    return changes;
  }
  function teamsPanel(g, m) {
    const d = g.draft;
    if (!d) return "";
    const policy = W.policy(C.build(g, g.history, d), m);
    return (
      '<section class="teamDesk"><small>Department instructions · optional</small><h3>Brief your team</h3><p>Your team follows the selected response unless you give separate instructions. These take priority if you change your response. Policies carry forward until revised. Open Laboratory offers full controls in a separate plan.</p>' +
      departments(m)
        .map(([name, title, help, groups]) => {
          let count = groups.filter(
            ([id]) => d.teams?.[id] !== undefined && d.teams[id] !== "",
          ).length;
          return (
            '<details data-team="' +
            name +
            '"><summary>' +
            name +
            " · " +
            title +
            (count ? " (" + count + " set)" : "") +
            "</summary><p>" +
            help +
            "</p>" +
            groups
              .map(([id, label, choices]) => {
                const picked = d.teams?.[id] ?? "",
                  keys = [
                    ...new Set(choices.flatMap(([, v]) => Object.keys(v))),
                  ];
                const values = Object.fromEntries(
                  keys.map((k) => [k, d.changes[k] ?? policy[k] ?? 0]),
                );
                return (
                  "<label>" +
                  label +
                  '<select id="team-' +
                  id +
                  '" data-policy="' +
                  id +
                  '">' +
                  opt("", "Follow the response", picked === "") +
                  choices
                    .map(([title, changes], j) =>
                      opt(j, title, picked === String(j)),
                    )
                    .join("") +
                  '</select></label><p class="effective">' +
                  describe({ changes: values }) +
                  "</p>"
                );
              })
              .join("") +
            "</details>"
          );
        })
        .join("") +
      "</section>"
    );
  }
  function adjust(id, key, value, cellarChange) {
    const g = db.game,
      d = g.draft;
    const opened = Array.from(
      document.querySelectorAll("details[data-team][open]"),
      (el) => el.dataset.team,
    );
    if ($("stressPanel")) previewOpen = $("stressPanel").open;
    const old = $(id).getBoundingClientRect().top;
    g.draft = orders(
      g,
      d.base || d,
      cellarChange
        ? { ...(d.orders || legacyOrders(d)), [key]: value }
        : d.orders || legacyOrders(d),
      cellarChange ? d.teams || {} : { ...d.teams, [key]: value },
    );
    if (g.world && d.call) g.draft = Coach.choose(g, g.draft, d.call);
    msg = "";
    show();
    for (const name of opened) {
      const el = document.querySelector('details[data-team="' + name + '"]');
      if (el) el.open = true;
    }
    $(id).focus({ preventScroll: true });
    window.scrollBy(0, $(id).getBoundingClientRect().top - old);
  }
  function worldPanel(g, v) {
    const r = v.p.relationships,
      m = g.history.length;
    return (
      '<details class="worldNotes"><summary>Winery history and outlook · ' +
      (m === 18 ? V.climate(g)[0] : "what management knows") +
      "</summary><p>Decisions affect eligibility, operating risks and the business inherited at renewal. Replay keeps the same outside conditions. Start a new career for a different market.</p><p>Relationship indicators run from 0 to 100. Strong service builds buyer trust and hotel opportunities. Deep discounts can erode the brand. Delaying supplier payments can raise June quotes. More equipment wear increases outage risk.</p><p><b>Buyer trust " +
      Math.round(r.trust) +
      " · Brand " +
      Math.round(r.brand) +
      " · Supplier standing " +
      Math.round(r.supplier) +
      " · Line wear " +
      Math.round(r.wear) +
      "</b></p><p>Forecasts include announced changes only. Each renewal advances through the projected six-month handover. Your next opening inherits the December ledger, policy and relationships. The first budget is the incoming policy before your first decision. Forecast ranges are illustrative sensitivities. All probabilities are fictional.</p></details>"
    );
  }
  function playAgain() {
    const g = db.game,
      m = g.history.length,
      d = $("restartDialog");
    d.innerHTML =
      CellarControls.bar("Close Play again") +
      "<small>Synthetic Cellars · " +
      seasonName(g) +
      '</small><h2 id="restartTitle">Play again</h2><p>' +
      m +
      " of 18 months closed. Your current run and pending decision will be saved in Strategies before you switch." +
      (persist
        ? " Saves stay in this browser."
        : " Storage is unavailable. Saves last only for this session.") +
      "</p>" +
      button("Start a new career", "shuffle", true) +
      button("Restart this vintage", "same") +
      "<p>Replay this contract from January with the same conditions and pay. Earlier contracts stay on your record.</p>" +
      (m
        ? '<label>Or return to a closed month<select id="restartMonth">' +
          dateOptions(0, m, m - 1) +
          "</select></label>" +
          button("Replay from this month", "rewindHere")
        : "") +
      (db.saves.length
        ? button("Resume last saved run", "resume/" + (db.saves.length - 1)) +
          button("View saved games", "savedGames")
        : "") +
      button("Keep playing", "dismiss");
    d.showModal();
  }
  function scorecard(v, m) {
    return card(
      m === 18 ? "Final board assessment" : "Projected board assessment",
      `<div class="big">${v.total.toFixed(1)} / 100</div><p>Each dimension contributes 20 points. Scores scale linearly between the stated limits and stop at 0 or 100. Targets are illustrative.</p>` +
        join(
          v.axes.map(
            ([label, value, points, rule], i) =>
              `<div class="item"><div class="bar"><b>${label}</b><span>${[pct, money, pct, (x) => x.toFixed(2) + "×", money][i](value)}　<b>${(points / 5).toFixed(1)} / 20</b></span></div>${meter(points / 100)}<p>${rule}</p></div>`,
          ),
        ) +
        `<p>Resilience displays handover net cash. Handover fill ${pct(v.h.fill)} · peak bridge ${money(v.h.peak)}. The six-month handover projects inherited policies. Supply aging beyond December has only partial impact here.</p>`,
    );
  }
  function ledger(v, m) {
    return (
      card(
        "Operating record",
        `<p>Through ${date(17)}, followed by six handover months. Forecasts use committed policy and announcements received so far. Pending decisions are excluded.</p>` +
          table(
            [
              "Month",
              "Status",
              "Demand",
              "Shipped",
              "Packed",
              "Ready",
              "Capital purchases",
              "Inventory",
              "Sales",
              "Earnings",
              "Cash",
              "Payables",
              "Receivables",
              "Debt",
              "Bridge",
            ],
            v.rows.map((x, i) => [
              date(i),
              i < m ? "Closed" : i < 18 ? "Forecast" : "Handover",
              n(x.demand),
              n(x.sold),
              n(x.inside + x.outside),
              n(sum(x.products, (b) => b.fg)),
              ...[
                x.capex,
                x.b.inv,
                x.revenue,
                x.profit,
                x.b.cash,
                x.b.ap,
                x.b.ar,
                x.b.debt,
                x.b.bridge,
              ].map(money),
            ]),
          ),
      ) +
      review(v, m) +
      card(
        "Decision history",
        m
          ? table(
              [
                "Month",
                "Decision",
                "Policy changes",
                "Forecast orders",
                "Realized orders",
                "Earnings",
              ],
              db.game.history.map((d, i) => [
                date(i),
                esc(d.label),
                describe(d),
                n(sum(v.rows[i].lines, (l) => l.forecast)),
                n(v.rows[i].demand),
                money(v.rows[i].profit),
              ]),
            )
          : "Close a month to record its decision.",
      )
    );
  }
  function review(v, m) {
    if (!m) return "";
    let i = selected < 0 || selected >= m ? m - 1 : selected,
      g = clone(db.game);
    g.history[i] = { label: "Carry forward", changes: {} };
    let other = model(g);
    return card(
      "Trace a past decision",
      `<label>Decision month <select id="trace">${dateOptions(0, m, i)}</select></label><p>${esc(db.game.history[i].label)} compared with carrying the incoming policy forward that month. Later explicit decisions and announcements stay the same. Inherited policies, shipments and financing can diverge. Effects overlap across decisions and should not be added.</p>` +
        table(
          [
            "Period",
            "Δ earnings",
            "Δ closing cash",
            "Δ missed bottles",
            "Δ debt",
          ],
          [
            [i, i, "Decision month"],
            [i + 1, m - 1, "Later closes"],
            [m, 17, "Remaining forecast"],
            [18, 23, "Handover"],
          ]
            .filter(([a, b]) => a <= b)
            .map(([a, b, s]) => {
              let x = W.summary(v.rows.slice(a, b + 1)),
                y = W.summary(other.rows.slice(a, b + 1));
              return [
                s,
                delta(x.profit - y.profit, money),
                delta(x.cash - y.cash, money),
                delta(x.lost - y.lost, n, -1),
                delta(x.debt - y.debt, money, -1),
              ];
            }),
        ),
    );
  }
  $("desk").addEventListener("change", (e) => {
    if (e.target.id === "trace") {
      selected = +e.target.value;
      show();
      $("trace").focus({ preventScroll: true });
    }
  });
  let period = -1,
    statementTab = 1,
    seriesKey = "1:closing",
    traceMonth = -1;
  const seasonName = (g) => "Contract " + C.cycle(g);
  // Keep original save names intact in storage.
  const displaySave = (z) =>
    esc(
      z.name
        .replace(/SC1-\d{6}(?: · Contract \d+)?(?: · )?/gi, "")
        .replace(/ · $/, "") || "Saved strategy",
    );
  const statusNames = ["Stable", "Watch", "Under pressure"];
  const rules = (g) =>
    "Finish 18 months with positive total earnings, at least 90% of requested bottles shipped and a board score of " +
    C.target(g) +
    " or more. Clear emergency borrowing by June and keep it clear through the six-month handover forecast.";
  const careerTotal = (g) => sum(g.record || [], (r) => r.paid);
  function careerPanel(g) {
    const c = C.contract(g);
    return (
      '<details class="career"><summary>General manager · Contract ' +
      C.cycle(g) +
      " · Target " +
      C.target(g) +
      " / 100 · " +
      money(c.salary) +
      " per year</summary>" +
      "<p>" +
      c.name +
      " · " +
      money(c.bonus) +
      " bonus for meeting every target · " +
      c.months +
      " months of severance if dismissed. Compensation is paid by the parent company, outside the winery ledger.</p>" +
      "<p>At renewal your outgoing policy runs through December. Its inventory, obligations, equipment and relationships carry into January.</p>" +
      (g.record?.length
        ? table(
            ["Contract", "Target", "Score", "Medal", "Pay"],
            g.record.map((r) => [
              r.term,
              r.target,
              r.mark.toFixed(1),
              r.tier,
              money(r.paid),
            ]),
          ) +
          "<p>Paid on previous contracts · " +
          money(careerTotal(g)) +
          "</p>"
        : "") +
      "<p>Medals start at 60 for bronze, 80 for silver and 90 for gold. Renewal targets rise from 60 to 80, 90 and then 95. A medal alone may no longer be enough.</p></details>"
    );
  }
  function bargaining(g, r) {
    const form = $("bargain");
    if (!form) return;
    const kind = +form.elements.request.value,
      level = +form.elements.size.value;
    const { deal, risk } = C.proposal(g, r, kind, level),
      base = C.offers(g, r)[0];
    const ask =
      kind === 1
        ? money(deal.salary - base.salary) + " more per year"
        : kind === 2
          ? money(deal.bonus - base.bonus) + " more on hitting the target"
          : level +
            " additional month" +
            (level === 1 ? "" : "s") +
            " of severance";
    $("askSize").textContent = level + " / 10";
    $("askPreview").innerHTML =
      "<b>" +
      ask +
      "</b><p>Annual salary " +
      money(deal.salary) +
      " · target bonus " +
      money(deal.bonus) +
      " · severance " +
      deal.months +
      " months (" +
      money(Math.round((deal.salary * deal.months) / 12)) +
      ')</p><div class="riskVote"><strong>' +
      risk.toFixed(1) +
      "% chance of dismissal</strong>" +
      meter(risk / 100) +
      "<span>Score " +
      r.mark.toFixed(1) +
      " · " +
      (r.mark - r.target).toFixed(1) +
      " points above your contract target</span></div>" +
      (g.world
        ? "<p>The committee also weighs buyer trust (" +
          Math.round(C.build(g).relationships.trust) +
          "/100) and distributions to owners this term. A larger request still raises dismissal risk.</p>"
        : "");
    $("sendCounter").textContent =
      "Submit counteroffer · " + risk.toFixed(1) + "% risk";
  }
  function negotiateForm() {
    return '<form id="bargain"><h3>Make one counteroffer</h3><p>You can sign the original offer above with zero negotiation risk. Moving the slider is safe. Only submitting calls a vote.</p><label>What do you want?<select name="request"><option value="1">Higher guaranteed salary</option><option value="2">Larger performance bonus</option><option value="3">More severance protection</option></select></label><label>Size of request · <output id="askSize"></output><input name="size" type="range" min="1" max="10" step="1" value="3"></label><div class="askScale"><span>Modest</span><span>Test their patience</span></div><div id="askPreview" aria-live="polite"></div><p><b>One vote.</b> If accepted, you can sign either package. If rejected, both offers disappear and your employment ends. Only your existing contract pays out.</p><details><summary>How the board weighs the request</summary><p>A higher score and a wider margin above target improve your leverage. Larger requests raise the odds of dismissal. At the same slider position, guaranteed salary draws the most resistance, then severance, then a conditional bonus. The odds are fictional game rules. The vintage fixes the board draw across players.</p></details><button type="button" id="sendCounter" data-d="submitCounter"></button></form>';
  }
  $("seasonResult").addEventListener("input", (e) => {
    if (e.target.closest("#bargain")) bargaining(db.game, activeReview);
  });
  $("seasonResult").addEventListener("submit", (e) => e.preventDefault());
  let activeReview = null;
  function offerScreen() {
    const g = db.game,
      r = C.settlement(g, model(g).rows);
    if (!r?.renew) return;
    activeReview = r;
    const d = $("seasonResult"),
      deals = C.offers(g, r),
      next = r.term + 1;
    const terms = (i) => {
      const c = deals[i];
      return (
        '<section class="offer"><h3>' +
        c.name +
        "</h3><strong>" +
        money(c.salary) +
        " / year</strong><p>Increase over previous salary · " +
        money(c.salary - C.contract(g).salary) +
        "</p><p>Target bonus · " +
        money(c.bonus) +
        "<br>Dismissal pay · " +
        c.months +
        " months (" +
        money(Math.round((c.salary * c.months) / 12)) +
        ")</p>" +
        button(
          "Sign " +
            (i ? "counteroffer" : "board offer") +
            " · start contract " +
            next,
          "sign/" + i,
          true,
        ) +
        "</section>"
      );
    };
    d.innerHTML =
      CellarControls.bar("Close contract offer and decide later",true) +
      '<div class="contractRoom"><small>Compensation committee · Contract ' +
      next +
      '</small><h2 id="awardTitle">We’d like you to stay.</h2><p>“Your outstanding performance has given us every confidence in raising your target.”</p><p><b>' +
      C.targets[next - 1] +
      " points required.</b> The profit, fulfillment and debt conditions still apply. " +
      "The winery carries forward from the projected December handover." +
      "</p>" +
      terms(0) +
      (g.counter
        ? (g.vote
            ? '<p class="voteYes"><b>Motion carried.</b> The chair congratulates you on your restraint. The minutes record a ' +
              g.vote.risk.toFixed(1) +
              "% dismissal risk. Either package is yours to sign.</p>"
            : "<p>Your previously approved counteroffer is still valid. You may sign either package.</p>") +
          terms(g.counter)
        : negotiateForm()) +
      "<p>The parent company pays your salary for 18 months. The bonus depends on meeting the next target. Severance applies on dismissal. Signing saves this run and starts the next assignment.</p>" +
      button("Decide later", "dismiss") +
      "</div>";
    bargaining(g, r);
    d.showModal();
    d.scrollTop = g.vote && d.querySelector(".voteYes") ? d.querySelector(".voteYes").offsetTop - 65 : 0;
  }
  function outcome(g, v, dialog = false) {
    const r = C.settlement(g, v.rows),
      medal = r.won,
      final = r.term === 5;
    const heading = final
      ? "You’re fired. Unanimously."
      : g.vote?.fired
        ? "Emergency board meeting · You’re fired"
        : r.renew
          ? "You won · " + r.tier
          : "The board declined renewal";
    const line = final
      ? r.met
        ? "You exceeded the board’s expectations. Unfortunately, the chair’s nephew has just completed a weekend course in wine appreciation."
        : "The board had already printed the chair’s nephew’s business cards. Your results have saved everyone an awkward conversation."
      : g.vote?.fired
        ? [
            "",
            "After reviewing your salary expectations, the board has decided to explore internal candidates.",
            "The committee applauds your confidence in next year’s results. Someone else will be responsible for delivering them.",
            "Your request for additional severance prompted the board to review how much it would cost to fire you today.",
          ][g.vote.kind]
        : r.renew
          ? [
              "The board is delighted. Your reward is a raise and a harder job.",
              "The directors have voted to retain you. They have also voted to move the goalposts.",
              "The board would like another gold. This time, please make it a better gold.",
              "Your position has never been more secure, according to a statement prepared by Legal.",
            ][r.term - 1]
          : medal
            ? "You may keep the trophy. Please leave the office keys with reception."
            : "The board thanks you for your service. Your parking space has been returned to visitor inventory.";
    return (
      '<div class="award ' +
      (medal ? r.tier.split(" ")[0] : "miss") +
      '">' +
      (medal ? trophy : "") +
      "<small>Contract " +
      r.term +
      " · " +
      (medal ? r.tier : "No medal") +
      (dialog ? '</small><h2 id="awardTitle">' : "</small><h2>") +
      heading +
      "</h2><p>" +
      r.mark.toFixed(1) +
      " / 100 · " +
      money(v.s.profit) +
      " winery earnings · " +
      pct(v.s.fill) +
      ' shipped</p></div><div class="awardBody"><p class="chair">“' +
      line +
      "”</p>" +
      button("Review my decisions", "debrief", true) +
      " " +
      button("Replay this vintage", "same") +
      recognition(g, v) +
      (r.renew
        ? button(
            "Negotiate contract " +
              (r.term + 1) +
              " · target " +
              C.targets[r.term],
            "negotiate",
            true,
          )
        : "<p><b>Employment ended.</b> " +
          (final
            ? "The succession plan was approved before your review."
            : g.vote?.fired
              ? "The board withdrew both offers. Your request carried a " +
                g.vote.risk.toFixed(1) +
                "% dismissal risk. You keep your medal, earned bonus and any severance under your outgoing contract."
              : "Your contract required " +
                r.target +
                " points and all operating conditions.") +
          "</p><p>Severance · <b>" +
          money(r.severance) +
          "</b></p>" +
          button("Start a new career", "shuffle", true)) +
      r.tests
        .map(
          ([s, ok], i) =>
            '<p class="test"><b>' +
            ((i ? ok : r.mark >= r.target) ? "Met" : "Missed") +
            "</b> " +
            (i ? s : "Contract target of " + r.target + " points") +
            "</p>",
        )
        .join("") +
      "<p>June emergency debt " +
      money(v.rows[17].b.bridge) +
      " · projected handover peak " +
      money(v.h.peak) +
      ".</p><h3>Personal compensation</h3><p>18-month salary " +
      money(r.base) +
      " · bonus " +
      money(r.bonus) +
      " · severance " +
      money(r.severance) +
      "</p><p><b>Career earnings · " +
      money(careerTotal(g) + r.paid) +
      "</b></p>" +
      button("Enter the Top 10", "ranks") +
      "</div>"
    );
  }
  function healthStrip(v, m) {
    const h = C.health(v.rows),
      b = v.rows[0].begin;
    if (!h)
      return (
        '<div class="vitals">' +
        stats(
          ["Opening cash", short(b.cash)],
          ["Inventory at cost", short(b.inv)],
          ["Debt", short(b.debt)],
          ["Invoices payable", short(b.ap)],
        ) +
        "</div>"
      );
    let prior = C.health(v.rows.slice(0, m - 1));
    return (
      '<div class="vitals"><div class="bar"><b>Business health · ' +
      statusNames[h.level] +
      '</b><span class="note">Through ' +
      date(m - 1) +
      " · last " +
      h.count +
      " closed month" +
      (h.count === 1 ? "" : "s") +
      " · " +
      button("How to win", "panel/Scorecard") +
      '</span></div><div class="signals">' +
      join(
        h.axes.map(([label, x, level], i) => {
          let fmt = [short, pct, pct, (x) => x.toFixed(2) + "×"][i],
            change = prior ? x - prior.axes[i][1] : 0;
          return (
            '<div class="signal severity' +
            level +
            '"><small>' +
            label +
            "</small><strong>" +
            fmt(x) +
            "</strong><span>" +
            statusNames[level] +
            (prior
              ? " · " +
                (change > 0 ? "↑" : change < 0 ? "↓" : "→") +
                " from " +
                fmt(prior.axes[i][1])
              : "") +
            "</span></div>"
          );
        }),
      ) +
      "</div></div>"
    );
  }
  function mandate(v, m) {
    return (
      card(
        "Win the board’s mandate",
        '<p class="brief">' +
          rules(db.game) +
          "</p><p>Bronze starts at 60, silver at 80 and gold at 90, provided every condition is met. The final score is rounded to one decimal. The handover projects July through December under the policies you leave behind.</p>" +
          (m
            ? "<p>Through " +
              date(m - 1) +
              " · " +
              money(W.summary(v.rows.slice(0, m)).profit) +
              " earnings · " +
              pct(W.summary(v.rows.slice(0, m)).fill) +
              " shipped · " +
              money(v.rows[m - 1].b.bridge) +
              " emergency debt.</p>"
            : "") +
          "<p>These targets are game rules for a fictional winery. Short-term warnings are recoverable. The board evaluates the full term at the end.</p>",
      ) +
      card(
        "Read the health signals",
        "<p>The most serious current signal sets the headline. Arrows show movement since the last close. Seasonality can put a healthy winery under temporary pressure.</p>" +
          table(
            ["Signal", "Watch", "Under pressure"],
            [
              [
                "Latest cash less bridge",
                "Below your reserve",
                "Any emergency debt",
              ],
              ["Recent net margin", "Below 4%", "Negative earnings"],
              ["Recent order fill", "Below 95%", "Below 85%"],
              ["Annualized inventory turns", "Below 0.80", "Below 0.45"],
            ],
          ) +
          "<p>Recent ratios pool up to three closed months. Turns divide annualized cost of sales by average inventory at cost. High turns can also signal a shortage. Check order fill alongside them.</p>",
      ) +
      card(
        "Final scoring rules",
        "<p>Five dimensions contribute up to 20 points each. Scores interpolate between the endpoints and stop at the limits. Resilience averages three components.</p>" +
          join(
            v.axes.map(
              ([name, , , rule]) => "<p><b>" + name + "</b> · " + rule + "</p>",
            ),
          ) +
          button("Return to inbox", "panel/Inbox"),
      )
    );
  }
  const trophy =
    '<svg class="cup" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" opacity=".5"/><path d="M32 31H18Q18 55 39 55M68 31H82Q82 55 61 55M50 62V76M34 78H66" fill="none" stroke="currentColor" stroke-width="4"/><path fill="currentColor" d="M29 23H71Q70 64 50 65Q30 64 29 23"/><path d="M50 32l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#172b38"/></svg>';
  const resultBody = (v, g) => outcome(g, v);
  const boardURL =
      "https://synthetic-cellars-top-ten.dandeelyon.workers.dev/scores",
    identityKey = "synthetic.cellars.board.v1";
  let requestNumber = 0;
  function ownerKey() {
    let key = localStorage.getItem(identityKey);
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem(identityKey, key);
    }
    return key;
  }
  function finishedTerms() {
    const g = db.game,
      latest = g.history.length === 18 ? C.settlement(g, model(g).rows) : null;
    return [...(g.record || []), ...(latest ? [latest] : [])];
  }
  const formatRank = (x) =>
    "<span>" +
    x.met +
    " of " +
    x.completed +
    " targets met</span><span>" +
    (x.average / 100).toFixed(2) +
    " average</span>" +
    (Number.isFinite(x.lift)
      ? "<span>" + signed(x.lift / 100, n) + " vs inherited policy</span>"
      : "") +
    "<span>" +
    money(x.paid) +
    " earned</span>";
  async function rankDialog(payload = null) {
    const d = $("rankDialog"),
      ticket = ++requestNumber,
      terms = finishedTerms();
    const title =
      CellarControls.bar("Close Winners Board")+'<div class="bar"><small>Synthetic Cellars · Worldwide</small>' +
      '</div><h2 id="rankTitle">' +
      "Top 10 general managers</h2><p>Rank reflects targets met, completed contracts and average points gained over a replay with the inherited policy and no new orders. The replay uses the same starting ledger and external draws. Difficulty can still vary.</p>";
    if (!d.open) {
      d.innerHTML = title + "<p>Checking the board minutes…</p>";
      d.showModal();
    }
    d.setAttribute("aria-busy", "true");
    try {
      try {
        if (!payload && localStorage.getItem(identityKey))
          payload = { view: true, token: ownerKey() };
      } catch {}
      const res = await fetch(boardURL + "?division=dynamic", {
        method: payload ? "POST" : "GET",
        ...(payload
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }
          : {}),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const data = await res.json();
      if (ticket !== requestNumber) return;
      if (!res.ok || !Array.isArray(data.entries))
        throw Error(data.error || "Unavailable");
      const alias =
        payload?.name || data.entries.find((x) => x.mine)?.name || "";
      d.innerHTML =
        title +
        '<p>The board remembers your best career. Even after changing the locks.</p><p role="status">' +
        esc(data.message || "") +
        "</p>" +
        (data.entries.length
          ? "<ol>" +
            data.entries
              .map(
                (x, i) =>
                  "<li><b>" +
                  String(i + 1).padStart(2, "0") +
                  "</b><div><strong>" +
                  esc(x.name) +
                  '</strong><div class="rankStats">' +
                  formatRank(x) +
                  "</div>" +
                  (x.mine
                    ? '<button data-remove="' +
                      esc(x.name) +
                      '">Remove my entry</button>'
                    : "") +
                  "</div></li>",
              )
              .join("") +
            "</ol>"
          : "<p>No scores yet. The corner office is available.</p>") +
        (terms.length
          ? '<form id="enterRank"><h3>Your completed contracts</h3><div class="rankStats">' +
            formatRank(CellarRanks.result("GM", terms)) +
            '</div><label>First name only<input name="alias" maxlength="24" required autocomplete="off" placeholder="First name" value="' +
            esc(alias) +
            '"></label><p>Posting shares your first name and game results with visitors. Your decisions and saves stay in this browser.</p><button class="primary">Post my score publicly</button></form>'
          : "<p>Complete a contract to enter, or resume a finished game in Strategies.</p>") +
        "<p>Ranked by targets met, contracts completed, " +
        "average gain over inherited policy, " +
        "average board score and personal game earnings, in that order. One best entry per browser profile. Earlier entries win exact ties.</p><details><summary>Privacy and fair play</summary><p>This is an honor board. Scores come from the player’s browser and identities are not verified. The board keeps the ten leading entries. Posting sends your first name, contract scores, reference scores, targets met, game pay and a random editing key to the leaderboard service on Cloudflare. The service stores a hash of the key. Keep this browser profile to update or remove your entry. Clearing site data loses that access.</p></details>" +
        button("Refresh standings", "ranks");
      d.scrollTop = 0;
    } catch (err) {
      if (ticket !== requestNumber) return;
      const message = err.message.includes("first name")
        ? err.message
        : "The shared board is temporarily unavailable. Your game and saves still work. Try again later.";
      if (d.querySelector("[role=status]"))
        d.querySelector("[role=status]").textContent = message;
      else
        d.innerHTML =
          title +
          '<p role="status">' +
          esc(message) +
          "</p>" +
          button("Try again", "ranks");
      d.scrollTop = 0;
    } finally {
      if (ticket === requestNumber) d.removeAttribute("aria-busy");
    }
  }
  $("rankDialog").addEventListener("submit", (e) => {
    e.preventDefault();
    if ($("rankDialog").hasAttribute("aria-busy")) return;
    try {
      const name = CellarRanks.name(e.target.elements.alias.value),
        token = ownerKey();
      rankDialog({
        name,
        token,
        terms: finishedTerms().map((r) => ({
          score: Math.round(r.mark * 10),
          reference: r.reference,
          met: r.met,
          paid: r.paid,
        })),
      });
    } catch (error) {
      $("rankDialog").querySelector("[role=status]").textContent =
        error.message;
      $("rankDialog").scrollTop = 0;
    }
  });
  $("rankDialog").addEventListener("click", (e) => {
    const name = e.target.closest("[data-remove]")?.dataset.remove;
    if (
      name &&
      confirm(
        "Remove " +
          name +
          " from the public leaderboard? Your game will stay saved.",
      )
    )
      rankDialog({ name, token: ownerKey(), remove: true });
  });
  // Dismissing the board review keeps the completed contract available.
  $("seasonResult").addEventListener("close",()=>{
    if ($("seasonResult").open || db.game.history.length!==18 || panel!=="Inbox" || mode!=="challenge")return;
    const result=document.querySelector("#desk .exitPortfolio")?.closest("article");
    if(result && !document.querySelector("dialog[open]")){
      result.tabIndex=-1;
      result.focus({preventScroll:true});
      result.scrollIntoView({block:"start"});
    }
  });
  function ceremony() {
    let d = $("seasonResult"),
      g = db.game;
    if (g.history.length !== 18) return;
    d.innerHTML =
      CellarControls.bar("Close board decision and return to results",true) +
      outcome(g, model(g), true) +
      '<div class="row awardButtons">' +
      button("Review my season", "dismiss", true) +
      button("Explore financials", "finishFinance") +
      (C.settlement(g, model(g).rows).renew
        ? button("Start a new career", "shuffle")
        : "") +
      "</div>";
    d.showModal();
    d.scrollTop = 0;
  }
  // The chart and statements share the same line definitions and selected month.
  const measures = statements
    .flatMap(([name, items], j) =>
      items.map(([label, get], i) => ({
        key: j + ":" + i,
        label: name + " · " + label,
        get,
        fmt: money,
      })),
    )
    .concat([
      {
        key: "lost",
        label: "Operations · missed bottles",
        get: (r) => r.lost,
        fmt: n,
      },
      {
        key: "sold",
        label: "Operations · shipped bottles",
        get: (r) => r.sold,
        fmt: n,
      },
      {
        key: "stock",
        label: "Operations · inventory at cost",
        get: (r) => r.b.inv,
        fmt: money,
      },
    ]);
  const defaultSeries = (j) =>
    j + ":" + (j === 2 ? 0 : statements[j][1].length - 1);
  seriesKey = defaultSeries(1);
  let cacheKey = "",
    alternative;
  function comparison(g, i) {
    if (i === -1) return null;
    let key = JSON.stringify([g.world, g.carry, g.seed, g.history, i]);
    if (key !== cacheKey) {
      const history = g.history.slice();
      const hold = { label: "Carry forward", changes: {} };
      if (i === -2) history.fill(hold);
      else history[i] = hold;
      alternative = model({ ...g, history }).rows;
      cacheKey = key;
    }
    return alternative;
  }
  let useReplay = false,
    compareSave = -1;
  const quick = [
    ["1:15", "Closing cash"],
    ["0:0", "Sales"],
    ["0:14", "Net earnings"],
    ["1:6", "Operating cash"],
    ["stock", "Inventory"],
    ["sold", "Bottles shipped"],
    ["lost", "Missed orders"],
  ];
  // Each prompt points to a real statement line. Only the current briefing and
  // the selected ledger row are visible, never the effects of a pending choice.
  const dollars = (x) =>
    (x < 0 ? "−" : "") +
    "$" +
    (Math.abs(x) / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  function signals(r, m) {
    const current = [
      [
        "2:4",
        "Finished goods",
        "How much wine is ready to sell before the next release?",
      ],
      [
        "0:4",
        "Marketing",
        "How much gross profit would cover the marketing budget?",
      ],
      [
        "2:1",
        "Receivables",
        "How much is still owed to the winery? Compare this balance with invoice collections in cash flow.",
      ],
      [
        "2:4",
        "Finished goods",
        "Compare ready stock with missed orders. Which wines are accumulating?",
      ],
      [
        "0:1",
        "Cost of sales",
        "Compare cost of sales with net sales. Supplier payments may move in a different month.",
      ],
      [
        "2:7",
        "Payables",
        "When will fruit invoices compete with other cash commitments?",
      ],
      [
        "0:7",
        "Repairs",
        "Compare repair expense with missed orders and the cash available to restore capacity.",
      ],
      [
        "2:2",
        "Bulk wine",
        "How much inventory is still in bulk while contracted fruit arrives?",
      ],
      [
        "1:7",
        "Capital purchases",
        "Trace the purchase through cash flow and check how much credit is drawn.",
      ],
      [
        "2:3",
        "Release hold",
        "Which bottles will clear their hold before peak shipments?",
      ],
      [
        "2:1",
        "Receivables",
        "What happens to cash while the hotel takes time to pay?",
      ],
      [
        "2:9",
        "Revolver",
        "Compare credit outstanding with cash and the next supplier payments.",
      ],
      [
        "0:2",
        "Gross profit",
        "How much contribution remains after discounts and product costs?",
      ],
      [
        "1:7",
        "Capital purchases",
        "Compare investment cash with operating cash and borrowing.",
      ],
      [
        "2:4",
        "Finished goods",
        "Check whether ready stock is growing faster than shipments.",
      ],
      [
        "0:2",
        "Gross profit",
        "Compare gross profit with sales and the number of bottles shipped.",
      ],
      [
        "2:10",
        "Emergency bridge",
        "Compare emergency debt with the cash reserve and upcoming payments.",
      ],
      [
        "2:7",
        "Payables",
        "Inspect the handover months for the timing of harvest bills.",
      ],
      [
        "1:15",
        "Closing cash",
        "Check the six handover months for borrowing or a falling reserve.",
      ],
    ][m];
    const alerts = [];
    if (r.b.bridge > 0)
      alerts.push([
        "2:10",
        "Emergency borrowing",
        "How much of closing cash came from financing?",
      ]);
    if (r.profit < 0)
      alerts.push([
        "0:14",
        "Net loss",
        "Compare gross profit with overhead and marketing.",
      ]);
    if (r.operating < 0)
      alerts.push([
        "1:6",
        "Operating cash outflow",
        "Check collections and supplier payments.",
      ]);
    if (r.lost)
      alerts.push([
        "2:4",
        "Finished goods",
        n(r.lost) +
          " bottles missed. Check which wines were ready for release.",
      ]);
    if (r.b.inv > r.begin.inv)
      alerts.push([
        "2:2",
        "Bulk wine",
        money(r.b.inv - r.begin.inv) +
          " added to inventory at cost. Check bulk wine, release holds and finished goods.",
      ]);
    alerts.push(
      [
        "1:6",
        "Operating cash",
        "Compare with earnings and changes in working capital.",
      ],
      ["0:14", "Net earnings", "How much converted to cash?"],
    );
    return [alerts.find((x) => x[0] !== current[0]), current];
  }
  let trendOpen = false;
  function monthlyBrief(v, m, t, monthPick, phase, links) {
    const r = v.rows[t],
      b = r.b,
      prev = v.rows[t - 1],
      cashChange = b.cash - r.begin.cash,
      working = r.begin.ar - b.ar + r.begin.inv - b.inv + b.ap - r.begin.ap,
      signed = (x) => (x > 0 ? "+" : "") + dollars(x),
      due = (xs, month) =>
        sum(
          xs.filter((x) => x.due === month),
          (x) => x.value,
        ),
      row = (label, value, key, strong = false) =>
        !key
          ? '<div class="figure"><span>' +
            label +
            "</span><b>" +
            dollars(value) +
            "</b></div>"
          : '<button class="figure ' +
            (strong ? "sumLine" : "") +
            '" data-d="focusLine/' +
            key +
            '"><span>' +
            label +
            "</span><b>" +
            dollars(value) +
            "</b></button>",
      headline = (label, value, sub) =>
        "<small>" +
        label +
        '</small><strong class="headlineNumber ' +
        (value < 0 ? "negative" : "") +
        '">' +
        dollars(value) +
        "</strong><p>" +
        sub +
        "</p>",
      direction = prev
        ? signed(r.profit - prev.profit) + " versus " + date(t - 1)
        : "First month of the vintage",
      months = v.rows.slice(t + 1, t + 4),
      low = months.length
        ? months.reduce((a, x) => (a.b.cash < x.b.cash ? a : x))
        : null,
      ar = due(r.ar, t + 1),
      ap = due(r.ap, t + 1),
      margin = r.revenue ? pct(r.gross / r.revenue) : "—",
      issue =
        r.gross < r.exp.overhead
          ? "Gross profit falls " +
            dollars(r.exp.overhead - r.gross) +
            " short of overhead alone."
          : "After overhead, " +
            dollars(r.gross - r.exp.overhead) +
            " remains for other costs.",
      wc = [
        ["Receivables", r.begin.ar - b.ar],
        ["Inventory", r.begin.inv - b.inv],
        ["Payables", b.ap - r.begin.ap],
      ].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    return (
      '<section class="briefing"><div class="monthBar"><div><small>Monthly financial review · USD</small><h2>' +
      date(t) +
      " · " +
      phase(t) +
      '</h2></div><div class="stepMonth"><button aria-label="Previous month" data-d="monthStep/-1" ' +
      (!t ? "disabled" : "") +
      '>‹</button><label aria-label="Reporting month">' +
      monthPick +
      '</label><button aria-label="Next month" data-d="monthStep/1" ' +
      (t === 23 ? "disabled" : "") +
      ">›</button></div></div>" +
      (t >= m
        ? '<p class="forecastNote">Projected from committed policies and announced events. Pending decisions are excluded.</p>'
        : "") +
      '<div class="phoneSummary"><span>Net earnings<b>' +
      dollars(r.profit) +
      "</b></span><span>Cash change<b>" +
      dollars(cashChange) +
      "</b></span><span>Closing cash<b>" +
      dollars(b.cash) +
      '</b></span></div><div class="threeBooks"><section>' +
      headline("Net earnings", r.profit, direction) +
      row("Sales", r.revenue, "0:0") +
      row("Cost of sales", -r.cogs, "0:1") +
      button("COGS by wine →", "panel/COGS") +
      row("Gross profit · " + margin, r.gross, "0:2", true) +
      row("Overhead", -r.exp.overhead, "0:3") +
      row(
        "Other costs incl. interest",
        r.profit - r.gross + r.exp.overhead,
        null,
      ) +
      '<p class="finding">' +
      issue +
      "</p>" +
      button("Income statement", "openBook/0") +
      "</section><section>" +
      headline(
        "Change in cash",
        cashChange,
        dollars(r.begin.cash) + " at the start of the month",
      ) +
      row("Net earnings", r.profit, "0:14") +
      row("Add depreciation", r.exp.depreciation, null) +
      row("Working capital effect", working, null) +
      '<details class="capitalDetail"><summary>See the three cash effects</summary>' +
      row("Receivables", r.begin.ar - b.ar, "2:1") +
      row("Inventory", r.begin.inv - b.inv, null) +
      row("Payables", b.ap - r.begin.ap, "2:7") +
      "</details>" +
      row("Operating cash", r.operating, "1:6", true) +
      row("Capital purchases", -r.capex, "1:7") +
      row("Financing", r.financing, "1:13") +
      '<p class="finding">' +
      (wc[1]
        ? wc[0] +
          (wc[1] > 0 ? " released " : " absorbed ") +
          dollars(Math.abs(wc[1])) +
          " of cash."
        : "Working capital was unchanged.") +
      "</p>" +
      button("Cash flow statement", "openBook/1") +
      "</section><section>" +
      headline(
        "Closing cash",
        b.cash,
        signed(b.cash - r.a.buffer * 100) + " versus the cash reserve target",
      ) +
      row("Receivables", b.ar, "2:1") +
      row("Wine inventory at cost", b.inv, null) +
      row("Supplier payables", b.ap, "2:7") +
      row("Total debt", b.debt, null) +
      row("Of which emergency debt", b.bridge, "2:10") +
      '<p class="finding">Due in ' +
      date(t + 1) +
      " on existing invoices · collect " +
      dollars(ar) +
      " and pay " +
      dollars(ap) +
      ".</p>" +
      button("Balance sheet", "openBook/2") +
      "</section></div>" +
      '<div class="lookAhead"><div><small>What to investigate</small>' +
      links +
      "</div><div><small>Cash outlook · month end</small>" +
      (low
        ? '<div class="cashNext"><div><span>Month</span><span>Operations</span><span>Closing cash</span></div>' +
          months
            .map(
              (x) =>
                '<button class="' +
                (x === low ? "lowest" : "") +
                '" data-d="visitMonth/' +
                x.t +
                '"><span>' +
                date(x.t) +
                "<small>" +
                phase(x.t) +
                "</small></span><span>" +
                dollars(x.operating) +
                "</span><b>" +
                dollars(x.b.cash) +
                "</b></button>",
            )
            .join("") +
          "</div><p>Operating cash excludes investment and financing. The lowest closing balance is highlighted. " +
          (months.some((x) => x.b.bridge > 0)
            ? "Emergency borrowing is outstanding in this window."
            : "") +
          "</p>"
        : "<p>End of the handover projection.</p>") +
      "</div></div></section>"
    );
  }
  function financials(g, v, m, full) {
    const t = period < 0 ? Math.max(0, m - 1) : period,
      i = m
        ? traceMonth === -2
          ? -2
          : Math.min(m - 1, traceMonth < 0 ? m - 1 : traceMonth)
        : -1,
      other = comparison(g, i),
      metric = measures.find((z) => z.key === seriesKey),
      get = metric.get,
      fmt = metric.fmt,
      axis = fmt === money ? short : n,
      end = full || m === 18 ? 24 : Math.max(t + 1, Math.min(24, m + 4)),
      rs = v.rows.slice(0, end),
      vals = rs.map(get),
      alt = other ? other.slice(0, end).map(get) : [],
      lo = Math.min(0, ...vals, ...alt),
      hi = Math.max(1, ...vals, ...alt),
      w = innerWidth < 650 ? 350 : full ? 760 : 650,
      h = full ? (innerWidth < 650 ? 155 : 144) : innerWidth < 650 ? 270 : 300,
      l = 72,
      b = h - 39,
      right = w - 22,
      X = (j) => l + ((right - l) * j) / (end - 1),
      Y = (x) => b - ((b - 32) * (x - lo)) / (hi - lo),
      path = (a, start, stop, col, dash) =>
        stop <= start
          ? ""
          : '<path d="' +
            a
              .slice(start, stop + 1)
              .map((x, j) => (j ? "L" : "M") + X(start + j) + " " + Y(x))
              .join(" ") +
            '" fill="none" stroke="' +
            col +
            '" stroke-width="3" stroke-dasharray="' +
            dash +
            '"/>',
      phase = (j) => (j < m ? "Closed" : j < 18 ? "Outlook" : "Handover"),
      traceOptions =
        opt(-2, "Entire season · keep opening policy", i === -2) +
        g.history
          .map((d, j) => opt(j, date(j) + " · " + esc(d.label), j === i))
          .join(""),
      gap = (a, b) => (a === b ? "No change" : (a > b ? "+" : "") + fmt(a - b));
    let divider = m ? (X(m - 1) + X(m)) / 2 : l;
    let svg =
      '<svg class="seasonPlot" viewBox="0 0 ' +
      w +
      " " +
      h +
      '" role="group" aria-label="Monthly trend. Select a month to inspect it."><rect x="' +
      divider +
      '" y="18" width="' +
      (right - divider) +
      '" height="' +
      (b - 18) +
      '" fill="#294655"/><text x="' +
      right +
      '" y="13" text-anchor="end">Forecast</text>';
    const ticks = full ? 2 : 4;
    for (let j = 0; j <= ticks; j++) {
      let a = lo + ((hi - lo) * j) / ticks;
      svg +=
        '<path d="M' +
        l +
        " " +
        Y(a) +
        "H" +
        right +
        '" stroke="#54717c"/><text x="' +
        (l - 6) +
        '" y="' +
        (Y(a) + 4) +
        '" text-anchor="end">' +
        axis(Math.round(a)) +
        "</text>";
    }
    if (i >= 0)
      svg +=
        '<path d="M' +
        X(i) +
        " 18V" +
        b +
        '" stroke="#efc083" stroke-width="2"/><text x="' +
        Math.min(right - 64, X(i) + 4) +
        '" y="32">Decision</text>';
    svg +=
      path(alt, 0, end - 1, "#f3bc78", "7 5") +
      path(vals, 0, m - 1, "#66ecdb", "none") +
      path(vals, Math.max(0, m - 1), end - 1, "#66ecdb", "3 5");
    for (let j = 0; j < end; j++) {
      let dx = (right - l) / (end - 1),
        name =
          date(j) +
          " · " +
          phase(j) +
          " · " +
          fmt(vals[j]) +
          (j < m ? " · " + g.history[j].label : "");
      svg +=
        '<g role="button" tabindex="0" data-d="point/' +
        j +
        '" aria-label="' +
        esc(name) +
        '"><title>' +
        esc(name) +
        "</title>" +
        (j === t
          ? '<path d="M' +
            X(j) +
            " 20V" +
            b +
            '" stroke="white" stroke-dasharray="2 3"/>'
          : "") +
        (other
          ? '<circle cx="' +
            X(j) +
            '" cy="' +
            Y(alt[j]) +
            '" r="3.5" fill="#f3bc78"/>'
          : "") +
        '<circle cx="' +
        X(j) +
        '" cy="' +
        Y(vals[j]) +
        '" r="' +
        (j === t ? 6 : 3) +
        '" fill="#66ecdb" stroke="' +
        (j === t ? "white" : "#172b38") +
        '"/>' +
        (j % Math.ceil(end / (w < 400 ? 4 : full ? 6 : 8)) === 0
          ? '<text x="' +
            X(j) +
            '" y="' +
            (h - 15) +
            '" text-anchor="middle">' +
            date(j).slice(0, 3) +
            " ’" +
            date(j).slice(-2) +
            "</text>"
          : "") +
        '<rect x="' +
        (X(j) - dx / 2) +
        '" y="20" width="' +
        dx +
        '" height="' +
        b +
        '" fill="transparent"/></g>';
    }
    const monthPick =
      '<select aria-label="Reporting month" id="inspectMonth">' +
      rs.map((_, j) => opt(j, date(j) + " · " + phase(j), j === t)).join("") +
      "</select>";
    const choices = quick.some(([key]) => key === seriesKey)
      ? quick
      : [[seriesKey, metric.label], ...quick];
    let chart = card(
      metric.label,
      '<label>Common trends<select id="metricLine">' +
        choices
          .map(([key, label]) => opt(key, label, key === seriesKey))
          .join("") +
        '</select></label><div class="legendLine">━ Your winery　· · · Forecast ' +
        (other ? "<span>┅ Comparison</span>" : "") +
        "</div>" +
        svg +
        '</svg><div class="chartControls">' +
        (full ? "" : "<label>Inspect month" + monthPick + "</label>") +
        (other
          ? '<label>Compare with<select id="traceMonth">' +
            traceOptions +
            "</select></label>"
          : "") +
        '</div><div class="readValues"><div><small>' +
        phase(t) +
        " · " +
        date(t) +
        "</small><strong>" +
        fmt(vals[t]) +
        "</strong></div>" +
        (other
          ? "<div><small>Comparison</small><strong>" +
            fmt(alt[t]) +
            "</strong></div><div><small>Difference</small><strong>" +
            gap(vals[t], alt[t]) +
            "</strong></div>"
          : "") +
        '</div><details class="explainReplay"><summary>How the comparison works</summary><p>' +
        (other
          ? (i === -2
              ? "Gold keeps opening policy throughout the same events. "
              : "Gold omits “" +
                esc(g.history[i].label) +
                "” in " +
                date(i) +
                ". Later explicit choices stay fixed. ") +
            "Closed months compared with gold · earnings " +
            money(
              rs
                .slice(0, m)
                .reduce((a, r, j) => a + r.profit - other[j].profit, 0),
            ) +
            " · missed bottles " +
            n(
              rs.slice(0, m).reduce((a, r, j) => a + r.lost - other[j].lost, 0),
            ) +
            ". "
          : "") +
        "Forecasts exclude your pending response and use only announced events.</p></details>" +
        (full
          ? '<div class="smallScreen">' +
            button("Back to statements", "backBooks") +
            "</div>"
          : button("Investigate all three statements →", "panel/Finance")),
      "dark financeChart",
    );
    if (!full) return chart;
    const r = v.rows[t],
      prev = v.rows[t - 1],
      altRow = other?.[t],
      compare = useReplay && altRow ? altRow : prev;
    const focus = signals(r, m),
      tab = statementTab,
      rows = statements[tab][1];
    const periodTitle = date(t) + " · " + phase(t);
    const links = focus
      .map(
        ([key, title, reason]) =>
          '<button class="clue" data-d="focusLine/' +
          key +
          '"><b>' +
          title +
          " · " +
          dollars(measures.find((x) => x.key === key).get(r)) +
          "</b><span>" +
          reason +
          "</span></button>",
      )
      .join("");
    const statementsView = card(
      "Financial statements",
      '<div class="row statementTabs">' +
        [0, 2, 1]
          .map((j) => button(statements[j][0], "statement/" + j, j === tab))
          .join("") +
        "</div>" +
        '<div class="statementTools"><label>Compare ' +
        date(t) +
        ' with<select id="columnMode">' +
        opt("prior", "Previous month", !useReplay || !altRow) +
        (altRow ? opt("replay", "Gold replay", useReplay) : "") +
        "</select></label></div>" +
        '<p class="fine">USD · ' +
        phase(t) +
        ". Select a line to open its small trend chart. Amber marks a figure worth investigating.</p>" +
        '<div class="scroll"><table class="accounts"><thead><tr><th>Line item</th><th>' +
        date(t) +
        "</th><th>" +
        (compare === altRow && altRow
          ? "Gold replay"
          : t
            ? date(t - 1)
            : "Previous") +
        "</th></tr></thead><tbody>" +
        rows
          .map(([label, read, bold], j) => {
            const key = tab + ":" + j,
              flag = focus.find((x) => x[0] === key),
              active = seriesKey === key;
            return (
              '<tr class="' +
              (bold ? "subtotal " : "") +
              (flag ? "marked " : "") +
              (active ? "plotted" : "") +
              '"><td><button data-d="line/' +
              j +
              '" aria-pressed="' +
              active +
              '">' +
              label +
              (flag
                ? ' <span aria-label="Worth investigating" title="' +
                  flag[2] +
                  '">◆</span>'
                : "") +
              "</button></td><td>" +
              dollars(read(r)) +
              "</td><td>" +
              (compare ? dollars(read(compare)) : "—") +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div>" +
        (r.dividend
          ? "<p>Financing cash includes a " +
            money(r.dividend) +
            " shareholder distribution. It reduces equity without changing profit.</p>"
          : "") +
        (r.writeoff
          ? "<p>Overhead includes a " +
            money(r.writeoff) +
            " noncash receivables write-off. Collections exclude that balance.</p>"
          : "") +
        (compare === altRow && altRow
          ? "<p>Open Monthly trend to change the decision used for the gold comparison.</p>"
          : "") +
        button("Return to inbox", "panel/Inbox"),
      "books",
    );
    return (
      monthlyBrief(v, m, t, monthPick, phase, links) +
      '<div class="bookShelf">' +
      statementsView +
      '<aside><details id="trendDrawer" ' +
      (trendOpen ? "open" : "") +
      "><summary>Monthly trend · " +
      metric.label +
      "</summary>" +
      chart +
      "</details>" +
      card(
        "Follow the cash",
        "<p>Net earnings become operating cash after depreciation and changes in working capital. Compare this bridge with the balance sheet, then check investing and financing flows.</p>" +
          table(
            ["Reconciliation", date(t)],
            [
              ["Net earnings", money(r.profit)],
              ["Add depreciation", money(r.exp.depreciation)],
              ["Change in receivables", money(r.begin.ar - r.b.ar)],
              ["Change in inventory", money(r.begin.inv - r.b.inv)],
              ["Change in payables", money(r.b.ap - r.begin.ap)],
              ["Operating cash", money(r.operating)],
              ["Capital purchases", money(-r.capex)],
              ["Financing cash", money(r.financing)],
              ["Change in cash", money(r.b.cash - r.begin.cash)],
            ],
          ) +
          "<p>Working capital lines show their cash effects. Assets equal liabilities plus equity. The engine checks both reconciliations each month.</p>",
        "cashBridge",
      ) +
      "</aside></div>"
    );
  }

  // Stable within a month. Stored choice IDs are independent of display order.
  function orderedChoices(choices, m, seed = 0) {
    let list = choices.map((choice, id) => [choice, id]),
      x = (seed ^ Math.imul(m + 1, 2654435761)) >>> 0;
    for (let j = list.length - 1; j > 0; j--) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      let k = Math.floor((x / 4294967296) * (j + 1));
      [list[j], list[k]] = [list[k], list[j]];
    }
    return [...list, [["Continue current policy", {}], choices.length]];
  }
  const L = CellarLearning,
    signed = (x, f = money) => (x > 0 ? "+" : "") + f(x);
  let lens = "earnings",
    inspect = -1,
    learningKey = "",
    memo = {};
  function cached(g, key, fn) {
    const id = JSON.stringify([
      g.world,
      g.carry,
      g.seed,
      C.cycle(g),
      g.history.map((d) => [d.label, d.changes, d.call, d.read]),
    ]);
    if (id !== learningKey) {
      memo = {};
      learningKey = id;
    }
    return memo[key] ?? (memo[key] = fn());
  }
  function targetsView(g, v) {
    const done = g.history.length === 18,
      pass = L.gates(g, v),
      peak = Math.max(v.rows[17].b.bridge, v.h.peak);
    const values = [
      (Math.round(v.total * 10) / 10).toFixed(1),
      short(v.s.profit),
      pct(v.s.fill),
      short(peak),
    ];
    const labels = ["Board score", "Net earnings", "Shipped", "Emergency debt"];
    const goals = [
      "≥ " + C.target(g),
      "Above $0",
      "≥ 90%",
      "$0 at June close and through handover",
    ];
    return (
      "<small>" +
      (done
        ? "Final contract review"
        : "Projected finish · current policy, before pending orders") +
      '</small><div class="lcGoals">' +
      values
        .map(
          (s, i) =>
            '<div class="' +
            (pass[i] ? "ahead" : "behind") +
            '">' +
            labels[i] +
            "<strong>" +
            s +
            "</strong>" +
            (pass[i]
              ? done
                ? "Met"
                : "On track"
              : done
                ? "Missed"
                : "At risk") +
            " · " +
            goals[i] +
            "</div>",
        )
        .join("") +
      "</div>"
    );
  }
  const lenses = {
    earnings: "Total earnings",
    cash: "Cash cushion",
    service: "Orders filled",
  };
  function plot(g, v) {
    const m = g.history.length,
      i = inspect < 0 ? Math.max(0, m - 1) : inspect;
    const a = L.series(v.rows, lens),
      b = L.series(
        cached(g, "opening", () => L.run(g, [])),
        lens,
      );
    const fmt = lens === "service" ? (x) => n(x) + "%" : short,
      delta = (x) => (lens === "service" ? n(x) + " pp" : money(x));
    const rolling = a.map((x, j) =>
      j < m
        ? L.series(
            cached(g, "pre" + j, () => L.run(g, g.history.slice(0, j))),
            lens,
          )[j]
        : x,
    );
    const diff = a[i] - b[i],
      actual = i < m,
      lo = Math.min(...a, ...b, ...rolling, lens === "service" ? 90 : 0),
      hi = Math.max(...a, ...b, ...rolling, lens === "service" ? 100 : 100),
      range = hi - lo || 1;
    function svg(w) {
      const X = (j) => 62 + (j * (w - 78)) / 17,
        Y = (y) => 19 + (126 * (hi - y)) / range;
      const line = (arr, start, end, color, dash) =>
        '<polyline fill="none" stroke="' +
        color +
        '" stroke-width="3" stroke-linejoin="round" stroke-dasharray="' +
        dash +
        '" points="' +
        arr
          .map((y, j) => (j >= start && j <= end ? X(j) + "," + Y(y) : ""))
          .join(" ") +
        '"/>';
      const target = lens === "service" ? 90 : 0;
      return (
        '<svg class="lcPlot" viewBox="0 0 ' +
        w +
        ' 178" role="img" aria-label="Monthly ' +
        lenses[lens] +
        '. Select a month below for exact comparisons.">' +
        [hi, (hi + lo) / 2, lo]
          .map(
            (y) =>
              '<path d="M62 ' +
              Y(y) +
              "H" +
              (w - 16) +
              '" stroke="#49616e"/><text x="56" y="' +
              (Y(y) + 4) +
              '" text-anchor="end">' +
              fmt(y) +
              "</text>",
          )
          .join("") +
        '<path d="M62 ' +
        Y(target) +
        "H" +
        (w - 16) +
        '" stroke="#fff" opacity=".55"/>' +
        line(b, 0, 17, "#ffc680", "7 5") +
        line(rolling, 0, 17, "#b8b7ff", "3 4") +
        a
          .slice(0, Math.min(18, m + 1))
          .map(
            (_, j) =>
              '<path d="M' +
              X(j) +
              ' 7v6" stroke="' +
              (j === i ? "#fff" : "#b29b78") +
              '" stroke-width="3"/>',
          )
          .join("") +
        line(a, 0, m - 2, "#74eee3", "none") +
        (m > 1
          ? `<path class="lcNew" pathLength="1" stroke-dasharray="1 1" stroke="#74eee3" stroke-width="3" d="M${X(m - 2)} ${Y(a[m - 2])} L${X(m - 1)} ${Y(a[m - 1])}"/>`
          : "") +
        '<path d="M' +
        X(i) +
        ' 10V151" stroke="#fff" opacity=".5"/>' +
        a
          .map(
            (y, j) =>
              '<circle cx="' +
              X(j) +
              '" cy="' +
              Y(y) +
              '" r="' +
              (j === i ? 5 : j < m ? 2.6 : 0) +
              '" fill="#75eee2" stroke="#172b38"/>',
          )
          .join("") +
        '<circle cx="' +
        X(i) +
        '" cy="' +
        Y(b[i]) +
        '" r="4" fill="none" stroke="#ffc680" stroke-width="2"/>' +
        [0, 5, 11, 17]
          .map(
            (j) =>
              '<text x="' +
              X(j) +
              '" y="168" text-anchor="' +
              (j === 17 ? "end" : "middle") +
              '">' +
              date(j).replace("20", "’") +
              "</text>",
          )
          .join("") +
        a
          .map(
            (_, j) =>
              '<rect data-d="look/' +
              j +
              '" x="' +
              (X(j) - (w - 78) / 34) +
              '" y="5" width="' +
              (w - 78) / 17 +
              '" height="148" fill="transparent" style="cursor:pointer"><title>' +
              date(j) +
              " · " +
              fmt(a[j]) +
              " / forecast " +
              fmt(rolling[j]) +
              " / budget " +
              fmt(b[j]) +
              "</title></rect>",
          )
          .join("") +
        "</svg>"
      );
    }
    const exact = lens === "service" ? fmt : money;
    return (
      '<div class="lcGraph"><div class="bar"><small>' +
      (actual ? "Closed" : "Outlook") +
      " · " +
      date(i) +
      "</small><div>" +
      Object.entries(lenses)
        .map(([k, t]) => button(t, "lens/" + k, k === lens))
        .join(" ") +
      '</div></div><strong class="lcValue">' +
      exact(a[i]) +
      '</strong> <span class="' +
      (diff >= 0 ? "up" : "down") +
      '">' +
      (diff === 0
        ? "Level with"
        : delta(Math.abs(diff)) + (diff > 0 ? " above" : " below")) +
      ' opening budget</span><div class="lcLegend">━ Actual　<b style="color:#c6c5ff">··· Rolling forecast · ' +
      exact(rolling[i]) +
      "</b>　<span>– – Opening budget · " +
      exact(b[i]) +
      "</span></div>" +
      svg(650) +
      svg(330) +
      (i <= m
        ? '<p class="eventCaption"><b>' +
          esc(v.p.news[i][1]) +
          "</b> · " +
          (i < m ? esc(g.history[i].label) : "Decision pending") +
          "</p>"
        : "") +
      '<details class="plotHelp"><summary>Read the forecast and event marks</summary><p>Select a month on the chart or below. Each tick marks an announced decision. The budget stays fixed. For closed months the rolling line shows the forecast just before that decision. Future months use the latest committed policy. New events enter only when announced.</p></details>' +
      '<div class="bar"><label>Inspect month <select id="lcMonth">' +
      a
        .map((_, j) =>
          opt(j, date(j) + (j < m ? " · closed" : " · outlook"), j === i),
        )
        .join("") +
      "</select></label><span>" +
      {
        earnings: "Cumulative net earnings",
        cash: "Cash less emergency debt",
        service:
          "Cumulative bottles shipped ÷ requested · pp = percentage points",
      }[lens] +
      "</span></div></div>"
    );
  }
  function delayed(g, v, i) {
    if (!i) return "";
    return cached(g, "delay" + i, () => {
      let best = null;
      for (let j = 0; j < i; j++) {
        const history = g.history.slice(0, i + 1);
        history[j] = { changes: {} };
        const other = W.run(C.build(g, history), i + 1)[i];
        const delta = v.rows[i].profit - other.profit;
        if (delta && (!best || Math.abs(delta) > Math.abs(best.delta)))
          best = { j, delta };
      }
      if (!best) return "";
      return (
        '<p class="lcDelayed"><b>Still affecting this close · ' +
        date(best.j) +
        "</b><br>" +
        esc(g.history[best.j].label) +
        " had the largest delayed earnings effect this month. Earnings were " +
        money(Math.abs(best.delta)) +
        (best.delta > 0 ? " higher" : " lower") +
        " than in a replay without that month’s instructions, keeping later orders fixed. " +
        button("Follow the decision", "traceLearn/" + best.j) +
        "</p>"
      );
    });
  }
  const Coach = CellarCoach;
  let stress = 0,
    previewOpen = false;
  const shift = (x) => signed(x, n) + "%";
  function coachingBrief(g, v, m) {
    const r = v.rows[m],
      window = v.rows.slice(m, m + 3),
      low = window.reduce((a, b) =>
        a.b.cash - a.b.bridge < b.b.cash - b.b.bridge ? a : b,
      ),
      shortage = window
        .flatMap((x) => x.products.map((p) => ({ ...p, t: x.t })))
        .sort((a, b) => b.lost - a.lost)[0],
      done = v.rows.slice(0, m),
      earned = sum(done, (x) => x.profit),
      orders = sum(done, (x) => x.demand),
      shipped = sum(done, (x) => x.sold),
      future = sum(v.rows.slice(m, 18), (x) => x.demand),
      need = Math.max(0, Math.ceil(0.9 * (orders + future)) - shipped);
    const notes = [];
    if (low.b.bridge || low.b.cash < low.a.buffer)
      notes.push([
        "Cash comes under pressure in " + date(low.t),
        money(low.b.cash) +
          " cash and " +
          money(low.b.bridge) +
          " emergency debt at close. Check when invoices clear before committing to a purchase. Borrowing can lift cash without improving earnings.",
        "Finance",
        low.t,
      ]);
    if (shortage.lost)
      notes.push([
        wines[shortage.i].short + " is the largest projected shortage",
        n(shortage.lost) +
          " bottles could go unfilled in " +
          date(shortage.t) +
          ". " +
          (shortage.t === m
            ? "Bottling today releases next month. " +
              (g.world
                ? "Compare available spot stock under Operations with the margin you would keep."
                : "Check which customers get limited stock first.")
            : "Check mature wine and line slots before adding a buffer. Extra stock ties up cash."),
        "COGS",
        shortage.t,
      ]);
    if (m % 12 === 5)
      notes.push([
        "Fruit commits cash before it earns revenue",
        "Check the harvest outlook and tank space. Pinot and Chardonnay share September crush capacity. Rejected fruit still costs money.",
        "Finance",
        m + 3,
      ]);
    if (r.profit < 0)
      notes.push([
        "Find the source of the loss",
        money(r.gross) +
          " gross profit must cover " +
          money(r.gross - r.profit) +
          " of costs below gross profit. Check whether volume, unit margin or fixed costs explain the gap before discounting.",
        "Finance",
        m,
      ]);
    const lines = r.lines
      .filter((x) => x.sold)
      .map((x) => ({ ...x, unit: (x.revenue - x.cogs - x.fee) / x.sold }))
      .sort((a, b) => a.unit - b.unit);
    if (lines.length) {
      const x = lines[0];
      notes.push([
        "Check the least profitable channel and wine",
        wines[x.i].short +
          " through " +
          channels[x.c] +
          " contributes " +
          money(x.unit) +
          " per shipped bottle after product cost and fulfillment, before penalties and overhead. Would extra volume justify a lower price?",
        "COGS",
        m,
      ]);
    }
    return (
      '<section class="coachHint"><small>Where to look · incoming plan</small>' +
      notes
        .slice(0, 2)
        .map(
          ([h, t, k, j]) =>
            "<h3>" +
            h +
            "</h3><p>" +
            t +
            " " +
            button(k + " · " + date(j), "coach" + k + "/" + j) +
            "</p>",
        )
        .join("") +
      "<details><summary>What must happen to keep the job?</summary><p>" +
      (earned <= 0
        ? "To finish profitable, average at least " +
          money(Math.ceil((1 - earned) / (18 - m))) +
          " in net earnings per remaining month."
        : "You have earned " +
          money(earned) +
          " so far. Total remaining losses must stay below that amount to finish profitable.") +
      "</p><p>At forecast demand, you need " +
      n(need) +
      " of the next " +
      n(future) +
      " requested bottles to reach 90% overall." +
      (need > future
        ? " That is beyond the current demand forecast."
        : future
          ? " That means shipping " +
            pct(need / future) +
            " of remaining orders."
          : "") +
      "</p><p>You also need " +
      C.target(g) +
      " board points and no emergency balance at the June close or during handover.</p>" +
      button("Check all targets", "panel/Scorecard") +
      "</details></section>"
    );
  }
  function track(g, v, end = g.history.length) {
    const items = Coach.recordBook(g, v.rows, end);
    if (!items.length)
      return "<p>No settled calls yet. Compare these estimates with actual demand after next month closes.</p>";
    const err = (k) =>
      sum(items, (x) => Math.abs(x[k] - x.actual)) / items.length;
    return (
      '<details class="track"><summary>Who has been closer? · ' +
      items.length +
      " settled</summary><p>Average absolute miss in bottles. Smaller is closer. A short record is weak evidence.</p>" +
      table(
        ["House plan", "Sales", "Field", "Your plan"],
        [
          [
            ...["base", "sales", "field", "mine"].map((k) =>
              n(Math.round(err(k))),
            ),
          ],
        ],
      ) +
      table(
        ["Demand month", "Sales", "Field", "Your plan", "Requested"],
        items
          .slice()
          .reverse()
          .map((x) => [
            date(x.i + 1),
            n(x.sales),
            n(x.field),
            n(x.mine),
            n(x.actual),
          ]),
      ) +
      "<p>These estimates were made before the next event and any later price changes. A closer forecast does not guarantee a better margin.</p></details>"
    );
  }
  function stressView(g) {
    const base = Coach.forecast(g, null, stress),
      pick = Coach.forecast(g, g.draft, stress),
      m = g.history.length;
    return (
      "<p>" +
      date(m) +
      " through " +
      date(m + 2) +
      (m >= 16 ? " · includes handover" : "") +
      ". Both plans face the same demand assumption.</p>" +
      table(
        ["Three months", "Keep policy", "Your draft"],
        [
          ["Net earnings", money(base.earnings), money(pick.earnings)],
          ["Lowest cash less bridge", money(base.cash), money(pick.cash)],
          ["Missed bottles", n(base.lost), n(pick.lost)],
          ["Peak emergency debt", money(base.bridge), money(pick.bridge)],
        ],
      ) +
      "<p>Only announced events are included. The stress test changes noncontract demand after scheduling. It does not reveal future events or change the game.</p>"
    );
  }
  function advicePanel(g, v, d, next, s) {
    const a = Coach.recommend(g, d),
      m = g.history.length,
      history = Coach.recordBook(g, v.rows).slice(-6);
    const over = history.filter((x) => x.sales > x.actual).length,
      miss = history.length
        ? Math.round(sum(history, (x) => x.sales - x.actual) / history.length)
        : 0;
    const pitch =
      s.sales - s.field >= 10
        ? "“I want enough stock for the upside. If those inquiries convert, we’ll need it.”"
        : s.sales > 0
          ? "“I see room to grow orders. I’d like the cellar ready.”"
          : "“My pipeline looks softer. I’m reluctant to promise more.”";
    const move = a.packed - a.house.packed;
    return (
      '<div class="pitchNote"><b>Sales director</b> ' +
      pitch +
      "<p>" +
      (history.length
        ? "Sales overshot demand in " +
          over +
          " of the last " +
          history.length +
          " settled calls. On average, the forecast was " +
          (miss
            ? n(Math.abs(miss)) + " bottles " + (miss > 0 ? "high" : "low")
            : "on target") +
          "."
        : "No track record yet. Inquiries can fall through.") +
      "</p></div>" +
      '<div class="teamAdvice"><small>Operations recommendation</small><h3>' +
      (move > 0
        ? "Bottle an extra " + n(move) + " bottles"
        : move < 0
          ? "Bottle " + n(-move) + " fewer than the house plan"
          : "" +
            (a.k
              ? "Similar volume. Check the wine mix."
              : "Keep the house schedule") +
            "") +
      "</h3><p>We expect " +
      n(Coach.estimate(next, a.center)) +
      " requests next month. With stock and line limits, we would bottle <b>" +
      n(a.packed) +
      "</b> now.</p>" +
      "<p>" +
      (a.upLost < a.house.upLost
        ? "In the high-demand test, we can fill orders for " +
          n(a.house.upLost - a.upLost) +
          " more bottles. Check what happens to cash if orders fall short."
        : a.upLost > a.house.upLost
          ? "The tradeoff is " +
            n(a.upLost - a.house.upLost) +
            " more missed bottles in our high-demand test. Is that risk worth taking?"
          : move < 0
            ? "The smaller run commits less to bottling without increasing missed orders in our high-demand test. An unexpected order could still catch us short."
            : move > 0
              ? "Earlier bottling can shift work away from a busy month. Check the cost of holding stock if demand disappoints."
              : "The tested plans offer little reason to change total volume. New orders or a disruption could change that.") +
      "</p>" +
      "<details><summary>What the team may be missing</summary><p>Operations blends the house, Sales and field estimates, allowing for recent forecast errors. It tests eight adjustments to automatic bottling across three demand paths over four months. The central path counts twice.</p><p>The team values earnings, subtracts $3 per missed bottle and allows 2.5% of peak emergency borrowing for risk. These are planning preferences only. Your board may care more about service, cash or the next harvest. Future announcements are unknown.</p></details></div>"
    );
  }
  function longerView(g, v, i, end, headline = false) {
    const rows = cached(g, "trade" + i + "-" + end, () =>
      Coach.tradeoffs(g, v.rows, i, end),
    );
    const cards = rows
      .map((x) => {
        let title = "",
          priority = 0;
        if (x.months > 2 && x.early > 0 && x.profit < 0) {
          title = "You led after two months. The alternative pulled ahead.";
          priority = 6;
        } else if (x.months > 2 && x.early < 0 && x.profit > 0) {
          title = "You trailed after two months, then pulled ahead.";
          priority = 6;
        } else if (
          x.kind === "sales" &&
          x.profit > 0 &&
          g.history[i].read.sales > v.rows[i + 1].demand &&
          x.packed < 0
        ) {
          title = "Sales overshot. Restraint paid.";
          priority = 4;
        } else if (x.kind === "sales" && x.profit < 0 && x.sold < 0) {
          title = "Matching Sales would have filled more orders";
          priority = 4;
        } else if (x.kind === "pitch" && x.profit < 0 && x.stock > 0) {
          title = "More cash in finished stock, lower earnings";
          priority = 4;
        } else if (x.kind === "pitch" && x.profit > 0) {
          title = "Backing Sales earned more";
          priority = 3;
        } else if (x.kind === "lean" && x.profit < 0 && x.sold < 0) {
          title = "Lean stock cost you sales";
          priority = 5;
        } else if (x.kind === "stock" && x.profit > 0 && x.sold > 0) {
          title = "Extra inventory protected profitable orders";
          priority = 4;
        } else if (x.kind === "volume" && x.sold < 0 && x.profit > 0) {
          title = "You gave up volume and kept more profit";
          priority = 5;
        } else if (x.kind === "volume" && x.sold < 0 && x.profit < 0) {
          title = "The extra orders would have justified the discount";
          priority = 4;
        } else if (x.kind === "discount" && x.sold > 0 && x.profit < 0) {
          title = "More bottles, less profit";
          priority = 5;
        } else if (x.kind === "price" && x.profit < 0 && x.sold < 0) {
          title = "Holding out for price cost more than it earned";
          priority = 5;
        } else if (x.kind === "cut" && x.profit < 0) {
          title = "The marketing cut cost more than it saved";
          priority = 4;
        } else if (x.profit > 0 && x.stock < 0) {
          title = "Less stock, stronger earnings";
          priority = 2;
        } else if (x.profit < 0 && x.stock > 0) {
          title = "More stock, weaker earnings";
          priority = 2;
        } else
          title =
            x.profit > 0
              ? "Your approach earned more"
              : x.profit < 0
                ? "The alternative earned more"
                : "No earnings difference";
        return { ...x, title, priority };
      })
      .sort(
        (a, b) =>
          b.priority - a.priority || Math.abs(b.profit) - Math.abs(a.profit),
      );
    if (!cards.length) return "";
    if (headline)
      return date(i) + " · " + cards[0].title + " · Revisit decisions";
    const card = (x) =>
      "<h3>" +
      x.title +
      "</h3><p>Compared with " +
      x.label +
      ", your " +
      date(i) +
      " plan changed shipments by " +
      signed(x.sold, n) +
      " bottles and earnings by <b>" +
      signed(x.profit) +
      "</b> through " +
      date(end - 1) +
      ".</p>" +
      (x.months > 2
        ? "<p>First two closes · " +
          signed(x.early) +
          " earnings. Subsequent earnings · " +
          signed(x.profit - x.early) +
          ".</p>"
        : "") +
      "<p>Net sales " +
      signed(x.sales) +
      " · gross profit " +
      signed(x.gross) +
      " · ending cash " +
      signed(x.cash) +
      " · finished stock at cost " +
      signed(x.stock) +
      ".</p>";
    return (
      '<section class="longView"><small>Hindsight · ' +
      date(i) +
      " through " +
      date(end - 1) +
      "</small>" +
      card(cards[0]) +
      "<details><summary>Inspect the alternatives</summary>" +
      cards.slice(1).map(card).join("") +
      "<p>Each replay changes one policy or bottling assumption. Later explicit instructions and external draws stay fixed. Inherited settings and eligibility can change. All differences are your result minus the alternative. These comparisons overlap. The headline highlights reversals and tradeoffs, then earnings impact.</p>" +
      button("Replay from " + date(i), "retryLearn/" + i) +
      "</details></section>"
    );
  }

  function revisit(g, v) {
    const m = g.history.length;
    if (m < 2) return "";
    const j = Math.max(0, m - 5);
    return (
      '<details class="pastCalls"><summary>' +
      longerView(g, v, j, m, true) +
      "</summary><label>Compare through " +
      date(m - 1) +
      "<select data-history-month>" +
      g.history
        .slice(0, -1)
        .map((d, i) => opt(i, date(i) + " · " + esc(d.label), i === j))
        .join("") +
      '</select></label><div aria-live="polite">' +
      longerView(g, v, j, m) +
      "</div></details>"
    );
  }
  document.addEventListener("change", (e) => {
    if (!e.target.matches("[data-history-month]")) return;
    const g = db.game;
    e.target.closest("details").querySelector("summary").textContent =
      longerView(g, model(g), +e.target.value, g.history.length, true);
    e.target.parentElement.nextElementSibling.innerHTML = longerView(
      g,
      model(g),
      +e.target.value,
      g.history.length,
    );
  });
  function callPanel(g, v, m) {
    const d = g.draft,
      p = Coach.forecast(g, d),
      r = p.rows[0],
      next = p.rows[1],
      s = Coach.signals(g, m);
    const auto = r.products.filter((x) => r.a["batch" + x.i] < 0),
      desk = g.world && m < 17;
    const control = desk
      ? "<small>General manager’s call · " +
        date(m + 1) +
        '</small><h3>How much should we bottle?</h3><p>Compare next month’s order estimates. Your call adjusts automatic bottling today. Safety cover stays separate.</p><div class="reads">' +
        [
          ["House plan", 0],
          ["Sales desk", s.sales],
          ["Field reports", s.field],
        ]
          .map(
            ([label, x]) =>
              "<div>" +
              label +
              "<strong>" +
              n(Coach.estimate(next, x)) +
              "</strong>" +
              shift(x) +
              "</div>",
          )
          .join("") +
        "</div>" +
        track(g, v) +
        advicePanel(g, v, d, next, s) +
        '<label>My bottling decision<select id="gmCall">' +
        [
          ["", "Keep the house plan"],
          [
            "team",
            "Follow Operations · " +
              n(Coach.recommend(g, d).packed) +
              " bottles",
          ],
          ["sales", "Match Sales · " + shift(s.sales)],
          ["field", "Match field estimate · " + shift(s.field)],
          ...[-25, -15, -5, 5, 15, 25].map((x) => [
            String(x),
            "My call · " + shift(x),
          ]),
        ]
          .map(([k, t]) => opt(k, t, (d.call || "") === k))
          .join("") +
        "</select></label>" +
        "<p><b>" +
        n(
          Coach.estimate(
            next,
            d.call === "team"
              ? Coach.recommend(g, d).center
              : Coach.bias(g, m, d.call),
          ),
        ) +
        " bottles expected.</b> " +
        n(p.packed) +
        " scheduled now, " +
        signed(p.packed - Coach.forecast(g, Coach.choose(g, d, "")).packed, n) +
        " versus using the house estimate with the same instructions. " +
        (auto.length < 3
          ? "Manual orders and buffers override your call for " +
            r.products
              .filter((x) => !auto.includes(x))
              .map((x) => wines[x.i].short)
              .join(", ") +
            ". "
          : "") +
        "Existing stock, safety cover and line limits can leave output unchanged. Hotel commitments stay fixed.</p>"
      : "";
    return (
      '<section class="gmCall" id="callPanel">' +
      control +
      '<details id="stressPanel" ' +
      (previewOpen ? "open" : "") +
      '><summary>Stress-test my draft before closing</summary><label>Suppose demand runs<select id="stressDemand">' +
      [
        [-15, "15% below forecast"],
        [0, "As forecast"],
        [15, "15% above forecast"],
      ]
        .map(([k, t]) => opt(k, t, stress === k))
        .join("") +
      '</select></label><div id="stressResult">' +
      stressView(g) +
      "</div></details></section>"
    );
  }
  function callResult(g, v, i) {
    if (i < 1 || !g.history[i - 1].read) return "";
    const d = g.history[i - 1],
      x = d.read,
      r = cached(g, "judgment" + i, () => Coach.compare(g, v.rows, i - 1)),
      other = {
        sales: "matching Sales",
        team: "following Operations",
        house: "keeping the house schedule",
      }[r.benchmark];
    const yours = Math.abs(x.mine - r.actual),
      theirs = Math.abs(x.sales - r.actual);
    const verdict =
      d.call === "sales"
        ? "You backed Sales."
        : yours < theirs
          ? "Your estimate was closer than Sales."
          : yours > theirs
            ? "Sales was closer this time."
            : "You and Sales missed by the same amount.";
    return (
      '<section class="callResult"><small>Your ' +
      date(i - 1) +
      " call just settled</small><h3>" +
      verdict +
      "</h3>" +
      "<p>You planned for <b>" +
      n(x.mine) +
      "</b> bottles. Sales expected " +
      n(x.sales) +
      " and the field team expected " +
      n(x.field) +
      ". Customers requested <b>" +
      n(r.actual) +
      "</b> (" +
      signed(r.actual - x.mine, n) +
      " versus your estimate).</p><p>Compared with " +
      other +
      ", your plan changed two-month earnings by <b>" +
      signed(r.profit) +
      "</b>, shipments by " +
      signed(r.sold, n) +
      " bottles and ending cash by " +
      signed(r.cash) +
      ". " +
      (r.stock
        ? "Finished inventory changed by " + signed(r.stock) + " at cost."
        : !r.packed && !r.sold && !r.profit
          ? "The different assumption made no financial difference in this window. Check cover, overrides and capacity."
          : "") +
      "</p><details><summary>How the comparison works</summary><p>We replace only the bottling assumption from " +
      date(i - 1) +
      " and rerun both closes with the same external draws and later instructions. Results include real constraints. Subsequent events and your own pricing can also move demand. The board scores the business outcomes. There is no bonus for disagreeing.</p></details></section>"
    );
  }
  function surprise(g, v, i) {
    const r = v.rows[i],
      expected = cached(
        g,
        "expected" + i,
        () => W.run(C.build(g, g.history.slice(0, i), g.history[i]), i + 1)[i],
      );
    const gap = r.profit - expected.profit,
      vol = r.sold - expected.sold,
      unit = expected.sold ? expected.gross / expected.sold : 0;
    const effects = [
      [
        "Shipment volume at forecast gross profit per bottle",
        Math.round(vol * unit),
      ],
      [
        "Price, product mix and unit cost",
        r.gross - expected.gross - Math.round(vol * unit),
      ],
      [
        "Costs below gross profit",
        expected.gross - expected.profit - r.gross + r.profit,
      ],
    ].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    return (
      '<p class="expectation"><b>What surprised you?</b> · Your signed plan projected ' +
      money(expected.profit) +
      " for this month. Earnings came in " +
      (gap
        ? money(Math.abs(gap)) +
          (gap > 0 ? " above" : " below") +
          " that estimate."
        : "exactly on that estimate.") +
      (effects[0][1]
        ? " Biggest driver · " +
          effects[0][0] +
          " (" +
          signed(effects[0][1]) +
          ")."
        : "") +
      "</p><details><summary>Separate the forecast miss from the decision</summary>" +
      table(
        ["Earnings bridge", "Impact"],
        [
          ["Draft forecast", money(expected.profit)],
          ...effects.map(([k, x]) => [k, signed(x)]),
          ["<b>Actual</b>", money(r.profit)],
        ],
      ) +
      "<p>Customers requested " +
      n(r.demand) +
      " bottles versus " +
      n(expected.demand) +
      " expected. You shipped " +
      n(r.sold) +
      " versus " +
      n(expected.sold) +
      " expected. The volume calculation holds forecast gross profit per bottle fixed. If no sales were expected, the full gross profit change goes to mix and cost.</p></details>"
    );
  }

  function lesson(g, v) {
    const m = g.history.length,
      i = inspect < 0 ? Math.max(0, m - 1) : inspect;
    if (i >= m)
      return "<p>This outlook includes announced events and assumes you keep the incoming policy. Pending choices enter when you close. The opening forecast stays fixed so you can see how the vintage unfolds.</p>";
    const r = v.rows[i],
      replay = cached(g, "omit" + i, () => L.omit(g, i)),
      alt = replay[i],
      pre = cached(g, "pre" + i, () => L.run(g, g.history.slice(0, i)))[i];
    const diff = r.profit - alt.profit,
      change = r.profit - pre.profit;
    return (
      callResult(g, v, i) +
      revisit(g, v) +
      "<small>Close review · " +
      date(i) +
      "</small><h3>" +
      esc(g.history[i].label) +
      "</h3><p>Monthly earnings were <b>" +
      money(r.profit) +
      "</b>, " +
      (change === 0
        ? "in line with the incoming forecast"
        : money(Math.abs(change)) +
          (change > 0 ? " above" : " below") +
          " the incoming forecast") +
      ". You shipped " +
      n(r.sold) +
      " of " +
      n(r.demand) +
      " bottles.</p>" +
      surprise(g, v, i) +
      "<p><b>What did your orders change?</b> Compared with keeping the incoming policy under the same conditions, this month’s instructions changed earnings by <b>" +
      signed(diff) +
      "</b>, shipments by <b>" +
      signed(r.sold - alt.sold, n) +
      "</b> bottles and closing cash by <b>" +
      signed(r.b.cash - alt.b.cash) +
      "</b>.</p>" +
      (i + 1 < m
        ? "<p><b>Later impact through " +
          date(m - 1) +
          "</b> · " +
          signed(
            sum(v.rows.slice(i + 1, m), (x) => x.profit) -
              sum(replay.slice(i + 1, m), (x) => x.profit),
          ) +
          " in additional earnings after the decision month, keeping later instructions fixed. " +
          button("Inspect the replay", "traceLearn/" + i) +
          "</p>"
        : "") +
      delayed(g, v, i) +
      "<details><summary>Explain the earnings gap</summary><p>The opening line is January’s original plan. The incoming forecast uses everything known just before this decision. Both can differ from the close.</p><p>Incoming monthly forecast " +
      money(pre.profit) +
      " · change under unchanged policy " +
      signed(alt.profit - pre.profit) +
      " · effect of your instructions " +
      signed(diff) +
      " = " +
      money(r.profit) +
      ".</p><p>Compared with unchanged policy, gross profit moved " +
      signed(r.gross - alt.gross) +
      " and costs below gross profit moved " +
      signed(r.gross - r.profit - (alt.gross - alt.profit)) +
      ". Later effects can differ.</p>" +
      button("Trace later effects", "traceLearn/" + i) +
      " " +
      button("Replay from " + date(i), "retryLearn/" + i) +
      "</details>"
    );
  }
  function teamBrief(g, v) {
    const m = g.history.length,
      r = v.rows[m],
      ahead = v.rows.slice(m, m + 3),
      peak = Math.max(...ahead.map((x) => x.b.bridge)),
      lost = sum(ahead, (x) => x.lost);
    const p = r.products
      .slice()
      .sort(
        (a, b) =>
          b.lost - a.lost ||
          a.fg / Math.max(1, a.demand) - b.fg / Math.max(1, b.demand),
      )[0];
    const flags = L.gates(g, v).filter((x) => !x).length;
    const voices = [
      [
        peak ? 5 : r.operating < 0 ? 2 : 0,
        "CFO",
        money(r.operating) +
          " operating cash this month. " +
          (peak
            ? "Emergency borrowing could reach " +
              money(peak) +
              " within three months."
            : "No emergency balance projected over the next three months.") +
          " When do invoices turn into cash?",
        "Finance",
      ],
      [
        lost ? 4 : 0,
        "Sales director",
        n(lost) +
          " unfilled bottles projected over three months. How much demand can the cellar actually serve?",
        "Ledger",
      ],
      [
        p.lost ? 3 : 1,
        "Winemaker",
        wines[p.i].short +
          " could finish this month with " +
          n(p.fg) +
          " ready and " +
          n(p.lost) +
          " bottles of unmet demand. What will be ready before the next sales peak?",
        "Ledger",
      ],
      [
        r.outside || r.capex ? 3 : 0,
        "Operations",
        n(r.inside) +
          " bottles on our line and " +
          n(r.outside) +
          " on mobile equipment this month. Capital spending is " +
          money(r.capex) +
          ". What capacity will we need later?",
        "Finance",
      ],
      [
        flags ? 2 : 0,
        "Board chair",
        flags
          ? flags +
            " renewal condition" +
            (flags === 1 ? " is" : "s are") +
            " at risk on current policy. Which gap will take longest to close?"
          : "All four conditions look achievable on current policy. How much room is there for a surprise?",
        "Scorecard",
      ],
    ].sort((a, b) => b[0] - a[0]);
    if (g.world) {
      const rel = v.p.relationships,
        low = Math.min(...ahead.map((z) => z.b.cash - z.b.bridge)),
        room = r.capacity - r.inside;
      const perspectives = {
        CFO: [
          "I want room for a late payment. Our lowest projected three-month cash cushion is " +
            money(low) +
            ".",
          "Before we borrow, compare " +
            money(r.b.ar) +
            " outstanding with " +
            money(r.b.ap) +
            " owed at month end.",
        ],
        "Sales director": [
          "I’m protecting repeat orders. Buyer trust is " +
            Math.round(rel.trust) +
            "/100. We could miss " +
            n(lost) +
            " bottles in three months.",
          "I see " +
            n(r.demand) +
            " bottles of demand this month. Test a range of roughly " +
            n(Math.round(0.92 * r.demand)) +
            "–" +
            n(Math.round(1.08 * r.demand)) +
            " before relying on that volume. This is a sensitivity range.",
        ],
        Winemaker: [
          "I’m watching " +
            wines[p.i].short +
            ". We expect " +
            n(p.fg) +
            " ready at close and " +
            n(p.wait) +
            " awaiting release. Check the vintage mix before discounting.",
          "I can’t ship bulk wine. " +
            wines[p.i].short +
            " has " +
            n(Math.floor(p.mature / 780)) +
            " mature bottle equivalents at close. What can we release in time?",
        ],
        Operations: [
          "Line wear is " +
            Math.round(rel.wear) +
            "/100. Service costs cash now. An outage could cost us a release window.",
          "We project " +
            n(room) +
            " unused line slots and " +
            n(r.outside) +
            " mobile bottles. Check whether equipment or available wine limits output.",
        ],
        "Board chair": [
          flags
            ? "I see " +
              flags +
              " renewal conditions at risk. Which one will take longest to repair?"
            : "The current outlook clears our targets. What would break it?",
          "I’ll judge the December handover too. The projected emergency balance peaks at " +
            money(v.h.peak) +
            " after your term.",
        ],
      };
      for (const x of voices) {
        x[2] = perspectives[x[1]][V.draw(g.seed, m, x[1]) < 0.5 ? 0 : 1];
        if (x[1] === "Winemaker") x[3] = "COGS";
      }
    }
    const voice = ([, who, t, link]) =>
      "<p><b>" +
      who +
      "</b> · " +
      t +
      " " +
      button(link, "panel/" + link) +
      "</p>";
    return (
      "<small>Management briefing · " +
      date(m) +
      " outlook</small>" +
      voices.slice(0, 2).map(voice).join("") +
      "<details><summary>Hear the other three perspectives</summary>" +
      voices.slice(2).map(voice).join("") +
      "</details>"
    );
  }
  function classroom(g, v) {
    const m = g.history.length;
    return (
      '<section id="learning" tabindex="-1">' +
      (m < 18
        ? '<div class="bar lcNext"><b>' +
          esc(news(g, m)[1]) +
          "</b>" +
          button("Make " + date(m) + " decision ↓", "nextBrief", true) +
          "</div>"
        : "") +
      '<div class="lcSplit"><div id="lcHistory">' +
      plot(g, v) +
      '<div class="lcNote">' +
      lesson(g, v) +
      '</div></div><div class="lcNote">' +
      targetsView(g, v) +
      (m < 18
        ? teamBrief(g, v)
        : button("Review my decisions", "debrief", true)) +
      "</div></div>" +
      (m < 18
        ? button("Go to " + date(m) + " decision ↓", "nextBrief", true)
        : "") +
      "</section>"
    );
  }
  function judgmentReview(g, v) {
    const items = Coach.recordBook(g, v.rows);
    if (!items.length) return "";
    const rows = cached(g, "careerCalls", () =>
      items.map(({ i, call }) => {
        const r = Coach.compare(g, v.rows, i);
        return [
          date(i),
          call === "team"
            ? "Operations"
            : call === "sales"
              ? "Sales"
              : call === "field"
                ? "Field"
                : call
                  ? shift(+call)
                  : "House",
          { sales: "Sales", team: "Operations", house: "House" }[r.benchmark],
          signed(r.profit),
          signed(r.sold, n),
          signed(r.cash),
        ];
      }),
    );
    return (
      "<h3>When did your judgment pay off?</h3>" +
      revisit(g, v) +
      track(g, v) +
      "<details><summary>Compare the financial effects of each call</summary><p>Each row compares your plan with the alternative over the decision month and the following close. The windows overlap, so the differences cannot be added.</p>" +
      table(
        [
          "Decision",
          "Your call",
          "Compared with",
          "Earnings Δ",
          "Shipped Δ",
          "Ending cash Δ",
        ],
        rows,
      ) +
      "</details>"
    );
  }
  function recognition(g, v) {
    return L.honors(g, v)
      .map(
        ([name, why]) =>
          '<p class="lcHonor"><b>◆ ' + name + "</b> · " + why + "</p>",
      )
      .join("");
  }
  function debrief(g, v) {
    const effects = cached(g, "effects", () => L.effects(g, v)),
      ranked = effects.slice().sort((a, b) => b.points - a.points);
    const best = ranked[0],
      worst = ranked.at(-1);
    const line = (x) =>
      "<b>" +
      date(x.i) +
      " · " +
      esc(x.label) +
      "</b><p>" +
      signed(x.points, n) +
      " board points · " +
      signed(x.profit) +
      " total earnings · " +
      signed(x.fill, n) +
      " percentage points shipped · " +
      signed(x.cash) +
      " ending cash.</p><p>Of that earnings difference, " +
      signed(x.now) +
      " came in the decision month and " +
      signed(x.profit - x.now) +
      " came later.</p>" +
      button("Trace in ledger", "traceLearn/" + x.i) +
      " " +
      button("Replay from " + date(x.i), "retryLearn/" + x.i);
    const d = $("learningDialog");
    d.innerHTML =
      CellarControls.bar("Close performance review")+'<div class="bar"><small>Executive performance review</small>' +
      '</div><h2 id="reviewTitle">What moved the result?</h2>' +
      targetsView(g, v) +
      (g.world
        ? "<p><b>" +
          V.climate(g)[0] +
          "</b> · " +
          signed((Math.round(v.total * 10) - C.reference(g)) / 10, n) +
          " board points versus keeping the incoming policy throughout the same vintage.</p>"
        : "") +
      "<p>Board score " +
      signed(Math.round(v.total * 10) / 10 - C.target(g), n) +
      " points versus target · " +
      money(v.s.profit) +
      " net earnings · " +
      n(v.s.lost) +
      " missed bottles. " +
      (v.s.fill < 0.9
        ? "At the same demand, " +
          n(Math.ceil((9 * (v.s.sold + v.s.lost)) / 10) - v.s.sold) +
          " more bottles would have met the shipping target."
        : "") +
      "</p>" +
      recognition(g, v) +
      judgmentReview(g, v) +
      "<p>Each comparison reruns this vintage without one month’s instructions. The incoming policy continues, later explicit orders stay fixed and inherited settings can change. The same external draws apply, but eligibility and risk can change. Later instructions are replayed as recorded, even if a different manager might have responded differently. Differences overlap. Do not add them together.</p>" +
      (best.points > 0.004
        ? "<h3>Largest lift to your board score</h3>" + line(best)
        : "<p>No single month lifted the score by 0.01 points or more against unchanged policy.</p>") +
      (worst.points < -0.004
        ? "<h3>Largest drag on your board score</h3>" + line(worst)
        : "<p>No material single-month drag on the board score.</p>") +
      "<h3>Explore all 18 decisions</h3><p>Replaying saves this run in Strategies. Keep the same vintage and try a different choice.</p>" +
      effects
        .map(
          (x) =>
            "<details><summary>" +
            date(x.i) +
            " · " +
            signed(x.points, n) +
            " pts</summary>" +
            line(x) +
            "</details>",
        )
        .join("");
    d.showModal();
    d.scrollTop = 0;
  }

  function inbox(g, v, m) {
    if (m === 18)
      return (
        card(
          "Mandate complete",
          '<p><a class="exitPortfolio" href="index.html#lab">← Exit to portfolio</a> · Your results remain in this browser when local saving is available.</p>' + resultBody(v, g) +
            '<div class="row">' +
            button("View board decision", "ceremony", true) +
            button("Compare strategies", "panel/Strategies") +
            button("Replay this vintage", "same") +
            button("New career", "shuffle") +
            "</div><p>Replaying retains this contract. A new career starts at contract one. Both save this run.</p>",
        ) +
        classroom(g, v) +
        financials(g, v, m, false) +
        scorecard(v, m)
      );
    const [from, title, body, , ...choices] = news(g, m),
      x = v.rows[m],
      last = v.rows[m - 1];
    let lastClose = last
      ? card(
          "Close report · " + date(m - 1),
          "<b>" +
            esc(g.history[m - 1].label) +
            "</b><p>" +
            money(last.profit) +
            " net earnings · " +
            money(last.operating) +
            " operating cash · " +
            n(last.lost) +
            " missed bottles.</p><p>" +
            last.warnings.join(" ") +
            "</p>" +
            "<details><summary>Department reports</summary><p><b>Sales</b> · " +
            n(last.sold) +
            " of " +
            n(last.demand) +
            " bottles shipped. " +
            money(last.b.ar) +
            " still to collect.</p><p><b>Cellar</b> · " +
            last.products
              .map(
                (p, i) =>
                  wines[i].short +
                  " " +
                  n(p.packed) +
                  " bottled, " +
                  n(p.fg) +
                  " ready",
              )
              .join(" · ") +
            ".</p><p><b>Finance</b> · " +
            money(last.b.cash) +
            " cash, " +
            money(last.b.ap) +
            " payable and " +
            money(last.b.bridge) +
            " emergency borrowing outstanding.</p>" +
            (last.products.some((p) => p.fruit)
              ? "<p><b>Growers</b> · " +
                n(sum(last.products, (p) => p.fruit - p.rejected)) +
                " kg accepted, " +
                n(sum(last.products, (p) => p.rejected)) +
                " kg rejected.</p>"
              : "") +
            "</details>" +
            button("Trace an earlier decision", "panel/Ledger"),
        )
      : "";
    return (
      '<div class="seasonGrid" id="nextBrief" tabindex="-1"><div>' +
      card(
        title,
        "<small>" +
          from +
          " / " +
          date(m) +
          '</small><p class="brief">' +
          body +
          '</p><div class="question"><b>Before you decide</b><p>' +
          V.questions[news(g, m)[3]] +
          "</p>" +
          button("View trend", "trend") +
          button("Inspect financial statements", "panel/Finance") +
          "</div>" +
          coachingBrief(g, v, m) +
          "<h3>Choose a response</h3><p>" +
          (m < 17
            ? "Select a response to see the competing demand estimates and make your own bottling call. "
            : "") +
          "You can change your mind until you close the month.</p>" +
          join(
            orderedChoices(choices, m, g.seed).map(
              ([[s, a], i]) =>
                '<button class="choice ' +
                (g.draft?.id === i ? "chosen" : "") +
                '" data-d="pick/' +
                i +
                '" aria-pressed="' +
                (g.draft?.id === i) +
                '"><b>' +
                s +
                "</b><span>" +
                (g.world && a.initiative
                  ? esc(
                      m % 12 === 5
                        ? "June commitment · change the mix under Growers."
                        : a.preventive
                          ? "Service decision"
                          : Object.keys(a).length > 1
                            ? "Operating policy · review team overrides below."
                            : "One-time decision · effects may continue.",
                    )
                  : describe({ changes: a })) +
                "</span></button>" +
                (g.draft?.id === i
                  ? callPanel(g, v, m) +
                    '<div class="row nextSteps">' +
                    button("Brief teams ↓", "briefTeams") +
                    button("Bottling orders ↓", "visitCellar") +
                    button("Review ↓", "reviewDraft") +
                    "</div>"
                  : ""),
            ),
          ) +
          (g.draft
            ? '<button class="reviewJump" data-d="reviewDraft">Review and close ↓</button>'
            : "") +
          teamsPanel(g, m) +
          cellar(g, m) +
          (g.draft
            ? '<div class="item" id="finalOrders" tabindex="-1"><small>Final instructions · review before closing</small><h3>' +
              esc(g.draft.label) +
              "</h3><p>" +
              describe(g.draft) +
              (g.world && m < 17
                ? "</p><p>" + button("Review my demand call", "returnCall")
                : "") +
              (Object.values(g.draft.teams || {}).some(Boolean) ||
              Object.values(g.draft.orders || {}).some(Boolean)
                ? "</p><p>Includes separate team instructions. Where they overlap, the instructions shown here take priority."
                : "") +
              "</p>" +
              button("Close " + date(m) + " and advance →", "advance", true) +
              "</div>"
            : "") +
          "<p>Review the combined instructions before closing. Results appear after the month closes.</p>",
      ) +
      lastClose +
      "</div><div>" +
      financials(g, v, m, false) +
      card(
        "Operating outlook · " + date(m),
        "<p>Incoming policy, before your decision. Compare these estimates with the next close.</p>" +
          table(
            ["Orders", "Shipped", "Line output", "Mobile output", "Line slots"],
            [[x.demand, x.sold, x.inside, x.outside, x.capacity].map(n)],
          ) +
          "<p>" +
          x.warnings.join(" ") +
          "</p>",
      ) +
      "</div></div>" +
      card(
        "Supply outlook · " + date(m),

        table(
          [
            "Wine",
            "Ready bottles",
            "On hold",
            "Mature L",
            "Total bulk L",
            "Lost orders",
            "Fruit due kg",
          ],
          x.products.map((z, i) => [
            wines[z.i].short,
            n(z.fg),
            n(z.wait),
            n(z.mature / 1000),
            n(z.bulk / 1000),
            n(z.lost),
            n(z.fruit),
          ]),
        ) +
          table(
            ["Signed fruit", "Delivery", "Metric tons", "Committed cost"],
            x.contracts.map((z) => [
              wines[z.i].short,
              date(z.due),
              z.tons,
              money(z.price * z.tons),
            ]),
          ),
      )
    );
  }
  function strategies(g, v, m) {
    const saves = db.saves,
      idx =
        compareSave >= 0 && compareSave < saves.length
          ? compareSave
          : saves.length - 1,
      chosen = saves[idx];
    const label = (z, i) =>
      "#" +
      (i + 1) +
      " · " +
      displaySave(z) +
      " · " +
      seasonName(z.game) +
      " · " +
      z.game.history.length +
      "/18";
    const list = saves.map((z, i) => [z, i]).reverse();
    let compare =
      "<p>Save a starting point, try another decision and return here to compare the two runs.</p>";
    if (chosen) {
      const other = chosen.game,
        k = Math.min(m, other.history.length),
        same =
          (g.seed || 0) === (other.seed || 0) &&
          C.cycle(g) === C.cycle(other) &&
          g.world === other.world &&
          JSON.stringify(g.carry) === JSON.stringify(other.carry);
      compare =
        '<label>Compare your current run with<select id="compareSave">' +
        list.map(([z, i]) => opt(i, label(z, i), i === idx)).join("") +
        "</select></label>" +
        (same
          ? ""
          : '<p class="different">Different vintages. Market and harvest conditions can also explain these differences.</p>');
      if (k) {
        const alt = model(other),
          a = W.summary(v.rows.slice(0, k)),
          b = W.summary(alt.rows.slice(0, k));
        let first = g.history.slice(0, k).findIndex((d, i) => {
          const x = d.changes,
            y = other.history[i].changes;
          return [...new Set([...Object.keys(x), ...Object.keys(y)])].some(
            (key) => x[key] !== y[key],
          );
        });
        const data = [
          ["Total earnings", a.profit, b.profit],
          ["Ending cash", a.cash, b.cash],
          ["Lowest cash", a.low, b.low],
          ["Orders filled", a.fill, b.fill, pct],
          ["Inventory at cost", a.inv, b.inv],
          ["Emergency debt", v.rows[k - 1].b.bridge, alt.rows[k - 1].b.bridge],
        ];
        if (k === 18)
          data.push(
            ["Handover net cash¹", v.h.netCash, alt.h.netCash],
            [
              "Board score",
              C.verdict(v.rows).mark,
              C.verdict(alt.rows).mark,
              n,
            ],
          );
        compare +=
          "<p><b>Through " +
          date(k - 1) +
          "</b> · Comparing the first " +
          k +
          " month" +
          (k === 1 ? "" : "s") +
          " of each run. Later months and drafts are excluded.</p>" +
          (first < 0
            ? "<p>The recorded instructions match through this month.</p>"
            : "<p><b>First different decision · " +
              date(first) +
              "</b><br>Current · " +
              esc(g.history[first].label) +
              " · " +
              describe(g.history[first]) +
              "<br>Saved · " +
              esc(other.history[first].label) +
              " · " +
              describe(other.history[first]) +
              "</p>") +
          table(
            ["Measure", "Current", "Saved", "Current − saved"],
            data.map(([name, x, y, f = dollars]) => [
              name,
              f(x),
              f(y),
              x === y
                ? "—"
                : (x > y ? "+" : "") +
                  (f === pct ? n((x - y) * 100) + " pp" : f(x - y)),
            ]),
          ) +
          (k === 18
            ? "<p>¹ Forecast after six handover months. Board outcomes · " +
              C.verdict(v.rows).tier +
              " versus " +
              C.verdict(alt.rows).tier +
              ".</p>"
            : "") +
          "<p>Differences include every decision through the shared month. Use Finance to isolate one past choice.</p>";
      } else
        compare +=
          "<p>Both runs need at least one closed month. Resume a saved draft to continue playing.</p>";
      compare += button("Resume this saved run", "resume/" + idx);
    }
    return (
      '<div class="strategyTools">' +
      card(
        "Save this point",
        '<p>Keep your decisions and pending response in this browser. You can return here after trying another approach.</p><form id="save"><label>Name this save<input name="name" required maxlength="48" placeholder="Before changing payment terms"></label><button class="primary">Save current run</button></form>',
      ) +
      card(
        "Try a different decision",
        m
          ? '<p>Return to the start of a month with the same information. Your current run is saved automatically.</p><label>Return to<select id="rewind">' +
              dateOptions(0, m, Math.max(0, m - 1)) +
              "</select></label>" +
              button("Replay from this month", "replay")
          : "<p>Close a month to replay its decision. Use Play again to start a new vintage.</p>",
      ) +
      "</div>" +
      card("Compare runs", compare, "compareRuns") +
      card(
        "Saved games",
        saves.length
          ? "<p>Resuming automatically saves your current run. Newest saves appear first.</p>" +
              list
                .map(
                  ([z, i]) =>
                    '<div class="saveRow"><div><b>' +
                    displaySave(z) +
                    "</b><br>" +
                    seasonName(z.game) +
                    " · " +
                    z.game.history.length +
                    " of 18 closed" +
                    (z.game.draft ? " · Pending response" : "") +
                    "</div><div>" +
                    button("Compare", "compare/" + i) +
                    button("Resume", "resume/" + i) +
                    button("Delete", "delete/" + i) +
                    "</div></div>",
                )
                .join("")
          : "<p>Your named saves and automatic backups will appear here.</p>",
      )
    );
  }
  // Opening stock includes releases due this month, before purchases or shipments.
  // A closed snapshot instead reflects holds at the end of that month.
  let stockView = "now";
  function inventory(g, v, m) {
    const options = [
      [
        "now",
        m < 18 ? date(m) + " · opening stock" : "Final close · " + date(17),
      ],
      ...(m < 18 ? [["plan", date(m) + " · projected close"]] : []),
      ...Array.from({ length: m }, (_, j) => [
        String(m - 1 - j),
        date(m - 1 - j) + " · closed",
      ]),
      ...(m ? [["start", "Contract opening · " + date(0)]] : []),
    ];
    if (!options.some(([key]) => key === stockView)) stockView = "now";
    const opening = stockView === "start" || (stockView === "now" && m < 18);
    const planned = stockView === "plan";
    const t =
      stockView === "start"
        ? 0
        : stockView === "now"
          ? Math.min(m, 17)
          : planned
            ? m
            : +stockView;
    const rows =
      planned && g.draft
        ? W.run(C.build(g, g.history, g.draft), m + 1)
        : v.rows;
    const lots = opening
      ? t
        ? rows[t - 1].lots
        : (v.p.initial || W.opening()).lots
      : rows[t].lots;
    const liters = (q) =>
      (q / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });
    const total = (xs, bulk, ready) =>
      sum(xs, (l) =>
        (l.stage === "bulk") === bulk && l.ready <= t === ready ? l.q : 0,
      );
    const units = (xs) => [
      n(total(xs, false, true)),
      n(total(xs, false, false)),
      liters(total(xs, true, true)),
      liters(total(xs, true, false)),
    ];
    const heads = [
      "Wine",
      "Ship now · btls",
      "Held · btls",
      "Bottle now · L",
      "Aging · L",
    ];
    const byWine = wines.map((_, i) =>
      lots.filter((l) => l.i === i && l.q > 0),
    );
    return card(
      "Wine inventory",
      '<label>Inventory date<select id="stockView">' +
        options.map(([k, label]) => opt(k, label, k === stockView)).join("") +
        "</select></label>" +
        "<p>" +
        (opening
          ? "On hand before purchases, bottling and shipments. Includes releases due this month."
          : planned
            ? "Forecast after this month’s activity under " +
              (g.draft ? "your pending decisions." : "the incoming policy.") +
              " Orders and output can change."
            : "Stock remaining at this close. Newly bottled wine is still on hold.") +
        "</p>" +
        '<div class="stockSummary">' +
        table(heads, [
          ...byWine.map((xs, i) => [wines[i].short, ...units(xs)]),
          ["<b>All wines</b>", ...units(lots)],
        ]) +
        "</div>" +
        "<p>Only released bottles can ship. Mature bulk can be bottled if line capacity allows. Each bottle uses 0.78 L and ships no earlier than the following month.</p>" +
        '<div class="stockWines">' +
        byWine
          .map((xs, i) => {
            const possible = sum(xs, (l) =>
              l.stage === "bulk" && l.ready <= t ? Math.floor(l.q / 780) : 0,
            );
            return (
              "<section><h3>" +
              wines[i].name +
              "</h3><p><b>" +
              n(total(xs, false, true)) +
              "</b> bottles available · <b>" +
              n(possible) +
              "</b> more possible from mature bulk before line limits</p>" +
              (xs.length
                ? table(
                    ["Vintage", "On hand", "Availability"],
                    xs
                      .slice()
                      .sort((a, b) => a.v - b.v || a.ready - b.ready)
                      .map((l) => {
                        const bulk = l.stage === "bulk",
                          ready = l.ready <= t;
                        return [
                          l.v,
                          bulk ? liters(l.q) + " L" : n(l.q) + " btls",
                          ready
                            ? "<b>" +
                              (bulk ? "Bottle now" : "Ship now") +
                              "</b>"
                            : (bulk ? "Bottle " : "Ship ") + date(l.ready),
                        ];
                      }),
                  )
                : "<p>No stock on hand.</p>") +
              "<details><summary>Carrying value · " +
              money(sum(xs, (l) => l.cost)) +
              "</summary>" +
              table(
                ["Vintage", "Lot", "Value"],
                xs.map((l) => [
                  l.v,
                  l.stage === "bulk" ? liters(l.q) + " L" : n(l.q) + " btls",
                  money(l.cost),
                ]),
              ) +
              "</details></section>"
            );
          })
          .join("") +
        "</div><p>Each row is a lot. An older vintage disappears from the current list when it runs out. Select an earlier close to see it again.</p>" +
        (g.draft && m < 18 ? button("Return to bottling orders", "backToBottling", true) + " " : "") + button("Back to Inbox", "panel/Inbox") +
        " " +
        button("Review COGS", "panel/COGS"),
    );
  }
  function show() {
    $("pitch").hidden = mode !== "challenge" || db.game.history.length > 0;
    $("planner").hidden = mode !== "planner";
    $("desk").hidden = mode === "planner";
    for (let b of $("modes").children)
      b.classList.toggle("primary", b.dataset.d === mode);
    if (mode === "planner") return;
    if (mode === "risk") {
      riskPage();
      return;
    }
    try {
      if (localStorage.getItem(storage) !== lastStored) {
        conflict = true;
        persist = false;
      } else if (!conflict) {
        const value = JSON.stringify(db);
        localStorage.setItem(storage, value);
        lastStored = value;
        persist = true;
      }
    } catch {
      persist = false;
    }
    let g = db.game,
      m = g.history.length,
      v = model(g);
    $("desk").innerHTML =
      '<div class="bar"><small>' +
      "Contract " +
      C.cycle(g) +
      " / " +
      m +
      " of 18 closed / " +
      (m === 18 ? "Handover" : date(m)) +
      '</small><span class="note">' +
      (conflict
        ? "Another tab changed this career. Reload to use its save. Further moves here are session only."
        : persist
          ? "Saved in this browser"
          : "Storage unavailable · session only") +
      "</span></div>" +
      meter(m / 18) +
      worldPanel(g, v) +
      careerPanel(g) +
      '<div class="row sub">' +
      join(
        [
          "Inbox",
          "Inventory",
          "Finance",
          "COGS",
          "Scorecard",
          "Ledger",
          "Strategies",
        ].map((s) => button(s, "panel/" + s, panel === s)),
      ) +
      '</div><div class="closeNotice" role="status">' +
      msg +
      "</div>" +
      (panel === "Inbox"
        ? m === 18
          ? ""
          : classroom(g, v)
        : panel === "Inventory" || panel === "Finance" || panel === "COGS"
          ? ""
          : m
            ? healthStrip(v, m)
            : '<div class="mandate"><strong>Win the board’s mandate</strong><p>' +
              rules(db.game) +
              "</p>" +
              button("Scoring rules", "panel/Scorecard") +
              " " +
              button("Change vintage", "panel/Strategies") +
              "</div>") +
      {
        Inbox: () => inbox(g, v, m),
        Inventory: () => inventory(g, v, m),
        Finance: () => financials(g, v, m, true),
        COGS: () =>
          WineCosts.render(
            v.rows,
            period < 0 ? Math.max(0, m - 1) : period,
            true,
            offset(g),
          ) + button("View financial statements", "panel/Finance"),
        Scorecard: () => (m === 18 ? scorecard(v, m) : mandate(v, m)),
        Ledger: () => ledger(v, m),
        Strategies: () => strategies(g, v, m),
      }[panel]();
  }
  $("desk").addEventListener("change", (e) => {
    if (e.target.id === "stockView") {
      stockView = e.target.value;
      show();
      $("stockView").focus({ preventScroll: true });
      return;
    }
    if (e.target.id === "gmCall") {
      const g = db.game;
      g.draft = Coach.choose(g, g.draft, e.target.value);
      const opened = [
        ...document.querySelectorAll("details[data-team][open]"),
      ].map((d) => d.dataset.team);
      previewOpen = $("stressPanel").open;
      show();
      for (const k of opened)
        document.querySelector('details[data-team="' + k + '"]').open = true;
      $("gmCall").focus({ preventScroll: true });
      $("gmCall").scrollIntoView({ block: "nearest" });
      return;
    }
    if (e.target.id === "stressDemand") {
      stress = +e.target.value;
      $("stressResult").innerHTML = stressView(db.game);
      return;
    }
    if (e.target.id === "costMonth" || e.target.matches("[data-cost-span]")) {
      const month = e.target.id === "costMonth";
      if (month) period = Number(e.target.value);
      else WineCosts.setSpan(e.target.value, true);
      show();
      document
        .querySelector(month ? "#costMonth" : "#desk [data-cost-span]")
        .focus({ preventScroll: true });
      return;
    }
    if (e.target.matches("[data-order]"))
      return adjust(e.target.id, e.target.dataset.order, e.target.value, true);
    if (e.target.matches("[data-policy]"))
      return adjust(
        e.target.id,
        e.target.dataset.policy,
        e.target.value,
        false,
      );
    const id = e.target.id;
    if (id === "lcMonth") {
      inspect = +e.target.value;
      refreshLearning();
      $("lcMonth").focus({ preventScroll: true });
      return;
    }
    if ($("trendDrawer")) trendOpen = $("trendDrawer").open;
    if (id === "columnMode" && e.target.value === "replay") trendOpen = true;
    if (id === "compareSave" || id === "columnMode") {
      if (id === "compareSave") compareSave = +e.target.value;
      else useReplay = e.target.value === "replay";
      show();
      $(id).focus({ preventScroll: true });
      return;
    }
    if (!["inspectMonth", "traceMonth", "metricLine"].includes(id)) return;
    if (id === "inspectMonth") period = +e.target.value;
    if (id === "traceMonth") traceMonth = +e.target.value;
    if (id === "metricLine") {
      seriesKey = e.target.value;
      if (seriesKey.includes(":")) statementTab = +seriesKey.split(":")[0];
    }
    refreshChart();
    $(id).focus({ preventScroll: true });
  });
  function refreshLearning() {
    const g = db.game,
      v = model(g);
    $("lcHistory").innerHTML =
      plot(g, v) + '<div class="lcNote">' + lesson(g, v) + "</div>";
  }
  function refreshChart() {
    if (panel !== "Inbox") {
      show();
      return;
    }
    const g = db.game;
    document.querySelector(".financeChart").outerHTML = financials(
      g,
      model(g),
      g.history.length,
      false,
    );
  }
  $("desk").addEventListener("keydown", (e) => {
    let node = e.target.closest(".seasonPlot [data-d]");
    if (node && ["Enter", " "].includes(e.key)) {
      e.preventDefault();
      node.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });
  function save(name) {
    db.saves.push({ name, game: clone(db.game) });
  }
  document.addEventListener("click", (e) => {
    let el = e.target.closest("[data-d]");
    if (!el) return;
    if ($("trendDrawer")) trendOpen = $("trendDrawer").open;
    let [a, k] = el.dataset.d.split("/"),
      g = db.game,
      m = g.history.length;
    msg = "";
    if ($("stressPanel")) previewOpen = $("stressPanel").open;
    if (a === "returnCall") {
      $("gmCall").focus();
      $("gmCall").scrollIntoView({ block: "nearest" });
      return;
    }
    if (a === "coachFinance" || a === "coachCOGS") {
      period = +k;
      panel = a.slice(5);
      show();
      $("modes").scrollIntoView();
      return;
    }
    if (a === "nextBrief") {
      $("nextBrief").focus();
      $("nextBrief").scrollIntoView();
      return;
    }
    if (a === "look" || a === "lens") {
      if (a === "look") inspect = +k;
      else lens = k;
      refreshLearning();
      if (a === "lens")
        document
          .querySelector('[data-d="lens/' + k + '"]')
          .focus({ preventScroll: true });
      return;
    }
    if (a === "debrief") {
      debrief(g, model(g));
      return;
    }
    if (a === "closeLearn") {
      $("learningDialog").close();
      return;
    }
    if (a === "traceLearn" || a === "retryLearn") {
      $("learningDialog").close();
      $("seasonResult").close();
      if (a === "traceLearn") {
        selected = +k;
        panel = "Ledger";
        show();
        $("trace").scrollIntoView({ block: "center" });
        $("trace").focus({ preventScroll: true });
        return;
      }
    }
    if (
      [
        "advance",
        "resume",
        "replay",
        "same",
        "shuffle",
        "sign",
        "rewindHere",
        "retryLearn",
      ].includes(a)
    )
      inspect = -1;
    if (a === "ranks") {
      rankDialog();
      return;
    }
    if (a === "closeRanks") {
      $("rankDialog").close();
      return;
    }
    if (a === "briefTeams" || a === "visitCellar") {
      const section = document.querySelector(
        a === "briefTeams" ? ".teamDesk" : ".cellar",
      );
      if (section) {
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: "start" });
      }
      return;
    }
    if (a === "reviewDraft") {
      $("finalOrders").focus();
      $("finalOrders").scrollIntoView({ block: "center" });
      return;
    }
    if (a === "restart") {
      playAgain();
      return;
    }
    const restart = $("restartDialog");
    if (restart.open) restart.close();
    if (a === "savedGames") {
      mode = "challenge";
      a = "panel";
      k = "Strategies";
    }
    const rewindAt =
      a === "retryLearn"
        ? +k
        : a === "rewindHere"
          ? +$("restartMonth").value
          : a === "replay"
            ? +$("rewind").value
            : 0;
    if (a === "rewindHere" || a === "retryLearn") a = "replay";
    if (a === "submitCounter") {
      const form = $("bargain");
      if (!form || g.counter || m !== 18) return;
      const key =
        (g.world ? "dynamic-" : "") + C.cycle(g) + "-" + (g.seed || 0);
      db.boardDraws ??= {};
      if (db.boardDraws[key] === undefined)
        db.boardDraws[key] = g.world
          ? V.draw(g.seed, C.cycle(g), "board-vote")
          : crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
      db.game = C.vote(
        g,
        model(g).rows,
        +form.elements.request.value,
        +form.elements.size.value,
        db.boardDraws[key],
      );
      $("seasonResult").close();
      show();
      if (db.game.vote.fired) ceremony();
      else offerScreen();
      return;
    }
    if ($("seasonResult").open) $("seasonResult").close();
    if (a === "negotiate") {
      offerScreen();
      return;
    }
    if (a === "sign") {
      if (m !== 18) return;
      const next = C.sign(g, model(g).rows, +k);
      save("Completed contract");
      db.game = next;
      panel = "Inbox";
      mode = "challenge";
      selected = period = traceMonth = compareSave = -1;
      seriesKey = defaultSeries(1);
      statementTab = 1;
      useReplay = trendOpen = false;
      job++;
      busy = false;
      result = null;
      msg =
        "Contract " +
        C.cycle(next) +
        " signed. Annual pay " +
        money(next.contract.salary) +
        ". Your winery continues from the December handover." +
        " Previous run saved in Strategies.";
      show();
      $("modes").scrollIntoView();
      return;
    }
    if (a === "trend")
      return document
        .querySelector(".financeChart")
        ?.scrollIntoView({ block: "center" });
    if (a === "dismiss") return;
    if (a === "ceremony") {
      ceremony();
      return;
    }
    if (a === "finishFinance") {
      a = "panel";
      k = "Finance";
    }
    if (a === "point") {
      period = +k;
      refreshChart();
      document
        .querySelector('[data-d="point/' + k + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
    if (a === "backBooks") {
      trendOpen = false;
      $("trendDrawer").open = false;
      document.querySelector(".books").scrollIntoView();
      return;
    }
    if (a === "monthStep" || a === "visitMonth") {
      period =
        a === "visitMonth"
          ? +k
          : Math.max(
              0,
              Math.min(
                23,
                (period < 0 ? Math.max(0, m - 1) : period) + Number(k),
              ),
            );
      show();
      document.querySelector(".monthBar").scrollIntoView({ block: "nearest" });
      $("inspectMonth").focus({ preventScroll: true });
      return;
    }
    if (a === "openBook") {
      statementTab = +k;
      seriesKey = defaultSeries(statementTab);
    }
    if (a === "panel" && k === "Finance") trendOpen = false;
    if (a === "line") trendOpen = true;
    if (a === "focusLine") {
      seriesKey = k;
      statementTab = +k.split(":")[0];
    }
    if (a === "compare") compareSave = +k;
    if (a === "statement") {
      statementTab = +k;
      seriesKey = defaultSeries(statementTab);
    }
    if (a === "line") seriesKey = statementTab + ":" + k;
    if (["planner", "challenge", "risk"].includes(a)) {
      if (a === "risk" && mode !== "risk") source = mode;
      mode = a;
    }
    if (a === "backToBottling") panel = "Inbox";
    if (a === "panel") {
      stockView = "now";
      panel = k;
      if (k === "Finance" && seriesKey.includes(":"))
        statementTab = +seriesKey.split(":")[0];
    }
    if (a === "pick") {
      const previousCall = g.draft?.call;
      let [label, changes] = news(g, m)[4 + Number(k)] || [
        "Continue current policy",
        {},
      ];
      g.draft = orders(
        g,
        { id: +k, label, changes },
        g.draft?.orders || legacyOrders(g.draft),
        g.draft?.teams || {},
      );
      if (g.world && previousCall)
        g.draft = Coach.choose(g, g.draft, previousCall);
      msg = "";
    }
    if (a === "advance" && g.draft && m < 18) {
      trendOpen = false;
      selected = -1;
      period = m;
      traceMonth = m === 17 ? -2 : m;
      g.history.push(Coach.record(g, g.draft));
      stress = 0;
      previewOpen = false;
      g.draft = null;
      let x = model(g).rows[m];
      msg = `${date(m)} closed · ${money(x.profit)} earnings · ${n(x.lost)} missed bottles · ${money(x.b.cash)} cash.`;
    }
    if (["resume", "replay", "shuffle", "same"].includes(a)) {
      save("Checkpoint " + (db.saves.length + 1));
      mode = "challenge";
      job++;
      busy = false;
      result = null;
      let nextSeed = randomSeed();
      while (nextSeed === g.root) nextSeed = randomSeed();
      msg = persist
        ? "Previous run saved in Strategies."
        : "Previous run is available in Strategies for this session only.";
      selected = period = traceMonth = -1;
      seriesKey = defaultSeries(1);
      statementTab = 1;
      compareSave = -1;
      useReplay = false;
      db.game =
        a === "resume"
          ? clone(db.saves[k].game)
          : a === "shuffle"
            ? V.fresh(nextSeed)
            : a === "same"
              ? {
                  ...blank(),
                  ...worldCopy(g),
                  record: g.record,
                  contract: g.contract,
                  seed: g.seed,
                }
              : {
                  ...worldCopy(g),
                  seed: g.seed,
                  record: g.record,
                  contract: g.contract,
                  history: g.history.slice(0, rewindAt),
                  draft: clone(g.history[rewindAt]),
                };
      panel = "Inbox";
    }
    if (a === "delete" && confirm("Delete this saved strategy?")) {
      db.saves.splice(+k, 1);
      compareSave = -1;
    }
    if (a === "cancelRisk") {
      job++;
      busy = false;
    }
    if (a === "downloadRisk") return downloadRisk();
    show();
    if (a === "backToBottling") {
      const section = document.querySelector("#desk .cellar");
      if (section) {
        section.tabIndex = -1;
        section.focus({preventScroll:true});
        section.scrollIntoView({block:"start"});
      }
    }
    if (a === "panel" && (k === "Inventory" || el.closest("article")?.querySelector("#stockView")))
      document.querySelector("#desk .sub")?.scrollIntoView({block:"nearest"});
    if (a === "advance" && db.game.history.length === 18) ceremony();
    if (a === "compare")
      document.querySelector(".compareRuns").scrollIntoView();
    if (a === "focusLine" || a === "openBook") {
      document.querySelector(".books").scrollIntoView({ block: "start" });
      document
        .querySelector(".accounts .plotted button")
        ?.focus({ preventScroll: true });
      if (a === "focusLine")
        document
          .querySelector(".accounts .plotted")
          .scrollIntoView({ block: "nearest" });
    }
    if (a === "statement")
      document
        .querySelector('[data-d="statement/' + k + '"]')
        ?.focus({ preventScroll: true });
    if (a === "line") {
      document
        .querySelector(".accounts .plotted button")
        ?.focus({ preventScroll: true });
      if (
        innerWidth < 960 ||
        document.querySelector(".financeChart").getBoundingClientRect().top < 0
      )
        document
          .querySelector(".financeChart")
          .scrollIntoView({ block: "center" });
    }
    if (a === "pick")
      document
        .querySelector('[data-d="pick/' + k + '"]')
        ?.focus({ preventScroll: true });
    if (["advance", "resume", "replay", "same", "shuffle", "panel"].includes(a))
      $("modes").scrollIntoView();
    if (a === "advance" && db.game.history.length < 18 && $("learning")) {
      $("learning").classList.add("justClosed");
      $("learning").focus({ preventScroll: true });
      $("learning").scrollIntoView();
    }
  });
  $("desk").addEventListener("submit", (e) => {
    e.preventDefault();
    let f = e.target,
      data = Object.fromEntries(new FormData(f));
    if (f.hasAttribute("data-exact"))
      return adjust(
        "wine" + f.dataset.exact,
        f.dataset.exact,
        "qty:" + Number(f.querySelector("input").value),
        true,
      );
    if (f.id === "riskForm") return simulate(data);
    if (f.id === "save") {
      save(data.name.trim() || "Strategy");
      compareSave = db.saves.length - 1;
      msg =
        "Saved in this browser. Replay a month to test a different decision.";
    }
    show();
  });

  let settings = { count: 500, seed: 2027, demand: 15, yield: 12, cost: 10 },
    job = 0,
    busy = false,
    result = null,
    progress = 0,
    err = "";
  function target() {
    let g = db.game,
      m = g.history.length;
    if (source === "planner")
      return {
        p: state.p,
        begin: state.p.actual.length,
        end: state.p.actual.length + 18,
        title: "Open Laboratory",
      };
    let hand = source === "handover" || m === 18;
    return {
      p: C.build(g),
      begin: hand ? 18 : 0,
      end: hand ? 24 : 18,
      title: hand ? "Challenge handover" : "Winery game",
    };
  }
  function riskPage() {
    let z = target(),
      same = result && result.id === JSON.stringify(z);
    $("desk").innerHTML =
      card(
        "Monte Carlo simulation",
        `<p>Stress the current policy across many possible futures. Use the same seed and starting month to compare strategies under identical draws.</p><form id="riskForm"><label>Operating plan <select id="riskSource" ${busy ? "disabled" : ""}>${opt("planner", "Open Laboratory", source === "planner") + opt("challenge", db.game.history.length === 18 ? "Completed challenge · handover only" : "Challenge · remaining decisions held", source === "challenge") + opt("handover", "Challenge · six-month handover", source === "handover")}</select></label><p>${date(z.begin)}–${date(z.end - 1)} · ${z.p.actual.length} previously closed months are fixed. ${source === "planner" ? "Uses the working plan." : "Uses committed policy and announced events only. Drafts are excluded. Handover simulations also run all intervening months."}</p><fieldset ${busy ? "disabled" : ""}>${fields(num("count", settings.count, 50, 3000, "Trials"), num("seed", settings.seed, 0, 2147483647, "Random seed"), num("demand", settings.demand, 0, 50, "Demand CV %"), num("yield", settings.yield, 0, 50, "Yield CV %"), num("cost", settings.cost, 0, 50, "Input cost CV %"))}</fieldset>${busy ? button("Cancel run", "cancelRisk") : `<button class="primary">Run simulation</button>`}<span id="progress" role="status">${busy ? progress + " trials complete" : esc(err)}</span></form>`,
      ) +
      `<details><summary>Assumptions and risk definitions</summary><p>CV is standard deviation divided by mean. Multipliers are synthetic mean-one lognormal draws. A shared monthly demand shock affects all noncontract orders after bottling is scheduled. Its underlying normal shock has 0.65 monthly persistence. Hotel quantities stay fixed. Production responds to available stock. Future order forecasts retain the selected policy and learning from closed months.</p><p>Independent calendar-year shocks affect usable yield across wines and the cost of new fruit contracts, conversion and packaging. Signed prices and opening inventory costs stay fixed. A partial first year draws fresh factors for open activity. A factor has no effect if its transaction does not occur in the simulated window.</p><p>Each path uses the monthly operating engine and its reconciliation checks. No new discretionary decisions are made. Loss refers to total period earnings below zero. Reserve risk counts any open month ending below its selected reserve. Shortfall means new emergency funding after available revolving credit and planned financing. The bridge keeps reported cash nonnegative. Existing balances alone do not count as new funding. Handover risk counts only the final July–December, including the effects of earlier months.</p><p>Percentiles interpolate sorted trials. Monthly bands are pointwise. The worst 5% mean uses the lowest rounded-up 5% of earnings observations. Frequencies are conditional simulation estimates with sampling error. Zero observed events does not rule out risk.</p></details>` +
      (same
        ? report(result)
        : result
          ? "<p>The operating plan changed. Run again to refresh results.</p>"
          : "");
    $("riskSource").onchange = (e) => {
      source = e.target.value;
      riskPage();
    };
  }
  async function simulate(data) {
    if (busy) return;
    settings = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, +v]),
    );
    let z = clone(target()),
      id = JSON.stringify(z),
      token = ++job,
      normal = Risk.generator(settings.seed),
      samples = [];
    busy = true;
    progress = 0;
    err = "";
    result = null;
    riskPage();
    try {
      for (let i = 0; i < settings.count; i++) {
        if (token !== job) return;
        samples.push(Risk.trial(z.p, z.end, z.begin, settings, normal));
        if (i % 10 === 9) {
          progress = i + 1;
          if ($("progress"))
            $("progress").textContent =
              ` ${progress} / ${settings.count} trials reconciled`;
          await new Promise((ok) => setTimeout(ok, 0));
        }
      }
      if (token === job) result = { id, z, samples, params: { ...settings } };
    } catch (e) {
      err = "Run stopped. " + e.message;
    } finally {
      if (token === job) {
        busy = false;
        if (mode === "risk") riskPage();
      }
    }
  }
  const riskMeasures = [
    ["Term earnings", "profit", money],
    ["Closing cash", "cash", money],
    ["Lowest cash", "low", money],
    ["Closing cash less debt", "net", money],
    ["Order fill", "fill", pct],
    ["New emergency funding", "bridge", money],
  ];
  function report({ z, samples: a, params: o }) {
    let N = a.length,
      prob = (f) => pct(a.filter(f).length / N),
      losses = a.map((x) => x.profit).sort((a, b) => a - b),
      worst = losses.slice(0, Math.ceil(0.05 * N)),
      gaps = a.filter((x) => x.bridge > 0),
      lo = losses[0],
      hi = losses[N - 1],
      bins = Array(hi === lo ? 1 : 18).fill(0);
    for (let v of losses)
      bins[
        Math.min(
          bins.length - 1,
          Math.floor(((v - lo) / (hi - lo || 1)) * bins.length),
        )
      ]++;
    let hist = `<div class="hist">${join(
      bins.map((v, i) => {
        let label =
          money(Math.round(lo + (i * (hi - lo)) / bins.length)) +
          " to " +
          money(Math.round(lo + ((i + 1) * (hi - lo)) / bins.length)) +
          " · " +
          v +
          " trials";
        return `<div tabindex="0" title="${label}" aria-label="${label}" style="height:${(100 * v) / Math.max(...bins)}%;background:${lo + ((i + 0.5) * (hi - lo)) / bins.length < 0 ? "#deab79" : "#65d4c8"}"></div>`;
      }),
    )}</div><div class="bar">${short(lo)} <span>Median ${short(Risk.quantile(losses, 0.5))}</span> ${short(hi)}</div>`;
    let baseline = W.summary(W.run(z.p, z.end).slice(z.begin)),
      monthBands = Array.from({ length: z.end - z.begin }, (_, i) =>
        Risk.stats(a.map((x) => x.monthly[i])),
      );
    return (
      `<div class="bar"><small>Last run · ${z.title} · ${N} paths · seed ${o.seed} · CV ${o.demand}% demand / ${o.yield}% yield / ${o.cost}% cost</small>${button("Export trials CSV", "downloadRisk")}</div>` +
      stats(
        ["Loss probability", prob((x) => x.profit < 0)],
        ["Reserve breach", prob((x) => x.reserve)],
        ["New credit draw", prob((x) => x.credit)],
        [
          "Liquidity shortfall",
          pct(gaps.length / N),
          gaps.length + " paths needed a bridge",
        ],
      ) +
      `<div class="split">${card("Earnings distribution", hist + "<p>Bar height shows trial count. Amber marks bins with a negative midpoint. Hover for ranges.</p>", "dark")}${card("Downside exposure", `<small>Mean earnings · worst 5%</small><div class="big">${short(sum(worst) / worst.length)}</div><p>Fifth percentile earnings ${money(Math.round(Risk.quantile(losses, 0.05)))}.</p><h3>Emergency funding</h3><p>${gaps.length ? "Average new borrowing when required " + money(Math.round(sum(gaps, (x) => x.bridge) / gaps.length)) : "No new emergency draws observed."}</p><p>Peak total new funding in one path ${money(Math.max(...a.map((x) => x.bridge)))}.</p>`)}</div>` +
      card(
        "Outcome percentiles",
        table(
          ["Measure", "Plan¹", "P05", "P25", "Median", "P75", "P95"],
          riskMeasures.map(([s, k, f]) => [
            s,
            k === "bridge"
              ? money(sum(W.run(z.p, z.end).slice(z.begin), (x) => x.emergency))
              : f(baseline[k]),
            ...Risk.stats(a.map((x) => x[k])).map((x) =>
              f(f === money ? Math.round(x) : x),
            ),
          ]),
        ) +
          "<p>¹ Current plan without additional random variation. Existing business events remain active.</p>",
      ) +
      card(
        "Monthly liquidity",
        table(
          ["Month", "Cash P05", "Median cash", "Cash P95", "First shortfall"],
          monthBands.map((q, i) => [
            date(z.begin + i) +
              (z.begin + i < z.p.actual.length ? " · closed" : ""),
            ...[q[0], q[2], q[4]].map((x) => money(Math.round(x))),
            prob((x) => x.first === z.begin + i),
          ]),
        ),
      )
    );
  }
  function downloadRisk() {
    let { samples, z, params } = result,
      keys = Object.keys(samples[0]).filter(
        (k) => k !== "monthly" && k !== "first",
      ),
      csv = [
        [
          "trial",
          "seed",
          "demandCVpct",
          "yieldCVpct",
          "costCVpct",
          ...keys.map((k) =>
            ["fill", "reserve", "credit"].includes(k) ? k : k + "_cents",
          ),
          "first_shortfall",
          ...samples[0].monthly.map(
            (_, i) => date(z.begin + i) + " cash cents",
          ),
        ],
        ...samples.map((x, i) => [
          i + 1,
          params.seed,
          params.demand,
          params.yield,
          params.cost,
          ...keys.map((k) => x[k]),
          x.first < 0 ? "" : date(x.first),
          ...x.monthly,
        ]),
      ];
    let a = document.createElement("a");
    a.download = "Synthetic-Cellars-risk.csv";
    a.href = URL.createObjectURL(
      new Blob([csv.map((r) => r.join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function openChallenge() {
    mode = ["#planner", "#risk"].includes(location.hash)
      ? location.hash.slice(1)
      : "challenge";
    show();
    // Retired links open the current career without replacing a save.
    if (
      location.hash === "#new-vintage" ||
      location.hash.startsWith("#vintage-")
    ) {
      if (location.hash === "#new-vintage" && !$("restartDialog").open)
        playAgain();
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#challenge",
      );
    }
  }
  window.addEventListener("hashchange", openChallenge);
  openChallenge();
})();
