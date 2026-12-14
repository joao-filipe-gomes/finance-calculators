/* Finance calculators: pure functions, no DOM. Works in the browser (window.Calc) and in Node. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const utc = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const days = (a, b) => Math.round((b - a) / DAY);

  /* ---------- Bond: valuation from a spot curve (annual compounding, ACT/ACT coupon, ACT/365 time) ---------- */
  function shiftMonths(ms, months) {
    const d = new Date(ms);
    const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
    const y = Math.floor(total / 12), m = total - y * 12;
    let day = d.getUTCDate();
    while (new Date(Date.UTC(y, m, day)).getUTCMonth() !== m) day -= 1;
    return Date.UTC(y, m, day);
  }
  function couponDates(b, settle) {
    const step = 12 / b.freq, out = [];
    for (let k = 0; ; k++) {
      const d = shiftMonths(b.maturity, -step * k);
      if (d <= settle) break;
      out.push(d);
    }
    return out.reverse();
  }
  function accrued(b, settle) {
    const step = 12 / b.freq, nxt = couponDates(b, settle)[0], prev = shiftMonths(nxt, -step);
    return (b.face * b.coupon / b.freq) * days(prev, settle) / days(prev, nxt);
  }
  function cashFlows(b, settle) {
    const ds = couponDates(b, settle), t1 = days(settle, ds[0]) / 365;
    return ds.map((d, i) => ({
      date: d,
      t: t1 + i / b.freq,
      cf: b.face * b.coupon / b.freq + (i === ds.length - 1 ? b.face : 0),
    }));
  }
  function curveRate(curve, t) {
    const x = curve.years, y = curve.rates, n = x.length;
    if (t < x[0] || t > x[n - 1]) throw new Error("Maturity " + t.toFixed(3) + "y is outside the curve (" + x[0] + "y to " + x[n - 1] + "y)");
    for (let i = 1; i < n; i++) if (t <= x[i]) return y[i - 1] + (y[i] - y[i - 1]) * (t - x[i - 1]) / (x[i] - x[i - 1]);
    return y[n - 1];
  }
  function valueFromCurve(b, settle, curve, shift) {
    const s = shift || 0;
    const flows = cashFlows(b, settle);
    const dirty = flows.reduce((a, f) => a + f.cf * Math.pow(1 + curveRate(curve, f.t) + s, -f.t), 0);
    const ai = accrued(b, settle);
    return { dirty, accrued: ai, clean: dirty - ai };
  }
  function ytm(b, settle, dirtyPrice) {
    const flows = cashFlows(b, settle);
    const gap = (y) => flows.reduce((a, f) => a + f.cf * Math.pow(1 + y, -f.t), 0) - dirtyPrice;
    let lo = -0.5, hi = 1.0;
    if (gap(lo) * gap(hi) > 0) throw new Error("No yield between -50% and 100% reprices the bond");
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (gap(lo) * gap(mid) <= 0) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  }
  function priceFromYield(b, settle, y) {
    const dirty = cashFlows(b, settle).reduce((a, f) => a + f.cf * Math.pow(1 + y, -f.t), 0);
    const ai = accrued(b, settle);
    return { dirty, accrued: ai, clean: dirty - ai };
  }
  function forward(sa, ta, sb, tb) { return Math.pow(Math.pow(1 + sb, tb) / Math.pow(1 + sa, ta), 1 / (tb - ta)) - 1; }
  function totalReturn(b, settle, curve, purchaseDirty) {
    const flows = cashFlows(b, settle), tn = flows[flows.length - 1].t, sn = curveRate(curve, tn);
    let fv = flows[flows.length - 1].cf;
    for (const f of flows.slice(0, -1)) fv += f.cf * Math.pow(1 + forward(curveRate(curve, f.t), f.t, sn, tn), tn - f.t);
    return Math.pow(fv / purchaseDirty, 1 / tn) - 1;
  }
  function macaulay(b, settle, y) {
    const flows = cashFlows(b, settle);
    const pv = flows.map((f) => f.cf * Math.pow(1 + y, -f.t)), tot = pv.reduce((a, v) => a + v, 0);
    return flows.reduce((a, f, i) => a + f.t * pv[i], 0) / tot;
  }

  /* ---------- Options: annualised return on capital (AROC) ---------- */
  const ann = (x, dte) => x * 365 / dte;
  const aroc = {
    cashSecuredPut: (p) => ann(p.premium / p.strike, p.dte),
    nakedCall: (p) => ann(p.premium / (p.strike * p.margin), p.dte),
    coveredCallStatic: (p) => ann(p.premium / p.avgBuy, p.dte),
    coveredCallIfCalled: (p) => ann((p.premium + p.strike - p.avgBuy) / p.avgBuy, p.dte),
  };
  function capitalBase(kind, p) {
    if (kind === "cashSecuredPut") return p.strike;
    if (kind === "nakedCall") return p.strike * p.margin;
    return p.avgBuy;
  }
  /* Checks against a personal rule set: hurdle rate, multiple of the risk-free rate, IV rank, DTE window. */
  function checks(kind, p, rules) {
    const a = aroc[kind](p);
    const out = [
      { name: "AROC above hurdle (" + (rules.hurdle * 100).toFixed(0) + "%)", ok: a >= rules.hurdle },
      { name: "AROC at least " + rules.multiple + "x the risk-free rate (" + (rules.riskFree * rules.multiple * 100).toFixed(1) + "%)", ok: a >= rules.riskFree * rules.multiple },
    ];
    if (p.ivRank !== undefined && p.ivRank !== null && !Number.isNaN(p.ivRank)) out.push({ name: "IV rank above " + (rules.minIvRank * 100).toFixed(0) + "%", ok: p.ivRank >= rules.minIvRank });
    out.push({ name: "DTE between " + rules.dteMin + " and " + rules.dteMax, ok: p.dte >= rules.dteMin && p.dte <= rules.dteMax });
    return { aroc: a, checks: out };
  }

  root.Calc = { utc, couponDates, accrued, cashFlows, curveRate, valueFromCurve, ytm, totalReturn, macaulay, priceFromYield, aroc, capitalBase, checks };
  if (typeof module !== "undefined") module.exports = root.Calc;
})(typeof window !== "undefined" ? window : globalThis);
