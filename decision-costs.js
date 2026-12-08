// All source amounts are integer cents. Divide only after adding shipments.
const WineCosts = (() => {
  const engine =
    typeof Winery === "undefined" ? require("./decision-engine") : Winery;
  const { wines, channels, sum, date } = engine;
  const usd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });
  const cash = (c) => usd.format(c / 100),
    unit = (c, q) => (q ? cash(c / q) : "—");
  function totals(lines) {
    const sold = sum(lines, (x) => x.sold),
      sales = sum(lines, (x) => x.revenue),
      cost = sum(lines, (x) => x.cogs),
      gross = sales - cost,
      fees = sum(lines, (x) => x.fee + x.penalty);
    return {
      sold,
      sales,
      cost,
      gross,
      fees,
      contribution: gross - fees,
      margin: sales ? gross / sales : null,
    };
  }
  function report(rows, t, cumulative) {
    const span = rows.slice(cumulative ? 0 : t, t + 1),
      lines = span.flatMap((x) => x.lines),
      moves = span.flatMap((x) => x.moves);
    const products = wines.map((wine, i) => {
      const sales = lines.filter((x) => x.i === i),
        lots = new Map();
      function vintage(v) {
        if (!lots.has(v)) lots.set(v, { v, q: 0, cost: 0, left: 0, value: 0 });
        return lots.get(v);
      }
      for (const x of moves)
        if (x.i === i && channels.includes(x.kind)) {
          const l = vintage(x.v);
          l.q += x.q;
          l.cost += x.cost;
        }
      for (const x of rows[t].lots)
        if (x.i === i && x.stage === "finished" && x.q) {
          const l = vintage(x.v);
          l.left += x.q;
          l.value += x.cost;
        }
      return {
        wine,
        ...totals(sales),
        lots: [...lots.values()].sort((a, b) => a.v - b.v),
        channels: channels.map((label, c) => ({
          label,
          ...totals(sales.filter((x) => x.c === c)),
        })),
      };
    });
    return { products, total: totals(lines), span };
  }
  const scope = {};
  function render(rows, t, game, offset = 0) {
    const date = (j) => engine.date(j + offset);
    const cumulative = !!scope[game];
    const { products, total, span } = report(rows, t, cumulative),
      closed = span.filter((x) => x.closed).length;
    const status =
      closed === span.length
        ? "Closed"
        : closed
          ? closed +
            " closed months plus " +
            (span.length - closed) +
            " forecast months"
          : "Forecast";
    const percent = (x) => (x.margin === null ? "—" : pct(x.margin));
    const controls =
      (game
        ? '<label>Reporting month<select id="costMonth">' +
          rows
            .map((x, j) =>
              opt(
                j,
                date(j) +
                  (x.closed
                    ? " · closed"
                    : j >= 18
                      ? " · handover forecast"
                      : " · forecast"),
                j === t,
              ),
            )
            .join("") +
          "</select></label>"
        : "") +
      "<label>Period<select data-cost-span>" +
      opt(0, "Selected month", !cumulative) +
      opt(1, "From opening through selected month", cumulative) +
      "</select></label>";
    const pair = (a, b) => "<div><dt>" + a + "</dt><dd>" + b + "</dd></div>";
    const summary = (x) =>
      '<section class="skuCard"><small>' +
      x.wine.name +
      "</small><strong>" +
      unit(x.cost, x.sold) +
      "</strong> COGS / bottle<dl>" +
      pair("Bottles shipped", n(x.sold)) +
      pair("Net price / bottle", unit(x.sales, x.sold)) +
      pair("Gross profit / bottle", unit(x.gross, x.sold)) +
      pair("Gross margin", percent(x)) +
      pair("Net sales", cash(x.sales)) +
      pair("Total COGS", cash(x.cost)) +
      pair("Gross profit", cash(x.gross)) +
      "</dl></section>";
    const drill = (x) =>
      "<details><summary>" +
      x.wine.name +
      " · vintage and channel detail</summary><h3>Which lots supplied the sales?</h3>" +
      (x.lots.length
        ? table(
            [
              "Vintage",
              "Shipped",
              "COGS / bottle",
              "Total COGS",
              "Ready at close",
              "Ready cost / bottle",
              "Ready value",
            ],
            x.lots.map((l) => [
              l.v,
              n(l.q),
              unit(l.cost, l.q),
              cash(l.cost),
              n(l.left),
              unit(l.value, l.left),
              cash(l.value),
            ]),
          )
        : "<p>No shipments or ready inventory.</p>") +
      "<p>Ready inventory is the finished stock remaining at the end of " +
      date(t) +
      ". Its cost enters COGS when it ships.</p><h3>What did each channel earn?</h3>" +
      table(
        [
          "Channel",
          "Shipped",
          "Net sales",
          "COGS",
          "Gross profit",
          "Margin",
          "Fulfillment + penalties",
          "Contribution",
        ],
        [...x.channels, x].map((z) => [
          z.label || "<b>All channels</b>",
          n(z.sold),
          cash(z.sales),
          cash(z.cost),
          cash(z.gross),
          percent(z),
          cash(z.fees),
          cash(z.contribution),
        ]),
      ) +
      "<p>Contribution deducts fulfillment and contract penalties from gross profit. Shared operating costs remain at winery level.</p></details>";
    return (
      '<article class="skuReport"><div class="bar"><h2>Cost of goods sold by wine</h2><div class="skuControls">' +
      controls +
      "</div></div><p><b>" +
      (cumulative ? date(0) + " – " : "") +
      date(t) +
      " · " +
      status +
      "</b>" +
      (game ? " · Pending decisions excluded." : "") +
      '</p><div class="skuGrid">' +
      products.map(summary).join("") +
      "</div>" +
      '<p class="skuTotal"><b>All wines</b>　' +
      cash(total.sales) +
      " net sales − <b>" +
      cash(total.cost) +
      " COGS</b> = " +
      cash(total.gross) +
      " gross profit · " +
      percent(total) +
      " margin</p>" +
      "<p>COGS appears as a deduction on the income statement. Cost per bottle is total product cost shipped divided by bottles shipped. A dash means there were no units or sales for that ratio.</p>" +
      products.map(drill).join("") +
      "<details><summary>Monthly cost per bottle · all three wines</summary>" +
      table(
        ["Month", "Status", ...wines.map((w) => w.short)],
        rows
          .slice(0, t + 1)
          .map((x) => [
            date(x.t),
            x.closed ? "Closed" : "Forecast",
            ...x.products.map((p) => unit(p.cogs, p.sold)),
          ]),
      ) +
      "</details>" +
      "<details><summary>How the winery assigns costs</summary><p>The cellar ships older finished vintages first. Each shipment carries its share of the lot’s inventory cost. Opening lots have assigned costs. Newly produced wine carries fruit and conversion costs, then packaging and any mobile bottling surcharge. Rejected fruit is expensed separately.</p><p>Discounts affect net selling price. A change in the mix of lots shipped can move unit cost even when production prices stay fixed. Totals use the underlying cents before rounding per-bottle figures.</p></details></article>"
    );
  }
  return {
    report,
    render,
    setSpan: (value, game) => {
      scope[game] = Number(value) === 1;
    },
  };
})();
if (typeof module !== "undefined") module.exports = WineCosts;
