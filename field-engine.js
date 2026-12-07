const Field = (() => {
  const D =
    typeof module !== "undefined"
      ? require("./territory-data.js")
      : { accounts, hubs, km, dbscan };
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0),
    ratio = (a, b) => (b ? a / b : 0);
  const bases = D.hubs.map(([name, state, y, x], i) => ({
    name,
    state,
    x,
    y,
    i,
    country: D.accounts.find((r) => r.i === i).country,
  }));
  const universe = D.accounts.map((r, j) => {
    const customer = r.status === "Customer",
      tier = ["Core", "Growth", "Strategic"][
        r.potential >= 35000 ? 2 : r.potential >= 17500 ? 1 : 0
      ],
      stage = ((j * 31 + 17) % 100) / 100,
      prob = customer ? 0.06 + 0.16 * stage : 0.12 + 0.33 * stage,
      margin = [0.39, 0.29, 0.34][
        ["Estate", "Cooperative", "Independent"].indexOf(r.type)
      ],
      minutes = tier === "Strategic" ? 90 : tier === "Growth" ? 65 : 45;
    return {
      ...r,
      customer,
      tier,
      prob,
      margin,
      minutes,
      value: Math.round(100 * r.potential * margin * prob) / 100,
    };
  });
  const defaults = () => ({
    country: "All",
    market: -1,
    type: "All",
    eps: 65,
    min: 5,
    budget: 12500,
    days: 5,
    hours: 8,
    radius: 180,
    speed: 66,
    bases: [0, 2, 5, 7],
    caps: [5, 5, 5, 5],
    goal: "Mixed",
    balance: 35,
    density: 15,
    policy: {},
  });
  function scope(p, challenge) {
    let a = universe.filter(
      (r) =>
        challenge ||
        ((p.country === "All" || r.country === p.country) &&
          (p.market < 0 || r.i === p.market) &&
          (p.type === "All" || r.type === p.type)),
    );
    let k = D.dbscan(a, p.eps, p.min);
    return a.map((r, i) => ({ ...r, k: k[i] }));
  }
  const dist = (a, b) => D.km(a, b) * 1.25;
  function length(home, stops) {
    return (
      stops.reduce((s, b, i) => s + dist(i ? stops[i - 1] : home, b), 0) +
      (stops.length ? dist(stops.at(-1), home) : 0)
    );
  }
  function improve(home, stops) {
    let a = stops.slice(),
      best = length(home, a),
      changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < a.length - 1; i++)
        for (let j = i + 1; j < a.length; j++) {
          let b = a
              .slice(0, i)
              .concat(a.slice(i, j + 1).reverse(), a.slice(j + 1)),
            v = length(home, b);
          if (v < best - 1e-7) {
            best = v;
            a = b;
            changed = true;
          }
        }
    }
    return a;
  }
  const travelCost = (km) => Math.round(km * 72),
    setup = 85000,
    dayCost = 18500,
    visitCost = 4800;
  function config(p, challenge) {
    return challenge
      ? {
          ...p,
          budget: 12500,
          days: 5,
          hours: 8,
          radius: 180,
          speed: 66,
          bases: p.bases.slice(0, 4),
        }
      : p;
  }
  function allowed(p, r, j) {
    let rule = p.policy[r.id];
    return rule !== "skip" && (!rule?.startsWith("rep") || rule === "rep" + j);
  }
  function reachable(p, r, h) {
    let d = dist(r, h);
    return (
      h.country === r.country &&
      d <= p.radius &&
      (2 * d * 60) / p.speed + r.minutes <= p.hours * 60 + 1e-8
    );
  }
  function priority(p, r) {
    let value = r.value / 2800,
      goal = {
        Mixed: 0.55 * value + 0.45,
        Contribution: value,
        Reach: 1,
        Acquisition: r.customer ? 0.12 : 1 + value,
        Retention: r.customer ? 1 + value : 0.12,
      }[p.goal];
    return (
      goal *
      (r.k < 0 ? 1 : 1 + p.density / 100) *
      (p.policy[r.id] === "first" ? 100 : 1)
    );
  }
  function solve(plan, challenge = false, input = null) {
    let p = config(plan, challenge),
      a = input || scope(p, challenge),
      reps = p.bases.map((b, j) => ({
        j,
        home: b < 0 ? null : bases[b],
        minutes: 0,
        days: Array.from({ length: Math.min(p.days, p.caps[j]) }, (_, i) => ({
          i,
          stops: [],
          km: 0,
          service: 0,
        })),
      }));
    let spent = reps.filter((r) => r.home).length * setup;
    if (spent > p.budget * 100)
      throw Error(
        "Base commitments exceed the budget. Stand down a representative or raise the planning budget.",
      );
    let todo = new Set(a),
      owners = {},
      saving = 0;
    const eligible = new Map(
      a.map((r) => [
        r,
        reps.filter(
          (z) => z.home && allowed(p, r, z.j) && reachable(p, r, z.home),
        ),
      ]),
    );
    while (todo.size) {
      let best = null;
      for (let r of todo)
        for (let rep of eligible.get(r)) {
          let fresh = false;
          for (let day of rep.days) {
            let stops = day.stops,
              n = stops.length;
            if (!n && fresh) continue;
            if (!n) fresh = true;
            let extra = Infinity,
              idx = 0;
            for (let i = 0; i <= n; i++) {
              let u = stops[i - 1] || rep.home,
                v = stops[i] || rep.home,
                d = dist(u, r) + dist(r, v) - dist(u, v);
              if (d < extra) {
                extra = d;
                idx = i;
              }
            }
            let km = day.km + extra,
              minutes = r.minutes + (extra * 60) / p.speed,
              cost =
                visitCost +
                (!n ? dayCost : 0) +
                travelCost(km) -
                travelCost(day.km);
            if (
              day.service + r.minutes + (km * 60) / p.speed >
                60 * p.hours + 1e-8 ||
              spent + cost > p.budget * 100
            )
              continue;
            let rank =
              priority(p, r) /
              (minutes + cost / 450) /
              (1 +
                (((4 * p.balance) / 100) * rep.minutes) /
                  (60 * p.hours * p.days));
            if (!best || rank > best.rank)
              best = { r, rep, day, idx, km, cost, rank };
          }
        }
      if (!best) break;
      let { r, rep, day, idx, km, cost } = best,
        old = day.km;
      day.stops.splice(idx, 0, r);
      day.stops = improve(rep.home, day.stops);
      day.km = length(rep.home, day.stops);
      saving += km - day.km;
      day.service += r.minutes;
      rep.minutes += r.minutes + ((day.km - old) * 60) / p.speed;
      spent += cost + travelCost(day.km) - travelCost(km);
      owners[r.id] = { rep: rep.j, day: day.i };
      todo.delete(r);
    }
    let visited = a.filter((r) => owners[r.id]),
      customers = a.filter((r) => r.customer),
      wins = sum(visited, (r) => (r.customer ? 0 : r.prob)),
      value = sum(visited, (r) => r.value),
      potential = sum(a, (r) => r.value),
      reach = ratio(visited.length, a.length),
      share = ratio(value, potential),
      markets = new Set(visited.map((r) => r.i)).size,
      marketShare = ratio(markets, new Set(a.map((r) => r.i)).size),
      retention = ratio(
        visited.filter((r) => r.customer).length,
        customers.length,
      );
    let score =
      100 * (0.35 * reach + 0.4 * share + 0.15 * marketShare + 0.1 * retention);
    let reasons = { excluded: 0, travel: 0, capacity: 0 };
    for (let r of todo)
      reasons[
        p.policy[r.id] === "skip"
          ? "excluded"
          : eligible.get(r).length
            ? "capacity"
            : "travel"
      ]++;
    return {
      p,
      a,
      reps,
      owners,
      visited,
      spent: spent / 100,
      remaining: p.budget - spent / 100,
      value,
      net: value - spent / 100,
      reach,
      share,
      markets,
      marketShare,
      retention,
      score,
      wins,
      penetration: ratio(customers.length, a.length),
      projected: ratio(customers.length + wins, a.length),
      reasons,
      saving,
      km: sum(reps, (r) => sum(r.days, (d) => d.km)),
    };
  }
  // Enumerate unordered hub placements with repetition. Rank by reachable account value discounted by distance and a per-rep time proxy. Route the shortlist.
  function locate(plan, challenge) {
    let p = config(plan, challenge),
      a = scope(p, challenge),
      n = p.bases.length;
    if (Object.values(p.policy).some((v) => v.startsWith("rep")))
      throw Error(
        "Clear representative-specific assignments before relocating bases. Priority and exclusion rules can stay.",
      );
    let sites = bases.filter((h) => a.some((r) => r.country === h.country)),
      values = sites.map((h) =>
        a
          .filter((r) => p.policy[r.id] !== "skip" && reachable(p, r, h))
          .map((r) => ({
            id: r.id,
            w: priority(p, r) / (1 + dist(r, h) / 100),
          }))
          .sort((a, b) => b.w - a.w),
      ),
      options = [];
    function visit(indices, min) {
      if (indices.length) {
        let counts = new Map();
        indices.forEach((i) => counts.set(i, (counts.get(i) || 0) + 1));
        let best = new Map();
        for (let [i, c] of counts)
          for (let z of values[i].slice(
            0,
            Math.floor((c * p.days * p.hours) / 1.4),
          ))
            best.set(z.id, Math.max(best.get(z.id) || 0, z.w));
        options.push({
          bases: [
            ...indices.map((i) => sites[i].i),
            ...Array(n - indices.length).fill(-1),
          ],
          proxy: sum([...best.values()], (x) => x),
        });
      }
      if (indices.length < n && (indices.length + 1) * setup <= p.budget * 100)
        for (let i = min; i < sites.length; i++) visit([...indices, i], i);
    }
    visit([], 0);
    options.sort((a, b) => b.proxy - a.proxy);
    let candidates = [p.bases, ...options.slice(0, 14).map((z) => z.bases)],
      plans = candidates.map((b) => solve({ ...p, bases: b }, challenge, a));
    plans.sort((a, b) => b.score - a.score || b.net - a.net);
    return { best: plans[0], tested: options.length, routed: plans.length };
  }
  return {
    bases,
    universe,
    defaults,
    scope,
    dist,
    length,
    improve,
    solve,
    locate,
    config,
    reachable,
  };
})();
if (typeof module !== "undefined") module.exports = Field;
