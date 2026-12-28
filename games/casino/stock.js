/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 模擬股市（小隊配股）：照企劃書的劇本（manifest data.stock，管理端可以改）。
 *   每隊一開始有 stockCap（預設 $100,000）；隊輔在關主的「配股櫃檯」幫小隊以 5% 為單位分配到各公司，合計要 100%。
 *   配股當下用當時股價換成股數，之後市值跟著股價走；主控可以在開盤後「開放調整配股」（用當下市值重新分配）。
 *   劇本 = 股票（id, name, price＝發行價, intro）＋ 依時間排好的步驟：
 *     open／final：大開盤＝先開獎上一輪的傳聞（settle），再套確定事件的倍率（event.x），再播報新的傳聞（rumors，當下不算錢）
 *     adj：盤中微調＝直接加減固定金額（add）；預設關閉（data.stockAdj），關閉時這些步驟略過、步驟重新編號
 *   股價全部從「劇本＋目前第幾步＋每則傳聞開了哪一個結果」算出來，每支手機算的一樣。
 *   狀態  host.stage('stock')：{ i: 執行到第幾步（-1＝還沒開盤）, t0: 開盤時間, ts: 這一步執行的時間（投影的股價從這時開始慢慢走到新價位）, ord: 可不可以配股（沒設＝開盤前可以）, out: { 傳聞id: 結果序號 } }
 *   投影的盤中股價（csStockLive）：上一步價位 → 這一步價位，stockDrift 秒內邊震盪邊靠近；到位後 stockJitter% 小幅跳動（收盤後不動）。結算一律用劇本價格。
 *   配股  收件 w-stock：{ k:'alloc', id, sq, a: { 股票: 百分比 }, j: 在第幾步之後下的, who }｜{ k:'void', ref }
 *   學員手機只看公司的發行價與基本資訊；股價、市值、排名看投影。
 */
function csStockCfg(data) {
  var raw = (data || {}).stock, S = raw;
  if (typeof raw === 'string') { try { S = JSON.parse(raw); } catch (e) { S = null; } }
  S = S && typeof S === 'object' ? S : {};
  var stocks = (Array.isArray(S.stocks) ? S.stocks : []).filter(function (x) { return x && x.id; }).map(function (x) { return { id: String(x.id), name: String(x.name || x.id), price: csNum(x.price, 1000), intro: String(x.intro || ''), tbd: !!x.tbd }; });
  var steps = (Array.isArray(S.steps) ? S.steps : []).map(function (x, i) {
    x = x || {};
    return { i: i, at: String(x.at || ''), title: String(x.title || '第 ' + (i + 1) + ' 步'), kind: ['open', 'adj', 'final'].indexOf(x.kind) >= 0 ? x.kind : (x.add ? 'adj' : 'open'), head: String(x.head || ''), say: String(x.say || ''),
      add: x.add || null, event: x.event || null, rumors: Array.isArray(x.rumors) ? x.rumors : [], settle: Array.isArray(x.settle) ? x.settle.map(String) : [], noBuy: !!x.noBuy };
  });
  // 盤中微調（adj）預設關閉：先略過，步驟重新編號
  var adjOn = (data || {}).stockAdj === true || (data || {}).stockAdj === 'true';
  if (!adjOn) steps = steps.filter(function (s) { return s.kind !== 'adj'; }).map(function (s, i) { s.i = i; return s; });
  var rumors = {};
  steps.forEach(function (s) { s.rumors.forEach(function (r) { if (r && r.id) rumors[r.id] = Object.assign({ from: s.i }, r, { outcomes: Array.isArray(r.outcomes) ? r.outcomes : [] }); }); });
  return { stocks: stocks, steps: steps, rumors: rumors, title: String(S.title || '清大模擬股市'), lot: csInt(S.lot, 1, 1, 1000), note: String(S.note || ''), cap: csInt((data || {}).stockCap, 100000, 1000, 1e9),
    adj: adjOn, drift: csNum((data || {}).stockDrift, 120), jit: csNum((data || {}).stockJitter, 0.5), replay: csNum((data || {}).stockReplay, 300),
    fast: Math.max(1, Math.min(10, csNum((data || {}).stockFast, 3))), hold: Math.max(6, csNum((data || {}).stockHold, 20)) };
}
/** 偏移時間「01:15」→ 分鐘 */
function csStockMin(at) { var m = String(at || '').match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
/** 執行到第 upto 步（含）之後的股價；out＝傳聞結果。回傳 { id: 價格 }，有傳聞還沒決定時那支股票 pending */
function csStockPrices(S, upto, out) {
  var p = {}, pend = {};
  S.stocks.forEach(function (x) { p[x.id] = x.price; });
  for (var i = 0; i <= upto && i < S.steps.length; i++) {
    var st = S.steps[i];
    if (st.kind === 'adj') { Object.keys(st.add || {}).forEach(function (k) { if (k in p) p[k] = p[k] + csNum(st.add[k], 0); }); }
    else {
      var x = (st.event && st.event.x) || {};
      Object.keys(x).forEach(function (k) { if (k in p) p[k] = p[k] * csNum(x[k], 1); });
      st.settle.forEach(function (rid) {
        var r = S.rumors[rid]; if (!r) return;
        var o = out && out[rid] !== undefined ? r.outcomes[out[rid]] : null;
        if (!o) { pend[r.stock] = 1; return; }
        if (r.stock in p) p[r.stock] = p[r.stock] * csNum(o.x, 1);
      });
    }
    Object.keys(p).forEach(function (k) { p[k] = Math.max(0, Math.round(p[k])); });
  }
  return { p: p, pend: pend };
}
/** 所有可能的結局（每則傳聞兩種結果全部排列）：檢查劇本用 */
function csStockPaths(S) {
  var ids = Object.keys(S.rumors), out = [];
  var n = ids.reduce(function (m, id) { return m * Math.max(1, S.rumors[id].outcomes.length); }, 1);
  for (var k = 0; k < Math.min(n, 4096); k++) {
    var o = {}, r = k;
    ids.forEach(function (id) { var L = Math.max(1, S.rumors[id].outcomes.length); o[id] = r % L; r = Math.floor(r / L); });
    out.push({ out: o, p: csStockPrices(S, S.steps.length - 1, o).p });
  }
  return out;
}
/** 配股紀錄 → 每隊依時間排好的配股 [{ a: { 股票: 百分比 }, j: 在第幾步之後下的, t, who, id }] */
function csStockAllocs(items, S) {
  var out = {};
  csLive(csStaffItems(items || [])).filter(function (x) { return x.d.k === 'alloc' && csStockAllocOk(x.d.a, S) === ''; }).sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
    var sq = String(x.d.sq); (out[sq] = out[sq] || []).push({ a: x.d.a, j: Number(x.d.j) >= 0 ? Number(x.d.j) : -1, t: x.t, who: x.d.who || x.name || '', id: x.d.id });
  });
  return out;
}
/** 配股對不對：每支 0～100、5 的倍數、合計 100；回傳錯誤字串（對＝''） */
function csStockAllocOk(a, S) {
  if (!a || typeof a !== 'object') return '沒有配股';
  var ids = S.stocks.map(function (x) { return x.id; }), sum = 0, bad = '';
  Object.keys(a).forEach(function (k) { var v = Number(a[k]); if (ids.indexOf(k) < 0) bad = '沒有這支股票'; else if (!(v >= 0 && v <= 100) || v % 5) bad = '比例要是 5% 的倍數'; else sum += v; });
  return bad || (sum !== 100 ? '合計要剛好 100%（現在 ' + sum + '%）' : '');
}
/** 一隊在第 k 步（-1＝開盤前）的市值：照最後一次（k 之前下的）配股，配股當下用當時股價換成「股數」 */
function csStockValueAt(S, list, k, out, cap, Pk) {
  if (!list || !list.length) return cap;
  var V = cap, units = null, cache = {};
  var pr = function (n) { return cache[n] || (cache[n] = n < 0 ? csStockIssue(S) : csStockPrices(S, n, out).p); };
  var val = function (u, P) { var v = u.cash; Object.keys(u.s).forEach(function (id) { v += u.s[id] * (P[id] || 0); }); return v; };
  for (var q = 0; q < list.length; q++) {
    var al = list[q], j = Math.min(al.j, k);
    if (al.j > k) break;
    var Pj = pr(j);
    if (units) V = val(units, Pj);
    units = { cash: 0, s: {} };
    Object.keys(al.a).forEach(function (id) { var amt = V * Number(al.a[id]) / 100; if (!amt) return; if (Pj[id] > 0) units.s[id] = amt / Pj[id]; else units.cash += amt; });
  }
  return units ? Math.round(val(units, Pk || pr(k))) : cap;
}
/** 主控狀態的備份（host.stage 會把每次的狀態送一份到收件 w-stock）：主控那台沒開著時，銀行／投影從這裡拿最新狀態 */
function csStockBak(items, cur) {
  var best = cur || null;
  (items || []).forEach(function (x) { var s = x.d && x.d.st; if (s && /^[wu]/.test(String(x.c)) && (!best || Number(s.v) > Number(best.v || 0))) best = s; });
  return best;
}
/** 股市狀態補齊：還沒開盤就先按「截止配股／開放配股」時，狀態只有 { ord }，沒有 i（主控畫面會當掉） */
function csStockSt(s) {
  s = s && typeof s === 'object' ? s : {};
  var i = Number(s.i);
  return Object.assign({}, s, { i: s.i === undefined || s.i === null || !isFinite(i) ? -1 : Math.floor(i), out: s.out && typeof s.out === 'object' ? s.out : {} });
}
function csStockIssue(S) { var p = {}; S.stocks.forEach(function (x) { p[x.id] = x.price; }); return p; }
/** 每支手機算的一樣的雜訊：股票 id＋時間格 → -1～1 */
function csStockNz(id, n) {
  var s = String(id) + ':' + n, h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  return ((h1 >>> 0) % 20001) / 10000 - 1;
}
var CS_STOCK_TICK = 1200;
/** 投影的盤中股價：from（上一步）→ to（這一步），執行後 drift 秒內邊震盪邊靠近；到位後 jit% 小幅跳動（final＝不動）。
 *  now＝伺服器時間；回傳 { p: { id: 價格 }, u: 0～1 走了多少 } */
function csStockLive(S, from, to, ts, now, fin) {
  var D = Math.max(0, S.drift) * 1000, u = !ts || !D ? 1 : Math.max(0, Math.min(1, (now - ts) / D)), n = Math.floor(now / CS_STOCK_TICK), e = 1 - Math.pow(1 - u, 2), o = {};
  var R = Math.max(0, S.jit) / 100 * (fin ? 1 - u : 1);
  S.stocks.forEach(function (x) {
    var a = from[x.id], b = to[x.id];
    if (a === undefined) a = b;
    if (b === undefined || x.tbd) { o[x.id] = b; return; }
    var base = a + (b - a) * e, amp = Math.min(base * 0.2, (Math.abs(b - a) * 0.12 + Math.max(a, b) * 0.01) * (1 - u)) + b * R;
    o[x.id] = u >= 1 && !R ? b : Math.max(1, Math.round(base + amp * csStockNz(x.id, n)));
  });
  return { p: o, u: u };
}
/** 現在可不可以配股：ord 沒設＝開盤前可以、開盤後不行；主控可以手動打開／關掉 */
function csStockCanOrder(S, st) {
  st = st || { i: -1 };
  if ((S.steps[st.i] || {}).kind === 'final') return { ok: false, why: '已收盤' };
  var ok = st.ord === undefined || st.ord === null ? !(st.i >= 0) : !!st.ord;
  return { ok: ok, why: ok ? '' : st.i >= 0 ? '配股已截止' : '還沒開放配股' };
}
var CS_SQ_COL = ['#e4572e', '#f2a541', '#4c9f70', '#2e86ab', '#a23b72', '#7b6d8d', '#c9a227', '#3d7b80', '#d1495b', '#6a994e'];

/** 給銀行、排名用：每隊股市損益（市值－本金） */
CS.stockWatch = function (host) {
  var S = csStockCfg(host.data);
  if (!S.stocks.length) return null;
  var stage = host.stage('stock', { watch: true }), ch = host.ch('w-stock'), A = {}, bak = null;
  var load = function () { host.inbox(ch, 0).then(function (r) { A = csStockAllocs(r.items || [], S); bak = csStockBak(r.items, null); }, function () {}); };
  load(); var s = host.every(20000, load);
  return {
    values: function () {
      var st = csStockSt(csStockBak([{ c: 'w', d: { st: stage.get() } }], bak)), o = {}, pl = csStockPlay(S, st, host.now()), i = pl ? (pl.pre ? -1 : pl.done ? S.steps.length - 1 : pl.k) : st.i;
      Object.keys(A).forEach(function (sq) { var v = csStockValueAt(S, A[sq], i, st.out, S.cap) - S.cap; if (v) o[sq] = v; });
      return Object.keys(o).length ? o : null;
    },
    stop: function () { s(); stage.stop(); }
  };
};
function csArrow(now, prev) { return now > prev ? ['up', '+' + csMoney(now - prev)] : now < prev ? ['down', '−' + csMoney(prev - now)] : ['flat', '持平']; }
/** 每家公司一個代表色（配股組成條、學員公司卡、投影股價磚的色條）：和賭場的墨綠、金色搭 */
var CS_STK_COL = ['#d4a537', '#3f8fb0', '#d0564b', '#4f9d6e', '#8a6cc0', '#e08a3c', '#3a8c8c', '#b07a5a', '#6f88c9', '#a7a24a'];
function csStkCol(S, id) { var k = 0; S.stocks.forEach(function (x, i) { if (x.id === id) k = i; }); return CS_STK_COL[k % CS_STK_COL.length]; }
/** 線條箭頭（漲／跌／持平），不用符號字元：回傳 <svg> */
var CS_ARW = { up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', flat: 'M5 12h14' };
function csArwSvg(dir, size) {
  var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', String(size || 14)); s.setAttribute('height', String(size || 14)); s.setAttribute('class', 'cs-arw'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', CS_ARW[dir] || CS_ARW.flat); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.6'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.appendChild(p); return s;
}
function csArwSet(svg, dir) { var p = svg && svg.firstChild; if (p && p.getAttribute('d') !== CS_ARW[dir]) p.setAttribute('d', CS_ARW[dir] || CS_ARW.flat); }
/** 漲跌標籤（工作人員表格用）：線條箭頭＋金額 */
function csChg(host, now, prev) { var a = csArrow(now, prev); return host.h('span', { class: 'cs-chg ' + a[0] }, csArwSvg(a[0], 13), a[1]); }
/** 配股組成條：每家公司一段（顏色＝公司代表色） */
function csAllocBar(host, S, a, cls) {
  var h = host.h, bar = h('div', { class: 'cs-mix' + (cls ? ' ' + cls : '') });
  S.stocks.forEach(function (x) { var v = Number(a && a[x.id]) || 0; if (v > 0) bar.appendChild(h('i', { style: { width: v + '%', background: csStkCol(S, x.id) }, title: x.name + ' ' + v + '%' })); });
  return bar;
}

/** 一次跑完：整段時間軸。每一步一段（第一步如果不動股價只給 0.4 段），時間軸總長 stockReplay 秒。
 *  快訊之間加速：每一步開始（插播快訊）後前 stockHold 秒照正常速度，之後沒有新消息的時段用 stockFast 倍速走完。
 *  segs 的 t0／dur 是時間軸（股價、走勢圖、刻度都照這個算）；r0／rd 是實際經過的時間。tau(實際)→時間軸、real＝實際總長。 */
function csStockPlan(S) {
  var iss = csStockIssue(S), p0 = S.steps.length ? csStockPrices(S, 0, {}).p : iss;
  var still = Object.keys(iss).every(function (k) { return p0[k] === iss[k]; });
  var w = S.steps.map(function (s, k) { return k === 0 && still ? 0.4 : 1; }), sum = w.reduce(function (a, b) { return a + b; }, 0) || 1;
  var T = Math.max(10, S.replay) * 1000, t = 0, r = 0, segs = [], fast = Math.max(1, S.fast || 1), hold = Math.max(0, S.hold || 0) * 1000;
  w.forEach(function (x, k) { var d = T * x / sum, a = Math.min(d, hold), rd = a + (d - a) / fast; segs.push({ k: k, t0: t, dur: d, hold: a, r0: r, rd: rd }); t += d; r += rd; });
  function tau(e) {
    if (!(e > 0)) return e;
    if (e >= r) return T + (e - r);   // 收盤後照正常速度
    var s = segs[0]; segs.forEach(function (g) { if (e >= g.r0) s = g; });
    var x = e - s.r0;
    return s.t0 + (x <= s.hold ? x : s.hold + (x - s.hold) * fast);
  }
  return { segs: segs, total: T, real: r, tau: tau };
}
/** 一次跑完：現在播到哪。st.run＝開始時間（伺服器時間）；回傳 null＝不是一次跑完模式 */
function csStockPlay(S, st, now) {
  if (!st || !st.run || !S.steps.length) return null;
  var P = csStockPlan(S), e = now - st.run;
  if (e < 0) return { e: e, k: -1, f: 0, pre: true, left: -e, total: P.real, plan: P, seg: null };
  var seg = P.segs[0], te = P.tau(e);
  P.segs.forEach(function (s) { if (te >= s.t0) seg = s; });
  return { e: e, k: seg.k, f: Math.min(1, (te - seg.t0) / seg.dur), done: e >= P.real, total: P.real, plan: P, seg: seg };
}
/** 一次跑完：第 n 格（每 1.2 秒一格）的即時股價。prices[k+1]＝第 k 步劇本價（prices[0]＝發行價） */
function csStockRunAt(S, plan, prices, run, n) {
  var e = n * CS_STOCK_TICK, seg = plan.segs[0];
  plan.segs.forEach(function (s) { if (e >= s.t0) seg = s; });
  var S2 = Object.assign({}, S, { drift: seg.dur * 0.7 / 1000 });
  return { k: seg.k, p: csStockLive(S2, prices[seg.k], prices[seg.k + 1], run + seg.t0, run + e, seg.k === S.steps.length - 1).p };
}

/* ---------------- 學員：公司資訊 ---------------- */
CS.stockPlayer = function (box, host, D) {
  var h = host.h, S = csStockCfg(host.data);
  // 上方：墨綠底金字的說明卡（本金＋三個步驟）
  box.appendChild(h('div', { class: 'cs-stk-hero' },
    h('div', { class: 'cs-stk-hero-t' }, h('small', null, '模擬股市'), h('b', null, S.title)),
    h('div', { class: 'cs-stk-cap' }, h('small', null, '每隊本金'), h('b', null, csMoney(S.cap))),
    h('ol', { class: 'cs-stk-how' },
      h('li', null, host.icon('users', 18), h('span', null, '隊輔到股市櫃檯，幫小隊配股')),
      h('li', null, host.icon('chart', 18), h('span', null, '以 5% 為單位分到各公司，合計 100%')),
      h('li', null, host.icon('screen', 18), h('span', null, '開盤後的股價、市值與排名看大螢幕')))));
  var c = h('div', { class: 'card cs-card' }), live = S.stocks.filter(function (x) { return !x.tbd; }).length;
  c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '上市公司'), h('span', { class: 'small muted' }, live + ' 家' + (live < S.stocks.length ? '・' + (S.stocks.length - live) + ' 家待公布' : ''))));
  var g = h('div', { class: 'cs-cos' });
  S.stocks.forEach(function (x) {
    g.appendChild(h('div', { class: 'cs-co' + (x.tbd ? ' tbd' : ''), style: { '--c': csStkCol(S, x.id) } },
      h('span', { class: 'cs-co-mk', 'aria-hidden': 'true' }, x.name.charAt(0)),
      h('div', { class: 'cs-co-tx' }, h('b', null, x.name), x.intro ? h('div', { class: 'small' }, x.intro) : null),
      h('div', { class: 'cs-co-p' }, h('small', null, '發行價 '), h('b', null, csMoney(x.price)))));
  });
  c.appendChild(g);
  box.appendChild(c);
  return null;
};
/** 已經播報過的新聞（新的在上面）：開獎、確定事件、盤中快訊、傳聞（還沒開獎的標「下次開盤揭曉」） */
CS.stockFeed = function (host, S, st) {
  var h = host.h, out = [];
  if (!st || !(st.i >= 0)) return out;
  var item = function (cls, tag, title, say, extra) { return h('div', { class: 'cs-news ' + cls }, h('div', { class: 'cs-news-hd' }, h('span', { class: 'cs-news-tag' }, tag), h('b', null, title)), say ? h('div', { class: 'small' }, say) : null, extra || null); };
  for (var i = st.i; i >= 0; i--) {
    var s = S.steps[i], items = [];
    s.settle.forEach(function (rid) { var r = S.rumors[rid], o = r && st.out && st.out[rid] !== undefined ? r.outcomes[st.out[rid]] : null; if (o) items.push(item('res' + (Number(o.x) >= 1 ? ' up' : ' down'), '開獎', (o.label || '') + (o.x ? '　×' + o.x : ''), o.say || '')); });
    if (s.event && (s.event.head || s.event.say)) items.push(item('ev', '確定', s.event.head || '', s.event.say || ''));
    if (s.kind === 'adj' && (s.head || s.say)) items.push(item('adj', '快訊', s.head, s.say));
    s.rumors.forEach(function (r) { var done = st.out && st.out[r.id] !== undefined && S.steps.slice(0, st.i + 1).some(function (x) { return x.settle.indexOf(r.id) >= 0; }); items.push(item('rum' + (done ? ' done' : ''), '傳聞', r.title || '', r.say || '', done ? null : h('div', { class: 'small cs-tagw' }, '下次開盤揭曉'))); });
    if (items.length) out.push(h('div', { class: 'cs-newsgrp' }, h('div', { class: 'cs-news-when' }, h('b', null, s.at), h('span', null, s.title)), items));
  }
  return out;
};

/* ---------------- 工作人員：配股櫃檯＋主控 ---------------- */
CS.stockPanel = function (box, host, D) {
  var h = host.h, S = csStockCfg(host.data), chW = host.ch('w-stock'), stage = host.stage('stock'), items = [], pend = [], mode = host.load('smode', 'desk'), last = '', sq = host.load('ssq', '') || '', draft = {};
  if (!S.stocks.length) { box.appendChild(h('div', { class: 'card cs-card' }, '還沒有股市劇本：到管理端「遊戲資源包」這個活動的設定填「股市劇本」。')); return null; }
  if (mode === 'trade') mode = 'desk';
  var seg = h('div', { class: 'cs-seg' }), body = h('div');
  box.appendChild(seg); box.appendChild(body);
  [['desk', '配股櫃檯', 'swap'], ['host', '主控', 'mic'], ['check', '劇本檢查', 'calc']].forEach(function (x, k) { seg.appendChild(h('button', { type: 'button', class: 'cs-segb' + (mode === x[0] ? ' on' : ''), onclick: function () { mode = x[0]; host.save('smode', mode); [].forEach.call(seg.children, function (b, j) { b.classList.toggle('on', j === k); }); render(true); } }, CS.it(host, x[2], x[1]))); });
  stage.on(function () { render(true); });
  function cur() { return csStockSt(stage.get()); }
  function allocs() { return csStockAllocs(items.concat(pend), S); }
  function load() { return host.inbox(chW, 0).then(function (r) { items = r.items || []; pend = pend.filter(function (p) { return !items.some(function (x) { return x.d && x.d.id === p.d.id; }); }); render(true); }, function () {}); }
  function render(force) {
    var pl = csStockPlay(S, cur(), host.now());
    var sig = JSON.stringify([mode, cur(), items.length, pend.length, sq, draft, pl ? [pl.k, !!pl.done, !!pl.pre] : 0]);
    if (!force && sig === last) return; last = sig;
    clear(body);
    if (mode === 'desk') desk(); else if (mode === 'host') ctrl(); else check();
  }
  function allocText(a) { return S.stocks.filter(function (x) { return Number(a[x.id]); }).map(function (x) { return x.name + ' ' + a[x.id] + '%'; }).join('、'); }
  /* ---- 配股櫃檯 ---- */
  function desk() {
    var st = cur(), can = csStockCanOrder(S, st), A = allocs(), P = st.i >= 0 ? csStockPrices(S, st.i, st.out).p : csStockIssue(S);
    var nDone = csSquadList(D).filter(function (n) { return (A[String(n)] || []).length; }).length;
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'swap', '配股櫃檯')), h('span', { class: 'cs-phase ' + (can.ok ? 'open' : 'closed') }, can.ok ? '開放配股' : can.why)));
    c.appendChild(h('div', { class: 'small muted' }, '每隊本金 ' + csMoney(S.cap) + '，以 5% 為單位分配到各公司，合計要剛好 100%。' + (st.i >= 0 ? '開盤後調整＝用現在的市值、照新比例重新分配。' : '')));
    c.appendChild(h('div', { class: 'cs-lbl' }, '選小隊（已配股 ' + nDone + ' / ' + D.squads + ' 隊）'));
    var pk = CS.squadPicker(host, D, sq, function (n) { sq = String(n); host.save('ssq', sq); render(true); });
    [].forEach.call(pk.children, function (b2, k) { if ((A[String(k + 1)] || []).length) b2.classList.add('has'); });
    c.appendChild(pk);
    body.appendChild(c);
    if (sq) {
      var list = A[sq] || [], lastA = list.length ? list[list.length - 1] : null, V = csStockValueAt(S, list, st.i, st.out, S.cap);
      if (!draft[sq]) { draft[sq] = {}; S.stocks.forEach(function (x) { draft[sq][x.id] = lastA ? Number(lastA.a[x.id] || 0) : 0; }); }
      var d = draft[sq], sum = S.stocks.reduce(function (s2, x) { return s2 + (d[x.id] || 0); }, 0), base = lastA && st.i >= 0 ? V : S.cap;
      var f = h('div', { class: 'card cs-card cs-alcard' });
      f.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, csSq(sq)), lastA ? h('span', { class: 'cs-pill ok' }, '已配股・上次 ' + csHm(lastA.t) + (lastA.who ? ' ' + lastA.who : '')) : h('span', { class: 'cs-pill' }, '還沒配股')));
      f.appendChild(h('div', { class: 'cs-al-kpi' }, h('div', null, h('small', null, lastA && st.i >= 0 ? '目前市值' : '可分配'), h('b', null, csMoney(base))), lastA ? h('div', null, h('small', null, '上次配股'), csAllocBar(host, S, lastA.a, 'sm'), h('span', { class: 'small muted' }, allocText(lastA.a))) : null));
      S.stocks.forEach(function (x) {
        var v = d[x.id] || 0, set = function (n) { d[x.id] = Math.max(0, Math.min(100, n)); render(true); };
        var rng = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(v), class: 'cs-al-rng', 'aria-label': x.name + ' 比例', disabled: !can.ok });
        rng.addEventListener('change', function () { set(Number(rng.value)); });
        rng.addEventListener('input', function () { pc.textContent = rng.value + '%'; rng.style.setProperty('--v', rng.value + '%'); });
        rng.style.setProperty('--v', v + '%');
        var pc = h('b', { class: 'cs-al-pc' }, v + '%');
        f.appendChild(h('div', { class: 'cs-al' + (v ? ' on' : '') + (x.tbd ? ' tbd' : ''), style: { '--c': csStkCol(S, x.id) } },
          h('div', { class: 'cs-al-n' }, h('i', { class: 'cs-al-dot' }), h('div', null, h('b', null, x.name), h('div', { class: 'small muted' }, (st.i >= 0 ? '股價 ' : '發行價 ') + csMoney(P[x.id])))),
          h('button', { type: 'button', class: 'btn sm cs-al-m', 'aria-label': x.name + ' 減 5%', disabled: !can.ok || v <= 0, onclick: function () { set(v - 5); } }, '－'), rng,
          h('button', { type: 'button', class: 'btn sm cs-al-p', 'aria-label': x.name + ' 加 5%', disabled: !can.ok || v >= 100 || sum >= 100, onclick: function () { set(v + 5); } }, '＋'),
          pc, h('span', { class: 'cs-al-amt small' }, csMoney(Math.round(base * v / 100)))));
      });
      var ok = sum === 100;
      f.appendChild(h('div', { class: 'cs-al-sum' + (ok ? ' ok' : sum > 100 ? ' over' : '') }, csAllocBar(host, S, d, 'lg'), h('b', null, '合計 ' + sum + '%'), h('span', { class: 'small' }, ok ? '可以送出' : sum > 100 ? '超過 ' + (sum - 100) + '%' : '還差 ' + (100 - sum) + '%')));
      f.appendChild(h('div', { class: 'cs-row' },
        h('button', { type: 'button', class: 'btn ghost', disabled: !can.ok || !sum, onclick: function () { S.stocks.forEach(function (x) { d[x.id] = 0; }); render(true); } }, '全部清掉'),
        lastA ? h('button', { type: 'button', class: 'btn ghost', disabled: !can.ok, onclick: function () { S.stocks.forEach(function (x) { d[x.id] = Number(lastA.a[x.id] || 0); }); render(true); } }, '回到上次配股') : null,
        h('span', { class: 'grow' }),
        h('button', { type: 'button', class: 'btn primary', disabled: !can.ok || !ok, onclick: function () { submit(sq, d); } }, lastA ? '送出新的配股' : '送出配股')));
      body.appendChild(f);
    }
    // 各隊狀態
    var o = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '各隊配股'), h('span', { class: 'small muted' }, nDone + ' / ' + D.squads + ' 隊')));
    csSquadList(D).forEach(function (n) {
      var l = A[String(n)] || [], la = l[l.length - 1];
      o.appendChild(h('div', { class: 'cs-al-row' + (String(n) === String(sq) ? ' cur' : '') + (la ? '' : ' nil'), onclick: function () { sq = String(n); host.save('ssq', sq); render(true); } },
        h('b', null, csSq(n)), la ? csAllocBar(host, S, la.a, 'sm') : h('div', { class: 'cs-mix sm empty' }), h('span', { class: 'cs-al-txt small' + (la ? '' : ' muted') }, la ? allocText(la.a) : '還沒配股'), la ? h('b', { class: 'cs-al-v' }, csMoney(csStockValueAt(S, l, st.i, st.out, S.cap))) : h('span')));
    });
    body.appendChild(o);
  }
  function submit(n, d) {
    var a = {}; S.stocks.forEach(function (x) { if (d[x.id]) a[x.id] = d[x.id]; });
    var err = csStockAllocOk(a, S); if (err) { host.toast(err, true); return; }
    // 兩位隊輔可能同時替同一隊登記（後送到的算數）：送出前再讀一次，別人剛登記過就在確認視窗提醒
    if (submit.busy) return; submit.busy = true;
    host.inbox(chW, 0).then(function (r) { items = r.items || []; }, function () {}).then(function () { submit.busy = false; ask(n, a); });
  }
  function ask(n, a) {
    var st = cur(), l = allocs()[String(n)] || [], la = l[l.length - 1], me = host.me.name || '';
    var warn = la && la.who && la.who !== me && host.now() - la.t < 180000 ? h('div', { class: 'cs-note' }, '注意：' + csHm(la.t) + '「' + la.who + '」剛幫' + csSq(n) + '登記過（' + allocText(la.a) + '）。送出後以你這一份為準。') : null;
    CS.confirm(host, csSq(n) + ' 配股', h('div', { class: 'cs-form' }, warn, S.stocks.filter(function (x) { return a[x.id]; }).map(function (x) { return h('div', { class: 'cs-row' }, h('span', { class: 'grow' }, x.name), h('b', null, a[x.id] + '%')); })), '確認送出', function () {
      var rec = { k: 'alloc', id: csId('a'), sq: String(n), a: a, j: st.i >= 0 ? st.i : -1, who: host.me.name || undefined };
      pend.push({ t: host.now(), c: 'w-me', name: host.me.name || '我', d: rec });
      delete draft[n]; render(true);
      host.submit(chW, rec).then(function () { setTimeout(load, 800); }, function () { host.toast('網路不穩：已存在手機，連上自動送出'); });
      host.toast(csSq(n) + ' 配股已送出');
    });
  }
  /* ---- 主控 ---- */
  function ctrl() {
    var st0 = cur(), pl = csStockPlay(S, st0, host.now()), st = pl ? Object.assign({}, st0, { i: pl.done ? S.steps.length - 1 : pl.k }) : st0, i = st.i, next = S.steps[i + 1], P = csStockPrices(S, i, st.out).p, P0 = csStockPrices(S, i - 1, st.out).p, can = csStockCanOrder(S, st), A = allocs();
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'mic', '股市主控')), h('span', { class: 'cs-phase ' + (i >= 0 ? 'open' : '') }, i < 0 ? '還沒開盤' : ((S.steps[i] || {}).kind === 'final' ? '已收盤' : '開盤中'))));
    if (i >= 0 && st.t0) {
      var nm = next ? csStockMin(next.at) : null;
      c.appendChild(h('div', { class: 'small' }, '開盤時間 ' + csHm(st.t0) + (next && nm !== null ? '・下一步「' + next.title + '」預定 ' + csHm(st.t0 + nm * 60000) : '')));
    }
    // 進度條：每一步一格（走過的實心、現在這一步亮金色）
    c.appendChild(h('div', { class: 'cs-stk-steps', style: { '--n': S.steps.length } }, S.steps.map(function (s2) { return h('div', { class: 'cs-stk-st' + (s2.i < i ? ' done' : '') + (s2.i === i ? ' cur' : '') }, h('i'), h('b', null, s2.at), h('span', null, s2.title)); })));
    var done = csSquadList(D).filter(function (n) { return (A[String(n)] || []).length; }).length;
    c.appendChild(h('div', { class: 'small' + (done < D.squads && i < 0 ? ' cs-err' : '') }, '已配股 ' + done + ' / ' + D.squads + ' 隊' + (done < D.squads ? '（沒配股的隊市值維持 ' + csMoney(S.cap) + '）' : '')));
    var row = h('div', { class: 'cs-row wrap' }), mins = Math.round(csStockPlan(S).real / 6000) / 10;
    if (pl) {
      c.appendChild(h('div', { class: 'cs-runbox' }, h('b', null, pl.pre ? '倒數中，' + csHm(st0.run) + ' 開盤' : pl.done ? '已經跑完（收盤）' : '播放中：' + S.steps[pl.k].at + ' ' + S.steps[pl.k].title),
        h('div', { class: 'small muted' }, '開始 ' + csHm(st0.run) + '・預計 ' + csHm(st0.run + pl.total) + ' 收盤（約 ' + mins + ' 分鐘）。下面的台詞會跟著投影換。')));
      row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { CS.confirm(host, '重新播放？', '投影從倒數 10 秒重新跑一次，傳聞結果不變。', '重新播放', function () { stage.patch({ run: host.now() + 10000 }); }); } }, CS.it(host, 'play', '重新播放')));
      row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { CS.confirm(host, '重設回開盤前？', '股價、傳聞結果都清掉，可以重新配股、重新開始。', '重設', function () { stage.patch({ i: -1, out: {}, run: 0, ts: 0, ord: null }); }); } }, '重設回開盤前'));
    } else if (i < 0) row.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: runAll }, '▶ 開始：一次跑完（約 ' + mins + ' 分鐘）'));
    if (next && !pl) row.appendChild(h('button', { class: 'btn' + (i < 0 ? ' ghost' : ' primary big'), type: 'button', onclick: function () { runNext(next); } }, (i < 0 ? '備用：只開盤 ' : '▶ 執行：') + next.at + ' ' + next.title));
    if (i >= 0 && !pl) row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: function () { CS.confirm(host, '重設回開盤前？', '股價、傳聞結果都清掉，可以重新配股、重新開始。', '重設', function () { stage.patch({ i: -1, out: {}, run: 0, ts: 0, ord: null }); }); } }, '重設回開盤前'));
    if ((S.steps[i] || {}).kind !== 'final' && !pl) row.appendChild(can.ok ? h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ ord: false }); } }, CS.it(host, 'lock', '截止配股')) : h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ ord: true }); } }, CS.it(host, 'play', i >= 0 ? '開放調整配股' : '開放配股')));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'stock' }), target: '_blank', rel: 'noopener' }, CS.it(host, 'screen', '看板投影')));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'stock', replay: '1' }), target: '_blank', rel: 'noopener' }, CS.it(host, 'play', '投影從頭重播')));
    c.appendChild(row);
    c.appendChild(h('div', { class: 'small muted' }, pl ? '' : '「開始」：先選好每則傳聞的結果（或全部隨機），倒數 10 秒後投影從開盤一路跑到收盤，配股同時截止。「備用」是一步一步手動執行。'));
    body.appendChild(c);
    if (i >= 0) {
      var s = S.steps[i], tp = h('div', { class: 'card cs-card cs-prompt' }, h('div', { class: 'cs-t' }, CS.it(host, 'scroll', '台詞：' + s.at + ' ' + s.title)));
      s.settle.forEach(function (rid) { var r = S.rumors[rid], o = r && st.out && r.outcomes[st.out[rid]]; if (o) tp.appendChild(h('div', { class: 'cs-say res' }, h('small', null, '開獎：' + r.title + ' → ' + o.label), o.say)); });
      if (s.event) tp.appendChild(h('div', { class: 'cs-say ev' }, h('small', null, '確定事件：' + (s.event.head || '')), s.event.say || ''));
      if (s.kind === 'adj') tp.appendChild(h('div', { class: 'cs-say adj' }, h('small', null, '盤中快訊：' + s.head), s.say));
      else if (s.say) tp.appendChild(h('div', { class: 'cs-say' }, s.say));
      s.rumors.forEach(function (r) { tp.appendChild(h('div', { class: 'cs-say rum' }, h('small', null, '新傳聞（下次開盤開獎）：' + r.title), r.say)); });
      body.appendChild(tp);
    }
    var pc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '目前股價'));
    var tb = h('table', { class: 'cs-table' }, h('thead', null, h('tr', null, h('th', null, '股票'), h('th', null, '上一步'), h('th', null, '現在'), h('th', null, '漲跌'))));
    var tbd = h('tbody');
    S.stocks.forEach(function (x) { var pv = i > 0 ? P0[x.id] : x.price; tbd.appendChild(h('tr', { class: x.tbd ? 'tbd' : '' }, h('td', null, h('span', { class: 'cs-stk-nm', style: { '--c': csStkCol(S, x.id) } }, x.name)), h('td', null, csMoney(pv)), h('td', null, h('b', null, csMoney(P[x.id]))), h('td', null, csChg(host, P[x.id], pv)))); });
    tb.appendChild(tbd); pc.appendChild(tb); body.appendChild(pc);
    var hc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '各隊市值'));
    var vals = csSquadList(D).map(function (n) { return { n: n, v: csStockValueAt(S, A[String(n)], i, st.out, S.cap), l: A[String(n)] || [] }; }).sort(function (a, b) { return b.v - a.v; });
    var vmax = Math.max.apply(null, vals.map(function (r) { return r.v; }).concat([S.cap]));
    vals.forEach(function (r, k) {
      var la = r.l[r.l.length - 1], d = r.v - S.cap;
      hc.appendChild(h('div', { class: 'cs-mv-row' + (k < 3 ? ' t' + (k + 1) : '') },
        h('b', { class: 'cs-mv-rk' }, (k + 1) + '. '), h('b', { class: 'cs-mv-n' }, csSq(r.n)),
        h('div', { class: 'cs-mv-mid' }, h('span', { class: 'cs-mv-bar' }, h('i', { style: { width: Math.max(2, r.v / vmax * 100) + '%' } })), h('span', { class: 'small muted' }, la ? allocText(la.a) : '沒配股')),
        h('b', { class: 'cs-mv-v' }, csMoney(r.v)), h('span', { class: 'small cs-mv-d cs-' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat') }, d ? (d > 0 ? '+' : '－') + csMoney(Math.abs(d)) : '±0')));
    });
    body.appendChild(hc);
    var fl = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '流程'));
    S.steps.forEach(function (s2) { fl.appendChild(h('div', { class: 'cs-step' + (s2.i <= i ? ' done' : '') + (s2.i === i ? ' cur' : '') }, h('b', null, s2.at), ' ', s2.title)); });
    if (i >= 0 && !pl) fl.appendChild(h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '退回上一步？', '股價回到「' + (S.steps[i - 1] ? S.steps[i - 1].title : '開盤前') + '」，這一步開獎的傳聞結果也會清掉。只在按錯時用。', '退回', function () { var o = Object.assign({}, st.out || {}); S.steps[i].settle.forEach(function (r) { delete o[r]; }); stage.patch({ i: i - 1, out: o, ord: false, ts: 0 }); }); } }, '↩ 退回上一步'));
    body.appendChild(fl);
  }
  /** 一次跑完：先選好全部傳聞結果 */
  function runAll() {
    var b = h('div', { class: 'cs-form' }), pick = {}, rows = {};
    var ids = Object.keys(S.rumors).filter(function (rid) { return S.steps.some(function (s) { return s.settle.indexOf(rid) >= 0; }); });
    var redraw = function (rid) { [].forEach.call(rows[rid].children, function (x, k) { x.classList.toggle('on', pick[rid] === k); }); };
    var rnd = function (rid) { var a = new Uint32Array(1); crypto.getRandomValues(a); pick[rid] = a[0] % S.rumors[rid].outcomes.length; redraw(rid); };
    b.appendChild(h('p', null, '倒數 10 秒後，投影從開盤一路跑到收盤（約 ' + Math.round(csStockPlan(S).real / 6000) / 10 + ' 分鐘），配股同時截止。先決定每則傳聞的結果：'));
    b.appendChild(h('button', { type: 'button', class: 'btn sm', onclick: function () { ids.forEach(rnd); host.fx.sound('drum'); } }, CS.it(host, 'dice', '全部隨機')));
    ids.forEach(function (rid) {
      var r = S.rumors[rid], row = h('div', { class: 'cs-marks' }); rows[rid] = row;
      r.outcomes.forEach(function (o, k) { row.appendChild(h('button', { type: 'button', class: 'cs-mark wide', onclick: function () { pick[rid] = k; redraw(rid); } }, o.label + '（×' + o.x + '）')); });
      b.appendChild(h('div', { class: 'cs-lbl' }, (S.steps[r.from] || {}).at + ' 傳聞：' + r.title)); b.appendChild(row);
    });
    host.modal({ title: '▶ 一次跑完', body: b, actions: [{ text: '取消' }, { text: '開始倒數', cls: 'primary', onClick: function () {
      if (ids.some(function (rid) { return pick[rid] === undefined; })) { host.toast('每則傳聞都要選結果（或按全部隨機）', true); return false; }
      var now = host.now();
      stage.patch({ i: S.steps.length - 1, out: pick, ord: false, ts: 0, run: now + 10000, t0: now + 10000 }); host.fx.sound('drum');
      return true;
    } }] });
  }
  function runNext(next) {
    var st = cur(), out = Object.assign({}, st.out || {}), b = h('div', { class: 'cs-form' }), pick = {};
    b.appendChild(h('p', null, '執行「' + next.at + ' ' + next.title + '」：算新股價' + (next.i === 0 ? '、截止配股' : '') + (next.kind === 'final' ? '，然後收盤' : '') + '。'));
    next.settle.forEach(function (rid) {
      var r = S.rumors[rid]; if (!r) return;
      var row = h('div', { class: 'cs-marks' }), redraw = function () { [].forEach.call(row.children, function (x, k) { x.classList.toggle('on', pick[rid] === k); }); };
      r.outcomes.forEach(function (o, k) { row.appendChild(h('button', { type: 'button', class: 'cs-mark wide', onclick: function () { pick[rid] = k; redraw(); } }, o.label + '（×' + o.x + '）')); });
      row.appendChild(h('button', { type: 'button', class: 'btn sm ghost', onclick: function () { var a = new Uint32Array(1); crypto.getRandomValues(a); pick[rid] = a[0] % r.outcomes.length; redraw(); host.fx.sound('drum'); } }, CS.it(host, 'dice', '隨機')));
      b.appendChild(h('div', { class: 'cs-lbl' }, '傳聞開獎：' + r.title)); b.appendChild(row);
    });
    host.modal({ title: '▶ ' + next.title, body: b, actions: [{ text: '取消' }, { text: '執行', cls: 'primary', onClick: function () {
      var miss = next.settle.filter(function (rid) { return S.rumors[rid] && pick[rid] === undefined; });
      if (miss.length) { host.toast('每則傳聞都要選結果（或按隨機）', true); return false; }
      Object.keys(pick).forEach(function (k) { out[k] = pick[k]; });
      var p = { i: next.i, out: out, ord: false, ts: host.now() };
      if (next.i === 0 || !st.t0) p.t0 = host.now() - (csStockMin(next.at) || 0) * 60000;
      stage.patch(p); host.fx.sound('drum');
      return true;
    } }] });
  }
  /* ---- 劇本檢查 ---- */
  function check() {
    var c = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, CS.it(host, 'calc', '劇本檢查')));
    var paths = csStockPaths(S), odd = [];
    S.steps.forEach(function (s, i) { paths.forEach(function (p) { var pr = csStockPrices(S, i, p.out).p; Object.keys(pr).forEach(function (k) { if (pr[k] % 100) odd.push(s.title + ' ' + k + ' ' + pr[k]); }); }); });
    c.appendChild(h('div', { class: odd.length ? 'cs-note warn' : 'cs-note' }, odd.length ? '有不是 100 倍數的股價：' + odd.slice(0, 6).join('、') + (odd.length > 6 ? '…' : '') : '✓ 每一步、每條路徑的股價都是 100 的倍數'));
    c.appendChild(h('div', { class: 'small muted' }, '共 ' + paths.length + ' 種結局（' + Object.keys(S.rumors).length + ' 則傳聞）。每支股票最後的股價範圍：'));
    S.stocks.forEach(function (x) {
      var v = paths.map(function (p) { return p.p[x.id]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      c.appendChild(h('div', { class: 'cs-row' }, h('b', { class: 'grow' }, x.name + (x.tbd ? '（佔位）' : '')), h('span', null, csMoney(x.price) + ' → ' + csMoney(lo) + (hi !== lo ? '～' + csMoney(hi) : '')), h('span', { class: 'small muted' }, '最多 ' + (Math.round(hi / x.price * 10) / 10) + ' 倍')));
    });
    body.appendChild(c);
  }
  load();
  var s1 = host.every(15000, load), s2 = host.every(2000, function () { render(false); });
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 投影音效（Web Audio 即時合成，不用音檔） ----------------
 *   倒數嗶聲、開盤鐘、插播警報＋重擊、快訊飛入、股價跳動（很小聲，漲高跌低）、名次上升、換冠軍、下一個消息前的心跳、收盤鐘＋歡呼、背景節奏。
 *   瀏覽器規定要先點一下畫面才有聲音：投影右下角有「音效」按鈕（也記住開／關，和遊戲頁共用 ia_gfx_mute）。 */
CS.stockSfx = function (host) {
  var AC = window.AudioContext || window.webkitAudioContext, ac = null, out = null, nz = null, last = {};
  var muted = function () { try { return localStorage.getItem('ia_gfx_mute') === '1'; } catch (e) { return false; } };
  function ctx() {
    if (!AC) return null;
    if (!ac) { ac = new AC(); out = ac.createDynamicsCompressor(); var g = ac.createGain(); g.gain.value = 0.9; out.connect(g); g.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function ok() { return !muted() && ctx() && ac.state === 'running'; }
  function tone(f, at, len, type, vol, f2) {
    var T = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + len);
    g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(vol || 0.2, T + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, T + len);
    o.connect(g); g.connect(out); o.start(T); o.stop(T + len + 0.05);
  }
  function noise(at, len, vol, f0, f1, q) {
    if (!nz) { nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = nz.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var T = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = nz; s.loop = true; f.type = 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, T); if (f1) f.frequency.exponentialRampToValueAtTime(f1, T + len);
    g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(vol, T + Math.min(0.03, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, T + len);
    s.connect(f); f.connect(g); g.connect(out); s.start(T); s.stop(T + len + 0.05);
  }
  function bell(f, at, vol) { [1, 2.76, 5.4, 8.93].forEach(function (m, i) { tone(f * m, at, 2.4 / (i + 1), 'sine', vol / (i + 1)); }); }
  function boom(at, vol) { tone(90, at, 0.9, 'sine', vol || 0.5, 35); noise(at, 0.35, (vol || 0.5) * 0.4, 400, 80, 0.7); }
  var S = {
    cd: function (n) { tone(n <= 3 ? 1320 : 990, 0, 0.12, 'square', n <= 3 ? 0.12 : 0.08); if (n <= 3) tone(n <= 3 ? 660 : 495, 0, 0.18, 'sine', 0.15); },
    open: function () { boom(0, 0.5); bell(523, 0.02, 0.35); bell(784, 0.25, 0.28); },
    breaking: function () {
      boom(0, 0.6);
      for (var i = 0; i < 3; i++) { tone(988, 0.15 + i * 0.32, 0.14, 'square', 0.09); tone(740, 0.31 + i * 0.32, 0.14, 'square', 0.09); }
      noise(0, 1.2, 0.08, 3000, 300, 0.6);
    },
    line: function (up) { noise(0, 0.28, 0.12, 400, 4000, 1.2); tone(up === false ? 330 : up ? 784 : 587, 0.22, 0.18, 'triangle', 0.16); },
    tick: function (dir) { tone(dir > 0 ? 1760 : dir < 0 ? 1175 : 1480, 0, 0.035, 'sine', 0.035); },
    rise: function () { tone(784, 0, 0.1, 'triangle', 0.14); tone(1175, 0.08, 0.16, 'triangle', 0.14); },
    leader: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.07, i === 3 ? 0.5 : 0.1, 'sawtooth', 0.07); tone(f, i * 0.07, i === 3 ? 0.5 : 0.1, 'triangle', 0.12); }); },
    heart: function (n) { var v = 0.25 + (5 - n) * 0.05; tone(70, 0, 0.18, 'sine', v, 45); tone(70, 0.2, 0.16, 'sine', v * 0.7, 45); },
    close: function () { [0, 0.55, 1.1].forEach(function (a) { bell(659, a, 0.3); }); boom(1.7, 0.5); },
    cheer: function () { for (var i = 0; i < 16; i++) noise(i * 0.09 + Math.random() * 0.05, 0.25, 0.05 + Math.random() * 0.05, 1200 + Math.random() * 2500, 0, 2); [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.1 + i * 0.12, i === 4 ? 0.9 : 0.16, 'triangle', 0.18); }); },
    beat: function (lv) {
      // 一拍（1.2 秒兩下大鼓＋反拍小鈸）；lv 0～2 越接近收盤越密
      tone(120, 0, 0.22, 'sine', 0.28, 45); tone(120, 0.6, 0.22, 'sine', 0.24, 45);
      noise(0.3, 0.05, 0.05, 8000, 0, 1); noise(0.9, 0.05, 0.05, 8000, 0, 1);
      if (lv >= 1) { noise(0.15, 0.04, 0.03, 9000, 0, 1); noise(0.45, 0.04, 0.03, 9000, 0, 1); noise(0.75, 0.04, 0.03, 9000, 0, 1); noise(1.05, 0.04, 0.03, 9000, 0, 1); }
      if (lv >= 2) { tone(55, 0, 0.5, 'sawtooth', 0.05); tone(55, 0.6, 0.5, 'sawtooth', 0.05); }
    }
  };
  return {
    play: function (name, a) { var gap = { rise: 600, leader: 6000, line: 0 }[name] || 0, now = Date.now(); if (gap && now - (last[name] || 0) < gap) return; last[name] = now; try { if (ok() && S[name]) S[name](a); } catch (e) {} },
    ready: function () { return !!AC && !muted() && !!ac && ac.state === 'running'; },
    unlock: function () { try { ctx(); } catch (e) {} },
    muted: muted,
    setMuted: function (v) { try { localStorage.setItem('ia_gfx_mute', v ? '1' : ''); } catch (e) {} if (!v) this.unlock(); },
    close: function () { try { ac && ac.close(); } catch (e) {} }
  };
};

/* ---------------- 投影：小隊排名＋走勢圖＋即時股價＋快訊（會動） ----------------
 *   版面（1080p 一頁，高度用 JS 撐滿視窗）：上方標題列（看板名、進度條、狀態、模擬時鐘、下一個消息倒數）＋跑馬燈；
 *     下方三欄：左小隊排名、中市值走勢、右快訊；中右兩欄下面一排股價磚（每家公司一格，含小走勢線）。待定（tbd）的公司不上投影。
 *   一次跑完（主控按「開始」，stage.run＝開始時間）：倒數 10 秒 → 時間軸從開盤一路往前走到收盤（csStockPlan），
 *     走勢圖每 1.2 秒留一個點、每個時間點（開盤）留一條刻度；每一步開始時全螢幕插播快訊；跑馬燈即時股價；名次變動有箭頭；收盤揭曉冠軍。
 *   ?replay=1：用打開頁面的時間當開始時間，自己從頭播一次（只播到主控目前的進度）。
 *   備用的一步一步模式（沒有 run）：股價照 csStockLive 在 stockDrift 秒內邊震盪邊走到新價位，x 軸是步驟。 */
CS.stockShow = function (el, host, D) {
  var h = host.h, S = csStockCfg(host.data), stage = host.stage('stock', { watch: true }), ch = host.ch('w-stock'), A = {}, alive = true, NS = 'http://www.w3.org/2000/svg';
  var sqs = csSquadList(D), replay = host.param && host.param('replay') === '1', openAt = host.now();
  var shown = S.stocks.filter(function (x) { return !x.tbd; });   // 投影上的公司（待定的不放）
  // 測試／預覽用：網址加 &drift=秒、&jit=%、&rp=秒 蓋掉設定（正式投影不要加，不然和其他螢幕不同步）
  ['drift', 'jit', 'rp'].forEach(function (k) { var v = host.param && host.param(k); if (v != null && v !== '') S[k === 'rp' ? 'replay' : k] = csNum(v, S[k === 'rp' ? 'replay' : k]); });
  var mk = function (tag, at) { var e = document.createElementNS(NS, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, at[k]); }); return e; };

  /* ---- 骨架 ---- */
  var hd = { pill: h('span', { class: 'cs-sx-pill wait' }, h('i'), h('span', null, '')), clock: h('b', { class: 'cs-sx-clock' }, '--:--'), steps: h('div', { class: 'cs-sx-steps' }), nextN: h('span', { class: 'cs-sx-nextn' }, ''), nextT: h('b', { class: 'cs-sx-nextt' }, '') };
  var nextBox = h('div', { class: 'cs-sx-next' }, h('small', null, '下一個消息'), hd.nextN, hd.nextT);
  var head = h('div', { class: 'cs-sx-head' },
    h('div', { class: 'cs-sx-brand' }, h('small', null, host.icon('chart', 16), '交易所看板'), h('div', { class: 'cs-s-title cs-sx-title' }, S.title)),
    hd.steps,
    h('div', { class: 'cs-sx-stat' }, hd.pill, h('div', { class: 'cs-sx-clockw' }, h('small', null, '模擬時間'), hd.clock)), nextBox);
  var rank = h('div', { class: 'cs-sx-rank' }), svg = document.createElementNS(NS, 'svg'), newsBody = h('div', { class: 'cs-sx-nb' }), tiles = h('div', { class: 'cs-sx-tiles', style: { '--n': Math.max(1, shown.length) } });
  var tape = h('div', { class: 'cs-sx-tape' }), tapeIn = h('div', { class: 'cs-sx-tapein' }), over = h('div', { class: 'cs-sx-over' });
  var pan = function (cls, ic, title, body, extra) { return h('div', { class: 'cs-sx-pan ' + cls }, h('div', { class: 'cs-sx-lbl' }, h('span', { class: 'cs-sx-lblt' }, host.icon(ic, 18), title), extra || null), body); };
  el.classList.add('cs-sx');
  el.appendChild(head); el.appendChild(tape); tape.appendChild(h('span', { class: 'cs-sx-tapel' }, '即時股價')); tape.appendChild(h('div', { class: 'cs-sx-tapew' }, tapeIn));
  svg.setAttribute('class', 'cs-sx-svg'); svg.setAttribute('viewBox', '0 0 1000 520'); svg.setAttribute('preserveAspectRatio', 'none');
  el.appendChild(h('div', { class: 'cs-sx-grid' }, pan('cs-sx-rankw', 'trophy', '小隊即時排名', rank), pan('cs-sx-chart', 'chart', '小隊市值走勢', svg, h('span', { class: 'cs-sx-leg' }, h('i', { class: 'cs-sx-capk' }), '本金 ' + csMoney(S.cap))), pan('cs-sx-news', 'horn', '快訊・發生事件', newsBody), tiles));
  el.appendChild(over);
  // 高度撐滿視窗（上面可能有遊戲列、測試模式提示條）
  var fit = function () { var top = el.getBoundingClientRect().top + window.scrollY; el.style.height = Math.max(560, window.innerHeight - top) + 'px'; };
  fit(); window.addEventListener('resize', fit); setTimeout(fit, 300);
  var sfx = CS.stockSfx(host), sbtn = h('button', { type: 'button', class: 'cs-sx-snd', onclick: function () { if (!sfx.ready()) { sfx.setMuted(false); } else sfx.setMuted(true); setTimeout(sndLbl, 150); } }, '');
  function sndLbl() { var on = sfx.ready(), tx = sfx.muted() ? '音效：關（點一下打開）' : on ? '音效：開' : '點一下開啟音效'; if (sbtn.textContent !== tx) sbtn.textContent = tx; sbtn.classList.toggle('off', !on); }
  el.appendChild(sbtn); sndLbl();
  var unl = function () { if (!sfx.muted()) { sfx.unlock(); setTimeout(sndLbl, 150); } };
  document.addEventListener('pointerdown', unl); document.addEventListener('keydown', unl);
  // 排名列（位置用 transform 移，名次變了會滑過去）
  var rows = {}, RH = 100 / Math.max(1, sqs.length);
  sqs.forEach(function (n, k) {
    var col = CS_SQ_COL[k % CS_SQ_COL.length], R = { rk: -1, col: col, mvT: 0 };
    R.rkEl = h('b', { class: 'cs-sx-rk' }, ''); R.mv = h('span', { class: 'cs-sx-mv' }); R.v = h('span', { class: 'cs-sx-v' }, ''); R.d = h('span', { class: 'cs-sx-d' }, ''); R.bar = h('i', { class: 'cs-sx-bar', style: { background: col } });
    R.el = h('div', { class: 'cs-sx-row', style: { height: RH + '%', '--c': col } }, R.rkEl, h('span', { class: 'cs-sx-nm' }, h('i', { class: 'cs-sx-dot' }), csSq(n), R.mv), R.v, h('span', { class: 'cs-sx-bw' }, R.bar), R.d);
    rank.appendChild(R.el); rows[n] = R;
  });
  // 股價磚：名字、價格、漲跌標籤、小走勢線
  var tl = {}, tk = {};
  shown.forEach(function (x) {
    var sp = mk('svg', { class: 'cs-sx-spark', viewBox: '0 0 100 30', preserveAspectRatio: 'none' }), spL = mk('polyline', { fill: 'none', 'vector-effect': 'non-scaling-stroke' }), spA = mk('polygon', { class: 'a' });
    sp.appendChild(spA); sp.appendChild(spL);
    var arw = csArwSvg('flat', 14), tc = h('span', { class: 'cs-sx-tc' }, arw, h('span', null, ''));
    var t = h('div', { class: 'cs-sx-tile', style: { '--c': csStkCol(S, x.id) } }, h('div', { class: 'cs-sx-tn' }, x.name), h('div', { class: 'cs-sx-tp' }, ''), tc, sp);
    tiles.appendChild(t); tl[x.id] = { el: t, last: null, cls: '', k: null, tp: t.children[1], tc: tc, arw: arw, spL: spL, spA: spA, spK: '' };
  });
  // 跑馬燈：兩份一樣的內容接起來無限捲
  [0, 1].forEach(function () { var g = h('div', { class: 'cs-sx-tapeg' }); shown.forEach(function (x) { var a2 = csArwSvg('flat', 14), it = h('span', { class: 'cs-sx-ti' }, h('b', null, x.name), h('span', { class: 'p' }, ''), h('span', { class: 'c' }, a2, h('span', null, ''))); it.arw = a2; g.appendChild(it); (tk[x.id] = tk[x.id] || []).push(it); }); tapeIn.appendChild(g); });

  var st = { i: -1 }, target = -1, prices = [], lastSig = '', newsAt = null, yLo = 0, yHi = 0, bak = null;
  var liveN = null, live = null, liveV = {}, hist = {}, stepTrail = {};
  var lastBeat = null, samples = [], runKey = '', brkAt = null, endShown = false, cdShown = null, Sv = S;
  function cur0() { return csStockSt(csStockBak([{ c: 'w', d: { st: stage.get() } }], bak)); }
  function runOf(s) { return replay && s.i >= 0 ? openAt + 3000 : s.run || 0; }
  function rebuild() {
    var s = cur0(); st = s; target = s.i >= 0 ? s.i : -1;
    Sv = replay ? Object.assign({}, S, { steps: S.steps.slice(0, target + 1) }) : S;
    prices = []; for (var k = -1; k <= target; k++) prices.push(k < 0 ? csStockIssue(S) : csStockPrices(S, k, s.out).p);
    hist = {}; sqs.forEach(function (n) { var a = []; for (var k = -1; k <= target; k++) a.push(csStockValueAt(S, A[String(n)], k, s.out, S.cap)); hist[n] = a; });
    var rk = runOf(s) + '|' + JSON.stringify(s.out) + '|' + target + '|' + Object.keys(A).map(function (k) { return k + A[k].length; });
    if (rk !== runKey) { runKey = rk; samples = []; brkAt = null; endShown = false; newsAt = null; yHi = 0; stepTrail = {}; }
    liveN = null; buildSteps();
  }
  function loadA() { return host.inbox(ch, 0).then(function (r) { A = csStockAllocs(r.items || [], S); bak = csStockBak(r.items, null); lastSig = ''; }, function () {}); }
  function tick() {
    sndLbl();
    var s = cur0(), sig = JSON.stringify([s.i, s.out, s.ts, s.run, Object.keys(A).map(function (k) { return k + A[k].length; })]);
    if (sig !== lastSig) { var was = target; lastSig = sig; rebuild(); if (target > was && was > -2 && !runOf(st)) sfx.play('breaking'); }
  }
  /** 一次跑完：第 n 格的股價與各隊市值（算過的存起來） */
  function sample(n, plan, run) {
    if (samples[n]) return samples[n];
    var r = csStockRunAt(Sv, plan, prices, run, n), v = {};
    sqs.forEach(function (q) { v[q] = csStockValueAt(S, A[String(q)], r.k, st.out, S.cap, r.p); });
    return (samples[n] = { k: r.k, p: r.p, v: v });
  }
  var lastDraw = 0;
  function frame(ts) { if (!alive) return; if (ts - lastDraw > 90) { lastDraw = ts; try { draw(); } catch (e) { console.error(e); } } requestAnimationFrame(frame); }
  function draw() {
    var run = runOf(st);
    if (run) return drawRun(run);
    drawStep();
  }
  /* ---- 共用：標題、排名、股價磚、跑馬燈、快訊 ---- */
  function buildSteps() {
    var key = Sv.steps.map(function (s2) { return s2.at; }).join(',');
    if (hd.steps.dataset.k === key) return; hd.steps.dataset.k = key; clear(hd.steps);
    Sv.steps.forEach(function (s2) { hd.steps.appendChild(h('div', { class: 'cs-sx-st' }, h('i'), h('b', null, s2.at), h('span', null, s2.title))); });
  }
  /** q＝{ pill: wait｜on｜end, text, clock, k: 現在第幾步（-1＝開盤前）, frac: 這一步走了多少, next, left } */
  function setHead(q) {
    hd.pill.className = 'cs-sx-pill ' + q.pill; if (hd.pill.lastChild.textContent !== q.text) hd.pill.lastChild.textContent = q.text;
    if (hd.clock.textContent !== (q.clock || '--:--')) hd.clock.textContent = q.clock || '--:--';
    [].forEach.call(hd.steps.children, function (c, j) { var cls = 'cs-sx-st' + (j < q.k || (j === q.k && q.pill === 'end') ? ' done' : '') + (j === q.k && q.pill !== 'end' ? ' cur' : ''); if (c.className !== cls) c.className = cls; c.style.setProperty('--f', j === q.k ? Math.round((q.frac || 0) * 100) + '%' : j < q.k ? '100%' : '0%'); });
    nextBox.classList.toggle('off', !q.next);
    if (hd.nextN.textContent !== (q.next || '')) hd.nextN.textContent = q.next || (q.pill === 'end' ? '已收盤' : '');
    if (hd.nextT.textContent !== (q.left || '')) hd.nextT.textContent = q.left || '';
    nextBox.classList.toggle('soon', !!q.soon);
  }
  function setRank(vAt) {
    var vals = sqs.map(function (n) { return { n: n, v: vAt(n) }; }).sort(function (a, b) { return b.v - a.v || a.n - b.n; });
    var vmax = Math.max.apply(null, vals.map(function (r) { return r.v; }).concat([S.cap])), now = Date.now();
    vals.forEach(function (r, k) {
      var R = rows[r.n], d = r.v - S.cap;
      if (R.rk !== k) {
        if (R.rk >= 0 && k < R.rk) { if (k === 0) sfx.play('leader'); else if (k < 3) sfx.play('rise'); clear(R.mv); R.mv.appendChild(csArwSvg('up', 14)); R.mv.appendChild(document.createTextNode(String(R.rk - k))); R.mv.className = 'cs-sx-mv up'; R.mvT = now + 2500; R.el.classList.remove('rise'); void R.el.offsetWidth; R.el.classList.add('rise'); }
        else if (R.rk >= 0 && k > R.rk) { clear(R.mv); R.mv.appendChild(csArwSvg('down', 14)); R.mv.appendChild(document.createTextNode(String(k - R.rk))); R.mv.className = 'cs-sx-mv down'; R.mvT = now + 2500; }
        R.rk = k; R.el.style.transform = 'translateY(' + (k * 100) + '%)'; R.rkEl.textContent = String(k + 1);
        R.el.classList.toggle('top', k === 0); R.el.classList.toggle('t2', k === 1); R.el.classList.toggle('t3', k === 2);
      }
      if (R.mvT && now > R.mvT) { R.mvT = 0; clear(R.mv); R.mv.className = 'cs-sx-mv'; }
      R.v.textContent = csMoney(Math.round(r.v));
      R.d.textContent = d ? (d > 0 ? '+' : '−') + Math.abs(Math.round(d / S.cap * 1000) / 10) + '%' : '±0%';
      R.d.className = 'cs-sx-d ' + (d > 0 ? 'up' : d < 0 ? 'down' : '');
      R.bar.style.width = Math.max(2, r.v / vmax * 100) + '%';
    });
    return vals;
  }
  /** 股價磚＋跑馬燈。trail(id)＝這支股票目前為止的價格（畫小走勢線） */
  function setTiles(P, ref, kNow, trail, trailKey) {
    shown.forEach(function (x) {
      var T = tl[x.id], v = Math.round(P[x.id] || 0), prev = ref ? ref[x.id] : x.price, ar = v > prev ? 'up' : v < prev ? 'down' : 'flat';
      var cls = 'cs-sx-tile ' + ar;
      if (T.cls !== cls) { T.cls = cls; T.el.className = cls; }
      if (trail && T.spK !== trailKey) { T.spK = trailKey; spark(T, trail(x.id)); }
      if (T.last === v && T.k === kNow) return;
      if (T.last !== null && T.last !== v) { var f = v > T.last ? 'fu' : 'fd'; T.el.classList.remove('fu', 'fd'); void T.el.offsetWidth; T.el.classList.add(f); }
      T.last = v; T.k = kNow;
      var pct = prev ? Math.round((v - prev) / prev * 1000) / 10 : 0;
      T.tp.textContent = csMoney(v);
      csArwSet(T.arw, kNow < 0 ? 'flat' : ar);
      T.tc.lastChild.textContent = kNow < 0 ? '發行價' : v === prev ? '持平' : csMoney(Math.abs(v - prev)) + '　' + (pct > 0 ? '+' : '') + pct + '%';
      T.tc.classList.toggle('iss', kNow < 0);
      (tk[x.id] || []).forEach(function (it) { it.className = 'cs-sx-ti ' + (kNow < 0 ? 'flat' : ar); it.children[1].textContent = csMoney(v); csArwSet(it.arw, kNow < 0 ? 'flat' : ar); it.children[2].lastChild.textContent = kNow < 0 ? '發行價' : v === prev ? '持平' : Math.abs(pct) + '%'; });
    });
  }
  function spark(T, arr) {
    if (!arr || arr.length < 2) { T.spL.setAttribute('points', ''); T.spA.setAttribute('points', ''); return; }
    var lo = Math.min.apply(null, arr), hi = Math.max.apply(null, arr), rg = Math.max(1, hi - lo);
    var pts = arr.map(function (v, j) { return (j / (arr.length - 1) * 100).toFixed(1) + ',' + (27 - (v - lo) / rg * 24).toFixed(1); });
    T.spL.setAttribute('points', pts.join(' ')); T.spA.setAttribute('points', '0,30 ' + pts.join(' ') + ' 100,30');
  }
  function setNews(kNow, fresh) {
    if (newsAt === kNow) return; newsAt = kNow; clear(newsBody);
    var f2 = CS.stockFeed(host, S, { i: kNow, out: st.out });
    if (!f2.length) { newsBody.appendChild(h('div', { class: 'cs-sx-wait' }, h('b', null, target < 0 ? '等待開盤' : '開盤中'), h('span', null, target < 0 ? '主控開始後，消息會出現在這裡' : ''))); return; }
    f2.slice(0, 2).forEach(function (x, w) {
      if (w) x.classList.add('old');
      else if (fresh) [].forEach.call(x.querySelectorAll('.cs-news'), function (n2, j) { n2.style.animationDelay = (0.25 + j * 0.35) + 's'; n2.classList.add('in'); });
      newsBody.appendChild(x);
    });
  }
  /** 全螢幕插播：開獎、確定事件、新傳聞 */
  function breaking(k) {
    var s = Sv.steps[k]; if (!s) return;
    var box = h('div', { class: 'cs-sx-brk' }), lines = h('div', { class: 'cs-sx-brkl' });
    box.appendChild(h('div', { class: 'cs-sx-brkh' }, h('span', null, s.kind === 'final' ? '收盤前最後消息' : '重大快訊'), h('em', null, s.at + '　' + s.title)));
    s.settle.forEach(function (rid) { var r = S.rumors[rid], o = r && st.out && r.outcomes[st.out[rid]]; if (o) lines.appendChild(h('div', { class: 'cs-sx-bl res' + (Number(o.x) >= 1 ? ' up' : ' down') }, h('small', null, '傳聞開獎・' + r.title), h('b', null, o.label + (o.x ? '　×' + o.x : '')))); });
    if (s.event && s.event.head) lines.appendChild(h('div', { class: 'cs-sx-bl ev' }, h('small', null, '確定事件'), h('b', null, s.event.head)));
    s.rumors.forEach(function (r) { lines.appendChild(h('div', { class: 'cs-sx-bl rum' }, h('small', null, '新傳聞・下次開盤揭曉'), h('b', null, r.title || ''))); });
    if (!lines.children.length) lines.appendChild(h('div', { class: 'cs-sx-bl' }, h('b', null, s.title)));
    box.appendChild(lines);
    clear(over); over.appendChild(box); over.className = 'cs-sx-over on brk';
    el.classList.remove('shock'); void el.offsetWidth; el.classList.add('shock');
    sfx.play('breaking');
    [].forEach.call(lines.children, function (ln, j) { setTimeout(function () { if (over.firstChild === box) sfx.play('line', ln.classList.contains('up') ? true : ln.classList.contains('down') ? false : null); }, 500 + j * 600); });
    var me = box; setTimeout(function () { if (over.firstChild === me) { over.className = 'cs-sx-over'; clear(over); } }, 5200);
  }
  /* ---- 一次跑完 ---- */
  function drawRun(run) {
    var now = host.now(), plan = csStockPlan(Sv), er = now - run, e = plan.tau(er), N = Sv.steps.length, total = plan.total;
    if (!N) return;
    // 倒數
    if (e < 0) {
      var left = Math.ceil(-e / 1000);
      if (cdShown !== left) { cdShown = left; clear(over); over.className = 'cs-sx-over on cd'; over.appendChild(h('div', { class: 'cs-sx-cd' }, h('small', null, '即將開盤'), h('b', null, String(left)))); sfx.play('cd', left); }
      setHead({ pill: 'wait', text: '即將開盤', clock: Sv.steps[0].at, k: -1, next: Sv.steps[0].title, left: left + ' 秒', soon: true });
      setRank(function () { return S.cap; }); setTiles(csStockIssue(S), null, -1, function () { return []; }, 'pre'); setNews(-1);
      drawChartRun(plan, run, -1); return;
    }
    if (cdShown !== null) { cdShown = null; if (over.classList.contains('cd')) { over.className = 'cs-sx-over'; clear(over); } if (e < 3000) sfx.play('open'); }
    var n = Math.min(Math.floor(e / CS_STOCK_TICK), Math.floor(total / CS_STOCK_TICK)), sm = sample(n, plan, run), k = sm.k, seg = plan.segs[k], done = e >= total && Sv.steps[N - 1].kind === 'final';
    // 插播（剛進這一步 6 秒內才播，晚打開的不補播）
    if (brkAt !== k) { var fresh = er - seg.r0 < 6000; brkAt = k; if (fresh) breaking(k); setNews(k, fresh); }
    // 收盤揭曉
    if (done && !endShown) {
      endShown = true; if (e - total < 15000) sfx.play('close');
      var top = sqs.map(function (q) { return { q: q, v: sm.v[q] }; }).sort(function (a, b) { return b.v - a.v; })[0];
      if (top && e - total < 15000) setTimeout(function () {
        clear(over); over.className = 'cs-sx-over on end';
        over.appendChild(h('div', { class: 'cs-sx-endb' }, h('span', { class: 'cs-sx-endi' }, host.icon('trophy', 64)), h('small', null, '收盤・冠軍'), h('b', null, csSq(top.q)), h('em', null, csMoney(top.v) + '（' + (top.v >= S.cap ? '+' : '−') + Math.abs(Math.round((top.v - S.cap) / S.cap * 1000) / 10) + '%）')));
        sfx.play('cheer'); host.fx.fireworks && host.fx.fireworks({ n: 6 });
        setTimeout(function () { if (over.classList.contains('end')) { over.className = 'cs-sx-over'; clear(over); } }, 9000);
      }, 1200);
    }
    // 模擬時鐘：這一步的時間 → 下一步的時間
    var m0 = csStockMin(Sv.steps[k].at) || 0, m1 = Sv.steps[k + 1] ? csStockMin(Sv.steps[k + 1].at) : m0, fr = Math.min(1, (e - seg.t0) / seg.dur), mm = done ? m0 : m0 + (m1 - m0) * fr;
    var clock = ('0' + Math.floor(mm / 60)).slice(-2) + ':' + ('0' + Math.floor(mm % 60)).slice(-2);
    var nx = Sv.steps[k + 1], lft = nx ? Math.max(0, Math.ceil((run + plan.segs[k + 1].r0 - now) / 1000)) : 0;
    setHead({ pill: done ? 'end' : 'on', text: done ? '已收盤' : '開盤中', clock: clock, k: k, frac: done ? 1 : fr, next: nx && !done ? nx.title : '', left: nx && !done ? lft + ' 秒' : '', soon: nx && !done && lft <= 5 });
    // 每一格（1.2 秒）：背景節奏、股價跳動聲、下一個消息前 5 秒心跳
    if (n !== lastBeat && !done) {
      var fresh2 = lastBeat !== null; lastBeat = n;
      if (fresh2) {
        var mv = 0; shown.forEach(function (x) { var a0 = (sample(Math.max(0, n - 1), plan, run).p || {})[x.id], b0 = sm.p[x.id]; if (a0 !== undefined) mv += b0 > a0 ? 1 : b0 < a0 ? -1 : 0; });
        sfx.play('beat', e / total > 0.75 ? 2 : k >= 1 ? 1 : 0);
        sfx.play('tick', mv);
        if (nx && lft > 0 && lft <= 5) sfx.play('heart', lft);
      }
    }
    setRank(function (q) { return sm.v[q]; });
    var stride = Math.max(1, Math.ceil((n + 1) / 48));
    setTiles(sm.p, prices[k], k, function (id) { var a = [csStockIssue(S)[id]]; for (var j = 0; j <= n; j += stride) a.push(sample(j, plan, run).p[id]); a.push(sm.p[id]); return a; }, 'r' + n);
    drawChartRun(plan, run, n);
  }
  function drawChartRun(plan, run, n) {
    var total = plan.total, segs = plan.segs;
    var X = function (t) { return 74 + t / total * 866; };
    var all = [S.cap], pts = {};
    sqs.forEach(function (q) { pts[q] = []; });
    for (var j = 0; j <= n; j++) { var s2 = sample(j, plan, run); sqs.forEach(function (q) { pts[q].push(s2.v[q]); all.push(s2.v[q]); }); }
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = Math.max(S.cap * 0.05, (hi - lo) * 0.12); lo = Math.max(0, lo - pad); hi = hi + pad;
    if (!yHi) { yLo = lo; yHi = hi; } else { yLo += (lo - yLo) * 0.1; yHi += (hi - yHi) * 0.1; }
    var Y = function (v) { return 478 - (v - yLo) / Math.max(1, yHi - yLo) * 456; };
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    defs();
    gridY(Y);
    // 每個時間點一條刻度，走過的亮起來
    segs.forEach(function (sg) {
      var x = X(sg.t0), on = n >= 0 && sg.t0 <= n * CS_STOCK_TICK;
      svg.appendChild(mk('line', { x1: x, x2: x, y1: 18, y2: 482, class: 'cs-sx-vt' + (on ? ' on' : '') }));
      var lx = mk('text', { x: x + 6, y: 508, class: 'cs-sx-ax' + (on ? ' on' : '') }); lx.textContent = Sv.steps[sg.k].at; svg.appendChild(lx);
    });
    svg.appendChild(mk('line', { x1: 74, x2: 940, y1: Y(S.cap), y2: Y(S.cap), class: 'cs-sx-cap' }));
    if (n < 0) return;
    var nowX = X(n * CS_STOCK_TICK);
    svg.appendChild(mk('rect', { x: 74, y: 18, width: Math.max(0, nowX - 74), height: 464, class: 'cs-sx-past' }));
    svg.appendChild(mk('line', { x1: nowX, x2: nowX, y1: 18, y2: 482, class: 'cs-sx-now' }));
    var ends = [], order = sqs.slice().sort(function (a, b) { return rows[b].rk - rows[a].rk; });
    order.forEach(function (q) {
      var col = rows[q].col, topq = rows[q].rk === 0, P2 = pts[q].map(function (v, j2) { return X(j2 * CS_STOCK_TICK) + ',' + Y(v); });
      if (topq && P2.length > 1) svg.appendChild(mk('polygon', { points: X(0) + ',482 ' + P2.join(' ') + ' ' + nowX + ',482', fill: 'url(#cs-sx-lead)', class: 'cs-sx-area', style: 'color:' + col }));
      if (P2.length > 1) svg.appendChild(mk('polyline', { points: P2.join(' '), fill: 'none', stroke: col, 'stroke-width': topq ? 4 : 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', class: 'cs-sx-line' + (topq ? ' top' : '') }));
      // 每個時間點在線上留一個點
      segs.forEach(function (sg) { var j3 = Math.round(sg.t0 / CS_STOCK_TICK); if (sg.k > 0 && j3 <= n) svg.appendChild(mk('circle', { cx: X(j3 * CS_STOCK_TICK), cy: Y(pts[q][j3]), r: 3.5, fill: col, class: 'cs-sx-mark' })); });
      ends.push({ n: q, x: nowX, y: Y(pts[q][n]), col: col });
    });
    endLabels(ends, true);
  }
  /** 領先那條線下面的漸層（顏色跟著線，用 currentColor） */
  function defs() {
    var d = mk('defs'), g = mk('linearGradient', { id: 'cs-sx-lead', x1: '0', x2: '0', y1: '0', y2: '1' });
    g.appendChild(mk('stop', { offset: '0', 'stop-color': 'currentColor', 'stop-opacity': '.28' })); g.appendChild(mk('stop', { offset: '1', 'stop-color': 'currentColor', 'stop-opacity': '0' }));
    d.appendChild(g); svg.appendChild(d);
  }
  function gridY(Y) {
    var raw = (yHi - yLo) / 5, mag = Math.pow(10, Math.floor(Math.log(Math.max(1, raw)) / Math.LN10)), stp = [1, 2, 2.5, 5, 10].map(function (m2) { return m2 * mag; }).filter(function (s2) { return s2 >= raw; })[0] || 10 * mag;
    for (var gv = Math.ceil(yLo / stp) * stp; gv <= yHi; gv += stp) { var gy = Y(gv); svg.appendChild(mk('line', { x1: 74, x2: 960, y1: gy, y2: gy, class: 'cs-sx-grid-l' })); var tx = mk('text', { x: 64, y: gy + 5, class: 'cs-sx-ax', 'text-anchor': 'end' }); tx.textContent = gv >= 10000 ? Math.round(gv / 100) / 10 + 'k' : String(Math.round(gv)); svg.appendChild(tx); }
  }
  /** 線頭：圓點＋小隊號碼牌（太近的併成一牌，往下排開不重疊） */
  function endLabels(ends, pulse) {
    ends.forEach(function (e2) { if (pulse) svg.appendChild(mk('circle', { cx: e2.x, cy: e2.y, r: 11, fill: e2.col, class: 'cs-sx-pulse' })); svg.appendChild(mk('circle', { cx: e2.x, cy: e2.y, r: 5, fill: e2.col, class: 'cs-sx-end' })); });
    ends.sort(function (a, b) { return a.y - b.y; });
    var grp = [];
    ends.forEach(function (e2) { var g2 = grp[grp.length - 1]; if (g2 && e2.y - g2.y < 12) g2.list.push(e2); else grp.push({ y: e2.y, x: e2.x, list: [e2] }); });
    grp.forEach(function (g2, q) {
      g2.ly = Math.min(490, q === 0 ? Math.max(14, g2.y) : Math.max(g2.y, grp[q - 1].ly + 22));
      var lb = mk('text', { x: g2.x + 14, y: g2.ly + 6, class: 'cs-sx-lb' });
      g2.list.sort(function (a, b) { return a.n - b.n; }).forEach(function (e2, w) { var sp = mk('tspan', { fill: e2.col }); sp.textContent = (w ? ' ' : '') + e2.n; lb.appendChild(sp); });
      svg.appendChild(lb);
    });
  }
  /* ---- 備用：一步一步 ---- */
  function liveNow(k) {
    var now = host.now(), key = Math.floor(now / CS_STOCK_TICK) + ':' + k;
    if (key === liveN && live) return live;
    liveN = key;
    if (k < 0) { live = { p: csStockIssue(S), u: 1 }; liveV = {}; sqs.forEach(function (q) { liveV[q] = S.cap; }); return live; }
    live = csStockLive(S, prices[k], prices[k + 1], st.ts, now, (S.steps[k] || {}).kind === 'final');
    liveV = {}; sqs.forEach(function (q) { liveV[q] = csStockValueAt(S, A[String(q)], k, st.out, S.cap, live.p); });
    // 小走勢線：每一格記一點（最多 60 點）
    shown.forEach(function (x) { var a = stepTrail[x.id] || (stepTrail[x.id] = prices.map(function (pp) { return pp[x.id]; })); a.push(live.p[x.id]); if (a.length > 60) a.splice(prices.length, 1); });
    return live;
  }
  function drawStep() {
    var N = S.steps.length, kNow = target, L = liveNow(kNow), p = kNow < 0 ? -1 : kNow - 1 + (1 - Math.pow(1 - L.u, 2)), i = Math.floor(p + 1e-6);
    var vAt = function (n) { return liveV[n] !== undefined ? liveV[n] : S.cap; };
    var cur = S.steps[target], next = S.steps[target + 1];
    var nm = next && st.t0 ? csStockMin(next.at) : null, left = nm !== null ? Math.max(0, Math.round((st.t0 + nm * 60000 - host.now()) / 1000)) : null, fin = cur && cur.kind === 'final';
    setHead({ pill: target < 0 ? 'wait' : fin ? 'end' : 'on', text: target < 0 ? '即將開盤' : fin ? '已收盤' : '開盤中', clock: cur ? cur.at : '', k: target, frac: L.u, next: left !== null && cur && !fin ? next.title : '', left: left !== null && cur && !fin ? (left > 0 ? Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2) : '即將開始') : '', soon: left !== null && left <= 10 });
    setRank(vAt);
    var all = [], upto = Math.ceil(p - 1e-6) + 1; sqs.forEach(function (n) { (hist[n] || []).slice(0, Math.min(upto, target + 1)).forEach(function (v) { all.push(v); }); all.push(vAt(n)); }); all.push(S.cap);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = Math.max(S.cap * 0.05, (hi - lo) * 0.12); lo = Math.max(0, lo - pad); hi = hi + pad;
    if (!yHi) { yLo = lo; yHi = hi; } else { yLo += (lo - yLo) * 0.08; yHi += (hi - yHi) * 0.08; }
    var X = function (k) { return 74 + (k + 1) / Math.max(1, N) * 846; }, Y = function (v) { return 478 - (v - yLo) / Math.max(1, yHi - yLo) * 456; };
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    defs();
    gridY(Y);
    svg.appendChild(mk('line', { x1: 74, x2: 960, y1: Y(S.cap), y2: Y(S.cap), class: 'cs-sx-cap' }));
    for (var k = -1; k < N; k++) { var lx = mk('text', { x: X(k), y: 508, class: 'cs-sx-ax' + (k <= Math.ceil(p - 1e-6) ? ' on' : ''), 'text-anchor': 'middle' }); lx.textContent = k < 0 ? '開盤前' : S.steps[k].at; svg.appendChild(lx); }
    var ends = [], order = sqs.slice().sort(function (a, b) { return rows[b].rk - rows[a].rk; });
    order.forEach(function (n) {
      var arr = hist[n] || [S.cap], pts = [], col = rows[n].col, topq = rows[n].rk === 0;
      for (var k2 = -1; k2 <= i && k2 + 1 < arr.length; k2++) pts.push(X(k2) + ',' + Y(arr[k2 + 1]));
      var ex = X(p), ey = Y(vAt(n)); pts.push(ex + ',' + ey);
      if (topq && pts.length > 1) svg.appendChild(mk('polygon', { points: X(-1) + ',482 ' + pts.join(' ') + ' ' + ex + ',482', fill: 'url(#cs-sx-lead)', class: 'cs-sx-area', style: 'color:' + col }));
      if (pts.length > 1) svg.appendChild(mk('polyline', { points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': topq ? 5 : 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', class: 'cs-sx-line' + (topq ? ' top' : '') }));
      ends.push({ n: n, x: ex, y: ey, col: col });
    });
    endLabels(ends, false);
    setTiles(L.p, kNow >= 0 ? prices[kNow] : null, kNow, function (id) { return stepTrail[id] || prices.map(function (pp) { return pp[id]; }); }, liveN);
    setNews(kNow, false);
  }
  loadA().then(tick);
  var s1 = host.every(300, tick), s2 = host.every(10000, loadA);
  requestAnimationFrame(frame);
  return function () { alive = false; s1(); s2(); stage.stop(); window.removeEventListener('resize', fit); document.removeEventListener('pointerdown', unl); document.removeEventListener('keydown', unl); sfx.close(); };
};
