/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 賭場・銀行（工作人員）：紙鈔的金流帳本。
 *   每一筆都送到收件 w-bank（只有工作人員讀得到），每支銀行手機讀同一份，誰記的、幾點記的都留著；記錯用「作廢」（不會真的刪掉）。
 *   { k:'tx', id, to:'s3'｜'t:攤位', kind, amt, rate?, note, by }   amt＞0：銀行把錢給出去；amt＜0：銀行收回
 *   { k:'count', id, to:'s3', bills:{ '1000':n, '500':n, '100':n, 'o100':n }, note, by }   最後清點（同一隊以最後一次為準）
 *   { k:'set', id, void100?:bool, reveal?:bool }   設定：舊版 100 元作廢、排名公布到投影
 *   { k:'void', ref }   作廢某一筆
 */
var CS_BANK_KINDS = {
  issue: { t: '發錢', ic: 'cash', sign: 1, sq: true, hint: '開場發給小隊的本金' },
  loan: { t: '借款', ic: 'users', sign: 1, sq: true, hint: '借出去的本金；要還的錢＝本金 ×（1＋利率）' },
  repay: { t: '還款', ic: 'coin', sign: -1, sq: true, hint: '小隊拿紙鈔來還' },
  relief: { t: '救濟金', ic: 'firstaid', sign: 1, sq: true, hint: '上台表演換來的救濟金' },
  exch: { t: '換鈔', ic: 'swap', sign: 1, sq: true, hint: '偽鈔事件：收舊版 100 元、換給新鈔' },
  fine: { t: '收款／罰款', ic: 'inbox', sign: -1, sq: true, hint: '小隊交給銀行的錢（罰款、買東西…）' },
  horse: { t: '賭馬獎金', ic: 'horse', sign: 1, sq: true, auto: true, credit: true, hint: '賭馬派彩自動存進來（帳上，不發紙鈔），算進淨資產' },
  other: { t: '其他給錢', ic: 'gift', sign: 1, sq: true, hint: '其他銀行給小隊的錢（獎金、隨機發放…）' },
  float: { t: '攤位備用金', ic: 'store', sign: 1, sq: false, hint: '發給攤位找零的錢' },
  back: { t: '攤位繳回', ic: 'box', sign: -1, sq: false, hint: '攤位結束後繳回銀行的錢' }
};
var CS_BILLS = [['1000', 1000, '1000 元'], ['500', 500, '500 元'], ['100', 100, '100 元（新版）'], ['o100', 100, '100 元（舊版）']];
function csBankCfg(data) {
  data = data || {};
  return {
    startCash: csInt(data.startCash, 10000, 0, 10000000), loanRate: csNum(data.loanRate, 20), loanMax: csInt(data.loanMax, 5000, 0, 10000000),
    stations: csLines(data.stations).slice(0, 40), rankScores: String(data.rankScores || '').split(/[,，\s]+/).map(Number).filter(function (x) { return isFinite(x) && x > 0; })
  };
}
/** 舊版 100 元作廢了沒、排名公布了沒（最後一筆設定為準） */
function csBankSet(items) {
  var o = { void100: false, reveal: false };
  items.filter(function (x) { return x.d.k === 'set'; }).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
    if (x.d.void100 !== undefined) o.void100 = !!x.d.void100;
    if (x.d.reveal !== undefined) o.reveal = !!x.d.reveal;
  });
  return o;
}
function csBillsValue(b, void100) {
  b = b || {};
  return CS_BILLS.reduce(function (s, x) { return s + (x[0] === 'o100' && void100 ? 0 : csInt(b[x[0]], 0, 0, 1e6) * x[1]); }, 0);
}
/**
 * 帳本 → 每隊、每個攤位的統計。items：收件（已排除學員、已處理作廢）。stock：{ 小隊: 股票市值 }（選填）
 * 回傳 { sq: { n: {...} }, st: { 名稱: {...} }, tot: {...}, set }
 */
function csBankTally(items, D, B, stock) {
  var set = csBankSet(items), sq = {}, st = {}, tot = { out: 0, in: 0, owe: 0, counted: 0 };
  csSquadList(D).forEach(function (n) { sq[n] = { n: n, issue: 0, relief: 0, other: 0, horse: 0, loan: 0, loanDue: 0, repay: 0, exch: 0, fine: 0, count: null, countAt: 0, list: [] }; });
  B.stations.forEach(function (s) { st[s] = { name: s, float: 0, back: 0, list: [] }; });
  var refs = {};
  items.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
    var d = x.d, to = String(d.to || '');
    // 同一張賭馬單的獎金只算一次（公布名次自動存＋有人同時按「補送銀行」時可能記兩筆）
    if (d.k === 'tx' && d.kind === 'horse' && d.ref) { if (refs[d.ref]) return; refs[d.ref] = 1; }
    if (d.k === 'tx') {
      var amt = Math.round(Number(d.amt) || 0);
      if (!(CS_BANK_KINDS[d.kind] || {}).credit) { if (amt > 0) tot.out += amt; else tot.in -= amt; }
      if (to.charAt(0) === 's' && sq[to.slice(1)]) {
        var r = sq[to.slice(1)];
        r.list.push(x);
        if (d.kind === 'loan') { r.loan += amt; r.loanDue += Math.round(amt * (1 + csNum(d.rate, 0) / 100)); }
        else if (d.kind === 'repay') r.repay += -amt;
        else if (d.kind === 'fine') r.fine += -amt;
        else if (r[d.kind] !== undefined) r[d.kind] += amt;
        else r.other += amt;
      } else if (to.indexOf('t:') === 0) {
        var name = to.slice(2), s = st[name] || (st[name] = { name: name, float: 0, back: 0, list: [] });
        s.list.push(x);
        if (amt > 0) s.float += amt; else s.back += -amt;
      }
    } else if (d.k === 'count' && to.charAt(0) === 's' && sq[to.slice(1)]) {
      var q = sq[to.slice(1)];
      q.count = d.bills || {}; q.countAt = x.t; q.countBy = x.name; q.countId = d.id; q.list.push(x);
    }
  });
  Object.keys(sq).forEach(function (k) {
    var r = sq[k];
    r.owe = Math.max(0, r.loanDue - r.repay);
    r.cash = r.count ? csBillsValue(r.count, set.void100) : null;
    r.stock = stock && stock[k] ? stock[k] : 0;
    r.net = r.cash === null ? null : r.cash + r.stock + r.horse - r.owe;
    tot.owe += r.owe; if (r.count) tot.counted++;
  });
  var ranked = Object.keys(sq).map(function (k) { return sq[k]; }).filter(function (r) { return r.net !== null; }).sort(function (a, b) { return b.net - a.net; });
  ranked.forEach(function (r, i) { r.rank = i > 0 && ranked[i - 1].net === r.net ? ranked[i - 1].rank : i + 1; });
  tot.flow = tot.out - tot.in;
  return { sq: sq, st: st, tot: tot, set: set, ranked: ranked };
}
/** 金額檢查：回傳 [錯誤（擋下來）, 提醒（只顯示）]。紙鈔最小 100 元，不是 100 的倍數多半是打錯；一筆超過 1,000 萬一定是打錯 */
var CS_BANK_MAX = 10000000;
function csAmtCheck(a) {
  if (!(a > 0)) return ['請填金額', ''];
  if (a > CS_BANK_MAX) return ['金額太大（一筆最多 ' + csMoney(CS_BANK_MAX) + '），請檢查是不是多打了 0', ''];
  return ['', (a % 100 ? '注意：不是 100 的倍數（紙鈔最小 100 元）' : '') + (a >= 100000 ? (a % 100 ? '；' : '注意：') + '金額很大（' + csMoney(a) + '），請再確認' : '')];
}
function csTxText(d) {
  if (d.k === 'count') return '清點 ' + csMoney(csBillsValue(d.bills, false));
  if (d.k === 'set') return '設定';
  var K = CS_BANK_KINDS[d.kind] || { t: d.kind, ic: '•' };
  return K.t + ' ' + csMoney(Math.abs(d.amt)) + (d.kind === 'loan' && d.rate ? '（利率 ' + d.rate + '%）' : '') + (d.who ? '・' + (d.kind === 'loan' ? '借款人 ' : d.kind === 'repay' ? '還款人 ' : '') + d.who : '');
}

/* ---------------- 銀行後台 ---------------- */
CS.bankPanel = function (box, host, D) {
  var h = host.h, B = csBankCfg(host.data), ch = host.ch('w-bank'), items = [], pending = [], stock = null, sel = null, last = '';
  var top = h('div', { class: 'card cs-card' }), acts = h('div', { class: 'card cs-card' }), table = h('div', { class: 'card cs-card' }), detail = h('div'), stations = h('div', { class: 'card cs-card' }), log = h('div', { class: 'card cs-card cs-log' });
  // 電腦版：上面總覽＋快速記帳列，下面左邊各小隊表格＋明細、右邊按鈕／攤位／最近紀錄（手機自動變一欄）
  var quick = h('div', { class: 'card cs-card cs-quick' }), mainCol = h('div', { class: 'cs-bank-main' }), sideCol = h('div', { class: 'cs-bank-side' });
  var codes = CS.codeList(host, D);
  [table, detail].forEach(function (x) { mainCol.appendChild(x); }); [acts, stations, codes, log].forEach(function (x) { sideCol.appendChild(x); });
  box.appendChild(h('div', { class: 'cs-bank' }, top, quick, h('div', { class: 'cs-bank-cols' }, mainCol, sideCol)));
  var Q = { kind: 'issue', to: '', all: false };
  var sw = CS.stockWatch ? CS.stockWatch(host) : null;
  // 小隊員名單（借錢、還錢要記是哪位小隊員）：從人員名單拿，拿不到就手打
  var ROSTER = [], WHO_KINDS = { loan: 1, repay: 1 };
  if (host.roster) host.roster().then(function (r) { ROSTER = r || []; last = ''; if (!quick.contains(document.activeElement)) render(true); }, function () {});
  function whoInput(sqFn, ph) {
    var id = 'csw' + Math.random().toString(36).slice(2, 8), dl = h('datalist', { id: id }), inp = h('input', { class: 'input cs-q-who', list: id, placeholder: ph || '小隊員姓名', maxlength: '30', autocomplete: 'off' });
    var fill = function () { clear(dl); var q = String(sqFn() || ''); ROSTER.filter(function (x) { return !q || q === '*' || String(x.squad) === q; }).forEach(function (x) { dl.appendChild(h('option', { value: x.name })); }); };
    inp.addEventListener('focus', fill); fill();
    return { el: h('span', { class: 'cs-whobox' }, inp, dl), inp: inp, fill: fill };
  }
  function all() { return csLive(csStaffItems(items).concat(pending)); }
  function load() { return host.inbox(ch, 0).then(function (r) { items = r.items || []; pending = pending.filter(function (p) { return !items.some(function (x) { return x.d && x.d.id === p.d.id; }); }); render(true); }, function () {}); }
  function add(d) {
    d.id = d.id || csId('b'); d.by = host.me.name || '';
    pending.push({ t: host.now(), c: 'w-me', name: host.me.name || '我', d: d });
    render(true);
    return host.submit(ch, d).then(function () { setTimeout(load, 800); }, function () { host.toast('網路不穩：已存在手機，連上會自動送出'); });
  }
  function T() { stock = sw ? sw.values() : null; return csBankTally(all(), D, B, stock); }
  function render(force) {
    var R = T(), sig = JSON.stringify([items.length, pending.length, sel, stock]);
    if (!force && sig === last) return; last = sig;
    // 總覽
    clear(top);
    top.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'bank', '銀行')), h('button', { class: 'btn sm ghost', type: 'button', onclick: load }, '↻ 重新整理')));
    top.appendChild(h('div', { class: 'cs-kpis' },
      kpi('銀行付出', csMoney(R.tot.out)), kpi('銀行收回', csMoney(R.tot.in)), kpi('場上流通', csMoney(R.tot.flow), 'big'),
      kpi('借款未還', csMoney(R.tot.owe), R.tot.owe ? 'warn' : ''), kpi('已清點', R.tot.counted + ' / ' + D.squads + ' 隊')));
    if (host.pending()) top.appendChild(h('div', { class: 'cs-note warn' }, '有 ' + host.pending() + ' 筆還沒送到伺服器，連上網路會自動補送。'));
    if (!quick.contains(document.activeElement)) quickBar(R);
    // 動作
    clear(acts);
    acts.appendChild(h('div', { class: 'cs-t' }, '記一筆'));
    var g = h('div', { class: 'cs-actgrid' });
    Object.keys(CS_BANK_KINDS).forEach(function (k) {
      if (CS_BANK_KINDS[k].auto || (!CS_BANK_KINDS[k].sq && !B.stations.length)) return;
      var K = CS_BANK_KINDS[k];
      g.appendChild(h('button', { type: 'button', class: 'cs-act k-' + k, onclick: function () { form(k, sel); } }, h('span', { class: 'cs-act-ic' }, host.icon(K.ic, 26)), h('span', null, K.t)));
    });
    g.appendChild(h('button', { type: 'button', class: 'cs-act k-count', onclick: function () { countForm(sel || 1); } }, h('span', { class: 'cs-act-ic' }, host.icon('calc', 26)), h('span', null, '最後清點')));
    acts.appendChild(g);
    acts.appendChild(h('div', { class: 'cs-row wrap' },
      h('label', { class: 'cs-check' }, chk(R.set.void100, function (v) { add({ k: 'set', void100: v }); }), h('span', null, '舊版 100 元已作廢（清點時算 0 元）')),
      h('label', { class: 'cs-check' }, chk(R.set.reveal, function (v) { add({ k: 'set', reveal: v }); }), h('span', null, '排名公布到投影'))));
    // 各小隊
    clear(table);
    table.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '各小隊'), h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { csv(R); } }, '匯出 CSV')));
    var tb = h('table', { class: 'cs-table' });
    var hz = csSquadList(D).some(function (n) { return R.sq[n].horse; });
    tb.appendChild(h('thead', null, h('tr', null, ['小隊', '發錢', '救濟', '借款未還', '清點現金', stock ? '股市損益' : null, hz ? '賭馬獎金' : null, '淨資產', '名次'].filter(Boolean).map(function (x) { return h('th', null, x); }))));
    var tbd = h('tbody');
    csSquadList(D).forEach(function (n) {
      var r = R.sq[n];
      tbd.appendChild(h('tr', { class: 'cs-tr' + (String(sel) === String(n) ? ' on' : ''), onclick: function () { sel = String(sel) === String(n) ? null : n; render(true); } },
        h('td', null, h('b', null, String(n))), h('td', null, csMoney(r.issue)), h('td', null, r.relief ? csMoney(r.relief) : '—'),
        h('td', { class: r.owe ? 'warn' : '' }, r.owe ? csMoney(r.owe) : '—'), h('td', null, r.cash === null ? h('span', { class: 'muted' }, '未清點') : csMoney(r.cash)),
        stock ? h('td', { class: r.stock > 0 ? 'cs-up' : r.stock < 0 ? 'cs-down' : '' }, r.stock ? (r.stock < 0 ? '－' : '+') + csMoney(Math.abs(r.stock)) : '—') : null,
        hz ? h('td', null, r.horse ? csMoney(r.horse) : '—') : null,
        h('td', null, r.net === null ? '—' : h('b', null, csMoney(r.net))), h('td', null, r.rank ? '#' + r.rank : '—')));
    });
    tb.appendChild(tbd);
    table.appendChild(h('div', { class: 'cs-scroll' }, tb));
    table.appendChild(h('div', { class: 'small muted' }, '淨資產＝清點現金' + (stock ? '＋股市損益（配股市值－本金，照目前股價）' : '') + (hz ? '＋賭馬獎金（帳上）' : '') + '－借款未還（含利息）。點一列看那一隊的明細。'));
    if (R.ranked.length && B.rankScores.length) table.appendChild(h('div', { class: 'cs-row' }, h('button', { class: 'btn sm', type: 'button', onclick: function () { sendScores(R); } }, CS.it(host, 'trophy', '名次分送進團隊計分')), h('span', { class: 'small muted' }, '第 1 名 ' + B.rankScores[0] + ' 分…（設定的「名次分」）')));
    // 明細
    clear(detail);
    if (sel) detail.appendChild(squadCard(R.sq[sel], R));
    // 攤位
    clear(stations);
    if (B.stations.length) {
      stations.appendChild(h('div', { class: 'cs-t' }, CS.it(host, 'store', '攤位備用金')));
      var sl = h('div', { class: 'cs-list' });
      Object.keys(R.st).forEach(function (k) {
        var s = R.st[k];
        sl.appendChild(h('div', { class: 'cs-row' }, h('b', { class: 'grow' }, s.name), h('span', { class: 'small' }, '發 ' + csMoney(s.float) + '・繳回 ' + csMoney(s.back)),
          h('span', { class: 'cs-pill' + (s.float - s.back > 0 ? ' warn' : '') }, s.float - s.back > 0 ? '在外 ' + csMoney(s.float - s.back) : '已結清')));
      });
      stations.appendChild(sl);
    } else stations.style.display = 'none';
    // 最近紀錄
    clear(log);
    log.appendChild(h('div', { class: 'cs-t' }, '最近紀錄'));
    var rec = all().filter(function (x) { return x.d.k === 'tx' || x.d.k === 'count'; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 40);
    if (!rec.length) log.appendChild(h('div', { class: 'small muted' }, '還沒有紀錄。開場先按「發錢」。'));
    rec.forEach(function (x) { log.appendChild(txRow(x)); });
  }
  function kpi(label, val, cls) { return h('div', { class: 'cs-kpi ' + (cls || '') }, h('div', { class: 'small' }, label), h('b', null, val)); }
  function chk(on, fn) { var c = h('input', { type: 'checkbox', checked: on }); c.addEventListener('change', function () { fn(c.checked); }); return c; }
  function who(to) { return to.charAt(0) === 's' ? csSq(to.slice(1)) : to.indexOf('t:') === 0 ? to.slice(2) : to; }
  function txRow(x) {
    var d = x.d;
    return h('div', { class: 'cs-tx' + (x.c === 'w-me' ? ' pend' : '') },
      h('div', { class: 'grow' }, h('div', null, h('b', null, who(String(d.to || ''))), '　', csTxText(d)), h('div', { class: 'small muted' }, csHm(x.t) + '・' + (d.by || x.name || '') + (d.note ? '・' + d.note : '') + (x.c === 'w-me' ? '・送出中' : ''))),
      x.c === 'w-me' ? null : h('button', { class: 'btn sm ghost cs-void', type: 'button', onclick: function () { CS.confirm(host, '作廢這一筆？', who(String(d.to)) + '：' + csTxText(d) + '。作廢後不算進統計，但紀錄會留著。', '作廢', function () { add({ k: 'void', ref: d.id }); }); } }, '作廢'));
  }
  function squadCard(r, R) {
    var c = h('div', { class: 'card cs-card cs-sqcard' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, csSq(r.n) + ' 明細'), h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { sel = null; render(true); } }, '收起')));
    c.appendChild(h('div', { class: 'cs-kpis' }, kpi('發錢', csMoney(r.issue)), kpi('救濟金', csMoney(r.relief)), kpi('借款本金', csMoney(r.loan)), kpi('應還（含利息）', csMoney(r.loanDue)), kpi('已還', csMoney(r.repay)), kpi('未還', csMoney(r.owe), r.owe ? 'warn' : '')));
    var byWho = {};
    r.list.forEach(function (x) { var d = x.d || {}; if (d.k === 'tx' && (d.kind === 'loan' || d.kind === 'repay')) { var k = d.who || '（沒填）'; byWho[k] = byWho[k] || { loan: 0, due: 0, repay: 0 }; if (d.kind === 'loan') { byWho[k].loan += d.amt; byWho[k].due += Math.round(d.amt * (1 + (Number(d.rate) || 0) / 100)); } else byWho[k].repay += -d.amt; } });
    if (Object.keys(byWho).length) c.appendChild(h('div', { class: 'cs-note' }, h('b', null, '誰借的　'), Object.keys(byWho).map(function (k) { var b = byWho[k]; return h('span', { class: 'cs-pill' + (b.due - b.repay > 0 ? ' warn' : ''), style: { marginRight: '6px' } }, k + '：借 ' + csMoney(b.loan) + (b.repay ? '・還 ' + csMoney(b.repay) : '') + (b.due - b.repay > 0 ? '・欠 ' + csMoney(b.due - b.repay) : '・已清')); })));
    if (r.count) {
      c.appendChild(h('div', { class: 'cs-note' }, '清點：' + CS_BILLS.map(function (b) { return b[2] + ' × ' + csInt(r.count[b[0]], 0, 0, 1e6); }).join('、') + ' ＝ ' + csMoney(r.cash) + (R.set.void100 && csInt(r.count.o100, 0, 0, 1e6) ? '（舊版 100 已作廢不算）' : '') + '　' + csHm(r.countAt) + ' ' + (r.countBy || '')));
    }
    var b = h('div', { class: 'cs-row wrap' });
    ['issue', 'loan', 'repay', 'relief', 'exch', 'fine', 'other'].forEach(function (k) { b.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { form(k, r.n); } }, CS.it(host, CS_BANK_KINDS[k].ic, CS_BANK_KINDS[k].t))); });
    b.appendChild(h('button', { class: 'btn sm primary', type: 'button', onclick: function () { countForm(r.n); } }, CS.it(host, 'calc', '清點')));
    c.appendChild(b);
    var l = r.list.slice().sort(function (a, b2) { return b2.t - a.t; });
    if (!l.length) c.appendChild(h('div', { class: 'small muted' }, '這一隊還沒有紀錄'));
    l.forEach(function (x) { c.appendChild(txRow(x)); });
    return c;
  }
  /** 記一筆：選小隊（或攤位）、金額、備註 */
  function form(kind, sq) {
    var K = CS_BANK_KINDS[kind], R = T(), target = K.sq ? (sq || null) : (B.stations[0] || ''), all8 = false;
    var body = h('div', { class: 'cs-form' }), amt = CS.num(host, kind === 'issue' ? B.startCash : '', { ph: '金額' }), note = h('input', { class: 'input', placeholder: kind === 'relief' ? '表演內容（例如：學雞叫）' : '備註（選填）', maxlength: '60' });
    var rate = CS.num(host, B.loanRate, { step: '1' }), oldN = CS.num(host, '', { step: '1', ph: '收幾張舊版 100' }), tgtBox = h('div'), info = h('div', { class: 'small cs-info' });
    var drawTgt = function () {
      clear(tgtBox);
      if (K.sq) {
        tgtBox.appendChild(CS.squadPicker(host, D, all8 ? '' : target, function (n) { target = n; all8 = false; drawTgt(); upd(); }));
        if (kind === 'issue') tgtBox.appendChild(h('label', { class: 'cs-check' }, chk(all8, function (v) { all8 = v; drawTgt(); upd(); }), h('span', null, '全部 ' + D.squads + ' 隊各發一份')));
      } else {
        var s = h('select', { class: 'input' }, B.stations.map(function (x) { return h('option', { value: x, selected: x === target }, x); }));
        s.addEventListener('change', function () { target = s.value; upd(); });
        tgtBox.appendChild(s);
      }
    };
    var upd = function () {
      var a = Math.round(Number(amt.value) || 0), r = target && R.sq[target];
      var t = '';
      if (kind === 'loan' && r) t = csSq(target) + ' 目前未還 ' + csMoney(r.owe) + '；這次借 ' + csMoney(a) + '，要還 ' + csMoney(Math.round(a * (1 + (Number(rate.value) || 0) / 100))) + (B.loanMax && r.loan + a > B.loanMax ? '　注意：超過每隊借款上限 ' + csMoney(B.loanMax) + '（本金累計 ' + csMoney(r.loan + a) + '）' : '');
      if (kind === 'repay' && r) t = csSq(target) + ' 未還 ' + csMoney(r.owe) + (a > r.owe ? '　注意：比未還的多' : '');
      if (kind === 'exch') t = '收 ' + (Number(oldN.value) || 0) + ' 張舊版 100（' + csMoney((Number(oldN.value) || 0) * 100) + '），給 ' + csMoney(a) + ' 新鈔';
      if (kind === 'issue' && all8) t = '共 ' + csMoney(a * D.squads);
      var w = a > 0 ? csAmtCheck(a) : ['', ''];
      if (w[0] || w[1]) t = (t ? t + '　' : '') + (w[0] || w[1]);
      info.textContent = t; info.classList.toggle('warn', !!(w[0] || w[1]));
    };
    [amt, rate, oldN].forEach(function (x) { x.addEventListener('input', upd); });
    drawTgt();
    body.appendChild(h('div', { class: 'small muted' }, K.hint));
    body.appendChild(h('div', { class: 'cs-lbl' }, K.sq ? '小隊' : '攤位')); body.appendChild(tgtBox);
    var wbox = whoInput(function () { return target; }, kind === 'loan' ? '借款的小隊員（必填）' : '還款的小隊員（選填）');
    if (K.sq) { var mp = CS.pidInput(host, function (p) { if (p.squad) { target = String(p.squad); all8 = false; drawTgt(); } wbox.inp.value = p.name; upd(); amt.focus(); }); body.appendChild(h('div', { class: 'cs-lbl' }, '學員序號（選填，輸入後自動帶小隊和姓名）')); body.appendChild(mp.el); }
    if (WHO_KINDS[kind]) { body.appendChild(h('div', { class: 'cs-lbl' }, kind === 'loan' ? '借款人' : '還款人')); body.appendChild(wbox.el); }
    if (kind === 'exch') { body.appendChild(h('div', { class: 'cs-lbl' }, '收進來的舊版 100 元張數')); body.appendChild(oldN); }
    body.appendChild(h('div', { class: 'cs-lbl' }, kind === 'exch' ? '給出去的新鈔金額' : '金額'));
    body.appendChild(amt);
    body.appendChild(h('div', { class: 'cs-chips' }, [100, 500, 1000, 2000, 5000].map(function (v) { return h('button', { type: 'button', class: 'chip', onclick: function () { amt.value = String((Number(amt.value) || 0) + v); upd(); } }, '+' + v); }), h('button', { type: 'button', class: 'chip', onclick: function () { amt.value = ''; upd(); } }, '清除')));
    if (kind === 'loan') { body.appendChild(h('div', { class: 'cs-lbl' }, '利率（%）')); body.appendChild(rate); }
    body.appendChild(h('div', { class: 'cs-lbl' }, '備註')); body.appendChild(note);
    body.appendChild(info); upd();
    host.modal({ title: K.t, body: body, actions: [{ text: '取消' }, { text: '記下來', cls: 'primary', onClick: function () {
      var a = Math.round(Number(amt.value) || 0), ck = csAmtCheck(a);
      if (ck[0]) { host.toast(ck[0], true); amt.focus(); return false; }
      if (K.sq && !target && !all8) { host.toast('請選小隊', true); return false; }
      if (!K.sq && !target) { host.toast('請選攤位', true); return false; }
      if (kind === 'loan' && !wbox.inp.value.trim()) { host.toast('借錢要填是哪位小隊員', true); wbox.inp.focus(); return false; }
      commit(kind, target, all8, a, note.value, rate.value, oldN.value, WHO_KINDS[kind] ? wbox.inp.value : '');
      return true;
    } }] });
  }
  function commit(kind, target, all8, a, note, rate, oldN, whoName) {
    var K = CS_BANK_KINDS[kind], base = { k: 'tx', kind: kind, amt: a * K.sign, note: String(note || '').trim() };
    if (whoName && String(whoName).trim()) base.who = String(whoName).trim().slice(0, 30);
    if (kind === 'loan') base.rate = Number(rate) || 0;
    if (kind === 'exch') { var on = csInt(oldN, 0, 0, 100000); base.old = on; base.amt = a - on * 100; base.give = a; }
    if (all8) csSquadList(D).forEach(function (n) { add(Object.assign({}, base, { to: 's' + n })); });
    else add(Object.assign(base, { to: K.sq ? 's' + target : 't:' + target }));
    host.toast('已記下：' + (all8 ? '全部小隊' : K.sq ? csSq(target) : target) + (base.who ? ' ' + base.who : '') + ' ' + K.t + ' ' + csMoney(a));
  }
  /** 電腦用的快速記帳列：類型、對象、金額、備註一行打完按 Enter（Tab 換格） */
  function quickBar(R) {
    clear(quick);
    var kinds = Object.keys(CS_BANK_KINDS).filter(function (k) { return CS_BANK_KINDS[k].sq || B.stations.length; });
    var K = CS_BANK_KINDS[Q.kind];
    var ks = h('select', { class: 'input cs-q-kind', 'aria-label': '類型' }, kinds.map(function (k) { return h('option', { value: k, selected: k === Q.kind }, CS_BANK_KINDS[k].t); }));
    var opts = K.sq ? (Q.kind === 'issue' ? [['*', '全部 ' + D.squads + ' 隊']] : []).concat(csSquadList(D).map(function (n) { return [String(n), csSq(n)]; })) : B.stations.map(function (x) { return [x, x]; });
    var cur = Q.all && Q.kind === 'issue' ? '*' : Q.to;
    if (!opts.some(function (o) { return o[0] === String(cur); })) cur = K.sq ? (sel ? String(sel) : '') : (B.stations[0] || '');
    var ts = h('select', { class: 'input cs-q-to', 'aria-label': K.sq ? '小隊' : '攤位' }, [K.sq ? h('option', { value: '' }, '選小隊…') : null].concat(opts.map(function (o) { return h('option', { value: o[0], selected: o[0] === String(cur) }, o[1]); })));
    var amt = h('input', { class: 'input cs-q-amt', type: 'number', inputmode: 'numeric', min: '0', step: '100', placeholder: Q.kind === 'exch' ? '給的新鈔金額' : '金額', value: Q.kind === 'issue' ? String(B.startCash) : '' });
    var rate = h('input', { class: 'input cs-q-sm', type: 'number', value: String(B.loanRate), title: '利率 %', 'aria-label': '利率 %' });
    var oldN = h('input', { class: 'input cs-q-sm', type: 'number', min: '0', placeholder: '舊百張數', 'aria-label': '收進來的舊版 100 張數' });
    var note = h('input', { class: 'input cs-q-note', placeholder: Q.kind === 'relief' ? '表演內容' : '備註（選填）', maxlength: '60' });
    var qw = whoInput(function () { return ts.value; }, Q.kind === 'loan' ? '借款人（必填）' : '還款人（選填）');
    var qp = CS.pidInput(host, function (p) {
      if (K.sq && p.squad && [].some.call(ts.options, function (op) { return op.value === String(p.squad); })) { ts.value = String(p.squad); Q.to = ts.value; Q.all = false; }
      qw.inp.value = p.name; qw.fill(); upd(); amt.focus();
    });
    var info = h('div', { class: 'small cs-info cs-q-info' });
    var upd = function () {
      var a = Math.round(Number(amt.value) || 0), t = ts.value, r = t && t !== '*' && T().sq[t], s = '';
      if (Q.kind === 'loan' && r) s = csSq(t) + ' 未還 ' + csMoney(r.owe) + '；這次要還 ' + csMoney(Math.round(a * (1 + (Number(rate.value) || 0) / 100))) + (B.loanMax && r.loan + a > B.loanMax ? '　注意：超過借款上限 ' + csMoney(B.loanMax) : '');
      else if (Q.kind === 'repay' && r) s = csSq(t) + ' 未還 ' + csMoney(r.owe) + (a > r.owe ? '　注意：比未還的多' : '');
      else if (Q.kind === 'exch') s = '收 ' + (Number(oldN.value) || 0) + ' 張舊版 100，給 ' + csMoney(a) + ' 新鈔';
      else if (t === '*') s = '共 ' + csMoney(a * D.squads);
      else if (r) s = csSq(t) + '：淨資產 ' + (r.net === null ? '未清點' : csMoney(r.net)) + '・未還 ' + csMoney(r.owe);
      var w = a > 0 ? csAmtCheck(a) : ['', ''];
      if (w[0] || w[1]) s = (s ? s + '　' : '') + (w[0] || w[1]);
      info.textContent = s; info.classList.toggle('warn', !!(w[0] || w[1]));
    };
    var go = function () {
      var a = Math.round(Number(amt.value) || 0), t = ts.value, ck = csAmtCheck(a);
      if (ck[0]) { host.toast(ck[0], true); amt.focus(); return; }
      if (!t) { host.toast(K.sq ? '請選小隊' : '請選攤位', true); ts.focus(); return; }
      if (Q.kind === 'loan' && !qw.inp.value.trim()) { host.toast('借錢要填是哪位小隊員', true); qw.inp.focus(); return; }
      Q.to = t === '*' ? '' : t; Q.all = t === '*';
      commit(Q.kind, Q.all ? null : t, Q.all, a, note.value, rate.value, oldN.value, WHO_KINDS[Q.kind] ? qw.inp.value : '');
      amt.value = ''; note.value = ''; oldN.value = ''; qw.inp.value = ''; qp.clear(); upd(); amt.focus();
    };
    ks.addEventListener('change', function () { Q.kind = ks.value; quickBar(T()); var f = quick.querySelector('.cs-q-to'); if (f) f.focus(); });
    ts.addEventListener('change', function () { Q.to = ts.value === '*' ? '' : ts.value; Q.all = ts.value === '*'; qw.fill(); upd(); });
    [amt, rate, oldN, note, qw.inp].forEach(function (x) { x.addEventListener('input', upd); x.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } }); });
    quick.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'keyboard', '快速記帳')), h('span', { class: 'small muted' }, 'Tab 換格、Enter 記下來；記完游標回到金額可以接著打下一筆')));
    quick.appendChild(h('div', { class: 'cs-q-row' }, ks, K.sq ? qp.el : null, ts, WHO_KINDS[Q.kind] ? qw.el : null, Q.kind === 'exch' ? oldN : null, amt, Q.kind === 'loan' ? h('label', { class: 'cs-q-rate' }, rate, h('span', { class: 'small' }, '%')) : null, note, h('button', { class: 'btn primary', type: 'button', onclick: go }, '記下來 ⏎')));
    quick.appendChild(info); upd();
  }
  /** 最後清點：每種面額幾張 */
  function countForm(sq) {
    var R = T(), target = sq, body = h('div', { class: 'cs-form' }), tgt = h('div'), ins = {}, sum = h('div', { class: 'cs-sum' });
    var fill = function () { var c = (R.sq[target] || {}).count || {}; CS_BILLS.forEach(function (b) { ins[b[0]].value = c[b[0]] ? String(c[b[0]]) : ''; }); upd(); };
    var drawT = function () { clear(tgt); tgt.appendChild(CS.squadPicker(host, D, target, function (n) { target = n; drawT(); fill(); })); };
    var upd = function () {
      var bills = {}; CS_BILLS.forEach(function (b) { bills[b[0]] = csInt(ins[b[0]].value, 0, 0, 1e6); });
      var r = R.sq[target], cash = csBillsValue(bills, R.set.void100);
      sum.textContent = '現金 ' + csMoney(cash) + (r ? '　－ 借款未還 ' + csMoney(r.owe) + (r.stock ? '　＋ 股市損益 ' + (r.stock < 0 ? '－' : '') + csMoney(Math.abs(r.stock)) : '') + (r.horse ? '　＋ 賭馬獎金 ' + csMoney(r.horse) : '') + '　＝ 淨資產 ' + csMoney(cash - r.owe + (r.stock || 0) + (r.horse || 0)) : '');
    };
    drawT();
    body.appendChild(h('div', { class: 'cs-lbl' }, '小隊')); body.appendChild(tgt);
    CS_BILLS.forEach(function (b) {
      var i = CS.num(host, '', { step: '1', ph: '張數' }); ins[b[0]] = i; i.addEventListener('input', upd);
      var step = function (d) { i.value = String(Math.max(0, (Number(i.value) || 0) + d)); upd(); };
      body.appendChild(h('div', { class: 'cs-bill' + (b[0] === 'o100' && R.set.void100 ? ' void' : '') }, h('span', { class: 'cs-bill-n' }, b[2] + (b[0] === 'o100' && R.set.void100 ? '（作廢）' : '')),
        h('button', { type: 'button', class: 'btn sm', onclick: function () { step(-1); } }, '－'), i, h('button', { type: 'button', class: 'btn sm', onclick: function () { step(1); } }, '＋'), h('button', { type: 'button', class: 'btn sm ghost', onclick: function () { step(10); } }, '+10')));
    });
    body.appendChild(sum);
    fill();
    host.modal({ title: '最後清點', body: body, actions: [{ text: '取消' }, { text: '存下清點', cls: 'primary', onClick: function () {
      if (!target) { host.toast('請選小隊', true); return false; }
      var bills = {}; CS_BILLS.forEach(function (b) { bills[b[0]] = csInt(ins[b[0]].value, 0, 0, 1e6); });
      add({ k: 'count', to: 's' + target, bills: bills });
      host.toast(csSq(target) + ' 清點 ' + csMoney(csBillsValue(bills, R.set.void100)));
      return true;
    } }] });
  }
  function csv(R) {
    var rows = [['小隊', '發錢', '救濟金', '其他給錢', '借款本金', '應還', '已還', '未還', '換鈔(淨)', '收款/罰款', '清點現金', '股市損益', '賭馬獎金', '淨資產', '名次']];
    csSquadList(D).forEach(function (n) { var r = R.sq[n]; rows.push([n, r.issue, r.relief, r.other, r.loan, r.loanDue, r.repay, r.owe, r.exch, r.fine, r.cash === null ? '' : r.cash, r.stock, r.horse, r.net === null ? '' : r.net, r.rank || '']); });
    rows.push([]); rows.push(['時間', '對象', '項目', '金額', '利率', '借款／還款人', '備註', '記帳的人', '狀態']);
    var gone = {}; csStaffItems(items).forEach(function (x) { if (x.d && x.d.k === 'void') gone[x.d.ref] = 1; });
    csStaffItems(items).filter(function (x) { return x.d && (x.d.k === 'tx' || x.d.k === 'count'); }).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
      var d = x.d; rows.push([new Date(x.t + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' '), who(String(d.to)), d.k === 'count' ? '清點' : (CS_BANK_KINDS[d.kind] || {}).t || d.kind, d.k === 'count' ? csBillsValue(d.bills, false) : d.amt, d.rate || '', d.who || '', d.note || '', d.by || x.name, gone[d.id] ? '已作廢' : '']);
    });
    var text = '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v === undefined ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = '銀行帳本.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  }
  function sendScores(R) {
    CS.confirm(host, '名次分送進團隊計分', R.ranked.map(function (r) { return csSq(r.n) + ' 第 ' + r.rank + ' 名 → ' + (B.rankScores[r.rank - 1] || 0) + ' 分'; }).join('\n'), '送出', function () {
      R.ranked.forEach(function (r) { host.scoreSafe({ stage: 'casino', stageName: '賭場總資產', team: String(r.n), score: B.rankScores[r.rank - 1] || 0 }); });
      host.toast('已送出（沒網路會自動補送）');
    });
  }
  load();
  var s1 = host.every(15000, load), s2 = host.every(3000, function () { render(false); });
  return function () { s1(); s2(); if (sw) sw.stop(); };
};

/* ---------------- 投影：小隊總資產排名 ---------------- */
CS.rankShow = function (el, host, D) {
  var h = host.h, B = csBankCfg(host.data), items = [], sw = CS.stockWatch ? CS.stockWatch(host) : null, last = '';
  var title = h('div', { class: 'cs-s-title' }, '小隊總資產排名'), list = h('div', { class: 'cs-s-rank' });
  el.appendChild(title); el.appendChild(list);
  function load() { host.inbox(host.ch('w-bank'), 0).then(function (r) { items = r.items || []; draw(); }, function () {}); }
  function draw() {
    var R = csBankTally(csLive(csStaffItems(items)), D, B, sw ? sw.values() : null), sig = JSON.stringify([R.set.reveal, R.ranked.map(function (r) { return [r.n, r.net]; })]);
    if (sig === last) return; last = sig;
    clear(list);
    if (!R.set.reveal) { list.appendChild(h('div', { class: 'cs-s-wait' }, '清點中…（銀行勾選「排名公布到投影」後出現）')); return; }
    var top = R.ranked.length ? Math.max.apply(null, R.ranked.map(function (r) { return Math.max(1, r.net); })) : 1;
    R.ranked.slice().reverse().forEach(function (r, i) {
      list.appendChild(h('div', { class: 'cs-s-rrow r' + r.rank, style: { animationDelay: (i * 0.6) + 's' } }, h('span', { class: 'cs-s-rk' }, '#' + r.rank), h('span', { class: 'cs-s-rn' }, csSq(r.n)),
        h('span', { class: 'cs-s-bar' }, h('i', { style: { width: Math.max(4, r.net / top * 100) + '%' } })), h('b', { class: 'cs-s-rv' }, csMoney(r.net))));
    });
    if (R.ranked[0] && host.fx) setTimeout(function () { host.fx.fireworks && host.fx.fireworks({ n: 6 }); }, R.ranked.length * 600);
  }
  load(); var s = host.every(8000, load);
  return function () { s(); if (sw) sw.stop(); };
};
