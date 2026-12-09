/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 賭馬單：只做投注單（比賽是現場演的劇本），四種單照真的馬會投注單做：
 *   獨贏（第一名）、位置（前三名）、連贏（前兩名、不管順序）、三重彩（前三名、順序要對）。可以複式（多選幾匹，自動算幾注）。
 *   學員在手機填單 → 產生單號與 QR → 到櫃檯付紙鈔，櫃檯掃碼確認收款（沒付款的單不算）→ 主控輸入名次 → 櫃檯掃同一張單派彩。
 *   獨贏、位置用固定賠率（後台每匹馬可改）；連贏、三重彩預設用彩池（付款的錢扣掉抽成後，中獎的人照注數分），也可以改固定賠率。
 * 資料：
 *   學員的單  收件 in-horse：{ k:'slip', code, race, type, sel, legs, unit }
 *   櫃檯      收件 w-horse：{ k:'pay', code }｜{ k:'cash', code, amt }｜{ k:'slip', …, paper:{name,sq} }（代填紙本，直接算已付款）｜{ k:'void', ref }
 *   賽事      host.stage('horse')：{ cur: 場次, ph: { 1:'open'|'closed'|'done' }, res: { 1:[名次…] }, div: { 1:{ qin, tri } } }
 */
var CS_HT = {
  win: { t: '獨贏', en: 'WIN', d: '選一匹（可多選），跑第一名就中', col: '#1f7a4d', need: 1 },
  place: { t: '位置', en: 'PLACE', d: '選一匹（可多選），跑進前三名就中', col: '#2f6fb3', need: 1 },
  qin: { t: '連贏', en: 'QUINELLA', d: '選兩匹（可多選），剛好是第一、二名就中，不管順序', col: '#b4562a', need: 2 },
  tri: { t: '三重彩', en: 'TRIO ORDER', d: '照順序選第一、二、三名，全對才中（每格可多選＝複式）', col: '#7b3fa0', need: 3 }
};
function csHorseCfg(data) {
  data = data || {};
  var horses = csLines(data.horses || '紅血球閃電|3|1.5\n白血球衛士|4|1.8\n胰島素小姐|5|2\n腎上腺飆風|2.5|1.3\n多巴胺快樂|6|2.2\n心律調節器|8|2.8\n奈米機器人|10|3.2\nMRI 磁力王|12|3.6').slice(0, 14).map(function (l, i) {
    var p = l.split(/[|｜]/).map(function (x) { return x.trim(); }), w = csNum(p[1], 3);
    return { no: i + 1, name: p[0].slice(0, 14) || '第 ' + (i + 1) + ' 號', win: w, place: p[2] ? csNum(p[2], 1.5) : Math.max(1.1, Math.round(w / 3 * 10) / 10) };
  });
  var types = String(data.horseTypes || 'win,place,qin,tri').split(/[,，\s]+/).filter(function (x) { return CS_HT[x]; });
  return { horses: horses, races: csInt(data.horseRaces, 2, 1, 10), unit: csInt(data.horseUnit, 100, 1, 100000), max: csInt(data.horseMax, 3000, 0, 1e7), take: Math.max(0, Math.min(90, csNum(data.horseTake, 20))),
    placeN: csInt(data.horsePlaceN, 3, 1, 4), qinOdds: csNum(data.horseQinOdds, 0), triOdds: csNum(data.horseTriOdds, 0), types: types.length ? types : ['win', 'place', 'qin', 'tri'] };
}
/** 一張單有幾注（複式自動展開） */
function csHorseCombos(s) {
  var sel = (s.sel || []).map(Number), out = [];
  if (s.type === 'win' || s.type === 'place') sel.forEach(function (a) { out.push([a]); });
  else if (s.type === 'qin') for (var i = 0; i < sel.length; i++) for (var j = i + 1; j < sel.length; j++) out.push([sel[i], sel[j]]);
  else if (s.type === 'tri') {
    var L = (s.legs || []).map(function (x) { return (x || []).map(Number); });
    (L[0] || []).forEach(function (a) { (L[1] || []).forEach(function (b) { (L[2] || []).forEach(function (c) { if (a !== b && b !== c && a !== c) out.push([a, b, c]); }); }); });
  }
  return out;
}
function csHorseValid(s, H) {
  if (!s || !CS_HT[s.type] || H.types.indexOf(s.type) < 0) return '不支援的投注方式';
  if (!(s.race >= 1 && s.race <= H.races)) return '場次不對';
  var nos = H.horses.map(function (x) { return x.no; }), bad = function (a) { return !Array.isArray(a) || a.some(function (x) { return nos.indexOf(Number(x)) < 0; }); };
  if (s.type === 'tri' ? (!Array.isArray(s.legs) || s.legs.length !== 3 || s.legs.some(bad)) : bad(s.sel)) return '選的馬不對';
  var u = Number(s.unit);
  if (!(u >= H.unit) || u % H.unit) return '每注金額要是 ' + H.unit + ' 的倍數';
  var n = csHorseCombos(s).length;
  if (!n) return s.type === 'qin' ? '連贏至少選兩匹' : s.type === 'tri' ? '三重彩第一、二、三名都要選，而且不能同一匹' : '至少選一匹';
  if (H.max && n * u > H.max) return '一張單最多 ' + csMoney(H.max) + '（現在 ' + csMoney(n * u) + '）';
  return '';
}
function csHorseTotal(s) { return csHorseCombos(s).length * Number(s.unit || 0); }
function csHorseSelText(s, H) {
  var nm = function (n) { return n + ' 號'; };
  if (s.type === 'tri') return (s.legs || []).map(function (l, i) { return ['一', '二', '三'][i] + '：' + (l || []).map(nm).join('、'); }).join('　');
  return (s.sel || []).map(nm).join('、');
}
/**
 * 一場的彩池、派彩：slips＝已付款的單（[{ code, type, sel, legs, unit }]），res＝名次（馬號，第一名在前）；fixDiv＝已公布的連贏／三重彩派彩（學員手機只有自己的單，用公布的）
 * 回傳 { pool: {win,place,qin,tri}, div: {qin,tri}, pay: { code: 金額 }, stake, payout }
 */
function csHorseSettle(slips, res, H, fixDiv) {
  var pool = { win: 0, place: 0, qin: 0, tri: 0 }, winStake = { qin: 0, tri: 0 }, pay = {}, out = { pool: pool, div: { qin: 0, tri: 0 }, pay: pay, stake: 0, payout: 0 };
  var r = (res || []).map(Number), top2 = r.slice(0, 2), hit = function (type, c) {
    if (type === 'win') return c[0] === r[0];
    if (type === 'place') return r.slice(0, H.placeN).indexOf(c[0]) >= 0;
    if (type === 'qin') return top2.length === 2 && top2.indexOf(c[0]) >= 0 && top2.indexOf(c[1]) >= 0;
    return c[0] === r[0] && c[1] === r[1] && c[2] === r[2];
  };
  slips.forEach(function (s) {
    var cs = csHorseCombos(s), u = Number(s.unit);
    pool[s.type] += cs.length * u; out.stake += cs.length * u;
    if (r.length && (s.type === 'qin' || s.type === 'tri')) cs.forEach(function (c) { if (hit(s.type, c)) winStake[s.type] += u; });
  });
  ['qin', 'tri'].forEach(function (t) {
    var fixed = t === 'qin' ? H.qinOdds : H.triOdds;
    out.div[t] = fixDiv && fixDiv[t] !== undefined ? Number(fixDiv[t]) || 0 : fixed > 0 ? fixed : winStake[t] ? Math.floor(pool[t] * (1 - H.take / 100) / winStake[t] * 10) / 10 : 0;
  });
  if (!r.length) return out;
  var by = {}; H.horses.forEach(function (x) { by[x.no] = x; });
  slips.forEach(function (s) {
    var u = Number(s.unit), amt = 0;
    csHorseCombos(s).forEach(function (c) {
      if (!hit(s.type, c)) return;
      var m = s.type === 'win' ? by[c[0]].win : s.type === 'place' ? by[c[0]].place : out.div[s.type];
      amt += Math.floor(u * m / 10) * 10;   // 派彩取到 10 元（玩具鈔找得開）
    });
    pay[s.code] = amt; out.payout += amt;
  });
  return out;
}
/** 收件 → 所有單（含是否付款、是否派彩）。代填的紙本單直接算已付款 */
function csHorseSlips(pitems, witems) {
  var staff = csLive(csStaffItems(witems)), paid = {}, cash = {}, all = {};
  staff.forEach(function (x) { var d = x.d; if (d.k === 'pay') paid[d.code] = x; if (d.k === 'cash') cash[d.code] = x; });
  (pitems || []).forEach(function (x) { var d = x.d; if (d && d.k === 'slip' && d.code && !all[d.code]) all[d.code] = Object.assign({}, d, { t: x.t, name: x.name, squad: x.squad, c: x.c }); });
  staff.forEach(function (x) { var d = x.d; if (d.k === 'slip' && d.code && !all[d.code]) all[d.code] = Object.assign({}, d, { t: x.t, name: d.paper ? d.paper.name : x.name, squad: d.paper ? String(d.paper.sq || '') : '', c: x.c, paperBy: x.name, paidAt: x.t }); });
  Object.keys(all).forEach(function (k) {
    var s = all[k];
    if (s.paper) { s.paid = true; s.payId = s.id; }
    else if (paid[k]) { s.paid = true; s.paidAt = paid[k].t; s.paidBy = paid[k].name; s.payId = paid[k].d.id; }
    if (cash[k]) { s.cashed = cash[k].d.amt; s.cashBy = cash[k].name; s.cashId = cash[k].d.id; }
  });
  return all;
}

/* ---------------- 投注單畫面（學員填、櫃檯代填共用） ---------------- */
CS.slipEditor = function (host, H, o) {
  var h = host.h, s = { type: o.type || H.types[0], race: o.race || 1, sel: [], legs: [[], [], []], unit: H.unit }, el = h('div', { class: 'cs-slipwrap' });
  function draw() {
    clear(el);
    var T = CS_HT[s.type], slip = h('div', { class: 'cs-slip t-' + s.type, style: { '--sc': T.col } });
    // 四種單（分頁像一本一本的單）
    el.appendChild(h('div', { class: 'cs-books' }, H.types.map(function (k) { return h('button', { type: 'button', class: 'cs-book t-' + k + (k === s.type ? ' on' : ''), style: { '--sc': CS_HT[k].col }, onclick: function () { s.type = k; s.sel = []; s.legs = [[], [], []]; draw(); } }, h('b', null, CS_HT[k].t), h('small', null, CS_HT[k].en)); })));
    slip.appendChild(h('div', { class: 'cs-slip-hd' }, h('div', { class: 'cs-slip-org' }, o.org || '醫工賭場賽馬會'), h('div', { class: 'cs-slip-ty' }, h('b', null, T.t), h('span', null, T.en))));
    slip.appendChild(h('div', { class: 'cs-slip-d' }, T.d));
    // 場次
    var rr = h('div', { class: 'cs-slip-sec' }, h('div', { class: 'cs-slip-lbl' }, '場次 RACE'));
    var rb = h('div', { class: 'cs-marks' });
    for (var i = 1; i <= H.races; i++) (function (n) {
      var ph = o.phase ? o.phase(n) : 'open';
      rb.appendChild(h('button', { type: 'button', class: 'cs-mark' + (s.race === n ? ' on' : '') + (ph !== 'open' ? ' off' : ''), onclick: function () { s.race = n; draw(); } }, String(n), ph !== 'open' ? h('small', null, ph === 'done' ? '已賽' : '截止') : null));
    })(i);
    rr.appendChild(rb); slip.appendChild(rr);
    // 馬
    var cols = s.type === 'tri' ? [0, 1, 2] : [-1];
    var hs = h('div', { class: 'cs-slip-sec' }, h('div', { class: 'cs-slip-lbl' }, s.type === 'tri' ? '馬號 HORSE（第一／第二／第三名）' : '馬號 HORSE'));
    var grid = h('div', { class: 'cs-hgrid' + (s.type === 'tri' ? ' tri' : '') });
    if (s.type === 'tri') grid.appendChild(h('div', { class: 'cs-hrow hd' }, h('span'), ['一', '二', '三'].map(function (x) { return h('span', { class: 'cs-hcol' }, x); })));
    H.horses.forEach(function (x) {
      var row = h('div', { class: 'cs-hrow' }, h('span', { class: 'cs-hname' }, h('b', null, x.no), ' ', x.name, h('small', null, s.type === 'win' ? ' 賠 ' + x.win : s.type === 'place' ? ' 賠 ' + x.place : '')));
      cols.forEach(function (ci) {
        var arr = ci < 0 ? s.sel : s.legs[ci], on = arr.indexOf(x.no) >= 0;
        row.appendChild(h('button', { type: 'button', class: 'cs-mark sm' + (on ? ' on' : ''), 'aria-label': x.no + ' 號' + (ci >= 0 ? '第' + (ci + 1) + '名' : ''), onclick: function () { var p = arr.indexOf(x.no); if (p >= 0) arr.splice(p, 1); else arr.push(x.no); arr.sort(function (a, b) { return a - b; }); draw(); } }, on ? '▮' : ''));
      });
      grid.appendChild(row);
    });
    hs.appendChild(grid); slip.appendChild(hs);
    // 每注金額
    var am = h('div', { class: 'cs-slip-sec' }, h('div', { class: 'cs-slip-lbl' }, '每注金額 UNIT'));
    var ab = h('div', { class: 'cs-marks' });
    [1, 2, 5, 10, 20].map(function (k) { return k * H.unit; }).forEach(function (v) { ab.appendChild(h('button', { type: 'button', class: 'cs-mark wide' + (s.unit === v ? ' on' : ''), onclick: function () { s.unit = v; draw(); } }, '$' + v)); });
    am.appendChild(ab); slip.appendChild(am);
    var n = csHorseCombos(s).length, err = csHorseValid(s, H);
    slip.appendChild(h('div', { class: 'cs-slip-total' }, h('span', null, n > 1 ? '複式 ' + n + ' 注 × ' + csMoney(s.unit) : n === 1 ? '1 注' : '還沒選'), h('b', null, csMoney(n * s.unit))));
    if (s.type === 'qin' || s.type === 'tri') slip.appendChild(h('div', { class: 'small cs-slip-note' }, (s.type === 'qin' ? H.qinOdds : H.triOdds) > 0 ? '固定賠率 ' + (s.type === 'qin' ? H.qinOdds : H.triOdds) + ' 倍' : '彩池制：所有人押的錢扣掉 ' + H.take + '% 後，中獎的人照注數平分（開完名次才知道派彩）'));
    el.appendChild(slip);
    var ph0 = o.phase ? o.phase(s.race) : 'open';
    el.appendChild(h('div', { class: 'cs-row' }, h('span', { class: 'grow small' + (err && n ? ' cs-err' : ' muted') }, ph0 !== 'open' ? '第 ' + s.race + ' 場已截止' : n ? err : ''),
      h('button', { class: 'btn primary', type: 'button', disabled: !!err || ph0 !== 'open', onclick: function () { o.onSubmit(JSON.parse(JSON.stringify({ type: s.type, race: s.race, sel: s.type === 'tri' ? [] : s.sel, legs: s.type === 'tri' ? s.legs : undefined, unit: s.unit }))); s.sel = []; s.legs = [[], [], []]; draw(); } }, o.submitText || '送出投注單')));
  }
  draw();
  return el;
};
/** 一張已填好的單（小卡）：單號、QR、內容 */
CS.slipCard = function (host, H, s, o) {
  var h = host.h, T = CS_HT[s.type] || {}, n = csHorseCombos(s).length;
  var c = h('div', { class: 'cs-slipc t-' + s.type, style: { '--sc': T.col } },
    h('div', { class: 'cs-slipc-hd' }, h('b', null, '第 ' + s.race + ' 場・' + T.t), h('span', { class: 'cs-code' }, s.code)),
    h('div', { class: 'cs-slipc-b' }, csHorseSelText(s, H)),
    h('div', { class: 'small' }, (n > 1 ? '複式 ' + n + ' 注 × ' + csMoney(s.unit) + ' ＝ ' : '') + csMoney(n * s.unit) + (s.name && o && o.who ? '・' + s.name + (s.squad ? '（' + csSq(s.squad) + '）' : '') : '')));
  if (o && o.qr) { var q = h('div', { class: 'cs-qr' }); c.appendChild(q); host.qr(q, 'HR:' + s.code, 150); }
  if (o && o.extra) c.appendChild(o.extra);
  return c;
};

/* ---------------- 學員：填單 ---------------- */
CS.horsePlayer = function (box, host, D) {
  var h = host.h, H = csHorseCfg(host.data), ch = host.ch('in-horse'), stage = host.stage('horse'), st = {}, local = host.load('slips', []) || [], last = '';
  var top = h('div', { class: 'card cs-card' }), ed = h('div', { class: 'card cs-card' }), mine = h('div', { class: 'card cs-card' });
  [top, ed, mine].forEach(function (x) { box.appendChild(x); });
  var phase = function (n) { return (st.ph || {})[n] || 'open'; };
  top.appendChild(h('div', { class: 'cs-t' }, '🐎 賭馬單'));
  top.appendChild(h('div', { class: 'small muted' }, '1. 選一本單、填好 → 2. 拿到櫃檯付現金，櫃檯掃 QR 確認才算數 → 3. 比完到櫃檯掃同一張單領派彩。'));
  ed.appendChild(CS.slipEditor(host, H, { phase: phase, org: D.title + '賽馬會', onSubmit: function (s) {
    s.k = 'slip'; s.code = csCode(6);
    local.push(Object.assign({ at: host.now() }, s)); host.save('slips', local.slice(-60));
    host.submit(ch, s).catch(function () {});
    host.toast('投注單 ' + s.code + ' 已產生，拿去櫃檯付 ' + csMoney(csHorseTotal(s)));
    render(true);
    setTimeout(function () { var x = mine.querySelector('.cs-slipc'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
  } }));
  var off = stage.on(function (s) { st = s || {}; render(true); });
  function render(force) {
    var sig = JSON.stringify([st, local.length]);
    if (!force && sig === last) return; last = sig;
    clear(mine);
    mine.appendChild(h('div', { class: 'cs-t' }, '我的投注單（' + local.length + '）'));
    if (!local.length) { mine.appendChild(h('div', { class: 'small muted' }, '還沒有。')); return; }
    local.slice().reverse().forEach(function (s, i) {
      var res = (st.res || {})[s.race], extra = h('div', { class: 'cs-slipst' });
      if (res && res.length) {
        var one = csHorseSettle([s], res, H, (st.div || {})[s.race] || { qin: 0, tri: 0 });
        var amt = one.pay[s.code] || 0;
        extra.appendChild(h('div', { class: amt ? 'cs-win' : 'muted' }, amt ? '🎉 中了！有付款的話可領 ' + csMoney(amt) + '（拿這張到櫃檯掃）' : '沒中・名次 ' + res.slice(0, 3).join('－')));
      } else extra.appendChild(h('div', { class: 'small' }, phase(s.race) === 'open' ? '💵 還沒付款的話，拿去櫃檯付 ' + csMoney(csHorseTotal(s)) : '⏸ 第 ' + s.race + ' 場已截止，等比賽'));
      mine.appendChild(CS.slipCard(host, H, s, { qr: i < 3, extra: extra }));
    });
  }
  render(true);
  return function () { off(); stage.stop(); };
};

/* ---------------- 櫃檯、賽事主控 ---------------- */
CS.horsePanel = function (box, host, D) {
  var h = host.h, H = csHorseCfg(host.data), chP = host.ch('in-horse'), chW = host.ch('w-horse'), stage = host.stage('horse'), pitems = [], witems = [], mode = host.load('hmode', 'desk'), last = '';
  var seg = h('div', { class: 'cs-seg' }), body = h('div');
  box.appendChild(seg); box.appendChild(body);
  [['desk', '🧾 櫃檯'], ['race', '🏁 賽事主控'], ['list', '📋 總表']].forEach(function (x) { seg.appendChild(h('button', { type: 'button', class: 'cs-segb' + (mode === x[0] ? ' on' : ''), onclick: function () { mode = x[0]; host.save('hmode', mode); [].forEach.call(seg.children, function (b, i) { b.classList.toggle('on', i === ['desk', 'race', 'list'].indexOf(mode)); }); render(true); } }, x[1])); });
  stage.on(function () { render(true); });
  function cur() { return stage.get() || { cur: 1, ph: {}, res: {}, div: {} }; }
  function phase(n) { return (cur().ph || {})[n] || 'open'; }
  function load() { return Promise.all([host.inbox(chP, 0), host.inbox(chW, 0)]).then(function (r) { pitems = r[0].items || []; witems = r[1].items || []; render(true); }, function () {}); }
  function slips() { return csHorseSlips(pitems, witems); }
  function settle(n) {
    var all = slips(), paid = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; });
    return csHorseSettle(paid, (cur().res || {})[n], H, (cur().div || {})[n]);
  }
  function put(d) { d.id = csId('h'); return host.submit(chW, d).then(function () { return load(); }, function () { host.toast('網路不穩：已存在手機，連上自動送出'); }); }
  function render(force) {
    var sig = JSON.stringify([mode, cur(), pitems.length, witems.length]);
    if (!force && sig === last) return; last = sig;
    clear(body);
    if (mode === 'desk') desk(); else if (mode === 'race') race(); else list();
  }
  var found = null, codeIn = null;
  function desk() {
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-t' }, '🧾 櫃檯：掃投注單'));
    codeIn = h('input', { class: 'input cs-codein', placeholder: '輸入單號（6 碼）', maxlength: '8', autocapitalize: 'characters' });
    codeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') look(codeIn.value); });
    c.appendChild(h('div', { class: 'cs-row' }, h('button', { class: 'btn primary', type: 'button', onclick: function () { CS.scanOrType(host, '掃投注單 QR', 'HR').then(function (code) { if (code) look(code); }); } }, '📷 掃 QR'), codeIn, h('button', { class: 'btn', type: 'button', onclick: function () { look(codeIn.value); } }, '查')));
    body.appendChild(c);
    if (found) body.appendChild(slipAction(found));
    var p = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '📝 代填紙本單（收現金後輸入，直接算已付款）'));
    var nm = h('input', { class: 'input', placeholder: '姓名（選填）', maxlength: '20' }), sq = '', sqBox = h('div'), drawSq = function () { clear(sqBox); sqBox.appendChild(CS.squadPicker(host, D, sq, function (n) { sq = n; drawSq(); }, { small: true })); };
    drawSq();
    p.appendChild(h('div', { class: 'cs-form' }, nm, sqBox));
    p.appendChild(CS.slipEditor(host, H, { phase: phase, org: D.title + '賽馬會', submitText: '已收現金，登記這張', onSubmit: function (s) {
      s.k = 'slip'; s.code = csCode(6); s.paper = { name: nm.value.trim().slice(0, 20) || '紙本', sq: sq };
      put(s); host.toast('已登記 ' + s.code + '：收 ' + csMoney(csHorseTotal(s)) + '，請在紙本單寫上單號');
      found = s.code; nm.value = '';
    } }));
    body.appendChild(p);
  }
  function look(code) {
    code = String(code || '').trim().toUpperCase();
    if (!code) return;
    found = code;
    // 學員剛送出的單可能還在路上：找不到就再查兩次（3 秒、8 秒後）
    var tries = 0, again = function () {
      return load().then(function () {
        if (slips()[code] || found !== code) return;
        if (++tries <= 2) { setTimeout(again, tries === 1 ? 3000 : 5000); return; }
        host.toast('找不到單號 ' + code + '（請學員確認手機上的單號，或稍等再查）', true);
      });
    };
    again();
  }
  function slipAction(code) {
    var s = slips()[code], c = h('div', { class: 'card cs-card cs-found' });
    if (!s) { c.appendChild(h('div', { class: 'cs-note warn' }, '🔎 查詢單號 ' + code + '…（找不到的話，學員的單可能還沒送到）')); return c; }
    var ph = phase(s.race), res = (cur().res || {})[s.race], btns = h('div', { class: 'cs-row wrap' }), stt = h('div', { class: 'cs-big' });
    if (!s.paid) {
      stt.textContent = '💵 未付款：收 ' + csMoney(csHorseTotal(s));
      if (ph === 'open') btns.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function () { put({ k: 'pay', code: code }); host.toast(code + ' 已收款 ' + csMoney(csHorseTotal(s))); } }, '已收 ' + csMoney(csHorseTotal(s)) + '，確認'));
      else stt.textContent = '⛔ 第 ' + s.race + ' 場已截止，這張沒付款，不能收';
    } else if (!res || !res.length) {
      stt.textContent = '✅ 已付款（' + (s.paidBy || s.paperBy || '') + ' ' + csHm(s.paidAt || s.t) + '），等比賽';
      btns.appendChild(h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '取消收款？', '單號 ' + code + ' 改回未付款（要退 ' + csMoney(csHorseTotal(s)) + ' 現金）。', '取消收款', function () { put({ k: 'void', ref: s.payId }); }); } }, '取消收款（退錢）'));
    } else {
      var amt = settle(s.race).pay[code] || 0;
      if (s.cashed !== undefined) stt.textContent = '✔ 已派彩 ' + csMoney(s.cashed) + '（' + (s.cashBy || '') + '）';
      else if (amt > 0) { stt.textContent = '🎉 中獎！派彩 ' + csMoney(amt); btns.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function () { put({ k: 'cash', code: code, amt: amt }); host.fx.sound('ok'); host.toast(code + ' 已派彩 ' + csMoney(amt)); } }, '已付 ' + csMoney(amt) + '，確認')); }
      else stt.textContent = '沒中（名次 ' + res.slice(0, 3).join('－') + '）';
    }
    c.appendChild(stt);
    c.appendChild(CS.slipCard(host, H, s, { who: true }));
    c.appendChild(btns);
    return c;
  }
  function race() {
    var c0 = cur();
    for (var n = 1; n <= H.races; n++) (function (n) {
      var ph = phase(n), res = (c0.res || {})[n] || [], S = settle(n), card = h('div', { class: 'card cs-card' });
      card.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '第 ' + n + ' 場'), h('span', { class: 'cs-phase ' + (ph === 'open' ? 'open' : ph === 'done' ? 'draw' : 'closed') }, ph === 'open' ? '收注中' : ph === 'done' ? '已公布名次' : '已截止')));
      card.appendChild(h('div', { class: 'cs-kpis' }, Object.keys(CS_HT).filter(function (t) { return H.types.indexOf(t) >= 0; }).map(function (t) { return h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, CS_HT[t].t), h('b', null, csMoney(S.pool[t]))); }), h('div', { class: 'cs-kpi big' }, h('div', { class: 'small' }, '收注合計'), h('b', null, csMoney(S.stake)))));
      var row = h('div', { class: 'cs-row wrap' });
      if (ph === 'open') row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { setPh(n, 'closed'); } }, '⏸ 截止收注'));
      if (ph === 'closed') row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { setPh(n, 'open'); } }, '▶ 重新收注'));
      if (ph !== 'done') row.appendChild(h('button', { class: 'btn primary', type: 'button', onclick: function () { resultForm(n); } }, '🏁 輸入名次'));
      else row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { resultForm(n); } }, '改名次'));
      card.appendChild(row);
      if (res.length) {
        card.appendChild(h('div', { class: 'cs-podium' }, res.slice(0, 3).map(function (no, i) { var x = H.horses.filter(function (y) { return y.no === no; })[0] || {}; return h('div', { class: 'cs-pod p' + (i + 1) }, h('b', null, ['🥇', '🥈', '🥉'][i]), h('div', null, no + ' 號 ' + (x.name || ''))); })));
        card.appendChild(h('div', { class: 'small' }, '連贏派彩 ' + S.div.qin + ' 倍、三重彩派彩 ' + S.div.tri + ' 倍（每 $1）・應派彩合計 ' + csMoney(S.payout) + '・莊家' + (S.stake - S.payout >= 0 ? '賺 ' : '賠 ') + csMoney(Math.abs(S.stake - S.payout))));
      }
      body.appendChild(card);
    })(n);
    body.appendChild(h('div', { class: 'small muted', style: { padding: '0 4px' } }, '截止收注後學員不能再送新單，櫃檯也不能再收款；名次公布後學員手機會顯示有沒有中、櫃檯掃單可以派彩。'));
  }
  function setPh(n, ph) { var c = cur(), p = Object.assign({}, c.ph || {}); p[n] = ph; stage.set(Object.assign({}, c, { cur: n, ph: p })); }
  function resultForm(n) {
    var order = ((cur().res || {})[n] || []).slice(), b = h('div', { class: 'cs-form' }), ol = h('div', { class: 'cs-order' }), grid = h('div', { class: 'cs-marks' });
    var draw = function () {
      clear(ol); clear(grid);
      ol.appendChild(h('div', { class: 'small' }, '依序點：第一名、第二名、第三名…（至少前三名）'));
      ol.appendChild(h('div', { class: 'cs-order-l' }, order.map(function (no, i) { var x = H.horses.filter(function (y) { return y.no === no; })[0]; return h('span', { class: 'cs-ord' }, (i + 1) + '. ' + no + ' 號 ' + (x ? x.name : '')); })));
      H.horses.forEach(function (x) { grid.appendChild(h('button', { type: 'button', class: 'cs-mark wide' + (order.indexOf(x.no) >= 0 ? ' on' : ''), onclick: function () { var p = order.indexOf(x.no); if (p >= 0) order.splice(p, 1); else order.push(x.no); draw(); } }, x.no + ' ' + x.name)); });
    };
    draw(); b.appendChild(ol); b.appendChild(grid);
    host.modal({ title: '第 ' + n + ' 場名次', body: b, actions: [{ text: '取消' }, { text: '公布名次', cls: 'primary', onClick: function () {
      if (order.length < Math.min(3, H.horses.length)) { host.toast('至少選前三名', true); return false; }
      var c = cur(), p = Object.assign({}, c.ph || {}), r = Object.assign({}, c.res || {}), dv = Object.assign({}, c.div || {});
      p[n] = 'done'; r[n] = order;
      var all = slips(), paid = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; });
      dv[n] = csHorseSettle(paid, order, H).div;
      stage.set(Object.assign({}, c, { cur: n, ph: p, res: r, div: dv }));
      host.toast('第 ' + n + ' 場名次已公布');
      return true;
    } }] });
  }
  function list() {
    var all = slips(), c = h('div', { class: 'card cs-card' }), q = h('input', { class: 'input', placeholder: '搜尋單號、姓名' }), l = h('div', { class: 'cs-list' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '📋 所有投注單'), h('button', { class: 'btn sm ghost', type: 'button', onclick: load }, '↻')));
    var arr = Object.keys(all).map(function (k) { return all[k]; }).sort(function (a, b) { return b.t - a.t; });
    var sum = { paid: 0, unpaid: 0, cash: 0 };
    arr.forEach(function (s) { if (s.paid) sum.paid += csHorseTotal(s); else sum.unpaid++; if (s.cashed) sum.cash += s.cashed; });
    c.appendChild(h('div', { class: 'cs-kpis' }, h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '已收注'), h('b', null, csMoney(sum.paid))), h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '已派彩'), h('b', null, csMoney(sum.cash))), h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '沒付款的單'), h('b', null, String(sum.unpaid)))));
    var d = function () {
      clear(l); var s0 = q.value.trim().toUpperCase();
      arr.filter(function (s) { return !s0 || s.code.indexOf(s0) >= 0 || String(s.name || '').toUpperCase().indexOf(s0) >= 0; }).slice(0, 200).forEach(function (s) {
        l.appendChild(h('div', { class: 'cs-tx', onclick: function () { mode = 'desk'; found = s.code; host.save('hmode', 'desk'); [].forEach.call(seg.children, function (b, i) { b.classList.toggle('on', i === 0); }); render(true); } },
          h('div', { class: 'grow' }, h('b', null, s.code), '　第 ' + s.race + ' 場 ' + CS_HT[s.type].t + '　' + csHorseSelText(s, H), h('div', { class: 'small muted' }, (s.name || '') + (s.squad ? '（' + csSq(s.squad) + '）' : '') + (s.paper ? '・📝紙本' : '') + '・' + csMoney(csHorseTotal(s)))),
          h('span', { class: 'cs-pill' + (s.cashed !== undefined ? ' ok' : s.paid ? '' : ' warn') }, s.cashed !== undefined ? '已派彩' : s.paid ? '已付款' : '未付款')));
      });
    };
    q.addEventListener('input', d); c.appendChild(q); c.appendChild(l); d();
    body.appendChild(c);
  }
  load();
  var s1 = host.every(15000, load), s2 = host.every(2000, function () { render(false); });
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 投影：彩池與賽果 ---------------- */
CS.horseShow = function (el, host, D) {
  var h = host.h, H = csHorseCfg(host.data), stage = host.stage('horse', { watch: true }), pitems = [], witems = [], last = '';
  var title = h('div', { class: 'cs-s-title' }), main = h('div', { class: 'cs-s-horse' });
  el.appendChild(title); el.appendChild(main);
  function load() { Promise.all([host.inbox(host.ch('in-horse'), 0), host.inbox(host.ch('w-horse'), 0)]).then(function (r) { pitems = r[0].items || []; witems = r[1].items || []; last = ''; }, function () {}); }
  function render() {
    var c = stage.get() || { cur: 1 }, n = c.cur || 1, ph = (c.ph || {})[n] || 'open', res = (c.res || {})[n] || [], all = csHorseSlips(pitems, witems);
    var paid = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; }), S = csHorseSettle(paid, res, H, (c.div || {})[n]);
    var sig = JSON.stringify([c, paid.length, S.stake]);
    if (sig === last) return; last = sig;
    title.textContent = '🐎 ' + D.title + '賽馬會・第 ' + n + ' 場　' + (ph === 'open' ? '收注中' : ph === 'done' ? '賽果' : '停止收注');
    clear(main);
    var by = {}; paid.forEach(function (s) { if (s.type === 'win') csHorseCombos(s).forEach(function (cb) { by[cb[0]] = (by[cb[0]] || 0) + Number(s.unit); }); });
    var tb = h('div', { class: 'cs-s-hlist' });
    H.horses.forEach(function (x) {
      var pos = res.indexOf(x.no);
      tb.appendChild(h('div', { class: 'cs-s-hr' + (pos >= 0 && pos < 3 ? ' p' + (pos + 1) : '') }, h('span', { class: 'cs-s-hno' }, String(x.no)), h('span', { class: 'cs-s-hn' }, x.name), h('span', null, '獨贏 ' + x.win), h('span', null, '位置 ' + x.place), h('span', { class: 'cs-s-hp' }, '獨贏彩池 ' + csMoney(by[x.no] || 0)), pos >= 0 && pos < 3 ? h('b', { class: 'cs-s-hpos' }, ['🥇', '🥈', '🥉'][pos]) : null));
    });
    main.appendChild(tb);
    main.appendChild(h('div', { class: 'cs-s-pools' }, H.types.map(function (t) { return h('div', { class: 'cs-s-pool', style: { '--sc': CS_HT[t].col } }, h('div', null, CS_HT[t].t), h('b', null, csMoney(S.pool[t])), (t === 'qin' || t === 'tri') && res.length ? h('small', null, '派彩 ' + S.div[t] + ' 倍') : null); })));
  }
  load();
  var s1 = host.every(500, render), s2 = host.every(10000, load);
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 列印：四種空白投注單 ---------------- */
CS.horsePrint = function (el, host, D) {
  var h = host.h, H = csHorseCfg(host.data);
  document.body.classList.add('cs-printing');
  el.appendChild(h('div', { class: 'cs-print-bar' }, h('b', null, '🖨 空白賭馬單'), h('span', { class: 'small' }, '一張 A4 印四張（獨贏、位置、連贏、三重彩），裁開使用。櫃檯收錢後在「代填紙本單」輸入，把系統給的單號寫在右上角。'), h('button', { class: 'btn primary', type: 'button', onclick: function () { window.print(); } }, '列印')));
  var page = h('div', { class: 'cs-print' });
  H.types.forEach(function (t) {
    var T = CS_HT[t], s = h('div', { class: 'cs-pslip t-' + t, style: { '--sc': T.col } });
    s.appendChild(h('div', { class: 'cs-slip-hd' }, h('div', { class: 'cs-slip-org' }, D.title + '賽馬會'), h('div', { class: 'cs-slip-ty' }, h('b', null, T.t), h('span', null, T.en)), h('div', { class: 'cs-pno' }, '單號 ________')));
    s.appendChild(h('div', { class: 'cs-slip-d' }, T.d + '。用筆塗滿 ▮'));
    var rr = h('div', { class: 'cs-prow' }, h('span', { class: 'cs-slip-lbl' }, '場次'));
    for (var i = 1; i <= H.races; i++) rr.appendChild(h('span', { class: 'cs-pbox' }, String(i)));
    s.appendChild(rr);
    var g = h('div', { class: 'cs-pgrid' + (t === 'tri' ? ' tri' : '') });
    if (t === 'tri') g.appendChild(h('div', { class: 'cs-prow hd' }, h('span', { class: 'cs-pnm' }), h('span', { class: 'cs-pcol' }, '一'), h('span', { class: 'cs-pcol' }, '二'), h('span', { class: 'cs-pcol' }, '三')));
    H.horses.forEach(function (x) {
      var r = h('div', { class: 'cs-prow' }, h('span', { class: 'cs-pnm' }, x.no + ' ' + x.name + (t === 'win' ? '（' + x.win + '）' : t === 'place' ? '（' + x.place + '）' : '')));
      (t === 'tri' ? [1, 2, 3] : [1]).forEach(function () { r.appendChild(h('span', { class: 'cs-pbox' })); });
      g.appendChild(r);
    });
    s.appendChild(g);
    var am = h('div', { class: 'cs-prow' }, h('span', { class: 'cs-slip-lbl' }, '每注'));
    [1, 2, 5, 10, 20].forEach(function (k) { am.appendChild(h('span', { class: 'cs-pbox wide' }, '$' + k * H.unit)); });
    s.appendChild(am);
    s.appendChild(h('div', { class: 'cs-pfoot' }, h('span', null, '姓名＿＿＿＿＿　小隊＿＿'), h('span', null, '合計 $＿＿＿＿')));
    page.appendChild(s);
  });
  el.appendChild(page);
};
