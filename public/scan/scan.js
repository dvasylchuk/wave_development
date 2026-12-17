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
    // A WayForPay ticket may hold several people; a site ticket is always one.
    $('#total').textContent = vals.reduce(function (n, t) { return n + (t.void ? 0 : (t.people || 1)); }, 0);
    $('#inside').textContent = vals.reduce(function (n, t) { return n + (t.people ? t.used : (t.in ? 1 : 0)); }, 0);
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
      (j.external || []).forEach(function (t) { next[t.code] = { type: (t.type ? t.type + ' · ' : '') + 'WayForPay', people: t.people, used: t.used, void: t.void, at: t.last_at }; });
      queue.forEach(function (q) { var t = next[q.code]; if (t) { if (t.people) t.used = Math.min(t.people, t.used + 1); else t.in = true; } });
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
  function parse(raw) {
    // WayForPay: the QR holds WFPT00000000-0000, the ticket prints it without WFPT.
    var w = String(raw).trim().match(/^(?:WFPT)?(\d{8}-\d{4})$/i); if (w) return 'WFPT' + w[1];
    var m = String(raw).trim().toUpperCase().match(/([A-Z2-9]{14})\/?$/); return m ? m[1] : null;
  }
  // One QR for several people: each tap lets in one more, so friends who came together need no second scan.
  function more(code, left) { var b = $('#more'); b.hidden = !(left > 0); b.dataset.code = code || ''; b.textContent = 'Пустити ще одного (лишилось ' + left + ')'; }
  $('#more').onclick = function () { var c = this.dataset.code; this.hidden = true; check(c, true); };

  function check(raw, again) {
    var code = parse(raw);
    if (!code) { more('', 0); result('bad', 'Це не квиток Wave'); return; }
    // While the same QR stays in the frame it is one scan: otherwise "ok" turns into "already" and a ticket for three loses passes.
    if (!again && code === last.code && Date.now() - last.at < 2500) { last.at = Date.now(); return; }
    last = { code: code, at: Date.now() };
    more('', 0);
    api('/api/scan/checkin', { eventId: eventId, code: code, device: DEVICE }).then(function (r) {
      online(true);
      if (r.result === 'ok') { var c = cache[code]; if (c) { if (c.people) c.used = c.people - (r.left || 0); else c.in = true; } save(); more(code, r.left || 0); result('ok', 'Можна заходити · ' + r.type + (r.group ? ' · ' + r.group : '')); }
      else if (r.result === 'not_found' && /^WFPT/.test(code)) result('bad', 'Цього квитка WayForPay немає в списку. Перевір у кабінеті WayForPay');
      else result('bad', (MSG[r.result] || r.result) + (r.group ? ' · ' + r.group : '') + (r.at ? ' о ' + new Date(r.at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) : ''));
      if (typeof r.inside === 'number') $('#inside').textContent = r.inside;
    }).catch(function (e) {
      if (e.message === 'auth') return;
      online(false);
      var t = cache[code];
      if (!t) { result('bad', 'Немає в списку на телефоні. Перевір, коли буде інтернет'); return; }
      if (t.void) { result('bad', MSG.void); return; }
      if (t.people ? t.used >= t.people : t.in) { result('bad', MSG.already + ' (за даними телефона)'); return; }
      if (t.people) t.used++; else t.in = true;
      queue.push({ code: code, at: new Date().toISOString() }); save(); counts(); more(code, t.people ? t.people - t.used : 0);
      result('ok', 'Можна заходити · ' + t.type + (t.people > 1 ? ' · ' + t.used + ' з ' + t.people : '') + ' · без інтернету');
    });
  }
  $('#manual').addEventListener('submit', function (e) { e.preventDefault(); check($('#code').value, true); $('#code').value = ''; });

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
