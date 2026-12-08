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
    if (call) changes.gmBias = bias(g, g.history.length, call);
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
    const next = forecast(g, d).rows[1],
      s = signals(g, m);
    return {
      ...d,
      read: {
        base: next.demand,
        sales: estimate(next, s.sales),
        field: estimate(next, s.field),
        mine: estimate(next, bias(g, m, d.call)),
        salesShift: s.sales,
      },
    };
  }
  function compare(g, rows, i) {
    const d = g.history[i];
    if (!d?.read || i + 1 >= g.history.length) return null;
    const vsSales = d.call !== "sales",
      changes = { ...d.changes };
    if (vsSales) changes.gmBias = d.read.salesShift;
    else delete changes.gmBias;
    const h = g.history.slice(0, i + 2);
    h[i] = { ...d, changes };
    const alt = W.run(C.build(g, h), i + 2);
    const diff = (f) =>
      sum(rows.slice(i, i + 2), f) - sum(alt.slice(i, i + 2), f);
    return {
      vsSales,
      actual: rows[i + 1].demand,
      packed: diff((r) => r.inside + r.outside),
      profit: diff((r) => r.profit),
      sold: diff((r) => r.sold),
      cash: rows[i + 1].b.cash - alt[i + 1].b.cash,
      stock: rows[i + 1].b.finished - alt[i + 1].b.finished,
    };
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
