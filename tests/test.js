const assert = require("assert");
const C = require("../docs/calc.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// Reference values come from the Python fixed-income-toolkit (same fictional bond and curve).
const curve = { years: [0.25, 0.5, 1, 2, 3, 5, 7], rates: [0.029, 0.03, 0.031, 0.032, 0.0335, 0.035, 0.036] };
const settle = C.utc("2024-03-05"), mat = C.utc("2030-01-20");

let b = { coupon: 0.03, maturity: mat, face: 100, freq: 1 };
let v = C.valueFromCurve(b, settle, curve);
near(v.dirty, 97.57899712789332, 1e-9, "annual dirty");
near(v.accrued, 0.36885245901639346, 1e-9, "annual accrued");
near(v.clean, 97.21014466887692, 1e-9, "annual clean");
near(C.ytm(b, settle, 100.2 + v.accrued), 0.029602154509030802, 1e-10, "annual ytm");
near(C.totalReturn(b, settle, curve, 100.2 + v.accrued), 0.030138240746346634, 1e-10, "annual trr");

b = { coupon: 0.03, maturity: mat, face: 100, freq: 2 };
v = C.valueFromCurve(b, settle, curve);
near(v.dirty, 97.73623139931235, 1e-9, "semi dirty");
near(v.accrued, 0.3708791208791209, 1e-9, "semi accrued");
near(C.ytm(b, settle, 100.2 + v.accrued), 0.02984798645861502, 1e-10, "semi ytm");
near(C.totalReturn(b, settle, curve, 100.2 + v.accrued), 0.030411295920806047, 1e-10, "semi trr");

// price falls when rates rise, and a zero shift changes nothing
const up = C.valueFromCurve(b, settle, curve, 0.01).dirty;
assert.ok(up < v.dirty);
near(C.valueFromCurve(b, settle, curve, 0).dirty, v.dirty, 1e-12, "zero shift");
// a par bond: yield equals coupon on a coupon date
const par = { coupon: 0.04, maturity: C.utc("2030-01-20"), face: 100, freq: 1 };
near(C.ytm(par, C.utc("2025-01-20"), 100), 0.04, 1e-9, "par bond ytm");
assert.throws(() => C.valueFromCurve(par, C.utc("2024-03-05"), { years: [2, 7], rates: [0.03, 0.04] }), /outside the curve/);

// price from yield is the inverse of ytm
{
  const bb = { coupon: 0.03, maturity: mat, face: 100, freq: 1 };
  const pv = C.priceFromYield(bb, settle, 0.029602154509030802);
  near(pv.dirty, 100.2 + 0.36885245901639346, 1e-8, "price from yield");
  near(C.priceFromYield(bb, settle, 0.03).clean < 100 ? 1 : 0, 1, 0, "discount when yield above coupon");
}
// AROC: same formulas as the personal spreadsheet (checked privately with the sheet's own numbers)
near(C.aroc.cashSecuredPut({ premium: 2, strike: 50, dte: 30 }), (2 / 50) * (365 / 30), 1e-12, "csp");
near(C.aroc.cashSecuredPut({ premium: 1.5, strike: 100, dte: 45 }), 0.12166666666666667, 1e-12, "csp 2");
near(C.aroc.nakedCall({ premium: 3, strike: 120, margin: 0.2, dte: 31 }), (3 / 24) * (365 / 31), 1e-12, "naked call");
near(C.aroc.coveredCallStatic({ premium: 0.3, avgBuy: 10, dte: 35 }), (0.3 / 10) * (365 / 35), 1e-12, "cc static");
near(C.aroc.coveredCallIfCalled({ premium: 0.3, strike: 12, avgBuy: 10, dte: 35 }), ((0.3 + 12 - 10) / 10) * (365 / 35), 1e-12, "cc called");
// a higher premium or a shorter DTE always raises the AROC
assert.ok(C.aroc.cashSecuredPut({ premium: 3, strike: 50, dte: 30 }) > C.aroc.cashSecuredPut({ premium: 2, strike: 50, dte: 30 }));
assert.ok(C.aroc.cashSecuredPut({ premium: 2, strike: 50, dte: 20 }) > C.aroc.cashSecuredPut({ premium: 2, strike: 50, dte: 30 }));

const rules = { hurdle: 0.15, riskFree: 0.045, multiple: 3, minIvRank: 0.3, dteMin: 30, dteMax: 45 };
let r = C.checks("cashSecuredPut", { premium: 2, strike: 50, dte: 30, ivRank: 0.5 }, rules);
assert.ok(r.checks.every((c) => c.ok), "all checks should pass");
r = C.checks("cashSecuredPut", { premium: 0.5, strike: 50, dte: 60, ivRank: 0.1 }, rules);
assert.ok(r.checks.every((c) => !c.ok), "all checks should fail");
console.log("all tests passed");
