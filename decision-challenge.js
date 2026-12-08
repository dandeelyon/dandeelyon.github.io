// Only announced developments enter the operating plan. Each close uses the information then available.
const Challenge = (() => {
  const W =
    typeof Winery === "undefined" ? require("./decision-engine.js") : Winery;
  const V =
    typeof VintageWorld === "undefined"
      ? require("./decision-vintage")
      : VintageWorld;
  const build = (g, history = g.history, draft = null) =>
    V.plan(g, history, draft);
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
  // A career links consecutive 18-month assignments. Pay comes from the
  // fictional parent company, so it never changes winery cash or board points.
  const targets = [60, 80, 90, 95, 95],
    cycle = (g) => (g.record || []).length + 1;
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
    cycle,
    target,
    contract,
    award,
    settlement,
    proposal,
    vote,
    offers,
    sign,
    score,
    health,
    verdict,
  };
})();
if (typeof module !== "undefined") module.exports = Challenge;
