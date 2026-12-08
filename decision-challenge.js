// Only announced developments enter the operating plan. Each close uses the information then available.
const Challenge = (() => {
  const W =
    typeof Winery === "undefined" ? require("./decision-engine.js") : Winery;
  const V =
    typeof VintageWorld === "undefined"
      ? require("./decision-vintage")
      : VintageWorld;
  const build = (g, history = g.history, draft = null) =>
    g.world
      ? V.plan(g, history, draft)
      : plan(history, draft, g.seed, market(g));
  const reference = (g) =>
    Math.round(
      score(
        W.run(
          build(
            g,
            Array.from({ length: 18 }, () => ({ changes: {} })),
          ),
          24,
        ),
      ).total * 10,
    );
  const briefs = [
    [
      "Board",
      "Set the opening mandate",
      "Decide how much cash to protect and how much stock to prepare before spring. Higher cover ties up cash but cushions shipment peaks.",
      null,
      ["Protect cash", { buffer: 95000, cover: 1 }],
      ["Build service stock", { cover: 3 }],
      ["Stage a lean opening", { cover: 1, buffer: 45000 }],
    ],
    [
      "Commercial",
      "March orders under pressure",
      "The next five months from March bring a 24% contraction in tasting and wholesale demand. Club demand falls half as far. Choose how to defend contribution.",
      "slump",
      ["Invest in acquisition", { marketing: 9500 }],
      ["Protect margin", { price0: 51, price2: 72 }],
      ["Conserve cash", { marketing: 2800 }],
    ],
    [
      "Sales",
      "Reset distributor terms",
      "Faster collection improves cash conversion but reduces wholesale volume. Existing invoices retain their original due dates.",
      null,
      ["Collect in 30 days", { terms: 1 }],
      ["Offer 90 days", { terms: 3 }],
      ["Trade volume for margin", { terms: 2, discount2: 40 }],
    ],
    [
      "Inventory",
      "A distributor cuts Chardonnay orders",
      "A distributor cuts Chardonnay orders by 48% from May through August. Reduce production or use price to move finished inventory.",
      "excess",
      ["Limit bottling", { cap1: 750 }],
      ["Reprice Chardonnay", { price1: 28 }],
      ["Pause one batch", { batch1: 0 }],
    ],
    [
      "Purchasing",
      "Supplier quotes rise",
      "From June, packaging and newly signed fruit cost 18% more for nine months. Buying ahead uses line time and cash.",
      "inflation",
      ["Advance packaging", { batch0: 1350, batch1: 1250, batch2: 700 }],
      ["Recover cost in price", { price0: 52, price1: 35, price2: 72 }],
      ["Reduce stock target", { cover: 1 }],
    ],
    [
      "Grower relations",
      "Sign the vintage contracts",
      "Commit metric tons now. September Pinot and Chardonnay share the crush limit. Cabernet arrives in October. Fruit invoices come due two months later, even for rejected deliveries.",
      null,
      ["Lean vintage", { tons0: 16, tons1: 15, tons2: 11 }],
      ["Prioritize Pinot", { tons0: 27, tons1: 18, tons2: 17, first: 0 }],
      ["Protect white supply", { tons0: 19, tons1: 28, tons2: 14, first: 1 }],
    ],
    [
      "Engineering",
      "The bottling line has failed",
      "The line loses 75% of capacity for July through September. A repair restores capacity immediately. Mobile bottling costs $2.75 per bottle used. Missed sales cannot be recovered.",
      "failure",
      ["Repair for $12,500", { repair: 1 }],
      ["Reserve mobile capacity", { outsourcing: 2500 }],
      [
        "Ration remaining slots",
        { first: 1, cover: 1, repair: 0, outsourcing: 0 },
      ],
    ],
    [
      "Viticulture",
      "Harvest yield revised down",
      "Usable yield is expected to fall 27% in September and October. Signed contracts stand. Allocate scarce capacity and protect the next release.",
      "harvest",
      ["Prioritize Pinot", { first: 0, cap0: 4000 }],
      ["Prioritize Cabernet", { first: 2, cap2: 3500 }],
      ["Slow releases through pricing", { price0: 56, price2: 76 }],
    ],
    [
      "Treasury",
      "Fund the harvest cycle",
      "An urgent warehouse roof replacement requires $165,000 this month. This mandatory purchase is included in the operating outlook and depreciates over 96 months. Harvest invoices follow. Decide how to protect liquidity.",
      null,
      ["Secure credit now", { draw: 100000, buffer: 65000 }],
      ["Accelerate collections", { terms: 1, buffer: 55000 }],
      ["Release working capital", { cover: 1, buffer: 25000 }],
    ],
    [
      "Operations",
      "Prepare peak shipments",
      "November club shipments compete with other customers for released bottles. Bottles packed now clear their hold next month.",
      null,
      ["Build Pinot", { batch0: 1800, first: 0 }],
      ["Build Chardonnay", { batch1: 2100, first: 1 }],
      ["Rent peak capacity", { outsourcing: 1800, cover: 3 }],
    ],
    [
      "Key accounts",
      "Hotel group offers six months",
      "The group wants 460 Pinot bottles per month at 65% of current list. Collection takes 90 days. Hotel orders ship first and missed bottles cost $6. Acceptance binds the remaining term.",
      "opportunity",
      ["Accept the contract", { hotel: 1 }],
      ["Decline and protect club", { hotel: 0, priority: 0 }],
      ["Accept and add capacity", { hotel: 1, outsourcing: 1600 }],
    ],
    [
      "Finance",
      "December settlement",
      "Review outstanding invoices, debt and interest before year end. Repayments are capped at outstanding principal. The reserve can trigger a redraw.",
      null,
      ["Retire revolving debt", { repay: 200000, buffer: 30000 }],
      ["Retire emergency debt", { bridgePay: 400000 }],
      ["Retain liquidity", { buffer: 100000 }],
    ],
    [
      "Commercial",
      "Set next year’s channel mix",
      "Discounts change demand and unit contribution. Allocation priority matters when stock runs short.",
      null,
      ["Reward members", { discount1: 23, priority: 0 }],
      ["Favor direct sales", { discount0: 4, priority: 1 }],
      ["Expand distribution", { discount2: 48, priority: 2 }],
    ],
    [
      "Capital committee",
      "Choose a capacity policy",
      "A permanent line adds 1,500 slots next month for $115,000. It continues depreciating beyond this mandate. Mobile slots are paid only when used.",
      null,
      ["Expand the line", { line: 1, outsourcing: 0 }],
      ["Use mobile overflow", { outsourcing: 1500 }],
      ["Stay in house", { outsourcing: 0, cover: 2 }],
    ],
    [
      "Cellar",
      "Rebalance mature inventory",
      "Review ready bottles against bulk still aging. An automatic ceiling persists until replaced. A batch override lasts one month.",
      null,
      ["Reduce cover", { cover: 1 }],
      ["Build a buffer", { cover: 3 }],
      ["Limit Chardonnay", { cap1: 900 }],
    ],
    [
      "Sales",
      "Review spring pricing",
      "Assess current shortages and contribution before changing list prices. Accepted hotel volume remains contractual through April.",
      null,
      ["Premium pricing", { price0: 55, price1: 37, price2: 76 }],
      ["Drive volume", { price0: 44, price1: 30, price2: 62 }],
      ["Target club retention", { discount1: 21, marketing: 6500 }],
    ],
    [
      "Treasury",
      "Prepare the handover",
      "Reduce expensive debt or preserve headroom for the next vintage. A cash balance financed with debt carries future interest.",
      null,
      ["Pay down debt", { repay: 200000, bridgePay: 400000, buffer: 30000 }],
      ["Protect reserve", { buffer: 90000 }],
      ["Tighten terms", { terms: 1 }],
    ],
    [
      "Board",
      "Commit next year’s supply",
      "This June contract affects the next manager. Review the six-month handover projection, including harvest invoices outside your term.",
      null,
      ["Conservative supply", { tons0: 15, tons1: 15, tons2: 10 }],
      ["Replenish stock", { tons0: 23, tons1: 22, tons2: 16 }],
      ["Pinot emphasis", { tons0: 30, tons1: 16, tons2: 17 }],
    ],
  ];
  // Seed zero preserves every earlier saved mandate. Reveal sizes only on announcement.
  function conditions(seed = 0) {
    if (!seed) return {};
    let x = seed >>> 0;
    const pick = (a, b) => {
      x = (Math.imul(1664525, x) + 1013904223) >>> 0;
      return a + Math.floor((x / 4294967296) * (b - a + 1));
    };
    return {
      slump: pick(13, 32),
      excess: pick(32, 58),
      inflation: pick(10, 24),
      failure: pick(45, 88),
      harvest: pick(15, 32),
      opportunity: 10 * pick(30, 59),
    };
  }
  function briefing(m, seed) {
    let [from, title, body, event, ...actions] = briefs[m],
      size = conditions(seed)[event];
    if (size) body = body.replace(String(W.events[event].size), String(size));
    return [from, title, body, event, ...actions];
  }
  // All financial amounts are integer cents. Status uses closed months only.
  function health(rows) {
    let recent = rows.filter((r) => r.closed).slice(-3);
    if (!recent.length) return null;
    let s = W.summary(recent),
      last = recent.at(-1),
      cash = last.b.cash - last.b.bridge,
      reserve = last.a.buffer * 100,
      margin = W.ratio(s.profit, s.revenue),
      turns = W.ratio(
        12 * W.sum(recent, (r) => r.cogs),
        W.sum(recent, (r) => (r.begin.inv + r.b.inv) / 2),
      );
    let axes = [
      ["Cash cushion", cash, last.b.bridge > 0 ? 2 : cash < reserve ? 1 : 0],
      ["Net margin", margin, s.profit < 0 ? 2 : margin < 0.04 ? 1 : 0],
      ["Orders filled", s.fill, s.fill < 0.85 ? 2 : s.fill < 0.95 ? 1 : 0],
      ["Stock turns", turns, turns < 0.45 ? 2 : turns < 0.8 ? 1 : 0],
    ];
    return {
      axes,
      level: Math.max(...axes.map((a) => a[2])),
      reserve,
      s,
      count: recent.length,
    };
  }
  function verdict(rows) {
    if (rows.length !== 24 || !rows.slice(0, 18).every((r) => r.closed))
      return null;
    let v = score(rows);
    // Compare the displayed score at one decimal place. Use exact counts for service.
    let mark = Math.round(v.total * 10) / 10,
      tests = [
        ["Board score of at least 60", mark >= 60],
        ["Positive earnings over 18 months", v.s.profit > 0],
        [
          "Ship at least 90% of requested bottles",
          10 * v.s.sold >= 9 * (v.s.sold + v.s.lost) && v.s.sold > 0,
        ],
        [
          "Clear emergency debt by June and keep it clear through the projected handover",
          rows[17].b.bridge === 0 && v.h.peak === 0,
        ],
      ],
      won = tests.every((t) => t[1]);
    return {
      won,
      tests,
      mark,
      tier: won ? award(mark) : "Mandate missed",
    };
  }
  function plan(history, draft, seed = 0, market = 1) {
    const sizes = conditions(seed);
    let p = W.plan(false);
    if (market !== 1) p.market = market;
    for (let m = 0; m <= history.length && m < 18; m++) {
      if (m === 8) p.committedCapex = { 8: 165000 };
      let event = briefs[m][3];
      if (event) {
        p.events[event].on = true;
        p.events[event].size = sizes[event] ?? p.events[event].size;
      }
      let d = history[m] || draft;
      if (d) p.changes[m] = { ...d.changes };
      if (m < history.length) W.close(p);
    }
    return p;
  }
  const scale = (x, a, b) => 100 * Math.min(1, Math.max(0, (x - a) / (b - a)));
  function score(rows) {
    let term = rows.slice(0, 18),
      tail = rows.slice(18, 24),
      s = W.summary(term),
      h = W.summary(tail),
      margin = W.ratio(s.profit, s.revenue),
      turns = W.ratio(
        (W.sum(term, (x) => x.cogs) * 12) / 18,
        W.sum(term, (x) => (x.begin.inv + x.b.inv) / 2) / 18,
      ),
      floor = Math.min(...term.map((x) => x.b.cash - x.b.bridge)),
      net = h.netCash;
    let axes = [
      [
        "Profitability",
        margin,
        scale(margin, -0.1, 0.1),
        "Net earnings / sales. −10% to +10%.",
      ],
      [
        "Liquidity",
        floor,
        scale(floor, -5000000, 7500000),
        "Lowest month-end cash less outstanding emergency debt. −$50k to $75k.",
      ],
      [
        "Customer fulfillment",
        s.fill,
        scale(s.fill, 0.8, 0.99),
        "Bottles shipped / requested. 80% to 99%.",
      ],
      [
        "Inventory efficiency",
        turns,
        scale(turns, 0.4, 1.6),
        "Annualized cost of sales / mean monthly inventory at cost, averaging opening and closing balances. 0.4 to 1.6 turns.",
      ],
      [
        "Long-term resilience",
        net,
        (scale(net, -25000000, 20000000) +
          scale(h.fill, 0.75, 0.98) +
          scale(h.peak, 10000000, 0)) /
          3,
        "Six-month handover. Equal parts ending cash less debt (−$250k to $200k), fill (75–98%) and peak emergency debt ($100k down to zero).",
      ],
    ];
    return { axes, total: W.sum(axes, (a) => a[2]) / 5, s, h };
  }
  // A career links independent 18-month assignments. Pay comes from the
  // fictional parent company, so it never changes winery cash or board points.
  const targets = [60, 80, 90, 95, 95],
    markets = [1, 1.15, 1.45, 1.65, 1.65];
  const cycle = (g) => (g.record || []).length + 1;
  const market = (g) => markets[cycle(g) - 1];
  const target = (g) => targets[cycle(g) - 1];
  const contract = (g) =>
    g.contract || {
      salary: 14400000,
      bonus: 0,
      months: 0,
      name: "First appointment",
    };
  const award = (mark) =>
    mark >= 90
      ? "Gold cellar"
      : mark >= 80
        ? "Silver cellar"
        : mark >= 60
          ? "Bronze cellar"
          : "Mandate missed";
  function settlement(g, rows) {
    const r = verdict(rows);
    if (!r) return null;
    const term = cycle(g),
      c = contract(g),
      met = r.won && r.mark >= target(g),
      renew = met && term < 5 && !g.vote?.fired;
    const base = Math.round(c.salary * 1.5),
      bonus = met ? c.bonus : 0,
      severance = renew ? 0 : Math.round((c.salary * c.months) / 12);
    return {
      ...r,
      ...(g.world ? { reference: reference(g) } : {}),
      term,
      met,
      renew,
      base,
      bonus,
      severance,
      paid: base + bonus + severance,
      target: target(g),
      seed: g.seed || 0,
      contract: c,
      vote: g.vote || null,
    };
  }
  function offers(g, r) {
    if (!r?.renew) return [];
    const old = contract(g).salary,
      leverage = Math.min(5, Math.floor((r.mark - target(g)) / 4));
    // The chair trades fixed compensation against contingent pay.
    const packages = [
      ["Board offer", 6, 12, 2],
      ["Higher salary", 10, 0, 0],
      ["Performance bonus", 3, 30, 0],
      ["Exit protection", 3, 0, 6],
    ].map(([name, raise, bonus, months]) => ({
      name,
      salary: Math.round((old * (100 + raise + leverage)) / 120000) * 1200,
      bonus: Math.round((old * bonus) / 10000) * 100,
      months,
    }));
    // Retain previously approved packages from saves made before board votes.
    if (g.vote && !g.vote.fired) packages[g.counter] = g.vote.deal;
    return packages;
  }
  // Fictional board preferences. A guaranteed raise is more expensive to
  // concede than a contingent award. Use the displayed probability for the vote.
  function proposal(g, r, kind, level) {
    if (
      !r?.renew ||
      g.counter ||
      ![1, 2, 3].includes(kind) ||
      !Number.isInteger(level) ||
      level < 1 ||
      level > 10
    )
      throw Error("Counteroffer unavailable");
    const deal = {
      ...offers(g, r)[0],
      name: [
        "",
        "Salary agreement",
        "Performance agreement",
        "Severance agreement",
      ][kind],
    };
    if (kind === 1)
      deal.salary += Math.round((deal.salary * level * 0.03) / 1200) * 1200;
    if (kind === 2)
      deal.bonus += Math.round((deal.salary * level * 0.06) / 100) * 100;
    if (kind === 3) deal.months += level;
    const leverage =
      (g.world
        ? (build(g).relationships.trust - 50) * 0.15 +
          (build(g).relationships.board || 0)
        : 0) +
      0.55 * (r.mark - target(g)) +
      0.2 * (r.mark - 60);
    const pressure =
      -3.25 + 0.46 * level + [0, 0.35, -0.35, 0][kind] - 0.055 * leverage;
    const risk = Math.max(
      0.1,
      Math.round(1000 / (1 + Math.exp(-pressure))) / 10,
    );
    return { kind, level, deal, risk };
  }
  function vote(g, rows, kind, level, draw) {
    if (!Number.isFinite(draw) || draw < 0 || draw >= 1)
      throw Error("Invalid board draw");
    const ask = proposal(g, settlement(g, rows), kind, level);
    return {
      ...g,
      counter: kind,
      vote: { ...ask, fired: draw < ask.risk / 100 },
    };
  }
  function sign(g, rows, index) {
    const r = settlement(g, rows),
      deal = offers(g, r)[index];
    if (!deal || !r.renew || !(index === 0 || index === g.counter))
      throw Error("No matching offer");
    return {
      history: [],
      draft: null,
      seed: (((g.seed || 0) + 7919) % 999983) + 1,
      record: [...(g.record || []), r],
      contract: deal,
      ...(g.world ? V.next(g) : {}),
    };
  }
  return {
    build,
    reference,
    targets,
    markets,
    cycle,
    market,
    target,
    contract,
    award,
    settlement,
    proposal,
    vote,
    offers,
    sign,
    briefs,
    plan,
    score,
    briefing,
    health,
    verdict,
  };
})();
if (typeof module !== "undefined") module.exports = Challenge;
