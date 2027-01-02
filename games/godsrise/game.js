/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 「阿匹居 RPG・諸神的試煉」demo（照郭老師建議書，內容暫定；答案不放在這裡）：
 *   ・世界觀：CHAOS／中立諸神／諸神後裔的後裔；兩陣營守憶方（A）、歸零方（B）。
 *   ・八個家族（每隊一家）：家訓、傳家物、天賜、詛咒。神明圖鑑：見過那位神的關就解開介紹。
 *   ・第一天（陣營未揭曉）：找諸神的關，掃綁小隊的密鑰；卡住撕「上古神諭卡」（每隊 3 張序號，用一次少一張，兩層提示）。
 *   ・第二天（城堡攻防）：第零關只揭曉陣營；雙方各有城堡＋副塔。過關與否由關主按，每關分數固定（trials[].pts）。
 *     築城：只能闖己方關，分數加城堡上限；攻城：己方關回血（先副塔）、敵方關攻擊（先副塔）；
 *     泰坦之戰：副塔全毀、不能回血，己方關改為蓄力。熟練度以小隊計。血量一律由 w-tower 紀錄依時間重算（grBattle）。
 *   ・控場（host.stage('ctrl')）：階段、陣營分配、全部揭曉、神的低語（廣播）、神諭卡序號、結局。
 *   ・主塔紀錄放在工作人員頻道 w-tower，工作人員手機統計後寫到同步頻道 war 給學員看。
 * 工作人員畫面分三頁：關主、隊輔、控場（網址 role=npc|guide|ctrl 可以直接指定）。
 */
CampGame.register({
  mount: function (el, host) {
    var ctx = grCtx(host.data);
    if (!ctx.npcs.length || ctx.F.length < 2) { el.appendChild(host.h('div', { class: 'card' }, '這個活動還沒設定關卡或陣營')); return; }
    var ctrl = host.stage('ctrl', { fast: 3000, slow: 10000 });
    if (host.param('view') === 'show') grShow(el, host, ctx, ctrl); else if (host.mode === 'player') grPlayer(el, host, ctx, ctrl); else grStaff(el, host, ctx, ctrl);
  }
});

var GR_PHASES = [
  { id: 'd1', day: 1, name: '第一天・線索環', say: '封印鬆動了。諸神在校園各處留下線索，一關接著一關。卡住的時候，可以撕開上古神諭卡。', guide: '陣營還沒揭曉。自由探索、不強制順序；撞關時帶隊繞一下或先做支線。' },
  { id: 'd2-0', day: 2, name: '第二天・真名之謎（第零關）', say: '你們被分成了兩邊，卻不知道為什麼。解開真名之謎，打開陣營信，就會知道答案。', guide: '第零關過了以後，給隊伍陣營鑰匙打開陣營信。天賜、詛咒從現在起生效。' },
  { id: 'd2-wall', day: 2, name: '築城・赫淮斯托斯之鍛', say: '以中心線為界，只能在自己的半場闖關。每一次過關，都讓你們的城堡更堅固。', guide: '隊伍只能待在己方半場、闖己方的關。' },
  { id: 'd2-war', day: 2, name: '攻城・阿瑞斯之戰', say: '中心線解除。己方關卡修復副塔與城堡；敵方關卡攻擊對方，先破副塔才能打城堡。', guide: '過關就按「通過」，系統自動判定回血或攻擊。' },
  { id: 'd2-final', day: 2, name: '決戰・泰坦之戰', say: '副塔全數崩毀，城堡無法再修復。敵方關卡直接攻擊城堡；己方關卡可以蓄力，讓下一次攻擊更重。', guide: '不能回血。己方關過關＝蓄力（只存一層）。' },
  { id: 'end', day: 2, name: '結局', say: '諸神的試煉結束了。', guide: '帶隊伍回集合地點。' }
];
function grPhase(st) { var id = st && st.phase || 'd1'; for (var i = 0; i < GR_PHASES.length; i++) if (GR_PHASES[i].id === id) return GR_PHASES[i]; return GR_PHASES[0]; }

function grCtx(D) {
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var npcs = arr(D.npcs).filter(function (n) { return n && n.id; }), byId = {};
  npcs.forEach(function (n, i) { n.no = i + 1; byId[n.id] = n; });
  var trials = arr(D.trials).filter(function (t) { return t && t.id; }), tById = {};
  trials.forEach(function (t) { tById[t.id] = t; });
  var F = arr(D.factions).filter(function (f) { return f && f.id; }).slice(0, 2), fById = {};
  F.forEach(function (f) { fById[f.id] = f; });
  var fams = {}; arr(D.families).forEach(function (x) { if (x && x.sq) fams[String(x.sq)] = x; });
  return { D: D, npcs: npcs, byId: byId, trials: trials, tById: tById, F: F, fById: fById, gods: arr(D.gods).filter(function (g) { return g && g.name; }), fams: fams,
    whispers: arr(D.whispers).filter(function (o) { return o && o.id; }),
    story: Array.isArray(D.story) ? D.story : String(D.story || '').split(/\n+/).filter(Boolean), nSq: Math.max(1, Number(D.squads) || 8),
    R: grRules(D) };
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
function hm(t) { var d = new Date(Number(t) + 8 * 3600000); return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()); }
function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + pad2(s % 60); }
function norm(v) { return String(v || '').toUpperCase().replace(/[\s\-_]/g, ''); }
function r1(v) { return Math.round(v * 10) / 10; }
/** 陣營分配：控場改過的優先，其次設定 teams，沒寫到的照奇偶 */
function grTeams(ctx, st) {
  var m = {}, F = ctx.F;
  String(ctx.D.teams || '').split(/[;；\n]/).forEach(function (part) {
    var x = part.split(/[:：]/); if (x.length < 2) return;
    var fid = x[0].trim(); x[1].split(/[,，\s]+/).forEach(function (n) { if (n.trim()) m[String(Number(n))] = fid; });
  });
  var o = st && st.teams || {};
  for (var i = 1; i <= ctx.nSq; i++) { var s = String(i); if (ctx.fById[o[s]]) m[s] = o[s]; else if (!ctx.fById[m[s]]) m[s] = F[(i - 1) % 2].id; }
  return m;
}
function grFam(ctx, sq) { return ctx.fams[String(sq)] || { name: '第 ' + sq + ' 小隊', gift: {}, curse: {} }; }
function grOther(ctx, fid) { return ctx.F[0].id === fid ? ctx.F[1] : ctx.F[0]; }
function salt(D) { return D.keySalt || 'godsrise'; }
function npcKey(host, D, id, sq) { return host.key('gr|' + salt(D) + '|' + host.scope + '|' + id + '|' + sq, 8); }
function npcCode(host, D, id, sq) { return id + '-' + npcKey(host, D, id, sq); }
function sideKey(host, D, sq) { return host.key('grside|' + salt(D) + '|' + host.scope + '|' + sq, 6); }
function sideCode(host, D, sq) { return 'S-' + sideKey(host, D, sq); }
/** 上古神諭卡：每隊 3 張，序號 XX-XXXX（綁小隊） */
function cardKey(host, D, sq, n) { return host.key('grcard|' + salt(D) + '|' + host.scope + '|' + sq + '|' + n, 6); }
function cardCode(host, D, sq, n) { var k = cardKey(host, D, sq, n); return k.slice(0, 2) + '-' + k.slice(2); }
/** 小隊頻道 → { got: {關: {at}}, side, cards: {1: {npc, at}} } */
function grTeamState(host, ctx, items, sq) {
  var got = {}, side = false, cards = {};
  items.slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); }).forEach(function (x) {
    var d = x.d || {}, at = Number(d.at) || x.t;
    if (d.side) { if (norm(d.key) === sideKey(host, ctx.D, sq)) side = true; return; }
    if (d.card) { var n = Number(d.card); if (n >= 1 && n <= 3 && norm(d.key) === cardKey(host, ctx.D, sq, n) && !cards[n]) cards[n] = { npc: d.npc, at: at }; return; }
    if (!d.npc || !ctx.byId[d.npc] || norm(d.key) !== npcKey(host, ctx.D, d.npc, sq)) return;
    if (d.revoke) delete got[d.npc]; else if (!got[d.npc] || at < got[d.npc].at) got[d.npc] = { at: at };
  });
  return { got: got, side: side, cards: cards };
}
/** 規則數值（暫定，都可以在活動設定改）。加成是百分比，一律相加 */
function grRules(D) {
  var n = function (k, d) { var v = D[k]; return v === '' || v === undefined || v === null || !isFinite(Number(v)) ? d : Number(v); };
  return { castle: n('castleHp', 10000), sub: n('subHp', 5000), build: n('buildCap', 5000), heal: n('healPct', 50),
    gain: [n('mastery1', 10), n('mastery2', 5), n('mastery3', 2)], mCap: n('masteryCap', 50),
    charge: n('chargePct', 50), final: n('finalPct', 50), first: n('firstBreakPct', 20), pen: n('penaltyHp', 0), trait: n('traitScale', 1000),
    evMin: n('eventMin', 3), zeus: n('zeusPct', 100), ares: n('aresPct', 50), athena: n('athenaHp', 2000), finalMin: n('finalMin', 10), rage: n('ragePct', 50), low: n('lowPct', 30) };
}
/**
 * 依時間順序重算整場（每支手機算出來一樣）。
 * recs：{sq, fid, lv, lvName, pts, act, ph, side, at}；act＝pass（新）／gift／curse／pen，舊的 wall／atk 照樣認得。
 */
function grKey(r) { return [r.at, r.sq || '', r.act, r.lv || r.ev || ''].join('|'); }
/** 扣掉被撤銷的紀錄 */
function grLive(recs) {
  var off = {}, cut = 0; recs.forEach(function (r) { if (r.act === 'undo') off[r.ref] = 1; else if (r.act === 'reset') cut = Math.max(cut, Number(r.at) || 0); });
  return recs.filter(function (r) { return r.act !== 'undo' && r.act !== 'reset' && (Number(r.at) || 0) > cut && !off[grKey(r)]; });
}
/** 決戰倒數剩下時間對應的狂暴級數：最後 3／2／1 分鐘＝1／2／3 */
function grRage(cd, at) { if (!cd) return 0; var left = cd - at; return left <= 60000 ? 3 : left <= 120000 ? 2 : left <= 180000 ? 1 : 0; }
function grBattle(ctx, recs, phase) {
  var R = ctx.R, S = { f: {}, s: {}, news: [], winner: '', first: '', buffs: [], big: [], st: {}, cd: 0, cdMin: 0 }, lows = {};
  function big(at, k, x) { S.big.push([at, k, x || '']); }
  function stat(r) { var k = String(r.sq); return S.st[k] || (S.st[k] = [0, 0, 0]); }
  function buff(k, x, at) { return S.buffs.some(function (b) { return b[0] === k && b[1] === x && at >= b[3] && at < b[2]; }); }
  ctx.F.forEach(function (f) { S.f[f.id] = { hp: R.castle, max: R.castle, sub: R.sub }; });
  function sqd(k) { return S.s[k] || (S.s[k] = { m: 0, charge: 0, times: {} }); }
  function news(r, k, n, to) {
    S.news.push({ at: Number(r.at) || 0, sq: String(r.sq || ''), f: r.fid, k: k, n: Math.round(n || 0), to: to || '', lv: r.lv || '' });
    if (r.sq && (r.act === 'pass' || r.act === 'atk')) { if (k === 'atk') stat(r)[0] += Math.round(n); else if (k === 'heal' || k === 'build') stat(r)[1] += Math.round(n); }
  }
  function razeSubs() { ctx.F.forEach(function (f) { S.f[f.id].sub = 0; }); }
  function hurt(r, fid, dmg, subFirst) {
    var t = S.f[fid];
    if (subFirst && t.sub > 0) {            // 副塔先擋，超出的傷害不打到城堡
      var a = Math.min(t.sub, dmg); t.sub -= a; news(r, 'atk', a, 'sub');
      if (!t.sub) { if (!S.first) S.first = r.fid; news(r, 'break', 0, fid); big(r.at, 'break', fid); }
      return;
    }
    var b = Math.min(t.hp, dmg); t.hp -= b; news(r, 'atk', b, 'castle');
    if (!t.hp) { S.winner = grOther(ctx, fid).id; news(r, 'win', 0, fid); big(r.at, 'win', S.winner); }
    else if (!lows[fid] && t.hp * 100 < t.max * R.low) { lows[fid] = 1; big(r.at, 'low', fid); }
  }
  function heal(r, fid, amt) {
    var t = S.f[fid];
    if (t.sub > 0) { var a = Math.min(ctx.R.sub - t.sub, amt); t.sub += a; if (a > 0) news(r, 'heal', a, 'sub'); return; }
    var b = Math.min(t.max - t.hp, amt); t.hp += b; if (b > 0) news(r, 'heal', b, 'castle');
  }
  grLive(recs).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (r) {
    if (S.winner) return;
    if (r.act === 'event') {
      var at = Number(r.at) || 0, until = at + R.evMin * 60000, x = r.ev === 'zeus' ? r.lv : r.fid;
      if (r.ph === 'd2-final') razeSubs();
      if (r.ev === 'athena' && S.f[r.fid]) { var t = S.f[r.fid]; t.hp += R.athena; t.max = Math.max(t.max, t.hp); }
      else if (r.ev === 'ares' || r.ev === 'zeus') S.buffs.push([r.ev, x, until, at]);
      else if (r.ev === 'raze') ctx.F.forEach(function (f) { if (r.fid === 'all' || r.fid === f.id) S.f[f.id].sub = 0; });
      else if (r.ev === 'countdown') { S.cdMin = Number(r.min) || R.finalMin; S.cd = at + S.cdMin * 60000; }
      else return;
      big(at, r.ev, x);
      S.news.push({ at: at, sq: '', f: r.fid, k: 'ev', n: 0, to: r.ev, lv: r.lv || '' });
      return;
    }
    if (!S.f[r.fid]) return;
    var me = S.f[r.fid], foe = grOther(ctx, r.fid).id, p = Math.max(0, Number(r.pts) || 0), ph = r.ph || 'd2-war';
    if (ph === 'd2-final') razeSubs();
    if (r.act === 'gift' || r.act === 'wall') {
      if (ph === 'd2-wall') { var g = Math.min(R.castle + R.build - me.max, p); me.max += g; me.hp += g; if (g > 0) news(r, 'build', g); }
      else if (ph !== 'd2-final') heal(r, r.fid, p);
      return;
    }
    if (r.act === 'curse' || r.act === 'pen') { var c = Math.min(me.hp - 1, p); if (c > 0) { me.hp -= c; news(r, r.act, c); } return; }
    if (r.act === 'atk') { hurt(r, foe, p, true); return; }
    if (r.act !== 'pass') return;
    var q = sqd(String(r.sq)), own = r.side === r.fid;
    if (ph === 'd2-wall' && !own) return;
    stat(r)[2]++;
    var times = q.times[r.lv] || 0, bonus = q.m;
    q.times[r.lv] = times + 1; q.m = Math.min(R.mCap, q.m + (R.gain[times] || 0));
    if (ph === 'd2-wall') { var x = Math.min(R.castle + R.build - me.max, p); me.max += x; me.hp += x; news(r, 'build', x); }
    else if (own) {
      if (ph === 'd2-final') { q.charge = 1; news(r, 'charge', 0); }
      else heal(r, r.fid, Math.round(p * R.heal / 100 * (100 + bonus) / 100));
    } else {
      if (buff('ares', r.fid, r.at)) bonus += R.ares;
      if (buff('zeus', r.lv, r.at)) bonus += R.zeus;
      if (ph === 'd2-final') { bonus += R.final + (q.charge ? R.charge : 0) + (S.first === r.fid ? R.first : 0) + R.rage * grRage(S.cd, r.at); q.charge = 0; }
      hurt(r, foe, Math.round(p * (100 + bonus) / 100), ph !== 'd2-final');
    }
  });
  if (phase === 'd2-final') razeSubs();
  return S;
}
/** 廣播用的精簡版（同步狀態上限 2000 字） */
function grWarState(S, n, now) {
  var f = {}, s = {};
  Object.keys(S.f).forEach(function (k) { var x = S.f[k]; f[k] = [x.hp, x.max, x.sub]; });
  Object.keys(S.s).forEach(function (k) { s[k] = [S.s[k].m, S.s[k].charge]; });
  return { v: now, at: now, n: n, f: f, s: s, w: S.winner, cd: S.cd, cm: S.cdMin, st: S.st, big: S.big.slice(-6),
    bf: S.buffs.filter(function (b) { return b[2] > now; }).slice(-4).map(function (b) { return b.slice(0, 3); }),
    nw: S.news.slice(-10).map(function (e) { return [e.at, e.sq, e.f, e.k, e.n, e.to, e.lv]; }) };
}
var GR_EV = { athena: '雅典娜的庇護', ares: '戰神怒火', zeus: '宙斯之雷', raze: '天崩', countdown: '決戰倒數' };
/** 大事件的標題與說明（只有大事件才跳整頁） */
function grBigText(ctx, b) {
  var k = b[1], x = b[2], f = ctx.fById[x], nm = f ? f.name : '雙方', R = ctx.R, T = ctx.tById[x];
  var t = { break: [nm + '副塔崩塌', '城堡已經暴露在敵人面前'], win: [nm + '獲勝', '敵方城堡陷落'], low: [nm + '城堡告急', '血量低於 ' + R.low + '%'],
    athena: [GR_EV.athena, nm + '城堡 +' + R.athena], ares: [GR_EV.ares, nm + '攻擊 +' + R.ares + '%，持續 ' + R.evMin + ' 分鐘'],
    zeus: [GR_EV.zeus, '「' + (T ? T.name : '') + '」攻擊 +' + R.zeus + '%，持續 ' + R.evMin + ' 分鐘'], raze: [GR_EV.raze, nm + '副塔被神力摧毀'],
    countdown: [GR_EV.countdown, '最後 3 分鐘，攻擊力逐分提高'] }[k] || [k, ''];
  return { title: t[0], sub: t[1], color: f ? f.color : '#b9862f' };
}
function grBigShow(host, x) {
  var h = host.h, box = h('div', { class: 'gr-over', style: { '--ev': x.color } }, h('div', { class: 'gr-over-t' }, x.title), h('div', { class: 'gr-over-s' }, x.sub));
  var old = document.querySelector('.gr-over'); if (old) old.remove();
  var done = function () { if (box.parentNode) box.remove(); };
  box.onclick = done; document.body.appendChild(box); host.fx.buzz(200); setTimeout(done, 3800);
}
/** 只播放開著畫面之後才發生的大事件 */
function grBigWatch(host, ctx) {
  var seen = null;
  return function (w) {
    var list = w.big || [], top = list.length ? list[list.length - 1][0] : 0;
    if (seen !== null && top > seen) grBigShow(host, grBigText(ctx, list[list.length - 1]));
    seen = Math.max(seen || 0, top);
  };
}
/** 儀式進度、決戰倒數、進行中的神力 */
function grBanner(h, ctx, war, phase, now) {
  var A = ctx.F[0], B = ctx.F[1], cd = war && war.cd || 0, w = war && war.w;
  var pct = phase === 'd2-wall' ? 25 : phase === 'd2-war' ? 50 : phase === 'd2-final' ? 60 : 10;
  if (phase === 'd2-final' && cd) pct = Math.round(60 + 40 * Math.max(0, Math.min(1, 1 - (cd - now) / ((war.cm || ctx.R.finalMin) * 60000))));
  if (w) pct = w === B.id ? 100 : 0;
  var label = w === B.id ? '遺忘儀式完成' : w === A.id ? '遺忘儀式中止' : '遺忘儀式　' + pct + '%';
  var buffs = (war && war.bf || []).filter(function (b) { return b[2] > now; });
  return h('div', { class: 'gr-banner' },
    h('div', { class: 'gr-rit' }, h('i', { style: { width: pct + '%' } }), h('b', null, label)),
    phase === 'd2-final' && cd && !w ? h('div', { class: 'gr-cd', 'data-end': String(cd) }, grLeft(cd, now)) : null,
    buffs.length ? h('div', { class: 'gr-buffs' }, buffs.map(function (b) { var x = grBigText(ctx, [0, b[0], b[1]]); return h('span', null, x.title + '　' + x.sub.split('，')[0] + '　剩 ', h('em', { class: 'gr-left', 'data-end': String(b[2]) }, mmss((b[2] - now) / 1000))); })) : null);
}
function grLeft(end, now) { var r = grRage(end, now); return (end > now ? '決戰倒數 ' + mmss((end - now) / 1000) : '時間到，狂暴持續') + (r ? '　狂暴 ' + r + ' 級' : ''); }
/** 每秒更新畫面上的倒數；最後 3 分鐘整頁加紅框 */
function grTick(host, root) {
  host.every(1000, function () {
    var now = host.now();
    root.querySelectorAll('.gr-cd').forEach(function (e) { e.textContent = grLeft(Number(e.getAttribute('data-end')), now); });
    root.querySelectorAll('.gr-left').forEach(function (e) { e.textContent = mmss(Math.max(0, Number(e.getAttribute('data-end')) - now) / 1000); });
    var c = root.querySelector('.gr-cd'); root.classList.toggle('gr-raging', !!c && grRage(Number(c.getAttribute('data-end')), now) > 0);
  });
}
/** 結算戰功榜 */
function grResults(h, ctx, war, teams) {
  var st = war && war.st || {}, rows = Object.keys(st).sort(function (a, b) { return st[b][0] - st[a][0] || st[b][1] - st[a][1]; });
  return h('div', { class: 'gr-res' }, h('div', { class: 'gr-ct' }, '戰功榜'), h('table', null,
    h('tr', null, h('th', null, '名次'), h('th', null, '小隊'), h('th', null, '造成傷害'), h('th', null, '建設與修復'), h('th', null, '過關')),
    rows.map(function (k, i) { var f = ctx.fById[teams[k]]; return h('tr', null, h('td', null, String(i + 1)), h('td', { style: { color: f ? f.color : '' } }, '第 ' + k + ' 隊'), h('td', null, String(st[k][0])), h('td', null, String(st[k][1])), h('td', null, String(st[k][2]))); })));
}
function grNewsText(ctx, e) {
  if (e[3] === 'ev') { var x = grBigText(ctx, [0, e[5], e[5] === 'zeus' ? e[6] : e[2]]); return x.title + '：' + x.sub; }
  var me = ctx.fById[e[2]]; if (!me) return '';
  var who = me.name + (e[1] ? '第 ' + e[1] + ' 隊' : ''), k = e[3], n = e[4], part = e[5] === 'sub' ? '副塔' : '城堡';
  if (k === 'atk') return who + '進攻！' + grOther(ctx, me.id).name + part + ' −' + n;
  if (k === 'heal') return who + '修復' + part + ' +' + n;
  if (k === 'build') return who + '築城 +' + n;
  if (k === 'charge') return who + '蓄力完成';
  if (k === 'curse') return who + '觸發詛咒，城堡 −' + n;
  if (k === 'pen') return who + '遭到反噬，城堡 −' + n;
  if (k === 'break') return (ctx.fById[e[5]] || {}).name + '的副塔被攻破！';
  if (k === 'win') return (ctx.fById[e[5]] || {}).name + '的城堡陷落！';
  return '';
}
function grActName(a) { return { event: '事件', undo: '撤銷', pass: '過關', wall: '築城', atk: '攻擊', pen: '反噬', gift: '天賜', curse: '詛咒' }[a] || a; }
function grTally(ctx, teams, per) {
  var out = {}, n = ctx.npcs.length;
  ctx.F.forEach(function (f) { out[f.id] = { got: 0, max: 0 }; });
  Object.keys(teams).forEach(function (sq) { var f = out[teams[sq]]; if (!f) return; f.max += n; f.got += per[sq] || 0; });
  Object.keys(out).forEach(function (k) { out[k].pct = out[k].max ? Math.round(out[k].got / out[k].max * 1000) / 10 : 0; });
  return out;
}
function warCh(host) { return host.scope ? 'war:' + host.scope : 'war'; }
function grWatchWar(host, opts, cb) {
  var cur = null;
  var s = host.sync(warCh(host), Object.assign({ fast: 15000, slow: 45000 }, opts, {
    onStates: function (m) {
      var ch = false;
      Object.keys(m).forEach(function (c) { if (!/^[wu]/.test(c)) return; var st = m[c].st; if (st && st.f && (!cur || st.n > cur.n || (st.n === cur.n && Number(st.v) > Number(cur.v)))) { cur = st; ch = true; } });
      if (ch) cb(cur);
    }
  }));
  return { sync: s, get: function () { return cur; } };
}
function grWhispers(ctx, st, fid) {
  var on = st && st.whispers || [];
  return ctx.whispers.filter(function (o) { return on.indexOf(o.id) >= 0 && (!o.to || o.to === '*' || (fid && o.to === fid)); });
}
/** 天賜、詛咒在這一天的狀態（Daniel 12/25：第一天詛咒出現但不扣分；第二天都生效） */
function grTraitState(day) { return day === 1 ? { curse: '第一天：會出現，但不扣分', gift: '第二天才啟用' } : { curse: '生效中', gift: '生效中' }; }

function grMap(ctx, got, color, onPin) {
  var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 760'); svg.setAttribute('class', 'gr-map');
  var el = function (tag, attrs, parent) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); (parent || svg).appendChild(e); return e; };
  el('rect', { x: 0, y: 0, width: 1000, height: 760, fill: '#1f2420' });
  // 線索環：八關連成一圈
  el('polygon', { points: ctx.npcs.map(function (n) { return n.x + ',' + n.y; }).join(' '), fill: 'none', stroke: '#4a554d', 'stroke-width': 6, 'stroke-dasharray': '14 10' });
  ctx.npcs.forEach(function (n) {
    var on = !!got[n.id], pin = el('g', { class: 'gr-pin' + (on ? ' on' : ''), transform: 'translate(' + n.x + ',' + n.y + ')' });
    el('circle', { r: 34, fill: on ? color : '#2a2f3a', stroke: on ? '#fff' : color, 'stroke-width': 3, 'stroke-dasharray': on ? '' : '5 5' }, pin);
    var t = el('text', { 'text-anchor': 'middle', y: 11, 'font-size': 30, fill: '#fff', 'font-weight': 700 }, pin); t.textContent = on ? n.sigil || n.name.charAt(0) : '?';
    var lb = el('text', { 'text-anchor': 'middle', y: 62, 'font-size': 24, fill: on ? '#fff' : '#aab', 'font-weight': 700 }, pin); lb.textContent = on ? n.name : n.place || '';
    pin.addEventListener('click', function () { onPin(n); });
  });
  return svg;
}
/** 戰場俯視圖：守憶方在左下、歸零方在右上，遺忘之河分界；城堡＋副塔＋雙方試煉位置。受損會龜裂、起火 */
var grFieldNo = 0;
function grField(ctx, war, mine, phase, prev) {
  var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), uid = 'grf' + (++grFieldNo);
  svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('class', 'gr-field');
  function el(tag, a, parent, text) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (text !== undefined) e.textContent = text; (parent || svg).appendChild(e); return e; }
  var defs = el('defs', {});
  function grad(id, stops, radial) {
    var g = el(radial ? 'radialGradient' : 'linearGradient', radial ? { id: uid + id } : { id: uid + id, x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    stops.forEach(function (s) { el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s.length > 2 ? s[2] : 1 }, g); });
    return 'url(#' + uid + id + ')';
  }
  function path(d, fill, g, extra) { return el('path', Object.assign({ d: d, fill: fill }, extra || {}), g); }
  var ground = grad('ground', [[0, '#27332a'], [0.5, '#1c2223'], [1, '#241f33']]);
  var fire = grad('fire', [[0, '#fff6c8'], [0.35, '#ffb13b'], [0.75, '#d8431c', 0.8], [1, '#7a1408', 0]], true);
  var voidg = grad('void', [[0, '#ffffff'], [0.2, '#c9a8ff'], [0.6, '#4b2a8a', 0.75], [1, '#12081f', 0]], true);
  var font = "'Noto Serif TC','Songti TC',serif";
  function label(g, x, y, text, size, fill) { el('text', { x: x, y: y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill: fill || '#fff4d6', stroke: '#08060a', 'stroke-width': 6, 'paint-order': 'stroke', 'font-family': font }, g, text); }
  function flame(g, x, y, s) {
    var w = el('g', { class: 'gr-flame', transform: 'translate(' + x + ',' + y + ') scale(' + s + ')' }, g);
    el('circle', { cx: 0, cy: -8, r: 34, fill: fire }, w);
    path('M0 -46 C14 -24 20 -14 12 0 C6 9 -8 9 -13 0 C-19 -12 -6 -18 -6 -30 C-1 -24 2 -22 3 -18 C8 -27 3 -36 0 -46 Z', '#ff9a2e', w);
    path('M0 -26 C8 -14 9 -8 5 0 C1 5 -5 4 -6 -1 C-8 -9 0 -14 0 -26 Z', '#fff0b0', w);
  }
  var bases = [[170, 820], [830, 180]], subs = [[345, 655], [655, 345]];
  var spots = [[[125, 455], [300, 500], [515, 715], [560, 885]], [[875, 545], [700, 500], [485, 285], [440, 115]]];

  // 地面與道路（兩條外路、一條中路）
  el('rect', { x: 0, y: 0, width: 1000, height: 1000, fill: '#0b0d10' });
  el('rect', { x: 14, y: 14, width: 972, height: 972, rx: 120, fill: ground, stroke: '#8c7a50', 'stroke-width': 5 });
  var roads = 'M170 820 V230 Q170 90 310 90 H690 L830 180 M170 820 L320 910 H770 Q910 910 910 770 V310 L830 180 M170 820 L830 180';
  path(roads, 'none', svg, { stroke: '#57524a', 'stroke-width': 66, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.55 });
  path(roads, 'none', svg, { stroke: '#b3a684', 'stroke-width': 3, 'stroke-dasharray': '4 22', 'stroke-linecap': 'round', opacity: 0.6 });

  // 地形：樹叢、岩壁、殘柱（兩邊點對稱）
  var woods = [[70, 270], [260, 225], [360, 345], [255, 355], [70, 610], [290, 610], [410, 760], [300, 800], [640, 820], [760, 830], [445, 640], [230, 150]];
  var walls = [[250, 290, 40], [385, 450, -35], [220, 560, 75], [405, 840, 10], [625, 760, -60], [330, 190, -15], [90, 350, 85]];
  var ruins = [[215, 445], [470, 815], [700, 705]];
  [0, 1].forEach(function (side) {
    var at = function (x, y) { return side ? [1000 - x, 1000 - y] : [x, y]; };
    walls.forEach(function (w) { var p = at(w[0], w[1]); var g = el('g', { transform: 'translate(' + p[0] + ',' + p[1] + ') rotate(' + w[2] + ')' }); path('M-52 8 L-40 -14 L-8 -8 L14 -20 L50 -6 L44 14 L6 10 L-22 20 Z', '#0f1214', g, { stroke: '#5a5f66', 'stroke-width': 3 }); });
    woods.forEach(function (w, i) {
      var p = at(w[0], w[1]);
      [[-22, 6, 21], [4, -14, 26], [26, 12, 19], [-2, 20, 15]].forEach(function (c, j) { el('circle', { cx: p[0] + c[0], cy: p[1] + c[1], r: c[2], fill: (i + j) % 2 ? (side ? '#27304a' : '#2c4430') : (side ? '#1d2338' : '#203423'), stroke: '#0d1210', 'stroke-width': 2 }); });
    });
    ruins.forEach(function (w) { var p = at(w[0], w[1]); [[-24, 0], [0, -18], [24, 0], [0, 18]].forEach(function (c) { el('circle', { cx: p[0] + c[0], cy: p[1] + c[1], r: 9, fill: '#cfc4a8', stroke: '#4d463a', 'stroke-width': 3 }); }); });
  });

  // 遺忘之河（分界）與中央儀式陣
  var river = 'M40 40 C200 150 250 290 380 390 S560 520 640 630 S830 800 960 960';
  path(river, 'none', svg, { stroke: '#2b1c52', 'stroke-width': 78, 'stroke-linecap': 'round' });
  path(river, 'none', svg, { stroke: '#6f4fc0', 'stroke-width': 42, 'stroke-linecap': 'round', opacity: 0.6 });
  path(river, 'none', svg, { stroke: '#d9c8ff', 'stroke-width': 4, 'stroke-dasharray': '60 18 12 18', class: 'gr-swirl' });
  if (phase === 'd2-wall') { path(river, 'none', svg, { stroke: '#ffd98a', 'stroke-width': 24, opacity: 0.28 }); path(river, 'none', svg, { stroke: '#ffe9b8', 'stroke-width': 7, 'stroke-dasharray': '26 14' }); }
  var vx = el('g', { transform: 'translate(500,500)' });
  el('circle', { r: 100, fill: voidg, class: 'gr-pulse' }, vx);
  el('circle', { r: 62, fill: 'none', stroke: '#e9dcff', 'stroke-width': 4, 'stroke-dasharray': '60 18 12 18', class: 'gr-swirl' }, vx);
  path('M0 -34 L10 -10 L34 0 L10 10 L0 34 L-10 10 L-34 0 L-10 -10 Z', '#fff', vx);
  label(vx, 0, 96, 'CHAOS', 28, '#e9dcff');

  var where = {};
  ctx.F.forEach(function (f, i) {
    var x = war && war.f[f.id] || [ctx.R.castle, ctx.R.castle, ctx.R.sub], o = prev && prev.f[f.id], b = bases[i], t = subs[i], ratio = x[0] / x[1];
    var cls = !o ? '' : x[0] + x[2] < o[0] + o[2] ? 'gr-hit' : x[0] + x[2] > o[0] + o[2] ? 'gr-heal' : '';
    var glow = grad('glow' + i, [[0, f.color, 0.8], [1, f.color, 0]], true);

    // 試煉位置
    ctx.trials.filter(function (q) { return q.side === f.id && !q.zero; }).slice(0, 4).forEach(function (q, k) {
      var p = spots[i][k]; where[q.id] = p;
      el('circle', { cx: p[0], cy: p[1], r: 40, fill: glow });
      path('M' + p[0] + ' ' + (p[1] - 30) + ' l30 30 l-30 30 l-30 -30 Z', '#15121a', svg, { stroke: f.color, 'stroke-width': 5 });
      label(svg, p[0], p[1] + 10, q.god && q.god !== '待命名' ? q.god.charAt(0) : String(k + 1), 28);
      label(svg, p[0], p[1] + 58, q.name, 23);
    });

    // 主城（俯視：城牆、四座角樓、神殿屋頂）
    var g = el('g', { class: cls });
    el('circle', { cx: b[0], cy: b[1], r: 160, fill: glow, opacity: 0.75 }, g);
    var c = el('g', { transform: 'translate(' + b[0] + ',' + b[1] + ') scale(.88)' }, g);
    path('M-50 -104 H50 L104 -50 V50 L50 104 H-50 L-104 50 V-50 Z', '#6d6459', c, { stroke: '#d8ccb0', 'stroke-width': 7 });
    path('M-40 -78 H40 L78 -40 V40 L40 78 H-40 L-78 40 V-40 Z', '#2a2530', c, { stroke: '#131014', 'stroke-width': 3 });
    if (x[0] > 0) {
      [[-77, -77], [77, -77], [77, 77], [-77, 77]].forEach(function (p) { el('circle', { cx: p[0], cy: p[1], r: 27, fill: '#8a8072', stroke: '#131014', 'stroke-width': 3 }, c); el('circle', { cx: p[0], cy: p[1], r: 15, fill: f.color, stroke: '#fff2c9', 'stroke-width': 2 }, c); });
      el('rect', { x: -52, y: -44, width: 104, height: 88, fill: '#e9dfc8', stroke: '#4d463a', 'stroke-width': 3 }, c);
      path('M-52 -44 H52 L34 0 H-34 Z', '#fbf4e1', c); path('M-52 44 H52 L34 0 H-34 Z', '#b7ab92', c);
      el('line', { x1: -34, y1: 0, x2: 34, y2: 0, stroke: f.color, 'stroke-width': 7 }, c);
      el('circle', { r: 13, fill: f.color, stroke: '#fff2c9', 'stroke-width': 3 }, c);
      if (ratio < 0.7) path('M-100 -20 L-70 -8 L-82 12 L-52 22 M30 -100 L22 -70 L44 -56 M60 96 L44 66', 'none', c, { stroke: '#08060a', 'stroke-width': 8 });
      if (ratio < 0.4) { flame(c, -62, 66, 1.3); flame(c, 58, -46, 1.6); flame(c, 10, 30, 1); }
    } else {
      path('M-60 10 L-30 -38 L-6 -6 L24 -44 L58 8 L30 20 L46 52 L-8 34 L-44 56 Z', '#17141a', c, { stroke: '#0b0a0c', 'stroke-width': 3 });
      flame(c, -30, 40, 1.8); flame(c, 34, 26, 1.4); flame(c, 2, -20, 1.2);
    }

    // 副塔
    var t2 = el('g', { class: cls }, svg), s = el('g', { transform: 'translate(' + t[0] + ',' + t[1] + ')' }, t2);
    if (x[2] > 0) {
      el('circle', { r: 74, fill: glow }, s);
      el('circle', { r: 55, fill: 'none', stroke: f.color, 'stroke-width': 4, 'stroke-dasharray': '12 9', class: 'gr-pulse' }, s);
      el('circle', { r: 38, fill: '#8a8072', stroke: '#131014', 'stroke-width': 4 }, s);
      el('circle', { r: 22, fill: f.color, stroke: '#fff2c9', 'stroke-width': 3 }, s);
      flame(s, 0, 10, 0.75);
    } else {
      path('M-36 12 L-18 -28 L0 -8 L20 -32 L36 10 L10 30 Z', '#4a444c', s, { stroke: '#0b0a0c', 'stroke-width': 3 });
      flame(s, 2, 12, 0.7);
    }

    // 血條
    function bar(bx, by, w, hgt, v, max) {
      el('rect', { x: bx - 4, y: by - 4, width: w + 8, height: hgt + 8, rx: 6, fill: '#0b080d', stroke: '#d8bd7a', 'stroke-width': 3 });
      el('rect', { x: bx, y: by, width: Math.round(w * Math.max(0, Math.min(1, v / max))), height: hgt, fill: f.color });
    }
    var bx = i ? 650 : 50, by = i ? 56 : 954;
    bar(bx, by, 300, 16, x[0], x[1]);
    label(svg, bx + 150, by - 14, f.name + (mine === f.id ? '（我方）' : '') + '　' + (x[0] > 0 ? x[0] + ' / ' + x[1] : '城堡陷落'), 30);
    bar(t[0] - 55, t[1] + 64, 110, 10, x[2], ctx.R.sub);
    label(svg, t[0], t[1] + 104, x[2] > 0 ? '副塔 ' + x[2] : '副塔已毀', 24);
  });
  // 新發生的攻擊：從關卡射向對方
  if (prev && war) {
    var last = prev.nw.length ? prev.nw[prev.nw.length - 1][0] : 0;
    war.nw.filter(function (e) { return e[0] > last && e[3] === 'atk' && where[e[6]]; }).slice(-3).forEach(function (e) {
      var j = ctx.F[0].id === e[2] ? 1 : 0, to = e[5] === 'sub' ? subs[j] : bases[j], from = where[e[6]], d = 'M' + from[0] + ' ' + from[1] + ' L' + to[0] + ' ' + to[1], col = ctx.fById[e[2]].color;
      path(d, 'none', svg, { stroke: col, 'stroke-width': 18, 'stroke-linecap': 'round', class: 'gr-beam', pathLength: 100 });
      path(d, 'none', svg, { stroke: '#fff', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'gr-beam', pathLength: 100 });
      el('text', { x: to[0], y: to[1] - 20, 'text-anchor': 'middle', 'font-size': 56, 'font-weight': 900, fill: '#fff', stroke: '#a01808', 'stroke-width': 8, 'paint-order': 'stroke', class: 'gr-dmg' }, svg, '−' + e[4]);
    });
  }
  return svg;
}
function grNews(h, ctx, war) {
  var list = (war && war.nw || []).slice(-6).reverse();
  return h('div', { class: 'gr-news' }, list.length ? list.map(function (e) { return h('div', { class: 'gr-nrow' }, h('b', null, '快訊'), '　' + hm(e[0]) + '　' + grNewsText(ctx, e)); }) : h('div', { class: 'small' }, '戰場目前很安靜。'));
}
function grFamBlock(h, fam, day) {
  var ts = grTraitState(day), g = fam.gift || {}, c = fam.curse || {};
  return h('div', null,
    fam.motto ? h('div', { class: 'gr-motto' }, '家訓　「' + fam.motto + '」') : null,
    h('div', { class: 'small' }, (fam.god ? '先祖：' + fam.god : '') + (fam.heirloom ? '　傳家物：' + fam.heirloom : '')),
    fam.trait ? h('p', null, fam.trait) : null,
    fam.lore ? h('p', { class: 'small gr-dim' }, fam.lore) : null,
    h('div', { class: 'gr-trait gift' + (day === 1 ? ' off' : '') }, h('b', null, '天賜　' + (g.name || '')), h('div', null, g.text || '—'), h('div', { class: 'small gr-dim' }, ts.gift)),
    h('div', { class: 'gr-trait curse' }, h('b', null, '詛咒　' + (c.name || '')), h('div', null, c.text || '—'), h('div', { class: 'small gr-dim' }, (c.judge ? '誰判定：' + c.judge + '　' : '') + (c.penalty ? '沒做到：' + c.penalty + '　' : '') + '［' + ts.curse + '］')));
}

/* ================= 投影（view=show） ================= */
function grShow(el, host, ctx, ctrl) {
  var h = host.h, st = ctrl.get() || {}, war = null, prev = null, watch = grBigWatch(host, ctx);
  var root = h('div', { class: 'gr-show' }); el.appendChild(root);
  function render() {
    var ph = grPhase(st), over = war && war.w || st.phase === 'end';
    clear(root);
    root.appendChild(h('div', { class: 'gr-show-h' }, h('b', null, ph.name), h('span', null, ph.say)));
    root.appendChild(grBanner(h, ctx, war, ph.id, host.now()));
    root.appendChild(h('div', { class: 'gr-show-b' }, h('div', { class: 'gr-show-map' }, grField(ctx, war, null, ph.id, prev)),
      h('div', { class: 'gr-show-side' }, over ? grResults(h, ctx, war, grTeams(ctx, st)) : null, grNews(h, ctx, war))));
  }
  var lastPh = st.phase;
  ctrl.on(function (s) {
    st = s || {};
    if (st.phase !== lastPh) { lastPh = st.phase; var ph = grPhase(st); if (ph.day === 2) grBigShow(host, { title: ph.name, sub: ph.say, color: '#b9862f' }); }
    render();
  });
  grWatchWar(host, { peek: true, fast: 3000, slow: 8000 }, function (w) { prev = war; war = w; watch(w); render(); prev = null; });
  render(); grTick(host, root);
}

/* ================= 學員 ================= */
function grPlayer(el, host, ctx, ctrl) {
  var h = host.h, D = ctx.D, sq = host.me.squad;
  if (!sq) { el.appendChild(h('div', { class: 'card' }, '你還沒有小隊，請找隊輔')); return; }
  sq = String(sq);
  var ch = host.ch('sq' + sq + '-gr'), mine = host.load('mine', null) || {};
  mine = { got: mine.got || {}, side: !!mine.side, cards: mine.cards || {} };
  var st = ctrl.get() || {}, warSt = null, prevWar = null, tab = host.load('tab', 'adv'), seenW = host.load('seenW', []) || [];
  var watch = grBigWatch(host, ctx), lastPhase = st.phase;
  var root = h('div', { class: 'gr-root' }), head = h('div', { class: 'gr-head' }), tabs = h('div', { class: 'gr-tabs' }), body = h('div', { class: 'gr-body' });
  root.appendChild(head); root.appendChild(tabs); root.appendChild(body); el.appendChild(root);
  var code = h('input', { class: 'input gr-code', placeholder: '輸入密鑰或神諭卡序號', autocomplete: 'off', autocapitalize: 'characters' });
  code.addEventListener('keydown', function (e) { if (e.key === 'Enter') claim(code.value); });

  /** 正在輸入密鑰（有打字）時先不重畫，免得輸入框失去焦點 */
  function busy() { return document.activeElement === code && code.value; }
  function myF() { return ctx.fById[grTeams(ctx, st)[sq]]; }
  function revealed() { return !!(st.reveal || mine.side); }
  function metGod(name) { return ctx.npcs.some(function (n) { return n.god === name && mine.got[n.id]; }); }
  function codeCard() {
    return h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '輸入密鑰'), h('div', { class: 'row', style: { gap: '8px' } }, code, h('button', { class: 'btn primary', onclick: function () { claim(code.value); } }, '確定')),
      h('button', { class: 'btn gr-scan', onclick: function () { host.scan('掃描密鑰').then(function (t) { if (t) claim(t); }); } }, '掃描 QR code'),
      h('div', { class: 'small gr-dim' }, '關主給的密鑰、上古神諭卡的序號、陣營鑰匙都在這裡輸入。'));
  }
  function render() {
    var ph = grPhase(st), f = revealed() ? myF() : null, fam = grFam(ctx, sq);
    root.style.setProperty('--fc', f ? f.color : '#8a8f99');
    root.classList.toggle('day2', ph.day === 2);
    clear(head).appendChild(h('div', { class: 'gr-hrow' },
      h('div', { class: 'grow' }, h('div', { class: 'gr-fam' }, fam.name), h('div', { class: 'small gr-dim' }, '第 ' + sq + ' 小隊' + (fam.motto ? '・「' + fam.motto + '」' : ''))),
      h('div', { class: 'gr-side' }, f ? f.name : '陣營未揭曉')));
    head.appendChild(h('div', { class: 'gr-phase' }, ph.name));
    var ws = grWhispers(ctx, st, f && f.id), unread = ws.filter(function (o) { return seenW.indexOf(o.id) < 0; }).length;
    clear(tabs);
    [['adv', '冒險'], ['or', '神諭' + (unread ? '（' + unread + '）' : '')], ['gods', '圖鑑'], ['fam', '家族'], ['story', '故事']].forEach(function (t) {
      tabs.appendChild(h('button', { class: 'gr-tab' + (tab === t[0] ? ' on' : ''), onclick: function () { tab = t[0]; host.save('tab', tab); render(); } }, t[1]));
    });
    clear(body);
    if (tab === 'or') {
      var left = 3 - Object.keys(mine.cards).length, cl = h('div', { class: 'gr-cards' });
      [1, 2, 3].forEach(function (n) {
        var u = mine.cards[n], npc = u && ctx.byId[u.npc];
        cl.appendChild(h('div', { class: 'gr-ocard' + (u ? ' used' : ''), onclick: function () { if (npc) showHint(npc); } }, h('b', null, '第 ' + n + ' 張'), h('div', { class: 'small' }, u ? '已用：' + (npc ? npc.name : '') : '未使用')));
      });
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '上古神諭卡　還剩 ' + left + ' 張'), cl,
        h('div', { class: 'small gr-dim' }, ph.day === 1 ? '撕開卡片封條，輸入序號就能看提示；用一次少一張。用過的卡點一下可以再看。' : '神諭卡只在第一天使用。')));
      if (ph.day === 1) body.appendChild(codeCard());
      body.appendChild(h('div', { class: 'gr-ct gr-sub' }, '神的低語'));
      if (!ws.length) body.appendChild(h('div', { class: 'gr-card gr-dim' }, '還沒有。'));
      ws.slice().reverse().forEach(function (o) { body.appendChild(h('div', { class: 'gr-card gr-oracle' }, h('div', { class: 'gr-ot' }, o.title || '低語'), h('div', null, o.text || ''))); });
      if (unread) { seenW = ws.map(function (o) { return o.id; }); host.save('seenW', seenW); setTimeout(render, 0); }
      return;
    }
    if (tab === 'gods') {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '神明圖鑑'), h('div', { class: 'small gr-dim' }, '見過那位神的關，就會解開祂的介紹。'), ctx.gods.map(function (g) {
        var met = metGod(g.name);
        return h('div', { class: 'gr-god' + (met ? ' met' : '') }, h('span', { class: 'gr-gsig' }, g.sigil || g.name.charAt(0)), h('div', { class: 'grow' }, h('b', null, g.name), h('span', { class: 'small gr-dim' }, '　' + (g.domain || '')), h('div', { class: 'small' }, met ? g.intro || '' : '（見過之後解開）')));
      })));
      return;
    }
    if (tab === 'story') {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '故事背景（暫定）'), ctx.story.map(function (p) { return h('p', null, p); })));
      if (f) body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '你們是' + f.name), h('p', null, f.belief || ''), h('p', null, f.story || ''), h('p', { class: 'small gr-dim' }, f.view || '')));
      return;
    }
    if (tab === 'fam') {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '你們的家族：' + fam.name), grFamBlock(h, fam, ph.day)));
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '八個家族'), Object.keys(ctx.fams).map(function (k) {
        var x = ctx.fams[k];
        return h('div', { class: 'gr-god' + (k === sq ? ' me' : '') }, h('div', { class: 'grow' }, h('b', null, x.name), h('span', { class: 'small gr-dim' }, '　第 ' + k + ' 小隊'), h('div', { class: 'small' }, (x.motto ? '「' + x.motto + '」' : '') + (x.heirloom ? '　' + x.heirloom : ''))));
      })));
      return;
    }
    // 冒險
    body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, ph.name), h('p', null, ph.say),
      h('div', { class: 'gr-goal' }, h('b', null, '目標　'), f ? (ph.day === 1 ? f.goal1 : f.goal2) || '' : (ph.day === 1 ? '順著線索找到每一位神，拿到祂們的印記。' : '解開真名之謎，打開陣營信。'))));
    if (st.phase === 'end' && st.winner) body.appendChild(h('button', { class: 'btn primary', onclick: function () { ending(); } }, '看結局'));
    if (ph.day === 2 && !revealed()) body.appendChild(h('div', { class: 'gr-card gr-letter' }, h('div', { class: 'gr-ct' }, '陣營信（還沒打開）'), h('div', { class: 'small' }, '解開真名之謎後，把拿到的陣營鑰匙輸入在下面。')));
    body.appendChild(codeCard());
    if (ph.day === 2) {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '戰場'), grBanner(h, ctx, warSt, ph.id, host.now()), grField(ctx, warSt, f && f.id, ph.id, prevWar), grNews(h, ctx, warSt),
        h('div', { class: 'small gr-dim' }, warSt ? '更新時間 ' + hm(warSt.at || host.now()) : '等待戰況…')));
      if (warSt && (warSt.w || ph.id === 'end')) body.appendChild(h('div', { class: 'gr-card' }, grResults(h, ctx, warSt, grTeams(ctx, st))));
      var me = warSt && warSt.s[sq] || [0, 0];
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '小隊熟練度 +' + me[0] + '%'), h('div', { class: 'small gr-dim' }, me[1] ? '已蓄力：下一次攻擊 +' + ctx.R.charge + '%' : '過關累積熟練度，攻擊和回血更強。')));
    }
    var cnt = Object.keys(mine.got).filter(function (k) { return ctx.byId[k]; }).length;
    if (ph.day === 1) {
      var mb = h('div', { class: 'gr-mapbox' }); mb.appendChild(grMap(ctx, mine.got, f ? f.color : '#8a8f99', showNpc));
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '線索環　' + cnt + ' / ' + ctx.npcs.length), mb));
    }
  }
  function showNpc(n) {
    var g = mine.got[n.id], f = revealed() ? myF() : null;
    host.modal({ title: g ? n.name : '還沒到過', body: g ? h('div', null, h('div', { class: 'small gr-dim' }, (n.place || '') + '・' + hm(g.at)), h('p', null, n.intro || ''),
      h('div', { class: 'gr-say' }, f ? n[f.id] || n.all || '' : n.all || '')) : h('div', null, '地點：' + (n.place || '？')) });
  }
  function showHint(npc) {
    var two = h('div'), more = h('button', { class: 'btn' }, '還是不懂？看明確提示');
    more.onclick = function () { more.remove(); two.appendChild(h('div', { class: 'gr-say' }, npc.hint2 || '（還沒有明確提示）')); };
    host.modal({ title: '上古神諭・' + npc.name, body: h('div', { class: 'gr-hint' }, h('p', null, npc.hint1 || '（還沒有提示）'), two, more) });
  }
  function ending() {
    var win = ctx.fById[st.winner]; if (!win) return;
    var f = revealed() ? myF() : null, isMine = f && f.id === win.id;
    host.modal({ title: '結局：' + win.name, body: h('div', null, h('p', null, isMine ? '你們的陣營贏得了諸神的試煉。' : win.name + '贏得了諸神的試煉。'), h('p', null, win.ending || '')) });
    if (isMine) host.fx.confetti({ colors: [win.color, '#fff'] });
  }
  function parse(v) {
    var raw = String(v || ''), m = raw.match(/[?&]k=([^&#]+)/);
    if (m) { try { raw = decodeURIComponent(m[1]); } catch (e) { raw = m[1]; } }
    var c = norm(raw);
    if (/^S[A-Z2-9]{6}$/.test(c)) return { side: 1, key: c.slice(1) };
    if (/^[A-Z2-9]{6}$/.test(c)) return { card: 1, key: c };
    m = c.match(/^([A-Z0-9]+?)([A-Z2-9]{8})$/);
    return m && ctx.byId[m[1]] ? { id: m[1], key: m[2] } : null;
  }
  function claim(v) {
    var p = parse(v);
    if (!p) { host.toast('格式不對', true); host.fx.shake(root); return; }
    if (p.side) {
      if (p.key !== sideKey(host, D, sq)) { host.toast('這不是你們小隊的陣營鑰匙', true); host.fx.shake(root); return; }
      code.value = ''; mine.side = true; host.save('mine', mine);
      host.submit(ch, { side: 1, key: p.key, at: host.now() }).catch(function () {});
      var f = myF(); host.fx.flash(f.color); render();
      host.modal({ title: '陣營信', body: h('div', null, h('div', { class: 'gr-big', style: { color: f.color } }, '你們是' + f.name), h('p', null, f.belief || ''), h('p', null, f.story || ''), h('p', null, f.goal2 || '')) });
      return;
    }
    if (p.card) {
      var n = 0; [1, 2, 3].forEach(function (i) { if (cardKey(host, D, sq, i) === p.key) n = i; });
      if (!n) { host.toast('這不是你們小隊的神諭卡', true); host.fx.shake(root); return; }
      code.value = '';
      if (mine.cards[n]) { var u = ctx.byId[mine.cards[n].npc]; if (u) showHint(u); else host.toast('這張卡已經用過了'); return; }
      var list = h('div', { class: 'gr-btns' }), m;
      ctx.npcs.forEach(function (npc) {
        list.appendChild(h('button', { class: 'btn', onclick: function () {
          mine.cards[n] = { npc: npc.id, at: host.now() }; host.save('mine', mine);
          host.submit(ch, { card: n, key: p.key, npc: npc.id, at: host.now() }).catch(function () {});
          m.close(); tab = 'or'; host.save('tab', tab); render(); showHint(npc);
        } }, npc.name));
      });
      m = host.modal({ title: '上古神諭卡：卡在哪一關？', body: h('div', null, h('div', { class: 'small gr-dim' }, '選了就算用掉這張卡（第 ' + n + ' 張）。'), list) });
      return;
    }
    if (p.key !== npcKey(host, D, p.id, sq)) { host.toast('這不是給你們小隊的密鑰', true); host.fx.shake(root); return; }
    code.value = '';
    var npc = ctx.byId[p.id];
    if (!mine.got[p.id]) {
      mine.got[p.id] = { at: host.now() }; host.save('mine', mine);
      host.submit(ch, { npc: p.id, key: p.key, at: mine.got[p.id].at }).catch(function () {});
      host.fx.buzz(80);
    }
    render(); showNpc(npc);
  }
  function refresh() {
    return host.inbox(ch, 0).then(function (r) {
      var srv = grTeamState(host, ctx, r.items || [], sq), wait = {};
      host.queued(ch).forEach(function (d) { if (!d) return; if (d.card) wait['c' + d.card] = 1; else if (d.side) wait.side = 1; else if (d.npc) wait[d.npc] = 1; });
      Object.keys(mine.got).forEach(function (k) { if (!srv.got[k] && wait[k]) srv.got[k] = mine.got[k]; });
      Object.keys(mine.cards).forEach(function (k) { if (!srv.cards[k] && wait['c' + k]) srv.cards[k] = mine.cards[k]; });
      var nx = { got: srv.got, side: srv.side || (mine.side && !!wait.side), cards: srv.cards };
      var changed = JSON.stringify(nx) !== JSON.stringify(mine); mine = nx; host.save('mine', mine);
      if (changed) render();
    }, function () {});
  }
  var lastEnd = host.load('endShown', '');
  ctrl.on(function (s) {
    var fid = function () { return revealed() && myF() ? myF().id : null; };
    var before = grWhispers(ctx, st, fid()).length;
    st = s || {};
    if (st.phase !== lastPhase) { lastPhase = st.phase; var np = grPhase(st); if (np.day === 2 && np.id !== 'end') grBigShow(host, { title: np.name, sub: np.say, color: '#b9862f' }); }
    if (!busy()) render();
    if (grWhispers(ctx, st, fid()).length > before) host.toast('神的低語：有新訊息');
    if (st.phase === 'end' && st.winner && lastEnd !== st.winner + ':' + st.v) { lastEnd = st.winner + ':' + st.v; host.save('endShown', lastEnd); ending(); }
  });
  grWatchWar(host, { peek: true, fast: 4000, slow: 10000 }, function (w) {
    var seen = warSt && warSt.nw.length ? warSt.nw[warSt.nw.length - 1][0] : 0, last = w.nw[w.nw.length - 1];
    prevWar = warSt; warSt = w; watch(w);
    if (seen && last && last[0] > seen) host.toast('快訊：' + grNewsText(ctx, last));
    if (tab === 'adv' && !busy()) render();
    prevWar = null;
  });
  render(); grTick(host, root);
  host.every(25000 + Math.floor(Math.random() * 8000), refresh, { now: true });
  var k = host.param('k');
  if (k) { try { var u = new URL(location.href); u.searchParams.delete('k'); history.replaceState(null, '', u.href); } catch (e) {} setTimeout(function () { claim(k); }, 400); }
}

/* ================= 工作人員：關主／隊輔／控場 ================= */
function grStaff(el, host, ctx, ctrl) {
  var h = host.h, D = ctx.D, st = ctrl.get() || {};
  var role = host.param('role') || host.load('role', 'npc'); if (['npc', 'guide', 'ctrl'].indexOf(role) < 0) role = 'npc';
  var npc = host.load('npc', ctx.npcs[0].id), lv = host.load('lv', ctx.trials[0] && ctx.trials[0].id), sq = host.load('sq', '1'), gsq = host.load('gsq', '1');
  if (!ctx.byId[npc]) npc = ctx.npcs[0].id;
  if (!ctx.tById[lv] && ctx.trials[0]) lv = ctx.trials[0].id;
  var gotBy = {}, per = {}, recs = [], warSt = null, msg = '', timers = host.load('timers', {}) || {}, tick = 0;
  var bar = h('div', { class: 'gr-roles' }), box = h('div');
  el.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-mtitle' }, (D.title || '阿匹居 RPG') + '・工作人員'), h('div', { class: 'small gr-mdim' }, host.me.name || ''), bar));
  el.appendChild(box);
  var typing = function () { var a = document.activeElement; return a && a.tagName === 'INPUT' && box.contains(a); };
  var war = grWatchWar(host, {}, function (w) { warSt = w; if (!typing()) draw(); });

  function teams() { return grTeams(ctx, st); }
  function sqBtns(cur, onPick) {
    var t = teams(), b = h('div', { class: 'gr-btns' });
    for (var i = 1; i <= ctx.nSq; i++) (function (s) {
      var f = ctx.fById[t[s]];
      b.appendChild(h('button', { class: 'btn sm' + (s === cur ? ' on' : ''), style: { borderColor: f ? f.color : '', borderWidth: '2px' }, onclick: function () { onPick(s); } }, '第 ' + s + ' 隊'));
    })(String(i));
    return b;
  }
  function famInfo(s) {
    var t = teams(), f = ctx.fById[t[s]], fam = grFam(ctx, s), ts = grTraitState(grPhase(st).day), seen = st.reveal || (gotBy[s] && gotBy[s].side);
    return h('div', { class: 'gr-minfo', style: { borderColor: f.color } },
      h('div', null, h('b', null, '第 ' + s + ' 隊・' + fam.name), '　', h('b', { style: { color: f.color } }, f.name), h('span', { class: 'small gr-mdim' }, seen ? '（學員已知道陣營）' : '（學員還不知道陣營）')),
      h('div', { class: 'small' }, '天賜「' + ((fam.gift || {}).name || '') + '」' + ((fam.gift || {}).text || '') + '　［' + ts.gift + '］'),
      h('div', { class: 'small' }, '詛咒「' + ((fam.curse || {}).name || '') + '」' + ((fam.curse || {}).text || '') + '　［' + ts.curse + '］'));
  }
  function keyBlock(text, codeStr, note) {
    var qr = h('div', { class: 'gr-qr' }), u = new URL(host.link({ k: codeStr, s: 'student' }), location.href); u.searchParams.delete('role');
    host.qr(qr, u.href, 170);
    return h('div', { class: 'gr-keyout' }, h('div', { class: 'small gr-mdim' }, text), qr, h('div', { class: 'gr-big' }, codeStr), note ? h('div', { class: 'small gr-mdim' }, note) : null);
  }
  function towers() { return h('div', null, grField(ctx, warSt, null, grPhase(st).id), grNews(h, ctx, warSt)); }
  function record(rec) {
    rec.at = host.now(); rec.by = host.me.name || '';
    host.submit(host.ch('w-tower'), rec).catch(function () {});
    recs.push(rec); load();
  }

  function draw() {
    clear(bar);
    [['npc', '關主'], ['guide', '隊輔'], ['ctrl', '控場']].forEach(function (r) {
      bar.appendChild(h('button', { class: 'btn' + (role === r[0] ? ' primary' : ''), onclick: function () { role = r[0]; host.save('role', role); draw(); load(); } }, r[1]));
    });
    clear(box);
    var ph = grPhase(st);
    box.appendChild(h('div', { class: 'card gr-mcard gr-now' }, h('b', null, '現在：' + ph.name), h('div', { class: 'small gr-mdim' }, ph.guide)));
    if (role === 'npc') (ph.day === 1 ? drawNpc1 : drawNpc2)(ph); else if (role === 'guide') drawGuide(ph); else drawCtrl(ph);
  }

  /* ---- 關主・第一天 ---- */
  function drawNpc1() {
    var n = ctx.byId[npc], t = teams(), f = ctx.fById[t[sq]];
    var npcs = h('div', { class: 'gr-btns' });
    ctx.npcs.forEach(function (x) { npcs.appendChild(h('button', { class: 'btn sm' + (x.id === npc ? ' on' : ''), onclick: function () { npc = x.id; host.save('npc', npc); draw(); } }, x.name)); });
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我是哪一關'), npcs, h('div', { class: 'gr-msec' }, '眼前是第幾隊'),
      sqBtns(sq, function (s) { sq = s; host.save('sq', s); draw(); }), famInfo(sq), keyBlock('過關後給第 ' + sq + ' 隊掃（只有這一隊能用）', npcCode(host, D, n.id, sq)));
    var pts = h('input', { class: 'input', type: 'number', value: String(Number(D.pointsPerNpc) || 100), style: { width: '90px' } });
    var pass = h('button', { class: 'btn primary' }, '過關（記錄＋上傳分數）');
    pass.onclick = function () {
      var team = sq, pv = Number(pts.value); pass.disabled = true;
      host.submit(host.ch('sq' + team + '-gr'), { npc: n.id, key: npcKey(host, D, n.id, team), master: 1, at: host.now() }).catch(function () {});
      (host.activity && isFinite(pv) ? host.scoreSafe({ stage: n.id, stageName: n.name, team: Number(team), score: pv }) : Promise.resolve({})).then(function (r) {
        msg = '第 ' + team + ' 隊過了「' + n.name + '」' + (host.activity ? (r && r.queued ? '（沒網路，分數連上後自動上傳）' : '，' + pv + ' 分已上傳') : '');
        host.toast(msg); pass.disabled = false; setTimeout(load, 1200); draw();
      });
    };
    card.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '10px', alignItems: 'center' } }, h('span', null, '分數'), pts, pass));
    if (msg) card.appendChild(h('div', { class: 'small gr-mdim', style: { marginTop: '6px' } }, msg));
    var used = gotBy[sq] && gotBy[sq].cards || {};
    card.appendChild(h('div', null, h('div', { class: 'small gr-mdim', style: { marginTop: '8px' } }, '第 ' + sq + ' 隊神諭卡已用 ' + Object.keys(used).length + ' / 3 張。這一關的提示（學員輸入卡號也看得到）：'),
      h('div', { class: 'gr-line' }, '模糊：' + (n.hint1 || '—')), h('div', { class: 'gr-line' }, '明確：' + (n.hint2 || '—'))));
    box.appendChild(card);
    var seen = st.reveal || (gotBy[sq] && gotBy[sq].side);
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '台詞'),
      h('div', { class: 'gr-line' }, '自我介紹：' + (n.intro || '')),
      h('div', { class: 'gr-line', style: { borderLeft: '4px solid ' + f.color } }, seen ? '對' + f.name + '：' + (n[f.id] || '') : '陣營還沒揭曉：' + (n.all || '')),
      h('div', { class: 'gr-line' }, '問不出關鍵問題時：' + (n.fallback || '（沒有）'))));
  }

  /* ---- 關主・第二天（城堡攻防）---- */
  function drawNpc2(ph) {
    var T = ctx.tById[lv], t = teams(), f = ctx.fById[t[sq]], lvF = T && ctx.fById[T.side], enemy = !!(lvF && lvF.id !== f.id);
    var lvs = h('div', { class: 'gr-btns' });
    ctx.trials.forEach(function (x) { var xf = ctx.fById[x.side]; lvs.appendChild(h('button', { class: 'btn sm' + (x.id === lv ? ' on' : ''), style: xf ? { borderColor: xf.color, borderWidth: '2px' } : null, onclick: function () { lv = x.id; host.save('lv', lv); msg = ''; draw(); } }, (x.god && x.god !== '待命名' ? x.god + '・' : '') + x.name)); });
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我是哪一道試煉'), lvs, h('div', { class: 'gr-msec' }, '眼前是第幾隊'),
      sqBtns(sq, function (s) { sq = s; host.save('sq', s); msg = ''; draw(); }), famInfo(sq));
    box.appendChild(card);
    if (!T) return;
    var pts = Number(T.pts) || 0, q = warSt && warSt.s[sq] || [0, 0];
    var what = ph.id === 'd2-wall' ? (enemy ? '築城期間不能闖敵方的關' : '通過＝城堡上限 +' + pts) :
      ph.id === 'd2-war' ? (enemy ? '敵方來攻：通過＝攻擊 ' + pts + '（另加熟練度）' : '己方：通過＝回血（先副塔）') :
      ph.id === 'd2-final' ? (enemy ? '敵方來攻：通過＝直接攻擊城堡' : '己方：通過＝蓄力') : '現在不是攻防階段';
    card.appendChild(h('div', { class: 'gr-lv' + (enemy ? ' enemy' : '') }, h('b', null, T.name), '　' + (T.desc || ''),
      h('div', { class: 'small' }, T.zero ? '第零關：只揭曉陣營，不影響血量' : '固定分數 ' + pts + '。第 ' + sq + ' 隊熟練度 +' + q[0] + '%' + (q[1] ? '、已蓄力' : '') + '。' + what)));
    if (T.zero) { card.appendChild(keyBlock('第零關過了：給第 ' + sq + ' 隊陣營鑰匙（打開陣營信）', sideCode(host, D, sq), st.reveal ? '控場已經全部揭曉，不用再給' : '')); return; }
    var tk = T.id + '|' + sq, t0 = timers[tk];
    var clock = h('div', { class: 'gr-clock' }, t0 ? mmss((host.now() - t0) / 1000) : '0:00');
    var startBtn = h('button', { class: 'btn' }, t0 ? '重新開始' : '開始計時');
    startBtn.onclick = function () { timers[tk] = host.now(); host.save('timers', timers); draw(); };
    card.appendChild(h('div', { class: 'gr-timer' }, h('div', null, h('div', { class: 'small gr-mdim' }, '碼表（只供參考，不影響分數）'), clock), startBtn));
    var over = warSt && warSt.w, ok = !over && (ph.id === 'd2-war' || ph.id === 'd2-final' || (ph.id === 'd2-wall' && !enemy));
    var base = { sq: sq, fid: f.id, lv: T.id, lvName: T.name, side: T.side, ph: ph.id };
    var done = function (act, amount, word) {
      var secs = t0 ? Math.round((host.now() - t0) / 1000) : 0, team = base.sq;
      delete timers[tk]; host.save('timers', timers);
      if (act === 'pass' && host.activity) {   // 同一關重送是更新，所以上傳累計分數
        var times = grLive(recs).filter(function (r) { return r.act === 'pass' && r.lv === T.id && String(r.sq) === team; }).length + 1;
        host.scoreSafe({ stage: 'd2-' + T.id, stageName: T.name, team: Number(team), score: pts * times });
      }
      msg = '第 ' + team + ' 隊' + word + '「' + T.name + '」'; host.toast(msg);
      record(Object.assign({}, base, { act: act, pts: amount, secs: secs })); draw();
    };
    var pass = h('button', { class: 'btn primary', onclick: function () {
      host.modal({ title: '確認過關', body: h('div', null, '第 ' + sq + ' 隊通過「' + T.name + '」？送出後不能收回。'),
        actions: [{ text: '取消' }, { text: '確定過關', cls: 'primary', onClick: function () { done('pass', pts, '通過了'); } }] });
    } }, '通過');
    pass.disabled = !ok;
    var acts = h('div', { class: 'gr-acts' }, pass);
    if (enemy && ctx.R.pen > 0 && ok) acts.appendChild(h('button', { class: 'btn danger', onclick: function () { done('pen', ctx.R.pen, '沒通過'); } }, '失敗（反噬 −' + ctx.R.pen + '）'));
    card.appendChild(acts);
    if (over) card.appendChild(h('div', { class: 'small' }, '城堡已經陷落，戰鬥結束。'));
    if (msg) card.appendChild(h('div', { class: 'small gr-mdim', style: { marginTop: '6px' } }, msg));
    card.appendChild(towers());
    clearInterval(tick);
    if (t0) tick = setInterval(function () { if (!document.body.contains(clock)) { clearInterval(tick); return; } clock.textContent = mmss((host.now() - t0) / 1000); }, 1000);
  }

  /* ---- 隊輔 ---- */
  function drawGuide(ph) {
    var t = teams(), f = ctx.fById[t[gsq]], g = gotBy[gsq] || { got: {}, cards: {} }, fam = grFam(ctx, gsq);
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我帶第幾隊'), sqBtns(gsq, function (s) { gsq = s; host.save('gsq', s); draw(); }), famInfo(gsq));
    box.appendChild(card);
    if (ph.day === 2) card.appendChild(keyBlock('陣營鑰匙：真名之謎過了以後給第 ' + gsq + ' 隊（打開陣營信）', sideCode(host, D, gsq), st.reveal ? '控場已經全部揭曉，不用再給' : ''));
    // 天賜／詛咒登記（第二天才算）
    var gift = fam.gift || {}, curse = fam.curse || {}, gp = Math.round((Number(gift.pts) || 0.5) * ctx.R.trait), cp = Math.round((Number(curse.pts) || 0.3) * ctx.R.trait);
    var cust = h('input', { class: 'input', type: 'number', placeholder: '分數', style: { width: '90px' } });
    var mineR = recs.filter(function (r) { return String(r.sq) === gsq && (r.act === 'gift' || r.act === 'curse'); });
    var tc = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '天賜加分／詛咒扣分（算在自己血量上，數值暫定）'));
    if (ph.day === 1) tc.appendChild(h('div', { class: 'small gr-mdim' }, '第一天詛咒會出現但不扣分，天賜還沒啟用。'));
    else {
      tc.appendChild(h('div', { class: 'gr-acts' },
        h('button', { class: 'btn primary', onclick: function () { record({ sq: gsq, fid: f.id, ph: ph.id, pts: gp, act: 'gift', lvName: gift.name || '天賜' }); host.toast('天賜 +' + gp); draw(); } }, '天賜「' + (gift.name || '') + '」+' + gp),
        h('button', { class: 'btn danger', onclick: function () { record({ sq: gsq, fid: f.id, ph: ph.id, pts: cp, act: 'curse', lvName: curse.name || '詛咒' }); host.toast('詛咒 −' + cp); draw(); } }, '詛咒「' + (curse.name || '') + '」沒做到 −' + cp)));
      tc.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '8px', alignItems: 'center' } }, h('span', { class: 'small' }, '其他：'), cust,
        h('button', { class: 'btn sm', onclick: function () { var v = r1(Number(cust.value)); if (!v) return; record({ sq: gsq, fid: f.id, ph: ph.id, pts: Math.abs(v), act: v > 0 ? 'gift' : 'curse', lvName: '隊輔登記' }); draw(); } }, '登記（負數＝扣分）')));
    }
    if (mineR.length) tc.appendChild(h('div', { class: 'gr-log' }, mineR.slice(-6).reverse().map(function (r) { return h('div', { class: 'small' }, hm(r.at) + '　' + grActName(r.act) + (r.act === 'gift' ? ' +' : ' −') + r.pts + '　' + (r.lvName || '')); })));
    box.appendChild(tc);
    var dots = h('div', { class: 'gr-dots' });
    ctx.npcs.forEach(function (n) { dots.appendChild(h('span', { class: 'gr-dot' + (g.got[n.id] ? ' on' : ''), style: g.got[n.id] ? { background: f.color } : null }, n.name)); });
    var cards = h('div', { class: 'small' }, '神諭卡已用 ' + Object.keys(g.cards || {}).length + ' / 3' + Object.keys(g.cards || {}).map(function (k) { var x = ctx.byId[g.cards[k].npc]; return '　第' + k + '張→' + (x ? x.name : '?'); }).join(''));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '第一天：過了幾關　' + Object.keys(g.got).length + ' / ' + ctx.npcs.length), dots, cards,
      ph.day === 2 ? h('div', null, h('div', { class: 'gr-msec' }, '戰場'), towers()) : null));
  }

  /* ---- 控場 ---- */
  function drawCtrl(ph) {
    var t = teams();
    var phs = h('div', { class: 'gr-btns' });
    GR_PHASES.forEach(function (p) { if (p.id !== 'end') phs.appendChild(h('button', { class: 'btn' + (p.id === ph.id ? ' primary' : ''), onclick: function () { set({ phase: p.id, winner: null }); } }, p.name)); });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '切換階段（學員畫面跟著換）'), phs));
    var opened = Object.keys(gotBy).filter(function (s) { return gotBy[s].side; }).sort(function (a, b) { return a - b; });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '陣營信'),
      h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } }, h('b', null, st.reveal ? '全部學員看得到自己的陣營' : '學員看不到陣營（除非輸入自己小隊的陣營鑰匙）'),
        h('button', { class: 'btn' + (st.reveal ? '' : ' primary'), onclick: function () { set({ reveal: !st.reveal }); } }, st.reveal ? '收回' : '全部打開')),
      h('div', { class: 'small gr-mdim' }, '已經用鑰匙打開陣營信的隊伍：' + (opened.join('、') || '—'))));
    var tb = h('div', { class: 'gr-teams' });
    for (var i = 1; i <= ctx.nSq; i++) (function (s) {
      var f = ctx.fById[t[s]], fam = grFam(ctx, s);
      tb.appendChild(h('button', { class: 'btn sm', style: { borderColor: f.color, borderWidth: '2px' }, onclick: function () {
        var o = Object.assign({}, teams()); o[s] = grOther(ctx, o[s]).id; set({ teams: o });
      } }, h('b', null, s + '・' + fam.name + '　'), h('span', { style: { color: f.color } }, f.name)));
    })(String(i));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '哪一隊屬於哪個陣營（點一下換邊）'), tb,
      h('button', { class: 'btn sm', style: { marginTop: '8px' }, onclick: function () { set({ teams: null }); } }, '回到預設分配')));
    var ol = h('div'), on = st.whispers || [];
    ctx.whispers.forEach(function (o) {
      var isOn = on.indexOf(o.id) >= 0;
      ol.appendChild(h('div', { class: 'gr-orow' }, h('div', { class: 'grow' }, h('b', null, '第' + (o.day || 1) + '天・' + (o.title || o.id)), h('span', { class: 'small gr-mdim' }, '　給' + (o.to && o.to !== '*' ? (ctx.fById[o.to] || {}).name : '全部')), h('div', { class: 'small' }, o.text)),
        h('button', { class: 'btn sm' + (isOn ? '' : ' primary'), onclick: function () { set({ whispers: isOn ? on.filter(function (x) { return x !== o.id; }) : on.concat([o.id]) }); } }, isOn ? '收回' : '發布')));
    });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '神的低語（發布後學員「神諭」分頁看得到）'), ol));
    var can = ph.id === 'd2-war' || ph.id === 'd2-final';
    var fire = function (title, text, rec) {
      host.modal({ title: title, body: h('div', null, text), actions: [{ text: '取消' }, { text: '發動', cls: 'primary', onClick: function () {
        record(Object.assign({ act: 'event', ph: ph.id }, rec)); host.toast('已發動：' + title); draw(); } }] });
    };
    var evBtn = function (label, title, text, rec, off) { var b = h('button', { class: 'btn', onclick: function () { fire(title, text, rec); } }, label); b.disabled = !can || !!off; return b; };
    var evRow = function (name, btns) { return h('div', null, h('div', { class: 'gr-msec' }, name), h('div', { class: 'gr-btns' }, btns)); };
    var zl = ctx.trials.filter(function (x) { return !x.zero; });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '戰場事件（攻城與泰坦之戰才能發動）'),
      evRow(GR_EV.athena + '：城堡 +' + ctx.R.athena, ctx.F.map(function (f) { return evBtn(f.name, GR_EV.athena, f.name + '城堡 +' + ctx.R.athena, { ev: 'athena', fid: f.id }); })),
      evRow(GR_EV.ares + '：攻擊 +' + ctx.R.ares + '%，' + ctx.R.evMin + ' 分鐘', ctx.F.map(function (f) { return evBtn(f.name, GR_EV.ares, f.name + '攻擊 +' + ctx.R.ares + '%', { ev: 'ares', fid: f.id }); })),
      evRow(GR_EV.zeus + '：指定關卡攻擊 +' + ctx.R.zeus + '%，' + ctx.R.evMin + ' 分鐘', zl.map(function (x) { return evBtn(x.name, GR_EV.zeus, '「' + x.name + '」攻擊 +' + ctx.R.zeus + '%', { ev: 'zeus', lv: x.id }); })),
      evRow('摧毀副塔', ctx.F.map(function (f) { return evBtn(f.name, '摧毀副塔', '直接摧毀' + f.name + '的副塔', { ev: 'raze', fid: f.id }); }).concat([evBtn('雙方', '摧毀副塔', '直接摧毀雙方副塔', { ev: 'raze', fid: 'all' })])),
      evRow('決戰倒數（泰坦之戰）', [evBtn('開始 ' + ctx.R.finalMin + ' 分鐘倒數', GR_EV.countdown, '開始倒數。最後 3 分鐘攻擊力逐分提高。', { ev: 'countdown', min: ctx.R.finalMin }, ph.id !== 'd2-final')])));
    var showUrl = new URL(location.href); showUrl.searchParams.set('view', 'show');
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('a', { class: 'btn', href: showUrl.href, target: '_blank' }, '打開投影畫面')));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '重新開始'),
      h('div', { class: 'small gr-dim' }, '血量、熟練度、事件、快訊和戰功榜全部清掉，回到築城階段。'),
      h('button', { class: 'btn danger', onclick: function () {
        host.modal({ title: '戰場歸零', body: h('div', null, '兩邊血量回到一開始，戰場紀錄全部清掉，無法在畫面上復原。小隊的解謎進度和已上傳的團隊分數不受影響。'), actions: [{ text: '取消' }, { text: '歸零', cls: 'primary', onClick: function () {
          record({ act: 'reset', ph: ph.id }); set({ phase: 'd2-wall', winner: null }); host.toast('戰場已歸零'); } }] });
      } }, '戰場歸零')));
    var prog = h('div');
    if (warSt && warSt.t) ctx.F.forEach(function (f) { var x = warSt.t[f.id] || { pct: 0, got: 0, max: 0 }; prog.appendChild(h('div', { class: 'small' }, h('b', { style: { color: f.color } }, f.name), '　第一天進度 ' + x.pct + '%（' + x.got + '/' + x.max + '）')); });
    var log = h('div', { class: 'gr-log' });
    grLive(recs).slice(-12).reverse().forEach(function (r) {
      var what = r.act === 'event' ? (GR_EV[r.ev] || r.ev) + (r.fid && ctx.fById[r.fid] ? '　' + ctx.fById[r.fid].name : r.lv ? '　' + (ctx.tById[r.lv] || {}).name : '') : '第 ' + r.sq + ' 隊　' + grActName(r.act) + ' ' + r.pts + '　' + (r.lvName || '');
      log.appendChild(h('div', { class: 'gr-logrow' }, h('span', { class: 'small grow' }, hm(r.at) + '　' + what + (r.by ? '（' + r.by + '）' : '')),
        h('button', { class: 'btn sm', onclick: function () {
          host.modal({ title: '撤銷這筆紀錄', body: h('div', null, what + '。血量會重新計算，已上傳的團隊分數不會退回。'), actions: [{ text: '取消' }, { text: '撤銷', cls: 'primary', onClick: function () { record({ act: 'undo', ref: grKey(r), ph: ph.id }); draw(); } }] });
        } }, '撤銷')));
    });
    if (warSt && (warSt.w || ph.id === 'end')) box.appendChild(h('div', { class: 'card gr-mcard' }, grResults(h, ctx, warSt, t)));
    var rf = h('button', { class: 'btn sm' }, '重新統計');
    rf.onclick = function () { rf.disabled = true; load().then(function () { rf.disabled = false; }); };
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'gr-msec' }, '戰況'), rf), towers(), prog, log));
    var cl = h('div', { class: 'gr-cardlist' });
    for (var j = 1; j <= ctx.nSq; j++) cl.appendChild(h('div', { class: 'small' }, '第 ' + j + ' 隊（' + grFam(ctx, j).name + '）　' + [1, 2, 3].map(function (n) { return cardCode(host, D, String(j), n); }).join('　')));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('details', null, h('summary', { class: 'gr-msec' }, '上古神諭卡序號（印卡用，每隊 3 張）'), cl)));
    var tl = warSt && warSt.t, win = null;
    var pct = function (fw) { var x = warSt.f[fw.id]; return x[0] / x[1]; };
    if (ph.day === 2 && warSt) win = warSt.w ? ctx.fById[warSt.w] : pct(ctx.F[0]) >= pct(ctx.F[1]) ? ctx.F[0] : ctx.F[1];
    else if (tl) win = (tl[ctx.F[0].id] || {}).pct >= (tl[ctx.F[1].id] || {}).pct ? ctx.F[0] : ctx.F[1];
    var endBtn = h('button', { class: 'btn danger' }, st.phase === 'end' ? '已宣布：' + (ctx.fById[st.winner] || {}).name : '宣布結局');
    endBtn.onclick = function () {
      host.modal({ title: '宣布結局', body: h('div', null, '照目前城堡血量比例領先的是「' + (win ? win.name : '？') + '」。也可以手動選。'),
        actions: [{ text: '取消' }].concat(ctx.F.map(function (fw) { return { text: fw.name + '獲勝', cls: win === fw ? 'primary' : '', onClick: function () { set({ phase: 'end', winner: fw.id }); host.toast('已宣布：' + fw.name); } }; })) });
    };
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '結局'), endBtn));
  }
  function set(p) { st = ctrl.patch(p); draw(); }

  /** 統計：各小隊頻道＋主塔紀錄 → 寫到同步頻道 war（學員看主塔、自己的紀錄） */
  function load() {
    var jobs = [];
    for (var i = 1; i <= ctx.nSq; i++) (function (s) {
      jobs.push(host.inbox(host.ch('sq' + s + '-gr'), 0).then(function (r) { gotBy[s] = grTeamState(host, ctx, r.items || [], s); per[s] = Object.keys(gotBy[s].got).length; }, function () {}));
    })(String(i));
    jobs.push(host.inbox(host.ch('w-tower'), 0).then(function (r) {
      var seen = {}, out = [];
      (r.items || []).map(function (x) { return x.d || {}; }).concat(recs).forEach(function (d) { var k = [d.sq, d.lv, d.act, d.pts, d.at, d.ev, d.ref].join('|'); if (d.act && !seen[k]) { seen[k] = 1; out.push(d); } });
      recs = out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    }, function () {}));
    return Promise.all(jobs).then(function () {
      var w = grWarState(grBattle(ctx, recs, grPhase(st).id), recs.length, host.now());
      w.t = grTally(ctx, teams(), per);
      war.sync.setState(w); warSt = w; if (!typing()) draw();
    });
  }
  var lastPh = st.phase;
  ctrl.on(function (s) { st = s || {}; if (st.phase !== lastPh) { lastPh = st.phase; load(); } if (!typing()) draw(); });
  draw();
  host.every(12000 + Math.floor(Math.random() * 3000), load, { now: true });
}
