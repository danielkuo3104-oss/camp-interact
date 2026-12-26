/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 「阿匹居 RPG・諸神的試煉」demo（照郭老師建議書，內容暫定；答案不放在這裡）：
 *   ・世界觀：CHAOS／中立諸神／諸神後裔的後裔；兩陣營守憶方（A）、歸零方（B）。
 *   ・八個家族（每隊一家）：家訓、傳家物、天賜、詛咒。神明圖鑑：見過那位神的關就解開介紹。
 *   ・第一天（陣營未揭曉）：找諸神的關，掃綁小隊的密鑰；卡住撕「上古神諭卡」（每隊 3 張序號，用一次少一張，兩層提示）。
 *   ・第二天（塔防）：第零關「真名之謎」過了以後用陣營鑰匙打開陣營信；之後每道試煉關主計時 → 聖輝（越快越多，滿分 10），
 *     築牆期只能加自己主塔，攻防期由隊伍選「防守（加自己主塔）」或「攻擊（扣對方主塔）」；
 *     走進敵方陣營的試煉：過關聖輝 × 倍數，失敗扣自己主塔。隊輔登記天賜加分、詛咒扣分（也算在主塔上，暫定）。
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
  { id: 'd2-wall', day: 2, name: '第二天・築牆期', say: '保護期。每通過一道試煉得到的聖輝，都會變成你們主塔的城牆。', guide: '這段時間聖輝只能加自己主塔。' },
  { id: 'd2-war', day: 2, name: '第二天・攻防期', say: '每通過一道試煉，由你們決定聖輝要補自己的主塔，還是攻擊對方的主塔。走進敵方的試煉，贏了拿更多，輸了會被反噬。', guide: '過關後讓隊伍自己決定防守或攻擊；敵方試煉失敗會扣自己主塔。' },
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
    hp0: Number(D.towerHp) || 100, limit: Math.max(1, Number(D.limitMin) || 10), eWin: Number(D.enemyWin) || 1.5, eLose: Number(D.enemyLose) || 3 };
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
/** 聖輝：一半時間內 10；到上限線性降到 4；超時放行 2 */
function grGlory(secs, limitMin) {
  var L = limitMin * 60;
  if (secs <= L / 2) return 10;
  if (secs <= L) return r1(10 - 6 * (secs - L / 2) / (L / 2));
  return 2;
}
/** 主塔：起始血量＋防守／天賜−被攻擊−反噬／詛咒 */
function grTowers(ctx, recs) {
  var hp = {}; ctx.F.forEach(function (f) { hp[f.id] = ctx.hp0; });
  recs.forEach(function (r) {
    var f = ctx.fById[r.fid], p = Math.max(0, Number(r.pts) || 0); if (!f || !p) return;
    if (r.act === 'wall' || r.act === 'gift') hp[f.id] += p; else if (r.act === 'pen' || r.act === 'curse') hp[f.id] -= p; else if (r.act === 'atk') hp[grOther(ctx, f.id).id] -= p;
  });
  Object.keys(hp).forEach(function (k) { hp[k] = Math.max(0, r1(hp[k])); });
  return hp;
}
function grActName(a) { return { wall: '防守', atk: '攻擊', pen: '反噬', gift: '天賜', curse: '詛咒' }[a] || a; }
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
      Object.keys(m).forEach(function (c) { if (!/^[wu]/.test(c)) return; var st = m[c].st; if (st && st.v && (!cur || Number(st.v) > Number(cur.v))) { cur = st; ch = true; } });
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
function grTowerBars(h, ctx, hp, mine) {
  var box = h('div', { class: 'gr-towers' }), top = Math.max(ctx.hp0, hp ? Math.max.apply(null, ctx.F.map(function (f) { return hp[f.id] || 0; })) : 0);
  ctx.F.forEach(function (f) {
    var v = hp ? hp[f.id] : ctx.hp0;
    box.appendChild(h('div', { class: 'gr-tower' + (mine === f.id ? ' mine' : '') },
      h('div', { class: 'gr-tname' }, f.name + '主塔' + (mine === f.id ? '（你們的）' : '')),
      h('div', { class: 'gr-bar' }, h('i', { style: { width: (top ? Math.round(v / top * 100) : 0) + '%', background: f.color } })),
      h('div', { class: 'gr-hp' }, String(v))));
  });
  return box;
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
  var st = ctrl.get() || {}, warSt = null, tab = host.load('tab', 'adv'), seenW = host.load('seenW', []) || [];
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
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '兩座主塔'), grTowerBars(h, ctx, warSt && warSt.hp, f && f.id),
        h('div', { class: 'small gr-dim' }, warSt ? '更新時間 ' + hm(warSt.at || host.now()) : '等待工作人員回報…')));
      var mylog = (warSt && warSt.log || []).filter(function (r) { return String(r.sq) === sq; });
      if (mylog.length) body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '你們的試煉紀錄'), mylog.slice().reverse().map(function (r) { return h('div', { class: 'small' }, hm(r.at) + '　' + (r.lvName || '') + '　' + grActName(r.act) + ' ' + r.pts); })));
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
  grWatchWar(host, { peek: true }, function (w) { warSt = w; if (tab === 'adv' && !busy()) render(); });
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
  var gotBy = {}, per = {}, recs = [], warSt = null, msg = '', timers = host.load('timers', {}) || {}, pend = null, tick = 0;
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
  function towers() { return grTowerBars(h, ctx, warSt && warSt.hp, null); }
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

  /* ---- 關主・第二天（塔防）---- */
  function drawNpc2(ph) {
    var T = ctx.tById[lv], t = teams(), f = ctx.fById[t[sq]], lvF = T && ctx.fById[T.side], enemy = !!(lvF && lvF.id !== f.id);
    var lvs = h('div', { class: 'gr-btns' });
    ctx.trials.forEach(function (x) { lvs.appendChild(h('button', { class: 'btn sm' + (x.id === lv ? ' on' : ''), onclick: function () { lv = x.id; host.save('lv', lv); pend = null; draw(); } }, (x.god && x.god !== '待命名' ? x.god + '・' : '') + x.name)); });
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我是哪一道試煉'), lvs, h('div', { class: 'gr-msec' }, '眼前是第幾隊'),
      sqBtns(sq, function (s) { sq = s; host.save('sq', s); pend = null; draw(); }), famInfo(sq));
    box.appendChild(card);
    if (!T) return;
    card.appendChild(h('div', { class: 'gr-lv' + (enemy ? ' enemy' : '') }, h('b', null, T.name), '　' + (T.desc || ''), h('div', { class: 'small' }, '屬於' + (lvF ? lvF.name : '中立') + (enemy ? '：對第 ' + sq + ' 隊是敵方試煉，過關聖輝 ×' + ctx.eWin + '，失敗扣自己主塔 ' + ctx.eLose : ''))));
    if (T.zero) card.appendChild(keyBlock('第零關過了：給第 ' + sq + ' 隊陣營鑰匙（打開陣營信）', sideCode(host, D, sq), st.reveal ? '控場已經全部揭曉，不用再給' : ''));
    var lim = Number(T.limitMin) || ctx.limit, tk = T.id + '|' + sq, t0 = timers[tk];
    var clock = h('div', { class: 'gr-clock' }, t0 ? mmss((host.now() - t0) / 1000) : '0:00');
    var startBtn = h('button', { class: 'btn' + (t0 ? '' : ' primary') }, t0 ? '重新開始' : '開始計時');
    startBtn.onclick = function () { timers[tk] = host.now(); host.save('timers', timers); pend = null; draw(); };
    var base = { sq: sq, fid: f.id, lv: T.id, lvName: T.name };
    var finish = function (kind, manual) {
      var secs = manual ? 0 : t0 ? (host.now() - t0) / 1000 : 0;
      var g = manual || (kind === 'late' ? 2 : grGlory(secs, lim)), pts = r1(enemy ? g * ctx.eWin : g);
      delete timers[tk]; host.save('timers', timers);
      if (kind === 'fail') {
        if (enemy) record(Object.assign({}, base, { pts: ctx.eLose, act: 'pen', secs: Math.round(secs) }));
        msg = '第 ' + sq + ' 隊沒過「' + T.name + '」' + (enemy ? '，反噬扣自己主塔 ' + ctx.eLose : ''); pend = null; host.toast(msg); draw(); return;
      }
      if (host.activity) host.scoreSafe({ stage: 'd2-' + T.id, stageName: T.name, team: Number(sq), score: pts });
      if (ph.id !== 'd2-war') { record(Object.assign({}, base, { pts: pts, act: 'wall', secs: Math.round(secs) })); msg = '第 ' + sq + ' 隊過了「' + T.name + '」，聖輝 ' + pts + '，加到自己主塔'; pend = null; host.toast(msg); draw(); return; }
      pend = Object.assign({}, base, { pts: pts, secs: Math.round(secs) }); draw();
    };
    card.appendChild(h('div', { class: 'gr-timer' }, h('div', null, h('div', { class: 'small gr-mdim' }, '計時（上限 ' + lim + ' 分；一半時間內滿分 10）'), clock), startBtn));
    if (pend && pend.sq === sq && pend.lv === T.id) {
      var go = function (act, word) { var p = pend; record(Object.assign({}, p, { act: act })); msg = '第 ' + sq + ' 隊' + word + ' ' + p.pts; pend = null; host.toast(msg); draw(); };
      card.appendChild(h('div', { class: 'gr-pend' }, h('div', { class: 'gr-big' }, '聖輝 ' + pend.pts), h('div', { class: 'small' }, (pend.secs ? '用時 ' + mmss(pend.secs) + '。' : '') + '請隊伍決定：'),
        h('div', { class: 'gr-acts' }, h('button', { class: 'btn primary', onclick: function () { go('wall', '防守 +'); } }, '防守：加自己主塔'),
          h('button', { class: 'btn danger', onclick: function () { go('atk', '攻擊 −'); } }, '攻擊：扣對方主塔'))));
    } else {
      var acts = h('div', { class: 'gr-acts' }, h('button', { class: 'btn primary', onclick: function () { finish('ok'); } }, '通過'), h('button', { class: 'btn', onclick: function () { finish('late'); } }, '超時放行（2 分）'));
      if (enemy) acts.appendChild(h('button', { class: 'btn danger', onclick: function () { finish('fail'); } }, '失敗（反噬 −' + ctx.eLose + '）'));
      card.appendChild(acts);
      var man = h('input', { class: 'input', type: 'number', placeholder: '聖輝', style: { width: '90px' } });
      card.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '8px', alignItems: 'center' } }, h('span', { class: 'small' }, '不計時的關，手動填：'), man,
        h('button', { class: 'btn sm', onclick: function () { var v = r1(Number(man.value)); if (!(v > 0)) { host.toast('請填聖輝', true); return; } finish('ok', v); } }, '確定')));
    }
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
    var gift = fam.gift || {}, curse = fam.curse || {}, gp = Number(gift.pts) || 5, cp = Number(curse.pts) || 3;
    var cust = h('input', { class: 'input', type: 'number', placeholder: '分數', style: { width: '90px' } });
    var mineR = recs.filter(function (r) { return String(r.sq) === gsq && (r.act === 'gift' || r.act === 'curse'); });
    var tc = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '天賜加分／詛咒扣分（算在自己主塔上，分數暫定）'));
    if (ph.day === 1) tc.appendChild(h('div', { class: 'small gr-mdim' }, '第一天詛咒會出現但不扣分，天賜還沒啟用。'));
    else {
      tc.appendChild(h('div', { class: 'gr-acts' },
        h('button', { class: 'btn primary', onclick: function () { record({ sq: gsq, fid: f.id, pts: gp, act: 'gift', lvName: gift.name || '天賜' }); host.toast('天賜 +' + gp); draw(); } }, '天賜「' + (gift.name || '') + '」+' + gp),
        h('button', { class: 'btn danger', onclick: function () { record({ sq: gsq, fid: f.id, pts: cp, act: 'curse', lvName: curse.name || '詛咒' }); host.toast('詛咒 −' + cp); draw(); } }, '詛咒「' + (curse.name || '') + '」沒做到 −' + cp)));
      tc.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '8px', alignItems: 'center' } }, h('span', { class: 'small' }, '其他：'), cust,
        h('button', { class: 'btn sm', onclick: function () { var v = r1(Number(cust.value)); if (!v) return; record({ sq: gsq, fid: f.id, pts: Math.abs(v), act: v > 0 ? 'gift' : 'curse', lvName: '隊輔登記' }); draw(); } }, '登記（負數＝扣分）')));
    }
    if (mineR.length) tc.appendChild(h('div', { class: 'gr-log' }, mineR.slice(-6).reverse().map(function (r) { return h('div', { class: 'small' }, hm(r.at) + '　' + grActName(r.act) + (r.act === 'gift' ? ' +' : ' −') + r.pts + '　' + (r.lvName || '')); })));
    box.appendChild(tc);
    var dots = h('div', { class: 'gr-dots' });
    ctx.npcs.forEach(function (n) { dots.appendChild(h('span', { class: 'gr-dot' + (g.got[n.id] ? ' on' : ''), style: g.got[n.id] ? { background: f.color } : null }, n.name)); });
    var cards = h('div', { class: 'small' }, '神諭卡已用 ' + Object.keys(g.cards || {}).length + ' / 3' + Object.keys(g.cards || {}).map(function (k) { var x = ctx.byId[g.cards[k].npc]; return '　第' + k + '張→' + (x ? x.name : '?'); }).join(''));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '第一天：過了幾關　' + Object.keys(g.got).length + ' / ' + ctx.npcs.length), dots, cards,
      ph.day === 2 ? h('div', null, h('div', { class: 'gr-msec' }, '兩座主塔'), towers()) : null));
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
    var hp = warSt && warSt.hp, tl = warSt && warSt.t, win = null;
    if (ph.day === 2 && hp) win = hp[ctx.F[0].id] >= hp[ctx.F[1].id] ? ctx.F[0] : ctx.F[1];
    else if (tl) win = (tl[ctx.F[0].id] || {}).pct >= (tl[ctx.F[1].id] || {}).pct ? ctx.F[0] : ctx.F[1];
    var endBtn = h('button', { class: 'btn danger' }, st.phase === 'end' ? '已宣布：' + (ctx.fById[st.winner] || {}).name : '宣布結局');
    endBtn.onclick = function () {
      host.modal({ title: '宣布結局', body: h('div', null, '照目前主塔血量領先的是「' + (win ? win.name : '？') + '」。也可以手動選。'),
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
      var log = recs.slice(-40).map(function (r) { return { sq: r.sq, act: r.act, pts: r.pts, at: r.at, lvName: r.lvName }; });
      var w = { v: host.now(), at: host.now(), t: grTally(ctx, teams(), per), hp: grTowers(ctx, recs), log: log };
      war.sync.setState(w); warSt = w; if (!typing()) draw();
    });
  }
  ctrl.on(function (s) { st = s || {}; if (!typing()) draw(); });
  draw();
  host.every(45000, load, { now: true });
}
