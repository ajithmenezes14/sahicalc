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
    ['edit', 'Edit text', '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'],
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
    edit: 'Tap any line of text on the page, then type to change it. Dashed boxes show the text you can edit.',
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
          return m.getDocument({ data: bytes.slice(0), isEvalSupported: false, enableXfa: false, fontExtraProperties: true }).promise;
        }).then(function (pdf) {
          var ps = [];
          for (var i = 1; i <= pdf.numPages; i++) ps.push(pdf.getPage(i));
          return Promise.all(ps).then(function (pages) { return { doc: doc, pdf: pdf, pages: pages, bytes: bytes }; });
        });
      });
    }).then(function (r) {
      if (S.pdf) { try { (S.pdf.loadingTask || S.pdf).destroy(); } catch (e) { /* already closed */ } }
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
      setTool('edit');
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
    S.pages.forEach(function (p) { if (p.runs) showRuns(p); });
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
    if (t === 'edit') S.pages.forEach(showRuns);
  }
  function syncBar() {
    if (!bar) return;
    var it = S.sel && byId(S.sel);
    bar.querySelectorAll('.ed-t').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tool') === S.tool)); });
    var col = it ? it.color : (S.tool === 'highlight' ? S.hl : S.color);
    bar.querySelectorAll('.ed-c').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === col)); });
    var textish = it ? it.type === 'text' : /text|replace|edit/.test(S.tool);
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
    snap(); it[k] = v; if (k === 'font' || k === 'bold') { delete it.ff; it.italic = false; } drawItem(it); changed();
  }

  // ------------------------------------------------------------------ items
  function byId(id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i]; return null; }
  function snap() {
    S.history.push(JSON.stringify(S.items, skipEl));
    if (S.history.length > 80) S.history.shift();
  }
  function changed() { S.dirty = true; out.innerHTML = ''; syncBar(); if (S.tool === 'edit') S.pages.forEach(function (p) { if (p.runs) showRuns(p); }); }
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
      el.className = 'ed-it ed-' + it.type + (it.line ? ' ed-line' : '');
      el.setAttribute('data-id', it.id);
      if (it.type === 'text') {
        var ta = document.createElement('textarea');
        ta.setAttribute('aria-label', 'Text');
        ta.spellcheck = false; ta.rows = 1;
        ta.value = it.text;
        ta.addEventListener('focus', function () { if (S.tool !== 'select' && S.tool !== 'edit') setTool('select'); select(it.id); ta.dataset.before = it.text; });
        ta.addEventListener('input', function () { it.text = ta.value; grow(it, ta, p); changed(); checkFont(it); });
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
      ta2.style.fontFamily = ffCss(it);
      ta2.style.fontWeight = it.ff && it.ff.kind === 'pdf' ? '400' : it.bold ? '700' : '400';
      ta2.style.fontStyle = it.italic && !(it.ff && it.ff.kind === 'pdf') ? 'italic' : 'normal';
      ta2.style.color = it.color;
      el.style.background = it.bg || 'transparent';
      // Put the typed line on the same baseline the saved PDF uses, whatever the font's own spacing.
      ta2.style.position = 'relative';
      ta2.style.padding = '0 ' + 2 * s + 'px'; // the saved PDF starts the text 2 points in
      ta2.style.top = (0.95 + (LH - 1) / 2 - baseAt(ta2.style.fontStyle + ' ' + ta2.style.fontWeight + ' 100px ' + ta2.style.fontFamily)) * it.size * s + 'px';
      grow(it, ta2, p);
    } else if (it.type === 'hl') {
      el.style.background = it.color;
    } else if (it.type === 'box') {
      el.style.borderColor = it.color;
      el.style.borderWidth = Math.max(1, it.bw * s) + 'px';
    }
  }
  var mctx = document.createElement('canvas').getContext('2d');
  function lineWidth(it) {
    mctx.font = (it.italic ? 'italic ' : '') + (it.bold && !(it.ff && it.ff.kind === 'pdf') ? '700 ' : '400 ') + '100px ' + ffCss(it);
    var m = 0;
    it.text.split('\n').forEach(function (l) { m = Math.max(m, mctx.measureText(l).width / 100 * it.size); });
    return m + 6;
  }
  // Where the browser draws the first baseline inside a line of height LH, as a share of the font size.
  var baseCache = {};
  function baseAt(font) {
    if (baseCache[font] !== undefined) return baseCache[font];
    var d = document.createElement('div'), sp = document.createElement('span');
    d.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;margin:0;padding:0;border:0';
    d.style.font = font; d.style.lineHeight = String(LH);
    sp.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    d.appendChild(document.createTextNode('Hg')); d.appendChild(sp);
    document.body.appendChild(d);
    var b = (sp.getBoundingClientRect().top - d.getBoundingClientRect().top) / 100;
    d.remove();
    if (!(b > 0 && b < LH)) b = 0.95 + (LH - 1) / 2;
    try { if (document.fonts && document.fonts.check(font)) baseCache[font] = b; } catch (e) { }
    return b;
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () {
    S.items.forEach(function (it) { if (it.type === 'text' && it.el && it.el.isConnected) drawItem(it); });
  });
  function grow(it, ta, p) {
    if (it.line) { it.w = Math.max(it.w0 || it.w, lineWidth(it)); it.el.style.width = it.w * p.scale + 'px'; }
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
      if (S.tool === 'select' || (S.tool === 'edit' && itEl) || (itEl && e.target.classList.contains('ed-h'))) {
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
      if (S.tool === 'edit') { if (!itEl) select(null); return; } // a tap (click) edits, a swipe still scrolls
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
          } else { it.w = w; it.h = h; if (it.type === 'text') it.minH = h; if (it.line) it.w0 = w; }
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
        hiRes(p).then(function (hc) { var b = sample(p, r, hc); if (b !== it.bg) { it.bg = b; drawItem(it); } });
      }
    }
    ov.addEventListener('click', function (e) {
      if (S.tool !== 'edit' || e.target.closest('.ed-it')) return;
      editAt(p, pt(p, e));
    });
    ov.addEventListener('pointerup', end);
    ov.addEventListener('pointercancel', end);
  }
  function skipEl(k, v) { return k === 'el' ? undefined : v; }
  function focusText(it) {
    var f = function () { var ta = it.el && it.el.querySelector('textarea'); if (ta && document.activeElement !== ta) ta.focus(); };
    f(); setTimeout(f, 0);
  }

  // ------------------------------------------------------------------ editing the text already on the page
  // pdf.js reports each piece of text with its position and size. Pieces on the same line that sit close
  // together become one editable run. Editing a run covers it with the page colour and puts a text box
  // with the same words, size, font style and colour exactly on top.
  function runsFor(p) {
    if (!p.runsP) {
      p.runsP = Promise.all([pdfjs(), p.page.getTextContent()]).then(function (r) {
        var U = r[0].Util, tc = r[1], vt = p.view.transform, bits = [];
        tc.items.forEach(function (t) {
          if (!t.str || !t.str.trim()) return;
          var m = U.transform(vt, t.transform);
          if (Math.abs(m[1]) > 1e-3 || Math.abs(m[2]) > 1e-3 || m[0] <= 0 || m[3] >= 0) return; // rotated text
          var sz = Math.abs(m[3]);
          if (sz < 3) return;
          var st = tc.styles[t.fontName] || {}, name = '';
          try { if (p.page.commonObjs.has(t.fontName)) name = p.page.commonObjs.get(t.fontName).name || ''; } catch (e) { name = ''; }
          var w = t.width * (p.view.scale || 1);
          bits.push({ x: m[4], y: m[5], sz: sz, w: w, s: t.str, fam: (st.fontFamily || '') + ' ' + name, name: name, fontName: t.fontName });
        });
        bits.sort(function (a, b) { return Math.abs(a.y - b.y) < Math.min(a.sz, b.sz) * 0.3 ? a.x - b.x : a.y - b.y; });
        var runs = [], cur = null;
        bits.forEach(function (b) {
          if (cur && Math.abs(b.y - cur.y) < Math.min(b.sz, cur.sz) * 0.3 && b.x - (cur.x + cur.w) < cur.sz * 0.9 && b.x - (cur.x + cur.w) > -cur.sz * 0.5 &&
              Math.abs(b.sz - cur.sz) < cur.sz * 0.25) {
            var gap = b.x - (cur.x + cur.w);
            cur.s += (gap > cur.sz * 0.12 && !/\s$/.test(cur.s) && !/^\s/.test(b.s) ? ' ' : '') + b.s;
            cur.w = b.x + b.w - cur.x;
            if (!cur.name) cur.name = b.name;
            return;
          }
          cur = { x: b.x, y: b.y, sz: b.sz, w: b.w, s: b.s, fam: b.fam, name: b.name, fontName: b.fontName };
          runs.push(cur);
        });
        runs.forEach(function (r, i) {
          r.key = p.i + ':' + i;
          r.s = r.s.replace(/\s+/g, ' ').trim();
          r.top = r.y - r.sz * 0.95; r.h = r.sz * 1.25;
        });
        p.runs = runs.filter(function (r) { return r.s; });
        return p.runs;
      }).catch(function () { p.runs = []; return p.runs; });
    }
    return p.runsP;
  }
  function showRuns(p) {
    runsFor(p).then(function (runs) {
      if (!p.ov) return;
      var box = p.ov.querySelector('.ed-runs');
      if (!box) { box = document.createElement('div'); box.className = 'ed-runs'; p.ov.insertBefore(box, p.ov.firstChild); }
      var used = {};
      S.items.forEach(function (it) { if (it.run) used[it.run] = 1; });
      var s = p.scale;
      box.innerHTML = runs.map(function (r) {
        return used[r.key] ? '' : '<i style="left:' + (r.x - 1) * s + 'px;top:' + r.top * s + 'px;width:' + (r.w + 2) * s + 'px;height:' + r.h * s + 'px"></i>';
      }).join('');
      if (S.tool === 'edit' && p.i === 0 && !runs.length && S.pages.every(function (q) { return !q.runs || !q.runs.length; })) {
        hint.textContent = 'No editable text found yet. If this PDF is a scan or a photo, its words are a picture: use Replace text to cover them and type new ones.';
      }
    });
  }
  // ---- fonts for edited lines
  // First choice: the font stored inside the PDF, when it holds every letter typed. PDFs usually keep only
  // the letters they use, so a new letter switches the line to a look-alike font with the same letter widths.
  var FC = {}, fkP = null;
  var ALIKE = {
    sans: { f: 'LiberationSans', st: ['Regular', 'Bold', 'Italic', 'BoldItalic'], font: 'Helvetica' },
    serif: { f: 'LiberationSerif', st: ['Regular', 'Bold', 'Italic', 'BoldItalic'], font: 'Times' },
    mono: { f: 'LiberationMono', st: ['Regular', 'Bold'], font: 'Courier' },
    calibri: { f: 'Carlito', st: ['Regular', 'Bold', 'Italic', 'BoldItalic'], font: 'Helvetica' },
    cambria: { f: 'Caladea', st: ['Regular', 'Bold'], font: 'Times' }
  };
  var STD14 = {
    sans: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'],
    serif: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'],
    mono: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique']
  };
  function norm(n) { return String(n || '').replace(/^\/?([A-Z]{6}\+)?/, '').replace(/[\s_,-]/g, '').toLowerCase(); }
  function famOf(name, hint) {
    var f = (name + ' ' + (hint || '')).toLowerCase();
    if (/calibri|carlito/.test(f)) return 'calibri';
    if (/cambria|caladea/.test(f)) return 'cambria';
    if (/courier|mono|consol|menlo/.test(f)) return 'mono';
    if (/arial|helvet|sans|verdana|segoe|roboto|tahoma|arimo|lato|inter/.test(f)) return 'sans';
    if (/times|serif|georgia|garamond|book|minion|palatino|tinos/.test(f)) return 'serif';
    return 'sans';
  }
  function styleOf(name) {
    var n = String(name || '').toLowerCase();
    return { bold: /bold|black|heavy|semibold|demi/.test(n), italic: /italic|oblique/.test(n) };
  }
  function fontkit() {
    if (!fkP) fkP = new Promise(function (ok, no) {
      if (window.fontkit) return ok(window.fontkit);
      var sc = document.createElement('script');
      sc.src = new URL('vendor/fontkit.min.js', document.baseURI).href;
      sc.onload = function () { ok(window.fontkit); }; sc.onerror = no;
      document.head.appendChild(sc);
    });
    return fkP;
  }
  // Reads font bytes with fontkit and registers the font with the browser, so the text box shows it.
  function useFont(key, bytesP) {
    if (!FC[key]) FC[key] = Promise.all([fontkit(), bytesP]).then(function (r) {
      if (!r[1]) return null;
      var fk; try { fk = r[0].create(r[1]); } catch (e) { return null; }
      if (!fk || !fk.characterSet || !fk.characterSet.length) return null;
      var family = 'tmf-' + key.replace(/[^\w-]/g, '');
      var face = new FontFace(family, r[1]);
      return face.load().then(function (f) { document.fonts.add(f); return { fk: fk, family: family, bytes: r[1] }; }, function () { return null; });
    }).catch(function () { return null; });
    return FC[key];
  }
  function covers(F, text) {
    if (!F) return false;
    for (var i = 0; i < text.length; i++) {
      var c = text.codePointAt(i); if (c > 0xffff) i++;
      if (c === 10) continue;
      if (!F.fk.hasGlyphForCodePoint(c)) return false;
    }
    return true;
  }
  function alikeKey(fam, st) {
    var A = ALIKE[fam] || ALIKE.sans, want = st.bold && st.italic ? 'BoldItalic' : st.bold ? 'Bold' : st.italic ? 'Italic' : 'Regular';
    if (A.st.indexOf(want) < 0) want = st.bold ? 'Bold' : 'Regular';
    return A.f + '-' + want;
  }
  function alikeFont(key) {
    return useFont(key, fetch(new URL('vendor/fonts/' + key + '.ttf', document.baseURI).href).then(function (r) {
      return r.ok ? r.arrayBuffer().then(function (b) { return new Uint8Array(b); }) : null;
    }));
  }
  // The font program stored in the PDF under this name, if the browser and pdf-lib can use it.
  function pdfFontBytes(pi, name) {
    try {
      var page = S.doc.getPage(pi), res = page.node.Resources(), PN = PL.PDFName;
      var fd = res && res.lookup(PN.of('Font')); if (!fd) return { none: true };
      var want = norm(name), found = null;
      fd.entries().forEach(function (e) {
        if (found) return;
        var f = S.doc.context.lookup(e[1]); if (!f || !f.lookup) return;
        var bf = f.lookup(PN.of('BaseFont')); if (!bf || norm(bf.toString()) !== want) return;
        var sub = String(f.lookup(PN.of('Subtype')) || ''), desc = f;
        if (/Type0/.test(sub)) { var arr = f.lookup(PN.of('DescendantFonts')); desc = arr && S.doc.context.lookup(arr.get(0)); }
        var d = desc && desc.lookup(PN.of('FontDescriptor'));
        if (!d) { found = { std: true }; return; }
        var ff = d.lookup(PN.of('FontFile2'));
        if (!ff) { ff = d.lookup(PN.of('FontFile3')); if (ff && !/OpenType/.test(String(ff.dict.lookup(PN.of('Subtype')) || ''))) ff = null; }
        if (!ff) { found = { none: true }; return; }
        found = { bytes: PL.decodePDFRawStream(ff).decode() };
      });
      return found || { none: true };
    } catch (e) { return { none: true }; }
  }
  function fontName(p, r) {
    try { if (r.fontName && p.page.commonObjs.has(r.fontName)) return p.page.commonObjs.get(r.fontName).name || ''; } catch (e) { /* not loaded */ }
    return '';
  }
  // Picks the font for a line: the PDF's own, the standard PDF font it names, or a look-alike.
  function fontFor(p, r, text) {
    var name = fontName(p, r);
    var st = styleOf(name), fam = famOf(name, r.fam), A = ALIKE[fam];
    var base = { font: A.font, bold: st.bold, italic: st.italic, name: name.replace(/^[A-Z]{6}\+/, '') };
    var alike = function () {
      var k = alikeKey(fam, st);
      return alikeFont(k).then(function (F) { base.ff = F ? { kind: 'alike', key: k, family: F.family, label: k.replace(/-.*/, '') } : null; return base; });
    };
    var src = name ? pdfFontBytes(p.i, name) : { none: true };
    if (src.std && STD14[fam]) {
      // A standard PDF font (Helvetica, Times, Courier) that the file names but does not carry.
      var stdName = STD14[fam][(st.bold ? 1 : 0) + (st.italic ? 2 : 0)];
      return alike().then(function (b) { if (b.ff) { b.ff.kind = 'std'; b.ff.std = stdName; b.ff.label = base.name || stdName; } return b; });
    }
    if (src.bytes) {
      var key = 'pdf' + p.i + '-' + norm(name);
      return useFont(key, Promise.resolve(src.bytes)).then(function (F) {
        if (F && covers(F, text)) { base.ff = { kind: 'pdf', key: key, family: F.family, label: base.name, fam: fam }; return base; }
        return alike();
      });
    }
    return alike();
  }
  function ffCss(it) { return it.ff ? '"' + it.ff.family + '", ' + FONTS[it.font].css : FONTS[it.font].css; }
  // While typing: if the PDF's own font lacks a letter, move the line to the look-alike font.
  function checkFont(it) {
    if (!it.ff || it.ff.kind !== 'pdf' || !FC[it.ff.key]) return;
    FC[it.ff.key].then(function (F) {
      if (covers(F, it.text)) return;
      var k = alikeKey(it.ff.fam || famOf(it.ff.label), { bold: it.bold, italic: it.italic });
      alikeFont(k).then(function (A) {
        if (!A || !it.ff || it.ff.kind !== 'pdf') return;
        it.ff = { kind: 'alike', key: k, family: A.family, label: k.replace(/-.*/, '') };
        drawItem(it);
        hint.textContent = 'This PDF only stores the letters it already uses, so this line now uses ' + it.ff.label + ', a font with the same letter widths.';
      });
    });
  }
  function ffReady(it) { return it.ff && FC[it.ff.key] ? FC[it.ff.key] : Promise.resolve(null); }
  // A sharp copy of the page, so text colour is read from the middle of the letters, not their soft edges.
  function hiRes(p) {
    if (!p.hiP) {
      var k = Math.min(4, 2400 / p.view.width), v = p.page.getViewport({ scale: k }), c = document.createElement('canvas');
      c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
      p.hiP = p.page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise.then(function () { return c; }, function () { p.hiP = null; return p.canvas; });
    }
    return p.hiP;
  }
  function inkColor(p, r, bg, c) {
    try {
      c = c || p.canvas; var s = c.width / p.view.width;
      var x0 = Math.max(0, Math.floor(r.x * s)), y0 = Math.max(0, Math.floor((r.y - r.sz * 0.75) * s));
      var w = Math.min(c.width - x0, Math.ceil(r.w * s)), h = Math.min(c.height - y0, Math.ceil(r.sz * 0.75 * s));
      if (w < 1 || h < 1) return '#111111';
      var d = c.getContext('2d').getImageData(x0, y0, w, h).data;
      var B = [parseInt(bg.slice(1, 3), 16), parseInt(bg.slice(3, 5), 16), parseInt(bg.slice(5, 7), 16)], best = 0, col = null;
      for (var i = 0; i < d.length; i += 4) {
        var dist = Math.abs(d[i] - B[0]) + Math.abs(d[i + 1] - B[1]) + Math.abs(d[i + 2] - B[2]);
        if (dist > best) { best = dist; col = [d[i], d[i + 1], d[i + 2]]; }
      }
      if (!col || best < 90) return '#111111';
      return '#' + col.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    } catch (e) { return '#111111'; }
  }
  function editAt(p, a) {
    runsFor(p).then(function (runs) {
      var hit = null, pad = 2;
      runs.forEach(function (r) {
        if (a[0] >= r.x - pad && a[0] <= r.x + r.w + pad && a[1] >= r.top - pad && a[1] <= r.top + r.h + pad) {
          if (!hit || r.w < hit.w) hit = r;
        }
      });
      if (!hit) { hint.textContent = runs.length ? 'Tap right on the words you want to change.' : 'No editable text on this page. If it is a scan or a page turned sideways, use Replace text to cover words and type new ones.'; return; }
      for (var i = 0; i < S.items.length; i++) if (S.items[i].run === hit.key) { select(S.items[i].id); focusText(S.items[i]); return; }
      var rect = { x: hit.x - 1, y: hit.top, w: hit.w + 2, h: hit.h };
      var bg, size = Math.round(hit.sz * 10) / 10, col;
      hint.textContent = 'Matching the font…';
      hiRes(p).then(function (hc) { bg = sample(p, rect, hc); col = inkColor(p, hit, bg, hc); return fontFor(p, hit, hit.s); }).then(function (fo) {
        for (var j = 0; j < S.items.length; j++) if (S.items[j].run === hit.key) return;
        var it = add({ type: 'text', line: true, run: hit.key, page: p.i, x: hit.x - 2, y: hit.y - 1.05 * size, w: hit.w + 4, w0: hit.w + 4,
          h: hit.h, minH: 1.3 * size, text: hit.s, size: size, font: fo.font, bold: fo.bold, italic: fo.italic, ff: fo.ff, color: col, bg: bg });
        select(it.id); focusText(it);
        var ta = it.el && it.el.querySelector('textarea');
        if (ta) { ta.setSelectionRange(ta.value.length, ta.value.length); setTimeout(function () { if (!ta.selectionStart && !ta.selectionEnd) ta.setSelectionRange(ta.value.length, ta.value.length); }, 0); }
        hint.textContent = (fo.ff ? 'Font: ' + fo.ff.label + (fo.ff.kind === 'alike' ? ' (look-alike of ' + (fo.name || 'the original') + ')' : '') + '. ' : '') +
          'Type to change the words. Tap another line to edit it.';
      });
    });
  }

  // The colour around the edge of the box, so a cover matches coloured paper or a shaded table cell.
  function sample(p, r, c) {
    try {
      c = c || p.canvas; var s = c.width / p.view.width;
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
    x.font = (it.italic ? 'italic ' : '') + (it.bold && !(it.ff && it.ff.kind === 'pdf') ? '700 ' : '400 ') + it.size * k + 'px ' + ffCss(it);
    x.fillStyle = it.color; x.textBaseline = 'alphabetic';
    var lines = it.line ? it.text.split('\n') : wrap(it.text, null, it.size, it.w - 4, function (t) { return x.measureText(t).width / k; });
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

  // ---- removing the old words of edited lines
  // Each edited line is covered with its background colour. Where the page's own drawing instructions can be read
  // safely, the old words are also taken out of the page, so search and copy find only the new text. Anything
  // this code cannot read for certain is left as it was, and the cover still hides it.
  var STRIP_WS = { 0: 1, 9: 1, 10: 1, 12: 1, 13: 1, 32: 1 }, STRIP_DL = { 40: 1, 41: 1, 60: 1, 62: 1, 91: 1, 93: 1, 123: 1, 125: 1, 47: 1, 37: 1 };
  function lexPdf(b) {
    var i = 0, n = b.length, out = [];
    function str() { // literal string; returns bytes
      var d = 1, v = []; i++;
      while (i < n) {
        var c = b[i++];
        if (c === 92) {
          var e = b[i++];
          if (e === 110) v.push(10); else if (e === 114) v.push(13); else if (e === 116) v.push(9); else if (e === 98) v.push(8); else if (e === 102) v.push(12);
          else if (e >= 48 && e <= 55) { var o = e - 48, k = 0; while (k < 2 && b[i] >= 48 && b[i] <= 55) { o = o * 8 + b[i++] - 48; k++; } v.push(o & 255); }
          else if (e === 13) { if (b[i] === 10) i++; } else if (e === 10) { /* line continuation */ } else v.push(e);
        } else if (c === 40) { d++; v.push(c); } else if (c === 41) { if (--d === 0) break; v.push(c); } else v.push(c);
      }
      return v;
    }
    while (i < n) {
      var c = b[i], s = i;
      if (STRIP_WS[c]) { i++; continue; }
      if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; }
      if (c === 40) { out.push({ t: 's', v: str(), s: s, e: i }); continue; }
      if (c === 60 && b[i + 1] === 60) { out.push({ t: '<<', s: s, e: i += 2 }); continue; }
      if (c === 62 && b[i + 1] === 62) { out.push({ t: '>>', s: s, e: i += 2 }); continue; }
      if (c === 60) {
        var h = ''; i++;
        while (i < n && b[i] !== 62) { if (!STRIP_WS[b[i]]) h += String.fromCharCode(b[i]); i++; }
        i++; if (h.length % 2) h += '0';
        var hv = []; for (var k = 0; k < h.length; k += 2) hv.push(parseInt(h.substr(k, 2), 16));
        if (hv.some(isNaN)) throw new Error('hex');
        out.push({ t: 's', v: hv, s: s, e: i }); continue;
      }
      if (c === 91 || c === 93 || c === 123 || c === 125) { out.push({ t: String.fromCharCode(c), s: s, e: ++i }); continue; }
      if (c === 47) { i++; while (i < n && !STRIP_WS[b[i]] && !STRIP_DL[b[i]]) i++; out.push({ t: 'n', v: String.fromCharCode.apply(null, b.subarray(s + 1, i)), s: s, e: i }); continue; }
      i++; while (i < n && !STRIP_WS[b[i]] && !STRIP_DL[b[i]]) i++;
      var w = String.fromCharCode.apply(null, b.subarray(s, i));
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) { out.push({ t: '#', v: parseFloat(w), s: s, e: i }); continue; }
      out.push({ t: 'op', v: w, s: s, e: i });
      if (w === 'ID') { // inline image data: skip to EI
        i++;
        while (i < n && !(b[i] === 69 && b[i + 1] === 73 && STRIP_WS[b[i - 1]] && (i + 2 >= n || STRIP_WS[b[i + 2]]))) i++;
        if (i >= n) throw new Error('inline image');
        out.push({ t: 'op', v: 'EI', s: i, e: i += 2 });
      }
    }
    return out;
  }
  function mMul(a, b) {
    return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
      a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  }
  function mPt(m, x, y) { return [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]]; }
  // Widths (in 1/1000 of the font size) and code length for one font dictionary, or null when unsure.
  function stripFont(doc, ref) {
    var PN = PL.PDFName, ctx = doc.context, f = ctx.lookup(ref);
    if (!f || !f.lookup) return null;
    var sub = String(f.lookup(PN.of('Subtype')) || '');
    var num = function (o) { return o && o.asNumber ? o.asNumber() : (o && o.numberValue !== undefined ? o.numberValue : NaN); };
    if (/Type0/.test(sub)) {
      if (String(f.lookup(PN.of('Encoding')) || '') !== '/Identity-H') return null;
      var arr = f.lookup(PN.of('DescendantFonts')), df = arr && ctx.lookup(arr.get(0));
      if (!df) return null;
      var dw = df.lookup(PN.of('DW')), W = df.lookup(PN.of('W')), map = {};
      dw = dw ? num(dw) : 1000;
      if (W) {
        var a = W.asArray ? W.asArray() : [], j = 0;
        while (j < a.length) {
          var c1 = num(ctx.lookup(a[j])), nx = ctx.lookup(a[j + 1]);
          if (nx && nx.asArray) { nx.asArray().forEach(function (w, q) { map[c1 + q] = num(ctx.lookup(w)); }); j += 2; }
          else { var c2 = num(nx), w3 = num(ctx.lookup(a[j + 2])); for (var q = c1; q <= c2 && q - c1 < 70000; q++) map[q] = w3; j += 3; }
        }
      }
      return { two: true, w: function (c) { return map[c] !== undefined ? map[c] : dw; } };
    }
    if (/Type3/.test(sub)) return null;
    var fc = f.lookup(PN.of('FirstChar')), ws = f.lookup(PN.of('Widths'));
    if (ws && ws.asArray) {
      var first = num(fc) || 0, list = ws.asArray().map(function (x) { return num(ctx.lookup(x)); });
      var fd = f.lookup(PN.of('FontDescriptor')), miss = fd && fd.lookup(PN.of('MissingWidth'));
      miss = miss ? num(miss) : 0;
      if (list.some(isNaN)) return null;
      return { w: function (c) { var v = list[c - first]; return v === undefined ? miss : v; } };
    }
    // a standard PDF font with no widths in the file
    var base = String(f.lookup(PN.of('BaseFont')) || '').replace(/^\//, '').replace(/^[A-Z]{6}\+/, '');
    var std = { Arial: 'Helvetica', 'Arial,Bold': 'Helvetica-Bold', TimesNewRoman: 'Times-Roman', 'TimesNewRoman,Bold': 'Times-Bold', CourierNew: 'Courier' }[base] || base;
    if (!PL.isStandardFont || !PL.isStandardFont(std)) return null;
    var E = PL.StandardFontEmbedder.for(std), names = {};
    Object.keys(E.encoding.unicodeMappings).forEach(function (u) { var m = E.encoding.unicodeMappings[u]; names[m[0]] = m[1]; });
    var enc = f.lookup(PN.of('Encoding'));
    if (enc && enc.lookup) {
      var dif = enc.lookup(PN.of('Differences')), be = String(enc.lookup(PN.of('BaseEncoding')) || '');
      if (be && be !== '/WinAnsiEncoding' && !/Symbol|Dingbats/.test(std)) return null;
      if (dif && dif.asArray) { var code = 0; dif.asArray().forEach(function (d) { var v = ctx.lookup(d); if (v && v.asNumber) code = v.asNumber(); else { names[code] = String(v).replace(/^\//, ''); code++; } }); }
    } else if (enc && String(enc) !== '/WinAnsiEncoding' && !/Symbol|Dingbats/.test(std)) return null;
    return { w: function (c) { var g = names[c]; var v = g ? E.font.getWidthOfGlyph(g) : undefined; if (v === undefined) throw new Error('glyph'); return v; } };
  }
  // boxes: [{x0,x1,y,sz}] in PDF user space (baseline y). Returns how many lines were taken out.
  function stripPage(doc, pi, boxes) {
    var PN = PL.PDFName, ctx = doc.context, page = doc.getPage(pi), node = page.node;
    var cont = node.lookup(PN.of('Contents'));
    if (!cont) return 0;
    var streams = cont.asArray ? cont.asArray().map(function (r) { return ctx.lookup(r); }) : [cont];
    var parts = [], total = 0;
    for (var k = 0; k < streams.length; k++) {
      var st = streams[k];
      if (!(st instanceof PL.PDFRawStream)) return 0;
      var u = PL.decodePDFRawStream(st).decode();
      parts.push(u); total += u.length + 1;
    }
    var b = new Uint8Array(total), at = 0;
    parts.forEach(function (u) { b.set(u, at); at += u.length; b[at++] = 10; });
    var toks = lexPdf(b);
    var res = node.Resources(), fdict = res && res.lookup(PN.of('Font')), fcache = {};
    var gs = { ctm: [1, 0, 0, 1, 0, 0], tc: 0, tw: 0, th: 1, tl: 0, ts: 0, font: null, fs: 0 }, stack = [];
    var tm = [1, 0, 0, 1, 0, 0], tlm = tm, edits = [], hitBox = {}, tmBad = false;
    var args = [], depth = 0, arrStart = -1, arr = null;
    function show(items, tok, pre) {
      var F = gs.font, fs = gs.fs;
      if (!F || !fs || tmBad) {
        // widths unknown: nothing after this on the line can be placed for sure
        tmBad = true;
        var yb = mPt(mMul(tlm, gs.ctm), 0, 0)[1];
        boxes.forEach(function (bx, i) { if (Math.abs(yb - bx.y) < bx.sz) hitBox[i] = 'bad'; });
        return;
      }
      var tx = 0, glyphs = 0;
      items.forEach(function (it) {
        if (typeof it === 'number') { tx -= it / 1000 * fs * gs.th; return; }
        for (var q = 0; q < it.length; q += F.two ? 2 : 1) {
          var code = F.two ? (it[q] << 8) | (it[q + 1] || 0) : it[q];
          var w = F.w(code) / 1000;
          tx += (w * fs + gs.tc + (!F.two && code === 32 ? gs.tw : 0)) * gs.th;
          glyphs++;
        }
      });
      var trm = mMul(tm, gs.ctm), p0 = mPt(trm, 0, gs.ts), p1 = mPt(trm, tx, gs.ts);
      tm = mMul([1, 0, 0, 1, tx, 0], tm);
      if (!glyphs) return;
      var bi = -1;
      boxes.forEach(function (bx, i) {
        var tol = bx.sz * 0.35;
        if (Math.abs(p0[1] - bx.y) < tol && Math.abs(p1[1] - bx.y) < tol && p0[0] > bx.x0 - tol && p0[0] < bx.x1 + tol && p1[0] > bx.x0 - tol && p1[0] < bx.x1 + bx.sz * 0.6) bi = i;
      });
      if (bi < 0) {
        // an unedited piece that overlaps an edited line: leave that whole line alone
        boxes.forEach(function (bx, i) { var tol = bx.sz * 0.35; if (Math.abs(p0[1] - bx.y) < tol && p0[0] < bx.x1 - bx.sz * 0.15 && p1[0] > bx.x0 + bx.sz * 0.15) hitBox[i] = 'bad'; });
        return;
      }
      if (hitBox[bi] !== 'bad') hitBox[bi] = 'ok';
      edits.push({ box: bi, s: tok.s0, e: tok.e, pre: pre, adv: tx / (fs * (gs.th || 1)) * 1000 });
    }
    try {
      for (var t = 0; t < toks.length; t++) {
        var tk = toks[t];
        if (tk.t === '[') { if (depth++ === 0) { arr = []; arrStart = tk.s; } continue; }
        if (tk.t === ']') { if (--depth === 0) { args.push({ arr: arr, s: arrStart }); arr = null; } continue; }
        if (depth > 0) { if (tk.t === '#') arr.push(tk.v); else if (tk.t === 's') arr.push(tk.v); continue; }
        if (tk.t !== 'op') { args.push(tk); continue; }
        var op = tk.v, a = args; args = [];
        var nv = function (i) { return a[i] && a[i].t === '#' ? a[i].v : NaN; };
        var s0 = a.length ? a[0].s : tk.s;
        switch (op) {
          case 'q': stack.push(JSON.stringify(gs)); break;
          case 'Q': if (stack.length) { gs = JSON.parse(stack.pop()); gs.font = fcache[gs.fontKey] || null; } break;
          case 'cm': gs.ctm = mMul([nv(0), nv(1), nv(2), nv(3), nv(4), nv(5)], gs.ctm); break;
          case 'BT': tmBad = false; tm = tlm = [1, 0, 0, 1, 0, 0]; break;
          case 'Tf':
            var fk = a[0] && a[0].v;
            gs.fontKey = fk; gs.fs = nv(1);
            if (!(fk in fcache)) { var fr = fdict && fdict.get(PN.of(fk)); fcache[fk] = fr ? stripFont(doc, fr) : null; }
            gs.font = fcache[fk]; break;
          case 'Tc': gs.tc = nv(0); break;
          case 'Tw': gs.tw = nv(0); break;
          case 'Tz': gs.th = nv(0) / 100; break;
          case 'TL': gs.tl = nv(0); break;
          case 'Ts': gs.ts = nv(0); break;
          case 'Td': tmBad = false; tm = tlm = mMul([1, 0, 0, 1, nv(0), nv(1)], tlm); break;
          case 'TD': gs.tl = -nv(1); tmBad = false; tm = tlm = mMul([1, 0, 0, 1, nv(0), nv(1)], tlm); break;
          case 'Tm': tmBad = false; tm = tlm = [nv(0), nv(1), nv(2), nv(3), nv(4), nv(5)]; break;
          case 'T*': tmBad = false; tm = tlm = mMul([1, 0, 0, 1, 0, -gs.tl], tlm); break;
          case 'Tj': if (a[0] && a[0].t === 's') { tk.s0 = s0; show([a[0].v], tk, ''); } break;
          case 'TJ': if (a[0] && a[0].arr) { tk.s0 = s0; show(a[0].arr, tk, ''); } break;
          case "'": tmBad = false; tm = tlm = mMul([1, 0, 0, 1, 0, -gs.tl], tlm); if (a[0] && a[0].t === 's') { tk.s0 = s0; show([a[0].v], tk, 'T*'); } break;
          case '"': gs.tw = nv(0); gs.tc = nv(1); tmBad = false; tm = tlm = mMul([1, 0, 0, 1, 0, -gs.tl], tlm);
            if (a[2] && a[2].t === 's') { tk.s0 = s0; show([a[2].v], tk, nv(0) + ' Tw ' + nv(1) + ' Tc T*'); } break;
        }
      }
    } catch (e) { return 0; }
    edits = edits.filter(function (e) { return hitBox[e.box] === 'ok' && isFinite(e.adv); });
    if (!edits.length) return 0;
    edits.sort(function (x, y) { return x.s - y.s; });
    var chunks = [], last = 0, enc = function (s) { var o = new Uint8Array(s.length); for (var z = 0; z < s.length; z++) o[z] = s.charCodeAt(z); return o; };
    edits.forEach(function (e) {
      chunks.push(b.subarray(last, e.s));
      chunks.push(enc(' ' + (e.pre ? e.pre + ' ' : '') + '[' + (-e.adv).toFixed(3) + '] TJ '));
      last = e.e;
    });
    chunks.push(b.subarray(last));
    var len = chunks.reduce(function (s, c) { return s + c.length; }, 0), nb = new Uint8Array(len), o = 0;
    chunks.forEach(function (c) { nb.set(c, o); o += c.length; });
    var ref = ctx.register(ctx.flateStream(nb));
    node.set(PN.of('Contents'), ref);
    var done = {}; edits.forEach(function (e) { done[e.box] = 1; });
    return done;
  }
  // Takes the old words of edited lines out of the pages. Returns the run keys that were removed.
  function stripEdited(doc) {
    var byPage = {}, removed = {};
    S.items.forEach(function (it) {
      if (!it.line || !it.run) return;
      var p = S.pages[it.page], r = p.runs && p.runs.filter(function (x) { return x.key === it.run; })[0];
      if (!r) return;
      var a = p.view.convertToPdfPoint(r.x, r.y), c = p.view.convertToPdfPoint(r.x + r.w, r.y);
      if (Math.abs(a[1] - c[1]) > 0.5) return; // rotated page: leave it to the cover
      (byPage[it.page] = byPage[it.page] || []).push({ x0: Math.min(a[0], c[0]), x1: Math.max(a[0], c[0]), y: a[1], sz: r.sz / (p.view.scale || 1), key: r.key });
    });
    Object.keys(byPage).forEach(function (pi) {
      try { var d = stripPage(doc, +pi, byPage[pi]) || {}; byPage[pi].forEach(function (bx, i) { if (d[i]) removed[bx.key] = 1; }); } catch (e) { /* keep the cover only */ }
    });
    return removed;
  }

  function save() {
    return PL.PDFDocument.load(S.bytes, { updateMetadata: false }).then(function (doc) {
      var fonts = {}, embedded = {}, jobs = Promise.resolve();
      S.stripped = stripEdited(doc);
      var fk = null;
      function font(it) {
        if (it.ff && it.ff.kind === 'std') {
          if (!fonts[it.ff.std]) fonts[it.ff.std] = doc.embedFont(PL.StandardFonts[it.ff.std]);
          return fonts[it.ff.std].then(function (f) {
            try { f.encodeText(it.text.replace(/\n/g, ' ')); return f; } catch (e) { return customFont(it, it.ff.key, true); }
          });
        }
        if (it.ff) return customFont(it, it.ff.key, it.ff.kind === 'alike');
        return stdFont(it);
      }
      function customFont(it, key, subset) {
        return ffReady(it).then(function (F) {
          if (!F && FC[key]) return FC[key];
          return F;
        }).then(function (F) {
          if (!F) return stdFont(it);
          if (!covers(F, it.text)) {
            if (it.ff.kind !== 'pdf') return { noGlyph: true };
            var ak = alikeKey(it.ff.fam || famOf(it.ff.label), { bold: it.bold, italic: it.italic });
            return alikeFont(ak).then(function (A) { return A && covers(A, it.text) ? embedCustom(A, ak, true) : { noGlyph: true }; });
          }
          return embedCustom(F, key, subset);
        });
      }
      function embedCustom(F, key, subset) {
        if (!fk) { doc.registerFontkit(window.fontkit); fk = true; }
        var k = 'c-' + key;
        if (!fonts[k]) fonts[k] = doc.embedFont(F.bytes, { subset: subset });
        return fonts[k];
      }
      function stdFont(it) {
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
        var ok = !f.noGlyph;
        if (ok) try { f.encodeText(it.text.replace(/\n/g, ' ')); } catch (e) { ok = false; }
        if (!ok) { // characters such as ₹ or Hindi are not in the built-in PDF fonts, so this box becomes a picture
          var c = textToCanvas(it);
          return canvasBytes(c, 'png').then(function (pb) { return doc.embedPng(pb.bytes); }).then(function (img) { imageAt(img, it.x, it.y, it.w, it.h); });
        }
        if (it.bg) { var br = rect(it.x, it.y, it.w, it.h); br.color = hexRgb(it.bg); page.drawRectangle(br); }
        var lines = it.line ? it.text.split('\n') : wrap(it.text, f, it.size, it.w - 4, function (t) { return f.widthOfTextAtSize(t, it.size); });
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
