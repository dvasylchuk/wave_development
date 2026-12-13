(function () {
  var $ = function (s) { return document.querySelector(s); };
  var uah = function (n) { return n.toLocaleString('uk-UA') + ' ₴'; };
  var slug = location.pathname.split('/')[2] || '';
  var data = null, st = { typeId: null, qty: 1 }, viewed = false;
  var track = function (name, props) { if (window.waveTrack) window.waveTrack(name, slug, props); };

  var show = function (id) { ['loading', 'event', 'checkout', 'missing'].forEach(function (x) { $('#' + x).hidden = x !== id; }); $('#buybar').hidden = id !== 'event' || !current(); document.body.classList.toggle('hasbar', !$('#buybar').hidden); $('#foot').hidden = id === 'loading'; window.scrollTo(0, 0); };
  var items = function () { var o = data.offer; return (o.wave ? [o.wave] : []).concat(o.extras); };
  var current = function () { return data && items().find(function (i) { return i.id === st.typeId; }); };

  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  function renderEvent() {
    var e = data.event, o = data.offer;
    document.title = e.title + ' · квитки';
    $('#brand').textContent = e.brand;
    $('#title').textContent = e.title;
    $('#when').textContent = e.when;
    $('#venue').textContent = e.venue; $('#address').textContent = e.address;
    $('#desc').textContent = e.description; $('#notes').textContent = e.notes;
    $('#poster').src = e.poster || '/img/poster.webp';
    var map = e.mapUrl || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(e.venue + ', ' + e.address));
    $('#maplink').href = map;
    var mi = $('#mapimg'); mi.hidden = !e.mapImage; if (e.mapImage) { mi.href = map; mi.querySelector('img').src = e.mapImage; }
    // The seller's legal name is in the offer and contacts pages; here only how to reach us.
    var sel = $('#seller'); sel.textContent = data.seller.contact;
    if (data.seller.email) { sel.appendChild(document.createTextNode(' · ')); sel.appendChild(el('a', { href: 'mailto:' + data.seller.email }, data.seller.email)); }
    var list = items();
    if (!list.find(function (i) { return i.id === st.typeId; })) { st.typeId = list.length ? list[0].id : null; st.qty = 1; }
    var tiers = $('#tiers'); tiers.textContent = '';
    list.forEach(function (i) {
      var b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(i.id === st.typeId), class: 'tier' + (i.id === st.typeId ? ' sel' : '') });
      var n = el('div', { style: 'font-weight:600' }, i.name);
      if (i.low) n.appendChild(el('span', { class: 'hot' }, 'залишилось мало'));
      b.appendChild(n); b.appendChild(el('div', { class: 'price' }, uah(i.price)));
      b.appendChild(el('div', { class: 'note' }, i.info || (i.people > 1 ? 'Вхід для ' + i.people + ' людей' : 'Вхід для однієї людини')));
      b.onclick = function () { if (st.typeId !== i.id) track('ticket_select', { type: i.name, price: i.price }); st.typeId = i.id; st.qty = 1; renderEvent(); };
      tiers.appendChild(b);
    });
    var lad = $('#ladder'); lad.textContent = '';
    o.ladder.forEach(function (w) { var d = el('div', { class: w.state === 'now' ? 'now' : w.state === 'gone' ? 'gone' : '' }); d.appendChild(el('div', null, w.name)); d.appendChild(el('b', { class: 'mono' }, w.price + ' ₴')); lad.appendChild(d); });
    lad.hidden = o.ladder.length < 2;
    $('#soldout').hidden = list.length > 0 || !e.onSale ? list.length > 0 : false;
    if (!e.onSale) { $('#soldout').hidden = false; $('#soldout').textContent = 'Продаж квитків закрито.'; }
    $('#qtybox').hidden = !current();
    var c = current();
    if (c) {
      st.qty = Math.min(st.qty, c.max);
      $('#qty').textContent = st.qty;
      $('#qtyhint').textContent = c.people > 1 ? 'входів: ' + st.qty * c.people : 'квитків у замовленні';
      $('#minus').disabled = st.qty <= 1; $('#plus').disabled = st.qty >= c.max;
      $('#bbsum').textContent = uah(c.price * st.qty);
      $('#bbdesc').textContent = c.name + ' × ' + st.qty;
    }
  }

  function renderCheckout() {
    var c = current(); if (!c) { show('event'); return; }
    var s = $('#summary'); s.textContent = '';
    var row = function (a, b, big) { var d = el('div', { class: 'line' }); d.appendChild(el('span', null, a)); var v = el('b', big ? { class: 'disp', style: 'font-size:20px' } : null, b); d.appendChild(v); s.appendChild(d); };
    row(c.name + ' × ' + st.qty, uah(c.price * st.qty));
    row('Входів', String(c.people * st.qty));
    row('Разом', uah(c.price * st.qty), true);
    $('#pay').textContent = 'Оплатити ' + uah(c.price * st.qty);
  }

  $('#minus').onclick = function () { st.qty = Math.max(1, st.qty - 1); renderEvent(); };
  $('#plus').onclick = function () { var c = current(); st.qty = Math.min(c ? c.max : 1, st.qty + 1); renderEvent(); };
  $('#buy').onclick = function () { var c = current(); if (c) track('checkout_open', { type: c.name, qty: st.qty, sum: c.price * st.qty }); renderCheckout(); show('checkout'); try { history.pushState({ step: 'checkout' }, ''); } catch (e) { /* ignore */ } };
  $('#back').onclick = function () { history.back(); };
  window.addEventListener('popstate', function () { show(history.state && history.state.step === 'checkout' ? 'checkout' : 'event'); });

  // Remember contact details on this device only, to make a second purchase faster.
  try { var saved = JSON.parse(localStorage.getItem('wv_contact') || 'null'); if (saved) { $('#name').value = saved.name || ''; $('#email').value = saved.email || ''; $('#phone').value = saved.phone || ''; } } catch (e) { /* ignore */ }

  $('#form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var err = $('#formerr'); err.hidden = true;
    var fail = function (msg, field) { err.textContent = msg; err.hidden = false; if (field) { var f = document.getElementById(field); if (f) f.focus(); } };
    var name = $('#name').value.trim(), email = $('#email').value.trim(), phone = $('#phone').value.trim();
    if (name.length < 2) return fail('Вкажи ім\'я', 'name');
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Перевір пошту', 'email');
    if (!/^\+?[\d\s()-]{9,20}$/.test(phone)) return fail('Перевір телефон', 'phone');
    if (!$('#agree').checked) return fail('Потрібна згода з офертою', 'agree');
    var c = current(); if (!c) return;
    var btn = $('#pay'); btn.disabled = true; btn.textContent = 'Переходимо до оплати…';
    try { localStorage.setItem('wv_contact', JSON.stringify({ name: name, email: email, phone: phone })); } catch (e) { /* ignore */ }
    fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ eventSlug: slug, typeId: c.id, qty: st.qty, name: name, email: email, phone: phone, agree: true,
        source: window.waveSource && window.waveSource(), visitor: window.waveVisitor && window.waveVisitor() }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok) { btn.disabled = false; renderCheckout(); fail(x.j.error || 'Не вдалося оформити. Спробуй ще раз.', x.j.field); load(); return; }
        try { var mine = JSON.parse(localStorage.getItem('wv_orders') || '[]'); mine.unshift({ url: x.j.ticketUrl, at: Date.now() }); localStorage.setItem('wv_orders', JSON.stringify(mine.slice(0, 20))); } catch (e) { /* ignore */ }
        location.href = x.j.payUrl;
      })
      .catch(function () { btn.disabled = false; renderCheckout(); fail('Немає зв\'язку. Перевір інтернет і спробуй ще раз.'); });
  });

  function load() {
    return fetch('/api/events/' + encodeURIComponent(slug), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (j) {
        data = j; renderEvent(); if ($('#loading').hidden === false) show('event');
        if (!viewed) { viewed = true; var w = j.offer.wave; track('page_view', { wave: w ? w.name : null, price: w ? w.price : null }); }
      })
      .catch(function () { if (!data) show('missing'); });
  }
  load();
  // Prices and waves can change while the page is open (a wave sells out): refresh every minute.
  setInterval(function () { if (!$('#event').hidden) load(); }, 60000);
})();
