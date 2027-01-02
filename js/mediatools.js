/* Photo and video tools that run on the device: video to MP3, video compressor, image compressor and resizer.
   Video work uses Mediabunny (WebCodecs), loaded only when needed. Images use the browser's canvas. Nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('.mediatool');
  if (!root) return;
  var TOOL = root.getAttribute('data-tool');
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var fileInput = $('input[type=file]'), drop = $('.drop'), list = $('.p-list'), opts = $('.p-opts'),
    go = $('.p-go'), status = $('.p-status'), out = $('.p-out');
  var VIDEO_MAX = 2 * 1024 * 1024 * 1024, IMAGE_MAX = 60;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function size(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function say(msg, bad) { status.innerHTML = msg ? '<p class="' + (bad ? 'error' : 'small') + '">' + msg + '</p>' : ''; }
  function base(name) { return name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'file'; }
  function radio(name) { var r = root.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ''; }
  function num(id) { var el = document.getElementById(id); return el ? parseFloat(el.value) : NaN; }
  function seg(name, legend, options, checked) {
    return '<fieldset class="field"><legend>' + legend + '</legend><span class="radio-row">' + options.map(function (o) {
      return '<label><input type="radio" name="' + name + '" value="' + o[0] + '"' + (o[0] === checked ? ' checked' : '') + '> ' + o[1] + '</label>';
    }).join('') + '</span></fieldset>';
  }
  function time(s) {
    if (!isFinite(s)) return '';
    s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  var urls = [];
  function link(blob, name, label) {
    var url = URL.createObjectURL(blob); urls.push(url);
    return '<a class="btn p-dl" href="' + url + '" download="' + esc(name) + '">' + (label || 'Download ' + esc(name)) + ' <small>' + size(blob.size) + '</small></a>';
  }
  function showOut() {
    var r = out.getBoundingClientRect();
    if (r.top < 60 || r.top > innerHeight - 120) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function clearOut() { urls.forEach(URL.revokeObjectURL); urls = []; out.innerHTML = ''; }

  // ------------------------------------------------------------------ Mediabunny, loaded on demand
  var mbP = null;
  function mb() {
    if (!mbP) {
      mbP = new Promise(function (ok, fail) {
        var s = document.createElement('script');
        s.src = 'vendor/' + (TOOL === 'mp3' ? 'mb-mp3' : 'mb-video') + '.js';
        s.onload = function () { window.MB ? ok(window.MB) : fail(new Error('load')); };
        s.onerror = function () { mbP = null; fail(new Error('load')); };
        document.head.appendChild(s);
      });
    }
    return mbP;
  }
  function hasWebCodecs() { return typeof window.VideoDecoder === 'function' && typeof window.EncodedVideoChunk === 'function'; }

  // ------------------------------------------------------------------ files in
  var state = { items: [], info: null, busy: false, conv: null };
  function isVideo(f) { return /^(video|audio)\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv|3gp|avi|m4a|aac|mp3|wav|ogg|opus|flac)$/i.test(f.name); }
  function isImage(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name); }

  function takeFiles(files) {
    if (state.busy) return;
    files = Array.prototype.slice.call(files);
    clearOut();
    if (TOOL === 'image') {
      var imgs = files.filter(isImage), notImg = files.length - imgs.length;
      if (!imgs.length) return say(files.length === 1 ? esc(files[0].name) + ' isn\u2019t a photo. Choose JPG, PNG or WebP photos.' : 'None of these are photos. Choose JPG, PNG or WebP photos.', true);
      var room = Math.max(0, IMAGE_MAX - state.items.length);
      imgs.slice(0, room).forEach(function (f) { state.items.push({ file: f, url: URL.createObjectURL(f) }); });
      var over = imgs.length - Math.min(imgs.length, room), notes = [];
      if (notImg) notes.push(notImg === 1 ? '1 file isn\u2019t a photo, so it was left out.' : notImg + ' files aren\u2019t photos, so they were left out.');
      if (over) notes.push(over + (over === 1 ? ' photo was' : ' photos were') + ' left out, because the tool takes ' + IMAGE_MAX + ' at a time. Compress these first, then add the rest.');
      say(notes.join(' '));
      loadDims().then(function () {
        var bad = state.items.filter(function (it) { return it.bad; });
        if (bad.length) {
          state.items = state.items.filter(function (it) { if (it.bad) URL.revokeObjectURL(it.url); return !it.bad; });
          var heic = bad.some(function (it) { return /\.hei[cf]$/i.test(it.file.name) || /hei[cf]/i.test(it.file.type); });
          notes.push((bad.length === 1 ? esc(bad[0].file.name) + ' couldn\u2019t be opened, so it was left out.' : bad.length + ' files couldn\u2019t be opened, so they were left out.') +
            (heic ? ' iPhone HEIC photos open in Safari. In other browsers, share them as JPG first.' : ' The file may be damaged. Save it as JPG and try again.'));
          say(notes.join(' '), true);
        }
        render();
      });
      return render();
    }
    var v = files.filter(isVideo)[0];
    if (!v) return say(TOOL === 'mp3' ? 'Choose a video or audio file, such as MP4, MOV or M4A.' : 'Choose a video file, such as MP4 or MOV.', true);
    if (v.size > VIDEO_MAX) return say('This video is over 2 GB, which is too big for a browser to handle. Try a shorter clip.', true);
    state.items = [{ file: v }]; state.info = null;
    render();
    if (!hasWebCodecs()) return say('This browser can\u2019t process video. Update Chrome, Edge or Safari (version 16.4 or newer) and try again.', true);
    say('Reading the video\u2026');
    mb().then(function (M) {
      var input = new M.Input({ source: new M.BlobSource(v), formats: M.ALL_FORMATS });
      return Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack(), input.computeDuration()]).then(function (r) {
        state.info = { vt: r[0], at: r[1], dur: r[2], w: r[0] ? r[0].displayWidth : 0, h: r[0] ? r[0].displayHeight : 0 };
        if (r[1] && TOOL === 'video') r[1].computePacketStats(200).then(function (ps) { if (state.info && ps && ps.averageBitrate) state.info.akbps = Math.ceil(ps.averageBitrate / 1000); }).catch(function () {});
        if (TOOL === 'mp3' && !r[1]) { state.info = null; say('This video has no sound track, so there is no audio to save.', true); return render(); }
        if (TOOL === 'video' && !r[0]) { state.info = null; say('No video picture found in this file. It may be an audio file.', true); return render(); }
        say(''); render();
      });
    }).catch(function (e) {
      state.info = null; render();
      say(e && e.message === 'load' ? 'The video tool didn\u2019t load. Check your connection and reload the page.' :
        'This file could not be read. It may be damaged, or in a format the browser doesn\u2019t know. MP4 and MOV work best.', true);
    });
  }

  fileInput.addEventListener('change', function () { takeFiles(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) takeFiles(e.dataTransfer.files); });

  // ------------------------------------------------------------------ drawing
  function render() {
    root.classList.toggle('has-files', state.items.length > 0);
    if (TOOL === 'image') renderImages(); else renderVideo();
    renderOpts();
    go.disabled = state.busy || !ready();
  }
  function ready() { return TOOL === 'image' ? state.items.length > 0 : !!state.info; }

  function renderVideo() {
    var it = state.items[0];
    if (!it) { list.innerHTML = ''; return; }
    var i = state.info, meta = size(it.file.size);
    if (i) meta += (i.dur ? ' · ' + time(i.dur) : '') + (i.w ? ' · ' + i.w + '\u00d7' + i.h : '');
    list.innerHTML = '<li class="p-file"><span class="p-num">\u25b6</span><span class="p-name"><b>' + esc(it.file.name) + '</b><small>' + meta +
      '</small></span><span class="p-acts"><button type="button" class="p-btn" data-act="remove" data-i="0" aria-label="Remove" title="Remove">\u2715</button></span></li>';
  }
  function renderImages() {
    list.innerHTML = state.items.map(function (it, i) {
      return '<li class="p-thumb"><img src="' + it.url + '" alt="' + esc(it.file.name) + '"><span class="p-cap">' + size(it.file.size) +
        (it.w ? '<br>' + it.w + '\u00d7' + it.h : '') + '</span><span class="p-acts"><button type="button" class="p-btn" data-act="remove" data-i="' + i +
        '" aria-label="Remove" title="Remove">\u2715</button></span></li>';
    }).join('');
  }

  function renderOpts() {
    if (!state.items.length) { opts.innerHTML = ''; return; }
    if (opts.innerHTML) return syncOpts();
    if (TOOL === 'mp3') {
      opts.innerHTML = seg('mFmt', 'Format', [['mp3', 'MP3'], ['m4a', 'M4A (original sound)']], 'mp3') +
        seg('mKbps', 'MP3 quality', [['128', '128 kbps'], ['192', '192 kbps'], ['320', '320 kbps']], '192');
    } else if (TOOL === 'video') {
      opts.innerHTML = seg('vMode', 'Compress by', [['quality', 'Quality'], ['size', 'Target size']], 'quality') +
        seg('vQ', 'Quality', [['low', 'Smallest'], ['medium', 'Balanced'], ['high', 'Better']], 'medium') +
        '<div class="field" data-for="size"><span>Target size</span><span class="input-row"><input id="vMB" aria-label="Target size in MB" type="number" inputmode="decimal" min="1" step="1" value="16"><span class="suffix">MB</span></span>' +
        '<span class="p-row">' + [8, 16, 25, 50, 100].map(function (m) { return '<button type="button" class="btn ghost p-chip" data-mb="' + m + '">' + m + ' MB</button>'; }).join('') +
        '</span><small class="hint">Gmail takes attachments up to 25 MB. Set the target a little under your limit.</small></div>' +
        seg('vRes', 'Resolution', [['0', 'Same'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']], '720') +
        '<label class="field check"><input type="checkbox" id="vMute"> <span>Remove sound</span></label>';
    } else {
      opts.innerHTML = seg('iMode', 'Compress by', [['size', 'Target size'], ['quality', 'Quality']], 'size') +
        '<div class="field" data-for="size"><span>Largest file size</span><span class="input-row"><input id="iKB" aria-label="Largest file size in KB" type="number" inputmode="numeric" min="5" step="1" value="100"><span class="suffix">KB</span></span>' +
        '<span class="p-row">' + [20, 50, 100, 200, 500].map(function (k) { return '<button type="button" class="btn ghost p-chip" data-kb="' + k + '">' + k + ' KB</button>'; }).join('') + '</span></div>' +
        '<div class="field" data-for="quality"><span>Quality: <b id="iQv">75</b>%</span><input id="iQ" aria-label="Quality" class="rng" type="range" min="10" max="100" step="1" value="75"></div>' +
        seg('iFmt', 'Save as', [['jpeg', 'JPG'], ['webp', 'WebP'], ['png', 'PNG']], 'jpeg') +
        seg('iRes', 'Resize', [['none', 'Keep size'], ['pct', 'By %'], ['px', 'By pixels']], 'none') +
        '<div class="field" data-for="pct"><span>Scale: <b id="iPctv">50</b>%</span><input id="iPct" aria-label="Scale percent" class="rng" type="range" min="5" max="100" step="5" value="50"></div>' +
        '<div class="field p-wh" data-for="px"><span><span>Width</span><span class="input-row"><input id="iW" aria-label="Width in pixels" type="number" inputmode="numeric" min="1" placeholder="auto"><span class="suffix">px</span></span></span>' +
        '<span><span>Height</span><span class="input-row"><input id="iH" aria-label="Height in pixels" type="number" inputmode="numeric" min="1" placeholder="auto"><span class="suffix">px</span></span></span>' +
        '<small class="hint">Fill one box to keep the shape. Fill both to crop to exactly that size, such as 350 \u00d7 450 for a passport-style photo.</small></div>';
    }
    syncOpts();
  }
  function syncOpts() {
    var show = function (sel, on) { var el = opts.querySelector(sel); if (el) el.hidden = !on; };
    if (TOOL === 'mp3') {
      var kb = opts.querySelector('input[name=mKbps]'); if (kb) kb.closest('.field').hidden = radio('mFmt') !== 'mp3';
    } else if (TOOL === 'video') {
      var sz = radio('vMode') === 'size';
      show('[data-for=size]', sz);
      var q = opts.querySelector('input[name=vQ]'); if (q) q.closest('.field').hidden = sz;
      var mute = document.getElementById('vMute');
      if (mute && state.info) {
        if (!state.info.at) { mute.checked = true; mute.disabled = true; mute.dataset.auto = '1'; }
        else if (mute.dataset.auto) { mute.checked = false; mute.disabled = false; delete mute.dataset.auto; }
      }
    } else {
      var m = radio('iMode'), f = radio('iFmt'), r = radio('iRes');
      if (f === 'png' && m === 'size') { opts.querySelector('input[name=iMode][value=quality]').checked = true; m = 'quality'; }
      opts.querySelector('input[name=iMode][value=size]').disabled = f === 'png';
      show('[data-for=size]', m === 'size'); show('[data-for=quality]', m === 'quality' && f !== 'png');
      show('[data-for=pct]', r === 'pct'); show('[data-for=px]', r === 'px');
      var qv = document.getElementById('iQv'); if (qv) qv.textContent = num('iQ');
      var pv = document.getElementById('iPctv'); if (pv) pv.textContent = num('iPct');
    }
  }
  opts.addEventListener('change', function () { syncOpts(); });
  opts.addEventListener('input', function () { syncOpts(); });
  opts.addEventListener('click', function (e) {
    var b = e.target.closest('.p-chip'); if (!b) return;
    if (b.dataset.mb) document.getElementById('vMB').value = b.dataset.mb;
    if (b.dataset.kb) document.getElementById('iKB').value = b.dataset.kb;
  });
  list.addEventListener('click', function (e) {
    var b = e.target.closest('.p-btn'); if (!b || state.busy) return;
    var i = +b.dataset.i;
    if (TOOL === 'image') { URL.revokeObjectURL(state.items[i].url); state.items.splice(i, 1); }
    else { state.items = []; state.info = null; }
    clearOut(); say('');
    render();
  });

  // ------------------------------------------------------------------ progress
  function progress(label) {
    out.innerHTML = '<div class="m-prog"><span class="m-lab">' + label + '</span><span class="m-bar"><i style="width:0%"></i></span>' +
      '<span class="m-row"><b class="m-pct">0%</b><button type="button" class="btn ghost m-stop">Stop</button></span></div>';
    var bar = $('.m-bar i'), pct = $('.m-pct'), t0 = Date.now();
    $('.m-stop').addEventListener('click', function () { if (state.conv) state.conv.cancel(); state.stopped = true; });
    return function (p) {
      p = Math.max(0, Math.min(1, p || 0));
      bar.style.width = (p * 100).toFixed(1) + '%';
      var left = p > 0.03 ? (Date.now() - t0) / p * (1 - p) / 1000 : NaN;
      pct.textContent = Math.floor(p * 100) + '%' + (isFinite(left) && left > 3 ? ' \u00b7 about ' + time(left) + ' left' : '');
    };
  }
  function busy(on) { state.busy = on; root.classList.toggle('busy', on); go.disabled = on || !ready(); fileInput.disabled = on; }

  // ------------------------------------------------------------------ video to MP3 / M4A
  function toAudio() {
    var it = state.items[0], fmt = radio('mFmt') || 'mp3', kbps = +(radio('mKbps') || 192), name = base(it.file.name);
    busy(true); state.stopped = false;
    var tick = progress(fmt === 'mp3' ? 'Saving the sound as MP3\u2026' : 'Saving the sound as M4A\u2026');
    return mb().then(function (M) {
      var p = fmt === 'mp3' ? M.canEncodeAudio('mp3').then(function (ok) { if (!ok) M.registerMp3Encoder(); }) : Promise.resolve();
      return p.then(function () {
        var input = new M.Input({ source: new M.BlobSource(it.file), formats: M.ALL_FORMATS });
        var output = new M.Output({ format: fmt === 'mp3' ? new M.Mp3OutputFormat() : new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
        var audio = fmt === 'mp3' ? { codec: 'mp3', bitrate: kbps * 1000 } : {};
        return M.Conversion.init({ input: input, output: output, video: { discard: true }, audio: audio, showWarnings: false }).then(function (conv) {
          if (!conv.isValid) {
            if (fmt === 'mp3') return viaWebAudio(M, it.file, kbps, tick);
            throw new Error('m4a');
          }
          state.conv = conv; conv.onProgress = tick;
          return conv.execute().then(function () { return output.target.buffer; });
        });
      }).then(function (buf) {
        var blob = new Blob([buf], { type: fmt === 'mp3' ? 'audio/mpeg' : 'audio/mp4' });
        out.innerHTML = '<p class="p-done">Done. ' + esc(name) + '.' + fmt + ' is ready.</p>' + link(blob, name + '.' + fmt, 'Download ' + fmt.toUpperCase()) +
          '<audio class="m-play" controls src="' + urls[urls.length - 1] + '"></audio>';
        showOut();
      });
    }).catch(function (e) { fail(e, fmt === 'm4a' ? 'This video\u2019s sound can\u2019t be copied as M4A. Choose MP3 instead.' : null); })
      .then(function () { state.conv = null; busy(false); });
  }
  // Fallback for browsers that can't decode the sound with WebCodecs (older Safari): decode with Web Audio, then encode MP3.
  function viaWebAudio(M, file, kbps, tick) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error('codec'));
    if (file.size > 400 * 1024 * 1024) return Promise.reject(new Error('big'));
    tick(0.05);
    return file.arrayBuffer().then(function (ab) {
      var ctx = new AC();
      return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }).then(function (buf) {
        if (ctx.close) ctx.close();
        tick(0.35);
        var output = new M.Output({ format: new M.Mp3OutputFormat(), target: new M.BufferTarget() });
        var src = new M.AudioBufferSource({ codec: 'mp3', bitrate: kbps * 1000 });
        output.addAudioTrack(src);
        return output.start().then(function () { return src.add(buf); }).then(function () { tick(0.9); return output.finalize(); })
          .then(function () { tick(1); return output.target.buffer; });
      });
    }).catch(function (e) { throw e && e.message === 'big' ? e : new Error('codec'); });
  }

  // ------------------------------------------------------------------ video compressor
  var QMAP = { low: 'QUALITY_LOW', medium: 'QUALITY_MEDIUM', high: 'QUALITY_HIGH' };
  function even(n) { return Math.max(2, Math.round(n / 2) * 2); }
  function compressVideo() {
    var it = state.items[0], info = state.info, name = base(it.file.name);
    var mode = radio('vMode'), q = radio('vQ') || 'medium', res = +(radio('vRes') || 0), mute = document.getElementById('vMute').checked;
    var targetMB = num('vMB');
    if (mode === 'size' && !(targetMB > 0)) return say('Type the size you need, such as 16 MB.', true);
    if (mode === 'size' && targetMB * 1048576 >= it.file.size) return say('This video is already ' + size(it.file.size) + ', smaller than ' + targetMB + ' MB. It needs no compressing.', false);
    var video = { codec: 'avc', forceTranscode: true };
    var short = Math.min(info.w, info.h);
    if (res && short > res) {
      var k = res / short; video.width = even(info.w * k); video.height = even(info.h * k); video.fit = 'contain';
    }
    var audioKbps = mute || !info.at ? 0 : (info.akbps || 128);
    if (mode === 'size') {
      var bits = targetMB * 1048576 * 8 * 0.94, vb = bits / Math.max(1, info.dur) - audioKbps * 1000;
      if (vb < 120000) return say('A ' + time(info.dur) + ' video can\u2019t fit in ' + targetMB + ' MB and still be watchable. Try at least ' +
        Math.ceil(((120000 + audioKbps * 1000) * info.dur) / 8 / 1048576 / 0.94) + ' MB, or pick a lower resolution and Quality.', true);
      video.bitrate = Math.round(vb);
    }
    busy(true); state.stopped = false; say('');
    var tick = progress('Compressing your video\u2026 Keep this page open.');
    mb().then(function (M) {
      if (!video.bitrate) video.bitrate = M[QMAP[q]];
      return M.canEncodeVideo('avc', { width: video.width || even(info.w), height: video.height || even(info.h), bitrate: typeof video.bitrate === 'number' ? video.bitrate : undefined })
        .then(function (ok) {
          if (!ok) throw new Error('enc');
          var input = new M.Input({ source: new M.BlobSource(it.file), formats: M.ALL_FORMATS });
          var output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
          var audio = mute ? { discard: true } : {};
          return M.Conversion.init({ input: input, output: output, video: video, audio: audio, showWarnings: false }).then(function (conv) {
            if (!conv.isValid) throw new Error('codec');
            var lostSound = !mute && info.at && conv.discardedTracks.some(function (d) { return d.track.type === 'audio'; });
            state.conv = conv; conv.onProgress = tick;
            return conv.execute().then(function () {
              var blob = new Blob([output.target.buffer], { type: 'video/mp4' });
              var saved = 1 - blob.size / it.file.size, fname = name + '-small.mp4';
              var line = saved > 0.02 ? 'Done. ' + size(it.file.size) + ' \u2192 ' + size(blob.size) + ', ' + Math.round(saved * 100) + '% smaller.'
                : 'Done, but the new file (' + size(blob.size) + ') isn\u2019t smaller than the original. Pick Smallest, a lower resolution or a target size.';
              if (mode === 'size' && blob.size > targetMB * 1048576) line += ' It came out a little over ' + targetMB + ' MB, so try a slightly smaller target.';
              if (lostSound) line += ' This browser couldn\u2019t keep the sound, so the video is silent. Chrome on a computer usually can.';
              out.innerHTML = '<p class="p-done">' + line + '</p>' + link(blob, fname, 'Download video') + '<video class="m-play" controls playsinline src="' + urls[urls.length - 1] + '"></video>';
              showOut();
            });
          });
        });
    }).catch(function (e) { fail(e); }).then(function () { state.conv = null; busy(false); });
  }

  function fail(e, custom) {
    var m = e && e.message;
    if (state.stopped || (e && /cancel/i.test(e.name || '') )) { out.innerHTML = ''; say('Stopped. Nothing was saved.'); return; }
    if (typeof console !== 'undefined') console.error(e);
    out.innerHTML = '';
    say(custom && m === 'm4a' ? custom :
      m === 'load' ? 'The video tool didn\u2019t load. Check your connection and reload the page.' :
      m === 'enc' ? 'This browser can\u2019t make MP4 video. Try Chrome or Edge on a computer, or update Safari.' :
      m === 'big' ? 'This browser can only handle the sound of videos up to 400 MB. Try Chrome on a computer for bigger files.' :
      m === 'codec' ? 'This browser can\u2019t read the sound or picture in this file. Try Chrome on a computer, or an MP4 file.' :
      /memory|allocation|Array buffer/i.test(String(m)) ? 'Your device ran out of memory. Try a shorter video, or a computer.' :
      'Something went wrong while processing this file. Try again, or try Chrome on a computer.', true);
  }

  // ------------------------------------------------------------------ images
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () { ok(img); URL.revokeObjectURL(u); };
      img.onerror = function () { URL.revokeObjectURL(u); no(new Error('img')); };
      img.src = u;
    });
  }
  function dims(src) { return { w: src.naturalWidth || src.width, h: src.naturalHeight || src.height }; }
  function loadDims() {
    return Promise.all(state.items.map(function (it) {
      if (it.w) return null;
      return decode(it.file).then(function (s) { var d = dims(s); it.w = d.w; it.h = d.h; if (s.close) s.close(); }).catch(function () { it.bad = true; });
    }));
  }
  function draw(src, w, h, crop, fmt) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    if (fmt === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    x.imageSmoothingQuality = 'high';
    if (crop) x.drawImage(src, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h); else x.drawImage(src, 0, 0, w, h);
    return c;
  }
  function blobOf(c, fmt, q) {
    return new Promise(function (ok, no) { c.toBlob(function (b) { if (b && b.size) ok(b); else no(new Error('canvas')); }, 'image/' + fmt, q); });
  }
  // Phones cap a picture's pixel count (iPhone: about 16.7 million). Bigger pictures come out blank, so scale them down first.
  var PHONE_PX = 16777216, IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  function capPx(t, max) {
    if (t.w * t.h <= max) return t;
    var k = Math.sqrt(max / (t.w * t.h)) * 0.999;
    return { w: Math.max(1, Math.floor(t.w * k)), h: Math.max(1, Math.floor(t.h * k)), crop: t.crop, capped: true };
  }
  function target(src, d) {
    var r = radio('iRes'), w = d.w, h = d.h, crop = null;
    if (r === 'pct') { var k = num('iPct') / 100; w = d.w * k; h = d.h * k; }
    if (r === 'px') {
      var W = num('iW'), H = num('iH');
      if (W > 0 && H > 0) {
        var s = Math.max(W / d.w, H / d.h), sw = W / s, sh = H / s;
        crop = { sx: (d.w - sw) / 2, sy: (d.h - sh) / 2, sw: sw, sh: sh }; w = W; h = H;
      } else if (W > 0) { w = W; h = d.h * W / d.w; } else if (H > 0) { h = H; w = d.w * H / d.h; }
    }
    return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), crop: crop };
  }
  // Highest quality that fits the byte limit; shrinks the picture when even low quality is too big.
  function fit(src, t, fmt, limit) {
    var w = t.w, h = t.h, tries = 0;
    function attempt() {
      var c = draw(src, w, h, t.crop, fmt), lo = 0.3, hi = 0.95, best = null;
      function step(n) {
        if (n === 0) return Promise.resolve(best);
        var mid = (lo + hi) / 2;
        return blobOf(c, fmt, mid).then(function (b) {
          if (b.size <= limit) { best = { blob: b, q: mid, w: w, h: h }; lo = mid; } else hi = mid;
          return step(n - 1);
        });
      }
      return blobOf(c, fmt, 0.95).then(function (b) {
        if (b.size <= limit) return { blob: b, q: 0.95, w: w, h: h };
        return step(7).then(function (r) {
          if (r) return r;
          return blobOf(c, fmt, 0.3).then(function (low) {
            if (low.size <= limit) return { blob: low, q: 0.3, w: w, h: h };
            if (++tries > 14 || w < 24 || h < 24) return { blob: low, q: 0.3, w: w, h: h, over: true };
            var k = Math.max(0.5, Math.min(0.9, Math.sqrt(limit / low.size) * 0.95));
            w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
            return attempt();
          });
        });
      });
    }
    return attempt();
  }

  function compressImages() {
    var fmt = radio('iFmt') || 'jpeg', mode = fmt === 'png' ? 'quality' : radio('iMode'), kb = num('iKB'), q = num('iQ') / 100;
    if (mode === 'size' && !(kb >= 5)) return say('Type a size of at least 5 KB.', true);
    var ext = fmt === 'jpeg' ? 'jpg' : fmt, limit = kb * 1024;
    if (fmt === 'webp') {
      var tc = document.createElement('canvas'); tc.width = tc.height = 2;
      if (tc.toDataURL('image/webp').indexOf('image/webp') < 0) return say('This browser can\u2019t save WebP. Choose JPG.', true);
    }
    busy(true); say('');
    var tick = progress('Compressing ' + state.items.length + (state.items.length > 1 ? ' photos\u2026' : ' photo\u2026'));
    $('.m-stop').hidden = true;
    var results = [], p = Promise.resolve();
    state.items.forEach(function (it, i) {
      p = p.then(function () {
        return decode(it.file).then(function (src) {
          var d = dims(src), want = target(src, d);
          function job(t) {
            return mode === 'size' ? fit(src, t, fmt, limit) :
              blobOf(draw(src, t.w, t.h, t.crop, fmt), fmt, fmt === 'png' ? undefined : q).then(function (b) { return { blob: b, w: t.w, h: t.h }; });
          }
          var t0 = IOS ? capPx(want, PHONE_PX) : want;
          return job(t0).catch(function (e) {
            if (e && e.message === 'canvas' && t0.w * t0.h > PHONE_PX / 4) { t0 = capPx(want, Math.min(PHONE_PX, t0.w * t0.h / 2)); t0.capped = true; return job(t0); }
            throw e;
          }).then(function (r) {
            if (src.close) src.close();
            r.it = it; r.want = want; r.capped = t0.capped; results.push(r);
          });
        }).catch(function () { results.push({ it: it, bad: true }); }).then(function () { tick((i + 1) / state.items.length); });
      });
    });
    p.then(function () {
      var rows = results.map(function (r) {
        if (r.bad) return '<li class="m-res"><b>' + esc(r.it.file.name) + '</b><small>Couldn\u2019t open this image. Save it as JPG and try again.</small></li>';
        var nm = base(r.it.file.name) + '-' + (mode === 'size' ? Math.round(kb) + 'kb' : 'small') + '.' + ext;
        var shrunk = r.w < r.want.w || r.h < r.want.h;
        var grew = r.blob.size > r.it.file.size;
        var note = r.over ? ' <span class="warn">Still over ' + kb + ' KB even at the smallest size.</span>' :
          (grew && mode === 'size' ? ' <span class="m-note">This photo was already small, so the new copy is a little bigger. Both are under ' + kb + ' KB.</span>' :
          grew ? ' <span class="warn">Bigger than the original. Lower the quality or choose JPG.</span>' :
          (shrunk && r.capped && mode !== 'size' ? ' <span class="warn">Made smaller than ' + r.want.w + '\u00d7' + r.want.h + ', because this phone can\u2019t handle a picture that big.</span>' :
          (shrunk ? ' <span class="m-note">Shrunk from ' + r.want.w + '\u00d7' + r.want.h + ' to fit under ' + kb + ' KB.</span>' : '')));
        return '<li class="m-res"><span><b>' + esc(nm) + '</b><small>' + size(r.it.file.size) + ' \u2192 ' + size(r.blob.size) + ' \u00b7 ' + r.w + '\u00d7' + r.h + '</small>' + note + '</span>' +
          link(r.blob, nm, 'Download') + '</li>';
      });
      var good = results.filter(function (r) { return !r.bad; });
      var before = good.reduce(function (a, r) { return a + r.it.file.size; }, 0), after = good.reduce(function (a, r) { return a + r.blob.size; }, 0);
      var head = !good.length ? '' : '<p class="p-done">Done. ' + (after < before ? size(before) + ' \u2192 ' + size(after) + ', ' + Math.round((1 - after / before) * 100) + '% smaller.' :
        (good.length > 1 ? good.length + ' photos are ready.' : 'Your photo is ready.')) + '</p>';
      out.innerHTML = head + '<ul class="m-list">' + rows.join('') + '</ul>' +
        (good.length > 1 ? '<button type="button" class="btn m-all">Download all ' + good.length + '</button>' : '');
      showOut();
      var all = $('.m-all');
      if (all) all.addEventListener('click', function () {
        var as = out.querySelectorAll('a.p-dl'), k = 0;
        (function next() { if (k < as.length) { as[k++].click(); setTimeout(next, 350); } })();
      });
    }).catch(function (e) { fail(e); }).then(function () { busy(false); });
  }

  go.addEventListener('click', function () {
    if (state.busy || !ready()) return;
    clearOut();
    if (TOOL === 'mp3') toAudio(); else if (TOOL === 'video') compressVideo(); else compressImages();
  });
  window.addEventListener('beforeunload', function (e) { if (state.busy && TOOL !== 'image') { e.preventDefault(); e.returnValue = ''; } });
  render();
})();
