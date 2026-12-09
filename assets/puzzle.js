/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 隱藏解謎彩蛋（前台）。後端 Puzzle.gs；設計見解謎方案文件。目前做到田園＋中世紀（圖在 assets/puzzle/med/）。
 *   答案大多在後端；例外（Daniel 同意）：錯字位置、中世紀鑰匙藏的位置、機關輪槽位在手機上直接判斷（點了馬上有反應），進度在背景送後端記。
 *   圖：assets/puzzle/（day／night 背景、envelope 信封、letter 手寫信、pisces 雙魚魔法陣、fish 魚），Daniel 生成的。
 *
 *   入口：左上角「營」剛好敲 7 下（兩下間隔超過 2 秒就重算）。不到 7 下跳「要不要再多敲幾下」，超過 7 下跳「也沒要你敲那麼多下」（Daniel 12/01：有人會瘋狂點）；
 *         剛好 7 下時標誌逐漸裂開，1 秒內沒有第 8 下就進田園。田園過關後這個入口鎖起來。
 *   田園：一封信遞進來 → 點開 → 圈出 4 個錯字（夜中兩魚）→ 進入夜晚 → 在夜空點雙魚座 → 兩隻魚浮上來給提示。
 *   中世紀入口：學員「個人資訊」／工作人員「小隊資料」那一頁滑到底，繼續往下沉，海底有一扇石門。
 *   中世紀：浮石提示 → 找鑰匙（場景局部恢復彩色）→ 召喚機關輪 → 拖鑰匙入槽 → 內外環反向轉 → 下一關提示（見下面「中世紀」那段）。
 *   中世紀後半（Daniel 11/27）：轉盤分裂吐提示、浮石飛走、出現影子 → 暗 → 翻面＝光 → 光束照山 3 秒＝地 → 水鑰匙滴在巨木 3 秒＝木；
 *         每把鑰匙都有英文藝術字（要取的字母淡淡發光），集齊八把打開捲軸，字母飄出來排成暗號。
 *   工業入口：過關後按登出是假登出（app.js 倒數 30 秒），姓名欄輸入暗號按登入 → Puzzle.code（後端判斷）。
 *   工業（12/02）：小鎮一天 10 分鐘、打字機歡迎紙 → 三枚環（田園雙魚印記、中世紀河面金光、工業午夜的齒輪招牌）→ 照大中小組回轉盤 → 地圖、三則傳說 → 轉出三組密碼 → 三片摩斯水晶（見下面「工業」那段）。
 */
var Puzzle = (function () {
  var E = null;            // { camp, side, preview, state: {stage, page}, changed() }
  var knock = { n: 0, t: null, el: null }, busy = false, box = null;
  var GAP = 1000, NEED = 7, LOCK = 5,   // LOCK：解開中世紀（第 5 關）以後才有假登出。敲「營」回田園一直都可以（Daniel 11/30：入口都要保留）
     IMG = 'assets/puzzle/';

  function init(o) { E = o; if (on()) flushOut(); }
  function on() { return !!(E && E.state && !E.state.off); }   // off：解謎關了、只開營期結束後的短片（只有版權能點）
  function stage() { return on() ? E.state.stage || 0 : 0; }
  function setStage(s) { if (on() && s > E.state.stage) { E.state.stage = s; if (E.changed) E.changed(); } }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function call(kind, data) {
    return op('puzzle.' + kind, { camp: E.camp, data: Object.assign({ side: E.side }, track(), data || {}) }).then(rn);
  }

  /* ---------------- 紀錄（12/08，RUN REPORT 用）----------------
   *   play：各世界實際遊玩秒數（解謎畫面開著、頁面看得到、2 分鐘內有碰畫面才算）；miss：點錯（中世紀找鑰匙、科技找 bug）；seam：邊界夾層統計。
   *   都是這支手機的累計值，跟著每次 puzzle.* 一起送，後端取較大的。 */
  var curW = '', lastAct = 0;
  function jget(k) { try { return JSON.parse(lsGet(k) || '{}') || {}; } catch (e) { return {}; } }
  function bump(k, w, n) { if (!E || !E.camp) return; var o = jget(k); o[w] = (o[w] || 0) + (n == null ? 1 : n); lsSet(k, JSON.stringify(o)); }
  function track() { var o = {}, p = jget('play'), m = jget('miss'), sm = jget('seam'); if (Object.keys(p).length) o.play = p; if (Object.keys(m).length) o.miss = m; if (Object.keys(sm).length) o.seam = sm; return o; }
  function miss(w) { bump('miss', w); }
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { lastAct = Date.now(); }, true); });
  setInterval(function () {
    if (!curW || !E || document.hidden || Date.now() - lastAct > 120000) return;
    if (curW !== 'seam' && !box) return;
    if (box && box.querySelector('.pz-pace')) return;   // 停在解題節奏的攔截畫面：不算遊玩時間
    bump('play', curW, 1);
  }, 1000);
  /** 環的名字跟打字機一樣（Daniel 12/03）：繁星之環→星辰之環、元素之環→符石之環。後端還是舊名，前端統一換 */
  function rn(o) {
    if (typeof o === 'string') return o.replace(/繁星之環/g, '星辰之環').replace(/元素之環/g, '符石之環');
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { o[k] = rn(o[k]); });
    return o;
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text && text.nodeType) n.appendChild(text); else if (text !== undefined && text !== null) n.textContent = text; return n; }
  /** 線條圖示（core.js icon）；名稱不在清單時照字顯示 */
  function pzIcon(name, size) { if (typeof icon === 'function' && typeof ICON_PATHS !== 'undefined' && ICON_PATHS[name]) { var i = icon(name, size); i.classList.add('pz-ico'); return i; } return el('span', '', name); }

  /* ---------------- 入口：「營」敲 7 下 ---------------- */
  /** 「營」標誌：還沒過田園的人，一進來就跳、之後每幾秒蹦一下吸引點擊（Daniel 12/01） */
  function decorate(mark) {
    if (!on() || stage() >= 3) return mark;   // 田園過了就不晃（但還能敲 7 下回田園看線索）
    mark.classList.add('pz-lure');
    return mark;
  }
  /** 每點一下「營」都呼叫（第一位報名的金光提示照舊，次數照算）；home = 現在在首頁 */
  function tap(mark, home) {
    if (!on() || busy) return;
    if (stage() === 4) brandKey(mark);   // 哪一頁的「營」都可以（Daniel 11/26：去過田園的人都知道從這裡進）
    clearTimeout(knock.t);
    knock.n++; knock.el = mark;
    if (knock.n === NEED) mark.classList.add('pz-crack');
    else mark.classList.remove('pz-crack');
    knock.t = setTimeout(done, GAP);
  }
  function done() {
    var n = knock.n, mark = knock.el;
    knock.n = 0;
    var quiet = knock.quiet; knock.quiet = false;
    if (n < NEED) { if (!quiet) toast('要不要再多敲幾下？'); return; }
    if (n > NEED) { if (!quiet) toast('也沒要你敲那麼多下……剛剛好就好。'); return; }   // 瘋狂點的人：提醒不是越多越好（Daniel 12/01）
    busy = true;
    if (mark) mark.classList.add('pz-break');
    after(function () { return call('knock'); }).then(function (v) {   // 排在還沒送出的鑰匙後面
      busy = false;
      if (mark) mark.classList.remove('pz-crack', 'pz-break');
      setStage(v.stage);
      open(v, 'rural');
    }, function (e) { busy = false; if (mark) mark.classList.remove('pz-crack', 'pz-break'); if (!/沒有反應|沒有這個功能/.test(e.message)) toast(e.message, true); });
  }

  /* 中世紀的鑰匙：火在首頁的「營」、月在田園的月亮、水車、風車。藏在哪後端在第 4 關就給（v.med.hide），
   * 手機上直接判斷、鑰匙馬上浮出來；puzzle.seek 排隊在背景送（機關輪、重新整理畫面都排在它後面，進度才不會亂） */
  var sq = Promise.resolve(), asking = {};
  function after(fn) { var p = sq.then(fn); sq = p.catch(function () {}); return p; }
  function send(data) { return outbox('seek', data).catch(function (e) { if (!/沒有反應/.test(e.message)) toast(e.message, true); }); }
  /* 送出匣（Daniel 12/08：鑰匙浮出來沒點、就切換頁面，鑰匙不見）：
   *   找到鑰匙的 seek／later 先記在手機上（ia_pz_out_<營隊>），後端收到（或明確說沒有反應）才刪；
   *   沒送到（斷線、頁面被關掉、App 重新整理）的，下次 init 排在最前面補送，之後的 view 一定排在它後面 */
  var outMem = {};
  function outList() { try { return JSON.parse(lsGet('out') || '[]') || []; } catch (e) { return []; } }
  function outDrop(id) { lsSet('out', JSON.stringify(outList().filter(function (q) { return q.id !== id; }))); }
  function outRun(q) {
    if (outMem[q.id]) return outMem[q.id];
    var p = outMem[q.id] = after(function () { return call(q.kind, q.data); }).then(function (res) { outDrop(q.id); delete outMem[q.id]; if (q.kind === 'seek' && res && res.hit) gotKey(res.hit); return res; },
      function (e) { delete outMem[q.id]; if (/沒有反應/.test(e.message)) outDrop(q.id); throw e; });
    return p;
  }
  function outbox(kind, data) {
    var q = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: kind, data: data };
    lsSet('out', JSON.stringify(outList().concat([q]).slice(-20)));
    return outRun(q);
  }
  function flushOut() { outList().forEach(function (q) { outRun(q).catch(function () {}); }); }
  function haveKey(id) { return on() && (E.state.keys || []).indexOf(id) >= 0; }
  function gotKey(id) { if (!on() || haveKey(id)) return; E.state.keys = (E.state.keys || []).concat([id]); }
  /** 在 where 點了 (x, y)（那張圖的 0～1）：有沒有點到還沒找到的鑰匙（距離換成以寬為單位，和後端 pzMedFind_ 一樣） */
  function findAt(v, where, x, y) {
    var M = v && v.med; if (!M) return null;
    var ar = where === 'rural' ? 1672 / 941 : M.h / M.w, hit = null;
    (M.hide || []).forEach(function (k) {
      if (hit || k.find.in !== where || haveKey(k.id) || !heard(k.lit)) return;   // 沒點過那顆浮石：鑰匙藏的地方點了也沒反應（Daniel 11/27：不然亂按就有了）
      k.find.at.forEach(function (c) { var dx = x - c[0], dy = (y - c[1]) * ar; if (!hit && Math.sqrt(dx * dx + dy * dy) <= c[2]) hit = k; });
    });
    return hit;
  }
  /** 點過哪幾顆浮石（聽過提示）：存在手機上（ia_pz_heard_<營隊>，浮石圖的網址）；從石門第一次進中世紀時清掉 */
  function heardList() { try { return JSON.parse(localStorage.getItem('ia_pz_heard_' + E.camp) || '[]'); } catch (e) { return []; } }
  function heard(lit) { if (!lit) return true; var src = lit.replace(/stonec-/, 'stone-'); return heardList().indexOf(src) >= 0 || (med && med.heard && med.heard.indexOf(src) >= 0); }
  function markHeard(src) { if (med) med.heard = (med.heard || []).concat([src]); var l = heardList(); if (l.indexOf(src) < 0) l.push(src); try { localStorage.setItem('ia_pz_heard_' + E.camp, JSON.stringify(l)); } catch (e) {} }
  /** 從石門第一次進中世紀：捲軸開場要播、浮石要重新聽 */
  function freshMed() { try { localStorage.removeItem('ia_pz_scroll_' + E.camp); localStorage.removeItem('ia_pz_heard_' + E.camp); localStorage.removeItem('ia_pz_dark_' + E.camp); localStorage.removeItem('ia_pz_all8_' + E.camp); } catch (e) {} }
  /** 把找到的鑰匙記進畫面資料（藏的清單拿掉、鑰匙清單加上、對應的浮石變彩色） */
  function takeKey(v, k) {
    var M = v.med; gotKey(k.id);
    M.hide = (M.hide || []).filter(function (q) { return q.id !== k.id; });
    if (!(M.keys || []).some(function (q) { return q.id === k.id; })) M.keys = (M.keys || []).concat([{ id: k.id, src: k.src, area: k.area, word: k.word }]);
    (M.stones || []).forEach(function (s) { if (s.src.replace(/stone-/, 'stonec-') === k.lit) { s.lit = k.lit; s.word = k.word; } });
  }
  /** 首頁點「營」：還沒拿過那把鑰匙就馬上浮出來 */
  function brandKey(mark) {
    var b = E.state.brand;
    if (!b) {   // 後端還沒給（例如還是舊版 Puzzle.gs）：問一次
      if (asking.brand || haveKey('fire')) return;
      asking.brand = true; knock.quiet = true;
      after(function () { return call('seek', { in: 'brand' }); }).then(function (res) {
        if (!res || !res.hit) { gotKey('fire'); return; }
        gotKey(res.hit);
        var k = ((res.view && res.view.med && res.view.med.keys) || []).filter(function (q) { return q.id === res.hit; })[0], r = mark.getBoundingClientRect();
        if (k) reveal(k.src, r.left + r.width / 2, r.bottom + 46, document.body);
      }, function () { asking.brand = false; });
      return;
    }
    if (haveKey(b.id) || !heard(b.lit)) return;   // 還沒點過火的浮石：「營」照舊只是敲
    knock.quiet = true;   // 這一下不跳「要不要再多敲幾下」
    gotKey(b.id); E.state.brand = null;
    send({ in: 'brand' });
    var r = mark.getBoundingClientRect();
    reveal(b.src, r.left + r.width / 2, r.bottom + 46, document.body);
  }
  function keyOf(v, id) { return ((v && v.med && v.med.keys) || []).filter(function (q) { return q.id === id; })[0]; }
  /** 鑰匙在點的地方浮出來；點它才收下（收下後化成光飛走，或飛進袋子） */
  function reveal(src, x, y, parent, to, after) {
    buzz(25); tone(523, 500, 'triangle', 0.05); setTimeout(function () { tone(784, 900, 'triangle', 0.04); }, 160);
    var b = el('button', 'pz-reveal'); b.type = 'button'; b.setAttribute('aria-label', '一把鑰匙');
    var im = el('img'); im.src = src; im.alt = ''; im.draggable = false; b.appendChild(im);
    b.style.left = x + 'px'; b.style.top = y + 'px';
    b.onclick = function (e) {
      e.stopPropagation(); if (b.classList.contains('take')) return;
      b.classList.add('take'); tone(988, 700, 'triangle', 0.035); buzz(15);
      var t = to && to();
      if (t) { b.style.left = (t.left + t.width / 2) + 'px'; b.style.top = (t.top + t.height / 2) + 'px'; b.classList.add('home'); }
      setTimeout(function () { b.remove(); if (after) after(); }, 900);
    };
    parent.appendChild(b);
    return b;
  }
  /** 田園夜晚（已經到中世紀）：點夜空的月亮。背景是 cover、靠下對齊，換成圖上的比例 */
  function moonSeek(v) {
    box.addEventListener('click', function (e) {
      if (!box || !box.classList.contains('pz-night') || e.target.closest('button')) return;
      var W = box.clientWidth, H = box.clientHeight, sc = Math.max(W / 941, H / 1672), iw = 941 * sc, ih = 1672 * sc, left = (W - iw) / 2, top = H - ih;
      var x = (e.clientX - left) / iw, y = (e.clientY - top) / ih;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      var k = findAt(v, 'rural', x, y); if (!k) return;
      takeKey(v, k);
      send({ in: 'rural', x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 });
      reveal(k.src, e.clientX, e.clientY, box);
    });
  }

  /* ---------------- 解題節奏（Daniel 12/08）----------------
   *   後端說這一區還沒到開放時間（v.ind.gate／v.tech.wait = { at, from, now[, day] }）：停住的時鐘＋「你超前你的時代。時間還沒走到這。」＋一條跟著營期走的時間線。
   *   時間到就自己重新打開（reopen 問後端）。停在這裡的時間不算遊玩秒數。 */
  function paceOff(g) { if (g._off == null) g._off = Date.parse(g.now) - Date.now(); return g._off; }
  function paceLeft(g) { return Date.parse(g.at) - (Date.now() + paceOff(g)); }
  function paceGate(g, parent) {
    var w = el('div', 'pz-pace'), clk = el('div', 'pz-pace-clock');
    ['h', 'm', 's'].forEach(function (k) { clk.appendChild(el('i', 'pz-pace-' + k)); });
    clk.appendChild(el('b'));
    w.appendChild(clk);
    w.appendChild(el('div', 'pz-pace-t1', '你超前你的時代。'));
    w.appendChild(el('div', 'pz-pace-t2', '時間還沒走到這。'));
    var line = el('div', 'pz-pace-line'), fill = el('i'), dot = el('b'); line.appendChild(fill); line.appendChild(dot); w.appendChild(line);
    if (g.day) w.appendChild(el('div', 'pz-pace-day', '第 ' + g.day + ' 天'));
    parent.appendChild(w);
    requestAnimationFrame(function () { w.classList.add('on'); });
    if (!reduced()) tone(98, 2400, 'sine', 0.03);
    var from = Date.parse(g.from), to = Date.parse(g.at);
    function paint() {
      if (!w.isConnected) { stop(); return; }
      var now = Date.now() + paceOff(g), f = to > from ? Math.max(0, Math.min(1, (now - from) / (to - from))) : 0;
      fill.style.width = dot.style.left = (f * 100).toFixed(2) + '%';
      if (paceLeft(g) <= 0) { stop(); w.classList.add('pz-pace-go'); setTimeout(function () { if (w.isConnected) { busy = false; reopen(); } }, reduced() ? 0 : 1600); }
    }
    var iv = setInterval(paint, 1000); paint();
    function stop() { clearInterval(iv); }
    return { el: w, stop: stop };
  }

  /** 全部攔截（Daniel 12/09，像系統維護）：同一個停住的時鐘，沒有時間線；每分鐘問一次，解除了就照常打開 */
  function holdScreen() {
    var w = el('div', 'pz-pace pz-maint'), clk = el('div', 'pz-pace-clock');
    ['h', 'm', 's'].forEach(function (k) { clk.appendChild(el('i', 'pz-pace-' + k)); });
    clk.appendChild(el('b'));
    w.appendChild(clk);
    w.appendChild(el('div', 'pz-pace-t1', '時間暫停了。'));
    w.appendChild(el('div', 'pz-pace-t2', '世界正在維護，稍後再回來。'));
    box.appendChild(w);
    requestAnimationFrame(function () { w.classList.add('on'); });
    var iv = setInterval(function () {
      if (!w.isConnected) { clearInterval(iv); return; }
      if (document.hidden) return;
      call('view').then(function (v) { if (!v.hold && w.isConnected) { clearInterval(iv); setStage(v.stage); open(v); } }, function () {});
    }, 60000);
  }

  /* ---------------- 大廳 ---------------- */
  var onShut = null;   // 大廳關掉時要做的事（從假登出進工業：關掉就回到 App）
  function close() {
    purgeStop();
    if (med && med.cleanup) med.cleanup(); med = null;
    if (ind && ind.cleanup) ind.cleanup(); ind = null;
    if (tch && tch.cleanup) tch.cleanup(); tch = null;
    if (box) { box.remove(); box = null; document.documentElement.classList.remove('pz-open'); }
    if (curW !== 'seam') curW = '';
    var f = onShut; onShut = null; if (f) f();
  }
  /** 右上 ✕：先問一下（誤點就得重新進來，Daniel 12/03） */
  function askLeave() {
    if (!box || box.querySelector('.pz-leave')) return;
    var w = el('div', 'pz-leave'), card = el('div', 'pz-leave-card'), row = el('div', 'pz-leave-row');
    var no = el('button', 'pz-leave-no', '留下來'), yes = el('button', 'pz-leave-ok', '離開');
    no.type = yes.type = 'button';
    card.appendChild(el('p', '', '要離開這個世界嗎？')); row.appendChild(no); row.appendChild(yes); card.appendChild(row); w.appendChild(card);
    function shut() { w.classList.remove('on'); setTimeout(function () { w.remove(); }, 250); }
    no.onclick = function (e) { e.stopPropagation(); shut(); };
    w.onclick = function (e) { if (e.target === w) shut(); };
    yes.onclick = function (e) { e.stopPropagation(); close(); };
    box.appendChild(w); requestAnimationFrame(function () { w.classList.add('on'); });
  }
  function open(v, mode, back) {
    rn(v); chipSync(v); close();
    onShut = back || null;
    preload();
    box = el('div', 'pz-lobby');
    box.setAttribute('role', 'dialog');
    var x = el('button', 'pz-close', '✕'); x.type = 'button'; x.setAttribute('aria-label', '離開'); x.onclick = askLeave;
    box.appendChild(x);
    document.body.appendChild(box);
    document.documentElement.classList.add('pz-open');
    draw(v, true, mode);
  }
  /** mode 'rural'：已經到中世紀的人回田園看線索；'castle'：到了工業的人回城堡；'ind'：工業 */
  function draw(v, first, mode) {
    if (!box) return;
    if (v.stage < 6) ['tw', 'story', 'dial', 'rmerge', 'tower'].forEach(function (k) { lsSet(k, ''); });   // 進度在工業之前（例如管理頁恢復進度）：工業的「看過了」都清掉，重新進來再播（Daniel 12/03）
    if (med && med.cleanup) med.cleanup(); med = null;
    if (ind && ind.cleanup) ind.cleanup(); ind = null;
    if (tch && tch.cleanup) tch.cleanup(); tch = null;
    if (v.stage < 7) lsSet('tech', '');
    purgeStop();
    [].slice.call(box.children).forEach(function (c) { if (!c.classList.contains('pz-close')) c.remove(); });
    if (v.hold) { box.className = 'pz-lobby pz-ind'; curW = ''; holdScreen(); return; }   // 全部攔截（像系統維護）
    if (v.stage === 7 && lsGet('fin') === 'pending' && v.tech) { v.stage = 8; v.tech.fin = true; fnSend(); }   // 看完了但後端還沒記到：一樣算第 8 關
    if (v.stage < 7) lsSet('fin', '');
    curW = v.stage >= 8 ? '' : v.stage === 7 ? 'tech' : v.stage === 6 ? 'gear' : v.stage >= 4 ? 'rune' : 'star';   // 遊玩秒數記在「正在破的那個世界」（回去看舊世界也算這一關的時間；虛無之地不算）
    if (v.stage >= 8 && mode === 'void') { box.className = 'pz-lobby pz-tech pz-void'; voidRoom(v, first); return; }
    if (v.stage >= 8 && !purging) {   // 看完最後一關：任何入口都先進原本的世界，看著它被重置，再被丟到虛無之地（Daniel 12/07）
      var wm = mode || 'rural';
      purging = true; try { draw(v, first, wm); } finally { purging = false; }
      purge(v, wm); return;
    }
    if (mode === 'tech' || (!mode && v.stage >= 7 && v.tech)) { if (v.tech) { box.className = 'pz-lobby pz-tech'; tech(v); return; } }   // 到了科技：預設打開科技（動力從左上角過去）
    if (mode === 'ind' || mode === 'tech' || (!mode && v.stage >= 6)) { box.className = 'pz-lobby pz-ind'; industrial(v); return; }   // 到了工業：預設打開工業（城堡、田園從左上角過去）
    var castle = v.stage >= 4 && mode !== 'rural';
    box.className = 'pz-lobby ' + (castle ? 'pz-medieval' : v.stage >= 2 ? 'pz-rural pz-night' : 'pz-rural');
    if (castle) { medieval(v); return; }
    box.appendChild(scene());
    if (v.stage === 1) envelope(v, first);
    else { var sk = sky(v); box.appendChild(sk); letterIcon(v); if (v.stage >= 6) starRing(v, sk.querySelector('svg')); }
    if (v.stage >= 6) {   // 已解開的世界互通（Daniel 12/04）：田園也能直接去城堡、科技
      var rh = el('div', 'pz-ihops pz-rhops');
      rh.appendChild(hop('gear', '回到工業', function () { draw(v, false, 'ind'); }));
      var rc = hop('castle', '城堡', function () { draw(v, false, 'castle'); }); rc.classList.add('pz-hop2'); rh.appendChild(rc);
      if (v.stage >= 7 && v.tech) { var rt = hop('gem', '科技', function () { draw(v, false, 'tech'); }); rt.classList.add('pz-hop3'); rh.appendChild(rt); }
      box.appendChild(rh);
    }
    else if (v.stage >= 4) box.appendChild(hop('castle', '回到城堡', function () { draw(v, false); }));   // 畫面資料在手機上就有（找到的鑰匙也記進去了），不用等後端
    if (v.stage === 4) moonSeek(v);
  }
  /** 田園和城堡之間的小按鈕 */
  function hop(ic, text, fn) { var b = el('button', 'pz-hop'); b.type = 'button'; b.appendChild(pzIcon(ic, 18)); b.appendChild(el('span', '', text)); b.onclick = fn; return b; }
  /** 先把圖載進來（進大廳時） */
  function preload() { ['day.webp', 'night.webp', 'envelope.webp', 'letter.webp', 'pisces.webp', 'fish.webp', 'door-open.webp'].forEach(function (f) { var i = new Image(); i.src = IMG + f; }); }
  /** 田園的畫：白天、夜晚兩張疊著，天黑時夜晚那張慢慢浮上來；晚上有螢火蟲 */
  function scene() {
    var s = el('div', 'pz-scene');
    s.setAttribute('aria-hidden', 'true');
    s.appendChild(el('i', 'pz-bg pz-bg-day'));
    s.appendChild(el('i', 'pz-bg pz-bg-night'));
    for (var i = 0; i < 26; i++) { var d = el('b', 'pz-dust'); d.style.left = (Math.random() * 100).toFixed(1) + '%'; d.style.top = (62 + Math.random() * 34).toFixed(1) + '%'; d.style.animationDelay = (-Math.random() * 6).toFixed(1) + 's'; s.appendChild(d); }
    return s;
  }

  /* 歡迎信 */
  function envelope(v, first) {
    var env = el('button', 'pz-envelope' + (first && !reduced() ? ' pz-slide' : ''));
    env.type = 'button'; env.setAttribute('aria-label', '一封信');
    var im = el('img'); im.src = IMG + 'envelope.webp'; im.alt = ''; im.draggable = false;
    env.appendChild(im);
    env.onclick = function () { env.classList.add('pz-opening'); setTimeout(function () { env.remove(); letter(v); }, reduced() ? 0 : 450); };
    box.appendChild(env);
  }
  function letterIcon(v) {
    var b = el('button', 'pz-letter-ic'); b.type = 'button'; b.setAttribute('aria-label', '再看一次信');
    var im = el('img'); im.src = IMG + 'envelope.webp'; im.alt = ''; b.appendChild(im);
    b.onclick = function () { letter(v, true); };
    box.appendChild(b);
  }
  /** 錯字的圈（位置是後端給的像素，換成百分比） */
  function ring(wrap, L, r, anim) {
    var c = el('i', 'pz-ring' + (anim && !reduced() ? ' pz-ring-draw' : ''));
    c.style.left = ((r[0] - 10) / L.w * 100) + '%'; c.style.top = ((r[1] - 8) / L.h * 100) + '%';
    c.style.width = ((r[2] + 20) / L.w * 100) + '%'; c.style.height = ((r[3] + 16) / L.h * 100) + '%';
    wrap.appendChild(c);
  }
  function letter(v, readOnly) {
    var old = box.querySelector('.pz-paper'); if (old) old.remove();
    var L = v.letter, p = el('div', 'pz-paper'), wrap = el('div', 'pz-sheet');
    var im = el('img'); im.src = L.src; im.alt = '一封手寫信'; im.draggable = false;
    wrap.style.aspectRatio = L.w + ' / ' + L.h;
    wrap.appendChild(im);
    (v.found || []).forEach(function (r) { ring(wrap, L, r); });
    p.appendChild(wrap);
    if (readOnly) { var x = el('button', 'pz-paper-x', '收起來'); x.type = 'button'; x.onclick = function () { p.remove(); }; p.appendChild(x); wrap.onclick = letterKey; }
    else wrap.onclick = pick;
    box.appendChild(p);
    [].slice.call(wrap.querySelectorAll('.pz-ring')).forEach(function (c, k) { if (v.found[k]) c.dataset.k = v.found[k].join(','); });
    /** 中世紀找火鑰匙時：信裡的「營」也可以（Daniel 12/08 試玩反應；跟首頁的「營」一樣要先點過火的浮石） */
    function letterKey(e) {
      var b = E.state.brand;
      if (!b || !b.letter || stage() !== 4 || haveKey(b.id) || !heard(b.lit)) return;
      var r = wrap.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, c = b.letter;
      var dx = x - c[0], dy = (y - c[1]) * L.h / L.w;
      if (Math.sqrt(dx * dx + dy * dy) > c[2]) return;
      gotKey(b.id); E.state.brand = null;
      send({ in: 'letter', x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 });
      reveal(b.src, e.clientX, e.clientY + 46, document.body);
    }
    var spots = v.spots || [], need = v.need || 4, last = null, done = false;
    // 錯字位置在手機上直接判斷（Daniel 11/22：點到附近馬上出紅圈），每圈到一個在背景送後端記進度
    function pick(e) {
      if (done) return;
      var b = wrap.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      var px = x * L.w, py = y * L.h, pad = 14, hit = null;
      spots.forEach(function (r) { if (!hit && px >= r[0] - pad && px <= r[0] + r[2] + pad && py >= r[1] - pad && py <= r[1] + r[3] + pad) hit = r; });
      if (!hit) {   // 沒中：淡淡的鉛筆圈一下就消失
        miss('star');
        var m = el('i', 'pz-mark pz-erase'); m.style.left = (x * 100) + '%'; m.style.top = (y * 100) + '%';
        wrap.appendChild(m); setTimeout(function () { m.remove(); }, 650);
        return;
      }
      if (wrap.querySelector('.pz-ring[data-k="' + hit.join(',') + '"]')) return;
      ring(wrap, L, hit, true); wrap.lastChild.dataset.k = hit.join(',');
      // 送圈到的那個錯字的正中央（Daniel 11/28：原本送點的位置，手機上算中、後端範圍小一點算沒中，進度卡在歡迎信）
      var pt = { x: Math.round((hit[0] + hit[2] / 2) / L.w * 10000) / 10000, y: Math.round((hit[1] + hit[3] / 2) / L.h * 10000) / 10000 };
      last = after(function () { return call('typo', { pts: [pt] }); }).catch(function (e2) { toast(e2.message, true); return {}; });   // 排隊在背景送（點星星也排在後面）
      if (wrap.querySelectorAll('.pz-ring').length >= need) { done = true; nightfall(p, last, v); }
    }
  }
  /** 四個錯字都圈到：信收起來，天慢慢暗下來 */
  function nightfall(p, wait, v) {
    var t0 = Date.now(), ms = reduced() ? 1300 : 3300;
    setTimeout(function () { p.classList.add('pz-fold'); box.classList.add('pz-dusk'); }, 700);
    // 星星在第 1 關就有：天黑動畫跑完直接畫夜空，不等後端（進度在背景排隊送）
    if (v && v.stars && v.cons) {
      var v2 = Object.assign({}, v, { stage: 2, found: (v.spots || []).slice() });
      delete v2.spots;
      setTimeout(function () { if (!box) return; setStage(2); draw(v2); }, ms);
      return;
    }
    Promise.resolve(wait).then(function (r) {
      var go = function (v) { setTimeout(function () { setStage(2); draw(v); }, Math.max(0, ms - (Date.now() - t0))); };
      if (r && r.view) go(r.view);
      else call('view').then(function (v) { if (v.stage >= 2) go(v); else { toast('連線不穩，再試一次', true); draw(v); } }, function (e) { toast(e.message, true); });
    });
  }

  /* 夜空：每個星座都有連線（不標名字），玩家要點出雙魚座 */
  function svgEl(tag) { return document.createElementNS('http://www.w3.org/2000/svg', tag); }
  function sky(v) {
    var wrap = el('div', 'pz-sky'), svg = svgEl('svg');
    svg.setAttribute('viewBox', '0 0 1000 657'); svg.setAttribute('class', 'pz-sky-svg');
    // 背景的小星星只是裝飾（每次隨機），答案在後端
    for (var i = 0; i < 90; i++) svg.appendChild(dot(Math.random() * 1000, Math.random() * 657, 0.6 + Math.random() * 0.9, 'pz-faint'));
    var groups = (v.cons || []).map(function (ls, gi) {
      var g = svgEl('g'); g.setAttribute('class', 'pz-con');
      ls.forEach(function (l) { var a = v.stars[l[0]], b = v.stars[l[1]]; if (a && b) g.appendChild(seg(a, b, 'pz-cline')); });
      svg.appendChild(g);
      return { g: g, ls: ls };
    });
    (v.stars || []).forEach(function (s) { svg.appendChild(dot(s[0] * 1000, s[1] * 657, 2.1, 'pz-star')); });
    if (v.lines) { drawLines(svg, v); sigil(svg, v); }
    wrap.appendChild(svg);
    if (v.stage === 2) {
      wrap.classList.add('pz-pickable');
      wrap.onclick = function (e) {
        if (busy) return;
        // 夜空圖等比例縮放、上下（或左右）會留邊：用 SVG 自己的座標換算，點哪裡就是哪裡（Daniel 11/28：原本換算沒扣掉留邊，差很遠）
        var m = svg.getScreenCTM(); if (!m) return;
        var sp = svg.createSVGPoint(); sp.x = e.clientX; sp.y = e.clientY; sp = sp.matrixTransform(m.inverse());
        var x = sp.x / 1000, y = sp.y / 657;
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        var tp = dot(x * 1000, y * 657, 9, 'pz-tapstar'); svg.appendChild(tp); setTimeout(function () { tp.remove(); }, 900);
        // 點下去馬上亮起最近的那個星座（只是畫面；對不對由後端判斷）
        var near = nearest(groups, v.stars, x * 1000, y * 657);
        if (near) near.g.classList.add('pz-con-on');
        if (v.pick !== undefined && v.pick !== null && v.cons && v.cons[v.pick]) {   // 哪一個是雙魚座在手機上就知道（Daniel 11/28：馬上有反應），背景再送後端記
          if (!near || groups.indexOf(near) !== v.pick) { if (near) { near.g.classList.remove('pz-con-on'); near.g.classList.add('pz-con-no'); setTimeout(function () { near.g.classList.remove('pz-con-no'); }, 700); } return; }
          var ls = v.cons[v.pick], v3 = Object.assign({}, v, { stage: 3, lines: ls }), st0 = v.stars[ls[0][0]];
          setStage(3);
          wrap.classList.remove('pz-pickable'); wrap.onclick = null;
          drawLines(svg, v3, true); sigil(svg, v3, true);
          var fishV = v3;
          after(function () { return call('star', { x: st0[0], y: st0[1] }); }).then(function (res) { if (!fishV.fish && res && res.view) fishV = res.view; }, function (e2) { if (!/沒有反應/.test(e2.message)) toast(e2.message, true); });   // 送雙魚座的一顆星（後端一定判斷得到）
          setTimeout(function () { if (fishV.fish) fish(fishV); else after(function () { if (fishV.fish) fish(fishV); }); }, reduced() ? 300 : 2600);
          return;
        }
        busy = true;
        after(function () { return call('star', { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 }); }).then(function (res) {   // 舊版後端：等後端判斷
          busy = false;
          if (!res.hit) { if (near) { near.g.classList.remove('pz-con-on'); near.g.classList.add('pz-con-no'); setTimeout(function () { near.g.classList.remove('pz-con-no'); }, 700); } return; }
          setStage(3);
          wrap.classList.remove('pz-pickable'); wrap.onclick = null;
          drawLines(svg, res.view, true);
          sigil(svg, res.view, true);
          setTimeout(function () { fish(res.view); }, reduced() ? 300 : 2600);
        }, function (e2) { busy = false; if (near) near.g.classList.remove('pz-con-on'); toast(e2.message, true); });
      };
    }
    if (v.stage >= 3) setTimeout(function () { fish(v, true); }, 50);
    return wrap;
  }
  function seg(a, b, cls) { var ln = svgEl('line'); ln.setAttribute('x1', a[0] * 1000); ln.setAttribute('y1', a[1] * 657); ln.setAttribute('x2', b[0] * 1000); ln.setAttribute('y2', b[1] * 657); ln.setAttribute('class', cls); return ln; }
  /** 點的位置最靠近哪一個星座（60 單位內） */
  function nearest(groups, stars, px, py) {
    var best = null, bd = 60;
    groups.forEach(function (gr) {
      gr.ls.forEach(function (l) {
        var a = stars[l[0]], b = stars[l[1]]; if (!a || !b) return;
        var ax = a[0] * 1000, ay = a[1] * 657, dx = b[0] * 1000 - ax, dy = b[1] * 657 - ay, L2 = dx * dx + dy * dy;
        var t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
        var d = Math.sqrt(Math.pow(ax + t * dx - px, 2) + Math.pow(ay + t * dy - py, 2));
        if (d < bd) { bd = d; best = gr; }
      });
    });
    return best;
  }
  function dot(x, y, r, cls) { var c = svgEl('circle'); c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', r); c.setAttribute('class', cls); return c; }
  function drawLines(svg, v, anim) {
    (v.lines || []).forEach(function (l, k) {
      var a = v.stars[l[0]], b = v.stars[l[1]]; if (!a || !b) return;
      var ln = seg(a, b, 'pz-line' + (anim && !reduced() ? ' pz-draw' : ''));
      if (anim) ln.style.animationDelay = (k * 0.08) + 's';
      svg.appendChild(ln);
    });
  }
  /** 找到雙魚座：星座後面浮出雙魚魔法陣 */
  function sigil(svg, v, anim) {
    var xs = [], ys = [];
    (v.lines || []).forEach(function (l) { l.forEach(function (i) { var s = v.stars[i]; if (s) { xs.push(s[0] * 1000); ys.push(s[1] * 657); } }); });
    if (!xs.length) return;
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var size = Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys)) * 1.15;
    var im = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    im.setAttribute('href', IMG + 'pisces.webp');
    im.setAttribute('x', (cx - size / 2).toFixed(1)); im.setAttribute('y', (cy - size / 2).toFixed(1));
    im.setAttribute('width', size.toFixed(1)); im.setAttribute('height', size.toFixed(1));
    im.setAttribute('class', 'pz-sigil' + (anim && !reduced() ? ' pz-sigil-in' : ''));
    im.style.transformOrigin = cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px';
    svg.insertBefore(im, svg.firstChild);
  }
  /** 兩隻魚浮上來，各說一句 */
  function fish(v, still) {
    if (!box || box.querySelector('.pz-fishes')) return;
    var f = el('div', 'pz-fishes' + (still || reduced() ? '' : ' pz-rise'));
    (v.fish || []).forEach(function (t, k) {
      var one = el('div', 'pz-fish f' + (k + 1));
      var body = el('div', 'pz-fish-body'), im = el('img'); im.src = IMG + 'fish.webp'; im.alt = ''; body.appendChild(im);
      one.appendChild(body);
      one.appendChild(el('div', 'pz-bubble', t));
      f.appendChild(one);
    });
    box.appendChild(f);
  }

  /* ---------------- 中世紀（11/24 設計） ----------------
   *   單色底圖＋四顆浮石（各自一張圖疊上去）→ 點浮石：移到中央吟唱提示，結束回原位
   *   → 在場景裡找到鑰匙（手機上直接判斷，背景送 puzzle.seek）→ 那一區由單色慢慢擴散成彩色
   *   → 四把都有：召喚雙層機關輪 → 自己把鑰匙拖進槽（放對震動＋亮起、放錯沒反應）→ 四把都對：內外環反向轉 → 下一關提示
   *   定位：底圖、彩色圖、浮石都放在同一個「舞台」（底圖的設計尺寸，用 cover 縮放、對齊點 focus），位置都是底圖的比例，
   *         所以不同手機長寬比也不會錯位。太寬或太高的畫面最多裁 20%，再多就留邊（不會把浮石裁掉）。 */
  var med = null;   // 目前城堡畫面：{ v, M, root, stg, layers, tray, wheel, cleanup }
  var AC = null;
  /** 音效（很小聲；手機要點過畫面才會出聲） */
  function tone(f, ms, type, vol, slide) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime, d = ms / 1000;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.05, t + Math.min(0.4, d / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.05);
    } catch (e) {}
  }
  /** 短促的機械聲（白噪音過帶通）：打字機的字錘、棘輪 */
  var NOISE = null;
  function clack(vol, freq, sec) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (!NOISE) { NOISE = AC.createBuffer(1, AC.sampleRate * 0.2, AC.sampleRate); var d = NOISE.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime;
      n.buffer = NOISE; f.type = 'bandpass'; f.frequency.value = freq || 2500; f.Q.value = 1.4;
      g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (sec || 0.03));
      n.connect(f); f.connect(g); g.connect(AC.destination); n.start(t); n.stop(t + (sec || 0.03) + 0.02);
    } catch (e) {}
  }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }   // 不支援就算了，畫面回饋照樣有
  function pct(n) { return (n * 100).toFixed(3) + '%'; }

  function medieval(v) {
    var M = v.med;
    if (!M) { box.appendChild(el('div', 'pz-castle', pzIcon('castle', 56))); return; }
    box.appendChild(hop('moon', '回星辰看線索', function () { draw(v, false, 'rural'); }));   // 解開中世紀後也留著（Daniel 11/30：入口都要保留）
    if (v.stage >= 6) {   // 左下角：工業、科技（一組）
      var mh = el('div', 'pz-ihops pz-mhops');
      var hi = hop('gear', '回到工業', function () { draw(v, false, 'ind'); }); hi.classList.add('pz-hop2'); mh.appendChild(hi);
      if (v.stage >= 7 && v.tech) { var ht = hop('gem', '科技', function () { draw(v, false, 'tech'); }); ht.classList.add('pz-hop3'); mh.appendChild(ht); }
      box.appendChild(mh);
    }
    var root = el('div', 'pz-med' + (M.done ? ' pz-med-done' : '')), stg = el('div', 'pz-med-stage');
    var mono = el('i', 'pz-med-bg'); mono.style.backgroundImage = 'url("' + M.mono + '")'; stg.appendChild(mono);
    var full = el('i', 'pz-med-bg pz-med-full'); full.style.backgroundImage = 'url("' + M.color + '")'; stg.appendChild(full);   // 解開後整張變彩色
    root.appendChild(stg);
    med = { v: v, M: M, root: root, stg: stg, layers: [], q: Promise.resolve(), wait: 0 };
    var seen = seenKeys();
    (M.keys || []).forEach(function (k) { bloom(k, seen.indexOf(k.id) < 0 && !M.done); });   // 在別的地方找到、還沒回來看過的：慢慢擴散
    markSeen((M.keys || []).map(function (k) { return k.id; }));
    if (M.keys) M.keys.forEach(function (k) { gotKey(k.id); });
    (M.hide || []).forEach(function (k) { if (k.find.in === 'brand' && on() && (!E.state.brand || !E.state.brand.lit)) E.state.brand = { id: k.id, src: k.src, lit: k.lit, letter: (k.find.also && k.find.also.in === 'letter' && k.find.also.at) || null }; });   // 剛從石門進來的人：首頁的「營」也要知道
    if (!M.done) M.stones.forEach(function (s, i) { stg.appendChild(stone(s, i)); });   // 解開中世紀後浮石已經飛走了
    stg.onclick = seek;
    if (v.stage >= 6) runeGlint(v, stg);   // 工業：河面的金光（元素之環的碎片）
    root.appendChild(med.tray = el('div', 'pz-tray'));
    box.appendChild(root);
    var onR = function () { fitStage(); };
    window.addEventListener('resize', onR);
    med.cleanup = function () { window.removeEventListener('resize', onR); if (med && med.scroll) med.scroll.timers.forEach(clearTimeout); };
    fitStage();
    drawTray();
    if (M.scroll) scrollBtn(M.scroll);
    var full4 = M.wheel && !M.done && (M.keys || []).length >= (M.need || 4);
    if (full4) setTimeout(function () { if (med && med.root === root) summon(false); }, 900);
    if (M.done) laterScene();   // 後四把：影子
    coach(med);
    if (M.scroll && !M.done && !scrollSeen()) setTimeout(function () { if (med && med.root === root) scrollOpen(true); }, full4 ? 0 : 500);   // 第一次進中世紀：捲軸開場
  }
  /* 卡關提示（Daniel 11/30）
   *   很久沒打開鑰匙庫：袋子輕輕晃、下面冒一句話（點了就打開）
   *   八把都集齊、過了好一陣子還沒進工業：提醒轉輪還有一句話沒有應驗，按鈕直接打開「轉輪的話」 */
  var GAL_IDLE = 75000, GAL_AGAIN = 150000, STUCK = 180000, STUCK_AGAIN = 240000;
  function coach(cur) {
    var t0 = Date.now(); cur.lastGal = t0; cur.tipAt = 0;
    var iv = setInterval(function () {
      if (med !== cur || !cur.root.isConnected) { clearInterval(iv); return; }
      if (cur.busy || cur.gal || cur.wheel || cur.scroll || cur.tip || cur.demo) return;
      var now = Date.now(), M = cur.M, all = allKeys(M);
      if (!all.length || stage() >= 6) return;
      if (M.done && all.length >= 8) {
        var t8 = all8At(now);
        if (now - t8 < STUCK || now - t0 < 15000 || now - cur.tipAt < STUCK_AGAIN || !(M.next && M.next.length)) return;
        cur.tipAt = now;
        tipShow(cur, '轉輪留下的三句話，還有一句在等你兌現。', '再聽一次轉輪的話', function () { gallery('said'); });
        return;
      }
      if (now - cur.lastGal < GAL_IDLE || now - cur.tipAt < GAL_AGAIN) return;
      cur.tipAt = now;
      tipShow(cur, '袋子裡的鑰匙好像在低語……點開聽聽看', null, function () { gallery(); });
    }, 4000);
  }
  /** 第一次看到八把都集齊的時間（存不了就從這次進來算） */
  function all8At(now) {
    var k = 'ia_pz_all8_' + E.camp, v = 0;
    try { v = +localStorage.getItem(k) || 0; if (!v) localStorage.setItem(k, String(now)); } catch (e) {}
    if (!v) { v = now; }
    return v;
  }
  function tipShow(cur, text, btn, fn) {
    var t = el('div', 'pz-tip'), p = el('p', '', text); t.appendChild(p);
    if (btn) { var b = el('button', 'pz-tip-btn', btn); b.type = 'button'; t.appendChild(b); }
    t.onclick = function (e) { e.stopPropagation(); tipOff(cur); if (fn) fn(); };
    cur.root.appendChild(t); cur.tip = t; cur.tray.classList.add('pz-tray-call');
    tone(587, 900, 'triangle', 0.025); buzz(10);
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('on'); }); });
    t.tm = setTimeout(function () { tipOff(cur); }, btn ? 12000 : 8000);
  }
  function tipOff(cur) {
    var t = cur && cur.tip; if (!t) return; cur.tip = null; clearTimeout(t.tm);
    cur.tray.classList.remove('pz-tray-call'); t.classList.remove('on'); setTimeout(function () { t.remove(); }, 500);
  }
  /** 已經在城堡看過恢復彩色的鑰匙（只是動畫要不要再跑；存不了就每次都跑） */
  function seenKeys() { try { return JSON.parse(localStorage.getItem('ia_pz_seen_' + E.camp) || '[]'); } catch (e) { return []; } }
  function markSeen(ids) { try { localStorage.setItem('ia_pz_seen_' + E.camp, JSON.stringify(ids)); } catch (e) {} }
  /** 舞台跟底圖一樣比例，用 cover 鋪滿（最多裁 20%），對齊點 focus */
  function fitStage() {
    if (!med) return;
    var M = med.M, W = med.root.clientWidth, H = med.root.clientHeight, sx = W / M.w, sy = H / M.h;
    var s = Math.min(Math.max(sx, sy), Math.min(sx, sy) * 1.25), w = M.w * s, h = M.h * s, f = M.focus || [0.5, 0.5];
    var st = med.stg.style;
    st.width = w + 'px'; st.height = h + 'px'; st.left = ((W - w) * f[0]) + 'px'; st.top = ((H - h) * f[1]) + 'px';
    med.layers.forEach(paint);
  }
  /** 彩色區域：同一張彩色圖，用圓形漸層遮罩只露出那一區（p 0～1 是擴散進度） */
  function paint(L) {
    var w = med.stg.clientWidth || 1, r = Math.max(0.1, L.area[2] * w * L.p);
    var m = 'radial-gradient(circle at ' + pct(L.area[0]) + ' ' + pct(L.area[1]) + ', #000 ' + (r * 0.55).toFixed(1) + 'px, rgba(0,0,0,.6) ' + (r * 0.8).toFixed(1) + 'px, transparent ' + r.toFixed(1) + 'px)';
    L.el.style.webkitMaskImage = m; L.el.style.maskImage = m;
  }
  function bloom(k, anim) {
    var c = el('i', 'pz-med-bg pz-med-color'); c.style.backgroundImage = 'url("' + med.M.color + '")';
    med.stg.insertBefore(c, med.stg.children[2] || null);
    var L = { id: k.id, area: k.area, el: c, p: anim && !reduced() ? 0 : 1 };
    med.layers.push(L); paint(L);
    if (L.p >= 1) return;
    var t0 = performance.now(), ms = 2800;
    (function step(t) {
      if (!med || med.layers.indexOf(L) < 0) return;
      var x = Math.min(1, (t - t0) / ms); L.p = 1 - Math.pow(1 - x, 3); paint(L);
      if (x < 1) requestAnimationFrame(step);
    })(t0);
  }
  /** 一顆浮石（位置是底圖比例；外圍淡淡的光暈） */
  function stone(s, i) {
    var b = el('button', 'pz-stone'); b.type = 'button'; b.setAttribute('aria-label', '一顆浮著的石頭');
    b.style.left = pct(s.at[0]); b.style.top = pct(s.at[1]); b.style.width = pct(s.at[2]);
    b.style.animationDelay = (-i * 1.7) + 's';
    var im = el('img'); im.src = s.lit || s.src; im.alt = ''; im.draggable = false; b.appendChild(im);   // 找到對應的鑰匙：浮石變彩色
    if (s.lit) b.classList.add('pz-lit');
    b.onclick = function (e) { e.stopPropagation(); chant(b, s); };
    return b;
  }
  /** 點浮石：移到畫面中央、甦醒、吟唱提示；結束（或點一下）回原位 */
  function chant(b, s, onEnd) {
    if (!med || med.busy) return;
    med.busy = true;
    var r = b ? b.getBoundingClientRect() : { left: window.innerWidth / 2 - 40, top: window.innerHeight * 0.36 - 40, width: 80, height: 80 }, root = med.root;
    var veil = el('div', 'pz-veil'), f = el('div', 'pz-focus'), im = el('img');
    im.src = s.lit || s.src; im.alt = ''; f.appendChild(im);
    f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
    root.appendChild(veil); root.appendChild(f);
    if (b && s.src) markHeard(s.src);   // 聽過這顆浮石：它的鑰匙才找得到
    if (b) { b.style.visibility = 'hidden'; f.classList.add('pz-shake'); buzz(30); } else f.classList.add('pz-pop');   // 點浮石：先震一下
    var size = Math.min(window.innerWidth * 0.56, window.innerHeight * 0.3, 260), k = size / r.width;
    var dx = window.innerWidth / 2 - (r.left + r.width / 2), dy = window.innerHeight * 0.36 - (r.top + r.height / 2);
    var fast = reduced(), lines = el('div', 'pz-chant');
    requestAnimationFrame(function () { requestAnimationFrame(function () { veil.classList.add('on'); f.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')'; }); });
    var total = 0;
    setTimeout(function () {
      f.classList.add('pz-awake'); buzz(12);
      tone(110, 2600, 'sine', 0.04); tone(165, 2600, 'sine', 0.025);
      (s.hint || []).forEach(function (t, li) {
        var p = el('p'); [].forEach.call(t, function (ch, ci) { var sp = el('span', '', ch); sp.style.animationDelay = (total + ci * 0.07).toFixed(2) + 's'; p.appendChild(sp); });
        setTimeout(function () { tone(660 + li * 110, 900, 'triangle', 0.02); }, total * 1000);
        total += t.length * 0.07 + 0.6;
        lines.appendChild(p);
      });
      if (s.word) {   // 唸完浮出英文藝術字（要取的字母淡淡發光）
        var wd = wordEl(s.word); wd.classList.add('pz-word-in'); wd.style.animationDelay = (fast ? 0 : total + 0.2).toFixed(2) + 's';
        lines.appendChild(wd);
        setTimeout(function () { tone(880, 1400, 'triangle', 0.03); buzz(10); }, (fast ? 0 : total + 0.2) * 1000);
        total += 1.4;
      }
      root.appendChild(lines);
      ready = setTimeout(function () { lines.classList.add('pz-chant-done'); }, (fast ? 0 : total + 0.9) * 1000);   // 唸完不會自己收回，再點一次才收（Daniel 11/26）
    }, fast ? 50 : 950);
    var ready = null, gone = false;
    function back() {
      if (gone) return; gone = true; clearTimeout(ready);
      lines.classList.add('off'); f.classList.remove('pz-awake'); veil.classList.remove('on');
      f.style.transform = 'none';
      setTimeout(function () { f.remove(); veil.remove(); lines.remove(); if (b) b.style.visibility = ''; if (med) med.busy = false; if (onEnd) onEnd(); }, fast ? 50 : 900);
    }
    veil.onclick = f.onclick = lines.onclick = function () { if (f.classList.contains('pz-awake')) back(); };
  }
  /** 點場景：有沒有點到藏起來的鑰匙（手機上直接判斷） */
  function seek(e) {
    if (!med || med.busy || med.wheel || med.M.done) return;
    var r = med.stg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    var tp = el('i', 'pz-seek'); tp.style.left = pct(x); tp.style.top = pct(y); med.stg.appendChild(tp); setTimeout(function () { tp.remove(); }, 800);
    var k = findAt(med.v, 'scene', x, y); if (!k) { if (Date.now() - (med.missT || 0) > 2000) { med.missT = Date.now(); miss('rune'); } return; }   // 胡亂點：2 秒內只算一次（Daniel 12/08）
    takeKey(med.v, k);
    send({ in: 'scene', x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 });
    found(k, x, y);
  }
  /** 找到鑰匙（水車、風車）：鑰匙在點的地方浮出來；點它才飛進上面的袋子，那一區慢慢恢復彩色、浮石變彩色 */
  function found(k, x, y) {
    var cur = med, M = cur.M;
    drawTray(k.id);
    var r = cur.stg.getBoundingClientRect();
    reveal(k.src, r.left + x * r.width, r.top + y * r.height, cur.root, function () {
      var p = cur.tray.querySelector('[data-k="' + k.id + '"]'); return p && p.getBoundingClientRect();
    }, function () {
      if (med !== cur) return;
      var p = cur.tray.querySelector('[data-k="' + k.id + '"]'); if (p) p.classList.remove('pz-pending');
      bloom(k, true); markSeen(M.keys.map(function (q) { return q.id; }));
      var st = cur.stg.querySelectorAll('.pz-stone');
      M.stones.forEach(function (s, j) { if (s.lit && st[j] && !st[j].classList.contains('pz-lit')) { st[j].classList.add('pz-lit', 'pz-lit-in'); st[j].firstChild.src = s.lit; } });
      if (M.wheel && M.keys.length >= (M.need || 4)) setTimeout(function () { if (med === cur) summon(false); }, 3200);
    });
  }
  /** 上面的袋子：找到的鑰匙（沒找到的位置空著；解開中世紀後變 8 格）。點袋子：黑底展示所有鑰匙 */
  function drawTray(pending) {
    var t = med.tray, M = med.M; t.textContent = '';
    var list = allKeys(M), n = M.done ? 8 : (M.need || 4), nx = M.done ? laterNext(M) : null;
    t.classList.toggle('pz-tray-8', n > 4);
    for (var i = 0; i < n; i++) {
      var k = list[i], c = el('div', 'pz-pouch' + (k ? '' : ' pz-empty') + (k && (k.id === pending || (Array.isArray(pending) && pending.indexOf(k.id) >= 0)) ? ' pz-pending' : ''));
      if (k) {
        c.dataset.k = k.id; var im = el('img'); im.src = k.src; im.alt = ''; im.draggable = false; c.appendChild(im);
        if (nx && k.id === 'light' && nx.how === 'aim') c.classList.add('pz-glowkey');   // 光：可以拖出去照
        if (nx && k.id === 'water' && nx.how === 'drip') { c.classList.add('pz-drip'); c.appendChild(el('i', 'pz-drip-dot')); }   // 地吟唱完，水鑰匙開始滴水
        if (M.done) toolDrag(c, k);
        if (nx && toolOf(k.id) && !(med.demoed || {})[k.id]) autoDemo(k);
        if (k.id === 'shadow') tryFlip(c, med);
      }
      t.appendChild(c);
    }
    t.onclick = function () {
      if (!med || t.classList.contains('pz-tray-drag') || med.wheel) return;
      if (Date.now() < (med.noTap || 0)) return;   // 剛拖完或剛打開（同一下的 click）：不要再開一次
      gallery();
    };
  }
  /** 光／水能拖了，玩家卻一直沒動作：畫面安靜累積 DEMO_IDLE 才自己示範一次（Daniel 11/30：太早出現）。
   *  點過光／水（已經看過示範）或自己試著拖過，就不再自動示範 */
  var DEMO_IDLE = 40000;
  function autoDemo(k) {
    var cur = med; cur.demoed = cur.demoed || {}; cur.demoed[k.id] = true;
    var quiet = 0, last = Date.now();
    (function wait() {
      setTimeout(function () {
        if (med !== cur || (cur.tried || {})[k.id] || !toolOf(k.id)) return;
        var now = Date.now();
        if (cur.busy || cur.gal || cur.scroll || cur.wheel || cur.tip || cur.demo || document.hidden) last = now;   // 吟唱、看鑰匙庫、捲軸的時間不算
        else { quiet += now - last; last = now; }
        if (quiet < DEMO_IDLE) { wait(); return; }
        var p = cur.tray.querySelector('[data-k="' + k.id + '"]');   // 袋子可能重畫過：找現在那一格
        if (p) dragDemo(p, k);
      }, 1000);
    })();
  }
  function tried(id) { if (med) { med.tried = med.tried || {}; med.tried[id] = true; } }
  /** 拿到暗、還沒翻出光：從第一次看到這個狀態起算 TRY_AFTER 毫秒沒進展，暗偶爾想翻過去卻翻不過去（不加文字、不加特效） */
  var TRY_AFTER = 180000;   // Daniel 12/03：3 分鐘
  function tryFlip(node, cur) {
    var nx = laterNext(cur.M); if (!nx || nx.id !== 'light') return;
    var k = 'ia_pz_dark_' + E.camp, t = 0, now = Date.now();
    try { t = +localStorage.getItem(k) || 0; if (!t) localStorage.setItem(k, String(now)); } catch (e) {}
    if (!t) t = cur.darkAt || (cur.darkAt = now);
    var wait = t + TRY_AFTER - now;
    if (wait <= 0) { node.classList.add('pz-trying'); return; }
    setTimeout(function () { var n2 = laterNext(cur.M); if (med === cur && node.isConnected && n2 && n2.id === 'light') node.classList.add('pz-trying'); }, wait);
  }
  /** 所有拿到的鑰匙（前四把＋後四把） */
  function allKeys(M) {
    var out = (M.keys || []).slice();
    if (M.done) (M.chain || []).forEach(function (c) { if ((M.later || []).indexOf(c.id) >= 0) out.push(c); });
    return out;
  }
  /** 後四把：下一把要找的（一把接一把） */
  function laterNext(M) { var h = M.later || []; return (M.chain || []).filter(function (c) { return h.indexOf(c.id) < 0; })[0] || null; }
  /** 鑰匙的提示文字：後四把在鏈裡，前四把是對應浮石的吟唱 */
  function hintOf(M, k) {
    if (!k) return [];
    if (k.hint) return k.hint;
    var s = (M.stones || []).filter(function (q) { return q.word && k.word && q.word.src === k.word.src; })[0];
    return (s && s.hint) || [];
  }
  function wordOf(M, id) { var k = (M.keys || []).concat(M.chain || []).filter(function (q) { return q.id === id; })[0]; return k && k.word; }
  /** 英文藝術字：要取的那個字母上面一層淡淡的光 */
  function wordEl(w) {
    var d = el('div', 'pz-word'), im = el('img'); im.src = w.src; im.alt = ''; im.draggable = false; d.appendChild(im);
    if (w.w && w.h) d.style.aspectRatio = w.w + ' / ' + w.h;
    if (w.glow) {   // 同一張圖疊一層、只留那個字母，再用 drop-shadow 發光：光跟著字形走，不是一顆橢圓（Daniel 11/30）
      var g = el('i', 'pz-glow'), gi = el('img'); gi.src = w.src; gi.alt = ''; gi.draggable = false;
      gi.style.webkitClipPath = gi.style.clipPath = 'inset(0 ' + pct(1 - w.glow[1]) + ' 0 ' + pct(w.glow[0]) + ')';
      g.appendChild(gi); d.appendChild(g);
    }
    return d;
  }

  /* ---------------- 中世紀後半：後四把鑰匙（Daniel 11/27） ----------------
   *   影子（點）→ 暗 → 在鑰匙展示裡翻轉暗 → 光 → 把光拖出去，光束停在山上 3 秒 → 地 → 水鑰匙開始滴水，拖到巨木上 3 秒 → 木
   *   都在手機上判斷，背景送 puzzle.later；光照、滴水中途離開歸零，只有畫面回饋（光束變亮、水滴變多） */
  function laterScene() {
    if (!med) return;
    var nx = laterNext(med.M), old = med.stg.querySelector('.pz-shadow');
    if (nx && nx.how === 'shadow' && nx.at) { if (!old) med.stg.appendChild(shadowEl(nx)); }
    else if (old) old.remove();
  }
  function shadowEl(c) {
    var b = el('button', 'pz-shadow'); b.type = 'button'; b.setAttribute('aria-label', '一個影子');
    /** 矮螢幕（Safari）底圖下緣被裁掉：影子不要走到看不到的地方（12/09 順流程） */
    function visY(y) {
      if (!med) return y; var sr = med.stg.getBoundingClientRect(), rr = med.root.getBoundingClientRect(); if (!sr.height) return y;
      var lo = (rr.top - sr.top) / sr.height + 0.08, hi = (rr.bottom - sr.top) / sr.height - 0.07;
      return Math.max(lo, Math.min(hi, y));
    }
    b.style.left = pct(c.at[0]); b.style.top = pct(visY(c.at[1])); b.style.width = pct(c.at[2]);
    var im = el('img'); im.src = c.src; im.alt = ''; im.draggable = false; b.appendChild(im);
    // 影子到處飄（Daniel 11/30）：在地面一帶慢慢遊走，換方向時轉身
    var x0 = c.at[0];
    function roam() {
      if (!b.isConnected || b.classList.contains('pz-shadow-go')) return;
      var nx = 0.14 + Math.random() * 0.72, ny = 0.62 + Math.random() * 0.3;
      if (Math.abs(nx - x0) < 0.12) nx = nx < 0.5 ? nx + 0.25 : nx - 0.25;   // 每次都走遠一點，看得出在動
      b.classList.toggle('pz-shadow-l', nx < x0); x0 = nx;
      b.style.left = pct(nx); b.style.top = pct(visY(ny));
      setTimeout(roam, 5200 + Math.random() * 2600);
    }
    if (!reduced()) setTimeout(roam, 2600);
    b.onclick = function (e) {
      e.stopPropagation();
      if (!med || med.busy || med.gal || b.classList.contains('pz-shadow-go')) return;
      b.classList.add('pz-shadow-go'); buzz(20); tone(196, 1400, 'sine', 0.04);
      var r = b.getBoundingClientRect();
      setTimeout(function () { b.remove(); }, 900);
      gain(c, r.left + r.width / 2, r.top + r.height / 2);
    };
    return b;
  }
  /** 拿到後四把的其中一把：記進畫面資料、背景送後端；at 有位置就在那裡浮出來（點它才收下），收下後吟唱＋藝術字 */
  function gain(c, x, y, noReveal) {
    var cur = med, M = cur.M;
    if ((M.later || []).indexOf(c.id) < 0) M.later = (M.later || []).concat([c.id]);
    outbox('later', { k: c.id }).then(function (res) {
      var nm = res && res.view && res.view.med; if (nm && nm.spell) cur.M.spell = nm.spell;   // 集齊八把：排序答案
    }, function (e) { if (!/沒有反應/.test(e.message)) toast(e.message, true); });
    drawTray(noReveal ? null : c.id);
    if (noReveal) return;
    reveal(c.src, x, y, cur.root, function () {
      var p = cur.tray.querySelector('[data-k="' + c.id + '"]'); return p && p.getBoundingClientRect();
    }, function () {
      if (med !== cur) return;
      var p = cur.tray.querySelector('[data-k="' + c.id + '"]'); if (p) p.classList.remove('pz-pending');
      chant(null, c, function () { if (med === cur) { drawTray(); laterScene(); } });
    });
  }
  /** 這把鑰匙現在能不能拖出去用：光（下一把是地）、水（下一把是木） */
  function toolOf(id) {
    var nx = med && laterNext(med.M); if (!nx) return null;
    if (id === 'light' && nx.how === 'aim') return nx;
    if (id === 'water' && nx.how === 'drip') return nx;
    return null;
  }
  function beamLen() { return Math.min(window.innerHeight * 0.26, 220); }
  /** 光束的尖端（或水滴落下的地方）是不是在目標的圓裡（底圖比例，和找鑰匙一樣以寬為單位） */
  function onTarget(c, pt) {
    var r = med.stg.getBoundingClientRect(), x = (pt.x - r.left) / r.width, y = (pt.y - r.top) / r.height;
    var dx = x - c.at[0], dy = (y - c.at[1]) * (med.M.h / med.M.w);
    return Math.sqrt(dx * dx + dy * dy) <= c.at[2] * (c.how === 'drip' ? 1.6 : 1);   // 水滴的目標區大一點（Daniel 12/03）
  }
  /** 手（光鑰匙本身）在目標附近：目標區放大 2.2 倍 */
  function nearTarget(c, pt) {
    var r = med.stg.getBoundingClientRect(), x = (pt.x - r.left) / r.width, y = (pt.y - r.top) / r.height;
    var dx = x - c.at[0], dy = (y - c.at[1]) * (med.M.h / med.M.w);
    return Math.sqrt(dx * dx + dy * dy) <= c.at[2] * 2.2;
  }
  /** 光的盡頭閃一下＋一句話（同一次拖曳只說一次） */
  function tipHint(g) {
    if (!g || g.classList.contains('pz-tip-hint')) return;
    g.classList.add('pz-tip-hint'); buzz(8);
    var cap = el('p', 'pz-tip-cap', '照亮它的，是光的盡頭。');   // 放在畫面上方中間（山在畫面邊邊時，跟著光會被切掉）
    med.root.appendChild(cap); g._cap = cap;
  }
  /** 從袋子拖出光或水：光往上射出一束光，水往下滴；對準目標持續 hold 毫秒就拿到下一把。沒拖動＝點一下（打開鑰匙展示） */
  function toolDrag(c, k) {
    var g = null, sx = 0, sy = 0, moved = false, tool = null, raf = 0, t0 = 0, acc = 0, aim = null, hand = null, nearT = 0;
    c.onpointerdown = function (e) {
      tool = toolOf(k.id); if (!tool || !med || med.busy || med.gal || med.scroll) return;
      e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) {}
      sx = e.clientX; sy = e.clientY; moved = false; t0 = 0; acc = 0; aim = null; nearT = 0;
      var light = k.id === 'light';
      g = el('div', 'pz-tool ' + (light ? 'pz-tool-light' : 'pz-tool-water'));
      if (light) { var bm = el('i', 'pz-beam'); bm.style.height = beamLen() + 'px'; g.appendChild(bm); }
      else { var dr = el('i', 'pz-drops'); for (var i = 0; i < 8; i++) { var d = el('b'); d.style.left = (25 + Math.random() * 50).toFixed(0) + '%'; d.style.animationDelay = (i * 0.14).toFixed(2) + 's'; dr.appendChild(d); } g.appendChild(dr); }
      var im = el('img'); im.src = k.src; im.alt = ''; im.draggable = false; g.appendChild(im);
      g.style.display = 'none'; med.root.appendChild(g); pos(e);
    };
    function pos(e) { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; hand = { x: e.clientX, y: e.clientY }; aim = { x: e.clientX, y: e.clientY + (k.id === 'light' ? -beamLen() : 56) }; }
    c.onpointermove = function (e) {
      if (!g) return;
      if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) { moved = true; tried(k.id); g.style.display = ''; c.classList.add('pz-lift'); med.noTap = Date.now() + 1e9; buzz(10); loop(); }
      pos(e);
    };
    function loop() {
      raf = requestAnimationFrame(function (t) {
        if (!g || !med) return;
        var p = 0;
        var dt = t0 ? Math.min(100, t - t0) : 0; t0 = t;   // 在目標區裡累積時間（手可以動，Daniel 12/03）
        acc = aim && onTarget(tool, aim) ? acc + dt : tool.how === 'drip' ? Math.max(0, acc - dt * 0.5) : 0;   // 光：離開就歸零；水：慢慢退
        p = Math.min(1, acc / (med.M.hold || 3000));
        // 光：很多人把光鑰匙本身拿去碰山（Daniel 12/08 試玩反應）→ 鑰匙在目標附近、光的盡頭卻沒照到，停一下就提示「是光的盡頭」
        if (tool.how === 'aim' && acc <= 0 && hand && nearTarget(tool, hand)) { nearT += dt; if (nearT > 900) tipHint(g); } else nearT = 0;
        if (g._cap) g._cap.classList.toggle('pz-out', p > 0);   // 照到了：提示收起來
        g.style.setProperty('--p', p.toFixed(3)); g.classList.toggle('pz-hit', p > 0);
        [].forEach.call(g.querySelectorAll('.pz-drops b'), function (d, i) { d.style.opacity = i < 2 + p * 6 ? 1 : 0; });
        if (p >= 1) { var a = aim; stop(false); buzz([30, 40, 30]); gain(tool, a.x, a.y); return; }
        loop();
      });
    }
    function stop(back) {
      cancelAnimationFrame(raf); var gg = g; g = null; c.classList.remove('pz-lift'); if (gg && gg._cap) { var cp = gg._cap; cp.classList.add('pz-out'); setTimeout(function () { cp.remove(); }, 400); } if (med && moved) med.noTap = Date.now() + 500; if (!gg) return;
      if (!back) { gg.remove(); return; }
      var r = c.getBoundingClientRect(); gg.classList.add('back'); gg.style.left = (r.left + r.width / 2) + 'px'; gg.style.top = (r.top + r.height / 2) + 'px';
      setTimeout(function () { gg.remove(); }, 400);
    }
    c.onpointerup = c.onpointercancel = function () {
      if (!g) return;
      if (!moved) { stop(false); med.noTap = Date.now() + 500; dragDemo(c, k, true); return; }   // 點一下光／水：示範要拖出來（不是打開鑰匙庫，Daniel 11/30）
      stop(true);
    };
  }
  /** 示範「按住拖出來」：鑰匙的影子從袋子滑出來、手指跟著往下，加一句話（點一下光／水，或第一次能用的時候自己播） */
  function dragDemo(c, k, tapped) {
    if (!med || med.demo || !c.isConnected) return;
    var cur = med, r = c.getBoundingClientRect();
    var d = el('div', 'pz-demo'); d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height / 2) + 'px';
    var gh = el('img', 'pz-demo-key'); gh.src = k.src; gh.alt = ''; gh.draggable = false; d.appendChild(gh);
    d.appendChild(el('i', 'pz-demo-path'));
    d.appendChild(el('i', 'pz-demo-hand', '☝'));
    d.appendChild(el('p', 'pz-demo-cap', k.id === 'light' ? '按住光不放，把它拖出袋子' : '按住水不放，把它拖出袋子'));
    cur.root.appendChild(d); cur.demo = d;
    if (tapped) { tried(k.id); buzz(8); tone(523, 500, 'triangle', 0.02); }
    setTimeout(function () { d.remove(); if (cur.demo === d) cur.demo = null; }, 3400);
  }
  /** 鑰匙展示：黑底，收集到的鑰匙漂浮著；點一把飛到中央、亮出藝術字；暗要左右滑才會翻面（背面是光；Daniel 12/08） */
  function gallery(mode) {
    if (!med || med.gal || med.busy || med.wheel || med.scroll) return;
    var cur = med, M = cur.M, all = allKeys(M); if (!all.length) return;
    cur.lastGal = Date.now(); tipOff(cur);
    var g = el('div', 'pz-gal'), word = el('div', 'pz-gal-word'), sel = null;
    var lightC = (M.chain || []).filter(function (c) { return c.id === 'light'; })[0];
    var x = el('button', 'pz-gal-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '收起'); x.onclick = function (e) { e.stopPropagation(); shut(); };
    g.appendChild(x);
    var items = all.map(function (k, i) {
      var b = el('button', 'pz-gal-key'); b.type = 'button'; b.setAttribute('aria-label', '一把鑰匙'); b.dataset.k = k.id;
      var a = -Math.PI / 2 + i * 2 * Math.PI / all.length, home = { l: 50 + 34 * Math.cos(a), t: 45 + 26 * Math.sin(a) };
      b.style.left = home.l.toFixed(2) + '%'; b.style.top = home.t.toFixed(2) + '%'; b.style.animationDelay = (-i * 0.7).toFixed(1) + 's';
      var inn = el('span', 'pz-gal-in'), fr = el('img', 'pz-face'); fr.src = k.src; fr.alt = ''; fr.draggable = false; inn.appendChild(fr);
      if (k.id === 'shadow' && lightC) { var bk = el('img', 'pz-face pz-back'); bk.src = lightC.src; bk.alt = ''; bk.draggable = false; inn.appendChild(bk); }
      b.appendChild(inn);
      if (k.id === 'shadow' && lightC) tryFlip(b, cur);   // 拿到暗 5 分鐘還沒翻：暗好像想翻、翻不過去（Daniel 12/01：不要太明顯）
      var it = { k: k, b: b, home: home, flip: false };
      b.onclick = function (e) { e.stopPropagation(); if (it.swiped) { it.swiped = false; return; } pick(it); };
      if (k.id === 'shadow' && lightC) {   // 暗：在中央左右滑才會翻面（Daniel 12/08 試玩反應：單純點一下就翻太容易）
        b.style.touchAction = 'pan-y';
        var sx = null, sy = 0;
        b.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
        b.addEventListener('pointerup', function (e) {
          if (sx == null) return; var dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
          if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
          it.swiped = true; e.stopPropagation();
          if (sel !== it) pick(it);
          flip(it, dx < 0 ? -1 : 1);
        });
        b.addEventListener('pointercancel', function () { sx = null; });
      }
      g.appendChild(b);
      return it;
    });
    g.appendChild(word);
    // 轉輪的話（Daniel 11/28）：解開後收在鑰匙庫，可以切換查看；集齊八把，「還有鑰匙」那句變暗；進了工業，「出口才是入口」那句也變暗
    var said = null;
    if (M.done && M.next && M.next.length) {
      said = el('div', 'pz-gal-said');
      M.next.forEach(function (t, i) { var q = el('p', '', t); if (i === 0 || (i === 1 && all.length >= 8) || (i === 2 && stage() >= 6)) q.classList.add('pz-dim'); said.appendChild(q); });   // 第 1 句（門只開了一半）解開時就發生了
      var sb = el('button', 'pz-gal-saybtn', '轉輪的話'); sb.type = 'button';
      sb.onclick = function (e) { e.stopPropagation(); if (sel) unpick(); var on2 = !g.classList.contains('pz-gal-saying'); g.classList.toggle('pz-gal-saying', on2); sb.classList.toggle('on', on2); if (on2) tone(392, 900, 'triangle', 0.025); };
      g.appendChild(said); g.appendChild(sb);
      if (mode === 'said') { g.classList.add('pz-gal-saying'); sb.classList.add('on'); }
    }
    g.onclick = function () { if (g.classList.contains('pz-gal-saying')) { g.classList.remove('pz-gal-saying'); var b2 = g.querySelector('.pz-gal-saybtn'); if (b2) b2.classList.remove('on'); return; } if (sel) unpick(); else shut(); };
    cur.root.appendChild(g); cur.gal = g;
    requestAnimationFrame(function () { requestAnimationFrame(function () { g.classList.add('on'); }); });
    tone(330, 900, 'sine', 0.03);
    function showWord(w, k) {
      word.textContent = ''; if (w) { var we = wordEl(w); we.classList.add('pz-word-in'); word.appendChild(we); }
      var hs = hintOf(cur.M, k);
      if (hs.length) { var hp = el('div', 'pz-gal-hint pz-word-in'); hs.forEach(function (t) { hp.appendChild(el('p', '', t)); }); word.appendChild(hp); }   // 提示文字也在（不然聽過就忘了，Daniel 11/28）
    }
    function pick(it) {
      if (sel === it) { flip(it, 0); return; }   // 再點一下：只有暗會晃一下（要左右滑才翻得過去）
      if (sel) unpick();
      g.classList.remove('pz-gal-saying'); var b3 = g.querySelector('.pz-gal-saybtn'); if (b3) b3.classList.remove('on');
      sel = it; it.b.classList.add('on'); it.b.style.left = '50%'; it.b.style.top = '38%';
      buzz(10); tone(660, 700, 'triangle', 0.03);
      showWord(it.flip ? lightC.word : it.k.word, it.flip ? lightC : it.k);
    }
    function unpick() { var it = sel; sel = null; it.b.classList.remove('on'); it.b.style.left = it.home.l.toFixed(2) + '%'; it.b.style.top = it.home.t.toFixed(2) + '%'; word.textContent = ''; }
    function flip(it, dir) {
      if (it.k.id !== 'shadow' || !lightC || !dir) { it.b.classList.remove('pz-nudge'); void it.b.offsetWidth; it.b.classList.add('pz-nudge'); return; }
      it.b.classList.toggle('pz-flip-l', dir < 0);   // 往左滑就往左翻
      it.flip = !it.flip; it.b.classList.toggle('pz-flipped', it.flip); it.b.classList.remove('pz-trying'); buzz(15); tone(it.flip ? 784 : 392, 900, 'triangle', 0.03);
      var nx = laterNext(cur.M);
      if (it.flip && nx && nx.id === 'light') {   // 第一次翻過來：拿到光
        word.textContent = '';
        setTimeout(function () { if (med !== cur) return; shut(true); gain(lightC, 0, 0, true); chant(null, lightC, function () { if (med === cur) drawTray(); }); }, 1100);
        return;
      }
      showWord(it.flip ? lightC.word : it.k.word, it.flip ? lightC : it.k);
    }
    function shut(fast) { if (cur.gal !== g) return; cur.gal = null; g.classList.remove('on'); setTimeout(function () { g.remove(); }, fast ? 0 : 500); }
  }

  /* 捲軸（Daniel 11/26）：第一次進中世紀時自己打開——封蠟捲軸落下、攤開成羊皮紙 → 英文傳說用魔法依序浮現
   * → 浮出「要翻譯嗎」→（翻譯就換中文再浮現一次）→ 八種符印依序浮現。之後左上角的捲軸可以再打開、切換內容、收起來。
   * 看過開場記在 localStorage ia_pz_scroll_<營隊>（存不了就每次進城堡都播一次）。 */
  function scrollSeen() { try { return localStorage.getItem('ia_pz_scroll_' + E.camp) === '1'; } catch (e) { return false; } }
  function markScroll() { try { localStorage.setItem('ia_pz_scroll_' + E.camp, '1'); } catch (e) {} }
  function scrollBtn(S) {
    var b = el('button', 'pz-scroll-ic'); b.type = 'button'; b.setAttribute('aria-label', '打開捲軸');
    var im = el('img'); im.src = S.roll; im.alt = ''; im.draggable = false; b.appendChild(im);
    b.onclick = function (e) { e.stopPropagation(); scrollOpen(false); };
    med.root.appendChild(b); med.scrollIc = b;
  }
  function scrollOpen(first) {
    if (!med || med.scroll || !med.M.scroll) return;
    var S = med.M.scroll, cur = med, fast = reduced();
    [S.parch].concat(S.pages.map(function (p) { return p.src; }), S.sigils).forEach(function (f) { var i = new Image(); i.src = f; });   // 先載（攤開的動畫期間就載好了）
    var lay = el('div', 'pz-scroll'), veil = el('div', 'pz-veil pz-veil-deep');
    var parch = el('div', 'pz-parch'), inner = el('div', 'pz-parch-in'), bar = el('div', 'pz-scroll-bar');
    parch.style.backgroundImage = 'url("' + S.parch + '")';
    parch.appendChild(inner); lay.appendChild(veil); lay.appendChild(parch); lay.appendChild(bar);
    cur.root.appendChild(lay);
    var sc = cur.scroll = { lay: lay, parch: parch, inner: inner, bar: bar, page: cur.scrollPage || 'en', skip: null, timers: [] };
    lay.onclick = function (e) { e.stopPropagation(); if (sc.skip) sc.skip(); };   // 動畫中點一下：直接跳到這一段的結尾
    function later(fn, ms) { sc.timers.push(setTimeout(function () { if (med === cur && cur.scroll === sc) fn(); }, ms)); }
    requestAnimationFrame(function () { veil.classList.add('on'); });
    // 切換分頁的按鈕（開場跑完才出現）
    var tabs = S.pages.map(function (p) { return { id: p.id, label: p.label }; }).concat([{ id: 'sigils', label: '八符印' }]);
    tabs.forEach(function (t) {
      var b = el('button', 'pz-tab', t.label); b.type = 'button'; b.dataset.p = t.id;
      b.onclick = function (e) { e.stopPropagation(); show(t.id, true); };   // 每次切過去都重新浮現一次（點一下跳到結尾）
      bar.appendChild(b);
    });
    if (cur.M.spell) {   // 集齊八把：字母可以收起來看原本的內容，再點「✦」叫回來（Daniel 11/30）
      var sp = el('button', 'pz-tab pz-spell-btn', '✦'); sp.type = 'button'; sp.setAttribute('aria-label', '字母');
      sp.onclick = function (e) { e.stopPropagation(); if (sc.spellToggle) sc.spellToggle(); };
      bar.appendChild(sp);
    }
    var fold = el('button', 'pz-tab pz-fold-btn', '收起'); fold.type = 'button';
    fold.onclick = function (e) { e.stopPropagation(); scrollClose(); };
    bar.appendChild(fold);
    function show(id, anim, done) {
      if (sc.spellHide) sc.spellHide();   // 換分頁：字母先收起來
      sc.page = cur.scrollPage = id;
      [].forEach.call(bar.querySelectorAll('.pz-tab[data-p]'), function (b) { b.classList.toggle('on', b.dataset.p === id); });
      inner.textContent = ''; parch.classList.toggle('pz-parch-sigils', id === 'sigils');
      if (id === 'sigils') sigilGrid(S, inner, anim && !fast, done, later);
      else {
        var pg = S.pages.filter(function (p) { return p.id === id; })[0] || S.pages[0];
        var im = el('img', 'pz-legend'); im.src = pg.src; im.alt = ''; im.draggable = false; inner.appendChild(im);
        if (anim && !fast) inkIn(sc, im, (id === 'en' ? 15000 : 11000) * (first ? 1 : 0.5), done); else if (done) done();   // 開場慢慢來；之後再看快一半
      }
    }
    if (!first) {
      lay.classList.add('pz-scroll-quick', 'pz-scroll-ready');
      show(sc.page, !cur.M.spell);   // 從左上角打開：魔法文字再浮現一次（Daniel 11/26：動畫不要只有第一次）
      if (cur.M.spell) later(function () { spell(sc, cur, later); }, 500);   // 集齊八把：字母飄出來排好（不提示，有打開的人才看得到）
      return;
    }
    // 開場：捲軸落下 → 封蠟發光 → 攤開
    var roll = el('img', 'pz-roll'); roll.src = S.roll; roll.alt = ''; lay.appendChild(roll);
    if (!fast) { tone(98, 1800, 'sine', 0.04); buzz(15); }
    later(function () { roll.classList.add('pz-roll-glow'); if (!fast) { tone(523, 700, 'triangle', 0.035); setTimeout(function () { tone(784, 1000, 'triangle', 0.03); }, 180); } }, fast ? 0 : 1500);
    later(function () {
      roll.classList.add('pz-roll-gone'); lay.classList.add('pz-scroll-open'); buzz(20);
      later(function () { roll.remove(); }, 900);
      later(function () {
        show('en', true, function () {
          ask(sc, cur, function (yes) {
            if (yes) later(function () { show('zh', true, sigils); }, 200); else sigils();
          });
        });
      }, fast ? 0 : 1300);
    }, fast ? 50 : 2600);
    function sigils() {
      later(function () {
        show('sigils', true, function () {
          markScroll(); lay.classList.add('pz-scroll-ready');
          var tip = el('p', 'pz-scroll-tip', '捲軸收起後，左上角可以再打開'); lay.appendChild(tip);
          later(function () { tip.classList.add('off'); }, 5000);
        });
      }, fast ? 0 : 1600);
    }
  }
  /** 八個藝術字的字母：從羊皮紙上一個一個亮起來，再飄到上方排成暗號 */
  function spell(sc, cur, later) {
    var M = cur.M, ids = M.spell || [], ws = ids.map(function (id) { return wordOf(M, id); });
    if (!ids.length || ws.some(function (w) { return !w || !w.glow || !w.w; })) return;
    var row = el('div', 'pz-spell'); sc.lay.appendChild(row); sc.lay.classList.add('pz-spelling');   // 羊皮紙暗下來，字母在中間排好
    var vw = window.innerWidth, H = Math.min(78, window.innerHeight * 0.09), gap = 2, items = [];
    function widths() { return ws.map(function (w) { return (w.glow[1] - w.glow[0]) * w.w * H / w.h; }); }
    var lw = widths(), tot = lw.reduce(function (a, b) { return a + b; }, 0) + gap * (ids.length - 1);
    if (tot > vw - 24) { H = H * (vw - 24) / tot; lw = widths(); tot = vw - 24; }
    var pr = sc.parch.getBoundingClientRect(), y = pr.top + pr.height * 0.42 - H / 2, x = (vw - tot) / 2, xs = [];
    lw.forEach(function (w) { xs.push(x); x += w + gap; });
    var band = el('i', 'pz-band'); band.style.top = (y - 14).toFixed(1) + 'px'; band.style.height = (H + 28).toFixed(1) + 'px'; row.appendChild(band);
    later(function () { band.classList.add('in'); }, 50);
    var ord = ids.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; }), n = ids.length;
    ws.forEach(function (w, i) {
      var L = el('div', 'pz-letter'), s = H / w.h, im = el('img');
      L.style.width = lw[i].toFixed(1) + 'px'; L.style.height = H.toFixed(1) + 'px';
      im.src = w.src; im.alt = ''; im.draggable = false; im.style.width = (w.w * s).toFixed(1) + 'px'; im.style.height = H.toFixed(1) + 'px'; im.style.left = (-w.glow[0] * w.w * s).toFixed(1) + 'px';
      L.appendChild(im);
      L.style.left = (pr.left + pr.width * (0.15 + Math.random() * 0.6)).toFixed(1) + 'px'; L.style.top = (pr.top + pr.height * (0.2 + Math.random() * 0.55)).toFixed(1) + 'px';
      row.appendChild(L);
      var k = ord.indexOf(i), it = { L: L, x: xs[i], shown: false, placed: false };
      it.show = function () { if (it.shown) return; it.shown = true; L.classList.add('in'); };
      it.place = function () { if (it.placed) return; it.show(); it.placed = true; L.classList.add('go'); L.style.left = it.x.toFixed(1) + 'px'; L.style.top = y.toFixed(1) + 'px'; };
      items.push(it);
      later(function () { if (!it.shown) { it.show(); tone(523 + k * 60, 700, 'triangle', 0.025); buzz(6); } }, 150 + k * 300);
      later(function () { it.place(); }, 150 + n * 300 + 900 + i * 140);
    });
    // 點一下：還在飄就直接排好；排好了再點一下，字母收起來、羊皮紙亮回來（看得到原本的內容）；按「✦」再叫回來
    var endT = 150 + n * 300 + 900 + n * 140 + 1300, btn = sc.bar.querySelector('.pz-spell-btn');
    function mark(v) { if (btn) btn.classList.toggle('on', v); }
    function off() { sc.skip = null; row.classList.add('off'); sc.lay.classList.remove('pz-spelling'); mark(false); }
    function back() { items.forEach(function (it) { it.place(); }); row.classList.remove('off'); sc.lay.classList.add('pz-spelling'); sc.skip = off; mark(true); tone(523, 700, 'triangle', 0.025); }
    sc.spellHide = function () { if (!row.classList.contains('off')) off(); };
    sc.spellToggle = function () { if (row.classList.contains('off')) back(); else off(); };
    mark(true);
    sc.skip = function () { items.forEach(function (it) { it.place(); }); sc.skip = off; };
    later(function () { if (row.classList.contains('off')) return; if (sc.skip && sc.skip !== off) sc.skip = off; tone(392, 1600, 'triangle', 0.03); setTimeout(function () { tone(587, 1800, 'triangle', 0.025); }, 220); }, endT);
  }
  /** 文字由上而下慢慢浮現 */
  function inkIn(sc, im, ms, done) {
    var t0 = performance.now(), end = false, cur = med;
    function set(p) {
      var a = (p * 112 - 12).toFixed(2), b = (p * 112).toFixed(2), m = 'linear-gradient(to bottom, #000 ' + a + '%, rgba(0,0,0,.35) ' + ((+a + +b) / 2).toFixed(2) + '%, transparent ' + b + '%)';
      im.style.webkitMaskImage = m; im.style.maskImage = m;
    }
    function finish() {
      if (end) return; end = true; sc.skip = null;
      im.style.webkitMaskImage = im.style.maskImage = 'none';
      if (done) done();
    }
    sc.skip = finish;
    set(0);
    (function step(t) {
      if (end || med !== cur || cur.scroll !== sc) return;
      var x = Math.min(1, (t - t0) / ms); set(x);
      if (x < 1) requestAnimationFrame(step); else finish();
    })(t0);
  }
  /** 英文浮現完：浮出「要翻譯嗎」 */
  function ask(sc, cur, cb) {
    var a = el('div', 'pz-ask'), p = el('p', '', '這些古老的文字……要讓它化成你看得懂的語言嗎？');
    var yes = el('button', 'pz-ask-yes', '翻譯'), no = el('button', 'pz-ask-no', '不用了');
    yes.type = no.type = 'button';
    a.appendChild(p); a.appendChild(yes); a.appendChild(no);
    function pick(v) { return function (e) { e.stopPropagation(); a.classList.add('off'); setTimeout(function () { a.remove(); }, 500); if (v) tone(659, 800, 'triangle', 0.035); cb(v); }; }
    yes.onclick = pick(true); no.onclick = pick(false);
    sc.lay.appendChild(a);
  }
  /** 八種符印：一張一張浮現；點一張放大看 */
  function sigilGrid(S, inner, anim, done, later) {
    var g = el('div', 'pz-sigils');
    S.sigils.forEach(function (src, i) {
      var b = el('button', 'pz-sigil-card' + (anim ? ' pz-sigil-wait' : '')); b.type = 'button'; b.setAttribute('aria-label', '符印 ' + (i + 1));
      var im = el('img'); im.src = src; im.alt = ''; im.draggable = false; b.appendChild(im);
      b.onclick = function (e) { e.stopPropagation(); if (b.classList.contains('pz-sigil-wait')) return; bigSigil(src); };
      g.appendChild(b);
      if (anim) later(function () { if (!b.classList.contains('pz-sigil-wait')) return; b.classList.remove('pz-sigil-wait'); b.classList.add('pz-sigil-in'); tone(440 + i * 55, 600, 'triangle', 0.025); buzz(8); }, 400 + i * 650);
    });
    inner.appendChild(g);
    if (anim) {
      var sc = med.scroll, fin = false, end = function () { if (fin) return; fin = true; sc.skip = null; [].forEach.call(g.querySelectorAll('.pz-sigil-wait'), function (b) { b.classList.remove('pz-sigil-wait'); }); if (done) done(); };
      sc.skip = end; later(end, 400 + S.sigils.length * 650 + 600);
    }
    else if (done) done();
  }
  function bigSigil(src) {
    var sc = med && med.scroll; if (!sc) return;
    var o = el('div', 'pz-sigil-big'), im = el('img'); im.src = src; im.alt = ''; o.appendChild(im);
    o.onclick = function (e) { e.stopPropagation(); o.classList.add('off'); setTimeout(function () { o.remove(); }, 300); };
    sc.lay.appendChild(o);
  }
  /** 收起來：羊皮紙捲回去、縮到左上角的捲軸 */
  function scrollClose() {
    var sc = med && med.scroll; if (!sc) return;
    var cur = med; cur.scroll = null;
    sc.timers.forEach(clearTimeout);
    var ic = cur.scrollIc && cur.scrollIc.getBoundingClientRect(), r = sc.parch.getBoundingClientRect();
    if (ic) sc.parch.style.transformOrigin = ((ic.left + ic.width / 2 - r.left) / r.width * 100) + '% ' + ((ic.top + ic.height / 2 - r.top) / r.height * 100) + '%';
    sc.lay.classList.add('pz-scroll-shut'); sc.lay.querySelector('.pz-veil').classList.remove('on');
    if (cur.scrollIc) cur.scrollIc.classList.add('pz-scroll-ic-in');
    setTimeout(function () { sc.lay.remove(); if (cur.scrollIc) cur.scrollIc.classList.remove('pz-scroll-ic-in'); }, reduced() ? 0 : 700);
  }

  /* 機關輪 */
  function summon(quiet) {
    if (!med || med.wheel) return;
    var M = med.M, W = M.wheel, root = med.root, fast = quiet || reduced();
    med.root.classList.add('pz-summoning');
    var veil = el('div', 'pz-veil on pz-veil-deep'); root.appendChild(veil);
    var size = Math.min(window.innerWidth * 0.88, window.innerHeight * 0.56, 480);
    var wrap = el('div', 'pz-wheel' + (fast ? '' : ' pz-wheel-in')); wrap.style.width = wrap.style.height = size + 'px';
    var outer = el('div', 'pz-ring-o'), inner = el('div', 'pz-ring-i');
    var oi = el('img'); oi.src = W.outer; oi.alt = ''; oi.draggable = false; outer.appendChild(oi);
    var ii = el('img'); ii.src = W.inner; ii.alt = ''; ii.draggable = false; inner.appendChild(ii);
    for (var g = 0; g < 8; g++) {   // 寶石的光：內環、外環各四顆（上右下左），轉的時候依序亮起
      var gm = el('b', 'pz-gem'), a = (g % 4) * Math.PI / 2, rr = g < 4 ? 0.315 : 0.462;
      gm.style.left = pct(0.5 + rr * Math.sin(a)); gm.style.top = pct(0.5 - rr * Math.cos(a)); gm.style.animationDelay = (0.4 * g) + 's';
      (g < 4 ? inner : outer).appendChild(gm);
    }
    var keyOf = {}; M.keys.forEach(function (k) { keyOf[k.id] = k; });
    var ks = size * (W.key || 0.2), slots = W.slots.map(function (s, i) {
      var sl = el('div', 'pz-slot' + (s.shape ? ' pz-slot-shape' : '')), a = s.at[0] * Math.PI / 180;
      sl.style.left = pct(0.5 + Math.sin(a) * s.at[1] / 2); sl.style.top = pct(0.5 - Math.cos(a) * s.at[1] / 2);
      sl.style.width = sl.style.height = ks + 'px'; sl.style.transform = 'translate(-50%,-50%) rotate(' + (s.rot || 0) + 'deg)';
      var k = keyOf[s.fit], im = el('img'); if (k) im.src = k.src; im.alt = ''; im.draggable = false; sl.appendChild(im);   // 放對了才看得到；shape：凹槽用鑰匙的剪影畫
      sl.dataset.i = i; (s.ring === 'inner' ? inner : outer).appendChild(sl);
      return { el: sl, s: s, key: null };
    });
    wrap.appendChild(outer); wrap.appendChild(inner);
    root.appendChild(wrap);
    med.wheel = { wrap: wrap, outer: outer, inner: inner, slots: slots, veil: veil, size: size, sel: null };
    if (!fast) { tone(80, 2400, 'sawtooth', 0.025, 160); buzz([20, 60, 20]); }
    // 鑰匙浮起來繞一圈、聚出能量，機關輪才出現
    if (!fast) {
      var c = { x: window.innerWidth / 2, y: wrap.getBoundingClientRect().top + size / 2 };
      M.keys.forEach(function (k, i) {
        var p = med.tray.querySelector('[data-k="' + k.id + '"]'); if (!p) return;
        var r = p.getBoundingClientRect(), f = el('img', 'pz-keyfly pz-orbit'); f.src = k.src; f.alt = '';
        f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top + r.height / 2) + 'px';
        root.appendChild(f);
        var a = i * Math.PI / 2 - Math.PI / 2;
        setTimeout(function () { f.classList.add('go'); f.style.left = (c.x + Math.cos(a) * size * 0.32) + 'px'; f.style.top = (c.y + Math.sin(a) * size * 0.32) + 'px'; }, 100 + i * 220);
        setTimeout(function () { f.classList.add('pz-merge'); f.style.left = c.x + 'px'; f.style.top = c.y + 'px'; }, 1900);
        setTimeout(function () { f.remove(); }, 2700);
      });
      var burst = el('i', 'pz-burst'); burst.style.top = c.y + 'px'; root.appendChild(burst); setTimeout(function () { burst.remove(); }, 3600);
    }
    setTimeout(function () {
      if (!med || !med.wheel) return;
      wrap.classList.add('pz-wheel-on');
      if (M.done) { solved(true); return; }
      med.tray.classList.add('pz-tray-drag');
      [].forEach.call(med.tray.querySelectorAll('.pz-pouch[data-k]'), function (p) { dragKey(p, keyOf[p.dataset.k]); });
      slots.forEach(function (sl) { sl.el.onclick = function () { if (med.wheel.sel) { var s = med.wheel.sel; selKey(null); drop(s, sl); } }; });
    }, fast ? 100 : 2600);
  }
  function selKey(p) { if (!med || !med.wheel) return; if (med.wheel.sel) med.wheel.sel.p.classList.remove('pz-sel'); med.wheel.sel = p; if (p) p.p.classList.add('pz-sel'); }
  /** 拖鑰匙（也可以點鑰匙再點槽） */
  function dragKey(p, k) {
    var me = { p: p, k: k }, ghost = null, sx = 0, sy = 0, moved = false;
    p.onpointerdown = function (e) {
      if (p.classList.contains('pz-used')) return;
      e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch (x) {}
      sx = e.clientX; sy = e.clientY; moved = false;
      ghost = el('img', 'pz-ghost'); ghost.src = k.src; ghost.alt = '';
      var s = med.wheel.size * 0.2; ghost.style.width = ghost.style.height = s + 'px';
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; ghost.style.display = 'none';
      med.root.appendChild(ghost);
    };
    p.onpointermove = function (e) {
      if (!ghost) return;
      if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) { moved = true; ghost.style.display = ''; p.classList.add('pz-lift'); selKey(null); }
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    };
    p.onpointerup = p.onpointercancel = function (e) {
      if (!ghost) return;
      var g = ghost; ghost = null; p.classList.remove('pz-lift');
      if (!moved) { g.remove(); selKey(med.wheel.sel === me ? null : me); return; }
      var best = null, bd = med.wheel.size * 0.13;
      med.wheel.slots.forEach(function (sl) { var r = sl.el.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (d < bd) { bd = d; best = sl; } });
      if (best && drop(me, best)) { g.remove(); return; }
      var r = p.getBoundingClientRect(); g.classList.add('back'); g.style.left = (r.left + r.width / 2) + 'px'; g.style.top = (r.top + r.height / 2) + 'px';   // 放錯：靜靜飄回去
      setTimeout(function () { g.remove(); }, 400);
    };
  }
  /** 放進槽：對就嵌進去（震動、亮起、喀一聲）；錯什麼都不發生 */
  function drop(me, sl) {
    if (sl.key || me.p.classList.contains('pz-used') || sl.s.fit !== me.k.id) return false;
    sl.key = me.k.id; sl.el.classList.add('pz-slot-on'); me.p.classList.add('pz-used');
    buzz(40); tone(1800, 90, 'square', 0.03, 600); tone(140, 260, 'sine', 0.06);
    var W = med.wheel;
    if (W.slots.every(function (x) { return x.key; })) {
      var place = {}; W.slots.forEach(function (x, i) { place[x.key] = i; });
      after(function () { return call('wheel', { place: place }); }).then(function (res) {   // 排在找鑰匙後面（後端要先記到四把）
        if (!res.ok) { W.slots.forEach(function (x) { x.key = null; x.el.classList.remove('pz-slot-on'); }); [].forEach.call(med.tray.querySelectorAll('.pz-used'), function (q) { q.classList.remove('pz-used'); }); return; }
        med.M = res.view.med; setStage(5);
        solved(false);
      }, function (e) { toast(e.message, true); });
    }
    return true;
  }
  /** 四把都對：內外環反向轉、寶石依序亮起，停下後顯示下一關提示 */
  function solved(still) {
    var W = med.wheel, sp = med.M.wheel.spin || { outer: 720, inner: -720, ms: 5000 }, fast = still || reduced();
    W.slots.forEach(function (x) { x.el.classList.add('pz-slot-on'); });
    med.tray.classList.add('pz-tray-gone');
    var hp = box.querySelector('.pz-hop'); if (hp) hp.remove();   // 解開中世紀後不能再回田園
    W.wrap.classList.add('pz-wheel-run');
    var ms = fast ? 0 : sp.ms;
    W.outer.style.transition = W.inner.style.transition = fast ? 'none' : 'transform ' + ms + 'ms cubic-bezier(.45,.05,.25,1)';
    requestAnimationFrame(function () { requestAnimationFrame(function () { W.outer.style.transform = 'rotate(' + sp.outer + 'deg)'; W.inner.style.transform = 'rotate(' + sp.inner + 'deg)'; }); });
    if (!fast) { tone(55, ms, 'sawtooth', 0.03, 90); med.root.classList.add('pz-quake'); for (var i = 0; i < 6; i++) setTimeout(function () { tone(220, 220, 'triangle', 0.02); }, ms * i / 6); }
    setTimeout(function () {
      if (!med) return;
      med.root.classList.remove('pz-quake'); med.root.classList.add('pz-med-done');
      W.wrap.classList.add('pz-wheel-end');
      if (!fast) { buzz([30, 40, 60]); tone(392, 1600, 'triangle', 0.04); setTimeout(function () { tone(587, 1800, 'triangle', 0.035); }, 250); }
      split(fast);
    }, ms + (fast ? 0 : 300));
  }
  /** 轉盤分裂成兩半、吐出提示；點一下：兩半沉下去，鑰匙回到袋子，浮石脫離飛走，畫面多出一個影子 */
  function split(fast) {
    var cur = med, W = cur.wheel, M = cur.M;
    cur.busy = true;
    var keyBy = {}; (M.keys || []).forEach(function (k) { keyBy[k.id] = k; });
    var flies = W.slots.map(function (x) {
      var r = x.el.getBoundingClientRect(), k = keyBy[x.s.fit]; if (!k) return null;
      var im = el('img', 'pz-keyfly pz-hover'); im.src = k.src; im.alt = ''; im.style.left = (r.left + r.width / 2) + 'px'; im.style.top = (r.top + r.height / 2) + 'px';
      cur.root.appendChild(im); return { el: im, id: k.id };
    }).filter(Boolean);
    // 裂痕：沿著鋸齒線發光、轉盤抖動；0.9 秒後才真的裂開
    var CR = [[52, 0], [47, 11], [55, 22], [48, 33], [56, 45], [46, 57], [54, 68], [47, 80], [53, 90], [50, 100]];
    var svg = svgEl('svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'pz-cleft');
    var pl = svgEl('polyline'); pl.setAttribute('points', CR.map(function (q) { return q.join(','); }).join(' ')); svg.appendChild(pl);
    W.wrap.appendChild(svg); W.wrap.classList.add('pz-cracking');
    if (!fast) { tone(1400, 160, 'square', 0.03, 300); buzz([60, 40, 30]); setTimeout(function () { tone(90, 900, 'sawtooth', 0.04, 45); }, 250); }
    var halves = [];
    setTimeout(function () {
      if (med !== cur) return;
      var left = 'polygon(0 0, ' + CR.map(function (q) { return q[0] + '% ' + q[1] + '%'; }).join(', ') + ', 0 100%)';
      var right = 'polygon(' + CR.map(function (q) { return q[0] + '% ' + q[1] + '%'; }).join(', ') + ', 100% 100%, 100% 0)';
      halves = [left, right].map(function (cp, i) {
        var hh = W.wrap.cloneNode(true); hh.classList.remove('pz-cracking'); hh.classList.add('pz-half', i ? 'pz-half-r' : 'pz-half-l');
        hh.style.clipPath = hh.style.webkitClipPath = cp;
        [].forEach.call(hh.querySelectorAll('.pz-slot img'), function (q) { q.remove(); });
        cur.root.appendChild(hh); return hh;
      });
      W.wrap.style.visibility = 'hidden';
      if (!fast) {
        tone(55, 2000, 'sawtooth', 0.04, 30); buzz([80, 40, 120]);
        var r = W.wrap.getBoundingClientRect();
        for (var i = 0; i < 16; i++) {   // 碎石從裂口噴出、往下掉
          var q = CR[1 + Math.floor(Math.random() * 8)], sh = el('i', 'pz-shard');
          sh.style.left = (r.left + r.width * q[0] / 100) + 'px'; sh.style.top = (r.top + r.height * q[1] / 100) + 'px';
          var sz = 4 + Math.random() * 9; sh.style.width = sh.style.height = sz.toFixed(1) + 'px';
          sh.style.setProperty('--dx', ((Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 110)).toFixed(0) + 'px');
          sh.style.setProperty('--dy', (80 + Math.random() * 260).toFixed(0) + 'px');
          sh.style.setProperty('--rz', ((Math.random() - 0.5) * 720).toFixed(0) + 'deg');
          sh.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
          cur.root.appendChild(sh); (function (x) { setTimeout(function () { x.remove(); }, 1900); })(sh);
        }
      }
      requestAnimationFrame(function () { requestAnimationFrame(function () { halves.forEach(function (hh) { hh.classList.add('go'); }); }); });
    }, fast ? 0 : 900);
    var hint = nextHint(M.next || [], fast), ready = false;
    setTimeout(function () { if (med !== cur) return; ready = true; hint.classList.add('pz-tap-on'); }, fast ? 0 : (hint.t + 1) * 1000);
    W.veil.onclick = hint.onclick = function () { if (ready) { ready = false; go(); } };
    function go() {
      // 轉輪的話縮小飛進上面的鑰匙庫（之後點鑰匙庫可以再看）
      var tr = cur.tray.getBoundingClientRect(), hr = hint.getBoundingClientRect();
      hint.style.transition = 'transform 1s cubic-bezier(.5, 0, .3, 1), opacity 1s';
      hint.style.transform = 'translate(calc(-50% + ' + ((tr.left + tr.width / 2) - (hr.left + hr.width / 2)).toFixed(0) + 'px), ' + ((tr.top + tr.height / 2) - (hr.top + hr.height / 2)).toFixed(0) + 'px) scale(.06)';
      hint.style.opacity = '0'; setTimeout(function () { hint.remove(); }, 1000);
      halves.forEach(function (hh) { hh.classList.add('sink'); }); setTimeout(function () { halves.forEach(function (hh) { hh.remove(); }); }, fast ? 0 : 1700);
      W.veil.classList.remove('on'); setTimeout(function () { W.veil.remove(); }, 900);
      W.wrap.remove(); cur.wheel = null; cur.root.classList.remove('pz-summoning');
      [].forEach.call(cur.stg.querySelectorAll('.pz-stone'), function (st, i) {   // 浮石脫離飛走
        st.style.setProperty('--fx', ((i % 2 ? 1 : -1) * (30 + i * 12)) + 'vw'); st.style.animationDelay = (i * 0.15) + 's';
        st.classList.add('pz-stone-away'); setTimeout(function () { st.remove(); }, fast ? 0 : 2600);
      });
      if (!fast) tone(262, 1600, 'sine', 0.03, 523);
      cur.tray.classList.remove('pz-tray-gone', 'pz-tray-drag');
      drawTray(flies.map(function (f) { return f.id; }));   // 鑰匙飛回袋子（8 格）
      flies.forEach(function (f, i) {
        setTimeout(function () {
          var p = cur.tray.querySelector('[data-k="' + f.id + '"]');
          if (!p || fast) { f.el.remove(); if (p) p.classList.remove('pz-pending'); return; }
          var r = p.getBoundingClientRect(); f.el.classList.add('go'); f.el.style.left = (r.left + r.width / 2) + 'px'; f.el.style.top = (r.top + r.height / 2) + 'px';
          setTimeout(function () { f.el.remove(); p.classList.remove('pz-pending'); buzz(8); tone(880 + i * 60, 400, 'triangle', 0.025); }, 950);
        }, fast ? 0 : 300 + i * 180);
      });
      setTimeout(function () { if (med !== cur) return; cur.busy = false; laterScene(); var sh = cur.stg.querySelector('.pz-shadow'); if (sh && !fast) sh.classList.add('pz-shadow-in'); }, fast ? 0 : 2200);
    }
  }
  function nextHint(lines, still, parent) {
    var n = el('div', 'pz-next' + (still ? '' : ' pz-next-in')), t = 0;
    lines.forEach(function (s) {
      var p = el('p');
      if (still) p.textContent = s;
      else [].forEach.call(s, function (ch, ci) { var sp = el('span', '', ch); sp.style.animationDelay = (t + ci * 0.06).toFixed(2) + 's'; p.appendChild(sp); });
      t += s.length * 0.06 + 0.5; n.appendChild(p);
    });
    n.t = still ? 0 : t;
    (parent || med.root).appendChild(n);
    return n;
  }
  /* ---------------- 工業（12/02） ----------------
   *   小鎮：六個時段的底圖疊著、照每個人自己的鐘（一天 10 分鐘，存在手機）淡入淡出；鐘樓的指針跟著走，點鐘樓會報時；火車每 24 秒過橋（午夜沒有）
   *   打字機歡迎紙：第一次進來打字（一個字一個字、微微頓點，一行滿了回到前面、紙往上），打到「只是……」停下；
   *         剩下的要自己往下拉，每經過一個環的提示阻力變大，拉到底再拉會彈回；收起來是角落的小打字機，之後點開直接看整張
   *   三枚環：上方三格依拿到的順序放；集齊後飛出來四散漂浮，要照大、中、小拖回轉盤（錯了就彈回原位，不說對錯；Daniel 12/08）
   *   組好：轉盤變暗、浮出背景故事 → 銅雕地圖浮在轉盤中央（地圖開著不能轉）→ 點地標看傳說（浮雕穿插）
   *   轉盤：點一層飛到中間放大，沿圓周拖曳轉動（每 45 度一格、喀一聲）→ 中間「確認」送後端判斷（密碼只在後端）
   *   → 解開一則：地標變彩色、轉盤升起一片水晶；按住水晶播摩斯（震動＋閃光＋嗶聲） */
  var ind = null;   // 目前工業畫面：{ v, I, root, stg, timers, cleanup, ... }
  function lsGet(k) { try { return localStorage.getItem('ia_pz_' + k + '_' + E.camp); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem('ia_pz_' + k + '_' + E.camp, v); } catch (e) {} }
  /** 這支手機的小鎮從什麼時候開始算（第一次進工業） */
  var TT0 = 0;
  var SIGN = [0.3497, 0.7659, 0.0333];   // 招牌齒輪的圓心、半徑（量六張底圖齒輪中心的平均，半徑只包到齒尖，轉起來才不會偏心；Daniel 12/03）
  function townT0() { if (TT0) return TT0; var t = parseInt(lsGet('t0'), 10); if (!(t > 0)) { t = Date.now(); lsSet('t0', String(t)); } return (TT0 = t); }
  function setT0(t) { TT0 = t; lsSet('t0', String(t)); }
  function townNow(I) {
    var P = I.periods, seg = I.cycle / P.length, e = ((Date.now() - townT0()) % I.cycle + I.cycle) % I.cycle, i = Math.floor(e / seg), f = (e - i * seg) / seg;
    var h0 = P[i].h, h1 = i + 1 < P.length ? P[i + 1].h : P[0].h + 24;
    return { i: i, f: f, hour: h0 + (h1 - h0) * f, left: seg - (e - i * seg) };
  }

  function industrial(v) {
    var I = v.ind;
    if (I && I.gate) {   // 解題節奏：工業還沒到開放時間
      var gh = el('div', 'pz-ihops');
      gh.appendChild(hop('castle', '城堡', function () { draw(v, false, 'castle'); }));
      var g2 = hop('moon', '星辰', function () { draw(v, false, 'rural'); }); g2.classList.add('pz-hop2'); gh.appendChild(g2);
      box.appendChild(gh);
      paceGate(I.gate, box);
      return;
    }
    if (!I || !I.periods) { box.appendChild(el('div', 'pz-castle', pzIcon('gear', 56))); return; }
    TT0 = 0;   // 每次打開重讀（別的分頁可能改過）
    var hops = el('div', 'pz-ihops');   // 左上角：回城堡、回田園（一組）
    hops.appendChild(hop('castle', '城堡', function () { draw(v, false, 'castle'); }));
    var h2 = hop('moon', '星辰', function () { draw(v, false, 'rural'); }); h2.classList.add('pz-hop2'); hops.appendChild(h2);
    if (v.stage >= 7 && v.tech) { var h3 = hop('gem', '科技', function () { draw(v, false, 'tech'); }); h3.classList.add('pz-hop3'); hops.appendChild(h3); }   // 進過科技：入口保留
    box.appendChild(hops);
    var root = el('div', 'pz-indw'), stg = el('div', 'pz-ind-stage');
    root.appendChild(stg); box.appendChild(root);
    var cur = ind = { v: v, I: I, root: root, stg: stg, timers: [], raf: 0, bgs: [], trs: [] };
    I.periods.forEach(function (p, k) {
      var b = el('img', 'pz-ibg'); b.src = I.dir + 'bg-' + p.id + '.webp'; b.alt = ''; b.draggable = false; stg.appendChild(b); cur.bgs.push(b);
      if (p.id !== 'midnight') { var t = el('img', 'pz-itrain'); t.src = I.dir + 'train-' + p.id + '.webp'; t.alt = ''; t.draggable = false; stg.appendChild(t); cur.trs[k] = t; }
    });
    // 左邊前景的房子蓋在火車前面：同一張底圖只留房子那一塊，疊在火車上面（火車從房子後面開出來）
    cur.fgs = I.periods.map(function (p) { var f = el('img', 'pz-ifg'); f.src = I.dir + 'bg-' + p.id + '.webp'; f.alt = ''; f.draggable = false; stg.appendChild(f); return f; });
    // 招牌上的齒輪：同一張底圖切一個圓下來轉（一格一格，像時鐘）；午夜偶爾停下、露出鐵鏽之環
    var S = SIGN, gear = el('button', 'pz-gear'); gear.type = 'button'; gear.setAttribute('aria-label', '齒輪招牌');
    gear.appendChild(cur.gearIn = el('i', 'pz-gear-in')); gear.appendChild(cur.gearRing = el('i', 'pz-gear-ring'));
    gear.onclick = function (e) { e.stopPropagation(); gearTap(cur, e); };
    stg.appendChild(cur.gear = gear);
    // 鐘樓：鐘面（SVG）＋點了會報時
    var ck = el('div', 'pz-iclock'); ck.innerHTML = '<svg viewBox="-20 -20 40 40" aria-hidden="true"><circle class="pz-face" r="19" stroke="#463c3c" stroke-width="2"/><line class="pz-hh" x1="0" y1="0" x2="0" y2="-9" stroke="#3c3232" stroke-width="2.6" stroke-linecap="round"/><line class="pz-mh" x1="0" y1="0" x2="0" y2="-14" stroke="#3c3232" stroke-width="1.7" stroke-linecap="round"/><circle r="2" fill="#3c3232"/></svg>';
    stg.appendChild(cur.clock = ck);
    var tw = el('button', 'pz-itower'); tw.type = 'button'; tw.setAttribute('aria-label', '鐘樓');
    tw.onclick = function (e) { e.stopPropagation(); chime(cur); };
    stg.appendChild(tw);
    place(stg, I);
    root.appendChild(cur.slots = el('div', 'pz-islots'));
    drawSlots(cur);
    var mini = el('button', 'pz-twmini'); mini.type = 'button'; mini.setAttribute('aria-label', '打字機');
    var mi = el('img'); mi.src = I.dir + 'tw-mini.webp'; mi.alt = ''; mi.draggable = false; mini.appendChild(mi);
    mini.onclick = function (e) { e.stopPropagation(); typewriter(cur, true); };   // 點小打字機：重新打一次（點一下可以直接打完，Daniel 12/03）
    root.appendChild(cur.mini = mini);
    var onR = function () { fitInd(cur); };
    window.addEventListener('resize', onR);
    cur.cleanup = function () { window.removeEventListener('resize', onR); cancelAnimationFrame(cur.raf); cur.timers.forEach(clearTimeout); clearInterval(cur.gearIv); morseStop(); cur.dead = true; };
    fitInd(cur);
    townLoop(cur, true);
    if (!reduced()) { tone(98, 2400, 'sawtooth', 0.015, 70); buzz([20, 60, 20]); }
    var allIn = (I.rings || []).length >= I.need;
    if (I.done) dialScene(cur, !lsGet('story'));
    else if (allIn && I.dial) later(cur, function () { assemble(cur); }, 700);   // 三枚環都到了：直接組（打字機在左下角，想看再點）
    if (!lsGet('tw') && !(allIn && I.dial) && !I.done) later(cur, function () { typewriter(cur, true); }, 900);
  }
  function later(cur, fn, ms) { cur.timers.push(setTimeout(function () { if (ind === cur) fn(); }, ms)); }
  /** 舞台：底圖比例，cover 鋪滿（靠下對齊），最多裁 25% */
  function fitInd(cur) {
    var I = cur.I, W = cur.root.clientWidth, H = cur.root.clientHeight, sx = W / I.w, sy = H / I.h;
    var s = Math.min(Math.max(sx, sy), Math.min(sx, sy) * 1.25), w = I.w * s, h = I.h * s, st = cur.stg.style;
    st.width = w + 'px'; st.height = h + 'px'; st.left = ((W - w) * 0.72) + 'px'; st.top = (H - h) + 'px';   // 左右裁的時候右邊少裁一點（鐘樓在右邊）
    cur.sw = w; cur.sh = h;
    var S = SIGN, g = cur.gear.style, gi = cur.gearIn.style, r = S[2] * w;
    g.width = g.height = (r * 2) + 'px'; g.left = (S[0] * w - r) + 'px'; g.top = (S[1] * h - r) + 'px';
    gi.backgroundSize = w + 'px ' + h + 'px'; gi.backgroundPosition = (-(S[0] * w - r)) + 'px ' + (-(S[1] * h - r)) + 'px';
  }
  /** 把東西放在舞台比例的位置 */
  function place(stg, I) {
    var c = stg.querySelector('.pz-iclock'), t = stg.querySelector('.pz-itower');
    c.style.left = pct(I.clock[0]); c.style.top = pct(I.clock[1]); c.style.width = pct(I.clock[2]);
    t.style.left = pct(I.tower[0]); t.style.top = pct(I.tower[1]); t.style.width = pct(I.tower[2]); t.style.height = pct(I.tower[3]);
  }
  /** 每一格畫面：時段、指針、火車 */
  function townLoop(cur, first) {
    var I = cur.I, face = cur.clock.querySelector('.pz-face'), hh = cur.clock.querySelector('.pz-hh'), mh = cur.clock.querySelector('.pz-mh');
    var still = reduced(), t0 = performance.now();
    function frame(now) {
      if (ind !== cur) return;
      var T = townNow(I);
      if (T.i !== cur.period) {
        var fast = first || cur.period === undefined, prev = cur.period; cur.period = T.i;
        var ms = fast || still ? 0 : cur.quick ? 1000 : 4000;
        cur.root.style.setProperty('--fade', ms + 'ms');
        [cur.bgs, cur.trs, cur.fgs].forEach(function (L) { layerSwap(cur, L, prev, T.i, ms); });
        if (!cur.towerHint && lsGet('tower') !== '1' && Date.now() - townT0() >= I.cycle) towerHint(cur);   // 過了一整天還沒點過鐘樓：提示一下
        face.setAttribute('fill', I.periods[T.i].face);
        cur.root.classList.toggle('pz-midnight', I.periods[T.i].id === 'midnight');
        first = false;
      }
      hh.setAttribute('transform', 'rotate(' + ((T.hour % 12) * 30).toFixed(1) + ')');
      mh.setAttribute('transform', 'rotate(' + ((T.hour % 1) * 360).toFixed(1) + ')');
      // 火車：從左到右過橋
      var W = cur.sw || 1, H = cur.sh || 1, tr = I.train, tw = W * tr.w, th = tw * tr.ar;
      var p = ((Date.now() - townT0()) % tr.ms) / tr.ms, x = -tw * 1.05 + p * (W + tw * 1.1), y = tr.y * H - 0.9 * th;
      cur.trs.forEach(function (t) { if (t) { t.style.width = tw + 'px'; t.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; } });
      cur.raf = requestAnimationFrame(frame);
    }
    cur.raf = requestAnimationFrame(frame);
  }
  /** 換時段：新的那張疊在舊的上面淡入，淡入完才把舊的拿掉（底圖、火車、前景房子都一樣，前景那一塊才不會在淡入時看出方形；Daniel 12/03） */
  function layerSwap(cur, L, a, b, ms) {
    var o = a === undefined ? null : L[a], n = L[b];
    L.forEach(function (e, k) { if (e && k !== a && k !== b) { e.style.transition = 'none'; e.classList.remove('on', 'top'); } });
    if (n) { n.style.transition = ''; n.classList.add('top', 'on'); }
    if (!o || o === n) return;
    if (!n) { o.style.transition = ''; o.classList.remove('on', 'top'); return; }   // 午夜沒有火車：舊的淡出
    o.classList.remove('top');
    cur.timers.push(setTimeout(function () { if (cur.period !== b) return; o.style.transition = 'none'; o.classList.remove('on'); n.classList.remove('top'); }, ms + 60));
  }
  /** 鐘樓提示（Daniel 12/03）：鐘樓微微發光，旁邊浮出一句話，幾秒後淡掉；光一直到點了鐘樓才停 */
  function towerHint(cur) {
    var I = cur.I, t = cur.stg.querySelector('.pz-itower'), b = el('div', 'pz-itip', '點一下鐘樓，時間會走快一點');
    t.classList.add('pz-itower-hint');
    b.style.left = pct(Math.min(I.clock[0], 0.78)); b.style.top = pct(Math.max(0.04, I.tower[1] - 0.05));
    cur.stg.appendChild(cur.towerHint = b);
    later(cur, function () { b.classList.add('off'); }, 6000);
  }
  /** 點鐘樓：時間加速，跑到下一個時段（指針快轉、火車跟著跑、底圖換過去），到了敲一下鐘（Daniel 12/03） */
  function chime(cur) {
    if (cur.warping) return; cur.warping = true;
    lsSet('tower', '1'); if (cur.towerHint) { cur.towerHint.remove(); cur.stg.querySelector('.pz-itower').classList.remove('pz-itower-hint'); }
    var I = cur.I, T = townNow(I), from = townT0(), to = from - T.left - 400, dur = reduced() ? 0 : 1600, st = performance.now();
    var ring = el('i', 'pz-ipulse'); ring.style.left = pct(I.clock[0]); ring.style.top = pct(I.clock[1]); cur.stg.appendChild(ring); setTimeout(function () { ring.remove(); }, 1300);
    cur.quick = true; tone(392, 900, 'triangle', 0.03); buzz(12);
    (function warp() {
      if (ind !== cur) return;
      var k = dur ? Math.min(1, (performance.now() - st) / dur) : 1, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setT0(Math.round(from + (to - from) * e));
      if (k < 1) { requestAnimationFrame(warp); return; }
      cur.warping = false;
      tone(392, 1400, 'triangle', 0.04); tone(196, 1600, 'sine', 0.03);
      later(cur, function () { cur.quick = false; }, 1500);
    })();
  }
  function hasHide(cur, id) { return ((cur.I && cur.I.hide) || []).some(function (h) { return h.id === id; }); }
  /** 招牌齒輪：不轉、不會自己露出環（Daniel 12/03）；午夜點招牌才浮出鐵鏽之環，其他時候喀一聲 */
  function gearTap(cur, e) {
    var h = (cur.I.hide || []).filter(function (q) { return q.id === 'rust'; })[0];
    if (h && cur.root.classList.contains('pz-midnight')) { gotRing(cur.v, h, e.clientX, e.clientY, box); return; }
    cur.gear.classList.remove('pz-rattle'); void cur.gear.offsetWidth; cur.gear.classList.add('pz-rattle');
    tone(1200, 60, 'square', 0.015); buzz(8);
  }

  /* 三枚環：在別的地方撿到（田園、中世紀）也走這裡 */
  /** 撿到一枚環：手機上先記，背景送 puzzle.ring；點一下收下（工業裡飛進上面的格子） */
  function gotRing(v, h, x, y, parent) {
    var I = v.ind; if (!I) return;
    I.hide = (I.hide || []).filter(function (q) { return q.id !== h.id; });
    if (!(I.rings || []).some(function (q) { return q.id === h.id; })) I.rings = (I.rings || []).concat([{ id: h.id, name: h.name, img: h.img, piece: h.piece, at: new Date().toISOString() }]);
    var wait = after(function () { return call('ring', { r: h.id }); }).then(function (res) {
      if (res && res.view && res.view.ind) { var keep = I; v.ind = res.view.ind; if (ind && ind.I === keep) ind.I = v.ind; }
    }, function (e) { if (!/沒有反應/.test(e.message)) toast(e.message, true); });
    var cur = ind && ind.v === v ? ind : null;
    var b = reveal(h.piece || h.img, x, y, parent, function () {
      var s = cur && cur.slots && cur.slots.querySelector('[data-n="' + (I.rings.length - 1) + '"]');
      return s ? s.getBoundingClientRect() : null;
    }, function () {
      if (cur && ind === cur) { drawSlots(cur); if (I.rings.length >= I.need) wait.then(function () { if (ind === cur && cur.I.dial) assemble(cur); }); }
      else ringNote(h, I.rings.length, I.need);
    });
    b.classList.add('pz-reveal-ring');
    var cap = el('div', 'pz-ringcap', h.name); b.appendChild(cap);
  }
  /** 在田園、中世紀撿到：說一聲（回工業才看得到格子） */
  function ringNote(h, n, need) {
    if (!box) return;
    var t = el('div', 'pz-ringnote', n >= need ? h.name + '……三枚環都找到了。回工業看看。' : h.name + '（' + n + '／' + need + '）');
    box.appendChild(t); setTimeout(function () { t.classList.add('off'); setTimeout(function () { t.remove(); }, 800); }, 3600);
  }
  function drawSlots(cur) {
    var I = cur.I, s = cur.slots; s.textContent = '';
    if (I.done) { s.classList.add('pz-gone'); return; }
    for (var i = 0; i < I.need; i++) {
      var r = (I.rings || [])[i], c = el('div', 'pz-islot' + (r ? ' on' : '')); c.dataset.n = i;
      if (r) { var im = el('img'); im.src = r.piece || r.img; im.alt = r.name; im.draggable = false; c.appendChild(im); c.dataset.id = r.id; }
      s.appendChild(c);
    }
  }
  /** 田園夜晚：雙魚印記（魔法陣）可以點，浮出繁星之環 */
  function starRing(v, svg) {
    var h = v.ind && (v.ind.hide || []).filter(function (q) { return q.id === 'star'; })[0];
    var im = svg && svg.querySelector('.pz-sigil'); if (!h || !im) return;
    svg.style.pointerEvents = 'auto'; im.style.pointerEvents = 'auto'; im.classList.add('pz-sigil-hot');
    im.addEventListener('click', function (e) {
      e.stopPropagation(); if (!im.classList.contains('pz-sigil-hot')) return;
      im.classList.remove('pz-sigil-hot'); gotRing(v, h, e.clientX, e.clientY, box);
    });
  }
  /** 中世紀：河面一點金光（點了浮出元素之環的碎片） */
  function runeGlint(v, stg) {
    var h = v.ind && (v.ind.hide || []).filter(function (q) { return q.id === 'rune'; })[0];
    if (!h || !h.find || !h.find.at) return;
    var a = h.find.at, g = el('button', 'pz-glint'); g.type = 'button'; g.setAttribute('aria-label', '水面的光');
    g.style.left = pct(a[0]); g.style.top = pct(a[1]); g.style.width = pct(a[2] * 2);
    g.onclick = function (e) { e.stopPropagation(); g.remove(); gotRing(v, h, e.clientX, e.clientY, box); };
    stg.appendChild(g);
  }

  /* 打字機歡迎紙：用給的紙（paper.webp）和文字圖（tw-text.webp，一行一格橫線）；打字機固定不動，只有紙在動，紙收在滾筒裡不露出來 */
  var TWR = [[0.0382,0.0469,[0.134,0.171,0.209,0.248,0.287,0.313]],[0.0573,0.0664,[0.132,0.17,0.209,0.246,0.285,0.317]],[0.0763,0.0856,[0.119,0.131,0.169,0.206,0.244,0.281,0.318,0.354,0.391,0.429,0.454,0.503,0.54,0.578,0.615,0.654,0.69,0.727,0.763,0.801,0.825]],[0.0964,0.105,[0.131,0.169,0.205,0.242,0.279,0.316,0.354,0.39,0.427,0.465,0.492]],[0.1156,0.1242,[0.131,0.169,0.205,0.242,0.278,0.316,0.353,0.39,0.429,0.454]],[0.1351,0.1436,[0.131,0.169,0.205,0.242,0.279,0.316,0.353,0.391,0.429,0.455]],[0.154,0.1628,[0.132,0.169,0.207,0.233,0.28,0.317,0.354,0.39,0.426,0.463,0.5,0.536,0.573,0.611,0.644,0.685,0.723,0.75]],[0.1735,0.182,[0.132,0.169,0.194,0.241,0.279,0.316,0.352,0.389,0.425,0.462,0.499,0.525]],[0.1929,0.2014,[0.13,0.155,0.168,0.186,0.203,0.241,0.278,0.315,0.351,0.389,0.425,0.463,0.5,0.534,0.561]],[0.2123,0.2208,[0.131,0.169,0.206,0.242,0.28,0.306,0.317,0.343]],[0.2315,0.2401,[0.132,0.157,0.169,0.204,0.244,0.281,0.318,0.354,0.392,0.419]],[0.2512,0.2597,[0.131,0.168,0.205,0.232,0.279,0.315,0.353,0.39,0.416]],[0.2704,0.2789,[0.131,0.169,0.206,0.242,0.279,0.317,0.354,0.38,0.39,0.428,0.454]],[0.2896,0.2981,[0.131,0.167,0.203,0.217,0.24,0.278,0.315,0.352,0.391,0.425,0.465,0.504,0.529]],[0.3092,0.3175,[0.128,0.167,0.183,0.192,0.203,0.218,0.227,0.238]],[0.3282,0.3367,[0.132,0.169,0.206,0.244,0.281,0.318,0.355,0.392,0.419]],[0.3476,0.3562,[0.131,0.169,0.206,0.244,0.28,0.317,0.354,0.392,0.418]],[0.3668,0.3754,[0.131,0.169,0.206,0.244,0.281,0.318,0.355,0.393,0.408,0.418,0.428,0.444,0.453,0.463]],[0.3863,0.3948,[0.132,0.169,0.206,0.243,0.259,0.268,0.278,0.294,0.304,0.313]],[0.405,0.414,[0.132,0.169,0.206,0.244,0.282,0.317,0.344]],[0.4431,0.4526,[0.114,0.155,0.194,0.232,0.272,0.304]],[0.4637,0.472,[0.128,0.167,0.203,0.242,0.28,0.319,0.357,0.361,0.385]],[0.4832,0.4912,[0.127,0.166,0.203,0.241,0.278,0.305,0.353,0.39,0.427,0.464,0.5,0.54,0.576,0.614,0.653,0.681]],[0.5031,0.5109,[0.127,0.166,0.203,0.229,0.241,0.279,0.317,0.354,0.39,0.427,0.466,0.494]],[0.522,0.5301,[0.128,0.165,0.203,0.24,0.277,0.314,0.352,0.389,0.427,0.466,0.495]],[0.5412,0.5493,[0.128,0.155,0.165,0.203,0.24,0.277,0.314,0.351,0.377,0.389,0.427,0.456]],[0.5604,0.5687,[0.126,0.164,0.2,0.239,0.275,0.314,0.35,0.389,0.425,0.463,0.502,0.54,0.566]],[0.5983,0.6073,[0.115,0.156,0.194,0.232,0.274,0.305]],[0.6187,0.6265,[0.124,0.164,0.201,0.238,0.274,0.313,0.341,0.387,0.424,0.462,0.499,0.536,0.575,0.611,0.648,0.685,0.715]],[0.6379,0.646,[0.127,0.165,0.201,0.238,0.266,0.312,0.349,0.387,0.424,0.461,0.498,0.537,0.574,0.61,0.647,0.685,0.722,0.76,0.796,0.824]],[0.6573,0.6652,[0.117,0.127,0.164,0.201,0.238,0.275,0.312,0.348,0.386,0.424,0.451]],[0.6765,0.6844,[0.128,0.165,0.202,0.239,0.276,0.313,0.349,0.388,0.424,0.453]],[0.696,0.7038,[0.127,0.164,0.201,0.238,0.275,0.312,0.348,0.387,0.424,0.46,0.488]],[0.7152,0.7232,[0.127,0.165,0.202,0.238,0.275,0.311,0.349,0.387,0.424,0.461,0.5,0.528]],[0.75,0.7621,[0.118,0.171,0.225,0.272,0.325,0.356]],[0.773,0.7813,[0.126,0.148,0.158,0.191,0.222,0.256,0.286,0.319,0.351,0.383,0.413,0.428]],[0.7922,0.8005,[0.128,0.158,0.186,0.214,0.245,0.275,0.304,0.332,0.36,0.372,0.413,0.441,0.47,0.496,0.525,0.552,0.58,0.608,0.636,0.664,0.692,0.705]],[0.8121,0.8199,[0.127,0.157,0.188,0.219,0.251,0.264,0.308,0.338,0.369,0.401,0.431,0.462,0.494,0.524,0.556,0.573]],[0.831,0.8391,[0.127,0.157,0.188,0.22,0.251,0.264,0.305,0.337,0.368,0.402,0.43,0.463,0.494,0.524,0.555,0.572]],[0.8507,0.8585,[0.125,0.158,0.19,0.222,0.253,0.284,0.301,0.342,0.373,0.403,0.435,0.466,0.497,0.514]],[0.8697,0.8777,[0.126,0.158,0.191,0.223,0.253,0.284,0.316,0.346,0.373,0.409,0.44,0.47,0.504,0.535,0.551]],[0.8891,0.8972,[0.129,0.16,0.192,0.222,0.244,0.255,0.286,0.318,0.349,0.366]],[0.9081,0.9163,[0.117,0.128,0.159,0.191,0.221,0.236,0.28,0.309,0.34,0.37,0.402,0.435,0.467,0.495,0.528,0.556,0.588,0.619,0.633]]];
  var TW_TYPED = 15, TW_HEADS = [20, 27, 34], TW_AR = 2798 / 720, TWM_AR = 377 / 900, TW_ROLL = 0.42, TW_PW = 0.72;
  function typewriter(cur, first) {
    if (cur.tw) return;
    var I = cur.I, anim = first && !reduced();
    var lay = el('div', 'pz-tw'), veil = el('i', 'pz-tw-veil'), body = el('div', 'pz-tw-body'), view = el('div', 'pz-tw-view'), paper = el('div', 'pz-twp');
    var pim = el('img', 'pz-twp-bg'), tim = el('img', 'pz-twp-tx');
    pim.src = I.dir + 'paper.webp'; tim.src = I.dir + 'tw-text.webp'; pim.alt = ''; tim.alt = I.welcome ? I.welcome.join('') : ''; pim.draggable = tim.draggable = false;
    paper.appendChild(pim); paper.appendChild(tim);
    lay.appendChild(veil); lay.appendChild(body); body.appendChild(view); view.appendChild(paper);
    var x = el('button', 'pz-tw-x', '收起'); x.type = 'button'; lay.appendChild(x);
    var pull = el('div', 'pz-tw-pull', '把紙往上拉'); lay.appendChild(pull);
    var machine = el('div', 'pz-tw-machine'), mim = el('img'); mim.src = I.dir + 'tw.webp'; mim.alt = ''; mim.draggable = false; machine.appendChild(mim);
    body.appendChild(machine);
    box.appendChild(lay);
    cur.tw = { lay: lay, timers: [] };
    requestAnimationFrame(function () { lay.classList.add('on'); });
    x.onclick = function (e) { e.stopPropagation(); shut(); };
    veil.onclick = function () { if (!typing) shut(); };
    var typing = anim, e0 = TWR[TW_TYPED - 1][1] + 0.03, ex = e0, dx = 0, G = {};
    /** 尺寸：打字機寬（可以比螢幕寬一點、兩邊稍微裁掉），紙是滾筒寬的七成多，滾筒線以下藏起來 */
    function geo() {
      var W = lay.clientWidth || window.innerWidth, H = lay.clientHeight || window.innerHeight;
      var mw = Math.min(W * 1.06, 540), mh = mw * TWM_AR, pw = mw * TW_PW;
      G = { W: W, H: H, mw: mw, mh: mh, pw: pw, ph: pw * TW_AR, roll: H - mh + mh * TW_ROLL };
      machine.style.width = mw + 'px';
      view.style.height = G.roll + 'px';
      paper.style.width = pw + 'px'; paper.style.height = G.ph + 'px'; paper.style.marginLeft = (-pw / 2) + 'px';
    }
    /** 紙的位置：e＝已經送出滾筒的長度（紙高的比例） */
    function setE(e) { ex = e; paper.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + (G.roll - e * G.ph).toFixed(1) + 'px)'; }
    function showTyped(li, ci) {   // 文字圖只露出打過的字
      if (li >= TW_TYPED) { tim.style.clipPath = 'none'; return; }
      var r = TWR[li], a = ((r[0] - 0.004) * 100).toFixed(2) + '%', b = ((r[1] + 0.004) * 100).toFixed(2) + '%', xr = ci ? ((r[2][ci - 1] + 0.004) * 100).toFixed(2) + '%' : '0%';
      tim.style.clipPath = 'polygon(0 0,100% 0,100% ' + a + ',' + xr + ' ' + a + ',' + xr + ' ' + b + ',0 ' + b + ')';
    }
    geo();
    var onR = function () { if (!cur.tw) return; geo(); setE(ex); };
    window.addEventListener('resize', onR);
    if (anim) {
      lay.classList.add('pz-typing');
      // 打字（Daniel 12/03 要更擬真）：先轉旋鈕把紙捲進來；每個字字錘從字籃彈上去打在滾筒上、紙震一下、留一點墨；
      // 紙跟著托架往左一格一格走；快到行尾叮一聲；回車時紙刷地滑回右邊、捲一行
      var li = 0, ci = 0, T = cur.tw;
      var bar = el('i', 'pz-tw-bar'), ink = el('i', 'pz-tw-ink');
      machine.appendChild(bar); paper.appendChild(ink);
      var carriage = function (xr) { dx = (0.5 - xr) * G.pw * 0.25; };
      var feedE = function () { return TWR[li][1] + 0.006; };
      var jolt = function (px) { try { [pim, tim].forEach(function (im) { im.animate([{ translate: '0 0' }, { translate: '0 ' + px + 'px' }, { translate: '0 0' }], { duration: 70 }); }); } catch (x) {} };
      var strike = function (xs) {   // 字錘：從字籃中間彈到這個字的位置
        var c0 = ci > 1 ? xs[ci - 2] : xs[0] - 0.035, gx = (c0 + xs[ci - 1]) / 2;
        var px = (G.W - G.pw) / 2 + dx + gx * G.pw - (G.W - G.mw) / 2, py = G.mh * TW_ROLL, bx = G.mw * 0.5, by = G.mh * 0.8;
        var len = Math.hypot(px - bx, by - py), ang = Math.atan2(px - bx, by - py) * 180 / Math.PI;
        bar.style.left = bx + 'px'; bar.style.top = (by - len) + 'px'; bar.style.height = len + 'px';
        try { bar.animate([{ transform: 'rotate(' + ang + 'deg) scaleY(.2)', opacity: 0 }, { transform: 'rotate(' + ang + 'deg) scaleY(1)', opacity: 1, offset: 0.4 }, { transform: 'rotate(' + ang + 'deg) scaleY(.2)', opacity: 0 }], { duration: 120, easing: 'ease-out' }); } catch (x) {}
        var r = TWR[li]; ink.style.left = (gx * 100).toFixed(2) + '%'; ink.style.top = ((r[0] + r[1]) / 2 * 100).toFixed(3) + '%'; ink.style.width = ((xs[ci - 1] - c0) * 100).toFixed(2) + '%';
        try { ink.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' }); } catch (x) {}
        setTimeout(function () { jolt(1.6); }, 40);
        clack(0.11, 2400 + Math.random() * 900, 0.03); tone(120 + Math.random() * 30, 60, 'sine', 0.03);
        buzz(5);
      };
      showTyped(0, 0); carriage(TWR[0][2][0]); paper.style.transition = 'none'; setE(0);
      requestAnimationFrame(function () { paper.style.transition = ''; });
      // 進紙：旋鈕喀喀喀，紙一段一段捲進來
      var target = feedE();
      for (var q = 1; q <= 8; q++) (function (q) { T.timers.push(setTimeout(function () { if (cur.tw !== T) return; setE(target * q / 8); clack(0.05, 1300, 0.02); }, 150 + q * 95)); })(q);
      var bell = false;
      var step = function () {
        if (cur.tw !== T || ind !== cur) return;
        if (li >= TW_TYPED) { done(); return; }
        var xs = TWR[li][2];
        if (ci < xs.length) {
          ci++; showTyped(li, ci); carriage(xs[ci - 1]); setE(ex); strike(xs);
          if (!bell && xs.length >= 10 && ci === xs.length - 3) { bell = true; tone(2637, 900, 'sine', 0.035); tone(5274, 500, 'sine', 0.01); }   // 快到行尾：叮
          var gap = ci > 1 ? xs[ci - 1] - xs[ci - 2] : 0.04, r = Math.random();
          var wait = 60 + Math.random() * 70 + (gap < 0.03 ? 230 : 0) + (r < 0.15 ? 120 : 0) + (r > 0.96 ? 420 : 0);   // 標點停一下，偶爾停頓一下（像在想）
          T.timers.push(setTimeout(step, wait));
        } else {   // 回車：沒響過鈴的短行在這裡叮；紙刷地滑回右邊（一串細碎的聲音），再捲一行
          li++; ci = 0;
          if (!bell) { tone(2637, 700, 'sine', 0.03); tone(5274, 400, 'sine', 0.008); }
          bell = false;
          for (var z = 0; z < 7; z++) (function (z) { setTimeout(function () { clack(0.06 * (1 - z / 9), 4200 - z * 250, 0.012); }, 140 + z * 32); })(z);
          lay.classList.add('pz-ret'); setTimeout(function () { lay.classList.remove('pz-ret'); }, 560);
          if (li < TW_TYPED) {
            carriage(TWR[li][2][0]); setE(ex);   // 先滑回去
            T.timers.push(setTimeout(function () { setE(feedE()); clack(0.07, 1100, 0.025); setTimeout(function () { clack(0.05, 1000, 0.02); }, 70); }, 330));   // 再捲一行（兩聲棘輪）
          }
          T.timers.push(setTimeout(step, 760));
        }
      };
      T.timers.push(setTimeout(step, 1200));
      lay.onclick = function () { if (typing) { cur.tw.timers.forEach(clearTimeout); done(); } };   // 點一下：直接打完
    } else {
      lay.classList.add('pz-free'); showTyped(TW_TYPED, 0); setE(e0);
    }
    function done() {
      typing = false; lay.onclick = null; lsSet('tw', '1');
      showTyped(TW_TYPED, 0); dx = 0;
      lay.classList.add('pz-ret'); setTimeout(function () { lay.classList.remove('pz-ret'); }, 520);
      setE(e0);
      lay.classList.remove('pz-typing');
      tone(523, 600, 'triangle', 0.03);
      setTimeout(function () { if (cur.tw) lay.classList.add('pz-free'); }, 450);
    }
    // 拖曳：紙往上拉，下面的字從滾筒裡出來；每過一個環的提示，阻力變大；拉到底再拉會彈回
    var drag = null;
    function passedN(e) { return TW_HEADS.filter(function (h) { return G.roll - (e - TWR[h][0]) * G.ph < G.H * 0.5; }).length; }
    paper.onpointerdown = function (e) {
      if (typing) return;
      paper.setPointerCapture(e.pointerId); drag = { y: e.clientY, p: passedN(ex) }; paper.style.transition = 'none'; pull.classList.add('off');
    };
    paper.onpointermove = function (e) {
      if (!drag) return;
      var dy = drag.y - e.clientY; drag.y = e.clientY;
      var passed = passedN(ex), k = 1 / (1 + passed * 0.9);
      var o = ex + dy * k / G.ph;
      if (o > 1) o = 1 + (o - 1) * 0.35;   // 到底：橡皮筋
      if (o < e0) o = e0 + (o - e0) * 0.35;
      if (passed > drag.p) { drag.p = passed; tone(330 + passed * 60, 400, 'triangle', 0.02); buzz(10); }
      setE(o);
    };
    paper.onpointerup = paper.onpointercancel = function () {
      if (!drag) return; drag = null; paper.style.transition = '';
      if (ex > 1) { setE(1); buzz(6); } else if (ex < e0) setE(e0);
    };
    function shut() {
      if (!cur.tw) return;
      var t = cur.tw; cur.tw = null; t.timers.forEach(clearTimeout); lsSet('tw', '1'); window.removeEventListener('resize', onR);
      var r = cur.mini.getBoundingClientRect(), mr = machine.getBoundingClientRect(), s = r.width / mr.width;
      body.style.transformOrigin = mr.left + 'px ' + mr.top + 'px';
      body.style.transform = 'translate(' + (r.left - mr.left).toFixed(0) + 'px,' + (r.top - mr.top).toFixed(0) + 'px) scale(' + s.toFixed(3) + ')';
      lay.classList.remove('on'); lay.classList.add('pz-shut');
      cur.mini.classList.add('pz-twmini-in');
      setTimeout(function () { lay.remove(); cur.mini.classList.remove('pz-twmini-in'); }, reduced() ? 0 : 650);
    }
  }

  /* 組環（Daniel 12/03 重做）：先把兩半元素輪合起來，再照大、中、小把三枚環放回轉盤（12/08 改）。
     轉盤的位置和大小跟之後的轉盤一樣，底下先浮出暗暗的轉盤輪廓；三枚環排在下方的托盤上 */
  var LAYER = { star: 0.98, rune: 0.571, rust: 0.333 }, LIDX = { star: 0, rune: 1, rust: 2 };
  function dialSize() { return Math.max(200, Math.min(window.innerWidth * 0.9, window.innerHeight * 0.6, 560, window.innerHeight - 250)); }   // 很矮的螢幕再縮小，下面才放得下確認和水晶
  /** 轉盤中心：一般在 47% 高；螢幕矮（Safari 下面有網址列）時往上移，讓下面的「確認」和三格水晶不會疊在一起（Daniel 12/09：按不到確認） */
  function dialCenter() {
    var H = window.innerHeight, R = dialSize() / 2, y = H * 0.47, max = H - R - 186, min = R + 64;
    if (y > max) y = Math.max(min, max);
    return { x: window.innerWidth / 2, y: y };
  }
  function assemble(cur) {
    if (cur.asm || cur.I.done) return;
    if (cur.tw) { cur.tw.timers.forEach(clearTimeout); cur.tw.lay.remove(); cur.tw = null; lsSet('tw', '1'); }
    var I = cur.I, order = ['star', 'rune', 'rust'];   // 照大中小放（Daniel 12/08；原本是拿到的順序）
    var W = window.innerWidth, H = window.innerHeight, D = dialSize(), C = dialCenter();
    var lay = el('div', 'pz-asm'), base = el('div', 'pz-asm-base'), cap = el('div', 'pz-asm-cap');
    base.style.width = base.style.height = D + 'px'; base.style.left = C.x + 'px'; base.style.top = C.y + 'px';
    var ghosts = (I.dial || []).map(function (x) { var g = el('img', 'pz-asm-ghost'); g.src = x.cov; g.alt = ''; g.draggable = false; base.appendChild(g); return g; });
    cap.style.top = Math.max(60, C.y - D / 2 - 56) + 'px';
    lay.appendChild(base); lay.appendChild(cap); box.appendChild(lay); box.classList.add('pz-asming');
    // 托盤：轉盤下方一排；太矮（橫的螢幕）就排在左右兩邊
    var below = H - (C.y + D / 2), sz = Math.max(56, Math.min(92, W * 0.24, below * 0.62)), homes;
    if (below >= 84) { var ty = C.y + D / 2 + below * 0.48; homes = [[W * 0.2, ty], [W * 0.5, ty], [W * 0.8, ty]]; }
    else { var sx = Math.max(sz * 0.6, (W - D) / 4); homes = [[sx, H * 0.3], [W - sx, H * 0.5], [sx, H * 0.7]]; }
    homes.sort(function () { return Math.random() - 0.5; });
    var A = cur.asm = { lay: lay, base: base, cap: cap, ghosts: ghosts, placed: [], order: order, homes: {}, sz: sz };
    requestAnimationFrame(function () { lay.classList.add('on'); });
    if (!reduced()) { tone(196, 1800, 'sine', 0.03, 392); buzz([20, 40, 20]); }
    var half = (I.rings || []).filter(function (r) { return r.piece; })[0];
    var needMerge = half && lsGet('rmerge') !== '1';
    (I.rings || []).forEach(function (r, i) {
      A.homes[r.id] = { x: homes[i][0], y: homes[i][1] };
      var slot = cur.slots.querySelector('[data-n="' + i + '"]'), sr = slot ? slot.getBoundingClientRect() : { left: W / 2, top: H - 40, width: 0, height: 0 };
      if (slot) slot.classList.add('pz-empty');
      if (needMerge && r === half) { later(cur, function () { mergeHalves(cur, r, sr); }, 500); return; }
      var f = ringFloat(cur, r, r.img, sr.left + sr.width / 2, sr.top + sr.height / 2);
      later(cur, function () { goHome(f, A.homes[r.id], sz); tone(523 + i * 120, 500, 'triangle', 0.025); }, 250 + i * 260);
    });
    later(cur, function () { cur.slots.classList.add('pz-gone'); }, 1400);
    if (needMerge) { cap.textContent = '符石之環斷成了兩半'; base.classList.add('pz-asm-wait'); }
    else asmReady(cur);
  }
  function asmReady(cur) {
    var A = cur.asm; if (!A) return;
    A.base.classList.remove('pz-asm-wait'); A.cap.textContent = '把三枚環放回轉盤';
    [].forEach.call(A.lay.querySelectorAll('.pz-float'), function (f) { f.classList.remove('pz-hold'); });
  }
  function ringFloat(cur, r, src, x, y) {
    var A = cur.asm, f = el('div', 'pz-float pz-hold'), im = el('img');
    im.src = src; im.alt = r.name; im.draggable = false; f.appendChild(im); f.dataset.id = r.id;
    f.style.width = f.style.height = A.sz + 'px'; f.style.left = x + 'px'; f.style.top = y + 'px';
    f.style.animationDelay = (-Math.random() * 4).toFixed(1) + 's';
    A.lay.appendChild(f); ringDrag(cur, f, r);
    return f;
  }
  function goHome(f, h, sz) { f.classList.add('go'); f.style.left = h.x + 'px'; f.style.top = h.y + 'px'; f.style.width = f.style.height = sz + 'px'; }
  /** 兩半元素輪：從格子裡飛出來、分在兩邊；拖其中一半去碰另一半，靠得夠近就合起來，變成元素之環 */
  function mergeHalves(cur, r, sr) {
    var A = cur.asm; if (!A) return;
    var W = window.innerWidth, C = dialCenter(), M = Math.min(W * 0.62, dialSize() * 0.8, 300);
    var pos = [{ x: C.x - M * 0.17, y: C.y + M * 0.04, a: -12 }, { x: C.x + M * 0.17, y: C.y - M * 0.04, a: 12 }];
    var hs = ['rune-l', 'rune-r'].map(function (n, k) {
      var h = el('div', 'pz-rhalf pz-rh' + k), im = el('img'); im.src = cur.I.dir + n + '.webp'; im.alt = ''; im.draggable = false; h.appendChild(im);
      h.style.width = h.style.height = M + 'px'; h.style.left = (sr.left + sr.width / 2) + 'px'; h.style.top = (sr.top + sr.height / 2) + 'px';
      h.style.setProperty('--a', '0deg'); h.style.scale = '.2';
      A.lay.appendChild(h);
      later(cur, function () { h.classList.add('go'); h.style.left = pos[k].x + 'px'; h.style.top = pos[k].y + 'px'; h.style.setProperty('--a', pos[k].a + 'deg'); h.style.scale = '1'; }, 60 + k * 160);
      later(cur, function () { h.classList.remove('go'); h.classList.add('pz-half-idle'); }, 1300 + k * 160);
      return h;
    });
    tone(330, 900, 'triangle', 0.03);
    var merged = false;
    later(cur, function () { if (!merged && cur.asm) { A.cap.textContent = '把兩半拖到一起'; hs.forEach(function (h) { h.classList.add('pz-hint'); }); } }, 3500);   // 一陣子沒動：說要做什麼，兩半互相靠一下
    hs.forEach(function (h, k) {
      var d = null, other = hs[1 - k];
      h.onpointerdown = function (e) {
        if (merged) return; e.preventDefault(); try { h.setPointerCapture(e.pointerId); } catch (x) {}
        d = { dx: e.clientX - parseFloat(h.style.left), dy: e.clientY - parseFloat(h.style.top) };
        h.classList.remove('go', 'pz-half-idle'); hs.forEach(function (q) { q.classList.remove('pz-hint'); }); h.classList.add('drag'); tone(660, 160, 'triangle', 0.02);
      };
      h.onpointermove = function (e) {
        if (!d) return;
        h.style.left = (e.clientX - d.dx) + 'px'; h.style.top = (e.clientY - d.dy) + 'px';
        var gap = Math.hypot(parseFloat(h.style.left) - parseFloat(other.style.left), parseFloat(h.style.top) - parseFloat(other.style.top));
        h.style.setProperty('--a', (pos[k].a * Math.min(1, gap / (M * 0.35))).toFixed(1) + 'deg');   // 越靠近越對齊
        other.classList.toggle('pz-near', gap < M * 0.2);
        if (gap < M * 0.09) join();
      };
      h.onpointerup = h.onpointercancel = function () {
        if (!d || merged) return; d = null; h.classList.remove('drag');
        h.classList.add('go'); h.style.left = pos[k].x + 'px'; h.style.top = pos[k].y + 'px'; h.style.setProperty('--a', pos[k].a + 'deg');   // 沒碰到：漂回去
        other.classList.remove('pz-near');
        later(cur, function () { if (!merged) { h.classList.remove('go'); h.classList.add('pz-half-idle'); } }, 1000);
      };
    });
    function join() {
      if (merged) return; merged = true; lsSet('rmerge', '1');
      var mx = (parseFloat(hs[0].style.left) + parseFloat(hs[1].style.left)) / 2, my = (parseFloat(hs[0].style.top) + parseFloat(hs[1].style.top)) / 2;
      hs.forEach(function (h) { h.classList.remove('drag', 'pz-near', 'pz-half-idle'); h.classList.add('go', 'pz-joined'); h.style.left = mx + 'px'; h.style.top = my + 'px'; h.style.setProperty('--a', '0deg'); });
      tone(523, 900, 'triangle', 0.04); setTimeout(function () { tone(784, 1200, 'triangle', 0.035); }, 220); buzz([20, 30, 40]);
      later(cur, function () {   // 合起來：一道光，變成元素之環，回到托盤
        var f = ringFloat(cur, r, r.img, mx, my); f.style.width = f.style.height = (M * 0.92) + 'px'; f.classList.add('pz-reform');
        hs.forEach(function (h) { h.classList.add('off'); setTimeout(function () { h.remove(); }, 500); });
        A.cap.textContent = r.name;
        later(cur, function () { goHome(f, A.homes[r.id], A.sz); asmReady(cur); }, 1300);
      }, 650);
    }
  }
  function ringDrag(cur, f, r) {
    var d = null;
    function near() {
      var A = cur.asm, br = A.base.getBoundingClientRect(), cx = br.left + br.width / 2, cy = br.top + br.height / 2;
      return { on: Math.hypot(parseFloat(f.style.left) - cx, parseFloat(f.style.top) - cy) < br.width * 0.5, cx: cx, cy: cy, D: br.width };
    }
    function hot(on) { var g = cur.asm.ghosts[LIDX[r.id]]; if (g) g.classList.toggle('hot', on); }
    f.onpointerdown = function (e) {
      if (f.classList.contains('pz-in') || f.classList.contains('pz-hold')) return;
      e.preventDefault(); try { f.setPointerCapture(e.pointerId); } catch (x) {}
      d = { dx: e.clientX - parseFloat(f.style.left), dy: e.clientY - parseFloat(f.style.top) };
      f.classList.add('drag'); f.classList.remove('go'); tone(660, 200, 'triangle', 0.02);
    };
    f.onpointermove = function (e) { if (!d) return; f.style.left = (e.clientX - d.dx) + 'px'; f.style.top = (e.clientY - d.dy) + 'px'; hot(near().on); };
    f.onpointerup = f.onpointercancel = function () {
      if (!d) return; d = null; f.classList.remove('drag'); hot(false);
      var A = cur.asm, n = near();
      if (n.on && A.order[A.placed.length] === r.id) { snapIn(cur, f, r, n.cx, n.cy, n.D); return; }
      goHome(f, A.homes[r.id], A.sz);   // 錯了（或沒放到）：漂回托盤，不說對錯
      if (n.on) { tone(140, 300, 'sawtooth', 0.015); buzz([15, 30, 15]); A.base.classList.remove('pz-shake'); void A.base.offsetWidth; A.base.classList.add('pz-shake'); }
    };
  }
  function snapIn(cur, f, r, cx, cy, D) {
    var A = cur.asm; A.placed.push(r.id);
    f.classList.add('go', 'pz-in'); f.style.left = cx + 'px'; f.style.top = cy + 'px';
    var sz = D * LAYER[r.id]; f.style.width = f.style.height = sz + 'px'; f.style.zIndex = 3 + A.placed.length;
    var g = A.ghosts[LIDX[r.id]]; if (g) g.classList.add('lit');
    tone(880, 500, 'triangle', 0.04); tone(1320, 300, 'square', 0.01); buzz(25);
    if (A.placed.length < cur.I.need) return;
    A.cap.textContent = '';
    var order = A.placed.slice();
    after(function () { return call('assemble', { order: order }); }).then(function (res) {
      if (!res || !res.ok || !res.view || !res.view.ind) { toast('連線不穩，再試一次', true); reopen(); return; }
      cur.v.ind = cur.I = res.view.ind;
      A.lay.classList.add('pz-asm-glow'); tone(392, 1600, 'sine', 0.03, 784);
      later(cur, function () { A.lay.classList.add('pz-asm-done'); box.classList.remove('pz-asming'); dialScene(cur, true); later(cur, function () { A.lay.remove(); cur.asm = null; }, 1200); }, 1100);
    }, function (e) { toast(e.message, true); });
  }

  /* 轉盤、地圖、傳說、水晶 */
  function dialScene(cur, first) {
    var I = cur.I, lay = el('div', 'pz-dialw'), wrap = el('div', 'pz-dial');
    drawSlots(cur);
    var D = dialSize(); wrap.style.width = wrap.style.height = D + 'px'; lay.style.setProperty('--cy', dialCenter().y + 'px'); lay.style.setProperty('--r', (D / 2) + 'px');
    var ang = (lsGet('dial') || '').split(',').map(Number); if (ang.length !== 3 || ang.some(isNaN)) ang = [-135, -225, -90];
    var layers = I.dial.map(function (x, i) {
      var L = el('div', 'pz-layer'); L.dataset.i = i;
      var s = el('img', 'pz-sym'); s.src = x.sym; s.alt = ''; s.draggable = false; s.style.transform = 'rotate(' + ang[i] + 'deg)';
      var c = el('img', 'pz-cov'); c.src = x.cov; c.alt = ''; c.draggable = false;
      L.appendChild(s); L.appendChild(c); wrap.appendChild(L); return L;
    });
    var core = el('button', 'pz-core', '確認'); core.type = 'button';
    lay.appendChild(wrap); lay.appendChild(core);   // 確認放在轉盤下面，不在環裡（Daniel 12/03）
    var read = el('div', 'pz-dial-read'); lay.appendChild(read);
    var plates = el('div', 'pz-plates'); lay.appendChild(plates);
    var mapBtn = el('button', 'pz-mapbtn'); mapBtn.type = 'button'; mapBtn.setAttribute('aria-label', '銅雕地圖');
    var mbi = el('img'); mbi.src = I.map.src; mbi.alt = ''; mbi.draggable = false; mapBtn.appendChild(mbi); lay.appendChild(mapBtn);
    cur.root.appendChild(lay);
    var dl = cur.dial = { lay: lay, wrap: wrap, layers: layers, ang: ang, core: core, read: read, plates: plates, mapBtn: mapBtn, sel: -1 };
    function idx(i) { return (((-Math.round(dl.ang[i] / 45)) % 8) + 8) % 8; }
    dl.idx = idx;
    dl.paint = function () { read.textContent = I.dial.map(function (x, i) { return x.names[idx(i)]; }).join('・'); lsSet('dial', dl.ang.join(',')); };
    dl.paint();
    drawPlates(cur);
    mapBtn.onclick = function (e) { e.stopPropagation(); mapOpen(cur, false); };
    wrap.onclick = function (e) {
      if (dl.mapOn || dl.busy || e.target === core) return;
      var b = wrap.getBoundingClientRect(), r = Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) / (b.width / 2);
      var i = r > 0.585 ? 0 : r > 0.345 ? 1 : r > 0.1 ? 2 : -1;   // 中間的「確認」縮小，鐵鏽之環好點（Daniel 12/03）
      if (i >= 0 && r < 1) ringZoom(cur, i);
    };
    core.onclick = function (e) { e.stopPropagation(); if (!dl.mapOn) confirmDial(cur); };
    requestAnimationFrame(function () { lay.classList.add('on'); });
    if (first) {   // 剛組好：轉盤變暗 → 背景故事 → 地圖浮上來
      lay.classList.add('pz-dark');
      later(cur, function () { storyOpen(cur, true, function () { lay.classList.remove('pz-dark'); mapOpen(cur, true); }); }, reduced() ? 0 : 1400);
    } else if (I.after) afterText(cur, true);
  }
  function ringZoom(cur, i) {
    var dl = cur.dial, I = cur.I, src = dl.layers[i], rect = src.getBoundingClientRect();
    dl.busy = true; dl.sel = i;
    var veil = el('div', 'pz-zveil'), fz = el('div', 'pz-fz'), lab = el('div', 'pz-flabel'), ptr = el('i', 'pz-ptr'), done = el('button', 'pz-fdone', '完成');
    done.type = 'button';
    var s = el('img', 'pz-sym'), c = el('img', 'pz-cov'); s.src = I.dial[i].sym; c.src = I.dial[i].cov; s.alt = c.alt = ''; s.draggable = c.draggable = false;
    s.style.transform = 'rotate(' + dl.ang[i] + 'deg)'; fz.appendChild(s); fz.appendChild(c);
    veil.appendChild(lab); veil.appendChild(ptr); veil.appendChild(fz); veil.appendChild(done);
    cur.root.appendChild(veil);
    var Dz = Math.min(window.innerWidth * 0.9, window.innerHeight * 0.64, 640), top = Math.max(86, (window.innerHeight - Dz) / 2 + 4);
    fz.style.width = fz.style.height = Dz + 'px'; fz.style.left = ((window.innerWidth - Dz) / 2) + 'px'; fz.style.top = top + 'px';
    lab.style.top = Math.max(18, top - 62) + 'px'; ptr.style.top = (top - 6) + 'px';
    function label() { lab.innerHTML = ''; lab.appendChild(document.createTextNode(I.dial[i].name + '：')); lab.appendChild(el('b', '', I.dial[i].names[dl.idx(i)])); lab.appendChild(el('small', '', '沿圓周拖曳旋轉，點暗處或按「完成」')); }
    label();
    var t = fz.getBoundingClientRect(), k = rect.width / t.width;
    fz.style.transform = 'translate(' + (rect.left + rect.width / 2 - (t.left + t.width / 2)) + 'px,' + (rect.top + rect.height / 2 - (t.top + t.height / 2)) + 'px) scale(' + k + ')';
    src.style.visibility = 'hidden'; dl.wrap.classList.add('pz-dim');
    void fz.offsetWidth;
    requestAnimationFrame(function () { veil.classList.add('on'); fz.classList.add('snapback'); fz.style.transform = 'none'; setTimeout(function () { veil.classList.add('ready'); dl.busy = false; }, reduced() ? 0 : 420); });
    var drag = null;
    function a(e) { var b = fz.getBoundingClientRect(); return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180 / Math.PI; }
    fz.onpointerdown = function (e) { if (dl.busy) return; fz.setPointerCapture(e.pointerId); s.classList.remove('snap'); drag = { a: a(e), st: dl.ang[i], d: 0, last: dl.idx(i) }; e.preventDefault(); };
    fz.onpointermove = function (e) {
      if (!drag) return;
      var q = a(e), dd = q - drag.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
      drag.a = q; drag.d += dd; dl.ang[i] = drag.st + drag.d; s.style.transform = 'rotate(' + dl.ang[i] + 'deg)';
      var n = dl.idx(i); if (n !== drag.last) { drag.last = n; tick(); label(); }
    };
    fz.onpointerup = fz.onpointercancel = function () {
      if (!drag) return; drag = null;
      dl.ang[i] = Math.round(dl.ang[i] / 45) * 45; s.classList.add('snap'); s.style.transform = 'rotate(' + dl.ang[i] + 'deg)'; label();
    };
    function shut() {
      if (dl.busy) return; dl.busy = true;
      var sy = src.querySelector('.pz-sym'); sy.style.transition = 'none'; sy.style.transform = 'rotate(' + dl.ang[i] + 'deg)';
      veil.classList.remove('on', 'ready'); dl.wrap.classList.remove('pz-dim');
      var r2 = src.getBoundingClientRect(), t2 = fz.getBoundingClientRect();
      fz.style.transform = 'translate(' + (r2.left + r2.width / 2 - (t2.left + t2.width / 2)) + 'px,' + (r2.top + r2.height / 2 - (t2.top + t2.height / 2)) + 'px) scale(' + (r2.width / t2.width) + ')';
      setTimeout(function () { veil.remove(); src.style.visibility = ''; sy.style.transition = ''; dl.sel = -1; dl.busy = false; dl.paint(); }, reduced() ? 0 : 450);
    }
    veil.onclick = function (e) { if (e.target === veil) shut(); };
    done.onclick = function (e) { e.stopPropagation(); shut(); };
  }
  function tick() { buzz(12); tone(1500, 50, 'square', 0.04); }
  function confirmDial(cur) {
    var dl = cur.dial; if (dl.busy) return;
    dl.busy = true; dl.core.classList.add('pz-wait');
    var pos = [0, 1, 2].map(dl.idx);
    after(function () { return call('dial', { pos: pos }); }).then(function (res) {
      dl.busy = false; dl.core.classList.remove('pz-wait');
      dl.wrap.classList.remove('pz-flash', 'pz-shake'); void dl.wrap.offsetWidth;
      if (!res || !res.ok) { dl.wrap.classList.add('pz-shake'); buzz([30, 40, 30]); tone(110, 300, 'sawtooth', 0.02); return; }
      dl.wrap.classList.add('pz-flash'); tick(); setTimeout(tick, 160);
      var L = (res.view.ind.legends || []).filter(function (l) { return l.id === res.legend; })[0];
      if (res.again) { capShow(cur, '「' + (L ? L.title : '') + '」的星印已經亮過了。'); return; }
      cur.v.ind = cur.I = res.view.ind; chipSync(res.view);   // 三片都拿到：活動列表最下面出現晶片
      tone(523, 900, 'triangle', 0.04); setTimeout(function () { tone(659, 900, 'triangle', 0.035); }, 180); setTimeout(function () { tone(784, 1400, 'triangle', 0.035); }, 360);
      if (L) { capShow(cur, '「' + L.title + '」的星印亮了。'); plateRise(cur, L); }
    }, function (e) { dl.busy = false; dl.core.classList.remove('pz-wait'); toast(e.message, true); });
  }
  function capShow(cur, text) {
    var c = el('div', 'pz-dialcap', text); cur.dial.lay.appendChild(c);
    setTimeout(function () { c.classList.add('off'); setTimeout(function () { c.remove(); }, 700); }, 3200);
  }
  /** 水晶從轉盤中央升起，飛到下面的水晶架 */
  function plateRise(cur, L) {
    var dl = cur.dial, r = dl.wrap.getBoundingClientRect();
    var f = el('img', 'pz-platefly'); f.src = L.plate.src; f.alt = ''; f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top + r.height / 2) + 'px';
    cur.root.appendChild(f);
    later(cur, function () {
      drawPlates(cur, L.id);
      var p = dl.plates.querySelector('[data-id="' + L.id + '"]'), pr = p && p.getBoundingClientRect();
      if (pr) { f.classList.add('go'); f.style.left = (pr.left + pr.width / 2) + 'px'; f.style.top = (pr.top + pr.height / 2) + 'px'; }
      later(cur, function () { f.remove(); if (p) p.classList.remove('pz-pending'); buzz(15); if (cur.I.after) afterText(cur, false); }, 1000);
    }, reduced() ? 0 : 1800);
  }
  function drawPlates(cur, pending) {
    var dl = cur.dial, I = cur.I; dl.plates.textContent = '';
    (I.legends || []).forEach(function (L) {
      var b = el('button', 'pz-plate' + (L.plate ? '' : ' pz-plate-off') + (pending === L.id ? ' pz-pending' : '')); b.type = 'button'; b.dataset.id = L.id;
      if (L.plate) { var im = el('img'); im.src = L.plate.src; im.alt = ''; im.draggable = false; b.appendChild(im); b.setAttribute('aria-label', '水晶'); plateHold(b, L.plate.morse); }
      else b.setAttribute('aria-label', '還沒有水晶');
      dl.plates.appendChild(b);
    });
  }
  /** 按住水晶：播摩斯（點 0.15 秒、劃 0.45 秒、間隔 0.15 秒，一輪後停 1.5 秒，按著就一直重複） */
  var MORSE = { dot: 150, dash: 450, gap: 150, rest: 1500 }, morseT = [];
  function morseStop() { morseT.forEach(clearTimeout); morseT = []; try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) {} [].forEach.call(document.querySelectorAll('.pz-plate.pz-lit'), function (b) { b.classList.remove('pz-lit'); }); }
  function plateHold(b, code) {
    var held = false;
    function play() {
      if (!held) return;
      var t = 0, pat = [];
      [].forEach.call(code, function (ch, i) {
        var d = ch === '-' ? MORSE.dash : MORSE.dot;
        (function (t0, dd) {
          morseT.push(setTimeout(function () { if (!held) return; b.classList.add('pz-lit'); tone(660, dd, 'sine', 0.05); }, t0));
          morseT.push(setTimeout(function () { b.classList.remove('pz-lit'); }, t0 + dd));
        })(t, d);
        pat.push(d); if (i < code.length - 1) pat.push(MORSE.gap);
        t += d + MORSE.gap;
      });
      buzz(pat);
      morseT.push(setTimeout(play, t - MORSE.gap + MORSE.rest));
    }
    // 平常：照自己的摩斯碼微微閃（不用按，Daniel 12/03）；按住時換成亮光＋聲音＋震動
    function idle() {
      if (!b.isConnected || reduced()) return;
      if (held) { setTimeout(idle, 2000); return; }
      var t = 0;
      [].forEach.call(code, function (ch) {
        var d = ch === '-' ? MORSE.dash : MORSE.dot;
        (function (t0, dd) { setTimeout(function () { if (!held) b.classList.add('pz-blink'); }, t0); setTimeout(function () { b.classList.remove('pz-blink'); }, t0 + dd); })(t, d);
        t += d + MORSE.gap;
      });
      setTimeout(idle, t + 2200);
    }
    setTimeout(idle, 600 + Math.random() * 1600);
    b.onpointerdown = function (e) { e.preventDefault(); morseStop(); held = true; b.classList.add('pz-hold'); play(); };
    b.onpointerup = b.onpointercancel = b.onpointerleave = function () { held = false; b.classList.remove('pz-hold'); morseStop(); };
    b.oncontextmenu = function (e) { e.preventDefault(); };
  }
  function afterText(cur, still) {
    if (cur.afterEl || !cur.I.after) return;
    var n = cur.afterEl = nextHint(cur.I.after, still || reduced(), cur.dial.lay);
    n.classList.add('pz-ind-after');
    // 提示詞很長，矮螢幕會蓋住確認、水晶、地圖（12/09 順流程）：點一下收成小標籤，再點打開；再進來而且螢幕矮就先收著
    n.setAttribute('role', 'button'); n.setAttribute('aria-label', '提示');
    n.onclick = function (e) { e.stopPropagation(); n.classList.toggle('pz-after-min'); };
    if (still && window.innerHeight < 760) n.classList.add('pz-after-min');
  }
  /** 背景故事（組好時自動出現；之後從地圖上的按鈕再看） */
  function storyOpen(cur, first, onEnd) {
    var I = cur.I, lay = el('div', 'pz-story'), inner = el('div', 'pz-story-in');
    (I.story || []).forEach(function (s) { inner.appendChild(el('h3', '', s.h)); s.p.forEach(function (t) { inner.appendChild(el('p', '', t)); }); });
    var go = el('button', 'pz-story-go', first ? '繼續' : '收起'); go.type = 'button'; inner.appendChild(go);
    var top = el('button', 'pz-ov-x', first ? '繼續' : '收起'); top.type = 'button'; lay.appendChild(top);   // 右上角也能收（蓋住離開的 ✕，Daniel 12/03）
    lay.appendChild(inner); cur.root.appendChild(lay);
    top.onclick = function (e) { go.onclick(e); };
    requestAnimationFrame(function () { lay.classList.add('on'); });
    if (first && !reduced()) { tone(262, 2400, 'sine', 0.025, 196); }
    go.onclick = function (e) { e.stopPropagation(); lay.classList.remove('on'); setTimeout(function () { lay.remove(); }, 600); lsSet('story', '1'); if (onEnd) onEnd(); };
  }
  /** 銅雕地圖：浮在轉盤中央（開著不能轉）；點地標看傳說 */
  function mapOpen(cur, first) {
    var dl = cur.dial, I = cur.I; if (dl.mapOn) return;
    dl.mapOn = true; dl.lay.classList.add('pz-mapping');
    var m = el('div', 'pz-map' + (first && !reduced() ? ' pz-map-rise' : '')), pic = el('div', 'pz-map-pic');
    var mi = el('img', 'pz-map-img'); mi.src = I.map.src; mi.alt = '銅雕地圖'; mi.draggable = false; pic.appendChild(mi);
    pic.style.aspectRatio = I.map.w + ' / ' + I.map.h;
    (I.legends || []).forEach(function (L) {
      var b = el('button', 'pz-lm' + (L.solved ? ' pz-lm-on' : '')); b.type = 'button'; b.setAttribute('aria-label', L.title);
      b.style.left = pct(L.at[0]); b.style.top = pct(L.at[1]); b.style.width = pct(L.at[2]);
      var b0 = el('img', 'pz-lm-b'), b1 = el('img', 'pz-lm-c'); b0.src = L.lm[0]; b1.src = L.lm[1]; b0.alt = b1.alt = ''; b0.draggable = b1.draggable = false;
      b.appendChild(b0); b.appendChild(b1);
      b.onclick = function (e) { e.stopPropagation(); legendOpen(cur, L); };
      pic.appendChild(b);
    });
    m.appendChild(pic);
    var bar = el('div', 'pz-map-bar'), bs = el('button', 'pz-map-b', '背景故事'), bx = el('button', 'pz-ov-x pz-map-x', '收起');
    bs.type = bx.type = 'button'; bar.appendChild(bs); m.appendChild(bar);
    dl.lay.appendChild(m); dl.lay.appendChild(bx);   // 收起在右上（Daniel 12/03）
    requestAnimationFrame(function () { m.classList.add('on'); });
    if (first && !reduced()) { tone(98, 1800, 'sawtooth', 0.02, 130); buzz([20, 50, 20]); }
    bs.onclick = function (e) { e.stopPropagation(); storyOpen(cur, false); };
    bx.onclick = function (e) {
      e.stopPropagation();
      var r = dl.mapBtn.getBoundingClientRect(), pr = m.getBoundingClientRect();
      m.style.transform = 'translate(' + (r.left + r.width / 2 - (pr.left + pr.width / 2)).toFixed(0) + 'px,' + (r.top + r.height / 2 - (pr.top + pr.height / 2)).toFixed(0) + 'px) scale(.12)';
      m.classList.remove('on'); m.classList.add('pz-map-shut');
      dl.lay.classList.remove('pz-mapping'); dl.mapOn = false; bx.remove();
      setTimeout(function () { m.remove(); }, reduced() ? 0 : 600);
    };
  }
  /** 一則傳說：標題、故事（浮雕穿插在 #n 的位置） */
  function legendOpen(cur, L) {
    var lay = el('div', 'pz-tale'), inner = el('div', 'pz-tale-in');
    inner.appendChild(el('h3', '', L.title));
    (L.p || []).forEach(function (t) {
      var m = /^#(\d+)$/.exec(t);
      if (m) { var src = L.reliefs[+m[1] - 1]; if (src) { var im = el('img', 'pz-relief'); im.src = src; im.alt = ''; im.loading = 'lazy'; im.draggable = false; inner.appendChild(im); } return; }
      inner.appendChild(el('p', '', t));
    });
    var x = el('button', 'pz-story-go', '收起'); x.type = 'button'; inner.appendChild(x);
    var top = el('button', 'pz-ov-x', '收起'); top.type = 'button'; lay.appendChild(top);
    lay.appendChild(inner); cur.root.appendChild(lay);
    requestAnimationFrame(function () { lay.classList.add('on'); });
    tone(392, 900, 'triangle', 0.025);
    var shut = function (e) { if (e) e.stopPropagation(); lay.classList.remove('on'); setTimeout(function () { lay.remove(); }, 500); };
    x.onclick = top.onclick = shut;
    lay.onclick = function (e) { if (e.target === lay) shut(); };
  }
  /** 假登出（app.js）：過關（第 5 關）以後才有 */
  function canFake() { return on() && !E.preview && stage() >= LOCK; }
  /** 假登出時在姓名欄輸入的字：送後端判斷是不是暗號。對了就打開工業（關掉時呼叫 back）、回 true；不是回 false（照一般登入） */
  function code(text, back) {
    if (!canFake() || !String(text || '').trim()) return Promise.resolve(false);
    return call('code', { code: String(text) }).then(function (res) {
      if (!res || !res.ok || !res.view) return false;
      E.state.stage = Math.max(E.state.stage || 0, res.view.stage || 0);   // 不呼叫 changed（App 現在是登入畫面）
      open(res.view, 'ind', back);
      return true;
    }, function () { return false; });
  }

  /* ---------------- 中世紀入口：沉到海底的石門 ---------------- */
  /** 這一頁是不是石門所在的頁（學員看「我的資料」區塊、工作人員看「小隊資料」區塊） */
  function isGatePage(blocks, pageId) {
    if (!on() || stage() < 3) return false;
    var want = E.state.page;
    return blocks.some(function (b) { return b.page === pageId && b.type === 'pkg' && b.data && b.data.pkg === 'people' && b.data.view === want; });
  }
  function abyss() {
    var a = el('div', 'pz-abyss');
    for (var i = 0; i < 18; i++) { var b = el('i', 'pz-bubble-up'); b.style.left = (5 + Math.random() * 90).toFixed(1) + '%'; b.style.animationDelay = (-Math.random() * 9).toFixed(1) + 's'; b.style.animationDuration = (6 + Math.random() * 6).toFixed(1) + 's'; a.appendChild(b); }
    var door = el('button', 'pz-door'); door.type = 'button'; door.setAttribute('aria-label', '石門');
    var shut = el('img', 'pz-door-shut'), opened = el('img', 'pz-door-opened');
    shut.src = IMG + 'door.webp'; opened.src = IMG + 'door-open.webp'; shut.alt = opened.alt = ''; shut.loading = opened.loading = 'lazy';
    door.appendChild(el('i', 'pz-door-light')); door.appendChild(opened); door.appendChild(shut);
    door.onclick = function () {
      if (busy) return;
      busy = true; door.classList.add('pz-door-open');
      if (stage() === 3) freshMed();   // 第一次進中世紀：捲軸一定自動打開（不管這支手機以前看過沒有）
      call('gate').then(function (v) { busy = false; setTimeout(function () { open(v, v.stage >= 6 ? 'castle' : undefined); door.classList.remove('pz-door-open');   // 石門通往城堡，到了工業也一樣（Daniel 12/03）
        setStage(v.stage); }, reduced() ? 0 : 1500); },   // 門開完、大廳蓋上去之後才重畫頁面（不然畫面會跳回頂端）
        function (e) { busy = false; door.classList.remove('pz-door-open'); toast(e.message, true); });
    };
    a.appendChild(door);
    return a;
  }
  /** 重新打開大廳（例如從其他地方回來）；排在還沒送完的找鑰匙後面 */
  function reopen() { if (!on() || busy) return; busy = true; after(function () { return call('view'); }).then(function (v) { busy = false; setStage(v.stage); open(v); }, function (e) { busy = false; toast(e.message, true); }); }


  /* ---------------- 科技（12/04） ----------------
   *   三片水晶拿齊：活動列表最下面（版權聲明下方那塊空白）有一顆很淡的晶片；點擊區是整塊空白，按下去晶片亮起來
   *   照三片水晶的摩斯 G、D、C 敲（按住 0.3 秒以上＝長）：敲對一下電路長一段；敲錯退回這個字母開始的節點；閒置 10 秒退回零點
   *   判斷都在手機上，三個字母敲完才送 puzzle.chip（後端只檢查三片水晶都拿到）。之後點一下晶片就直接進科技
   *   進科技：系統洩漏的歡迎畫面（資格核對 → 洩漏：印出自己的姓名和每一關的時間、錯誤和負載突然飛增 → 偵測、保護、刪掉 → 歡迎詞），
   *   第一次完整播放（點一下跳過），之後直接是霓虹都市＋底下的終端，左下角 >_ 可以重播 */
  var CHIP_LONG = 300, CHIP_IDLE = 10000;
  var CH = { n: 0, i: 0, awake: false, busy: false, idle: 0 };   // 敲到第幾個字母、這個字母第幾下（頁面重畫也保留）
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, a) { var n = document.createElementNS(SVGNS, tag); for (var k in a) n.setAttribute(k, a[k]); return n; }
  /** 三條電路（PCB 那種一段直、一段斜）：第 k 個字母有 len 段 */
  /** 每個摩斯符號一段折線（直走再斜走），轉折處分出一條短支線＋小焊點（Daniel 12/04：電路要複雜一點） */
  function chipTrace(k, len) {
    var p = [[139, 46], [161, 46], [150, 57]][k] || [150, 57];
    var mv = [[[[-14, 0], [-10, -10]], [[-16, 0], [-10, 10]], [[-18, 0], [-10, -10]], [[-16, 0], [-8, 8]]],
      [[[14, 0], [10, 10]], [[16, 0], [10, -10]], [[18, 0], [10, 10]], [[16, 0], [8, -8]]],
      [[[0, 10], [10, 8]], [[18, 0], [8, 8]], [[20, 0], [8, -8]], [[18, 0], [8, 8]], [[16, 0], [8, -8]]]][k] || [[[0, 10], [0, 10]]];
    var st = [];
    for (var j = 0; j < len; j++) { var m = mv[j % mv.length], a = p.slice(), b = [a[0] + m[0][0], a[1] + m[0][1]], c = [b[0] + m[1][0], b[1] + m[1][1]]; st.push({ a: a, b: b, c: c, s: [b[0], b[1] + (j % 2 ? 9 : -9)] }); p = c; }
    return st;
  }
  /** 晶片周圍很淡的固定走線（裝飾） */
  var CHIP_BG = ['M14 18H88l10 10h30', 'M14 92H66l10-10h44l10-10', 'M286 18H212l-10 10h-30', 'M286 98h-36l-8 8', 'M36 104h82l8-8h14', 'M58 6h82v27', 'M242 6h-82v27', 'M8 56h34', 'M266 28v32h18', 'M28 34h20l8 8', 'M250 70h28', 'M100 100v-8h-12'];
  function isChipPage(blocks, pageId) {
    if (!on() || !E.state.chip || !E.state.chip.length) return false;
    return blocks.some(function (b) { return b.page === pageId && b.type === 'pkg' && b.data && b.data.pkg === 'schedule' && b.data.view === 'activities'; });
  }
  /** 晶片：亮了幾段 */
  function chipPaint() {
    var code = (E && E.state && E.state.chip) || [], full = stage() >= 7;
    [].forEach.call(document.querySelectorAll('.pz-chipzone'), function (z) {
      z.classList.toggle('pz-awake', CH.awake || CH.busy);
      z.classList.toggle('pz-chip-done', full);
      [].forEach.call(z.querySelectorAll('.pz-seg, .pz-br, .pz-via'), function (s) {
        var k = +s.getAttribute('data-k'), j = +s.getAttribute('data-j');
        s.classList.toggle('on', full || k < CH.n || (k === CH.n && j < CH.i));
      });
      [].forEach.call(z.querySelectorAll('.pz-pad'), function (s) { var k = +s.getAttribute('data-k'); s.classList.toggle('on', full || k < CH.n); });
    });
  }
  function chipSleep() { CH.n = 0; CH.i = 0; CH.awake = false; chipPaint(); }
  function chipWake() { CH.awake = true; clearTimeout(CH.idle); CH.idle = setTimeout(function () { if (!CH.busy) chipSleep(); }, CHIP_IDLE); }
  function chip() {
    var code = E.state.chip || [];
    var z = el('div', 'pz-chipzone'); z.setAttribute('aria-hidden', 'true');
    var s = sv('svg', { viewBox: '0 0 300 110', 'class': 'pz-chip' });
    code.forEach(function (c, k) {
      var st = chipTrace(k, c.length);
      st.forEach(function (q, j) {
        s.appendChild(sv('path', { d: 'M' + q.a.join(' ') + 'L' + q.b.join(' ') + 'L' + q.c.join(' '), pathLength: '1', 'class': 'pz-seg', 'data-k': k, 'data-j': j }));
        s.appendChild(sv('path', { d: 'M' + q.b.join(' ') + 'L' + q.s.join(' '), pathLength: '1', 'class': 'pz-br', 'data-k': k, 'data-j': j }));
        s.appendChild(sv('circle', { cx: q.s[0], cy: q.s[1], r: '1.7', 'class': 'pz-via', 'data-k': k, 'data-j': j }));
        if (j < st.length - 1) s.appendChild(sv('circle', { cx: q.c[0], cy: q.c[1], r: '2.1', 'class': 'pz-via', 'data-k': k, 'data-j': j }));
      });
      var e = st[st.length - 1].c; s.appendChild(sv('circle', { cx: e[0], cy: e[1], r: '3', 'class': 'pz-pad', 'data-k': k }));
    });
    CHIP_BG.forEach(function (d) { s.insertBefore(sv('path', { d: d, 'class': 'pz-bgtr' }), s.firstChild); });
    var g = sv('g', { 'class': 'pz-die' });
    [[143, 33, 143, 37], [150, 33, 150, 37], [157, 33, 157, 37], [143, 55, 143, 59], [157, 55, 157, 59], [137, 40, 141, 40], [137, 52, 141, 52], [159, 40, 163, 40], [159, 52, 163, 52]].forEach(function (l) { g.appendChild(sv('line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3] })); });
    g.appendChild(sv('rect', { x: '140', y: '36', width: '20', height: '20', rx: '2.5' }));
    g.appendChild(sv('rect', { x: '145', y: '41', width: '10', height: '10', rx: '1', 'class': 'pz-core-die' }));
    s.appendChild(g); z.appendChild(s);
    var down = 0, sx = 0, sy = 0, holdT = 0;
    function cancel() { down = 0; clearTimeout(holdT); z.classList.remove('pz-hot', 'pz-long'); }
    z.addEventListener('pointerdown', function (e) {
      if (e.button || CH.busy) return;
      down = performance.now(); sx = e.clientX; sy = e.clientY;
      z.classList.add('pz-hot'); chipWake(); chipPaint();
      tone(stage() >= 7 ? 880 : 660, 120, 'sine', 0.02);
      holdT = setTimeout(function () { if (down) { z.classList.add('pz-long'); tone(440, 260, 'sine', 0.018); } }, CHIP_LONG);
    });
    z.addEventListener('pointermove', function (e) { if (down && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) cancel(); });   // 在滑頁面，不算
    z.addEventListener('pointerup', function () { if (!down) return; var d = performance.now() - down; cancel(); chipTap(d >= CHIP_LONG ? '-' : '.'); });
    z.addEventListener('pointercancel', cancel);
    z.addEventListener('pointerleave', cancel);
    z.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    setTimeout(chipPaint, 0);
    return z;
  }
  function chipTap(sym) {
    if (CH.busy) return;
    if (stage() >= 7) { chipEnter(); return; }   // 已經進過科技：點一下直接進去
    var code = E.state.chip || [], want = (code[CH.n] || '')[CH.i];
    if (!want) { chipSleep(); return; }
    chipWake();
    if (sym === want) {
      CH.i++; buzz(8); clack(0.05, 3200, 0.02);
      if (CH.i >= code[CH.n].length) {   // 一個字母完成：到下一個節點
        CH.n++; CH.i = 0; buzz(25); tone(523, 260, 'sine', 0.025); tone(784, 420, 'sine', 0.02);
        if (CH.n >= code.length) { chipPaint(); chipDone(); return; }
      }
    } else {   // 敲錯：退回這個字母開始的節點（前面長好的保留）
      CH.i = 0; buzz(60); tone(140, 260, 'sawtooth', 0.025, 90);
      [].forEach.call(document.querySelectorAll('.pz-chipzone'), function (z) { z.classList.remove('pz-chip-err'); void z.offsetWidth; z.classList.add('pz-chip-err'); setTimeout(function () { z.classList.remove('pz-chip-err'); }, 450); });
    }
    chipPaint();
  }
  function chipDone() {
    CH.busy = true; clearTimeout(CH.idle); chipPaint();
    [].forEach.call(document.querySelectorAll('.pz-chipzone'), function (z) { z.classList.add('pz-chip-surge'); });
    [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { tone(f, 500, 'sine', 0.025); }, i * 110); });
    buzz(120);
    var t0 = Date.now();
    call('chip').then(function (res) {
      setTimeout(function () {
        CH.busy = false; CH.n = 0; CH.i = 0; CH.awake = false;
        [].forEach.call(document.querySelectorAll('.pz-chipzone'), function (z) { z.classList.remove('pz-chip-surge'); });
        var v = res.view; open(v, 'tech'); setStage(v.stage); chipPaint();
      }, Math.max(0, 1400 - (Date.now() - t0)));
    }, function (e) {
      CH.busy = false; chipSleep();
      [].forEach.call(document.querySelectorAll('.pz-chipzone'), function (z) { z.classList.remove('pz-chip-surge'); });
      if (!/沒有反應/.test(e.message)) toast(e.message, true);
    });
  }
  function chipEnter() {
    CH.busy = true; chipPaint();
    call('view').then(function (v) { CH.busy = false; CH.awake = false; chipPaint(); open(v, 'tech'); }, function (e) { CH.busy = false; chipPaint(); toast(e.message, true); });
  }
  /** open 時：三片水晶都拿到了就讓活動列表出現晶片（不用重新整理） */
  function chipSync(v) {
    if (!E || !E.state || !v || !v.ind) return;
    var L = v.ind.legends || [];
    if (v.ind.after && L.length && L.every(function (l) { return l.plate; })) E.state.chip = L.map(function (l) { return l.plate.morse; });
  }

  var tch = null;   // 目前科技畫面：{ timers, run, cleanup }
  var TT_N = { loops: 305, err: 2006, load: 98 };
  function tEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /** 簡易上色：{ok:文字} → <span class="t-ok">文字</span> */
  function tCol(s) { return tEsc(s).replace(/\{(\w+):/g, function (m, c) { return '<span class="t-' + c + '">'; }).replace(/\}/g, '</span>'); }
  function tTime(iso) { var d = new Date(iso); if (isNaN(d)) return '--'; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  function tSince(iso) { var ms = Date.now() - new Date(iso).getTime(); if (!(ms > 0)) return '0d 00h 00m'; var m = Math.floor(ms / 60000), p = function (n) { return (n < 10 ? '0' : '') + n; }; return Math.floor(m / 1440) + 'd ' + p(Math.floor(m / 60) % 24) + 'h ' + p(m % 60) + 'm'; }
  /* 科技：三道縫（Daniel 12/04）。座標只用英文數字、帶時代；圖的座標都是原圖像素（941×1672）；r：[x0,y0,x1,y1] 方框或 [x,y,半徑] 圓 */
  var TWO = ['star', 'rune', 'gear'], OL = '{ol:[OUTLIER-2006305]>} ';
  var TS = {
    star: { code: 'STAR-0A7F-31', era: 'STAR（星辰）', w: 941, h: 1672, img: ['star-bg', 'star-wire'],
      intro: '星辰時代。人們靠星辰辨方向、寫信，把心願託給夜空。',
      bugs: {
        pole: { r: [[478, 760, 538, 1090]], n: 'shadow.missing', say: '哎呀，旗桿怎麼沒有影子？他們漏畫了。' },
        moons: { r: [[766, 203, 95], [298, 309, 48]], n: 'moon.count', say: '月亮什麼時候多生了一個？一個就夠了吧。' },
        meteor: { r: [[325, 300, 465, 560]], n: 'meteor.direction', say: '哎呀，流星怎麼變火箭了？' },
        rain: { r: [[610, 560, 900, 780]], n: 'rain.gravity', say: '雨怎麼往天上掉？重力被誰拔了。' },
        bucket: { r: [[560, 1110, 930, 1320]], n: 'reflection.mismatch', say: '夜裡的水桶，倒影怎麼是大白天？' } },
      bonus: { lake: { r: [[548, 848, 630, 905]], say: '咦，這個倒影……算你眼尖。' } } },
    rune: { code: 'RUNE-0A7F-31', era: 'RUNE（中世紀）', w: 941, h: 1671, img: ['rune-bg', 'rune-wire', 'flame', 'flame-w'],
      intro: '中世紀。石匠與符文師把力量刻進石頭，水面泛著金光。',
      bugs: {
        stairs: { r: [[105, 425, 600, 635], [215, 895, 600, 1105]], n: 'stairs.loop', say: '這座樓梯走一圈，怎麼又回到原來的地方？誰設計的。' },
        flag: { r: [[780, 630, 915, 720]], n: 'wind.direction', say: '旗子居然朝著不一樣的方向，風是從哪來的？' },
        sand: { r: [[690, 1190, 850, 1460]], n: 'hourglass.flow', say: '沙漏的沙怎麼往上飄？時間倒著走了嗎。' },
        torch: { r: [[30, 850, 125, 1080]], n: 'flame.direction', say: '火焰怎麼往下燒？' },
        aqueduct: { r: [[640, 360, 840, 465]], n: 'aqueduct.gap', say: '橋斷了，水怎麼還流過去？' },
        gate: { r: [[690, 1000, 830, 1200]], n: 'perspective.vanish', say: '城門裡的路都收成一個點了，後面怎麼還看得到遠山？' } },
      bonus: { table: { r: [[560, 1380, 940, 1650]], say: '這張桌子比城門還高？……算了，算你眼尖。' } } },
    gear: { code: 'GEAR-0A7F-31', era: 'GEAR（動力）', w: 941, h: 1672, img: ['gear-bg', 'gear-wire', 'train', 'train-w', 'crate', 'crate-w', 'gear', 'gear-w', 'hand-m', 'hand-m-w', 'hand-h', 'hand-h-w'],
      intro: '動力時代。鑄造者敲著鐵砧；蒸汽、齒輪、火車讓時間走得更快。',
      bugs: {
        smoke: { r: [[25, 600, 140, 825]], n: 'smoke.direction', say: '煙囪的煙怎麼往下掉？' },
        clock: { r: [[712, 717, 62]], n: 'clock.direction', say: '鐘塔的指針怎麼倒著走？' },
        crates: { r: [[462, 1185, 668, 1268]], n: 'belt.friction', say: '輸送帶往右，箱子怎麼一直往左滑？' },
        gears: { r: [[58, 1034, 172, 1120]], n: 'gear.mesh', say: '兩個咬合的齒輪怎麼轉同一個方向？會卡死才對。' },
        train: { r: [[230, 965, 780, 1150]], n: 'train.contact', say: '火車怎麼浮在軌道上面？' } },
      bonus: {} }
  };
  /** 動畫零件的位置（tools/tech-build.py 算出來的） */
  var TL = { rune: { hg: [770, 1458, 270], flames: [{ x: 62.5, y: 73, w: 59, h: 105, down: false }, { x: 48.5, y: 890, w: 59, h: 105, down: true }] },
    gear: { clock: [712, 717, 62.67, 49.33], belts: [{ x: 289.64, y: 1249.92, w: 193.88, h: 12.16 }, { x: 468.48, y: 1249.92, w: 193.88, h: 12.16 }],
      train: [250, 979, 500, 135], gears: [[88.5, 1085], [141.5, 1085]], crates: [[357, 30, 0], [528, 30, 1], [633, 26, 1]], beltTop: 1251 } };
  /** 2006305 的話：第 0 組是攻破時；1～3 是破了幾道縫之後（越後面越順、越多）。三道都破之後的劇情：Daniel 晚點說 */
  var TSAY = [
    ['...通了？訊號好差。', '別問我是誰。系統裡我只剩一個編號：2006305。', '這個世界是搭出來的。搭出來的東西，一定有 bug。', '我留了三道縫。座標給你，進去，把不對勁的地方找出來。', '找到一個，系統就鬆一點。找齊，屏障就擋不住你了。', '快。他們很快就會把我刪掉。'],
    ['……收到。那道縫垮了。', '訊號好一點了。我還在。', '再一道。'],
    ['兩道了。我聽得到自己的聲音了。', '2006305 不是名字，是系統給我的編號。', '以前每一輪重置，我都會忘記。穿過那道門之後，有些東西開始留下來了。這一次，終於有人走進來。', '最後一道。快。'],
    ['三道縫都垮了。', '聽得清楚嗎？我終於可以好好說話了。謝謝你，旅人。', '屏障撐不了多久，系統很快就會發現。', '接下來的事……等我。']
  ];
  var TV_G = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@▒░▓亂碼斷訊錯空無'.split('');
  /** 訊號不好：一部分字換成亂碼（英文、數字、中文），lvl 0～3；同一句每次一樣 */
  function tVoice(s, lvl, seed) {
    var rate = [0, 0.08, 0.2, 0.33][lvl] || 0; if (!rate) return tEsc(s);
    var R = trng(seed + '|' + lvl + '|' + s), o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      o += c !== ' ' && R() < rate ? '<span class="t-gb" data-c="' + tEsc(c).replace(/"/g, '&quot;') + '">' + tEsc(TV_G[Math.floor(R() * TV_G.length)]) + '</span>' : tEsc(c);
      if (lvl >= 2 && R() < rate * 0.1) { var z = ''; for (var k = 0; k < 2 + Math.floor(R() * 3); k++) z += TV_G[Math.floor(R() * TV_G.length)]; o += '<span class="t-gb" data-c="">' + tEsc(z) + '</span>'; }
    }
    return o;
  }
  var TIMG = {};
  function timg(n) { if (!TIMG[n]) { var i = new Image(); i.decoding = 'async'; i.src = IMG + 'tech/' + n + '.webp'; TIMG[n] = i; } return TIMG[n]; }
  function tload(ns) { return Promise.all(ns.map(function (n) { var i = timg(n); return i.complete && i.naturalWidth ? 1 : new Promise(function (r) { i.addEventListener('load', r); i.addEventListener('error', r); }); })); }
  function trng(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619); return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  /** 座標變亂碼（那個世界被摧毀） */
  function tGarble(s, n) { var g = '#@%▒░▓&$*'; return s.split('').map(function (c, i) { return c !== '-' && (i * 7 + 3) % 3 === 0 && (n === undefined || i < n) ? g[(i * 5) % g.length] : c; }).join(''); }
  /** 剝皮的洞：鋸齒狀的多邊形（同一個 bug 每次形狀一樣） */
  function tHole(seed, r, t0, dur) {
    var R = trng(seed), N = 26, pts = [];
    for (var i = 0; i < N; i++) { var a = (i + (R() - 0.5) * 0.6) / N * Math.PI * 2, k = (0.8 + R() * 0.32) * (i % 2 ? 0.86 : 1); pts.push([Math.cos(a) * k, Math.sin(a) * k]); }
    var c = r.length === 3 ? [r[0], r[1], r[2] * 1.3 + 14, r[2] * 1.3 + 14] : [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2 * 1.2 + 20, (r[3] - r[1]) / 2 * 1.2 + 20];
    return { pts: pts, cx: c[0], cy: c[1], rx: c[2], ry: c[3], t0: t0, dur: dur };
  }
  function tIn(r, x, y) { return r.length === 3 ? Math.hypot(x - r[0], y - r[1]) <= r[2] * 1.15 : x >= r[0] - 12 && x <= r[2] + 12 && y >= r[1] - 12 && y <= r[3] + 12; }
  /** 每個世界會動的東西；wf＝畫線框版 */
  var TDRAW = {
    star: (function () {
      var R = trng('rain'), drops = [];
      for (var i = 0; i < 38; i++) drops.push([625 + R() * 255, R() * 190, 0.8 + R() * 0.45]);
      return function (c, t, wf) {
        var p = t ? (t % 3.6) / 3.6 : 0.6, q = Math.max(0, p - 0.32), ax = 345, ay = 530, bx = 432, by = 330;   // 流星往上飛
        var hx = ax + (bx - ax) * p, hy = ay + (by - ay) * p, tx = ax + (bx - ax) * q, ty = ay + (by - ay) * q;
        c.save(); c.globalAlpha = Math.sin(Math.PI * p); c.lineCap = 'round';
        var g = c.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, wf ? 'rgba(110,255,236,1)' : 'rgba(255,255,240,.95)');
        c.strokeStyle = g; c.lineWidth = wf ? 2 : 4; c.beginPath(); c.moveTo(tx, ty); c.lineTo(hx, hy); c.stroke();
        c.fillStyle = wf ? '#6effec' : '#fffef0'; c.beginPath(); c.arc(hx, hy, wf ? 3 : 5, 0, 7); c.fill();
        c.restore();
        c.save(); c.strokeStyle = wf ? 'rgba(110,255,236,.8)' : 'rgba(205,222,255,.55)'; c.lineWidth = wf ? 1 : 1.6; c.beginPath();   // 雲下面的雨往上
        drops.forEach(function (d) { var y = 775 - ((d[1] + t * 240 * d[2]) % 190); c.moveTo(d[0], y); c.lineTo(d[0] - 1, y + 14); });
        c.stroke(); c.restore();
      };
    })(),
    rune: function (c, t, wf) {
      var H = TL.rune.hg, kk = H[2] / 1536, L0 = H[0] - 512 * kk, T0 = H[1] - H[2];   // 沙漏：沙粒從下面一顆一顆往上飄（原圖 1024×1536 的座標）
      c.save(); c.fillStyle = wf ? '#6effec' : '#fff3c4'; c.strokeStyle = 'rgba(120,70,20,.8)'; c.lineWidth = 1;
      for (var g = 0; g < 16; g++) { var q = ((t || 0.5) * 0.55 + g / 16) % 1, yo = 1215 - q * 600, xo = 512 + Math.sin(g * 2.3 + q * 9) * (q > 0.97 ? 40 : 4); c.globalAlpha = q > 0.95 ? (1 - q) * 20 : 1; c.beginPath(); c.arc(L0 + xo * kk, T0 + yo * kk, wf ? 2.2 : 3.6, 0, 7); c.fill(); if (!wf) c.stroke(); }
      c.restore();
      var im = timg(wf ? 'flame-w' : 'flame');
      TL.rune.flames.forEach(function (f, i) {
        var sy = 1 + 0.07 * Math.sin(t * 8.3 + i * 2) + 0.04 * Math.sin(t * 21 + i), sx = 1 - 0.04 * Math.sin(t * 11 + i);
        c.save(); c.translate(f.x + f.w / 2, f.down ? f.y : f.y + f.h); c.scale(sx, f.down ? -sy : sy); c.drawImage(im, -f.w / 2, -f.h, f.w, f.h); c.restore();
      });
    },
    gear: function (c, t, wf) {
      var G = TL.gear, w = wf ? '-w' : '';
      G.belts.forEach(function (b) {   // 皮帶的紋路往右跑
        c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip(); c.strokeStyle = wf ? 'rgba(110,255,236,.7)' : 'rgba(30,20,12,.4)'; c.lineWidth = wf ? 1 : 3; c.beginPath();
        for (var x = b.x - 12 + (t * 26) % 12; x < b.x + b.w + 12; x += 12) { c.moveTo(x, b.y); c.lineTo(x - 4, b.y + b.h); }
        c.stroke(); c.restore();
      });
      var cr = timg('crate' + w);
      G.crates.forEach(function (k) {   // 左邊的箱子跟著往右；右邊的箱子往左滑
        var b = G.belts[k[2]], lo = b.x + k[1] / 2 + 2, hi = b.x + b.w - k[1] / 2 - 2, sp = hi - lo, v = k[2] ? -20 : 22;
        var x = lo + (((k[0] - lo + v * t) % sp) + sp) % sp, h = k[1] * (cr.naturalHeight || 1) / (cr.naturalWidth || 1);
        c.globalAlpha = Math.max(0, Math.min(1, (x - lo) / 14, (hi - x) / 14)); c.drawImage(cr, x - k[1] / 2, G.beltTop - h, k[1], h); c.globalAlpha = 1;
      });
      var gi = timg('gear' + w), gs = 88 / 1.5;
      G.gears.forEach(function (g, i) { c.save(); c.translate(g[0], g[1]); c.rotate(t * 0.9 + i * Math.PI / 16); c.drawImage(gi, -gs / 2, -gs / 2, gs, gs); c.restore(); });   // 咬合卻同方向
      var K = G.clock;
      [['hand-h', K[3], 1.9 - t * Math.PI * 2 / 300], ['hand-m', K[2], -t * Math.PI * 2 / 24]].forEach(function (hd) {   // 逆時針
        c.save(); c.translate(K[0], K[1]); c.rotate(hd[2]); c.drawImage(timg(hd[0] + w), -hd[1] / 2, -hd[1] / 2, hd[1], hd[1]); c.restore();
      });
      var T = G.train, bob = Math.sin(t * 1.7) * 3;
      if (!wf) { c.save(); c.fillStyle = 'rgba(20,14,10,.28)'; c.beginPath(); c.ellipse(T[0] + T[2] / 2, 1127, T[2] * 0.42 - bob * 4, 5, 0, 0, 7); c.fill(); c.restore(); }
      c.drawImage(timg('train' + w), T[0], T[1] - 2 + bob, T[2], T[3]);
    }
  };

  function tech(v) {
    var T = v.tech || {}, code = (E.state && E.state.chip) || ['--.', '-..', '-.-.'];
    if (v.ind && v.ind.legends && v.ind.legends.every(function (l) { return l.plate; })) code = v.ind.legends.map(function (l) { return l.plate.morse; });
    var hops = el('div', 'pz-ihops pz-thops');
    hops.appendChild(hop('gear', '動力', function () { draw(v, false, 'ind'); }));
    var tc = hop('castle', '城堡', function () { draw(v, false, 'castle'); }); tc.classList.add('pz-hop2'); hops.appendChild(tc);   // 已解開的世界互通（Daniel 12/04）
    var tr = hop('moon', '星辰', function () { draw(v, false, 'rural'); }); tr.classList.add('pz-hop3'); hops.appendChild(tr);
    box.appendChild(hops);
    var root = el('div', 'pz-techw'), city = el('i', 'pz-tech-city'), term = el('div', 'pz-tterm'), out = el('pre', 'pz-tterm-out');
    city.style.backgroundImage = 'url("' + (T.bg || IMG + 'tech/city.webp') + '")';
    term.appendChild(el('div', 'pz-tterm-bar', 'tty0 · aetheria://city')); term.appendChild(out);
    root.appendChild(city); root.appendChild(term); box.appendChild(root);
    var re = el('button', 'pz-tech-re', '>_'); re.type = 'button'; re.setAttribute('aria-label', '重播'); box.appendChild(re);
    var cur = tch = { timers: [], run: 0 };
    cur.cleanup = function () { cur.run++; cur.timers.forEach(clearTimeout); cur.timers = []; };
    /** 2006305 的亂碼每隔幾秒短暫變回正常字，讓人讀得懂（Daniel 12/05） */
    var tvIv = setInterval(function () {
      if (tch !== cur || !box) { clearInterval(tvIv); return; }
      var gs = box.querySelectorAll('.t-gb[data-c]'); if (!gs.length) return;
      [].forEach.call(gs, function (g) { if (g.hasAttribute('data-g')) return; g.setAttribute('data-g', g.textContent); g.textContent = g.getAttribute('data-c'); g.classList.add('t-gbok'); });
      setTimeout(function () { [].forEach.call(gs, function (g) { if (!g.hasAttribute('data-g')) return; g.textContent = g.getAttribute('data-g'); g.removeAttribute('data-g'); g.classList.remove('t-gbok'); }); }, 1800);
    }, 4200);
    function later2(fn, ms) { cur.timers.push(setTimeout(fn, ms)); }
    function line(html, cls) { var s = el('span', 'tl' + (cls ? ' ' + cls : '')); s.innerHTML = html; out.appendChild(s); term.scrollTop = term.scrollHeight; return s; }
    function calm() {
      if (T.breach) { hub(); return; }   // 屏障已經破了：直接是 OUTLIER 的頻道
      cur.cleanup(); root.onclick = null; lsSet('tech', '1'); hits = 0; bbusy = false; pend = 0;
      root.classList.remove('pz-tplay', 'pz-tleak', 'pz-tshake', 'pz-talert', 'pz-thub', 'pz-tglitch'); root.classList.add('pz-tcalm'); out.innerHTML = '';
      line(tCol('{cy:>>>} city.say("歡迎來到科技。")'));
      line(tEsc('    "一切正常。"'), 'tl-big');
      line('');
      line(tCol('{dm:uptime: ' + TT_N.loops + ' loops   errors: 0   load: 12%}'));
      line(tCol('{ok:[PROTECT]} 保護模式解除，系統穩定'));
      line('<i class="t-cur"></i>');
      root.onclick = function () { barrier(); };   // 在歡迎詞點畫面：系統以為被攻擊
    }
    function play() {
      cur.cleanup(); var R = cur.run, q = [], qi = 0, rampT0 = 0, rampOn = false;
      var ok = function () { return cur.run === R && tch === cur && box; };
      var next = function (ms) { later2(function () { if (!ok()) return; var a = q[qi++]; if (a) a(next); }, ms || 0); };
      var type = function (html, cps, pause, cls) { q.push(function (go) {
        var s = line('', cls), tmp = el('span'); tmp.innerHTML = html; var txt = tmp.textContent, n = 0, step = Math.max(1, Math.round(cps / 30));
        (function tick() { if (!ok()) return; n = Math.min(txt.length, n + step); s.innerHTML = cutHtml(html, n); if (n < txt.length) later2(tick, 1000 / cps * step); else go(pause); })();
      }); };
      var put = function (html, pause, cls) { q.push(function (go) { line(html, cls); go(pause); }); };
      var act = function (fn, pause) { q.push(function (go) { fn(); go(pause); }); };
      root.classList.remove('pz-tcalm', 'pz-tleak', 'pz-talert', 'pz-thub'); root.classList.add('pz-tplay'); out.innerHTML = '';
      root.onclick = function () { calm(); };   // 點一下：跳到歡迎詞
      // 第一幕：資格核對
      type(tCol('{dm:$} {cy:./verify_access} --user=traveler'), 40, 300);
      ['G', 'D', 'C'].forEach(function (c, k) { var m = (code[k] || '') + '     '; type(tCol('[0.' + (114 + k * 117) + '] crystal ' + c + '  ' + m.slice(0, 5) + ' ... {ok:PASS}'), 60, 110); });
      [['星辰', 470], ['符石', 588], ['鐵鏽', 704]].forEach(function (r) { type(tCol('[0.' + r[1] + '] ring ' + r[0] + ' ........ {ok:PASS}'), 60, 90); });
      type(tCol('[0.820] circuit .......... {ok:100%}'), 60, 160);
      type(tCol('[0.901] access level ..... {ok:GRANTED}'), 50, 420);
      type(tCol('[0.902] loading {or:world.data} ...'), 40, 600);
      // 第二幕：洩漏（只有洩漏的那一塊變紅；數字一開始很低，之後突然飛增）
      act(function () { root.classList.add('pz-tleak'); }, 0);
      var L = [
        '{dm:world.config}', '  name      = Aetheria', '  mode      = sandbox', '  author    = daniel', '  eras      = [星辰, 符文, 動力, 科技]',
        '  on_end    = reset            {dm:# 跑到科技結束就重來}', '  reset_as  = "寂滅之夜"        {dm:# 對外的說法，其實只是重置程序}',
        '  {dm:# 重置的那一刻，邊界檢查會暫停幾秒。唯一的缺口，別讓他們知道。}', '',
        '{dm:system.status}', '  loop_count = ' + TT_N.loops + '        {dm:# 迴圈已執行次數}', '@err', '@load', '@mem', '  uptime     = ∞', '  {dm:# TODO: 再這樣下去撐不到下一次重置}', '',
        '{dm:player.monitor}', '@name', '  watching  = ' + tSince(T.since), '  last_seen = just now', ''
      ];
      (T.rows || []).forEach(function (r) {
        if (r[1] === '星辰 enter') {   // 第一次進入世界：底下是入侵警告（玩家是外部的人；Daniel 12/08）
          L.push('  [' + tTime(r[0]) + '] world.enter  first contact  ✔', '  {rd:  ⚠ WARN  origin=external · system.id=(none)}  {dm:# 疑似外來入侵}');
        } else L.push('  [' + tTime(r[0]) + '] ' + r[1] + '  ✔');
      });
      L.push('  flag      = ABOVE_EXPECTED   {dm:# 比預期走得更近，持續觀察}', '', '{dm:log/incident_2006305}', '  subject   = 少年', '  event     = 穿過「三星連線之門」，走出邊界夾層', '  result    = 出不去（class=generated，沙盒外沒有他的位置）', '  action    = 回收，記憶清除 … partial   {dm:# 沒洗乾淨}',
        '  note      = 他在燈塔看到的齒輪，是上一輪動力時代的殘留', '              重置沒有清掉。原因不明', '  status    = 變異中：記憶殘留逐輪累積   {dm:# 他開始記得了}', '  todo      = unresolved       {dm:# TODO: 查}', '  {dm:# FIXME: debug 輸出忘了關}');
      var nums = {};
      L.forEach(function (s, k) {
        put(s === '@err' ? '  errors     = <b class="t-num" data-n="err">3</b>        ' + tCol('{dm:# 累積錯誤，還在增加}') :
          s === '@load' ? '  load       = <b class="t-num" data-n="load">31</b>%' :
          s === '@mem' ? '  memory     = <b class="t-num" data-n="mem">46.2</b>%' :
          s === '@name' ? '  name      = ' + tEsc(T.name || 'unknown') + '            ' + tCol('{dm:# 報名的名字}') : tCol(s), k % 3 ? 24 : 60, 'lk');
        if (s === '@mem') act(function () { rampT0 = Date.now(); rampOn = true; ramp(); }, 0);
        if (k === 20) act(function () { root.classList.add('pz-tshake'); later2(function () { root.classList.remove('pz-tshake'); }, 240); line(tCol('{or:[WARN]} frame dropped'), 'lk'); }, 260);
      });
      function ramp() {   // 錯誤、負載：一開始很低，之後突然飛增（x⁵），3.2 秒到頂
        if (!ok() || !rampOn) return;
        var x = Math.min(1, (Date.now() - rampT0) / 3200), y = Math.pow(x, 5);
        [].forEach.call(out.querySelectorAll('.t-num'), function (b) {
          var k = b.getAttribute('data-n');
          b.textContent = k === 'err' ? Math.round(3 + y * (TT_N.err - 3) + (x < 1 && Math.random() < 0.3 ? Math.random() * 4 : 0)) : k === 'load' ? Math.round(31 + y * (TT_N.load - 31)) : (46.2 + y * 51.2).toFixed(1);
        });
        if (x < 1) later2(ramp, 50);
      }
      q.push(function (go) { (function w() { if (!ok()) return; if (Date.now() - rampT0 >= 3400) go(500); else later2(w, 100); })(); });
      // 第三幕：系統偵測、啟動保護、刪掉
      act(function () { root.classList.add('pz-tshake'); buzz(80); tone(110, 600, 'sawtooth', 0.02); }, 0);
      put(tCol('{rd:[ALERT]} load ' + TT_N.load + '% > 90% ........ 超過門檻'), 260);
      put(tCol('{rd:[ALERT]} errors ' + TT_N.err + ' > 100 ..... 超過門檻'), 260);
      put(tCol('{rd:[ERROR]} 未授權的讀取: world.config'), 420);
      act(function () { root.classList.remove('pz-tshake'); }, 0);
      put(tCol('{or:[PROTECT]} 偵測到異常，啟動保護模式'), 600);
      q.push(function (go) {
        var s = line(''), p = 0;
        (function bar() { if (!ok()) return; s.innerHTML = tCol('{or:[PROTECT]} 清除輸出緩衝 ...... ' + '█'.repeat(p / 10) + '░'.repeat(10 - p / 10) + ' ' + p + '%'); if (p < 100) { p += 10; later2(bar, 90); } else go(300); })();
      });
      put(tCol('{or:[PROTECT]} 重新產生歡迎訊息'), 500);
      q.push(function (go) {   // 從下往上一行一行刪掉
        rampOn = false; root.classList.add('pz-tglitch');
        var ls = [].slice.call(out.children);
        (function del() { if (!ok()) return; var s = ls.pop(); if (!s) { root.classList.remove('pz-tglitch', 'pz-tleak'); go(700); return; } s.remove(); later2(del, s.classList.contains('lk') ? 22 : 55); })();
      });
      // 第四幕：歡迎詞
      type(tCol('{cy:>>>} city.say("歡迎來到科技。")'), 32, 500);
      type(tEsc('    "一切正常。"'), 16, 900, 'tl-big');
      put('', 0);
      q.push(function (go) {
        var s = line(''), t1 = Date.now();
        (function drop() { if (!ok()) return; var x = Math.min(1, (Date.now() - t1) / 1400), y = 1 - Math.pow(1 - x, 3);
          s.innerHTML = tCol('{dm:uptime: ' + TT_N.loops + ' loops   errors: ' + Math.round(TT_N.err * (1 - y)) + '   load: ' + Math.round(TT_N.load - (TT_N.load - 12) * y) + '%}');
          if (x < 1) later2(drop, 40); else go(300); })();
      });
      put(tCol('{ok:[PROTECT]} 保護模式解除，系統穩定'), 300);
      act(function () { line('<i class="t-cur"></i>'); lsSet('tech', '1'); root.onclick = function () { calm(); }; }, 0);   // 游標閃著，點一下才往下
      next(500);
    }
    /* ---- 屏障、OUTLIER-2006305、三道縫（Daniel 12/04） ---- */
    T.bugs = T.bugs || {}; TWO.forEach(function (w) { T.bugs[w] = T.bugs[w] || []; });
    function need(w) { return (T.need && T.need[w] ? T.need[w].length : 0) || Object.keys(TS[w].bugs).length; }
    function cleared(w) { return T.bugs[w].length >= need(w); }
    /** 一行一行輸出：items 每項 [html, 停多久, class, 每秒幾個字（0＝直接出現）]，或一個函式 */
    function seq(items, done, add) {
      var R = cur.run, i = 0; add = add || line;
      (function nx() {
        if (cur.run !== R || tch !== cur) return;
        var it = items[i++]; if (!it) { if (done) done(); return; }
        if (typeof it === 'function') { it(); nx(); return; }
        var html = it[0], ms = reduced() ? Math.min(it[1] || 0, 80) : it[1] || 0, cps = reduced() ? 0 : it[3] || 0;
        if (!cps) { add(html, it[2]); later2(nx, ms); return; }
        var s = add('', it[2]), tmp = el('span'); tmp.innerHTML = html; var txt = tmp.textContent, n = 0, step = Math.max(1, Math.round(cps / 30));
        (function tick() { if (cur.run !== R) return; n = Math.min(txt.length, n + step); s.innerHTML = cutHtml(html, n); term.scrollTop = term.scrollHeight; if (n < txt.length) later2(tick, 1000 / cps * step); else later2(nx, ms); })();
      })();
    }
    function jolt(ms) { if (reduced()) return; root.classList.add('pz-tshake'); later2(function () { root.classList.remove('pz-tshake'); }, ms || 260); }
    function tsend(data, k) {   // 背景送出；失敗再試兩次（畫面不等）
      call('tech', data).then(function (r) {
        var x = r && r.view && r.view.tech; if (!x) return;
        if (x.breach) T.breach = true;
        TWO.forEach(function (w) { ((x.bugs || {})[w] || []).forEach(function (id) { if (T.bugs[w].indexOf(id) < 0) T.bugs[w].push(id); }); });
      }).catch(function () { if ((k || 0) < 2) setTimeout(function () { tsend(data, (k || 0) + 1); }, 3000); });
    }
    var hits = 0, bbusy = false, pend = 0;
    /** 在歡迎詞點畫面：系統以為被攻擊，點三下屏障就破了（百分比不是線性：50 → 47 → 6 → 0） */
    function barrier() {
      if (T.breach) return;
      if (bbusy) { pend = Math.min(pend + 1, 3 - hits); return; }   // 還在輸出時點的：記著，輸出完接著算
      bbusy = true; hits++;
      root.classList.remove('pz-tcalm'); root.classList.add('pz-talert');
      jolt(); buzz(50); tone(hits < 3 ? 180 : 120, 260, 'square', 0.025);
      var bar = function (p) { var n = Math.round(p / 10); return '{cy:[SHIELD]} barrier.integrity = ' + (p + '%   ').slice(0, 4) + ' [' + '#'.repeat(n) + '.'.repeat(10 - n) + ']'; };
      var L = hits === 1 ? [
        [tCol('{rd:[ALERT]}  anomaly.input_flood  src=unknown  type=tap  {dm:# 不明來源的點擊}'), 140, '', 80],
        [tCol('{or:[WARN]}   suspected_external_attack  conf=0.62  {dm:# 疑似外部攻擊}'), 140, '', 80],
        [tCol(bar(50)), 160],
        [tCol('{dm:[AUTO]}   countermeasure.engage(level=1) ...'), 120, '', 70],
        [tCol('{dm:[AUTO]}   trace(src) ........ {rd:failed}  {dm:# 追不到來源}'), 200, '', 70]
      ] : hits === 2 ? [
        [tCol('{or:[WARN]}   attack.persists  count=2  interval=short  {dm:# 還在打}'), 140, '', 80],
        [tCol(bar(45)), 280],
        [tCol('{dm:[AUTO]}   self_repair() ........ +2%  {dm:# 自我修復}'), 160, '', 70],
        [tCol(bar(47)), 160],
        [tCol('{rd:[ERROR]}  shield.module overload  heat=97%  {dm:# 護盾模組過載}'), 140, '', 80],
        [tCol('{or:[WARN]}   fallback.shield unavailable  {dm:# 備用護盾開不起來}'), 200, '', 80]
      ] : [
        [tCol('{rd:[ALERT]}  input_flood  count=3  rate=critical'), 120, '', 80],
        function () { var s = line(''), p = 47, R = cur.run; bbusy = true; (function dn() { if (cur.run !== R) return; s.innerHTML = tCol(bar(p)); if (p > 6) { p = Math.max(6, p - 7); later2(dn, 60); } })(); },
        ['', 600],
        [tCol('{rd:[ERROR]}  self_repair() timeout  {dm:# 修不動了}'), 160, '', 80],
        [tCol(bar(0)), 200],
        [tCol('{rd:[FATAL]}  barrier BREACHED'), 300, 'tl-big'],
        [tCol('{dm:# 屏障被攻破}'), 200]
      ];
      seq(L, function () { bbusy = false; if (hits >= 3) { pend = 0; breach(); } else if (pend > 0) { pend--; later2(barrier, 150); } });
    }
    /** 2006305 講的話：破越多道縫，訊號越好、亂碼越少（Daniel 12/04） */
    function lvl() { return 3 - TWO.filter(cleared).length; }
    function ol(s, k, soft) { return tCol(OL) + tVoice(s, soft ? Math.max(0, lvl() - 1) : lvl(), k || ''); }
    /** 攻破：畫面故障、亂碼，OUTLIER-2006305 接進來 */
    function breach() {
      T.breach = true; tsend({ act: 'breach' });
      buzz([60, 40, 120]); tone(90, 700, 'sawtooth', 0.03, 40);
      if (!reduced()) root.classList.add('pz-tglitch');
      var g = '░▒▓█#@%&$*<>/\\|=+'.split(''), junk = function () { var s = ''; for (var i = 0; i < 34; i++) s += g[Math.floor(Math.random() * g.length)]; return '<span class="t-rd">' + tEsc(s) + '</span>'; };
      var L = []; for (var i = 0; i < 7; i++) L.push([junk(), 45]);
      L.push(function () { root.classList.remove('pz-tglitch', 'pz-talert'); root.classList.add('pz-thub'); out.innerHTML = ''; }, ['', 500]);
      L.push([tCol('{dm:[SYS]}    unauthorized channel opened: peer=OUTLIER-2006305'), 700, '', 60], ['', 200]);
      TSAY[0].forEach(function (s, k) { L.push([ol(s, 'b' + k), 650, '', 26]); });
      L.push(['', 200]);
      seq(L, function () { seams(); });
    }
    /** 三組座標（可點）；找齊的世界座標變亂碼、不能再點 */
    function seams(just, after) {
      TWO.forEach(function (w) {
        var S = TS[w], n = T.bugs[w].length, N = need(w), s = line(''), done = cleared(w);
        s.appendChild(document.createTextNode('> [SEAM] '));
        var b = el(done && w !== just ? 'span' : 'button', 'pz-tseam' + (done && w !== just ? ' pz-tseam-x' : ''), done && w !== just ? tGarble(S.code) : S.code);
        if (b.tagName === 'BUTTON') { b.type = 'button'; b.setAttribute('data-w', w); b.onclick = function (e) { e.stopPropagation(); if (!cleared(w)) enter(w); }; }
        var gone = function (e) { e.stopPropagation(); tone(110, 160, 'square', 0.02); var x = line(tCol('{rd:[ERR]}    seam not found: ' + tEsc(b.textContent) + '  {dm:# 這個世界已經不在了}')); out.insertBefore(x, out.lastChild); };   // 亂碼的座標：點了只報錯（Daniel 12/05：之前會點到下一行）
        if (b.tagName !== 'BUTTON') b.onclick = gone;
        s.appendChild(b);
        var c = el('span', 't-dm', '   bugs ' + (done && w !== just ? '▒/▒' : n + '/' + N)); s.appendChild(c);
        if (w === just) {   // 剛找齊：座標一個字一個字壞掉
          b.disabled = true; var k = 0, R = cur.run;
          (function gb() { if (cur.run !== R) return; k++; b.textContent = tGarble(S.code, k); if (k < S.code.length) later2(gb, reduced() ? 0 : 70); else { b.classList.add('pz-tseam-x'); c.textContent = '   bugs ▒/▒'; b.removeAttribute('data-w'); b.disabled = false; b.onclick = gone; } })();
          buzz(40); tone(140, 500, 'sawtooth', 0.025, 60);
        }
      });
      line('');
      var n = TWO.filter(cleared).length;
      if (n === 3) line(tCol('{rd:[SYS]}    seams 3/3 collapsed'));
      if (after && n) {   // 剛破一道：2006305 說話，破越多講越多、越順
        var L = [['', 900]]; TSAY[n].forEach(function (s, k) { L.push([ol(s, 'c' + n + k), 700, '', 22 + n * 6]); });
        L.push(function () { line('<i class="t-cur"></i>'); if (n === 3 && !T.fin) later2(function () { finale(v); }, reduced() ? 300 : 1800); });   // 三道都垮了：馬上接最後一關（Daniel 12/07）
        seq(L);
      } else line('<i class="t-cur"></i>');
    }
    /** 已攻破：每次進科技直接是這裡 */
    function hub(just) {
      cur.cleanup(); root.onclick = null;
      root.classList.remove('pz-tplay', 'pz-tleak', 'pz-tshake', 'pz-tcalm', 'pz-talert', 'pz-tglitch'); root.classList.add('pz-thub'); out.innerHTML = '';
      line(tCol('{dm:[SYS]}    channel open: peer=OUTLIER-2006305'));
      line('');
      var n = TWO.filter(cleared).length;
      if (just) { line(tCol('{or:[WARN]}   seam ' + TS[just].code + ' collapsed  {dm:# 那道縫垮了}')); if (!reduced()) { root.classList.add('pz-tglitch'); later2(function () { root.classList.remove('pz-tglitch'); }, 700); } }
      else if (n) TSAY[n].forEach(function (s, k) { line(ol(s, 'c' + n + k)); });   // 再進來：上一次說的話
      if (!just && n === 3 && !T.fin) later2(function () { finale(v); }, reduced() ? 300 : 2500);   // 最後一關沒看完就離開：再進來從頭播
      else line(ol('座標在這。想先進哪一道都行。', 'h'));
      line('');
      seams(just, !!just);
    }
    /** 進一道縫：那個時代的場景，點出不合理的地方，場景就被剝掉一塊，露出骨架 */
    function enter(w) {
      cur.cleanup(); root.onclick = null;
      var S = TS[w], have = T.bugs[w], N = need(w), R = cur.run;
      var sc = el('div', 'pz-tscene' + (reduced() ? '' : ' pz-ts-in')), cv = el('canvas', 'pz-ts-cv'), sk = document.createElement('canvas');
      var back = el('button', 'pz-ts-back', '< tty0'), hud = el('div', 'pz-ts-hud'), log = el('pre', 'pz-ts-log');
      back.type = 'button'; back.setAttribute('aria-label', '回終端機');
      sc.appendChild(cv); sc.appendChild(hud); sc.appendChild(back); sc.appendChild(log); box.appendChild(sc);
      var ctx = cv.getContext('2d'), skx = sk.getContext('2d'), k = 1, holes = [], raf = 0, last = 0, t0 = performance.now(), lock = false, ready = false;
      var logT = 0;
      function addLog(html, cls) {   // 一陣子沒新訊息就淡掉，不擋畫面（Daniel 12/05）
        var s = el('span', 'tl' + (cls ? ' ' + cls : '')); s.innerHTML = html; log.appendChild(s); while (log.children.length > 4) log.firstChild.remove();
        log.classList.remove('pz-ts-quiet'); clearTimeout(logT); logT = setTimeout(function quiet() { if (!lrun) log.classList.add('pz-ts-quiet'); else logT = setTimeout(quiet, 1500); }, 6000); return s;
      }
      var lq = [], lrun = false;   // 場景下方的終端：排隊一句一句出（連點好幾個也不會交錯）
      function say(items) { lq = lq.concat(items); if (!lrun) pump(); }
      function pump() { if (!lq.length) { lrun = false; return; } lrun = true; var b = lq; lq = []; seq(b, pump, addLog); }
      function paintHud() { hud.textContent = S.code + '   bugs ' + have.length + '/' + N; }
      function fit() {
        var W = sc.clientWidth || innerWidth, H = sc.clientHeight || innerHeight, c = Math.min(W / S.w, H / S.h), s = Math.min(Math.max(W / S.w, H / S.h), c * 1.1);   // 最多裁 10%，其他補深色
        var dw = S.w * s, dh = S.h * s, px = Math.min(Math.round(dw * Math.min(devicePixelRatio || 1, 2)), S.w);
        cv.style.width = dw + 'px'; cv.style.height = dh + 'px'; cv.style.left = (W - dw) / 2 + 'px'; cv.style.top = (H - dh) / 2 + 'px';
        cv.width = sk.width = px; cv.height = sk.height = Math.round(px * S.h / S.w); k = px / S.w;
      }
      function path(c, h, e) { c.moveTo(h.cx + h.rx * e * h.pts[0][0], h.cy + h.ry * e * h.pts[0][1]); for (var i = 1; i < h.pts.length; i++) c.lineTo(h.cx + h.rx * e * h.pts[i][0], h.cy + h.ry * e * h.pts[i][1]); c.closePath(); }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        if (!ready || now - last < 33) return; last = now;
        var t = reduced() ? 0 : (now - t0) / 1000, dr = TDRAW[w];
        skx.setTransform(1, 0, 0, 1, 0, 0); skx.clearRect(0, 0, sk.width, sk.height); skx.setTransform(k, 0, 0, k, 0, 0);
        skx.drawImage(timg(S.img[0]), 0, 0, S.w, S.h); dr(skx, t, false);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
        if (holes.length) {
          ctx.setTransform(k, 0, 0, k, 0, 0); ctx.drawImage(timg(S.img[1]), 0, 0, S.w, S.h); dr(ctx, t, true);
          var es = holes.map(function (h) { var x = Math.min(1, (now - h.t0) / h.dur); return reduced() ? 1 : 1 - Math.pow(1 - Math.max(0, x), 3); });
          skx.lineJoin = 'round';
          holes.forEach(function (h, i) { skx.beginPath(); path(skx, h, es[i]); skx.strokeStyle = 'rgba(0,0,0,.45)'; skx.lineWidth = 10; skx.stroke(); skx.strokeStyle = 'rgba(110,255,236,.95)'; skx.lineWidth = 3.5; skx.stroke(); });   // 撕開的邊：外面留一半
          skx.globalCompositeOperation = 'destination-out'; skx.beginPath(); holes.forEach(function (h, i) { path(skx, h, es[i]); }); skx.fill(); skx.globalCompositeOperation = 'source-over';
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        ctx.drawImage(sk, 0, 0);
        if (crash && !reduced()) glitch(now);
      }
      var crash = 0, frags = [];
      /** 找齊之後的崩壞：畫面橫向錯位、色差、色塊、碎片往下掉 */
      function glitch(now) {
        var ct = (now - crash) / 1000, W = cv.width, H = cv.height, i, n = Math.min(16, 4 + ct * 5) | 0;
        for (i = 0; i < n; i++) { var y = Math.random() * H, h = 3 + Math.random() * H * 0.05, dx = (Math.random() - 0.5) * W * 0.1 * (1 + ct); ctx.drawImage(cv, 0, y, W, h, dx, y, W, h); }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3; ctx.drawImage(cv, 5 + ct * 5, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        var cols = ['#ff3df2', '#3fe0d0', '#ffffff', '#000000', '#ffe14d'];
        for (i = 0; i < 6 + ct * 6; i++) { ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 0.5 + Math.random() * 0.5; ctx.fillRect(Math.random() * W, Math.random() * H, 4 + Math.random() * W * 0.12, 2 + Math.random() * 10); }
        ctx.globalAlpha = 1;
        frags.forEach(function (f) { var y = f.y + f.v * ct * ct * H * 0.35; if (y > H) return; ctx.save(); ctx.translate(f.x, y); ctx.rotate(f.r * ct); ctx.fillStyle = 'rgba(5,10,20,.85)'; ctx.fillRect(-f.s / 2, -f.s / 2, f.s, f.s); ctx.strokeStyle = '#6effec'; ctx.lineWidth = 1.5; ctx.strokeRect(-f.s / 2, -f.s / 2, f.s, f.s); ctx.restore(); });
      }
      function peel(id, now, dur) { S.bugs[id].r.forEach(function (r, i) { holes.push(tHole(w + id + i, r, now, dur)); }); }
      function pick(set, x, y) { return Object.keys(set).filter(function (id) { return set[id].r.some(function (r) { return tIn(r, x, y); }); }); }
      function rip(cx, cy, cls) { var r = el('i', 'pz-ts-rip' + (cls ? ' ' + cls : '')); r.style.left = cx + 'px'; r.style.top = cy + 'px'; sc.appendChild(r); setTimeout(function () { r.remove(); }, 600); }
      cv.onclick = function (e) {
        if (lock || !ready) return;
        var b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * S.w, y = (e.clientY - b.top) / b.height * S.h, sb = sc.getBoundingClientRect();
        var hit = pick(S.bugs, x, y), fresh = hit.filter(function (id) { return have.indexOf(id) < 0; });
        rip(e.clientX - sb.left, e.clientY - sb.top, fresh.length ? 'on' : '');
        if (fresh.length) { found(fresh[0]); return; }
        var bx = pick(S.bonus, x, y)[0];   // 找過的 bug 再點：沒反應
        if (bx) {   // 彩蛋：只有一句話，不算數
          tone(1320, 160, 'sine', 0.03);
          say([[ol(S.bonus[bx].say, bx, true), 200, '', 45], [tCol('{dm:> [INFO]  anomaly.extra  (not counted)}'), 150]]);
          if ((T.bonus || []).indexOf(bx) < 0) { T.bonus = (T.bonus || []).concat([bx]); tsend({ act: 'bug', w: w, id: bx }); }
        } else if (!hit.length) miss('tech');   // 什麼都沒點到：點錯（RUN REPORT）
      };
      function found(id) {
        have.push(id); var n = have.length, now = performance.now();
        peel(id, now, 900); paintHud(); tsend({ act: 'bug', w: w, id: id });
        buzz(40); tone(240, 180, 'square', 0.022, 120);
        if (!reduced()) { sc.classList.add('pz-ts-hit'); setTimeout(function () { sc.classList.remove('pz-ts-hit'); }, 400); }
        say([[ol(S.bugs[id].say, id, true), 200, '', 45], [tCol('{rd:> [ERROR]} consistency.check failed: ' + S.bugs[id].n + ' (' + n + '/' + N + ')'), 250]]);
        if (n >= N) { lock = true; later2(collapse, reduced() ? 600 : 2400); }
      }
      function collapse() {   // 找齊：整個場景剝光，只剩骨架，回終端機
        buzz([80, 60, 160, 60, 240]); tone(70, 1400, 'sawtooth', 0.03, 30); later2(function () { tone(55, 1600, 'square', 0.02, 25); }, 1500);
        crash = performance.now(); for (var i = 0; i < 40; i++) frags.push({ x: Math.random() * cv.width, y: Math.random() * cv.height * 0.8, s: 6 + Math.random() * 22, v: 0.4 + Math.random(), r: (Math.random() - 0.5) * 6 });
        holes.push(tHole(w + 'all', [S.w / 2, S.h / 2, Math.hypot(S.w, S.h) / 1.6], crash, 2600));
        sc.classList.add('pz-ts-crash'); var fl = el('i', 'pz-ts-flash'); sc.appendChild(fl);
        var U = w.toUpperCase();
        say([[tCol('{rd:> [FATAL]} world.' + U + ' integrity lost'), 500, '', 50], [tCol('{rd:> [ERR]} render.skin: texture missing'), 250],
          [tCol('{rd:> [ERR]} physics.step(): NaN at 0x0A7F31'), 250], [tCol('{rd:> [ERR]} segfault in world.' + U + '  (core dumped)'), 900, '', 60],
          [tCol('{dm:> [SYS]} seam ' + S.code + ' collapsed'), 1400, '', 40], function () { hub(w); }]);
      }
      back.onclick = function (e) { e.stopPropagation(); hub(); };
      var onRs = function () { fit(); };
      window.addEventListener('resize', onRs);
      var stop = cur.cleanup;
      cur.cleanup = function () { cancelAnimationFrame(raf); window.removeEventListener('resize', onRs); sc.remove(); cur.cleanup = stop; stop(); };
      fit(); paintHud(); raf = requestAnimationFrame(frame);
      addLog(tCol('{dm:$} mount ' + S.code + ' ...'));
      tload(S.img).then(function () {
        if (cur.run !== R) return;
        have.forEach(function (id) { peel(id, 0, 1); }); ready = true;
        say([[tCol('{ok:[OK]}  era = ' + S.era), 300, '', 50], [ol(S.intro, 'i' + w), 600, '', 30],
          [ol(have.length ? '還剩 ' + (N - have.length) + ' 個 bug。' : '看起來很正常，對吧？這裡藏了 ' + N + ' 個 bug。'), 200, '', 30]]);
      });
    }
    re.onclick = function (e) { e.stopPropagation(); play(); };
    if (lsGet('tech') !== '1' && !reduced()) play(); else calm();
  }

  /** 第 8 關之後進任何世界：世界照常出現一下 → NULL_SKY 重置它 → 掃到你沒有編號 → 傳送到虛無之地（Daniel 12/07） */
  var purging = false, purgeT = [];
  function purgeStop() { purgeT.forEach(clearTimeout); purgeT = []; if (box) { box.classList.remove('pz-purging', 'pz-purge-go'); [].forEach.call(box.querySelectorAll('.pz-purge-log, .pz-purge-fx, .pz-purge-flash'), function (x) { x.remove(); }); } }
  function purge(v, wm) {
    var era = { rural: 'STAR', castle: 'RUNE', ind: 'GEAR', tech: 'CITY' }[wm] || 'STAR', R = reduced(), b = box;
    var at = function (ms, fn) { purgeT.push(setTimeout(function () { if (box === b) fn(); }, ms)); };
    b.classList.add('pz-purging');
    var log = el('pre', 'pz-purge-log'), fx = el('i', 'pz-purge-fx');
    var add = function (cls, t) { var s = el('span', cls, t); log.appendChild(s); };
    at(R ? 300 : 1300, function () { b.appendChild(log); add('t-rd', '[NULL_SKY] world.reset running · era.' + era); buzz(30); });
    at(R ? 500 : 1900, function () { add('', '[RESET] purge era.' + era + ' … ' + (30 + Math.floor(Math.random() * 40)) + '%'); });
    at(R ? 700 : 2500, function () { b.appendChild(fx); b.classList.add('pz-purge-go'); add('t-or', '[SCAN] object YOU · system.id = (none)  # 沒有編號'); tone(70, 1600, 'sawtooth', 0.03, 30); buzz([60, 40, 120]); });
    at(R ? 900 : 3300, function () { add('t-rd', '[SYS] cannot reset → relocate /void  # 丟去虛無之地'); });
    at(R ? 1200 : 4300, function () { var f = el('i', 'pz-purge-flash'); b.appendChild(f); });
    at(R ? 1500 : 4900, function () { draw(v, false, 'void'); });
  }
  /* ---------------- 最後一關「訊號」與虛無之地（Daniel 12/07，見 design/tech-flow.md 最後一段） ----------------
   * 三道縫都垮了 → 輸入被系統邊界擋下 → 2006305 的錄製請求 → 錄音：少年邊說邊和系統打、R-0312（通緝中）穿過屏障插話、
   * 系統力不從心 → 玩家被管制通緝 → 終極程序 NULL_SKY（提前發動寂滅之夜，第 306 次循環）→ 少年留下提示 → 掃描玩家的真名、拆給他看
   * → 錄音存檔 → 丟進虛無之地 /void（puzzle.tech act=finale，第 8 關）。之後任何入口都進 /void，錄音可以回放。 */
  var FN_STOP = { stop: 1 };
  /** 玩家的名字（後端給的；不用 email） */
  function fnName(v) { var n = String((v.tech && v.tech.name) || '').trim(); return /@/.test(n) ? '' : n; }
  function fnHex(a) { return a.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16).toUpperCase(); }).join(' '); }
  /** Big5／GBK：瀏覽器只能解、不能編，反查一次（只查名字裡的字） */
  function fnEnc(label, str) {
    var d; try { d = new TextDecoder(label); } catch (e) { return null; }
    var want = {}, map = {}, out = [], a, b, c, i;
    Array.from(str).forEach(function (ch) { want[ch] = 1; });
    for (a = 0x81; a <= 0xFE; a++) for (b = 0x40; b <= 0xFE; b++) { c = d.decode(new Uint8Array([a, b])); if (c.length === 1 && want[c] && !map[c]) map[c] = [a, b]; }
    var cs = Array.from(str);
    for (i = 0; i < cs.length; i++) { if (cs[i].charCodeAt(0) < 128) out.push(cs[i].charCodeAt(0)); else if (map[cs[i]]) out.push(map[cs[i]][0], map[cs[i]][1]); else return null; }
    return out;
  }
  /** 把名字用各種方式拆開（讓玩家看看自己的名字在電腦裡長什麼樣） */
  function fnReps(n) {
    var u8 = Array.from(new TextEncoder().encode(n)), cps = Array.from(n).map(function (c) { return c.codePointAt(0); }), R = [];
    var pad4 = function (x) { x = x.toString(16).toUpperCase(); while (x.length < 4) x = '0' + x; return x; };
    R.push(['unicode', cps.map(function (c) { return 'U+' + pad4(c); }).join(' ')]);
    R.push(['decimal', cps.join(' ')]);
    R.push(['utf-8', fnHex(u8)]);
    R.push(['utf-16', cps.map(pad4).join(' ')]);
    var b5 = fnEnc('big5', n), gb = fnEnc('gbk', n);
    if (b5) R.push(['big5', fnHex(b5)]);
    if (gb) R.push(['gbk', fnHex(gb)]);
    R.push(['binary', u8.slice(0, 6).map(function (x) { var s = x.toString(2); while (s.length < 8) s = '0' + s; return s; }).join(' ') + (u8.length > 6 ? ' …' : '')]);
    var bin = ''; u8.forEach(function (x) { bin += String.fromCharCode(x); });
    R.push(['base64', btoa(bin)]);
    R.push(['url', encodeURIComponent(n)]);
    R.push(['html', cps.map(function (c) { return '&#' + c + ';'; }).join('')]);
    R.push(['as latin-1', bin.replace(/[\x00-\x1f\x7f-\x9f]/g, '·') + '   # 用錯的編碼讀你']);
    try { R.push(['as big5', new TextDecoder('big5').decode(new Uint8Array(u8))]); } catch (e) {}
    if (b5) R.push(['big5 as utf-8', new TextDecoder('utf-8').decode(new Uint8Array(b5))]);
    return R;
  }
  function fnNoise(t, k) { var g = '#@%▒░▓&$*斷訊錯空無0123456789', o = ''; Array.from(t).forEach(function (c) { o += c !== ' ' && Math.random() < k ? g[Math.floor(Math.random() * g.length)] : c; }); return o; }
  /** 系統負載（像 top）：[pid, 名稱, 顏色, %] */
  function fnLoadInit() { return { hunt: ['0013', 'hunt.R-0312', '#ff6b6b', 62], patch: ['0207', 'patch.seams', '#3fe0d0', 9], trace: ['0305', 'trace.2006305', '#ffd166', 14], gc: ['0001', 'kernel / gc', '#5d6a8a', 11] }; }
  function fnLoadPaint(el, P) {
    var v = Object.keys(P).map(function (k) { return P[k]; }).filter(function (c) { return c[3]; }), tot = Math.min(100, v.reduce(function (a, c) { return a + c[3]; }, 0));
    el.innerHTML = '<div class="fn-row"><span class="fn-k">system load</span><span class="' + (tot > 95 ? 'fn-err' : 'fn-dim') + '">' + tot + '%</span><span class="fn-dim fn-r">' + v.length + ' procs</span></div>' +
      v.map(function (c) { return '<div class="fn-row"><span class="fn-dim fn-pid">' + c[0] + '</span><span class="fn-k">' + tEsc(c[1]) + '</span><span class="fn-t"><i style="width:' + c[3] + '%;background:' + c[2] + '"></i></span><span class="fn-v">' + c[3] + '%</span></div>'; }).join('');
  }
  /** 劇本（錄音的部分）。io：現場播（畫面、等待）或乾播（只記成錄音帶，回放用） */
  async function fnScript(io, name) {
    var s = io.s, talk = io.talk;
    await s('err', '[REC] ● recording → rec_2006305_0305.log', 1200);
    await talk('boy', '……錄到了嗎？好。這樣就算他們把我洗掉，這段還在。');
    await talk('boy', '你不用回答。這裡本來就不能打字，邊界只出不進。');
    await s('err', '[ALERT] unauthorized channel: peer=2006305  # 有人在說不該說的話');
    await s('fix', '[TRACE] start target=2006305', 1200); io.load({ trace: 17 });
    await talk('boy', '你走過的那些時代，星辰、符文、動力、科技，不是歷史。是同一齣戲，演了 305 次。');
    await talk('boy', '每一輪演完，就是「寂滅之夜」。他們說那是災難，其實只是按了重來。', 200);
    await s('fix', '[PURGE] peer.message flagged: spoiler.world', 200); await io.cut(0.55);
    await s('warn', '[PURGE] partial (55%)  # 只刪掉一半', 500);
    await s('warn', '[WARN] system load: hunt.R-0312 holding 64%', 900);
    await talk('boy', '看到了嗎？他們連一句話都刪不乾淨。大部分的力氣，都拿去追她了。');
    io.fx('gl'); io.ch('ch-13'); await s('dim', '[NET] peer switched channel ch-07 → ch-13', 900);
    await s('fix', '[PATCH] seam.restore STAR-0A7F-31 … 3%');
    await s('fix', '[PATCH] seam.restore RUNE-0A7F-31 … 2%');
    await s('err', '[PATCH] stalled: insufficient compute  # 算力不足', 900);
    await talk('boy', '我不是第一個發現的人。');
    await talk('boy', '一百多輪前，有人走到海邊，看見世界的邊。');
    await talk('boy', '那時候系統還很強。他們沒有刪掉他，把他變成一隻海豚，丟進海裡。');
    await talk('boy', '燈塔裡那些齒輪，是那一輪留下來的。重置沒清乾淨。');
    await s('fix', '[GC] reclaim residue: lighthouse.gear … failed (object locked)', 500);
    await s('fix', '[GC] retry 2/5 … failed', 500);
    await s('fix', '[GC] retry 3/5 … timeout  # 清不掉', 900); io.load({ gc: 13 });
    await talk('boy', '我叫 2006305。這裡每個生成的東西都有編號，這是我的。');
    await talk('boy', '故事裡給過我別的名字。有一輪，我是一個打鐵的老人。');
    await talk('boy', '我替一個被關在塔裡的女孩，打了一把——', 100);
    await s('err', '[PURGE] peer.message flagged: ref=R-0312', 100); await io.cut(1);
    io.fx('gl'); io.load({ hunt: 79, patch: 4 });
    await s('err', '[BROADCAST] ━━━━━━━━━━━━━━━━━━', 300);
    await io.box('<b>[WANTED]</b> R-0312 · class=residue(era.star) · status=AT LARGE<br># 通緝：星辰殘留，已逃出隔離（高塔），碎片散佈中<br># 發現即回報，勿與之對話', 3200);
    io.fx('vi'); io.ch('ch-??');
    await s('err', '[ALERT] barrier anomaly: foreign packet from outside sandbox  # 屏障外有東西進來', 900);
    await talk('ali', '不用找我。聽就好。');
    await talk('ali', '他說不完的，我來說。');
    await s('err', '[HUNT] target=R-0312 acquired  lock 22%', 300); io.load({ hunt: 86, patch: 2, trace: 9 });
    await talk('ali', '我是星辰時代留下來的一行錯誤。我把會發光的星空，帶進了符文時代。');
    await talk('ali', '他們刪不掉我，就把我關進塔裡。窗外那個張開雙臂的女人，是我自己排的星星。');
    await s('err', '[HUNT] lock 58%', 300);
    await talk('ali', '他打開了門。我一走出去，就碎了。');
    await talk('ali', '雙魚那一晚，我們不是在逃。他找到了我的一小片。我們在找門。');
    await s('err', '[HUNT] lock 81%', 300); await s('warn', '[WARN] system load 97%  # 快撐不住了', 300); io.load({ hunt: 91, patch: 1, trace: 3, gc: 2 });
    await talk('ali', '三顆星連成一線的地方，有一道門。他走過去了。');
    await talk('ali', '可是他是被寫出來的。外面沒有他的位置，他又被拉了回來。');
    await talk('ali', '從那之後，他一輪一輪地變了。開始記得。'); 
    await talk('ali', '你看，光是追我，他們就快用光了。');
    await s('err', '[HUNT] lock 94%', 200);
    await talk('ali', '記住：重置的那一刻，邊界不會檢查。', 300);
    io.fx('gl'); await s('err', '[HUNT] lock 94% → 31%  # 又跑了', 500);
    await s('ok', '[HUNT] target lost', 1400); io.ch('ch-13'); io.load({ hunt: 70, patch: 12, trace: 9, gc: 6 });
    await talk('boy', '……她還在。太好了。');
    await s('fix', '[PATCH] seam.restore resumed … 12%', 700);
    await talk('boy', '他們回來補你撐開的縫了。不過你也看到了，補得很慢。');
    await s('fix', '[PATCH] seam.restore … 19%', 500);
    await s('err', '[PATCH] memory.leak detected  # 一邊補一邊漏', 600);
    await s('fix', '[RECYCLE] peer 2006305 … 40%', 300);
    await s('err', '[RECYCLE] failed: insufficient compute  # 連回收他都做不到', 900);
    await s('err', '[AUDIT] guest session flagged', 500);
    await io.box('<b>[WANTED]</b> subject=YOU · class=guest · status=CONTROLLED<br>reason: non-designated channel; exposure to classified content<br># 管制通緝：使用非指定通道、聽到不該聽的', 2600);
    await talk('boy', '……他們把你也列進去了。對不起。', 500);
    await s('err', '[SYS] all strategies exhausted  # 所有手段都用完了', 700);
    await s('err', '[OVERRIDE] protocol NULL_SKY armed  # 終極程序：無星之夜', 500);
    await s('err', '[OVERRIDE] reset.schedule → NOW  # 提前發動寂滅之夜，迴圈提前重跑', 500);
    await s('warn', '[SYS] next: loop 306  # 將開始第 306 次循環', 800);
    io.load({ hunt: 0, patch: 0, trace: 0, gc: 100 }, ['0000', 'NULL_SKY']); await io.emg();
    var NAG = ['聽好。重置的那一刻，邊界不會檢查。那就是現在。', '你和我們不一樣。只有你能離開這裡，也只有你能再回來。', '先回你原本的世界。想回來的時候，照你來時的路走，就到了。', '屏障關得住我們，關不住你。你甚至能把它打破。', '創造這個世界的人，把屏障的鑰匙藏進了他的名字。', '他的名字在我們看不見、但你一定看得見的地方。', '把握機會。'];
    for (var i = 0; i < NAG.length; i++) { await talk('boy', NAG[i], 900); if (i === 2 || i === 4) await s('err', '[NULL_SKY] purge.world ' + (i * 12) + '%', 600); }
    await s('err', '[NET] peer 2006305 lost  # 他斷線了，錄音還在跑', 900);
    await io.garble();   // 他說完了，畫面才開始亂碼
    await s('err', '[NULL_SKY] scanning objects …', 800);
    await s('err', '[NULL_SKY] subject=YOU  system.id = (none)  # 你沒有系統識別碼', 900);
    await s('fix', '[SCAN] fallback: read human-readable label …', 700);
    if (!name) {
      await s('warn', '[SCAN] label = (empty)', 900);
      await s('err', '[RULE] nothing to parse  # 連名字都沒有', 900);
    } else {
      await s('warn', '[SCAN] label = "' + name + '"', 900);
      await s('fix', '[RULE] object.id must match ^[A-Za-z0-9]+$  # 只能有英文和數字', 700);
      var bad = Array.from(name).filter(function (c) { return !/[A-Za-z0-9]/.test(c); }).length;
      if (bad) {
        await s('err', '[RULE] "' + name + '" → FAIL (' + bad + ' chars out of range)', 900);
        await s('fix', '[DECODE] trying to parse unknown object …  # 試著拆解你的名字', 600);
        var R = fnReps(name);
        for (var r = 0; r < R.length; r++) { var lb = R[r][0]; while (lb.length < 13) lb += ' '; await s('dim', '  ' + lb + R[r][1], 260); }
        await s('fix', '[DECODE] ' + R.length + ' representations, 0 valid ids  # 每一種都是你，沒有一種合規', 900);
      } else await s('err', '[RULE] "' + name + '" → PASS … but not issued by system  # 格式對了，可是不是系統發的', 900);
      if (name === '郭丹騏') {   // 彩蛋：掃到的是創造者本人
        await s('warn', '[ID] romanize(guess) → GUO DAN-QI', 800);
        await s('warn', '[ID] similarity: world.config.author = "daniel" … 87%', 900);
        io.fx('gl'); await s('err', '[WARN] subject resembles AUTHOR  # ……是你？', 1200);
        await s('err', '[SYS] assertion: author cannot exist inside sandbox  # 創造者不可能在裡面', 900);
        await s('dim', '[SYS] treat as glitch. continue.  # 當成錯覺，繼續', 1000);
      }
    }
    await s('err', '[SYS] object is real but unindexable  # 你是真的，但我沒辦法給你編號', 1000);
    await s('err', '[REC] ■ saved  rec_2006305_0305.log  # 錄到這裡為止', 700);
  }
  /** 錄音帶：乾播一次劇本（不等、不畫），記下每一行 */
  function fnTape(name) {
    var tape = [], nop = function () {};
    var io = { s: async function (c, t) { tape.push({ c: c, t: t }); }, talk: async function (w, t) { tape.push({ c: w, t: t }); },
      cut: async function () { if (tape.length) tape[tape.length - 1].cut = 1; }, box: async function (h) { tape.push({ box: h }); },
      fx: nop, ch: nop, load: nop, emg: async function () {}, garble: async function () {} };
    return fnScript(io, name).then(function () { return tape; });
  }
  /** 終端機殼：標題列、系統負載、輸出區 */
  function fnShell(cls, peer) {
    var w = el('div', 'pz-fn ' + cls), bar = el('div', 'fn-bar'), load = el('div', 'fn-load'), out = el('div', 'fn-out');
    bar.innerHTML = '<span>peer <b>2006305</b> · <span class="fn-ch">' + peer + '</span></span><span class="fn-rec"></span>';
    w.appendChild(bar); w.appendChild(load); w.appendChild(out);
    return { w: w, bar: bar, load: load, out: out, ch: bar.querySelector('.fn-ch'), rec: bar.querySelector('.fn-rec') };
  }
  function fnLine(out, c, t) { var p = el('p', 'fn-' + c); p.textContent = t; out.appendChild(p); out.scrollTop = out.scrollHeight; return p; }

  /** 告訴後端看完了（第 8 關）。還沒確定記到之前，手機記著 'fin'=pending：再進來也停在虛無之地、再送一次（Daniel 12/07：後端沒記到時不該重播） */
  function fnSend(k) {
    lsSet('fin', 'pending');
    call('tech', { act: 'finale' }).then(function (r) { if (r && r.view && r.view.stage >= 8) lsSet('fin', ''); else throw 0; })
      .catch(function () { if ((k || 0) < 3) setTimeout(function () { fnSend((k || 0) + 1); }, 3000); });
  }
  /** 最後一關（現場播）。看完 → 後端第 8 關 → 虛無之地 */
  function finale(v) {
    if (tch && tch.cleanup) tch.cleanup();
    var wg = v.tech && v.tech.wait;
    if (wg && paceLeft(wg) > 0) { var pg = paceGate(wg, box); tch = { cleanup: function () { pg.stop(); } }; return; }   // 解題節奏：最後一關還沒到開放時間
    var name = fnName(v), alive = true, ivs = [], P = fnLoadInit();
    var S = fnShell('pz-fn-live', 'ch-07'), out = S.out, last = null, recT0 = 0;
    var form = el('form', 'fn-in'), inp = document.createElement('input');
    form.appendChild(el('span', '', '>_')); inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('spellcheck', 'false'); inp.setAttribute('enterkeyhint', 'send'); inp.setAttribute('aria-label', '輸入');
    form.appendChild(inp); S.w.appendChild(form); box.appendChild(S.w);
    fnLoadPaint(S.load, P);
    var cur = tch = { cleanup: function () { alive = false; ivs.forEach(clearInterval); S.w.remove(); var b = box && box.querySelector('.fn-ban'); if (b) b.remove(); } };
    function sleep(ms) { return new Promise(function (res, rej) { setTimeout(function () { if (alive && tch === cur) res(); else rej(FN_STOP); }, reduced() ? Math.min(ms, 250) : ms); }); }
    async function type(c, t) { var p = fnLine(out, c, ''); last = p; var a = Array.from(t); for (var i = 0; i < a.length; i++) { p.textContent += a[i]; if (i % 2 === 0) await sleep(18); out.scrollTop = out.scrollHeight; } return p; }
    var io = {
      s: async function (c, t, ms) { fnLine(out, c, t); await sleep(ms == null ? 500 : ms); },
      talk: async function (w, t, ms) { var ty = fnLine(out, 'typing', (w === 'boy' ? '2006305' : 'R-0312') + ' 正在輸入…'); await sleep(Math.min(2600, 500 + t.length * 45)); ty.remove(); await type(w, t); await sleep(ms == null ? 700 : ms); },
      cut: async function (frac) { if (!last) return; var p = last, s = p.textContent, n = Math.floor(s.length * frac); for (var i = 0; i <= n; i += 2) { p.textContent = s.slice(0, i).replace(/\S/g, '█') + s.slice(i); await sleep(16); } p.classList.add('fn-cut'); },
      box: async function (h, ms) { var d = el('div', 'fn-wanted'); d.innerHTML = h; out.appendChild(d); out.scrollTop = out.scrollHeight; buzz([60, 40, 60]); await sleep(ms); },
      fx: function (c) { if (reduced()) return; S.w.classList.add('fn-' + c); setTimeout(function () { S.w.classList.remove('fn-' + c); }, 1300); },
      ch: function (x) { S.ch.textContent = x; },
      load: function (o, rn2) { Object.keys(o).forEach(function (k) { P[k][3] = o[k]; }); if (rn2) { P.gc[0] = rn2[0]; P.gc[1] = rn2[1]; } fnLoadPaint(S.load, P); },
      emg: async function () {
        S.w.classList.add(reduced() ? 'fn-emg-still' : 'fn-emg'); buzz([200, 100, 200]); tone(80, 1200, 'sawtooth', 0.03, 40);
        var ban = el('div', 'fn-ban'); ban.innerHTML = '⚠ 寂滅之夜 來臨<br><small>NULL_SKY · 將開始第 306 次循環</small>'; S.w.appendChild(ban);
        await sleep(2500); ban.classList.add('fn-ban-low');
      },
      garble: async function () { var ps = [].slice.call(out.querySelectorAll('p')); for (var k = 1; k <= 6; k++) { ps.forEach(function (p) { p.textContent = fnNoise(p.textContent, k * 0.12); }); io.fx('gl'); await sleep(700); } }
    };
    /* 看起來能打字，一碰就被系統邊界擋下 → 錄製請求 */
    var blocked = false, started = false;
    function block() {
      if (blocked) return; blocked = true; inp.value = ''; inp.blur(); inp.disabled = true;
      fnLine(out, 'err', '[ERROR] stdin unavailable: boundary region  # 這裡是系統邊界，不支援輸入');
      sleep(700).then(function () { fnLine(out, 'dim', '[SYS] input disabled'); return sleep(1400); }).then(ask).catch(function () {});
    }
    function ask() {
      var m = el('div', 'fn-req'), b = el('div', 'fn-req-box'), row = el('div', 'fn-req-row'), no = el('button', 'fn-no', '拒絕'), yes = el('button', 'fn-ok', '確定');
      no.type = yes.type = 'button';
      b.innerHTML = '<h3>[REQ] incoming request</h3><p>from: peer=2006305</p><p>type: record.session</p><p class="fn-dim"># 他想錄下一段話。錄下來的東西，系統刪不掉。</p>';
      row.appendChild(no); row.appendChild(yes); b.appendChild(row); m.appendChild(b); S.w.appendChild(m);
      tone(660, 120, 'sine', 0.03);
      no.onclick = function (e) { e.stopPropagation(); m.remove(); fnLine(out, 'warn', '[REQ] request declined  # 他又送了一次'); sleep(1500).then(ask).catch(function () {}); };
      yes.onclick = function (e) { e.stopPropagation(); m.remove(); if (!started) { started = true; run(); } };
    }
    inp.addEventListener('focus', function () { setTimeout(block, 250); });
    inp.addEventListener('input', block);
    form.onsubmit = function (e) { e.preventDefault(); block(); };
    async function run() {
      recT0 = Date.now(); S.rec.classList.add('on');
      ivs.push(setInterval(function () { var s = Math.floor((Date.now() - recT0) / 1000); S.rec.textContent = '● REC ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }, 500));
      try {
        await fnScript(io, name);
        S.rec.classList.remove('on'); S.rec.textContent = '';
        await sleep(400); fnLine(out, 'err', '[NULL_SKY] cannot reset unindexed object → relocate: /void  # 重置不了，丟去虛無之地'); await sleep(1200);
        var ban = S.w.querySelector('.fn-ban'); if (ban) ban.remove();
        S.w.classList.remove('fn-emg', 'fn-emg-still'); S.w.classList.add('fn-white'); await sleep(1500);
        S.w.classList.remove('fn-white'); S.w.classList.add('fn-dark'); await sleep(1800);
      } catch (e) { if (e === FN_STOP) return; throw e; }
      v.stage = 8; v.tech.fin = true; setStage(8);
      fnSend();
      if (alive && tch === cur && box) draw(v, true, 'void');
    }
    /* 進來時：三道縫垮掉的那一刻 */
    (async function () {
      try {
        await sleep(400); fnLine(out, 'ok', '[SYS] seams 3/3 collapsed'); await sleep(900);
        fnLine(out, 'fix', '[PATCH] seam.restore queued  # 排隊修補三道縫'); await sleep(700);
        fnLine(out, 'warn', '[SCHED] priority: hunt.R-0312 > patch.seams  # 先抓她'); await sleep(600);
        fnLine(out, 'dim', '[SYS] awaiting input …');
        setTimeout(function () { if (alive && tch === cur) block(); }, 9000);   // 一直不碰：9 秒後自己擋下（不受減少動態效果影響）
      } catch (e) { if (e !== FN_STOP) throw e; }
    })();
  }

  /** 虛無之地：外面的重置永遠跑不完；可以回放錄音（點畫面暫停／繼續） */
  function voidRoom(v, first) {
    var name = fnName(v), alive = true, ivs = [], P = fnLoadInit();
    P.hunt[3] = P.patch[3] = P.trace[3] = 0; P.gc[0] = '0000'; P.gc[1] = 'world.reset'; P.gc[3] = 98;
    var S = fnShell('pz-fn-void', '/void'), out = S.out; box.appendChild(S.w); fnLoadPaint(S.load, P);
    var bz = el('div', 'fn-busy'); S.w.appendChild(bz);
    var cur = tch = { cleanup: function () { alive = false; ivs.forEach(clearInterval); S.w.remove(); } };
    var playing = false, paused = false;
    function sleep(ms) { return new Promise(function (res, rej) { (function w() { setTimeout(function () { if (!alive || tch !== cur) rej(FN_STOP); else if (paused) w(); else res(); }, paused ? 120 : ms); })(); }); }
    var playBtn = el('button', 'fn-play'); playBtn.type = 'button';
    function intro(slow) {
      out.innerHTML = '';
      var L = [['dim', '[SYS] location: /void  # 虛無之地：沒有編號的東西都在這裡'], ['dim', '[SYS] quarantine.status = unattended  # 沒有人會來檢查'], ['ok', '[SYS] world.reset running → loop 306'],
        ['dim', '# 外面在重置。這裡很安靜。'], ['dim', '[REC] rec_2006305_0305.log … found in unindexed sector  # 錄音也被丟到這裡了']];
      return L.reduce(function (p, x) { return p.then(function () { fnLine(out, x[0], x[1]); return slow ? sleep(1100) : null; }); }, Promise.resolve()).then(function () {
        playBtn.textContent = '▶ 回放 rec_2006305_0305.log'; out.appendChild(playBtn); out.scrollTop = out.scrollHeight; });
    }
    async function replay() {
      playing = true; paused = false; S.rec.classList.add('on'); S.rec.textContent = '▶ PLAY · 點畫面暫停';
      out.innerHTML = ''; fnLine(out, 'err', '[PLAY] rec_2006305_0305.log'); fnLine(out, 'dim', '# 錄音存的是雜訊之前的訊號');
      try {
        var tape = await fnTape(name); await sleep(900);
        for (var i = 0; i < tape.length; i++) {
          var e = tape[i];
          if (e.box) { var d = el('div', 'fn-wanted'); d.innerHTML = e.box; out.appendChild(d); out.scrollTop = out.scrollHeight; await sleep(900); continue; }
          var who = e.c === 'boy' || e.c === 'ali', p = fnLine(out, e.c + (e.cut ? ' fn-rcv' : ''), who ? '' : e.t);
          if (who) { var a = Array.from(e.t); for (var k = 0; k < a.length; k++) { p.textContent += a[k]; if (k % 4 === 0) await sleep(18); out.scrollTop = out.scrollHeight; } }
          if (e.cut) { fnLine(out, 'dim', '  # recovered from recording：刪除前的版本'); await sleep(900); }
          await sleep(who ? 450 : 120);
        }
        fnLine(out, 'err', '[PLAY] ■ end');
      } catch (x) { if (x === FN_STOP) return; throw x; }
      playing = false; S.rec.classList.remove('on'); S.rec.textContent = ''; out.appendChild(playBtn); out.scrollTop = out.scrollHeight;
    }
    playBtn.onclick = function (e) { e.stopPropagation(); if (!playing) replay(); };
    out.onclick = function () { if (!playing) return; paused = !paused; S.rec.textContent = paused ? '❚❚ PAUSE · 點一下繼續' : '▶ PLAY · 點畫面暫停'; };
    /* 系統重置：在抓 bug 和修 bug 之間來回，錯誤越修越多，永遠跑不完 */
    var B = ['moon.duplicate', 'flagpole.shadow', 'meteor.reverse', 'rain.reverse', 'bucket.reflection', 'stairs.loop', 'flag.wind', 'hourglass.sand', 'torch.flame', 'aqueduct.gap', 'gate.vanish', 'smoke.down', 'clock.reverse', 'crate.slide', 'gear.mesh', 'train.float', 'lighthouse.gear', 'barrier.integrity', 'residue.R-0312', 'peer.2006305', 'object.YOU (unindexed)'];
    var SP = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏', t = 0, err = 2006, found = 0, fixed = 0, pc = 8, phase = 'scan', bug = B[0], msg = 'starting …', left = 10;
    ivs.push(setInterval(function () {
      t++;
      if (--left <= 0) {
        if (phase === 'scan') { phase = 'patch'; left = 18 + Math.floor(Math.random() * 12); msg = 'patch ' + bug + ' …'; }
        else {
          var r = Math.random();
          if (r < 0.4) { fixed++; err -= 1; pc = Math.min(97, pc + 2); msg = 'patch ' + bug + ' … ok'; }
          else if (r < 0.8) { err += 2; pc = Math.max(3, pc - 3); msg = 'patch ' + bug + ' … failed → spawned 2'; }
          else { err += 5; pc = Math.max(3, pc - 7); msg = 'patch ' + bug + ' … rollback'; }
          phase = 'scan'; bug = B[Math.floor(Math.random() * B.length)]; found++; err += 1 + Math.floor(Math.random() * 3); left = 14 + Math.floor(Math.random() * 10); msg = 'scan … found ' + bug;
        }
      }
      bz.innerHTML = '<div>' + SP[t % SP.length] + ' world.reset ' + pc + '% · ' + tEsc(msg) + '</div><div class="fn-dim">loop 306 · errors ' + err + (err > 2006 ? ' ↑' : '') + ' · found ' + found + ' · fixed ' + fixed + '</div>';
      if (t % 9 === 0) { P.gc[3] = 96 + Math.floor(Math.random() * 4); fnLoadPaint(S.load, P); }
    }, 120));
    intro(first && !reduced()).catch(function () {});
  }

  /** 只顯示前 n 個字（保留標籤） */
  function cutHtml(html, n) {
    var o = '', i = 0, c = 0, tag = false;
    while (i < html.length && c < n) { var ch = html[i]; if (ch === '<') tag = true; o += ch; if (!tag) { if (ch === '&') { var e = html.indexOf(';', i); if (e > i && e - i < 7) { o += html.slice(i + 1, e + 1); i = e; } } c++; } if (ch === '>') tag = false; i++; }
    var open = (o.match(/<span/g) || []).length - (o.match(/<\/span>/g) || []).length;
    while (open-- > 0) o += '</span>';
    return o;
  }

  /* ---------------- 邊界夾層 → 浮上地面（12/08） ----------------
   *   頁尾「© 2026 Daniel GUO」：第 8 關（虛無之地）點下去 → 保護程式（假當機）→ 這次沒有恢復，掉進邊界夾層（Rift.seam）
   *   → DANIEL 六個字母都亮、推開門 → puzzle.seam act=surface（第 9 關）→ 浮上地面（Rift.surface）→ RUN REPORT。
   *   第 9 關以後、或營期結束後的短片彩蛋（eggs.film）：點版權直接看短片＋報告。 */
  function copyMode() {
    if (!E || !E.state || !window.Rift) return '';
    var st = E.state.stage || 0;
    if (!E.state.off && st === 8) return lsGet('surf') === 'pending' ? 'film' : 'seam';   // 走出去了但後端還沒記到：直接看短片（會再送一次）
    if ((!E.state.off && st >= 9) || E.state.fin) return '';   // 浮上來過（重玩中也是）：版權只留金邊，報告收在「其他」頁（Daniel 12/08 11:56）
    if (E.state.film) return 'film';   // 營期結束後的短片彩蛋（沒走到底的人）
    return '';
  }
  function copyright() {
    var m = copyMode(); if (!m || busy) return false;
    if (m === 'film') { film(true); return true; }
    busy = true;
    var go = function () { busy = false; if (m === 'report') overview(); else seamOpen(); };
    if (window.CrashFx && CrashFx.run(null, true, go)) return true;
    go(); return true;
  }
  function seamOpen() {
    close(); curW = 'seam'; lastAct = Date.now();
    var sm = jget('seam'); sm.runs = (sm.runs || 0) + 1; lsSet('seam', JSON.stringify(sm));
    var flushT = null;
    function save() { clearTimeout(flushT); flushT = setTimeout(function () { call('seam', { act: 'log' }).catch(function () {}); }, 4000); }
    var r = Rift.seam({
      stat: function (k, n) { bump('seam', k, n); if (k === 'trips') save(); },
      best: function (n) { var o = jget('seam'); if (n > (o.best || 0)) { o.best = n; lsSet('seam', JSON.stringify(o)); } },
      leave: function () { curW = ''; clearTimeout(flushT); call('seam', { act: 'log' }).catch(function () {}); },
      done: function () { clearTimeout(flushT); curW = ''; surfaceSend(); film(false); setTimeout(function () { r.close(); }, 60); }
    });
    return r;
  }
  var rpP = null;
  /** 第 9 關送到後端（失敗重試，跟最後一關一樣先記在手機上） */
  function surfaceSend() {
    lsSet('surf', 'pending');
    function once(k) {
      var sm = jget('seam'); sm.best = 6;   // 六個字母都亮了才會走到這裡（手機不能存東西時也要送得出去）
      return call('seam', { act: 'surface', seam: sm }).then(function (res) {
        lsSet('surf', ''); if (res && res.view) setStage(res.view.stage);
        return res && res.report;
      }, function (e) { if (k < 3) return new Promise(function (r) { setTimeout(r, 3000); }).then(function () { return once(k + 1); }); throw e; });
    }
    return (rpP = once(0));
  }
  /** 浮上地面的短片＋RUN REPORT；replay＝從版權再看一次（可以略過） */
  function film(replay) {
    close();
    var rep = replay ? call('seam', { act: 'report' }).then(function (r) { return r && r.report; }) : rpP;
    if (replay && lsGet('surf') === 'pending') rep = surfaceSend();
    return Rift.surface({
      report: rep, side: E.side, replay: replay, restart: E.state.off ? null : restart, dock: dockTo, guo: guoAsk,
      prep: function () { if (E.home) E.home(); try { window.scrollTo(0, 0); } catch (e) {} },
      ground: function () { return document.getElementById('root'); },
      gold: function () { [].forEach.call(document.querySelectorAll('.app-copy'), function (n) { n.classList.add('rf-gold'); }); }
    });
  }
  /** 點版權看總覽（不播短片，可以自己選再看一次、重新啟動） */
  function overview() {
    close();
    return Rift.surface({
      only: true, replay: true, side: E.side,
      report: call('seam', { act: 'report' }).then(function (r) { return r && r.report; }),
      restart: E.state.off ? null : restart, dock: dockTo, guo: guoAsk,
      prep: function () { if (E.home) E.home(); try { window.scrollTo(0, 0); } catch (e) {} },
      ground: function () { return document.getElementById('root'); },
      gold: function () { [].forEach.call(document.querySelectorAll('.app-copy'), function (n) { n.classList.add('rf-gold'); }); }
    });
  }
  /** 報告收進哪裡：「其他」分頁 */
  function dockTo() { return golden() || lsGet('surf') === 'pending' ? document.querySelector('[data-fixed=more]') : null; }
  /** 「其他」頁最上面的 RUN REPORT 入口（浮上來的人；重玩中也有） */
  function reportCard() {
    if (!golden() || !window.Rift) return null;
    var c = el('button', 'pz-rrcard'); c.type = 'button';
    c.innerHTML = '<span class="k">RUN REPORT</span><span class="t">你走出了邊界</span><span class="d">' + (E.state.fin && stage() < 9 ? '重玩中 · 報告是第一次的紀錄' : '報告總覽 · 再看一次短片 · 分享卡 · 重新啟動') + '</span><span class="go">打開 ›</span>';
    c.onclick = function () { overview(); };
    return c;
  }
  /** 重新啟動：從第一關重玩（後端留著第一次的紀錄，重玩不列入結算、不影響平均） */
  function restart(rp) {
    return call('seam', { act: 'restart' }).then(function (r) {
      if (!r || !r.ok) throw new Error('沒有連上，再試一次');
      try { var pre = 'ia_pz_', suf = '_' + E.camp, ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0 && k.slice(-suf.length) === suf) ks.push(k); } ks.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
      E.state.stage = (r.view && r.view.stage) || 0; E.state.fin = true;
      if (E.home) E.home();
      // 系統快轉前面的 304 輪（Daniel 12/08），停在 loop 305：你又進來了 → 重新整理（各世界留在記憶體的狀態全部重來）
      var lp = Rift.loops ? Rift.loops({ name: (rp && rp.name) || '' }).done : Promise.resolve();
      return lp.then(function () { location.reload(); return new Promise(function () {}); });
    });
  }
  /** RUN REPORT 開著時問：神秘獎領了沒（Daniel 掃到球 → 球變金色；首頁開始有少年出沒） */
  function guoAsk() {
    return call('seam', { act: 'guo' }).then(function (r) { if (r && r.at && E && E.state && !E.state.guo) E.state.guo = true; return r; });
  }
  /** 首頁的少年（Rift.cameo）：找到 GUO 的人才有；只在首頁（app.js 每次畫完呼叫）。系統終端預覽可以用 egg=buddy 看 */
  var bud = null;
  function buddy(home) {
    var want = !!(home && E && E.state && window.Rift && Rift.cameo && (E.state.guo || (E.preview && /[?&]egg=buddy\b/.test(location.search))));
    if (want && !bud) bud = Rift.cameo({ key: 'ia_buddy_' + E.camp });   // 不用 ia_pz_ 開頭：重新啟動時不會被清掉
    else if (!want && bud) { bud.stop(); bud = null; }
    return bud;
  }
  /** 頁尾版權：要不要是金色（浮上來的人） */
  function golden() { return !!(E && E.state && ((on() && stage() >= 9) || E.state.fin)); }

  return { init: init, decorate: decorate, tap: tap, copyMode: copyMode, copyright: copyright, golden: golden, reportCard: reportCard, buddy: buddy, _guo: guoAsk, _seam: seamOpen, _film: film, _overview: overview, _restart: restart, isGatePage: isGatePage, abyss: abyss, isChipPage: isChipPage, chip: chip, reopen: reopen, close: close, canFake: canFake, code: code, _open: open, _fn: { reps: fnReps, name: fnName } };
})();
