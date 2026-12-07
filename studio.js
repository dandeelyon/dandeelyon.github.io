const $ = (id) => document.getElementById(id),
  v = (id) => $(id).value,
  N = (id) => +v(id),
  sum = (a) => a.reduce((x, y) => x + y, 0),
  avg = (a) => sum(a) / a.length,
  uniq = (a) => [...new Set(a)],
  fmt = (x) => x.toLocaleString("en-US", { maximumFractionDigits: 1 }),
  pct = (x) => (100 * x).toFixed(1) + "%",
  usd = (x) => "$" + Math.round(x).toLocaleString("en-US"),
  colors = [
    "#65d4c2",
    "#ffbf75",
    "#99baff",
    "#ed94a6",
    "#cfb6ff",
    "#e0df89",
    "#80c5df",
    "#f99f68",
  ],
  opts = (a, s) =>
    a
      .map((x) => {
        let [k, t] = Array.isArray(x) ? x : [x, x];
        return (
          '<option value="' +
          k +
          '" ' +
          (k == s ? "selected" : "") +
          ">" +
          t +
          "</option>"
        );
      })
      .join(""),
  sel = (id, l, a, s) =>
    "<label>" +
    l +
    '<select id="' +
    id +
    '">' +
    opts(a, s) +
    "</select></label>",
  slider = (id, l, min, max, step, x) =>
    "<label>" +
    l +
    ' <output id="' +
    id +
    'Val">' +
    x +
    '</output><input type="range" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    x +
    '"></label>',
  metrics = (a) =>
    a
      .map(
        ([k, x]) =>
          '<div class="metric"><small>' + k + "</small><b>" + x + "</b></div>",
      )
      .join(""),
  table = (h, rows) =>
    "<table><thead><tr>" +
    h.map((x) => "<th>" + x + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table>",
  bar = (k, x, m, t, ref) =>
    '<div class="barrow"><span>' +
    k +
    '</span><div class="track"><i style="width:' +
    (100 * x) / m +
    '%"></i>' +
    (ref == null ? "" : '<em style="left:' + (100 * ref) / m + '%"></em>') +
    "</div><span>" +
    t +
    "</span></div>",
  legend = (a) =>
    a
      .map(
        ([k, c]) =>
          '<span><b style="background:' + c + '"></b>' + k + "</span>",
      )
      .join(""),
  btn = (t, action, on = false) =>
    '<button aria-pressed="' +
    on +
    '" onclick="' +
    action +
    '">' +
    t +
    "</button>";
function canvas(id) {
  let c = $(id),
    w = c.clientWidth,
    h = c.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  c.width = w * d;
  c.height = h * d;
  let g = c.getContext("2d");
  g.scale(d, d);
  g.font = "12px Inter, sans-serif";
  return {
    g,
    w,
    h,
    line: (a, b, col = "#47616a", width = 1) => {
      g.strokeStyle = col;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(...a.slice(0, 2));
      g.lineTo(...b.slice(0, 2));
      g.stroke();
    },
    dot: (p, r, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(p[0], p[1], r, 0, 7);
      g.fill();
    },
    label: (p, t, col = "#e5f3f3", align = "center") => {
      g.fillStyle = col;
      g.textAlign = align;
      g.fillText(t, p[0], p[1]);
    },
  };
}
function camera(id, draw, hit) {
  let c = $(id),
    a = -0.52,
    b = 0.34,
    z = 1,
    start,
    dist = 0;
  function project(x, y, q, w, h) {
    let u = x * Math.cos(a) - q * Math.sin(a),
      d = x * Math.sin(a) + q * Math.cos(a),
      s = Math.min(w, h) * 0.29 * z;
    return [
      w / 2 + s * u,
      h / 2 - s * (y * Math.cos(b) - d * Math.sin(b)),
      d * Math.cos(b) + y * Math.sin(b),
    ];
  }
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId);
    start = [e.clientX, e.clientY];
    dist = 0;
  };
  c.onpointermove = (e) => {
    if (!start) return;
    let dx = e.clientX - start[0],
      dy = e.clientY - start[1];
    dist += Math.abs(dx) + Math.abs(dy);
    a += dx * 0.01;
    b = Math.max(-1.55, Math.min(1.55, b + dy * 0.01));
    start = [e.clientX, e.clientY];
    draw();
  };
  c.onpointercancel = () => (start = null);
  c.onpointerup = (e) => {
    start = null;
    if (dist < 6 && hit) hit(e.offsetX, e.offsetY);
  };
  c.onkeydown = (e) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    a += { ArrowLeft: -0.12, ArrowRight: 0.12 }[e.key] || 0;
    b += { ArrowDown: 0.12, ArrowUp: -0.12 }[e.key] || 0;
    draw();
  };
  new ResizeObserver(draw).observe(c);
  return {
    project,
    zoom: (f) => {
      z = Math.max(0.5, Math.min(3, z * f));
      draw();
    },
    reset: () => {
      a = -0.52;
      b = 0.34;
      z = 1;
      draw();
    },
  };
}
document.addEventListener("input", (e) => {
  let o = $(e.target.id + "Val");
  if (o) o.value = e.target.value;
});
