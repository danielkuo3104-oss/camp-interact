/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 正式資源包「賭場」（casino）：紙鈔賭場的數位後台。錢都是實體紙鈔，系統負責記帳、開獎、算派彩、算股價。
 *   學員：🎱 樂透（選號、看開獎、對獎）、🐎 賭馬單（填單 → 到櫃檯付紙鈔、掃碼確認 → 開完名次看派彩）、📈 股市（股價、快訊、小隊持股）
 *   工作人員（關主）：🏦 銀行（發錢、借貸、救濟金、換鈔、攤位備用金、最後清點與排名）、🎱 樂透開獎、🐎 賭馬櫃檯與賽果、📈 股市主控與交易櫃檯、📺 投影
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
  return out;
}
function csHm(ms) { var d = new Date(ms + 8 * 3600000); return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }

/* ---------------- 外殼：分頁 ---------------- */
CS.main = function (el, host) {
  var h = host.h, D = csCfg(host.data), master = host.mode === 'master', view = host.param('view');
  if (master && view === 'show') { CS.show(el, host, D); return; }
  if (master && view === 'print') { CS.horsePrint(el, host, D); return; }
  var all = master
    ? [['bank', '🏦 銀行', CS.bankPanel], ['lotto', '🎱 樂透', CS.lottoPanel], ['horse', '🐎 賭馬', CS.horsePanel], ['stock', '📈 股市', CS.stockPanel], ['show', '📺 投影', CS.showLinks]]
    : [['lotto', '🎱 樂透', CS.lottoPlayer], ['horse', '🐎 賭馬單', CS.horsePlayer], ['stock', '📈 股市', CS.stockPlayer]];
  var tabs = all.filter(function (t) { return t[0] === 'show' || D.parts.indexOf(t[0]) >= 0; });
  var who = master ? '工作人員' + (host.me.name ? '・' + host.me.name : '') : (host.me.name || '') + (host.me.squad ? '・' + csSq(host.me.squad) : '');
  var bar = h('div', { class: 'cs-tabs', role: 'tablist' }), body = h('div', { class: 'cs-body' }), stop = null;
  el.appendChild(h('div', { class: 'cs-head' }, h('div', { class: 'cs-title' }, '🎰 ' + D.title), h('div', { class: 'cs-who small' }, who + (host.trial ? '（試玩）' : ''))));
  el.appendChild(bar); el.appendChild(body);
  var pick = function (key) {
    var t = tabs.filter(function (x) { return x[0] === key; })[0] || tabs[0];
    if (stop) { try { stop(); } catch (e) {} stop = null; }
    clear(body);
    [].forEach.call(bar.children, function (b) { b.classList.toggle('on', b.getAttribute('data-k') === t[0]); b.setAttribute('aria-selected', b.getAttribute('data-k') === t[0] ? 'true' : 'false'); });
    host.save('tab', t[0]);
    document.body.classList.toggle('cs-desk', t[0] === 'bank');   // 銀行用電腦操作：畫面放寬
    var r = t[2](body, host, D);
    stop = typeof r === 'function' ? r : null;
  };
  tabs.forEach(function (t) { bar.appendChild(h('button', { type: 'button', class: 'cs-tab', role: 'tab', 'data-k': t[0], onclick: function () { pick(t[0]); } }, t[1])); });
  pick(host.param('tab') || host.load('tab', tabs[0][0]));
};

/* ---------------- 投影 ---------------- */
CS.SHOWS = [['stock', '📈 股市看板', '五支股票的即時股價、快訊、傳聞、下次開盤倒數'], ['lotto', '🎱 樂透開獎', '搖獎機、一顆一顆開球、中獎名單'], ['horse', '🐎 賭馬彩池與賽果', '各場次投注、彩池、名次與派彩'], ['rank', '🏆 小隊總資產排名', '銀行最後清點後的排名（可以先藏起來）']];
CS.showLinks = function (box, host, D) {
  var h = host.h, c = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '📺 投影畫面'), h('div', { class: 'small muted' }, '用工作人員登入的電腦打開，按「全螢幕」。每個畫面自己更新，不用操作。'));
  CS.SHOWS.forEach(function (s) {
    if (s[0] !== 'rank' && D.parts.indexOf(s[0]) < 0) return;
    if (s[0] === 'rank' && D.parts.indexOf('bank') < 0) return;
    var url = host.link({ view: 'show', p: s[0] });
    c.appendChild(h('div', { class: 'cs-row' }, h('div', { class: 'grow' }, h('b', null, s[1]), h('div', { class: 'small muted' }, s[2])),
      h('a', { class: 'btn sm primary', href: url, target: '_blank', rel: 'noopener' }, '打開'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.copy(host, url); } }, '複製連結')));
  });
  if (D.parts.indexOf('horse') >= 0) c.appendChild(h('div', { class: 'cs-row' }, h('div', { class: 'grow' }, h('b', null, '🖨 空白賭馬單（四種）'), h('div', { class: 'small muted' }, '照現在的馬匹名單印紙本投注單，沒手機的人用；櫃檯用「代填」輸入。')),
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
  el.appendChild(h('div', { class: 'cs-s-title' }, '🎰 ' + D.title + '・投影'));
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
