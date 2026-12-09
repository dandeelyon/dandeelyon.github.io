// Advisory estimates are noisy signals. They never change realized demand.
// Only an explicit manager instruction changes the automatic bottling target.
const CellarCoach = (() => {
  const W =
      typeof Winery === "undefined" ? require("./decision-engine") : Winery,
    C =
      typeof Challenge === "undefined"
        ? require("./decision-challenge")
        : Challenge,
    V =
      typeof VintageWorld === "undefined"
        ? require("./decision-vintage")
        : VintageWorld;
  const { sum } = W;
  function signals(g, m) {
    const draw = (j, k) => V.draw(g.seed, j, k) - 0.5;
    // Both groups partially observe the same underlying demand movement.
    // Neither observes next month's event, policy, realized orders or inventory.
    const signal = 16 * draw(m + 1, "orders"),
      seasonBias = 18 * draw(0, "sales-outlook");
    return {
      sales: Math.round(
        4 + seasonBias + signal * 0.55 + 28 * draw(m, "sales-noise"),
      ),
      field: Math.round(signal * 0.8 + 24 * draw(m, "field-noise")),
    };
  }
  const bias = (g, m, call) =>
    call === "sales"
      ? signals(g, m).sales
      : call === "field"
        ? signals(g, m).field
        : Number(call || 0);
  function choose(g, d, call) {
    const changes = { ...d.changes };
    delete changes.gmBias;
    if (call)
      changes.gmBias =
        call === "team" ? recommend(g, d).k : bias(g, g.history.length, call);
    return { ...d, changes, call };
  }
  function estimate(row, shift) {
    return sum(row.lines, (x) =>
      x.c === 3 ? x.demand : Math.round(x.demand * (1 + shift / 100)),
    );
  }
  function forecast(g, d = g.draft, shock = 0) {
    const m = g.history.length,
      p = C.build(g, g.history, d);
    const stress = shock
      ? Array.from({ length: m + 3 }, () => ({
          demand: 1 + shock / 100,
          cost: 1,
          yield: 1,
        }))
      : null;
    const rows = W.run(p, m + 3, stress).slice(m);
    return {
      rows,
      earnings: sum(rows, (r) => r.profit),
      cash: Math.min(...rows.map((r) => r.b.cash - r.b.bridge)),
      lost: sum(rows, (r) => r.lost),
      packed: rows[0].inside + rows[0].outside,
      bridge: Math.max(...rows.map((r) => r.b.bridge)),
    };
  }
  function record(g, d) {
    const m = g.history.length;
    if (!g.world || m >= 17) return d;
    const team = recommend(g, d),
      next = forecast(g, d).rows[1],
      s = signals(g, m);
    return {
      ...d,
      read: {
        base: next.demand,
        sales: estimate(next, s.sales),
        field: estimate(next, s.field),
        team: { k: team.k, center: team.center },
        mine: estimate(
          next,
          d.call === "team" ? team.center : bias(g, m, d.call),
        ),
        salesShift: s.sales,
      },
    };
  }
  // Compare operating policies using only the information on the desk today.
  // Sales and field estimates are forecasts, not inventory targets.
  const adviceCache = new Map();
  function recommend(g, d) {
    const m = g.history.length,
      changes = { ...d.changes };
    delete changes.gmBias;
    const key = JSON.stringify([
      g.seed,
      g.carry,
      g.history.map((h) => [h.changes, h.read]),
      changes,
    ]);
    if (adviceCache.has(key)) return adviceCache.get(key);
    const p = C.build(g, g.history, { changes }),
      base = W.run(p, m + 4),
      s = signals(g, m);
    const past = recordBook(g, base).slice(-6);
    const biasPct = (k) =>
      (100 * sum(past, (x) => (x[k] - x.actual) / Math.max(1, x.base))) /
      (past.length + 4);
    const salesBias = biasPct("sales"),
      fieldBias = biasPct("field");
    const center = Math.round(
      Math.max(
        -18,
        Math.min(
          18,
          0.35 * (s.sales - salesBias) + 0.35 * (s.field - fieldBias),
        ),
      ),
    );
    const cases = [-14, 0, 14].map((dx) =>
      Array.from({ length: m + 4 }, (_, j) => ({
        demand: 1 + (j === m ? 0 : dx + center) / 100,
        cost: 1,
        yield: 1,
      })),
    );
    const candidates = [0, -15, 15, -30, 30, -50, 50, -70].map((k) => {
      p.wave[m].gmBias = k;
      const paths = cases.map((draw) => {
        const rs = W.run(p, m + 4, draw).slice(m);
        const earned = sum(rs, (r) => r.profit),
          lost = sum(rs, (r) => r.lost),
          bridge = Math.max(...rs.map((r) => r.b.bridge));
        return {
          earned,
          lost,
          bridge,
          utility: earned - 300 * lost - 0.025 * bridge,
          packed: rs[0].inside + rs[0].outside,
        };
      });
      const score =
        (paths[0].utility + 2 * paths[1].utility + paths[2].utility) / 4;
      return {
        k,
        score,
        packed: paths[1].packed,
        upLost: paths[2].lost,
        lowCash: paths[0].bridge,
      };
    });
    const house = candidates[0],
      best = candidates.reduce((a, b) => (b.score > a.score + 0.5 ? b : a));
    const result = { ...best, house, center, salesBias, count: past.length };
    if (adviceCache.size > 75) adviceCache.clear();
    adviceCache.set(key, result);
    return result;
  }
  // Replay through a later close. Only the named instruction is changed.
  function replay(g, rows, i, end, changes) {
    const h = g.history.slice(0, end);
    h[i] = { ...h[i], changes };
    const alt = W.run(C.build(g, h), end);
    const diff = (f, last = end) =>
      sum(rows.slice(i, last), f) - sum(alt.slice(i, last), f);
    const last = end - 1;
    return {
      months: end - i,
      actual: rows[i + 1]?.demand,
      packed: diff((r) => r.inside + r.outside),
      profit: diff((r) => r.profit),
      early: diff((r) => r.profit, Math.min(end, i + 2)),
      sold: diff((r) => r.sold),
      lost: diff((r) => r.lost),
      sales: diff((r) => r.revenue),
      gross: diff((r) => r.gross),
      storage: diff((r) => r.exp.storage),
      cash: rows[last].b.cash - alt[last].b.cash,
      stock: rows[last].b.finished - alt[last].b.finished,
    };
  }
  function compare(g, rows, i, end = i + 2, against = null) {
    const d = g.history[i];
    if (!d?.read || i + 1 >= g.history.length) return null;
    const benchmark =
      against ||
      (d.call === "team" || (!d.read.team && d.call === "sales")
        ? "house"
        : d.read.team
          ? "team"
          : "sales");
    const changes = { ...d.changes };
    delete changes.gmBias;
    if (benchmark === "sales") changes.gmBias = d.read.salesShift;
    if (benchmark === "team") changes.gmBias = d.read.team.k;
    return {
      ...replay(g, rows, i, Math.min(end, g.history.length), changes),
      benchmark,
      vsSales: benchmark === "sales",
    };
  }
  function tradeoffs(g, rows, i, end) {
    const d = g.history[i],
      r = rows[i],
      out = [];
    const test = (kind, label, patch) =>
      out.push({
        kind,
        label,
        ...replay(g, rows, i, end, { ...d.changes, ...patch }),
      });
    if (d.read && end > i + 1) {
      if (d.read.team) {
        const followed = d.call === "team";
        out.push({
          kind: "operations",
          label: followed
            ? "keeping the house bottling schedule"
            : "following Operations",
          ...compare(g, rows, i, end, followed ? "house" : "team"),
        });
      }
      const x = compare(g, rows, i, end, "sales");
      if (d.call !== "sales")
        out.push({ kind: "sales", label: "matching the Sales forecast", ...x });
      else
        out.push({
          kind: "pitch",
          label: "keeping the house bottling schedule",
          ...compare(g, rows, i, end, "house"),
        });
    }
    if (r.a.cover < 2)
      test("lean", "holding two months of cover", { cover: 2 });
    if (r.a.cover > 1)
      test("stock", "running with one month of cover", { cover: 1 });
    if (r.a.discount2 < 52)
      test("volume", "offering a 52% wholesale discount", { discount2: 52 });
    if (r.a.discount2 > 44)
      test("discount", "limiting the wholesale discount to 44%", {
        discount2: 44,
      });
    if (r.a.discount2 < 44)
      test("price", "offering the usual 44% wholesale discount", {
        discount2: 44,
      });
    if (r.a.marketing < 4800)
      test("cut", "keeping the $4,800 monthly marketing budget", {
        marketing: 4800,
      });
    if (r.a.marketing > 4800)
      test("spend", "limiting monthly marketing to $4,800", {
        marketing: 4800,
      });
    if (r.a.price0 > 48 || r.a.price1 > 32 || r.a.price2 > 68)
      test("price", "using opening list prices", {
        price0: 48,
        price1: 32,
        price2: 68,
      });
    return out;
  }
  function recordBook(g, rows, end = g.history.length) {
    return g.history
      .slice(0, Math.max(0, end - 1))
      .flatMap((d, i) =>
        d.read
          ? [{ i, ...d.read, actual: rows[i + 1].demand, call: d.call }]
          : [],
      );
  }
  return {
    recommend,
    tradeoffs,
    signals,
    bias,
    choose,
    estimate,
    forecast,
    record,
    compare,
    recordBook,
  };
})();
if (typeof module !== "undefined") module.exports = CellarCoach;
