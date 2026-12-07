const Risk = (() => {
  const W =
    typeof Winery === "undefined" ? require("./decision-engine.js") : Winery;
  function generator(seed) {
    let x = seed >>> 0;
    const u = () =>
      ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
    return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  }
  function factor(cv, z) {
    let sigma = Math.sqrt(Math.log1p((cv / 100) ** 2));
    return Math.exp(sigma * z - (sigma * sigma) / 2);
  }
  function draws(start, end, settings, normal) {
    let path = [],
      z,
      annual;
    for (let t = start; t < end; t++) {
      if (t === start || W.month(t) === 0)
        annual = {
          yield: factor(settings.yield, normal()),
          cost: factor(settings.cost, normal()),
        };
      z =
        t === start ? normal() : 0.65 * z + Math.sqrt(1 - 0.65 ** 2) * normal();
      path[t] = { ...annual, demand: factor(settings.demand, z) };
    }
    return path;
  }
  function trial(p, end, begin, settings, normal) {
    let open = p.actual.length,
      rows = W.run(p, end, draws(open, end, settings, normal)).slice(begin),
      s = W.summary(rows),
      future = rows.filter((x) => !x.closed);
    return {
      profit: s.profit,
      cash: s.cash,
      low: s.low,
      fill: s.fill,
      net: s.netCash,
      bridge: W.sum(future, (x) => x.emergency),
      reserve: future.some((x) => x.b.cash < x.a.buffer * 100),
      credit: future.some((x) => x.draw > 0),
      first: future.find((x) => x.emergency)?.t ?? -1,
      monthly: rows.map((x) => x.b.cash),
    };
  }
  function quantile(sorted, q) {
    let i = (sorted.length - 1) * q,
      l = Math.floor(i);
    return sorted[l] + (sorted[Math.ceil(i)] - sorted[l]) * (i - l);
  }
  function stats(values) {
    let a = [...values].sort((x, y) => x - y);
    return [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => quantile(a, q));
  }
  return { generator, draws, trial, stats, quantile };
})();
if (typeof module !== "undefined") module.exports = Risk;
