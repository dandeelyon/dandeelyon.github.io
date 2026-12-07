const hubs = [
    ["Napa", "CA", 38.3, -122.29],
    ["Paso Robles", "CA", 35.63, -120.69],
    ["Willamette", "OR", 45.21, -123.19],
    ["Walla Walla", "WA", 46.06, -118.34],
    ["Okanagan", "BC", 49.88, -119.5],
    ["Niagara", "ON", 43.16, -79.25],
    ["Finger Lakes", "NY", 42.66, -76.92],
    ["Shenandoah", "VA", 38.45, -78.87],
    ["Hill Country", "TX", 30.27, -98.87],
    ["Valle de Guadalupe", "BCN", 32.07, -116.62],
  ],
  types = ["Estate", "Cooperative", "Independent"],
  status = ["Customer", "Prospect"],
  rad = Math.PI / 180;
let seed = 2246,
  rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  accounts = hubs.flatMap(([name, state, y, x], i) =>
    Array.from({ length: 24 + (i % 4) * 9 }, (_, j) => {
      let r = rand() ** 1.5 * (j % 9 ? 1 : 2.8),
        a = rand() * 6.283;
      return {
        id: "T" + (i + 1) + "–" + (j + 1),
        i,
        state,
        country:
          i === 4 || i === 5 ? "Canada" : i === 9 ? "Mexico" : "United States",
        type: types[Math.floor(rand() * 3)],
        status:
          status[+(rand() > 0.22 - 0.01 * i + 0.42 * Math.sin(i + 1) ** 2)],
        potential: Math.round((5000 + rand() * 45000) / 500) * 500,
        y: y + r * Math.sin(a),
        x: x + r * Math.cos(a),
      };
    }),
  );
function km(a, b) {
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((a.y - b.y) * rad) / 2) ** 2 +
          Math.cos(a.y * rad) *
            Math.cos(b.y * rad) *
            Math.sin(((a.x - b.x) * rad) / 2) ** 2,
      ),
    )
  );
}
function dbscan(rows, eps, min) {
  let near = rows.map((a) =>
      rows.map((b, j) => (km(a, b) <= eps ? j : -1)).filter((j) => j >= 0),
    ),
    labels = rows.map(() => -2),
    k = 0;
  rows.forEach((_, i) => {
    if (labels[i] !== -2) return;
    if (near[i].length < min) {
      labels[i] = -1;
      return;
    }
    let q = new Set([i]);
    for (let j of q) {
      if (labels[j] >= 0) continue;
      labels[j] = k;
      if (near[j].length >= min) near[j].forEach((t) => q.add(t));
    }
    k++;
  });
  return labels;
}

if (typeof module !== "undefined")
  module.exports = { accounts, hubs, km, dbscan };
