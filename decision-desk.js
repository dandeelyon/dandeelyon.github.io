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
  let db = { game: blank(), saves: [] },
    mode = "planner",
    panel = "Inbox",
    source = "planner",
    msg = "",
    persist = true,
    selected = -1;
  try {
    db = JSON.parse(localStorage.getItem(storage)) || db;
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
      batch: "batch",
    }))
      names[k + i] = w.short + " " + s;
  });
  const options = {
    priority: ["Club", "Tasting room", "Wholesale"],
    first: wines.map((w) => w.short),
    repair: yn,
    hotel: yn,
    line: yn,
  };
  function describe(d) {
    return (
      Object.entries(d.changes)
        .map(([k, v]) => names[k] + " · " + (options[k]?.[v] ?? n(v)))
        .join("　") || "Carry forward the incoming policy"
    );
  }
  function model(g) {
    let p = C.plan(g.history, g.draft),
      rows = W.run(p, 24);
    return { p, rows, ...C.score(rows) };
  }
  function custom(m, plan) {
    let a = W.policy(plan, m),
      keys = Object.keys(names).filter(
        (k) => !k.startsWith("tons") || m % 12 === 5,
      );
    return `<details><summary>Set a custom response</summary><p>Batch −1 schedules automatically. Batches, expansion, capital purchases and debt transactions apply once. Other changes persist. Signed contracts stay binding.</p><form id="custom">${fields(...keys.map((k) => (options[k] ? `<label>${names[k]}<select name="${k}">${join(options[k].map((s, i) => opt(i, s, i === a[k])))}</select></label>` : num(k, a[k], ...W.limits[k], names[k]))))}<button class="primary">Preview custom response</button></form></details>`;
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
        `<p>Resilience displays handover net cash. Handover fill ${pct(v.h.fill)} · peak bridge ${money(v.h.peak)}. July–December 2028 always remains a projection under inherited policies. Supply aging beyond December has only partial impact here.</p>`,
    );
  }
  function ledger(v, m) {
    return (
      card(
        "Operating record",
        `<p>Through June 2028, followed by six handover months. Forecasts include announcements received so far.</p>` +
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
  function impact(v, b, m) {
    return card(
      "Decision impact",
      `<p>Change versus carrying the incoming policy forward under the same announcements. Earnings and missed bottles are period totals. Other values are closing balances.</p>` +
        table(
          [
            "Period",
            "Δ earnings",
            "Δ cash",
            "Δ inventory",
            "Δ missed bottles",
            "Δ debt",
          ],
          [
            [m, m],
            [m + 1, 17],
            [18, 23],
          ]
            .filter(([a, z]) => a <= z)
            .map(([a, z]) => {
              let s = W.summary(v.rows.slice(a, z + 1)),
                q = W.summary(b.rows.slice(a, z + 1));
              return [
                date(a) + (z > a ? " – " + date(z) : ""),
                delta(s.profit - q.profit, money),
                delta(s.cash - q.cash, money),
                delta(s.inv - q.inv, money, 0),
                delta(s.lost - q.lost, n, -1),
                delta(s.debt - q.debt, money, -1),
              ];
            }),
        ),
    );
  }

  function inbox(g, v, m) {
    if (m === 18)
      return (
        card(
          "Mandate complete",
          `<p>All 18 decisions are locked. Inspect the handover or replay an earlier month.</p>${button("Compare strategies", "panel/Strategies", true)}`,
        ) + scorecard(v, m)
      );
    let [from, title, body, , ...choices] = C.briefs[m],
      x = v.rows[m],
      last = v.rows[m - 1];
    return (
      `<div class="split"><div>` +
      card(
        title,
        `<small>${from}　/　Decision due ${date(m)}</small><p class="brief">${body}</p>` +
          join(
            [...choices, ["Continue current policy", {}]].map(
              ([s, a], i) =>
                `<button class="choice ${g.draft?.id === i ? "chosen" : ""}" data-d="pick/${i}" aria-pressed="${g.draft?.id === i}"><b>${s}</b><span>${describe({ changes: a })}</span></button>`,
            ),
          ) +
          `<p>Preview any response before closing. Policies carry forward. Cash transactions, expansion and explicit batches apply once.</p>` +
          custom(m, v.p) +
          (g.draft
            ? `<div class="item"><small>Pending response</small><h3>${esc(g.draft.label)}</h3><p>${describe(g.draft)}</p>${button("Close " + date(m) + " and advance →", "advance", true)}</div>`
            : "<p>Select a response to unlock month close.</p>"),
      ) +
      (g.draft ? impact(v, model({ ...g, draft: null }), m) : "") +
      `</div><div>` +
      card(
        "Current outlook",
        `<small>${date(m)} · before close</small><div class="big">${short(x.b.cash)}</div><p>Projected closing cash · ${short(x.b.debt)} debt</p>` +
          join(
            [
              ["Net earnings", money(x.profit)],
              ["Operating cash", money(x.operating)],
              ["Invoices payable", money(x.b.ap)],
              ["Receivables", money(x.b.ar)],
              ["Requested / shipped", n(x.demand) + " / " + n(x.sold)],
              ["Line / mobile output", n(x.inside) + " / " + n(x.outside)],
              ["Emergency balance", money(x.b.bridge)],
            ].map(
              ([s, z]) =>
                `<div class="bar item"><span>${s}</span><b>${z}</b></div>`,
            ),
          ) +
          `<p>${x.warnings.join(" ") || "No operating exceptions projected this month."}</p>`,
        "dark",
      ) +
      (last
        ? card(
            "Last close · " + date(m - 1),
            `<b>${esc(g.history[m - 1].label)}</b><p>${money(last.profit)} earnings · ${money(last.b.cash)} cash. ${n(last.sold)} shipped against ${n(last.demand)} orders.</p>${button("Review history", "panel/Ledger")}`,
          )
        : card(
            "Your mandate",
            "<p>Run Synthetic Cellars through June 2028. New information arrives at each monthly close. Balance earnings, cash, service, inventory and the position you leave your successor.</p>" +
              button("See scoring rules", "panel/Scorecard"),
          )) +
      `</div></div>` +
      card(
        "Supply position · " + date(m),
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
    let entries = [
      ["Working", v, m],
      ...db.saves.map((z) => [
        esc(z.name),
        model(z.game),
        z.game.history.length,
      ]),
    ];
    return (
      card(
        "Strategy library",
        `<form id="save" class="row"><label>Name <input name="name" required maxlength="48" placeholder="Protect service"></label><button class="primary">Save strategy</button></form><p>Snapshots include the pending response. Compare strategies at the same close count for the same information, or finish both mandates. Switching or replaying automatically saves the current branch.</p>` +
          table(
            [
              "Strategy",
              "Closed",
              "Score",
              "Earnings",
              "Cash floor",
              "Fill",
              "Inventory",
              "Handover net cash",
              "",
            ],
            entries.map(([s, z, k], i) => [
              s,
              k,
              z.total.toFixed(1),
              money(z.s.profit),
              money(z.s.low),
              pct(z.s.fill),
              money(z.s.inv),
              money(z.h.netCash),
              i
                ? button("Resume", "resume/" + (i - 1)) +
                  " " +
                  button("Delete", "delete/" + (i - 1))
                : "Active",
            ]),
          ),
      ) +
      card(
        "Revise a decision",
        `<p>Replay starts with the selected month’s original information. Subsequent decisions remain available in the saved branch.</p>${m ? `<select id="rewind" aria-label="Replay from">${dateOptions(0, m, 0)}</select> ${button("Replay from month", "replay")}` : ""} ${button("New mandate", "new")}`,
      )
    );
  }
  function show() {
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
      localStorage.setItem(storage, JSON.stringify(db));
    } catch {
      persist = false;
    }
    let g = db.game,
      m = g.history.length,
      v = model(g);
    $("desk").innerHTML =
      `<div class="bar"><small>General manager　/　${m} of 18 closed　/　${m === 18 ? "Handover" : date(m)}</small><span class="note">${persist ? "Saved in this browser" : "Storage unavailable · session only"}</span></div>${meter(m / 18)}<div class="row sub">${join(["Inbox", "Scorecard", "Ledger", "Strategies"].map((s) => button(s, "panel/" + s, panel === s)))}</div><div role="status">${msg}</div><p>${m === 18 ? "Final term results" : "January 2027 – June 2028 · closed results plus forecast using announced events and the pending response"}</p>` +
      stats(
        [
          m === 18 ? "Board score" : "Projected score",
          v.total.toFixed(1) + " / 100",
        ],
        ["Term earnings", short(v.s.profit)],
        ["Cash floor", short(v.s.low)],
        ["Order fill", pct(v.s.fill)],
        ["Peak bridge", short(v.s.peak)],
      ) +
      {
        Inbox: () => inbox(g, v, m),
        Scorecard: () => scorecard(v, m),
        Ledger: () => ledger(v, m),
        Strategies: () => strategies(g, v, m),
      }[panel]();
  }
  function save(name) {
    db.saves.push({ name, game: clone(db.game) });
  }
  document.addEventListener("click", (e) => {
    let el = e.target.closest("[data-d]");
    if (!el) return;
    let [a, k] = el.dataset.d.split("/"),
      g = db.game,
      m = g.history.length;
    msg = "";
    if (["planner", "challenge", "risk"].includes(a)) {
      if (a === "risk" && mode !== "risk") source = mode;
      mode = a;
    }
    if (a === "panel") panel = k;
    if (a === "pick") {
      let [label, changes] = C.briefs[m][4 + Number(k)] || [
        "Continue current policy",
        {},
      ];
      g.draft = { id: +k, label, changes };
      msg = "Preview updated. Review Decision impact below before closing.";
    }
    if (a === "advance" && g.draft && m < 18) {
      selected = -1;
      g.history.push(g.draft);
      g.draft = null;
      let x = model(g).rows[m];
      msg = `${date(m)} closed · ${money(x.profit)} earnings · ${n(x.lost)} missed bottles · ${money(x.b.cash)} cash.`;
    }
    if (["resume", "replay", "new"].includes(a)) {
      save("Automatic " + (db.saves.length + 1) + " · " + m + " closed");
      db.game =
        a === "resume"
          ? clone(db.saves[k].game)
          : a === "new"
            ? blank()
            : {
                history: g.history.slice(0, +$("rewind").value),
                draft: clone(g.history[+$("rewind").value]),
              };
      panel = "Inbox";
    }
    if (a === "delete" && confirm("Delete this saved strategy?"))
      db.saves.splice(+k, 1);
    if (a === "cancelRisk") {
      job++;
      busy = false;
    }
    if (a === "downloadRisk") return downloadRisk();
    show();
    if (["advance", "resume", "replay", "new", "panel"].includes(a))
      $("modes").scrollIntoView();
  });
  $("desk").addEventListener("submit", (e) => {
    e.preventDefault();
    let f = e.target,
      data = Object.fromEntries(new FormData(f));
    if (f.id === "riskForm") return simulate(data);
    if (f.id === "save") {
      save(data.name.trim() || "Strategy");
      msg = "Strategy saved.";
    }
    if (f.id === "custom") {
      let g = db.game,
        m = g.history.length,
        a = W.policy(C.plan(g.history), m);
      g.draft = {
        label: "Custom policy",
        changes: Object.fromEntries(
          Object.entries(data)
            .filter(([k, v]) => +v !== a[k])
            .map(([k, v]) => [k, +v]),
        ),
      };
      msg = "Custom response ready. Review Decision impact before closing.";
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
        title: "Scenario planner",
      };
    let hand = source === "handover" || m === 18;
    return {
      p: C.plan(g.history, g.draft),
      begin: hand ? 18 : 0,
      end: hand ? 24 : 18,
      title: hand ? "Challenge handover" : "Executive Challenge",
    };
  }
  function riskPage() {
    let z = target(),
      same = result && result.id === JSON.stringify(z);
    $("desk").innerHTML =
      card(
        "Monte Carlo simulation",
        `<p>Stress the current policy across many possible futures. Use the same seed and starting month to compare strategies under identical draws.</p><form id="riskForm"><label>Operating plan <select id="riskSource" ${busy ? "disabled" : ""}>${opt("planner", "Scenario planner", source === "planner") + opt("challenge", db.game.history.length === 18 ? "Completed challenge · handover only" : "Challenge · remaining decisions held", source === "challenge") + opt("handover", "Challenge · six-month handover", source === "handover")}</select></label><p>${date(z.begin)} – ${date(z.end - 1)} · ${z.p.actual.length} previously closed months are fixed. ${source === "planner" ? "Uses the working plan." : "Includes the pending response and announced events only. Handover simulations also run all intervening months."}</p><fieldset ${busy ? "disabled" : ""}>${fields(num("count", settings.count, 50, 3000, "Trials"), num("seed", settings.seed, 0, 2147483647, "Random seed"), num("demand", settings.demand, 0, 50, "Demand CV %"), num("yield", settings.yield, 0, 50, "Yield CV %"), num("cost", settings.cost, 0, 50, "Input cost CV %"))}</fieldset>${busy ? button("Cancel run", "cancelRisk") : `<button class="primary">Run simulation</button>`}<span id="progress" role="status">${busy ? progress + " trials complete" : esc(err)}</span></form>`,
      ) +
      `<details><summary>Assumptions and risk definitions</summary><p>CV is standard deviation divided by mean. Multipliers are synthetic mean-one lognormal draws. A shared monthly demand shock affects all noncontract orders after bottling is scheduled. Its underlying normal shock has 0.65 monthly persistence. Hotel quantities stay fixed. Production responds to available stock. Future order forecasts retain the selected policy and learning from closed months.</p><p>Independent calendar-year shocks affect usable yield across wines and the cost of new fruit contracts, conversion and packaging. Signed prices and opening inventory costs stay fixed. A partial first year draws fresh factors for open activity. A factor has no effect if its transaction does not occur in the simulated window.</p><p>Each path uses the monthly operating engine and its reconciliation checks. No new discretionary decisions are made. Loss refers to total period earnings below zero. Reserve risk counts any open month ending below its selected reserve. Shortfall means new emergency funding after available revolving credit and planned financing. The bridge keeps reported cash nonnegative. Existing balances alone do not count as new funding. Handover risk counts only July–December 2028, including the effects of earlier months.</p><p>Percentiles interpolate sorted trials. Monthly bands are pointwise. The worst 5% mean uses the lowest rounded-up 5% of earnings observations. Frequencies are conditional simulation estimates with sampling error. Zero observed events does not rule out risk.</p></details>` +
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
})();
