/* Trip and group expense splitter. People, what each paid, who shared it, then the fewest payments that settle everyone.
   Works in paise so the totals always add up. The trip is kept on this device only (localStorage). */
(function () {
  'use strict';
  var root = document.querySelector('.tripsplit');
  if (!root) return;
  var KEY = 'tmTrip', MAXP = 30, MAXE = 200;
  var $ = function (s) { return root.querySelector(s); };
  var pList = $('.ts-people'), eList = $('.ts-exp'), out = $('.ts-out');
  var state = load() || fresh();

  function fresh() { return { people: ['', '', ''], exp: [{ what: '', amt: '', by: 0, among: null }] }; }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.people) && Array.isArray(s.exp) && s.people.length) return s;
    } catch (e) { /* private mode or bad data */ }
    return null;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* full or blocked: still works for this visit */ } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function names() {
    var seen = {};
    return state.people.map(function (p, i) {
      var n = String(p || '').trim().slice(0, 30) || 'Person ' + (i + 1), k = n.toLowerCase();
      seen[k] = (seen[k] || 0) + 1;
      return seen[k] > 1 ? n + ' (' + seen[k] + ')' : n;
    });
  }
  function rs(paise) {
    var r = Math.abs(paise) / 100;
    return '\u20b9' + r.toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function paise(v) {
    var x = parseFloat(String(v).replace(/[,\s\u20b9]/g, ''));
    return isFinite(x) && x > 0 ? Math.round(x * 100) : 0;
  }
  function among(e) { return (e.among || state.people.map(function (_, i) { return i; })).filter(function (i) { return i < state.people.length; }); }

  // ---------------------------------------------------------------- draw the lists
  function drawPeople() {
    pList.innerHTML = state.people.map(function (p, i) {
      return '<li><input type="text" maxlength="30" autocomplete="off" autocapitalize="words" enterkeyhint="next" data-p="' + i + '" value="' + esc(p) + '" placeholder="Person ' + (i + 1) + '" aria-label="Name of person ' + (i + 1) + '">' +
        (state.people.length > 2 ? '<button type="button" class="ts-x" data-rm-p="' + i + '" aria-label="Remove ' + esc(names()[i]) + '">\u00d7</button>' : '') + '</li>';
    }).join('');
    $('.ts-add-p').disabled = state.people.length >= MAXP;
  }
  function drawExp() {
    var nm = names();
    eList.innerHTML = state.exp.map(function (e, i) {
      var sel = among(e);
      return '<li class="ts-e"><div class="ts-e-top">' +
        '<input type="text" maxlength="40" data-e="' + i + '" data-k="what" value="' + esc(e.what) + '" placeholder="What was it? (hotel, cab, dinner)" aria-label="What expense ' + (i + 1) + ' was for">' +
        '<span class="input-row money"><span class="prefix">\u20b9</span><input type="number" inputmode="decimal" min="0" step="any" data-e="' + i + '" data-k="amt" value="' + esc(e.amt) + '" placeholder="0" aria-label="Amount of expense ' + (i + 1) + '"></span>' +
        '<button type="button" class="ts-x" data-rm-e="' + i + '" aria-label="Remove expense ' + (i + 1) + '">\u00d7</button></div>' +
        '<label class="ts-by"><span>Paid by</span><select data-e="' + i + '" data-k="by">' + nm.map(function (n, j) {
          return '<option value="' + j + '"' + (j === e.by ? ' selected' : '') + '>' + esc(n) + '</option>';
        }).join('') + '</select></label>' +
        '<fieldset class="ts-among"><legend>Split between</legend><span class="chip-row">' + nm.map(function (n, j) {
          return '<label class="chip"><input type="checkbox" data-e="' + i + '" data-j="' + j + '"' + (sel.indexOf(j) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>';
        }).join('') + '</span></fieldset></li>';
    }).join('');
    $('.ts-add-e').disabled = state.exp.length >= MAXE;
  }

  // ---------------------------------------------------------------- the maths
  function work() {
    var n = state.people.length, paid = new Array(n).fill(0), owe = new Array(n).fill(0), total = 0, count = 0, bad = [];
    state.exp.forEach(function (e, i) {
      var a = paise(e.amt), who = among(e);
      if (!a) return;
      if (!who.length) { bad.push(i); return; }
      var by = e.by < n ? e.by : 0;
      paid[by] += a; total += a; count++;
      // Equal shares in paise; the odd paise go to the first few people so the sum is exact.
      var each = Math.floor(a / who.length), left = a - each * who.length;
      who.forEach(function (j, k) { owe[j] += each + (k < left ? 1 : 0); });
    });
    var bal = paid.map(function (p, i) { return p - owe[i]; });
    // Fewest payments in practice: the person who owes most pays the person owed most, until all are square.
    var cr = [], dr = [], pay = [];
    bal.forEach(function (b, i) { if (b > 0) cr.push({ i: i, a: b }); else if (b < 0) dr.push({ i: i, a: -b }); });
    cr.sort(function (x, y) { return y.a - x.a; }); dr.sort(function (x, y) { return y.a - x.a; });
    var c = 0, d = 0;
    while (c < cr.length && d < dr.length) {
      var m = Math.min(cr[c].a, dr[d].a);
      pay.push({ from: dr[d].i, to: cr[c].i, a: m });
      cr[c].a -= m; dr[d].a -= m;
      if (!cr[c].a) c++;
      if (!dr[d].a) d++;
    }
    return { paid: paid, owe: owe, bal: bal, total: total, count: count, pay: pay, bad: bad };
  }
  function summary(r) {
    var nm = names(), lines = ['Trip total: ' + rs(r.total) + ' (' + r.count + (r.count === 1 ? ' expense)' : ' expenses)')];
    if (!r.pay.length) lines.push('Everyone is square. Nobody owes anything.');
    else { lines.push('To settle up:'); r.pay.forEach(function (p) { lines.push(nm[p.from] + ' pays ' + nm[p.to] + ' ' + rs(p.a)); }); }
    lines.push('', 'Split on toolmasala.com/trip-expense-splitter.html');
    return lines.join('\n');
  }
  function drawOut() {
    var r = work(), nm = names(), html = '';
    if (r.bad.length) html += '<p class="error">Expense ' + r.bad.map(function (i) { return i + 1; }).join(', ') + ' has nobody ticked under Split between, so it isn\u2019t counted.</p>';
    if (!r.count) { out.innerHTML = html + '<p class="small">Type an amount for at least one expense to see who pays whom.</p>'; return; }
    html += window.UI.stats([window.UI.stat('Trip total', rs(r.total), r.count + (r.count === 1 ? ' expense' : ' expenses')),
      window.UI.stat('Payments to settle', String(r.pay.length))]);
    html += r.pay.length ? '<ol class="ts-pay">' + r.pay.map(function (p) {
      return '<li><b>' + esc(nm[p.from]) + '</b><span class="ts-arrow" aria-hidden="true">\u2192</span><b>' + esc(nm[p.to]) + '</b><span class="ts-amt">' + rs(p.a) + '</span><span class="sr-only">' + esc(nm[p.from]) + ' pays ' + esc(nm[p.to]) + ' ' + rs(p.a) + '</span></li>';
    }).join('') + '</ol>' : '<p class="answer">Everyone is square. Nobody owes anything.</p>';
    html += '<details class="schedule"><summary>What each person paid and owes</summary>' + window.UI.table(['Person', 'Paid', 'Share', 'Gets back or pays'],
      nm.map(function (n, i) {
        var b = r.bal[i];
        return [esc(n), rs(r.paid[i]), rs(r.owe[i]), b > 0 ? 'Gets back ' + rs(b) : b < 0 ? 'Pays ' + rs(b) : 'Square'];
      }), 'left-1') + '</details>';
    html += '<div class="ts-actions"><button type="button" class="btn" data-act="wa">Send on WhatsApp</button><button type="button" class="btn ghost" data-act="copy">Copy summary</button></div>';
    out.innerHTML = html;
  }
  function redraw(all) { if (all) { drawPeople(); drawExp(); } drawOut(); save(); }

  // ---------------------------------------------------------------- events
  root.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.hasAttribute('data-p')) { state.people[+t.dataset.p] = t.value; drawOut(); save(); refreshNames(); return; }
    if (t.dataset.k === 'what' || t.dataset.k === 'amt') { state.exp[+t.dataset.e][t.dataset.k] = t.value; drawOut(); save(); }
  });
  // Names show in the Paid by and Split between lists: update their text without rebuilding, so typing keeps focus.
  function refreshNames() {
    var nm = names();
    eList.querySelectorAll('select[data-k=by]').forEach(function (s) { Array.prototype.forEach.call(s.options, function (o, j) { o.textContent = nm[j]; }); });
    eList.querySelectorAll('input[data-j]').forEach(function (c) { c.parentNode.lastChild.textContent = ' ' + nm[+c.dataset.j]; });
  }
  root.addEventListener('change', function (ev) {
    var t = ev.target, e = state.exp[+t.dataset.e];
    if (!e) return;
    if (t.dataset.k === 'by') { e.by = +t.value; redraw(); }
    else if (t.hasAttribute('data-j')) {
      var cur = among(e), j = +t.dataset.j;
      cur = t.checked ? cur.concat(j) : cur.filter(function (x) { return x !== j; });
      cur.sort(function (a, b) { return a - b; });
      e.among = cur.length === state.people.length ? null : cur;
      redraw();
    }
  });
  var clearArmed = null;
  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-rm-p')) removePerson(+b.dataset.rmP);
    else if (b.hasAttribute('data-rm-e')) { state.exp.splice(+b.dataset.rmE, 1); if (!state.exp.length) state.exp.push({ what: '', amt: '', by: 0, among: null }); redraw(true); }
    else if (b.classList.contains('ts-add-p')) addPerson();
    else if (b.classList.contains('ts-add-e')) addExp();
    else if (b.dataset.act === 'copy') copy(b);
    else if (b.dataset.act === 'wa') window.open('https://wa.me/?text=' + encodeURIComponent(summary(work())), '_blank', 'noopener');
    else if (b.classList.contains('ts-clear')) {
      if (clearArmed) { clearTimeout(clearArmed); clearArmed = null; state = fresh(); b.textContent = 'Start a new trip'; redraw(true); pList.querySelector('input').focus(); }
      else { b.textContent = 'Tap again to clear everything'; clearArmed = setTimeout(function () { clearArmed = null; b.textContent = 'Start a new trip'; }, 4000); }
    }
  });
  function addPerson() {
    if (state.people.length >= MAXP) return;
    var i = state.people.length;
    state.people.push('');
    // Anyone already sharing everything keeps sharing everything, so the new person joins existing expenses only if they were split with all.
    state.exp.forEach(function (e) { if (e.among) e.among = e.among.slice(); });
    redraw(true);
    pList.querySelector('[data-p="' + i + '"]').focus();
  }
  function removePerson(i) {
    if (state.people.length <= 2) return;
    var used = state.exp.some(function (e) { return paise(e.amt) && e.by === i; });
    if (used && !confirmOnce(i)) return;
    state.people.splice(i, 1);
    state.exp.forEach(function (e) {
      if (e.by === i) e.by = 0; else if (e.by > i) e.by--;
      if (e.among) e.among = e.among.filter(function (x) { return x !== i; }).map(function (x) { return x > i ? x - 1 : x; });
      if (e.among && e.among.length === state.people.length) e.among = null;
    });
    redraw(true);
  }
  var armedP = null;
  function confirmOnce(i) {
    if (armedP === i) { armedP = null; return true; }
    armedP = i;
    var btn = pList.querySelector('[data-rm-p="' + i + '"]');
    if (btn) { btn.textContent = 'Remove?'; btn.classList.add('ts-armed'); }
    setTimeout(function () { if (armedP === i) { armedP = null; drawPeople(); } }, 4000);
    return false;
  }
  function addExp() {
    if (state.exp.length >= MAXE) return;
    var last = state.exp[state.exp.length - 1];
    state.exp.push({ what: '', amt: '', by: last ? last.by : 0, among: last && last.among ? last.among.slice() : null });
    redraw(true);
    var inputs = eList.querySelectorAll('input[data-k=what]');
    inputs[inputs.length - 1].focus();
  }
  function copy(b) {
    var text = summary(work());
    var done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy summary'; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { b.textContent = 'Couldn\u2019t copy'; }
      ta.remove();
    }
  }
  redraw(true);
  // for tests
  window.TripSplit = { work: work, state: function () { return state; }, summary: function () { return summary(work()); } };
})();
