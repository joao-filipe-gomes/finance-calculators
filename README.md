<img src="assets/banner.png" alt="Finance Calculators" width="100%">

Two small calculators that run in the browser, with nothing to install: **bond valuation** from a spot curve, and **annualised return on capital (AROC)** for selling options.

**Try it:** https://joao-filipe-gomes.github.io/finance-calculators/

> **What this shows:** The same maths as the Python and Excel work, turned into something you can play with. The logic lives in one plain JavaScript file with no dependencies, and it is tested against reference values.

![Bond valuation](assets/bond.png)

All data is **fictional**. Nothing is sent anywhere; the page does all the calculations locally.

## Bond valuation

**Simple mode:** enter a coupon and dates, then drag the yield slider (or type a price to get its yield). You see the price, whether it is at a discount or a premium, and how much it moves if yields change by one point.

**Advanced mode:** enter a spot curve and optionally a market price. Drag the slider to shift the whole curve and watch the price move.

| Output | Method |
|---|---|
| Dirty and clean price | Each cash flow discounted at the spot rate of its maturity (linear interpolation, annual compounding) |
| Accrued interest | Coupon x days since the last coupon / days in the period (ACT/ACT) |
| Yield implied by the model | The single rate that gives the model price |
| Macaulay duration | Weighted average time of the cash flows at that yield |
| Yield to maturity | The single rate that gives the market price |
| Total realised return | Coupons reinvested at the forward rates implied by the curve |

It follows the logic of my [fixed-income-toolkit](https://github.com/joao-filipe-gomes/fixed-income-toolkit).

## Option AROC

![Option AROC](assets/aroc.png)

AROC is the premium earned per unit of capital tied up, annualised. Four variants:

| Strategy | Formula |
|---|---|
| Sell put, cash secured | (premium / strike) x (365 / DTE) |
| Sell call, naked | (premium / (strike x margin)) x (365 / DTE) |
| Sell call, covered (static) | (premium / average buy price) x (365 / DTE) |
| Sell call, covered (if called) | ((premium + strike - average buy price) / average buy price) x (365 / DTE) |

All values are per share. You can then set your own rules (minimum AROC, a multiple of the risk-free rate, minimum IV rank, a DTE window) and the page ticks which ones the trade meets. The defaults are only examples; change them to fit your own approach.

## How it was checked

```
node tests/test.js
```

- Bond: price, accrued interest, yield and total return match the Python toolkit to 9 to 10 decimals, for annual and semiannual coupons. A par bond yields its coupon, and a higher curve gives a lower price.
- AROC: the four formulas were compared with a personal spreadsheet that I use for these trades, and give the same results to 12 decimals. Only generic values are in this repository.
- The page was also opened in a headless browser to check that both tabs render without errors.

## Limits

- Educational tool, not investment advice.
- Bond: no holiday calendar, no business-day adjustment, annual compounding only, and the curve is entered by hand. The curve must cover the bond's cash flow times (no extrapolation).
- AROC: it ignores commissions, assignment risk, early exercise, dividends and the margin rules of any particular broker. For naked calls, the margin percentage is an input you must set yourself.

## Files

| File | Content |
|---|---|
| `docs/index.html` | The page (styles and interface) |
| `docs/calc.js` | The calculations, with no DOM code |
| `tests/test.js` | Tests, run with Node |
