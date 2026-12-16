const methods = {
  "09": "I expanded ethanol, tannin and fructose into polynomial designs with 4, 10 and 20 columns including the intercept. The thesis compared least-squares fits with radial-kernel SVR across 72 observations per assessor. The appendix uses different scoring expressions. A reproducible comparison would hold out formulations, tune within each training split and compare errors in sensory units.",
  22: "The proof of concept used a 100 km search around starting accounts. DBSCAN used five samples and a 65 km neighborhood converted to radians for haversine distance. Connected neighborhoods can span more than a day’s travel. The later winery StoryMap used different data and supported staffing decisions.",
  45: "The MBA business case separated subscriptions, implementation and device revenue. Its five-year statement and downside analysis used different expense baselines. The companion cash model isolates margin and investment exposure with synthetic winery figures.",
  46: "The synchronization service matches batches by code. The order allocation uses positive quantities and catalog weights, with a quantity fallback when eligible catalog value is zero. The entire positive total can be assigned to selected lines, including amounts associated with excluded items. The historical AWS instance was retired.",
  40: "Python collected temperature and relative humidity from wireless monitors. A remote dashboard showed the history, while text alerts prompted inspection. A single excursion can fall between manual readings. Sensor position, calibration and transmission gaps matter when interpreting the record.",
  25: "A winemaker raised a harvest concern. I sourced components and co-developed the prototype with retired machinist Paul Critchet. I helped document the project and reported trials at six commercial wineries. Rémy Charest covered it in SevenFifty Daily in March 2022. Trial participation documents field exposure. Comparative performance and sales were not established.",
  31: "I linked production, commercial and financial review across brands. Remote laboratory review supported on-site work orders. The management record separates annual portfolio cost changes from a product-specific comparison over a different period. The figures cannot be summed.",
  24: "I joined Pigeonhole responses in Python. In R, I compared complete cases, nearest-neighbor estimates and DINEOF across 1,108 missing ratings. Similar leading principal-component variance shares supported the sensitivity check. The carbon term explained 4.138% of variation, with permutation p = .001. Sensory separation alone cannot establish chemical removal.",
  26: "The published index divides the drop from maximum to minimum turbidity by maximum turbidity. The interactive chart uses rounded values from all 60 rows of Table 1. Repeated juice sources and unequal cultivar representation limit independent group comparisons. I produced the original study figures.",
  49: "I advise Dean Volenberg, interim director of the Grape and Wine Institute, on equipment priorities. I reviewed and modified the existing architectural plans to reflect the winery’s operating needs. I obtain quotes, negotiate with vendors and recommend purchases for university approval. I also recommend safety improvements and equipment upgrades.",
  28: "I collaborated with Bruce Zoecklein at the University of Virginia. The broader network connected academic and industry teams across the United States, France and Australia.",
  50: "The reporting program integrates three instruments and two multi-attribute datasets. MOXBox and sparkling wine pressure are ongoing studies. Their research questions remain separate from reporting platform outcomes.",
};
const extra = {
  "08": [
    [
      "Joint conference abstract",
      "https://www.asev.org/wp-content/uploads/2024/09/2012technicalabstracts_0.pdf#page=60",
    ],
  ],
  12: [
    ["Trained-panel thesis", "https://hdl.handle.net/2376/101297"],
    ["Smoke Sensory", "smoke.html"],
  ],
  "09": [["Thesis code", "https://github.com/dandeelyon/SVM-SVD"]],
  22: [
    [
      "Geospatial analysis code",
      "https://github.com/dandeelyon/N.America-TerrDev",
    ],
  ],
  46: [
    [
      "Batch synchronization",
      "https://github.com/dandeelyon/OenoBI/blob/21a760fe8196092fc1e666aa5cf321de04d97dc2/backend/app/services/sync/vintrace_sync.py",
    ],
    [
      "Dashboard calculations",
      "https://github.com/dandeelyon/OenoBI/blob/21a760fe8196092fc1e666aa5cf321de04d97dc2/backend/app/services/dashboard_service.py",
    ],
  ],
};
const related = {
  "09": ["12", "24"],
  22: ["23", "31"],
  45: ["46", "31"],
  46: ["45", "34"],
  40: ["14", "31"],
  25: ["29", "30"],
  31: ["40", "45", "51"],
  24: ["09", "26"],
  26: ["10", "24"],
  49: ["50", "28"],
};
const options = (a) =>
  '<option value="All">All</option>' +
  a.map(([v, s]) => '<option value="' + v + '">' + s + "</option>").join("");
const labs = {
  "09": "workbench",
  22: "campaign",
  23: "campaign",
  24: "smoke",
  45: "decision",
  46: "decision",
};
