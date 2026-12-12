(function () {
  'use strict';
  var CFG = window.SHOP_CONFIG || {};
  var PRODUCTS = window.PRODUCTS || [];
  var BY = {};
  PRODUCTS.forEach(function (p) { BY[p.id] = p; });
  var TG = CFG.telegramUser || 'V1roze';
  var CARD = String(CFG.cardNumber || '').replace(/\D/g, '');
  var HOLDER = CFG.cardHolder || CFG.seller || '';
  function cardPretty(n) { return n.replace(/(\d{4})(?=\d)/g, '$1 '); }
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var COLORS = {
    sg: 'Сріблясто-сірий', bk: 'Чорний', wh: 'Білий', tq: 'Бірюзовий',
    ye: 'Прозоро-жовтий', pk: 'Прозоро-рожевий', bw: 'Чорно-білий'
  };
  var CATS = [['all', 'Усі'], ['anti', 'Антистрес'], ['decor', 'Декор і колекції'], ['toys', 'Іграшки'], ['useful', 'Корисне й подарунки']];
  var REGIONS = ['Вінницька', 'Волинська', 'Дніпропетровська', 'Донецька', 'Житомирська', 'Закарпатська', 'Запорізька',
    'Івано-Франківська', 'Київська', 'Кіровоградська', 'Луганська', 'Львівська', 'Миколаївська', 'Одеська', 'Полтавська',
    'Рівненська', 'Сумська', 'Тернопільська', 'Харківська', 'Херсонська', 'Хмельницька', 'Черкаська', 'Чернівецька',
    'Чернігівська', 'м. Київ'];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' грн'; }
  function plural(n, f) {
    var a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return f[0];
    if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return f[1];
    return f[2];
  }
  function tgLink(text) { return 'https://t.me/' + TG + (text ? '?text=' + encodeURIComponent(text) : ''); }
  function hasVideo(p) { return p.media.some(function (m) { return m.t === 'video'; }); }

  function copyText(text) {
    function fallback() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy'));
      });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }
  function flash(btn, ok, fail) {
    var old = btn.dataset.label || btn.textContent;
    btn.dataset.label = old;
    return function (success) {
      btn.textContent = success ? ok : fail;
      setTimeout(function () { btn.textContent = old; }, 2200);
    };
  }

  /* ---------- кошик ---------- */
  var KEY = '3dm-cart-v1';
  function clean(l) {
    var p = l && BY[l.id];
    if (!p || p.colors.indexOf(l.color) < 0) return null;
    var opts = {}, ok = true;
    (p.options || []).forEach(function (o) {
      var v = l.opts && l.opts[o.key];
      if (o.values.indexOf(v) < 0) ok = false; else opts[o.key] = v;
    });
    if (!ok) return null;
    return { id: p.id, color: l.color, opts: opts, qty: Math.max(1, Math.min(99, parseInt(l.qty, 10) || 1)) };
  }
  function loadCart() {
    try {
      var arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr.map(clean).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  var cart = loadCart();
  function saveCart() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) { /* без збереження */ } }
  function lineKey(l) { return [l.id, l.color, l.opts.model || '', l.opts.pattern || ''].join('|'); }
  function lineDesc(l) {
    var a = [COLORS[l.color]];
    if (l.opts.model) a.push(l.opts.model);
    if (l.opts.pattern) a.push(l.opts.pattern);
    return a.join(', ');
  }
  function count() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function sum() { return cart.reduce(function (s, l) { return s + l.qty * BY[l.id].price; }, 0); }
  function addToCart(id, color, opts, qty) {
    var line = { id: id, color: color, opts: opts, qty: qty }, k = lineKey(line), found = false;
    cart.forEach(function (l) { if (lineKey(l) === k) { l.qty = Math.min(99, l.qty + qty); found = true; } });
    if (!found) cart.push(line);
    saveCart(); renderCart();
  }

  /* ---------- вікна ---------- */
  var dlgP = $('#productDlg'), dlgC = $('#cartDlg'), dlgO = $('#orderDlg');
  [dlgP, dlgC, dlgO].forEach(function (d) {
    var down = false;
    d.addEventListener('pointerdown', function (e) { down = e.target === d; });
    d.addEventListener('click', function (e) { if (e.target === d && down) d.close(); down = false; });
    $$('[data-close]', d).forEach(function (b) { b.addEventListener('click', function () { d.close(); }); });
  });
  function openDlg(d) { if (!d.open) d.showModal(); }

  /* ---------- каталог ---------- */
  var state = { cat: 'all', q: '', sort: 'rec' };
  function renderChips() {
    $('#chips').innerHTML = CATS.map(function (c) {
      var n = c[0] === 'all' ? PRODUCTS.length : PRODUCTS.filter(function (p) { return p.cat === c[0]; }).length;
      return '<button type="button" class="chip" data-cat="' + c[0] + '" aria-pressed="' + (state.cat === c[0]) + '">' +
        esc(c[1]) + '<small>' + n + '</small></button>';
    }).join('');
  }
  function renderGrid() {
    var q = state.q.trim().toLowerCase();
    var list = PRODUCTS.filter(function (p) {
      return (state.cat === 'all' || p.cat === state.cat) &&
        (!q || (p.name + ' ' + p.desc.join(' ')).toLowerCase().indexOf(q) >= 0);
    });
    if (state.sort === 'up') list = list.slice().sort(function (a, b) { return a.price - b.price; });
    if (state.sort === 'down') list = list.slice().sort(function (a, b) { return b.price - a.price; });
    $('#grid').innerHTML = list.map(function (p, i) {
      return '<a class="card" href="#p-' + p.id + '" data-id="' + p.id + '">' +
        '<span class="card-img"><img src="' + p.cover + '" width="640" height="800" alt="' + esc(p.name) + '" ' +
        (i > 3 ? 'loading="lazy" ' : '') + 'decoding="async">' +
        (hasVideo(p) ? '<span class="badge">▶ відео</span>' : '') + '</span>' +
        '<span class="card-body"><span class="card-name">' + esc(p.name) + '</span>' +
        '<span class="card-size">' + esc(p.size || 'Під ваш iPhone') + '</span>' +
        '<span class="card-row"><span class="card-price">' + money(p.price) + '</span><span class="card-go">Обрати</span></span></span></a>';
    }).join('');
    $('#empty').hidden = list.length > 0;
  }
  $('#chips').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat; renderChips(); renderGrid();
  });
  $('#search').addEventListener('input', function (e) { state.q = e.target.value; renderGrid(); });
  $('#sort').addEventListener('change', function (e) { state.sort = e.target.value; renderGrid(); });
  $('#grid').addEventListener('click', function (e) {
    var a = e.target.closest('a.card');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    setHash('p-' + a.dataset.id);
    openProduct(a.dataset.id);
  });

  function setHash(h) { try { location.hash = h; } catch (e) { /* ігноруємо */ } }
  function clearHash() {
    if (/^#p-/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ігноруємо */ }
    }
  }

  /* ---------- сторінка товару ---------- */
  var track = $('#track'), thumbs = $('#thumbs'), cur = null, io = null, raf = 0;

  function optionGroup(key, label, values, single) {
    return '<fieldset class="opt" data-key="' + key + '"><legend>' + esc(label) +
      (single ? ' <span>(єдиний варіант)</span>' : '') + '</legend><div class="opt-row">' +
      values.map(function (v, n) {
        var val = v;
        var text = key === 'color' ? COLORS[v] : v;
        var id = 'o-' + key + '-' + n;
        return '<label class="pick"><input type="radio" name="o-' + key + '" value="' + esc(val) + '" id="' + id + '"' +
          (single ? ' checked' : '') + '><span>' + (key === 'color' ? '<i class="swatch c-' + v + '"></i>' : '') + esc(text) + '</span></label>';
      }).join('') + '</div></fieldset>';
  }

  function openProduct(id) {
    var p = BY[id];
    if (!p) return;
    if (dlgP.open && cur === p) return;
    cur = p;
    $('#pName').textContent = p.name;
    $('#pPrice').textContent = money(p.price) + (p.id === 'chohol' ? ' за шт' : '');
    $('#pDesc').innerHTML = p.desc.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    var specs = [['Матеріал', 'PETG']];
    if (p.size) specs.push(['Розмір', p.size]);
    specs.push(['Стан', 'новий, друкую під замовлення']);
    specs.push(['Відправка', 'із Запоріжжя за 1–3 дні, Новою поштою або Укрпоштою']);
    $('#pSpecs').innerHTML = specs.map(function (s) { return '<dt>' + s[0] + '</dt><dd>' + esc(s[1]) + '</dd>'; }).join('');
    var opts = optionGroup('color', 'Колір', p.colors, p.colors.length === 1);
    (p.options || []).forEach(function (o) { opts += optionGroup(o.key, o.label, o.values, false); });
    $('#pOptions').innerHTML = opts + '<p class="muted">Відтінок на екрані може трохи відрізнятися від справжнього.</p>';
    $('#pQty').value = 1;
    $('#pError').hidden = true; $('#added').hidden = true;
    $('#askTg').href = tgLink('Доброго дня! Питання щодо «' + p.name + '»');

    track.innerHTML = p.media.map(function (m, i) {
      if (m.t === 'video') {
        return '<div class="slide"><video src="' + m.src + '" poster="' + m.poster + '" controls muted loop playsinline preload="none" aria-label="Відео: ' + esc(m.label.toLowerCase()) + '"></video></div>';
      }
      return '<div class="slide"><img src="' + m.src + '" width="' + m.w + '" height="' + m.h + '" alt="' + esc(p.name) + ', фото ' + (i + 1) + '"' + (i ? ' loading="lazy"' : '') + ' decoding="async"></div>';
    }).join('');
    thumbs.innerHTML = p.media.map(function (m, i) {
      return '<button type="button" class="thumb" data-i="' + i + '" aria-label="Показати ' + (i + 1) + ' з ' + p.media.length + (m.t === 'video' ? ' (відео)' : '') + '">' +
        '<img src="' + (m.t === 'video' ? m.poster : m.src) + '" alt="" loading="lazy">' + (m.t === 'video' ? '<i>▶</i>' : '') + '</button>';
    }).join('');
    var multi = p.media.length > 1;
    thumbs.hidden = !multi; $('#prev').hidden = !multi; $('#next').hidden = !multi;
    openDlg(dlgP);
    dlgP.scrollTop = 0; track.scrollLeft = 0;
    syncThumbs();
    if (io) io.disconnect();
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting && !reduce) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* потрібен дотик */ }); }
          else v.pause();
        });
      }, { root: track, threshold: 0.6 });
      $$('video', track).forEach(function (v) { io.observe(v); });
    }
  }
  function slideIndex() { return Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); }
  function goTo(i) {
    var n = cur ? cur.media.length : 1;
    i = Math.max(0, Math.min(n - 1, i));
    track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }
  function syncThumbs() {
    var i = slideIndex();
    $$('.thumb', thumbs).forEach(function (t, k) {
      if (k === i) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
    });
  }
  track.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(syncThumbs); }, { passive: true });
  track.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(slideIndex() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(slideIndex() - 1); }
  });
  $('#prev').addEventListener('click', function () { goTo(slideIndex() - 1); });
  $('#next').addEventListener('click', function () { goTo(slideIndex() + 1); });
  thumbs.addEventListener('click', function (e) {
    var b = e.target.closest('.thumb');
    if (b) goTo(parseInt(b.dataset.i, 10));
  });
  dlgP.addEventListener('close', function () {
    if (io) { io.disconnect(); io = null; }
    track.innerHTML = ''; cur = null; clearHash();
  });

  var qty = $('#pQty');
  function clampQty() { var v = parseInt(qty.value, 10); qty.value = isNaN(v) ? 1 : Math.max(1, Math.min(99, v)); }
  qty.addEventListener('change', clampQty);
  $('#qMinus').addEventListener('click', function () { clampQty(); qty.value = Math.max(1, +qty.value - 1); });
  $('#qPlus').addEventListener('click', function () { clampQty(); qty.value = Math.min(99, +qty.value + 1); });

  $('#buyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!cur) return;
    clampQty();
    var color = null, opts = {}, missing = [], firstBad = null;
    $$('#pOptions fieldset').forEach(function (fs) {
      var c = $('input:checked', fs), key = fs.dataset.key;
      if (!c) {
        missing.push($('legend', fs).textContent.replace(/\(.*\)/, '').trim().toLowerCase());
        if (!firstBad) firstBad = $('input', fs);
      } else if (key === 'color') color = c.value; else opts[key] = c.value;
    });
    var err = $('#pError');
    if (missing.length) {
      err.textContent = 'Оберіть: ' + missing.join(', ') + '.'; err.hidden = false;
      if (firstBad) firstBad.focus();
      return;
    }
    err.hidden = true;
    addToCart(cur.id, color, opts, +qty.value);
    $('#added').hidden = false;
  });
  $('#goCart').addEventListener('click', function () { dlgP.close(); openCart(); });
  $('#shareBtn').addEventListener('click', function (e) {
    if (!cur) return;
    var link = location.href.split('#')[0] + '#p-' + cur.id, done = flash(e.currentTarget, 'Скопійовано', 'Не вдалося скопіювати');
    copyText(link).then(function () { done(true); }, function () { done(false); });
  });

  /* ---------- кошик (вікно) ---------- */
  function renderCart() {
    var n = count(), s = sum();
    $('#cartCount').textContent = n;
    $('#floatCart').hidden = n === 0;
    $('#floatText').textContent = 'Кошик · ' + n + ' ' + plural(n, ['товар', 'товари', 'товарів']);
    $('#floatSum').textContent = money(s);
    $('#cartEmpty').hidden = n > 0;
    $('#cartFoot').hidden = n === 0;
    $('#cartTotal').textContent = money(s);
    $('#cartItems').innerHTML = cart.map(function (l, i) {
      var p = BY[l.id];
      return '<div class="line" data-i="' + i + '"><img src="' + p.cover + '" alt="" width="64" height="80">' +
        '<div><b>' + esc(p.name) + '</b><small>' + esc(lineDesc(l)) + '</small><small>' + money(p.price) + ' за шт</small>' +
        '<div class="line-row"><div class="qty"><button type="button" data-act="minus" aria-label="Менше">−</button>' +
        '<output aria-label="Кількість">' + l.qty + '</output><button type="button" data-act="plus" aria-label="Більше">+</button></div>' +
        '<span class="line-sum">' + money(l.qty * p.price) + '</span></div>' +
        '<button type="button" class="linkish" data-act="del">Видалити</button></div></div>';
    }).join('');
  }
  function openCart() { renderCart(); openDlg(dlgC); }
  $('#cartItems').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var i = +b.closest('.line').dataset.i, l = cart[i];
    if (!l) return;
    if (b.dataset.act === 'plus') l.qty = Math.min(99, l.qty + 1);
    if (b.dataset.act === 'minus') l.qty = Math.max(1, l.qty - 1);
    if (b.dataset.act === 'del') cart.splice(i, 1);
    saveCart(); renderCart();
  });
  $('#cartBtn').addEventListener('click', openCart);
  $('#floatCart').addEventListener('click', openCart);
  $('#checkoutBtn').addEventListener('click', function () { dlgC.close(); openOrder(); });

  /* ---------- оформлення ---------- */
  var form = $('#orderForm'), done = $('#orderDone'), lastResult = 'sent';
  var region = $('#f-region');
  REGIONS.forEach(function (r) {
    var o = document.createElement('option');
    o.value = r; o.textContent = r === 'м. Київ' ? r : r + ' область';
    region.appendChild(o);
  });
  function carrier() { return $('input[name="carrier"]:checked').value; }
  function nptype() { return $('input[name="nptype"]:checked').value; }
  function updatePay() {
    var card = $('input[name="pay"]:checked').value === 'card', n = $('#payNote');
    n.innerHTML = card
      ? '<b>Оплата одразу.</b> Після підтвердження замовлення з\'явиться номер картки для переказу на ' + esc(money(sum())) + '. Відправлення після зарахування оплати.'
      : '<b>Оплата: накладений платіж.</b> Платите, коли забираєте посилку. Дані потрібні лише для відправки замовлення.';
  }
  $$('input[name="pay"]').forEach(function (r) { r.addEventListener('change', updatePay); });
  if (!CARD) { $('#payFs').hidden = true; $('#pay-cod').checked = true; }
  function updateCarrier() {
    var up = carrier() === 'up', t = nptype();
    $('#npType').hidden = up; $('#zipField').hidden = !up;
    $('#pointLabel').textContent = up ? 'Відділення Укрпошти або адреса' :
      t === 'branch' ? 'Номер відділення Нової пошти' : t === 'locker' ? 'Номер поштомата Нової пошти' : 'Адреса для кур\'єра: вулиця, будинок, квартира';
    $('#f-point').placeholder = (!up && t === 'branch') ? 'Наприклад: 12' : (!up && t === 'locker') ? 'Наприклад: 4567' : '';
  }
  $$('input[name="carrier"],input[name="nptype"]').forEach(function (r) { r.addEventListener('change', updateCarrier); });
  updateCarrier();

  function setErr(input, msg) {
    var id = 'err-' + input.id, old = document.getElementById(id);
    if (old) old.remove();
    input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby');
    if (msg) {
      var p = document.createElement('p');
      p.className = 'field-error'; p.id = id; p.textContent = msg;
      input.insertAdjacentElement('afterend', p);
      input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', id);
    }
  }
  $$('#orderForm input,#orderForm select,#orderForm textarea').forEach(function (el) {
    el.addEventListener('input', function () { setErr(el, ''); });
  });
  function normPhone(v) {
    var d = String(v).replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('380') === 0) return '+' + d;
    if (d.length === 11 && d.indexOf('80') === 0) return '+3' + d;
    if (d.length === 10 && d[0] === '0') return '+38' + d;
    return '';
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function makeNo(d) {
    return 'M' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-' + pad(Math.floor(Math.random() * 100));
  }

  function openOrder() {
    if (!cart.length) { openCart(); return; }
    var rows = cart.map(function (l) {
      var p = BY[l.id];
      return '<div><span>' + esc(p.name) + ' · ' + esc(lineDesc(l)) + ' × ' + l.qty + '</span><span>' + money(l.qty * p.price) + '</span></div>';
    }).join('');
    $('#orderSummary').innerHTML = rows + '<div class="sum-total"><span>Разом за товари</span><span>' + money(sum()) + '</span></div>' +
      '<p class="muted">Доставку оплачуєте за тарифами перевізника.</p>';
    form.hidden = false; done.hidden = true;
    updatePay();
    $('#orderError').hidden = true;
    openDlg(dlgO);
    dlgO.scrollTop = 0;
  }

  function collect() {
    var v = function (id) { return $('#' + id).value.trim(); };
    var up = carrier() === 'up', t = nptype(), point = v('f-point');
    var how = up ? 'Укрпошта' : 'Нова пошта, ' + (t === 'branch' ? 'відділення' : t === 'locker' ? 'поштомат' : 'кур\'єр');
    var pointText = (/^\d+$/.test(point) && !up && t !== 'courier') ? '№' + point : point;
    return {
      last: v('f-last'), first: v('f-first'), middle: v('f-middle'), phone: normPhone(v('f-phone')), nick: v('f-nick'),
      pay: $('input[name="pay"]:checked').value, carrier: how, region: region.value, city: v('f-city'), zip: v('f-zip'), point: pointText, note: v('f-note')
    };
  }
  function orderText(no, d, c) {
    var L = ['Замовлення ' + no, 'Дата: ' + pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()), '', 'Товари:'];
    cart.forEach(function (l, i) {
      var p = BY[l.id];
      L.push((i + 1) + '. ' + p.name + ' (' + lineDesc(l) + ') — ' + l.qty + ' шт × ' + p.price + ' = ' + l.qty * p.price + ' грн');
    });
    L.push('Разом за товари: ' + sum() + ' грн (доставка за тарифами перевізника)', '');
    L.push('Отримувач: ' + [c.last, c.first, c.middle].filter(Boolean).join(' '));
    L.push('Телефон: ' + c.phone);
    if (c.nick) L.push('Telegram/Instagram: ' + c.nick);
    L.push('Доставка: ' + c.carrier);
    L.push('Область: ' + c.region + (c.region === 'м. Київ' ? '' : ' область'));
    L.push('Місто/село: ' + c.city);
    if (c.zip) L.push('Індекс: ' + c.zip);
    L.push('Відділення/адреса: ' + c.point);
    L.push(c.pay === 'card' ? 'Оплата: ПЕРЕКАЗОМ НА КАРТКУ (передоплата ' + sum() + ' грн). Чекайте скріншот оплати в Telegram, відправляйте після зарахування.' : 'Оплата: накладений платіж');
    if (c.note) L.push('Коментар: ' + c.note);
    return L.join('\n');
  }

  function send(no, text, c) {
    var ep = String(CFG.orderEndpoint || '').trim(), mail = String(CFG.formEmail || '').trim();
    if (!ep && !mail) return Promise.reject(new Error('not configured'));
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    var req;
    if (ep) {
      req = fetch(ep, { method: 'POST', body: JSON.stringify({ orderNo: no, text: text, customer: c }), signal: ctl && ctl.signal })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d || d.ok !== true) throw new Error('endpoint'); });
    } else {
      req = fetch('https://formsubmit.co/ajax/' + encodeURIComponent(mail), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ _subject: 'Нове замовлення ' + no, _template: 'box', _captcha: 'false', _honey: '', 'Замовлення': text }),
        signal: ctl && ctl.signal
      }).then(function (r) { return r.json(); })
        .then(function (d) { if (!d || (d.success !== true && d.success !== 'true')) throw new Error('formsubmit'); });
    }
    return req.then(function () { clearTimeout(timer); }, function (e) { clearTimeout(timer); throw e; });
  }

  function showDone(ok, no, text, pay, total) {
    lastResult = ok ? 'sent' : 'failed';
    var card = pay === 'card' && CARD;
    form.hidden = true; done.hidden = false;
    $('#doneTitle').textContent = ok ? 'Замовлення прийнято' : 'Замовлення ще не надіслано';
    var msg;
    if (ok && card) msg = 'Дякую! Щоб замовлення пішло в роботу, сплатіть ' + money(total) + ' переказом на картку нижче й надішліть підтвердження оплати в Telegram. Відправлення після зарахування оплати, протягом 1–3 днів.';
    else if (ok) msg = 'Дякую! Напишу або зателефоную для підтвердження. Відправка протягом 1–3 днів, оплата при отриманні. Якщо за добу від мене не буде звістки, надішліть це замовлення в Telegram кнопкою нижче.';
    else if (card) msg = 'Не вдалося передати замовлення автоматично. Спершу надішліть його в Telegram кнопкою нижче. Номер картки для оплати надішлю у відповідь, платіть лише після цього.';
    else msg = 'Не вдалося передати замовлення автоматично. Нічого не втрачено: натисніть «Надіслати в Telegram», текст уже підготовлено. Або скопіюйте його й напишіть на @' + TG + '.';
    $('#doneText').textContent = msg;
    $('#donePay').hidden = !(ok && card);
    if (ok && card) {
      $('#donePayCard').textContent = cardPretty(CARD);
      $('#donePayHolder').textContent = HOLDER;
      $('#donePaySum').textContent = money(total);
      $('#donePayTg').href = tgLink('Надсилаю підтвердження оплати замовлення ' + no + ' на суму ' + total + ' грн.');
    }
    $('#doneNo').textContent = no;
    $('#doneMessage').value = text;
    $('#doneTg').href = tgLink(text);
    $('#doneTg').textContent = (ok && card) ? 'Надіслати замовлення в Telegram' : 'Надіслати в Telegram';
    $('#doneClose').textContent = ok ? 'Повернутися до каталогу' : 'Повернутися до форми';
    dlgO.scrollTop = 0;
    $('#doneTitle').focus();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var c = collect(), bad = null;
    function need(id, cond, msg) {
      var el = $('#' + id);
      if (cond) { setErr(el, ''); return; }
      setErr(el, msg);
      if (!bad) bad = el;
    }
    need('f-last', c.last.length > 0, 'Вкажіть прізвище');
    need('f-first', c.first.length > 0, 'Вкажіть ім\'я');
    need('f-phone', !!c.phone, 'Введіть телефон у форматі 0XX XXX XX XX');
    need('f-region', !!c.region, 'Оберіть область');
    need('f-city', c.city.length > 1, 'Вкажіть місто або село');
    if (carrier() === 'up') need('f-zip', /^\d{5}$/.test(c.zip), 'Індекс складається з 5 цифр');
    need('f-point', c.point.length > 0, carrier() === 'up' ? 'Вкажіть відділення або адресу' : (nptype() === 'courier' ? 'Вкажіть адресу' : 'Вкажіть номер'));
    var err = $('#orderError');
    if (bad) {
      err.textContent = 'Перевірте виділені поля.'; err.hidden = false; bad.focus();
      return;
    }
    err.hidden = true;
    var d = new Date(), no = makeNo(d), text = orderText(no, d, c), total = sum();
    if ($('#f-extra').value) { showDone(true, no, text, c.pay, total); return; }
    var btn = $('#submitBtn');
    btn.disabled = true; btn.textContent = 'Надсилаю…';
    send(no, text, c).then(function () {
      cart = []; saveCart(); renderCart();
      showDone(true, no, text, c.pay, total);
    }, function () {
      showDone(false, no, text, c.pay, total);
    }).then(function () { btn.disabled = false; btn.textContent = 'Підтвердити замовлення'; });
  });
  $('#doneCopy').addEventListener('click', function (e) {
    var f = flash(e.currentTarget, 'Скопійовано', 'Не вдалося скопіювати');
    copyText($('#doneMessage').value).then(function () { f(true); }, function () { f(false); $('#doneMessage').select(); });
  });
  $('#doneClose').addEventListener('click', function () {
    if (lastResult === 'sent') dlgO.close(); else { form.hidden = false; done.hidden = true; dlgO.scrollTop = 0; }
  });

  /* ---------- перший екран ---------- */
  var HERO = [['vosmynizhka-tl', 'vosmynizhka'], ['pidstavka-tl', 'pidstavka'], ['konus-tl2', 'konus'], ['kiltsia-tl', 'kiltsia'],
    ['infiniti-kub-tl', 'infiniti-kub'], ['svystok-tl', 'svystok']];
  var hv = $('#heroVideo'), hbar = $('#heroBar'), hidx = 0, hvVisible = true;
  function heroSet(i, play) {
    hidx = i;
    var h = HERO[i], p = BY[h[1]];
    hv.poster = 'img/v-' + h[0] + '.webp';
    hv.src = 'video/' + h[0] + '.mp4';
    $('#heroName').textContent = p.name;
    $('#heroPrice').textContent = money(p.price);
    hbar.style.width = '0';
    if (play && !reduce && hvVisible) { var pr = hv.play(); if (pr && pr.catch) pr.catch(function () { /* без автозапуску */ }); }
  }
  hv.addEventListener('ended', function () { heroSet((hidx + 1) % HERO.length, true); });
  hv.addEventListener('timeupdate', function () { if (hv.duration) hbar.style.width = (hv.currentTime / hv.duration * 100) + '%'; });
  $('#heroItem').addEventListener('click', function () {
    var id = HERO[hidx][1];
    setHash('p-' + id); openProduct(id);
  });
  heroSet(0, false);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      hvVisible = en[0].isIntersecting;
      if (hvVisible && !reduce) { var pr = hv.play(); if (pr && pr.catch) pr.catch(function () { /* ігноруємо */ }); } else hv.pause();
    }, { threshold: 0.25 }).observe(hv);
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && !reduce) { var pr = en.target.play(); if (pr && pr.catch) pr.catch(function () { /* ігноруємо */ }); }
        else en.target.pause();
      });
    }, { threshold: 0.4 });
    $$('video.spool').forEach(function (v) { so.observe(v); });
  }

  /* ---------- кольори, контакти ---------- */
  $('#swatchList').innerHTML = ['sg', 'bk', 'wh', 'tq', 'ye', 'pk'].map(function (k) {
    return '<li><span class="swatch c-' + k + '"></span>' + COLORS[k] + '</li>';
  }).join('');
  var cfgPhone = CFG.phone || '+380664247613';
  var botUser = String(CFG.botUser || '').replace(/^@/, '');
  if (botUser) {
    $('#botLink').href = 'https://t.me/' + botUser; $('#botName').textContent = '@' + botUser; $('#botItem').hidden = false;
    var hb = $('#heroTg'); hb.href = 'https://t.me/' + botUser; hb.textContent = 'Замовити в Telegram-боті';
  }
  var mail = CFG.contactEmail || '';
  if (mail) {
    $('#mailText').textContent = mail; $('#mailLink').href = 'mailto:' + mail;
    $('#copyMail').addEventListener('click', function (e) {
      var f = flash(e.currentTarget, 'Скопійовано', 'Виділіть адресу вручну');
      copyText(mail).then(function () { f(true); }, function () { f(false); });
    });
  } else { $('.mail').hidden = true; }
  if (CFG.seller) { $('#sellerName').textContent = CFG.seller; $('#footSeller').textContent = CFG.seller; }
  $('#copyCard').addEventListener('click', function (e) {
    var f = flash(e.currentTarget, 'Скопійовано', 'Виділіть номер вручну');
    copyText(CARD).then(function () { f(true); }, function () { f(false); });
  });
  $('#phoneText').textContent = CFG.phoneText || '066 424 76 13';
  $('#copyPhone').addEventListener('click', function (e) {
    var f = flash(e.currentTarget, 'Скопійовано', 'Виділіть номер вручну');
    copyText(cfgPhone).then(function () { f(true); }, function () { f(false); });
  });

  /* ---------- адреса сторінки ---------- */
  function route() {
    var m = /^#p-([a-z0-9-]+)$/.exec(location.hash);
    if (m && BY[m[1]]) openProduct(m[1]);
    else if (dlgP.open) dlgP.close();
  }
  window.addEventListener('hashchange', route);

  renderChips(); renderGrid(); renderCart(); route();
})();
