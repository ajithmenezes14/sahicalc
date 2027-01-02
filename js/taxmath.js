/* Indian income tax, salary and retirement maths for tax year 2026-27 (FY 2026-27).
   Rules: Income-tax Act 2025, in force from 1 April 2026. Finance Bill 2026 kept the rates.
   Pure functions, no dependencies. Amounts in rupees a year unless a name says monthly. */
(function (root) {
  'use strict';

  var CESS = 0.04;
  var NEW = {
    std: 75000,
    slabs: [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]],
    rebateLimit: 1200000, rebateMax: 60000, marginalRebate: true,
    surcharge: [[5000000, 0.10], [10000000, 0.15], [20000000, 0.25]]
  };
  var OLD_SLABS = {
    below60: [[250000, 0], [500000, 0.05], [1000000, 0.20], [Infinity, 0.30]],
    senior: [[300000, 0], [500000, 0.05], [1000000, 0.20], [Infinity, 0.30]],
    super: [[500000, 0], [1000000, 0.20], [Infinity, 0.30]]
  };
  var OLD = {
    std: 50000, rebateLimit: 500000, rebateMax: 12500, marginalRebate: false,
    surcharge: [[5000000, 0.10], [10000000, 0.15], [20000000, 0.25], [50000000, 0.37]]
  };
  var LIMITS = { c80: 150000, nps1b: 50000, homeInterest: 200000, gratuityCap: 2000000, d80Max: 100000 };
  var METROS = ['Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Bengaluru', 'Hyderabad', 'Pune', 'Ahmedabad'];

  function clamp0(x) { return x > 0 ? x : 0; }

  // Tax on income by slabs. Returns the total and one row per slab that has income in it.
  function slabTax(income, slabs) {
    var prev = 0, tax = 0, rows = [];
    for (var k = 0; k < slabs.length; k++) {
      var top = slabs[k][0], rate = slabs[k][1];
      if (income <= prev) break;
      var part = Math.min(income, top) - prev;
      tax += part * rate;
      rows.push({ from: prev, to: top, rate: rate, amount: part, tax: part * rate });
      prev = top;
    }
    return { tax: tax, rows: rows };
  }

  function rules(regime, age) {
    if (regime === 'new') return { slabs: NEW.slabs, r: NEW };
    var s = age >= 80 ? OLD_SLABS.super : age >= 60 ? OLD_SLABS.senior : OLD_SLABS.below60;
    return { slabs: s, r: OLD };
  }

  // Slab tax after rebate (with the new regime's marginal relief just above 12 lakh).
  function afterRebate(income, regime, age) {
    var R = rules(regime, age), base = slabTax(income, R.slabs).tax, rebate = 0;
    if (income <= R.r.rebateLimit) rebate = Math.min(base, R.r.rebateMax);
    else if (R.r.marginalRebate && base > income - R.r.rebateLimit) rebate = base - (income - R.r.rebateLimit);
    return { base: base, rebate: rebate, tax: base - rebate };
  }

  // Surcharge with marginal relief: crossing a threshold never costs more than the income above it.
  function surcharge(income, taxBefore, regime, age) {
    var R = rules(regime, age).r, bands = R.surcharge, rate = 0, thr = 0;
    for (var k = 0; k < bands.length; k++) if (income > bands[k][0]) { rate = bands[k][1]; thr = bands[k][0]; }
    if (!rate) return 0;
    var sc = taxBefore * rate;
    // Tax plus surcharge at exactly the threshold.
    var atThr = afterRebate(thr, regime, age).tax, prevRate = 0;
    for (var j = 0; j < bands.length; j++) if (thr > bands[j][0]) prevRate = bands[j][1];
    var capTotal = atThr * (1 + prevRate) + (income - thr);
    if (taxBefore + sc > capTotal) sc = Math.max(0, capTotal - taxBefore);
    return sc;
  }

  // Full tax on taxable income (after deductions). regime 'new' or 'old'. age in years.
  function incomeTax(taxable, regime, age) {
    taxable = clamp0(taxable);
    var a = afterRebate(taxable, regime, age || 30);
    var sc = surcharge(taxable, a.tax, regime, age || 30);
    var cess = (a.tax + sc) * CESS;
    var total = a.tax + sc + cess;
    return { taxable: taxable, slab: a.base, rebate: a.rebate, surcharge: sc, cess: cess, total: total,
      rows: slabTax(taxable, rules(regime, age || 30).slabs).rows,
      effective: taxable > 0 ? total / taxable * 100 : 0,
      reliefBand: regime === 'new' && taxable > NEW.rebateLimit && a.rebate > 0 };
  }

  // HRA exemption (old regime). Yearly amounts. metro: one of the 8 cities where 50% applies.
  function hra(basicDA, hraReceived, rentPaid, metro) {
    var a = hraReceived, b = clamp0(rentPaid - 0.10 * basicDA), c = (metro ? 0.5 : 0.4) * basicDA;
    var exempt = Math.max(0, Math.min(a, b, c));
    var least = exempt === a ? 'hra' : exempt === b ? 'rent' : 'salary';
    return { exempt: exempt, taxable: clamp0(hraReceived - exempt), limits: { hra: a, rent: b, salary: c }, least: least };
  }

  // Tax under both regimes from a salary and its deductions (all yearly).
  // d: { gross, other, age, hraExempt, c80, d80, nps1b, homeInterest, employerNps, basicDA, profTax, otherDed, govt }
  function compare(d) {
    var age = d.age || 30, gross = d.gross || 0, other = d.other || 0;
    var salaried = gross > 0;
    var npsCapNew = 0.14 * (d.basicDA || 0), npsCapOld = (d.govt ? 0.14 : 0.10) * (d.basicDA || 0);
    var empNpsNew = Math.min(d.employerNps || 0, npsCapNew), empNpsOld = Math.min(d.employerNps || 0, npsCapOld);
    var stdNew = salaried ? Math.min(NEW.std, gross) : 0, stdOld = salaried ? Math.min(OLD.std, gross) : 0;
    var newTaxable = clamp0(gross + other - stdNew - empNpsNew);
    var oldDed = {
      std: stdOld,
      profTax: Math.min(d.profTax || 0, 2500),
      hra: d.hraExempt || 0,
      c80: Math.min(d.c80 || 0, LIMITS.c80),
      nps1b: Math.min(d.nps1b || 0, LIMITS.nps1b),
      d80: Math.min(d.d80 || 0, LIMITS.d80Max),
      homeInterest: Math.min(d.homeInterest || 0, LIMITS.homeInterest),
      employerNps: empNpsOld,
      other: d.otherDed || 0
    };
    var oldTotalDed = 0;
    for (var k in oldDed) oldTotalDed += oldDed[k];
    var oldTaxable = clamp0(gross + other - oldTotalDed);
    var tNew = incomeTax(newTaxable, 'new', age), tOld = incomeTax(oldTaxable, 'old', age);
    return { newRegime: tNew, oldRegime: tOld, oldDeductions: oldDed, oldTotalDeductions: oldTotalDed,
      newDeductions: stdNew + empNpsNew, better: tNew.total <= tOld.total ? 'new' : 'old',
      saving: Math.abs(tNew.total - tOld.total) };
  }

  // Extra old-regime deductions (beyond those given) at which the old regime starts to win. Infinity if never.
  function breakEven(d) {
    var base = compare(d);
    if (base.better === 'old') return 0;
    var gross = (d.gross || 0) + (d.other || 0), lo = 0, hi = gross;
    function oldWith(x) {
      var e = {}; for (var k in d) e[k] = d[k];
      e.otherDed = (d.otherDed || 0) + x;
      var c = compare(e); return c.oldRegime.total < c.newRegime.total;
    }
    if (!oldWith(hi)) return Infinity;
    for (var i = 0; i < 60; i++) { var mid = (lo + hi) / 2; if (oldWith(mid)) hi = mid; else lo = mid; }
    return Math.ceil(hi);
  }

  // Salary from CTC. o: { ctc, basicPct, hraPct, pfMode ('full'|'capped'|'none'), gratuityInCtc, profTax,
  //   regime, age, rentMonthly, metro, c80Extra, d80, nps1b, employerNps }
  function salary(o) {
    var ctc = o.ctc, basic = ctc * (o.basicPct / 100);
    var pfBase = o.pfMode === 'capped' ? Math.min(basic, 15000 * 12) : basic;
    var employerPf = o.pfMode === 'none' ? 0 : 0.12 * pfBase;
    var gratuity = o.gratuityInCtc ? basic * 15 / 26 / 12 : 0; // 4.81% of basic
    var employerNps = o.employerNps || 0;
    var gross = clamp0(ctc - employerPf - gratuity - employerNps);
    var hraPart = Math.min(basic * (o.hraPct / 100), clamp0(gross - basic));
    var special = clamp0(gross - basic - hraPart);
    var employeePf = employerPf;
    var profTax = o.profTax || 0;
    var h = hra(basic, hraPart, (o.rentMonthly || 0) * 12, !!o.metro);
    var cmp = compare({ gross: gross + employerNps, age: o.age, basicDA: basic, employerNps: employerNps,
      hraExempt: h.exempt, c80: employeePf + (o.c80Extra || 0), d80: o.d80 || 0, nps1b: o.nps1b || 0, homeInterest: o.homeInterest || 0, profTax: profTax });
    var regime = o.regime === 'auto' ? cmp.better : o.regime;
    var tax = regime === 'new' ? cmp.newRegime.total : cmp.oldRegime.total;
    var takeHome = gross - employeePf - profTax - tax;
    var fixedOut = gross - employeePf - profTax;
    return { takeHomeNew: fixedOut - cmp.newRegime.total, takeHomeOld: fixedOut - cmp.oldRegime.total, basic: basic, hra: hraPart, special: special, gross: gross, employerPf: employerPf, employeePf: employeePf,
      gratuity: gratuity, employerNps: employerNps, profTax: profTax, tax: tax, regime: regime, takeHome: takeHome,
      monthly: takeHome / 12, compare: cmp, hraExempt: h.exempt };
  }

  // Gratuity under the Labour Codes. monthly wage inputs; years and months of service.
  // fixedTerm: pro-rata for the exact service. totalPay (optional): whole monthly pay, for the 50% wage rule.
  function gratuity(basicDA, years, months, opts) {
    opts = opts || {};
    var wage = basicDA;
    if (opts.totalPay > 0) wage = Math.max(basicDA, 0.5 * opts.totalPay);
    var served = years + (months || 0) / 12;
    var counted = opts.fixedTerm ? served : years + ((months || 0) > 6 ? 1 : 0);
    var eligible = opts.fixedTerm ? served >= 1 : (served >= 5 || !!opts.deathOrDisability);
    if (opts.deathOrDisability) eligible = true;
    var amount = 15 / 26 * wage * counted;
    var capped = Math.min(amount, LIMITS.gratuityCap);
    // Tax-free part for a non-government employee: the least of the amount, the cap and the formula on basic + DA.
    var taxFree = Math.min(capped, LIMITS.gratuityCap, 15 / 26 * basicDA * counted);
    return { wage: wage, countedYears: counted, amount: capped, uncapped: amount, eligible: eligible,
      taxFree: taxFree, taxable: clamp0(capped - taxFree), addBack: wage > basicDA };
  }

  // EPF corpus. Contributions at the end of each month; interest on the monthly running balance,
  // credited once a year, as EPFO does.
  function epf(o) {
    var bal = o.balance || 0, basic = o.basicDA, i = o.rate / 100 / 12, rows = [], youIn = 0, empIn = 0, interestAll = 0;
    var years = Math.max(0, Math.round(o.retireAge - o.age));
    for (var y = 1; y <= years; y++) {
      var yearInterest = 0;
      for (var m = 0; m < 12; m++) {
        var you = 0.12 * basic;
        var eps = Math.min(0.0833 * basic, 1250);
        var emp = 0.12 * basic - eps;
        bal += you + emp; youIn += you; empIn += emp;
        yearInterest += bal * i;
      }
      bal += yearInterest; interestAll += yearInterest;
      rows.push({ year: y, age: o.age + y, invested: youIn + empIn + (o.balance || 0), value: bal });
      basic *= 1 + (o.hike || 0) / 100;
    }
    return { value: bal, you: youIn, employer: empIn, interest: interestAll, start: o.balance || 0, years: rows };
  }

  // NPS: monthly contribution at the start of each month, monthly compounding, yearly step-up.
  // At exit: lump sum share and annuity share; pension from the annuity at the annuity rate.
  function nps(o) {
    var i = o.rate / 1200, n = Math.max(0, Math.round((o.retireAge - o.age) * 12)), bal = o.balance || 0, amt = o.monthly, inv = o.balance || 0, rows = [];
    for (var m = 1; m <= n; m++) {
      if (m > 1 && (m - 1) % 12 === 0 && o.stepUp) amt *= 1 + o.stepUp / 100;
      bal = (bal + amt) * (1 + i); inv += amt;
      if (m % 12 === 0 || m === n) rows.push({ year: Math.ceil(m / 12), invested: inv, value: bal });
    }
    var maxL = npsMaxLump(bal, o.gov);
    var lumpPct = Math.min(Math.max(o.lumpPct, 0), maxL) / 100;
    var lump = bal * lumpPct, annuity = bal - lump;
    return { value: bal, invested: inv, gain: bal - inv, lump: lump, annuity: annuity, maxLumpPct: maxL,
      pension: annuity * (o.annuityRate / 100) / 12, years: rows };
  }
  // Highest lump-sum share at normal exit (PFRDA, Dec 2025): 80% for non-government subscribers, 60% for government.
  function npsMaxLump(corpus, gov) {
    if (corpus <= 800000) return 100;
    return gov ? 60 : 80;
  }

  // SWP: withdraw a fixed amount at the start of each month; the rest grows monthly.
  function swp(o) {
    var i = Math.pow(1 + o.rate / 100, 1 / 12) - 1, bal = o.corpus, w = o.monthly, taken = 0, rows = [], lastMonth = null;
    var n = Math.round(o.years * 12);
    for (var m = 1; m <= n; m++) {
      if (m > 1 && (m - 1) % 12 === 0 && o.stepUp) w *= 1 + o.stepUp / 100;
      var take = Math.min(w, bal);
      bal -= take; taken += take;
      if (bal <= 0 && lastMonth === null) lastMonth = m;
      bal *= 1 + i;
      if (m % 12 === 0 || m === n) rows.push({ year: Math.ceil(m / 12), withdrawn: taken, value: bal });
      if (bal <= 0) { bal = 0; }
    }
    return { value: bal, withdrawn: taken, lastMonth: lastMonth, years: rows };
  }

  // Home loan tax benefit for one year of a self-occupied home, old regime.
  // interest and principal paid that year; income is taxable income before these two.
  function homeLoanBenefit(o) {
    var intDed = Math.min(o.interest, LIMITS.homeInterest);
    var room80c = clamp0(LIMITS.c80 - (o.other80c || 0));
    var prinDed = Math.min(o.principal, room80c);
    var age = o.age || 30;
    var before = incomeTax(o.income, 'old', age).total;
    var after = incomeTax(o.income - intDed - prinDed, 'old', age).total;
    return { interestDeduction: intDed, principalDeduction: prinDed, taxBefore: before, taxAfter: after, saved: before - after };
  }

  // Interest and principal paid in year `year` (1 = first 12 EMIs) of a loan.
  function loanYear(p, annualPct, months, year) {
    var i = annualPct / 1200, emi = i ? p * i * Math.pow(1 + i, months) / (Math.pow(1 + i, months) - 1) : p / months;
    var bal = p, interest = 0, principal = 0;
    for (var m = 1; m <= Math.min(months, year * 12); m++) {
      var it = bal * i, pr = Math.min(emi - it, bal);
      bal -= pr;
      if (m > (year - 1) * 12) { interest += it; principal += pr; }
    }
    return { emi: emi, interest: interest, principal: principal, balance: bal };
  }

  var api = { incomeTax: incomeTax, slabTax: slabTax, hra: hra, compare: compare, breakEven: breakEven, salary: salary,
    gratuity: gratuity, epf: epf, nps: nps, npsMaxLump: npsMaxLump, swp: swp, homeLoanBenefit: homeLoanBenefit,
    loanYear: loanYear, NEW: NEW, OLD: OLD, LIMITS: LIMITS, METROS: METROS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TaxMath = api;
})(this);
