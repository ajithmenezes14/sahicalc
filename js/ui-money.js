/* Savings, investing and tax calculators. Uses MoneyMath and UI. */
(function () {
  'use strict';
  var U = window.UI, M = window.MoneyMath;
  var num = U.num, inr = U.inr, big = U.big, stat = U.stat, err = U.err, valid = U.valid;
  function out(form) { return document.getElementById(form.getAttribute('data-out')); }

  function growthTable(rows) {
    return '<details class="schedule"><summary>Year-by-year growth</summary>' +
      U.table(['Year', 'Invested', 'Value'], rows.map(function (r) { return [r.year, inr(r.invested), inr(r.value)]; })) + '</details>';
  }

  // Area chart of what you put in against what it grows to, year by year.
  function growth(rows, inName) {
    return U.chart({ type: 'area', title: 'How it grows', xTitle: 'Year', x: [0].concat(rows.map(function (r) { return r.year; })),
      series: [{ name: 'Value', values: [0].concat(rows.map(function (r) { return r.value; })), cls: 's2' },
        { name: inName, values: [0].concat(rows.map(function (r) { return r.invested; })), cls: 's1' }] });
  }

  function sip(form) {
    var o = out(form), amt = num('sipA'), r = num('sipR'), y = num('sipY'), su = num('sipS');
    if (!isFinite(su)) su = 0;
    if (!valid([amt, r, y, su]) || amt <= 0 || y <= 0) return err(o, 'Enter the monthly amount, expected return and years.');
    if (y > 60) return err(o, 'Enter 60 years or fewer.');
    var x = M.sip(amt, r, y, su);
    o.innerHTML = U.stats([stat('Expected value', big(x.value), inr(x.value)), stat('You invest', big(x.invested)),
      stat('Expected gains', big(x.gain))]) + growth(x.years, 'Invested') + growthTable(x.years);
  }

  function sipGoal(form) {
    var o = out(form), t = num('sgT'), r = num('sgR'), y = num('sgY');
    if (!valid([t, r, y]) || t <= 0 || y <= 0) return err(o, 'Enter your target, years and expected return.');
    var m = M.sipForTarget(t, r, y);
    o.innerHTML = U.stats([stat('Monthly SIP needed', inr(Math.ceil(m))), stat('You invest', big(m * Math.round(y * 12))),
      stat('Gains do the rest', big(t - m * Math.round(y * 12)))]);
  }

  function lumpsum(form) {
    var o = out(form), p = num('lsP'), r = num('lsR'), y = num('lsY');
    if (!valid([p, r, y]) || p <= 0 || y <= 0) return err(o, 'Enter the amount, expected return and years.');
    var v = M.lumpsum(p, r, y);
    o.innerHTML = U.stats([stat('Expected value', big(v), inr(v)), stat('You invest', big(p)), stat('Expected gains', big(v - p))]) +
      U.chart({ type: 'area', title: 'How it grows', xTitle: 'Year', x: U.years(Math.ceil(y)),
        series: [{ name: 'Value', values: U.years(Math.ceil(y)).map(function (t) { return M.lumpsum(p, r, Math.min(t, y)); }), cls: 's2' },
          { name: 'Invested', values: U.years(Math.ceil(y)).map(function () { return p; }), cls: 's1' }] }) +
      U.verdict(U.fmt(v / p, 2) === '1' ? 'At ' + U.fmt(r, 2) + '% your money stays the same, with no growth.' : 'Your money grows ' + U.fmt(v / p, 2) + ' times in ' + U.pl(y, 'years', 1) + '.');
  }

  function fd(form) {
    var o = out(form), p = num('fdP'), r = num('fdR'), n = U.months('fdT');
    if (!valid([p, r]) || p <= 0 || n < 1) return err(o, 'Enter the deposit, rate and tenure.');
    var v, note;
    if (n < 6) { v = p * (1 + r * n / 1200); note = 'Simple interest, as banks usually pay on deposits under 6 months.'; }
    else { v = M.fd(p, r, n); note = 'Interest compounded every quarter.'; }
    o.innerHTML = U.stats([stat('Maturity amount', inr(v)), stat('Interest earned', inr(v - p)),
      stat('Effective yearly return', U.fmt((Math.pow(v / p, 12 / n) - 1) * 100, 2) + '%')]) + '<p class="small">' + note + '</p>';
  }

  function rd(form) {
    var o = out(form), a = num('rdA'), r = num('rdR'), n = U.months('rdT');
    if (!valid([a, r]) || a <= 0 || n < 1) return err(o, 'Enter the monthly deposit, rate and tenure.');
    var x = M.rd(a, r, n);
    o.innerHTML = U.stats([stat('Maturity amount', inr(x.value)), stat('You deposit', inr(x.invested)), stat('Interest earned', inr(x.interest))]);
  }

  function ppf(form) {
    var o = out(form), a = num('ppfA'), r = num('ppfR'), y = num('ppfY');
    if (!valid([a, r, y]) || a <= 0 || y < 1) return err(o, 'Enter the yearly deposit, rate and years.');
    if (a > 150000) return err(o, 'PPF takes at most ₹1,50,000 a year. Enter a smaller amount.');
    if (a < 500) return err(o, 'PPF needs at least ₹500 a year.');
    if (y % 1) return err(o, 'PPF runs in whole years. Enter ' + Math.floor(y) + ' or ' + Math.ceil(y) + '.');
    var x = M.ppf(a, r, y);
    var html = U.stats([stat('Maturity amount', big(x.value), inr(x.value)), stat('You deposit', big(x.invested)), stat('Interest earned', big(x.interest))]) +
      growth(x.years, 'Deposits') + growthTable(x.years);
    if (y < 15) html += '<p class="small">A PPF account matures after 15 years. Leaving early is allowed only in limited cases.</p>';
    o.innerHTML = html;
  }

  function compound(form) {
    var o = out(form), p = num('ciP'), r = num('ciR'), y = num('ciY'), f = num('ciF');
    if (!valid([p, r, y, f]) || p <= 0 || y <= 0 || f <= 0) return err(o, 'Enter the amount, rate and years.');
    var v = M.compound(p, r, y, f), simple = p * (1 + r * y / 100);
    o.innerHTML = U.stats([stat('Final amount', inr(v)), stat('Interest earned', inr(v - p)), stat('With simple interest', inr(simple), 'for comparison')]) +
      U.chart({ type: 'line', title: 'Compound against simple interest', xTitle: 'Year', x: U.years(Math.ceil(y)),
        series: [{ name: 'Compound', values: U.years(Math.ceil(y)).map(function (t) { return M.compound(p, r, Math.min(t, y), f); }), cls: 's2' },
          { name: 'Simple', values: U.years(Math.ceil(y)).map(function (t) { return p * (1 + r * Math.min(t, y) / 100); }), cls: 's1' }] }) +
      U.verdict('Compounding earns ' + inr(v - simple) + ' more than simple interest over ' + U.pl(y, 'years', 1) + '.');
  }

  function cagr(form) {
    var o = out(form), a = num('cgA'), b = num('cgB'), y = num('cgY');
    if (!valid([a, b, y]) || a <= 0 || b <= 0 || y <= 0) return err(o, 'Enter the starting value, ending value and years.');
    var c = M.cagr(a, b, y);
    o.innerHTML = U.stats([stat('CAGR', U.fmt(c, 2) + '% a year'), stat('Total change', U.fmt((b / a - 1) * 100, 1) + '%')]);
  }

  function gst(form) {
    var o = out(form), a = num('gsA'), rsel = U.val('gsR'), r = rsel === 'custom' ? num('gsC') : parseFloat(rsel);
    var mode = U.radio('gsmode');
    document.getElementById('gsCustom').hidden = rsel !== 'custom';
    if (!valid([a, r]) || a <= 0) return err(o, 'Enter the amount and GST rate.');
    var x = M.gst(a, r, mode);
    o.innerHTML = U.stats([stat('Price before GST', inr2(x.net)), stat('GST at ' + U.fmt(r, 2) + '%', inr2(x.tax)), stat('Price with GST', inr2(x.gross))]) +
      '<p class="small">Within one state, the GST splits into CGST ' + inr2(x.cgst) + ' and SGST ' + inr2(x.sgst) +
      '. For a sale to another state, it is IGST ' + inr2(x.tax) + '.</p>';
  }
  function inr2(x) { return '₹' + x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function inflation(form) {
    var o = out(form), a = num('inA'), r = num('inR'), y = num('inY');
    if (!valid([a, r, y]) || a <= 0 || y <= 0) return err(o, 'Enter the amount, inflation rate and years.');
    var x = M.inflation(a, r, y);
    o.innerHTML = U.stats([stat('Cost in ' + U.pl(y, 'years'), big(x.futureCost), inr(x.futureCost)),
      stat('What ' + big(a) + ' will buy then', big(x.realValue), 'in today\u2019s money')]) +
      U.chart({ type: 'line', title: 'Prices up, value down', xTitle: 'Year', x: U.years(Math.ceil(y)),
        series: [{ name: 'Cost of the same things', values: U.years(Math.ceil(y)).map(function (t) { return M.inflation(a, r, Math.min(t, y)).futureCost; }), cls: 's2' },
          { name: 'Value of ' + big(a), values: U.years(Math.ceil(y)).map(function (t) { return M.inflation(a, r, Math.min(t, y)).realValue; }), cls: 's1' }] });
  }

  U.register({ sip: sip, sipgoal: sipGoal, lumpsum: lumpsum, fd: fd, rd: rd, ppf: ppf, compound: compound, cagr: cagr, gst: gst, inflation: inflation });
})();
