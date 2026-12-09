/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 賭場・樂透：一人一張券（設定可改），從 1～49 選 4 個號碼；主持人開獎（隨機或輸入現場抽出的號碼），手機和投影同步一顆一顆開。
 *   狀態  host.stage('lotto')：{ round, phase: open｜closed｜draw, closedAt, draw: { n, at, gap, hand } }
 *   簽注  收件 in-lotto：學員 { r, n, k }；櫃檯代填紙本券 { r, n, k, paper: { name, sq } }（學員看不到別人的）
 *   兌獎  收件 w-lotto-pay：{ k:'paid', key, amt }｜{ k:'void', ref }
 */
function csLottoCfg(data) {
  data = data || {};
  var pick = csInt(data.lottoPick, 4, 1, 10), max = csInt(data.lottoMax, 49, pick + 1, 99);
  var prizes = [];
  csLines(data.lottoPrizes || '4 頭獎 20000\n3 貳獎 10000\n2 參獎 2000').forEach(function (l) {
    var m = /^(\d{1,2})\s+(\S+)\s+(\d+)/.exec(l.replace(/[,，$]/g, ''));
    if (m && Number(m[1]) <= pick) prizes.push({ m: Number(m[1]), name: m[2].slice(0, 10), amt: Number(m[3]) });
  });
  prizes.sort(function (a, b) { return b.m - a.m; });
  prizes.forEach(function (p, i) { p.lv = i === 0 ? 'jackpot' : i === 1 ? 'big' : 'small'; });
  return { pick: pick, max: max, prizes: prizes, tickets: csInt(data.lottoTickets, 1, 1, 20), countdown: csInt(data.lottoCountdown, 10, 3, 60), gap: csInt(data.lottoGap, 3, 1, 10) };
}
function csLottoValid(n, L) {
  if (!Array.isArray(n) || n.length !== L.pick) return false;
  var seen = {};
  return n.every(function (x) { x = Number(x); if (!(x >= 1 && x <= L.max) || x !== Math.floor(x) || seen[x]) return false; seen[x] = 1; return true; });
}
function csLottoMatch(n, dr) { return n.filter(function (x) { return dr.n.indexOf(Number(x)) >= 0; }).length; }
/** 中了哪個獎（回傳獎項，沒中 null） */
function csLottoPrize(n, dr, L) { var m = csLottoMatch(n, dr); return L.prizes.filter(function (p) { return p.m === m; })[0] || null; }
/** 「3 8 15 22」→ [3,8,15,22]；不對回傳錯誤字串 */
function csLottoParse(text, L) {
  var n = (String(text || '').match(/\d+/g) || []).map(Number);
  if (n.length !== L.pick) return '要剛好 ' + L.pick + ' 個號碼（現在 ' + n.length + ' 個）';
  if (!csLottoValid(n, L)) return '號碼要在 1～' + L.max + '，不能重複';
  return n;
}
function csLottoRand(k, max) {
  var pool = [], out = [], r = new Uint32Array(k);
  for (var i = 1; i <= max; i++) pool.push(i);
  (window.crypto || window.msCrypto).getRandomValues(r);
  for (var j = 0; j < k; j++) out.push(pool.splice(r[j] % pool.length, 1)[0]);
  return out;
}
function csLottoProg(dr, now) {
  if (!dr) return null;
  var g = (dr.gap || 3) * 1000, k = 0;
  while (k < dr.n.length && now >= dr.at + k * g) k++;
  return { k: k, done: now >= dr.at + dr.n.length * g + 1200, before: now < dr.at, left: Math.ceil((dr.at - now) / 1000) };
}
function csPad(x) { return (x < 10 ? '0' : '') + x; }
function csLottoSort(a) { return a.slice().sort(function (x, y) { return x - y; }); }
/** 本期簽注：這一期、截止前（+2 秒）送到、號碼正確；同一人同一張只算一次。每人最多 L.tickets 張（紙本代填每個名字分開算） */
function csLottoTally(items, st, L) {
  var out = { tickets: [], late: 0, bad: 0, over: 0, win: [], payout: 0 }, cut = st.closedAt ? st.closedAt + 2000 : Infinity, dr = st.phase === 'draw' ? st.draw : null, seen = {}, per = {};
  items.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (x) {
    var d = x.d; if (!d || d.r !== st.round || !d.k) return;
    var key = x.c + '|' + d.k; if (seen[key]) return; seen[key] = 1;
    if (!csLottoValid(d.n, L)) { out.bad++; return; }
    if (x.t > cut) { out.late++; return; }
    var paper = d.paper && /^[wu]/.test(String(x.c)), owner = paper ? 'p:' + d.paper.name + '|' + d.paper.sq : x.c;
    per[owner] = (per[owner] || 0) + 1;
    if (per[owner] > L.tickets) { out.over++; return; }
    var tk = { key: key, c: x.c, name: paper ? d.paper.name : x.name, squad: paper ? String(d.paper.sq || '') : x.squad, paper: !!paper, n: csLottoSort(d.n), t: x.t, code: String(d.k).slice(-5).toUpperCase() };
    if (dr) { tk.m = csLottoMatch(d.n, dr); tk.prize = csLottoPrize(d.n, dr, L); if (tk.prize) { out.win.push(tk); out.payout += tk.prize.amt; } }
    out.tickets.push(tk);
  });
  out.win.sort(function (a, b) { return b.m - a.m || a.t - b.t; });
  return out;
}
var CS_LT_PHASE = { open: '開放填券', closed: '已截止', draw: '開獎' };
function csBallCls(x) { return 'cs-ball c' + Math.min(4, Math.floor((Number(x) - 1) / 10)); }
function csLottoBalls(host, dr, pr, o) {
  var h = host.h, row = h('div', { class: 'cs-balls' + (o && o.big ? ' big' : '') });
  for (var i = 0; i < dr.n.length; i++) row.appendChild(i < pr.k ? h('span', { class: csBallCls(dr.n[i]) + ' pop' }, csPad(dr.n[i])) : h('span', { class: 'cs-ball wait' }, '?'));
  return row;
}

/* ---------------- 學員 ---------------- */
CS.lottoPlayer = function (box, host, D) {
  var h = host.h, L = csLottoCfg(host.data), chT = host.ch('in-lotto'), stage = host.stage('lotto'), st = { round: 1, phase: 'open' }, server = [], serverAt = 0;
  var local = host.load('lotto', []) || [], sel = [], fxDone = host.load('lottofx', {}) || {}, last = '';
  var head = h('div', { class: 'card cs-card' }), drawBox = h('div', { class: 'card cs-card cs-drawbox' }), form = h('div', { class: 'card cs-card' }), mine = h('div', { class: 'card cs-card' });
  [head, drawBox, form, mine].forEach(function (x) { box.appendChild(x); });
  var off = stage.on(function (s) { if (s && s.round) { var ch = s.phase !== st.phase || s.round !== st.round; st = s; render(true); if (ch && s.phase !== 'open') setTimeout(refresh, 2500); } });
  function mineNow() {
    var byK = {}; server.forEach(function (x) { if (x.d && x.d.k) byK[x.d.k] = x; });
    var q = {}; host.queued(chT).forEach(function (d) { if (d && d.k) q[d.k] = 1; });
    var cut = st.closedAt ? st.closedAt + 2000 : Infinity;
    return local.filter(function (t) { return t.r === st.round; }).map(function (t) {
      var sv = byK[t.k], s = sv ? (sv.t <= cut ? 'ok' : 'late') : q[t.k] ? 'queued' : 'sending';
      if (!sv && st.phase !== 'open') s = serverAt > cut ? 'lost' : 'checking';
      return { t: t, st: s };
    });
  }
  function render(force) {
    var dr = st.phase === 'draw' ? st.draw : null, pr = dr ? csLottoProg(dr, host.now()) : null, mt = mineNow();
    var sig = JSON.stringify([st, pr, mt.map(function (x) { return x.t.k + x.st; }), sel]);
    if (!force && sig === last) return; last = sig;
    clear(head);
    head.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '🎱 樂透・第 ' + st.round + ' 期'), h('span', { class: 'cs-phase ' + st.phase }, dr ? (pr.done ? '已開獎' : '開獎中') : CS_LT_PHASE[st.phase])));
    head.appendChild(h('div', { class: 'small muted' }, '從 1～' + L.max + ' 選 ' + L.pick + ' 個號碼，每人 ' + L.tickets + ' 張。' + L.prizes.map(function (p) { return '中 ' + p.m + ' 個 ' + csMoney(p.amt); }).join('、') + '。'));
    // 開獎
    clear(drawBox); drawBox.style.display = dr ? '' : 'none';
    if (dr) {
      drawBox.appendChild(h('div', { class: 'cs-t' }, '開獎號碼'));
      if (pr.before) drawBox.appendChild(h('div', { class: 'cs-cd' }, '倒數 ', h('b', null, String(Math.max(0, pr.left))), ' 秒'));
      drawBox.appendChild(csLottoBalls(host, dr, pr));
    }
    // 填券
    clear(form);
    if (st.phase !== 'open') form.appendChild(h('div', { class: 'cs-closed' }, st.phase === 'closed' ? '⏸ 已截止，等主持人開獎' : '本期已開獎'));
    else if (mt.length >= L.tickets) form.appendChild(h('div', { class: 'cs-closed' }, '✅ 你的 ' + L.tickets + ' 張都填好了，等開獎吧！'));
    else {
      form.appendChild(h('div', { class: 'cs-t' }, '第 ' + (mt.length + 1) + ' 張　', h('span', { class: 'small' }, '已選 ' + sel.length + '/' + L.pick)));
      var g = h('div', { class: 'cs-numgrid' });
      for (var i = 1; i <= L.max; i++) (function (x) {
        g.appendChild(h('button', { type: 'button', class: 'cs-num' + (sel.indexOf(x) >= 0 ? ' on' : ''), onclick: function () {
          var p = sel.indexOf(x);
          if (p >= 0) sel.splice(p, 1); else if (sel.length < L.pick) sel.push(x); else { host.toast('最多選 ' + L.pick + ' 個'); return; }
          render(true);
        } }, csPad(x)));
      })(i);
      form.appendChild(g);
      form.appendChild(h('div', { class: 'cs-row' }, h('button', { class: 'btn', type: 'button', onclick: function () { sel = csLottoRand(L.pick, L.max); render(true); } }, '🎲 電腦選號'),
        h('button', { class: 'btn ghost', type: 'button', onclick: function () { sel = []; render(true); } }, '清除'), h('span', { class: 'grow' }),
        h('button', { class: 'btn primary', type: 'button', disabled: sel.length !== L.pick, onclick: submit }, '送出這張')));
    }
    // 我的券
    clear(mine);
    mine.appendChild(h('div', { class: 'cs-t' }, '我的樂透券'));
    if (!mt.length) mine.appendChild(h('div', { class: 'small muted' }, st.phase === 'open' ? '還沒填。' : '這一期沒有填券。'));
    mt.forEach(function (x) {
      var row = h('div', { class: 'cs-tk ' + x.st }), balls = h('div', { class: 'cs-balls sm' });
      x.t.n.forEach(function (n) { balls.appendChild(h('span', { class: 'cs-ball mine' + (dr && dr.n.slice(0, pr.k).indexOf(n) >= 0 ? ' hit' : '') }, csPad(n))); });
      var tag = { ok: '已送出', queued: '等網路，連上自動送出', late: '截止後才送到，不算', lost: '截止前沒送到，不算', checking: '確認中…', sending: '送出中…' }[x.st];
      var win = null;
      if (dr && pr.done && x.st === 'ok') {
        var p = csLottoPrize(x.t.n, dr, L);
        tag = p ? '🎉 ' + p.name + ' ' + csMoney(p.amt) : '沒中（' + csLottoMatch(x.t.n, dr) + ' 個號碼）';
        row.classList.add(p ? 'win' : 'miss');
        if (p) win = h('div', { class: 'cs-claim' }, '拿這個畫面到兌獎處領獎，兌獎碼 ', h('b', null, String(x.t.k).slice(-5).toUpperCase()));
      }
      row.appendChild(balls); row.appendChild(h('div', { class: 'cs-tag' }, tag)); if (win) row.appendChild(win);
      mine.appendChild(row);
    });
    if (dr && pr.done) finish(dr, mt);
  }
  function finish(dr, mt) {
    var k = st.round + ':' + dr.at;
    if (fxDone[k]) return;
    fxDone[k] = 1; host.save('lottofx', fxDone);
    var best = mt.filter(function (x) { return x.st === 'ok'; }).map(function (x) { return csLottoPrize(x.t.n, dr, L); }).filter(Boolean).sort(function (a, b) { return b.m - a.m; })[0];
    if (!mt.length) return;
    if (best) { host.fx.fireworks({ n: best.lv === 'jackpot' ? 8 : 3 }); host.fx.banner('🎉 ' + best.name + ' ' + csMoney(best.amt)); host.fx.sound('win'); host.fx.buzz(300); }
    else host.fx.sound('bad');
  }
  function submit() {
    if (st.phase !== 'open') { host.toast('已截止'); return; }
    if (!csLottoValid(sel, L)) return;
    var t = { r: st.round, n: csLottoSort(sel), k: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
    local.push(t); host.save('lotto', local.slice(-40)); sel = [];
    host.submit(chT, t).then(refresh, function () {});
    host.toast('已送出，祝你好運！'); render(true);
  }
  function refresh() { var t0 = host.now(); return host.inbox(chT, 0).then(function (r) { server = r.items || []; serverAt = t0; render(true); }, function () {}); }
  refresh();
  var s1 = host.every(250, function () { render(false); }), s2 = host.every(60000, refresh);
  return function () { s1(); s2(); off(); stage.stop(); };
};

/* ---------------- 主持人／兌獎處 ---------------- */
CS.lottoPanel = function (box, host, D) {
  var h = host.h, L = csLottoCfg(host.data), chT = host.ch('in-lotto'), chP = host.ch('w-lotto-pay'), stage = host.stage('lotto'), items = [], pays = [], last = '';
  var ctrl = h('div', { class: 'card cs-card' }), paper = h('div', { class: 'card cs-card' }), res = h('div', { class: 'card cs-card' });
  [ctrl, paper, res].forEach(function (x) { box.appendChild(x); });
  stage.on(function () { render(true); });
  function cur() { return stage.get() || { round: 1, phase: 'open' }; }
  function set(p) { return stage.patch(Object.assign({ round: cur().round, phase: cur().phase }, p)); }
  function load() {
    return Promise.all([host.inbox(chT, 0), host.inbox(chP, 0)]).then(function (r) { items = r[0].items || []; pays = csLive(csStaffItems(r[1].items || [])); render(true); }, function () {});
  }
  function draw(nums) {
    var c = cur(), now = host.now();
    set({ phase: 'draw', closedAt: c.phase === 'open' || !c.closedAt ? now : c.closedAt, draw: { n: nums || csLottoRand(L.pick, L.max), at: now + L.countdown * 1000, gap: L.gap, hand: !!nums } });
    setTimeout(load, (L.countdown + L.gap * L.pick + 2) * 1000);
  }
  function askDraw() {
    var inp = h('input', { class: 'input', placeholder: '例如 3 8 15 22（留空＝電腦隨機）' });
    host.modal({ title: '開第 ' + cur().round + ' 期', body: h('div', { class: 'cs-form' }, h('p', null, '按下後停止填券，倒數 ' + L.countdown + ' 秒開始揭曉（投影和每支手機同步）。現場用實體方式抽號碼的話，把抽到的號碼填在下面。'), inp),
      actions: [{ text: '取消' }, { text: '開獎', cls: 'primary', onClick: function () {
        var v = inp.value.trim(), n = null;
        if (v) { n = csLottoParse(v, L); if (typeof n === 'string') { host.toast(n, true); return false; } }
        draw(n); return true;
      } }] });
  }
  function paidMap() { var m = {}; pays.forEach(function (x) { if (x.d.k === 'paid') m[x.d.key] = x; }); return m; }
  function render(force) {
    var c = cur(), T = csLottoTally(items, c, L), dr = c.phase === 'draw' ? c.draw : null, pr = dr ? csLottoProg(dr, host.now()) : null, paid = paidMap();
    var sig = JSON.stringify([c, items.length, pays.length, pr && pr.done, pr && pr.k]);
    if (!force && sig === last) return; last = sig;
    clear(ctrl);
    ctrl.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '🎱 樂透・第 ' + c.round + ' 期'), h('span', { class: 'cs-phase ' + c.phase }, dr ? (pr.done ? '已開獎' : '開獎中') : CS_LT_PHASE[c.phase])));
    ctrl.appendChild(h('div', { class: 'cs-kpis' }, h('div', { class: 'cs-kpi big' }, h('div', { class: 'small' }, '有效的券'), h('b', null, String(T.tickets.length))),
      T.late ? h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '截止後才送到'), h('b', null, String(T.late))) : null, T.over ? h('div', { class: 'cs-kpi' }, h('div', { class: 'small' }, '超過每人張數'), h('b', null, String(T.over))) : null));
    var row = h('div', { class: 'cs-row wrap' });
    if (c.phase === 'open') row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { set({ phase: 'closed', closedAt: host.now() }); } }, '⏸ 截止填券'));
    if (c.phase === 'closed') row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { set({ phase: 'open', closedAt: null }); } }, '▶ 重新開放'));
    if (c.phase !== 'draw') row.appendChild(h('button', { class: 'btn primary', type: 'button', onclick: askDraw }, '🎲 開獎'));
    if (c.phase === 'draw') row.appendChild(h('button', { class: 'btn', type: 'button', onclick: function () { CS.confirm(host, '開下一期？', '第 ' + (c.round + 1) + ' 期重新開放填券，這一期的中獎名單還留在「上一期」可以查。', '開下一期', function () { stage.set({ round: c.round + 1, phase: 'open', closedAt: null, draw: null }); load(); }); } }, '➡ 下一期'));
    row.appendChild(h('a', { class: 'btn ghost', href: host.link({ view: 'show', p: 'lotto' }), target: '_blank', rel: 'noopener' }, '📺 開獎投影'));
    row.appendChild(h('button', { class: 'btn ghost', type: 'button', onclick: load }, '↻'));
    ctrl.appendChild(row);
    if (dr) ctrl.appendChild(csLottoBalls(host, dr, pr));
    // 紙本代填
    clear(paper);
    paper.appendChild(h('div', { class: 'cs-t' }, '📝 紙本樂透券代填'));
    if (c.phase !== 'open') paper.appendChild(h('div', { class: 'small muted' }, '已截止，不能再代填。'));
    else {
      var nm = h('input', { class: 'input', placeholder: '姓名', maxlength: '20' }), nums = h('input', { class: 'input', placeholder: L.pick + ' 個號碼，例如 3 8 15 22', inputmode: 'numeric' }), sq = '';
      var sqBox = h('div'), drawSq = function () { clear(sqBox); sqBox.appendChild(CS.squadPicker(host, D, sq, function (n) { sq = n; drawSq(); }, { small: true })); };
      drawSq();
      var lp = CS.pidInput(host, function (p) { nm.value = p.name; sq = p.squad; drawSq(); nums.focus(); });
      paper.appendChild(h('div', { class: 'cs-form' }, lp.el, nm, sqBox, nums, h('button', { class: 'btn', type: 'button', onclick: function () {
        var n = csLottoParse(nums.value, L);
        if (!nm.value.trim()) { host.toast('請填姓名', true); return; }
        if (typeof n === 'string') { host.toast(n, true); return; }
        host.submit(chT, { r: c.round, n: csLottoSort(n), k: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), paper: { name: nm.value.trim().slice(0, 20), sq: sq } }).then(load, function () {});
        host.toast('已代填：' + nm.value.trim() + ' ' + csLottoSort(n).map(csPad).join(' '));
        nm.value = ''; nums.value = ''; lp.clear();
      } }, '代填這張')));
      paper.appendChild(h('div', { class: 'small muted' }, '沒帶手機、交紙本券的人在這裡輸入，開獎時一起對。'));
    }
    // 中獎名單
    clear(res);
    if (!dr || !pr.done) { res.appendChild(h('div', { class: 'cs-t' }, '中獎名單')); res.appendChild(h('div', { class: 'small muted' }, '開獎後出現。')); return; }
    var paidSum = T.win.filter(function (t) { return paid[t.key]; }).reduce(function (s, t) { return s + t.prize.amt; }, 0);
    res.appendChild(h('div', { class: 'cs-hd' }, h('div', { class: 'cs-t' }, '中獎名單'), h('span', { class: 'small' }, '應付 ' + csMoney(T.payout) + '・已兌 ' + csMoney(paidSum))));
    L.prizes.forEach(function (p) { var n = T.win.filter(function (t) { return t.prize === p; }).length; res.appendChild(h('div', { class: 'cs-row' }, h('b', null, p.name), h('span', { class: 'small' }, '中 ' + p.m + ' 個・' + csMoney(p.amt)), h('span', { class: 'grow' }), h('span', null, n + ' 張'))); });
    if (!T.win.length) res.appendChild(h('div', { class: 'cs-note' }, '這一期沒有人中獎。'));
    var q = h('input', { class: 'input', placeholder: '搜尋姓名或兌獎碼' }), list = h('div', { class: 'cs-list' });
    var drawList = function () {
      clear(list);
      var s = q.value.trim().toUpperCase();
      T.win.filter(function (t) { return !s || String(t.name).toUpperCase().indexOf(s) >= 0 || t.code.indexOf(s) >= 0; }).forEach(function (t) {
        var pd = paid[t.key];
        list.appendChild(h('div', { class: 'cs-tx' + (pd ? ' done' : '') }, h('div', { class: 'grow' }, h('b', null, t.name), t.squad ? '（' + csSq(t.squad) + '）' : '', t.paper ? ' 📝' : '', h('div', { class: 'small muted' }, t.prize.name + ' ' + csMoney(t.prize.amt) + '・' + t.n.map(csPad).join(' ') + '・兌獎碼 ' + t.code)),
          pd ? h('button', { class: 'btn sm ghost', type: 'button', onclick: function () { host.submit(chP, { k: 'void', ref: pd.d.id }).then(load); } }, '✓ 已兌（取消）')
            : h('button', { class: 'btn sm primary', type: 'button', onclick: function () { host.submit(chP, { k: 'paid', id: csId('lp'), key: t.key, amt: t.prize.amt }).then(load); host.toast(t.name + ' 已兌獎 ' + csMoney(t.prize.amt)); } }, '兌獎')));
      });
    };
    q.addEventListener('input', drawList);
    res.appendChild(q); res.appendChild(list); drawList();
  }
  load();
  var s1 = host.every(1000, function () { render(false); }), s2 = host.every(20000, load);
  return function () { s1(); s2(); stage.stop(); };
};

/* ---------------- 投影：開獎 ---------------- */
CS.lottoShow = function (el, host, D) {
  var h = host.h, L = csLottoCfg(host.data), chT = host.ch('in-lotto'), stage = host.stage('lotto', { watch: true }), items = [], last = '', party = '';
  var title = h('div', { class: 'cs-s-title' }), status = h('div', { class: 'cs-s-status' }), cv = h('canvas', { class: 'cs-drum', width: 520, height: 520 }), cd = h('div', { class: 'cs-s-cd' }), tray = h('div', { class: 'cs-s-tray' }), res = h('div', { class: 'cs-s-res' });
  el.appendChild(title); el.appendChild(status);
  el.appendChild(h('div', { class: 'cs-s-main' }, h('div', { class: 'cs-s-drumwrap' }, cv, cd), h('div', { class: 'cs-s-side' }, tray, res)));
  function load() { host.inbox(chT, 0).then(function (r) { items = r.items || []; last = ''; }, function () {}); }
  var balls = [], R = 240, cx = 260, cy = 260, COL = ['#f2c14e', '#3a86ff', '#e63946', '#2a9d8f', '#8e5bd6'], shown = -1;
  function reset(skip) { balls = []; for (var i = 1; i <= L.max; i++) if (!skip || skip.indexOf(i) < 0) balls.push({ n: i, x: cx + (Math.random() - 0.5) * 200, y: cy + 60 + Math.random() * 120, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4 }); }
  reset();
  var alive = true;
  function frame() {
    if (!alive) return;
    var g = cv.getContext('2d'), c = stage.get() || {}, dr = c.phase === 'draw' ? c.draw : null, pr = dr ? csLottoProg(dr, host.now()) : null;
    var e = dr && !pr.done ? 1.4 : c.phase === 'open' ? 0.35 : 0.2;
    g.clearRect(0, 0, 520, 520);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,215,120,.7)'; g.lineWidth = 5; g.stroke();
    balls.forEach(function (b) {
      b.vy += 0.12; b.vx += (Math.random() - 0.5) * e; b.vy += (Math.random() - 0.62) * e * 1.4; b.vx *= 0.99; b.vy *= 0.99; b.x += b.vx; b.y += b.vy;
      var dx = b.x - cx, dy = b.y - cy, d = Math.sqrt(dx * dx + dy * dy), lim = R - 22;
      if (d > lim) { var nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny; b.vx -= 1.9 * dot * nx; b.vy -= 1.9 * dot * ny; b.x = cx + nx * lim; b.y = cy + ny * lim; }
      g.fillStyle = COL[Math.min(4, Math.floor((b.n - 1) / 10))]; g.beginPath(); g.arc(b.x, b.y, 20, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, 11, 0, 7); g.fill();
      g.fillStyle = '#222'; g.font = 'bold 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(b.n), b.x, b.y + 1);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  function render() {
    var c = stage.get() || { round: 1, phase: 'open' }, dr = c.phase === 'draw' ? c.draw : null, pr = dr ? csLottoProg(dr, host.now()) : null, T = csLottoTally(items, c, L);
    var sig = JSON.stringify([c, pr, items.length]);
    if (sig === last) return; last = sig;
    el.classList.toggle('done', !!(pr && pr.done));
    title.textContent = '🎱 ' + D.title + ' 樂透・第 ' + c.round + ' 期';
    status.textContent = dr ? (pr.done ? '開獎結果' : pr.before ? '即將開獎' : '開獎中…') : c.phase === 'open' ? '填券中・目前 ' + T.tickets.length + ' 張' : '已截止・共 ' + T.tickets.length + ' 張';
    clear(cd); cd.className = 'cs-s-cd' + (pr && pr.before ? ' on' : '');
    if (pr && pr.before) { cd.appendChild(h('b', null, String(Math.max(0, pr.left)))); if (pr.left <= 3 && pr.left > 0) host.fx.sound('tick'); }
    var k = pr ? pr.k : 0;
    if (!dr) { if (shown !== 0) reset(); shown = 0; }
    else if (k !== shown) { reset(dr.n.slice(0, k)); if (k > shown && !pr.done) host.fx.sound('pop'); shown = k; }
    clear(tray);
    if (dr) { tray.appendChild(csLottoBalls(host, dr, pr, { big: true })); if (pr.done) tray.appendChild(h('div', { class: 'cs-s-sorted' }, '大小順序：' + csLottoSort(dr.n).map(csPad).join('  '))); }
    else tray.appendChild(h('div', { class: 'cs-s-wait' }, c.phase === 'open' ? '打開手機「' + (host.activity ? host.activity.name : D.title) + '」→ 🎱 樂透，選 ' + L.pick + ' 個號碼！' : '等主持人開獎'));
    clear(res);
    if (dr && pr.done) {
      var key = c.round + ':' + dr.at;
      if (party !== key) { party = key; load(); host.fx.sound('win'); host.fx.fireworks({ n: 6 }); }
      L.prizes.forEach(function (p) {
        var w = T.win.filter(function (t) { return t.prize && t.prize.m === p.m; });
        res.appendChild(h('div', { class: 'cs-s-prow' + (w.length ? ' has ' + p.lv : '') }, h('b', null, p.name + ' ' + csMoney(p.amt)), h('span', null, w.length + ' 張'), h('span', { class: 'cs-s-names' }, w.slice(0, 14).map(function (t) { return t.name; }).join('、') + (w.length > 14 ? '…' : ''))));
      });
    }
  }
  load();
  var s1 = host.every(200, render), s2 = host.every(15000, load);
  return function () { alive = false; s1(); s2(); stage.stop(); };
};
