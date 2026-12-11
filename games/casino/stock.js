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
    adj: adjOn, drift: csNum((data || {}).stockDrift, 120), jit: csNum((data || {}).stockJitter, 0.5), replay: csNum((data || {}).stockReplay, 300) };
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
      var st = csStockBak([{ c: 'w', d: { st: stage.get() } }], bak) || { i: -1 }, o = {};
      Object.keys(A).forEach(function (sq) { var v = csStockValueAt(S, A[sq], st.i, st.out, S.cap) - S.cap; if (v) o[sq] = v; });
      return Object.keys(o).length ? o : null;
    },
    stop: function () { s(); stage.stop(); }
  };
};
function csArrow(now, prev) { return now > prev ? ['up', '▲ ' + csMoney(now - prev)] : now < prev ? ['down', '▼ ' + csMoney(prev - now)] : ['flat', '—']; }

/* ---------------- 學員：公司資訊 ---------------- */
CS.stockPlayer = function (box, host, D) {
  var h = host.h, S = csStockCfg(host.data), c = h('div', { class: 'card cs-card' });
  box.appendChild(c);
  c.appendChild(h('div', { class: 'cs-t' }, S.title));
  c.appendChild(h('div', { class: 'small muted' }, '每隊有 ' + csMoney(S.cap) + ' 可以投資。請隊輔到股市櫃檯，以 5% 為單位把錢分配到下面的公司（合計 100%）。開盤後的股價、各隊市值與排名請看大螢幕。'));
  var g = h('div', { class: 'cs-cos' });
  S.stocks.forEach(function (x) { g.appendChild(h('div', { class: 'cs-co' + (x.tbd ? ' tbd' : '') }, h('div', { class: 'cs-co-hd' }, h('b', null, x.name), h('span', { class: 'cs-co-p' }, '發行價 ' + csMoney(x.price))), x.intro ? h('div', { class: 'small' }, x.intro) : null)); });
  c.appendChild(g);
  return null;
};
/** 已經播報過的新聞（新的在上面）：確定事件、盤中快訊、傳聞（還沒開獎的標「傳聞」） */
CS.stockFeed = function (host, S, st) {
  var h = host.h, out = [];
  if (!st || !(st.i >= 0)) return out;
  for (var i = st.i; i >= 0; i--) {
    var s = S.steps[i], items = [];
    s.settle.forEach(function (rid) { var r = S.rumors[rid], o = r && st.out && st.out[rid] !== undefined ? r.outcomes[st.out[rid]] : null; if (o) items.push(h('div', { class: 'cs-news res' }, h('b', null, '【開獎】' + (o.label || '') + (o.x ? '（×' + o.x + '）' : '')), h('div', { class: 'small' }, o.say || ''))); });
    if (s.event && (s.event.head || s.event.say)) items.push(h('div', { class: 'cs-news ev' }, h('b', null, '【確定】' + (s.event.head || '')), h('div', { class: 'small' }, s.event.say || '')));
    if (s.kind === 'adj' && (s.head || s.say)) items.push(h('div', { class: 'cs-news adj' }, h('b', null, '【快訊】' + s.head), h('div', { class: 'small' }, s.say)));
    s.rumors.forEach(function (r) { var done = st.out && st.out[r.id] !== undefined; items.push(h('div', { class: 'cs-news rum' + (done ? ' done' : '') }, h('b', null, '【傳聞】' + (r.title || '')), h('div', { class: 'small' }, r.say || ''), done ? null : h('div', { class: 'small cs-tagw' }, '下次開盤揭曉'))); });
    if (items.length) out.push(h('div', { class: 'cs-newsgrp' }, h('div', { class: 'small muted' }, s.at + ' ' + s.title), items));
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
  function cur() { return stage.get() || { i: -1, out: {} }; }
  function allocs() { return csStockAllocs(items.concat(pend), S); }
  function load() { return host.inbox(chW, 0).then(function (r) { items = r.items || []; pend = pend.filter(function (p) { return !items.some(function (x) { return x.d && x.d.id === p.d.id; }); }); render(true); }, function () {}); }
  function render(force) {
    var sig = JSON.stringify([mode, cur(), items.length, pend.length, sq, draft]);
    if (!force && sig === last) return; last = sig;
    clear(body);
    if (mode === 'desk') desk(); else if (mode === 'host') ctrl(); else check();
  }
  function allocText(a) { return S.stocks.filter(function (x) { return Number(a[x.id]); }).map(function (x) { return x.name + ' ' + a[x.id] + '%'; }).join('、'); }
  /* ---- 配股櫃檯 ---- */
  function desk() {
    var st = cur(), can = csStockCanOrder(S, st), A = allocs(), P = st.i >= 0 ? csStockPrices(S, st.i, st.out).p : csStockIssue(S);
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'swap', '配股櫃檯')), h('span', { class: 'cs-phase ' + (can.ok ? 'open' : 'closed') }, can.ok ? '開放配股' : can.why)));
    c.appendChild(h('div', { class: 'small muted' }, '每隊 ' + csMoney(S.cap) + '，以 5% 為單位分配到各公司，合計要剛好 100%。' + (st.i >= 0 ? '開盤後調整＝用現在的市值、照新比例重新分配。' : '')));
    c.appendChild(h('div', { class: 'cs-lbl' }, '小隊'));
    c.appendChild(CS.squadPicker(host, D, sq, function (n) { sq = String(n); host.save('ssq', sq); render(true); }));
    body.appendChild(c);
    if (sq) {
      var list = A[sq] || [], lastA = list.length ? list[list.length - 1] : null, V = csStockValueAt(S, list, st.i, st.out, S.cap);
      if (!draft[sq]) { draft[sq] = {}; S.stocks.forEach(function (x) { draft[sq][x.id] = lastA ? Number(lastA.a[x.id] || 0) : 0; }); }
      var d = draft[sq], sum = S.stocks.reduce(function (s, x) { return s + (d[x.id] || 0); }, 0);
      var f = h('div', { class: 'card cs-card' });
      f.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, csSq(sq) + (lastA ? '　目前市值 ' + csMoney(V) : '　還沒配股')), lastA ? h('span', { class: 'small muted' }, '上次 ' + csHm(lastA.t) + (lastA.who ? '・' + lastA.who : '')) : null));
      S.stocks.forEach(function (x) {
        var v = d[x.id] || 0, set = function (n) { d[x.id] = Math.max(0, Math.min(100, n)); render(true); };
        var rng = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(v), class: 'cs-al-rng', 'aria-label': x.name + ' 比例', disabled: !can.ok });
        rng.addEventListener('change', function () { set(Number(rng.value)); });
        rng.addEventListener('input', function () { pc.textContent = rng.value + '%'; });
        var pc = h('b', { class: 'cs-al-pc' }, v + '%');
        f.appendChild(h('div', { class: 'cs-al' + (v ? ' on' : '') },
          h('div', { class: 'cs-al-n' }, h('b', null, x.name), h('div', { class: 'small muted' }, (st.i >= 0 ? '股價 ' : '發行價 ') + csMoney(P[x.id]))),
          h('button', { type: 'button', class: 'btn sm cs-al-m', disabled: !can.ok || v <= 0, onclick: function () { set(v - 5); } }, '－'), rng,
          h('button', { type: 'button', class: 'btn sm cs-al-p', disabled: !can.ok || v >= 100 || sum >= 100, onclick: function () { set(v + 5); } }, '＋'),
          pc, h('span', { class: 'cs-al-amt small' }, csMoney(Math.round((lastA && st.i >= 0 ? V : S.cap) * v / 100)))));
      });
      var ok = sum === 100;
      f.appendChild(h('div', { class: 'cs-al-sum' + (ok ? ' ok' : sum > 100 ? ' over' : '') }, h('div', { class: 'cs-al-bar' }, h('i', { style: { width: Math.min(100, sum) + '%' } })), h('b', null, '合計 ' + sum + '%'), h('span', { class: 'small' }, ok ? '可以送出' : sum > 100 ? '超過 ' + (sum - 100) + '%' : '還差 ' + (100 - sum) + '%')));
      f.appendChild(h('div', { class: 'cs-row' },
        h('button', { type: 'button', class: 'btn ghost', disabled: !can.ok, onclick: function () { S.stocks.forEach(function (x) { d[x.id] = 0; }); render(true); } }, '全部清掉'),
        h('span', { class: 'grow' }),
        h('button', { type: 'button', class: 'btn primary', disabled: !can.ok || !ok, onclick: function () { submit(sq, d); } }, lastA ? '送出新的配股' : '送出配股')));
      body.appendChild(f);
    }
    // 各隊狀態
    var o = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '各隊配股'));
    csSquadList(D).forEach(function (n) {
      var l = A[String(n)] || [], la = l[l.length - 1];
      o.appendChild(h('div', { class: 'cs-row cs-al-row' + (String(n) === String(sq) ? ' cur' : '') }, h('b', null, csSq(n)), h('span', { class: 'grow small' + (la ? '' : ' muted') }, la ? allocText(la.a) : '還沒配股'), la ? h('b', null, csMoney(csStockValueAt(S, l, st.i, st.out, S.cap))) : null));
    });
    body.appendChild(o);
  }
  function submit(n, d) {
    var a = {}; S.stocks.forEach(function (x) { if (d[x.id]) a[x.id] = d[x.id]; });
    var err = csStockAllocOk(a, S); if (err) { host.toast(err, true); return; }
    var st = cur();
    CS.confirm(host, csSq(n) + ' 配股', h('div', { class: 'cs-form' }, S.stocks.filter(function (x) { return a[x.id]; }).map(function (x) { return h('div', { class: 'cs-row' }, h('span', { class: 'grow' }, x.name), h('b', null, a[x.id] + '%')); })), '確認送出', function () {
      var rec = { k: 'alloc', id: csId('a'), sq: String(n), a: a, j: st.i >= 0 ? st.i : -1, who: host.me.name || undefined };
      pend.push({ t: host.now(), c: 'w-me', name: host.me.name || '我', d: rec });
      delete draft[n]; render(true);
      host.submit(chW, rec).then(function () { setTimeout(load, 800); }, function () { host.toast('網路不穩：已存在手機，連上自動送出'); });
      host.toast(csSq(n) + ' 配股已送出');
    });
  }
  /* ---- 主控 ---- */
  function ctrl() {
    var st = cur(), i = st.i, next = S.steps[i + 1], P = csStockPrices(S, i, st.out).p, P0 = csStockPrices(S, i - 1, st.out).p, can = csStockCanOrder(S, st), A = allocs();
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'mic', '股市主控')), h('span', { class: 'cs-phase ' + (i >= 0 ? 'open' : '') }, i < 0 ? '還沒開盤' : (S.steps[i].kind === 'final' ? '已收盤' : '開盤中'))));
    if (i >= 0 && st.t0) {
      var nm = next ? csStockMin(next.at) : null;
      c.appendChild(h('div', { class: 'small' }, '開盤時間 ' + csHm(st.t0) + (next && nm !== null ? '・下一步「' + next.title + '」預定 ' + csHm(st.t0 + nm * 60000) : '')));
    }
    var done = csSquadList(D).filter(function (n) { return (A[String(n)] || []).length; }).length;
    c.appendChild(h('div', { class: 'small' + (done < D.squads && i < 0 ? ' cs-err' : '') }, '已配股 ' + done + ' / ' + D.squads + ' 隊' + (done < D.squads ? '（沒配股的隊市值維持 ' + csMoney(S.cap) + '）' : '')));
    var row = h('div', { class: 'cs-row wrap' });
    if (next) row.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function () { runNext(next); } }, (i < 0 ? '▶ 開盤：' : '▶ 執行：') + next.at + ' ' + next.title));
    if ((S.steps[i] || {}).kind !== 'final') row.appendChild(can.ok ? h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ ord: false }); } }, CS.it(host, 'lock', '截止配股')) : h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ ord: true }); } }, CS.it(host, 'play', i >= 0 ? '開放調整配股' : '開放配股')));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'stock' }), target: '_blank', rel: 'noopener' }, CS.it(host, 'screen', '看板投影')));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'stock', replay: '1' }), target: '_blank', rel: 'noopener' }, CS.it(host, 'play', '投影從頭重播')));
    c.appendChild(row);
    c.appendChild(h('div', { class: 'small muted' }, '「執行」會算新股價、截止配股，投影的排名和折線圖會跟著動。'));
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
    S.stocks.forEach(function (x) { var a = csArrow(P[x.id], i > 0 ? P0[x.id] : x.price); tbd.appendChild(h('tr', null, h('td', null, x.name), h('td', null, csMoney(i > 0 ? P0[x.id] : x.price)), h('td', null, h('b', null, csMoney(P[x.id]))), h('td', { class: 'cs-' + a[0] }, a[1]))); });
    tb.appendChild(tbd); pc.appendChild(tb); body.appendChild(pc);
    var hc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '各隊市值'));
    csSquadList(D).map(function (n) { return { n: n, v: csStockValueAt(S, A[String(n)], i, st.out, S.cap), l: A[String(n)] || [] }; }).sort(function (a, b) { return b.v - a.v; }).forEach(function (r, k) {
      var la = r.l[r.l.length - 1], d = r.v - S.cap;
      hc.appendChild(h('div', { class: 'cs-row' }, h('b', null, (k + 1) + '. ' + csSq(r.n)), h('span', { class: 'grow small muted' }, la ? allocText(la.a) : '沒配股'), h('b', null, csMoney(r.v)), h('span', { class: 'small cs-' + (d > 0 ? 'up' : d < 0 ? 'down' : 'flat') }, d ? (d > 0 ? '+' : '－') + csMoney(Math.abs(d)) : '')));
    });
    body.appendChild(hc);
    var fl = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '流程'));
    S.steps.forEach(function (s2) { fl.appendChild(h('div', { class: 'cs-step' + (s2.i <= i ? ' done' : '') + (s2.i === i ? ' cur' : '') }, h('b', null, s2.at), ' ', s2.title)); });
    if (i >= 0) fl.appendChild(h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '退回上一步？', '股價回到「' + (S.steps[i - 1] ? S.steps[i - 1].title : '開盤前') + '」，這一步開獎的傳聞結果也會清掉。只在按錯時用。', '退回', function () { var o = Object.assign({}, st.out || {}); S.steps[i].settle.forEach(function (r) { delete o[r]; }); stage.patch({ i: i - 1, out: o, ord: false, ts: 0 }); }); } }, '↩ 退回上一步'));
    body.appendChild(fl);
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

/* ---------------- 投影：小隊排名＋歷史折線圖＋即時股價＋快訊（會動） ----------------
 *   折線、排名用「播放位置 pos」（小數，-1＝開盤前）。
 *   平常（即時）：主控執行一步後，股價照 csStockLive 在 stockDrift 秒內邊震盪邊走到新價位，排名與線尾跟著即時股價走；股價每跳一次，股價磚閃一下（漲紅跌綠）。
 *   ?replay=1：打開時從開盤前一路播到現在（最後的動畫）：整段 stockReplay 秒（預設 300＝約 5 分鐘）平均分給每一步，每一步一樣邊震盪邊走；播完接回即時。 */
CS.stockShow = function (el, host, D) {
  var h = host.h, S = csStockCfg(host.data), stage = host.stage('stock', { watch: true }), ch = host.ch('w-stock'), A = {}, alive = true, NS = 'http://www.w3.org/2000/svg';
  var STEP = 2200, sqs = csSquadList(D), N = S.steps.length, replay = host.param && host.param('replay') === '1';
  // 測試／預覽用：網址加 &drift=秒、&jit=% 蓋掉設定（正式投影不要加，不然和其他螢幕不同步）
  if (host.param && host.param('drift') != null && host.param('drift') !== '') S.drift = csNum(host.param('drift'), S.drift);
  if (host.param && host.param('rp') != null && host.param('rp') !== '') S.replay = csNum(host.param('rp'), S.replay);
  if (host.param && host.param('jit') != null && host.param('jit') !== '') S.jit = csNum(host.param('jit'), S.jit);
  var head = h('div', { class: 'cs-sx-head' }), rank = h('div', { class: 'cs-sx-rank' }), svg = document.createElementNS(NS, 'svg'), newsBody = h('div', { class: 'cs-sx-nb' }), tiles = h('div', { class: 'cs-sx-tiles' });
  var pan = function (cls, title, body, extra) { return h('div', { class: 'cs-sx-pan ' + cls }, h('div', { class: 'cs-sx-lbl' }, title, extra || null), body); };
  var legend = h('span', { class: 'cs-sx-leg' });
  el.classList.add('cs-sx');
  el.appendChild(head);
  svg.setAttribute('class', 'cs-sx-svg'); svg.setAttribute('viewBox', '0 0 1000 520'); svg.setAttribute('preserveAspectRatio', 'none');
  el.appendChild(h('div', { class: 'cs-sx-grid' }, pan('cs-sx-rankw', '小隊即時排名', rank), pan('cs-sx-chart', '小隊市值走勢', svg, legend), pan('cs-sx-news', '快訊・發生事件', newsBody), tiles));
  legend.appendChild(h('span', null, h('i', { class: 'cs-sx-capk' }), '本金 ' + csMoney(S.cap)));
  var mk = function (tag, at) { var e = document.createElementNS(NS, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, at[k]); }); return e; };
  // 排名列（位置用 transform 移，名次變了會滑過去）
  var rows = {}, RH = 100 / Math.max(8, sqs.length);
  sqs.forEach(function (n, k) {
    var col = CS_SQ_COL[k % CS_SQ_COL.length], bar = h('i', { class: 'cs-sx-bar', style: { background: col } });
    var r = h('div', { class: 'cs-sx-row', style: { height: RH + '%' } }, h('b', { class: 'cs-sx-rk' }, ''), h('i', { class: 'cs-sx-dot', style: { background: col } }), h('span', { class: 'cs-sx-nm' }, csSq(n)), h('span', { class: 'cs-sx-v' }, ''), h('span', { class: 'cs-sx-d' }, ''), h('span', { class: 'cs-sx-bw' }, bar));
    rank.appendChild(r); rows[n] = { el: r, rk: -1, bar: bar, col: col };
  });
  var tl = {};
  S.stocks.forEach(function (x) {
    var t = h('div', { class: 'cs-sx-tile' + (x.tbd ? ' tbd' : '') }, h('div', { class: 'cs-sx-tn' }, x.name), h('div', { class: 'cs-sx-tp' }, ''), h('div', { class: 'cs-sx-tc' }, ''));
    tiles.appendChild(t); tl[x.id] = { el: t, last: null, cls: '' };
  });
  var st = { i: -1 }, target = -1, pos = replay ? -1 : null, hist = {}, prices = [], lastSig = '', newsAt = null, yLo = 0, yHi = 0, t0 = 0, liveN = null, live = null, liveV = {};
  function rebuild() {
    var s = cur0(); st = s; target = s.i >= 0 ? s.i : -1;
    prices = []; for (var k = -1; k <= target; k++) prices.push(k < 0 ? csStockIssue(S) : csStockPrices(S, k, s.out).p);
    hist = {}; sqs.forEach(function (n) { var a = []; for (var k = -1; k <= target; k++) a.push(csStockValueAt(S, A[String(n)], k, s.out, S.cap)); hist[n] = a; });
    if (pos === null || !replay) pos = target;
    if (replay) STEP = Math.max(2, S.replay) * 1000 / Math.max(1, target + 1);
    liveN = null;
  }
  function at(arr, p) { var k = Math.floor(p) + 1, f = p - Math.floor(p); if (k >= arr.length - 1) return arr[arr.length - 1]; if (k < 0) return arr[0]; return arr[k] + (arr[k + 1] - arr[k]) * f; }
  function at2(arr, p) { var o = {}; S.stocks.forEach(function (x) { o[x.id] = at(arr.map(function (q) { return q[x.id]; }), p); }); return o; }
  var bak = null;
  function cur0() { return csStockBak([{ c: 'w', d: { st: stage.get() } }], bak) || { i: -1 }; }
  function loadA() { return host.inbox(ch, 0).then(function (r) { A = csStockAllocs(r.items || [], S); bak = csStockBak(r.items, null); lastSig = ''; }, function () {}); }
  function tick() {
    var s = cur0(), sig = JSON.stringify([s.i, s.out, s.ts, Object.keys(A).map(function (k) { return k + A[k].length; })]);
    if (sig !== lastSig) { var was = target; lastSig = sig; rebuild(); if (target > was && was > -2 && pos !== null && !replay) host.fx.sound('drum'); }
  }
  /** 即時股價（每 1.2 秒換一格，每支手機一樣）＋各隊即時市值 */
  //   k＝正在走進第幾步；f＝重播時這一步走了多少（0～1，沒給＝即時，用主控執行的時間 ts 算）
  function liveNow(k, f) {
    var now = host.now(), key = Math.floor(now / CS_STOCK_TICK) + ':' + k + (f === undefined ? '' : ':' + Math.floor(f * 200));
    if (key === liveN && live) return live;
    liveN = key;
    if (k < 0) { live = { p: csStockIssue(S), u: 1 }; liveV = {}; sqs.forEach(function (q) { liveV[q] = S.cap; }); return live; }
    var fin = (S.steps[k] || {}).kind === 'final';
    live = f === undefined ? csStockLive(S, prices[k], prices[k + 1], st.ts, now, fin) : csStockLive(Object.assign({}, S, { drift: 1 }), prices[k], prices[k + 1], now - f * 1000, now, fin);
    liveV = {}; sqs.forEach(function (q) { liveV[q] = csStockValueAt(S, A[String(q)], k, st.out, S.cap, live.p); });
    return live;
  }
  function frame(now) {
    if (!alive) return;
    var dt = t0 ? Math.min(100, now - t0) : 0; t0 = now;
    if (pos === null) { requestAnimationFrame(frame); return; }
    if (pos < target) pos = Math.min(target, pos + dt / STEP);
    else if (replay) replay = false;
    draw();
    requestAnimationFrame(frame);
  }
  function draw() {
    var tween = replay && pos < target, kNow = tween ? Math.ceil(pos - 1e-6) : target;
    var L = tween ? liveNow(kNow, pos - (kNow - 1)) : liveNow(kNow);
    // 播放位置：重播＝pos；即時＝上一步 → 這一步，照股價走了多少（u）畫過去
    var p = kNow < 0 ? -1 : kNow - 1 + (1 - Math.pow(1 - L.u, 2)), i = Math.floor(p + 1e-6);
    var P = L.p;
    var vAt = function (n) { return liveV[n] !== undefined ? liveV[n] : S.cap; };
    // 標題列
    var cur = S.steps[target], next = S.steps[target + 1];
    var nm = next && st.t0 ? csStockMin(next.at) : null, left = nm !== null ? Math.max(0, Math.round((st.t0 + nm * 60000 - host.now()) / 1000)) : null;
    var stt = target < 0 ? ['wait', '即將開盤'] : cur.kind === 'final' ? ['end', '已收盤'] : ['on', '開盤中'];
    var hs = [S.title, stt[0], stt[1], S.steps[kNow] ? S.steps[kNow].at + '　' + S.steps[kNow].title : '開盤前', left !== null && cur && cur.kind !== 'final' ? next.title : '', left !== null ? (left > 0 ? Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2) : '即將開始') : ''].join('|');
    if (head.dataset.s !== hs) {
      head.dataset.s = hs; var q = hs.split('|'); clear(head);
      head.appendChild(h('div', { class: 'cs-s-title cs-sx-title' }, q[0]));
      head.appendChild(h('span', { class: 'cs-sx-pill ' + q[1] }, h('i'), q[2]));
      head.appendChild(h('span', { class: 'cs-sx-step' }, q[3]));
      if (q[4]) head.appendChild(h('span', { class: 'cs-sx-next' }, '下一步　' + q[4], h('b', null, q[5])));
    }
    // 排名
    var vals = sqs.map(function (n) { return { n: n, v: vAt(n) }; }).sort(function (a, b) { return b.v - a.v || a.n - b.n; });
    var vmax = Math.max.apply(null, vals.map(function (r) { return r.v; }).concat([S.cap]));
    vals.forEach(function (r, k) {
      var R = rows[r.n], d = r.v - S.cap, c = R.el.children;
      if (R.rk !== k) { R.rk = k; R.el.style.transform = 'translateY(' + (k * 100) + '%)'; c[0].textContent = String(k + 1); R.el.classList.toggle('top', k === 0); }
      c[3].textContent = csMoney(Math.round(r.v));
      c[4].textContent = d ? (d > 0 ? '+' : '−') + Math.abs(Math.round(d / S.cap * 1000) / 10) + '%' : '±0%';
      c[4].className = 'cs-sx-d ' + (d > 0 ? 'up' : d < 0 ? 'down' : '');
      R.bar.style.width = Math.max(2, r.v / vmax * 100) + '%';
    });
    // 折線圖
    var all = [], upto = Math.ceil(p - 1e-6) + 1; sqs.forEach(function (n) { (hist[n] || []).slice(0, Math.min(upto, target + 1)).forEach(function (v) { all.push(v); }); all.push(vAt(n)); }); all.push(S.cap);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = Math.max(S.cap * 0.05, (hi - lo) * 0.12); lo = Math.max(0, lo - pad); hi = hi + pad;
    if (!yHi) { yLo = lo; yHi = hi; } else { yLo += (lo - yLo) * 0.08; yHi += (hi - yHi) * 0.08; }
    var X = function (k) { return 74 + (k + 1) / Math.max(1, N) * 846; }, Y = function (v) { return 478 - (v - yLo) / Math.max(1, yHi - yLo) * 456; };
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var raw = (yHi - yLo) / 5, mag = Math.pow(10, Math.floor(Math.log(Math.max(1, raw)) / Math.LN10)), stp = [1, 2, 2.5, 5, 10].map(function (m2) { return m2 * mag; }).filter(function (s2) { return s2 >= raw; })[0] || 10 * mag;
    for (var gv = Math.ceil(yLo / stp) * stp; gv <= yHi; gv += stp) { var gy = Y(gv); svg.appendChild(mk('line', { x1: 74, x2: 960, y1: gy, y2: gy, class: 'cs-sx-grid-l' })); var tx = mk('text', { x: 64, y: gy + 5, class: 'cs-sx-ax', 'text-anchor': 'end' }); tx.textContent = gv >= 10000 ? Math.round(gv / 100) / 10 + 'k' : String(Math.round(gv)); svg.appendChild(tx); }
    svg.appendChild(mk('line', { x1: 74, x2: 960, y1: Y(S.cap), y2: Y(S.cap), class: 'cs-sx-cap' }));
    for (var k = -1; k < N; k++) { var lx = mk('text', { x: X(k), y: 508, class: 'cs-sx-ax' + (k <= Math.ceil(p - 1e-6) ? ' on' : ''), 'text-anchor': 'middle' }); lx.textContent = k < 0 ? '開盤前' : S.steps[k].at; svg.appendChild(lx); }
    var ends = [], order = sqs.slice().sort(function (a, b) { return rows[b].rk - rows[a].rk; });
    order.forEach(function (n) {
      var arr = hist[n] || [S.cap], pts = [], col = rows[n].col, topq = rows[n].rk === 0;
      for (var k = -1; k <= i && k + 1 < arr.length; k++) pts.push(X(k) + ',' + Y(arr[k + 1]));
      var ex = X(p), ey = Y(vAt(n)); if (p > i || !tween) pts.push(ex + ',' + ey);
      if (pts.length > 1) svg.appendChild(mk('polyline', { points: pts.join(' '), fill: 'none', stroke: col, 'stroke-width': topq ? 5 : 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', class: 'cs-sx-line' + (topq ? ' top' : '') }));
      ends.push({ n: n, x: ex, y: ey, col: col });
    });
    ends.forEach(function (e2) { svg.appendChild(mk('circle', { cx: e2.x, cy: e2.y, r: 5, fill: e2.col, class: 'cs-sx-end' })); });
    // 線尾的隊號：差不多同一個高度的併成一個標籤（例如「3 4 5」），標籤之間再上下錯開
    ends.sort(function (a, b) { return a.y - b.y; });
    var grp = [];
    ends.forEach(function (e2) { var g2 = grp[grp.length - 1]; if (g2 && e2.y - g2.y < 12) g2.list.push(e2); else grp.push({ y: e2.y, x: e2.x, list: [e2] }); });
    grp.forEach(function (g2, q) {
      g2.ly = q === 0 ? g2.y : Math.max(g2.y, grp[q - 1].ly + 22);
      var lb = mk('text', { x: g2.x + 12, y: g2.ly + 6, class: 'cs-sx-lb' });
      g2.list.sort(function (a, b) { return a.n - b.n; }).forEach(function (e2, w) { var sp = mk('tspan', { fill: e2.col }); sp.textContent = (w ? ' ' : '') + e2.n; lb.appendChild(sp); });
      svg.appendChild(lb);
    });
    // 即時股價（每跳一次閃一下：漲紅、跌綠）
    var ref = kNow >= 0 ? prices[kNow] || {} : null;
    S.stocks.forEach(function (x) {
      var T = tl[x.id], v = Math.round(P[x.id] || 0), prev = ref ? ref[x.id] : x.price, ar = v > prev ? 'up' : v < prev ? 'down' : 'flat';
      var cls = 'cs-sx-tile ' + ar + (x.tbd ? ' tbd' : '');
      if (T.cls !== cls) { T.cls = cls; T.el.className = cls; }
      if (T.last !== v || T.k !== kNow) {
        if (T.last !== null && T.last !== v && !x.tbd) { var f = v > T.last ? 'fu' : 'fd'; T.el.classList.remove('fu', 'fd'); void T.el.offsetWidth; T.el.classList.add(f); }
        T.last = v; T.k = kNow;
        T.el.children[1].textContent = csMoney(v);
        var pct = prev ? Math.round((v - prev) / prev * 1000) / 10 : 0;
        T.el.children[2].textContent = kNow < 0 ? '發行價' : v === prev ? '持平' : (v > prev ? '▲ ' : '▼ ') + csMoney(Math.abs(v - prev)) + '　' + (pct > 0 ? '+' : '') + pct + '%';
      }
    });
    // 快訊
    if (newsAt !== kNow) {
      newsAt = kNow; clear(newsBody);
      var f2 = CS.stockFeed(host, S, { i: kNow, out: st.out });
      if (f2.length) { f2.slice(0, 2).forEach(function (x, w) { if (w) x.classList.add('old'); newsBody.appendChild(x); }); newsBody.classList.remove('pop'); void newsBody.offsetWidth; newsBody.classList.add('pop'); }
      else newsBody.appendChild(h('div', { class: 'cs-sx-wait' }, target < 0 ? '等待開盤' : ''));
    }
  }
  loadA().then(tick);
  var s1 = host.every(300, tick), s2 = host.every(10000, loadA);
  requestAnimationFrame(frame);
  return function () { alive = false; s1(); s2(); stage.stop(); };
};
