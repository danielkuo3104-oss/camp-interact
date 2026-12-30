/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 管理端（admin.html?c=營隊ID）：總覽、兩端編輯器、Package 資料、Package 管理、警示與通知、成員、操作紀錄、營隊設定。
 * 網址 #edit/student、#data/people/workers … 對應各畫面；離開編輯器前會先儲存。
 */

var A = {
  camp: param('c'), info: null, pool: [], leaving: null, counts: { warnings: 0, reminders: 0, unread: 0 },
  op: function (kind, o) { return op(kind, Object.assign({ camp: A.camp }, o || {})); },
  isAdmin: function () { return A.info.isRoot || A.info.role === 'admin'; },
  isManager: function () { return A.info.isRoot || A.info.role === 'admin' || A.info.role === 'manager'; },
  can: function (perm) { return A.info.isRoot || (A.info.perms || []).indexOf(perm) >= 0; },
  canSide: function (side) { return A.can('edit_' + side); },
  /** 連結開新分頁時用 window.open：新分頁才帶得到這個分頁的登入（沒勾「保持登入」時登入只存在這個分頁，不然新分頁會跳回登入頁） */
  openTab: function (e) { var w = window.open(this.href, '_blank'); if (w) e.preventDefault(); },
  frontBase: function () { var u = A.info.frontUrl || ''; if (!u) u = location.href.replace(/[^/]*([?#].*)?$/, ''); return u.replace(/\/?$/, '/'); },
  main: function () { return $('#main'); }
};

A.start = function () {
  if (!A.camp) { location.href = 'camps.html'; return; }
  // 帳號、營隊、Package 三個請求同時送（原本一個接一個）；這個分頁看過的話先用上次的資料馬上畫出來，背景再更新
  var who = Staff.init();
  if (!IA.token) { who.then(null, function () {}); return; }
  var hit = A.bootGet(), booted = false;
  var boot = function () {
    if (booted) return; booted = true;
    $('#top').appendChild(Staff.topbar(h('span', null, h('a', { href: 'camps.html' }, '我的營隊'), ' / ', h('b', { id: 'campName' }, A.info.name)), A.bell()));
    A.navBuild();
    window.addEventListener('hashchange', A.route);
    A.route();
    A.poll();
    setInterval(A.poll, 60000);
    setTimeout(A.prefetch, 2500);
  };
  if (hit) { IA.user = hit.user; A.setInfo(hit.info, hit.pkgs); boot(); }
  Promise.all([who, A.fetchInfo()]).then(function (r) {
    var changed = !hit || JSON.stringify([hit.info, hit.pkgs]) !== JSON.stringify([r[1][0], r[1][1]]);
    IA.user = r[0];
    A.setInfo(r[1][0], r[1][1]);
    A.bootPut();
    if (!booted) boot();
    else if (changed) A.navBuild();
  }, function (e) {
    if (booted) { if (e && e.code !== 'AUTH') toast('無法更新營隊資料，畫面是上次的資料：' + (e && e.message), true); return; }
    if (e && e.message !== '未登入') clear(A.main()).appendChild(h('div', { class: 'card' }, h('h2', null, '無法開啟營隊'), h('p', null, e.message), h('a', { class: 'btn', href: 'camps.html' }, '回我的營隊')));
  });
};

/** 開過的營隊：帳號、營隊設定、Package 清單存在這個分頁（sessionStorage），重新整理或從別頁回來不用等 */
A.bootKey = function () { return 'ia_boot|' + A.camp + '|' + String(IA.token || '').slice(-10); };
A.bootGet = function () { try { return JSON.parse(sessionStorage.getItem(A.bootKey()) || 'null'); } catch (e) { return null; } };
A.bootPut = function () { try { sessionStorage.setItem(A.bootKey(), JSON.stringify({ user: IA.user, info: A.info, pkgs: A.pkgs })); } catch (e) {} };
A.fetchInfo = function () { return Promise.all([api('getCamp', A.camp), api('getPackages', A.camp)]); };
A.setInfo = function (info, pkgs) {
  A.info = info;
  A.pkgs = pkgs;
  A.pool = pkgs.installed.filter(function (s) { return s.active; });
  if ($('#campName')) $('#campName').textContent = A.info.name;
  homeName('管理', A.info.name); document.title = '管理｜' + A.info.name;
};
A.reload = function () {
  return A.fetchInfo().then(function (r) { A.setInfo(r[0], r[1]); A.bootPut(); });
};

/**
 * 進來後趁空檔把左邊選單每個 Package 的資料先抓一份（一次一個、有其他請求在跑就等），
 * 第一次點到也是馬上出現，背景再換成最新的。
 */
A.prefetch = function () {
  if (A.prefetched) return; A.prefetched = true;
  var list = A.pool.map(function (p) { return ['getPkgAdmin', [A.camp, p.pkg, pageTab()]]; });
  if (A.isManager()) list.push(['listMembers', [A.camp]]);
  var next = function () {
    if (!list.length) return;
    if (document.hidden || API_Q_.busy > 0) { setTimeout(next, 1500); return; }
    var x = list.shift();
    if (apiCacheGet(x[0], x[1])) { next(); return; }
    api.apply(null, [x[0]].concat(x[1])).then(function (d) { if (!apiCacheGet(x[0], x[1])) apiCachePut(x[0], x[1], d); }, function () {}).then(function () { setTimeout(next, 300); });
  };
  next();
};

A.bell = function () {
  var b = h('a', { class: 'bell', href: '#events', title: '警示與通知', 'aria-label': '警示與通知' }, icon('bell'), h('span', { class: 'badge hidden', id: 'bellBadge' }));
  return b;
};

A.poll = function () {
  if (document.hidden || navigator.onLine === false || API_Q_.busy >= 3) return;
  Promise.all([api('listEvents', A.camp, false), api('listNotifications', A.camp)]).then(function (r) {
    A.badge({ warnings: r[0].warnings, reminders: r[0].reminders, unread: r[1].unread });
  }, function () {});
};
/** 更新鈴鐺與選單上的數字（已經有最新的數字時直接用，不用再問一次伺服器） */
A.badge = function (c) {
  A.counts = Object.assign(A.counts, c);
  var bd = $('#bellBadge'), w = A.counts.warnings, u = A.counts.unread;
  if (bd) {
    bd.classList.toggle('hidden', !(w || u));
    bd.classList.toggle('w', !w);
    clear(bd); if (w) bd.appendChild(iconText('sos', String(w))); else bd.textContent = u;
  }
  var ev = $('#navEvents');
  if (ev) ev.textContent = '警示與通知' + (w ? '（' + w + ' 個警示）' : '');
};

A.navBuild = function () {
  var nav = clear($('#nav')), I = A.info;
  var item = function (hash, text, id) { return h('a', { href: '#' + hash, 'data-r': hash, id: id || null }, text); };
  nav.appendChild(item('home', '總覽'));
  if (A.canSide('student') || A.canSide('worker')) nav.appendChild(h('div', { class: 'grp' }, '前台編輯'));
  if (A.canSide('student')) nav.appendChild(h('a', { href: '#edit/student', 'data-r': 'edit/student' }, h('span', { class: 'side-dot' }), '學員端'));
  if (A.canSide('worker')) nav.appendChild(h('a', { href: '#edit/worker', 'data-r': 'edit/worker' }, h('span', { class: 'side-dot worker' }), '工作人員端'));
  if (A.isAdmin()) nav.appendChild(item('fx', '動畫管理'));
  var info = A.pool.filter(function (p) { return p.category !== 'activity'; }), act = A.pool.filter(function (p) { return p.category === 'activity'; });
  if (info.length) { nav.appendChild(h('div', { class: 'grp' }, '資料')); info.forEach(function (p) { nav.appendChild(item('data/' + p.pkg, p.name + (p.maintenance ? '（維護中）' : ''))); }); }
  if (act.length) { nav.appendChild(h('div', { class: 'grp' }, '活動 Package')); act.forEach(function (p) { nav.appendChild(item('data/' + p.pkg, p.name + (p.maintenance ? '（維護中）' : ''))); }); }
  // 直接打開兩端的頁面（用編輯者身分看目前發布的版本；開新分頁）
  var openSide = function (side) { return A.isAdmin() || (I.allPerms || I.perms || []).indexOf('edit_' + side) >= 0; };
  if (openSide('student') || openSide('worker')) {
    nav.appendChild(h('div', { class: 'grp' }, '打開頁面'));
    [['student', '學員頁面'], ['worker', '工作人員頁面']].forEach(function (x) {
      if (openSide(x[0])) nav.appendChild(h('a', { class: 'nav-open', href: 'app.html?c=' + encodeURIComponent(A.camp) + '&s=' + x[0] + '&preview=pub', target: '_blank', title: '用你的編輯者帳號打開' + x[1] + '（目前發布的版本），不用另外登入',
        onclick: A.openTab }, h('span', { class: 'side-dot' + (x[0] === 'worker' ? ' worker' : '') }), x[1] + ' ↗'));
    });
  }
  // 遊戲測試台：一頁同時看關主、玩家、投影（會自動建立測試用的活動）
  if (A.pool.some(function (p) { return p.pkg === 'schedule'; })) {
    if (!(openSide('student') || openSide('worker'))) nav.appendChild(h('div', { class: 'grp' }, '打開頁面'));
    nav.appendChild(h('a', { class: 'nav-open', href: 'bench.html?c=' + encodeURIComponent(A.camp), target: '_blank', title: '一頁同時看關主、玩家、投影畫面，測試每個遊戲資源包', onclick: A.openTab }, iconText('flask', '遊戲測試台 ↗')));
  }
  nav.appendChild(h('div', { class: 'grp' }, '管理'));
  nav.appendChild(item('packages', 'Package 管理'));
  nav.appendChild(item('events', '警示與通知', 'navEvents'));
  nav.appendChild(item('members', '成員與權限'));
  nav.appendChild(item('log', '操作紀錄'));
  if (A.isAdmin()) nav.appendChild(item('settings', '營隊設定與備份'));
  if (I.isRoot) nav.appendChild(item('eggs', '隱藏彩蛋'));   // 只有系統終端（Daniel）看得到
  A.navMark();
};
A.navMark = function () {
  var r = location.hash.slice(1) || 'home';
  $all('#nav a').forEach(function (a) { a.classList.toggle('on', r === a.dataset.r || r.indexOf(a.dataset.r + '/') === 0 || r.indexOf(a.dataset.r + '?') === 0); });
};

A.route = function () {
  var go = function () {
    A.leaving = null;
    var hash = location.hash.slice(1) || 'home';
    var q = {};
    if (hash.indexOf('?') >= 0) { new URLSearchParams(hash.split('?')[1]).forEach(function (v, k) { q[k] = v; }); hash = hash.split('?')[0]; }
    var p = hash.split('/');
    A.navMark();
    var m = clear(A.main());
    m.classList.remove('side-student', 'side-worker');
    // 換頁：新畫面的內容由下往上淡入（2.5 秒內放進來的都算，之後的局部重畫不再動）
    m.classList.remove('mn-in'); void m.offsetWidth; m.classList.add('mn-in');
    clearTimeout(A.mnT_); A.mnT_ = setTimeout(function () { m.classList.remove('mn-in'); }, 2500);
    window.scrollTo(0, 0);
    if (p[0] === 'edit' && (p[1] === 'student' || p[1] === 'worker')) Editor.open(m, p[1], q);
    else if (p[0] === 'data' && p[1]) PkgAdmin.open(m, p[1], p[2] || '', q);
    else if (A.views[p[0]]) A.views[p[0]](m, q);
    else A.views.home(m, q);
    A.foldHints(m);
  };
  if (A.leaving) {
    var l = A.leaving;
    A.leaving = null;
    Promise.resolve(l()).then(go, function (e) { fail(e); go(); });
  } else go();
};

/**
 * 長說明收起來：只留第一句，後面按「更多」才展開（只處理純文字的 .hint，裡面有按鈕或連結的不動）。
 * 展開過的說明記在這台裝置，下次直接展開。
 */
A.foldHints = function (root) {
  var seen = {}; try { seen = JSON.parse(localStorage.getItem('ia_hint_open') || '{}'); } catch (e) {}
  $all('.hint, .lead', root).forEach(function (el) {
    if (el.dataset.fold || el.children.length) return;
    var t = el.textContent, k = t.length + ':' + t.slice(0, 12);
    if (t.length <= 70 || seen[k]) return;
    var m = t.slice(0, 64).match(/^.{12,}?[。；！？]/), cut = m ? m[0].length : 48;
    el.dataset.fold = '1';
    var more = h('span', { class: 'hint-rest' }, t.slice(cut));
    var btn = h('button', { type: 'button', class: 'hint-more' }, '更多');
    el.textContent = '';
    el.appendChild(document.createTextNode(m ? t.slice(0, cut) : t.slice(0, cut) + '…'));
    el.appendChild(more); el.appendChild(btn);
    el.classList.add('folded');
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var open = el.classList.toggle('folded') === false;
      if (!m) el.firstChild.textContent = open ? t.slice(0, cut) : t.slice(0, cut) + '…';
      btn.textContent = open ? '收起' : '更多';
      try { if (open) seen[k] = 1; else delete seen[k]; localStorage.setItem('ia_hint_open', JSON.stringify(seen)); } catch (x) {}
    });
  });
};

A.title = function (m, title, lead, actions) {
  m.appendChild(h('div', { class: 'row wrap', style: { marginBottom: '14px', alignItems: 'flex-start' } }, h('div', { class: 'grow' }, h('h1', null, title), lead ? h('p', { class: 'lead', style: { margin: '2px 0 0', color: 'var(--text-2)' } }, lead) : null), actions || null));
};

/** 警示／提醒的連結 → 管理端的畫面 */
A.linkOf = function (e) {
  var l = String(e.link || '');
  var m = l.match(/^page:(\w+)(?::(\w+))?$/);
  if (m) return '#edit/' + (e.side || 'student') + '?page=' + m[1] + (m[2] ? '&block=' + m[2] : '');
  m = l.match(/^pkg:([\w-]+)(?::(\w+))?(?::(\w+))?$/);
  if (m) return m[1] === 'emergency' && m[2] === 'config' ? '#data/emergency/config' : '#data/' + m[1] + (m[2] ? '/' + m[2] : '') + (m[3] ? '?id=' + m[3] : '');
  if (/^editor:/.test(l)) return '#edit/' + l.slice(7);
  return '';
};

A.views = {};

/* ---------------- 總覽 ---------------- */
A.views.home = function (m) {
  var I = A.info;
  var ROLE = { root: '系統終端', admin: '專案管理員', manager: '協作管理員', collab: '協作者', pkg: '活動協作' };
  A.title(m, I.name, (I.start || '未設定日期') + (I.end ? ' ～ ' + I.end : '') + '　·　你的身分：' + (ROLE[I.role] || I.role));
  if (I.status === 'ended') m.appendChild(h('div', { class: 'recall-banner', style: { marginBottom: '14px' } }, '營隊已結束（回憶模式）：前台保留內容，資料不能再修改。需要時專案管理員可以在「營隊設定」重新開啟。'));
  if (I.rehearsal) m.appendChild(h('div', { class: 'fb-notice', style: { marginBottom: '14px' } }, '驗收中：' + I.rehearsal.name + '（' + I.rehearsal.start + (I.rehearsal.end !== I.rehearsal.start ? ' ～ ' + I.rehearsal.end : '') + '）。視同營期；這段期間的積分、加減分、切結書、快速展延、手動公開，驗收結束後會自動清除或還原。'));
  if (I.periodLocked) m.appendChild(h('div', { class: 'recall-banner', style: { marginBottom: '14px' } }, (I.rehearsal ? '驗收中' : '營期中（' + I.start + ' ～ ' + I.end + '）') + '：你沒有「營期中修改」權限，暫時不能進編輯頁、不能發布。Package 資料（計分、營期流程…）照樣可以改；需要時請專案管理員在「成員」幫你勾「營期中修改」。'));
  var stats = h('div', { class: 'stat' });
  m.appendChild(stats);
  var ev = h('div', { class: 'section' });
  m.appendChild(ev);
  apiCached('listEvents', [A.camp, true], function (r) {
    clear(stats); clear(ev);
    stats.appendChild(h('a', { class: 'card', href: '#events', style: { textDecoration: 'none', color: 'inherit' } }, h('b', { style: { color: r.warnings ? 'var(--bad)' : 'var(--ok)' } }, r.warnings), iconText('sos', '警示（會阻擋發布）')));
    stats.appendChild(h('a', { class: 'card', href: '#events', style: { textDecoration: 'none', color: 'inherit' } }, h('b', null, r.reminders), iconText('bulb', '提醒')));
    ['student', 'worker'].filter(A.canSide).forEach(function (side) {
      var slot = h('a', { class: 'card', href: '#edit/' + side, style: { textDecoration: 'none', color: 'inherit' } });
      stats.appendChild(slot);
      apiCached('listSnapshots', [A.camp, side], function (s) {
        clear(slot).appendChild(h('b', null, s.length ? '第 ' + s[0].ver + ' 版' : '未發布'));
        slot.appendChild(document.createTextNode((side === 'student' ? '學員端' : '工作人員端') + (s.length ? '　' + fmt(s[0].at) : '')));
      }).then(null, function () {});
    });
    var top = r.events.filter(function (e) { return e.type === 'warning' || e.state === 'pin'; }).slice(0, 6);
    if (top.length) { ev.appendChild(h('h2', null, '需要處理')); top.forEach(function (e) { ev.appendChild(A.eventRow(e, function () { A.route(); })); }); }
  }).then(null, fail);
  var links = h('div', { class: 'section' }, h('h2', null, '前台連結'));
  var wl = A.frontBase() + 'app.html?c=' + encodeURIComponent(A.camp) + '&s=worker', sl = A.frontBase() + 'app.html?c=' + encodeURIComponent(A.camp) + '&s=student';
  links.appendChild(h('div', { class: 'card col' },
    h('div', null, h('b', null, '學員端：'), '學員從報名系統的學員專區按「進入營隊互動」自動登入；營隊中也可以掃下面的 QR code 或打開連結，輸入姓名＋身分證字號直接登入（需要在「營隊設定」完成串接）。'),
    h('div', null, h('b', null, '學員端直接登入：'), h('a', { href: sl, target: '_blank', rel: 'noopener' }, sl), '　', h('button', { class: 'btn sm', onclick: function () { navigator.clipboard.writeText(sl).then(function () { toast('已複製'); }); } }, '複製'), ' ', h('button', { class: 'btn sm', onclick: function () { A.showQr(sl, '學員端 QR code', '學員掃了打開學員端，輸入姓名＋身分證字號登入（不用先去學員專區）。可以印在手冊、海報或投影片。', '學員端QR.png'); } }, 'QR code')),
    h('div', null, h('b', null, '工作人員端：'), h('a', { href: wl, target: '_blank', rel: 'noopener' }, wl), '　', h('button', { class: 'btn sm', onclick: function () { navigator.clipboard.writeText(wl).then(function () { toast('已複製'); }); } }, '複製'),
      ' ', h('button', { class: 'btn sm', onclick: function () { A.showQr(wl, '工作人員端 QR code', '工作人員掃了打開工作人員端，用姓名＋股別' + (I.passOff ? '' : '＋營隊通行碼') + '登入。', '工作人員端QR.png'); } }, 'QR code'),
      I.workerPassSet || I.passOff ? null : h('span', { class: 'tag warn', style: { marginLeft: '6px' } }, '還沒設定工作人員通行碼')),
    h('div', { class: 'row wrap' }, ['student', 'worker'].filter(A.canSide).map(function (side) {
      return [h('a', { class: 'btn sm', target: '_blank', onclick: A.openTab, href: 'app.html?c=' + encodeURIComponent(A.camp) + '&s=' + side + '&preview=pub' }, '預覽' + (side === 'student' ? '學員端' : '工作人員端') + '（發布版）'),
        h('a', { class: 'btn sm', target: '_blank', onclick: A.openTab, href: 'app.html?c=' + encodeURIComponent(A.camp) + '&s=' + side + '&preview=draft' }, '預覽' + (side === 'student' ? '學員端' : '工作人員端') + '（草稿）')];
    }))));
  m.appendChild(links);
  m.appendChild(h('div', { class: 'section' }, h('h2', null, '使用順序建議'), h('div', { class: 'card' }, h('ol', { style: { margin: 0, paddingLeft: '20px' } },
    h('li', null, '「營隊設定」填營期日期、工作人員通行碼，並和報名系統串接（同步學員與小隊）。'),
    h('li', null, '「人員與分隊」建立工作人員、小隊與工作分配；「營期流程與活動」建立流程、活動與跑關。'),
    h('li', null, '「學員行程」整理學員看得到的行程；「緊急應變」填指揮中心電話與守夜人員。'),
    h('li', null, '到「學員端／工作人員端」按「開始編輯」調整頁面，處理完警示後發布。')))));
};

/** 前台網址的 QR code：可以下載成圖片（四周留白，掃描比較穩）；QR 程式用到才載入 */
A.showQr = function (url, title, desc, file) {
  var draw = function () {
    var qb = h('div', { class: 'qr-box' }), dl = h('a', { class: 'btn primary', download: file || 'QR.png' }, '下載圖片');
    new QRCode(qb, { text: url, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
    setTimeout(function () {
      var c = qb.querySelector('canvas'), img = qb.querySelector('img');
      if (!c) { dl.href = img ? img.src : '#'; return; }
      var pad = 24, out = document.createElement('canvas');
      out.width = c.width + pad * 2; out.height = c.height + pad * 2;
      var g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height); g.drawImage(c, pad, pad);
      dl.href = out.toDataURL('image/png');
    }, 100);
    modal({ title: title, body: h('div', { class: 'col', style: { alignItems: 'center', gap: '12px' } }, h('div', { class: 'small muted' }, desc), qb, h('div', { class: 'small muted', style: { wordBreak: 'break-all', textAlign: 'center' } }, url), dl) });
  };
  if (window.QRCode) { draw(); return; }
  var sc = document.createElement('script');
  sc.src = 'assets/qrcode.min.js';
  sc.onload = draw;
  sc.onerror = function () { toast('QR code 程式載入失敗，請重新整理再試', true); };
  document.head.appendChild(sc);
};

/* ---------------- 警示與通知 ---------------- */
A.eventRow = function (e, after, hideIgnored) {
  var href = A.linkOf(e);
  var acts = h('div', { class: 'row', style: { gap: '4px' } });
  if (href) acts.appendChild(h('a', { class: 'btn sm', href: href }, '前往'));
  if (e.type === 'reminder') {
    // 按下立刻生效（畫面先改），改動排隊在背景送出；可以連續按很多筆
    var mark = function (st) { return function () {
      var old = e.state, row = acts.closest('.ev');
      e.state = st;
      var nr = A.eventRow(e, after, hideIgnored);
      if (row && row.parentNode) { if (st === 'ignore' && hideIgnored) row.remove(); else row.parentNode.replaceChild(nr, row); }
      A.markQ = (A.markQ || Promise.resolve()).then(function () { return A.op('event.mark', { data: { eid: e.eid, state: st } }); }).then(function () { if (A.poll) A.poll(); }, function (er) { e.state = old; toast('「' + e.text.slice(0, 20) + '」沒有改成功：' + (er && er.message || er), true); if (after) after(); });
    }; };
    if (e.state !== 'pin') acts.appendChild(h('button', { class: 'btn sm ghost', onclick: mark('pin'), title: '釘選（只對自己）', 'aria-label': '釘選' }, icon('pin', 16)));
    if (e.state !== 'ignore') acts.appendChild(h('button', { class: 'btn sm ghost', onclick: mark('ignore'), title: '忽略（只對自己）' }, '忽略'));
    if (e.state) acts.appendChild(h('button', { class: 'btn sm ghost', onclick: mark('') }, '取消' + (e.state === 'pin' ? '釘選' : '忽略')));
  }
  return h('div', { class: 'ev ' + e.type + (e.state === 'ignore' ? ' ignored' : '') }, h('span', { class: 'ev-ic' }, icon(e.type === 'warning' ? 'sos' : (e.state === 'pin' ? 'pin' : 'bulb'), 18)),
    h('div', { class: 'tx' }, h('div', null, e.text), h('div', { class: 'small muted' }, e.sourceName + (e.side ? '　·　' + (e.side === 'student' ? '學員端' : '工作人員端') : '') + '　·　自 ' + fmt(e.since))), acts);
};

A.views.events = function (m) {
  A.title(m, '警示與通知', '警示處理掉才會消失，會擋住發布；提醒可以釘選或忽略（只影響你自己）。');
  var evBox = h('div', { class: 'section' }, h('div', { class: 'empty loading' }, '檢查中…'));
  var ntBox = h('div', { class: 'section' });
  m.appendChild(evBox);
  m.appendChild(ntBox);
  var showIgnored = false, sentRead = {};
  var loadEv = function () {
    apiCached('listEvents', [A.camp, true], function (r) {
      clear(evBox).appendChild(h('h2', null, '目前的警示與提醒', h('button', { class: 'btn sm ghost', onclick: function () { showIgnored = !showIgnored; loadEv(); } }, showIgnored ? '隱藏已忽略' : '顯示已忽略')));
      var list = r.events.filter(function (e) { return showIgnored || e.state !== 'ignore'; });
      if (!list.length) evBox.appendChild(h('div', { class: 'card empty' }, '目前沒有需要處理的事'));
      list.forEach(function (e) { evBox.appendChild(A.eventRow(e, loadEv, !showIgnored)); });
      A.badge({ warnings: r.warnings, reminders: r.reminders });
    }).then(null, fail);
  };
  var loadNt = function () {
    apiCached('listNotifications', [A.camp], function (r) {
      clear(ntBox).appendChild(h('h2', null, '通知', r.unread ? h('span', { class: 'tag bad' }, r.unread + ' 則未讀') : null));
      if (!r.list.length) { ntBox.appendChild(h('div', { class: 'card empty' }, '沒有通知')); return; }
      ntBox.appendChild(h('div', { class: 'card', style: { padding: '6px 14px' } }, r.list.map(function (n) {
        var href = n.link ? A.linkOf({ link: n.link }) : '';
        return h('div', { class: 'contact' }, h('span', { class: 'tag ' + (n.read ? '' : 'info') }, n.kindName), h('div', { class: 'who' }, n.text, h('small', null, fmt(n.at))), href ? h('a', { class: 'btn sm', href: href }, '前往') : null);
      })));
      var unread = r.list.filter(function (n) { return !n.read && !sentRead[n.id]; }).map(function (n) { sentRead[n.id] = 1; return n.id; });
      A.badge({ unread: r.unread });
      if (unread.length) op('notify.read', { data: { ids: unread } }).then(function () { A.badge({ unread: 0 }); }, function () {});   // 查看即已讀
    }).then(null, fail);
  };
  loadEv();
  loadNt();
};

/* ---------------- 成員與權限 ---------------- */
A.views.members = function (m) {
  A.title(m, '成員與權限', '誰能編輯哪些地方。撤銷一個人時，他授出去的權限也會一起收回。');
  var box = h('div');
  m.appendChild(box);
  var load = function () {
    apiCached('listMembers', [A.camp], render).then(null, fail);
  };
  var permName = function (r, p, pkg) { var arr = pkg ? r.pkgPerms : r.infoPerms; var x = arr.filter(function (y) { return y.key === p; })[0]; return x ? x.name : p; };
  function render(r) {
    clear(box);
    var I = A.info;
    var bar = h('div', { class: 'row wrap', style: { marginBottom: '12px' } });
    if (A.isAdmin()) bar.appendChild(h('button', { class: 'btn primary', onclick: function () { addMember(r); } }, '加入成員'));
    if (I.isRoot) bar.appendChild(h('button', { class: 'btn', onclick: function () { pkgGrant(r); } }, '授權活動 Package'));
    if (A.isManager() || Object.keys(I.pkgPerms || {}).length) bar.appendChild(h('button', { class: 'btn', onclick: function () { makeInvite(r); } }, '產生邀請連結'));
    if (A.isAdmin()) bar.appendChild(h('button', { class: 'btn', onclick: function () {
      confirmBox('關閉全部協作者', '營期中收斂權限：一次撤銷所有「協作者」，只留專案管理員與協作管理員。之後要再加入需要新的邀請碼。', '全部關閉', true).then(function (ok) {
        if (ok) A.op('member.closeCollabs').then(function (x) { toast('已關閉 ' + x.closed + ' 位協作者'); load(); }, fail);
      });
    } }, '關閉全部協作者'));
    if (!I.isRoot) bar.appendChild(h('button', { class: 'btn ghost', onclick: function () {
      confirmBox('退出這個營隊', '退出後你授出的成員會交給其他管理者接管。確定要退出嗎？', '退出', true).then(function (ok) {
        if (ok) A.op('member.leave').then(function () { location.href = 'camps.html'; }, fail);
      });
    } }, '退出營隊'));
    box.appendChild(bar);
    var active = r.grants.filter(function (g) { return g.status === 'active'; }), past = r.grants.filter(function (g) { return g.status !== 'active'; });
    box.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['成員', '身分', '權限', '授權者', '期限', ''].map(function (x) { return h('th', null, x); }))),
      h('tbody', null, active.map(function (g) {
        var perms = g.perms.map(function (p) { return h('span', { class: 'tag' + (/publish/.test(p) ? ' warn' : '') }, permName(r, p, g.role === 'pkg')); });
        return h('tr', null, h('td', null, h('b', null, g.name), h('div', { class: 'small muted' }, g.email)), h('td', null, g.roleName + (g.pkg ? '：' + g.pkg : ''), g.viaInvite ? h('div', { class: 'small muted' }, '邀請碼加入') : null),
          h('td', null, h('div', { class: 'chips' }, perms)), h('td', { class: 'small' }, g.granter), h('td', { class: 'small' }, g.expires ? g.expires.slice(0, 10) : '—'),
          h('td', null, h('div', { class: 'row', style: { gap: '4px' } }, h('button', { class: 'btn sm', onclick: function () { editPerms(r, g); } }, '權限'), h('button', { class: 'btn sm ghost', onclick: function () {
            confirmBox('撤銷授權', '撤銷「' + g.name + '」的' + g.roleName + '身分？他授出的權限也會一起收回（協作管理員底下的人會由你接管）。', '撤銷', true).then(function (ok) {
              if (ok) A.op('member.revoke', { target: { grantId: g.grantId } }).then(function () { toast('已撤銷'); load(); }, fail);
            });
          } }, '撤銷'))));
      })))));
    if (past.length) box.appendChild(h('details', { class: 'section' }, h('summary', { class: 'muted', style: { cursor: 'pointer' } }, '已失效的授權（' + past.length + '）'),
      h('div', { class: 'tbl-wrap', style: { marginTop: '8px' } }, h('table', { class: 't' }, h('tbody', null, past.map(function (g) {
        return h('tr', null, h('td', null, g.name + '（' + g.email + '）'), h('td', null, g.roleName), h('td', null, { revoked: '已撤銷', expired: '已到期' }[g.status] || g.status), h('td', { class: 'small' }, g.revokedBy || ''));
      }))))));
    if (r.invites.length) box.appendChild(h('div', { class: 'section' }, h('h2', null, '邀請紀錄'), h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('tbody', null, r.invites.slice().reverse().slice(0, 30).map(function (i) {
      return h('tr', null, h('td', { class: 'small' }, fmt(i.created)), h('td', null, i.pkg ? '活動協作：' + i.pkg : '協作者'), h('td', null, i.perms.map(function (p) { return permName(r, p, !!i.pkg); }).join('、')),
        h('td', null, h('span', { class: 'tag ' + (i.status === 'active' ? 'ok' : '') }, { active: '可使用', used: '已使用', replaced: '已被新邀請碼取代', expired: '已失效' }[i.status] || i.status)), h('td', { class: 'small' }, i.usedBy || ''));
    }))))));
  }
  function infoChips(r, selected, limit) {
    var mine = A.info.isRoot ? r.infoPerms.map(function (p) { return p.key; }) : (r.me.perms || []);
    return chips(r.infoPerms.filter(function (p) { return !limit || mine.indexOf(p.key) >= 0; }).map(function (p) { return { value: p.key, label: p.name }; }), selected);
  }
  function addMember(r) {
    var role = sel([A.info.isRoot ? { value: 'admin', label: '專案管理員（全部資訊權限）' } : null, { value: 'manager', label: '協作管理員' }, { value: 'collab', label: '協作者' }].filter(Boolean), 'manager');
    var email = inp('', { type: 'email' }), name = inp(''), exp = inp('', { type: 'date' });
    var ch = infoChips(r, ['edit_student', 'edit_worker'], true), chWrap = field('權限', ch.el);
    role.addEventListener('change', function () { chWrap.classList.toggle('hidden', role.value === 'admin'); });
    modal({ title: '加入成員', body: h('div', { class: 'col' }, field('身分', role), field('信箱', email), field('名稱（新帳號才需要）', name), chWrap, field('期限（可空白）', exp)),
      actions: [{ text: '取消' }, { text: '加入', cls: 'primary', onClick: function () {
        return A.op('member.add', { data: { role: role.value, email: email.value, name: name.value, perms: ch.get(), expires: exp.value ? exp.value + 'T23:59:59+08:00' : '' } }).then(function (x) {
          if (x.newPassword) modal({ title: '已建立帳號', body: h('div', { class: 'col' }, h('div', null, email.value + ' 的初始密碼：'), h('code', { style: { fontSize: '18px' } }, x.newPassword), h('div', { class: 'hint' }, '只會顯示這一次，請轉交本人並請他登入後修改。')) });
          else toast('已加入');
          load();
        });
      } }] });
  }
  function pkgGrant(r) {
    var acts = A.pkgs.repo.filter(function (p) { return p.category === 'activity'; });
    var pkg = sel(acts.map(function (p) { return { value: p.id, label: p.name }; }), acts[0] && acts[0].id);
    var email = inp('', { type: 'email' }), name = inp(''), exp = inp('', { type: 'date' });
    var ch = chips(r.pkgPerms.map(function (p) { return { value: p.key, label: p.name }; }), ['content', 'test']);
    modal({ title: '授權活動 Package', body: h('div', { class: 'col' }, field('Package', pkg), field('信箱', email), field('名稱（新帳號才需要）', name), field('權限', ch.el, '發布權只能由系統終端授權'), field('期限（可空白）', exp)),
      actions: [{ text: '取消' }, { text: '授權', cls: 'primary', onClick: function () {
        return A.op('member.pkgGrant', { data: { pkg: pkg.value, email: email.value, name: name.value, perms: ch.get(), expires: exp.value ? exp.value + 'T23:59:59+08:00' : '' } }).then(function (x) {
          if (x.newPassword) modal({ title: '已建立帳號', body: h('div', { class: 'col' }, h('div', null, email.value + ' 的初始密碼：'), h('code', { style: { fontSize: '18px' } }, x.newPassword)) });
          else toast('已授權');
          load();
        });
      } }] });
  }
  function makeInvite(r) {
    var mine = A.info.pkgPerms || {};
    var opts = [];
    if (A.isManager()) opts.push({ value: '', label: '協作者（資訊模組）' });
    Object.keys(mine).filter(function (k) { return k !== '*'; }).forEach(function (k) { opts.push({ value: k, label: '活動協作：' + k }); });
    if (A.info.isRoot) A.pkgs.repo.filter(function (p) { return p.category === 'activity'; }).forEach(function (p) { if (!opts.some(function (o) { return o.value === p.id; })) opts.push({ value: p.id, label: '活動協作：' + p.name }); });
    var kind = sel(opts, opts[0] && opts[0].value);
    var wrap = h('div');
    var ch;
    var draw = function () {
      clear(wrap);
      ch = kind.value ? chips(r.pkgPerms.filter(function (p) { return p.key !== 'publish'; }).map(function (p) { return { value: p.key, label: p.name }; }), ['content']) : infoChips(r, ['edit_student'], true);
      wrap.appendChild(field('邀請碼帶的權限', ch.el, kind.value ? 'Package 邀請碼不含發布權' : '不能超過你自己有的權限'));
    };
    kind.addEventListener('change', draw);
    draw();
    modal({ title: '產生邀請連結', body: h('div', { class: 'col' }, field('種類', kind), wrap, h('div', { class: 'hint' }, '邀請連結只能使用一次；產生新的之後，你之前產生的同種邀請會失效；營隊結束時全部失效。')),
      actions: [{ text: '取消' }, { text: '產生', cls: 'primary', onClick: function () {
        return A.op('invite.create', { data: { pkg: kind.value, perms: ch.get() } }).then(function (x) {
          // 邀請連結：對方點開就加入（已登入直接加入；沒登入先登入或建立帳號，之後自動加入），不用自己輸入邀請碼
          var link = location.href.replace(/[^/]*([?#].*)?$/, '').replace(/\/?$/, '/') + 'index.html?invite=' + encodeURIComponent(x.code);
          var copy = function (t, msg) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(msg); }, function () { askText('請手動複製', '', t); }); };
          modal({ title: '邀請連結', body: h('div', { class: 'col' },
            h('input', { class: 'input', readonly: true, value: link, onclick: function () { this.select(); } }),
            h('button', { class: 'btn primary', onclick: function () { copy(link, '已複製邀請連結'); } }, '複製邀請連結'),
            h('div', { class: 'hint' }, '把連結傳給對方，點開就會加入：已經登入的人直接加入；還沒登入的人登入或建立帳號後自動加入。連結只能用一次，只顯示這一次。'),
            h('details', { class: 'small muted' }, h('summary', { style: { cursor: 'pointer' } }, '改用邀請碼'), h('div', { class: 'row', style: { marginTop: '6px', gap: '8px', alignItems: 'center' } }, h('code', { style: { fontSize: '18px', letterSpacing: '.1em' } }, x.code),
              h('button', { class: 'btn sm', onclick: function () { copy(x.code, '已複製邀請碼'); } }, '複製')))) });
          load();
        });
      } }] });
  }
  function editPerms(r, g) {
    var isPkg = g.role === 'pkg';
    var ch = isPkg ? chips(r.pkgPerms.map(function (p) { return { value: p.key, label: p.name }; }), g.perms) : infoChips(r, g.perms, !A.info.isRoot);
    modal({ title: g.name + ' 的權限', body: h('div', { class: 'col' }, ch.el, h('div', { class: 'hint' }, '全部取消等於撤銷這筆授權。減少的權限會連鎖收回他授出的同一權限。')),
      actions: [{ text: '取消' }, { text: '儲存', cls: 'primary', onClick: function () { return A.op('member.perms', { target: { grantId: g.grantId }, data: { perms: ch.get() } }).then(function () { toast('已更新'); load(); }); } }] });
  }
  load();
};

/* ---------------- 操作紀錄 ---------------- */
A.views.log = function (m) {
  A.title(m, '操作紀錄', '每一次儲存、發布、權限變更都記在這裡（自動儲存除外）。');
  var q = inp('', { placeholder: '搜尋操作者、類型、對象' }), res = sel([{ value: '', label: '全部結果' }, { value: 'ok', label: '成功' }, { value: 'error', label: '失敗' }], '');
  var box = h('div');
  var load = function () {
    apiCached('getOpLog', [A.camp, { search: q.value, result: res.value, limit: 300 }], function (r) {
      clear(box).appendChild(h('div', { class: 'hint', style: { marginBottom: '6px' } }, '保留 ' + r.retentionDays + ' 天；顯示最新 ' + r.rows.length + ' 筆'));
      box.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['時間', '操作者', '類型', '對象', '結果'].map(function (x) { return h('th', null, x); }))),
        h('tbody', null, r.rows.map(function (x) {
          return h('tr', null, h('td', { class: 'small', style: { whiteSpace: 'nowrap' } }, fmt(x.at)), h('td', { class: 'small' }, x.actor), h('td', null, x.kind, h('div', { class: 'small muted' }, x.stage + '／' + x.action)),
            h('td', { class: 'small' }, x.target, x.details.map(function (d) { return h('div', { class: 'muted' }, '↳ ' + d.pkg + '：' + d.detail); })),
            h('td', null, x.result === 'ok' ? h('span', { class: 'tag ok' }, '成功') : h('span', { class: 'tag bad' }, '失敗'), x.error ? h('div', { class: 'small muted' }, x.error) : null));
        })))));
    }).then(null, fail);
  };
  var t;
  q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(load, 400); });
  res.addEventListener('change', load);
  if (A.info.isRoot) m.appendChild(errCard());
  m.appendChild(h('div', { class: 'row', style: { marginBottom: '10px' } }, h('div', { class: 'grow' }, q), h('div', { style: { width: '140px' } }, res)));
  m.appendChild(box);
  load();
};
/** 系統終端：最近的錯誤代碼（使用者看到「系統發生錯誤（代碼 E…）」時，用代碼在這裡查實際的錯誤；保留 6 小時、最多 40 筆，所有營隊一起）
 *  F 開頭的是畫面上的程式錯誤（core.js 自動回報，「呼叫」欄是哪一頁、哪個營隊），另外最多 40 筆 */
function errCard() {
  var box = h('div', { class: 'small muted' }, '載入中…'), find = inp('', { placeholder: '輸入代碼，例如 E09AB8E（F 開頭是畫面錯誤）' });
  var rows = [];
  var draw = function () {
    var k = find.value.trim().toUpperCase(), list = rows.filter(function (x) { return !k || x.code.indexOf(k) >= 0; });
    clear(box);
    if (!list.length) { box.appendChild(h('div', { class: 'small muted' }, rows.length ? '找不到這個代碼（只保留 6 小時內、最近 40 筆）' : '6 小時內沒有系統錯誤')); return; }
    box.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['時間', '代碼', '呼叫', '誰', '錯誤'].map(function (x) { return h('th', null, x); }))),
      h('tbody', null, list.map(function (x) {
        return h('tr', null, h('td', { class: 'small', style: { whiteSpace: 'nowrap' } }, fmt(x.at)), h('td', null, h('code', null, x.code)), h('td', { class: 'small' }, x.fn),
          h('td', { class: 'small' }, { root: '系統終端', staff: '編輯者', student: '學員', worker: '工作人員' }[x.who] || '—'),
          h('td', { class: 'small' }, x.msg, x.stack ? h('details', null, h('summary', { class: 'muted' }, '程式位置'), h('pre', { class: 'small', style: { whiteSpace: 'pre-wrap', margin: 0 } }, x.stack)) : null));
      })))));
  };
  var load = function () { api('recentErrors').then(function (r) { rows = r || []; draw(); }, function (e) { clear(box).appendChild(h('div', { class: 'small muted' }, '後端還沒更新（' + e.message + '）')); }); };
  find.addEventListener('input', draw);
  load();
  return h('div', { class: 'card', style: { marginBottom: '12px' } },
    h('div', { class: 'row', style: { alignItems: 'center', gap: '8px', marginBottom: '6px' } }, h('b', { class: 'grow' }, iconText('wrench', '最近的系統錯誤（只有你看得到）')), h('div', { style: { width: '200px' } }, find), h('button', { class: 'btn sm', onclick: load }, '重新整理')),
    box);
}

/* ---------------- 隱藏彩蛋（只有系統終端） ---------------- */
A.views.eggs = function (m) {
  if (!A.info.isRoot) { A.views.home(m); return; }
  A.title(m, iconText('egg', '隱藏彩蛋'), '只有你（系統終端）看得到這一頁。回顧彩蛋在「營期流程與活動 → 回顧彩蛋」，一般編輯者也能設定。');
  var box = h('div', { class: 'col', style: { gap: '14px', maxWidth: '860px' } });
  m.appendChild(box);
  var pv = function (q, t) { return h('a', { class: 'btn', href: 'app.html?c=' + encodeURIComponent(A.camp) + '&s=student&preview=pub' + q, target: '_blank', onclick: A.openTab }, t); };
  var load = function () {
    api('eggStats', A.camp).then(function (r) {
      clear(box);
      var sw = function (k, label, hint) {
        var c = h('input', { type: 'checkbox', class: 'sw', checked: !!r.cfg[k] });
        c.addEventListener('change', function () {
          var d = {}; d[k] = c.checked;
          A.op('egg.settings', { data: d }).then(function () { toast(c.checked ? '已打開' : '已關掉'); }, function (e) { c.checked = !c.checked; fail(e); });
        });
        return h('div', { class: 'row wrap', style: { gap: '12px', alignItems: 'center' } }, h('label', { class: 'sw-wrap' }, c, h('span', { class: 'sw-k' })), h('b', null, label), h('span', { class: 'small muted grow' }, hint));
      };
      box.appendChild(h('div', { class: 'card col', style: { gap: '14px', padding: '18px 20px' } },
        h('b', null, '開關'),
        sw('crash', '版權聲明假當機', '學員端點頁尾「© 2026 Daniel GUO」，隨機 3 秒壞掉，冷卻 1 分鐘'),
        sw('first', '第一位報名', '只有第一位有效報名的學員：第一次登入感謝、發金光的「營」、版權聲明變金色彩帶、金色光點、金色流星'),
        sw('puzzle', '隱藏解謎', '學員、工作人員都能玩：「營」剛好敲 7 下進星辰。關掉時只有你的預覽能玩'),
        sw('film', '營期結束後：浮上地面短片', '營隊結束（回憶模式）後，所有學員、工作人員點頁尾版權都能看隱藏解謎的結尾短片＋自己的 RUN REPORT（沒走完的也可以）；首頁也會出現一張提示卡「點一下版權看看」'),
        estCard(r.est || {})));
      box.appendChild(puzzleCard(r.puzzle || [], pv, load));
      box.appendChild(paceCard(r.pace, r.paceAt || {}, r.start || '', load));
      box.appendChild(awardCard(r.award, r.awards || [], load));
      box.appendChild(campRunCard(r.rr));
      box.appendChild(h('div', { class: 'card col', style: { gap: '10px', padding: '18px 20px' } },
        h('b', null, '第一位報名'),
        h('div', null, r.firstName ? '目前是「' + r.firstName + '」（報名後台名單裡第一位有效報名；取消或候補會由下一位遞補，每次同步更新）' : h('span', { class: 'muted' }, '還不知道是誰：到「人員與分隊」按「從報名後台同步」')),
        h('div', { class: 'row wrap' }, pv('&egg=first', iconText('medal', '預覽他看到的樣子 ↗')), pv('', '預覽一般學員 ↗'))));
      box.appendChild(h('div', { class: 'card col', style: { gap: '10px', padding: '18px 20px' } },
        h('b', null, '有多少人發現'),
        h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['彩蛋', '發現人數', '其中學員', '總次數', '誰'].map(function (x) { return h('th', null, x); }))),
          h('tbody', null, r.kinds.map(function (k) {
            return h('tr', null, h('td', null, k.name), h('td', null, h('b', null, k.people)), h('td', null, k.students), h('td', null, k.times),
              h('td', { class: 'small' }, k.who.length ? h('details', null, h('summary', null, k.who.slice(0, 3).map(function (x) { return x.name; }).join('、') + (k.who.length > 3 ? '…等 ' + k.who.length + ' 人' : '')),
                h('div', { class: 'col', style: { gap: '2px', marginTop: '6px' } }, k.who.map(function (x) { return h('div', null, x.name + (x.kind === 'worker' ? '（工作人員）' : '') + '　第一次 ' + fmt(x.at) + (x.n > 1 ? '　共 ' + x.n + ' 次' : '')); }))) : h('span', { class: 'muted' }, '還沒有人')));
          })))),
        h('div', { class: 'hint' }, '預覽和編輯者自己點的不算；同一個人同一種彩蛋算一人，次數另外記。')));
    }, function (e) { clear(box).appendChild(h('div', { class: 'card empty' }, e.message || '讀不到彩蛋資料（後端可能還沒貼 Eggs.gs）')); });
  };
  load();
};

/** 全營 RUN REPORT（可以投影）＋ qrcode() 預覽（Daniel 12/08） */
function campRunCard(rr) {
  var n = rr ? rr.n : 0, fin = rr && rr.fin ? rr.fin.length : 0;
  var qin = h('input', { class: 'input sm', value: 'GUO-0305', style: { width: '160px' }, 'aria-label': 'qrcode 預覽的碼' }), qbox = h('div');
  var qdraw = function () { if (!window.Rift || !Rift.qrcode) return; if (qbox._q) qbox._q.stop(); clear(qbox); qbox._q = Rift.qrcode(qin.value.trim() || 'GUO', { size: 220 }); qbox.appendChild(qbox._q.el); };
  qin.addEventListener('change', qdraw); setTimeout(qdraw, 0);
  return h('div', { class: 'card col', style: { gap: '10px', padding: '18px 20px' } },
    h('b', null, iconText('screen', '全營 RUN REPORT')),
    h('div', { class: 'small muted' }, '學員＋工作人員合併：浮上來的順序、全營平均五角圖、各世界平均時間、走到哪裡的人數。營隊最後一晚可以投影（按「全螢幕」）。'),
    rr ? h('div', null, '走進隱藏世界 ', h('b', null, n), ' 人，浮上地面 ', h('b', null, fin), ' 人') : h('div', { class: 'small', style: { color: '#b45309' } }, '後端還沒更新：請把最新的 Eggs.gs、Puzzle.gs 貼到 Apps Script，再「管理部署作業 → 新版本」，這裡才會有全營統計。'),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn primary', onclick: function () { if (window.Rift && Rift.campBoard) Rift.campBoard(rr); else toast('rift.js 沒有載入'); } }, iconText('screen', '打開全營 RUN REPORT'))),
    h('details', null, h('summary', { class: 'small' }, '球的預覽（輸入任何文字看長相）'),
      h('div', { class: 'col', style: { gap: '8px', marginTop: '8px' } }, h('div', { class: 'small muted' }, '黑底綠色的粒子球：外圈的弧就是碼，沒有定位角，轉到哪個角度都能掃。玩家的球在他的 RUN REPORT 最下面。'), qin, qbox)));
}

/** 領獎（Daniel 12/08）：一般獎、名次加給、神秘獎的分數；誰拿到了；掃 GUO 的球 */
/** 隱藏解謎：解題節奏（Daniel 12/08，預設關）。營期前兩天進工業只看到攔截畫面，最後一關「訊號」第 4 天才開 */
function paceCard(cfg, at, start, reload) {
  cfg = cfg || { on: false, staff: false, show: false, ind: { day: 3, at: '00:00' }, sig: { day: 4, at: '00:00' } };
  var chk = function (v, lab) { var c = h('input', { type: 'checkbox' }); c.checked = !!v; return h('label', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, c, h('span', null, lab)); };
  var on = chk(cfg.on, '開啟解題節奏'), staff = chk(cfg.staff, '工作人員也適用（預設不適用）'), show = chk(cfg.show, '攔截畫面寫出「第 N 天」（預設只有時間線）');
  var row = function (k, lab, desc) {
    var d = h('input', { class: 'input sm', type: 'number', min: 1, max: 30, step: 1, value: cfg[k].day, style: { width: '64px' }, 'aria-label': lab + '：第幾天' });
    var t = h('input', { class: 'input sm', type: 'time', value: cfg[k].at, style: { width: '110px' }, 'aria-label': lab + '：幾點' });
    var when = at[k] ? fmt(at[k]) : '';
    return { d: d, t: t, el: h('div', { class: 'col', style: { gap: '4px' } },
      h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } }, h('b', { style: { minWidth: '7em' } }, lab), h('span', null, '營期第'), d, h('span', null, '天'), t, h('span', null, '開放')),
      h('div', { class: 'small muted' }, desc + (when ? '（目前算起來是 ' + when + '）' : ''))) };
  };
  var ri = row('ind', '工業', '星辰、中世紀不受限；這之前輸入暗號進到工業，只看到攔截畫面'), rs = row('sig', '最後一關「訊號」', '三個世界的 bug 都能找，找齊後要等到這個時間才播最後一關');
  var save = h('button', { class: 'btn sm primary', onclick: function () {
    var g = function (r) { return { day: Number(r.d.value), at: r.t.value || '00:00' }; };
    var d = { on: on.firstChild.checked, staff: staff.firstChild.checked, show: show.firstChild.checked, hold: !!cfg.hold, ind: g(ri), sig: g(rs) };
    save.disabled = true;
    A.op('egg.settings', { data: { pace: d } }).then(function () { save.disabled = false; toast('已儲存'); reload(); }, function (e) { save.disabled = false; fail(e); });
  } }, '儲存');
  var hold = !!cfg.hold;
  var holdBtn = h('button', { class: 'btn sm' + (hold ? ' primary' : ''), style: hold ? {} : { borderColor: '#dc2626', color: '#dc2626' }, onclick: function () {
    confirmBox(hold ? '解除全部攔截' : '全部攔截', hold ? '讓大家回到隱藏解謎？' : '所有學員、工作人員打開隱藏解謎都只看到「時間暫停了。世界正在維護，稍後再回來。」，什麼都不能做（進度不會掉，解除後照常）。你自己和預覽不受影響。', hold ? '解除' : '全部攔截', !hold).then(function (ok) {
      if (!ok) return;
      var d = JSON.parse(JSON.stringify(cfg)); d.hold = !hold; holdBtn.disabled = true;
      A.op('egg.settings', { data: { pace: d } }).then(function () { toast(!hold ? '已全部攔截' : '已解除'); reload(); }, function (e) { holdBtn.disabled = false; fail(e); });
    });
  } }, hold ? iconText('play', '解除全部攔截') : iconText('ban', '全部攔截（像系統維護）'));
  return h('div', { class: 'card col', style: { gap: '12px', padding: '18px 20px' } },
    h('div', { class: 'row wrap', style: { alignItems: 'center', gap: '8px' } }, h('b', { class: 'grow' }, iconText('sand', '解題節奏')), holdBtn),
    hold ? h('div', { class: 'small', style: { color: '#b91c1c', fontWeight: 600 } }, '全部攔截中：所有人打開隱藏解謎只看到維護畫面') : null,
    h('div', { class: 'small muted' }, '怕玩家解太快、沒有體驗：還沒到開放時間的人只看到停住的時鐘「你超前你的時代。時間還沒走到這。」和一條跟著營期走的時間線，時間到自動打開。進度照樣保留，停在這裡的時間不算遊玩時間；你（系統終端、預覽）不受限。' + (start ? '天數從營期開始日 ' + start + ' 算。' : '營隊設定還沒填營期開始日：不會擋。')),
    on, staff, show, ri.el, rs.el, h('div', null, save));
}
function awardCard(cfg, list, reload) {
  cfg = cfg || { base: 10, rank: [10, 8, 6, 4, 2], guo: 20 };
  var num = function (v, w, lab) { return h('input', { class: 'input sm', type: 'number', min: 0, max: 1000, step: 1, value: v, style: { width: (w || 70) + 'px' }, 'aria-label': lab }); };
  var base = num(cfg.base, 70, '一般獎分數'), guo = num(cfg.guo, 70, '神秘獎分數'), cnt = num((cfg.rank || []).length, 60, '名次加給前幾名'), rk = h('div', { class: 'row wrap', style: { gap: '6px' } }), rIns = [];
  cnt.max = 20;
  var drawRk = function () {
    var n = Math.max(0, Math.min(20, Math.round(Number(cnt.value) || 0))), old = rIns.map(function (x) { return x.value; });
    clear(rk); rIns = [];
    for (var i = 0; i < n; i++) { var x = num(old[i] != null ? old[i] : (cfg.rank || [])[i] != null ? cfg.rank[i] : Math.max(0, 10 - i * 2), 60, '第 ' + (i + 1) + ' 名加給'); rIns.push(x); rk.appendChild(h('label', { class: 'col', style: { gap: '2px' } }, h('span', { class: 'small muted' }, '第 ' + (i + 1) + ' 名'), x)); }
    if (!n) rk.appendChild(h('span', { class: 'small muted' }, '沒有名次加給'));
  };
  cnt.addEventListener('change', drawRk); drawRk();
  var save = h('button', { class: 'btn sm primary', onclick: function () {
    var d = { base: Number(base.value), guo: Number(guo.value), rank: rIns.map(function (x) { return Number(x.value); }) };
    save.disabled = true;
    A.op('egg.settings', { data: { award: d } }).then(function () { save.disabled = false; toast('已儲存，團隊計分跟著更新'); reload(); }, function (e) { save.disabled = false; fail(e); });
  } }, '儲存分數');
  var pub = !!cfg.pub;
  var pubBtn = h('button', { class: 'btn sm' + (pub ? '' : ' primary'), onclick: function () {
    confirmBox(pub ? '收回公布' : '公布並加分', pub ? '把隱藏解謎的分數從團隊計分拿掉（統計還留著，之後可以再公布）？' : '把目前統計的分數加進各小隊的團隊計分？公布後，大家在團隊計分的細項就看得到（之後浮上來、找到開發者的也會自動加上）。', pub ? '收回' : '公布', pub).then(function (ok) {
      if (!ok) return;
      pubBtn.disabled = true;
      A.op('puzzle.award', { data: { pub: !pub } }).then(function (r) { pubBtn.disabled = false; toast(!pub ? (r && r.scoreboard === false ? '已公布，但團隊計分沒有啟用' : '已公布，加進團隊計分') : '已收回'); reload(); }, function (e) { pubBtn.disabled = false; fail(e); });
    });
  } }, pub ? '收回公布' : iconText('horn', '公布並加到團隊計分'));
  var sync = h('button', { class: 'btn sm', onclick: function () {
    sync.disabled = true;
    A.op('puzzle.award', {}).then(function (r) { sync.disabled = false; toast(r && r.scoreboard === false ? '團隊計分沒有啟用：獎項只記在這裡' : '已同步（改了 ' + ((r && r.changed) || 0) + ' 筆）'); reload(); }, function (e) { sync.disabled = false; fail(e); });
  } }, '重新同步計分');
  var tbl = list.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 't' },
    h('thead', null, h('tr', null, ['名次', '誰', '小隊', '浮上地面', '找到開發者', '統計分數'].map(function (x) { return h('th', null, x); }))),
    h('tbody', null, list.map(function (x) {
      return h('tr', null, h('td', null, h('b', null, '#' + x.rank)), h('td', null, x.name + (x.kind === 'worker' ? '（工作人員）' : '')),
        h('td', null, x.team === '' || x.team == null ? h('span', { class: 'muted small' }, x.kind === 'worker' ? '不加分' : '沒有小隊') : '第 ' + x.team + ' 小隊'),
        h('td', { class: 'small' }, fmt(x.at)), h('td', { class: 'small' }, x.guo ? fmt(x.guo) : h('span', { class: 'muted' }, '—')), h('td', null, h('b', null, x.pts || 0)));
    })))) : h('div', { class: 'muted small' }, '還沒有人浮上地面');
  return h('div', { class: 'card col', style: { gap: '12px', padding: '18px 20px' } },
    h('div', { class: 'row wrap', style: { alignItems: 'center', gap: '8px' } }, h('b', { class: 'grow' }, iconText('medal', '領獎')), h('button', { class: 'btn primary guo-btn', onclick: function () { guoScan(reload); } }, iconText('camera', '掃開發者的球'))),
    h('div', { class: 'small muted' }, '分數先只在這裡統計，玩家看不到、也不會出現在團隊計分（避免為了分數趕快通關）。你按「公布並加到團隊計分」才會加進各小隊，備註寫是誰拿到的（工作人員、預覽不加分）。找到開發者：玩家出示 RUN REPORT 裡那顆球，你按「掃開發者的球」掃到就記下來，他手機上的球會變成金球。'),
    h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } }, h('span', { class: 'pill', style: { background: pub ? '#dcfce7' : '#fef3c7', color: pub ? '#166534' : '#92400e', padding: '3px 10px', borderRadius: '999px', fontSize: '13px' } }, pub ? '已公布：分數在團隊計分裡' : '還沒公布：只統計，大家看不到'), pubBtn),
    h('div', { class: 'row wrap', style: { gap: '14px', alignItems: 'flex-end' } },
      h('label', { class: 'col', style: { gap: '2px' } }, h('span', { class: 'small muted' }, '一般獎（每人）'), base),
      h('label', { class: 'col', style: { gap: '2px' } }, h('span', { class: 'small muted' }, '神秘獎（找到開發者）'), guo),
      h('label', { class: 'col', style: { gap: '2px' } }, h('span', { class: 'small muted' }, '名次加給：前幾名'), cnt)),
    rk,
    h('div', { class: 'row wrap', style: { gap: '8px' } }, save, pub ? sync : null),
    tbl);
}

/** 掃開發者的球：開相機讀球（Rift.qrdecode），或手動輸入 GUO-XXXX；讀到 → puzzle.guo → 全螢幕慶祝 */
function guoScan(reload) {
  var ov = h('div', { class: 'guo-scan', role: 'dialog', 'aria-label': '掃開發者的球' });
  ov.style.cssText = 'position:fixed;inset:0;z-index:2000;background:#000;color:#eff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-family:system-ui,-apple-system,"PingFang TC",sans-serif';
  var vid = h('video', { playsinline: 'true', muted: 'true', autoplay: 'true' }); vid.muted = true; vid.setAttribute('playsinline', '');
  vid.style.cssText = 'width:100%;height:100%;object-fit:cover;position:absolute;inset:0';
  var ring = h('div'); ring.style.cssText = 'position:absolute;left:50%;top:46%;width:min(62vw,62vh);height:min(62vw,62vh);transform:translate(-50%,-50%);border:2px dashed rgba(120,255,225,.7);border-radius:50%;pointer-events:none;box-shadow:0 0 0 9999px rgba(0,0,0,.35)';
  var msg = h('div', null, '把那顆球對準圓圈'); msg.style.cssText = 'position:absolute;top:calc(46% + min(31vw,31vh) + 14px);left:0;right:0;text-align:center;font-size:15px;text-shadow:0 1px 4px #000';
  var code = h('input', { class: 'input', placeholder: '或輸入 GUO-XXXX', 'aria-label': 'GUO 碼', style: { width: '170px' } });
  var go = h('button', { class: 'btn primary', onclick: function () { if (code.value.trim()) claim(code.value.trim()); } }, '送出');
  var x = h('button', { class: 'btn', onclick: function () { stop(); } }, '關閉');
  var bar = h('div', { class: 'row', style: { gap: '8px', position: 'absolute', bottom: '22px', left: '0', right: '0', justifyContent: 'center' } }, code, go, x);
  ov.appendChild(vid); ov.appendChild(ring); ov.appendChild(msg); ov.appendChild(bar);
  document.body.appendChild(ov);
  var stream = null, on = true, busy = false, last = -1, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), tm = 0;
  function stop() { on = false; clearTimeout(tm); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); ov.remove(); if (reload) reload(); }
  code.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !imeBusy(e)) go.click(); });
  function tick() {
    if (!on) return;
    if (!busy && vid.readyState >= 2 && vid.videoWidth && window.Rift && Rift.qrdecode) {
      var s = Math.min(1, 640 / Math.max(vid.videoWidth, vid.videoHeight)), w = Math.round(vid.videoWidth * s), hh = Math.round(vid.videoHeight * s);
      cv.width = w; cv.height = hh; g.drawImage(vid, 0, 0, w, hh);
      var r = null; try { r = Rift.qrdecode(g.getImageData(0, 0, w, hh)); } catch (e) {}
      if (r && r.n === last) { claim(r.n); last = -1; }   // 連續兩次讀到同一個才算
      else last = r ? r.n : -1;
    }
    tm = setTimeout(tick, 140);
  }
  function claim(c) {
    if (busy) return; busy = true; msg.textContent = '找到了，確認中…';
    A.op('puzzle.guo', { data: { code: c } }).then(function (res) {
      guoCelebrate(res, function () { busy = false; last = -1; msg.textContent = '把那顆球對準圓圈'; code.value = ''; }, stop);
    }, function (e) { busy = false; msg.textContent = (e && e.message) || '沒有成功，再試一次'; setTimeout(function () { if (!busy) msg.textContent = '把那顆球對準圓圈'; }, 2600); });
  }
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (s) {
      if (!on) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s; vid.srcObject = s; vid.play().catch(function () {}); tick();
    }, function () { msg.textContent = '打不開相機：可以直接輸入他球下面的 GUO-XXXX'; ring.style.display = 'none'; });
  } else { msg.textContent = '這個瀏覽器不能用相機：請輸入 GUO-XXXX'; ring.style.display = 'none'; }
}

/** 掃到之後：全螢幕慶祝（煙火、名字、第幾位找到開發者），可以直接秀給他看；不提分數 */
function guoCelebrate(res, again, done) {
  var ov = h('div', { class: 'guo-cele', role: 'dialog', 'aria-label': '找到開發者' });
  ov.style.cssText = 'position:fixed;inset:0;z-index:2100;background:radial-gradient(circle at 50% 40%,#3a2a08,#0a0600 70%);color:#fff3cf;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:20px;font-family:system-ui,-apple-system,"PingFang TC",sans-serif';
  var cv = h('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  ov.appendChild(cv);
  var big = function (t, fs, col) { var d = h('div', null, t); d.style.cssText = 'position:relative;font-size:' + fs + ';color:' + (col || '#fff3cf') + ';line-height:1.3'; ov.appendChild(d); return d; };
  big(res.already ? '已經找到過了' : '找到開發者了！', 'clamp(18px,3.5vw,30px)', '#ffd76a');
  big(res.name || (res.preview ? '你自己（預覽）' : ''), 'clamp(40px,10vw,96px)').style.fontWeight = '700';
  if (res.gn) big('第 ' + res.gn + ' 位找到開發者的人', 'clamp(16px,3vw,26px)');   // 不顯示分數（Daniel 12/08：這個畫面會秀給玩家看）
  if (res.already) big('第一次是 ' + fmt(res.at), '14px', '#b9a477');
  var row = h('div', { class: 'row', style: { gap: '10px', marginTop: '18px', position: 'relative' } },
    h('button', { class: 'btn primary', onclick: function () { end(); again(); } }, '繼續掃描'),
    h('button', { class: 'btn', onclick: function () { end(); done(); } }, '完成'));
  ov.appendChild(row);
  document.body.appendChild(ov);
  var g = cv.getContext('2d'), DPR = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight, P = [], on = true, t0 = performance.now(), last = t0, nextB = 0;
  cv.width = W * DPR; cv.height = H * DPR; g.scale(DPR, DPR);
  function burst(x, y) { var n = 70, hue = 38 + Math.random() * 20; for (var i = 0; i < n; i++) { var a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 260; P.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 1.2 + Math.random(), age: 0, hue: hue + Math.random() * 12 }); } }
  function frame(now) {
    if (!on) return;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!res.already && now - t0 < 6000 && now > nextB) { burst(W * (0.15 + Math.random() * 0.7), H * (0.15 + Math.random() * 0.4)); nextB = now + 380 + Math.random() * 420; }
    g.clearRect(0, 0, W, H);
    P = P.filter(function (p) { p.age += dt; return p.age < p.l; });
    P.forEach(function (p) { p.vx *= 0.985; p.vy = p.vy * 0.985 + 160 * dt; p.x += p.vx * dt; p.y += p.vy * dt; var k = 1 - p.age / p.l; g.fillStyle = 'hsla(' + p.hue + ',100%,' + (60 + 25 * k) + '%,' + k.toFixed(3) + ')'; g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (navigator.vibrate) try { navigator.vibrate([80, 50, 160]); } catch (e) {}
  function end() { on = false; ov.remove(); }
}

/** RUN REPORT 的預估時間（分鐘）：全營不到 3 人時，用這個當標準 */
function estCard(est) {
  var W = [['star', '星辰'], ['rune', '中世紀'], ['gear', '工業'], ['tech', '科技'], ['seam', '邊界夾層']], ins = {};
  var row = h('div', { class: 'row wrap', style: { gap: '10px' } }, W.map(function (w) {
    ins[w[0]] = h('input', { class: 'input sm', type: 'number', min: 1, max: 1440, step: 1, value: est[w[0]] || '', style: { width: '80px' }, 'aria-label': w[1] + '預估分鐘' });
    return h('label', { class: 'col', style: { gap: '2px' } }, h('span', { class: 'small muted' }, w[1]), ins[w[0]]);
  }));
  var save = h('button', { class: 'btn sm', onclick: function () {
    var d = {}; W.forEach(function (w) { d[w[0]] = Number(ins[w[0]].value); });
    save.disabled = true;
    A.op('egg.settings', { data: { est: d } }).then(function () { save.disabled = false; toast('已儲存，玩家重新打開報告就會用新的'); }, function (e) { save.disabled = false; fail(e); });
  } }, '儲存');
  return h('div', { class: 'col', style: { gap: '6px', borderTop: '1px solid var(--line, #eee)', paddingTop: '12px' } },
    h('b', null, 'RUN REPORT 預估時間（分鐘）'),
    h('div', { class: 'small muted' }, '全營（學員＋工作人員合併）浮上來的不到 3 人時，報告的「速度」用這裡當標準；人多了就改跟大家比。1～1440 分鐘。'),
    h('div', { class: 'row wrap', style: { gap: '10px', alignItems: 'flex-end' } }, row, save));
}

/** 隱藏解謎：每個人到第幾關、重設 */
function puzzleCard(list, pv, reload) {
  var ST = ['還沒進來', '星辰：歡迎信', '星辰：夜空', '星辰過關（找石門）', '中世紀', '中世紀過關（找後四把）', '工業', '科技', '虛無之地', '浮上地面'];
  var reset = function (who, name) {
    confirmBox('重設解謎進度', '把「' + name + '」的解謎進度清掉，從頭開始？', '重設', true).then(function (ok) {
      if (ok) A.op('puzzle.reset', { data: { who: who } }).then(function () { toast('已重設'); reload(); }, fail);
    });
  };
  // 恢復到哪一步（Daniel 11/28）：0～6，'4k' 中世紀四把都找到、'5k' 中世紀過關＋後四把都找到、'6r' 工業三枚環、'6a' 三環組好、'6s' 三組密碼都轉出來
  var STEPS = [['1', '星辰：歡迎信'], ['2', '星辰：夜空'], ['3', '星辰過關（找石門）'], ['4', '中世紀（剛進來）'], ['4k', '中世紀：四把鑰匙都找到'], ['5', '中世紀過關（轉輪解開）'], ['5k', '中世紀：八把鑰匙都找到'], ['6', '工業（剛進來）'], ['6r', '工業：三枚環都找到'], ['6a', '工業：三環組好（地圖、傳說）'], ['6s', '工業：三組密碼都轉出來'], ['7', '科技（敲完晶片、剛進來）'], ['7b', '科技：屏障已攻破（看到三組座標）'], ['7x', '科技：三個世界的 bug 都找齊'], ['8', '虛無之地（看完最後一關）'], ['9', '浮上地面（走出邊界夾層）']];
  var restore = function (who, name) {
    var sel = h('select', { class: 'input sm', 'aria-label': '恢復到哪一步' }, h('option', { value: '' }, '恢復到…'), STEPS.map(function (x) { return h('option', { value: x[0] }, x[1]); }));
    sel.onchange = function () {
      var v = sel.value, lb = (STEPS.filter(function (x) { return x[0] === v; })[0] || [])[1]; sel.value = ''; if (!v) return;
      confirmBox('恢復解謎進度', '把「' + name + '」的進度設成「' + lb + '」？（之前那一步以前的都算完成，之後的清掉）', '恢復', false).then(function (ok) {
        if (ok) A.op('puzzle.setstep', { data: { who: who, step: v } }).then(function () { toast('已恢復到：' + lb); reload(); }, fail);
      });
    };
    return sel;
  };
  var wpv = h('a', { class: 'btn', href: 'app.html?c=' + encodeURIComponent(A.camp) + '&s=worker&preview=pub', target: '_blank', onclick: A.openTab }, '預覽工作人員端 ↗');
  return h('div', { class: 'card col', style: { gap: '10px', padding: '18px 20px' } },
    h('b', null, iconText('puzzle', '隱藏解謎進度')),
    h('div', { class: 'small muted' }, '目前做到：星辰（敲 7 下 → 歡迎信圈 4 個錯字 → 夜空點雙魚座 → 兩隻魚提示）→ 個人資訊／小隊資料滑到底的石門 → 中世紀（四顆浮石提示 → 找四把鑰匙 → 機關輪 → 後四把鑰匙）→ 過關後登出（30 秒內）在姓名欄輸入暗號（SHOWTIME；TO WISH ME 也算，會另外標出來） → 工業（打字機歡迎紙 → 找三枚環 → 照大中小組回轉盤 → 地圖、三則傳說 → 轉出三組密碼 → 三片摩斯水晶）→ 活動列表最下面的晶片照 G、D、C 敲 → 科技（系統洩漏的歡迎畫面 → 點三下攻破屏障 → OUTLIER-2006305 給三組座標 → 星辰、中世紀、動力三個場景找 bug（星辰 5、中世紀 6、動力 5）→ 最後一關「訊號」→ 虛無之地）→ 頁尾版權 → 保護程式（假當機）→ 邊界夾層（看到異常就回頭，亮完 DANIEL）→ 浮上地面短片＋RUN REPORT（報告關掉時收進「其他」頁，之後從那裡打開總覽：再看短片、分享卡、重新啟動；版權只留金邊；重玩不列入結算、不影響平均）。答案都在後端。'),
    list.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['誰', '到哪', '點錯／點擊次數', '進星辰', '最後', ''].map(function (x) { return h('th', null, x); }))),
      h('tbody', null, list.map(function (x) {
        var nm = x.kind === 'root' ? '你的預覽' : (x.name || x.who) + (x.kind === 'worker' ? '（工作人員）' : '');
        return h('tr', null, h('td', null, nm), h('td', null, h('b', null, ST[x.stage] || ('第 ' + x.stage + ' 關')), x.stage === 4 || x.stage === 5 ? h('span', { class: 'small muted' }, '（鑰匙 ' + (x.keys || 0) + '/' + (x.stage === 4 ? 4 : 8) + '）') : x.stage === 6 ? h('span', { class: 'small muted' }, x.asm ? '（密碼 ' + (x.solved || 0) + '/3，轉了 ' + (x.dtries || 0) + ' 次）' : '（環 ' + (x.rings || 0) + '/3）') : x.stage === 7 ? h('span', { class: 'small muted' }, x.breach ? '（bug ' + (x.bugs || 0) + '/16）' : '（屏障還沒破）') : x.stage >= 8 && x.seam ? h('span', { class: 'small muted' }, '（夾層 ' + (x.seam.trips || 0) + ' 趟、最多亮到 ' + 'DANIEL'.slice(0, x.seam.best || 0) + (x.seam.best ? '' : '0') + '）') : null, x.calt ? h('div', { class: 'small', style: 'color:#b8860b;font-weight:600' }, iconText('star', '用 TO WISH ME 解開暗號（SHOWTIME 的重組）')) : null, x.gh ? h('div', { class: 'small', style: 'color:#7c3aed;font-weight:600' }, '解很快：' + [x.gh.ind ? '碰到工業攔截 ' + fmt(x.gh.ind) : '', x.gh.sig ? '碰到最後一關攔截 ' + fmt(x.gh.sig) : ''].filter(Boolean).join('・')) : null, x.replays ? h('div', { class: 'small muted' }, '重新啟動 ' + x.replays + ' 次' + (x.fin9 ? '・第一次浮上 ' + fmt(x.fin9) : '') + '（重玩不列入結算）') : null), h('td', null, x.tries || 0),
          h('td', { class: 'small' }, x.t1 ? fmt(x.t1) : ''), h('td', { class: 'small' }, x.at ? fmt(x.at) : ''),
          h('td', null, h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, restore(x.who, nm), h('button', { class: 'btn sm', onclick: function () { reset(x.who, nm); } }, '重設'))));
      })))) : h('div', { class: 'muted' }, '還沒有人進來。'),
    h('div', { class: 'row wrap' }, pv('', '預覽學員端 ↗'), wpv, h('button', { class: 'btn', onclick: function () { reset('', '你的預覽'); } }, '重設我的預覽'), restore('', '你的預覽')),
    h('div', { class: 'hint' }, '預覽是你自己的進度（學員端、工作人員端共用一份）。'));
}

/* ---------------- 營隊設定與備份 ---------------- */
A.views.settings = function (m) {
  var I = A.info;
  A.title(m, '營隊設定與備份');
  var name = inp(I.name), start = inp(I.start, { type: 'date' }), end = inp(I.end, { type: 'date' }), front = inp(I.frontUrl, { placeholder: 'https://你的帳號.github.io/camp-interact/' });
  // 學員端、工作人員端載入畫面中間的圖（營隊主視覺）：沒設定就是「營」字標誌
  var limg = inp(I.loadImg || '', { placeholder: '圖片網址，或雲端硬碟的分享連結' }), lprev = h('div', { class: 'wait-logo', style: { margin: '6px 0 0' } });
  var drawLogo = function () {
    var v = limg.value.trim(), m = v.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
    if (m) v = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w600';
    clear(lprev).appendChild(h('span', { class: 'wait-ring' }));
    lprev.appendChild(/^https:\/\//.test(v) ? h('img', { class: 'wait-img', src: v, alt: '' }) : h('span', { class: 'brand-mark' }, '營'));
  };
  limg.addEventListener('change', drawLogo); drawLogo();
  var basic = h('div', { class: 'card col' }, h('h2', null, '基本資料'), field('營隊名稱', name), h('div', { class: 'grid2' }, field('營期開始', start), field('營期結束', end)),
    field('前台網址（GitHub Pages）', front, '用來產生工作人員連結；空白時用目前這個網站的網址'),
    field('載入畫面圖片（營隊主視覺）', h('div', null, limg, lprev), '學員、工作人員打開時，載入動畫中間顯示這張圖（建議正方形）；空白就用「營」字標誌。第一次打開的手機要載入一次之後才會換成這張圖。'),
    h('div', null, h('button', { class: 'btn primary', onclick: function (e) {
      busy(e.target, function () { return A.op('camp.settings', { data: { name: name.value, start: start.value, end: end.value, frontUrl: front.value, loadImg: limg.value } }); }).then(function () { toast('已儲存'); A.reload(); }, function () {});
    } }, '儲存')));
  m.appendChild(basic);

  // 驗收日程：一驗、二驗、總驗…（模擬正式營隊，天數壓縮）
  var rhRows = h('div', { class: 'col', style: { gap: '8px' } }), rhList = (I.rehearsals || []).map(function (r) { return Object.assign({}, r); });
  var today = taipei().ymd;
  var drawRh = function () {
    clear(rhRows);
    if (!rhList.length) rhRows.appendChild(h('div', { class: 'muted small' }, '還沒有驗收日程'));
    rhList.forEach(function (r, i) {
      var nm = inp(r.name, { placeholder: '例如 一驗', style: { maxWidth: '140px' } }), s0 = inp(r.start, { type: 'date', style: { maxWidth: '170px' } }), e0 = inp(r.end, { type: 'date', style: { maxWidth: '170px' } });
      nm.addEventListener('input', function () { r.name = nm.value; });
      s0.addEventListener('change', function () { r.start = s0.value; if (!r.end || r.end < r.start) { r.end = r.start; e0.value = r.start; } });
      e0.addEventListener('change', function () { r.end = e0.value; });
      var state = r.cleared ? h('span', { class: 'tag ok' }, '已清除驗收資料') : r.id && r.start <= today && today <= r.end ? h('span', { class: 'tag warn' }, '驗收中') : r.id && r.end && r.end < today ? h('span', { class: 'tag' }, '等待自動清除') : null;
      var clr = r.id && !r.cleared && r.start <= today ? h('button', { class: 'btn sm', type: 'button', onclick: function (e) {
        confirmBox('立即清除「' + r.name + '」的驗收資料', '驗收期間的積分、加減分、切結書會刪掉；被改到的資料、快速展延、手動公開的活動會還原成驗收前。', '清除', true).then(function (ok) {
          if (ok) busy(e.target, function () { return A.op('camp.rehearsal.reset', { data: { id: r.id } }); }).then(function (x) { toast('已清除 ' + x.cleared + ' 筆'); A.reload().then(A.route); }, function () {});
        });
      } }, '立即清除') : null;
      rhRows.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } }, nm, s0, h('span', { class: 'muted' }, '～'), e0, state, clr,
        h('button', { class: 'btn ghost sm', type: 'button', title: '刪除這次驗收', onclick: function () { rhList.splice(i, 1); drawRh(); } }, '✕')));
    });
  };
  drawRh();
  m.appendChild(h('div', { class: 'card col section' }, h('h2', null, '驗收日程'),
    h('div', { class: 'hint' }, '驗收日視同營期：「營期中修改」權限、夜間模式、快速展延都和營期一樣；活動可以另外設定「驗收時開放」的時間。驗收期間產生的積分、加減分、切結書，驗收結束後（隔天）會自動清除；被改到的資料、快速展延、手動公開的活動還原成驗收前。'),
    rhRows,
    h('div', { class: 'row', style: { gap: '8px' } },
      h('button', { class: 'btn', type: 'button', onclick: function () { rhList.push({ name: ['一驗', '二驗', '總驗'][rhList.length] || '', start: '', end: '' }); drawRh(); } }, '＋ 新增驗收'),
      h('button', { class: 'btn primary', onclick: function (e) {
        busy(e.target, function () { return A.op('camp.settings', { data: { rehearsals: rhList.map(function (r) { return { id: r.id, name: r.name, start: r.start, end: r.end }; }) } }); }).then(function (x) {
          // 舊版後端（Camps.gs 還沒更新）會直接略過驗收日程，存了也不會留下
          if (!x || !x.rehearsals) { modal({ title: '驗收日程沒有存進去', body: h('p', null, 'Apps Script 後端還是舊版。請把 Camps.gs、Members.gs、Registry.gs、Setup.gs、Pkg_emergency.gs、Pkg_scoreboard.gs、Pkg_schedule.gs、Pkg_studentflow.gs 換成新版，並「部署 → 管理部署作業 → 編輯 → 新版本」，再回來存一次。') }); return; }
          toast('已儲存驗收日程'); A.reload().then(A.route);
        }, function () {});
      } }, '儲存驗收日程'))));

  // 通行碼：可以自己訂，也可以按「系統產生」（不含容易看錯的 0/O、1/I/l）
  var wp = inp('', { type: 'text', placeholder: I.workerPassSet ? '輸入新的通行碼可以更換' : '至少 4 個字', autocomplete: 'off' }), kind = 'custom';
  wp.addEventListener('input', function () { kind = 'custom'; });
  var gen = function () {
    var cs = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', a = new Uint32Array(6), out = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < 6; i++) out += cs[a[i] % cs.length];
    wp.value = out; kind = 'auto'; wp.focus(); wp.select();
  };
  var copy = function (text, what) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('已複製' + (what || '')); }, function () { askText('複製', '手動複製下面的文字', text); }); };
  var loginText = function (code) { return '工作人員端：' + A.frontBase() + 'app.html?c=' + encodeURIComponent(A.camp) + '&s=worker\n登入方式：姓名＋股別＋營隊通行碼\n營隊通行碼：' + code; };
  var curPass = I.workerPassText ? h('div', { class: 'row wrap' }, h('span', null, '目前的通行碼：'), h('b', { style: { fontSize: '18px', letterSpacing: '2px', fontFamily: 'ui-monospace, monospace' } }, I.workerPassText),
    h('span', { class: 'tag' }, I.workerPassKind === 'auto' ? '系統產生' : '自訂'),
    h('button', { class: 'btn sm', onclick: function () { copy(I.workerPassText, '通行碼'); } }, '複製通行碼'), h('button', { class: 'btn sm', onclick: function () { copy(loginText(I.workerPassText), '登入說明'); } }, '複製登入說明（連結＋通行碼）'))
    : I.workerPassSet ? h('div', { class: 'hint' }, '已經設定過通行碼（舊版設定的看不到內容）。忘記的話重新設定一個就好。') : h('span', { class: 'tag warn' }, '還沒設定工作人員通行碼');
  // 不用通行碼：只要姓名＋股別在工作人員名單上就能登入（方便，但知道名字的人都能冒用）
  var offSw = h('input', { type: 'checkbox', class: 'sw', checked: !!I.passOff });
  offSw.addEventListener('change', function () {
    var on = offSw.checked;
    A.op('camp.settings', { data: { passOff: on } }).then(function () { toast(on ? '已改成不用通行碼：姓名＋股別就能登入' : '已改回要通行碼'); A.reload().then(A.route); }, function (e) { offSw.checked = !on; fail(e); });
  });
  var passBox = h('div', { class: 'col' + (I.passOff ? ' hidden' : '') });
  m.appendChild(h('div', { class: 'card col section' }, h('h2', null, '工作人員登入'), h('div', { class: 'hint' }, I.passOff ? '目前不用通行碼：工作人員只要填「姓名＋股別」，在工作人員名單上就能登入。' : '工作人員用「姓名＋股別＋營隊通行碼」登入。通行碼可以自己訂（至少 4 個字），也可以按「系統產生」產生一組 6 碼的；換掉之後，舊通行碼不能再登入新的裝置。'),
    h('label', { class: 'row', style: { gap: '10px', cursor: 'pointer' } }, h('span', { class: 'sw-wrap' }, offSw, h('span', { class: 'sw-k' })), h('span', null, '不用通行碼（只要姓名＋股別在名單上就能登入；知道名字的人也能登入，適合小型或內部營隊）')),
    passBox));
  passBox.append(
    curPass, field(I.workerPassSet ? '更換通行碼' : '營隊通行碼', h('div', { class: 'row' }, h('div', { class: 'grow' }, wp), h('button', { class: 'btn', type: 'button', onclick: gen }, '系統產生'))),
    h('div', null, h('button', { class: 'btn primary', onclick: function (e) {
      var v = wp.value.trim();
      if (v.length < 4) { toast('通行碼至少 4 個字，或按「系統產生」', true); return; }
      busy(e.target, function () { return A.op('camp.settings', { data: { workerPass: v, passKind: kind } }); }).then(function () { toast('通行碼已更新'); wp.value = ''; A.reload().then(A.route); }, function () {});
    } }, '儲存通行碼')));

  var regUrl = inp(I.regUrl, { placeholder: 'https://script.google.com/macros/s/…/exec' }), regPrefix = inp(I.regPrefix, { placeholder: '例如 S26' });
  var secretBox = h('div');
  m.appendChild(h('div', { class: 'card col section' }, h('h2', null, '與報名系統串接'),
    h('div', { class: 'hint' }, '報名系統是學員資料的正式來源；互動系統只拿學員代碼、姓名、小隊、房間、是否有效，各隊專輔隨輔（姓名、職稱、聯絡方式）與分房，不會寫回報名系統。'),
    h('ol', { class: 'small', style: { margin: 0, paddingLeft: '20px' } },
      h('li', null, '在下面填報名系統的網址（Apps Script /exec）與專案代碼，按儲存。'),
      h('li', null, '按「產生串接金鑰」，複製金鑰。'),
      h('li', null, '到報名系統的學員管理頁按「學員專區」，在「營隊互動系統」區塊貼上：互動系統網址（這個網站）、互動營隊 ID（' + A.camp + '）、串接金鑰，勾選開啟後儲存。'),
      h('li', null, '回到這裡按「立即同步名單」。之後每小時會自動同步。')),
    h('div', { class: 'grid2' }, field('報名系統網址', regUrl), field('報名系統專案代碼', regPrefix)),
    h('div', { class: 'kv' }, h('span', null, '互動營隊 ID'), h('code', null, A.camp), h('span', null, '互動系統網址'), h('code', null, A.frontBase()), h('span', null, '串接金鑰'), h('span', null, I.secretSet ? '已產生（看不到內容；重新產生後要到報名系統更新）' : '尚未產生'), h('span', null, '上次同步'), h('span', null, I.lastSync ? fmt(I.lastSync) : '尚未同步')),
    secretBox,
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn primary', onclick: function (e) { busy(e.target, function () { return A.op('camp.settings', { data: { regUrl: regUrl.value, regPrefix: regPrefix.value } }); }).then(function () { toast('已儲存'); A.reload(); }, function () {}); } }, '儲存'),
      h('button', { class: 'btn', onclick: function (e) {
        confirmBox('產生串接金鑰', I.secretSet ? '重新產生後，舊金鑰立刻失效，報名系統那邊要貼上新的金鑰才能繼續同步與進入。' : '金鑰只會顯示一次，請馬上貼到報名系統。', '產生').then(function (ok) {
          if (!ok) return;
          A.op('camp.settings', { data: { newSecret: true } }).then(function (x) {
            clear(secretBox).appendChild(h('div', { class: 'fb-notice col' }, h('b', null, '串接金鑰（只顯示這一次）'), h('code', { style: { fontSize: '16px', wordBreak: 'break-all' } }, x.secret),
              h('div', null, h('button', { class: 'btn sm', onclick: function () { navigator.clipboard.writeText(x.secret).then(function () { toast('已複製'); }); } }, '複製'))));
            A.reload();
          }, fail);
        });
      } }, I.secretSet ? '重新產生串接金鑰' : '產生串接金鑰'),
      h('button', { class: 'btn', onclick: function (e) {
        busy(e.target, function () { return A.op('pkg.data', { action: 'run', target: { pkg: 'people', op: 'sync' } }); }).then(function (x) { toast('已同步：學員 ' + x.total + ' 位（更新 ' + x.changed + '）、專輔隨輔 ' + (x.staff || 0) + ' 位、房間 ' + (x.rooms || 0) + ' 間'); A.reload().then(function () { A.route(); }); }, function () {});
      } }, '立即同步（學員、小隊、專輔隨輔、分房）'))));

  // 備份
  var bk = h('div', { class: 'card col section' }, h('h2', null, '備份與復原'), h('div', { class: 'empty loading' }, '載入中…'));
  m.appendChild(bk);
  var loadBk = function () {
    api('getBackups', A.camp).then(function (r) {
      clear(bk).appendChild(h('h2', null, '備份與復原'));
      var freq = sel([{ value: 'off', label: '不自動備份' }, { value: 'daily', label: '每天' }, { value: 'weekly', label: '每週' }], r.settings.freq), keep = inp(r.settings.keep, { type: 'number', min: 1, max: 30 });
      var hourly = h('input', { type: 'checkbox', onchange: function () {
        var on = hourly.checked; hourly.disabled = true;
        A.op('backup.hourly', { data: { on: on } }).then(function () { toast(on ? '已打開營期每小時備份' : '已關掉營期每小時備份'); }, function (e) { hourly.checked = !on; fail(e); }).then(function () { hourly.disabled = false; });
      } });
      hourly.checked = r.settings.hourly !== false;
      bk.appendChild(h('div', { class: 'row wrap', style: { alignItems: 'flex-end' } }, h('div', { style: { width: '160px' } }, field('自動整庫備份', freq)), h('div', { style: { width: '120px' } }, field('保留份數', keep)),
        h('button', { class: 'btn', onclick: function (e) { busy(e.target, function () { return A.op('camp.settings', { data: { backup: { freq: freq.value, keep: Number(keep.value) } } }); }).then(function () { toast('已儲存'); }, function () {}); } }, '儲存備份設定'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn', title: '整份營隊資料庫存成 Excel 檔，下載到這台電腦', onclick: function (e) { busy(e.target, exportXlsx).then(null, function () {}); } }, iconText('download', '下載整份資料（Excel）')),
        h('button', { class: 'btn primary', onclick: function (e) { busy(e.target, function () { return A.op('backup.create', { data: { note: '手動備份' } }); }).then(function () { toast('已建立備份'); loadBk(); }, function () {}); } }, '立即備份')));
      bk.appendChild(h('label', { class: 'row', style: { gap: '6px', alignItems: 'center' } }, hourly, h('span', null, '營期中每小時再多備份一份（資料有變動才備份，保留最近 24 份、3 天後自動刪除；驗收日程也算營期）')));
      bk.appendChild(h('div', { class: 'hint' }, '復原不會覆蓋現有檔案：系統會先替目前的資料再備份一次，再把選的備份複製成新的營隊資料庫並改用它，原本的檔案保留在雲端硬碟。'));
      bk.appendChild(h('div', { class: 'hint' }, '「下載整份資料」會把營隊資料庫（名單、分數、流程、所有 Package 資料、操作紀錄）存成 Excel 到這台電腦，含學員個資，請妥善保管。營隊開始前、每天晚上各下載一份，現場網路或 Google 出問題時還查得到資料。'));
      if (!r.list.length) { bk.appendChild(h('div', { class: 'empty' }, '還沒有備份')); return; }
      bk.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['時間', '種類', '說明', '到期', ''].map(function (x) { return h('th', null, x); }))),
        h('tbody', null, r.list.map(function (b) {
          return h('tr', null, h('td', null, fmt(b.at)), h('td', null, { full: '手動', auto: '定時', hourly: '營期每小時', migration: '遷移前（' + b.pkg + '）' }[b.kind] || b.kind), h('td', { class: 'small' }, b.note), h('td', { class: 'small' }, b.expires ? fmt(b.expires) : '依保留份數'),
            h('td', null, h('div', { class: 'row', style: { gap: '4px' } }, h('button', { class: 'btn sm', onclick: function () { restore(b); } }, '復原'), h('button', { class: 'btn sm ghost', onclick: function () {
              confirmBox('刪除備份', '刪除 ' + fmt(b.at) + ' 的' + (b.kind === 'migration' ? '「' + b.pkg + '」遷移前' : '') + '備份？刪除後無法再用它復原。', '刪除', true).then(function (ok) {
                if (ok) A.op('backup.delete', { target: { backup: b.id }, data: { confirm: b.id } }).then(function () { toast('已刪除'); loadBk(); }, fail);
              });
            } }, '刪除'))));
        })))));
    }, fail);
  };
  /** 一鍵匯出：後端把營隊資料庫轉成 xlsx（base64），在這裡存成檔案 */
  var exportXlsx = function () {
    return api('getBackups', A.camp, { export: true }).then(function (x) {
      var bin = atob(x.b64), u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      saveBlob(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), x.name);
      toast('已下載 ' + x.name + '（' + Math.max(1, Math.round(x.size / 1024)) + ' KB）');
    });
  };
  var restore = function (b) {
    var nm = inp('', { placeholder: I.name });
    modal({ title: '復原到 ' + fmt(b.at), body: h('div', { class: 'col' }, h('div', { class: 'fb-notice' }, '復原後，這個時間之後的修改都不會出現在營隊資料庫裡（原本的檔案仍保留）。所有人的編輯鎖會被釋放。'), field('請輸入營隊名稱「' + I.name + '」確認', nm)),
      actions: [{ text: '取消' }, { text: '復原', cls: 'danger', onClick: function () {
        return op('backup.restore', { target: { camp: A.camp, backup: b.id }, data: { confirmName: nm.value } }).then(function () { toast('已復原'); loadBk(); });
      } }] });
  };
  loadBk();

  // 登入失敗紀錄：有沒有人在猜通行碼（最近 7 天、最多 60 筆）
  var lfBox = h('div', { class: 'col', style: { gap: '6px' } }, h('div', { class: 'muted small' }, '載入中…'));
  m.appendChild(h('div', { class: 'card col section' }, h('h2', null, '登入失敗紀錄'), h('div', { class: 'hint' }, '最近 7 天的登入失敗。同一個名字短時間錯很多次，可能有人在猜通行碼，可以考慮換一組通行碼。'), lfBox));
  var WHY = { pass: '通行碼錯誤', notfound: '名單裡找不到（姓名或股別不對）', blocked: '錯太多次被暫時擋下' };
  var lfList = function (title, rows, staff) {
    return h('div', { class: 'col', style: { gap: '4px' } }, h('b', null, title + '（' + rows.length + '）'), rows.length ? h('div', { class: 'sched lf-list' }, rows.map(function (x) {
      return h('div', { class: 'it' }, h('span', { class: 'tm' }, fmt(new Date(x.t).toISOString())), h('div', { class: 'grow' }, h('b', null, x.who || '（空白）'), x.dept ? h('span', { class: 'muted' }, '　' + x.dept) : null, h('div', { class: 'small muted' }, staff && x.why === 'pass' ? '密碼錯誤' : WHY[x.why] || x.why)));
    })) : h('div', { class: 'muted small' }, '沒有紀錄'));
  };
  api('getLoginFails', A.camp).then(function (r) {
    clear(lfBox).appendChild(lfList('工作人員登入', r.worker || []));
    if (r.staff) lfBox.appendChild(lfList('編輯者登入（全系統，只有系統終端看得到）', r.staff, true));
  }, function (e) { clear(lfBox).appendChild(h('div', { class: 'muted small' }, e.message)); });

  var ended = I.status === 'ended';
  m.appendChild(h('div', { class: 'card col section' }, h('h2', null, '營隊狀態'), h('div', { class: 'hint' }, ended ? '營隊已結束（回憶模式）。重新開啟後可以再修改資料。' : '營隊結束後進入回憶模式：前台保留內容、資料不能再改，未使用的邀請碼全部失效。'),
    h('div', null, h('button', { class: 'btn ' + (ended ? 'primary' : 'danger'), onclick: function () {
      confirmBox(ended ? '重新開啟營隊' : '結束營隊', ended ? '重新開啟後資料可以再修改。' : '確定要結束「' + I.name + '」嗎？', ended ? '重新開啟' : '結束營隊', !ended).then(function (ok) {
        if (ok) A.op('camp.status', { data: { status: ended ? 'active' : 'ended' } }).then(function () { A.reload().then(A.route); }, fail);
      });
    } }, ended ? '重新開啟營隊' : '結束營隊'))));
};

/* ---------------- Package 管理 ---------------- */
A.views.packages = function (m) {
  A.title(m, 'Package 管理', '調整每個 Package 的設定；有新版時先測試再採用，舊版會保留。');
  var box = h('div');
  m.appendChild(box);
  var load = function () { A.reload().then(function () { render(A.pkgs); A.navBuild(); }, fail); };
  var STATUS = { active: '使用中', standby: '待更新', old: '舊版（保留）', failed: '初始化失敗' };
  // 每張卡可以收合（點標題列）：預設使用中的打開、其他收起；這台裝置記得你的選擇
  var FK = 'ia_pkfold_' + A.camp, FOLD = {}, CARDS = [];
  try { FOLD = JSON.parse(localStorage.getItem(FK) || '{}') || {}; } catch (e) {}
  function foldable(card, hd, id, dflt) {
    card.classList.add('pk-fold'); hd.classList.add('pk-fold-hd');
    var arrow = h('span', { class: 'pk-fold-ar', 'aria-hidden': 'true' });
    hd.insertBefore(arrow, hd.firstChild);
    var set = function (f, keep) { card.classList.toggle('folded', f); arrow.textContent = f ? '▸' : '▾'; hd.setAttribute('aria-expanded', f ? 'false' : 'true'); if (!keep) { FOLD[id] = f ? 1 : 0; try { localStorage.setItem(FK, JSON.stringify(FOLD)); } catch (e) {} } };
    hd.setAttribute('role', 'button'); hd.setAttribute('tabindex', '0'); hd.title = '點一下收合／展開';
    hd.addEventListener('click', function (ev) { if (ev.target.closest('button,a,input,select')) return; set(!card.classList.contains('folded')); });
    hd.addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === hd) { ev.preventDefault(); set(!card.classList.contains('folded')); } });
    set(FOLD[id] !== undefined ? !!FOLD[id] : !!dflt, true);
    CARDS.push(set);
  }
  function render(P) {
    clear(box); CARDS = [];
    box.appendChild(h('div', { class: 'row wrap', style: { gap: '6px', justifyContent: 'flex-end', marginBottom: '8px' } },
      h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CARDS.forEach(function (f) { f(true); }); } }, '全部收合'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CARDS.forEach(function (f) { f(false); }); } }, '全部展開')));
    var installed = {};
    P.installed.forEach(function (s) { installed[s.pkg] = s; });
    P.repo.forEach(function (r) {
      var s = installed[r.id];
      var cur = s && s.instances.filter(function (i) { return i.inst === s.active; })[0];
      var latest = r.versions[r.versions.length - 1];
      var card = h('div', { class: 'card col section' }), hd;
      card.appendChild(hd = h('div', { class: 'row wrap' }, h('h2', { class: 'grow' }, r.name, h('span', { class: 'tag', style: { marginLeft: '6px' } }, r.category === 'activity' ? '活動 Package' : '資訊模組'),
        cur ? h('span', { class: 'tag ok', style: { marginLeft: '6px' } }, 'v' + cur.version) : h('span', { class: 'tag', style: { marginLeft: '6px' } }, '未安裝'),
        s && s.maintenance ? h('span', { class: 'tag warn', style: { marginLeft: '6px' } }, iconText('wrench', '維護中')) : null),
        cur && cur.version !== latest.version && s.canEdit ? h('button', { class: 'btn primary sm', onclick: function () { prepare(r, s, latest.version); } }, '更新到 v' + latest.version) : null,
        !s || !s.active ? h('button', { class: 'btn primary sm', disabled: !P.canInstall, onclick: function () { install(r); } }, '安裝') : null));
      card.appendChild(h('div', { class: 'muted small' }, r.description));
      if (s && s.reason && s.maintenance) card.appendChild(h('div', { class: 'fb-notice small' }, '維護原因：' + s.reason));
      if (s) {
        var acts = h('div', { class: 'row wrap' });
        if (s.active && s.canEdit) {
          acts.appendChild(h('a', { class: 'btn sm', href: '#data/' + r.id }, '資料'));
          acts.appendChild(h('a', { class: 'btn sm', href: '#data/' + r.id + '/config' }, '設定'));
          if (!s.maintenance) acts.appendChild(h('button', { class: 'btn sm', onclick: function () {
            askText('設為模組維護', '原因', '', { hint: s.maintenanceMode === 'safe' ? '維護中仍可查看聯絡資訊、送出切結書（安全模式）' : '維護中前台這個功能會變成唯讀' }).then(function (reason) {
              if (reason !== null) A.op('pkg.maintenance.enter', { target: { pkg: r.id }, data: { reason: reason } }).then(load, fail);
            });
          } }, '設為維護'));
          else acts.appendChild(h('button', { class: 'btn sm', onclick: function () { release(r, s); } }, '解除維護'));
        }
        card.appendChild(acts);
        var others = s.instances.filter(function (i) { return i.inst !== s.active; });
        if (others.length) card.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('tbody', null, others.map(function (i) {
          var t = i.test;
          return h('tr', null, h('td', null, 'v' + i.version), h('td', null, STATUS[i.status] || i.status), h('td', { class: 'small' }, t ? (t.ok ? '✓ 測試通過 ' + fmt(t.at) : '✗ 測試未通過 ' + fmt(t.at)) : (i.status === 'standby' ? '尚未測試' : '')),
            h('td', null, h('div', { class: 'row', style: { gap: '4px' } },
              i.status === 'standby' ? h('button', { class: 'btn sm', onclick: function () { test(r, i); } }, '測試') : null,
              i.status === 'standby' && t && t.ok && P.isAdmin ? h('button', { class: 'btn sm primary', onclick: function () { apply(r, i); } }, '正式採用') : null,
              P.isAdmin ? h('button', { class: 'btn sm ghost', onclick: function () {
                confirmBox('刪除副本', '刪除 v' + i.version + ' 的程式副本？營隊資料與歷史不會刪除。', '刪除', true).then(function (ok) { if (ok) A.op('pkg.copy.delete', { target: { inst: i.inst } }).then(load, fail); });
              } }, '刪除副本') : null)));
        })))));
        if (s.migrations.length) card.appendChild(h('details', null, h('summary', { class: 'small', style: { cursor: 'pointer' } }, '資料遷移紀錄（' + s.migrations.length + '）'), s.migrations.map(function (g) {
          return h('div', { class: 'small row', style: { padding: '4px 0' } }, h('span', { class: 'grow' }, fmt(g.started) + '　v' + g.from + ' → v' + g.to + '　' + g.done + '／' + g.total + '　' + ({ success: '✓ 完成', failed: '✗ 失敗', pending: '中斷（可續跑）', running: '進行中' }[g.status] || g.status) + (g.error ? '　' + g.error : '')),
            g.status === 'pending' && P.isAdmin ? h('button', { class: 'btn sm primary', onclick: function (e) { busy(e.target, function () { return A.op('pkg.migration.resume', { target: { migration: g.id } }); }).then(function (x) { toast(x.applied ? '遷移完成，已採用新版' : '仍未完成：' + x.error); load(); }, function () {}); } }, '接續遷移') : null);
        })));
      }
      foldable(card, hd, 'p:' + r.id, !(s && s.active));
      box.appendChild(card);
    });
    gamePacks();
  }
  /** 遊戲資源包（frontend/games/ 裡的資料夾）：放在 GitHub Pages、不用安裝；在「營期流程與活動 → 遊戲資源包」連到活動 */
  function gamePacks() {
    var sec = h('div', { class: 'col', style: { gap: '12px', marginTop: '28px' } }, h('h2', null, '遊戲資源包'),
      h('div', { class: 'muted small' }, '遊戲在學員、工作人員的手機上執行（放在前端 games/ 資料夾，不用安裝），只有需要時才送資料回來。要給學員玩：到「營期流程與活動 → 遊戲資源包」把遊戲連到活動，活動公開後活動卡片就會出現「開始遊戲」。'));
    var list = h('div', { class: 'col', style: { gap: '12px' } }, h('div', { class: 'muted' }, '讀取中…'));
    sec.appendChild(list); box.appendChild(sec);
    var uses = {};
    var actsP = api('getPkgAdmin', A.camp, 'schedule', 'games').then(function (r) {
      ((r.data || {}).activities || []).forEach(function (a) { var g = a.data.game; if (g && g.pack) (uses[g.pack] = uses[g.pack] || []).push(a.data.name + (g.test && g.test.on ? '（測試中）' : '')); });
    }, function () {});
    var idxP = fetch('games/index.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { packs: [] }; }, function () { return { packs: [] }; });
    Promise.all([idxP, actsP]).then(function (res) {
      var packs = (res[0] && res[0].packs) || [];
      clear(list);
      if (!packs.length) { list.appendChild(h('div', { class: 'card empty' }, '還沒有遊戲資源包（games/index.json 沒有列出任何資源包）')); return; }
      packs.forEach(function (p) {
        var u = uses[p.id] || [];
        var ghd = h('div', { class: 'row wrap' }, h('h2', { class: 'grow' }, p.name, h('span', { class: 'tag', style: { marginLeft: '6px' } }, '遊戲資源包'), p.version ? h('span', { class: 'tag ok', style: { marginLeft: '6px' } }, 'v' + p.version) : null,
            p.test ? h('span', { class: 'tag warn', style: { marginLeft: '6px' } }, '測試用') : null, u.length ? h('span', { class: 'tag ok', style: { marginLeft: '6px' } }, iconText('play', u.length + ' 個活動')) : null));
        var gcard = h('div', { class: 'card col section' }, ghd,
          h('div', { class: 'muted small' }, p.summary || ''),
          h('div', { class: 'small' }, u.length ? '連到的活動：' + u.join('、') : h('span', { class: 'muted' }, '還沒有活動連到這個遊戲')),
          h('div', { class: 'row wrap' },
            h('button', { class: 'btn sm', onclick: function () { readme(p); } }, '說明（README）'),
            h('a', { class: 'btn sm', href: '#data/schedule/games' }, '連到活動')));
        foldable(gcard, ghd, 'g:' + p.id, !u.length);
        list.appendChild(gcard);
      });
    });
  }
  function readme(p) {
    fetch('games/' + p.id + '/README.md', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('這個資源包沒有 README.md'); return r.text(); }).then(function (t) {
      modal({ title: p.name + '：說明', wide: true, body: h('div', { class: 'gp-readme' }, t), actions: [{ text: '關閉' }] });
    }, fail);
  }
  function install(r) {
    var v = sel(r.versions.slice().reverse().map(function (x) { return { value: x.version, label: 'v' + x.version + (x.changelog ? '　' + x.changelog.slice(0, 30) : '') }; }), r.versions[r.versions.length - 1].version);
    modal({ title: '安裝「' + r.name + '」', body: h('div', { class: 'col' }, field('版本', v)), actions: [{ text: '取消' }, { text: '安裝', cls: 'primary', onClick: function () { return A.op('pkg.install', { data: { pkg: r.id, version: v.value } }).then(function () { toast('已安裝'); load(); }); } }] });
  }
  function prepare(r, s, to) {
    A.op('pkg.update.prepare', { data: { pkg: r.id, version: to } }).then(function (x) {
      var CH = { added: '新增', 'default': '預設值改變', removed: '移除' };
      modal({ title: '準備更新 v' + x.from + ' → v' + x.to, wide: true, body: h('div', { class: 'col' },
        h('div', null, h('b', null, '更新內容：'), x.changelog || '（沒有說明）'),
        h('div', null, h('b', null, '資料結構：'), x.compat.schemaFrom === x.compat.schemaTo ? '不變' : x.compat.schemaFrom + ' → ' + x.compat.schemaTo + '（遷移步驟：' + x.compat.steps.join('、') + '）'),
        x.migration ? h('div', null, h('b', null, '遷移方式：'), x.migration.strategy === 'resume' ? '中斷時保留進度、修復後接續' : '失敗時整批取消', x.migration.backup ? '；遷移前會先備份（保留 ' + (x.migration.backupDays || 14) + ' 天）' : '') : null,
        x.diff.length ? h('div', null, h('b', null, '設定差異'), h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('tbody', null, x.diff.map(function (d) { return h('tr', null, h('td', null, d.label), h('td', null, CH[d.change]), h('td', { class: 'small' }, d.change === 'removed' ? '目前值：' + JSON.stringify(d.current) : '新預設：' + JSON.stringify(d.newDefault))); }))))) : h('div', { class: 'muted' }, '設定欄位沒有差異（你的設定會沿用）'),
        h('div', { class: 'hint' }, '新版副本已建立（待更新）。下一步先在測試環境用合成資料測試，不會碰到正式資料。')),
        actions: [{ text: '稍後' }, { text: '開始測試', cls: 'primary', onClick: function () { load(); test(r, { inst: x.inst, version: x.to }); } }] });
      load();
    }, fail);
  }
  function test(r, i) {
    var m2 = modal({ title: '測試 v' + i.version, sticky: true, body: h('div', { class: 'empty' }, '正在建立測試環境並執行…（約需數十秒）') });
    A.op('pkg.update.test', { target: { inst: i.inst } }).then(function (t) {
      m2.close();
      modal({ title: t.ok ? '✓ 測試通過' : '✗ 測試未通過', body: h('div', { class: 'col' }, h('ul', { style: { margin: 0, paddingLeft: '20px' } }, t.log.map(function (l) { return h('li', null, l); })),
        t.checks.length ? h('details', null, h('summary', null, '測試資料的檢查結果（' + t.checks.length + '）'), t.checks.map(function (c) { return h('div', { class: 'small' }, (c.type === 'warning' ? '警示：' : '提醒：') + c.text); })) : null,
        t.ok ? h('div', { class: 'hint' }, A.pkgs.isAdmin ? '可以正式採用了。' : '請專案管理員到「Package 管理」正式採用。') : null),
        actions: t.ok && A.pkgs.isAdmin ? [{ text: '稍後' }, { text: '正式採用', cls: 'primary', onClick: function () { apply(r, i); } }] : [{ text: '關閉' }] });
      load();
    }, function (e) { m2.close(); fail(e); });
  }
  function apply(r, i) {
    confirmBox('正式採用 v' + i.version, h('div', { class: 'col' }, h('div', null, '依新版的遷移規則轉換「' + r.name + '」的資料，完成後切換到新版；舊版副本保留。'), h('div', { class: 'hint' }, '已發布的學員端／工作人員端不會自動改變，需要時請重新發布。')), '正式採用').then(function (ok) {
      if (!ok) return;
      A.op('pkg.update.apply', { target: { inst: i.inst }, data: { confirm: true } }).then(function (x) {
        if (x.applied) toast('已更新到 v' + x.version + (x.maintenance ? '（健康檢查有問題，已設為維護）' : ''));
        else if (x.rolledBack) toast('遷移失敗，已全部回復：' + x.error, true);
        else if (x.pending) toast('遷移中斷（' + x.done + '／' + x.total + '），已設為維護，修復後可接續', true);
        load();
      }, fail);
    });
  }
  function release(r, s) {
    A.op('pkg.maintenance.release', { target: { pkg: r.id }, data: {} }).then(function (x) {
      if (x.released) { toast('已解除維護'); load(); return; }
      var list = (x.problems || []).map(function (p) { return h('li', null, (p.unsafe ? '✗ ' : '提醒：') + p.text); });
      if (!x.needConfirm) { modal({ title: '還不能解除維護', body: h('ul', null, list) }); return; }
      confirmBox('解除維護', h('div', { class: 'col' }, h('div', null, '系統檢查沒有發現阻擋的問題。請確認資料正常後再解除。'), list.length ? h('ul', null, list) : null), '確認解除').then(function (ok) {
        if (ok) A.op('pkg.maintenance.release', { target: { pkg: r.id }, data: { confirm: true } }).then(function () { toast('已解除維護'); load(); }, fail);
      });
    }, fail);
  }
  render(A.pkgs);
};
