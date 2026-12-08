// Versioned, deterministic external draws. Each purpose has its own random stream:
// a different decision cannot reroll the weather or next month's market news.
const VintageWorld = (() => {
  const W =
    typeof Winery === "undefined" ? require("./decision-engine") : Winery;
  const copy = (x) => JSON.parse(JSON.stringify(x)),
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function draw(seed, m, key) {
    let h = 2166136261;
    for (const c of [seed, m, key].join("/"))
      h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const climates = [
    ["Abundant harvest", 1, 18, "crop"],
    ["Consumer recession", 0.93, -2, "down"],
    ["Luxury boom", 1.06, 1, "premium"],
    ["Supply squeeze", 1, -8, "cost"],
    ["Rapid growth", 1.09, 3, "up"],
    ["Distributor instability", 1, 0, "credit"],
    ["Quiet vintage", 1, 2, "quiet"],
  ];
  const climate = (g) =>
    climates[Math.floor(draw(g.seed, 0, "climate") * climates.length)];
  const fresh = (seed) => ({
    world: 1,
    root: seed,
    seed,
    history: [],
    draft: null,
  });
  const code = (g) => "SC1-" + String(g.root).padStart(6, "0");
  const parse = (s) => {
    const a = /^(?:SC1-)?([1-9]\d{5})$/i.exec(s.trim());
    return a ? +a[1] : null;
  };
  const starting = { trust: 50, wear: 24, supplier: 50, brand: 50 };
  const options = {
    upkeep: [
      "Service the line · $6,000 now, reduce wear",
      { expense: 6000, care: 38 },
    ],
    overhaul: [
      "Rebuild critical parts · $16,000, recover up to 1,200 slots now",
      { expense: 16000, slots: 1200, care: 60 },
    ],
    crew: [
      "Book a relief shift · $4,800 for 850 slots this month",
      { expense: 4800, slots: 850 },
    ],
    train: [
      "Cross-train staff · $9,000 now, 280 extra slots for six months",
      { expense: 9000, care: 12, later: { slots: 280 }, duration: 6 },
    ],
    retain: [
      "Retain the team · $6,500, protect service relationships",
      { expense: 6500, trust: 10, later: { channel1: 6 }, duration: 4 },
    ],
    club: [
      "Recruit club members · $8,000 for six months of stronger club demand",
      { expense: 8000, later: { channel1: 18 }, duration: 6 },
    ],
    media: [
      "Fund a release campaign · $11,000, build brand and direct demand",
      { expense: 11000, brand: 9, later: { channel0: 22 }, duration: 4 },
    ],
    collect: [
      "Require faster payment · one-month wholesale terms",
      { policy: { terms: 1 } },
    ],
    extend: [
      "Offer longer terms · three months to pay",
      { policy: { terms: 3 } },
    ],
    promote: [
      "Run a deeper wholesale discount · 52% until changed",
      { policy: { discount2: 52 } },
    ],
    protect: [
      "Protect price · 38% wholesale discount until changed",
      { policy: { discount2: 38 } },
    ],
    premium: [
      "Raise list prices to $55 / $37 / $76",
      { policy: { price0: 55, price1: 37, price2: 76 } },
    ],
    volume: [
      "Price for volume · $44 / $30 / $62",
      { policy: { price0: 44, price1: 30, price2: 62 } },
    ],
    buffer: [
      "Hold a $90,000 reserve and one month of cover",
      { policy: { buffer: 90000, cover: 1 } },
    ],
    stock: [
      "Build three months of cover, reserve $35,000",
      { policy: { buffer: 35000, cover: 3 } },
    ],
    mobile: [
      "Reserve 1,200 mobile slots monthly · $2.75 per bottle used",
      { policy: { outsourcing: 1200 } },
    ],
    expand: [
      "Install a second line · $115,000 once, 1,500 slots from next month",
      { policy: { line: 1 } },
    ],
    defer: [
      "Stretch new supplier invoices by one month for three months · weaken terms",
      {
        supplier: -20,
        supplierDays: 1,
        later: { supplierDays: 1 },
        duration: 2,
      },
    ],
    secure: [
      "Guarantee suppliers · $7,500 now, improve terms and input quotes for six months",
      { expense: 7500, supplier: 18, later: { inputs: -7 }, duration: 6 },
    ],
    service: [
      "Prioritize club shipments and restore relationships · $4,000",
      { expense: 4000, trust: 12, policy: { priority: 0 } },
    ],
    trade: [
      "Prioritize wholesale and fund trade support · $5,000",
      {
        expense: 5000,
        policy: { priority: 2 },
        later: { channel2: 15 },
        duration: 3,
      },
    ],
    repay: [
      "Pay down up to $40,000 of emergency debt this month",
      { policy: { bridgePay: 40000 } },
    ],
    credit: [
      "Draw up to $40,000 of available revolving credit",
      { policy: { draw: 40000 } },
    ],
    cut: ["Trim marketing to $2,800 a month", { policy: { marketing: 2800 } }],
    balanced: [
      "Contract 21 / 20 / 15 tonnes · Pinot / Chardonnay / Cabernet",
      { policy: { tons0: 21, tons1: 20, tons2: 15 } },
    ],
    heavy: [
      "Contract 26 / 22 / 20 tonnes",
      { policy: { tons0: 26, tons1: 22, tons2: 20 } },
    ],
    light: [
      "Contract 15 / 15 / 10 tonnes",
      { policy: { tons0: 15, tons1: 15, tons2: 10 } },
    ],
    hotel: [
      "Sign the hotel allocation · Pinot at 35% off, paid in three months",
      { policy: { hotel: 1 } },
    ],
    repairs: [
      "Repair the line · $12,500 if the outage is active",
      { policy: { repair: 1 }, care: 42 },
    ],
  };
  for (const [i, w] of W.wines.entries()) {
    const price = [1800, 1250, 2200][i];
    options["buy" + i] = [
      "Buy 1,200 finished " +
        w.short +
        " bottles at $" +
        (price / 100).toFixed(2) +
        " each · due next month",
      { purchase: { i, q: 1200, price } },
    ];
  }
  Object.assign(options, {
    distribute: [
      "Return $35,000 to shareholders now · stronger negotiating position",
      { dividend: 35000, board: 8 },
    ],
    partial: [
      "Distribute $12,000 and retain the rest",
      { dividend: 12000, board: 3 },
    ],
    pilot: [
      "Test a reserve release · $14,000 now, six months of Cabernet promotion",
      { expense: 14000, brand: 7, later: { wine2: 19 }, duration: 6 },
    ],
    recovery: [
      "Hire collections counsel · $3,500 to halve this write-off",
      { expense: 3500, recover: true },
    ],
    advance: [
      "Commit to prompt payment · $5,000 supplier retainer, better future quotes",
      { expense: 5000, supplier: 26 },
    ],
  });
  const ids = Object.keys(options);
  const describe = (id) => options[ids[id - 1]]?.[0] || "No special project";
  const choice = (k) => [
    options[k][0],
    { initiative: ids.indexOf(k) + 1, ...options[k][1].policy },
  ];
  // Each card specifies a business driver, central magnitude, duration, responses and optional season.
  const catalog = [
    [
      "down",
      "Tour buses cancel spring visits",
      "channel0",
      -27,
      3,
      "club cut volume",
      "spring",
    ],
    [
      "down",
      "Restaurants trim their wine lists",
      "channel2",
      -23,
      4,
      "trade club protect",
    ],
    [
      "down",
      "Club members skip a shipment",
      "channel1",
      -32,
      2,
      "retain media cut",
    ],
    [
      "down",
      "A rival clears its cellar at a discount",
      "wine1",
      -26,
      3,
      "promote protect media",
    ],
    [
      "down",
      "Holiday gifting slows",
      "channel0",
      -19,
      2,
      "club cut volume",
      "holiday",
    ],
    [
      "down",
      "A distributor drops a Pinot placement",
      "wine0",
      -22,
      4,
      "trade media protect",
    ],
    [
      "down",
      "Local employers cut entertainment budgets",
      "demand",
      -13,
      4,
      "buffer cut volume",
    ],
    [
      "premium",
      "Cabernet earns a 96-point review",
      "wine2",
      39,
      4,
      "premium buy2 stock",
    ],
    [
      "premium",
      "A sommelier features the Pinot reserve",
      "wine0",
      28,
      3,
      "buy0 premium mobile",
    ],
    [
      "premium",
      "A destination resort promotes cellar visits",
      "channel0",
      32,
      3,
      "premium media stock",
      "summer",
    ],
    [
      "premium",
      "Collectors seek mature Cabernet",
      "wine2",
      26,
      5,
      "buy2 protect service",
    ],
    [
      "premium",
      "A chef pairs the Chardonnay with a tasting menu",
      "wine1",
      23,
      3,
      "buy1 premium trade",
    ],
    [
      "premium",
      "A national magazine profiles the estate",
      "demand",
      17,
      4,
      "premium stock mobile",
    ],
    [
      "premium",
      "Holiday reserve allocations fill early",
      "channel1",
      29,
      2,
      "service buy2 premium",
      "holiday",
    ],
    [
      "up",
      "A new distributor opens a territory",
      "channel2",
      31,
      5,
      "extend trade stock",
    ],
    [
      "up",
      "A festival brings a weekend crowd",
      "channel0",
      46,
      1,
      "buy0 buy1 premium",
      "summer",
    ],
    [
      "up",
      "Club referrals accelerate",
      "channel1",
      24,
      5,
      "club service stock",
    ],
    [
      "up",
      "Corporate gifting inquiries arrive",
      "wine0",
      34,
      2,
      "buy0 premium mobile",
      "holiday",
    ],
    [
      "up",
      "Chain buyers expand Chardonnay placements",
      "wine1",
      38,
      4,
      "buy1 protect stock",
    ],
    [
      "up",
      "A nearby tasting room closes",
      "channel0",
      19,
      6,
      "media premium stock",
    ],
    ["up", "Export buyers seek Cabernet", "wine2", 32, 3, "buy2 trade collect"],
    [
      "credit",
      "A distributor requests a payment extension",
      "delay",
      1,
      1,
      "collect credit buffer",
    ],
    [
      "credit",
      "Restaurant accounts fall into arrears",
      "delay",
      2,
      1,
      "credit collect cut",
    ],
    [
      "credit",
      "The bank tightens available credit",
      "limit",
      -55000,
      5,
      "buffer defer collect",
    ],
    [
      "credit",
      "The floating revolver rate resets",
      "rate",
      4,
      6,
      "collect cut secure",
    ],
    [
      "credit",
      "A regional wholesaler slows new payments",
      "terms",
      1,
      3,
      "collect buffer trade",
    ],
    [
      "credit",
      "The bank offers a seasonal facility",
      "limit",
      45000,
      4,
      "credit stock repay",
    ],
    [
      "credit",
      "Trade insurance premiums rise",
      "expense",
      3200,
      6,
      "cut protect collect",
    ],
    [
      "cost",
      "Glass suppliers revise their quotes",
      "inputs",
      16,
      5,
      "secure defer premium",
    ],
    [
      "cost",
      "A packaging shortage slows the line",
      "slots",
      -980,
      2,
      "mobile crew train",
    ],
    [
      "cost",
      "A refrigeration contractor submits an emergency bill",
      "expense",
      18500,
      1,
      "credit cut upkeep",
    ],
    [
      "cost",
      "Freight and sourcing costs jump",
      "inputs",
      21,
      3,
      "protect secure buffer",
    ],
    [
      "cost",
      "Seasonal labor is scarce",
      "slots",
      -680,
      3,
      "train crew mobile",
      "summer",
    ],
    [
      "cost",
      "Insurance renews after regional losses",
      "expense",
      4500,
      5,
      "cut premium buffer",
    ],
    [
      "cost",
      "A compliance inspection requires outside support",
      "expense",
      9400,
      1,
      "credit collect cut",
    ],
    [
      "cost",
      "Temporary warehouse space becomes expensive",
      "expense",
      2600,
      4,
      "buffer promote trade",
    ],
    [
      "people",
      "The sales director receives a competing offer",
      "channel2",
      -14,
      3,
      "retain trade club",
    ],
    [
      "people",
      "A cellar supervisor goes on leave",
      "slots",
      -750,
      2,
      "train crew mobile",
    ],
    [
      "people",
      "Overtime claims come due",
      "expense",
      8700,
      1,
      "train cut crew",
    ],
    [
      "people",
      "The club team loses two account managers",
      "channel1",
      -16,
      4,
      "retain service club",
    ],
    [
      "people",
      "A new hospitality lead attracts visitors",
      "channel0",
      14,
      4,
      "retain media premium",
    ],
    [
      "people",
      "A cross-trained crew frees line time",
      "slots",
      410,
      3,
      "stock train upkeep",
    ],
    [
      "quiet",
      "The glass cooperative returns a rebate",
      "inputs",
      -9,
      3,
      "stock secure buffer",
    ],
    [
      "quiet",
      "A local lender cuts the revolver rate",
      "rate",
      -2,
      4,
      "credit repay collect",
    ],
    [
      "quiet",
      "Midweek tastings gain a following",
      "channel0",
      8,
      3,
      "media club premium",
    ],
    [
      "quiet",
      "A neighboring cellar releases bottling hours",
      "slots",
      480,
      2,
      "stock upkeep buffer",
    ],
    [
      "quiet",
      "A trade partner increases reorders",
      "channel2",
      7,
      2,
      "collect extend protect",
    ],
    [
      "quiet",
      "A regional club exchange brings new members",
      "channel1",
      10,
      4,
      "service club stock",
    ],
    [
      "quiet",
      "A maintenance window opens",
      "slots",
      -240,
      1,
      "upkeep train mobile",
    ],
    [
      "quiet",
      "Wholesale reorders soften slightly",
      "channel2",
      -7,
      2,
      "protect trade cut",
    ],
    [
      "quiet",
      "A local retailer requests a seasonal feature",
      "wine1",
      12,
      2,
      "buy1 promote protect",
    ],
    [
      "quiet",
      "A small Cabernet allocation attracts interest",
      "wine2",
      10,
      2,
      "buy2 premium service",
    ],
    [
      "quiet",
      "A Pinot tasting series draws interest",
      "wine0",
      11,
      3,
      "buy0 media stock",
    ],
    [
      "quiet",
      "A supplier offers a short purchasing window",
      "inputs",
      -12,
      2,
      "secure stock defer",
    ],
    [
      "quiet",
      "A scheduled inspection slows production",
      "slots",
      -390,
      1,
      "upkeep crew buffer",
    ],
    [
      "quiet",
      "A neighboring estate sends overflow visitors",
      "channel0",
      17,
      1,
      "buy1 premium club",
    ],
    [
      "quiet",
      "An experienced seasonal team becomes available",
      "slots",
      620,
      1,
      "train stock upkeep",
    ],
    [
      "quiet",
      "The board requests a cash reserve review",
      "expense",
      1200,
      1,
      "buffer repay collect",
    ],
    [
      "quiet",
      "A hotel conference boosts local dining",
      "channel2",
      12,
      2,
      "trade protect extend",
    ],
    [
      "quiet",
      "A charity auction raises the estate profile",
      "demand",
      6,
      3,
      "media service premium",
    ],
  ];
  const drivers = {
    channel0: "Tasting room demand",
    channel1: "Club demand",
    channel2: "Wholesale demand",
    wine0: "Pinot demand",
    wine1: "Chardonnay demand",
    wine2: "Cabernet demand",
    demand: "Total demand",
    expense: "Monthly overhead",
    slots: "Monthly line slots",
    inputs: "New fruit and packaging quotes",
    rate: "Revolver rate",
    limit: "Revolver ceiling",
    delay: "Collections due now",
    terms: "New wholesale payment terms",
  };
  const questions = {
    sales:
      "Which channel earns the most after fulfillment, and which ties up cash? Compare the COGS and Finance tabs.",
    cash: "Check receivables, upcoming bills and the cash low before committing funds. Can the winery absorb another delay?",
    line: "Compare ready bottles with next month’s demand. Is the bottleneck mature wine, line time or working capital?",
    crop: "Compare available tank space, crush capacity and months to release. Will the new wine be ready when demand arrives?",
  };
  function deck(g) {
    const kind = climate(g)[3],
      used = new Set(),
      out = [];
    for (let m = 0; m < 18; m++) {
      const season = [
        "holiday",
        "holiday",
        "spring",
        "spring",
        "spring",
        "summer",
        "summer",
        "summer",
        "",
        "",
        "holiday",
        "holiday",
      ][m % 12];
      const candidates = catalog
        .map((a, i) => ({
          a,
          i,
          weight:
            -Math.log(0.000001 + 0.999998 * draw(g.seed, m, "card" + i)) /
            (a[0] === kind ? 5 : kind === "quiet" ? 0.12 : 1),
        }))
        .filter(({ a, i }) => !used.has(i) && (!a[6] || a[6] === season))
        .sort((a, b) => a.weight - b.weight);
      used.add(candidates[0].i);
      out.push(candidates[0].a);
    }
    return out;
  }
  const signed = (x) => (x > 0 ? "+" : "") + x.toLocaleString("en-US");
  function announce(g, p, m, card) {
    const state = p.relationships,
      kind = climate(g)[3],
      roll = (k) => draw(g.seed, m, k);
    const push = (k, value, len = 1, start = m) => {
      for (let j = start; j < start + len && j < p.wave.length; j++)
        p.wave[j][k] = (p.wave[j][k] || 0) + value;
    };
    const brief = (who, title, body, actions, question) => [
      who,
      title,
      body,
      question,
      ...actions.split(" ").map(choice),
    ];
    const year = m % 12;
    if (m === 0) {
      const openings = [
        ["The board wants room to maneuver", "buffer upkeep media"],
        ["The sales team wants a bigger release", "stock premium club"],
        ["Operations wants an investment decision", "train expand secure"],
        ["The bank asks about working capital", "collect buffer stock"],
        ["The board debates growth versus margin", "trade premium upkeep"],
      ][Math.floor(roll("opening") * 5)];
      return brief(
        "Board",
        openings[0],
        "Your first budget assumes the incoming operating policy. The market outlook is uncertain. Review cash, ready inventory and unit margins before setting direction.",
        openings[1],
        "cash",
      );
    }
    if (year === 5) {
      const quote = Math.round(
        (50 - state.supplier) / 3 +
          (kind === "cost" ? 9 : 0) +
          roll("quote") * 12 -
          6,
      );
      push("grower", quote);
      return brief(
        "Growers",
        m === 5
          ? "Commit fruit for this harvest"
          : "Secure the handover harvest",
        "Grower adjustment " +
          signed(quote) +
          " percentage points before input price changes. June commitments bind at signing. The mix below is Pinot, Chardonnay and Cabernet.",
        "light balanced heavy",
        "crop",
      );
    }
    if (m === 7 || m === 8) {
      const early = draw(g.seed, 0, "early") < 0.5 ? 7 : 8;
      if (m === early) {
        const crop = Math.round(climate(g)[2] + roll("weather") * 36 - 18),
          spread = 6;
        push("crop", crop, 10 - m);
        p.cropSeen = true;
        return brief(
          "Winemaker",
          crop < 0
            ? "Low extraction expected at harvest"
            : "Harvest volume looks promising",
          "Expected yield " +
            signed(crop) +
            "% against standard through October. The cellar estimates a range of " +
            signed(crop - spread) +
            "% to " +
            signed(crop + spread) +
            "%. Tank and crush limits still apply.",
          "mobile stock buffer",
          "crop",
        );
      }
    }
    if (
      !p.outage &&
      roll("failure") < Math.max(0.008, (state.wear - 15) / 420)
    ) {
      const loss = Math.round(34 + roll("severity") * 44);
      p.outage = true;
      p.events.failure = { on: true, start: m, len: 2, size: loss };
      return brief(
        "Operations",
        "The bottling line has stopped",
        "Available capacity falls " +
          loss +
          "% for two months unless repaired. Recent wear was " +
          Math.round(state.wear) +
          "/100. Mobile slots remain available.",
        "repairs mobile crew",
        "line",
      );
    }
    if (
      !p.hotel &&
      m >= 3 &&
      m <= 14 &&
      roll("hotel") < Math.max(0.005, (state.trust - 20) / 370)
    ) {
      p.hotel = true;
      const q = Math.round(180 + state.trust * 3 + roll("qty") * 160),
        len = Math.min(6, 18 - m);
      p.events.opportunity = { on: true, start: m, len, size: q };
      return brief(
        "Sales director",
        "A hotel group wants a guaranteed allocation",
        q +
          " Pinot bottles each month for " +
          len +
          " months. Signing gives this account first priority. Missed bottles cost $6 each. The offer stays open for the remaining allocation window.",
        "hotel protect service",
        "sales",
      );
    }
    if (p.shortage && roll("short") < 0.52) {
      const i = p.shortage - 1;
      push("wine" + i, -12, 3);
      return brief(
        "Sales director",
        W.wines[i].short + " buyers are moving elsewhere",
        "After missed shipments, demand for this wine is down an estimated 12% for three months. A neighboring cellar can release finished wine immediately.",
        "buy" + i + " service premium",
        "sales",
      );
    }
    if (p.strained && roll("bank") < 0.48) {
      push("rate", 3, 4);
      return brief(
        "CFO",
        "The bank reprices the revolver",
        "Recent emergency borrowing has prompted a three-point rate increase for four months. Check whether payment timing or losses are driving the gap.",
        "repay collect defer",
        "cash",
      );
    }
    if (p.surplus && roll("surplus") < 0.38) {
      const i = p.surplus - 1;
      push("wine" + i, 9, 2);
      return brief(
        "Sales director",
        "A buyer notices excess " + W.wines[i].short,
        "A buyer is considering your surplus. Demand for this wine may rise 9% for two months. Look at margin and stock before promising a discount.",
        "promote trade protect",
        "sales",
      );
    }
    if (
      m >= 9 &&
      !p.distribution &&
      roll("owners") < (p.profitable ? 0.18 : 0.035)
    ) {
      p.distribution = true;
      return brief(
        "Board chair",
        "The owners request a distribution",
        "The board wants cash back. A dividend reduces cash and equity, leaves earnings unchanged and improves your standing in the next negotiation. Check the handover before agreeing.",
        "distribute partial buffer",
        "cash",
      );
    }
    if (
      p.invoices &&
      !p.defaulted &&
      roll("default") < (kind === "credit" ? 0.16 : 0.035)
    ) {
      p.defaulted = true;
      push("defaultPct", 24);
      return brief(
        "CFO",
        "A restaurant group defaults",
        "We expect to lose 24% of collections due this month. The write-off is included in overhead. Counsel can recover half for a fixed fee.",
        "recovery collect credit",
        "cash",
      );
    }
    if (state.brand >= 50 && roll("pilot") < 0.065 && !p.pilot) {
      p.pilot = true;
      return brief(
        "Winemaker",
        "Test a reserve Cabernet release",
        "We can trial a reserve label using existing Cabernet stock. The pilot builds the brand and promotes this wine for six months. The ledger keeps it in the Cabernet SKU.",
        "pilot buy2 premium",
        "sales",
      );
    }
    if (state.supplier < 40 && roll("supplier") < 0.4) {
      push("inputs", 12, 3);
      return brief(
        "Growers",
        "Suppliers withdraw preferred pricing",
        "Your payment history has weakened supplier standing. New fruit and packaging quotes rise 12% for three months.",
        "advance secure defer",
        "cash",
      );
    }
    const [, title, k, base, len, actions] = card;
    const value = Math.round(base * (0.77 + roll("size") * 0.46)),
      sales = k === "demand" || k.startsWith("channel") || k.startsWith("wine"),
      line = k === "slots";
    push(k, value, len);
    const unit = ["delay", "terms"].includes(k)
      ? " month(s)"
      : k === "slots"
        ? " slots"
        : k === "rate"
          ? " percentage points"
          : k === "expense" || k === "limit"
            ? " USD"
            : "%";
    const range = sales
      ? " The team estimates " +
        signed(value - 8) +
        "% to " +
        signed(value + 8) +
        "% this month before normal demand variation."
      : "";
    return brief(
      sales ? "Sales director" : line ? "Operations" : "CFO",
      title,
      drivers[k] +
        " " +
        signed(value) +
        unit +
        (len === 1 ? " this month." : " for " + len + " months.") +
        range,
      actions,
      sales ? "sales" : line ? "line" : "cash",
    );
  }
  const cache = new Map(),
    prefix = new Map();
  function quote(g, m, i) {
    const cash =
      m === 0
        ? (g.carry?.state.cash ?? 18500000)
        : W.run(plan(g, g.history.slice(0, m)), m).at(-1).b.cash;
    return spotQuote(g, m, i, cash);
  }
  function spotQuote(g, m, i, cash) {
    const abundant = cash >= 20000000 && draw(g.seed, m, "lot" + i) < 0.4;
    return {
      price: Math.round(
        [2340, 1670, 3150][i] *
          (0.92 + 0.16 * draw(g.seed, m, "price" + i)) *
          (abundant ? 0.82 : 1),
      ),
      abundant,
    };
  }
  function plan(g, history = g.history, draft = null) {
    const key = JSON.stringify([
      g.seed,
      g.carry,
      g.record?.length,
      history.map((x) => x.changes),
      draft?.changes,
    ]);
    if (cache.has(key)) return copy(cache.get(key));
    let p = W.plan(false);
    const cards = deck(g),
      years = 2 * (g.record?.length || 0);
    p.years = years;
    p.initial = g.carry?.state;
    p.inherited = g.carry?.policy;
    p.relationships = { ...(g.carry?.relationships || starting) };
    p.market = climate(g)[1] * (1 + years * 0.018);
    p.wave = Array.from({ length: 28 }, () => ({}));
    p.news = [];
    const prefixKey = (j) =>
      JSON.stringify([
        g.seed,
        g.carry,
        years,
        history.slice(0, j).map((d) => d.changes),
      ]);
    let first = history.length;
    while (first && !prefix.has(prefixKey(first))) first--;
    if (first) p = copy(prefix.get(prefixKey(first)));
    const state = p.relationships;
    for (let m = first; m <= history.length && m < 18; m++) {
      const info = announce(g, p, m, cards[m]);
      p.news.push(info);
      const d = history[m] || draft,
        changes = { ...d?.changes },
        act = options[ids[changes.initiative - 1]]?.[1] || {};
      delete changes.initiative;
      p.changes[m] = { ...changes };
      const wave = p.wave[m],
        add = (o, x) => {
          for (const [k, v] of Object.entries(x || {})) o[k] = (o[k] || 0) + v;
        };
      for (const k of ["expense", "slots", "supplierDays", "dividend"])
        if (act[k]) add(wave, { [k]: act[k] });
      if (act.purchase) wave.purchase = act.purchase;
      wave.spot = W.wines.flatMap((_, i) =>
        changes["spot" + i]
          ? [
              {
                i,
                q: changes["spot" + i],
                price: spotQuote(
                  g,
                  m,
                  i,
                  p.lastCash ?? p.initial?.cash ?? 18500000,
                ).price,
              },
            ]
          : [],
      );
      for (const k of ["preventive", "spot0", "spot1", "spot2"])
        delete p.changes[m][k];
      if (changes.gmBias) wave.gmBias = changes.gmBias;
      delete p.changes[m].gmBias;
      if (act.recover && wave.defaultPct) wave.defaultPct /= 2;
      if (changes.preventive) {
        add(wave, { expense: 6000 });
      }
      for (let j = 1; j <= (act.duration || 0); j++)
        add(p.wave[m + j], act.later);
      const rel = Math.round(
        (state.trust - 50) * 0.16 + (state.brand - 50) * 0.18,
      );
      // Replace the prior relationship estimate from this month onward.
      for (let j = m; j < p.wave.length; j++) {
        const z = p.wave[j];
        z.demand = (z.demand || 0) - (z.relationship || 0) + rel;
        z.relationship = rel;
      }
      wave.surprise = 1 + (draw(g.seed, m, "orders") - 0.5) * 0.16;
      wave.harvestSurprise = (draw(g.seed, m, "yield") - 0.5) * 12;
      if (m === history.length) break;
      W.close(p);
      const row = W.run(p, m + 1)[m],
        a = row.a,
        fill = W.ratio(row.sold, row.demand);
      state.trust = clamp(
        state.trust +
          (fill >= 0.98 ? 3 : fill < 0.9 ? -9 : -1) +
          (act.trust || 0),
        0,
        100,
      );
      state.wear = clamp(
        state.wear +
          2 +
          row.inside / 800 -
          (changes.preventive ? 38 : 0) -
          (row.exp.repair
            ? 42
            : changes.initiative === ids.indexOf("repairs") + 1
              ? 0
              : act.care || 0) -
          (a.line && !p.installed && !p.initial?.expanded ? 15 : 0),
        0,
        100,
      );
      if (a.line) p.installed = true;
      state.brand = clamp(
        state.brand +
          (a.discount2 > 46 ? -3 : a.discount2 < 41 ? 1 : 0) +
          (act.brand || 0),
        0,
        100,
      );
      state.supplier = clamp(
        state.supplier + (act.supplier || 0) + (row.b.bridge ? -1 : 1),
        0,
        100,
      );
      p.shortage =
        1 +
        row.products.reduce(
          (j, x, i) => (x.lost > row.products[j].lost ? i : j),
          0,
        );
      if (!row.lost) p.shortage = 0;
      p.surplus =
        1 + row.products.findIndex((x) => x.fg > Math.max(800, 3 * x.demand));
      p.lastCash = row.b.cash;
      p.strained = row.b.bridge > 0;
      p.profitable = row.profit > 0;
      p.invoices = row.ar.some((x) => x.due === m + 1);
      state.board = (state.board || 0) + (act.board || 0);
      if (prefix.size >= 100) prefix.delete(prefix.keys().next().value);
      prefix.set(prefixKey(m + 1), copy(p));
    }
    if (cache.size >= 90) cache.delete(cache.keys().next().value);
    cache.set(key, copy(p));
    return copy(p);
  }
  function carry(g) {
    const p = plan(g);
    p.capture = true;
    const rows = W.run(p, 24),
      s = p.ending;
    for (const key of ["ar", "ap", "contracts"])
      for (const x of s[key]) x.due -= 24;
    for (const l of s.lots) l.ready -= 24;
    s.accepted = null;
    s.repairStart = null;
    const policy = W.policy(p, 24);
    for (const k of W.once) delete policy[k];
    policy.hotel = 0;
    policy.repair = 0;
    const relationships = { ...p.relationships, board: 0 };
    for (const r of rows.slice(18)) {
      relationships.wear = clamp(
        relationships.wear + 2 + r.inside / 800,
        0,
        100,
      );
      relationships.trust = clamp(
        relationships.trust + (r.lost ? -3 : 2),
        0,
        100,
      );
    }
    return { state: s, policy, relationships };
  }
  function next(g) {
    return {
      world: 1,
      root: g.root,
      seed:
        100000 +
        Math.floor(draw(g.root, (g.record?.length || 0) + 1, "renew") * 900000),
      carry: carry(g),
    };
  }
  return {
    quote,
    fresh,
    code,
    parse,
    plan,
    climate,
    describe,
    questions,
    next,
    draw,
    catalog,
    starting,
  };
})();
if (typeof module !== "undefined") module.exports = VintageWorld;
