"use strict";
const W = Winery,
  { sum, ratio, date, wines, channels } = W,
  $ = (id) => document.getElementById(id),
  key = "northline.v1",
  clone = (x) => JSON.parse(JSON.stringify(x)),
  fresh = () => ({ p: W.plan(), pin: null, t: 0 }),
  tabs = [
    "Executive",
    "Sales",
    "Production",
    "Finance",
    "Scenarios",
    "Performance",
  ];
let state = fresh(),
  undo = [],
  tab = 0,
  metric = "cash",
  statement = 0,
  ref = "base",
  group = -1,
  available = true;
try {
  state = JSON.parse(localStorage.getItem(key)) || state;
} catch {
  available = false;
}
let p,
  t,
  start,
  end,
  all,
  rows,
  r,
  base,
  passive,
  pinned,
  compare,
  A,
  B,
  refName;
const n = (x) => x.toLocaleString("en-US", { maximumFractionDigits: 2 }),
  money = (x) => (x < 0 ? "−" : "") + "$" + n(Math.abs(x) / 100),
  short = (x) =>
    (x < 0 ? "−" : "") +
    "$" +
    (Math.abs(x) >= 1e8
      ? (Math.abs(x) / 1e8).toFixed(2) + "m"
      : Math.abs(x) >= 1e5
        ? (Math.abs(x) / 1e5).toFixed(1) + "k"
        : n(Math.round(Math.abs(x) / 100))),
  pct = (x) => (100 * x).toFixed(1) + "%",
  pp = (x) => (100 * x).toFixed(1) + " pp",
  join = (a) => a.join(""),
  opt = (v, s, on) =>
    `<option value="${v}" ${on ? "selected" : ""}>${s}</option>`,
  btn = (s, a, cl = "") =>
    `<button class="${cl}" data-act="${a}">${s}</button>`,
  go = (s, i, m = t) => btn(s, `go/${i}/${m}`),
  card = (title, body, cl = "") =>
    `<article class="${cl}"><h2>${title}</h2>${body}</article>`,
  fields = (...a) => `<div class="fields">${join(a)}</div>`,
  table = (heads, data) =>
    `<div class="scroll" tabindex="0"><table><thead><tr>${join(heads.map((h) => `<th>${h}</th>`))}</tr></thead><tbody>${join(data.map((row) => `<tr class="${String(row[0]).startsWith("<b>") ? "total" : ""}">${join(row.map((x) => `<td>${x}</td>`))}</tr>`))}</tbody></table></div>`,
  stats = (...a) =>
    `<div class="stats">${join(a.map(([k, v, d = ""]) => `<div><small>${k}</small><div class="num">${v}</div><div class="note">${d}</div></div>`))}</div>`,
  delta = (x, f = short, sign = 1) =>
    `<span class="${!x || !sign ? "muted" : x * sign > 0 ? "good" : "bad"}">${x > 0 ? "+" : ""}${f(x)}</span>`,
  meter = (x) =>
    `<div class="meter"><i style="width:${Math.max(0, Math.min(100, x * 100))}%"></i></div>`,
  monthBtn = (u, i = tab) => go(date(u), i, u),
  dateOptions = (a, b, v) =>
    join(
      Array.from({ length: b - a }, (_, j) =>
        opt(
          a + j,
          date(a + j) + (a + j < start ? " · closed" : ""),
          a + j === v,
        ),
      ),
    );
function control(k, title, options = null, m = t) {
  let v = all[m].a[k],
    dis = m < start ? "disabled" : "",
    attr = `data-key="${k}" data-m="${m}" ${dis}`,
    [lo, hi] = W.limits[k];
  if (k.startsWith("batch"))
    return `<label>${title}<input type="number" ${attr} min="0" max="${hi}" placeholder="Automatic" value="${v < 0 ? "" : v}" title="Leave blank for automatic scheduling or enter a bottle count"></label>`;
  return `<label>${title}${options ? `<select ${attr}>${join(options.map((s, i) => opt(i, s, i === v)))}</select>` : `<input type="number" ${attr} required min="${lo}" max="${hi}" value="${v}" title="Whole numbers from ${lo} to ${hi}">`}</label>`;
}
const yn = ["No", "Yes"],
  effective = () =>
    `<p>${date(t)} · ${r.closed ? "Closed simulation month. Decisions are locked." : "Changes carry forward until the next override. Items marked “once” apply this month only. Enter whole numbers and press Enter or leave the field."}</p>`;
function compute() {
  p = state.p;
  start = p.actual.length;
  end = start + 18;
  t = state.t;
  all = W.run(p, end);
  rows = all.slice(start);
  r = all[t];
  base = W.run(W.plan(false), end).slice(start);
  let q = W.plan();
  q.events = clone(p.events);
  for (let j = 0; j < start; j++) W.close(q);
  passive = W.run(q, end).slice(start);
  pinned = state.pin ? W.run(state.pin, end).slice(start) : null;
  if (!pinned && ref === "pin") ref = "base";
  compare = { base, passive, pin: pinned }[ref];
  refName = {
    base: "Original baseline",
    passive: "No response",
    pin: "Saved plan",
  }[ref];
  A = W.summary(rows);
  B = W.summary(compare);
}
const comparator = () =>
  `<label>Compare with <select id="ref">${opt("base", "Original baseline", ref === "base") + opt("passive", "No response", ref === "passive") + (pinned ? opt("pin", "Saved plan", ref === "pin") : "")}</select></label>`;
const metrics = {
  cash: ["Closing cash", (x) => x.b.cash],
  profit: ["Monthly earnings", (x) => x.profit],
  revenue: ["Net sales", (x) => x.revenue],
  stock: ["Inventory at cost", (x) => x.b.inv],
  debt: ["Total debt", (x) => x.b.debt],
  ops: ["Operating cash flow", (x) => x.operating],
  demand: ["Requested bottles", (x) => x.demand, n],
  lost: ["Unfilled bottles", (x) => x.lost, n],
  packed: ["Bottles packed", (x) => x.inside + x.outside, n],
};
function plot(k, series, heading, chooser = "") {
  let narrow = innerWidth < 600,
    w = narrow ? 350 : 760,
    h = narrow ? 245 : 272,
    l = narrow ? 67 : 82,
    right = w - 22,
    b = h - 34,
    fmt = metrics[k]?.[2] || short,
    values = series.flatMap((s) => s[1]),
    lo = Math.min(0, ...values),
    hi = Math.max(1, ...values),
    x = (i) => l + (i * (right - l)) / 17,
    y = (v) => b - ((b - 22) * (v - lo)) / (hi - lo),
    colors = ["#65d4c8", "#e3ba84", "#b7c7ff"],
    path = (a) => join(a.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)));
  return card(
    `<div class="bar">${heading}${chooser}</div>`,
    `<div class="note">${join(series.map(([s], i) => `<span class="key" style="background:${colors[i]}"></span>${s}　`))}</div><svg class="chart" viewBox="0 0 ${w} ${h}" aria-label="${heading} by month"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#65d4c8" stop-opacity=".23"/><stop offset="1" stop-color="#65d4c8" stop-opacity="0"/></linearGradient></defs>
 ${join(
   Array.from({ length: 5 }, (_, i) => {
     let v = lo + (i * (hi - lo)) / 4;
     return `<path d="M${l} ${y(v)}H${right}" stroke="#37515f"/><text x="${l - 9}" y="${y(v) + 4}" text-anchor="end" fill="#c0d1d8" font-size="12">${fmt === n ? n(Math.round(v)) : fmt(v)}</text>`;
   }),
 )}
 <path d="${path(series[0][1])}L${right} ${b}H${l}Z" fill="url(#wash)"/><path d="M${l} ${y(0)}H${right}" stroke="#91a8af"/>
 ${join(series.map(([, a], i) => `<path d="${path(a)}" fill="none" stroke="${colors[i]}" stroke-width="${i ? 2 : 3}" stroke-dasharray="${i ? "6 4" : "none"}"/>`))}
 ${join(rows.map((o, i) => `<g class="plot" role="button" tabindex="0" data-act="go/${tab}/${o.t}" aria-label="${date(o.t)}"><title>${date(o.t)} · ${join(series.map(([s, a]) => s + " " + fmt(a[i]) + "  "))}</title>${o.t === t ? `<path d="M${x(i)} 9V${b}" stroke="#eaf3f4"/>` : ""}${join(series.map(([, a], j) => `<circle cx="${x(i)}" cy="${y(a[i])}" r="${o.t === t ? 5 : 2.5}" fill="${colors[j]}"/>`))}${i % (narrow ? 4 : 3) === 0 ? `<text x="${x(i)}" y="${h - 9}" text-anchor="middle" fill="#ccdade" font-size="12">${date(o.t).slice(0, 3)} ’${date(o.t).slice(-2)}</text>` : ""}<rect x="${x(i) - (right - l) / 34}" width="${(right - l) / 17}" height="${h}" opacity="0"/></g>`))}
 </svg><div class="bar">${t < start ? "Select a forecast month" : `<strong>${date(t)}</strong> ${join(series.map(([s, a]) => `<span>${s}　${fmt === n ? n(a[t - start]) : money(a[t - start])}</span>`))}`}</div><p>Select a month on the chart to inspect its plan.</p>`,
    "dark",
  );
}

function executive() {
  let [name, f] = metrics[metric],
    loss = rows.reduce((a, b) => (a.lost > b.lost ? a : b)),
    low = rows.reduce((a, b) => (a.b.cash < b.b.cash ? a : b)),
    june = rows.find((x) => W.month(x.t) === 5),
    out = rows.find((x) => W.shock(p, "failure", x.t)),
    offer = rows.find((x) => W.shock(p, "opportunity", x.t));
  let action = (s, d, b) =>
    `<div class="item"><h3>${s}</h3><p>${d}</p>${b}</div>`;
  return (
    `<div class="bar"><p>${start ? "Review the updated forecast, adjust future decisions and close the next month." : "Change a policy and compare the two paths. Inspect a month in the statements to see where the difference comes from."}</p>${comparator()}</div><p>Forecast totals and changes against ${refName.toLowerCase()} · ${date(start)}–${date(end - 1)}</p>` +
    stats(
      ["Net sales", short(A.revenue), delta(A.revenue - B.revenue)],
      ["Gross margin", pct(A.margin), delta(A.margin - B.margin, pp)],
      ["Net earnings", short(A.profit), delta(A.profit - B.profit)],
      ["Order fill", pct(A.fill), delta(A.fill - B.fill, pp)],
      ["Ending cash", short(A.cash), delta(A.cash - B.cash)],
    ) +
    `${plot(
      metric,
      [
        ["Working plan", rows.map(f)],
        [refName, compare.map(f)],
      ],
      "Financial and operating outlook",
      `<select id="metric" aria-label="Chart measure">${join(Object.entries(metrics).map(([k, [s]]) => opt(k, s, k === metric)))}</select>`,
    )}
 <div class="split"><div>${card(
   "Operating calendar",
   `<p>Amber months have unfilled orders, rejected fruit, reserve shortfalls or emergency funding. Select a month to inspect it.</p><div class="strip">${join(rows.map((x) => btn(W.monthNames[W.month(x.t)], `go/0/${x.t}`, (x.lost || x.exp.waste || x.b.cash < x.a.buffer * 100 || x.emergency ? "risk " : "") + (t === x.t ? "active" : ""))))}</div><h3>${date(t)} · ${r.closed ? "Realized" : "Planned"}</h3><p>${
     Object.keys(W.events)
       .filter((k) => W.shock(p, k, t))
       .map((k) => W.events[k].title)
       .join(" · ") || "No external events"
   }</p>${n(r.sold)} of ${n(r.demand)} bottles shipped　·　${money(r.profit)} earnings<p>${r.warnings.join(" ") || "No operating exceptions this month."}</p>${go("Inspect sales", 1)} ${go("Inspect production", 2)} ${go("Trace cash", 3)}`,
 )}</div><div>${card(
   "Decisions ahead",
   (A.peak
     ? action(
         "Emergency funding",
         short(A.peak) + " peak bridge debt at 19%.",
         go("Review funding", 3, rows.find((x) => x.b.bridge).t),
       )
     : "") +
     (out
       ? action(
           "Protect bottling capacity",
           `${date(out.t)} · ${n(out.capacity)} in-house slots. Compare repair, mobile capacity and building stock early.`,
           go("Plan the line →", 2, out.t),
         )
       : "") +
     action(
       "Commit the vintage",
       `${date(june.t)} · ${n(sum(wines, (_, i) => june.a["tons" + i]))} metric tons proposed. Fruit is payable even if capacity runs out.`,
       go("Review procurement →", 2, june.t),
     ) +
     (offer
       ? action(
           "Evaluate the hotel offer",
           `${n(p.events.opportunity.size)} Pinot bottles per month. Payment arrives three months after shipment.`,
           go("Review terms →", 1, offer.t),
         )
       : "") +
     action(
       "Liquidity floor",
       `${money(low.b.cash)} in ${date(low.t)}, including financing. Ending debt is ${short(A.debt)}.`,
       go("Manage cash →", 3, low.t),
     ) +
     (loss.lost
       ? action(
           "Largest service gap",
           n(loss.lost) + " bottles in " + date(loss.t),
           go("Inspect shortage →", 2, loss.t),
         )
       : "") +
     go("Edit market events", 4),
 )}</div></div>`
  );
}
function sales() {
  const filter = (l) => group < 0 || l.i === group,
    lines = r.lines.filter(filter),
    qty = (a, k) => sum(a, (l) => l[k]),
    tot = (a) => {
      let rev = qty(a, "revenue"),
        gp = rev - qty(a, "cogs");
      return [
        n(qty(a, "forecast")),
        n(qty(a, "demand")),
        n(qty(a, "sold")),
        n(qty(a, "lost")),
        money(rev),
        rev ? pct(gp / rev) : "—",
        money(gp - qty(a, "fee") - qty(a, "penalty")),
      ];
    };
  return (
    effective() +
    `<div class="split"><div>${plot(
      "demand",
      ["Demand", "Shipments"].map((s, j) => [
        s,
        rows.map((x) => qty(x.lines.filter(filter), j ? "sold" : "demand")),
      ]),
      "Volume outlook",
      `<select id="group" aria-label="Product">${opt(-1, "All products", group === -1) + join(wines.map((w, i) => opt(i, w.short, i === group)))}</select>`,
    )}</div>` +
    card(
      "Channel economics",
      fields(
        ...channels
          .slice(0, 3)
          .map((c, i) => control("discount" + i, c + " discount %")),
        control("terms", "Wholesale collection · months"),
        control("marketing", "Marketing $ / month"),
        control("priority", "Allocate first", [
          "Club",
          "Tasting room",
          "Wholesale",
        ]),
      ) +
        "<p>Hotel obligations take priority. Longer wholesale terms lift demand and delay collections.</p>",
    ) +
    "</div>" +
    mix(filter) +
    card(
      date(t) + " · channel performance",
      table(
        [
          "Channel",
          "Forecast",
          "Demand",
          "Sold",
          "Lost",
          "Net sales",
          "Gross margin",
          "Contribution",
        ],
        [
          ...channels.map((s, c) => [
            s,
            ...tot(lines.filter((l) => l.c === c)),
          ]),
          ["<b>Selected total</b>", ...tot(lines)],
        ],
      ) +
        "<p>Contribution deducts product cost, fulfillment and shortfall penalties. The product filter applies to the chart, channel mix and both sales tables.</p>",
    ) +
    `<div class="three">${join(wines.map((w, i) => card(w.name, fields(control("price" + i, "List $ / bottle"), control("bias" + i, "Forecast adjustment %")) + `<p>Base demand ${n(w.demand)} bottles / month · tasting elasticity −${w.elastic}.</p>`)))}</div>` +
    card(
      "Hotel group commitment",
      `<p>${p.events.opportunity.on ? date(p.events.opportunity.start) + " through " + date(p.events.opportunity.start + p.events.opportunity.len - 1) : "Offer disabled in Scenarios"} · ${n(p.events.opportunity.size)} Pinot bottles / month at ${money(r.a.price0 * 65)} each at this month’s list price. Payment in 90 days. Each missed bottle costs $6. Acceptance during the offer binds all remaining months, even if authorization is later withdrawn.</p>` +
        fields(control("hotel", "Authorize acceptance", yn)) +
        `<b>${r.accepted && W.shock(p, "opportunity", t) ? "Committed this month" : "No active commitment this month"}</b> ` +
        go("Compare plans", 4),
    ) +
    card(
      "Price realization · " + date(t),
      table(
        [
          "Product",
          "Channel",
          "Net / bottle",
          "Demand",
          "Sold",
          "Revenue",
          "Product cost",
          "Fulfillment",
          "Penalty",
        ],
        lines.map((l) => [
          wines[l.i].short,
          channels[l.c],
          money(l.net),
          n(l.demand),
          n(l.sold),
          money(l.revenue),
          money(l.cogs),
          money(l.fee),
          money(l.penalty),
        ]),
      ),
    ) +
    "<p>Forecast adjustments change expected orders and production targets. Closing a month reveals simulated demand independent of those adjustments. See Performance for the forecast method.</p>"
  );
}
function production() {
  let j = rows.find((x) => W.month(x.t) === 5),
    bulk = sum(r.products, (b) => b.bulk) / 1000;
  return (
    effective() +
    stats(
      ["Tank use", pct(bulk / 55000), n(bulk) + " L of 55,000"],
      ["Line used", n(r.inside), n(r.capacity) + " available"],
      ["Mobile used", n(r.outside), n(r.mobile) + " reserved slots"],
      [
        "Ready to ship",
        n(sum(r.products, (b) => b.fg)),
        "Bottles at month end",
      ],
    ) +
    `<div class="grid">` +
    card(
      "Bottling schedule",
      fields(
        control("cover", "Target cover · months"),
        control(
          "first",
          "First product",
          wines.map((w) => w.short),
        ),
        control("outsourcing", "Mobile slots / month"),
        control("repair", "Repair if down", yn),
        control("line", "Expand line · once", yn),
      ),
    ) +
    card(
      "Capacity and release",
      `<p>In-house capacity starts at 3,300 bottles / month. A $115,000 expansion adds 1,500 next month, once per winery. Mobile slots cost $2.75 extra per bottle used. A $12,500 repair restores the line immediately for this outage.</p><p>Each bottle draws 0.78 L including loss and ships from next month. Oldest eligible vintage goes first. Product priority rotates through the listed order.</p><strong>${r.warnings.join(" ") || "All scheduled quantities fit."}</strong>`,
    ) +
    `</div>` +
    card(
      "Production commitments · bottles",
      table(
        [
          "Product",
          "Opening ready",
          "Released",
          "Requested",
          "Packed",
          "Shipped",
          "Closing ready",
          "Lost orders",
        ],
        r.products.map((b, i) => [
          wines[i].short,
          ...[
            b.openFG,
            b.released,
            b.requested,
            b.packed,
            b.sold,
            b.fg,
            b.lost,
          ].map(n),
        ]),
      ) +
        "<p>Automatic scheduling targets next month’s orders plus additional cover at the following two months’ average demand, less expected remaining stock. Set a batch to override automatic limits. Leave the batch blank for automatic scheduling. Enter zero to pause.</p>" +
        `<div class="three">${join(wines.map((w, i) => `<div><b>${w.short}</b>${fields(control("cap" + i, "Auto ceiling"), control("batch" + i, "Batch · once"))}</div>`))}</div>`,
    ) +
    card(
      "Fruit procurement",
      `<p>Contracts lock each June for September Pinot and Chardonnay and October Cabernet. The winery pays for all contracted fruit. Monthly intake is limited to 48 metric tons and available tank space before bottling. Yield applies at harvest. ${monthBtn(j.t, 2)}</p><div class="three">${join(
        wines.map((w, i) => {
          let b = r.products[i];
          return `<div><h3>${w.name}</h3>${fields(control("tons" + i, "June tons"), control("yield" + i, "Expected L / ton"))}<p>${money(Math.round(w.fruit * (100 + W.shock(p, "inflation", t))))} / ton if signed now · ${w.age} months to maturity. Base conversion ${money(w.conversion * 100)} / ton and packaging ${money(w.pack)} / bottle before inflation.</p><b>${n(b.received / 1000)} L received</b><p>${n(b.fruit)} kg contracted for delivery this month · ${n(b.rejected)} kg lost · ${money(b.fruitCost)} invoiced${b.yieldML ? " · " + b.yieldML + " realized L / ton" : ""}</p></div>`;
        }),
      )}</div>` +
        table(
          [
            "Outstanding contracts",
            "Delivery",
            "Tons",
            "Locked $ / ton",
            "Commitment",
          ],
          r.contracts.map((c) => [
            wines[c.i].short,
            date(c.due),
            c.tons,
            money(c.price),
            money(c.price * c.tons),
          ]),
        ) +
        (r.contracts.length ? "" : "No pending deliveries at month end."),
    ) +
    schedule() +
    card(
      "Vintage ledger · " + date(t),
      table(
        [
          "Wine",
          "Vintage",
          "Stage",
          "Quantity",
          "Eligible",
          "Carrying value",
          "Unit cost",
        ],
        r.lots.map((l) => {
          let bulk = l.stage === "bulk",
            q = l.q / (bulk ? 1000 : 1);
          return [
            wines[l.i].short,
            l.v,
            l.stage,
            n(q) + (bulk ? " L" : " bottles"),
            l.ready <= t ? "Now" : date(l.ready),
            money(l.cost),
            money(Math.round(l.cost / q)),
          ];
        }),
      ),
    ) +
    `<details><summary>Vintage movements and transferred cost</summary>${table(
      ["Wine", "Vintage", "Movement", "Units¹", "Cost"],
      r.moves.map((l) => [
        wines[l.i].short,
        l.v,
        l.kind,
        n(l.q),
        money(l.cost),
      ]),
    )}<p>¹ Harvest in liters. All other movements in bottles. Bottling cost includes the transferred bulk value.</p></details>`
  );
}

const statements = [
  [
    "Income statement",
    [
      ["Net sales", (x) => x.revenue],
      ["Cost of sales", (x) => -x.cogs],
      ["Gross profit", (x) => x.gross, 1],
      ...[
        "overhead",
        "marketing",
        "fulfillment",
        "storage",
        "repair",
        "penalty",
        "waste",
      ].map((k, i) => [
        [
          "Overhead",
          "Marketing",
          "Fulfillment",
          "Storage",
          "Repairs",
          "Contract penalties",
          "Rejected fruit",
        ][i],
        (x) => -x.exp[k],
      ]),
      ["EBITDA", (x) => x.ebitda, 1],
      ["Depreciation", (x) => -x.exp.depreciation],
      ["Operating profit", (x) => x.ebit, 1],
      ["Interest", (x) => -x.exp.interest],
      ["Net earnings", (x) => x.profit, 1],
    ],
  ],
  [
    "Cash flow",
    [
      ["Opening cash", (x) => x.begin.cash, 1],
      ["Direct receipts", (x) => x.direct],
      ["Invoice collections", (x) => x.collect],
      ["Supplier payments", (x) => -x.pay],
      ["Cash expenses", (x) => x.exp.waste+(x.writeoff||0) - x.opex],
      ["Interest paid", (x) => -x.exp.interest],
      ["Operating cash", (x) => x.operating, 1],
      ["Capital purchases", (x) => -x.capex],
      ["Term principal", (x) => -x.principal],
      ["Credit draws", (x) => x.draw],
      ["Credit repaid", (x) => -x.repay],
      ["Emergency bridge", (x) => x.emergency],
      ["Bridge repaid", (x) => -x.bridgePay],
      ["Financing cash", (x) => x.financing, 1],
      ["Net movement", (x) => x.b.cash - x.begin.cash, 1],
      ["Closing cash", (x) => x.b.cash, 1],
    ],
  ],
  [
    "Balance sheet",
    [
      ...Object.entries({
        cash: "Cash",
        ar: "Receivables",
        bulk: "Bulk wine",
        packed: "Release hold",
        finished: "Finished goods",
        ppe: "Net fixed assets",
        assets: "Assets",
        ap: "Payables",
        term: "Term debt",
        credit: "Revolver",
        bridge: "Emergency bridge",
        liabilities: "Liabilities",
        equity: "Equity",
      }).map(([k, s]) => [
        s,
        (x) => x.b[k],
        ["assets", "liabilities"].includes(k),
      ]),
      ["Liabilities + equity", (x) => x.b.liabilities + x.b.equity, 1],
    ],
  ],
];
function finance() {
  let a = statements[statement][1],
    due = (k, u) =>
      money(
        sum(
          r[k].filter((z) => z.due === u),
          (z) => z.value,
        ),
      );
  return (
    effective() +
    stats(
      ["Closing cash", short(r.b.cash)],
      ["Operating cash", short(r.operating)],
      ["Net earnings", short(r.profit)],
      [
        "Bridge exposure",
        short(r.b.bridge),
        r.b.bridge ? "Emergency funding in use" : "No bridge outstanding",
      ],
    ) +
    WineCosts.render(all, t, false) +
    card(
      "Funding and cost policy",
      fields(
        control("fixed", "Overhead $ / month"),
        control("buffer", "Cash reserve $"),
        control("capex", "Other capex $ · once"),
        control("draw", "Credit draw $ · once"),
        control("repay", "Repay credit $ · once"),
        control("bridgePay", "Repay bridge $ · once"),
      ) +
        "<p>The $200,000 revolver draws automatically toward the reserve after manual payments. Any remaining negative cash is funded by a hypothetical 19% bridge. Treat this as a funding gap. Other capex depreciates without increasing throughput. Line expansion is in Production.</p>",
    ) +
    card(
      "Monthly financial statements",
      `<div class="row">${join(statements.map(([s], i) => btn(s, "stmt/" + i, i === statement ? "primary" : "")))}</div><p>USD · deductions shown negative. Scroll across for every month, including closed periods. Select a column heading for its controls.</p>` +
        table(
          ["USD", ...all.map((x) => monthBtn(x.t, 3))],
          a.map(([s, f, b]) => [
            b ? "<b>" + s + "</b>" : s,
            ...all.map((x) => money(f(x))),
          ]),
        ).replaceAll(
          `data-act="go/3/${t}"`,
          `style="background:#cee8e4" data-act="go/3/${t}"`,
        ),
    ) +
    card(
      "Open invoices at " + date(t),
      table(
        ["Due", "Receivable", "Payable"],
        [1, 2, 3].map((h) => [date(t + h), due("ar", t + h), due("ap", t + h)]),
      ) +
        "<p>Direct channels settle immediately. Wholesale terms apply when invoiced. Fruit is due in two months, conversion and packaging in one. Future orders are excluded.</p>",
    )
  );
}
const measures = [
  ["Net sales", "revenue", money],
  ["Gross profit", "gross", money],
  ["Gross margin", "margin", pct],
  ["Net earnings", "profit", money],
  ["Operating cash", "operating", money],
  ["Lowest cash", "low", money],
  ["Ending cash", "cash", money],
  ["Ending debt", "debt", money, -1],
  ["Cash less debt", "netCash", money],
  ["Peak bridge balance", "peak", money, -1],
  ["Ending inventory", "inv", money, 0],
  ["Bottles sold", "sold", n],
  ["Missed bottles", "lost", n, -1],
  ["Order fill", "fill", pct],
];
function scenarios() {
  let set = [
    W.summary(base),
    W.summary(passive),
    ...(pinned ? [W.summary(pinned)] : []),
  ];
  return (
    card(
      "Compare the same 18 calendar months",
      `<p>The original baseline extends the undisturbed opening plan with no events or management changes. No response faces your events and the same simulated demand surprises with default policies throughout. Both start from the original opening balances. A saved plan preserves the assumptions and information available when saved.</p><div class="bar">${comparator()}<div>${btn(pinned ? "Replace saved plan" : "Save comparison plan", "pin", "primary")} ${pinned ? btn("Resume saved plan", "restore") : ""}</div></div>` +
        table(
          [
            "Measure",
            "Working",
            "Original baseline",
            "No response",
            ...(pinned ? ["Saved plan"] : []),
            "Δ vs. " + refName,
          ],
          measures.map(([s, k, f, g]) => [
            s,
            f(A[k]),
            ...set.map((x) => f(x[k])),
            delta(A[k] - B[k], f === pct ? pp : f, g),
          ]),
        ),
    ) +
    bridge() +
    `<h2>Market and operating events</h2><p>Switch events on or off, change timing and severity, then test a management response. Events that have started are locked after close. Events can extend beyond the visible horizon.</p>${btn("Disable editable events", "calm")} ${btn("Enable editable events", "stress")}<br><br><div class="three">${join(
      Object.entries(W.events).map(([k, d]) => {
        let e = p.events[k],
          locked = e.start < start,
          dis = locked ? "disabled" : "",
          attr = (f) => `data-event="${k}" data-field="${f}" ${dis}`;
        return card(
          d.title,
          `<label><input type="checkbox" ${attr("on")} ${e.on ? "checked" : ""}> ${locked ? "Locked" : "Include event"}</label><p>${d.text}</p><label>Start<select ${attr("start")}>${dateOptions(locked ? e.start : start, Math.max(end, e.start + 1), e.start)}</select></label>${fields(`<label>Duration · months<input type="number" required min="1" max="18" ${attr("len")} value="${e.len}"></label>`, `<label>${d.unit}<input type="number" required min="1" max="${k === "opportunity" ? 1600 : 100}" ${attr("size")} value="${e.size}"></label>`)}${e.start < end ? go("Inspect " + date(e.start), ["slump", "excess", "opportunity"].includes(k) ? 1 : 2, e.start) : ""}`,
        );
      }),
    )}</div>` +
    card(
      "Decision register",
      table(
        ["Effective", "Policy", "Value", ""],
        Object.entries(p.changes).flatMap(([m, obj]) =>
          Object.entries(obj).map(([k, v]) => [
            date(+m),
            labelKey(k),
            v,
            +m < start
              ? "Locked"
              : btn("Remove override", "remove/" + m + "/" + k),
          ]),
        ),
      ) +
        "<p>Removing an override restores the inherited value or the one-month default. Undo and saved plans are available for exploring alternative histories.</p>",
    )
  );
}
function labelKey(k) {
  let m = k.match(/^([a-z]+)(\d)$/);
  if (!m)
    return (
      {
        first: "Production priority",
        priority: "Sales priority",
        hotel: "Accept hotel",
        line: "Expand line",
        repair: "Authorize repair",
        fixed: "Overhead",
        buffer: "Reserve",
        outsourcing: "Mobile slots",
        terms: "Collection months",
        bridgePay: "Repay bridge",
      }[k] || k
    );
  return (
    (m[1] === "discount" ? channels : wines.map((w) => w.short))[+m[2]] +
    " · " +
    m[1]
  );
}
function performance() {
  let past = all.slice(0, start),
    err = sum(past, (x) =>
      sum(x.lines, (l) => Math.abs(l.forecast - l.demand)),
    ),
    orders = sum(past, (x) => x.demand),
    D = W.summary(passive);
  return (
    card(
      "Management results · rolling outlook",
      `<p>Illustrative board targets. Compare earnings against the same events under unchanged management. Financial and service targets are assessed separately.</p>` +
        table(
          ["Objective", "Target", "Working plan", "Assessment"],
          [
            [
              "Earnings vs. no response",
              "Above $0",
              money(A.profit - D.profit),
              A.profit > D.profit,
            ],
            ["Gross margin", "≥ 68%", pct(A.margin), A.margin >= 0.68],
            ["Order fill", "≥ 97%", pct(A.fill), A.fill >= 0.97],
            [
              "Lowest closing cash",
              "≥ $45,000",
              money(A.low),
              A.low >= 4500000,
            ],
            ["Emergency bridge", "None", money(A.peak), !A.peak],
          ].map(([a, b, c, v]) => [
            a,
            b,
            c,
            `<b class="${v ? "good" : "bad"}">${v ? "Met" : "Review"}</b>`,
          ]),
        ),
    ) +
    card(
      "Closed months · simulated outcomes",
      past.length
        ? stats(
            ["Demand WAPE", orders ? pct(err / orders) : "—"],
            ["Cumulative earnings", short(W.summary(past).profit)],
            ["Realized fill", pct(W.summary(past).fill)],
          ) +
            table(
              [
                "Month",
                "Frozen forecast",
                "Demand",
                "Shipped",
                "Earnings",
                "Closing cash",
              ],
              past.map((x) => [
                monthBtn(x.t, 1),
                n(sum(x.lines, (l) => l.forecast)),
                n(x.demand),
                n(x.sold),
                money(x.profit),
                money(x.b.cash),
              ]),
            )
        : "Close the first month to compare your frozen demand forecast with simulated orders.",
    ) +
    card(
      "Reconciliation · " + all.length + " months checked",
      `<p>Each simulation stops if any monthly check fails. Values below are the largest absolute discrepancies across closed and projected months. Financial checks use integer cents.</p>` +
        table(
          ["Test", "Residual"],
          Object.keys(r.checks).map((k) => [
            k,
            Math.max(...all.map((x) => Math.abs(x.checks[k]))),
          ]),
        ),
    ) +
    `<details><summary>Model methods, assumptions and limits</summary><h3>Demand and learning</h3><p>All inputs are fictional. Base volume grows 1.5% annually. Tasting, club and wholesale start at 33%, 30% and 37% before seasonal and club shipment factors. Demand scales with the net price ratio raised to negative product elasticity multiplied by 1, 0.45 or 1.25 respectively. Marketing scales demand by ((1 + spend / 4800) / 2) raised to 0.28, 0.10 or 0.08. Each extra wholesale collection month changes demand by 3.5% of the two-month reference. Event effects multiply. The hotel order is fixed.</p><p>Closing freezes the bottling request and channel forecast. Realized orders use a repeatable multiplier of 1 + 0.09 sin(1.81t + 2.2i + 1.3c) + 0.045 cos(0.71t + i − c), with zero-based month, wine and channel. Future forecasts use the mean multiplier of up to three closed months and your forecast adjustment. WAPE sums absolute product-channel errors divided by total orders. Unfilled orders are lost. This is a deterministic teaching model with observable unmet demand.</p><h3>Production and accounting</h3><p>Fruit, conversion and packaging enter inventory at cost. Each 750 mL bottle consumes 780 mL. Oldest eligible lots ship first with proportional cost rounded to cents. Rejected fruit is expensed immediately. Storage costs $0.035 per bulk liter and $0.11 per packed or released bottle each month. Fulfillment per shipment bottle costs $4.90 tasting, $5.40 club, $1.55 wholesale or $2.15 hotel.</p><p>Opening net fixed assets depreciate over 78 months and purchases over 96 months from purchase. Interest uses opening balances at 6.2% term, 9% revolving and 19% bridge annually divided by 12. Term principal amortizes at $3,250 monthly. Earnings accumulate in equity. Taxes, dividends, bad debts, financing approval, spoilage and terminal valuation are omitted. Lower overhead has no modeled service penalty. Review debt and remaining commitments alongside ending cash.</p><p>Inspired by OenoBI’s integrated winery reporting concept. No historical financial figures, private data or external services are used.</p></details>`
  );
}

// Preserve focus, horizontal scroll and pending clicks while an input commits on blur.
function syncNode(old, next) {
  if (old.nodeName !== next.nodeName) {
    old.replaceWith(next);
    return;
  }
  if (old.nodeType !== 1) {
    if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue;
    return;
  }
  for (let a of [...old.attributes])
    if (
      !next.hasAttribute(a.name) &&
      !(old.tagName === "DETAILS" && a.name === "open")
    )
      old.removeAttribute(a.name);
  for (let a of next.attributes)
    if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  let children = [...next.childNodes];
  children.forEach((child, i) => {
    if (old.childNodes[i]) syncNode(old.childNodes[i], child);
    else old.append(child);
  });
  while (old.childNodes.length > children.length) old.lastChild.remove();
  if (old.tagName === "INPUT") {
    old.value = next.value;
    old.checked = next.checked;
  }
}
function render(msg = "", editing = false) {
  compute();
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    available = false;
  }
  $("storage").textContent = available
    ? "Saved in this browser · Undo lasts until reload"
    : "Session only · Browser storage unavailable";
  if (!editing)
    $("tabs").innerHTML = join(
      tabs.map(
        (s, i) =>
          `<button ${i === tab ? 'aria-current="page"' : ""} data-act="go/${i}/${t}">${s}</button>`,
      ),
    );
  if (!editing)
    $("time").innerHTML =
      `<div class="bar"><div class="row"><label>Inspect month <select id="month">${dateOptions(0, end, t)}</select></label>${btn("‹", "prev")}${btn("›", "next")}</div><div class="row"><span class="note">${date(start)}–${date(end - 1)}　·　${start} closed</span>${btn("Close " + date(start) + " →", "close", "primary")}</div></div>`;
  $("notice").textContent = msg;
  $("notice").classList.toggle("feedback", editing);
  const content = [
    executive,
    sales,
    production,
    finance,
    scenarios,
    performance,
  ][tab]();
  if (editing) {
    let next = $("view").cloneNode(false);
    next.innerHTML = content;
    syncNode($("view"), next);
  } else $("view").innerHTML = content;
  document.querySelector("[data-act=undo]").disabled = !undo.length;
  for (let [a, v, s] of [
    ["prev", !t, "Previous month"],
    ["next", t === end - 1, "Next month"],
  ]) {
    let b = document.querySelector(`[data-act=${a}]`);
    b.disabled = v;
    b.setAttribute("aria-label", s);
  }
  if (tab === 3 && !editing) {
    let el = $("view").querySelector("th button[style]");
    if (el) el.closest(".scroll").scrollLeft = Math.max(0, el.offsetLeft - 200);
  }
}
function remember() {
  undo.push(clone(state));
  if (undo.length > 80) undo.shift();
}
function ask(title, body, a) {
  $("modal").innerHTML =
    CellarControls.bar("Close confirmation") + `<h2>${title}</h2><p>${body}</p><div class="row">${btn("Cancel", "cancel")}${btn("Continue", a, "primary")}</div>`;
  $("modal").showModal();
}
function csv() {
  let data = [
    ["Synthetic Cellars · simulated USD", ...all.map((x) => date(x.t))],
    ["Period", ...all.map((x) => (x.closed ? "Simulated close" : "Forecast"))],
  ];
  for (let [s, items] of statements) {
    data.push([s]);
    for (let [k, f] of items)
      data.push([k, ...all.map((x) => (f(x) / 100).toFixed(2))]);
  }
  for (let [i, w] of wines.entries())
    for (let k of [
      "demand",
      "sold",
      "lost",
      "packed",
      "released",
      "fg",
      "wait",
      "bulk",
      "fruit",
      "rejected",
    ])
      data.push([
        w.short +
          " " +
          k +
          (["fruit", "rejected"].includes(k)
            ? " kg"
            : k === "bulk"
              ? " mL"
              : " bottles"),
        ...all.map((x) => x.products[i][k]),
      ]);
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data.map((z) => z.join(",")).join("\r\n")], { type: "text/csv" }),
  );
  a.download = "Synthetic-Cellars-ledger.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-act]");
  if (!b) return;
  let [a, m, k] = b.dataset.act.split("/"),
    msg = "",
    top = false;
  if ($("modal").open) $("modal").close();
  if (a === "cancel") return;
  if (a === "csv") return csv();
  if (a === "close")
    return ask(
      "Close " + date(start) + "?",
      `This locks the first open month, reveals simulated orders and adds ${date(end)} to the forecast. Later decisions cannot change closed results. Undo is available until reload.`,
      "commit",
    );
  if (a === "reset")
    return ask(
      "Restart the simulation?",
      "This resets local decisions, closed months and the saved plan.",
      "restart",
    );
  if (a === "restore")
    return ask(
      "Resume saved plan?",
      "The working history and planning clock will return to the saved branch.",
      "resume",
    );
  if (a === "pin" && state.pin)
    return ask(
      "Replace saved comparison?",
      "The working plan will become your saved comparison.",
      "save",
    );
  if (a === "go") {
    tab = +m;
    state.t = +k;
    top = !b.closest(".plot") && !b.closest("th") && !b.closest(".strip");
  } else if (a === "prev" || a === "next") state.t += a === "next" ? 1 : -1;
  else if (a === "stmt") statement = +m;
  else if (a === "undo") {
    if (undo.length) state = undo.pop();
  } else {
    remember();
    if (a === "commit") {
      W.close(p);
      let x = W.run(p, start + 1)[start];
      state.t = start + 1;
      msg = `${date(start)} closed · ${n(x.demand)} bottles requested vs. ${n(sum(x.lines, (l) => l.forecast))} forecast · ${money(x.profit)} earnings. See Performance for history.`;
      top = true;
    }
    if (a === "restart") {
      state = fresh();
      tab = 0;
      ref = "base";
      group = -1;
      top = true;
    }
    if (a === "pin" || a === "save") {
      state.pin = clone(p);
      ref = "pin";
      msg = "Comparison saved locally.";
    }
    if (a === "resume") {
      state.p = clone(state.pin);
      state.t = state.p.actual.length;
      ref = "pin";
    }
    if (a === "remove" && +m >= start) delete p.changes[m][k];
    if (a === "calm" || a === "stress")
      for (let z of Object.values(p.events))
        if (z.start >= start) z.on = a === "stress";
  }
  render(msg);
  if (top) window.scrollTo(0, 0);
});
document.addEventListener("keydown", (e) => {
  if (e.target.closest("#desk")) return;
  if (e.key === "Enter" && e.target.type === "number") e.target.blur();
  if (["Enter", " "].includes(e.key) && e.target.matches(".plot")) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
let feedbackTimer;
document.addEventListener("change", (e) => {
  if (e.target.matches("#planner [data-cost-span]")) {
    WineCosts.setSpan(e.target.value, false);
    render();
    document
      .querySelector("#planner [data-cost-span]")
      .focus({ preventScroll: true });
    return;
  }
  if (e.target.closest("#desk")) return;
  let el = e.target,
    { key: k, m, event, field } = el.dataset,
    v = el.value;
  if (!el.checkValidity()) {
    el.reportValidity();
    el.focus();
    return;
  }
  let old = A,
    edit = false;
  if (k && +m >= start) {
    remember();
    (p.changes[m] ??= {})[k] = k.startsWith("batch") && v === "" ? -1 : +v;
    edit = true;
  }
  if (event && p.events[event].start >= start) {
    remember();
    p.events[event][field] = field === "on" ? el.checked : +v;
    edit = true;
  }
  if (el.id === "month") state.t = +v;
  if (el.id === "metric") metric = v;
  if (el.id === "ref") ref = v;
  if (el.id === "group") group = +v;
  let y = window.scrollY;
  let anchor = el.getBoundingClientRect().top;
  render("", edit);
  if (edit)
    $("notice").textContent =
      `Change in 18-month outlook · earnings ${money(A.profit - old.profit)} · ending cash ${money(A.cash - old.cash)} · missed bottles ${n(A.lost - old.lost)}.`;
  clearTimeout(feedbackTimer);
  if (edit)
    feedbackTimer = setTimeout(() => {
      if ($("notice").classList.contains("feedback"))
        $("notice").textContent = "";
    }, 6500);
  let replacement = k
    ? document.querySelector('[data-key="' + k + '"]')
    : event
      ? document.querySelector(
          '[data-event="' + event + '"][data-field="' + field + '"]',
        )
      : $(el.id);
  if (replacement && edit)
    window.scrollBy(0, replacement.getBoundingClientRect().top - anchor);
  else window.scrollTo(0, y);
  if (replacement && el.tagName === "SELECT" && !edit)
    replacement.focus({ preventScroll: true });
});
render();

function schedule() {
  return card(
    "Supply and demand · rolling schedule",
    `<p>Choose a month to change its commitments. The chart compares bottling requests with actual scheduled output. Mature stock and available slots limit production.</p>` +
      table(
        [
          "Month",
          "Requested vs. packed",
          "Slots¹",
          "Packed",
          "Released",
          "Shipped",
          "Unfilled",
          "Bulk L",
          "Ready bottles",
        ],
        rows.map((x) => {
          let target = sum(x.products, (b) => b.requested),
            made = x.inside + x.outside;
          return [
            monthBtn(x.t, 2),
            `<div style="min-width:145px">${n(target)} requested${meter(ratio(made, target))}</div>`,
            n(x.capacity + x.mobile),
            n(made),
            n(sum(x.products, (b) => b.released)),
            n(x.sold),
            x.lost ? `<b class="bad">${n(x.lost)}</b>` : "0",
            n(sum(x.products, (b) => b.bulk) / 1000),
            n(sum(x.products, (b) => b.fg)),
          ];
        }),
      ) +
      "<p>¹ In-house and mobile capacity combined. Bulk and ready inventory are month-end balances.</p>",
  );
}
function mix(filter) {
  let a = rows.flatMap((x) => x.lines).filter(filter),
    total = sum(a, (z) => z.revenue);
  return card(
    "Channel mix · rolling forecast",
    `<p>Share of net sales for the selected products, with contribution after fulfillment and penalties.</p><div class="mix">${join(
      channels.map((name, c) => {
        let lines = a.filter((z) => z.c === c),
          revenue = sum(lines, (z) => z.revenue),
          share = ratio(revenue, total);
        return `<div><b>${name}</b><div class="num">${short(revenue)}</div>${meter(share)}<p>${pct(share)} of sales · ${short(sum(lines, (z) => z.revenue - z.cogs - z.fee - z.penalty))} contribution</p></div>`;
      }),
    )}</div>`,
  );
}
function bridge() {
  let drivers = [
    ["Net sales", (x) => x.revenue],
    ["Product cost", (x) => -x.cogs],
    ["Overhead and marketing", (x) => -x.exp.overhead - x.exp.marketing],
    ["Storage and fulfillment", (x) => -x.exp.storage - x.exp.fulfillment],
    [
      "Repair, waste and penalties",
      (x) => -x.exp.repair - x.exp.waste - x.exp.penalty,
    ],
    ["Interest and depreciation", (x) => -x.exp.interest - x.exp.depreciation],
  ].map(([s, f]) => [s, sum(rows, f) - sum(compare, f)]);
  let max = Math.max(1, ...drivers.map(([, v]) => Math.abs(v)));
  return card(
    "What changed earnings?",
    `<p>Each bar measures the contribution to the earnings difference against ${refName.toLowerCase()}. A cost reduction improves earnings.</p>` +
      join(
        drivers.map(
          ([s, v]) =>
            `<div class="driver"><span>${s}</span><div class="track"><i style="width:${(Math.abs(v) / max) * 50}%;${v < 0 ? "right:50%;background:#bd6745" : "left:50%"}"></i></div><strong>${delta(v, money)}</strong></div>`,
        ),
      ) +
      `<div class="bar item"><b>Net earnings difference</b><b>${delta(A.profit - B.profit, money)}</b></div>`,
  );
}

$("notice").title = "Dismiss update";
$("notice").onclick = () => {
  $("notice").textContent = "";
};
matchMedia("(max-width:599px)").addEventListener("change", () => render());
