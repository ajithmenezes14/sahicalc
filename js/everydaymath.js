/* Everyday maths: a safe expression evaluator, percentages, dates and units.
   Pure functions, no eval(). */
(function (root) {
  'use strict';

  // ------------------------------------------------ expression evaluator
  var FUNCS = {
    sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sqrt: 1, cbrt: 1, log: 1, ln: 1, abs: 1, exp: 1
  };
  var OPS = {
    '+': { p: 1, a: 'L' }, '-': { p: 1, a: 'L' }, '*': { p: 2, a: 'L' }, '/': { p: 2, a: 'L' },
    'neg': { p: 3, a: 'R' }, '^': { p: 4, a: 'R' }
  };

  function tokenize(s) {
    s = String(s).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/\s+/g, '');
    var out = [], i = 0;
    while (i < s.length) {
      var c = s[i];
      if (/[0-9.]/.test(c)) {
        var m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
        if (!m) throw new Error('Bad number');
        out.push({ t: 'num', v: parseFloat(m[0]) });
        i += m[0].length;
      } else if (/[a-z]/i.test(c)) {
        var w = s.slice(i).match(/^[a-z]+/i)[0].toLowerCase();
        if (w === 'pi') out.push({ t: 'num', v: Math.PI });
        else if (w === 'e') out.push({ t: 'num', v: Math.E });
        else if (FUNCS[w]) out.push({ t: 'fn', v: w });
        else throw new Error('Unknown name ' + w);
        i += w.length;
      } else if ('+-*/^'.indexOf(c) >= 0) { out.push({ t: 'op', v: c }); i++; }
      else if (c === '(') { out.push({ t: 'lp' }); i++; }
      else if (c === ')') { out.push({ t: 'rp' }); i++; }
      else if (c === '%') { out.push({ t: 'post', v: '%' }); i++; }
      else if (c === '!') { out.push({ t: 'post', v: '!' }); i++; }
      else throw new Error('Unexpected ' + c);
    }
    // implicit multiplication: 2pi, 2(3), (2)(3), 3sin(x), )2
    var res = [];
    for (var k = 0; k < out.length; k++) {
      var a = res[res.length - 1], b = out[k];
      var aEnds = a && (a.t === 'num' || a.t === 'rp' || a.t === 'post');
      var bStarts = b.t === 'num' || b.t === 'lp' || b.t === 'fn';
      if (aEnds && bStarts) res.push({ t: 'op', v: '*' });
      res.push(b);
    }
    return res;
  }

  function factorial(n) {
    if (n < 0 || Math.floor(n) !== n) throw new Error('Factorial needs a whole number');
    if (n > 170) return Infinity;
    var r = 1;
    for (var i = 2; i <= n; i++) r *= i;
    return r;
  }

  function evaluate(expr, opts) {
    opts = opts || {};
    var deg = opts.angle === 'deg';
    var toks = tokenize(expr);
    if (!toks.length) throw new Error('Empty');
    var output = [], stack = [], prev = null;
    toks.forEach(function (tk) {
      if (tk.t === 'num') output.push(tk);
      else if (tk.t === 'fn') stack.push(tk);
      else if (tk.t === 'post') output.push(tk);
      else if (tk.t === 'op') {
        var op = tk.v;
        var unary = (op === '-' || op === '+') && (!prev || prev.t === 'op' || prev.t === 'lp' || prev.t === 'fn');
        if (unary) {
          if (op === '+') { prev = tk; return; }
          op = 'neg';
        }
        var o1 = OPS[op];
        while (stack.length) {
          var top = stack[stack.length - 1];
          if (top.t === 'fn') { output.push(stack.pop()); continue; }
          if (top.t !== 'op') break;
          var o2 = OPS[top.v];
          // a unary minus on the right never pops a binary operator off the stack
          if (op === 'neg') break;
          if ((o1.a === 'L' && o1.p <= o2.p) || (o1.a === 'R' && o1.p < o2.p)) output.push(stack.pop());
          else break;
        }
        stack.push({ t: 'op', v: op });
      } else if (tk.t === 'lp') stack.push(tk);
      else if (tk.t === 'rp') {
        while (stack.length && stack[stack.length - 1].t !== 'lp') output.push(stack.pop());
        if (!stack.length) throw new Error('Unmatched )');
        stack.pop();
        if (stack.length && stack[stack.length - 1].t === 'fn') output.push(stack.pop());
      }
      prev = tk;
    });
    while (stack.length) {
      var s = stack.pop();
      if (s.t === 'lp') throw new Error('Unmatched (');
      output.push(s);
    }
    // pct[i] marks a stack value made by a postfix %, so 200 + 10% means 200 plus 10% of 200,
    // as on phone calculators.
    var st = [], pct = [];
    var push = function (v, isPct) { st.push(v); pct[st.length - 1] = !!isPct; };
    output.forEach(function (tk) {
      if (tk.t === 'num') push(tk.v);
      else if (tk.t === 'post') {
        if (!st.length) throw new Error('Incomplete');
        var x = st.pop();
        if (tk.v === '%') push(x / 100, true); else push(factorial(x));
      } else if (tk.t === 'fn') {
        if (!st.length) throw new Error('Incomplete');
        var v = st.pop(), r;
        var toR = function (a) { return deg ? a * Math.PI / 180 : a; };
        var fromR = function (a) { return deg ? a * 180 / Math.PI : a; };
        switch (tk.v) {
          case 'sin': r = Math.sin(toR(v)); break;
          case 'cos': r = Math.cos(toR(v)); break;
          case 'tan': r = Math.tan(toR(v)); break;
          case 'asin': r = fromR(Math.asin(v)); break;
          case 'acos': r = fromR(Math.acos(v)); break;
          case 'atan': r = fromR(Math.atan(v)); break;
          case 'sqrt': r = Math.sqrt(v); break;
          case 'cbrt': r = Math.cbrt(v); break;
          case 'log': r = Math.log10(v); break;
          case 'ln': r = Math.log(v); break;
          case 'abs': r = Math.abs(v); break;
          case 'exp': r = Math.exp(v); break;
        }
        push(r);
      } else if (tk.v === 'neg') {
        if (!st.length) throw new Error('Incomplete');
        push(-st.pop());
      } else {
        if (st.length < 2) throw new Error('Incomplete');
        var bPct = pct[st.length - 1];
        var bb = st.pop(), aa = st.pop();
        if (bPct && (tk.v === '+' || tk.v === '-')) bb = aa * bb;
        switch (tk.v) {
          case '+': push(aa + bb); break;
          case '-': push(aa - bb); break;
          case '*': push(aa * bb); break;
          case '/': push(aa / bb); break;
          case '^': push(Math.pow(aa, bb)); break;
        }
      }
    });
    if (st.length !== 1) throw new Error('Incomplete');
    return tidy(st[0]);
  }

  // Remove float noise like 0.1+0.2 = 0.30000000000000004 and sin(pi) = 1e-16.
  function tidy(x) {
    if (!isFinite(x)) return x;
    if (Math.abs(x) < 1e-12) return 0;
    return parseFloat(x.toPrecision(12));
  }

  // ------------------------------------------------ percentages
  function pctOf(p, x) { return tidy(p / 100 * x); }
  function whatPct(a, b) { return b === 0 ? NaN : tidy(a / b * 100); }
  function pctChange(from, to) { return from === 0 ? NaN : tidy((to - from) / Math.abs(from) * 100); }

  // ------------------------------------------------ dates (UTC midnight to avoid DST issues)
  function ymd(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCMonth() !== +m[2] - 1) return null;
    return d;
  }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
  function dayCount(a, b) { return Math.round((b - a) / 86400000); }

  // Add whole months, keeping the day but clamping to the month's last day (31 Jan + 1 month = 28 or 29 Feb).
  function addMonths(d, n) {
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), daysInMonth(y, m))));
  }

  // Whole years, months and days from a to b (a <= b).
  function diffYMD(a, b) {
    var total = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    var anchor = addMonths(a, total);
    if (anchor > b) { total -= 1; anchor = addMonths(a, total); }
    return { years: Math.floor(total / 12), months: total % 12, days: dayCount(anchor, b) };
  }

  function addDays(d, n) { return new Date(d.getTime() + n * 86400000); }

  // Next birthday on or after `today`. A 29 Feb birthday falls on 28 Feb in other years.
  function nextBirthday(dob, today) {
    var y = today.getUTCFullYear();
    function on(year) {
      var mm = dob.getUTCMonth(), dd = dob.getUTCDate();
      if (mm === 1 && dd === 29 && daysInMonth(year, 1) === 28) dd = 28;
      return new Date(Date.UTC(year, mm, dd));
    }
    var nb = on(y);
    if (nb < today) nb = on(y + 1);
    return { date: nb, inDays: dayCount(today, nb) };
  }

  // ------------------------------------------------ units (to a base unit)
  var UNITS = {
    length: { base: 'm', u: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 } },
    weight: { base: 'kg', u: { mg: 1e-6, g: 0.001, kg: 1, tonne: 1000, oz: 0.028349523125, lb: 0.45359237, tola: 0.01166382 } },
    area: { base: 'sqm', u: { sqft: 0.09290304, sqm: 1, sqyd: 0.83612736, acre: 4046.8564224, hectare: 10000,
      cent: 40.468564224, guntha: 101.17141056, sqkm: 1e6 } },
    volume: { base: 'l', u: { ml: 0.001, l: 1, m3: 1000, tsp: 0.00492892159375, tbsp: 0.01478676478125, cup: 0.2365882365,
      floz: 0.0295735295625, gal: 3.785411784 } },
    speed: { base: 'mps', u: { kmh: 1 / 3.6, mps: 1, mph: 0.44704, knot: 0.514444444444 } }
  };
  function convert(kind, value, from, to) {
    if (kind === 'temperature') {
      var c = from === 'c' ? value : from === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
      return tidy(to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15);
    }
    var t = UNITS[kind];
    return tidy(value * t.u[from] / t.u[to]);
  }

  var api = { tokenize: tokenize, evaluate: evaluate, tidy: tidy, factorial: factorial, pctOf: pctOf, whatPct: whatPct,
    pctChange: pctChange, ymd: ymd, diffYMD: diffYMD, dayCount: dayCount, addDays: addDays, nextBirthday: nextBirthday,
    daysInMonth: daysInMonth, addMonths: addMonths, UNITS: UNITS, convert: convert };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EverydayMath = api;
})(this);
