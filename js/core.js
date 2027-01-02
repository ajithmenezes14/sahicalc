/* Shared helpers for every calculator page. */
(function () {
  'use strict';

  // An optional amount: blank counts as 0, a negative number stops the sum with a message naming the box.
  function opt(id) {
    var e = document.getElementById(id), v = num(id);
    if (!e || e.value.trim() === '' || !isFinite(v)) return 0;
    if (v < 0) {
      var lab = e.closest('label, .field'), name = lab && lab.querySelector('span, legend');
      var x = new Error('negative'); x.userMsg = (name ? name.textContent.trim() : 'That box') + ' can\u2019t be negative. Enter 0 or more.'; throw x;
    }
    return v;
  }
  function num(id) {
    var el = document.getElementById(id);
    if (!el || el.value === '') return NaN;
    var v = parseFloat(String(el.value).replace(/,/g, ''));
    return isFinite(v) ? v : NaN;
  }
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }
  function radio(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }
  function months(prefix) {
    var y = num(prefix + 'Y'), m = num(prefix + 'M');
    if (!isFinite(y)) y = 0;
    if (!isFinite(m)) m = 0;
    return Math.round(y * 12 + m);
  }
  function inr(x) {
    if (!isFinite(x)) return '–';
    var s = x < 0 ? '−' : '';
    return s + '₹' + Math.round(Math.abs(x)).toLocaleString('en-IN');
  }
  // Short Indian money words: ₹4.5 lakh, ₹1.20 crore
  function big(x) {
    if (!isFinite(x)) return '–';
    var a = Math.abs(x), s = x < 0 ? '−' : '';
    if (a >= 1e7) return s + '₹' + trim2(a / 1e7) + ' crore';
    if (a >= 1e5) return s + '₹' + trim2(a / 1e5) + ' lakh';
    return s + '₹' + Math.round(a).toLocaleString('en-IN');
  }
  function trim2(v) { return v.toFixed(2).replace(/\.?0+$/, ''); }
  // '1 day', '2 days', '1.5 years': the number as shown, with the word in singular only when it reads as exactly 1.
  function pl(n, word, dp) { var t = fmt(n, dp || 0); return t + ' ' + (t === '1' ? word.replace(/ies$/, 'y').replace(/s$/, '') : word); }
  function fmt(x, dp) {
    if (!isFinite(x)) return '–';
    dp = dp === undefined ? 2 : dp;
    return Number(x.toFixed(dp)).toLocaleString('en-IN', { maximumFractionDigits: dp });
  }
  function dur(n) {
    if (!isFinite(n)) return 'never';
    n = Math.ceil(n - 1e-9);
    var y = Math.floor(n / 12), m = n % 12, out = [];
    if (y) out.push(y + (y === 1 ? ' year' : ' years'));
    if (m) out.push(m + (m === 1 ? ' month' : ' months'));
    return out.length ? out.join(' ') : '0 months';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function stat(label, value, note) {
    // Long figures such as ₹1,20,80,39,664 get a smaller size so they fit a phone-width box.
    var len = String(value).replace(/<[^>]*>/g, '').length;
    return '<div class="stat"><span class="stat-label">' + label + '</span><span class="stat-value' + (len > 17 ? ' longer' : len > 12 ? ' long' : '') + '">' + value +
      '</span>' + (note ? '<span class="stat-note">' + note + '</span>' : '') + '</div>';
  }
  function stats(items) { return '<div class="stats">' + items.join('') + '</div>'; }
  function verdict(t) { return '<p class="verdict">' + t + '</p>'; }
  function err(out, msg) { out.innerHTML = '<p class="error">' + msg + '</p>'; }
  function valid(vals) {
    for (var i = 0; i < vals.length; i++) if (!isFinite(vals[i]) || vals[i] < 0) return false;
    return true;
  }
  function table(head, rows, cls) {
    var h = '<div class="table-wrap"><table class="result-table' + (cls ? ' ' + cls : '') + '"><thead><tr>' +
      head.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) { h += '<tr><td>' + r.join('</td><td>') + '</td></tr>'; });
    return h + '</tbody></table></div>';
  }
  // Stacked bar of two parts, e.g. invested vs gains.
  function split(aLabel, a, bLabel, b) {
    var t = a + b;
    if (!(t > 0)) return '';
    var pa = Math.max(0, Math.min(100, a / t * 100));
    return '<div class="split" role="img" aria-label="' + aLabel + ' ' + pa.toFixed(0) + '%, ' + bLabel + ' ' + (100 - pa).toFixed(0) + '%">' +
      '<span class="split-p" style="width:' + pa.toFixed(2) + '%"></span><span class="split-i" style="width:' + (100 - pa).toFixed(2) + '%"></span></div>' +
      '<p class="split-key"><span class="key-p"></span>' + aLabel + ' ' + pa.toFixed(0) + '% <span class="key-i"></span>' + bLabel + ' ' + (100 - pa).toFixed(0) + '%</p>';
  }
  // Local date as YYYY-MM-DD (not toISOString, which is UTC).
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function showWhen(name) {
    var v = radio(name);
    document.querySelectorAll('[data-show-' + name + ']').forEach(function (el) {
      el.hidden = el.getAttribute('data-show-' + name) !== v;
    });
    return v;
  }

  // Money fields show their value in words (₹50 lakh) under the box.
  function moneyWords() {
    document.querySelectorAll('input[data-money]').forEach(function (inp) {
      var small = document.getElementById(inp.id + 'W');
      if (!small) return;
      var v = parseFloat(inp.value);
      small.textContent = isFinite(v) && v >= 1000 ? big(v) : '';
    });
  }

  // ---------------------------------------------------------------- charts
  // Short money for chart axes: ₹20K, ₹4.5L, ₹1.2Cr
  function short(x) {
    var a = Math.abs(x), s = x < 0 ? '−' : '';
    if (a >= 1e7) return s + '₹' + trim1(a / 1e7) + 'Cr';
    if (a >= 1e5) return s + '₹' + trim1(a / 1e5) + 'L';
    if (a >= 1e3) return s + '₹' + trim1(a / 1e3) + 'K';
    return s + '₹' + Math.round(a);
  }
  function trim1(v) { return (v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')) + ''; }
  function niceMax(v) {
    if (!(v > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    var steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10], n = 10;
    for (var k = 0; k < steps.length; k++) if (m <= steps[k] * 1.0001) { n = steps[k]; break; }
    return n * p;
  }
  var pending = [], chartSeq = 0;
  // cfg: { type: 'area'|'line'|'bars', x: [labels], xTitle, series: [{ name, values, cls }], fmt, tip }
  function chart(cfg) {
    var id = 'ch' + (++chartSeq);
    pending.push([id, cfg]);
    var key = cfg.series.map(function (s, i) {
      return '<span><i class="sw ' + (s.cls || 's' + (i + 1)) + (cfg.type === 'line' ? ' ln' : '') + '"></i>' + esc(s.name) + '</span>';
    }).join('');
    return '<figure class="chart"><figcaption>' + (cfg.title ? '<b>' + esc(cfg.title) + '</b>' : '') + '<span class="ckey">' + key + '</span></figcaption>' +
      '<div class="cbox" id="' + id + '"></div></figure>';
  }
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) {
    es.forEach(function (e) { if (e.target._cfg) draw(e.target); });
  }) : null;
  function drawPending() {
    pending.forEach(function (p) {
      var el = document.getElementById(p[0]);
      if (!el) return;
      el._cfg = p[1];
      draw(el);
      if (ro) ro.observe(el);
    });
    pending = [];
  }
  function draw(el) {
    var c = el._cfg, W = el.clientWidth || 320, H = W < 480 ? 190 : 230;
    var L = 50, R = 8, T = 10, B = 26, n = c.x.length;
    if (!n) { el.innerHTML = ''; return; }
    var fmt = c.fmt || short, stacked = c.type === 'bars';
    var hi = 0, lo = 0;
    for (var i = 0; i < n; i++) {
      var tot = 0;
      c.series.forEach(function (s) {
        var v = s.values[i] || 0;
        if (stacked) tot += v; else { hi = Math.max(hi, v); lo = Math.min(lo, v); }
      });
      if (stacked) hi = Math.max(hi, tot);
    }
    var top = niceMax(hi), bot = lo < 0 ? -niceMax(-lo) : 0;
    var pw = W - L - R, ph = H - T - B;
    function X(i) { return stacked ? L + (i + 0.5) * pw / n : L + (n === 1 ? pw / 2 : i * pw / (n - 1)); }
    function Y(v) { return T + ph - (v - bot) / (top - bot) * ph; }
    var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(c.label || c.title || 'Chart') + '">';
    for (var k = 0; k <= 4; k++) {
      var v = bot + (top - bot) * k / 4, y = Y(v);
      svg += '<line class="grid' + (Math.abs(v) < 1e-9 ? ' zero' : '') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>' +
        '<text class="ax" x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + esc(fmt(v)) + '</text>';
    }
    var every = Math.max(1, Math.ceil(n / (W < 480 ? 5 : 8)));
    for (i = 0; i < n; i++) {
      if (i % every && i !== n - 1) continue;
      if (i !== n - 1 && n - 1 - i < every && i % every === 0 && i !== 0) continue;
      svg += '<text class="ax" x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(c.x[i]) + '</text>';
    }
    if (stacked) {
      var bw = Math.max(2, Math.min(28, pw / n * 0.7));
      for (i = 0; i < n; i++) {
        var base = 0;
        c.series.forEach(function (s, si) {
          var v = s.values[i] || 0, y0 = Y(base), y1 = Y(base + v);
          svg += '<rect class="' + (s.cls || 's' + (si + 1)) + '" x="' + (X(i) - bw / 2) + '" y="' + y1 + '" width="' + bw + '" height="' + Math.max(0, y0 - y1) + '"/>';
          base += v;
        });
      }
    } else {
      c.series.forEach(function (s, si) {
        var cls = s.cls || 's' + (si + 1), d = '';
        for (var i = 0; i < n; i++) d += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(s.values[i] || 0).toFixed(1);
        if (c.type === 'area') svg += '<path class="fill ' + cls + '" d="' + d + 'L' + X(n - 1) + ' ' + Y(Math.max(0, bot)) + 'L' + X(0) + ' ' + Y(Math.max(0, bot)) + 'Z"/>';
        svg += '<path class="stroke ' + cls + '" d="' + d + '"/>';
      });
    }
    svg += '<line class="guide" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" visibility="hidden"/>';
    svg += '<rect class="hit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/></svg>';
    el.innerHTML = svg + '<div class="tip" hidden></div>';
    var hit = el.querySelector('.hit'), tip = el.querySelector('.tip'), guide = el.querySelector('.guide');
    function show(evt) {
      var r = el.getBoundingClientRect(), px = evt.clientX - r.left;
      var i = stacked ? Math.floor((px - L) / pw * n) : Math.round((px - L) / pw * (n - 1));
      i = Math.max(0, Math.min(n - 1, i));
      var x = X(i);
      guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.setAttribute('visibility', 'visible');
      tip.innerHTML = '<b>' + esc((c.xTitle ? c.xTitle + ' ' : '') + c.x[i]) + '</b>' + c.series.map(function (s, si) {
        return '<span><i class="sw ' + (s.cls || 's' + (si + 1)) + '"></i>' + esc(s.name) + ' ' + esc((c.tip || inr)(s.values[i] || 0)) + '</span>';
      }).join('');
      tip.hidden = false;
      var tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(W - tw, x + (x > W / 2 ? -tw - 10 : 10))) + 'px';
    }
    function hide() { tip.hidden = true; guide.setAttribute('visibility', 'hidden'); }
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', hide);
  }
  function years(n) { var a = []; for (var i = 0; i <= n; i++) a.push(i); return a; }

  // ---------------------------------------------------------------- sliders
  function setFill(r) {
    var mn = +r.min, mx = +r.max, v = Math.min(mx, Math.max(mn, +r.value));
    r.style.setProperty('--p', ((v - mn) / (mx - mn) * 100).toFixed(2) + '%');
  }
  function sliders(root) {
    root.querySelectorAll('input[data-range]').forEach(function (inp) {
      if (inp._rng) return;
      var p = inp.getAttribute('data-range').split(','), r = document.createElement('input');
      // step 'any' lets the slider sit exactly on a typed value such as ₹1,20,000 or 1.5 years; dragging still snaps to the step.
      r.type = 'range'; r.className = 'rng'; r.min = p[0]; r.max = p[1]; r.step = 'any';
      r.tabIndex = -1;
      r.setAttribute('aria-hidden', 'true');
      var row = inp.closest('.input-row');
      row.parentNode.insertBefore(r, row.nextSibling);
      inp._rng = r;
      function fromBox() { var v = parseFloat(inp.value); if (isFinite(v)) { fitRange(r, p, v); r.value = v; setFill(r); } }
      fromBox();
      inp.addEventListener('input', fromBox);
      inp.addEventListener('change', fromBox);
      r.addEventListener('input', function (e) {
        e.stopPropagation();
        var st = parseFloat(p[2]), dp = (String(p[2]).split('.')[1] || '').length, lo = parseFloat(p[0]);
        var v = Math.min(+r.max, Math.max(+r.min, lo + Math.round((+r.value - lo) / st) * st));
        inp.value = v.toFixed(dp);
        r.value = v;
        setFill(r);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }
  // A typed value outside the slider's usual span (0% interest, ₹50 crore) widens the span so the slider still shows it.
  function fitRange(r, p, v) { r.min = Math.min(parseFloat(p[0]), v); r.max = Math.max(parseFloat(p[1]), v); }
  function syncSliders(root) {
    root.querySelectorAll('input[data-range]').forEach(function (inp) {
      if (!inp._rng) return;
      var v = parseFloat(inp.value);
      if (isFinite(v)) { fitRange(inp._rng, inp.getAttribute('data-range').split(','), v); inp._rng.value = v; setFill(inp._rng); }
    });
  }

  // ---------------------------------------------------------- shareable links
  function fields(root) { return root.querySelectorAll('input[id], select[id], input[type=radio][name]'); }
  // Values from a shared link. New links put them after #, which the browser never sends to any server;
  // older links used ?, and still open. Read once, then cleared from the address bar.
  var linkQ = null, linkInHash = false;
  function linkParams() {
    if (linkQ) return linkQ;
    var h = location.hash.slice(1), raw;
    linkInHash = h.indexOf('=') > 0;
    raw = linkInHash ? h : location.search.slice(1);
    try { linkQ = new URLSearchParams(raw); } catch (e) { linkQ = new URLSearchParams(''); }
    linkQ._raw = raw;
    return linkQ;
  }
  function readQuery() {
    var q = linkParams();
    if (!q._raw) return;
    document.querySelectorAll('form.calc:not([data-noquery])').forEach(function (form) {
      fields(form).forEach(function (el) {
        if (el.type === 'radio') { if (q.has(el.name)) el.checked = q.get(el.name) === el.value; return; }
        if (!q.has(el.id)) return;
        if (el.type === 'checkbox') el.checked = q.get(el.id) === '1';
        else el.value = q.get(el.id);
      });
    });
    try { history.replaceState(null, '', location.pathname + (linkInHash ? '' : location.hash)); } catch (e) { /* sandboxed */ }
  }
  function queryString() {
    var parts = [], seen = {};
    document.querySelectorAll('form.calc:not([data-noquery])').forEach(function (form) {
      fields(form).forEach(function (el) {
        if (el.type === 'radio') {
          if (el.checked && !el.defaultChecked && !seen[el.name]) { seen[el.name] = 1; parts.push(el.name + '=' + encodeURIComponent(el.value)); }
          return;
        }
        if (el.type === 'checkbox') { if (el.checked !== el.defaultChecked) parts.push(el.id + '=' + (el.checked ? 1 : 0)); return; }
        var def = el.tagName === 'SELECT' ? (el.querySelector('option[selected]') || el.options[0] || {}).value : el.defaultValue;
        if (el.value !== def) parts.push(el.id + '=' + encodeURIComponent(el.value));
      });
    });
    return parts.join('&');
  }
  // The address bar never holds what you type. A link with your values is made only when you press Copy link.
  function shareUrl() { var qs = queryString(); return location.origin + location.pathname + (qs ? '#' + qs : ''); }
  function actions(form) {
    if (form.classList.contains('inline') || form.querySelector('.tool-actions')) return;
    var bar = document.createElement('div');
    bar.className = 'tool-actions';
    bar.innerHTML = '<button type="button" class="ghost" data-act="reset">Reset</button>' + (form.hasAttribute('data-noquery') ? '' :
      '<button type="button" class="ghost" data-act="share"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg><span>Copy link</span></button>');
    form.appendChild(bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.getAttribute('data-act') === 'reset') {
        fields(form).forEach(function (el) {
          if (el.type === 'radio' || el.type === 'checkbox') el.checked = el.defaultChecked;
          else if (el.tagName === 'SELECT') { var o = el.querySelector('option[selected]') || el.options[0]; if (o) el.value = o.value; }
          else el.value = el.defaultValue;
        });
        syncSliders(form);
        form._sig = null;
        run(form);
      } else {
        var url = shareUrl();
        var label = b.querySelector('span');
        function done(ok) { label.textContent = ok ? 'Link copied' : 'Copy failed'; setTimeout(function () { label.textContent = 'Copy link'; }, 1800); }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
        else done(false);
      }
    });
  }

  // --------------------------------------------- result peek bar on phones
  var peek, peekOut, outSeen = true, formSeen = false;
  function setupPeek(form, out) {
    if (!window.IntersectionObserver || peek) return;
    peek = document.createElement('button');
    peek.type = 'button';
    peek.className = 'peek';
    peek.hidden = true;
    peek.innerHTML = '<span class="pk-l"></span><b class="pk-v"></b><span class="pk-go">See result ↓</span>';
    document.body.appendChild(peek);
    peekOut = out;
    peek.addEventListener('click', function () { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    new IntersectionObserver(function (es) { outSeen = es[0].isIntersecting; togglePeek(); }, { rootMargin: '0px 0px -60px 0px' }).observe(out);
    new IntersectionObserver(function (es) { formSeen = es[0].isIntersecting; togglePeek(); }).observe(form);
  }
  function togglePeek() {
    if (!peek) return;
    var st = peekOut.querySelector('.stat'), l = st && st.querySelector('.stat-label'), v = st && st.querySelector('.stat-value');
    if (l && v) {
      peek.querySelector('.pk-l').textContent = l.textContent;
      peek.querySelector('.pk-v').textContent = v.textContent;
    }
    peek.hidden = !(formSeen && !outSeen && l && v);
  }
  function updatePeek(out) {
    if (out === peekOut) togglePeek();
  }

  // ---------------------------------------------------------------- run
  var handlers = {};
  function register(map) {
    for (var k in map) handlers[k] = map[k];
  }
  // Sense limits by unit, so a slip like 85,00,000% or 1 crore years gets a plain message, not a frozen page.
  var LIMIT = { 'years': 100, 'months': 1200, '% a year': 100, '% of corpus': 100, '% of basic': 100, '% of CTC': 100,
    '%': 10000, 'cm': 300, 'kg': 500, 'in': 120, 'ft': 10, 'minutes': 1440, 'people': 1000 };
  var UNIT_SAY = { '% a year': 'N% a year', '% of corpus': 'N% of the corpus', '% of basic': 'N% of basic pay',
    '% of CTC': 'N% of your CTC', '%': 'N%' };
  function tooBig(form) {
    var inputs = form.querySelectorAll('input[type=number]');
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i], v = parseFloat(el.value);
      if (!isFinite(v)) continue;
      var sfx = el.parentNode.querySelector('.suffix'), unit = sfx ? sfx.textContent.trim() : '';
      if (el.nextElementSibling && el.nextElementSibling.classList.contains('suffix')) unit = el.nextElementSibling.textContent.trim();
      var lim = LIMIT[unit] || 1e13;
      if (Math.abs(v) > lim) {
        if (!(unit && LIMIT[unit])) return 'That number is too large for this calculator.';
        var lab = el.closest('label, .field'), name = lab && lab.querySelector('span, legend');
        name = name ? name.textContent.trim() : 'This box';
        var n = lim.toLocaleString('en-IN'), what = UNIT_SAY[unit] ? UNIT_SAY[unit].replace('N', n) : n + ' ' + unit;
        return name + ' can\u2019t be more than ' + what + '.';
      }
    }
    return '';
  }
  function run(form) {
    var fn = handlers[form.getAttribute('data-calc')];
    if (!fn) return;
    var out = document.getElementById(form.getAttribute('data-out'));
    pending = [];
    var big = tooBig(form);
    if (big) { if (out) err(out, big); moneyWords(); if (out) updatePeek(out); return; }
    try { fn(form); } catch (e) {
      if (out) err(out, e && e.userMsg ? e.userMsg : 'Something went wrong with those numbers. Please check them and try again.');
    }
    drawPending();
    moneyWords();
    if (out) updatePeek(out);
  }
  function start() {
    readQuery();
    var first = true;
    document.querySelectorAll('form.calc').forEach(function (form) {
      sliders(form);
      actions(form);
      // A box fires "change" when it loses focus, after "input" already ran with the same values. Skipping that
      // repeat keeps the result (and any button in it) from being redrawn under a finger mid-tap.
      var sig = function () { return [].map.call(fields(form), function (el) { return el.type === 'radio' || el.type === 'checkbox' ? el.checked : el.value; }).join('\u0001'); };
      var rerun = function () { var s = sig(); if (s === form._sig) return; form._sig = s; run(form); };
      form.addEventListener('input', rerun);
      form.addEventListener('change', rerun);
      form.addEventListener('submit', function (e) { e.preventDefault(); run(form); });
      run(form);
      if (first && !form.classList.contains('inline')) {
        first = false;
        var out = document.getElementById(form.getAttribute('data-out'));
        if (out && form.closest('.tool')) setupPeek(form, out);
      }
    });
  }

  // ---------------------------------------------------------------- search
  var IDX = window.CALC_INDEX || [], CATN = window.CALC_CATS || {};
  function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9₹% ]+/g, ' '); }
  // Most-used calculators win ties.
  var TOP = ['emi-calculator.html', 'sip-calculator.html', 'calculator.html', 'percentage-calculator.html', 'bmi-calculator.html', 'age-calculator.html', 'gst-calculator.html', 'fd-calculator.html'];
  // Words that say nothing about which tool: skipped, so "emi calculator online" still finds EMI.
  var STOP = { the: 1, a: 1, an: 1, of: 1, for: 1, my: 1, to: 1, in: 1, on: 1, and: 1, with: 1, how: 1, free: 1, online: 1, tool: 1, tools: 1, india: 1, indian: 1, app: 1, best: 1, vs: 1 };
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], prev2 = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var lo = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
        if (cur[j] < lo) lo = cur[j];
      }
      if (lo > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  var PREP = IDX.map(function (c) {
    var name = norm(c.n), hay = name + ' ' + norm(c.b) + ' ' + norm(c.k);
    return { c: c, name: name, hay: hay, nw: name.split(/\s+/).filter(Boolean), hw: hay.split(/\s+/).filter(Boolean) };
  });
  // 3 = word starts with it, 2 = close spelling, 1 = inside a word, 0 = no
  function hit(w, words) {
    var best = 0;
    for (var i = 0; i < words.length; i++) {
      var x = words[i];
      if (x.indexOf(w) === 0) return 3;
      if (w.length >= 3 && x.indexOf(w) > 0) best = Math.max(best, 1);
      if (w.length >= 4 && best < 2 && lev(w, x.slice(0, w.length + 2), w.length >= 7 ? 2 : 1) <= (w.length >= 7 ? 2 : 1)) best = 2;
      if (w.length >= 4 && best < 2 && lev(w, x, w.length >= 7 ? 2 : 1) <= (w.length >= 7 ? 2 : 1)) best = 2;
    }
    return best;
  }
  function score(q) {
    q = norm(q).trim();
    if (!q) return null;
    var words = q.split(/\s+/).filter(function (w) { return !STOP[w] && !/^calc/.test(w); });
    var bare = !words.length; // only "calculator" or "online calculator": the plain calculator
    if (bare) words = q.split(/\s+/);
    var full = [], part = [];
    PREP.forEach(function (p) {
      var sc = 0, got = 0;
      if (p.name.indexOf(q) === 0) sc += 100; else if (p.name.indexOf(q) >= 0) sc += 60;
      for (var i = 0; i < words.length; i++) {
        var inName = hit(words[i], p.nw), inHay = inName ? inName : hit(words[i], p.hw);
        if (!inHay) continue;
        got++;
        sc += inName ? [0, 4, 7, 10][inName] : [0, 1, 2, 3][inHay];
      }
      var pop = TOP.indexOf(p.c.f);
      if (pop >= 0) sc += 1 - pop * 0.1;
      if (bare && p.c.f === 'calculator.html') sc += 200;
      if (got === words.length) full.push([sc, p.c]); else if (got) part.push([got * 100 + sc, p.c]);
    });
    var by = function (a, b) { return b[0] - a[0]; };
    if (full.length) return { close: false, list: full.sort(by).slice(0, 8).map(function (x) { return x[1]; }) };
    return { close: true, list: part.sort(by).slice(0, 5).map(function (x) { return x[1]; }) };
  }
  function find(q) { var r = score(q); return r ? r.list : []; }
  window.UI_FIND = score;
  function combo(input, list, onEmpty) {
    var items = [], act = -1;
    function render() {
      var q = input.value;
      var r = q.trim() ? score(q) : null, head = '';
      items = r ? r.list : (onEmpty ? onEmpty() : []);
      if (r && r.close && items.length) head = '<li class="s-head" role="presentation">No exact match. Closest tools:</li>';
      if (!r && items.length && onEmpty && onEmpty.label) head = onEmpty.label();
      act = items.length ? 0 : -1;
      if (!q.trim() && !items.length) { list.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
      list.innerHTML = items.length ? head + items.map(function (c, i) {
        return '<li role="option" id="' + list.id + '-' + i + '"' + (i === act ? ' aria-selected="true"' : '') + '><a href="' + c.f + '"><b>' + esc(c.n) +
          '</b><span class="s-cat c-' + c.c + '">' + (isFav(c.f) ? '<span class="s-star" aria-label="In My tools">★</span> ' : '') + esc(CATN[c.c] || '') + '</span><small>' + esc(c.b) + '</small></a></li>';
      }).join('') : '<li class="s-none">Nothing matches that yet. Try one word, like <b>tax</b>, <b>pdf</b> or <b>photo</b>, or <a href="index.html#tax">see every tool</a>.</li>';
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      mark();
    }
    function mark() {
      [].forEach.call(list.querySelectorAll('li[role=option]'), function (li, i) {
        li.setAttribute('aria-selected', i === act ? 'true' : 'false');
      });
      if (act >= 0) input.setAttribute('aria-activedescendant', list.id + '-' + act); else input.removeAttribute('aria-activedescendant');
    }
    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        act = (act + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        mark();
      } else if (e.key === 'Enter' && act >= 0 && items[act]) {
        e.preventDefault();
        location.href = items[act].f;
      }
    });
    document.addEventListener('click', function (e) {
      if (e.target !== input && !list.contains(e.target)) list.hidden = true;
    });
    return render;
  }
  var dlg;
  function openSearch() {
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.className = 'search-dlg';
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      dlg.setAttribute('aria-label', 'Search all tools');
      dlg.innerHTML = '<div class="sd-panel"><div class="hs-box"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' +
        '<input id="dlgQ" type="search" placeholder="Search all tools" autocomplete="off" spellcheck="false" role="combobox" aria-controls="dlgList" aria-expanded="false">' +
        '<button type="button" class="sd-close" aria-label="Close search">Esc</button></div><ul id="dlgList" class="s-list" role="listbox" hidden></ul></div>';
      document.body.appendChild(dlg);
      var inp = dlg.querySelector('input'), lst = dlg.querySelector('ul');
      var empty = function () {
        var f = favs(), pop = ['income-tax-calculator.html', 'emi-calculator.html', 'edit-pdf.html', 'exam-photo-signature-resizer.html', 'sip-calculator.html', 'image-compressor.html'];
        return f.concat(pop.filter(function (x) { return f.indexOf(x) < 0; })).slice(0, 8).map(byFile).filter(Boolean);
      };
      empty.label = function () { return favs().length ? '<li class="s-head" role="presentation">My tools first, then popular</li>' : '<li class="s-head" role="presentation">Popular</li>'; };
      combo(inp, lst, empty);
      dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('.sd-close')) closeSearch(); });
      dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSearch(); });
    }
    dlg.hidden = false;
    document.documentElement.classList.add('noscroll');
    var i = dlg.querySelector('input');
    i.value = '';
    i.focus();
    i.dispatchEvent(new Event('input'));
  }
  function closeSearch() {
    if (!dlg) return;
    dlg.hidden = true;
    document.documentElement.classList.remove('noscroll');
    var b = document.querySelector('.search-btn');
    if (b) b.focus();
  }
  var mb = document.querySelector('.menu-btn'), nav = document.getElementById('site-nav');
  if (mb && nav) mb.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    mb.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  var sb = document.querySelector('.search-btn');
  if (sb) sb.addEventListener('click', openSearch);
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !document.getElementById('calcBox')) { e.preventDefault(); openSearch(); }
  });
  var hq = document.getElementById('heroQ');
  if (hq) combo(hq, document.getElementById('heroList'));

  // ---------------------------------------------------------------- my tools (saved on this device only)
  function byFile(f) { for (var i = 0; i < IDX.length; i++) if (IDX[i].f === f) return IDX[i]; return null; }
  var FAVK = 'tm-favs', memFavs = null;
  function favs() {
    var a = memFavs;
    if (!a) { try { a = JSON.parse(localStorage.getItem(FAVK) || '[]'); } catch (e) { a = []; } }
    if (!Array.isArray(a)) a = [];
    return a.filter(function (f, i) { return typeof f === 'string' && byFile(f) && a.indexOf(f) === i; }).slice(0, 24);
  }
  function setFavs(a) { memFavs = a; try { localStorage.setItem(FAVK, JSON.stringify(a)); memFavs = null; } catch (e) { /* private mode: kept for this visit */ } drawMy(); }
  function isFav(f) { return favs().indexOf(f) >= 0; }
  var here = decodeURIComponent(location.pathname.split('/').pop() || 'index.html');
  if (here.indexOf('.') < 0) here += '.html';
  function toast(msg) {
    var t = document.querySelector('.tm-toast');
    if (!t) { t = document.createElement('div'); t.className = 'tm-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  var STAR = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  var ph = document.querySelector('.page-head > div');
  var favBtn = null;
  if (ph && byFile(here)) {
    favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-btn';
    ph.appendChild(favBtn);
    favBtn.addEventListener('click', function () {
      var a = favs(), on = a.indexOf(here) >= 0;
      if (on) a.splice(a.indexOf(here), 1); else a.unshift(here);
      setFavs(a);
      toast(on ? 'Removed from My tools' : 'Saved. It now shows under My tools on the home page.');
    });
  }
  var my = document.getElementById('myTools');
  function drawMy() {
    if (favBtn) {
      var on = isFav(here);
      favBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      favBtn.innerHTML = STAR + '<span>' + (on ? 'In My tools' : 'Save to My tools') + '</span>';
    }
    if (!my) return;
    var a = favs();
    my.hidden = !a.length;
    my.innerHTML = a.length ? '<div class="my-head"><b>' + STAR + 'My tools</b><small>Saved on this device</small></div><div class="my-list">' + a.map(function (f) {
      var c = byFile(f);
      return '<span class="my-item"><a class="chip" href="' + f + '">' + esc(c.n) + '</a><button type="button" class="my-x" data-f="' + f + '" aria-label="Remove ' + esc(c.n) + ' from My tools">×</button></span>';
    }).join('') + '</div>' : '';
  }
  if (my) my.addEventListener('click', function (e) {
    var b = e.target.closest('.my-x');
    if (!b) return;
    var a = favs(), f = b.getAttribute('data-f'), c = byFile(f);
    a.splice(a.indexOf(f), 1);
    setFavs(a);
    toast('Removed ' + (c ? c.n : 'it') + ' from My tools');
  });
  window.addEventListener('storage', function (e) { if (e.key === FAVK) drawMy(); });
  drawMy();

  // ---------------------------------------------------------------- dark mode: follows the phone until the button is used
  var root = document.documentElement, tbs = document.querySelectorAll('.theme-btn');
  var sysDark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : !!(sysDark && sysDark.matches); }
  // Switch colours in one step. Cards fade their background over 0.25s while text flips at once,
  // so without this the tools show white text on white cards (or dark on dark) for a moment.
  function instant(fn) {
    root.classList.add('theme-switch'); fn();
    void getComputedStyle(root).color;
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('theme-switch'); }); });
  }
  function paintTheme() {
    var d = isDark();
    [].forEach.call(tbs, function (tb) {
      tb.setAttribute('aria-pressed', d ? 'true' : 'false');
      var sp = tb.querySelector('span');
      if (sp) { sp.textContent = d ? 'Light mode' : 'Dark mode'; tb.removeAttribute('aria-label'); }
      else { tb.setAttribute('aria-label', d ? 'Dark mode is on. Switch to light' : 'Switch to dark mode'); tb.title = d ? 'Light mode' : 'Dark mode'; }
    });
    [].forEach.call(document.querySelectorAll('meta[name=theme-color]'), function (m) {
      if (root.getAttribute('data-theme')) m.content = d ? '#000000' : '#f2f2f7';
      else m.content = /dark/.test(m.media) ? '#000000' : '#f2f2f7';
    });
  }
  [].forEach.call(tbs, function (tb) { tb.addEventListener('click', function () {
    var want = isDark() ? 'light' : 'dark', sys = sysDark && sysDark.matches ? 'dark' : 'light';
    instant(function () {
      // Back to the phone's own setting when the choice matches it, so nobody gets stuck on one look.
      if (want === sys) { root.removeAttribute('data-theme'); try { localStorage.removeItem('tm-theme'); } catch (e) {} }
      else { root.setAttribute('data-theme', want); try { localStorage.setItem('tm-theme', want); } catch (e) {} }
      paintTheme();
    });
    root.dispatchEvent(new CustomEvent('themechange'));
  }); });
  if (sysDark && sysDark.addEventListener) sysDark.addEventListener('change', function () { instant(paintTheme); });
  window.addEventListener('storage', function (e) {
    if (e.key !== 'tm-theme') return;
    instant(function () {
      if (e.newValue === 'dark' || e.newValue === 'light') root.setAttribute('data-theme', e.newValue); else root.removeAttribute('data-theme');
      paintTheme();
    });
  });
  paintTheme();

  window.UI = { shareUrl: shareUrl, linkParams: linkParams, pl: pl, num: num, opt: opt, val: val, radio: radio, months: months, inr: inr, big: big, fmt: fmt, dur: dur, esc: esc,
    stat: stat, stats: stats, verdict: verdict, err: err, valid: valid, table: table, split: split, today: today,
    showWhen: showWhen, register: register, start: start, chart: chart, short: short, years: years };
})();
/* Luxe motion: header shadow, scroll reveal, pointer glow, result flash. Does nothing for reduced-motion users. */
(function () {
  'use strict';
  var root = document.documentElement;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('lx');
  var head = document.querySelector('.site-header');
  function onScroll() { if (head) head.classList.toggle('lx-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    if ('IntersectionObserver' in window) {
      var items = [].slice.call(document.querySelectorAll('.home-cat, .cards .card, .content > h2, .content > p, .mini-calcs > *'));
      var vh = window.innerHeight;
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          var el = e.target; el.classList.remove('lx-hide'); el.classList.add('lx-in'); io.unobserve(el);
        });
      }, { rootMargin: '0px 0px 80px 0px' });
      items.forEach(function (el) {
        if (el.getBoundingClientRect().top < vh) return;
        if (el.classList.contains('card')) { var sib = [].indexOf.call(el.parentNode.children, el); el.style.setProperty('--d', (Math.min(sib, 7) * 0.05) + 's'); }
        el.classList.add('lx-hide'); io.observe(el);
      });
    }
    if (window.matchMedia && matchMedia('(hover: hover)').matches) {
      document.addEventListener('pointermove', function (e) {
        var c = e.target.closest && e.target.closest('.card'); if (!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { passive: true });
    }
    var res = document.querySelector('.tool .results');
    if (res && 'MutationObserver' in window) {
      var last = '', t = 0;
      new MutationObserver(function () {
        var v = res.querySelector('.stats:first-child .stat:first-child .stat-value');
        if (!v || v.textContent === last) return;
        var first = last === ''; last = v.textContent; if (first) return;
        clearTimeout(t); t = setTimeout(function () { v.classList.remove('lx-pulse'); void v.offsetWidth; v.classList.add('lx-pulse'); }, 120);
      }).observe(res, { childList: true, subtree: true, characterData: true });
    }
  });
})();
