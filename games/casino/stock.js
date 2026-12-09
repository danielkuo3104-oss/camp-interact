/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 模擬股市：照企劃書的劇本（manifest data.stock，管理端可以改），取代原本的 Excel。
 *   劇本 = 股票（id, name, price, intro）＋ 依時間排好的步驟：
 *     open／final：大開盤＝先開獎上一輪的傳聞（settle），再套確定事件的倍率（event.x），再播報新的傳聞（rumors，當下不算錢）
 *     adj：盤中微調＝直接加減固定金額（add）；noBuy：從這一步開始只能賣不能買
 *   股價全部從「劇本＋目前第幾步＋每則傳聞開了哪一個結果」算出來，每支手機算的一樣。
 *   狀態  host.stage('stock')：{ i: 執行到第幾步（-1＝還沒開盤）, t0: 開盤時間, lock: 鎖盤, out: { 傳聞id: 結果序號 }, hold: { 小隊: { 股票: 張數 } } }
 *   交易  收件 w-stock：{ k:'trade', id, sq, s: 股票, q: 張數（買＋、賣－）, p: 成交價, i: 第幾步 }｜{ k:'void', ref }
 *         持股由主控那支手機每 20 秒算一次放進狀態，學員看得到自己小隊的持股。
 */
function csStockCfg(data) {
  var raw = (data || {}).stock, S = raw;
  if (typeof raw === 'string') { try { S = JSON.parse(raw); } catch (e) { S = null; } }
  S = S && typeof S === 'object' ? S : {};
  var stocks = (Array.isArray(S.stocks) ? S.stocks : []).filter(function (x) { return x && x.id; }).map(function (x) { return { id: String(x.id), name: String(x.name || x.id), price: csNum(x.price, 1000), intro: String(x.intro || '') }; });
  var steps = (Array.isArray(S.steps) ? S.steps : []).map(function (x, i) {
    x = x || {};
    return { i: i, at: String(x.at || ''), title: String(x.title || '第 ' + (i + 1) + ' 步'), kind: ['open', 'adj', 'final'].indexOf(x.kind) >= 0 ? x.kind : (x.add ? 'adj' : 'open'), head: String(x.head || ''), say: String(x.say || ''),
      add: x.add || null, event: x.event || null, rumors: Array.isArray(x.rumors) ? x.rumors : [], settle: Array.isArray(x.settle) ? x.settle.map(String) : [], noBuy: !!x.noBuy };
  });
  var rumors = {};
  steps.forEach(function (s) { s.rumors.forEach(function (r) { if (r && r.id) rumors[r.id] = Object.assign({ from: s.i }, r, { outcomes: Array.isArray(r.outcomes) ? r.outcomes : [] }); }); });
  return { stocks: stocks, steps: steps, rumors: rumors, title: String(S.title || '清大模擬股市'), lot: csInt(S.lot, 1, 1, 1000), note: String(S.note || '') };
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
/** 交易紀錄 → 每隊持股、花了多少、賣了多少 */
function csStockBook(items) {
  var hold = {}, cash = {};
  csLive(csStaffItems(items)).filter(function (x) { return x.d.k === 'trade'; }).forEach(function (x) {
    var d = x.d, sq = String(d.sq), q = Math.round(Number(d.q) || 0);
    (hold[sq] = hold[sq] || {})[d.s] = (hold[sq][d.s] || 0) + q;
    cash[sq] = (cash[sq] || 0) - q * Number(d.p || 0);
  });
  return { hold: hold, cash: cash };
}
function csStockValue(hold, prices) { var v = 0; Object.keys(hold || {}).forEach(function (k) { v += (hold[k] || 0) * (prices[k] || 0); }); return v; }
/** 現在能不能交易：鎖盤、還沒開盤、已收盤都不行；noBuy 之後只能賣 */
function csStockCan(S, st) {
  if (!st || !(st.i >= 0)) return { buy: false, sell: false, why: '還沒開盤' };
  var cur = S.steps[st.i] || {};
  if (cur.kind === 'final') return { buy: false, sell: false, why: '已收盤' };
  if (st.lock) return { buy: false, sell: false, why: '鎖盤中' };
  var noBuy = S.steps.slice(0, st.i + 1).some(function (x) { return x.noBuy; });
  return { buy: !noBuy, sell: true, why: noBuy ? '最後階段只能賣出' : '' };
}

/** 給銀行、排名用：每隊股票市值（目前股價） */
CS.stockWatch = function (host) {
  var S = csStockCfg(host.data);
  if (!S.stocks.length) return null;
  var stage = host.stage('stock', { watch: true });
  return {
    values: function () {
      var st = stage.get(); if (!st || !st.hold) return null;
      var pr = csStockPrices(S, st.i, st.out).p, o = {};
      Object.keys(st.hold).forEach(function (sq) { var v = csStockValue(st.hold[sq], pr); if (v) o[sq] = v; });
      return Object.keys(o).length ? o : null;
    },
    stop: function () { stage.stop(); }
  };
};
function csArrow(now, prev) { return now > prev ? ['up', '▲ ' + csMoney(now - prev)] : now < prev ? ['down', '▼ ' + csMoney(prev - now)] : ['flat', '—']; }

/* ---------------- 學員：看盤 ---------------- */
CS.stockPlayer = function (box, host, D) {
  var h = host.h, S = csStockCfg(host.data), stage = host.stage('stock'), st = null, last = '';
  var board = h('div', { class: 'card cs-card' }), mine = h('div', { class: 'card cs-card' }), news = h('div', { class: 'card cs-card' });
  [board, mine, news].forEach(function (x) { box.appendChild(x); });
  var off = stage.on(function (s) { st = s; render(); });
  function render() {
    var sig = JSON.stringify(st); if (sig === last) return; last = sig;
    var i = st && st.i >= 0 ? st.i : -1, P = csStockPrices(S, i, st && st.out).p, P0 = csStockPrices(S, i - 1, st && st.out).p, can = csStockCan(S, st);
    clear(board);
    board.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, S.title), h('span', { class: 'cs-phase ' + (can.buy || can.sell ? 'open' : 'closed') }, can.buy || can.sell ? (can.buy ? '交易中' : '只能賣出') : can.why)));
    if (i >= 0) board.appendChild(h('div', { class: 'small muted' }, '現在：' + S.steps[i].title));
    var g = h('div', { class: 'cs-stocks' });
    S.stocks.forEach(function (x) {
      var a = csArrow(P[x.id], i > 0 ? P0[x.id] : x.price);
      g.appendChild(h('div', { class: 'cs-stock ' + a[0] }, h('div', { class: 'cs-stock-n' }, x.name), h('b', null, csMoney(P[x.id])), h('div', { class: 'cs-stock-c' }, a[1])));
    });
    board.appendChild(g);
    board.appendChild(h('div', { class: 'small muted' }, '要買賣請帶紙鈔到交易所櫃檯。' + (S.note ? S.note : '')));
    clear(mine);
    var my = st && st.hold && host.me.squad ? st.hold[String(host.me.squad)] || {} : null;
    mine.appendChild(h('div', { class: 'cs-t' }, (host.me.squad ? csSq(host.me.squad) : '') + '持股'));
    if (!my || !Object.keys(my).some(function (k) { return my[k]; })) mine.appendChild(h('div', { class: 'small muted' }, '還沒有持股（交易所登記後約 20 秒內出現）。'));
    else {
      S.stocks.forEach(function (x) { if (my[x.id]) mine.appendChild(h('div', { class: 'cs-row' }, h('span', { class: 'grow' }, x.name), h('span', null, my[x.id] + ' 張 × ' + csMoney(P[x.id])), h('b', null, csMoney(my[x.id] * P[x.id])))); });
      mine.appendChild(h('div', { class: 'cs-row cs-sum' }, h('span', { class: 'grow' }, '市值合計'), h('b', null, csMoney(csStockValue(my, P)))));
    }
    clear(news);
    news.appendChild(h('div', { class: 'cs-t' }, '快訊'));
    if (i < 0) { news.appendChild(h('div', { class: 'small muted' }, '還沒開盤。')); S.stocks.forEach(function (x) { if (x.intro) news.appendChild(h('div', { class: 'cs-news' }, h('b', null, x.name + '　' + csMoney(x.price)), h('div', { class: 'small' }, x.intro))); }); }
    CS.stockFeed(host, S, st).forEach(function (n) { news.appendChild(n); });
  }
  return function () { off(); stage.stop(); };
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

/* ---------------- 工作人員：主控（主持人）＋交易櫃檯 ---------------- */
CS.stockPanel = function (box, host, D) {
  var h = host.h, S = csStockCfg(host.data), chW = host.ch('w-stock'), stage = host.stage('stock'), items = [], pend = [], mode = host.load('smode', 'desk'), last = '', sq = host.load('ssq', '') || '';
  if (!S.stocks.length) { box.appendChild(h('div', { class: 'card cs-card' }, '還沒有股市劇本：到管理端「遊戲資源包」這個活動的設定填「股市劇本」。')); return null; }
  var seg = h('div', { class: 'cs-seg' }), body = h('div');
  box.appendChild(seg); box.appendChild(body);
  [['desk', '交易櫃檯', 'swap'], ['host', '主控', 'mic'], ['check', '劇本檢查', 'calc']].forEach(function (x, k) { seg.appendChild(h('button', { type: 'button', class: 'cs-segb' + (mode === x[0] ? ' on' : ''), onclick: function () { mode = x[0]; host.save('smode', mode); [].forEach.call(seg.children, function (b, j) { b.classList.toggle('on', j === k); }); render(true); } }, CS.it(host, x[2], x[1]))); });
  stage.on(function () { render(true); });
  function cur() { return stage.get() || { i: -1, lock: false, out: {} }; }
  function book() { return csStockBook(items.concat(pend)); }
  function load() { return host.inbox(chW, 0).then(function (r) { items = r.items || []; pend = pend.filter(function (p) { return !items.some(function (x) { return x.d && x.d.id === p.d.id; }); }); render(true); publish(); }, function () {}); }
  /** 主控那支手機：把持股放進狀態（學員看得到自己小隊的） */
  function publish() {
    if (mode !== 'host' || !(cur().i >= 0)) return;
    var hd = book().hold;
    if (JSON.stringify(hd) !== JSON.stringify(cur().hold || {})) stage.patch({ hold: hd });
  }
  function render(force) {
    var sig = JSON.stringify([mode, cur(), items.length, pend.length, sq]);
    if (!force && sig === last) return; last = sig;
    clear(body);
    if (mode === 'desk') desk(); else if (mode === 'host') ctrl(); else check();
  }
  /* ---- 交易櫃檯 ---- */
  var buyQ = {}, who = '';
  function desk() {
    var st = cur(), P = csStockPrices(S, st.i, st.out).p, can = csStockCan(S, st), B = book(), my = B.hold[String(sq)] || {};
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'swap', '交易櫃檯')), h('span', { class: 'cs-phase ' + (can.buy ? 'open' : can.sell ? 'closed' : 'draw') }, can.buy ? '交易中' : can.sell ? '只能賣出' : can.why)));
    if (S.note) c.appendChild(h('div', { class: 'cs-note' }, S.note));
    c.appendChild(h('div', { class: 'cs-lbl' }, '學員序號（輸入就換到他的小隊）'));
    var sp = CS.pidInput(host, function (p) { if (!p.squad) return; sq = String(p.squad); who = p.name; host.save('ssq', sq); setTimeout(function () { render(true); }, 400); });
    c.appendChild(sp.el);
    c.appendChild(h('div', { class: 'cs-lbl' }, '小隊' + (who ? '　（' + who + '）' : '')));
    c.appendChild(CS.squadPicker(host, D, sq, function (n) { sq = n; who = ''; host.save('ssq', n); render(true); }));
    body.appendChild(c);
    if (!sq) return;
    var t = h('div', { class: 'card cs-card' });
    t.appendChild(h('div', { class: 'cs-t' }, csSq(sq) + '　持股市值 ' + csMoney(csStockValue(my, P))));
    S.stocks.forEach(function (x) {
      var q = buyQ[x.id] || 1, qn = h('b', { class: 'cs-qn' }, String(q)), have = my[x.id] || 0;
      var setQ = function (v) { buyQ[x.id] = Math.max(1, v); render(true); };
      t.appendChild(h('div', { class: 'cs-trade' },
        h('div', { class: 'cs-trade-n' }, h('b', null, x.name), h('div', { class: 'small' }, csMoney(P[x.id]) + ' / 張・持有 ' + have + ' 張')),
        h('div', { class: 'cs-qty' }, h('button', { type: 'button', class: 'btn sm', onclick: function () { setQ(q - 1); } }, '－'), qn, h('button', { type: 'button', class: 'btn sm', onclick: function () { setQ(q + 1); } }, '＋'), h('button', { type: 'button', class: 'btn sm ghost', onclick: function () { setQ(q + 5); } }, '+5')),
        h('div', { class: 'cs-trade-b' },
          h('button', { type: 'button', class: 'btn sm cs-buy', disabled: !can.buy, onclick: function () { trade(x, q, P[x.id]); } }, '買 ' + csMoney(q * P[x.id])),
          h('button', { type: 'button', class: 'btn sm cs-sell', disabled: !can.sell || have < q, onclick: function () { trade(x, -q, P[x.id]); } }, '賣 ' + csMoney(q * P[x.id])))));
    });
    body.appendChild(t);
    var hist = csLive(csStaffItems(items.concat(pend))).filter(function (x) { return x.d.k === 'trade' && String(x.d.sq) === String(sq); }).sort(function (a, b) { return b.t - a.t; });
    var hc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '這一隊的交易'));
    if (!hist.length) hc.appendChild(h('div', { class: 'small muted' }, '還沒有交易。'));
    hist.slice(0, 30).forEach(function (x) {
      var d = x.d, nm = (S.stocks.filter(function (y) { return y.id === d.s; })[0] || {}).name || d.s;
      hc.appendChild(h('div', { class: 'cs-tx' + (x.c === 'w-me' ? ' pend' : '') }, h('div', { class: 'grow' }, h('b', null, (d.q > 0 ? '買 ' : '賣 ') + nm + ' ' + Math.abs(d.q) + ' 張'), ' @ ' + csMoney(d.p), h('div', { class: 'small muted' }, csHm(x.t) + '・' + (x.name || '') + '・' + (d.q > 0 ? '收 ' : '付 ') + csMoney(Math.abs(d.q * d.p)))),
        x.c === 'w-me' ? null : h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '作廢這筆交易？', '記錯才作廢（要把錢和股票退回去）。', '作廢', function () { put({ k: 'void', ref: d.id }); }); } }, '作廢')));
    });
    body.appendChild(hc);
  }
  function put(d) {
    d.id = d.id || csId('s');
    pend.push({ t: host.now(), c: 'w-me', name: host.me.name || '我', d: d });
    render(true);
    return host.submit(chW, d).then(function () { setTimeout(load, 800); }, function () { host.toast('網路不穩：已存在手機，連上自動送出'); });
  }
  function trade(x, q, p) {
    var st = cur(), can = csStockCan(S, st);
    if (q > 0 ? !can.buy : !can.sell) { host.toast(can.why || '現在不能交易', true); return; }
    CS.confirm(host, (q > 0 ? '買進 ' : '賣出 ') + x.name, h('div', null, h('p', null, csSq(sq) + (q > 0 ? ' 買 ' : ' 賣 ') + Math.abs(q) + ' 張 × ' + csMoney(p)), h('p', { class: 'cs-big' }, q > 0 ? '向小隊收 ' + csMoney(q * p) : '付給小隊 ' + csMoney(-q * p))), q > 0 ? '已收錢，成交' : '已付錢，成交', function () {
      put({ k: 'trade', sq: String(sq), s: x.id, q: q, p: p, i: st.i, who: who || undefined }); buyQ[x.id] = 1;
      host.toast('成交：' + csSq(sq) + (q > 0 ? ' 買 ' : ' 賣 ') + x.name + ' ' + Math.abs(q) + ' 張');
    });
  }
  /* ---- 主控 ---- */
  function ctrl() {
    var st = cur(), i = st.i, next = S.steps[i + 1], P = csStockPrices(S, i, st.out).p, P0 = csStockPrices(S, i - 1, st.out).p;
    var c = h('div', { class: 'card cs-card' });
    c.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, CS.it(host, 'mic', '股市主控')), h('span', { class: 'cs-phase ' + (st.lock ? 'closed' : i >= 0 ? 'open' : '') }, i < 0 ? '還沒開盤' : st.lock ? '鎖盤中' : '交易中')));
    if (i >= 0 && st.t0) {
      var nm = next ? csStockMin(next.at) : null;
      c.appendChild(h('div', { class: 'small' }, '開盤時間 ' + csHm(st.t0) + (next && nm !== null ? '・下一步「' + next.title + '」預定 ' + csHm(st.t0 + nm * 60000) : '')));
    }
    var row = h('div', { class: 'cs-row wrap' });
    if (next) row.appendChild(h('button', { class: 'btn primary big', type: 'button', onclick: function () { runNext(next); } }, (i < 0 ? '▶ 開盤：' : '▶ 執行：') + next.at + ' ' + next.title));
    if (i >= 0 && (S.steps[i] || {}).kind !== 'final') row.appendChild(st.lock ? h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ lock: false }); } }, CS.it(host, 'play', '恢復交易')) : h('button', { class: 'btn', type: 'button', onclick: function () { stage.patch({ lock: true }); } }, CS.it(host, 'lock', '鎖盤')));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'stock' }), target: '_blank', rel: 'noopener' }, CS.it(host, 'screen', '看板投影')));
    c.appendChild(row);
    if (i >= 0) c.appendChild(h('div', { class: 'small muted' }, '「執行」會自動鎖盤、算新股價；照下面台詞播報完按「恢復交易」。這支手機會每 20 秒把各隊持股更新到學員手機（保持這一頁開著）。'));
    body.appendChild(c);
    // 台詞
    if (i >= 0) {
      var s = S.steps[i], tp = h('div', { class: 'card cs-card cs-prompt' }, h('div', { class: 'cs-t' }, CS.it(host, 'scroll', '台詞：' + s.at + ' ' + s.title)));
      s.settle.forEach(function (rid) { var r = S.rumors[rid], o = r && st.out && r.outcomes[st.out[rid]]; if (o) tp.appendChild(h('div', { class: 'cs-say res' }, h('small', null, '開獎：' + r.title + ' → ' + o.label), o.say)); });
      if (s.event) tp.appendChild(h('div', { class: 'cs-say ev' }, h('small', null, '確定事件：' + (s.event.head || '')), s.event.say || ''));
      if (s.kind === 'adj') tp.appendChild(h('div', { class: 'cs-say adj' }, h('small', null, '盤中快訊：' + s.head), s.say));
      else if (s.say) tp.appendChild(h('div', { class: 'cs-say' }, s.say));
      s.rumors.forEach(function (r) { tp.appendChild(h('div', { class: 'cs-say rum' }, h('small', null, '新傳聞（下次開盤開獎）：' + r.title), r.say)); });
      body.appendChild(tp);
    }
    // 股價
    var pc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '目前股價'));
    var tb = h('table', { class: 'cs-table' }, h('thead', null, h('tr', null, h('th', null, '股票'), h('th', null, '上一步'), h('th', null, '現在'), h('th', null, '漲跌'))));
    var tbd = h('tbody');
    S.stocks.forEach(function (x) { var a = csArrow(P[x.id], i > 0 ? P0[x.id] : x.price); tbd.appendChild(h('tr', null, h('td', null, x.name), h('td', null, csMoney(i > 0 ? P0[x.id] : x.price)), h('td', null, h('b', null, csMoney(P[x.id]))), h('td', { class: 'cs-' + a[0] }, a[1]))); });
    tb.appendChild(tbd); pc.appendChild(tb); body.appendChild(pc);
    // 各隊持股
    var B = book(), hc = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '各隊持股市值'));
    csSquadList(D).forEach(function (n) { var v = csStockValue(B.hold[String(n)], P); hc.appendChild(h('div', { class: 'cs-row' }, h('span', { class: 'grow' }, csSq(n)), h('span', { class: 'small muted' }, S.stocks.filter(function (x) { return (B.hold[String(n)] || {})[x.id]; }).map(function (x) { return x.name + ' ' + B.hold[String(n)][x.id]; }).join('、')), h('b', null, csMoney(v)))); });
    body.appendChild(hc);
    // 流程表
    var fl = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, '流程'));
    S.steps.forEach(function (s2) { fl.appendChild(h('div', { class: 'cs-step' + (s2.i <= i ? ' done' : '') + (s2.i === i ? ' cur' : '') }, h('b', null, s2.at), ' ', s2.title, s2.noBuy ? h('span', { class: 'cs-pill warn' }, '只能賣') : null)); });
    if (i >= 0) fl.appendChild(h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { CS.confirm(host, '退回上一步？', '股價回到「' + (S.steps[i - 1] ? S.steps[i - 1].title : '開盤前') + '」，這一步開獎的傳聞結果也會清掉。只在按錯時用。', '退回', function () { var o = Object.assign({}, st.out || {}); S.steps[i].settle.forEach(function (r) { delete o[r]; }); stage.patch({ i: i - 1, out: o, lock: true }); }); } }, '↩ 退回上一步'));
    body.appendChild(fl);
  }
  function runNext(next) {
    var st = cur(), out = Object.assign({}, st.out || {}), b = h('div', { class: 'cs-form' }), pick = {};
    b.appendChild(h('p', null, '執行「' + next.at + ' ' + next.title + '」：自動鎖盤、算新股價' + (next.kind === 'final' ? '，然後收盤（停止一切買賣）' : '') + '。'));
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
      var p = { i: next.i, out: out, lock: true };
      if (next.i === 0 || !st.t0) p.t0 = host.now() - (csStockMin(next.at) || 0) * 60000;
      stage.patch(p); host.fx.sound('drum');
      return true;
    } }] });
  }
  /* ---- 劇本檢查：每條路徑的最後股價、有沒有零頭 ---- */
  function check() {
    var c = h('div', { class: 'card cs-card' }, h('div', { class: 'cs-t' }, CS.it(host, 'calc', '劇本檢查')));
    var paths = csStockPaths(S), odd = [];
    S.steps.forEach(function (s, i) { csStockPaths(S).forEach(function (p) { var pr = csStockPrices(S, i, p.out).p; Object.keys(pr).forEach(function (k) { if (pr[k] % 100) odd.push(s.title + ' ' + k + ' ' + pr[k]); }); }); });
    c.appendChild(h('div', { class: odd.length ? 'cs-note warn' : 'cs-note' }, odd.length ? '有不是 100 倍數的股價：' + odd.slice(0, 6).join('、') + (odd.length > 6 ? '…' : '') : '✓ 每一步、每條路徑的股價都是 100 的倍數'));
    c.appendChild(h('div', { class: 'small muted' }, '共 ' + paths.length + ' 種結局（' + Object.keys(S.rumors).length + ' 則傳聞）。每支股票最後的股價範圍：'));
    S.stocks.forEach(function (x) {
      var v = paths.map(function (p) { return p.p[x.id]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      c.appendChild(h('div', { class: 'cs-row' }, h('b', { class: 'grow' }, x.name), h('span', null, csMoney(x.price) + ' → ' + csMoney(lo) + (hi !== lo ? '～' + csMoney(hi) : '')), h('span', { class: 'small muted' }, '最多 ' + (Math.round(hi / x.price * 10) / 10) + ' 倍')));
    });
    body.appendChild(c);
  }
  load();
  var s1 = host.every(20000, load), s2 = host.every(2000, function () { render(false); });
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 投影：看板 ---------------- */
CS.stockShow = function (el, host, D) {
  var h = host.h, S = csStockCfg(host.data), stage = host.stage('stock', { watch: true }), last = '', lastI = -2;
  var top = h('div', { class: 'cs-s-sthead' }), board = h('div', { class: 'cs-s-board' }), side = h('div', { class: 'cs-s-feed' });
  el.appendChild(top); el.appendChild(h('div', { class: 'cs-s-stmain' }, board, side));
  function render() {
    var st = stage.get() || { i: -1 }, i = st.i, P = csStockPrices(S, i, st.out).p, P0 = csStockPrices(S, i - 1, st.out).p, next = S.steps[i + 1], can = csStockCan(S, st);
    var nm = next && st.t0 ? csStockMin(next.at) : null, left = nm !== null ? Math.max(0, Math.round((st.t0 + nm * 60000 - host.now()) / 1000)) : null;
    var sig = JSON.stringify([st.i, st.lock, st.out, left]);
    if (sig === last) return; last = sig;
    clear(top);
    top.appendChild(h('div', { class: 'cs-s-title' }, S.title));
    top.appendChild(h('div', { class: 'cs-s-status ' + (can.buy || can.sell ? 'open' : 'lock') }, i < 0 ? '即將開盤' : st.lock ? '鎖盤中' : (S.steps[i].kind === 'final' ? '已收盤' : can.buy ? '交易中' : '只能賣出'), left !== null && S.steps[i] && S.steps[i].kind !== 'final' ? h('span', { class: 'cs-s-next' }, '　下一步「' + next.title + '」' + (left > 0 ? Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2) : '即將開始')) : null));
    clear(board);
    S.stocks.forEach(function (x) {
      var a = csArrow(P[x.id], i > 0 ? P0[x.id] : x.price);
      board.appendChild(h('div', { class: 'cs-s-st ' + a[0] + (i !== lastI ? ' flash' : '') }, h('div', { class: 'cs-s-stn' }, x.name), h('div', { class: 'cs-s-stp' }, csMoney(P[x.id])), h('div', { class: 'cs-s-stc' }, a[1])));
    });
    if (i !== lastI) { if (lastI > -2 && i >= 0) host.fx.sound('drum'); lastI = i; }
    clear(side);
    side.appendChild(h('div', { class: 'cs-s-feedt' }, '快訊'));
    CS.stockFeed(host, S, st).slice(0, 3).forEach(function (n) { side.appendChild(n); });
  }
  var s1 = host.every(500, render);
  return function () { s1(); stage.stop(); };
};
