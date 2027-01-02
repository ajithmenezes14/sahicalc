/* Everyday calculators. Uses EverydayMath and UI. */
(function () {
  'use strict';
  var U = window.UI, E = window.EverydayMath;
  var num = U.num, stat = U.stat, err = U.err, fmt = U.fmt;
  function out(form) { return document.getElementById(form.getAttribute('data-out')); }
  function nice(x) {
    if (!isFinite(x)) return x > 0 ? 'Infinity' : 'Not a number';
    var a = Math.abs(x);
    if (a !== 0 && (a >= 1e15 || a < 1e-6)) return x.toExponential(8).replace(/\.?0+e/, 'e');
    return x.toLocaleString('en-IN', { maximumFractionDigits: 10 });
  }
  function round(x, dp) { return isFinite(x) ? Number(x.toFixed(dp)) : x; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function dstr(d) { return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function ymdText(r) {
    var p = [];
    p.push(r.years + (r.years === 1 ? ' year' : ' years'));
    p.push(r.months + (r.months === 1 ? ' month' : ' months'));
    p.push(r.days + (r.days === 1 ? ' day' : ' days'));
    return p.join(', ');
  }
  function dateOr(id, fallbackToday) {
    var el = document.getElementById(id);
    if (el && !el.value && fallbackToday) el.value = U.today();
    return E.ymd(el ? el.value : '');
  }

  // ------------------------------------------------ online calculator
  function setupCalculator() {
    var box = document.getElementById('calcBox');
    if (!box) return;
    var disp = document.getElementById('cDisp'), prev = document.getElementById('cPrev'), hist = document.getElementById('cHist');
    var ans = 0, justDone = false;
    function angle() { return U.radio('cangle') || 'deg'; }
    function preview() {
      var s = disp.value.trim();
      if (!s) { prev.textContent = ''; return; }
      try { prev.textContent = '= ' + nice(E.evaluate(s.replace(/Ans/g, '(' + ans + ')'), { angle: angle() })); }
      catch (e) { prev.textContent = ''; }
    }
    function insert(t) {
      if (justDone && /^[0-9.(πe√]|^[a-z]/.test(t)) disp.value = '';
      justDone = false;
      var a = disp.selectionStart == null ? disp.value.length : disp.selectionStart;
      var b = disp.selectionEnd == null ? disp.value.length : disp.selectionEnd;
      disp.value = disp.value.slice(0, a) + t + disp.value.slice(b);
      var c = a + t.length;
      try { disp.setSelectionRange(c, c); } catch (e) { /* some inputs refuse */ }
      preview();
    }
    function equals() {
      var s = disp.value.trim();
      if (!s) return;
      try {
        var v = E.evaluate(s.replace(/Ans/g, '(' + ans + ')'), { angle: angle() });
        if (!isFinite(v)) throw new Error('inf');
        var li = document.createElement('li');
        li.innerHTML = '<span>' + U.esc(s) + '</span> = <b>' + U.esc(nice(v)) + '</b>';
        li.tabIndex = 0;
        li.title = 'Use this result';
        li.addEventListener('click', function () { disp.value = String(v); preview(); disp.focus(); });
        hist.insertBefore(li, hist.firstChild);
        while (hist.children.length > 10) hist.removeChild(hist.lastChild);
        ans = v;
        disp.value = String(v);
        prev.textContent = '';
        justDone = true;
      } catch (e) {
        prev.textContent = /inf/.test(e.message) ? 'That result is too large or undefined.' : 'Check the expression.';
      }
    }
    box.addEventListener('click', function (e) {
      var k = e.target.closest('button[data-k]');
      if (!k) return;
      var key = k.getAttribute('data-k');
      if (key === 'AC') { disp.value = ''; prev.textContent = ''; justDone = false; }
      else if (key === 'DEL') {
        justDone = false;
        var a = disp.selectionStart, b = disp.selectionEnd;
        if (a == null || a === b) {
          var pos = a == null ? disp.value.length : a;
          if (pos > 0) {
            var m = disp.value.slice(0, pos).match(/(asin\(|acos\(|atan\(|sqrt\(|cbrt\(|sin\(|cos\(|tan\(|log\(|ln\(|Ans|.)$/);
            var cut = m ? m[0].length : 1;
            disp.value = disp.value.slice(0, pos - cut) + disp.value.slice(pos);
            try { disp.setSelectionRange(pos - cut, pos - cut); } catch (er) { /* ignore */ }
          }
        } else {
          disp.value = disp.value.slice(0, a) + disp.value.slice(b);
          try { disp.setSelectionRange(a, a); } catch (er) { /* ignore */ }
        }
        preview();
      }
      else if (key === '=') equals();
      else if (key === 'Ans') { justDone = false; insert('Ans'); }
      else if (/^[+\-×÷^%!]$|^\^2$/.test(key)) { justDone = false; insert(key); }
      else insert(key);
    });
    disp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); }
      else if (e.key === 'Escape') { disp.value = ''; preview(); }
    });
    disp.addEventListener('input', function () { justDone = false; preview(); });
    document.querySelectorAll('input[name="cmode"]').forEach(function (r) { r.addEventListener('change', function () { U.showWhen('cmode'); }); });
    document.querySelectorAll('input[name="cangle"]').forEach(function (r) { r.addEventListener('change', preview); });
    U.showWhen('cmode');
  }

  // ------------------------------------------------ percentages
  function pct1(form) {
    var o = out(form), p = num('p1a'), x = num('p1b');
    if (!isFinite(p) || !isFinite(x)) return err(o, 'Enter both numbers.');
    o.innerHTML = '<p class="answer">' + fmt(p, 4) + '% of ' + fmt(x, 4) + ' is <b>' + nice(E.pctOf(p, x)) + '</b></p>';
  }
  function pct2(form) {
    var o = out(form), a = num('p2a'), b = num('p2b');
    if (!isFinite(a) || !isFinite(b)) return err(o, 'Enter both numbers.');
    if (b === 0) return err(o, 'The second number cannot be zero.');
    o.innerHTML = '<p class="answer">' + fmt(a, 4) + ' is <b>' + nice(round(E.whatPct(a, b), 4)) + '%</b> of ' + fmt(b, 4) + '</p>';
  }
  function pct3(form) {
    var o = out(form), a = num('p3a'), b = num('p3b');
    if (!isFinite(a) || !isFinite(b)) return err(o, 'Enter both numbers.');
    if (a === 0) return err(o, 'The starting number cannot be zero.');
    var c = E.pctChange(a, b);
    o.innerHTML = '<p class="answer">From ' + fmt(a, 4) + ' to ' + fmt(b, 4) + ' is a <b>' + nice(round(Math.abs(c), 4)) + '% ' +
      (c >= 0 ? 'increase' : 'decrease') + '</b></p>';
  }

  // ------------------------------------------------ age
  function age(form) {
    var o = out(form), dob = dateOr('agDob'), on = dateOr('agOn', true);
    if (!dob) return err(o, 'Enter a date of birth.');
    if (!on) return err(o, 'Enter the date to count to.');
    if (dob > on) return err(o, 'The date of birth is after the other date.');
    var r = E.diffYMD(dob, on), days = E.dayCount(dob, on), nb = E.nextBirthday(dob, on);
    o.innerHTML = '<p class="answer">Age: <b>' + ymdText(r) + '</b></p>' +
      U.stats([stat('Total days', fmt(days, 0)), stat('Total weeks', fmt(Math.floor(days / 7), 0), days % 7 ? 'and ' + U.pl(days % 7, 'days') : ''),
        stat('Total months', fmt(r.years * 12 + r.months, 0), r.days ? 'and ' + U.pl(r.days, 'days') : ''),
        stat('Next birthday', nb.inDays === 0 ? 'Today' : 'In ' + fmt(nb.inDays, 0) + (nb.inDays === 1 ? ' day' : ' days'), dstr(nb.date) + ', a ' + DAYS[nb.date.getUTCDay()])]) +
      '<p class="small">Born on a ' + DAYS[dob.getUTCDay()] + '.</p>';
  }

  // ------------------------------------------------ dates
  function weekdays(a, b) {
    var n = E.dayCount(a, b), full = Math.floor(n / 7), count = full * 5, d = a.getUTCDay();
    for (var i = 0; i < n % 7; i++) { var w = (d + i) % 7; if (w !== 0 && w !== 6) count++; }
    return count;
  }
  function datediff(form) {
    var o = out(form), a = dateOr('ddA', true), b = dateOr('ddB'), incl = document.getElementById('ddInc').checked;
    if (!a || !b) return err(o, 'Enter both dates.');
    var swap = a > b;
    if (swap) { var t = a; a = b; b = t; }
    var end = incl ? E.addDays(b, 1) : b;
    var days = E.dayCount(a, end), r = E.diffYMD(a, end);
    o.innerHTML = '<p class="answer"><b>' + fmt(days, 0) + (days === 1 ? ' day' : ' days') + '</b> (' + ymdText(r) + ')</p>' +
      U.stats([stat('Weeks', fmt(Math.floor(days / 7), 0), days % 7 ? 'and ' + U.pl(days % 7, 'days') : ''),
        stat('Weekdays', fmt(weekdays(a, end), 0), 'Monday to Friday, holidays not removed')]) +
      (swap ? '<p class="small">The second date is earlier, so I counted backwards.</p>' : '');
  }
  function dateadd(form) {
    var o = out(form), a = dateOr('daA', true), n = num('daN'), unit = U.val('daU'), op = U.radio('daop');
    if (!a || !isFinite(n)) return err(o, 'Enter a date and a number.');
    if (n % 1) return err(o, 'Enter a whole number, such as ' + Math.floor(n) + ' or ' + Math.ceil(n) + '.');
    n = n * (op === 'sub' ? -1 : 1);
    var d;
    if (unit === 'days') d = E.addDays(a, n);
    else if (unit === 'weeks') d = E.addDays(a, n * 7);
    else if (unit === 'months') d = E.addMonths(a, n);
    else d = E.addMonths(a, n * 12);
    if (!isFinite(d.getTime()) || d.getUTCFullYear() < 1 || d.getUTCFullYear() > 9999) return err(o, 'That date is out of range.');
    o.innerHTML = '<p class="answer"><b>' + dstr(d) + '</b>, a ' + DAYS[d.getUTCDay()] + '</p>';
  }

  // ------------------------------------------------ discount
  function discount(form) {
    var o = out(form), p = num('dsP'), d1 = num('dsD'), d2 = num('dsE');
    if (!isFinite(d2)) d2 = 0;
    if (!U.valid([p, d1, d2]) || p <= 0) return err(o, 'Enter the price and discount.');
    if (d1 > 100 || d2 > 100) return err(o, 'A discount cannot be more than 100%.');
    var after1 = p * (1 - d1 / 100), fin = after1 * (1 - d2 / 100), save = p - fin;
    var html = U.stats([stat('You pay', inrP(fin)), stat('You save', inrP(save)), stat('Total discount', fmt(save / p * 100, 2) + '%')]);
    if (d2 > 0) html += '<p class="small">' + fmt(d1, 2) + '% then ' + fmt(d2, 2) + '% off is ' + fmt(save / p * 100, 2) + '% in total, not ' + fmt(d1 + d2, 2) + '%, because the second discount applies to the already reduced price.</p>';
    o.innerHTML = html;
  }
  function inrP(x) { return '₹' + x.toLocaleString('en-IN', { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 }); }

  // ------------------------------------------------ split bill
  function split(form) {
    var o = out(form), b = num('spB'), t = num('spT'), n = num('spN'), roundUp = document.getElementById("spR").checked;
    if (!isFinite(t)) t = 0;
    if (!U.valid([b, t, n]) || b <= 0 || n < 1) return err(o, 'Enter the bill, tip and number of people.');
    if (n % 1) return err(o, 'Enter a whole number of people, such as ' + Math.floor(n) + ' or ' + Math.ceil(n) + '.');
    var tip = b * t / 100, total = b + tip, each = total / n;
    var html = U.stats([stat('Each person pays', inrP(roundUp ? Math.ceil(each) : Math.round(each * 100) / 100)),
      stat('Tip', inrP(Math.round(tip * 100) / 100)), stat('Total with tip', inrP(Math.round(total * 100) / 100))]);
    if (roundUp && Math.ceil(each) * n > total + 0.005) html += '<p class="small">Rounding up collects ' + inrP(Math.round((Math.ceil(each) * n - total) * 100) / 100) + ' extra in total.</p>';
    o.innerHTML = html;
  }

  // ------------------------------------------------ unit converter
  var LABELS = {
    length: { mm: 'Millimetre', cm: 'Centimetre', m: 'Metre', km: 'Kilometre', in: 'Inch', ft: 'Foot', yd: 'Yard', mi: 'Mile' },
    weight: { mg: 'Milligram', g: 'Gram', kg: 'Kilogram', tonne: 'Tonne', oz: 'Ounce', lb: 'Pound', tola: 'Tola' },
    area: { sqft: 'Square foot', sqm: 'Square metre', sqyd: 'Square yard (gaj)', acre: 'Acre', hectare: 'Hectare', cent: 'Cent', guntha: 'Guntha', sqkm: 'Square kilometre' },
    volume: { ml: 'Millilitre', l: 'Litre', m3: 'Cubic metre', tsp: 'Teaspoon (US)', tbsp: 'Tablespoon (US)', cup: 'Cup (US)', floz: 'Fluid ounce (US)', gal: 'Gallon (US)' },
    speed: { kmh: 'Km per hour', mps: 'Metre per second', mph: 'Miles per hour', knot: 'Knot' },
    temperature: { c: 'Celsius', f: 'Fahrenheit', k: 'Kelvin' }
  };
  var PLURAL = { foot: 'feet', inch: 'inches', 'km per hour': 'km per hour', 'miles per hour': 'miles per hour',
    'metre per second': 'metres per second', celsius: 'degrees Celsius', fahrenheit: 'degrees Fahrenheit', kelvin: 'kelvin' };
  function unitName(kind, k, v) {
    var l = LABELS[kind][k].toLowerCase().replace('(us)', '(US)').replace('square foot', 'square feet|').replace('celsius', 'Celsius').replace('fahrenheit', 'Fahrenheit');
    if (kind === 'temperature') return v === 1 ? 'degree ' + LABELS[kind][k] : 'degrees ' + LABELS[kind][k];
    if (v === 1 || Math.abs(v) === 1) return l.replace('square feet|', 'square foot');
    if (l.indexOf('square feet|') === 0) return 'square feet';
    if (PLURAL[l]) return PLURAL[l];
    var m = /^([^(]+?)(\s*\(.*\))?$/.exec(l);
    var w = m[1], rest = m[2] || '';
    if (/ per /.test(w)) return l;
    if (/inch$/.test(w)) w += 'es'; else if (/foot$/.test(w)) w = w.replace(/foot$/, 'feet'); else if (!/s$/.test(w)) w += 's';
    return w + rest;
  }
  var DEFAULTS = { length: ['ft', 'm'], weight: ['kg', 'lb'], area: ['sqft', 'sqm'], volume: ['l', 'cup'], speed: ['kmh', 'mph'], temperature: ['c', 'f'] };
  var lastKind = null;
  function fill(sel, kind, chosen, def) {
    sel.innerHTML = '';
    Object.keys(LABELS[kind]).forEach(function (k) {
      var op = document.createElement('option');
      op.value = k; op.textContent = LABELS[kind][k];
      op.defaultSelected = k === def;  // what Reset and the shared link treat as the starting unit
      op.selected = k === chosen;
      sel.appendChild(op);
    });
  }
  function units(form) {
    var o = out(form), kind = U.val('ucK'), f = document.getElementById('ucF'), t = document.getElementById('ucT');
    if (kind !== lastKind) {
      // On first draw, keep the units from a shared link when they belong to this kind.
      var q = null; if (!lastKind) try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
      var qf = q && q.get('ucF'), qt = q && q.get('ucT');
      fill(f, kind, qf && LABELS[kind][qf] ? qf : DEFAULTS[kind][0], DEFAULTS[kind][0]); fill(t, kind, qt && LABELS[kind][qt] ? qt : DEFAULTS[kind][1], DEFAULTS[kind][1]); lastKind = kind;
    }
    var v = num('ucV');
    if (!isFinite(v)) return err(o, 'Enter a value.');
    if (kind !== 'temperature' && v < 0) return err(o, 'Enter a positive value.');
    var r = E.convert(kind, v, f.value, t.value);
    var rows = Object.keys(LABELS[kind]).filter(function (k) { return k !== f.value; }).map(function (k) {
      return [LABELS[kind][k], nice(round(E.convert(kind, v, f.value, k), 6))];
    });
    r = round(r, 6);
    o.innerHTML = '<p class="answer">' + nice(v) + ' ' + unitName(kind, f.value, v) + ' = <b>' + nice(r) + '</b> ' + unitName(kind, t.value, r) + '</p>' +
      '<details class="schedule"><summary>In every unit</summary>' + U.table(['Unit', 'Value'], rows, 'left-1') + '</details>';
  }
  function setupUnits() {
    var sw = document.getElementById('ucSwap');
    if (!sw) return;
    sw.addEventListener('click', function () {
      var f = document.getElementById('ucF'), t = document.getElementById('ucT'), x = f.value;
      f.value = t.value; t.value = x;
      f.form.dispatchEvent(new Event('change'));
    });
  }

  // ------------------------------------------------ CGPA to percentage
  // percentage = m × CGPA + c. Sources are each body's regulation or circular; rules change between schemes.
  var CG = {
    cbse: { n: 'CBSE Class 10 (2010 to 2017)', m: 9.5, c: 0, f: 'CGPA \u00d7 9.5' },
    du: { n: 'Delhi University', m: 9.5, c: 0, f: 'CGPA \u00d7 9.5' },
    mu: { n: 'Mumbai University', m: 7.1, c: 11, f: '7.1 \u00d7 CGPI + 11' },
    vtu21: { n: 'VTU, 2021 scheme onward', m: 10, c: 0, f: 'CGPA \u00d7 10' },
    vtu15: { n: 'VTU, 2015 to 2018 schemes', m: 10, c: -7.5, f: '(CGPA \u2212 0.75) \u00d7 10' },
    aktu: { n: 'AKTU', m: 10, c: -7.5, f: '(CGPA \u2212 0.75) \u00d7 10' },
    anna: { n: 'Anna University', m: 10, c: 0, f: 'CGPA \u00d7 10' },
    gtu: { n: 'GTU', m: 10, c: -5, f: '(CPI \u2212 0.5) \u00d7 10' },
    jntuh: { n: 'JNTUH', m: 10, c: -5, f: '(CGPA \u2212 0.5) \u00d7 10' },
    ktu: { n: 'KTU, 2019 scheme', m: 10, c: 0, f: 'CGPA \u00d7 10' },
    makaut: { n: 'MAKAUT', m: 10, c: -7.5, f: '(DGPA \u2212 0.75) \u00d7 10' },
    x95: { n: 'Other, CGPA \u00d7 9.5', m: 9.5, c: 0, f: 'CGPA \u00d7 9.5' },
    x10: { n: 'Other, CGPA \u00d7 10', m: 10, c: 0, f: 'CGPA \u00d7 10' }
  };
  function cgpa(form) {
    var o = out(form), k = U.val('cgU'), dir = U.radio('cgDir'), r = CG[k] || CG.x95;
    var lab = document.querySelector('label[for=cgV] > span');
    if (lab) lab.textContent = dir === 'back' ? 'Your percentage' : (k === 'mu' ? 'Your CGPI' : k === 'gtu' ? 'Your CPI' : 'Your CGPA');
    var v = num('cgV');
    if (!isFinite(v)) return err(o, dir === 'back' ? 'Type your percentage, such as 78.' : 'Type your CGPA, such as 8.4.');
    var res, line;
    if (dir === 'back') {
      if (v < 0 || v > 100) return err(o, 'A percentage is between 0 and 100.');
      res = (v - r.c) / r.m;
      if (res > 10) return err(o, v + '% is above what a 10 CGPA gives under this rule (' + round(10 * r.m + r.c, 2) + '%).');
      if (res < 0) return err(o, 'Under this rule, ' + v + '% is below a CGPA of 0.');
      line = '<p class="answer">' + fmt(v, 2) + '% is a CGPA of <b>' + fmt(Math.floor(res * 100) / 100, 2) + '</b></p>';
    } else {
      if (v < 0 || v > 10) return err(o, 'CGPA is on a 10-point scale, so type a number from 0 to 10. For a 4-point GPA, use the rule your university or the college abroad gives.');
      res = Math.max(0, v * r.m + r.c);
      line = '<p class="answer">A CGPA of ' + fmt(v, 2) + ' is <b>' + fmt(round(res, 2), 2) + '%</b></p>';
    }
    var rows = Object.keys(CG).filter(function (x) { return !/^x/.test(x); }).map(function (x) {
      var q = CG[x];
      var y = dir === 'back' ? (v - q.c) / q.m : Math.max(0, v * q.m + q.c);
      var show = dir === 'back' ? (y >= 0 && y <= 10 ? fmt(Math.floor(y * 100) / 100, 2) : '\u2014') : fmt(round(y, 2), 2) + '%';
      return [(x === k ? '<b>' : '') + q.n + (x === k ? '</b>' : ''), q.f, show];
    });
    o.innerHTML = line + '<p class="small">Rule used: ' + r.f + '.</p>' +
      '<details class="schedule"><summary>The same number under other rules</summary>' + U.table(['Board or university', 'Rule', dir === 'back' ? 'CGPA' : 'Percentage'], rows, 'left-1') + '</details>' +
      '<p class="small">If your marksheet, college or an employer states a conversion rule, use that one. Rules differ between schemes and batches.</p>';
  }

  U.register({ cgpa: cgpa, pct1: pct1, pct2: pct2, pct3: pct3, age: age, datediff: datediff, dateadd: dateadd, discount: discount, split: split, units: units });
  setupCalculator();
  setupUnits();
})();
