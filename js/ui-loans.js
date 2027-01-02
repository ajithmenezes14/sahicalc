/* Home loan calculators. Uses LoanMath and UI. */
(function () {
  'use strict';
  var M = window.LoanMath;

  var U = window.UI, num = U.num, months = U.months, inr = U.inr, big = U.big, dur = U.dur, stat = U.stat, err = U.err, valid = U.valid;
  function emis(n) { return Math.ceil(n - 1e-9); }

  // Year-end balances for a fixed EMI, with optional prepayments. Null if the EMI never clears the loan.
  function fixedPath(p, pct, e, prepay) {
    var r = pct / 1200, bal = p, out = [p], m = 0;
    if (e <= p * r) return null;
    while (bal > 0.005 && m < 1200) {
      m++;
      var i = bal * r;
      bal = bal + i - Math.min(e, bal + i);
      var x = prepay ? prepay(m) : 0;
      if (x > 0 && bal > 0) bal -= Math.min(x, bal);
      if (bal < 0.005) bal = 0;
      if (m % 12 === 0) out.push(bal);
    }
    if (m % 12) out.push(0);
    return out;
  }
  function simPath(p, x) { return [p].concat(x.years.map(function (y) { return y.closing; })); }
  // Line chart of loan balances; pads every series to the same number of years.
  function balanceChart(title, series) {
    var len = Math.max.apply(null, series.map(function (s) { return s.values.length; }));
    series.forEach(function (s) { while (s.values.length < len) s.values.push(0); });
    return U.chart({ type: 'line', title: title, xTitle: 'Year', x: U.years(len - 1), series: series });
  }

  // ---------------------------------------------------------- rate change
  function rate() {
    var out = document.getElementById('rcOut');
    var p = num('rcP'), o = num('rcOld'), nw = num('rcNew');
    var know = U.showWhen('rcknow');
    if (!valid([p, o, nw]) || p <= 0) return err(out, 'Enter the loan outstanding and both rates.');
    var n;
    if (know === 'emi') {
      var e0 = num('rcE');
      if (!valid([e0]) || e0 <= 0) return err(out, 'Enter your current EMI.');
      n = M.monthsToRepay(p, o, e0);
      if (!isFinite(n)) return err(out, 'That EMI does not cover the monthly interest at your current rate. Check the numbers on your loan statement.');
      n = Math.round(n);
      if (n < 1) return err(out, 'That EMI would clear the loan in under a month. Check the numbers.');
    } else {
      n = months('rcT');
      if (n < 1) return err(out, 'Enter the tenure left.');
    }
    if (nw === o) return err(out, 'The new rate is the same as the current rate, so nothing changes. Enter the rate your bank has announced.');
    var r = M.rateChange(p, o, n, nw);
    var up = nw > o;
    var emiDiff = r.optionEmi.emi - r.oldEmi;
    var html = '<div class="stats">' + stat('Current EMI', inr(r.oldEmi), n + ' EMIs left at ' + o + '%') + '</div>';
    html += '<div class="options">';
    html += '<div class="option"><h3>' + (up ? 'Pay a higher EMI' : 'Pay a lower EMI') + '</h3>' +
      stat('New EMI', inr(r.optionEmi.emi), (emiDiff >= 0 ? '+' : '−') + inr(Math.abs(emiDiff)).slice(0) + ' a month') +
      stat('Loan ends in', dur(n), 'same as now') +
      stat('Interest from here', big(r.optionEmi.interest)) + '</div>';
    if (isFinite(r.optionTenure.months)) {
      var extra = emis(r.optionTenure.months) - n;
      html += '<div class="option"><h3>Keep your EMI</h3>' +
        stat('EMI', inr(r.oldEmi), 'unchanged') +
        stat('Loan ends in', dur(r.optionTenure.months),
          extra === 0 ? 'same as now' : (extra > 0 ? extra + ' more EMIs' : Math.abs(extra) + ' fewer EMIs')) +
        stat('Interest from here', big(r.optionTenure.interest)) + '</div>';
    } else {
      html += '<div class="option warn"><h3>Keep your EMI</h3><p>Not possible. At ' + nw +
        '% your current EMI no longer covers the monthly interest, so the loan would never be repaid. RBI rules bar this, so your bank must raise the EMI.</p></div>';
    }
    html += '</div>';
    if (isFinite(r.optionTenure.months)) {
      var gap = r.optionTenure.interest - r.optionEmi.interest;
      if (Math.abs(gap) >= 1) {
        html += '<p class="verdict">' + (gap > 0
          ? 'Keeping your EMI costs ' + big(gap) + ' more in interest than paying the new EMI.'
          : 'Keeping your EMI saves ' + big(-gap) + ' more interest than taking the lower EMI.') + '</p>';
      }
    }
    var ser = [{ name: up ? 'Higher EMI' : 'Lower EMI', values: simPath(p, M.simulate(p, nw, n, {})), cls: 's1' }];
    var keep = fixedPath(p, nw, r.oldEmi);
    if (keep) ser.unshift({ name: 'Keep your EMI', values: keep, cls: 's2' });
    html += balanceChart('Loan left at the end of each year', ser);
    out.innerHTML = html;
  }

  // ---------------------------------------------------------- prepayment
  function prepay() {
    var out = document.getElementById('ppOut');
    var p = num('ppP'), r = num('ppR'), l = num('ppL'), y = num('ppY'), n = months('ppT');
    if (!isFinite(l)) l = 0;
    if (!isFinite(y)) y = 0;
    if (!valid([p, r, l, y]) || p <= 0 || n < 1) return err(out, 'Enter the loan outstanding, rate and tenure left.');
    if (l >= p) return err(out, 'That lump sum clears the whole loan. Enter a smaller amount to compare options.');
    if (l === 0 && y === 0) return err(out, 'Enter a lump sum, a yearly prepayment, or both.');
    var x = M.prepayment(p, r, n, l, y);
    var rows = [
      ['No prepayment', inr(x.emi), dur(x.base.months), big(x.base.interest), '–'],
      ['Reduce tenure', inr(x.reduceTenure.emi), dur(x.reduceTenure.months), big(x.reduceTenure.interest), big(x.reduceTenure.saved)],
      ['Reduce EMI', inr(x.reduceEmi.emi) + (y > 0 ? '<small>falls after each yearly payment, to ' + inr(x.reduceEmi.finalEmi) + ' by the last year</small>' : ''),
        dur(x.reduceEmi.months), big(x.reduceEmi.interest), big(x.reduceEmi.saved)]
    ];
    var html = U.stats([
      U.stat('Interest you save', big(x.reduceTenure.saved), 'if you keep your EMI and cut the tenure'),
      U.stat('Loan ends', dur(x.base.months - x.reduceTenure.months) + ' early', 'in ' + dur(x.reduceTenure.months) + ' instead of ' + dur(x.base.months))]);
    html += '<div class="table-wrap"><table class="result-table"><thead><tr><th></th><th>EMI</th><th>Loan ends in</th><th>Interest</th><th>Interest saved</th></tr></thead><tbody>';
    rows.forEach(function (rw) {
      html += '<tr><th scope="row">' + rw[0] + '</th><td>' + rw.slice(1).join('</td><td>') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    var diff = x.reduceTenure.saved - x.reduceEmi.saved;
    html += '<p class="verdict">Reducing tenure saves ' + big(diff) + ' more than reducing EMI and ends the loan ' +
      dur(x.base.months - x.reduceTenure.months) + ' early. Total prepaid: ' + big(x.reduceTenure.prepaid) + '.</p>';
    var sched = function (m) { return (y > 0 && m % 12 === 0) ? y : 0; };
    var start = p - l;
    html += balanceChart('Loan left at the end of each year', [
      { name: 'No prepayment', values: simPath(p, M.simulate(p, r, n, {})), cls: 's1' },
      { name: 'Reduce tenure', values: fixedPath(start, r, x.emi, sched) || [], cls: 's2' },
      { name: 'Reduce EMI', values: simPath(start, M.simulate(start, r, n, { prepay: sched, mode: 'emi' })), cls: 's3' }]);
    out.innerHTML = html;
  }

  // ---------------------------------------------------------- balance transfer
  function transfer() {
    var out = document.getElementById('btOut');
    var p = num('btP'), o = num('btOld'), nw = num('btNew'), f1 = num('btFee'), f2 = num('btOther'), n = months('btT');
    if (!isFinite(f1)) f1 = 0;
    if (!isFinite(f2)) f2 = 0;
    if (!valid([p, o, nw, f1, f2]) || p <= 0 || n < 1) return err(out, 'Enter the loan outstanding, both rates and tenure left.');
    var fees = f1 + f2;
    var b = M.balanceTransfer(p, o, nw, n, fees);
    var html = '<div class="stats">' +
      stat('EMI now', inr(b.oldEmi)) +
      stat('EMI after switching', inr(b.newEmi), (b.monthlySaving >= 0 ? inr(b.monthlySaving) + ' less a month' : inr(-b.monthlySaving) + ' more a month')) +
      stat('Interest saved', big(b.grossSaving), 'before costs') +
      stat('Net saving', big(b.netSaving), 'after ' + inr(fees) + ' of costs') +
      '</div>';
    var v;
    if (nw >= o) v = 'The new rate is not lower than your current rate, so switching would cost you more.';
    else if (b.netSaving <= 0) v = 'The switch does not pay. The costs are larger than the interest you would save.';
    else if (b.breakEvenMonth > n) v = 'The switch does not pay within the tenure left.';
    else v = 'The lower EMIs earn back the costs by month ' + b.breakEvenMonth + ' (' + dur(b.breakEvenMonth) + '). Worth it if you will keep the loan longer than that.';
    html += '<p class="verdict">' + v + '</p>';
    if (nw < o) {
      var yrs = U.years(Math.ceil(n / 12));
      html += U.chart({ type: 'line', title: 'Running saving after costs', xTitle: 'Year', x: yrs,
        series: [{ name: 'Saving so far', values: yrs.map(function (t) { return Math.min(t * 12, n) * b.monthlySaving - fees; }), cls: 's2' }] });
    }
    out.innerHTML = html;
  }

  // ---------------------------------------------------------- EMI
  function emi() {
    var out = document.getElementById('emOut');
    var p = num('emP'), r = num('emR'), n = months('emT');
    if (!valid([p, r]) || p <= 0 || n < 1) return err(out, 'Enter the loan amount, rate and tenure.');
    if (p < 1000) return err(out, 'Enter a loan amount of ₹1,000 or more.');
    var e = M.emi(p, r, n);
    var s = M.simulate(p, r, n, {});
    var html = '<div class="stats">' +
      stat('Monthly EMI', inr(e)) +
      stat('Total interest', big(s.totalInterest)) +
      stat('Total paid', big(s.totalEmiPaid)) + '</div>';
    var pi = s.totalEmiPaid > 0 ? s.totalInterest / s.totalEmiPaid * 100 : 0;
    html += '<div class="split" role="img" aria-label="Principal ' + (100 - pi).toFixed(0) + '%, interest ' + pi.toFixed(0) + '%">' +
      '<span class="split-p" style="width:' + (100 - pi).toFixed(2) + '%"></span><span class="split-i" style="width:' + pi.toFixed(2) + '%"></span></div>' +
      '<p class="split-key"><span class="key-p"></span>Principal ' + (100 - pi).toFixed(0) + '% <span class="key-i"></span>Interest ' + pi.toFixed(0) + '%</p>';
    html += U.chart({ type: 'bars', title: 'What each year\u2019s EMIs pay', xTitle: 'Year', x: s.years.map(function (y) { return y.year; }),
      series: [{ name: 'Principal', values: s.years.map(function (y) { return y.principal; }), cls: 's1' },
        { name: 'Interest', values: s.years.map(function (y) { return y.interest; }), cls: 's2' }] });
    html += '<details class="schedule"><summary>Year-by-year schedule</summary><div class="table-wrap"><table class="result-table"><thead><tr><th>Year</th><th>Interest</th><th>Principal</th><th>Balance at year end</th></tr></thead><tbody>';
    s.years.forEach(function (y) {
      html += '<tr><td>' + y.year + '</td><td>' + inr(y.interest) + '</td><td>' + inr(y.principal) + '</td><td>' + inr(y.closing) + '</td></tr>';
    });
    html += '</tbody></table></div></details>';
    out.innerHTML = html;
  }

  // ---------------------------------------------------------- affordability
  function afford() {
    var out = document.getElementById('afOut');
    var e = num('afE'), r = num('afR'), n = months('afT');
    if (!valid([e, r]) || e <= 0 || n < 1) return err(out, 'Enter the EMI, rate and tenure.');
    var p = M.principalForEmi(e, r, n);
    var html = '<div class="stats">' +
      stat('Largest loan', big(p), inr(p)) +
      stat('Total interest', big(e * n - p)) +
      stat('If the rate is 1% higher', big(M.principalForEmi(e, r + 1, n)), 'same EMI and tenure') + '</div>';
    out.innerHTML = html;
  }

  U.register({ rate: rate, prepay: prepay, transfer: transfer, emi: emi, afford: afford });
})();
