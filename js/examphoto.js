/* Exam photo and signature resizer. Crops to the form's shape, resizes to its pixels and lands the file inside its KB range.
   Everything runs in the browser on a canvas; nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('.examtool');
  if (!root) return;

  // Sizes from each body's recent notices. Rules change, so the page asks people to check their own notice.
  var EXAMS = {
    bank: { name: 'Bank exams (IBPS, SBI, RBI)', items: {
      photo: { n: 'Photo', w: 200, h: 230, min: 20, max: 50 },
      sign: { n: 'Signature', w: 140, h: 60, min: 10, max: 20, sig: 1 },
      thumb: { n: 'Left thumb impression', w: 240, h: 240, min: 20, max: 50, sig: 1 },
      decl: { n: 'Handwritten declaration', w: 800, h: 400, min: 50, max: 100, sig: 1 } } },
    upsc: { name: 'UPSC', items: {
      photo: { n: 'Photo', w: 420, h: 540, min: 20, max: 300 },
      sign: { n: 'Signature', w: 700, h: 350, min: 20, max: 300, sig: 1 } } },
    nta: { name: 'NEET, JEE Main, CUET (NTA)', items: {
      photo: { n: 'Passport-size photo', w: 350, h: 450, min: 10, max: 200 },
      post: { n: 'Postcard-size photo (4 \u00d7 6 in)', w: 800, h: 1200, min: 10, max: 200 },
      sign: { n: 'Signature', w: 400, h: 160, min: 4, max: 30, sig: 1 },
      thumb: { n: 'Thumb impression', w: 300, h: 300, min: 10, max: 200, sig: 1 } } },
    ssc: { name: 'SSC', note: 'SSC now takes your photo live with the camera during the form, so only the signature needs a file.', items: {
      sign: { n: 'Signature', w: 280, h: 140, min: 10, max: 20, sig: 1 } } },
    custom: { name: 'Another form (type the sizes)', items: { custom: { n: 'Custom size', w: 200, h: 230, min: 20, max: 50 } } }
  };

  var $ = function (s) { return root.querySelector(s); };
  var examSel = $('#exExam'), itemRow = $('.ex-items'), rule = $('.ex-rule'), custom = $('.ex-custom'),
    fileIn = $('input[type=file]'), drop = $('.drop'), stage = $('.ex-stage'), cv = $('.ex-canvas'), zoom = $('#exZoom'),
    clean = $('#exClean'), go = $('.ex-go'), out = $('.ex-out'), status = $('.ex-status');
  var img = null, fileName = 'photo', rot = 0, zoomV = 1, panX = 0, panY = 0, url = null;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function kb(b) { return b < 1024 ? '1 KB' : Math.round(b / 1024) + ' KB'; }
  function say(m, bad) { status.innerHTML = m ? '<p class="' + (bad ? 'error' : 'small') + '">' + m + '</p>' : ''; }
  function spec() {
    var e = EXAMS[examSel.value], k = (root.querySelector('input[name=exItem]:checked') || {}).value;
    var s = e.items[k] || e.items[Object.keys(e.items)[0]];
    if (examSel.value === 'custom') {
      var n = function (id, d) { var v = parseFloat(document.getElementById(id).value); return isFinite(v) && v > 0 ? v : d; };
      s = { n: 'Custom size', w: Math.round(n('exW', 200)), h: Math.round(n('exH', 230)), min: n('exMin', 0), max: n('exMax', 50), sig: (root.querySelector('input[name=exKind]:checked') || {}).value === 'sig' };
    }
    return s;
  }
  function items() {
    var e = EXAMS[examSel.value], keys = Object.keys(e.items), cur = (root.querySelector('input[name=exItem]:checked') || {}).value;
    if (keys.indexOf(cur) < 0) cur = keys[0];
    itemRow.innerHTML = examSel.value === 'custom' ? '' : '<legend>What are you uploading?</legend><span class="chip-row">' + keys.map(function (k) {
      return '<label class="chip"><input type="radio" name="exItem" value="' + k + '"' + (k === cur ? ' checked' : '') + '> ' + e.items[k].n + '</label>';
    }).join('') + '</span>';
    itemRow.hidden = examSel.value === 'custom';
    custom.hidden = examSel.value !== 'custom';
    showRule();
  }
  function showRule() {
    var s = spec(), e = EXAMS[examSel.value];
    if (s.min > s.max) { rule.innerHTML = '<p class="error">The smallest size is more than the largest. Please check the KB boxes.</p>'; return; }
    rule.innerHTML = (e.note ? '<p class="small">' + e.note + '</p>' : '') +
      '<p class="ex-spec"><b>' + s.w + ' \u00d7 ' + s.h + ' pixels</b><span>' + (s.min ? s.min + ' to ' : 'up to ') + s.max + ' KB</span><span>JPG</span></p>';
    clean.closest('label').hidden = !s.sig;
    if (s.sig && !clean.dataset.touched) clean.checked = true;
    if (!s.sig) clean.checked = false;
    frame(); draw();
  }

  // ---------------------------------------------------------------- picture in, crop on screen
  function take(f) {
    out.innerHTML = '';
    if (!f) return;
    if (/heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name)) return say('iPhone HEIC photos can\u2019t be read here. On the iPhone, open the photo, tap Share, then Save to Files as JPEG, or set Camera, Formats to Most Compatible.', true);
    if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) return say(esc(f.name) + ' isn\u2019t a photo. Choose a JPG or PNG.', true);
    if (f.size > 40 * 1048576) return say('That photo is over 40 MB. Choose a smaller one.', true);
    fileName = f.name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'photo';
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    var im = new Image();
    im.onload = function () { img = im; rot = 0; zoomV = 1; zoom.value = 1; panX = panY = 0; stage.hidden = false; go.disabled = false; drop.querySelector('b').textContent = 'Choose a different photo'; say(''); frame(); draw(); stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    im.onerror = function () { say(esc(f.name) + ' couldn\u2019t be opened. It may be damaged, or a format this browser can\u2019t read. Try a JPG.', true); };
    im.src = url;
  }
  function srcDims() { var w = img.naturalWidth, h = img.naturalHeight; return rot % 180 ? { w: h, h: w } : { w: w, h: h }; }
  // The on-screen crop box takes the form's shape, at most 320 px wide.
  function frame() {
    var s = spec(), max = Math.min(320, stage.clientWidth - 8 || 320), r = s.w / s.h;
    var w = r >= 1 ? max : Math.round(max * r * 1), h = Math.round(w / r);
    if (h > 360) { h = 360; w = Math.round(h * r); }
    cv.width = w * 2; cv.height = h * 2; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  }
  // Which part of the (rotated) picture falls inside the box: cover-fit times zoom, moved by the pan.
  function view(W, H) {
    var d = srcDims(), sc = Math.max(W / d.w, H / d.h) * zoomV;
    var vw = W / sc, vh = H / sc;
    var maxX = (d.w - vw) / 2, maxY = (d.h - vh) / 2;
    panX = Math.max(-maxX, Math.min(maxX, panX)); panY = Math.max(-maxY, Math.min(maxY, panY));
    return { x: (d.w - vw) / 2 + panX, y: (d.h - vh) / 2 + panY, w: vw, h: vh, sc: sc };
  }
  function paint(c, W, H, cleanUp) {
    var g = c.getContext('2d'), v = view(W, H);
    g.save(); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.scale(v.sc, v.sc); g.translate(-v.x, -v.y);
    var d = srcDims();
    g.translate(d.w / 2, d.h / 2); g.rotate(rot * Math.PI / 180);
    g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    g.restore();
    if (cleanUp) whiten(g, W, H);
  }
  // Paper to pure white, ink darker: stretch levels from the paper's brightness, keep the ink's colour.
  function whiten(g, W, H) {
    var d = g.getImageData(0, 0, W, H), p = d.data, hist = new Array(256).fill(0), i;
    for (i = 0; i < p.length; i += 4) hist[(p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) | 0]++;
    var n = W * H, acc = 0, paper = 255;
    for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.5) { paper = i; break; } }
    var white = Math.max(60, paper - 18), black = Math.max(0, Math.min(white - 40, white * 0.45));
    for (i = 0; i < p.length; i += 4) {
      var l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
      var t = (l - black) / (white - black); t = t < 0 ? 0 : t > 1 ? 1 : t; t = t * t;
      for (var k = 0; k < 3; k++) p[i + k] = Math.round(255 - (255 - p[i + k] * 0.6) * (1 - t));
    }
    g.putImageData(d, 0, 0);
  }
  function draw() { if (img) paint(cv, cv.width, cv.height, clean.checked); }

  // drag to move, pinch or slider to zoom
  var drag = null, pts = {};
  cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; drag = { x: e.clientX, y: e.clientY }; e.preventDefault(); });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || !img || !pts[e.pointerId]) return;
    var ids = Object.keys(pts);
    if (ids.length === 2) {
      var o = pts[ids[0]], q = pts[ids[1]], before = Math.hypot(o.x - q.x, o.y - q.y);
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      o = pts[ids[0]]; q = pts[ids[1]];
      var after = Math.hypot(o.x - q.x, o.y - q.y);
      if (before > 0) { zoomV = Math.max(1, Math.min(4, zoomV * after / before)); zoom.value = zoomV; }
      draw(); return;
    }
    var v = view(cv.width, cv.height), k = 2 / v.sc;
    panX -= (e.clientX - drag.x) * k; panY -= (e.clientY - drag.y) * k;
    drag = { x: e.clientX, y: e.clientY }; pts[e.pointerId] = drag;
    draw();
  });
  function up(e) { delete pts[e.pointerId]; if (!Object.keys(pts).length) drag = null; }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  zoom.addEventListener('input', function () { zoomV = parseFloat(zoom.value) || 1; draw(); });
  $('.ex-rot').addEventListener('click', function () { rot = (rot + 90) % 360; panX = panY = 0; draw(); });
  clean.addEventListener('change', function () { clean.dataset.touched = 1; draw(); });

  // ---------------------------------------------------------------- make the file
  function blob(c, q) { return new Promise(function (ok, bad) { c.toBlob(function (b) { b && b.size ? ok(b) : bad(new Error('canvas')); }, 'image/jpeg', q); }); }
  // A JPEG comment segment adds bytes without touching the picture, for forms with a high minimum.
  function pad(b, bytes) {
    return b.arrayBuffer().then(function (buf) {
      var a = new Uint8Array(buf), parts = [a.subarray(0, 2)], left = bytes;
      while (left > 0) {
        var len = Math.min(65533, Math.max(2, left)), seg = new Uint8Array(len + 4);
        seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (len + 2) >> 8; seg[3] = (len + 2) & 255;
        for (var i = 4; i < seg.length; i++) seg[i] = 0x20;
        parts.push(seg); left -= seg.length;
      }
      parts.push(a.subarray(2));
      return new Blob(parts, { type: 'image/jpeg' });
    });
  }
  function make() {
    var s = spec();
    if (!img) return say('Choose a photo first.', true);
    if (!(s.w >= 20 && s.h >= 20 && s.w <= 4000 && s.h <= 4000)) return say('Type a width and height between 20 and 4,000 pixels.', true);
    if (!(s.max >= 2) || s.min > s.max) return say('Type a KB range, such as 20 to 50 KB.', true);
    var c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    paint(c, s.w, s.h, clean.checked);
    var maxB = s.max * 1024 - 300, minB = s.min * 1024;
    go.disabled = true; say('Working\u2026');
    // Highest quality that fits under the limit, by halving the range.
    var lo = 0.05, hi = 0.95, best = null;
    function step(n) {
      if (n === 0) return best ? Promise.resolve(best) : blob(c, 0.05);
      var q = (lo + hi) / 2;
      return blob(c, q).then(function (b) { if (b.size <= maxB) { best = b; lo = q; } else hi = q; return step(n - 1); });
    }
    blob(c, 0.95).then(function (b) { return b.size <= maxB ? b : step(7); }).then(function (b) {
      if (b.size > maxB) throw new Error('big');
      return b.size < minB ? pad(b, minB - b.size + 512) : b;
    }).then(function (b) { done(b, s); }).catch(function (e) {
      go.disabled = false;
      say(e.message === 'big' ? 'Even at the lowest quality this picture is over ' + s.max + ' KB at ' + s.w + ' \u00d7 ' + s.h + '. Check the size numbers.' : 'Your phone ran out of memory making this picture. Try a smaller photo.', true);
    });
  }
  var outUrl = null;
  function done(b, s) {
    go.disabled = false; say('');
    if (outUrl) URL.revokeObjectURL(outUrl);
    outUrl = URL.createObjectURL(b);
    var name = fileName + '-' + s.w + 'x' + s.h + '.jpg', okKb = b.size >= s.min * 1024 && b.size <= s.max * 1024;
    out.innerHTML = '<div class="ex-result"><img src="' + outUrl + '" alt="Your resized picture" width="' + s.w + '" height="' + s.h + '">' +
      '<ul class="ex-checks"><li class="ok">' + s.w + ' \u00d7 ' + s.h + ' pixels</li><li class="' + (okKb ? 'ok' : 'bad') + '">' + kb(b.size) + ' (' + (s.min ? s.min + ' to ' : 'up to ') + s.max + ' KB allowed)</li><li class="ok">JPG</li></ul>' +
      '<a class="btn" href="' + outUrl + '" download="' + esc(name) + '">Download ' + esc(s.n.toLowerCase().replace(/ \(.*/, '')) + '</a></div>' +
      '<p class="small">Check the picture is clear and your face or signature fills most of it before you upload. Need the other one too? Pick it above and choose its picture.</p>';
    var r = out.getBoundingClientRect();
    if (r.top > innerHeight - 80 || r.bottom < 0) out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------------------------------------------------------------- wire up
  examSel.addEventListener('change', function () { out.innerHTML = ''; items(); });
  itemRow.addEventListener('change', function () { out.innerHTML = ''; showRule(); });
  custom.addEventListener('input', function () { out.innerHTML = ''; showRule(); });
  fileIn.addEventListener('change', function () { take(fileIn.files[0]); fileIn.value = ''; });
  ['dragover', 'dragenter'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files.length) take(e.dataTransfer.files[0]); });
  go.addEventListener('click', make);
  window.addEventListener('resize', function () { if (img) { frame(); draw(); } });
  items();
})();
