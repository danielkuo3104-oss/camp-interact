/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 「諸神崛起」2027 RPG demo（內容都是暫定，先求能測）：
 *   ・故事背景、諸神錄、八個家族（每隊一家，各有詛咒與天賜）、神諭（控場發布後學員才看得到）。
 *   ・控場（主持人狀態 host.stage('ctrl')）：階段（第一日／第二日第零關／築牆期／攻防期／結局）、
 *     哪一隊屬於哪個陣營、要不要讓全部學員看到自己的陣營、發布哪幾則神諭。
 *   ・陣營鑰匙：每隊一組（綁小隊），隊輔或關主給學員輸入後，這一隊就看得到自己的陣營（不用等控場全部打開）。
 *   ・第一日：找守門人（NPC），掃綁小隊的密鑰蓋印記；詛咒出現但不扣分，天賜還沒啟用。
 *   ・第二日：兩座主塔。關主記錄「築牆（加自己主塔）／攻擊（扣對方主塔）／失敗反噬（扣自己主塔）」，
 *     紀錄放在工作人員頻道 w-tower，工作人員手機統計後寫到同步頻道 war 給學員看。
 * 工作人員畫面分三個分頁：關主、隊輔、控場（網址 role=npc|guide|ctrl 可以直接指定）。
 */
CampGame.register({
  mount: function (el, host) {
    var ctx = grCtx(host.data);
    if (!ctx.npcs.length || ctx.F.length < 2) { el.appendChild(host.h('div', { class: 'card' }, '這個活動還沒設定守門人或陣營')); return; }
    var ctrl = host.stage('ctrl', { fast: 3000, slow: 10000 });
    if (host.mode === 'player') grPlayer(el, host, ctx, ctrl); else grStaff(el, host, ctx, ctrl);
  }
});

var GR_PHASES = [
  { id: 'd1', day: 1, name: '第一日・諸神崛起', say: '霧變薄了。找到校園裡的守門人，向他們要密鑰，蓋下諸神的印記。', guide: '帶隊伍找守門人；詛咒今天會出現但不扣分，天賜明天才啟用。' },
  { id: 'd2-0', day: 2, name: '第二日・第零關', say: '你們被分成了兩邊，卻不知道為什麼。解開第零關、拼出救世主，就會知道答案。', guide: '第零關解開後，把「陣營鑰匙」給隊伍輸入，他們就會看到自己的陣營。' },
  { id: 'd2-wall', day: 2, name: '第二日・築牆期', say: '保護期。每一關拿到的分數都會變成你們主塔的城牆。', guide: '這段時間只能築牆，關主會把分數加到自己陣營的主塔。' },
  { id: 'd2-war', day: 2, name: '第二日・攻防期', say: '每一關的分數由你們決定：補自己的主塔，或攻擊對方的主塔。走進敵方的關卡，贏了拿更多，輸了會被反噬。', guide: '提醒隊伍先討論分數要拿去守還是攻；敵方關卡輸了會扣自己主塔。' },
  { id: 'end', day: 2, name: '結局', say: '諸神之戰結束了。', guide: '帶隊伍回集合地點。' }
];
function grPhase(st) { var id = st && st.phase || 'd1'; for (var i = 0; i < GR_PHASES.length; i++) if (GR_PHASES[i].id === id) return GR_PHASES[i]; return GR_PHASES[0]; }

function grCtx(D) {
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var npcs = arr(D.npcs).filter(function (n) { return n && n.id; }), byId = {};
  npcs.forEach(function (n, i) { n.no = i + 1; byId[n.id] = n; });
  var F = arr(D.factions).filter(function (f) { return f && f.id; }).slice(0, 2), fById = {};
  F.forEach(function (f) { fById[f.id] = f; });
  var gods = arr(D.gods).filter(function (g) { return g && g.id; }), godById = {};
  gods.forEach(function (g) { godById[g.id] = g; });
  var fams = {}; arr(D.families).forEach(function (x) { if (x && x.sq) fams[String(x.sq)] = x; });
  return { D: D, npcs: npcs, byId: byId, F: F, fById: fById, gods: gods, godById: godById, fams: fams, oracles: arr(D.oracles).filter(function (o) { return o && o.id; }),
    story: Array.isArray(D.story) ? D.story : String(D.story || '').split(/\n+/).filter(Boolean), nSq: Math.max(1, Number(D.squads) || 8), hp0: Number(D.towerHp) || 1000 };
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
function hm(t) { var d = new Date(Number(t) + 8 * 3600000); return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()); }
function norm(v) { return String(v || '').toUpperCase().replace(/[\s\-_]/g, ''); }
/** 陣營分配：控場改過的優先，其次設定 teams（'A:1,3,5,7;B:2,4,6,8'），沒寫到的照奇偶 */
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
function grFam(ctx, sq) { return ctx.fams[String(sq)] || { name: '第 ' + sq + ' 小隊', intro: '', curse: '', gift: '' }; }
function grOther(ctx, fid) { return ctx.F[0].id === fid ? ctx.F[1] : ctx.F[0]; }
function npcKey(host, D, id, sq) { return host.key('gr|' + (D.keySalt || 'godsrise') + '|' + host.scope + '|' + id + '|' + sq, 8); }
function npcCode(host, D, id, sq) { return id + '-' + npcKey(host, D, id, sq); }
function sideKey(host, D, sq) { return host.key('grside|' + (D.keySalt || 'godsrise') + '|' + host.scope + '|' + sq, 6); }
function sideCode(host, D, sq) { return 'S-' + sideKey(host, D, sq); }
/** 小隊頻道 → { got: {NPC: {at}}, side: 輸入過陣營鑰匙 } */
function grTeamState(host, ctx, items, sq) {
  var got = {}, side = false;
  items.slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); }).forEach(function (x) {
    var d = x.d || {}, at = Number(d.at) || x.t;
    if (d.side) { if (norm(d.key) === sideKey(host, ctx.D, sq)) side = true; return; }
    if (!d.npc || !ctx.byId[d.npc] || norm(d.key) !== npcKey(host, ctx.D, d.npc, sq)) return;
    if (d.revoke) delete got[d.npc]; else if (!got[d.npc] || at < got[d.npc].at) got[d.npc] = { at: at };
  });
  return { got: got, side: side };
}
/** 主塔：起始血量＋築牆−被攻擊−反噬 */
function grTowers(ctx, recs) {
  var hp = {}; ctx.F.forEach(function (f) { hp[f.id] = ctx.hp0; });
  recs.forEach(function (r) {
    var f = ctx.fById[r.fid], p = Math.max(0, Number(r.pts) || 0); if (!f || !p) return;
    if (r.act === 'wall') hp[f.id] += p; else if (r.act === 'pen') hp[f.id] -= p; else if (r.act === 'atk') hp[grOther(ctx, f.id).id] -= p;
  });
  Object.keys(hp).forEach(function (k) { hp[k] = Math.max(0, hp[k]); });
  return hp;
}
function grActName(a) { return a === 'wall' ? '築牆' : a === 'atk' ? '攻擊' : '反噬'; }
/** 第一日進度：陣營所有小隊見到的守門人 ÷（小隊數 × 守門人數） */
function grTally(ctx, teams, per) {
  var out = {}, n = ctx.npcs.length;
  ctx.F.forEach(function (f) { out[f.id] = { got: 0, max: 0 }; });
  Object.keys(teams).forEach(function (sq) { var f = out[teams[sq]]; if (!f) return; f.max += n; f.got += per[sq] || 0; });
  Object.keys(out).forEach(function (k) { out[k].pct = out[k].max ? Math.round(out[k].got / out[k].max * 1000) / 10 : 0; });
  return out;
}
function warCh(host) { return host.scope ? 'war:' + host.scope : 'war'; }
/** 統計結果（工作人員寫、大家看）：只認 w／u 開頭、版本最新的 */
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
function grOracles(ctx, st, fid) {
  var on = st && st.oracles || [];
  return ctx.oracles.filter(function (o) { return on.indexOf(o.id) >= 0 && (!o.to || o.to === '*' || (fid && o.to === fid)); });
}
/** 詛咒、天賜在這一天的狀態 */
function grTraitState(day) {
  return day === 1 ? { curse: '第一日：會出現，但不扣分', gift: '第二日才會啟用' } : { curse: '生效中', gift: '可以使用（一次）' };
}

/** 地圖（手機上畫）：校園輪廓＋迷霧，見過的守門人周圍散開 */
function grMap(ctx, got, color, onPin) {
  var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 700'); svg.setAttribute('class', 'gr-map');
  var el = function (tag, attrs, parent) { var e = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); (parent || svg).appendChild(e); return e; };
  var mask = el('mask', { id: 'grm' }, el('defs', {})); el('rect', { x: 0, y: 0, width: 1000, height: 700, fill: '#fff' }, mask);
  ctx.npcs.forEach(function (n) { if (got[n.id]) el('circle', { cx: n.x, cy: n.y, r: 95, fill: '#000' }, mask); });
  el('rect', { x: 0, y: 0, width: 1000, height: 700, fill: '#24302a' });
  el('ellipse', { cx: 300, cy: 300, rx: 120, ry: 70, fill: '#2a5566' });
  el('path', { d: 'M0 420 C 200 400, 400 470, 1000 430 M520 0 C 540 200, 500 450, 560 700 M120 0 C 160 240, 120 500, 220 700', stroke: '#55665c', 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round' });
  ctx.npcs.forEach(function (n) { el('rect', { x: n.x - 34, y: n.y - 22, width: 68, height: 44, rx: 6, fill: '#3a4a42' }); });
  el('rect', { x: 0, y: 0, width: 1000, height: 700, fill: '#0e1116', opacity: '.82', mask: 'url(#grm)' });
  ctx.npcs.forEach(function (n) {
    var on = !!got[n.id], pin = el('g', { class: 'gr-pin' + (on ? ' on' : ''), transform: 'translate(' + n.x + ',' + n.y + ')' });
    el('circle', { r: 26, fill: on ? color : '#2a2f3a', stroke: on ? '#fff' : color, 'stroke-width': 2, 'stroke-dasharray': on ? '' : '4 4' }, pin);
    var t = el('text', { 'text-anchor': 'middle', y: 9, 'font-size': 24, fill: '#fff', 'font-weight': 700 }, pin); t.textContent = on ? n.sigil || n.name.charAt(0) : '?';
    var lb = el('text', { 'text-anchor': 'middle', y: 50, 'font-size': 20, fill: on ? '#fff' : '#aab', 'font-weight': 700 }, pin); lb.textContent = on ? n.name : n.place || '';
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

/* ================= 學員 ================= */
function grPlayer(el, host, ctx, ctrl) {
  var h = host.h, D = ctx.D, sq = host.me.squad;
  if (!sq) { el.appendChild(h('div', { class: 'card' }, '你還沒有小隊，請找隊輔')); return; }
  sq = String(sq);
  var ch = host.ch('sq' + sq + '-gr'), mine = host.load('mine', { got: {}, side: false }) || { got: {}, side: false };
  var st = ctrl.get() || {}, warSt = null, tab = host.load('tab', 'adv'), seenOr = host.load('seenOr', []) || [];
  var root = h('div', { class: 'gr-root' }), head = h('div', { class: 'gr-head' }), tabs = h('div', { class: 'gr-tabs' }), body = h('div', { class: 'gr-body' });
  root.appendChild(head); root.appendChild(tabs); root.appendChild(body); el.appendChild(root);
  var code = h('input', { class: 'input gr-code', placeholder: '輸入密鑰，例如 N1-ABCD2345 或 S-ABC234', autocomplete: 'off', autocapitalize: 'characters' });
  code.addEventListener('keydown', function (e) { if (e.key === 'Enter') claim(code.value); });

  function myF() { return ctx.fById[grTeams(ctx, st)[sq]]; }
  function revealed() { return !!(st.reveal || mine.side); }
  function render() {
    var ph = grPhase(st), f = revealed() ? myF() : null, fam = grFam(ctx, sq), god = ctx.godById[fam.god];
    root.style.setProperty('--fc', f ? f.color : '#8a8f99');
    root.classList.toggle('day2', ph.day === 2);
    clear(head).appendChild(h('div', { class: 'gr-hrow' },
      h('div', { class: 'grow' }, h('div', { class: 'gr-fam' }, fam.name), h('div', { class: 'small gr-dim' }, (D.title || '') + '・第 ' + sq + ' 小隊' + (god ? '・守護神 ' + god.name : ''))),
      h('div', { class: 'gr-side' }, f ? f.name : '陣營未揭曉')));
    head.appendChild(h('div', { class: 'gr-phase' }, ph.name));
    var ors = grOracles(ctx, st, f && f.id), unread = ors.filter(function (o) { return seenOr.indexOf(o.id) < 0; }).length;
    clear(tabs);
    [['adv', '冒險'], ['or', '神諭' + (unread ? '（' + unread + '）' : '')], ['story', '故事'], ['fam', '家族']].forEach(function (t) {
      tabs.appendChild(h('button', { class: 'gr-tab' + (tab === t[0] ? ' on' : ''), onclick: function () { tab = t[0]; host.save('tab', tab); render(); } }, t[1]));
    });
    clear(body);
    if (tab === 'or') {
      if (!ors.length) body.appendChild(h('div', { class: 'gr-card gr-dim' }, '還沒有神諭。控場發布後會出現在這裡。'));
      ors.slice().reverse().forEach(function (o) { body.appendChild(h('div', { class: 'gr-card gr-oracle' }, h('div', { class: 'gr-ot' }, o.title || '神諭'), h('div', null, o.text || ''))); });
      seenOr = ors.map(function (o) { return o.id; }); host.save('seenOr', seenOr);
      if (unread) setTimeout(render, 0);
      return;
    }
    if (tab === 'story') {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '故事背景（暫定）'), ctx.story.map(function (p) { return h('p', null, p); })));
      if (f && f.story) body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, f.name + '讀到的歷史'), h('p', null, f.story)));
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '諸神錄（暫定）'), ctx.gods.map(function (g) {
        var gf = f ? ctx.fById[g.side] : null;
        return h('div', { class: 'gr-god' }, h('b', null, g.name), h('span', { class: 'small gr-dim' }, '　掌管' + (g.domain || '') + (gf ? '・' + gf.name : '')), h('div', { class: 'small' }, g.intro || ''));
      })));
      return;
    }
    if (tab === 'fam') {
      var ts = grTraitState(ph.day);
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '你們的家族：' + fam.name), h('p', null, fam.intro || ''), god ? h('div', { class: 'small' }, '守護神：' + god.name + '（' + (god.domain || '') + '）') : null,
        h('div', { class: 'gr-trait curse' }, h('b', null, '詛咒　'), fam.curse || '—', h('div', { class: 'small gr-dim' }, ts.curse)),
        h('div', { class: 'gr-trait gift' + (ph.day === 1 ? ' off' : '') }, h('b', null, '天賜　'), fam.gift || '—', h('div', { class: 'small gr-dim' }, ts.gift))));
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '八個家族（暫定）'), Object.keys(ctx.fams).map(function (k) {
        var x = ctx.fams[k], g = ctx.godById[x.god];
        return h('div', { class: 'gr-god' + (k === sq ? ' me' : '') }, h('b', null, x.name), h('span', { class: 'small gr-dim' }, '　第 ' + k + ' 小隊' + (g ? '・' + g.name : '')), h('div', { class: 'small' }, x.intro || ''));
      })));
      return;
    }
    // 冒險
    body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, ph.name), h('p', null, ph.say),
      h('div', { class: 'gr-goal' }, h('b', null, '目標　'), f ? (ph.day === 1 ? f.goal1 : f.goal2) || '' : (ph.day === 1 ? '找到守門人，蓋下印記。' : '解開第零關，找出你們屬於哪一邊。'))));
    if (st.phase === 'end' && st.winner) body.appendChild(h('button', { class: 'btn primary', onclick: function () { ending(); } }, '看結局'));
    body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '輸入密鑰'), h('div', { class: 'row', style: { gap: '8px' } }, code, h('button', { class: 'btn primary', onclick: function () { claim(code.value); } }, '確定')),
      h('button', { class: 'btn gr-scan', onclick: function () { host.scan('掃描密鑰').then(function (t) { if (t) claim(t); }); } }, '掃描 QR code'),
      h('div', { class: 'small gr-dim' }, '守門人給的密鑰會蓋印記；隊輔給的陣營鑰匙會讓你們看到自己的陣營。')));
    if (ph.day === 2) {
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '兩座主塔'), grTowerBars(h, ctx, warSt && warSt.hp, f && f.id),
        h('div', { class: 'small gr-dim' }, warSt ? '更新時間 ' + hm(warSt.at || host.now()) : '等待工作人員回報…')));
    } else if (f && warSt && warSt.t) {
      var a = warSt.t[f.id] || { pct: 0 }, foe = grOther(ctx, f.id), b = warSt.t[foe.id] || { pct: 0 }, sum = a.pct + b.pct;
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '兩陣營進度'), h('div', { class: 'gr-wl' }, h('span', null, f.name + ' ' + a.pct + '%'), h('span', null, b.pct + '% ' + foe.name)),
        h('div', { class: 'gr-bar two' }, h('i', { style: { width: (sum ? a.pct / sum * 100 : 50) + '%', background: f.color } }), h('u', { style: { background: foe.color } }))));
    }
    var cnt = Object.keys(mine.got).filter(function (k) { return ctx.byId[k]; }).length;
    if (ph.day === 1) {
      var mb = h('div', { class: 'gr-mapbox' }); mb.appendChild(grMap(ctx, mine.got, f ? f.color : '#8a8f99', showNpc));
      body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '校園地圖'), mb));
    }
    var book = h('div', { class: 'gr-book' });
    ctx.npcs.forEach(function (n) {
      var g = mine.got[n.id];
      book.appendChild(h('div', { class: 'gr-seal' + (g ? ' on' : ''), onclick: function () { showNpc(n); } }, h('div', { class: 'gr-sig' }, g ? n.sigil || n.name.charAt(0) : '?'), h('div', { class: 'small' }, g ? n.name : n.place || '')));
    });
    body.appendChild(h('div', { class: 'gr-card' }, h('div', { class: 'gr-ct' }, '印記　' + cnt + ' / ' + ctx.npcs.length), book));
  }
  function showNpc(n) {
    var g = mine.got[n.id], f = revealed() ? myF() : null;
    host.modal({ title: g ? n.name : '還沒遇見', body: g ? h('div', null, h('div', { class: 'small gr-dim' }, (n.place || '') + '・' + hm(g.at) + ' 相遇'), h('p', null, n.intro || ''),
      h('div', { class: 'gr-say' }, f ? n[f.id] || n.all || '' : n.all || '')) : h('div', null, '地點提示：' + (n.place || '？')) });
  }
  function ending() {
    var win = ctx.fById[st.winner]; if (!win) return;
    var f = revealed() ? myF() : null, isMine = f && f.id === win.id;
    host.modal({ title: '結局：' + win.name, body: h('div', null, h('p', null, isMine ? '你們的陣營贏得了諸神之戰。' : win.name + '贏得了諸神之戰。'), h('p', null, win.ending || '')) });
    if (isMine) host.fx.confetti({ colors: [win.color, '#fff'] });
  }
  function parse(v) {
    var raw = String(v || ''), m = raw.match(/[?&]k=([^&#]+)/);
    if (m) { try { raw = decodeURIComponent(m[1]); } catch (e) { raw = m[1]; } }
    var c = norm(raw);
    if (/^S[A-Z2-9]{6}$/.test(c)) return { side: 1, key: c.slice(1) };
    m = c.match(/^([A-Z0-9]+?)([A-Z2-9]{8})$/);
    return m && ctx.byId[m[1]] ? { id: m[1], key: m[2] } : null;
  }
  function claim(v) {
    var p = parse(v);
    if (!p) { host.toast('密鑰格式不對', true); host.fx.shake(root); return; }
    if (p.side) {
      if (p.key !== sideKey(host, D, sq)) { host.toast('這不是你們小隊的陣營鑰匙', true); host.fx.shake(root); return; }
      code.value = ''; mine.side = true; host.save('mine', mine);
      host.submit(ch, { side: 1, key: p.key, at: host.now() }).catch(function () {});
      var f = myF(); host.fx.flash(f.color); render();
      host.modal({ title: '你們的陣營', body: h('div', null, h('div', { class: 'gr-big', style: { color: f.color } }, f.name), h('p', null, f.story || '')) });
      return;
    }
    if (p.key !== npcKey(host, D, p.id, sq)) { host.toast('這不是給你們小隊的密鑰', true); host.fx.shake(root); return; }
    code.value = '';
    var n = ctx.byId[p.id];
    if (!mine.got[p.id]) {
      mine.got[p.id] = { at: host.now() }; host.save('mine', mine);
      host.submit(ch, { npc: p.id, key: p.key, at: mine.got[p.id].at }).catch(function () {});
      host.fx.buzz(80);
    }
    render(); showNpc(n);
  }
  function refresh() {
    return host.inbox(ch, 0).then(function (r) {
      var srv = grTeamState(host, ctx, r.items || [], sq), wait = {};
      host.queued(ch).forEach(function (d) { if (d && d.npc) wait[d.npc] = 1; if (d && d.side) wait.side = 1; });
      Object.keys(mine.got).forEach(function (k) { if (!srv.got[k] && wait[k]) srv.got[k] = mine.got[k]; });
      var nx = { got: srv.got, side: srv.side || (mine.side && !!wait.side) };
      var changed = JSON.stringify(nx) !== JSON.stringify(mine); mine = nx; host.save('mine', mine);
      if (changed) render();
    }, function () {});
  }
  var lastEnd = host.load('endShown', '');
  ctrl.on(function (s) {
    var before = grOracles(ctx, st, revealed() && myF() && myF().id).length;
    st = s || {}; render();
    if (grOracles(ctx, st, revealed() && myF().id).length > before) host.toast('收到新的神諭');
    if (st.phase === 'end' && st.winner && lastEnd !== st.winner + ':' + st.v) { lastEnd = st.winner + ':' + st.v; host.save('endShown', lastEnd); ending(); }
  });
  grWatchWar(host, { peek: true }, function (w) { warSt = w; if (tab === 'adv') render(); });
  render();
  host.every(25000 + Math.floor(Math.random() * 8000), refresh, { now: true });
  var k = host.param('k');
  if (k) { try { history.replaceState(null, '', host.link({})); } catch (e) {} setTimeout(function () { claim(k); }, 400); }
}

/* ================= 工作人員：關主／隊輔／控場 ================= */
function grStaff(el, host, ctx, ctrl) {
  var h = host.h, D = ctx.D, st = ctrl.get() || {};
  var role = host.param('role') || host.load('role', 'npc'); if (['npc', 'guide', 'ctrl'].indexOf(role) < 0) role = 'npc';
  var npc = host.load('npc', ctx.npcs[0].id), sq = host.load('sq', '1'), gsq = host.load('gsq', '1');
  if (!ctx.byId[npc]) npc = ctx.npcs[0].id;
  var gotBy = {}, per = {}, recs = [], warSt = null, msg = '';
  var bar = h('div', { class: 'gr-roles' }), box = h('div');
  el.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-mtitle' }, (D.title || '諸神崛起') + '・工作人員'), h('div', { class: 'small gr-mdim' }, host.me.name), bar));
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
    var t = teams(), f = ctx.fById[t[s]], fam = grFam(ctx, s), god = ctx.godById[fam.god], ts = grTraitState(grPhase(st).day), seen = st.reveal || (gotBy[s] && gotBy[s].side);
    return h('div', { class: 'gr-minfo', style: { borderColor: f.color } },
      h('div', null, h('b', null, '第 ' + s + ' 隊・' + fam.name), '　', h('b', { style: { color: f.color } }, f.name), h('span', { class: 'small gr-mdim' }, seen ? '（學員已看到）' : '（學員還沒看到）')),
      god ? h('div', { class: 'small' }, '守護神：' + god.name) : null,
      h('div', { class: 'small' }, '詛咒：' + (fam.curse || '—') + '　［' + ts.curse + '］'),
      h('div', { class: 'small' }, '天賜：' + (fam.gift || '—') + '　［' + ts.gift + '］'));
  }
  function keyBlock(text, codeStr, note) {
    var qr = h('div', { class: 'gr-qr' });
    var u = new URL(host.link({ k: codeStr, s: 'student' })); u.searchParams.delete('role'); host.qr(qr, u.href, 180);
    return h('div', { class: 'gr-keyout' }, h('div', { class: 'small gr-mdim' }, text), qr, h('div', { class: 'gr-big' }, codeStr), note ? h('div', { class: 'small gr-mdim' }, note) : null);
  }
  function towers() { return grTowerBars(h, ctx, warSt && warSt.hp, null); }

  function draw() {
    clear(bar);
    [['npc', '關主'], ['guide', '隊輔'], ['ctrl', '控場']].forEach(function (r) {
      bar.appendChild(h('button', { class: 'btn' + (role === r[0] ? ' primary' : ''), onclick: function () { role = r[0]; host.save('role', role); draw(); load(); } }, r[1]));
    });
    clear(box);
    var ph = grPhase(st);
    box.appendChild(h('div', { class: 'card gr-mcard gr-now' }, h('b', null, '現在：' + ph.name), h('div', { class: 'small gr-mdim' }, ph.guide)));
    if (role === 'npc') drawNpc(ph); else if (role === 'guide') drawGuide(ph); else drawCtrl(ph);
  }

  /* ---- 關主 ---- */
  function drawNpc(ph) {
    var n = ctx.byId[npc], t = teams(), f = ctx.fById[t[sq]], seen = st.reveal || (gotBy[sq] && gotBy[sq].side);
    var npcs = h('div', { class: 'gr-btns' });
    ctx.npcs.forEach(function (x) { npcs.appendChild(h('button', { class: 'btn sm' + (x.id === npc ? ' on' : ''), onclick: function () { npc = x.id; host.save('npc', npc); draw(); } }, x.name)); });
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我是哪位守門人'), npcs, h('div', { class: 'gr-msec' }, '眼前是第幾隊'),
      sqBtns(sq, function (s) { sq = s; host.save('sq', s); draw(); }), famInfo(sq));
    box.appendChild(card);
    if (ph.day === 1) {
      card.appendChild(keyBlock('給第 ' + sq + ' 隊掃（只有這一隊能用）', npcCode(host, D, n.id, sq)));
      var pts = h('input', { class: 'input', type: 'number', value: String(Number(D.pointsPerNpc) || 100), style: { width: '90px' } });
      var pass = h('button', { class: 'btn primary' }, '過關（記錄＋上傳分數）');
      pass.onclick = function () {
        var team = sq, pv = Number(pts.value); pass.disabled = true;
        host.submit(host.ch('sq' + team + '-gr'), { npc: n.id, key: npcKey(host, D, n.id, team), master: 1, at: host.now() }).catch(function () {});
        (host.activity && isFinite(pv) ? host.scoreSafe({ stage: n.id, stageName: n.name, team: Number(team), score: pv }) : Promise.resolve({})).then(function (r) {
          msg = '第 ' + team + ' 隊遇見「' + n.name + '」' + (host.activity ? (r.queued ? '（沒網路，分數連上後自動上傳）' : '，' + pv + ' 分已上傳') : '');
          host.toast(msg); pass.disabled = false; setTimeout(load, 1200); draw();
        });
      };
      card.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '10px', alignItems: 'center' } }, h('span', null, '分數'), pts, pass));
    } else if (ph.id === 'd2-0') {
      card.appendChild(keyBlock('第零關解開後，給第 ' + sq + ' 隊的陣營鑰匙', sideCode(host, D, sq), '輸入後這一隊就看得到自己的陣營'));
    } else if (ph.id === 'd2-wall' || ph.id === 'd2-war') {
      var lvF = ctx.fById[n.side], enemy = lvF && lvF.id !== f.id;
      card.appendChild(h('div', { class: 'gr-lv' + (enemy ? ' enemy' : '') }, '這一關屬於 ' + (lvF ? lvF.name : '中立') + (enemy ? '：對第 ' + sq + ' 隊是敵方關卡，贏了拿更多、輸了扣自己主塔（倍數暫定，現場決定分數）' : '')));
      var p2 = h('input', { class: 'input', type: 'number', value: '100', style: { width: '90px' } });
      var act = function (a) {
        var pv = Math.round(Number(p2.value)); if (!(pv > 0)) return host.toast('請填大於 0 的分數', true);
        var rec = { sq: sq, fid: f.id, npc: n.id, pts: pv, act: a, at: host.now(), by: host.me.name };
        host.submit(host.ch('w-tower'), rec).catch(function () {});
        recs.push(rec);
        if (a !== 'pen' && host.activity) host.scoreSafe({ stage: 'd2-' + n.id, stageName: n.name + '（第二日）', team: Number(sq), score: pv });
        msg = '第 ' + sq + ' 隊 ' + grActName(a) + ' ' + pv; host.toast(msg); load(); draw();
      };
      var row = h('div', { class: 'gr-acts' }, h('button', { class: 'btn primary', onclick: function () { act('wall'); } }, '築牆：加自己主塔'));
      if (ph.id === 'd2-war') row.appendChild(h('button', { class: 'btn danger', onclick: function () { act('atk'); } }, '攻擊對方主塔'));
      row.appendChild(h('button', { class: 'btn', onclick: function () { act('pen'); } }, '失敗反噬：扣自己主塔'));
      card.appendChild(h('div', { class: 'row wrap', style: { gap: '8px', marginTop: '10px', alignItems: 'center' } }, h('span', null, '分數'), p2));
      card.appendChild(row);
      card.appendChild(towers());
    }
    if (msg) card.appendChild(h('div', { class: 'small gr-mdim', style: { marginTop: '6px' } }, msg));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '台詞'),
      h('div', { class: 'gr-line' }, '自我介紹：' + (n.intro || '')),
      h('div', { class: 'gr-line', style: { borderLeft: '4px solid ' + f.color } }, seen ? '對' + f.name + '：' + (n[f.id] || '') : '陣營還沒揭曉，說：' + (n.all || '')),
      h('div', { class: 'gr-line' }, '問不出關鍵問題時：' + (n.fallback || '（沒有）'))));
  }

  /* ---- 隊輔 ---- */
  function drawGuide(ph) {
    var t = teams(), f = ctx.fById[t[gsq]], g = gotBy[gsq] || { got: {} };
    var card = h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '我帶第幾隊'), sqBtns(gsq, function (s) { gsq = s; host.save('gsq', s); draw(); }), famInfo(gsq));
    box.appendChild(card);
    card.appendChild(keyBlock('陣營鑰匙：讓第 ' + gsq + ' 隊看到自己的陣營', sideCode(host, D, gsq), st.reveal ? '控場已經讓全部學員看到陣營了，不用再給' : '第零關解開後再給（或照控場指示）'));
    var dots = h('div', { class: 'gr-dots' });
    ctx.npcs.forEach(function (n) { dots.appendChild(h('span', { class: 'gr-dot' + (g.got[n.id] ? ' on' : ''), style: g.got[n.id] ? { background: f.color } : null }, n.name)); });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '見過的守門人　' + Object.keys(g.got).length + ' / ' + ctx.npcs.length), dots,
      ph.day === 2 ? h('div', null, h('div', { class: 'gr-msec' }, '兩座主塔'), towers()) : null));
    var ors = grOracles(ctx, st, f.id);
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '這一隊看得到的神諭'), ors.length ? ors.map(function (o) { return h('div', { class: 'gr-line' }, h('b', null, o.title + '　'), o.text); }) : h('div', { class: 'small gr-mdim' }, '還沒有發布')));
  }

  /* ---- 控場 ---- */
  function drawCtrl(ph) {
    var t = teams();
    var phs = h('div', { class: 'gr-btns' });
    GR_PHASES.forEach(function (p) { if (p.id !== 'end') phs.appendChild(h('button', { class: 'btn' + (p.id === ph.id ? ' primary' : ''), onclick: function () { set({ phase: p.id, winner: null }); } }, p.name)); });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '切換階段（學員畫面跟著換）'), phs));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '陣營鑰匙'),
      h('div', { class: 'row wrap', style: { gap: '8px', alignItems: 'center' } }, h('b', null, st.reveal ? '全部學員看得到自己的陣營' : '學員看不到陣營（除非輸入自己小隊的陣營鑰匙）'),
        h('button', { class: 'btn' + (st.reveal ? '' : ' primary'), onclick: function () { set({ reveal: !st.reveal }); } }, st.reveal ? '收回' : '全部打開')),
      h('div', { class: 'small gr-mdim' }, '各隊的陣營鑰匙在「隊輔」分頁；已經輸入的隊伍：' + (Object.keys(gotBy).filter(function (s) { return gotBy[s].side; }).sort(function (a, b) { return a - b; }).join('、') || '—'))));
    var tb = h('div', { class: 'gr-teams' });
    for (var i = 1; i <= ctx.nSq; i++) (function (s) {
      var f = ctx.fById[t[s]];
      tb.appendChild(h('button', { class: 'btn sm', style: { borderColor: f.color, borderWidth: '2px' }, onclick: function () {
        var o = Object.assign({}, teams()); o[s] = grOther(ctx, o[s]).id; set({ teams: o });
      } }, h('b', null, '第 ' + s + ' 隊　'), h('span', { style: { color: f.color } }, f.name)));
    })(String(i));
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '哪一隊屬於哪個陣營（點一下換邊）'), tb,
      h('button', { class: 'btn sm', style: { marginTop: '8px' }, onclick: function () { set({ teams: null }); } }, '回到預設分配')));
    var ol = h('div');
    var on = st.oracles || [];
    ctx.oracles.forEach(function (o) {
      var isOn = on.indexOf(o.id) >= 0;
      ol.appendChild(h('div', { class: 'gr-orow' }, h('div', { class: 'grow' }, h('b', null, '第' + (o.day || 1) + '日・' + (o.title || o.id)), h('span', { class: 'small gr-mdim' }, '　給' + (o.to && o.to !== '*' ? (ctx.fById[o.to] || {}).name : '全部')), h('div', { class: 'small' }, o.text)),
        h('button', { class: 'btn sm' + (isOn ? '' : ' primary'), onclick: function () { set({ oracles: isOn ? on.filter(function (x) { return x !== o.id; }) : on.concat([o.id]) }); } }, isOn ? '收回' : '發布')));
    });
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '神諭'), ol));
    var prog = h('div');
    if (warSt && warSt.t) ctx.F.forEach(function (f) { var x = warSt.t[f.id] || { pct: 0, got: 0, max: 0 }; prog.appendChild(h('div', { class: 'small' }, h('b', { style: { color: f.color } }, f.name), '　第一日進度 ' + x.pct + '%（' + x.got + '/' + x.max + '）')); });
    var log = h('div', { class: 'gr-log' });
    recs.slice(-8).reverse().forEach(function (r) { log.appendChild(h('div', { class: 'small' }, hm(r.at) + '　第 ' + r.sq + ' 隊　' + grActName(r.act) + ' ' + r.pts + '　' + ((ctx.byId[r.npc] || {}).name || '') + (r.by ? '（' + r.by + '）' : ''))); });
    var rf = h('button', { class: 'btn sm' }, '重新統計');
    rf.onclick = function () { rf.disabled = true; load().then(function () { rf.disabled = false; }); };
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'gr-msec' }, '戰況'), rf), towers(), prog, log));
    var hp = warSt && warSt.hp, tl = warSt && warSt.t, win = null;
    if (ph.day === 2 && hp) win = hp[ctx.F[0].id] >= hp[ctx.F[1].id] ? ctx.F[0] : ctx.F[1];
    else if (tl) win = (tl[ctx.F[0].id] || {}).pct >= (tl[ctx.F[1].id] || {}).pct ? ctx.F[0] : ctx.F[1];
    var endBtn = h('button', { class: 'btn danger' }, st.phase === 'end' ? '已宣布：' + (ctx.fById[st.winner] || {}).name : '宣布結局');
    endBtn.onclick = function () {
      var choose = function (fw) { set({ phase: 'end', winner: fw.id, day: ph.day }); host.toast('已宣布：' + fw.name); };
      host.modal({ title: '宣布結局', body: h('div', null, '照目前戰況領先的是「' + (win ? win.name : '？') + '」。也可以手動選。'), actions: [{ text: '取消' }].concat(ctx.F.map(function (fw) { return { text: fw.name + '獲勝', cls: win === fw ? 'primary' : '', onClick: function () { choose(fw); } }; })) });
    };
    box.appendChild(h('div', { class: 'card gr-mcard' }, h('div', { class: 'gr-msec' }, '結局'), endBtn));
  }
  function set(p) { st = ctrl.patch(p); draw(); }

  /** 統計：各小隊頻道（見過誰、有沒有輸入陣營鑰匙）＋主塔紀錄 → 寫到同步頻道 war */
  function load() {
    var jobs = [];
    for (var i = 1; i <= ctx.nSq; i++) (function (s) {
      jobs.push(host.inbox(host.ch('sq' + s + '-gr'), 0).then(function (r) { gotBy[s] = grTeamState(host, ctx, r.items || [], s); per[s] = Object.keys(gotBy[s].got).length; }, function () {}));
    })(String(i));
    jobs.push(host.inbox(host.ch('w-tower'), 0).then(function (r) {
      var seen = {}, out = [];
      (r.items || []).map(function (x) { return x.d || {}; }).concat(recs).forEach(function (d) { var k = [d.sq, d.npc, d.act, d.pts, d.at].join('|'); if (d.act && !seen[k]) { seen[k] = 1; out.push(d); } });
      recs = out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    }, function () {}));
    return Promise.all(jobs).then(function () {
      var w = { v: host.now(), at: host.now(), t: grTally(ctx, teams(), per), hp: grTowers(ctx, recs) };
      war.sync.setState(w); warSt = w; if (!typing()) draw();
    });
  }
  ctrl.on(function (s) { st = s || {}; if (!typing()) draw(); });
  draw();
  host.every(45000, load, { now: true });
}
