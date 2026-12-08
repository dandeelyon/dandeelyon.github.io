// Each result is one career branch. Never sum independent saves or replay attempts.
const CellarRanks = (() => {
  function name(value) {
    const s = String(value ?? "")
      .normalize("NFKC")
      .trim()
      .replace(/\s+/gu, " ");
    if (
      s.length > 24 ||
      !/^\p{L}[\p{L}\p{M}]*(?:[’'-]\p{L}[\p{L}\p{M}]*)*$/u.test(s)
    )
      throw Error("Enter just your first name, up to 24 characters.");
    return s;
  }
  function result(alias, history, latest) {
    const terms = latest ? [...history, latest] : history;
    if (!terms.length || terms.length > 5)
      throw Error("Finish a contract to qualify.");
    const points = terms.reduce((s, t) => s + Math.round(t.mark * 10), 0);
    return {
      name: name(alias),
      ...(terms.every((t) => Number.isInteger(t.reference))
        ? {
            lift: Math.round(
              (10 *
                terms.reduce(
                  (s, t) => s + Math.round(t.mark * 10) - t.reference,
                  0,
                )) /
                terms.length,
            ),
          }
        : {}),
      completed: terms.length,
      met: terms.filter((t) => t.met).length,
      average: Math.round((points * 10) / terms.length),
      paid: terms.reduce((s, t) => s + t.paid, 0),
    };
  }
  return { name, result };
})();
if (typeof module !== "undefined") module.exports = CellarRanks;
