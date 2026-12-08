/* Synthetic Cellars. All monetary ledger entries are integer cents.
   Volumes use milliliters, fruit uses kilograms, and shipments use whole bottles. */
const Winery = (() => {
  "use strict";
  const sum = (a, f = (x) => x) => a.reduce((s, x, i) => s + f(x, i), 0),
    round = Math.round,
    clamp = (x, l, h) => Math.max(l, Math.min(h, x)),
    ratio = (a, b) => (b ? a / b : 0);
  const wines = [
    {
      id: "pin",
      name: "Coastal Pinot Noir",
      short: "Pinot",
      price: 48,
      demand: 1080,
      tons: 21,
      fruit: 3650,
      yield: 625,
      age: 8,
      pick: 8,
      pack: 365,
      conversion: 980,
      elastic: 1.45,
    },
    {
      id: "cha",
      name: "River Chardonnay",
      short: "Chardonnay",
      price: 32,
      demand: 1280,
      tons: 24,
      fruit: 2250,
      yield: 675,
      age: 4,
      pick: 8,
      pack: 285,
      conversion: 760,
      elastic: 1.8,
    },
    {
      id: "cab",
      name: "Ridge Cabernet",
      short: "Cabernet",
      price: 68,
      demand: 710,
      tons: 15,
      fruit: 4250,
      yield: 610,
      age: 13,
      pick: 9,
      pack: 440,
      conversion: 1210,
      elastic: 1.15,
    },
  ];
  const channels = ["Tasting room", "Wine club", "Wholesale", "Hotel contract"],
    monthNames = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),
    year = (t) => 2027 + Math.floor(t / 12),
    month = (t) => ((t % 12) + 12) % 12,
    date = (t) => monthNames[month(t)] + " " + year(t);
  const season = [
      0.67, 0.72, 0.91, 1, 1.08, 1.09, 1.11, 1.04, 1.02, 1.14, 1.36, 0.96,
    ],
    club = [
      0.36, 0.4, 2.33, 0.4, 0.42, 2.32, 0.38, 0.39, 2.33, 0.4, 2.31, 0.36,
    ];
  const defaults = {
    discount0: 0,
    discount1: 18,
    discount2: 44,
    marketing: 4800,
    fixed: 43500,
    cover: 2,
    priority: 0,
    first: 0,
    outsourcing: 0,
    terms: 2,
    buffer: 45000,
    hotel: 0,
    repair: 0,
  };
  wines.forEach((w, i) =>
    Object.assign(defaults, {
      ["price" + i]: w.price,
      ["tons" + i]: w.tons,
      ["yield" + i]: w.yield,
      ["bias" + i]: 0,
      ["cap" + i]: 6000,
    }),
  );
  const events = {
    slump: {
      title: "Demand contraction",
      start: 2,
      len: 5,
      size: 24,
      unit: "% lost",
      text: "Tasting room and wholesale demand fall. Club demand takes half the hit.",
    },
    excess: {
      title: "Excess inventory",
      start: 4,
      len: 4,
      size: 48,
      unit: "% lost",
      text: "A distributor pauses Chardonnay orders. Slower sell-through leaves more finished stock.",
    },
    failure: {
      title: "Equipment failure",
      start: 6,
      len: 3,
      size: 75,
      unit: "% capacity lost",
      text: "The bottling line loses capacity. Authorize a repair or reserve mobile bottling.",
    },
    inflation: {
      title: "Supplier inflation",
      start: 5,
      len: 9,
      size: 18,
      unit: "% increase",
      text: "New fruit contracts and packaging cost more. Signed fruit prices stay fixed.",
    },
    harvest: {
      title: "Compromised harvest",
      start: 8,
      len: 2,
      size: 27,
      unit: "% yield lost",
      text: "Fewer usable liters arrive per contracted ton. The fruit invoice remains due.",
    },
    opportunity: {
      title: "Hotel group offer",
      start: 10,
      len: 6,
      size: 460,
      unit: "bottles / month",
      text: "A hotel group requests Pinot at 65% of list with 90-day payment. Acceptance commits the remaining offer window.",
    },
  };
  const limits = {
    discount0: [0, 40],
    discount1: [0, 45],
    discount2: [20, 65],
    marketing: [0, 25000],
    fixed: [25000, 80000],
    cover: [1, 6],
    priority: [0, 2],
    first: [0, 2],
    outsourcing: [0, 4000],
    terms: [1, 3],
    buffer: [0, 200000],
    hotel: [0, 1],
    repair: [0, 1],
    capex: [0, 350000],
    draw: [0, 200000],
    repay: [0, 200000],
    line: [0, 1],
    bridgePay: [0, 400000],
  };
  wines.forEach((w, i) =>
    Object.assign(limits, {
      ["price" + i]: [15, 120],
      ["tons" + i]: [0, 65],
      ["yield" + i]: [450, 740],
      ["bias" + i]: [-50, 70],
      ["cap" + i]: [0, 9000],
      ["batch" + i]: [-1, 9000],
    }),
  );
  const once = [
    "capex",
    "draw",
    "repay",
    "line",
    "bridgePay",
    "batch0",
    "batch1",
    "batch2",
  ];
  function plan(stress = true) {
    return {
      changes: {},
      events: Object.fromEntries(
        Object.entries(events).map(([k, e]) => [
          k,
          { start: e.start, len: e.len, size: e.size, on: stress },
        ]),
      ),
      actual: [],
    };
  }
  function policy(p, t) {
    let a = { ...defaults, ...p.inherited };
    for (let k of once) a[k] = k.startsWith("batch") ? -1 : 0;
    for (let [m, row] of Object.entries(p.changes))
      if (+m <= t)
        for (let [k, x] of Object.entries(row))
          if (!once.includes(k) || +m === t) a[k] = x;
    return a;
  }
  function shock(p, k, t) {
    let e = p.events[k];
    return e.on && t >= e.start && t < e.start + e.len ? e.size : 0;
  }
  function demand(p, t, a, i, c, actual = false) {
    let w = wines[i],
      m = month(t),
      price = a["price" + i],
      disc = c === 3 ? 35 : a["discount" + c],
      net = round(price * (100 - disc)),
      base = w.price * (100 - [0, 18, 44, 35][c]);
    let q =
      (p.market || 1) *
      w.demand *
      [0.33, 0.3, 0.37][c] *
      (c === 0 ? season[m] : c === 1 ? club[m] : 0.8 + 0.2 * season[m]) *
      Math.pow(1.015, t / 12);
    let marketing = (1 + a.marketing / 4800) / 2;
    q *=
      Math.pow(net / base, -w.elastic * [1, 0.45, 1.25][c]) *
      Math.pow(marketing, [0.28, 0.1, 0.08][c]);
    q *= 1 - (shock(p, "slump", t) / 100) * (c === 1 ? 0.5 : 1);
    if (i === 1 && c === 2) q *= 1 - shock(p, "excess", t) / 100;
    if (c === 2) q *= 1 + 0.035 * (a.terms - 2);
    // Unconstrained demand is learned from closed months, so stockouts do not depress the next forecast.
    const wave = p.wave?.[t];
    if (wave && c < 3) {
      const lift =
        (wave.demand || 0) +
        (wave["wine" + i] || 0) +
        (wave["channel" + c] || 0);
      q *= Math.max(0.15, 1 + lift / 100) * (actual ? wave.surprise || 1 : 1);
    }
    let recent = p.actual.slice(0, t).slice(-3),
      learn = recent.length
        ? sum(recent, (m) => variation(m, i, c)) / recent.length
        : 1;
    q *= actual ? variation(t, i, c) : learn * (1 + a["bias" + i] / 100);
    if (c === 3) q = i === 0 && a.hotel ? shock(p, "opportunity", t) : 0;
    return { q: Math.max(0, round(q)), net, list: price * 100 };
  }
  function variation(t, i, c) {
    return (
      1 +
      0.09 * Math.sin(1.81 * t + 2.2 * i + 1.3 * c) +
      0.045 * Math.cos(0.71 * t + i - c)
    );
  }
  const blank = () => ({
    lots: [],
    ar: [],
    ap: [],
    assets: [],
    contracts: [],
    cash: 18500000,
    term: 29500000,
    credit: 0,
    bridge: 0,
    equity: 0,
    expanded: false,
    repairStart: null,
    accepted: null,
  });
  function lot(i, v, stage, q, cost, ready) {
    return { i, v, stage, q, cost, ready };
  }
  function opening() {
    let s = blank();
    s.ar = [
      { due: 0, value: 4800000 },
      { due: 1, value: 2700000 },
    ];
    s.ap = [
      { due: 0, value: 4200000 },
      { due: 1, value: 1800000 },
    ];
    s.assets = [{ cost: 39000000, left: 78 }];
    wines.forEach((w, i) => {
      let q = [2900, 4100, 1850][i],
        cost = [1350, 920, 1650][i],
        v = [2025, 2025, 2024][i];
      s.lots.push(
        lot(i, v - 1, "finished", round(q * 0.24), round(q * 0.24) * cost, 0),
        lot(
          i,
          v,
          "finished",
          q - round(q * 0.24),
          (q - round(q * 0.24)) * cost,
          0,
        ),
      );
      for (let [vintage, L, ready] of [
        [
          [2025, 5600, 0],
          [2026, 11900, 4],
        ],
        [[2026, 16200, 1]],
        [
          [2025, 8100, 0],
          [2026, 9400, 10],
        ],
      ][i])
        s.lots.push(
          lot(i, vintage, "bulk", L * 1000, L * [850, 580, 1010][i], ready),
        );
    });
    s.equity = balance(s).net;
    return s;
  }
  const value = (a) => sum(a, (r) => r.value),
    units = (s, i, stage) =>
      sum(s.lots, (l) => (l.i === i && l.stage === stage ? l.q : 0));
  function balance(s) {
    let ar = value(s.ar),
      ap = value(s.ap),
      ppe = sum(s.assets, (a) => a.cost),
      val = (k) => sum(s.lots, (l) => (l.stage === k ? l.cost : 0)),
      bulk = val("bulk"),
      packed = val("packed"),
      finished = val("finished"),
      inv = bulk + packed + finished,
      assets = s.cash + ar + inv + ppe,
      debt = s.term + s.credit + s.bridge,
      liabilities = ap + debt;
    return {
      cash: s.cash,
      ar,
      ap,
      ppe,
      bulk,
      packed,
      finished,
      inv,
      assets,
      debt,
      term: s.term,
      credit: s.credit,
      bridge: s.bridge,
      liabilities,
      equity: s.equity,
      net: assets - liabilities,
    };
  }
  function take(l, n) {
    if (n < 0 || n > l.q) throw Error("Invalid lot withdrawal");
    let cost = n === l.q ? l.cost : round((l.cost * n) / l.q);
    l.q -= n;
    l.cost -= cost;
    return cost;
  }
  function run(p, end = 18, uncertainty = null) {
    let s = p.initial ? JSON.parse(JSON.stringify(p.initial)) : opening(),
      rows = [],
      pol = Array.from({ length: end + 4 }, (_, t) => policy(p, t));
    // Planning may look ahead to announced events, but never to future realized demand.
    let acceptedFrom = Infinity;
    for (let t = 0; t < pol.length; t++)
      if (shock(p, "opportunity", t) && pol[t].hotel)
        acceptedFrom = Math.min(acceptedFrom, t);
    const projected = (t, i, c) =>
      demand(p, t, { ...pol[t], hotel: t >= acceptedFrom ? 1 : 0 }, i, c);
    for (let t = 0; t < end; t++) {
      let a = pol[t],
        m = month(t),
        y = year(t) + (p.years || 0),
        wave = p.wave?.[t] || {},
        closed = p.actual.includes(t),
        begin = balance(s),
        // Optional draws affect open transactions only. Scheduling sees the original forecast.
        drawFactors = closed ? null : uncertainty?.[t],
        costFactor = drawFactors?.cost ?? 1,
        infl =
          (1 + shock(p, "inflation", t) / 100) *
          costFactor *
          Math.max(0.5, 1 + (wave.inputs || 0) / 100);
      let warnings = [],
        moves = [],
        lines = [],
        products = wines.map((w, i) => ({
          i,
          openBulk: units(s, i, "bulk"),
          openFG: units(s, i, "finished"),
          openPacked: units(s, i, "packed"),
          received: 0,
          rejected: 0,
          fruit: 0,
          fruitCost: 0,
          converted: 0,
          packed: 0,
          released: 0,
          sold: 0,
          requested: 0,
          lost: 0,
          demand: 0,
          revenue: 0,
          cogs: 0,
        }));
      let exp = {
        overhead: (a.fixed + (wave.expense || 0)) * 100,
        marketing: a.marketing * 100,
        fulfillment: 0,
        storage: 0,
        repair: 0,
        penalty: 0,
        waste: 0,
        interest: round(
          (s.term * 0.062) / 12 +
            (s.credit * (0.09 + (wave.rate || 0) / 100)) / 12 +
            (s.bridge * 0.19) / 12,
        ),
        depreciation: 0,
      };
      let additions = 0,
        capex = (a.capex + (p.committedCapex?.[t] ?? 0)) * 100,
        capacity = Math.max(
          0,
          3300 + (s.expanded ? 1500 : 0) + (wave.slots || 0),
        ),
        mobile = a.outsourcing,
        inside = 0,
        outside = 0;
      if (wave.delay)
        for (const item of s.ar) if (item.due === t) item.due += wave.delay;
      for (const { i, q, price } of [
        wave.purchase,
        ...(wave.spot || []),
      ].filter(Boolean)) {
        const cost = q * price;
        s.lots.push(lot(i, y - 1, "finished", q, cost, t));
        additions += cost;
        s.ap.push({ due: t + 1, value: cost });
        products[i].bought = (products[i].bought || 0) + q;
        moves.push({ i, v: y - 1, kind: "Spot purchase", q, cost });
      }
      const writeoff = round(
          (value(s.ar.filter((r) => r.due <= t)) * (wave.defaultPct || 0)) /
            100,
        ),
        dividend = (wave.dividend || 0) * 100;
      exp.overhead += writeoff;
      let collect = value(s.ar.filter((r) => r.due <= t)) - writeoff,
        pay = value(s.ap.filter((r) => r.due <= t));
      s.ar = s.ar.filter((r) => r.due > t);
      s.ap = s.ap.filter((r) => r.due > t);
      const invoice = (v, delay = 1) => {
        if (v)
          s.ap.push({ due: t + delay + (wave.supplierDays || 0), value: v });
      };
      if (m === 5)
        wines.forEach((w, i) =>
          s.contracts.push({
            i,
            v: y,
            due: t + w.pick - 5,
            tons: a["tons" + i],
            price: round(w.fruit * infl * (100 + (wave.grower || 0))),
          }),
        );
      if (a.line && !s.expanded) {
        s.expanded = true;
        capex += 11500000;
      }
      if (capex) s.assets.push({ cost: capex, left: 96 });
      for (let asset of s.assets)
        if (asset.left) {
          let d = round(asset.cost / asset.left);
          asset.cost -= d;
          asset.left--;
          exp.depreciation += d;
        }
      let failed = shock(p, "failure", t);
      if (failed && a.repair && s.repairStart !== p.events.failure.start) {
        exp.repair = 1250000;
        s.repairStart = p.events.failure.start;
      }
      if (failed && s.repairStart !== p.events.failure.start)
        capacity = Math.floor(capacity * (1 - failed / 100));
      if (failed)
        warnings.push(
          exp.repair
            ? "Line repaired for $12,500."
            : s.repairStart === p.events.failure.start
              ? "Repair protects this month’s capacity."
              : "Line outage reduces available bottling hours.",
        );
      for (let l of s.lots)
        if (l.stage === "packed" && l.ready <= t) {
          l.stage = "finished";
          products[l.i].released += l.q;
          moves.push({ i: l.i, v: l.v, kind: "Release", q: l.q, cost: l.cost });
        }
      // Harvest contracts are take-or-pay. Crush and tank limits are shared in product order.
      let crush = 48000;
      const order = [a.first, (a.first + 1) % 3, (a.first + 2) % 3];
      for (let i of order)
        for (let c of s.contracts.filter((c) => c.due === t && c.i === i)) {
          let w = wines[i],
            b = products[i],
            kg = round(c.tons * 1000),
            yieldML = round(
              a["yield" + i] *
                (1 - shock(p, "harvest", t) / 100) *
                (drawFactors?.yield ?? 1) *
                Math.max(
                  0.35,
                  1 +
                    ((wave.crop || 0) +
                      (closed ? wave.harvestSurprise || 0 : 0)) /
                      100,
                ),
            ),
            space = 55000000 - sum(products, (x) => units(s, x.i, "bulk"));
          let use = yieldML
              ? Math.min(kg, crush, Math.floor(space / yieldML))
              : 0,
            L = use * yieldML,
            fruitCost = round((kg * c.price) / 1000),
            waste = kg ? round((fruitCost * (kg - use)) / kg) : 0,
            process = round((use * w.conversion * costFactor) / 10);
          crush -= use;
          b.fruit = kg;
          b.fruitCost = fruitCost;
          b.received = L;
          b.rejected = kg - use;
          b.yieldML = yieldML;
          exp.waste += waste;
          invoice(fruitCost, 2);
          invoice(process);
          if (L) {
            s.lots.push(
              lot(i, c.v, "bulk", L, fruitCost - waste + process, t + w.age),
            );
            additions += fruitCost - waste + process;
            moves.push({
              i,
              v: y,
              kind: "Harvest · L",
              q: L / 1000,
              cost: fruitCost - waste + process,
            });
          }
          if (b.rejected)
            warnings.push(
              w.short +
                " · " +
                b.rejected +
                " kg paid for but lost to crush or tank limits.",
            );
        }
      // Bottle against next month's demand plus target cover. Today’s shipments use released stock only.
      for (let i of order) {
        let b = products[i],
          w = wines[i],
          forecast = (h) => sum(channels, (_, c) => projected(t + h, i, c).q),
          available = Math.max(0, units(s, i, "finished") - forecast(0)),
          target = round(
            (wave.gmBias
              ? sum(channels, (_, c) => {
                  const q = projected(t + 1, i, c).q;
                  return c === 3 ? q : round(q * (1 + wave.gmBias / 100));
                })
              : forecast(1)) +
              (Math.max(0, a.cover - 1) * (forecast(2) + forecast(3))) / 2,
          );
        b.requested =
          a["batch" + i] >= 0
            ? a["batch" + i]
            : Math.min(a["cap" + i], Math.max(0, target - available));
        if (closed) b.requested = p.locked[t][i];
        let left = b.requested;
        for (let l of s.lots
          .filter((l) => l.i === i && l.stage === "bulk" && l.ready <= t)
          .sort((a, b) => a.v - b.v)) {
          let n = Math.min(
            left,
            Math.floor(l.q / 780),
            capacity - inside + mobile - outside,
          );
          if (!n) continue;
          let own = Math.min(n, capacity - inside),
            external = n - own,
            pack = n * round(w.pack * infl) + external * 275,
            transfer = take(l, n * 780);
          inside += own;
          outside += external;
          left -= n;
          b.packed += n;
          b.converted += n * 780;
          invoice(pack);
          additions += pack;
          s.lots.push(lot(i, l.v, "packed", n, transfer + pack, t + 1));
          moves.push({
            i,
            v: l.v,
            kind: "Bottle",
            q: n,
            cost: transfer + pack,
          });
        }
        if (left)
          warnings.push(
            w.short +
              " · " +
              left +
              " requested bottles deferred by mature wine or line capacity. Replan next month.",
          );
      }
      if (shock(p, "opportunity", t) && a.hotel)
        s.accepted = p.events.opportunity.start;
      let accepted = s.accepted === p.events.opportunity.start;
      let direct = 0,
        creditSales = 0;
      for (let i = 0; i < 3; i++) {
        let b = products[i];
        for (let c of [
          [3, 1, 0, 2],
          [3, 0, 1, 2],
          [3, 2, 1, 0],
        ][a.priority]) {
          let f = projected(t, i, c),
            d = closed
              ? demand(p, t, { ...a, hotel: accepted ? 1 : 0 }, i, c, true)
              : drawFactors && c !== 3
                ? { ...f, q: round(f.q * drawFactors.demand) }
                : f,
            remaining = d.q,
            cogs = 0;
          for (let l of s.lots
            .filter((l) => l.i === i && l.stage === "finished")
            .sort((a, b) => a.v - b.v)) {
            let n = Math.min(l.q, remaining);
            if (!n) continue;
            let k = take(l, n);
            remaining -= n;
            cogs += k;
            moves.push({ i, v: l.v, kind: channels[c], q: n, cost: k });
          }
          let sold = d.q - remaining,
            revenue = sold * d.net,
            fee = sold * [490, 540, 155, 215][c],
            penalty = c === 3 ? remaining * 600 : 0;
          if (c < 2) direct += revenue;
          else if (revenue) {
            creditSales += revenue;
            s.ar.push({
              due: t + (c === 3 ? 3 : a.terms) + (wave.terms || 0),
              value: revenue,
            });
          }
          exp.fulfillment += fee;
          exp.penalty += penalty;
          b.sold += sold;
          b.lost += remaining;
          b.demand += d.q;
          b.revenue += revenue;
          b.cogs += cogs;
          lines.push({
            i,
            c,
            forecast: closed ? (p.frozen?.[t]?.[i * 4 + c] ?? f.q) : f.q,
            demand: d.q,
            sold,
            lost: remaining,
            net: d.net,
            list: d.list,
            revenue,
            cogs,
            fee,
            penalty,
          });
        }
        b.bulk = units(s, i, "bulk");
        b.fg = units(s, i, "finished");
        b.wait = units(s, i, "packed");
        b.mature = sum(s.lots, (l) =>
          l.i === i && l.stage === "bulk" && l.ready <= t ? l.q : 0,
        );
        if (b.lost)
          warnings.push(
            wines[i].short + " · " + b.lost + " bottles of demand unfilled.",
          );
      }
      s.lots = s.lots.filter((l) => l.q > 0);
      exp.storage = round(
        sum(products, (b) => (b.bulk / 1000) * 3.5 + (b.fg + b.wait) * 11),
      );
      let revenue = sum(lines, (l) => l.revenue),
        cogs = sum(lines, (l) => l.cogs),
        gross = revenue - cogs,
        opex = sum(Object.values(exp)) - exp.interest - exp.depreciation,
        ebitda = gross - opex,
        ebit = ebitda - exp.depreciation,
        profit = ebit - exp.interest;
      let receipts = direct + collect,
        operating = receipts - pay - opex + exp.waste + writeoff - exp.interest;
      let principal = Math.min(s.term, 325000);
      s.term -= principal;
      const limit = Math.max(0, 20000000 + (wave.limit || 0) * 100);
      let repay = Math.min(s.credit, a.repay * 100),
        draw = Math.min(Math.max(0, limit - s.credit + repay), a.draw * 100);
      s.credit += draw - repay;
      let bridgePay = Math.min(s.bridge, a.bridgePay * 100);
      s.bridge -= bridgePay;
      let free =
        begin.cash +
        operating -
        capex -
        principal +
        draw -
        repay -
        bridgePay -
        dividend;
      let auto = Math.min(
        Math.max(0, limit - s.credit),
        Math.max(0, a.buffer * 100 - free),
      );
      s.credit += auto;
      draw += auto;
      let emergency = Math.max(0, -free - auto);
      s.bridge += emergency;
      s.cash = free + auto + emergency;
      if (emergency)
        warnings.push(
          "Emergency borrowing required. The 19% bridge exposes the unfunded gap.",
        );
      if (s.cash < a.buffer * 100)
        warnings.push("Cash falls below the chosen reserve.");
      s.equity += profit - dividend;
      let endBal = balance(s),
        financing = draw + emergency - repay - principal - bridgePay - dividend;
      let checks = {
        bulk: sum(products, (b) =>
          Math.abs(b.openBulk + b.received - b.converted - b.bulk),
        ),
        bottles: sum(
          products,
          (b) =>
            Math.abs(b.openFG + (b.bought || 0) + b.released - b.sold - b.fg) +
            Math.abs(b.openPacked + b.packed - b.released - b.wait) +
            Math.abs(b.sold + b.lost - b.demand),
        ),
        volume: sum(products, (b) => Math.abs(b.converted - 780 * b.packed)),
        inventory: begin.inv + additions - cogs - endBal.inv,
        cash: begin.cash + operating - capex + financing - endBal.cash,
        indirect:
          profit +
          exp.depreciation -
          (endBal.ar - begin.ar) -
          (endBal.inv - begin.inv) +
          (endBal.ap - begin.ap) -
          operating,
        receivables: begin.ar + creditSales - collect - writeoff - endBal.ar,
        payables: begin.ap + additions + exp.waste - pay - endBal.ap,
        debt: begin.debt + financing + dividend - endBal.debt,
        balance: endBal.assets - endBal.liabilities - endBal.equity,
        capacity: Math.max(
          0,
          inside - capacity,
          outside - mobile,
          -crush,
          sum(products, (b) => b.bulk) - 55000000,
          s.credit - Math.max(limit, begin.credit),
          ...products.map((b) => b.packed - b.requested),
        ),
        nonnegative: s.lots.filter((l) => l.q < 0 || l.cost < 0).length,
      };
      for (let [k, x] of Object.entries(checks))
        if (x !== 0) throw Error(date(t) + " failed " + k + " by " + x);
      rows.push({
        t,
        closed,
        begin,
        b: endBal,
        a,
        exp,
        revenue,
        cogs,
        gross,
        opex,
        ebitda,
        ebit,
        profit,
        receipts,
        direct,
        collect,
        pay,
        operating,
        capex,
        principal,
        draw,
        repay,
        bridgePay,
        emergency,
        ...(p.wave ? { dividend, writeoff } : {}),
        financing,
        additions,
        capacity,
        mobile,
        inside,
        outside,
        accepted,
        products,
        lines,
        warnings,
        moves,
        checks,
        lots: s.lots.map((l) => ({ ...l })),
        contracts: s.contracts.filter((c) => c.due > t).map((c) => ({ ...c })),
        ar: s.ar.map((x) => ({ ...x })),
        ap: s.ap.map((x) => ({ ...x })),
        sold: sum(products, (b) => b.sold),
        demand: sum(products, (b) => b.demand),
        lost: sum(products, (b) => b.lost),
      });
    }
    if (p.capture) p.ending = JSON.parse(JSON.stringify(s));
    return rows;
  }
  function close(p) {
    let t = p.actual.length,
      r = run(p, t + 1)[t];
    p.frozen ??= {};
    p.frozen[t] = wines.flatMap((_, i) =>
      channels.map(
        (_, c) => r.lines.find((l) => l.i === i && l.c === c).forecast,
      ),
    );
    p.locked ??= {};
    p.locked[t] = r.products.map((b) => b.requested);
    p.actual.push(t);
  }
  function summary(rows) {
    let last = rows.at(-1),
      total = (k) => sum(rows, (r) => r[k]),
      revenue = total("revenue"),
      gross = total("gross");
    return {
      revenue,
      gross,
      margin: ratio(gross, revenue),
      profit: total("profit"),
      operating: total("operating"),
      cash: last.b.cash,
      debt: last.b.debt,
      netCash: last.b.cash - last.b.debt,
      inv: last.b.inv,
      low: Math.min(...rows.map((r) => r.b.cash)),
      peak: Math.max(...rows.map((r) => r.b.bridge)),
      fill: ratio(total("sold"), total("demand")),
      lost: total("lost"),
      sold: total("sold"),
      equity: last.b.equity,
    };
  }
  return {
    wines,
    channels,
    events,
    defaults,
    limits,
    once,
    monthNames,
    year,
    month,
    date,
    sum,
    ratio,
    plan,
    policy,
    shock,
    run,
    close,
    summary,
    opening,
    balance,
  };
})();
if (typeof module !== "undefined") module.exports = Winery;
