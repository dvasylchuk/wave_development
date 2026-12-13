// Where the visitor came from, kept in localStorage for 30 days (in-app browsers like Instagram may drop cookies):
// - /go/<slug> adds ?src=<slug>&cid=<click id> and passes the link's UTM tags on;
// - UTM tags without our link (an ad with its own tags) count too;
// - otherwise the referring site, but only if nothing better is known.
// waveTrack(name, eventSlug, props) sends a funnel event with that source.
(function () {
  var KEY = 'wv_src', DAYS = 30, UTM = ['utm_source', 'utm_campaign', 'utm_content'];
  var read = function () { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && Date.now() - v.at < DAYS * 864e5 ? v : null; } catch (e) { return null; } };
  var save = function (v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var p = new URLSearchParams(location.search);
  var src = p.get('src'), cid = Number(p.get('cid')) || undefined;
  var cur = read();
  var utm = {}; UTM.forEach(function (k) { var v = p.get(k); if (v) utm[k] = v.slice(0, 100); });
  var hasLink = !!src && /^[a-z0-9-]{1,40}$/.test(src);
  if (hasLink || utm.utm_source) {
    cur = { first: cur && cur.first ? cur.first : (hasLink ? src : undefined), last: hasLink ? src : undefined, cid: cid, utm: utm, at: Date.now() };
    save(cur);
    // Clean the address bar so a shared link doesn't credit the same source again.
    try { ['src', 'cid'].concat(UTM).forEach(function (k) { p.delete(k); }); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) { /* ignore */ }
  } else if (!cur) {
    var ref = null; try { ref = document.referrer ? new URL(document.referrer).host : null; } catch (e) { /* ignore */ }
    if (ref && ref !== location.host) { cur = { ref: ref, utm: {}, at: Date.now() }; save(cur); }
  }
  var vid = null;
  try { vid = localStorage.getItem('wv_vid'); if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('wv_vid', vid); } } catch (e) { /* ignore */ }
  if (vid) document.cookie = 'wv_vid=' + vid + ';path=/;max-age=' + DAYS * 86400 + ';samesite=lax';
  window.waveSource = function () { var v = cur || read(); return v && v.last ? { last: v.last, first: v.first, clickId: v.cid } : undefined; };
  window.waveVisitor = function () { return vid || undefined; };
  window.waveTrack = function (name, eventSlug, props) {
    var v = cur || read() || {};
    var u = v.utm || {};
    var body = { name: name, eventSlug: eventSlug, visitor: vid, props: props || {},
      touch: { link: v.last || null, utm_source: u.utm_source || null, utm_campaign: u.utm_campaign || null, utm_content: u.utm_content || null, ref: v.ref || null } };
    try { fetch('/api/t', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'same-origin' }).catch(function () { /* analytics never blocks */ }); } catch (e) { /* ignore */ }
  };
})();
