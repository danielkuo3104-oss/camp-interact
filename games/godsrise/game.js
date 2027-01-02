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
    if (host.mode === 'player') grPlayer(el, host, ctx, ctrl); else grStaff(el, host, ctx, ctrl);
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
    charge: n('chargePct', 50), final: n('finalPct', 50), first: n('firstBreakPct', 20), pen: n('penaltyHp', 0), trait: n('traitScale', 1000) };
}
/**
 * 依時間順序重算整場（每支手機算出來一樣）。
 * recs：{sq, fid, lv, lvName, pts, act, ph, side, at}；act＝pass（新）／gift／curse／pen，舊的 wall／atk 照樣認得。
 */
function grBattle(ctx, recs, phase) {
  var R = ctx.R, S = { f: {}, s: {}, news: [], winner: '', first: '' };
  ctx.F.forEach(function (f) { S.f[f.id] = { hp: R.castle, max: R.castle, sub: R.sub }; });
  function sqd(k) { return S.s[k] || (S.s[k] = { m: 0, charge: 0, times: {} }); }
  function news(r, k, n, to) { S.news.push({ at: Number(r.at) || 0, sq: String(r.sq || ''), f: r.fid, k: k, n: Math.round(n || 0), to: to || '' }); }
  function razeSubs() { ctx.F.forEach(function (f) { S.f[f.id].sub = 0; }); }
  function hurt(r, fid, dmg, subFirst) {
    var t = S.f[fid];
    if (subFirst && t.sub > 0) {            // 副塔先擋，超出的傷害不打到城堡
      var a = Math.min(t.sub, dmg); t.sub -= a; news(r, 'atk', a, 'sub');
      if (!t.sub) { if (!S.first) S.first = r.fid; news(r, 'break', 0, fid); }
      return;
    }
    var b = Math.min(t.hp, dmg); t.hp -= b; news(r, 'atk', b, 'castle');
    if (!t.hp) { S.winner = grOther(ctx, fid).id; news(r, 'win', 0, fid); }
  }
  function heal(r, fid, amt) {
    var t = S.f[fid];
    if (t.sub > 0) { var a = Math.min(ctx.R.sub - t.sub, amt); t.sub += a; if (a > 0) news(r, 'heal', a, 'sub'); return; }
    var b = Math.min(t.max - t.hp, amt); t.hp += b; if (b > 0) news(r, 'heal', b, 'castle');
  }
  recs.slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (r) {
    if (S.winner || !S.f[r.fid]) return;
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
    var times = q.times[r.lv] || 0, bonus = q.m;
    q.times[r.lv] = times + 1; q.m = Math.min(R.mCap, q.m + (R.gain[times] || 0));
    if (ph === 'd2-wall') { var x = Math.min(R.castle + R.build - me.max, p); me.max += x; me.hp += x; news(r, 'build', x); }
    else if (own) {
      if (ph === 'd2-final') { q.charge = 1; news(r, 'charge', 0); }
      else heal(r, r.fid, Math.round(p * R.heal / 100 * (100 + bonus) / 100));
    } else {
      if (ph === 'd2-final') { bonus += R.final + (q.charge ? R.charge : 0) + (S.first === r.fid ? R.first : 0); q.charge = 0; }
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
  return { v: now, at: now, n: n, f: f, s: s, w: S.winner, nw: S.news.slice(-10).map(function (e) { return [e.at, e.sq, e.f, e.k, e.n, e.to]; }) };
}
function grNewsText(ctx, e) {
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
function grActName(a) { return { pass: '過關', wall: '築城', atk: '攻擊', pen: '反噬', gift: '天賜', curse: '詛咒' }[a] || a; }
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
/** 戰場地圖：守憶方在左、歸零方在右；山巔神殿要塞＋聖火副塔，中央是 CHAOS 漩渦。受損會龜裂、起火 */
var grFieldNo = 0;
function grField(ctx, war, mine, phase, prev) {
  var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), uid = 'grf' + (++grFieldNo);
  svg.setAttribute('viewBox', '0 0 1000 680'); svg.setAttribute('class', 'gr-field');
  function el(tag, a, parent, text) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (text !== undefined) e.textContent = text; (parent || svg).appendChild(e); return e; }
  var defs = el('defs', {});
  function grad(id, stops, radial) {
    var g = el(radial ? 'radialGradient' : 'linearGradient', radial ? { id: uid + id } : { id: uid + id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    stops.forEach(function (s) { el('stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s.length > 2 ? s[2] : 1 }, g); });
    return 'url(#' + uid + id + ')';
  }
  var sky = grad('sky', [[0, '#05060f'], [0.5, '#1a1434'], [0.74, '#5a2433'], [0.86, '#a4522c'], [1, '#120b0c']]);
  var stone = grad('stone', [[0, '#b9ad98'], [0.45, '#6d6459'], [1, '#24201e']]);
  var shade = grad('shade', [[0, '#776d61'], [1, '#17141a']]);
  var marble = grad('marble', [[0, '#f3ead6'], [1, '#8d8271']]);
  var rock = grad('rock', [[0, '#3b2f33'], [1, '#08070a']]);
  var fire = grad('fire', [[0, '#fff6c8'], [0.35, '#ffb13b'], [0.75, '#d8431c', 0.8], [1, '#7a1408', 0]], true);
  var voidg = grad('void', [[0, '#ffffff'], [0.18, '#c9a8ff'], [0.55, '#4b2a8a', 0.75], [1, '#12081f', 0]], true);
  function path(d, fill, g, extra) { return el('path', Object.assign({ d: d, fill: fill }, extra || {}), g); }
  function flame(g, x, y, s) {
    var w = el('g', { class: 'gr-flame', transform: 'translate(' + x + ',' + y + ') scale(' + s + ')' }, g);
    el('circle', { cx: 0, cy: -8, r: 34, fill: fire }, w);
    path('M0 -46 C14 -24 20 -14 12 0 C6 9 -8 9 -13 0 C-19 -12 -6 -18 -6 -30 C-1 -24 2 -22 3 -18 C8 -27 3 -36 0 -46 Z', '#ff9a2e', w);
    path('M0 -26 C8 -14 9 -8 5 0 C1 5 -5 4 -6 -1 C-8 -9 0 -14 0 -26 Z', '#fff0b0', w);
  }

  // 天空、星、遠山、地面
  el('rect', { x: 0, y: 0, width: 1000, height: 680, fill: sky });
  for (var s = 0; s < 70; s++) el('circle', { cx: (s * 137 + 41) % 1000, cy: (s * 89 + 13) % 300, r: s % 9 ? 1.2 : 2.4, fill: '#fff', opacity: 0.25 + (s % 5) * 0.13 });
  path('M0 470 L90 370 L150 420 L260 300 L350 420 L430 380 L500 440 L590 360 L660 410 L760 290 L850 400 L920 350 L1000 430 V680 H0 Z', '#2a1a2c', svg, { opacity: 0.85 });
  path('M0 520 L120 450 L220 510 L340 440 L450 530 L560 460 L680 520 L800 440 L900 500 L1000 460 V680 H0 Z', '#160f18');

  // 中央：CHAOS 漩渦與光柱
  path('M482 0 H518 L548 500 H452 Z', voidg, svg, { opacity: 0.45 });
  var vx = el('g', { transform: 'translate(500,250)' });
  el('circle', { r: 120, fill: voidg, class: 'gr-pulse' }, vx);
  [[96, 30, -14], [68, 21, 20], [42, 13, -35]].forEach(function (o, i) { el('ellipse', { rx: o[0], ry: o[1], fill: 'none', stroke: i % 2 ? '#e9dcff' : '#9c74e8', 'stroke-width': 3, 'stroke-dasharray': '60 18 12 18', transform: 'rotate(' + o[2] + ')', class: 'gr-swirl' }, vx); });
  if (phase === 'd2-wall') { el('line', { x1: 500, y1: 60, x2: 500, y2: 660, stroke: '#ffd98a', 'stroke-width': 16, opacity: 0.18 }); el('line', { x1: 500, y1: 60, x2: 500, y2: 660, stroke: '#ffe9b8', 'stroke-width': 4, 'stroke-dasharray': '26 12' }); }

  ctx.F.forEach(function (f, i) {
    var x = war && war.f[f.id] || [ctx.R.castle, ctx.R.castle, ctx.R.sub], o = prev && prev.f[f.id], cx = i ? 765 : 235, tx = i ? 578 : 422;
    var cls = !o ? '' : x[0] + x[2] < o[0] + o[2] ? 'gr-hit' : x[0] + x[2] > o[0] + o[2] ? 'gr-heal' : '';
    var g = el('g', { class: cls }), ratio = x[0] / x[1];
    var glow = grad('glow' + i, [[0, f.color, 0.75], [1, f.color, 0]], true);

    // 城堡（以自己的中心為原點畫）
    var c = el('g', { transform: 'translate(' + cx + ',0)' }, g);
    el('ellipse', { cx: 0, cy: 330, rx: 210, ry: 190, fill: glow }, c);
    path('M-190 600 L-165 525 L-178 505 L-130 470 L-145 462 L-110 445 L112 445 L150 468 L135 480 L176 515 L162 540 L195 600 Z', rock, c);
    path('M-120 470 L-96 520 L-108 560 M70 465 L100 510 L90 555 M-20 490 L0 540', 'none', c, { stroke: '#6b4d4a', 'stroke-width': 3, opacity: 0.7 });
    if (x[0] <= 0) {
      path('M-130 445 L-122 392 L-96 412 L-80 368 L-52 420 L-20 398 L4 430 L36 372 L58 418 L92 386 L104 422 L128 402 L132 445 Z', shade, c, { stroke: '#0b0a0c', 'stroke-width': 3 });
      flame(c, -70, 430, 1.5); flame(c, 30, 438, 2); flame(c, 96, 432, 1.2);
    } else {
      // 兩側高塔
      [-1, 1].forEach(function (d) {
        var t = el('g', { transform: 'translate(' + d * 122 + ',0)' }, c);
        path('M-30 450 L-25 268 H25 L30 450 Z', stone, t, { stroke: '#131014', 'stroke-width': 2 });
        path('M-34 268 V238 H-22 V250 H-7 V238 H7 V250 H22 V238 H34 V268 Z', stone, t, { stroke: '#131014', 'stroke-width': 2 });
        path('M-24 240 L0 176 L24 240 Z', shade, t);
        el('line', { x1: 0, y1: 180, x2: 0, y2: 136, stroke: '#d9caa0', 'stroke-width': 3 }, t);
        path('M0 138 Q' + d * 24 + ' 132 ' + d * 50 + ' 146 L' + d * 38 + ' 154 L' + d * 52 + ' 166 Q' + d * 24 + ' 156 0 166 Z', f.color, t, { class: 'gr-flag' });
        [300, 352].forEach(function (y) { path('M-5 ' + (y + 22) + ' V' + y + ' Q0 ' + (y - 9) + ' 5 ' + y + ' V' + (y + 22) + ' Z', '#ffcf73', t); });
      });
      // 主城牆與城垛
      var wall = 'M-100 450 V340'; for (var k = 0; k < 8; k++) wall += ' h13 v-16 h12 v16'; wall += ' H100 V450 Z';
      path(wall, stone, c, { stroke: '#131014', 'stroke-width': 2 });
      [366, 392, 420].forEach(function (y) { el('line', { x1: -98, y1: y, x2: 98, y2: y, stroke: '#1b171a', 'stroke-width': 2, opacity: 0.55 }, c); });
      // 城頂神殿
      path('M-84 324 H84 V312 H-84 Z', marble, c);
      for (var p = 0; p < 6; p++) { el('rect', { x: -72 + p * 28, y: 244, width: 12, height: 68, fill: marble }, c); el('rect', { x: -75 + p * 28, y: 238, width: 18, height: 7, fill: marble }, c); }
      path('M-86 238 H86 V224 H-86 Z', marble, c);
      path('M-94 224 L0 172 L94 224 Z', marble, c, { stroke: '#3a332c', 'stroke-width': 2 });
      el('circle', { cx: 0, cy: 206, r: 11, fill: f.color, stroke: '#fff2c9', 'stroke-width': 2 }, c);
      path('M0 158 L6 170 L0 178 L-6 170 Z', '#ffe7a6', c);
      // 城門
      path('M-34 450 V400 Q0 352 34 400 V450 Z', '#0d0a0e', c, { stroke: '#cbb98f', 'stroke-width': 4 });
      path('M-17 450 V388 M0 450 V378 M17 450 V388 M-32 412 H32 M-32 432 H32', 'none', c, { stroke: f.color, 'stroke-width': 3, opacity: 0.8 });
      [-64, 64].forEach(function (d) { flame(c, d, 410, 0.55); });
      if (ratio < 0.7) path('M-60 342 L-46 372 L-62 390 L-44 420 M58 360 L42 382 L56 404 M20 246 L6 270 L18 292', 'none', c, { stroke: '#08060a', 'stroke-width': 6 });
      if (ratio < 0.4) { flame(c, -76, 330, 1.4); flame(c, 62, 318, 1.1); el('circle', { cx: -82, cy: 268, r: 30, fill: '#0b0a0e', opacity: 0.6 }, c); el('circle', { cx: -64, cy: 232, r: 22, fill: '#0b0a0e', opacity: 0.4 }, c); }
    }

    // 副塔：聖火高塔，存活時有護盾
    var t2 = el('g', { transform: 'translate(' + tx + ',0)' }, g);
    path('M-62 600 L-44 560 L-20 550 H24 L48 566 L64 600 Z', rock, t2);
    if (x[2] > 0) {
      el('ellipse', { cx: 0, cy: 458, rx: 56, ry: 112, fill: glow, opacity: 0.7 }, t2);
      path('M-30 556 L-18 420 H18 L30 556 Z', stone, t2, { stroke: '#131014', 'stroke-width': 2 });
      path('M-28 420 H28 L22 404 H-22 Z', marble, t2);
      [452, 486, 520].forEach(function (y) { el('rect', { x: -4, y: y, width: 8, height: 18, rx: 4, fill: '#ffcf73' }, t2); });
      flame(t2, 0, 396, 1.05);
      el('ellipse', { cx: 0, cy: 466, rx: 52, ry: 118, fill: 'none', stroke: f.color, 'stroke-width': 2.5, 'stroke-dasharray': '10 8', opacity: 0.85, class: 'gr-pulse' }, t2);
    } else {
      path('M-32 556 L-28 508 L-14 522 L-6 486 L6 516 L20 498 L32 556 Z', shade, t2, { stroke: '#0b0a0c', 'stroke-width': 2 });
      flame(t2, 4, 530, 0.8);
    }

    // 名稱與血條
    var font = "'Noto Serif TC','Songti TC',serif";
    el('text', { x: cx, y: 52, 'text-anchor': 'middle', 'font-size': 44, 'font-weight': 900, 'letter-spacing': 8, fill: '#fff4d6', stroke: f.color, 'stroke-width': 7, 'paint-order': 'stroke', 'font-family': font }, g, f.name);
    if (mine === f.id) el('text', { x: cx, y: 646, 'text-anchor': 'middle', 'font-size': 30, fill: '#ffe7a6', 'font-family': font }, g, '— 我方 —');
    function bar(bx, by, w, hgt, v, max, label, size) {
      path('M' + (bx - 12) + ' ' + (by + hgt / 2) + ' L' + bx + ' ' + (by - 4) + ' H' + (bx + w) + ' L' + (bx + w + 12) + ' ' + (by + hgt / 2) + ' L' + (bx + w) + ' ' + (by + hgt + 4) + ' H' + bx + ' Z', '#0b080d', g, { stroke: '#d8bd7a', 'stroke-width': 2.5 });
      var fw = Math.round(w * Math.max(0, Math.min(1, v / max)));
      el('rect', { x: bx, y: by, width: fw, height: hgt, fill: f.color }, g);
      el('rect', { x: bx, y: by, width: fw, height: hgt * 0.4, fill: '#fff', opacity: 0.28 }, g);
      el('text', { x: bx + w / 2, y: by + hgt + size + 8, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill: '#fff4d6', stroke: '#08060a', 'stroke-width': 5, 'paint-order': 'stroke', 'font-family': font }, g, label);
    }
    bar(cx - 160, 74, 320, 20, x[0], x[1], x[0] > 0 ? '城堡 ' + x[0] + ' / ' + x[1] : '城堡陷落', 30);
    bar(tx - 62, 616, 124, 14, x[2], ctx.R.sub, x[2] > 0 ? '副塔 ' + x[2] : '副塔已毀', 24);
  });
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

/* ================= 學員 ================= */
function grPlayer(el, host, ctx, ctrl) {
  var h = host.h, D = ctx.D, sq = host.me.squad;
  if (!sq) { el.appendChild(h('div', { class: 'card' }, '你還沒有小隊，請找隊輔')); return; }
  sq = String(sq);
  var ch = host.ch('sq' + sq + '-gr'), mine = host.load('mine', null) || {};
  mine = { got: mine.got || {}, side: !!mine.side, cards: mine.cards || {} };
  var st = ctrl.get() || {}, warSt = null, prevWar = null, tab = host.load('tab', 'adv'), seenW = host.load('seenW', []) || [];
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
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '戰場'), grField(ctx, warSt, f && f.id, ph.id, prevWar), grNews(h, ctx, warSt),
        h('div', { class: 'small gr-dim' }, warSt ? '更新時間 ' + hm(warSt.at || host.now()) : '等待戰況…')));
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
    if (!busy()) render();
    if (grWhispers(ctx, st, fid()).length > before) host.toast('神的低語：有新訊息');
    if (st.phase === 'end' && st.winner && lastEnd !== st.winner + ':' + st.v) { lastEnd = st.winner + ':' + st.v; host.save('endShown', lastEnd); ending(); }
  });
  grWatchWar(host, { peek: true, fast: 4000, slow: 10000 }, function (w) {
    var seen = warSt && warSt.nw.length ? warSt.nw[warSt.nw.length - 1][0] : 0, last = w.nw[w.nw.length - 1];
    prevWar = warSt; warSt = w;
    if (seen && last && last[0] > seen) host.toast('快訊：' + grNewsText(ctx, last));
    if (tab === 'adv' && !busy()) render();
    prevWar = null;
  });
  render();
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
        var times = recs.filter(function (r) { return r.act === 'pass' && r.lv === T.id && String(r.sq) === team; }).length + 1;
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
    var prog = h('div');
    if (warSt && warSt.t) ctx.F.forEach(function (f) { var x = warSt.t[f.id] || { pct: 0, got: 0, max: 0 }; prog.appendChild(h('div', { class: 'small' }, h('b', { style: { color: f.color } }, f.name), '　第一天進度 ' + x.pct + '%（' + x.got + '/' + x.max + '）')); });
    var log = h('div', { class: 'gr-log' });
    recs.slice(-12).reverse().forEach(function (r) { log.appendChild(h('div', { class: 'small' }, hm(r.at) + '　第 ' + r.sq + ' 隊　' + grActName(r.act) + ' ' + r.pts + '　' + (r.lvName || '') + (r.by ? '（' + r.by + '）' : ''))); });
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
      (r.items || []).map(function (x) { return x.d || {}; }).concat(recs).forEach(function (d) { var k = [d.sq, d.lv, d.act, d.pts, d.at].join('|'); if (d.act && !seen[k]) { seen[k] = 1; out.push(d); } });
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
