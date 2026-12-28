/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 正式資源包「賭場」（casino）：紙鈔賭場的數位後台。錢都是實體紙鈔，系統負責記帳、開獎、算派彩、算股價。
 *   學員：🎱 樂透（選號、看開獎、對獎）、🐎 賭馬單（填單 → 到櫃檯付紙鈔、掃碼確認 → 開完名次看派彩）、📈 股市（公司發行價與介紹）
 *   工作人員（關主）：🏦 銀行（發錢、借貸、救濟金、換鈔、攤位備用金、最後清點與排名）、🎱 樂透開獎、🐎 賭馬櫃檯與賽果、📈 股市主控與配股櫃檯、📺 投影
 *   投影：view=show&p=stock｜lotto｜horse｜rank
 *
 * 檔案：game.js（外殼、共用工具）＋ bank.js、lotto.js、horse.js、stock.js（manifest 的 files，下載到手機，斷網也打得開）。
 * 計算都寫成全域純函式（csLotto*、csHorse*、csStock*、csBank*），test/ 直接載入來驗算。
 */
var CS = window.CS || (window.CS = { loaded: {} });
CampGame.register({
  mount: function (el, host) {
    el.classList.add('cs-root');
    el.appendChild(host.h('div', { class: 'cs-loading' }, '載入中…'));
    CS.load(host).then(function () { clear(el); CS.main(el, host); }, function (e) {
      clear(el); el.appendChild(host.h('div', { class: 'card cs-card' }, '載入失敗（' + e.message + '），請重新整理'));
    });
  }
});
CS.FILES = ['bank.js', 'lotto.js', 'horse.js', 'stock.js'];
CS.load = function (host) {
  return CS.FILES.reduce(function (p, f) {
    return p.then(function () {
      if (CS.loaded[f]) return null;
      return new Promise(function (ok, bad) {
        var s = document.createElement('script');
        s.src = host.asset(f);
        s.onload = function () { CS.loaded[f] = 1; ok(); };
        s.onerror = function () { bad(new Error('載入 ' + f + ' 失敗')); };
        document.head.appendChild(s);
      });
    });
  }, Promise.resolve());
};

/* ---------------- 共用小工具（純函式） ---------------- */
function csInt(v, d, lo, hi) { v = Math.round(Number(v)); if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }
function csNum(v, d) { v = Number(v); return isFinite(v) ? v : d; }
/** 金額：$12,300（負數 -$500） */
function csMoney(n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + '$' + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function csLines(t) { return String(t || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(String); }
function csSq(n) { return '第 ' + n + ' 小隊'; }
function csCfg(data) {
  data = data || {};
  var parts = String(data.parts || 'bank,lotto,horse,stock').split(/[,，、\s]+/).filter(function (x) { return ['bank', 'lotto', 'horse', 'stock'].indexOf(x) >= 0; });
  return { title: String(data.title || '醫工賭場'), squads: csInt(data.squads, 8, 1, 30), parts: parts.length ? parts : ['bank', 'lotto', 'horse', 'stock'] };
}
function csSquadList(D) { var o = []; for (var i = 1; i <= D.squads; i++) o.push(i); return o; }
/** 收件裡的工作人員資料（代號 w／u 開頭）：學員就算往同一個頻道送也不算 */
function csStaffItems(items) { return (items || []).filter(function (x) { return /^[wu]/.test(String(x.c || '')); }); }
/** 作廢：{ k:'void', ref } 讓那一筆不算；回傳還有效的資料 */
function csLive(items) {
  var gone = {};
  items.forEach(function (x) { if (x.d && x.d.k === 'void' && x.d.ref) gone[x.d.ref] = x; });
  return items.filter(function (x) { return x.d && x.d.k !== 'void' && !gone[x.d.id]; });
}
function csId(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
/** 好讀好打的代碼（沒有 0/O、1/I） */
function csCode(n) {
  var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', r = new Uint32Array(n || 6);
  (window.crypto || window.msCrypto).getRandomValues(r);
  for (var i = 0; i < r.length; i++) out += A.charAt(r[i] % 32);
  return csMix(out, r[0]);
}
/** 代碼一定英數混合：全是字母換一格成數字、全是數字換一格成字母（seed 決定位置，同一個代碼結果一樣） */
function csMix(s, seed) {
  s = String(s || ''); if (!s) return s;
  var n = Math.abs(Number(seed) || 0), sum = 0;
  for (var i = 0; i < s.length; i++) sum += s.charCodeAt(i);
  n = n || sum;
  if (!/[A-Z]/.test(s)) { var p = n % s.length; s = s.slice(0, p) + 'ABCDEFGHJKMNPQRSTUVWXYZ'.charAt((n >>> 3) % 23) + s.slice(p + 1); }
  if (!/[0-9]/.test(s)) { var q = (n >>> 5) % s.length; s = s.slice(0, q) + '23456789'.charAt((n >>> 7) % 8) + s.slice(q + 1); }
  return s;
}
function csHm(ms) { var d = new Date(ms + 8 * 3600000); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }

/* ---------------- 外殼：分頁 ---------------- */
/** 線條圖示＋文字（工作人員端的標題、按鈕用） */
CS.it = function (host, name, text) { return host.h('span', { class: 'cs-it' }, host.icon(name, 16), text); };
CS.main = function (el, host) {
  var h = host.h, D = csCfg(host.data), master = host.mode === 'master', view = host.param('view');
  if (master && view === 'show') { CS.show(el, host, D); return; }
  if (master && view === 'print') { CS.horsePrint(el, host, D); return; }
  var all = master
    ? [['bank', CS.it(host, 'bank', '銀行'), CS.bankPanel], ['lotto', CS.it(host, 'ticket', '樂透'), CS.lottoPanel], ['mylotto', CS.it(host, 'pencil', '我的樂透'), CS.lottoPlayer], ['horse', CS.it(host, 'horse', '賭馬'), CS.horsePanel], ['stock', CS.it(host, 'chart', '股市'), CS.stockPanel], ['show', CS.it(host, 'screen', '投影'), CS.showLinks]]
    : [['lotto', '樂透', CS.lottoPlayer], ['horse', '賭馬單', CS.horsePlayer], ['stock', '股市', CS.stockPlayer]];
  // 我的樂透：有編進小隊的工作人員（隊輔、專輔…）自己也能買樂透（host.me.squads 由後端 gameMe 給，帶的小隊）
  var crewSq = master && host.me.wid && Array.isArray(host.me.squads) && host.me.squads.length ? String(host.me.squads[0]) : '';
  var tabs = all.filter(function (t) { return t[0] === 'show' || (t[0] === 'mylotto' ? !!crewSq && D.parts.indexOf('lotto') >= 0 : D.parts.indexOf(t[0]) >= 0); });
  var who = master ? '工作人員' + (host.me.name ? '・' + host.me.name : '') : (host.me.name || '') + (host.me.squad ? '・' + csSq(host.me.squad) : '');
  var bar = h('div', { class: 'cs-tabs', role: 'tablist' }), body = h('div', { class: 'cs-body' }), stop = null;
  el.appendChild(h('div', { class: 'cs-head' }, h('div', { class: 'cs-title' }, D.title), h('div', { class: 'cs-who small' }, who + (host.trial ? '（試玩）' : ''))));
  // 學員的短序號：到銀行、樂透、賭馬、股市櫃檯報這 4 碼，工作人員輸入就知道是誰
  if (!master && host.me.code) el.appendChild(h('div', { class: 'cs-mypid' }, h('span', null, '我的序號'), h('b', null, host.me.code), h('small', null, '到各櫃檯報這 4 碼')));
  el.appendChild(bar); el.appendChild(body);
  var pick = function (key) {
    var t = tabs.filter(function (x) { return x[0] === key; })[0] || tabs[0];
    if (stop) { try { stop(); } catch (e) {} stop = null; }
    clear(body);
    [].forEach.call(bar.children, function (b) { b.classList.toggle('on', b.getAttribute('data-k') === t[0]); b.setAttribute('aria-selected', b.getAttribute('data-k') === t[0] ? 'true' : 'false'); });
    host.save('tab', t[0]);
    document.body.classList.toggle('cs-desk', master);   // 關主端都用電腦操作：寬螢幕時畫面放寬、卡片排成多欄
    body.className = 'cs-body p-' + t[0];
    var r = t[2](body, host, D);
    stop = typeof r === 'function' ? r : null;
  };
  tabs.forEach(function (t) { bar.appendChild(h('button', { type: 'button', class: 'cs-tab', role: 'tab', 'data-k': t[0], onclick: function () { pick(t[0]); } }, t[1])); });
  pick(host.param('tab') || host.load('tab', tabs[0][0]));
};

/* ---------------- 投影 ---------------- */
CS.SHOWS = [['stock', '股市看板', '小隊即時排名、市值走勢折線圖、各公司股價、快訊（加 &replay=1 從頭重播，約 5 分鐘）', 'chart'], ['lotto', '樂透開獎', '搖獎機、一顆一顆開球、中獎名單', 'ticket'], ['horse', '賭馬彩池與賽果', '各場次投注、彩池、名次與派彩', 'horse'], ['rank', '小隊總資產排名', '銀行最後清點後的排名（可以先藏起來）', 'trophy']];
CS.showLinks = function (box, host, D) {
  var h = host.h, c = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, CS.it(host, 'screen', '投影畫面')), h('div', { class: 'small muted' }, '用工作人員登入的電腦打開，按「全螢幕」。每個畫面自己更新，不用操作。'));
  CS.SHOWS.forEach(function (s) {
    if (s[0] !== 'rank' && D.parts.indexOf(s[0]) < 0) return;
    if (s[0] === 'rank' && D.parts.indexOf('bank') < 0) return;
    var url = host.link({ view: 'show', p: s[0] });
    c.appendChild(h('div', { class: 'cs-row' }, h('div', { class: 'grow' }, h('b', null, CS.it(host, s[3], s[1])), h('div', { class: 'small muted' }, s[2])),
      h('a', { class: 'btn sm primary', href: url, target: '_blank', rel: 'noopener' }, '打開'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.copy(host, url); } }, '複製連結')));
  });
  if (D.parts.indexOf('horse') >= 0) c.appendChild(h('div', { class: 'cs-row' }, h('div', { class: 'grow' }, h('b', null, CS.it(host, 'print', '空白賭馬單（四種）')), h('div', { class: 'small muted' }, '照現在的馬匹名單印紙本投注單，沒手機的人用；櫃檯用「代填」輸入。')),
    h('a', { class: 'btn sm', href: host.link({ view: 'print' }), target: '_blank', rel: 'noopener' }, '列印')));
  box.appendChild(c);
};
CS.copy = function (host, text) {
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { host.toast('已複製'); }, function () { host.toast(text); });
};
CS.show = function (el, host, D) {
  var h = host.h, p = host.param('p');
  document.body.classList.add('cs-showing');
  el.classList.add('cs-stage');
  if (p === 'stock') return CS.stockShow(el, host, D);
  if (p === 'lotto') return CS.lottoShow(el, host, D);
  if (p === 'horse') return CS.horseShow(el, host, D);
  if (p === 'rank') return CS.rankShow(el, host, D);
  el.appendChild(h('div', { class: 'cs-s-title' }, D.title + '・投影'));
  var g = h('div', { class: 'cs-s-pick' });
  CS.SHOWS.forEach(function (s) { g.appendChild(h('a', { class: 'cs-s-opt', href: host.link({ view: 'show', p: s[0] }) }, h('b', null, s[1]), h('span', null, s[2]))); });
  el.appendChild(g);
};

/* ---------------- 共用畫面元件 ---------------- */
/** 小隊選擇（一排按鈕） */
CS.squadPicker = function (host, D, cur, onPick, o) {
  var h = host.h, box = h('div', { class: 'cs-sqs' + (o && o.small ? ' sm' : '') });
  csSquadList(D).forEach(function (n) {
    box.appendChild(h('button', { type: 'button', class: 'cs-sq' + (String(n) === String(cur) ? ' on' : ''), onclick: function () { onPick(n); } }, String(n)));
  });
  return box;
};
/** 序號查人：關主輸入學員手機上的 4 碼序號 → 姓名、小隊（名單來自 host.roster，只抓一次） */
CS.roster = function (host) {
  if (!CS._roster) CS._roster = (host.roster ? host.roster() : Promise.resolve([])).then(function (r) { return r || []; }, function () { CS._roster = null; return []; });
  return CS._roster;
};
CS.pidInput = function (host, onPick, o) {
  var h = host.h, inp = h('input', { class: 'input cs-pid', placeholder: '序號', maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': '學員序號' }), lab = h('span', { class: 'cs-pid-l small' }), last = '';
  var go = function () {
    var v = inp.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (inp.value !== v) inp.value = v;
    if (v.length < 4) { lab.textContent = ''; lab.className = 'cs-pid-l small'; last = ''; return; }
    if (v === last) return; last = v;
    CS.roster(host).then(function (R) {
      var m = R.filter(function (x) { return x.code === v; });
      clear(lab);
      if (!m.length) { lab.className = 'cs-pid-l small bad'; lab.textContent = '查不到序號 ' + v; return; }
      lab.className = 'cs-pid-l small ok';
      if (m.length === 1) { lab.textContent = '✔ ' + m[0].name + (m[0].squad ? '・' + csSq(m[0].squad) : ''); onPick(m[0]); return; }
      lab.appendChild(h('span', null, '同序號：')); m.forEach(function (x) { lab.appendChild(h('button', { type: 'button', class: 'btn sm', onclick: function () { clear(lab); lab.textContent = '✔ ' + x.name + '・' + csSq(x.squad); onPick(x); } }, x.name + '（' + csSq(x.squad) + '）')); });
    });
  };
  inp.addEventListener('input', go);
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { last = ''; go(); } });
  CS.roster(host);
  return { el: h('span', { class: 'cs-pidbox' + (o && o.block ? ' block' : '') }, inp, lab), inp: inp, clear: function () { inp.value = ''; last = ''; clear(lab); } };
};
/** 學員序號表（關主後台）：序號、姓名、小隊，可搜尋 */
CS.codeList = function (host, D) {
  var h = host.h, box = h('div', { class: 'card cs-card cs-codes' }), q = h('input', { class: 'input', placeholder: '搜尋序號、姓名或小隊' }), list = h('div', { class: 'cs-codes-list' }), cnt = h('span', { class: 'small muted' }), R = [];
  box.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'list', '學員序號表')), cnt, h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS._roster = null; load(); } }, '↻')));
  box.appendChild(q); box.appendChild(list);
  function draw() {
    clear(list);
    var s = q.value.trim().toUpperCase();
    var rows = R.filter(function (x) { return !s || x.code.indexOf(s) >= 0 || String(x.name).toUpperCase().indexOf(s) >= 0 || (x.squad !== '' && csSq(x.squad).indexOf(s) >= 0); });
    cnt.textContent = R.length ? (s ? rows.length + ' / ' : '') + R.length + ' 人' : '';
    if (!R.length) { list.appendChild(h('div', { class: 'small muted' }, '還沒有名單（人員名單裡的學員才有序號）。')); return; }
    rows.forEach(function (x) { list.appendChild(h('div', { class: 'cs-code-row' }, h('b', { class: 'cs-code' }, x.code), h('span', { class: 'grow' }, x.name), h('span', { class: 'small muted' }, x.squad !== '' ? csSq(x.squad) : '未分隊'))); });
  }
  function load() { CS.roster(host).then(function (r) { R = r.slice().sort(function (a, b) { return (Number(a.squad) || 999) - (Number(b.squad) || 999) || String(a.name).localeCompare(String(b.name), 'zh-Hant'); }); draw(); }); }
  q.addEventListener('input', draw);
  load();
  return box;
};
/** 掃 QR 或手動輸入代碼 */
CS.scanOrType = function (host, title, prefix) {
  return host.scan(title).then(function (t) {
    if (t === null || t === undefined) return null;
    t = String(t).trim();
    var m = t.match(new RegExp('(?:^|[?&#:])' + prefix + '[:=]([A-Z0-9]{4,12})', 'i'));
    return m ? m[1].toUpperCase() : t.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  });
};
CS.num = function (host, val, o) {
  o = o || {};
  return host.h('input', { class: 'input cs-in', type: 'number', inputmode: 'numeric', min: o.min == null ? '0' : String(o.min), step: o.step || '100', value: val == null ? '' : String(val), placeholder: o.ph || '' });
};
CS.confirm = function (host, title, body, ok, fn) {
  host.modal({ title: title, body: typeof body === 'string' ? host.h('p', null, body) : body, actions: [{ text: '取消' }, { text: ok || '確定', cls: 'primary', onClick: function () { fn(); } }] });
};
