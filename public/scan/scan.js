(function () {
  var $ = function (s) { return document.querySelector(s); };
  var DEVICE = (function () { try { var d = localStorage.getItem('wv_device'); if (!d) { d = 'тел-' + Math.random().toString(36).slice(2, 6); localStorage.setItem('wv_device', d); } return d; } catch (e) { return 'тел'; } })();
  var eventId = null, cache = {}, queue = [], last = { code: null, at: 0 }, stream = null, track = null;
  var MSG = { already: 'Вже пройшов', not_found: 'Квиток не знайдено', void: 'Квиток повернено, не дійсний', wrong_event: 'Квиток на іншу подію' };

  function api(path, body) {
    return fetch(path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (r.status === 401) { showLogin(); throw new Error('auth'); } if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  }
  function save() { try { localStorage.setItem('wv_scan_' + eventId, JSON.stringify({ cache: cache, queue: queue, at: $('#synced').textContent })); } catch (e) { /* full */ } }
  function restore() { try { var s = JSON.parse(localStorage.getItem('wv_scan_' + eventId) || 'null'); if (s) { cache = s.cache || {}; queue = s.queue || []; $('#synced').textContent = s.at || '—'; } else { cache = {}; queue = []; } } catch (e) { cache = {}; queue = []; } }
  function counts() {
    var vals = Object.keys(cache).map(function (k) { return cache[k]; });
    $('#total').textContent = vals.filter(function (t) { return !t.void; }).length;
    $('#inside').textContent = vals.filter(function (t) { return t.in; }).length;
    $('#queue').textContent = queue.length;
  }
  function online(on) { $('#net').textContent = on ? 'онлайн' : 'без інтернету'; $('#net').classList.toggle('off', !on); }

  function showLogin() { $('#login').hidden = false; $('#app').hidden = true; }
  $('#login').addEventListener('submit', function (e) {
    e.preventDefault();
    api('/api/staff/login', { email: $('#lemail').value, password: $('#lpass').value }).then(start).catch(function () { $('#lerr').textContent = 'Невірна пошта або пароль'; $('#lerr').hidden = false; });
  });

  function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    api('/api/scan/events').then(function (j) {
      $('#ev').innerHTML = j.events.map(function (e) { return '<option value="' + e.id + '">' + e.title.replace(/[<>&]/g, '') + ' · ' + new Date(e.starts_at).toLocaleDateString('uk-UA') + '</option>'; }).join('') || '<option>Подій немає</option>';
      var saved = Number(localStorage.getItem('wv_scan_event'));
      eventId = j.events.some(function (e) { return e.id === saved; }) ? saved : (j.events[0] && j.events[0].id);
      if (eventId) { $('#ev').value = eventId; restore(); counts(); refresh(); }
    }).catch(function () {
      // Offline start: use the last event and its cached list.
      eventId = Number(localStorage.getItem('wv_scan_event')) || null; if (eventId) { restore(); counts(); } online(false);
    });
  }
  $('#ev').onchange = function () { eventId = Number(this.value); try { localStorage.setItem('wv_scan_event', eventId); } catch (e) { /* ignore */ } restore(); counts(); refresh(); };

  // Pull the ticket list (for offline checks) and push offline scans.
  function refresh() {
    if (!eventId) return Promise.resolve();
    try { localStorage.setItem('wv_scan_event', eventId); } catch (e) { /* ignore */ }
    return flush().then(function () { return api('/api/scan/events/' + eventId + '/tickets'); }).then(function (j) {
      var next = {};
      j.tickets.forEach(function (t) { next[t.code] = { type: t.type, of: t.of_group, order: t.order_code, void: t.void, in: !!t.checked_in_at, at: t.checked_in_at }; });
      queue.forEach(function (q) { if (next[q.code]) next[q.code].in = true; });
      cache = next; $('#synced').textContent = new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }); save(); counts(); online(true);
    }).catch(function (e) { if (e.message !== 'auth') online(false); });
  }
  function flush() {
    if (!queue.length) return Promise.resolve();
    var batch = queue.slice();
    return api('/api/scan/sync', { eventId: eventId, device: DEVICE, scans: batch }).then(function (j) {
      queue = queue.slice(batch.length); save(); counts();
      var dup = j.results.filter(function (r) { return r.result === 'already'; });
      if (dup.length) result('warn', 'Синхронізовано. Увага: ' + dup.length + ' з офлайн-проходів уже були використані на іншому телефоні');
    });
  }
  setInterval(refresh, 30000);
  window.addEventListener('online', refresh);

  function result(kind, text) { var r = $('#res'); r.className = 'res ' + kind; r.textContent = text; if (navigator.vibrate) navigator.vibrate(kind === 'ok' ? 80 : [60, 60, 60]); }
  function parse(raw) { var m = String(raw).trim().toUpperCase().match(/([A-Z2-9]{14})\/?$/); return m ? m[1] : null; }

  function check(raw) {
    var code = parse(raw);
    if (!code) { result('bad', 'Це не квиток Wave'); return; }
    if (code === last.code && Date.now() - last.at < 4000) return; // the same QR stays in the frame
    last = { code: code, at: Date.now() };
    api('/api/scan/checkin', { eventId: eventId, code: code, device: DEVICE }).then(function (r) {
      online(true);
      if (r.result === 'ok') { if (cache[code]) cache[code].in = true; save(); result('ok', 'Можна заходити · ' + r.type + (r.group ? ' · ' + r.group : '')); }
      else result('bad', (MSG[r.result] || r.result) + (r.at ? ' о ' + new Date(r.at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) : ''));
      if (typeof r.inside === 'number') $('#inside').textContent = r.inside;
    }).catch(function (e) {
      if (e.message === 'auth') return;
      online(false);
      var t = cache[code];
      if (!t) { result('bad', 'Немає в списку на телефоні. Перевір, коли буде інтернет'); return; }
      if (t.void) { result('bad', MSG.void); return; }
      if (t.in) { result('bad', MSG.already + ' (за даними телефона)'); return; }
      t.in = true; queue.push({ code: code, at: new Date().toISOString() }); save(); counts();
      result('ok', 'Можна заходити · ' + t.type + ' · без інтернету');
    });
  }
  $('#manual').addEventListener('submit', function (e) { e.preventDefault(); check($('#code').value); $('#code').value = ''; });

  // Camera + jsQR (works in Safari on iPhone too, unlike BarcodeDetector).
  var video = $('#video'), canvas = $('#canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  function tick() {
    if (!stream) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      var w = Math.min(640, video.videoWidth), h = Math.round(video.videoHeight * w / video.videoWidth);
      canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
      var img = ctx.getImageData(0, 0, w, h);
      var qr = window.jsQR && window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
      if (qr && qr.data) check(qr.data);
    }
    setTimeout(function () { requestAnimationFrame(tick); }, 120);
  }
  $('#startcam').onclick = function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { result('bad', 'Камера недоступна в цьому браузері. Введи код вручну'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
      stream = s; track = s.getVideoTracks()[0]; video.srcObject = s; video.play(); $('#startcam').hidden = true;
      var caps = track.getCapabilities ? track.getCapabilities() : {}; $('#torch').hidden = !caps.torch;
      tick();
    }).catch(function () { result('bad', 'Немає доступу до камери. Дозволь його в налаштуваннях браузера'); });
  };
  var torchOn = false;
  $('#torch').onclick = function () { torchOn = !torchOn; track && track.applyConstraints({ advanced: [{ torch: torchOn }] }).catch(function () { /* ignore */ }); };

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/scan/sw.js', { scope: '/scan/' }).catch(function () { /* ignore */ });
  api('/api/staff/me').then(start).catch(function (e) { if (e.message === 'auth') return; start(); });
})();
