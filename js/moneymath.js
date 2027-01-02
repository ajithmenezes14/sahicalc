/* Savings and investment maths. Pure functions, no dependencies.
   Rates are annual percentages. */
(function (root) {
  'use strict';

  // SIP: fixed monthly amount at the start of each month, monthly compounding at annual/12.
  // This matches the convention used by most Indian mutual fund SIP calculators.
  // stepUpPct raises the monthly amount once a year.
  function sip(monthly, annualPct, years, stepUpPct) {
    var i = annualPct / 1200, n = Math.round(years * 12), bal = 0, invested = 0, amt = monthly;
    var rows = [];
    for (var m = 1; m <= n; m++) {
      if (m > 1 && (m - 1) % 12 === 0 && stepUpPct) amt = amt * (1 + stepUpPct / 100);
      bal = (bal + amt) * (1 + i);
      invested += amt;
      if (m % 12 === 0 || m === n) rows.push({ year: Math.ceil(m / 12), invested: invested, value: bal });
    }
    return { value: bal, invested: invested, gain: bal - invested, years: rows };
  }

  // Closed form for a flat SIP, used to check sip().
  function sipClosed(monthly, annualPct, years) {
    var i = annualPct / 1200, n = Math.round(years * 12);
    if (i === 0) return monthly * n;
    return monthly * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
  }

  // Monthly SIP needed to reach a target.
  function sipForTarget(target, annualPct, years) {
    var one = sipClosed(1, annualPct, years);
    return one > 0 ? target / one : 0;
  }

  // Lump sum compounded once a year.
  function lumpsum(p, annualPct, years) {
    return p * Math.pow(1 + annualPct / 100, years);
  }

  // Compound interest with a chosen number of compounding periods a year.
  function compound(p, annualPct, years, perYear) {
    return p * Math.pow(1 + annualPct / 100 / perYear, perYear * years);
  }

  // Fixed deposit, cumulative, compounded quarterly (the usual bank method for 6 months and longer).
  function fd(p, annualPct, months) {
    return p * Math.pow(1 + annualPct / 400, months / 3);
  }

  // Recurring deposit: each monthly instalment compounds quarterly from the month it is paid.
  function rd(monthly, annualPct, months) {
    var total = 0;
    for (var k = 1; k <= months; k++) {
      var monthsHeld = months - k + 1;
      total += monthly * Math.pow(1 + annualPct / 400, monthsHeld / 3);
    }
    return { value: total, invested: monthly * months, interest: total - monthly * months };
  }

  // PPF: yearly deposit at the start of each year, interest compounded yearly.
  function ppf(yearly, annualPct, years) {
    var bal = 0, invested = 0, rows = [];
    for (var y = 1; y <= years; y++) {
      bal = (bal + yearly) * (1 + annualPct / 100);
      invested += yearly;
      rows.push({ year: y, invested: invested, value: bal });
    }
    return { value: bal, invested: invested, interest: bal - invested, years: rows };
  }

  function cagr(start, end, years) {
    if (start <= 0 || end <= 0 || years <= 0) return NaN;
    return (Math.pow(end / start, 1 / years) - 1) * 100;
  }

  // GST. mode 'add': amount excludes GST. mode 'remove': amount includes GST.
  function gst(amount, ratePct, mode) {
    // Everything is in whole paise so the parts add up on screen: net + GST = total, and CGST + SGST = GST.
    // When the GST is an odd number of paise, CGST takes the extra paisa (₹0.27 splits as ₹0.14 and ₹0.13).
    var p2 = function (x) { return Math.round(x * 100 + 1e-9) / 100; }, net, tax, gross;
    if (mode === 'remove') { gross = p2(amount); tax = p2(gross - gross / (1 + ratePct / 100)); net = p2(gross - tax); }
    else { net = p2(amount); tax = p2(net * ratePct / 100); gross = p2(net + tax); }
    var cgst = p2(Math.ceil(tax * 100 / 2 - 1e-9) / 100);
    return { net: net, tax: tax, gross: gross, half: tax / 2, cgst: cgst, sgst: p2(tax - cgst) };
  }

  // Inflation: what today's cost becomes, and what today's money will buy.
  function inflation(amount, ratePct, years) {
    var f = Math.pow(1 + ratePct / 100, years);
    return { futureCost: amount * f, realValue: amount / f };
  }

  var api = { sip: sip, sipClosed: sipClosed, sipForTarget: sipForTarget, lumpsum: lumpsum, compound: compound,
    fd: fd, rd: rd, ppf: ppf, cagr: cagr, gst: gst, inflation: inflation };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MoneyMath = api;
})(this);
