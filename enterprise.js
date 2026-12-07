const products = [
    "Coastal Pinot",
    "Estate Cabernet",
    "Valley Chardonnay",
    "Reserve Syrah",
    "Hillside Rosé",
  ],
  channels = ["Tasting room", "Wine club", "Wholesale"],
  months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),
  views = ["Executive", "Financial", "Sales", "Inventory", "Operations"],
  ledger = [],
  orders = [];
let view = 0,
  drill = -1;
products.forEach((name, p) => {
  let stock = [1900, 2300, 1350, 1500, 1700][p],
    cost = [15, 23, 11, 19, 9][p],
    price = [48, 78, 35, 64, 27][p];
  months.forEach((month, m) => {
    let opening = stock,
      planned = (m + p) % 3 === 0 ? 1800 : 0,
      produced = Math.round(planned * (0.95 + 0.03 * Math.sin(m + p))),
      available = opening + produced;
    stock = available;
    let rows = channels.map((channel, c) => {
      let demand = Math.round(
          [165, 130, 195][c] *
            (1 + 0.16 * Math.sin(m + p) + m * 0.018) *
            (c === 1 && [2, 5, 8, 10].includes(m) ? 2 : 1) *
            (p === 4 && m >= 4 && m <= 7 ? 1.9 : 1),
        ),
        units = Math.min(stock, demand);
      stock -= units;
      let revenue = Math.round(units * price * [1, 0.82, 0.55][c] * 100) / 100,
        fee = units * [5, 4, 2][c],
        cogs = units * cost;
      return {
        p,
        m,
        c,
        demand,
        units,
        revenue,
        fee,
        cogs,
        profit: revenue - cogs - fee,
      };
    });
    orders.push(...rows);
    let total = (k) => sum(rows.map((r) => r[k])),
      fixed = 6800 + p * 300,
      revenue = total("revenue"),
      cogs = total("cogs"),
      fee = total("fee"),
      profit = revenue - cogs - fee - fixed;
    ledger.push({
      p,
      m,
      opening,
      planned,
      produced,
      stock,
      cost,
      revenue,
      cogs,
      fee,
      fixed,
      profit,
      units: total("units"),
      demand: total("demand"),
      value: stock * cost,
      cash: profit - (stock - opening) * cost,
    });
  });
});
$("body").innerHTML =
  '<div id="tabs" class="tabs"></div><div class="tools">' +
  sel(
    "month",
    "Through month · 2025",
    months.map((m, i) => [i, m]),
    11,
  ) +
  sel("period", "Reporting window", [
    [3, "Trailing quarter"],
    [1, "Single month"],
    [12, "Year to date"],
  ]) +
  sel("sku", "Product", [
    [-1, "All products"],
    ...products.map((x, i) => [i, x]),
  ]) +
  '<button onclick="reset()">Reset scope</button></div><div class="metrics" id="stats"></div><div class="split"><div class="panel night"><small id="chartLabel"></small><h2 id="headline"></h2><canvas id="trend" class="plot" aria-label="Twelve monthly values. Select a month below for the underlying records."></canvas><div class="legend" id="legend"></div><div class="tabs" id="months"></div></div><div class="panel" id="side"></div></div><div class="panel" id="detail"></div><div class="panel" id="lines"></div><details><summary>Ledger assumptions and reconciliation</summary><p>One simulated year, five products and three channels. Demand is filled from available stock in displayed channel order. Unfilled units are lost. Production enters finished inventory at constant unit cost. Closing units equal opening units plus released units less shipped units. Inventory value uses closing balances only.</p><p>Operating profit deducts shipped cost, channel fulfillment and assigned overhead. Operating cash equals profit less the change in inventory value, assuming immediate settlement and no other working capital, taxes, financing or capital spending. Months of cover use average monthly shipments in the selected window. Displayed dollars are rounded independently.</p><a href="https://github.com/dandeelyon/OenoBI">Historical application source ↗</a> · <a href="index.html#allocation">Order allocation example</a></details>';
const total = (a, k) => sum(a.map((r) => r[k])),
  scope = (r) => N("sku") < 0 || r.p === N("sku"),
  within = (r) =>
    scope(r) && r.m <= N("month") && r.m > N("month") - N("period"),
  last = (r) => scope(r) && r.m === N("month"),
  pick = (id, x) => {
    $(id).value = x;
    drill = -1;
    update();
  },
  reset = () => {
    $("sku").value = -1;
    $("month").value = 11;
    $("period").value = 3;
    drill = -1;
    update();
  };
function chart() {
  let { w, h, line, label, g } = canvas("trend"),
    keys = [
      ["revenue", "profit"],
      ["profit", "cash"],
      ["revenue"],
      ["stock"],
      ["planned", "produced"],
    ][view],
    names = {
      revenue: "Net sales",
      profit: "Operating profit",
      cash: "Operating cash",
      stock: "Closing bottles",
      planned: "Planned bottles",
      produced: "Released bottles",
    },
    money = view < 3,
    series = months.map((_, i) => {
      let rows = ledger.filter((r) => scope(r) && r.m === i);
      return view === 2
        ? channels.map((_, c) =>
            total(
              orders.filter((r) => scope(r) && r.m === i && r.c === c),
              "revenue",
            ),
          )
        : keys.map((k) => total(rows, k));
    }),
    lo = Math.min(0, ...series.flat()),
    hi = Math.max(1, ...series.flat()),
    x = (i) => 54 + ((w - 65) * (i + 0.5)) / 12,
    y = (n) => h - 42 - ((h - 72) * (n - lo)) / (hi - lo),
    bw = (w - 65) / 16;
  g.fillStyle = "#254451";
  g.fillRect(
    x(Math.max(0, N("month") - N("period") + 1)) - bw * 0.65,
    12,
    (Math.min(N("period"), N("month") + 1) * (w - 65)) / 12,
    h - 42,
  );
  for (let i = 0; i <= 4; i++) {
    let n = lo + ((hi - lo) * i) / 4;
    line([50, y(n)], [w - 4, y(n)]);
    label(
      [45, y(n) + 4],
      (money ? "$" : "") + fmt(n / 1000) + "k",
      "#c5dedf",
      "right",
    );
  }
  series.forEach((r, i) => {
    r.forEach((n, j) => {
      g.fillStyle = colors[j];
      g.fillRect(
        x(i) - bw / 2 + (j * bw) / r.length,
        y(0),
        bw / r.length - 1,
        y(n) - y(0),
      );
    });
    label([x(i), h - 16], w < 480 ? months[i][0] : months[i]);
  });
  $("legend").innerHTML = legend(
    (view === 2 ? channels : keys.map((k) => names[k])).map((k, i) => [
      k,
      colors[i],
    ]),
  );
}
function update() {
  let rows = ledger.filter(within),
    end = ledger.filter(last),
    lines = orders.filter(within),
    t = (k) => total(rows, k),
    u = t("units"),
    rev = t("revenue"),
    stock = total(end, "stock"),
    value = total(end, "value"),
    n = uniq(rows.map((r) => r.m)).length,
    margin = rev ? (rev - t("cogs")) / rev : 0,
    service = u / t("demand"),
    sales = ["Net sales", usd(rev)],
    profit = ["Operating profit", usd(t("profit"))],
    cash = ["Operating cash", usd(t("cash"))],
    units = ["Bottles shipped", fmt(u)],
    fill = ["Demand filled", pct(service)],
    inv = ["Closing inventory", usd(value)],
    cover = ["Months of cover", u ? fmt((stock * n) / u) : "—"];
  $("tabs").innerHTML = views
    .map((x, i) => btn(x, "view=" + i + ";update()", i === view))
    .join("");
  $("stats").innerHTML = metrics(
    [
      [sales, ["Gross margin", rev ? pct(margin) : "—"], profit, cash, fill],
      [sales, ["Cost of sales", usd(t("cogs"))], profit, cash],
      [sales, units, ["Net per bottle", u ? usd(rev / u) : "—"], fill],
      [inv, ["Closing bottles", fmt(stock)], cover, units],
      [
        ["Planned", fmt(t("planned"))],
        ["Released", fmt(t("produced"))],
        ["Unfilled", fmt(t("demand") - u)],
        fill,
      ],
    ][view],
  );
  $("chartLabel").textContent =
    "2025 / shaded window · " + months[rows[0].m] + " – " + months[N("month")];
  $("headline").textContent = [
    "Sales and operating profit",
    "Profit to operating cash",
    "Sales by channel",
    "Finished inventory",
    "Production against plan",
  ][view];
  $("months").innerHTML = months
    .map((m, i) => btn(m, "pick('month'," + i + ")", i === N("month")))
    .join("");
  chart();
  let bridge = table(
    ["Income and cash", "USD"],
    [
      ["Net sales", usd(rev)],
      ["Less shipped cost", usd(t("cogs"))],
      ["Gross profit", usd(rev - t("cogs"))],
      ["Less fulfillment", usd(t("fee"))],
      ["Less overhead", usd(t("fixed"))],
      profit,
      ["Less inventory change", usd(t("profit") - t("cash"))],
      cash,
    ],
  );
  let channel = table(
    ["Channel", "Net sales", "After variable costs"],
    channels.map((c, i) => {
      let a = lines.filter((r) => r.c === i);
      return [c, usd(total(a, "revenue")), usd(total(a, "profit"))];
    }),
  );
  let rank = end
    .map((r) => {
      let a = rows.filter((q) => q.p === r.p);
      return [
        products[r.p],
        view === 3
          ? r.value
          : view === 4
            ? total(a, "demand") - total(a, "units")
            : total(a, "revenue"),
      ];
    })
    .sort((a, b) => b[1] - a[1]);
  $("side").innerHTML =
    view === 1
      ? "<h3>Operating bridge</h3>" + bridge
      : view === 2
        ? "<h3>Channel contribution</h3>" + channel
        : "<h3>" +
          ["Sales by product", "", "", "Stock value", "Unfilled demand"][view] +
          "</h3>" +
          rank
            .map(([k, x]) =>
              bar(k, x, Math.max(1, rank[0][1]), view === 4 ? fmt(x) : usd(x)),
            )
            .join("") +
          "<h3>Operating signal</h3><p>" +
          fmt(t("demand") - u) +
          " bottles of demand went unfilled. Inventory " +
          (t("profit") >= t("cash") ? "absorbed " : "released ") +
          usd(Math.abs(t("profit") - t("cash"))) +
          " of cash in this window.</p>" +
          btn("Inspect cash bridge", "view=1;update()");
  let headers = [
    ["Sales", "Profit", "Cash", "Fill"],
    ["Sales", "Shipped cost", "Fulfillment", "Overhead", "Profit", "Cash"],
    ["Demand", "Shipped", "Sales", "Net / bottle"],
    ["Opening", "Released", "Shipped", "Closing", "Value", "Cover (mo)"],
    ["Planned", "Released", "Variance", "Unfilled", "Fill"],
  ][view];
  $("detail").innerHTML =
    "<h2>Product drill-down</h2>" +
    table(
      ["Product", ...headers],
      end.map((r) => {
        let a = rows.filter((q) => q.p === r.p),
          s = (k) => total(a, k),
          u = s("units"),
          d = s("demand"),
          b = s("produced"),
          R = s("revenue");
        return [
          btn(
            products[r.p],
            "drill=" + r.p + ";update();scrollLedger()",
            drill === r.p,
          ),
          ...[
            [usd(R), usd(s("profit")), usd(s("cash")), pct(u / d)],
            [R, s("cogs"), s("fee"), s("fixed"), s("profit"), s("cash")].map(
              usd,
            ),
            [d, u, usd(R), u ? usd(R / u) : "—"],
            [
              a[0].opening,
              b,
              u,
              r.stock,
              usd(r.value),
              u ? fmt((r.stock * n) / u) : "—",
            ],
            [s("planned"), b, b - s("planned"), d - u, pct(u / d)],
          ][view],
        ];
      }),
    );
  $("lines").innerHTML =
    "<h2>" +
    (products[drill] || "All visible products") +
    " · monthly channel ledger</h2>" +
    (drill < 0 ? "" : btn("Show all visible products", "drill=-1;update()")) +
    '<div style="max-height:370px;overflow:auto">' +
    table(
      [
        "Month",
        "Product",
        "Channel",
        "Demand",
        "Shipped",
        "Net sales",
        "Cost",
        "Fulfillment",
        "Contribution",
      ],
      lines
        .filter((r) => drill < 0 || drill === r.p)
        .map((r) => [
          months[r.m],
          products[r.p],
          channels[r.c],
          r.demand,
          r.units,
          ...[r.revenue, r.cogs, r.fee, r.profit].map(usd),
        ]),
    ) +
    "</div>";
}
$("body").onchange = () => {
  drill = -1;
  update();
};
update();
new ResizeObserver(chart).observe($("trend"));
function scrollLedger() {
  $("lines").scrollIntoView();
}
const compareBox = document.createElement("div");
compareBox.className = "panel";
$("detail").before(compareBox);
const inspect = document.createElement("p");
$("trend").after(inspect);
$("trend").style.touchAction = "auto";
$("trend").style.cursor = "pointer";
function monthAt(e) {
  return Math.max(
    0,
    Math.min(
      11,
      Math.floor(((e.offsetX - 54) * 12) / ($("trend").clientWidth - 65)),
    ),
  );
}
function inspectMonth(i) {
  let a = ledger.filter((r) => scope(r) && r.m === i);
  inspect.textContent =
    months[i] +
    " · " +
    [
      [
        "Sales " + usd(total(a, "revenue")),
        "profit " + usd(total(a, "profit")),
      ],
      ["Profit " + usd(total(a, "profit")), "cash " + usd(total(a, "cash"))],
      channels.map(
        (s, j) =>
          s +
          " " +
          usd(
            total(
              orders.filter((r) => scope(r) && r.m === i && r.c === j),
              "revenue",
            ),
          ),
      ),
      ["Closing stock " + fmt(total(a, "stock")) + " bottles"],
      [
        "Planned " + fmt(total(a, "planned")),
        "released " + fmt(total(a, "produced")),
      ],
    ][view].join(" · ");
}
$("trend").onpointermove = (e) => inspectMonth(monthAt(e));
$("trend").onpointerleave = () => inspectMonth(N("month"));
$("trend").onclick = (e) => pick("month", monthAt(e));
function comparePeriod() {
  inspectMonth(N("month"));
  let a = ledger.filter(within),
    start = a[0].m,
    n = N("month") - start + 1,
    b = ledger.filter((r) => scope(r) && r.m >= start - n && r.m < start),
    ok = start >= n;
  let fields = [
    ["Net sales", "revenue", usd],
    ["Operating profit", "profit", usd],
    ["Operating cash", "cash", usd],
    ["Demand", "demand", fmt],
    ["Shipped", "units", fmt],
    ["Released", "produced", fmt],
  ];
  compareBox.innerHTML =
    "<small>Performance comparison</small><h2>" +
    months[start] +
    " – " +
    months[N("month")] +
    " / " +
    (products[N("sku")] || "All products") +
    "</h2>" +
    (ok
      ? "<p>Compared with " +
        months[start - n] +
        " – " +
        months[start - 1] +
        " in the same synthetic year.</p>"
      : "<p>No full preceding window is available. Select a later month or a shorter period to compare.</p>") +
    table(
      ["Measure", "Selected", "Previous", "Change"],
      fields.map(([s, k, f]) => {
        let x = total(a, k),
          y = total(b, k);
        return [
          s,
          f(x),
          ok ? f(y) : "—",
          ok ? (x > y ? "+" : "") + f(x - y) : "—",
        ];
      }),
    );
}
new MutationObserver(comparePeriod).observe($("stats"), { childList: true });
comparePeriod();
