/* Tax, salary and retirement calculators. Uses TaxMath and UI. */
(function () {
  'use strict';
  var U = window.UI, T = window.TaxMath;
  var num = U.num, inr = U.inr, big = U.big, stat = U.stat, err = U.err, valid = U.valid;
  function out(form) { return document.getElementById(form.getAttribute('data-out')); }
  function n0(id) { return U.opt(id); }
  function chk(id) { var el = document.getElementById(id); return !!(el && el.checked); }
  function pct(x) { return U.fmt(x, 1) + '%'; }
  function rateLabel(r) { return r ? (r * 100).toFixed(0) + '%' : 'Nil'; }

  function slabTable(t) {
    if (!t.rows.length) return '';
    var rows = t.rows.map(function (r) {
      var band = r.to === Infinity ? 'Above ' + big(r.from) : big(r.from) + ' to ' + big(r.to);
      return [band, rateLabel(r.rate), inr(r.tax)];
    });
    if (t.rebate) rows.push([t.reliefBand ? 'Rebate with marginal relief' : 'Rebate', '', '−' + inr(t.rebate)]);
    if (t.surcharge) rows.push(['Surcharge', '', inr(t.surcharge)]);
    rows.push(['Health and education cess', '4%', inr(t.cess)]);
    rows.push(['<b>Total tax</b>', '', '<b>' + inr(t.total) + '</b>']);
    return '<details class="schedule" open><summary>How the tax adds up</summary>' + U.table(['Income band', 'Rate', 'Tax'], rows, 'compact') + '</details>';
  }

  function regimeBox(title, t, ded, best) {
    return '<div class="option' + (best ? ' best' : '') + '"><h3>' + title + (best ? ' <span class="badge">Lower tax</span>' : '') + '</h3>' +
      stat('Tax for the year', inr(t.total), inr(t.total / 12) + ' a month') +
      stat('Deductions used', inr(ded)) +
      stat('Taxable income', inr(t.taxable), 'Effective rate ' + pct(t.effective)) + '</div>';
  }

  function oldDeds(prefix) {
    return { c80: n0(prefix + '80c'), d80: n0(prefix + '80d'), nps1b: n0(prefix + 'Nps'), homeInterest: n0(prefix + 'Home'),
      hraExempt: n0(prefix + 'Hra'), profTax: n0(prefix + 'Pt'), otherDed: n0(prefix + 'Oth') };
  }

  // ---------------------------------------------------------------- income tax
  function tax(form) {
    var o = out(form), g = num('itG'), oth = n0('itO'), age = num('itAge'), reg = U.radio('itreg');
    if (!valid([g, age]) || g + oth <= 0) return err(o, 'Enter your yearly salary or other income.');
    var d = oldDeds('it'); d.gross = g; d.other = oth; d.age = age;
    var c = T.compare(d), t = reg === 'new' ? c.newRegime : c.oldRegime, other = reg === 'new' ? c.oldRegime : c.newRegime;
    var html = U.stats([stat('Income tax for 2026-27', inr(t.total), inr(t.total / 12) + ' a month'),
      stat('Taxable income', big(t.taxable)), stat('Effective tax rate', pct(t.effective))]) + slabTable(t);
    var diff = other.total - t.total;
    if (Math.abs(diff) >= 1) html += U.verdict('The ' + (reg === 'new' ? 'old' : 'new') + ' regime would ' + (diff > 0 ? 'cost ' + inr(diff) + ' more' : 'save you ' + inr(-diff)) +
      ' with these numbers. <a href="old-vs-new-tax-regime-calculator.html">Compare both in detail</a>.');
    if (reg === 'new' && (d.c80 || d.d80 || d.homeInterest || d.hraExempt || d.nps1b)) html += '<p class="small">The new regime ignores 80C, 80D, HRA and home loan interest. Only the standard deduction applies.</p>';
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- old vs new
  function regime(form) {
    var o = out(form), g = num('rgG'), oth = n0('rgO'), age = num('rgAge'), basic = n0('rgB');
    if (!valid([g, age]) || g + oth <= 0) return err(o, 'Enter your yearly salary.');
    if (basic > g) return err(o, 'Basic pay plus DA, ' + inr(basic) + ', can\u2019t be more than your gross salary, ' + inr(g) + '. Check both numbers.');
    if (n0('rgHra') > g) return err(o, 'The HRA exemption can\u2019t be more than your gross salary. Check both numbers.');
    var d = oldDeds('rg'); d.gross = g; d.other = oth; d.age = age; d.basicDA = basic || g * 0.5; d.employerNps = n0('rgEmp');
    var c = T.compare(d), be = T.breakEven(d);
    var html = U.stats([stat(c.better === 'new' ? 'New regime saves you' : 'Old regime saves you', inr(c.saving),
      c.saving < 1 ? 'Both come to the same tax' : inr(c.saving / 12) + ' a month')]);
    html += '<div class="options">' + regimeBox('New regime', c.newRegime, c.newDeductions, c.better === 'new') +
      regimeBox('Old regime', c.oldRegime, c.oldTotalDeductions, c.better === 'old') + '</div>';
    if (c.better === 'new' && isFinite(be)) html += U.verdict('The old regime wins only if you claim about ' + big(be) + ' more in deductions than you entered.');
    else if (c.better === 'new') html += U.verdict('No amount of extra deductions makes the old regime cheaper here.');
    else html += U.verdict('Your deductions of ' + big(c.oldTotalDeductions) + ' make the old regime cheaper. Tell your employer at the start of the year, or pick it when you file.');
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- salary
  function salary(form) {
    var o = out(form), ctc = num('slC'), bp = num('slB'), hp = num('slH'), age = num('slAge');
    if (age < 0) return err(o, 'Enter your age.');
    if (!valid([ctc, bp, hp]) || ctc <= 0) return err(o, 'Enter your yearly CTC.');
    if (bp <= 0 || bp > 100) return err(o, 'Basic pay should be between 1% and 100% of CTC.');
    var rent = n0('slRent'), city = U.val('slCity');
    var s = T.salary({ ctc: ctc, basicPct: bp, hraPct: hp, pfMode: U.radio('slpf') || 'full', gratuityInCtc: chk('slGr'),
      profTax: n0('slPt'), regime: U.radio('slreg') || 'auto', age: isFinite(age) ? age : 30, rentMonthly: rent, metro: city === 'metro',
      c80Extra: n0('sl80c'), d80: n0('sl80d'), nps1b: n0('slNps'), homeInterest: n0('slHome') });
    if (s.basic > s.gross) return err(o, 'Basic pay can\u2019t be this high, because PF and gratuity also come out of your CTC. Keep it at 80% of CTC or less.');
    if (s.takeHome <= 0) return err(o, 'These deductions are larger than the salary. Check the CTC and basic pay.');
    var html = U.stats([stat('In-hand salary a month', inr(s.monthly), inr(s.takeHome) + ' a year'),
      stat('Income tax a month', inr(s.tax / 12), (s.regime === 'new' ? 'New' : 'Old') + ' regime'),
      stat('Your PF a month', inr(s.employeePf / 12))]);
    html += U.split('In hand', s.takeHome, 'Tax, PF and other deductions', ctc - s.takeHome);
    var rows = [['Basic', inr(s.basic / 12), inr(s.basic)], ['HRA', inr(s.hra / 12), inr(s.hra)], ['Special allowance', inr(s.special / 12), inr(s.special)],
      ['<b>Gross salary</b>', '<b>' + inr(s.gross / 12) + '</b>', '<b>' + inr(s.gross) + '</b>'],
      ['Your PF (12%)', '−' + inr(s.employeePf / 12), '−' + inr(s.employeePf)],
      ['Professional tax', '−' + inr(s.profTax / 12), '−' + inr(s.profTax)],
      ['Income tax', '−' + inr(s.tax / 12), '−' + inr(s.tax)],
      ['<b>In hand</b>', '<b>' + inr(s.monthly) + '</b>', '<b>' + inr(s.takeHome) + '</b>']];
    html += '<details class="schedule" open><summary>Salary breakup</summary>' + U.table(['', 'Monthly', 'Yearly'], rows, 'compact') + '</details>';
    var inCtc = [['Employer PF', inr(s.employerPf)]];
    if (s.gratuity) inCtc.push(['Gratuity (4.81% of basic)', inr(s.gratuity)]);
    html += '<p class="small">Part of your CTC never reaches your account each month: employer PF of ' + inr(s.employerPf) +
      (s.gratuity ? ' and gratuity of ' + inr(s.gratuity) : '') + ' a year. They are still yours, paid into PF or on leaving.</p>';
    html += regimeSalary(s);
    o.innerHTML = html;
  }

  // Both regimes from the same salary: monthly in-hand and yearly tax, side by side.
  function regimeSalary(s) {
    var c = s.compare, nb = c.better === 'new', same = c.saving < 1;
    function box(title, t, home, ded, best) {
      return '<div class="option' + (best ? ' best' : '') + '"><h3>' + title + (best ? ' <span class="badge">Lower tax</span>' : '') + '</h3>' +
        stat('In hand a month', inr(home / 12), inr(home) + ' a year') +
        stat('Income tax a year', inr(t.total), inr(t.total / 12) + ' a month') +
        stat('Deductions used', inr(ded)) + '</div>';
    }
    var html = '<h3 class="sub">Old vs new regime on this salary</h3><div class="options">' +
      box('New regime', c.newRegime, s.takeHomeNew, c.newDeductions, !same && nb) +
      box('Old regime', c.oldRegime, s.takeHomeOld, c.oldTotalDeductions, !same && !nb) + '</div>';
    if (same) html += U.verdict('Both regimes leave the same amount in your hand.');
    else html += U.verdict('The ' + (nb ? 'new' : 'old') + ' regime puts ' + inr(c.saving / 12) + ' a month more in your hand, ' + inr(c.saving) + ' over the year.' +
      (nb ? ' Add your rent, 80C, health insurance and home loan interest under “For the old regime” to check whether the old regime can win.' : ''));
    return html;
  }

  // ---------------------------------------------------------------- HRA
  function hra(form) {
    var o = out(form), b = num('hrB'), h = num('hrH'), r = num('hrR'), city = U.val('hrCity');
    if (!valid([b, h, r]) || b <= 0) return err(o, 'Enter your monthly basic pay, HRA and rent.');
    var x = T.hra(b * 12, h * 12, r * 12, city === 'metro');
    var html = U.stats([stat('HRA exempt from tax', inr(x.exempt), inr(x.exempt / 12) + ' a month'),
      stat('Taxable HRA', inr(x.taxable)), stat('Tax saved at 30%', inr(x.exempt * 0.312), 'Including 4% cess')]);
    var L = x.limits, mark = function (k, s) { return x.least === k ? '<b>' + s + '</b>' : s; };
    html += U.table(['The three limits (yearly)', 'Amount'], [
      [mark('hra', 'HRA you receive'), mark('hra', inr(L.hra))],
      [mark('rent', 'Rent paid minus 10% of basic'), mark('rent', inr(L.rent))],
      [mark('salary', (city === 'metro' ? '50%' : '40%') + ' of basic'), mark('salary', inr(L.salary))]]);
    html += U.verdict(x.exempt > 0 ? 'The smallest of the three, in bold, is what you can claim.' :
      'Your rent is not more than 10% of basic, so no HRA is exempt.');
    html += '<p class="small">HRA exemption is for the old regime only. If your rent is over ₹1 lakh a year, your employer needs your landlord\u2019s PAN.</p>';
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- gratuity
  function gratuity(form) {
    var o = out(form), b = num('grB'), y = num('grY'), m = num('grM'), tot = n0('grT');
    if (y % 1 || m % 1) return err(o, 'Enter whole years and whole months of service, such as 7 years and 8 months.');
    if (!isFinite(m)) m = 0;
    if (!valid([b, y]) || b <= 0) return err(o, 'Enter your last monthly basic pay plus DA and your years of service.');
    if (m > 11) return err(o, 'Enter months between 0 and 11.');
    var g = T.gratuity(b, Math.floor(y), Math.floor(m), { totalPay: tot, fixedTerm: chk('grF'), deathOrDisability: chk('grD') });
    var html = U.stats([stat('Gratuity', inr(g.amount), big(g.amount)), stat('Years counted', U.fmt(g.countedYears, 2)),
      stat('Tax-free part', inr(g.taxFree), 'Private sector, up to ₹20 lakh')]);
    if (!g.eligible) html += '<p class="option warn">' + (chk('grF') ? 'Fixed-term employees need at least 1 year of service to get gratuity.' :
      'You need 5 years of service to get gratuity, unless you are a fixed-term employee or leave due to death or disablement.') + ' The amount above is what you would get once eligible.</p>';
    if (g.addBack) html += U.verdict('Your allowances are more than half your pay, so the Labour Codes add the excess back. Gratuity is worked out on ' + inr(g.wage) + ' a month, not ' + inr(b) + '.');
    if (g.uncapped > g.amount) html += '<p class="small">The formula gives ' + inr(g.uncapped) + ', but gratuity is capped at ₹20 lakh.</p>';
    if (g.taxable > 0) html += '<p class="small">' + inr(g.taxable) + ' of it is taxable, because the tax exemption is still worked out on basic plus DA alone.</p>';
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- EPF
  function epf(form) {
    var o = out(form), b = num('epB'), age = num('epAge'), ret = num('epRet'), bal = n0('epBal'), hike = n0('epH'), r = num('epR');
    if (!valid([b, age, ret, r]) || b <= 0) return err(o, 'Enter your monthly basic pay plus DA, age and the interest rate.');
    if (ret <= age) return err(o, 'Retirement age must be more than your age today.');
    var x = T.epf({ basicDA: b, age: Math.round(age), retireAge: Math.round(ret), balance: bal, hike: hike, rate: r });
    var html = U.stats([stat('EPF at ' + Math.round(ret), big(x.value), inr(x.value)), stat('You put in', big(x.you)),
      stat('Employer puts in', big(x.employer), 'After 8.33% goes to pension'), stat('Interest earned', big(x.interest))]);
    html += U.chart({ type: 'area', title: 'How your EPF grows', xTitle: 'Age', x: [Math.round(age)].concat(x.years.map(function (r) { return r.age; })),
      series: [{ name: 'Balance', values: [bal].concat(x.years.map(function (r) { return r.value; })), cls: 's2' },
        { name: 'Contributions', values: [bal].concat(x.years.map(function (r) { return r.invested; })), cls: 's1' }] });
    html += '<details class="schedule"><summary>Year-by-year balance</summary>' + U.table(['Age', 'Put in so far', 'Balance'],
      x.years.map(function (r) { return [r.age, inr(r.invested), inr(r.value)]; })) + '</details>';
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- NPS
  function nps(form) {
    var o = out(form), a = num('npA'), age = num('npAge'), ret = num('npRet'), r = num('npR'), su = n0('npS'), lp = num('npL'), an = num('npAn');
    if (!valid([a, age, ret, r, lp, an]) || a <= 0) return err(o, 'Enter your monthly contribution, age and expected return.');
    if (ret <= age) return err(o, 'Retirement age must be more than your age today.');
    if (lp > 100) return err(o, 'The lump sum can be at most 100% of the corpus.');
    var gov = U.radio('npW') === 'gov';
    var x = T.nps({ monthly: a, age: age, retireAge: ret, rate: r, stepUp: su, lumpPct: lp, annuityRate: an, gov: gov });
    var capped = lp > x.maxLumpPct, html = '';
    // Said first and in red, so nobody reads the results as using the number still in the box.
    if (capped) html += '<p class="error">You entered ' + lp + '%, but at normal exit ' + (gov ? 'a government employee' : 'you') + ' can take at most ' + x.maxLumpPct + '% as a lump sum. These results use ' + x.maxLumpPct + '%.</p>';
    html += U.stats([stat('Corpus at ' + Math.round(ret), big(x.value), inr(x.value)), stat('Lump sum you take', big(x.lump), Math.round(x.lump / x.value * 100) + '% of the corpus'),
      stat('Monthly pension', inr(x.pension), 'From ' + big(x.annuity) + ' in an annuity at ' + an + '%'), stat('You invest', big(x.invested))]);
    if (x.lump > x.value * 0.6 + 1) html += '<p class="small">Only 60% of the corpus, ' + big(x.value * 0.6) + ', is tax free as a lump sum. The other ' + big(x.lump - x.value * 0.6) + ' may be taxed as income.</p>';
    html += U.chart({ type: 'area', title: 'How your NPS grows', xTitle: 'Year', x: [0].concat(x.years.map(function (r) { return r.year; })),
      series: [{ name: 'Value', values: [0].concat(x.years.map(function (r) { return r.value; })), cls: 's2' },
        { name: 'Invested', values: [0].concat(x.years.map(function (r) { return r.invested; })), cls: 's1' }] });
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- SWP
  function swp(form) {
    var o = out(form), c = num('swC'), w = num('swW'), r = num('swR'), y = num('swY'), su = n0('swS');
    if (!valid([c, w, r, y]) || c <= 0 || w <= 0 || y <= 0) return err(o, 'Enter the amount invested, the monthly withdrawal, return and years.');
    if (y > 50) return err(o, 'Enter 50 years or fewer.');
    if (w > c) return err(o, 'The monthly withdrawal, ' + inr(w) + ', is more than the ' + inr(c) + ' invested, so even the first one can\u2019t be paid in full. Enter a smaller withdrawal.');
    var x = T.swp({ corpus: c, monthly: w, rate: r, years: y, stepUp: su });
    var html = U.stats([stat(x.lastMonth ? 'Money runs out in' : 'Left after ' + U.pl(y, 'years'), x.lastMonth ? U.dur(x.lastMonth) : big(x.value), x.lastMonth ? '' : inr(x.value)),
      stat('You withdraw', big(x.withdrawn), 'In total'), stat('Monthly withdrawal', inr(w), x.lastMonth ? 'Until the money runs out; the last one is smaller' : su ? 'In the first year, then ' + su + '% more each year' : '')]);
    html += U.chart({ type: 'area', title: 'What is left each year', xTitle: 'Year', x: [0].concat(x.years.map(function (r) { return r.year; })),
      series: [{ name: 'Balance', values: [c].concat(x.years.map(function (r) { return r.value; })), cls: 's2' },
        { name: 'Withdrawn so far', values: [0].concat(x.years.map(function (r) { return r.withdrawn; })), cls: 's1' }] });
    var safe = c * (Math.pow(1 + r / 100, 1 / 12) - 1) / (1 + (Math.pow(1 + r / 100, 1 / 12) - 1));
    if (r > 0) html += U.verdict('At ' + r + '% a year, about ' + inr(safe) + ' a month is what the money earns, so withdrawals up to that leave the amount you started with untouched.');
    o.innerHTML = html;
  }

  // ---------------------------------------------------------------- home loan tax benefit
  function homeTax(form) {
    var o = out(form), p = num('htP'), r = num('htR'), ty = num('htTY'), yr = num('htYr'), inc = num('htInc'), o80 = n0('ht80');
    if (!valid([p, r, ty, yr, inc]) || p <= 0 || ty <= 0) return err(o, 'Enter the loan, rate, tenure and your taxable income.');
    if (yr < 1 || yr > ty) return err(o, 'Pick a year within the loan tenure.');
    var ly = T.loanYear(p, r, Math.round(ty * 12), Math.round(yr));
    var b = T.homeLoanBenefit({ income: inc, interest: ly.interest, principal: ly.principal, other80c: o80 });
    var html = U.stats([stat('Tax you save in year ' + Math.round(yr), inr(b.saved), inr(b.saved / 12) + ' a month, old regime'),
      stat('Interest paid', inr(ly.interest), 'You can claim ' + inr(b.interestDeduction)), stat('Principal repaid', inr(ly.principal), 'You can claim ' + inr(b.principalDeduction) + ' under 80C')]);
    if (ly.interest > b.interestDeduction) html += '<p class="small">' + inr(ly.interest - b.interestDeduction) + ' of this year\u2019s interest gets no tax benefit, because the limit for a home you live in is ₹2 lakh.</p>';
    if (o80 >= 150000) html += '<p class="small">Your other 80C investments already use the ₹1.5 lakh limit, so principal adds nothing.</p>';
    html += U.verdict('The new regime gives no deduction for a home you live in. Check the <a href="old-vs-new-tax-regime-calculator.html">old vs new regime calculator</a> with ' + inr(b.interestDeduction) + ' as home loan interest.');
    o.innerHTML = html;
  }

  U.register({ tax: tax, regime: regime, salary: salary, hra: hra, gratuity: gratuity, epf: epf, nps: nps, swp: swp, hometax: homeTax });
})();
