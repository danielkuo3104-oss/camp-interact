/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 賭馬單：只做投注單（比賽是現場演的劇本）。預設只有「前三名預測」（猜中幾匹、名次對幾個分開算）；也可以打開獨贏／位置／連贏／三重彩：
 *   獨贏（第一名）、位置（前三名）、連贏（前兩名、不管順序）、三重彩（前三名、順序要對）。可以複式（多選幾匹，自動算幾注）。
 *   學員在手機填單 → 產生單號與 QR → 到櫃檯付紙鈔，櫃檯掃碼確認收款（沒付款的單不算）→ 主控輸入名次 → 櫃檯掃同一張單派彩。
 *   獨贏、位置用固定賠率（後台每匹馬可改）；連贏、三重彩預設用彩池（付款的錢扣掉抽成後，中獎的人照注數分），也可以改固定賠率。
 * 資料：
 *   學員的單  收件 in-horse：{ k:'slip', code, race, type, sel, legs, unit }
 *   櫃檯      收件 w-horse：{ k:'pay', code }｜{ k:'cash', code, amt }｜{ k:'slip', …, paper:{name,sq} }（代填紙本，直接算已付款）｜{ k:'void', ref }
 *   賽事      host.stage('horse')：{ cur: 場次, ph: { 1:'open'|'closed'|'done' }, cl: { 1:截止時間 }, res: { 1:[名次…] }, div: { 1:{ qin, tri } } }
 */
var CS_HT = {
  top3: { t: '前三名', en: 'TOP 3', d: '照順序選第一、二、三名：「猜中幾匹」和「名次對幾個」分開算獎金，加起來領', col: '#a0362e', need: 3 },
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
  var types = String(data.horseTypes || 'top3').split(/[,，\s]+/).filter(function (x) { return CS_HT[x]; });
  // 名次獎金（選填）：一行一輪「第一名倍數, 第二名倍數, …」，只寫一行＝每輪一樣；有填的話「押馬」單照名次派彩（不用個別賠率）
  var tbl = function (v) { return /不用|off/i.test(String(v || '')) ? [] : csLines(v || '').map(function (l) { return l.replace(/^[^:：]*[:：]/, '').split(/[,，、\s]+/).filter(String).map(function (x) { return Math.max(0, csNum(x.replace(/[x×倍]/gi, ''), 0)); }).slice(0, 14); }).filter(function (a) { return a.length; }); };
  var pays = tbl(data.horsePays);
  var HT = {}; Object.keys(CS_HT).forEach(function (k) { HT[k] = CS_HT[k]; });
  if (pays.length) HT.win = Object.assign({}, CS_HT.win, { t: '押馬', en: 'PICK', d: '選一匹（可多選），照跑出來的名次領獎金' });
  // 前三名預測：猜中幾匹（不管順序）／名次對幾個，各一張倍數表（一行一場，只寫一行＝每場一樣）
  // 前三名預測的獎金是「一張單」拿多少錢（不用選下注金額，每張單固定 horseUnit 元）
  var hitPays = tbl(data.horseHitPays === undefined ? '100, 200, 400' : data.horseHitPays), exactPays = tbl(data.horseExactPays === undefined ? '100, 200, 500' : data.horseExactPays);
  return { free: data.horseFree !== false && String(data.horseFree) !== 'false', horses: horses, HT: HT, pays: pays, rank: pays.length > 0, hitPays: hitPays, exactPays: exactPays, races: csInt(data.horseRaces, 2, 1, 20), unit: csInt(data.horseUnit, 100, 1, 100000), max: csInt(data.horseMax, 3000, 0, 1e7), take: Math.max(0, Math.min(90, csNum(data.horseTake, 20))),
    placeN: csInt(data.horsePlaceN, 3, 1, 4), qinOdds: csNum(data.horseQinOdds, 0), triOdds: csNum(data.horseTriOdds, 0), types: types.length ? types : ['top3'] };
}
/** 一張單有幾注（複式自動展開） */
function csHorseTbl(T, race) { return T.length ? T[Math.min(T.length, Math.max(1, race || 1)) - 1] : []; }
/** 前三名預測對了多少：hit＝選的三匹有幾匹在前三名（不管順序），exact＝幾個名次完全對 */
function csHorseTop3(s, res) {
  var r = (res || []).map(Number).slice(0, 3), L = (s.legs || []).map(function (l) { return Number((l || [])[0]); }), hit = 0, exact = 0;
  L.forEach(function (no, i) { if (r.indexOf(no) >= 0) hit++; if (r[i] === no) exact++; });
  return { hit: hit, exact: exact };
}
function csHorseTop3Text(H, race) {
  var f = function (T, w) { return csHorseTbl(T, race).map(function (m, i) { return m > 0 ? w + (i + 1) + ' ' + csMoney(m) : ''; }).filter(String).join('、'); };
  return '猜中：' + (f(H.hitPays, '') ? f(H.hitPays, '中') .replace(/中(\d)/g, '中 $1 匹') : '沒有獎金') + '｜名次對：' + (f(H.exactPays, '') ? f(H.exactPays, '對').replace(/對(\d)/g, '對 $1 個') : '沒有獎金');
}
/** 第 n 輪的名次倍數（[第一名, 第二名, …]） */
function csHorsePay(H, race) { return H.pays.length ? H.pays[Math.min(H.pays.length, Math.max(1, race || 1)) - 1] : []; }
function csHorsePayText(H, race) { return csHorsePay(H, race).map(function (m, i) { return m > 0 ? '第' + (i + 1) + '名 ×' + m : ''; }).filter(String).join('、'); }
/** 名次劇本（只存在工作人員收件 w-horse，學員看不到）：{ 輪: [馬號…] } */
function csHorseScript(witems) {
  var out = {}, t = -1;
  csLive(csStaffItems(witems)).forEach(function (x) { if (x.d && x.d.k === 'script' && x.t >= t) { t = x.t; out = x.d.rounds || {}; } });
  return out;
}
function csHorseCombos(s) {
  var sel = (s.sel || []).map(Number), out = [];
  if (s.type === 'win' || s.type === 'place') sel.forEach(function (a) { out.push([a]); });
  else if (s.type === 'qin') for (var i = 0; i < sel.length; i++) for (var j = i + 1; j < sel.length; j++) out.push([sel[i], sel[j]]);
  else if (s.type === 'tri' || s.type === 'top3') {
    var L = (s.legs || []).map(function (x) { return (x || []).map(Number); });
    (L[0] || []).forEach(function (a) { (L[1] || []).forEach(function (b) { (L[2] || []).forEach(function (c) { if (a !== b && b !== c && a !== c) out.push([a, b, c]); }); }); });
  }
  return out;
}
function csHorseValid(s, H) {
  if (!s || !CS_HT[s.type] || H.types.indexOf(s.type) < 0) return '不支援的投注方式';
  if (!(s.race >= 1 && s.race <= H.races)) return '場次不對';
  var nos = H.horses.map(function (x) { return x.no; }), bad = function (a) { return !Array.isArray(a) || a.some(function (x) { return nos.indexOf(Number(x)) < 0; }); };
  if (s.type === 'top3' && (!Array.isArray(s.legs) || s.legs.some(function (l) { return !Array.isArray(l) || l.length > 1; }))) return '每個名次只能選一匹';
  if (s.type === 'tri' || s.type === 'top3' ? (!Array.isArray(s.legs) || s.legs.length !== 3 || s.legs.some(bad)) : bad(s.sel)) return '選的馬不對';
  var u = Number(s.unit);
  if (!(u >= H.unit) || u % H.unit) return '每注金額要是 ' + H.unit + ' 的倍數';
  var n = csHorseCombos(s).length;
  if (!n) return s.type === 'qin' ? '連贏至少選兩匹' : s.type === 'tri' ? '三重彩第一、二、三名都要選，而且不能同一匹' : s.type === 'top3' ? '第一、二、三名各選一匹，不能重複' : '至少選一匹';
  if (H.max && n * u > H.max) return '一張單最多 ' + csMoney(H.max) + '（現在 ' + csMoney(n * u) + '）';
  return '';
}
function csHorseTotal(s) { return csHorseCombos(s).length * Number(s.unit || 0); }
function csHorseSelText(s, H) {
  var nm = function (n) { return n + ' 號'; };
  if (s.type === 'tri' || s.type === 'top3') return (s.legs || []).map(function (l, i) { return ['一', '二', '三'][i] + '：' + (l || []).map(nm).join('、'); }).join('　');
  return (s.sel || []).map(nm).join('、');
}
/**
 * 一場的彩池、派彩：slips＝已付款的單（[{ code, type, sel, legs, unit }]），res＝名次（馬號，第一名在前）；fixDiv＝已公布的連贏／三重彩派彩（學員手機只有自己的單，用公布的）
 * 回傳 { pool: {win,place,qin,tri}, div: {qin,tri}, pay: { code: 金額 }, stake, payout }
 */
function csHorseSettle(slips, res, H, fixDiv) {
  var pool = { top3: 0, win: 0, place: 0, qin: 0, tri: 0 }, winStake = { qin: 0, tri: 0 }, pay = {}, out = { pool: pool, div: { qin: 0, tri: 0 }, pay: pay, stake: 0, payout: 0 };
  var r = (res || []).map(Number), top2 = r.slice(0, 2), hit = function (type, c, race) {
    if (type === 'win') return H.rank ? r.indexOf(c[0]) >= 0 && csHorsePay(H, race)[r.indexOf(c[0])] > 0 : c[0] === r[0];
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
    if (s.type === 'top3') {
      var T3 = csHorseTop3(s, r);
      amt = Math.round((csHorseTbl(H.hitPays, s.race)[T3.hit - 1] || 0) + (csHorseTbl(H.exactPays, s.race)[T3.exact - 1] || 0));
      pay[s.code] = amt; out.payout += amt; return;
    }
    csHorseCombos(s).forEach(function (c) {
      if (!hit(s.type, c, s.race)) return;
      var m = s.type === 'win' ? (H.rank ? csHorsePay(H, s.race)[r.indexOf(c[0])] : by[c[0]].win) : s.type === 'place' ? by[c[0]].place : out.div[s.type];
      amt += Math.floor(u * m / 10) * 10;   // 派彩取到 10 元（玩具鈔找得開）
    });
    pay[s.code] = amt; out.payout += amt;
  });
  return out;
}
/** 收件 → 所有單（含是否付款、是否派彩）。代填的紙本單直接算已付款 */
function csHorseSlips(pitems, witems, free, st) {
  var staff = csLive(csStaffItems(witems)), paid = {}, cash = {}, all = {}, cl = (st && st.cl) || {}, one = {};
  staff.forEach(function (x) { var d = x.d; if (d.k === 'pay') paid[d.code] = x; if (d.k === 'cash') cash[d.code] = x; });
  (pitems || []).forEach(function (x) { var d = x.d; if (d && d.k === 'slip' && d.code && !all[d.code]) all[d.code] = Object.assign({}, d, { t: x.t, name: x.name, squad: x.squad, c: x.c }); });
  staff.forEach(function (x) { var d = x.d; if (d.k === 'slip' && d.code && !all[d.code]) all[d.code] = Object.assign({}, d, { t: x.t, name: d.paper ? d.paper.name : x.name, squad: d.paper ? String(d.paper.sq || '') : '', c: x.c, paperBy: x.name, paidAt: x.t }); });
  Object.keys(all).sort(function (a, b) { return all[a].t - all[b].t; }).forEach(function (k) {
    var s = all[k];
    if (free && !s.paper) {
      // 活動贈送：不用付款，但每人每場只算第一張、截止後（+2 秒）才送到的不算（換手機或清掉資料再交、離線晚送的單）
      var who = s.c + '|' + s.race;
      if (cl[s.race] && s.t > cl[s.race] + 2000) s.void = '截止後才送到';
      else if (one[who] && one[who] !== k) s.void = '同一人這場已經交過';
      else { one[who] = k; s.paid = true; }
    }
    if (s.paper) { s.paid = true; s.payId = s.id; }
    else if (paid[k]) { s.paid = true; s.paidAt = paid[k].t; s.paidBy = paid[k].name; s.payId = paid[k].d.id; }
    if (cash[k]) { s.cashed = cash[k].d.amt; s.cashBy = cash[k].name; s.cashId = cash[k].d.id; }
  });
  return all;
}

/* ---------------- 投注單畫面（學員填、櫃檯代填共用） ---------------- */
CS.slipEditor = function (host, H, o) {
  // 每一場各自記住選的馬（R[場次]）；切場次不會帶過去、也不會弄丟
  var h = host.h, s = { type: o.type || H.types[0], race: o.race || 1, R: {}, unit: H.unit }, el = h('div', { class: 'cs-slipwrap' });
  function pk(n) { return s.R[n] || (s.R[n] = { sel: [], legs: [[], [], []] }); }
  function stOf(n) { var r = pk(n); return { type: s.type, race: n, sel: r.sel, legs: r.legs, unit: s.unit }; }
  function phOf(n) { return o.phase ? o.phase(n) : 'open'; }
  // 這張單要一起交的場次：multi＝所有還開放、還沒交過的場次；否則只有目前這場
  function need() { if (!o.multi) return [s.race]; var a = []; for (var i = 1; i <= H.races; i++) if (phOf(i) === 'open' && !(o.done && o.done(i))) a.push(i); return a; }
  function missOf(n) {
    var r = pk(n), one = s.type === 'top3';
    if (one) { var m = ['第一名', '第二名', '第三名'].filter(function (x, i) { return !r.legs[i].length; }); return m.length ? '還沒選：' + m.join('、') : ''; }
    if (!csHorseCombos(stOf(n)).length) return '還沒選馬';
    return csHorseValid(stOf(n), H) || '';
  }
  function filled(n) { var r = pk(n); return r.sel.length || r.legs.some(function (l) { return l.length; }); }
  function draw() {
    clear(el);
    var T = H.HT[s.type], slip = h('div', { class: 'cs-slip t-' + s.type }), cur = pk(s.race);
    slip.style.setProperty('--sc', T.col);
    // 四種單（分頁像一本一本的單）
    if (H.types.length > 1) el.appendChild(h('div', { class: 'cs-books' }, H.types.map(function (k) { return h('button', { type: 'button', class: 'cs-book t-' + k + (k === s.type ? ' on' : ''), ref: function (b) { if (b) b.style.setProperty('--sc', H.HT[k].col); }, onclick: function () { s.type = k; s.R = {}; tried = false; draw(); } }, h('b', null, H.HT[k].t), h('small', null, H.HT[k].en)); })));
    slip.appendChild(h('div', { class: 'cs-slip-hd' }, h('div', { class: 'cs-slip-org' }, o.org || '醫工賭場賽馬會'), h('div', { class: 'cs-slip-ty' }, h('b', null, T.t), h('span', null, T.en))));
    slip.appendChild(h('div', { class: 'cs-slip-d' }, T.d));
    if (H.rank && s.type === 'win') slip.appendChild(h('div', { class: 'cs-slip-pay' }, '第 ' + s.race + ' 場獎金：' + (csHorsePayText(H, s.race) || '（沒設）') + '（每 $1）'));
    // 場次
    var nd = need();
    var rr = h('div', { class: 'cs-slip-sec' }, h('div', { class: 'cs-slip-lbl' }, o.multi && nd.length > 1 ? '場次 RACE（' + nd.length + ' 場都要填）' : '場次 RACE'));
    var rb = h('div', { class: 'cs-marks' });
    for (var i = 1; i <= H.races; i++) (function (n) {
      var ph = phOf(n), dn = o.done && o.done(n), lab = ph !== 'open' ? (ph === 'done' ? '已賽' : '截止') : dn ? '已交' : o.multi ? (missOf(n) ? (filled(n) ? '未完' : '未填') : '已填') : '';
      var bad = o.multi && tried && nd.indexOf(n) >= 0 && missOf(n);
      rb.appendChild(h('button', { type: 'button', class: 'cs-mark' + (s.race === n ? ' on' : '') + (ph !== 'open' || dn ? ' off' : '') + (bad ? ' miss' : ''), onclick: function () { s.race = n; draw(); } }, String(n), lab ? h('small', null, lab) : null));
    })(i);
    rr.appendChild(rb); slip.appendChild(rr);
    // 馬
    var LEG = s.type === 'tri' || s.type === 'top3', one = s.type === 'top3';
    var cols = LEG ? [0, 1, 2] : [-1];
    var hs = h('div', { class: 'cs-slip-sec' }, h('div', { class: 'cs-slip-lbl' }, LEG ? '馬號 HORSE（第一／第二／第三名）' : '馬號 HORSE'));
    var grid = h('div', { class: 'cs-hgrid' + (LEG ? ' tri' : '') });
    if (LEG) grid.appendChild(h('div', { class: 'cs-hrow hd' }, h('span'), ['一', '二', '三'].map(function (x, i) { return h('span', { class: 'cs-hcol' + (tried && !cur.legs[i].length ? ' miss' : '') }, x); })));
    H.horses.forEach(function (x) {
      var row = h('div', { class: 'cs-hrow' }, h('span', { class: 'cs-hname' }, h('b', null, x.no), ' ', x.name, h('small', null, s.type === 'win' ? (H.rank ? '' : ' 賠 ' + x.win) : s.type === 'place' ? ' 賠 ' + x.place : '')));
      cols.forEach(function (ci) {
        var arr = ci < 0 ? cur.sel : cur.legs[ci], on = arr.indexOf(x.no) >= 0;
        row.appendChild(h('button', { type: 'button', class: 'cs-mark sm' + (on ? ' on' : ''), 'aria-label': x.no + ' 號' + (ci >= 0 ? '第' + (ci + 1) + '名' : ''), onclick: function () {
          if (one) { var was = arr[0] === x.no; cur.legs.forEach(function (l) { var q = l.indexOf(x.no); if (q >= 0) l.splice(q, 1); }); arr.length = 0; if (!was) arr.push(x.no); draw(); return; }
          var p = arr.indexOf(x.no); if (p >= 0) arr.splice(p, 1); else arr.push(x.no); arr.sort(function (a, b) { return a - b; }); draw(); } }, on ? '▮' : ''));
      });
      grid.appendChild(row);
    });
    hs.appendChild(grid); slip.appendChild(hs);
    // 不用選金額：每張單（每注）固定 H.unit 元
    var n = csHorseCombos(stOf(s.race)).length;
    if (one) slip.appendChild(h('div', { class: 'cs-slip-pay' }, '第 ' + s.race + ' 場獎金　' + csHorseTop3Text(H, s.race)));
    var pks = one ? cur.legs.map(function (l, i) { var x = H.horses.filter(function (y) { return y.no === l[0]; })[0]; return h('span', { class: 'cs-pick' + (x ? '' : ' empty') }, h('i', null, ['一', '二', '三'][i]), x ? x.no + ' ' + x.name : '未選'); }) : null;
    slip.appendChild(h('div', { class: 'cs-slip-total' }, one ? h('span', { class: 'cs-picks' }, pks) : h('span', null, n > 1 ? '複式 ' + n + ' 注 × ' + csMoney(s.unit) : n === 1 ? '1 注' : '還沒選'), h('b', null, H.free ? '免費' : csMoney((one ? 1 : n) * s.unit))));
    if (s.type === 'qin' || s.type === 'tri') slip.appendChild(h('div', { class: 'small cs-slip-note' }, (s.type === 'qin' ? H.qinOdds : H.triOdds) > 0 ? '固定賠率 ' + (s.type === 'qin' ? H.qinOdds : H.triOdds) + ' 倍' : '彩池制：所有人押的錢扣掉 ' + H.take + '% 後，中獎的人照注數平分（開完名次才知道派彩）'));
    el.appendChild(slip);
    var ph0 = phOf(s.race), dn0 = o.done && o.done(s.race), m0 = missOf(s.race);
    var others = o.multi ? nd.filter(function (x) { return x !== s.race && missOf(x); }) : [];
    var msg = !nd.length ? '每一場都交過了' : ph0 !== 'open' ? '第 ' + s.race + ' 場已截止' : dn0 ? '第 ' + s.race + ' 場已經交過了' : tried && m0 ? m0 : tried && others.length ? '第 ' + others.join('、') + ' 場還沒填完' : '';
    el.appendChild(h('div', { class: 'cs-row' }, h('span', { class: 'grow small' + (msg && tried ? ' cs-err' : ' muted') }, msg),
      h('button', { class: 'btn primary', type: 'button', disabled: o.multi ? !nd.length : ph0 !== 'open', onclick: submit }, o.submitText || (o.multi && nd.length > 1 ? '送出 ' + nd.length + ' 場投注單' : '送出投注單'))));
  }
  function submit() {
    // 送出前檢查：要交的每一場、每一格都要填；沒填完就跳到那一場、標紅、不送
    tried = true;
    var nd = need(), bad = nd.filter(function (x) { return missOf(x); });
    if (bad.length) {
      if (bad.indexOf(s.race) < 0) s.race = bad[0];
      draw(); host.fx && host.fx.buzz && host.fx.buzz();
      host.toast((nd.length > 1 ? '第 ' + s.race + ' 場' : '') + missOf(s.race) + (bad.length > 1 ? '（還有第 ' + bad.filter(function (x) { return x !== s.race; }).join('、') + ' 場）' : ''), true);
      return;
    }
    var LEG = s.type === 'tri' || s.type === 'top3', one = s.type === 'top3';
    var outs = nd.map(function (n) { var r = pk(n); return JSON.parse(JSON.stringify({ type: s.type, race: n, sel: LEG ? [] : r.sel, legs: LEG ? r.legs : undefined, unit: s.unit })); });
    var go = function () { outs.forEach(function (x) { o.onSubmit(x); delete s.R[x.race]; }); tried = false; if (o.multi) { var nx = need(); if (nx.length) s.race = nx[0]; } draw(); };
    if (!one && outs.length === 1) { go(); return; }
    var nm = function (no) { var x = H.horses.filter(function (y) { return y.no === no; })[0]; return no + ' 號 ' + (x ? x.name : ''); };
    var body = h('div', { class: 'cs-confirm3' }, outs.map(function (x) {
      return h('div', { class: 'cs-confirm-r' }, outs.length > 1 ? h('div', { class: 'cs-t' }, '第 ' + x.race + ' 場') : null,
        one ? [0, 1, 2].map(function (i) { return h('div', { class: 'cs-pick' }, h('i', null, ['一', '二', '三'][i]), nm(x.legs[i][0])); }) : h('div', { class: 'small' }, csHorseSelText(x, H)));
    }), h('p', { class: 'small muted' }, H.free ? '活動贈送，免費；送出後不能改。中獎的獎金直接存進小隊的銀行帳。' : '每張 ' + csMoney(s.unit) + '，送出後不能改；拿去櫃檯付錢才算數。'));
    CS.confirm(host, outs.length > 1 ? '確認 ' + outs.length + ' 場的預測' : '確認第 ' + outs[0].race + ' 場的預測', body, '確認送出', go);
  }
  var tried = false;
  draw();
  return el;
};
/** 一張已填好的單（小卡）：單號、QR、內容 */
CS.slipCard = function (host, H, s, o) {
  var h = host.h, T = H.HT[s.type] || {}, n = csHorseCombos(s).length;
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
  top.appendChild(h('div', { class: 'cs-t' }, '賭馬單'));
  top.appendChild(h('div', { class: 'small muted' }, H.free ? '活動贈送，免費。1. 每一場都照順序選第一、二、三名（切換場次各自記住）→ 2. 全部填好一起送出就完成，不用到櫃檯 → 3. 比完中獎的獎金會直接存進小隊的銀行帳。' : (H.types.length === 1 && H.types[0] === 'top3' ? '1. 選場次，照順序選第一、二、三名 → 2. 送出後拿到櫃檯付 ' + csMoney(H.unit) + '，櫃檯掃 QR 確認才算數 → 3. 比完到櫃檯掃同一張單領獎金。' : '1. 選一本單、填好 → 2. 拿到櫃檯付現金，櫃檯掃 QR 確認才算數 → 3. 比完到櫃檯掃同一張單領派彩。')));
  var sent = function (n) { return H.free && local.some(function (x) { return x.race === n; }); };
  ed.appendChild(CS.slipEditor(host, H, { phase: phase, multi: true, done: sent, org: D.title + '賽馬會', onSubmit: function (s) {
    s.k = 'slip'; s.code = csCode(6);
    local.push(Object.assign({ at: host.now() }, s)); host.save('slips', local.slice(-60));
    host.submit(ch, s).catch(function () {});
    host.toast(H.free ? '第 ' + s.race + ' 場投注單已送出（' + s.code + '）' : '投注單 ' + s.code + ' 已產生，拿去櫃檯付 ' + csMoney(csHorseTotal(s)));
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
        var t3 = s.type === 'top3' ? csHorseTop3(s, res) : null, t3t = t3 ? '猜中 ' + t3.hit + ' 匹、名次對 ' + t3.exact + ' 個・' : '';
        extra.appendChild(h('div', { class: amt ? 'cs-win' : 'muted' }, amt ? t3t + (H.free ? '中了 ' + csMoney(amt) + '，直接存進小隊的銀行帳' : '有付款的話可領 ' + csMoney(amt) + '（拿這張到櫃檯掃）') : '沒中・' + t3t + '名次 ' + res.slice(0, 3).join('－')));
      } else extra.appendChild(h('div', { class: 'small' }, phase(s.race) === 'open' ? (H.free ? '已送出，等比賽' : '還沒付款的話，拿去櫃檯付 ' + csMoney(csHorseTotal(s))) : '第 ' + s.race + ' 場已截止，等比賽'));
      mine.appendChild(CS.slipCard(host, H, s, { qr: !H.free && i < 3, extra: extra }));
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
  [['desk', '櫃檯', 'ticket'], ['race', '賽事主控', 'flag'], ['list', '總表', 'list']].forEach(function (x) { seg.appendChild(h('button', { type: 'button', class: 'cs-segb' + (mode === x[0] ? ' on' : ''), onclick: function () { mode = x[0]; host.save('hmode', mode); [].forEach.call(seg.children, function (b, i) { b.classList.toggle('on', i === ['desk', 'race', 'list'].indexOf(mode)); }); render(true); } }, CS.it(host, x[2], x[1]))); });
  stage.on(function () { render(true); });
  function cur() { return stage.get() || { cur: 1, ph: {}, res: {}, div: {} }; }
  function phase(n) { return (cur().ph || {})[n] || 'open'; }
  function load() { return Promise.all([host.inbox(chP, 0), host.inbox(chW, 0)]).then(function (r) { pitems = r[0].items || []; witems = r[1].items || []; render(true); }, function () {}); }
  function slips() { return csHorseSlips(pitems, witems, H.free, cur()); }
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
    if (H.free) c.appendChild(h('div', { class: 'small muted' }, '活動贈送模式：學員手機送出就算數，不用掃碼收款；要查某張單可以輸入單號。'));
    c.appendChild(h('div', { class: 'cs-t' }, CS.it(host, 'ticket', H.free ? '櫃檯：查投注單' : '櫃檯：掃投注單')));
    codeIn = h('input', { class: 'input cs-codein', placeholder: '輸入單號（6 碼）', maxlength: '8', autocapitalize: 'characters' });
    codeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') look(codeIn.value); });
    c.appendChild(h('div', { class: 'cs-row' }, H.free ? null : h('button', { class: 'btn primary', type: 'button', onclick: function () { CS.scanOrType(host, '掃投注單 QR', 'HR').then(function (code) { if (code) look(code); }); } }, CS.it(host, 'qr', '掃 QR')), codeIn, h('button', { class: 'btn', type: 'button', onclick: function () { look(codeIn.value); } }, '查')));
    body.appendChild(c);
    if (found) body.appendChild(slipAction(found));
    var p = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, CS.it(host, 'pencil', H.free ? '代填紙本單（沒手機的學員，幫他登記）' : '代填紙本單（收現金後輸入，直接算已付款）')));
    var nm = h('input', { class: 'input', placeholder: '姓名（選填）', maxlength: '20' }), sq = '', sqBox = h('div'), drawSq = function () { clear(sqBox); sqBox.appendChild(CS.squadPicker(host, D, sq, function (n) { sq = n; drawSq(); }, { small: true })); };
    drawSq();
    var hp = CS.pidInput(host, function (x) { nm.value = x.name; sq = x.squad; drawSq(); });
    p.appendChild(h('div', { class: 'cs-form' }, hp.el, nm, sqBox));
    p.appendChild(CS.slipEditor(host, H, { phase: phase, org: D.title + '賽馬會', submitText: H.free ? '登記這張' : '已收現金，登記這張', onSubmit: function (s) {
      s.k = 'slip'; s.code = csCode(6); s.paper = { name: nm.value.trim().slice(0, 20) || '紙本', sq: sq };
      put(s); host.toast(H.free ? '已登記 ' + s.code + '，請在紙本單寫上單號' : '已登記 ' + s.code + '：收 ' + csMoney(csHorseTotal(s)) + '，請在紙本單寫上單號');
      found = s.code; nm.value = ''; hp.clear();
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
    if (!s) { c.appendChild(h('div', { class: 'cs-note warn' }, '查詢單號 ' + code + '…（找不到的話，學員的單可能還沒送到）')); return c; }
    var ph = phase(s.race), res = (cur().res || {})[s.race], btns = h('div', { class: 'cs-row wrap' }), stt = h('div', { class: 'cs-big' });
    if (s.void) {
      stt.textContent = '這張不算：' + s.void;
    } else if (!s.paid) {
      stt.textContent = '未付款：收 ' + csMoney(csHorseTotal(s));
      if (ph === 'open') btns.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function (e) { if (e.currentTarget.disabled) return; e.currentTarget.disabled = true; e.currentTarget.textContent = '記錄中…'; put({ k: 'pay', code: code }); host.toast(code + ' 已收款 ' + csMoney(csHorseTotal(s))); } }, '已收 ' + csMoney(csHorseTotal(s)) + '，確認'));
      else stt.textContent = '第 ' + s.race + ' 場已截止，這張沒付款，不能收';
    } else if (H.free && (!res || !res.length)) {
      stt.textContent = '活動贈送（免費），等比賽';
    } else if (H.free) {
      var fa = settle(s.race).pay[code] || 0, f3 = s.type === 'top3' ? csHorseTop3(s, res) : null;
      stt.textContent = fa > 0 ? '中獎！' + (f3 ? '猜中 ' + f3.hit + ' 匹、名次對 ' + f3.exact + ' 個・' : '') + csMoney(fa) + ' 自動存進' + (s.squad ? csSq(s.squad) : '小隊') + '的銀行帳' : '沒中（名次 ' + res.slice(0, 3).join('－') + '）';
    } else if (!res || !res.length) {
      stt.textContent = '✓ 已付款（' + (s.paidBy || s.paperBy || '') + ' ' + csHm(s.paidAt || s.t) + '），等比賽';
      btns.appendChild(h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '取消收款？', '單號 ' + code + ' 改回未付款（要退 ' + csMoney(csHorseTotal(s)) + ' 現金）。', '取消收款', function () { put({ k: 'void', ref: s.payId }); }); } }, '取消收款（退錢）'));
    } else {
      var amt = settle(s.race).pay[code] || 0;
      if (s.cashed !== undefined) stt.textContent = '✔ 已派彩 ' + csMoney(s.cashed) + '（' + (s.cashBy || '') + '）';
      else if (amt > 0) { var d3 = s.type === 'top3' ? csHorseTop3(s, res) : null; stt.textContent = '中獎！' + (d3 ? '猜中 ' + d3.hit + ' 匹、名次對 ' + d3.exact + ' 個・' : '') + '派彩 ' + csMoney(amt); btns.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function (e) { if (e.currentTarget.disabled) return; e.currentTarget.disabled = true; e.currentTarget.textContent = '記錄中…'; put({ k: 'cash', code: code, amt: amt }); host.fx.sound('ok'); host.toast(code + ' 已派彩 ' + csMoney(amt)); } }, '已付 ' + csMoney(amt) + '，確認')); }
      else stt.textContent = '沒中（名次 ' + res.slice(0, 3).join('－') + '）';
    }
    c.appendChild(stt);
    c.appendChild(CS.slipCard(host, H, s, { who: true }));
    c.appendChild(btns);
    return c;
  }
  function race() {
    var c0 = cur(), SC = csHorseScript(witems);
    body.appendChild(scriptCard(SC));
    for (var n = 1; n <= H.races; n++) (function (n) {
      var ph = phase(n), res = (c0.res || {})[n] || [], S = settle(n), card = h('div', { class: 'card cs-card' });
      card.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '第 ' + n + ' 場'), h('span', { class: 'cs-phase ' + (ph === 'open' ? 'open' : ph === 'done' ? 'draw' : 'closed') }, ph === 'open' ? '收注中' : ph === 'done' ? '已公布名次' : '已截止')));
      card.appendChild(h('div', { class: 'cs-kpis' }, Object.keys(CS_HT).filter(function (t) { return H.types.indexOf(t) >= 0; }).map(function (t) { return h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, H.HT[t].t), h('b', null, csMoney(S.pool[t]))); }), h('div', { class: 'cs-kpi big' }, h('div', { class: 'small' }, '收注合計'), h('b', null, csMoney(S.stake)))));
      var row = h('div', { class: 'cs-row wrap' });
      if (ph === 'open') row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { setPh(n, 'closed'); } }, CS.it(host, 'pause', '截止收注')));
      if (ph === 'closed') row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { setPh(n, 'open'); } }, '▶ 重新收注'));
      if (ph !== 'done') row.appendChild(h('button', { class: 'btn primary', type: 'button', onclick: function () { resultForm(n); } }, CS.it(host, 'flag', '輸入名次')));
      else row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { resultForm(n); } }, '改名次'));
      if (ph === 'done' && H.free) row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { toBank(n, res, (c0.div || {})[n]); } }, '補送銀行'));
      card.appendChild(row);
      if (ph === 'done' && H.free) card.appendChild(h('div', { class: 'small muted' }, '活動贈送：公布名次時中獎獎金已自動存進各小隊的銀行帳（帳上，不發紙鈔）。改名次的話，已存的獎金要到銀行作廢、再按「補送銀行」。'));
      if ((SC[n] || []).length && ph !== 'done') card.appendChild(h('div', { class: 'small muted' }, '劇本：' + SC[n].join('－') + '（輸入名次時按「照劇本」自動填好）'));
      if (H.types.indexOf('top3') >= 0) card.appendChild(h('div', { class: 'small muted' }, '前三名：' + csHorseTop3Text(H, n)));
      if (H.rank) card.appendChild(h('div', { class: 'small muted' }, '押馬獎金：' + (csHorsePayText(H, n) || '（沒設）')));
      if (res.length) {
        card.appendChild(h('div', { class: 'cs-podium' }, res.slice(0, 3).map(function (no, i) { var x = H.horses.filter(function (y) { return y.no === no; })[0] || {}; return h('div', { class: 'cs-pod p' + (i + 1) }, h('b', null, ['第 1', '第 2', '第 3'][i]), h('div', null, no + ' 號 ' + (x.name || ''))); })));
        card.appendChild(h('div', { class: 'small' }, (H.types.indexOf('qin') >= 0 || H.types.indexOf('tri') >= 0 ? '連贏派彩 ' + S.div.qin + ' 倍、三重彩派彩 ' + S.div.tri + ' 倍（每 $1）・' : '') + '應派彩合計 ' + csMoney(S.payout) + '・莊家' + (S.stake - S.payout >= 0 ? '賺 ' : '賠 ') + csMoney(Math.abs(S.stake - S.payout))));
      }
      body.appendChild(card);
    })(n);
    body.appendChild(h('div', { class: 'small muted', style: { padding: '0 4px' } }, '截止收注後學員不能再送新單，櫃檯也不能再收款；名次公布後學員手機會顯示有沒有中、櫃檯掃單可以派彩。'));
  }
  var scOpen = null;
  /** 名次劇本：每輪先排好名次，只有工作人員看得到（存在 w-horse） */
  function scriptCard(SC) {
    var c = h('details', { class: 'card cs-card cs-script' }), rows = [];
    var has = Object.keys(SC).some(function (k) { return (SC[k] || []).length; });
    c.appendChild(h('summary', { class: 'cs-t' }, '名次劇本' + (has ? '（已設 ' + Object.keys(SC).filter(function (k) { return (SC[k] || []).length; }).length + ' 場）' : '（還沒設）')));
    c.appendChild(h('div', { class: 'small muted' }, '每一場先排好名次：寫馬號或名字，第一名在前，用逗號或空白隔開（例如 3, 5, 1）。只有工作人員看得到，學員手機拿不到。輸入名次時按「照劇本」就會填好。'));
    var tag = function (v) { return String(v || '').split(/[,，、\s\-－>]+/).filter(String).map(function (x) { var n = Number(x); if (n && H.horses.some(function (y) { return y.no === n; })) return n; var f = H.horses.filter(function (y) { return y.name === x; })[0]; return f ? f.no : null; }); };
    for (var n = 1; n <= H.races; n++) (function (n) {
      var inp = h('input', { class: 'input', value: (SC[n] || []).join(', '), placeholder: '第 ' + n + ' 場：例如 ' + H.horses.slice(0, 3).map(function (x) { return x.no; }).join(', ') });
      var hint = h('div', { class: 'small' }), chk = function () {
        var a = tag(inp.value), bad = a.indexOf(null) >= 0, dup = a.filter(function (x, i) { return x !== null && a.indexOf(x) !== i; }).length;
        hint.textContent = !inp.value.trim() ? '' : bad ? '注意：有不認得的馬' : dup ? '注意：有重複的馬' : a.map(function (no, i) { var x = H.horses.filter(function (y) { return y.no === no; })[0]; return (i + 1) + '. ' + x.name; }).join('　');
        hint.style.color = bad || dup ? 'var(--bad)' : '';
      };
      inp.addEventListener('input', chk); chk();
      rows.push([n, inp]);
      c.appendChild(h('div', { class: 'cs-form' }, h('b', { class: 'small' }, '第 ' + n + ' 場'), inp, hint));
    })(n);
    c.appendChild(h('div', { class: 'cs-row' }, h('button', { class: 'btn primary', type: 'button', onclick: function () {
      var out = {};
      for (var i = 0; i < rows.length; i++) {
        var a = tag(rows[i][1].value);
        if (a.indexOf(null) >= 0 || a.some(function (x, j) { return a.indexOf(x) !== j; })) { host.toast('第 ' + rows[i][0] + ' 場有不認得或重複的馬', true); return; }
        if (a.length) out[rows[i][0]] = a;
      }
      put({ k: 'script', rounds: out }); host.toast('劇本已儲存');
    } }, '儲存劇本')));
    c.open = scOpen === null ? !has : scOpen;
    c.addEventListener('toggle', function () { scOpen = c.open; });
    return c;
  }
  /** 活動贈送：中獎的單直接記到銀行（kind horse，帳上獎金、不發紙鈔）；已經送過的單號不重送 */
  function toBank(n, order, div) {
    var chB = host.ch('w-bank');
    return host.inbox(chB, 0).then(function (r) {
      var done = {};
      csLive(r.items || []).forEach(function (x) { var d = x.d || {}; if (d.k === 'tx' && d.kind === 'horse' && d.ref) done[d.ref] = 1; });
      var all = slips(), list = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; });
      var S = csHorseSettle(list, order, H, div), win = list.filter(function (s) { return (S.pay[s.code] || 0) > 0; });
      var todo = win.filter(function (s) { return !done[s.code] && s.squad; }), noSq = win.filter(function (s) { return !s.squad; }).length, sum = 0;
      return Promise.all(todo.map(function (s) { sum += S.pay[s.code]; return host.submit(chB, { k: 'tx', id: csId('h'), to: 's' + s.squad, kind: 'horse', amt: S.pay[s.code], note: '賭馬第 ' + n + ' 場・單號 ' + s.code, ref: s.code, who: s.name || '' }); })).then(function () {
        host.toast('第 ' + n + ' 場：' + todo.length + ' 張中獎單共 ' + csMoney(sum) + ' 已存進銀行' + (noSq ? '（' + noSq + ' 張沒有小隊，沒存）' : ''));
        bankDone[n] = Object.keys(done).length + todo.length; render(true);
      });
    }, function () { host.toast('連不上銀行帳，稍後按「補送銀行」', true); });
  }
  var bankDone = {};
  function setPh(n, ph) { var c = cur(), p = Object.assign({}, c.ph || {}), cl = Object.assign({}, c.cl || {}); p[n] = ph; if (ph === 'open') delete cl[n]; else if (!cl[n]) cl[n] = host.now(); stage.set(Object.assign({}, c, { cur: n, ph: p, cl: cl })); }
  function resultForm(n) {
    var order = ((cur().res || {})[n] || []).slice(), b = h('div', { class: 'cs-form' }), ol = h('div', { class: 'cs-order' }), grid = h('div', { class: 'cs-marks' });
    var draw = function () {
      clear(ol); clear(grid);
      ol.appendChild(h('div', { class: 'small' }, '依序點：第一名、第二名、第三名…（至少排到第 ' + Math.min(H.horses.length, Math.max(3, H.rank ? csHorsePay(H, n).length : 0)) + ' 名）'));
      ol.appendChild(h('div', { class: 'cs-order-l' }, order.map(function (no, i) { var x = H.horses.filter(function (y) { return y.no === no; })[0]; return h('span', { class: 'cs-ord' }, (i + 1) + '. ' + no + ' 號 ' + (x ? x.name : '')); })));
      H.horses.forEach(function (x) { grid.appendChild(h('button', { type: 'button', class: 'cs-mark wide' + (order.indexOf(x.no) >= 0 ? ' on' : ''), onclick: function () { var p = order.indexOf(x.no); if (p >= 0) order.splice(p, 1); else order.push(x.no); draw(); } }, x.no + ' ' + x.name)); });
    };
    draw(); b.appendChild(ol); b.appendChild(grid);
    var sc = csHorseScript(witems)[n] || [];
    if (sc.length) b.insertBefore(h('div', { class: 'cs-row' }, h('button', { class: 'btn sm', type: 'button', onclick: function () { order = sc.slice(); draw(); } }, '照劇本（' + sc.join('－') + '）'), h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { order = []; draw(); } }, '清空')), ol);
    host.modal({ title: '第 ' + n + ' 場名次', body: b, actions: [{ text: '取消' }, { text: '公布名次', cls: 'primary', onClick: function () {
      var need = Math.min(H.horses.length, Math.max(3, H.rank ? csHorsePay(H, n).length : 0));
      if (order.length < need) { host.toast('至少排到第 ' + need + ' 名', true); return false; }
      var c = cur(), p = Object.assign({}, c.ph || {}), r = Object.assign({}, c.res || {}), dv = Object.assign({}, c.div || {});
      p[n] = 'done'; r[n] = order;
      var cl = Object.assign({}, c.cl || {}); if (!cl[n]) cl[n] = host.now();   // 沒按截止就直接公布：公布這一刻當截止時間
      var all = csHorseSlips(pitems, witems, H.free, Object.assign({}, c, { cl: cl })), paid = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; });
      dv[n] = csHorseSettle(paid, order, H).div;
      stage.set(Object.assign({}, c, { cur: n, ph: p, res: r, div: dv, cl: cl }));
      host.toast('第 ' + n + ' 場名次已公布');
      if (H.free) toBank(n, order, dv[n]);
      return true;
    } }] });
  }
  function list() {
    var all = slips(), c = h('div', { class: 'card cs-card' }), q = h('input', { class: 'input', placeholder: '搜尋單號、姓名' }), l = h('div', { class: 'cs-list' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'list', '所有投注單')), h('button', { class: 'btn sm ghost', type: 'button', onclick: load }, '↻')));
    var arr = Object.keys(all).map(function (k) { return all[k]; }).sort(function (a, b) { return b.t - a.t; });
    var sum = { paid: 0, unpaid: 0, cash: 0 };
    arr.forEach(function (s) { if (s.paid) sum.paid += csHorseTotal(s); else sum.unpaid++; if (s.cashed) sum.cash += s.cashed; });
    c.appendChild(h('div', { class: 'cs-kpis' }, h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '已收注'), h('b', null, csMoney(sum.paid))), h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '已派彩'), h('b', null, csMoney(sum.cash))), h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '沒付款的單'), h('b', null, String(sum.unpaid)))));
    var d = function () {
      clear(l); var s0 = q.value.trim().toUpperCase();
      arr.filter(function (s) { return !s0 || s.code.indexOf(s0) >= 0 || String(s.name || '').toUpperCase().indexOf(s0) >= 0; }).slice(0, 200).forEach(function (s) {
        l.appendChild(h('div', { class: 'cs-tx', onclick: function () { mode = 'desk'; found = s.code; host.save('hmode', 'desk'); [].forEach.call(seg.children, function (b, i) { b.classList.toggle('on', i === 0); }); render(true); } },
          h('div', { class: 'grow' }, h('b', null, s.code), '　第 ' + s.race + ' 場 ' + H.HT[s.type].t + '　' + csHorseSelText(s, H), h('div', { class: 'small muted' }, (s.name || '') + (s.squad ? '（' + csSq(s.squad) + '）' : '') + (s.paper ? '・紙本' : '') + '・' + csMoney(csHorseTotal(s)))),
          h('span', { class: 'cs-pill' + (s.cashed !== undefined ? ' ok' : s.paid ? '' : ' warn') }, s.cashed !== undefined ? '已派彩' : s.paid ? '已付款' : s.void ? '不算' : '未付款')));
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
    var c = stage.get() || { cur: 1 }, n = c.cur || 1, ph = (c.ph || {})[n] || 'open', res = (c.res || {})[n] || [], all = csHorseSlips(pitems, witems, H.free, c);
    var paid = Object.keys(all).map(function (k) { return all[k]; }).filter(function (s) { return s.paid && s.race === n; }), S = csHorseSettle(paid, res, H, (c.div || {})[n]);
    var sig = JSON.stringify([c, paid.length, S.stake]);
    if (sig === last) return; last = sig;
    title.textContent = D.title + '賽馬會・第 ' + n + ' 場　' + (ph === 'open' ? '收注中' : ph === 'done' ? '賽果' : '停止收注');
    clear(main);
    var by = {}; paid.forEach(function (s) { if (s.type === 'win') csHorseCombos(s).forEach(function (cb) { by[cb[0]] = (by[cb[0]] || 0) + Number(s.unit); }); });
    var tb = h('div', { class: 'cs-s-hlist' });
    H.horses.forEach(function (x) {
      var pos = res.indexOf(x.no);
      tb.appendChild(h('div', { class: 'cs-s-hr' + (pos >= 0 && pos < 3 ? ' p' + (pos + 1) : '') }, h('span', { class: 'cs-s-hno' }, String(x.no)), h('span', { class: 'cs-s-hn' }, x.name), H.rank ? null : h('span', null, '獨贏 ' + x.win), h('span', null, '位置 ' + x.place), h('span', { class: 'cs-s-hp' }, '獨贏彩池 ' + csMoney(by[x.no] || 0)), pos >= 0 && pos < 3 ? h('b', { class: 'cs-s-hpos' }, ['第一', '第二', '第三'][pos]) : null));
    });
    main.appendChild(tb);
    if (H.types.indexOf('top3') >= 0) main.appendChild(h('div', { class: 'cs-s-pay' }, '前三名預測（每 $1）　' + csHorseTop3Text(H, n)));
    if (H.rank && H.types.indexOf('win') >= 0) main.appendChild(h('div', { class: 'cs-s-pay' }, '押馬獎金　' + csHorsePayText(H, n)));
    main.appendChild(h('div', { class: 'cs-s-pools' }, H.types.map(function (t) { return h('div', { class: 'cs-s-pool t-' + t, style: { '--sc': H.HT[t].col } }, h('div', null, H.HT[t].t), h('b', null, csMoney(S.pool[t])), (t === 'qin' || t === 'tri') && res.length ? h('small', null, '派彩 ' + S.div[t] + ' 倍') : null); })));
  }
  load();
  var s1 = host.every(500, render), s2 = host.every(10000, load);
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 列印：四種空白投注單 ---------------- */
CS.horsePrint = function (el, host, D) {
  var h = host.h, H = csHorseCfg(host.data);
  document.body.classList.add('cs-printing');
  el.appendChild(h('div', { class: 'cs-print-bar' }, h('b', null, '空白賭馬單'), h('span', { class: 'small' }, '一張 A4 印四張（' + H.types.map(function (t) { return H.HT[t].t; }).join('、') + '），裁開使用。櫃檯收錢後在「代填紙本單」輸入，把系統給的單號寫在右上角。'), h('button', { class: 'btn primary', type: 'button', onclick: function () { window.print(); } }, '列印')));
  var page = h('div', { class: 'cs-print' }), four = [];
  while (four.length < 4) four = four.concat(H.types);
  four.slice(0, Math.max(4, H.types.length)).forEach(function (t) {
    var T = H.HT[t], s = h('div', { class: 'cs-pslip t-' + t, style: { '--sc': T.col } });
    s.appendChild(h('div', { class: 'cs-slip-hd' }, h('div', { class: 'cs-slip-org' }, D.title + '賽馬會'), h('div', { class: 'cs-slip-ty' }, h('b', null, T.t), h('span', null, T.en)), h('div', { class: 'cs-pno' }, '單號 ________')));
    s.appendChild(h('div', { class: 'cs-slip-d' }, T.d + '。用筆塗滿 ▮'));
    if (t === 'top3') s.appendChild(h('div', { class: 'cs-slip-pay' }, (H.hitPays.length > 1 || H.exactPays.length > 1 ? '每場獎金不同，看賽馬投影' : csHorseTop3Text(H, 1))));
    if (H.rank && t === 'win') s.appendChild(h('div', { class: 'cs-slip-pay' }, (H.pays.length > 1 ? H.pays.map(function (a, i) { return '第' + (i + 1) + '場 ' + a.join('/'); }).join('　') + '（第一名/第二名/…倍數）' : csHorsePayText(H, 1))));
    var rr = h('div', { class: 'cs-prow' }, h('span', { class: 'cs-slip-lbl' }, '場次'));
    for (var i = 1; i <= H.races; i++) rr.appendChild(h('span', { class: 'cs-pbox' }, String(i)));
    s.appendChild(rr);
    var g = h('div', { class: 'cs-pgrid' + (t === 'tri' || t === 'top3' ? ' tri' : '') });
    if (t === 'tri' || t === 'top3') g.appendChild(h('div', { class: 'cs-prow hd' }, h('span', { class: 'cs-pnm' }), h('span', { class: 'cs-pcol' }, '一'), h('span', { class: 'cs-pcol' }, '二'), h('span', { class: 'cs-pcol' }, '三')));
    H.horses.forEach(function (x) {
      var r = h('div', { class: 'cs-prow' }, h('span', { class: 'cs-pnm' }, x.no + ' ' + x.name + (t === 'win' ? (H.rank ? '' : '（' + x.win + '）') : t === 'place' ? '（' + x.place + '）' : '')));
      (t === 'tri' || t === 'top3' ? [1, 2, 3] : [1]).forEach(function () { r.appendChild(h('span', { class: 'cs-pbox' })); });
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
