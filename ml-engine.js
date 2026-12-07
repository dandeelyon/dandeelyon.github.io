const ML = (() => {
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length,
    dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0),
    scale = ([e, t, f]) => [(e - 8) / 8, (t - 1000) / 500, (f - 1100) / 900],
    features = ([a, b, c]) => [
      a,
      b,
      c,
      a * a,
      a * b,
      a * c,
      b * b,
      b * c,
      c * c,
    ];
  function solve(A, b) {
    let M = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < A.length; i++) {
      let d = M[i][i];
      if (d < 1e-12) throw Error("Singular ridge system");
      M[i] = M[i].map((x) => x / d);
      for (let j = 0; j < A.length; j++)
        if (j !== i) {
          let v = M[j][i];
          M[j] = M[j].map((x, k) => x - v * M[i][k]);
        }
    }
    return M.map((r) => r.at(-1));
  }
  function fit(X, Y, p) {
    let mean = avg(Y);
    if (p.model === "Mean") return () => mean;
    if (p.model === "Ridge") {
      let F = X.map((x) =>
          p.alpha === 0 ? features(x).slice(0, -1) : features(x),
        ),
        mu = F[0].map((_, i) => avg(F.map((r) => r[i]))),
        center = (r) => mu.map((v, i) => r[i] - v),
        T = mu.map((_, i) => F.map((r) => r[i] - mu[i])),
        w = solve(
          T.map((a, i) => T.map((b, j) => dot(a, b) + (i === j ? p.alpha : 0))),
          T.map((a) =>
            dot(
              a,
              Y.map((y) => y - mean),
            ),
          ),
        );
      return (x) => mean + dot(center(features(x)), w);
    }
    // Pairwise minimization of the epsilon-SVR dual. Preserve sum(beta)=0 and stop each step at a kink or box boundary.
    let { C, gamma, epsilon } = p,
      K = (x, y) =>
        Math.exp(-gamma * x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)),
      G = X.map((x) => X.map((y) => K(x, y))),
      b = X.map(() => 0),
      r = Y.slice();
    for (let step = 0; step < 100000; step++) {
      let hi = -Infinity,
        lo = Infinity,
        i,
        j;
      for (let k = 0; k < X.length; k++) {
        let up = r[k] - (b[k] >= 0 ? epsilon : -epsilon),
          down = r[k] + (b[k] <= 0 ? epsilon : -epsilon);
        if (b[k] < C - 1e-11 && up > hi) {
          hi = up;
          i = k;
        }
        if (b[k] > -C + 1e-11 && down < lo) {
          lo = down;
          j = k;
        }
      }
      if (hi - lo < 1e-6) {
        let intercept = (hi + lo) / 2;
        return (x) =>
          intercept +
          dot(
            b,
            X.map((y) => K(x, y)),
          );
      }
      let t = Math.min(
        (hi - lo) / (2 - 2 * G[i][j]),
        b[i] < 0 ? -b[i] : C - b[i],
        b[j] > 0 ? b[j] : C + b[j],
      );
      b[i] += t;
      b[j] -= t;
      for (let k = 0; k < r.length; k++) r[k] -= t * (G[i][k] - G[j][k]);
    }
    throw Error("SVR failed to converge. Narrow the search range.");
  }
  function folds(ids, k, seed) {
    let a = ids.slice(),
      out = Array.from({ length: k }, () => []);
    for (let i = a.length - 1; i > 0; i--) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      let j = Math.floor((seed / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    a.forEach((x, i) => out[i % k].push(x));
    return out;
  }
  function metrics(y, p) {
    let e = y.map((v, i) => v - p[i]),
      m = avg(y),
      ss = y.reduce((s, v) => s + (v - m) ** 2, 0);
    return {
      rmse: Math.sqrt(avg(e.map((x) => x * x))),
      mae: avg(e.map(Math.abs)),
      bias: avg(e),
      r2: ss ? 1 - dot(e, e) / ss : null,
    };
  }
  function train(raw, y, grid, k = 6, seed = 42) {
    const X = raw.map(scale),
      ids = X.map((_, i) => i),
      get = (a, I) => I.map((i) => a[i]),
      fitOn = (I, p) => fit(get(X, I), get(y, I), p),
      outer = folds(ids, k, seed);
    function tune(I) {
      let inner = folds(I, 4, seed + 1);
      return grid
        .map((p) => {
          let errors = [];
          for (let test of inner) {
            let fn = fitOn(
              I.filter((i) => !test.includes(i)),
              p,
            );
            for (let i of test) errors.push((y[i] - fn(X[i])) ** 2);
          }
          return { p, rmse: Math.sqrt(avg(errors)) };
        })
        .sort((a, b) => a.rmse - b.rmse);
    }
    let oof = [],
      base = [],
      quadratic = [],
      chosen = [];
    outer.forEach((test, j) => {
      let I = ids.filter((i) => !test.includes(i)),
        best = tune(I)[0],
        fn = fitOn(I, best.p),
        ols = fitOn(I, { model: "Ridge", alpha: 0 }),
        m = avg(get(y, I));
      chosen.push({ ...best, test });
      for (let i of test) {
        oof[i] = fn(X[i]);
        quadratic[i] = ols(X[i]);
        base[i] = m;
      }
    });
    let ranking = tune(ids),
      fn = fitOn(ids, ranking[0].p);
    return {
      oof,
      base,
      quadratic,
      chosen,
      ranking,
      score: metrics(y, oof),
      baseline: metrics(y, base),
      predict: (x) => fn(scale(x)),
    };
  }
  return { train, fit, scale, folds, metrics };
})();
if (typeof module !== "undefined") module.exports = ML;
