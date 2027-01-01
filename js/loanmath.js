/* Loan maths for the calculators. Plain functions, no dependencies.
   Rates are annual percentages (8.5 means 8.5% a year), compounded monthly
   on reducing balance, which is how Indian banks quote home loan EMIs. */
(function (root) {
  'use strict';

  function monthlyRate(annualPct) {
    return annualPct / 1200;
  }

  // EMI for principal p, annual rate, n months.
  function emi(p, annualPct, n) {
    if (p <= 0 || n <= 0) return 0;
    var r = monthlyRate(annualPct);
    if (r === 0) return p / n;
    var f = Math.pow(1 + r, n);
    return p * r * f / (f - 1);
  }

  // Months needed to repay p with a fixed EMI. Infinity if EMI never covers interest.
  function monthsToRepay(p, annualPct, e) {
    if (p <= 0) return 0;
    var r = monthlyRate(annualPct);
    if (r === 0) return p / e;
    if (e <= p * r) return Infinity;
    return -Math.log(1 - r * p / e) / Math.log(1 + r);
  }

  // Largest principal an EMI can repay in n months.
  function principalForEmi(e, annualPct, n) {
    if (e <= 0 || n <= 0) return 0;
    var r = monthlyRate(annualPct);
    if (r === 0) return e * n;
    return e * (1 - Math.pow(1 + r, -n)) / r;
  }

  // Month-by-month simulation. Options:
  //   prepay: function(month) -> extra amount paid at the end of that month
  //   mode: 'tenure' keeps the EMI and shortens the loan,
  //         'emi' keeps the end date and lowers the EMI after each prepayment
  // Returns totals and a yearly summary. The last EMI is trimmed to what is owed.
  function simulate(p, annualPct, n, opts) {
    opts = opts || {};
    var r = monthlyRate(annualPct);
    var e = emi(p, annualPct, n);
    var bal = p, month = 0, totalInterest = 0, totalPrepaid = 0, totalEmi = 0;
    var years = [], yr = null, maxMonths = 1200;
    while (bal > 0.005 && month < maxMonths) {
      month++;
      if (!yr || (month - 1) % 12 === 0) {
        yr = { year: years.length + 1, interest: 0, principal: 0, prepaid: 0, closing: 0 };
        years.push(yr);
      }
      var interest = bal * r;
      var pay = Math.min(e, bal + interest);
      var principal = pay - interest;
      bal -= principal;
      totalInterest += interest;
      totalEmi += pay;
      yr.interest += interest;
      yr.principal += principal;
      var extra = opts.prepay ? opts.prepay(month) : 0;
      if (extra > 0 && bal > 0) {
        extra = Math.min(extra, bal);
        bal -= extra;
        totalPrepaid += extra;
        yr.prepaid += extra;
        if (opts.mode === 'emi') {
          var left = n - month;
          if (left > 0) e = emi(bal, annualPct, left);
        }
      }
      if (bal < 0.005) bal = 0;
      yr.closing = bal;
    }
    return {
      months: month,
      totalInterest: totalInterest,
      totalPrepaid: totalPrepaid,
      totalEmiPaid: totalEmi,
      lastEmi: e,
      years: years,
      repaid: bal === 0
    };
  }

  // Rate change on an existing loan: keep EMI (tenure moves) or keep tenure (EMI moves).
  function rateChange(p, oldPct, monthsLeft, newPct) {
    var oldEmi = emi(p, oldPct, monthsLeft);
    var oldInterest = oldEmi * monthsLeft - p;
    var newEmiSameTenure = emi(p, newPct, monthsLeft);
    var monthsKeepEmi = monthsToRepay(p, newPct, oldEmi);
    var keepEmiInterest = null;
    if (isFinite(monthsKeepEmi)) {
      keepEmiInterest = fixedEmiInterest(p, newPct, oldEmi);
    }
    return {
      oldEmi: oldEmi,
      oldInterest: oldInterest,
      optionEmi: {
        emi: newEmiSameTenure,
        months: monthsLeft,
        interest: newEmiSameTenure * monthsLeft - p
      },
      optionTenure: {
        emi: oldEmi,
        months: monthsKeepEmi,
        interest: keepEmiInterest
      }
    };
  }

  // Interest paid when a fixed EMI runs a loan down, with the last EMI trimmed.
  function fixedEmiInterest(p, annualPct, e) {
    var r = monthlyRate(annualPct), bal = p, interest = 0, guard = 0;
    if (e <= p * r) return Infinity;
    while (bal > 0.005 && guard < 1200) {
      guard++;
      var i = bal * r;
      interest += i;
      bal = bal + i - Math.min(e, bal + i);
    }
    return interest;
  }

  // Months and interest when a fixed EMI runs a loan down (with prepayments).
  function runFixedEmi(p, annualPct, e, prepay) {
    var r = monthlyRate(annualPct), bal = p, interest = 0, month = 0, prepaid = 0;
    if (e <= p * r) return { months: Infinity, interest: Infinity, prepaid: 0 };
    while (bal > 0.005 && month < 1200) {
      month++;
      var i = bal * r;
      interest += i;
      bal = bal + i - Math.min(e, bal + i);
      var x = prepay ? prepay(month) : 0;
      if (x > 0 && bal > 0) { x = Math.min(x, bal); bal -= x; prepaid += x; }
    }
    return { months: month, interest: interest, prepaid: prepaid };
  }

  // Prepayment: compare no prepayment, reduce tenure and reduce EMI.
  // lump is paid now (before next EMI); yearly is paid every 12 months from month 12.
  function prepayment(p, annualPct, monthsLeft, lump, yearly) {
    lump = Math.max(0, lump || 0);
    yearly = Math.max(0, yearly || 0);
    var base = simulate(p, annualPct, monthsLeft, {});
    var start = Math.max(0, p - lump);
    var sched = function (m) { return (yearly > 0 && m % 12 === 0) ? yearly : 0; };
    var oldEmi = emi(p, annualPct, monthsLeft);
    var tenure = runFixedEmi(start, annualPct, oldEmi, sched);
    var lowerEmi = simulate(start, annualPct, monthsLeft, { prepay: sched, mode: 'emi' });
    var firstNewEmi = emi(start, annualPct, monthsLeft);
    return {
      emi: oldEmi,
      base: { months: base.months, interest: base.totalInterest },
      reduceTenure: {
        emi: oldEmi,
        months: tenure.months,
        interest: tenure.interest,
        saved: base.totalInterest - tenure.interest,
        prepaid: lump + tenure.prepaid
      },
      reduceEmi: {
        emi: firstNewEmi,
        finalEmi: lowerEmi.lastEmi,
        months: lowerEmi.months,
        interest: lowerEmi.totalInterest,
        saved: base.totalInterest - lowerEmi.totalInterest,
        prepaid: lump + lowerEmi.totalPrepaid
      }
    };
  }

  // Balance transfer: same remaining tenure at a new rate, minus fees.
  function balanceTransfer(p, oldPct, newPct, monthsLeft, fees) {
    var oldEmi = emi(p, oldPct, monthsLeft);
    var newEmi = emi(p, newPct, monthsLeft);
    var oldInterest = oldEmi * monthsLeft - p;
    var newInterest = newEmi * monthsLeft - p;
    var gross = oldInterest - newInterest;
    var monthlySaving = oldEmi - newEmi;
    var breakEven = monthlySaving > 0 ? Math.ceil(fees / monthlySaving) : Infinity;
    return {
      oldEmi: oldEmi,
      newEmi: newEmi,
      oldInterest: oldInterest,
      newInterest: newInterest,
      grossSaving: gross,
      netSaving: gross - fees,
      monthlySaving: monthlySaving,
      breakEvenMonth: breakEven
    };
  }

  var api = {
    emi: emi,
    monthsToRepay: monthsToRepay,
    principalForEmi: principalForEmi,
    simulate: simulate,
    rateChange: rateChange,
    fixedEmiInterest: fixedEmiInterest,
    runFixedEmi: runFixedEmi,
    prepayment: prepayment,
    balanceTransfer: balanceTransfer
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LoanMath = api;
})(this);
