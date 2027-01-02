/* PDF tools that run on the device: merge, split, rotate, organise pages and images to PDF.
   pdf-lib writes the PDFs; pdf.js (loaded on demand) draws the page previews. Nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('.pdftool');
  if (!root) return;
  var TOOL = root.getAttribute('data-tool');
  var PL = window.PDFLib;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var fileInput = $('input[type=file]'), drop = $('.drop'), list = $('.p-list'), opts = $('.p-opts'),
    go = $('.p-go'), status = $('.p-status'), out = $('.p-out');
  var MAX_TOTAL = 300 * 1024 * 1024;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function size(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function say(msg, bad) { status.innerHTML = msg ? '<p class="' + (bad ? 'error' : 'small') + '">' + msg + '</p>' : ''; }
  function base(name) { return name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'document'; }
  function readBytes(file) { return file.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

  // ------------------------------------------------------------------ pdf.js for previews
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
  function openPreview(bytes) {
    return pdfjs().then(function (m) {
      // A copy, because pdf.js takes over the buffer it is given.
      return m.getDocument({ data: bytes.slice(0), isEvalSupported: false, enableXfa: false }).promise;
    });
  }
  // Draw page n (from 1) into a small canvas. Previews are made one at a time, so a long PDF stays responsive.
  var queue = Promise.resolve();
  function thumb(doc, n, canvas) {
    queue = queue.then(function () {
      return doc.getPage(n).then(function (page) {
        var vp = page.getViewport({ scale: 1 });
        var scale = 160 / Math.max(vp.width, vp.height);
        var v = page.getViewport({ scale: scale * (window.devicePixelRatio > 1 ? 2 : 1) });
        canvas.width = v.width; canvas.height = v.height;
        return page.render({ canvasContext: canvas.getContext('2d'), viewport: v }).promise;
      }).catch(function () { canvas.classList.add('failed'); });
    });
    return queue;
  }

  // ------------------------------------------------------------------ loading files
  function loadPdf(file) {
    return readBytes(file).then(function (bytes) {
      return PL.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
        return { file: file, bytes: bytes, doc: doc, pages: doc.getPageCount() };
      });
    }).catch(function (e) {
      var msg = /encrypt/i.test(String(e && e.message)) ? ' is password-protected. Remove the password first, then try again.' :
        ' could not be read. It may be damaged or not a real PDF.';
      throw new Error(esc(file.name) + msg);
    });
  }
  function isPdf(f) { return /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; }
  function isImage(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name); }

  function takeFiles(files) {
    files = Array.prototype.slice.call(files);
    var wanted = TOOL === 'images' ? files.filter(isImage) : files.filter(isPdf);
    var skipped = files.length - wanted.length;
    var total = wanted.reduce(function (a, f) { return a + f.size; }, 0) + state.items.reduce(function (a, it) { return a + it.file.size; }, 0);
    if (total > MAX_TOTAL) return say('These files add up to more than 300 MB, which is too much for a phone browser. Try fewer or smaller files.', true);
    if (!wanted.length) return say(TOOL === 'images' ? 'Choose photos, such as JPG, PNG or WebP.' : 'Choose a PDF file.', true);
    if (TOOL !== 'merge' && TOOL !== 'images') { state.items = []; wanted = wanted.slice(0, 1); }
    out.innerHTML = '';
    say('Reading ' + wanted.length + (wanted.length > 1 ? ' files' : ' file') + '…');
    if (TOOL === 'images') {
      wanted.forEach(function (f) { state.items.push({ file: f, url: URL.createObjectURL(f) }); });
      say(skipped ? UI.pl(skipped, 'files') + ' left out, because ' + (skipped === 1 ? 'it isn\u2019t a photo.' : 'they aren\u2019t photos.') : '');
      return render();
    }
    var p = Promise.resolve();
    wanted.forEach(function (f) {
      p = p.then(function () { return loadPdf(f).then(function (it) { state.items.push(it); }); });
    });
    p.then(function () {
      say(skipped ? UI.pl(skipped, 'files') + ' left out, because ' + (skipped === 1 ? 'it isn\u2019t a PDF.' : 'they aren\u2019t PDFs.') : '');
      if (TOOL !== 'merge') setupPages();
      render();
    }).catch(function (e) { say(e.message, true); render(); });
  }

  var state = { items: [], pages: [] }; // pages: for one-file tools, [{n, rot, del}]
  function setupPages() {
    var it = state.items[0];
    state.pages = [];
    for (var i = 0; i < it.pages; i++) state.pages.push({ n: i + 1, rot: 0, del: false, base: it.doc.getPage(i).getRotation().angle || 0 });
  }

  fileInput.addEventListener('change', function () { takeFiles(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) takeFiles(e.dataTransfer.files); });

  // ------------------------------------------------------------------ drawing the list
  function btn(act, i, label, icon) { return '<button type="button" class="p-btn" data-act="' + act + '" data-i="' + i + '" aria-label="' + label + '" title="' + label + '">' + icon + '</button>'; }
  var I = { up: '↑', down: '↓', left: '←', right: '→', x: '✕', rot: '↻', undo: '↺' };

  function render() {
    var n = state.items.length;
    root.classList.toggle('has-files', n > 0);
    if (TOOL === 'merge') renderFiles();
    else if (TOOL === 'images') renderImages();
    else if (n) renderPages(); else list.innerHTML = '';
    renderOpts();
    go.disabled = !ready();
  }
  function ready() {
    if (TOOL === 'merge') return state.items.length >= 2;
    if (TOOL === 'images') return state.items.length >= 1;
    if (!state.items.length) return false;
    if (TOOL === 'organize') return state.pages.some(function (p) { return !p.del; });
    return true;
  }

  function renderFiles() {
    list.innerHTML = state.items.map(function (it, i) {
      return '<li class="p-file"><span class="p-num">' + (i + 1) + '</span><span class="p-name"><b>' + esc(it.file.name) + '</b><small>' +
        it.pages + (it.pages === 1 ? ' page' : ' pages') + ' · ' + size(it.file.size) + '</small></span><span class="p-acts">' +
        (i > 0 ? btn('up', i, 'Move up', I.up) : '') + (i < state.items.length - 1 ? btn('down', i, 'Move down', I.down) : '') +
        btn('remove', i, 'Remove', I.x) + '</span></li>';
    }).join('');
    if (state.items.length === 1) say('Add at least one more PDF to merge.');
  }

  function renderImages() {
    list.innerHTML = state.items.map(function (it, i) {
      return '<li class="p-thumb"><img src="' + it.url + '" alt="' + esc(it.file.name) + '"><span class="p-cap">' + (i + 1) + '</span><span class="p-acts">' +
        (i > 0 ? btn('up', i, 'Move earlier', I.left) : '') + (i < state.items.length - 1 ? btn('down', i, 'Move later', I.right) : '') +
        btn('remove', i, 'Remove', I.x) + '</span></li>';
    }).join('');
  }

  var previewDoc = null, previewFor = null;
  function renderPages() {
    var it = state.items[0];
    var head = '<li class="p-file p-wide"><span class="p-name"><b>' + esc(it.file.name) + '</b><small>' + it.pages + (it.pages === 1 ? ' page' : ' pages') + ' · ' + size(it.file.size) + '</small></span></li>';
    var showThumbs = it.pages <= 400;
    list.innerHTML = head + state.pages.map(function (p, i) {
      var acts = '';
      if (TOOL === 'rotate') acts = btn('rotl', i, 'Rotate page ' + p.n + ' left', I.undo) + btn('rotr', i, 'Rotate page ' + p.n + ' right', I.rot);
      if (TOOL === 'organize') acts = (i > 0 ? btn('left', i, 'Move page ' + p.n + ' earlier', I.left) : '') +
        (i < state.pages.length - 1 ? btn('right', i, 'Move page ' + p.n + ' later', I.right) : '') +
        btn('del', i, p.del ? 'Keep page ' + p.n : 'Delete page ' + p.n, p.del ? I.undo : I.x);
      return '<li class="p-thumb' + (p.del ? ' del' : '') + '" data-page="' + p.n + '"' + (TOOL === 'organize' ? ' draggable="true" data-i="' + i + '"' : '') + '>' +
        (showThumbs ? '<span class="p-canvas" style="transform:rotate(' + p.rot + 'deg)"><canvas data-n="' + p.n + '"></canvas></span>' : '<span class="p-canvas blank"></span>') +
        '<span class="p-cap">' + p.n + '</span>' + (acts ? '<span class="p-acts">' + acts + '</span>' : '') + '</li>';
    }).join('');
    if (!showThumbs) return;
    var draw = function (doc) { list.querySelectorAll('canvas[data-n]').forEach(function (c) { thumb(doc, +c.getAttribute('data-n'), c); }); };
    if (previewDoc && previewFor === it) return draw(previewDoc);
    openPreview(it.bytes).then(function (doc) { previewDoc = doc; previewFor = it; draw(doc); })
      .catch(function () { say('Previews could not be drawn, but the tool still works. Pages are shown by number.'); });
  }

  list.addEventListener('click', function (e) {
    var b = e.target.closest('.p-btn'); if (!b) return;
    var i = +b.getAttribute('data-i'), act = b.getAttribute('data-act'), arr = TOOL === 'merge' || TOOL === 'images' ? state.items : state.pages;
    if (act === 'remove') { var gone = arr.splice(i, 1)[0]; if (gone && gone.url) URL.revokeObjectURL(gone.url); }
    if (act === 'up' || act === 'left') swap(arr, i, i - 1);
    if (act === 'down' || act === 'right') swap(arr, i, i + 1);
    if (act === 'rotr') arr[i].rot = (arr[i].rot + 90) % 360;
    if (act === 'rotl') arr[i].rot = (arr[i].rot + 270) % 360;
    if (act === 'del') arr[i].del = !arr[i].del;
    out.innerHTML = '';
    render();
  });
  function swap(a, i, j) { if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; }

  // Drag to reorder pages on a computer. On a phone the arrow buttons do the same.
  var dragFrom = null;
  list.addEventListener('dragstart', function (e) { var li = e.target.closest('[data-i]'); if (li) { dragFrom = +li.getAttribute('data-i'); e.dataTransfer.effectAllowed = 'move'; } });
  list.addEventListener('dragover', function (e) { if (dragFrom !== null) e.preventDefault(); });
  list.addEventListener('drop', function (e) {
    var li = e.target.closest('[data-i]'); if (dragFrom === null || !li) return;
    e.preventDefault(); e.stopPropagation();
    var to = +li.getAttribute('data-i'), moved = state.pages.splice(dragFrom, 1)[0];
    state.pages.splice(to, 0, moved); dragFrom = null; render();
  });
  list.addEventListener('dragend', function () { dragFrom = null; });

  // ------------------------------------------------------------------ options
  function renderOpts() {
    if (TOOL === 'split' && state.items.length) {
      if (!opts.innerHTML) opts.innerHTML = splitOpts();
      var hint = $('#spRangeHint'); if (hint) hint.textContent = 'This PDF has ' + UI.pl(state.items[0].pages, 'pages') + '.';
    } else if (TOOL === 'rotate' && state.items.length) {
      if (!opts.innerHTML) opts.innerHTML = '<div class="p-row"><button type="button" class="btn ghost" data-all="270">' + I.undo + ' Rotate all left</button>' +
        '<button type="button" class="btn ghost" data-all="90">' + I.rot + ' Rotate all right</button></div>';
    } else if (TOOL === 'images' && state.items.length) {
      if (!opts.innerHTML) opts.innerHTML = imageOpts();
    } else if (!state.items.length) opts.innerHTML = '';
  }
  function splitOpts() {
    return '<fieldset class="field"><legend>How to split</legend><span class="radio-row"><label><input type="radio" name="spMode" value="extract" checked> Pick pages</label><label><input type="radio" name="spMode" value="ranges"> File per range</label><label><input type="radio" name="spMode" value="each"> Every page</label></span></fieldset>' +
      '<label class="field" for="spRange"><span>Pages</span><span class="input-row"><input id="spRange" type="text" value="1-2" autocomplete="off" spellcheck="false"></span>' +
      '<small>Such as 1-3, 5, 8-10. <span id="spRangeHint"></span></small></label>';
  }
  function imageOpts() {
    return '<fieldset class="field"><legend>Page size</legend><span class="radio-row"><label><input type="radio" name="imSize" value="a4" checked> A4</label><label><input type="radio" name="imSize" value="letter"> Letter</label><label><input type="radio" name="imSize" value="fit"> Same as image</label></span></fieldset>' +
      '<fieldset class="field"><legend>Margin</legend><span class="radio-row"><label><input type="radio" name="imMargin" value="0"> None</label><label><input type="radio" name="imMargin" value="20" checked> Small</label><label><input type="radio" name="imMargin" value="48"> Large</label></span></fieldset>';
  }
  opts.addEventListener('click', function (e) {
    var b = e.target.closest('[data-all]'); if (!b) return;
    var d = +b.getAttribute('data-all');
    state.pages.forEach(function (p) { p.rot = (p.rot + d) % 360; });
    out.innerHTML = ''; render();
  });
  opts.addEventListener('change', function () {
    out.innerHTML = '';
    var r = $('#spRange'); if (r) r.closest('.field').hidden = radio('spMode') === 'each';
  });
  opts.addEventListener('input', function () { out.innerHTML = ''; });
  function radio(name) { var r = root.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ''; }

  // "1-3, 5, 8-" → [[1,3],[5,5],[8,total]]. Returns an error message instead when it can't.
  function parseRanges(text, total) {
    var parts = String(text).replace(/\s+/g, '').split(/[,;]+/).filter(Boolean), res = [];
    if (!parts.length) return 'Enter the pages you want, such as 1-3, 5.';
    for (var i = 0; i < parts.length; i++) {
      var m = /^(\d+)(?:-(\d*))?$/.exec(parts[i]);
      if (!m) return '“' + esc(parts[i]) + '” is not a page or a range. Use numbers like 2 or 4-7.';
      var a = +m[1], b = m[2] === undefined ? a : (m[2] === '' ? total : +m[2]);
      if (a < 1 || b < 1) return 'Pages start at 1.';
      if (a > total || b > total) return 'This PDF has only ' + UI.pl(total, 'pages') + '.';
      if (b < a) { var t = a; a = b; b = t; }
      res.push([a, b]);
    }
    return res;
  }

  // ------------------------------------------------------------------ making the PDF
  function offer(bytes, name, label) {
    var blob = new Blob([bytes], { type: 'application/pdf' }), url = URL.createObjectURL(blob);
    return '<a class="btn p-dl" href="' + url + '" download="' + esc(name) + '">' + (label || 'Download ' + esc(name)) + ' <small>' + size(blob.size) + '</small></a>';
  }
  function pagesOf(it, list1based) {
    return PL.PDFDocument.create().then(function (doc) {
      return doc.copyPages(it.doc, list1based.map(function (n) { return n - 1; })).then(function (pages) {
        pages.forEach(function (p) { doc.addPage(p); });
        return doc;
      });
    });
  }
  function save(doc) { return doc.save({ useObjectStreams: true }); }

  var actions = {
    merge: function () {
      return PL.PDFDocument.create().then(function (doc) {
        var p = Promise.resolve();
        state.items.forEach(function (it) {
          p = p.then(function () { return doc.copyPages(it.doc, it.doc.getPageIndices()).then(function (pgs) { pgs.forEach(function (x) { doc.addPage(x); }); }); });
        });
        return p.then(function () { return save(doc); }).then(function (bytes) {
          var pages = state.items.reduce(function (a, it) { return a + it.pages; }, 0);
          return '<p class="p-done">Merged ' + state.items.length + ' files into one PDF of ' + UI.pl(pages, 'pages') + '.</p>' + offer(bytes, 'merged.pdf');
        });
      });
    },
    split: function () {
      var it = state.items[0], mode = radio('spMode'), name = base(it.file.name);
      if (mode === 'each') {
        if (it.pages > 200) return Promise.reject(new Error('That would make ' + it.pages + ' separate files. Use “One file per range” instead.'));
        var links = [], p = Promise.resolve();
        for (var k = 1; k <= it.pages; k++) (function (n) {
          p = p.then(function () { return pagesOf(it, [n]).then(save).then(function (b) { links.push(offer(b, name + '-page-' + n + '.pdf', 'Page ' + n)); }); });
        })(k);
        return p.then(function () { return '<p class="p-done">Split into ' + UI.pl(it.pages, 'files') + ', one per page. Tap each to save it.</p><div class="p-links">' + links.join('') + '</div>'; });
      }
      var r = parseRanges(($('#spRange') || {}).value, it.pages);
      if (typeof r === 'string') return Promise.reject(new Error(r));
      if (mode === 'ranges') {
        var out2 = [], q = Promise.resolve();
        r.forEach(function (ab) {
          q = q.then(function () {
            var nums = []; for (var n = ab[0]; n <= ab[1]; n++) nums.push(n);
            var tag = ab[0] === ab[1] ? 'page-' + ab[0] : 'pages-' + ab[0] + '-' + ab[1];
            return pagesOf(it, nums).then(save).then(function (b) { out2.push(offer(b, name + '-' + tag + '.pdf', tag.replace('-', ' ').replace('-', ' to '))); });
          });
        });
        return q.then(function () { return '<p class="p-done">Made ' + r.length + (r.length === 1 ? ' file.' : ' files, one per range.') + '</p><div class="p-links">' + out2.join('') + '</div>'; });
      }
      var nums = [];
      r.forEach(function (ab) { for (var n = ab[0]; n <= ab[1]; n++) nums.push(n); });
      return pagesOf(it, nums).then(save).then(function (b) {
        return '<p class="p-done">Made a PDF of ' + nums.length + (nums.length === 1 ? ' page.' : ' pages.') + '</p>' + offer(b, name + '-extract.pdf');
      });
    },
    rotate: function () {
      var it = state.items[0];
      return PL.PDFDocument.load(it.bytes, { updateMetadata: false }).then(function (doc) {
        var changed = 0;
        state.pages.forEach(function (p) {
          if (!p.rot) return;
          changed++;
          var pg = doc.getPage(p.n - 1);
          pg.setRotation(PL.degrees((p.base + p.rot) % 360));
        });
        if (!changed) throw new Error('Rotate at least one page first, with the arrows on each page or the buttons above.');
        return save(doc).then(function (b) { return '<p class="p-done">Rotated ' + changed + (changed === 1 ? ' page.' : ' pages.') + '</p>' + offer(b, base(it.file.name) + '-rotated.pdf'); });
      });
    },
    organize: function () {
      var it = state.items[0], keep = state.pages.filter(function (p) { return !p.del; });
      var same = keep.length === it.pages && keep.every(function (p, i) { return p.n === i + 1; });
      if (same) return Promise.reject(new Error('Delete or move at least one page first.'));
      return pagesOf(it, keep.map(function (p) { return p.n; })).then(save).then(function (b) {
        var gone = it.pages - keep.length;
        return '<p class="p-done">Saved ' + keep.length + (keep.length === 1 ? ' page' : ' pages') + (gone ? ', with ' + gone + ' deleted' : '') + '.</p>' + offer(b, base(it.file.name) + '-edited.pdf');
      });
    },
    images: function () {
      var sizeOpt = radio('imSize') || 'a4', margin = +(radio('imMargin') || 20);
      var PAGE = { a4: [595.28, 841.89], letter: [612, 792] };
      return PL.PDFDocument.create().then(function (doc) {
        var p = Promise.resolve(), failed = [];
        state.items.forEach(function (it) {
          p = p.then(function () {
            return toJpeg(it.file).then(function (img) {
              return doc.embedJpg(img.bytes).then(function (jpg) {
                var w = img.w, h = img.h, pw, ph;
                if (sizeOpt === 'fit') { pw = w * 0.75 + 2 * margin; ph = h * 0.75 + 2 * margin; }
                else { var s = PAGE[sizeOpt]; var land = w > h; pw = land ? s[1] : s[0]; ph = land ? s[0] : s[1]; }
                var k = Math.min((pw - 2 * margin) / w, (ph - 2 * margin) / h);
                var dw = w * k, dh = h * k;
                doc.addPage([pw, ph]).drawImage(jpg, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
              });
            }).catch(function () { failed.push(it.file.name); });
          });
        });
        return p.then(function () {
          if (!doc.getPageCount()) throw new Error('None of these images could be read. iPhone HEIC photos may need to be saved as JPG first.');
          return save(doc);
        }).then(function (b) {
          return '<p class="p-done">Made a PDF of ' + doc.getPageCount() + (doc.getPageCount() === 1 ? ' page.' : ' pages.') +
            (failed.length ? ' Skipped ' + failed.map(esc).join(', ') + ', which could not be read.' : '') + '</p>' + offer(b, 'images.pdf');
        });
      });
    }
  };

  // Decode the picture the way the phone shows it (EXIF turn applied), shrink very large ones, and make a JPEG.
  function toJpeg(file) {
    var decode = window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); }) : viaImg(file);
    return decode.then(function (bmp) {
      var w = bmp.width, h = bmp.height, k = Math.min(1, 4000 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res, rej) {
        c.toBlob(function (b) { if (!b) return rej(new Error('encode')); b.arrayBuffer().then(function (ab) { res({ bytes: new Uint8Array(ab), w: c.width, h: c.height }); }); }, 'image/jpeg', 0.92);
      });
    });
  }
  function viaImg(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () { res(img); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      img.src = url;
    });
  }

  go.addEventListener('click', function () {
    if (!ready()) return;
    go.disabled = true; out.innerHTML = ''; say('Working on it…');
    Promise.resolve().then(actions[TOOL]).then(function (html) {
      say(''); out.innerHTML = html + '<p class="small">Made on your device. Your files were not uploaded anywhere.</p>';
      var first = out.querySelector('.p-dl'); if (first) first.focus();
    }).catch(function (e) {
      say(e && e.message && !/^[A-Z][a-z]+Error/.test(e.message) ? e.message : 'Something went wrong with this file. It may be damaged.', true);
    }).then(function () { go.disabled = !ready(); });
  });

  render();
})();
