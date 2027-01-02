/* Edit PDF on the device: add or replace text, highlight, draw, boxes, signature, images and form filling.
   pdf.js draws the pages, the edits live in an overlay, and pdf-lib writes them into a copy of the file.
   Existing text is never changed in place: "Replace" covers it with a matching colour and writes on top. */
(function () {
  'use strict';
  var root = document.querySelector('.pdftool[data-tool="edit"]');
  if (!root) return;
  var PL = window.PDFLib;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var fileInput = $('.drop input[type=file]'), drop = $('.drop'), status = $('.p-status'), ed = $('.ed'),
    go = $('.p-go'), out = $('.p-out');
  var MAX = 200 * 1024 * 1024, MAX_PAGES = 500, LH = 1.2;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function size(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function say(msg, bad) { status.innerHTML = msg ? '<p class="' + (bad ? 'error' : 'small') + '">' + msg + '</p>' : ''; }
  function base(name) { return name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'document'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var pdfjsP = null;
  function pdfjs() {
    if (!pdfjsP) {
      pdfjsP = import(new URL('vendor/pdf.min.mjs', document.baseURI).href).then(function (m) {
        m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
        return m;
      });
    }
    return pdfjsP;
  }

  // ------------------------------------------------------------------ state
  var FONTS = {
    Helvetica: { css: 'Helvetica, Arial, sans-serif', std: 'Helvetica', bold: 'HelveticaBold', label: 'Sans' },
    Times: { css: '"Times New Roman", Times, serif', std: 'TimesRoman', bold: 'TimesRomanBold', label: 'Serif' },
    Courier: { css: '"Courier New", Courier, monospace', std: 'Courier', bold: 'CourierBold', label: 'Mono' }
  };
  var COLORS = ['#111111', '#1d4ed8', '#c62828', '#15803d', '#ffe14d', '#ffffff'];
  var S = {
    bytes: null, name: '', pdf: null, doc: null, pages: [], items: [], sel: null, tool: 'select',
    color: '#111111', hl: '#ffe14d', size: 14, font: 'Helvetica', bold: false, pen: 2,
    history: [], images: {}, nextId: 1, zoom: 1, form: [], formVals: {}, dirty: false
  };
  var TOOLS = [
    ['select', 'Select', '<path d="M5 3l14 8-6 1.5L10 19z"/>'],
    ['text', 'Add text', '<path d="M5 5h14M12 5v14M9 19h6"/>'],
    ['replace', 'Replace text', '<rect x="3" y="7" width="18" height="10" rx="1"/><path d="M8 10h8M12 10v5"/>'],
    ['highlight', 'Highlight', '<path d="M4 20h9"/><path d="m7 14 8-8 3 3-8 8H7z"/>'],
    ['draw', 'Draw', '<path d="M3 17c3-6 5-6 7-2s4 4 7-3 3-3 4-1"/>'],
    ['box', 'Box', '<rect x="4" y="6" width="16" height="12" rx="1"/>'],
    ['sign', 'Sign', '<path d="M3 17c2 0 3-6 5-6s1 6 3 6 2-3 4-3 2 3 6 3"/><path d="M3 21h18"/>'],
    ['image', 'Image', '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>']
  ];
  var HINT = {
    select: 'Tap an edit to select it. Drag to move it, or use the corner handle to resize.',
    text: 'Tap where the new text should go, then type.',
    replace: 'Drag a box over the words to change. It is covered with the page colour, then type the new words.',
    highlight: 'Drag over the text to highlight it.',
    draw: 'Draw with your finger or mouse.',
    box: 'Drag to draw a box.',
    sign: '', image: ''
  };
  function svg(p) { return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }

  // ------------------------------------------------------------------ loading
  function takeFile(files) {
    var f = Array.prototype.filter.call(files, function (x) { return /\.pdf$/i.test(x.name) || x.type === 'application/pdf'; })[0];
    if (!f) return say('Choose a PDF file.', true);
    if (f.size > MAX) return say('This PDF is over 200 MB, which is too much to edit in a phone browser.', true);
    if (S.dirty && !window.confirm('Open a new PDF? Your unsaved edits on this one will be lost.')) return;
    say('Opening ' + esc(f.name) + '…');
    out.innerHTML = '';
    f.arrayBuffer().then(function (b) {
      var bytes = new Uint8Array(b);
      return PL.PDFDocument.load(bytes, { updateMetadata: false }).catch(function (e) {
        throw new Error(/encrypt/i.test(String(e && e.message)) ? esc(f.name) + ' is password-protected. Remove the password first, then try again.' :
          esc(f.name) + ' could not be read. It may be damaged or not a real PDF.');
      }).then(function (doc) {
        if (doc.getPageCount() > MAX_PAGES) throw new Error('This PDF has ' + doc.getPageCount() + ' pages. The editor handles up to ' + MAX_PAGES + '. Split it first, then edit the part you need.');
        return pdfjs().then(function (m) {
          return m.getDocument({ data: bytes.slice(0), isEvalSupported: false, enableXfa: false }).promise;
        }).then(function (pdf) {
          var ps = [];
          for (var i = 1; i <= pdf.numPages; i++) ps.push(pdf.getPage(i));
          return Promise.all(ps).then(function (pages) { return { doc: doc, pdf: pdf, pages: pages, bytes: bytes }; });
        });
      });
    }).then(function (r) {
      if (S.pdf) S.pdf.destroy();
      S.bytes = r.bytes; S.name = f.name; S.doc = r.doc; S.pdf = r.pdf;
      S.items = []; S.history = []; S.images = {}; S.sel = null; S.dirty = false; S.formVals = {};
      S.zoom = 1;
      S.pages = r.pages.map(function (p, i) { return { i: i, page: p, view: p.getViewport({ scale: 1 }) }; });
      say('');
      root.classList.add('has-files');
      $('.drop b').textContent = f.name;
      $('.drop small').textContent = S.pages.length + (S.pages.length > 1 ? ' pages' : ' page') + ' · ' + size(f.size) + ' · tap to open another';
      buildEditor();
      buildForm();
      setTool('select');
    }).catch(function (e) { say(e.message || 'Something went wrong while opening the file.', true); });
  }
  fileInput.addEventListener('change', function () { takeFile(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) takeFile(e.dataTransfer.files); });

  // ------------------------------------------------------------------ editor shell
  var bar, wrapPages, hint, imgInput, io;
  function buildEditor() {
    ed.hidden = false;
    ed.innerHTML =
      '<div class="ed-bar" role="toolbar" aria-label="Editing tools">' +
      '<div class="ed-tools">' + TOOLS.map(function (t) {
        return '<button type="button" class="ed-t" data-tool="' + t[0] + '" aria-pressed="false">' + svg(t[2]) + '<span>' + t[1] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="ed-props">' +
      '<span class="ed-colors" role="group" aria-label="Colour">' + COLORS.map(function (c) {
        return '<button type="button" class="ed-c" data-color="' + c + '" style="--sw:' + c + '" aria-label="Colour ' + c + '" aria-pressed="false"></button>';
      }).join('') + '</span>' +
      '<label class="ed-sel"><span class="sr">Text size</span><select class="ed-size" aria-label="Text size">' +
      [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map(function (n) { return '<option value="' + n + '"' + (n === 14 ? ' selected' : '') + '>' + n + ' pt</option>'; }).join('') +
      '</select></label>' +
      '<label class="ed-sel"><span class="sr">Font</span><select class="ed-font" aria-label="Font">' +
      Object.keys(FONTS).map(function (k) { return '<option value="' + k + '">' + FONTS[k].label + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="ed-b ed-bold" aria-pressed="false" aria-label="Bold"><b>B</b></button>' +
      '<span class="ed-gap"></span>' +
      '<button type="button" class="ed-b ed-zo" aria-label="Zoom out" title="Zoom out">\u2212</button>' +
      '<button type="button" class="ed-b ed-zi" aria-label="Zoom in" title="Zoom in">+</button>' +
      '<button type="button" class="ed-b ed-undo" aria-label="Undo" title="Undo">' + svg('<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>') + '</button>' +
      '<button type="button" class="ed-b ed-del" aria-label="Delete selected" title="Delete selected">' + svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>') + '</button>' +
      '</div></div>' +
      '<p class="ed-hint small" aria-live="polite"></p>' +
      '<div class="ed-pages"></div>' +
      '<input type="file" class="ed-img" accept="image/png,image/jpeg,image/webp" hidden>';
    bar = $('.ed-bar'); wrapPages = $('.ed-pages'); hint = $('.ed-hint'); imgInput = $('.ed-img');
    var head = document.querySelector('.site-header');
    root.style.setProperty('--ed-top', (head ? head.offsetHeight : 0) + 'px');

    wrapPages.innerHTML = S.pages.map(function (p) {
      return '<div class="ed-page" data-p="' + p.i + '"><canvas></canvas><div class="ed-ov"></div><span class="ed-pn">' + (p.i + 1) + ' / ' + S.pages.length + '</span></div>';
    }).join('');
    S.pages.forEach(function (p) {
      p.el = wrapPages.children[p.i];
      p.canvas = p.el.querySelector('canvas');
      p.ov = p.el.querySelector('.ed-ov');
      p.rendered = 0;
      overlayEvents(p);
    });
    layout();
    if (io) io.disconnect();
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) paint(S.pages[+e.target.getAttribute('data-p')]); });
    }, { rootMargin: '600px 0px' });
    S.pages.forEach(function (p) { io.observe(p.el); });

    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-tool')) return setTool(b.getAttribute('data-tool'));
      if (b.hasAttribute('data-color')) return setColor(b.getAttribute('data-color'));
      if (b.classList.contains('ed-undo')) return undo();
      if (b.classList.contains('ed-del')) return removeSel();
      if (b.classList.contains('ed-zi') || b.classList.contains('ed-zo')) return zoom(b.classList.contains('ed-zi') ? 1.5 : 1 / 1.5);
      if (b.classList.contains('ed-bold')) { S.bold = !S.bold; applyProp('bold', S.bold); syncBar(); }
    });
    $('.ed-size').addEventListener('change', function () { S.size = +this.value; applyProp('size', S.size); });
    $('.ed-font').addEventListener('change', function () { S.font = this.value; applyProp('font', S.font); });
    imgInput.addEventListener('change', function () { if (imgInput.files[0]) addImageFile(imgInput.files[0]); imgInput.value = ''; });
  }

  function zoom(f) {
    var z = clamp(S.zoom * f, 1, 4);
    if (Math.abs(z - S.zoom) < 0.01) return;
    var p = visiblePage(), r = p.el.getBoundingClientRect(), rel = (window.innerHeight / 2 - r.top) / r.height;
    S.zoom = z < 1.05 ? 1 : z;
    wrapPages.classList.toggle('zoomed', S.zoom > 1);
    layout(true);
    var r2 = p.el.getBoundingClientRect();
    window.scrollBy(0, r2.top + rel * r2.height - window.innerHeight / 2);
    syncBar();
  }
  var lastW = 0, lastZ = 1;
  function layout(force) {
    var avail = Math.min(wrapPages.clientWidth || 320, 980);
    if (!force && Math.abs(avail - lastW) < 2 && lastZ === S.zoom && S.pages[0] && S.pages[0].scale) return;
    lastW = avail; lastZ = S.zoom;
    avail *= S.zoom;
    S.pages.forEach(function (p) {
      p.scale = avail / p.view.width;
      p.el.style.width = Math.round(p.view.width * p.scale) + 'px';
      p.el.style.height = Math.round(p.view.height * p.scale) + 'px';
      p.rendered = 0;
    });
    S.items.forEach(drawItem);
    S.pages.forEach(function (p) {
      var r = p.el.getBoundingClientRect();
      if (r.bottom > -600 && r.top < window.innerHeight + 600) paint(p);
    });
  }
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (S.pages.length) layout(); }, 200); });

  var paintQ = Promise.resolve();
  function paint(p) {
    var want = p.scale * Math.min(window.devicePixelRatio || 1, 2);
    var maxPx = 16e6; if (p.view.width * p.view.height * want * want > maxPx) want = Math.sqrt(maxPx / (p.view.width * p.view.height));
    if (p.rendered === want) return;
    p.rendered = want;
    paintQ = paintQ.then(function () {
      if (p.rendered !== want) return;
      var v = p.page.getViewport({ scale: want });
      var c = document.createElement('canvas');
      c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
      return p.page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise.then(function () {
        if (p.rendered !== want) return;
        p.canvas.width = c.width; p.canvas.height = c.height;
        p.canvas.getContext('2d').drawImage(c, 0, 0);
      });
    }).catch(function () { p.rendered = 0; });
  }

  function setTool(t) {
    if (t === 'sign') return openSign();
    if (t === 'image') return imgInput.click();
    S.tool = t;
    if (t !== 'select') select(null);
    root.setAttribute('data-mode', t);
    hint.textContent = HINT[t] || '';
    syncBar();
  }
  function syncBar() {
    if (!bar) return;
    var it = S.sel && byId(S.sel);
    bar.querySelectorAll('.ed-t').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tool') === S.tool)); });
    var col = it ? it.color : (S.tool === 'highlight' ? S.hl : S.color);
    bar.querySelectorAll('.ed-c').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === col)); });
    var textish = it ? it.type === 'text' : /text|replace/.test(S.tool);
    $('.ed-size').value = String(it && it.type === 'text' ? it.size : S.size);
    $('.ed-font').value = it && it.type === 'text' ? it.font : S.font;
    $('.ed-bold').setAttribute('aria-pressed', String(it && it.type === 'text' ? !!it.bold : S.bold));
    bar.classList.toggle('no-text', !textish);
    $('.ed-undo').disabled = !S.history.length;
    $('.ed-del').disabled = !it;
    $('.ed-zo').disabled = S.zoom <= 1; $('.ed-zi').disabled = S.zoom >= 4;
    go.disabled = !(S.items.length || Object.keys(S.formVals).length);
  }
  function setColor(c) {
    if (S.tool === 'highlight' && !S.sel) S.hl = c; else S.color = c;
    var it = S.sel && byId(S.sel);
    if (it && it.type !== 'img') { if (it.type === 'hl') S.hl = c; applyProp('color', c); }
    syncBar();
  }
  function applyProp(k, v) {
    var it = S.sel && byId(S.sel);
    if (!it) return;
    if ((k === 'size' || k === 'font' || k === 'bold') && it.type !== 'text') return;
    if (it[k] === v) return;
    snap(); it[k] = v; drawItem(it); changed();
  }

  // ------------------------------------------------------------------ items
  function byId(id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i]; return null; }
  function snap() {
    S.history.push(JSON.stringify(S.items, skipEl));
    if (S.history.length > 80) S.history.shift();
  }
  function changed() { S.dirty = true; out.innerHTML = ''; syncBar(); }
  function undo() {
    if (!S.history.length) return;
    var prev = JSON.parse(S.history.pop());
    S.items.forEach(function (it) { if (it.el) it.el.remove(); });
    S.items = prev; S.sel = null;
    S.items.forEach(drawItem);
    changed();
  }
  function add(it) {
    snap();
    it.id = S.nextId++;
    S.items.push(it);
    drawItem(it);
    changed();
    return it;
  }
  function removeSel() {
    var it = S.sel && byId(S.sel);
    if (!it) return;
    snap();
    if (it.el) it.el.remove();
    S.items.splice(S.items.indexOf(it), 1);
    S.sel = null;
    changed();
  }
  function select(id) {
    if (S.sel === id) return;
    var old = S.sel && byId(S.sel);
    S.sel = id;
    if (old) {
      if (old.type === 'text' && !old.text.trim() && old.el) { // drop empty text boxes
        old.el.remove(); S.items.splice(S.items.indexOf(old), 1);
        if (S.history.length) S.history.pop();
      } else drawItem(old);
    }
    var it = id && byId(id);
    if (it) drawItem(it);
    syncBar();
  }

  function css(el, it, p) {
    var s = p.scale;
    el.style.left = it.x * s + 'px'; el.style.top = it.y * s + 'px';
    el.style.width = it.w * s + 'px'; el.style.height = it.h * s + 'px';
  }
  var HANDLES = '<button type="button" class="ed-h ed-move" aria-label="Move" tabindex="-1"></button>' +
    '<button type="button" class="ed-h ed-x" aria-label="Delete" tabindex="-1">✕</button>' +
    '<button type="button" class="ed-h ed-rs" aria-label="Resize" tabindex="-1"></button>';

  function drawItem(it) {
    var p = S.pages[it.page];
    if (!p || !p.ov) return;
    var el = it.el;
    if (!el || !el.isConnected || el.parentNode !== p.ov) {
      if (el) el.remove();
      el = it.el = document.createElement('div');
      el.className = 'ed-it ed-' + it.type;
      el.setAttribute('data-id', it.id);
      if (it.type === 'text') {
        var ta = document.createElement('textarea');
        ta.setAttribute('aria-label', 'Text');
        ta.spellcheck = false; ta.rows = 1;
        ta.value = it.text;
        ta.addEventListener('focus', function () { if (S.tool !== 'select') setTool('select'); select(it.id); ta.dataset.before = it.text; });
        ta.addEventListener('input', function () { it.text = ta.value; grow(it, ta, p); changed(); });
        ta.addEventListener('blur', function () {
          if (ta.dataset.before !== undefined && ta.dataset.before !== it.text) { // one undo step per edit
            var now = it.text; it.text = ta.dataset.before; snap(); it.text = now;
          }
          delete ta.dataset.before;
        });
        el.appendChild(ta);
      } else if (it.type === 'ink') {
        el.innerHTML = '<svg><path fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      } else if (it.type === 'img') {
        var im = document.createElement('img');
        im.alt = ''; im.draggable = false; im.src = S.images[it.img].url;
        el.appendChild(im);
      }
      el.insertAdjacentHTML('beforeend', HANDLES);
      p.ov.appendChild(el);
    }
    var s = p.scale;
    el.classList.toggle('sel', S.sel === it.id);
    if (it.type === 'ink') {
      var b = inkBox(it);
      it.x = b.x; it.y = b.y; it.w = b.w; it.h = b.h;
      css(el, it, p);
      var sv = el.querySelector('svg'), path = sv.querySelector('path');
      sv.setAttribute('viewBox', [b.x, b.y, b.w, b.h].join(' '));
      path.setAttribute('d', inkPath(it.pts, 1, function (x, y) { return [x, y]; }));
      path.setAttribute('stroke', it.color);
      path.setAttribute('stroke-width', it.pen);
      return;
    }
    css(el, it, p);
    if (it.type === 'text') {
      var ta2 = el.querySelector('textarea');
      if (ta2.value !== it.text) ta2.value = it.text;
      ta2.style.fontSize = it.size * s + 'px';
      ta2.style.fontFamily = FONTS[it.font].css;
      ta2.style.fontWeight = it.bold ? '700' : '400';
      ta2.style.color = it.color;
      el.style.background = it.bg || 'transparent';
      grow(it, ta2, p);
    } else if (it.type === 'hl') {
      el.style.background = it.color;
    } else if (it.type === 'box') {
      el.style.borderColor = it.color;
      el.style.borderWidth = Math.max(1, it.bw * s) + 'px';
    }
  }
  function grow(it, ta, p) {
    ta.style.height = 'auto';
    var need = ta.scrollHeight / p.scale;
    var min = it.minH || it.size * LH;
    it.h = Math.max(min, need);
    ta.style.height = '';
    it.el.style.height = it.h * p.scale + 'px';
  }
  function inkBox(it) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, pad = it.pen;
    it.pts.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
  }
  function inkPath(pts, _s, f) {
    if (!pts.length) return '';
    var a = f(pts[0][0], pts[0][1]), d = 'M' + a[0].toFixed(2) + ' ' + a[1].toFixed(2);
    if (pts.length === 1) return d + ' L' + (a[0] + 0.01).toFixed(2) + ' ' + a[1].toFixed(2);
    for (var i = 1; i < pts.length; i++) { var q = f(pts[i][0], pts[i][1]); d += ' L' + q[0].toFixed(2) + ' ' + q[1].toFixed(2); }
    return d;
  }

  // ------------------------------------------------------------------ pointer handling
  function pt(p, e) {
    var r = p.ov.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / p.scale, 0, p.view.width), clamp((e.clientY - r.top) / p.scale, 0, p.view.height)];
  }
  function overlayEvents(p) {
    var ov = p.ov, drag = null;
    ov.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var itEl = e.target.closest('.ed-it');
      if (S.tool === 'select' || (itEl && e.target.classList.contains('ed-h'))) {
        if (!itEl) { select(null); return; }
        var it = byId(+itEl.getAttribute('data-id'));
        if (!it) return;
        if (e.target.classList.contains('ed-x')) { e.preventDefault(); select(it.id); removeSel(); return; }
        var isText = it.type === 'text' && e.target.tagName === 'TEXTAREA';
        if (isText && S.sel === it.id) return; // typing or placing the caret
        select(it.id);
        if (isText) return; // let the textarea take focus; move it with the handle
        e.preventDefault();
        drag = { kind: e.target.classList.contains('ed-rs') ? 'resize' : 'move', it: it, start: pt(p, e), orig: JSON.stringify(it, skipEl), moved: false };
        ov.setPointerCapture(e.pointerId);
        return;
      }
      e.preventDefault();
      var a = pt(p, e);
      if (S.tool === 'text') {
        var w = Math.min(Math.max(120, p.view.width * 0.4), p.view.width - a[0] - 4);
        var it2 = add({ type: 'text', page: p.i, x: a[0], y: Math.max(0, a[1] - S.size * 0.6), w: Math.max(w, 40), h: S.size * LH, text: '', size: S.size, font: S.font, bold: S.bold, color: S.color, bg: null });
        setTool('select'); select(it2.id); focusText(it2);
        return;
      }
      drag = { kind: S.tool, start: a, pts: [a] };
      if (S.tool === 'draw') {
        drag.live = add({ type: 'ink', page: p.i, pts: [a], color: S.color, pen: S.pen, x: 0, y: 0, w: 0, h: 0 });
      } else {
        drag.ghost = document.createElement('div');
        drag.ghost.className = 'ed-ghost ed-g-' + S.tool;
        ov.appendChild(drag.ghost);
      }
      ov.setPointerCapture(e.pointerId);
    });
    ov.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var a = pt(p, e), s = p.scale;
      if (drag.kind === 'move' || drag.kind === 'resize') {
        var it = drag.it, o = JSON.parse(drag.orig), dx = a[0] - drag.start[0], dy = a[1] - drag.start[1];
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 1.5) return;
        if (!drag.moved) { snap(); drag.moved = true; }
        if (drag.kind === 'move') {
          if (it.type === 'ink') { it.pts = o.pts.map(function (q) { return [q[0] + dx, q[1] + dy]; }); }
          else { it.x = clamp(o.x + dx, -o.w * 0.5, p.view.width - o.w * 0.5); it.y = clamp(o.y + dy, -o.h * 0.5, p.view.height - o.h * 0.5); }
        } else {
          var w = Math.max(12, o.w + dx), h = Math.max(8, o.h + dy);
          if (it.type === 'img') h = w * o.h / o.w;
          if (it.type === 'ink') {
            var k = Math.max(0.1, w / o.w);
            it.pts = o.pts.map(function (q) { return [o.x + (q[0] - o.x) * k, o.y + (q[1] - o.y) * k]; });
          } else { it.w = w; it.h = h; if (it.type === 'text') it.minH = h; }
        }
        drawItem(it); changed();
        return;
      }
      if (drag.kind === 'draw') {
        var last = drag.pts[drag.pts.length - 1];
        if (Math.abs(a[0] - last[0]) + Math.abs(a[1] - last[1]) < 0.8) return;
        drag.pts.push(a); drag.live.pts = drag.pts; drawItem(drag.live);
        return;
      }
      var x = Math.min(a[0], drag.start[0]), y = Math.min(a[1], drag.start[1]);
      drag.rect = { x: x, y: y, w: Math.abs(a[0] - drag.start[0]), h: Math.abs(a[1] - drag.start[1]) };
      var g = drag.ghost.style;
      g.left = x * s + 'px'; g.top = y * s + 'px'; g.width = drag.rect.w * s + 'px'; g.height = drag.rect.h * s + 'px';
    });
    function end() {
      if (!drag) return;
      var d = drag; drag = null;
      if (d.ghost) d.ghost.remove();
      if (d.kind === 'move' || d.kind === 'resize') {
        if (d.it.type === 'text' && !d.moved && d.kind === 'move') focusText(d.it);
        return;
      }
      if (d.kind === 'draw') return;
      var r = d.rect;
      if (!r || r.w < 4 || r.h < 3) return;
      if (d.kind === 'highlight') add({ type: 'hl', page: p.i, x: r.x, y: r.y, w: r.w, h: r.h, color: S.hl });
      else if (d.kind === 'box') add({ type: 'box', page: p.i, x: r.x, y: r.y, w: r.w, h: r.h, color: S.color, bw: 2 });
      else if (d.kind === 'replace') {
        var sz = clamp(Math.round(r.h * 0.74), 6, 72);
        var it = add({ type: 'text', page: p.i, x: r.x, y: r.y, w: r.w, h: r.h, minH: r.h, text: '', size: sz, font: S.font, bold: S.bold, color: S.color, bg: sample(p, r) });
        setTool('select'); select(it.id); focusText(it);
      }
    }
    ov.addEventListener('pointerup', end);
    ov.addEventListener('pointercancel', end);
  }
  function skipEl(k, v) { return k === 'el' ? undefined : v; }
  function focusText(it) {
    var f = function () { var ta = it.el && it.el.querySelector('textarea'); if (ta && document.activeElement !== ta) ta.focus(); };
    f(); setTimeout(f, 0);
  }

  // The colour around the edge of the box, so a cover matches coloured paper or a shaded table cell.
  function sample(p, r) {
    try {
      var c = p.canvas, k = c.width / (p.view.width * p.scale), s = p.scale * k;
      var x0 = Math.max(0, Math.floor(r.x * s) - 2), y0 = Math.max(0, Math.floor(r.y * s) - 2);
      var w = Math.min(c.width - x0, Math.ceil(r.w * s) + 4), h = Math.min(c.height - y0, Math.ceil(r.h * s) + 4);
      if (w < 2 || h < 2) return '#ffffff';
      var d = c.getContext('2d').getImageData(x0, y0, w, h).data, R = [], G = [], B = [];
      function at(x, y) { var i = (y * w + x) * 4; if (d[i + 3] < 10) { R.push(255); G.push(255); B.push(255); } else { R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); } }
      for (var x = 0; x < w; x++) { at(x, 0); at(x, h - 1); }
      for (var y = 1; y < h - 1; y++) { at(0, y); at(w - 1, y); }
      function med(a) { a.sort(function (m, n) { return m - n; }); return a[a.length >> 1]; }
      return '#' + [med(R), med(G), med(B)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    } catch (e) { return '#ffffff'; }
  }

  document.addEventListener('keydown', function (e) {
    if (!S.pages.length || ed.hidden) return;
    var typing = /TEXTAREA|INPUT|SELECT/.test((document.activeElement || {}).tagName || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && S.sel) { e.preventDefault(); removeSel(); }
    else if (e.key === 'Escape') { select(null); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  });

  // ------------------------------------------------------------------ images and signatures
  function visiblePage() {
    var best = S.pages[0], bestA = -1, vh = window.innerHeight;
    S.pages.forEach(function (p) {
      var r = p.el.getBoundingClientRect(), a = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (a > bestA) { bestA = a; best = p; }
    });
    return best;
  }
  function placeImage(png, w0, h0, widthPt) {
    var key = 'im' + S.nextId;
    S.images[key] = { bytes: png.bytes, type: png.type, url: URL.createObjectURL(new Blob([png.bytes], { type: png.type === 'png' ? 'image/png' : 'image/jpeg' })) };
    var p = visiblePage();
    var w = Math.min(widthPt, p.view.width * 0.8), h = w * h0 / w0;
    if (h > p.view.height * 0.8) { h = p.view.height * 0.8; w = h * w0 / h0; }
    var r = p.el.getBoundingClientRect(), midY = clamp((window.innerHeight / 2 - r.top) / p.scale, h / 2, p.view.height - h / 2);
    var it = add({ type: 'img', page: p.i, img: key, x: (p.view.width - w) / 2, y: midY - h / 2, w: w, h: h });
    setTool('select'); select(it.id);
  }
  function canvasBytes(c, type) {
    return new Promise(function (ok) {
      c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok({ bytes: new Uint8Array(ab), type: type }); }); }, type === 'png' ? 'image/png' : 'image/jpeg', 0.92);
    });
  }
  function addImageFile(f) {
    say('Adding ' + esc(f.name) + '…');
    var done = function (src, w, h, close) {
      var k = Math.min(1, 2400 / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      if (close) close();
      var png = /png|webp/.test(f.type);
      return canvasBytes(c, png ? 'png' : 'jpg').then(function (b) { say(''); placeImage(b, c.width, c.height, 200); });
    };
    var fail = function () { say(esc(f.name) + ' could not be opened. Use a JPG or PNG image.', true); };
    if (window.createImageBitmap) {
      createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (bm) { return done(bm, bm.width, bm.height, function () { bm.close(); }); }).catch(fail);
    } else {
      var im = new Image(), u = URL.createObjectURL(f);
      im.onload = function () { done(im, im.naturalWidth, im.naturalHeight).then(function () { URL.revokeObjectURL(u); }); };
      im.onerror = fail; im.src = u;
    }
  }

  var dlg;
  function openSign() {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'ed-dlg';
      dlg.innerHTML = '<form method="dialog">' +
        '<h2>Your signature</h2>' +
        '<span class="radio-row ed-tabs"><label><input type="radio" name="sgMode" value="draw" checked> Draw</label><label><input type="radio" name="sgMode" value="type"> Type</label></span>' +
        '<div class="sg-draw"><canvas class="sg-pad" width="1200" height="400" aria-label="Draw your signature here"></canvas><small>Sign with your finger or mouse.</small></div>' +
        '<div class="sg-type" hidden><input type="text" class="sg-name" maxlength="40" placeholder="Type your name" aria-label="Your name"><div class="sg-prev"></div></div>' +
        '<span class="radio-row ed-ink"><label><input type="radio" name="sgInk" value="#111111" checked> Black</label><label><input type="radio" name="sgInk" value="#1d3fa8"> Blue</label></span>' +
        '<div class="p-row"><button type="button" class="btn ghost sg-clear">Clear</button><button type="button" class="btn ghost sg-cancel">Cancel</button><button type="button" class="btn sg-ok">Add signature</button></div>' +
        '</form>';
      document.body.appendChild(dlg);
      var pad = dlg.querySelector('.sg-pad'), ctx = pad.getContext('2d'), drawing = false, lastP, inked = false;
      function ink() { var v = dlg.querySelector('input[name=sgInk]:checked'); return v ? v.value : '#111111'; }
      function pp(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }
      pad.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; lastP = pp(e); pad.setPointerCapture(e.pointerId); dot(lastP); });
      pad.addEventListener('pointermove', function (e) {
        if (!drawing) return;
        var q = pp(e);
        ctx.strokeStyle = ink(); ctx.lineWidth = 6; ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(lastP[0], lastP[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
        lastP = q; inked = true;
      });
      function dot(q) { ctx.fillStyle = ink(); ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, 7); ctx.fill(); inked = true; }
      ['pointerup', 'pointercancel'].forEach(function (ev) { pad.addEventListener(ev, function () { drawing = false; }); });
      var nameIn = dlg.querySelector('.sg-name'), prev = dlg.querySelector('.sg-prev');
      var SIGFONT = '"Segoe Script", "Brush Script MT", "Snell Roundhand", "Apple Chancery", cursive';
      function showPrev() { prev.textContent = nameIn.value || 'Your name'; prev.style.fontFamily = SIGFONT; prev.style.color = ink(); }
      nameIn.addEventListener('input', showPrev);
      dlg.addEventListener('change', function (e) {
        if (e.target.name === 'sgMode') {
          var t = e.target.value === 'type';
          dlg.querySelector('.sg-draw').hidden = t; dlg.querySelector('.sg-type').hidden = !t;
          if (t) { showPrev(); nameIn.focus(); }
        }
        if (e.target.name === 'sgInk') showPrev();
      });
      dlg.querySelector('.sg-clear').addEventListener('click', function () { ctx.clearRect(0, 0, pad.width, pad.height); inked = false; nameIn.value = ''; showPrev(); });
      dlg.querySelector('.sg-cancel').addEventListener('click', function () { dlg.close(); });
      dlg.querySelector('.sg-ok').addEventListener('click', function () {
        var typed = !dlg.querySelector('.sg-type').hidden, src;
        if (typed) {
          if (!nameIn.value.trim()) { nameIn.focus(); return; }
          src = document.createElement('canvas'); src.width = 1600; src.height = 400;
          var x = src.getContext('2d'); x.fillStyle = ink(); x.textBaseline = 'middle';
          var fs = 200; x.font = fs + 'px ' + SIGFONT;
          while (x.measureText(nameIn.value).width > 1500 && fs > 40) { fs -= 10; x.font = fs + 'px ' + SIGFONT; }
          x.fillText(nameIn.value, 40, 200);
        } else {
          if (!inked) return;
          src = pad;
        }
        var t = trim(src);
        if (!t) return;
        canvasBytes(t, 'png').then(function (b) { dlg.close(); placeImage(b, t.width, t.height, 150); });
      });
    }
    dlg.querySelector('.sg-clear').click();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function trim(c) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (var y = 0; y < c.height; y += 2) for (var x = 0; x < c.width; x += 2) {
      if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    var pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
    var o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }

  // ------------------------------------------------------------------ form fields
  function buildForm() {
    var box = $('.ed-form');
    if (!box) { box = document.createElement('div'); box.className = 'ed-form'; ed.appendChild(box); }
    box.innerHTML = ''; box.hidden = true; S.form = [];
    var fields;
    try { fields = S.doc.getForm().getFields(); } catch (e) { return; }
    var html = [];
    fields.slice(0, 300).forEach(function (f, i) {
      var kind = f.constructor && f.constructor.name, name = f.getName(), label = esc(name.split('.').pop().replace(/[_\[\]0-9]+$/g, '').replace(/[_]+/g, ' ').trim() || name);
      try { if (f.isReadOnly && f.isReadOnly()) return; } catch (e) { /* ignore */ }
      var id = 'edf' + i, row = '';
      if (f instanceof PL.PDFTextField) {
        var v = ''; try { v = f.getText() || ''; } catch (e) { /* ignore */ }
        var multi = false; try { multi = f.isMultiline(); } catch (e) { /* ignore */ }
        row = '<label class="field" for="' + id + '"><span>' + label + '</span>' + (multi ? '<textarea id="' + id + '" rows="3">' + esc(v) + '</textarea>' : '<span class="input-row"><input id="' + id + '" type="text" value="' + esc(v) + '"></span>') + '</label>';
      } else if (f instanceof PL.PDFCheckBox) {
        var on = false; try { on = f.isChecked(); } catch (e) { /* ignore */ }
        row = '<label class="ed-check" for="' + id + '"><input id="' + id + '" type="checkbox"' + (on ? ' checked' : '') + '> ' + label + '</label>';
      } else if (f instanceof PL.PDFDropdown || f instanceof PL.PDFOptionList || f instanceof PL.PDFRadioGroup) {
        var opts = [], cur = '';
        try { opts = f.getOptions(); } catch (e) { /* ignore */ }
        try { cur = f instanceof PL.PDFRadioGroup ? (f.getSelected() || '') : ((f.getSelected() || [])[0] || ''); } catch (e) { /* ignore */ }
        if (!opts.length) return;
        row = '<label class="field" for="' + id + '"><span>' + label + '</span><select id="' + id + '"><option value="">Not chosen</option>' +
          opts.map(function (o) { return '<option' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>';
      } else return;
      S.form.push({ id: id, field: f, kind: kind });
      html.push(row);
    });
    if (!html.length) return;
    box.hidden = false;
    box.innerHTML = '<h2>Fill in the form</h2><p class="small">This PDF has ' + html.length + ' form field' + (html.length > 1 ? 's' : '') + '. Fill them here and they are saved into the PDF, which stays fillable.</p>' + html.join('');
    box.addEventListener('input', formChange); box.addEventListener('change', formChange);
  }
  function formChange(e) {
    var id = e.target.id;
    if (!id) return;
    S.formVals[id] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    changed();
  }

  // ------------------------------------------------------------------ saving
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return PL.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }
  function wrap(text, font, size, width, measure) {
    var lines = [];
    String(text).replace(/\r/g, '').split('\n').forEach(function (para) {
      var words = para.split(/( +)/), line = '';
      words.forEach(function (w) {
        var t = line + w;
        if (line && measure(t.replace(/ +$/, '')) > width && w.trim()) {
          lines.push(line.replace(/ +$/, ''));
          // very long words are broken by character
          while (measure(w) > width && w.length > 1) {
            var k = w.length; while (k > 1 && measure(w.slice(0, k)) > width) k--;
            lines.push(w.slice(0, k)); w = w.slice(k);
          }
          line = w;
        } else line = t;
      });
      lines.push(line.replace(/ +$/, ''));
    });
    return lines;
  }
  function textToCanvas(it) {
    var k = 4, c = document.createElement('canvas');
    c.width = Math.ceil(it.w * k); c.height = Math.ceil(it.h * k);
    var x = c.getContext('2d');
    if (it.bg) { x.fillStyle = it.bg; x.fillRect(0, 0, c.width, c.height); }
    x.font = (it.bold ? '700 ' : '400 ') + it.size * k + 'px ' + FONTS[it.font].css;
    x.fillStyle = it.color; x.textBaseline = 'alphabetic';
    var lines = wrap(it.text, null, it.size, it.w - 4, function (t) { return x.measureText(t).width / k; });
    lines.forEach(function (l, i) { x.fillText(l, 2 * k, (i * LH + 0.95 + (LH - 1) / 2) * it.size * k); });
    return c;
  }

  go.addEventListener('click', function () {
    var active = document.activeElement; if (active && active.blur) active.blur();
    go.disabled = true; out.innerHTML = ''; say('Saving your PDF…');
    save().then(function (blob) {
      var url = URL.createObjectURL(blob), name = base(S.name) + '-edited.pdf';
      say('');
      out.innerHTML = '<p class="p-done">Done. Your edited PDF is ready.</p><div class="p-links"><a class="btn p-dl" href="' + url + '" download="' + esc(name) + '">Download ' + esc(name) + ' <small>' + size(blob.size) + '</small></a></div>' +
        '<p class="p-private">Made on your device. Your file was not uploaded anywhere.</p>';
      S.dirty = false;
      var a = out.querySelector('.p-dl'); if (a) a.focus();
    }).catch(function (e) {
      say(e && e.userMsg ? e.userMsg : 'The PDF could not be saved. ' + esc(String(e && e.message || e).slice(0, 160)), true);
    }).then(function () { syncBar(); });
  });

  function save() {
    return PL.PDFDocument.load(S.bytes, { updateMetadata: false }).then(function (doc) {
      var fonts = {}, embedded = {}, jobs = Promise.resolve();
      function font(it) {
        var k = it.bold ? FONTS[it.font].bold : FONTS[it.font].std;
        if (!fonts[k]) fonts[k] = doc.embedFont(PL.StandardFonts[k]);
        return fonts[k];
      }
      function embedImg(key) {
        if (!embedded[key]) { var im = S.images[key]; embedded[key] = im.type === 'png' ? doc.embedPng(im.bytes) : doc.embedJpg(im.bytes); }
        return embedded[key];
      }
      S.items.forEach(function (it) {
        jobs = jobs.then(function () { return drawOne(doc, it, font, embedImg); });
      });
      return jobs.then(function () { return fillForm(doc); }).then(function () { return doc.save(); });
    }).then(function (bytes) { return new Blob([bytes], { type: 'application/pdf' }); });
  }

  function drawOne(doc, it, font, embedImg) {
    var p = S.pages[it.page], page = doc.getPage(it.page), vp = p.view, R = vp.rotation || 0;
    var P = function (x, y) { return vp.convertToPdfPoint(x, y); };
    var rect = function (x, y, w, h) {
      var a = P(x, y), b = P(x + w, y + h);
      return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) };
    };
    var imageAt = function (img, x, y, w, h) {
      var a = P(x, y + h); // bottom-left corner as seen on screen
      page.drawImage(img, { x: a[0], y: a[1], width: w, height: h, rotate: PL.degrees(R) });
    };
    if (it.type === 'hl') {
      var r = rect(it.x, it.y, it.w, it.h);
      r.color = hexRgb(it.color); r.opacity = 0.4; r.blendMode = PL.BlendMode.Multiply;
      page.drawRectangle(r); return;
    }
    if (it.type === 'box') {
      var b = rect(it.x, it.y, it.w, it.h);
      b.borderColor = hexRgb(it.color); b.borderWidth = it.bw;
      page.drawRectangle(b); return;
    }
    if (it.type === 'ink') {
      var d = inkPath(it.pts, 1, function (x, y) { var q = P(x, y); return [q[0], -q[1]]; });
      page.drawSvgPath(d, { x: 0, y: 0, borderColor: hexRgb(it.color), borderWidth: it.pen, borderLineCap: PL.LineCapStyle.Round });
      return;
    }
    if (it.type === 'img') {
      return embedImg(it.img).then(function (img) { imageAt(img, it.x, it.y, it.w, it.h); });
    }
    if (it.type === 'text') {
      if (!it.text.trim() && !it.bg) return;
      return font(it).then(function (f) {
        var ok = true;
        try { f.encodeText(it.text.replace(/\n/g, ' ')); } catch (e) { ok = false; }
        if (!ok) { // characters such as ₹ or Hindi are not in the built-in PDF fonts, so this box becomes a picture
          var c = textToCanvas(it);
          return canvasBytes(c, 'png').then(function (pb) { return doc.embedPng(pb.bytes); }).then(function (img) { imageAt(img, it.x, it.y, it.w, it.h); });
        }
        if (it.bg) { var br = rect(it.x, it.y, it.w, it.h); br.color = hexRgb(it.bg); page.drawRectangle(br); }
        var lines = wrap(it.text, f, it.size, it.w - 4, function (t) { return f.widthOfTextAtSize(t, it.size); });
        lines.forEach(function (l, i) {
          if (!l) return;
          var a = P(it.x + 2, it.y + (i * LH + 0.95 + (LH - 1) / 2) * it.size);
          page.drawText(l, { x: a[0], y: a[1], size: it.size, font: f, color: hexRgb(it.color), rotate: PL.degrees(R) });
        });
      });
    }
  }

  function fillForm(doc) {
    var ids = Object.keys(S.formVals);
    if (!ids.length) return;
    var form = doc.getForm(), bad = [];
    S.form.forEach(function (fm) {
      if (!(fm.id in S.formVals)) return;
      var v = S.formVals[fm.id], f;
      try { f = form.getField(fm.field.getName()); } catch (e) { return; }
      try {
        if (f instanceof PL.PDFTextField) f.setText(v || undefined);
        else if (f instanceof PL.PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
        else if (f instanceof PL.PDFRadioGroup) { if (v) f.select(v); else f.clear(); }
        else if (f instanceof PL.PDFDropdown || f instanceof PL.PDFOptionList) { if (v) f.select(v); else f.clear(); }
      } catch (e) { bad.push(fm.field.getName()); }
    });
    try { form.deleteXFA(); } catch (e) { /* no XFA */ }
    try { form.updateFieldAppearances(); } catch (e) {
      var err = new Error('appearance');
      err.userMsg = 'One of the form answers has a character, such as ₹ or Hindi, that this form\u2019s font cannot show. Write Rs instead of ₹, or add that text with Add text.';
      throw err;
    }
    if (bad.length) {
      var e2 = new Error('fields'); e2.userMsg = 'These form fields would not take the value: ' + esc(bad.slice(0, 5).join(', ')) + '.'; throw e2;
    }
  }

  window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
