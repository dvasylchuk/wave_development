// Where the visitor came from: /go/<slug> adds ?src=<slug>&cid=<click id>. Kept in localStorage for 30 days,
// so the order is attributed even when an in-app browser (Instagram, Telegram) drops cookies.
(function () {
  var KEY = 'wv_src', DAYS = 30;
  var read = function () { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && Date.now() - v.at < DAYS * 864e5 ? v : null; } catch (e) { return null; } };
  var p = new URLSearchParams(location.search);
  var src = p.get('src'), cid = Number(p.get('cid')) || undefined;
  var cur = read();
  if (src && /^[a-z0-9-]{1,40}$/.test(src)) {
    cur = { first: cur ? cur.first : src, last: src, cid: cid, at: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { /* private mode */ }
    // Clean the address bar so a shared link doesn't credit the same source again.
    try { p.delete('src'); p.delete('cid'); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) { /* ignore */ }
  }
  var vid = null;
  try { vid = localStorage.getItem('wv_vid'); if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('wv_vid', vid); } } catch (e) { /* ignore */ }
  if (vid) document.cookie = 'wv_vid=' + vid + ';path=/;max-age=' + DAYS * 86400 + ';samesite=lax';
  window.waveSource = function () { var v = cur || read(); return v ? { last: v.last, first: v.first, clickId: v.cid } : undefined; };
  window.waveVisitor = function () { return vid || undefined; };
})();
