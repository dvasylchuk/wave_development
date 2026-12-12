(function () {
  var $ = function (s) { return document.querySelector(s); };
  var token = location.pathname.split('/')[2] || '';
  var tries = 0;
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  function show(id) { ['wait', 'paid', 'bad'].forEach(function (x) { $('#' + x).hidden = x !== id; }); }

  function render(o) {
    if (o.status === 'paid') {
      show('paid');
      var short = o.event.when.match(/\d{1,2}\s\S+/);
      $('#date').textContent = short ? short[0] : '';
      $('#msg').textContent = 'Квиток надіслали на ' + o.email + '. Покажи QR на вході.' + (o.tickets.length > 1 ? ' Кожен QR це окремий вхід: друзям можна переслати свій.' : '');
      $('#facts').textContent = o.event.title + ' · ' + o.event.when + ' · ' + o.event.venue + ', ' + o.event.address + ' · замовлення ' + o.code;
      var box = $('#stubs'); box.textContent = '';
      o.tickets.forEach(function (t, i) {
        var a = el('article', { class: 'stub' + (t.used ? ' used' : '') });
        var top = el('div', { class: 'top' });
        var l = el('div'); var h = el('div', { class: 'disp', style: 'font-size:20px' }, o.event.title); l.appendChild(h); l.appendChild(el('div', { class: 'mono small muted' }, o.event.when));
        top.appendChild(l); top.appendChild(el('div', { class: 'mono small', style: 'text-align:right' }, o.tickets.length > 1 ? (i + 1) + ' з ' + o.tickets.length : '1 вхід'));
        a.appendChild(top); a.appendChild(el('div', { class: 'cut' }));
        var q = el('div', { class: 'qr' });
        q.appendChild(el('img', { src: '/qr/' + t.code + '.png', alt: 'QR-код квитка ' + t.code, width: '230', height: '230' }));
        q.appendChild(el('div', { class: 'mono small' }, t.code));
        q.appendChild(el('div', { style: 'font-weight:600' }, t.used ? 'Вже використано' : (i === 0 ? o.name : 'Гість ' + (i + 1))));
        q.appendChild(el('div', { class: 'small', style: 'color:#41656a' }, t.type));
        a.appendChild(q); box.appendChild(a);
      });
      return;
    }
    if (o.status === 'pending') {
      show('wait');
      if (tries++ < 60) setTimeout(load, 3000);
      else $('#waitmsg').textContent = 'Оплата ще не підтвердилась. Якщо гроші списались, квиток прийде на пошту протягом кількох хвилин. Питання: @nextwave_party.';
      return;
    }
    show('bad');
    var refunded = o.status === 'refunded';
    $('#badtitle').textContent = refunded ? 'Замовлення повернено' : 'Оплата не пройшла';
    $('#badmsg').textContent = refunded ? 'Гроші повертаються на картку. Квиток більше не дійсний.' : 'Гроші не списано. Місця знову у продажу, спробуй оформити ще раз.';
    $('#again').href = '/e/' + o.event.slug;
    $('#again').hidden = refunded;
  }
  function load() {
    fetch('/api/tickets/' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) { if (r.status === 404) throw new Error('404'); return r.json(); })
      .then(render)
      .catch(function (e) { if (String(e.message) === '404') { show('bad'); $('#badtitle').textContent = 'Квиток не знайдено'; $('#badmsg').textContent = 'Перевір посилання з листа.'; $('#again').hidden = true; } else setTimeout(load, 5000); });
  }
  load();
})();
