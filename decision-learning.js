// Reconstruct each benchmark with the same vintage and contract market.
// Closed results never use the pending draft. All monetary quantities are cents.
const CellarLearning = (() => {
  const C =
      typeof Challenge === "undefined"
        ? require("./decision-challenge")
        : Challenge,
    W = typeof Winery === "undefined" ? require("./decision-engine") : Winery;
  const run = (g, history) =>
    W.run(C.plan(history, null, g.seed, C.market(g)), 24);
  function omit(g, i) {
    return run(
      g,
      g.history.map((d, j) => (i === j ? { changes: {} } : d)),
    );
  }
  function series(rows, key) {
    let profit = 0,
      sold = 0,
      demand = 0;
    return rows.slice(0, 18).map((r) => {
      profit += r.profit;
      sold += r.sold;
      demand += r.demand;
      return key === "cash"
        ? r.b.cash - r.b.bridge
        : key === "service"
          ? 100 * W.ratio(sold, demand)
          : profit;
    });
  }
  function gates(g, v) {
    const mark = Math.round(v.total * 10) / 10,
      peak = Math.max(v.rows[17].b.bridge, v.h.peak);
    return [
      mark >= C.target(g),
      v.s.profit > 0,
      v.s.sold > 0 && 10 * v.s.sold >= 9 * (v.s.sold + v.s.lost),
      peak === 0,
    ];
  }
  function effects(g, v) {
    return g.history.map((d, i) => {
      const alt = omit(g, i),
        s = C.score(alt);
      return {
        i,
        label: d.label,
        now: v.rows[i].profit - alt[i].profit,
        profit: v.s.profit - s.s.profit,
        fill: 100 * (v.s.fill - s.s.fill),
        cash: v.s.cash - s.s.cash,
        points: v.total - s.total,
      };
    });
  }
  function honors(g, v) {
    if (g.history.length !== 18) return [];
    const rows = v.rows.slice(0, 18),
      r = C.settlement(g, v.rows),
      out = [];
    if (rows.every((x) => !x.emergency && !x.b.bridge))
      out.push(["Cash is king", "No emergency borrowing in 18 months."]);
    if (v.s.fill >= 0.95 && v.axes[3][1] >= 1.2)
      out.push([
        "Inventory whisperer",
        "At least 95% shipped and 1.2 annual stock turns.",
      ]);
    if (v.s.profit > 0 && Math.min(...series(rows, "earnings")) <= -2500000)
      out.push([
        "Turnaround artist",
        "Recovered from a cumulative loss of at least $25,000 to finish profitable.",
      ]);
    if (
      v.s.profit > 0 &&
      rows.some((x) => x.products.some((p) => p.rejected > 0))
    )
      out.push([
        "Against all odds",
        "Finished profitable despite rejected harvest fruit.",
      ]);
    if (!r.renew && r.severance >= r.contract.salary / 4)
      out.push([
        "Golden parachute",
        "Left with at least three months of severance.",
      ]);
    return out;
  }
  return { run, omit, series, gates, effects, honors };
})();
if (typeof module !== "undefined") module.exports = CellarLearning;
