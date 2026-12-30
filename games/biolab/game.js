/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 測試資源包「菌物實驗室」（密室逃脫）：研究站被駭，玩家手上的終端由 AI 母體服務。
 *   學員（小隊共用進度，頻道 sqN-biolab）：
 *     ・開機：被駭的紅色畫面 → AI 母體接管（藍色）→ 進入系統，開始計時
 *     ・工具：Big5 解碼器（一開始就能用）、成分分析（解出第一個病例號後開放）、系統維護（清醒碼）、
 *             光譜儀（成分分析掃到目標試管後開放；清醒是支線，只影響電子鎖）、隔離系統（光譜成功後開放）、感染者辨識 SOP、求救 AI 母體（每隊 helpMax 次：玩家送請求、關主選提示授予）
 *   關主：8 題進度打勾（系統偵測到的先標出來）、各隊總覽、開始計時、加一次求救、重設；
 *         電子鎖（view=lock，選好鎖和小隊後整頁鎖住，退出要密碼）；列印頁（view=print：試管標籤 QR、光譜對照圖）關主畫面沒有入口，要用網址開
 * 所有判斷在手機上算，玩家送的事件由每支手機自己重新驗證（不信任 ok 旗標）；打勾、加求救、重設只認工作人員送的。
 */
CampGame.register({
  mount: function (el, host) {
    var D = blCfg(host.data), view = host.param('view');
    if (host.mode === 'master' && view === 'print') return blPrint(el, host, D);
    if (host.mode === 'master' && view === 'lock') return blLock(el, host, D);
    if (host.mode === 'master') return blMaster(el, host, D);
    blPlayer(el, host, D);
  }
});

/* ---------------- 共用 ---------------- */
function blPad(n) { return (n < 10 ? '0' : '') + n; }
function blClear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
function blHm(t) { var d = new Date(Number(t) + 8 * 3600000); return blPad(d.getUTCHours()) + ':' + blPad(d.getUTCMinutes()); }
function blClock(ms) { var neg = ms < 0; ms = Math.abs(ms); var s = Math.floor(ms / 1000); return (neg ? '+' : '') + blPad(Math.floor(s / 60)) + ':' + blPad(s % 60); }
function blNorm(v) { return String(v || '').toUpperCase().replace(/[\s\-_.,，。、]/g, ''); }
function blHash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function blRand(seed) { var x = blHash(seed) || 1; return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
function blArr(v) { return Array.isArray(v) ? v : []; }
/** AI 母體的標誌：三層旋轉環＋六角核心（純 CSS 動畫） */
/** 電子鎖音效（手機合成，不用素材）：隔間＝電子嗶聲（每個鍵音高不同），大門＝厚重機械鍵；
 *  kind: key / clear / bad / guard / open。跟遊戲頁共用靜音設定（ia_gfx_mute）。 */
function blSfx(kind, skin, idx) {
  try {
    if (localStorage.getItem('ia_gfx_mute') === '1') return;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    var ac = blSfx.ac || (blSfx.ac = new AC()); if (ac.state === 'suspended') ac.resume();
    var T = ac.currentTime, gate = skin === 'gate';
    var tone = function (f, at, len, type, vol, f2) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, T + at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + at + len);
      g.gain.setValueAtTime(0.0001, T + at); g.gain.exponentialRampToValueAtTime(vol || 0.15, T + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, T + at + len);
      o.connect(g); g.connect(ac.destination); o.start(T + at); o.stop(T + at + len + 0.03);
    };
    var noise = function (at, len, vol, hp) {
      var n = Math.floor(ac.sampleRate * len), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
      var src = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      src.buffer = buf; f.type = 'highpass'; f.frequency.value = hp || 1200; g.gain.value = vol || 0.2;
      src.connect(f); f.connect(g); g.connect(ac.destination); src.start(T + at);
    };
    var steps = [0, 2, 4, 5, 7, 9, 11, 12, 14];
    if (kind === 'key') {
      if (gate) { noise(0, 0.05, 0.25, 900); tone(140, 0, 0.09, 'square', 0.1, 90); }
      else tone(1046 * Math.pow(2, steps[(idx || 0) % steps.length] / 12 / 2), 0, 0.08, 'sine', 0.16);
    } else if (kind === 'clear') { if (gate) noise(0, 0.12, 0.2, 500); else { tone(880, 0, 0.06, 'sine', 0.12); tone(660, 0.06, 0.08, 'sine', 0.12); } }
    else if (kind === 'bad') { tone(gate ? 110 : 330, 0, 0.18, 'square', 0.12); tone(gate ? 104 : 311, 0.2, 0.3, 'square', 0.12); }
    else if (kind === 'guard') { noise(0, 0.22, 0.3, 300); tone(60 + Math.random() * 40, 0, 0.2, 'sawtooth', 0.12, 40); tone(1800 + Math.random() * 1500, 0.04, 0.05, 'square', 0.05); }
    else if (kind === 'open') {
      // 解鎖：先一聲「喀」（門閂彈開），再一段上升的提示音、最後長音停住，讓旁邊的人也聽得到
      if (gate) { noise(0, 0.12, 0.4, 250); tone(70, 0, 0.6, 'sawtooth', 0.16, 45); noise(0.08, 0.7, 0.22, 200); [392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.55 + i * 0.13, 0.35, 'triangle', 0.2); }); [523, 659, 784].forEach(function (f) { tone(f, 1.1, 1.0, 'triangle', 0.13); }); }
      else { noise(0, 0.07, 0.4, 400); tone(160, 0, 0.12, 'square', 0.12, 70); [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.12 + i * 0.1, 0.3, 'sine', 0.24); }); [988, 1319].forEach(function (f) { tone(f, 0.55, 0.9, 'sine', 0.14); }); }
    }
  } catch (e) {}
}

/** SOP 文件（系統裡的綱要、列印的細則共用）：研究站正式文件樣式 */
function blSopDoc(h, D, list, kind, foot, one) {
  var hx = function () {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 40 40'); svg.setAttribute('class', 'bl-dlogo');
    [['polygon', { points: '20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5' }], ['polygon', { points: '20,11 27.5,15.5 27.5,24.5 20,29 12.5,24.5 12.5,15.5' }], ['circle', { cx: 20, cy: 20, r: 3 }]].forEach(function (a) {
      var e = document.createElementNS(ns, a[0]); Object.keys(a[1]).forEach(function (k) { e.setAttribute(k, a[1][k]); }); svg.appendChild(e); });
    return svg;
  };
  var date = String(D.labDate || '').replace(/-/g, '.') || '—';
  return h('div', { class: 'bl-doc' + (one ? ' one' : '') },
    h('div', { class: 'bl-dwm' }, 'INTERNAL'),
    h('div', { class: 'bl-dhead' }, hx(), h('div', { class: 'grow' }, h('div', { class: 'bl-dorg' }, (D.title || '菌物研究站')), h('div', { class: 'bl-dorg2' }, 'BIOSAFETY OPERATING PROCEDURE')),
      h('div', { class: 'bl-dno' }, h('b', null, 'SOP-07'), h('span', null, 'REV. 3'))),
    h('div', { class: 'bl-dtitle' }, '疑似感染者辨識與管制程序'),
    h('div', { class: 'bl-dmeta' }, h('span', null, kind), h('span', null, '機密等級　內部'), h('span', null, '核定　站長室')),
    h('div', { class: 'bl-dsecs' }, list.map(function (x) {
      return h('div', { class: 'bl-dsec' }, h('div', { class: 'bl-dcode' }, x.code ? '§ ' + x.code : ''), h('div', { class: 'grow' }, x.title ? h('div', { class: 'bl-dst' }, x.title) : null, h('div', { class: 'bl-dtx' }, x.text)));
    })),
    h('div', { class: 'bl-dfoot' }, h('span', { class: 'grow' }, foot), h('span', { class: 'bl-dstamp' }, '已核定')));
}

function blCore(size, cls) {
  var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'bl-core' + (cls ? ' ' + cls : '')); svg.style.width = svg.style.height = (size || 56) + 'px';
  function el(tag, a) { var e = document.createElementNS(ns, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.appendChild(e); return e; }
  el('circle', { cx: 50, cy: 50, r: 46, class: 'r1' });
  el('circle', { cx: 50, cy: 50, r: 38, class: 'r2' });
  el('circle', { cx: 50, cy: 50, r: 30, class: 'r3' });
  el('polygon', { points: '50,30 67,40 67,60 50,70 33,60 33,40', class: 'hx' });
  el('circle', { cx: 50, cy: 50, r: 8, class: 'eye' });
  return svg;
}

/** 設定整理：補預設、算出答案（有效試管、感染者、大門密碼） */
function blCfg(raw) {
  var D = Object.assign({}, raw);
  D.tubes = blArr(D.tubes).filter(function (t) { return t && t.id; });
  D.waves = blArr(D.waves).filter(function (w) { return w && w.g; });
  D.patients = blArr(D.patients).filter(function (p) { return p && p.name; });
  D.locks = blArr(D.locks).filter(function (l) { return l && l.id; });
  D.steps = blArr(D.steps).filter(function (s) { return s && s.n; });
  // SOP：系統裡只有綱要（sop），紙本細則（sopDocs）；舊格式「標題：內容」字串也認得
  var sopN = function (a) { return blArr(a).map(function (x, i) { if (x && typeof x === 'object') return { code: String(x.code || ''), title: String(x.title || ''), text: String(x.text || '') }; var t = String(x || ''), k = t.indexOf('：'); return { code: '', title: k > 0 ? t.slice(0, k) : '', text: k > 0 ? t.slice(k + 1) : t }; }); };
  D.sop = sopN(D.sop); D.sopDocs = sopN(D.sopDocs);
  D.decoder = D.decoder && typeof D.decoder === 'object' ? D.decoder : {};
  D.helpMax = Math.max(0, Number(D.helpMax) || 0);
  D.minutes = Math.max(1, Number(D.minutes) || 60);
  D.waveBy = {}; D.waves.forEach(function (w) { D.waveBy[w.g] = w; });
  D.tubeBy = {}; D.tubes.forEach(function (t) { D.tubeBy[t.id] = t; });
  var codes = {}; Object.keys(D.decoder).forEach(function (c) { codes[blNorm(D.decoder[c])] = 1; });
  D.targets = D.tubes.filter(function (t) { return codes[blNorm(t.code)]; });
  return D;
}
/** 營期當天（毫秒，台灣日期 00:00）；沒填用今天 */
function blToday(host, D) {
  var m = String(D.labDate || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) - 8 * 3600000;
  var d = new Date(host.now() + 8 * 3600000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 8 * 3600000;
}
function blExpired(host, D, t) {
  var m = String(t.date || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (!m) return true;
  var mo = Number(D.expiryMonths) || 6, y = +m[1], mm = +m[2] - 1 + mo;
  var lim = Date.UTC(y + Math.floor(mm / 12), mm % 12, +m[3]) - 8 * 3600000;
  return blToday(host, D) > lim;
}
/** 密碼冷卻：連錯 3 次要等 30 秒（存在手機上，重新整理也算） */
function blCool(host, key, n, sec) {
  n = n || 3; sec = sec || 30;
  var o = host.load(key, null) || { f: 0, until: 0 };
  return {
    left: function () { return Math.max(0, Math.ceil((o.until - Date.now()) / 1000)); },
    fail: function () { o.f++; if (o.f >= n) { o.f = 0; o.until = Date.now() + sec * 1000; } host.save(key, o); },
    ok: function () { o = { f: 0, until: 0 }; host.save(key, o); }
  };
}
/** 電子鎖四角暗號：「左下,左下,右上,右下,左上」→ ['BL','BL','TR','BR','TL']；留空＝不用 */
function blCornerSeq(D) {
  var map = { '左上': 'TL', '右上': 'TR', '左下': 'BL', '右下': 'BR', TL: 'TL', TR: 'TR', BL: 'BL', BR: 'BR' };
  var out = String(D.cornerSeq == null ? '' : D.cornerSeq).split(/[,，、\s>→-]+/).map(function (x) { return map[x.trim().toUpperCase()] || map[x.trim()] || ''; }).filter(Boolean);
  return out.length >= 3 ? out : [];
}
/** 現在（at）輸入清醒碼要不要再答驗證題：開始後 awakenVerifyMin 分鐘內、而且有設驗證題答案 */
function blAwakenNeedQ(D, start, at) {
  var m = Number(D.awakenVerifyMin) || 0;
  return !!(String(D.awakenQA || '').trim() && m > 0 && start && at < start + m * 60000);
}
/** 清醒碼先顯示的位置（awakenShow：「3」或「1,3」，從 1 算）→ { 索引: 1 } */
function blAwakenShow(D, n) {
  var o = {}; String(D.awakenShow == null ? '' : D.awakenShow).split(/[,，、\s]+/).forEach(function (x) { var i = Math.round(Number(x)) - 1; if (x !== '' && i >= 0 && i < n) o[i] = 1; });
  if (Object.keys(o).length >= n) return {};   // 全部都顯示就等於沒有密碼：不顯示
  return o;
}
/** 光譜儀要的四支：目標試管中沒過期的 */
function blValid(host, D) { return D.targets.filter(function (t) { return !blExpired(host, D, t); }); }
function blInfected(host, D) {
  var ws = {}; blValid(host, D).forEach(function (t) { if (t.wave) ws[t.wave] = 1; });
  return D.patients.filter(function (p) { return ws[p.wave]; });
}
/** 大門密碼：感染者（帶四種特有波的病患）依病歷編號由小到大（0 最前面），取各自的波形代號 */
function blDoor(host, D) {
  var seen = {};
  return blInfected(host, D).filter(function (p) { return p.wave && D.waveBy[p.wave]; })
    .sort(function (a, b) { return (Number(a.no) || 0) - (Number(b.no) || 0); })
    .map(function (p) { return p.wave; }).filter(function (g) { if (seen[g]) return false; seen[g] = 1; return true; }).join('');
}
function blLockCode(host, D, l) { return String(l.code) === 'auto' ? blDoor(host, D) : String(l.code || ''); }
/** Big5 解碼器：目標字給真的代碼，其他字給不相干、看起來壞掉的亂碼（同一個字每次一樣） */
function blDecode(D, c) {
  if (D.decoder[c]) return { code: String(D.decoder[c]).toUpperCase(), ok: true };
  var r = blRand('big5|' + c), set = '0123456789ABCDEF#%&?@', out = '';
  for (var i = 0; i < 4; i++) out += set[Math.floor(r() * set.length)];
  if (!/[#%&?@]/.test(out)) out = out.slice(0, 2) + '#?'[Math.floor(r() * 2)] + out.slice(3);
  return { code: out, ok: false };
}
/** 找試管：掃到的文字或輸入的編號／病例號 */
function blFindTube(D, v) {
  var x = blNorm(v), m = x.match(/T\d{2}/);
  if (m && D.tubeBy[m[0]]) return D.tubeBy[m[0]];
  return D.tubes.filter(function (t) { return blNorm(t.code) === x || blNorm(t.id) === x; })[0] || null;
}

/** 光譜形狀：由希臘字母決定（列印和播放一樣），n 個波峰 */
function blPeaks(w) {
  var r = blRand('wave|' + w.g), n = Math.max(1, Math.min(12, Number(w.n) || 1)), out = [];
  for (var i = 0; i < n; i++) {
    var x = (i + 0.5) / n + (r() - 0.5) * 0.5 / n;
    out.push({ x: 0.06 + x * 0.88, hgt: 0.35 + r() * 0.6, w: 0.012 + r() * 0.018 });
  }
  return { peaks: out, base: r() * 0.08, tilt: (r() - 0.5) * 0.08, wob: r() * 6 };
}
function blSvg(w, opt) {
  opt = opt || {};
  var W = 320, H = 140, sh = blPeaks(w), pts = [];
  for (var i = 0; i <= 200; i++) {
    var x = i / 200, y = sh.base + sh.tilt * x + 0.02 * Math.sin(x * 40 + sh.wob);
    sh.peaks.forEach(function (p) { y += p.hgt * Math.exp(-Math.pow(x - p.x, 2) / (2 * p.w * p.w)); });
    pts.push((x * W).toFixed(1) + ',' + (H - 12 - Math.max(0, y) * (H - 24)).toFixed(1));
  }
  var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'bl-spec' + (opt.cls ? ' ' + opt.cls : ''));
  for (var g = 1; g < 8; g++) { var ln = document.createElementNS(ns, 'line'); ln.setAttribute('x1', g * W / 8); ln.setAttribute('x2', g * W / 8); ln.setAttribute('y1', 0); ln.setAttribute('y2', H); ln.setAttribute('class', 'bl-grid'); svg.appendChild(ln); }
  var pl = document.createElementNS(ns, 'polyline'); pl.setAttribute('points', pts.join(' ')); pl.setAttribute('class', 'bl-line'); svg.appendChild(pl);
  return svg;
}

/** 小隊頻道 → 狀態。學員送的事件每支手機重新驗證；打勾、加求救、重設只認工作人員（c 開頭 w 或 u） */
function blState(host, D, items) {
  var st = { start: 0, dec: {}, scans: {}, awake: 0, spec: null, specFail: 0, iso: 0, isoFail: 0, ticks: {}, locks: {}, helps: [], reqs: [], answers: {}, declined: {}, grants: 0, escaped: 0, resetAt: 0 };
  // 關主「重設這一隊」：比重設早的全部不算。伺服器收到的時間（x.id 有值＝伺服器來的）和手機上的時間都要比重設晚才算，
  // 這樣手機時鐘不準、或斷網時先存的舊紀錄晚一點才送到，也不會把計時接回去
  var cutT = 0, cutAt = 0;
  items.forEach(function (x) {
    var d = x.d || {}; if (d.ev !== 'reset' || !(/^[wu]/.test(String(x.c || '')) || x.local)) return;
    var at = Number(d.at) || x.t || 0; if (at > cutAt) cutAt = at;
    if (x.id && x.t > cutT) cutT = x.t;
  });
  if (cutAt || cutT) {
    st.resetAt = Math.max(cutAt, cutT);
    items = items.filter(function (x) { var d = x.d || {}; if (d.ev === 'reset') return false; var at = Number(d.at) || x.t || 0; return at > cutAt && !(x.id && x.t <= cutT); });
  }
  var valid = blValid(host, D).map(function (t) { return t.id; }).sort().join(','), inf = blInfected(host, D).map(function (p) { return p.name; }).sort().join('|');
  items.slice().sort(function (a, b) { return (Number((a.d || {}).at) || a.t || 0) - (Number((b.d || {}).at) || b.t || 0); }).forEach(function (x) {
    var d = x.d || {}, at = Number(d.at) || x.t || 0, staff = /^[wu]/.test(String(x.c || '')) || x.local;
    if (d.ev === 'start') { if (!st.start) st.start = at; return; }
    if (!st.start && d.ev !== 'tick' && d.ev !== 'grant') st.start = at;
    if (d.ev === 'dec') { var r = blDecode(D, String(d.c || '').slice(0, 1)); if (r.ok && !st.dec[d.c]) st.dec[d.c] = at; }
    else if (d.ev === 'scan') { if (D.tubeBy[d.tube] && !st.scans[d.tube]) st.scans[d.tube] = at; }
    else if (d.ev === 'awake') {
      // 第一階段（開始後 awakenVerifyMin 分鐘內）：清醒碼之外還要答對驗證題（題目還沒設答案就不用）
      var needQ = blAwakenNeedQ(D, st.start, at);
      if (!st.awake && blNorm(d.code) === blNorm(D.awaken) && (!needQ || blNorm(d.ans) === blNorm(D.awakenQA))) st.awake = at;
    }
    else if (d.ev === 'spec') { if (blArr(d.tubes).slice().sort().join(',') === valid && blArr(d.tubes).length) { if (!st.spec) st.spec = { at: at, order: blArr(d.tubes) }; } else st.specFail++; }
    else if (d.ev === 'iso') { if (blArr(d.names).slice().sort().join('|') === inf) { if (!st.iso) st.iso = at; } else st.isoFail++; }
    else if (d.ev === 'req') { if (d.rid && !st.reqs.some(function (r) { return r.rid === d.rid; })) st.reqs.push({ rid: String(d.rid), at: at }); }
    else if (d.ev === 'hint') { if (staff && d.rid && !st.answers[d.rid]) st.answers[d.rid] = { rid: String(d.rid), at: at, n: Number(d.n) || 0, tier: Number(d.tier) || 0, text: String(d.text || '').slice(0, 400), by: x.name || '' }; }
    else if (d.ev === 'decline') { if (staff && d.rid) st.declined[d.rid] = at; }
    else if (d.ev === 'tick') { if (staff) { if (d.on) st.ticks[d.n] = at; else delete st.ticks[d.n]; } }
    else if (d.ev === 'grant') { if (staff) st.grants++; }
    else if (d.ev === 'lock') {
      var l = D.locks.filter(function (y) { return y.id === d.lock; })[0];
      if (staff && l && blNorm(d.code) === blNorm(blLockCode(host, D, l)) && !st.locks[l.id]) { st.locks[l.id] = at; if (String(l.code) === 'auto' || l.isolate) st.escaped = st.escaped || at; }
    }
  });
  st.auto = blAuto(D, st);
  st.done = {}; for (var n = 1; n <= 8; n++) if (st.ticks[n] || st.auto[n]) st.done[n] = st.ticks[n] || st.auto[n];
  // 主線（清醒是支線，只影響電子鎖）：目前這一題＝做到的最後一題的下一題（關主打了後面的勾，前面的就不再算卡住）
  st.cur = 0; var hi = -1;
  BL_CHAIN.forEach(function (k, i) { if (st.done[k]) hi = i; });
  for (var c = hi + 1; c < BL_CHAIN.length; c++) if (!st.done[BL_CHAIN[c]]) { st.cur = BL_CHAIN[c]; break; }
  // 求救：玩家送請求，關主選提示授予（或退回、不扣次數）
  st.helps = st.reqs.filter(function (r) { return st.answers[r.rid]; }).map(function (r) { return st.answers[r.rid]; });
  st.pending = st.reqs.filter(function (r) { return !st.answers[r.rid] && !st.declined[r.rid]; });
  var used = st.reqs.filter(function (r) { return !st.declined[r.rid]; }).length;
  // 第三階段：開始後 awakenAutoMin 分鐘還沒清醒 → 系統自動清醒，扣一次求救；沒次數可扣就記「AI 多用一次」
  var autoMin = Number(D.awakenAutoMin) || 0;
  if (st.start && !st.awake && autoMin > 0) {
    var autoAt = st.start + autoMin * 60000;
    if ((st.escaped || host.now()) >= autoAt) { st.awake = autoAt; st.awakeAuto = 1; }
  }
  var avail = D.helpMax + st.grants - used - (st.awakeAuto ? 1 : 0);
  st.aiExtra = avail < 0 ? 1 : 0;
  st.helpLeft = Math.max(0, avail);
  return st;
}
var BL_CHAIN = [1, 2, 3, 4, 6, 7, 8], BL_DETECT = { 2: 1, 3: 1, 6: 1, 8: 1 };
/** 系統偵測得到的進度（題號 → 時間） */
function blAuto(D, st) {
  var a = {}, decAt = Object.keys(st.dec).map(function (c) { return st.dec[c]; }).sort()[0];
  if (decAt) { a[1] = decAt; a[2] = decAt; }
  var tg = D.targets.map(function (t) { return st.scans[t.id]; }).filter(Boolean).sort();
  if (tg.length) a[3] = tg[0];
  var box = D.locks.filter(function (l) { return !l.isolate && String(l.code) !== 'auto'; })[0];
  if (box && st.locks[box.id]) a[4] = st.locks[box.id];
  if (st.awake) a[5] = st.awake;
  if (st.spec) a[6] = st.spec.at;
  if (st.iso) { a[7] = st.iso; a[8] = st.iso; }
  // 主線後面的題做到了，前面的就當作做完（例如沒解碼就直接掃到試管）；清醒（第 5 題）是支線，不往前補
  var last = 0; for (var n = BL_CHAIN.length - 1; n >= 0; n--) { var k = BL_CHAIN[n]; if (a[k]) last = a[k]; else if (last) a[k] = last; }
  return a;
}
function blStepName(D, n) { var s = D.steps.filter(function (x) { return Number(x.n) === n; })[0]; return s ? s.name : '第 ' + n + ' 題'; }
function blTeamCh(host, sq) { return host.ch('sq' + sq + '-biolab'); }
/**
 * 讀小隊頻道＋還在排隊的自己送出（斷網時也算數）。
 * 網路慢時不重疊：上一次還沒回來就共用同一次（計時器不會越疊越多，送出不用排在一長串讀取後面）。
 * 只拿新的：記住讀過的，之後只要最近 1 分鐘以後的（伺服器收到時間），每 2 分鐘整串重讀一次對帳。
 */
var BL_FEED_ = {};
function blLoad(host, D, sq) {
  var ch = blTeamCh(host, sq), f = BL_FEED_[ch] || (BL_FEED_[ch] = { srv: [], seen: {}, maxT: 0, full: 0, run: null });
  if (f.run) return f.run;
  var now = Date.now(), full = !f.maxT || now - f.full > 120000;
  f.run = host.inbox(ch, full ? 0 : f.maxT - 60000).then(function (r) {
    f.run = null;
    var got = (r && r.items) || [];
    if (full) { f.srv = []; f.seen = {}; f.full = now; }
    got.forEach(function (x) { var k = x.c + '|' + x.id; if (f.seen[k]) return; f.seen[k] = 1; f.srv.push(x); if (Number(x.t) > f.maxT) f.maxT = Number(x.t); });
    var items = f.srv.slice();
    (host.queued(ch) || []).forEach(function (d) { items.push({ t: Number(d.at) || host.now(), d: d, c: host.mode === 'master' ? 'w' : 's', local: host.mode === 'master' }); });
    return items;
  }, function (e) { f.run = null; throw e; });
  return f.run;
}

/* ---------------- 學員：實驗室管理系統 ---------------- */
function blPlayer(el, host, D) {
  var h = host.h, sq = host.me.squad;
  if (!sq) { el.appendChild(h('div', { class: 'card' }, '你還沒有小隊，請找隊輔')); return; }
  // 手機上的存檔照小隊頻道分開（同一支手機／測試台同一格換小隊，不會看到別隊的進度）
  var ch = blTeamCh(host, sq), K = function (k) { return k + ':' + ch; };
  var items = (host.load(K('items'), []) || []).slice(), st = blState(host, D, items);
  var root = h('div', { class: 'bl-root' }), body = h('div', { class: 'bl-body' });
  var cd = h('b', { class: 'bl-cd' }, '--:--'), stat = h('span', { class: 'bl-stat' }), helpN = h('span', { class: 'bl-helpn' });
  root.appendChild(h('div', { class: 'bl-top' },
    h('div', { class: 'bl-brand' }, h('span', { class: 'bl-dot' }), h('div', null, h('b', null, (D.title || '研究站') + '　管理系統'), h('div', { class: 'bl-sub' }, '緊急應變小組　第 ' + sq + ' 隊'))),
    h('div', { class: 'bl-clock' }, cd, stat)));
  var integ = h('div', { class: 'bl-integ' });
  root.appendChild(integ);
  root.appendChild(body);
  el.appendChild(root);
  var page = 'home', specTimer = null, ended = false, booting = false;
  /** 系統修復進度：8 題＋大門，做完的格子亮起 */
  function drawInteg() {
    blClear(integ);
    var n = 0; for (var k = 1; k <= 8; k++) if (st.done[k]) n++; if (st.escaped) n++;
    var bar = h('div', { class: 'bl-segs' });
    for (var i = 0; i < 9; i++) bar.appendChild(h('i', { class: i < n ? 'on' : '' }));
    integ.appendChild(h('span', null, '系統修復')); integ.appendChild(bar); integ.appendChild(h('b', null, Math.round(n / 9 * 100) + '%'));
    integ.style.display = st.start ? '' : 'none';
  }

  function push(d, soon) {
    d.at = host.now();
    items.push({ t: d.at, d: d, c: 's' }); host.save(K('items'), items.slice(-300));
    st = blState(host, D, items);
    host.submit(ch, d).then(function () { if (soon) refresh(); }, function () {});   // 求救送到了就馬上讀一次
  }
  function bad(t, node) { host.toast(t, true); host.fx.shake(node || root); host.fx.buzz([50, 40, 50]); if (host.fx.sound) host.fx.sound('bad'); }
  function good(node) { host.fx.flash('#9ed8ff'); host.fx.buzz(60); if (host.fx.sound) host.fx.sound('ok'); if (node) host.fx.pop(node); }

  /* 開機：被駭畫面 → AI 母體接管 */
  function boot() {
    booting = true; page = 'boot'; if (specTimer) { clearInterval(specTimer); specTimer = null; }
    root.classList.remove('bl-blue'); root.classList.add('bl-hacked');
    blClear(body);
    var log = h('div', { class: 'bl-bootlog' }), btn = h('button', { class: 'btn bl-enter', style: { visibility: 'hidden' } }, '進入系統');
    var sigil = h('div', { class: 'bl-sigil' }, host.icon('sos', 54)), warn = h('div', { class: 'bl-warn' }, '系統遭到入侵');
    var noise = h('div', { class: 'bl-noise' });
    body.appendChild(h('div', { class: 'bl-boot' }, noise, sigil, warn, log, btn));
    host.fx.glitch(log, true); host.fx.glitch(warn, true);
    var nz = setInterval(function () { var r = ''; for (var j = 0; j < 6; j++) r += Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase() + ' '; noise.textContent = r + noise.textContent.slice(0, 400); }, 120);
    host.fx.buzz([80, 60, 80]);
    var lines = ['ERR 0x51 未授權存取：核心模組', 'ERR 0x7F 門禁控制權遺失', '所有出口：鎖定', '案發現場：鎖定', '……', '偵測到 ' + (D.aiName || 'AI 母體') + ' 連線', '接管本終端中'];
    var i = 0, t = setInterval(function () {
      if (i < lines.length) { log.appendChild(h('div', null, lines[i])); i++; return; }
      clearInterval(t); clearInterval(nz); host.fx.glitch(log, false); host.fx.glitch(warn, false);
      root.classList.remove('bl-hacked'); root.classList.add('bl-blue');
      blClear(sigil).appendChild(blCore(96, 'boot')); warn.textContent = D.aiName || 'AI 母體'; warn.classList.add('ok'); noise.textContent = '';
      host.fx.flash('#4aa8ff');
      log.appendChild(h('div', { class: 'bl-ok' }, '連線完成。我是' + (D.aiName || 'AI 母體') + '，這台終端還在我的保護下。'));
      btn.style.visibility = 'visible';
    }, 420);
    btn.onclick = function () { booting = false; host.save(K('booted'), host.now()); if (!st.start) push({ ev: 'start' }); show('home'); };
  }

  function tools() {
    var decOk = Object.keys(st.dec).length > 0 || st.done[3];
    return [
      { id: 'dec', name: 'Big5 解碼器', icon: 'key', open: true },
      { id: 'comp', name: '成分分析', icon: 'flask', open: !!decOk },
      { id: 'awake', name: '系統維護', icon: 'gear', open: true, note: st.awake ? '已清醒' : '保護鎖定' },
      { id: 'spec', name: '光譜儀', icon: 'chart', open: !!(st.done[3] || st.done[4]) },
      { id: 'iso', name: '隔離系統', icon: 'shield', open: !!st.spec, note: st.iso ? '管制完成' : '' },
      { id: 'sop', name: '感染者辨識 SOP', icon: 'file', open: !!decOk },
      { id: 'help', name: '求救 ' + (D.aiName || 'AI 母體'), icon: 'sos', open: true, note: st.pending.length ? '正在突破封鎖' : '剩 ' + st.helpLeft + ' 次' }
    ];
  }
  function show(p) {
    page = p; if (specTimer) { clearInterval(specTimer); specTimer = null; }
    blClear(body);
    if (st.escaped) return ending();
    if (p === 'home') return home();
    var back = h('button', { class: 'btn sm bl-back', onclick: function () { show('home'); } }, '‹ 回主畫面');
    var box = h('div', { class: 'bl-panel' });
    body.appendChild(back); body.appendChild(box);
    ({ dec: pDec, comp: pComp, awake: pAwake, spec: pSpec, iso: pIso, sop: pSop, help: pHelp })[p](box);
  }
  function home() {
    body.appendChild(h('div', { class: 'bl-msg' }, blCore(48), h('div', { class: 'grow' }, h('div', { class: 'bl-mt' }, D.aiName || 'AI 母體'), h('div', null, st.iso ? '感染者已管制。剩下最後一道門。' : st.spec ? '光譜資料已取得。' : (st.done[3] || st.done[4]) ? '檢體已登錄，光譜儀已開放。' + (st.awake ? '' : '門禁仍在保護鎖定中。') : D.intro || ''))));
    var g = h('div', { class: 'bl-grid' });
    tools().forEach(function (t) {
      g.appendChild(h('button', { class: 'bl-tile' + (t.open ? '' : ' off'), onclick: function () { if (!t.open) return bad('權限不足：模組保護中'); show(t.id); } },
        h('span', { class: 'bl-ib' }, host.icon(t.open ? t.icon : 'lock', 24)), h('b', null, t.name), h('span', null, t.open ? (t.note || '') : '未開放')));
    });
    body.appendChild(g);
  }

  /* Big5 解碼器 */
  function pDec(box) {
    var inp = h('input', { class: 'input bl-in', placeholder: '輸入中文字', autocomplete: 'off', maxlength: '12' });
    var out = h('div', { class: 'bl-decout' });
    box.appendChild(h('div', { class: 'bl-pt' }, 'Big5 解碼器'));
    box.appendChild(h('div', { class: 'bl-note' }, '輸入中文字，轉換成系統內碼。'));
    box.appendChild(h('div', { class: 'row', style: { gap: '8px' } }, inp, h('button', { class: 'btn primary', onclick: go }, '轉換')));
    box.appendChild(out);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    var hist = host.load(K('dechist'), []) || [];
    drawHist();
    function go() {
      var chars = Array.from(String(inp.value || '').replace(/[\s\w.,，。、!?！？]/g, '')).slice(0, 12);
      if (!chars.length) return bad('請輸入中文字', inp);
      inp.value = '';
      var row = h('div', { class: 'bl-decrow new' });
      out.insertBefore(row, out.firstChild);
      chars.forEach(function (c, i) {
        var r = blDecode(D, c), cell = h('div', { class: 'bl-dc' + (r.ok ? '' : ' bad') }, h('b', null, c), h('code', null, '····'));
        row.appendChild(cell);
        setTimeout(function () { host.fx.typewriter(cell.lastChild, r.code, 70); }, 250 * i);
        if (r.ok && !st.dec[c]) push({ ev: 'dec', c: c });
      });
      hist.unshift(chars.join('')); hist = hist.slice(0, 12); host.save(K('dechist'), hist);
    }
    function drawHist() {
      hist.forEach(function (s) {
        var row = h('div', { class: 'bl-decrow' });
        Array.from(s).forEach(function (c) { var r = blDecode(D, c); row.appendChild(h('div', { class: 'bl-dc' + (r.ok ? '' : ' bad') }, h('b', null, c), h('code', null, r.code))); });
        out.appendChild(row);
      });
    }
  }

  /* 掃描或輸入試管 */
  function getTube(title) {
    return new Promise(function (ok) {
      var inp = h('input', { class: 'input', placeholder: '試管上的病例號，例如 A1B2', autocomplete: 'off', autocapitalize: 'characters' });
      var m = host.modal({ title: title, body: h('div', { class: 'col', style: { gap: '10px' } },
        h('button', { class: 'btn primary', onclick: function () { m.close(); host.scan('掃描試管上的 QR code').then(function (t) { if (!t) return ok(null); var tb = blFindTube(D, t); if (!tb) bad('無法辨識的檢體'); ok(tb); }); } }, '掃描試管 QR code'),
        h('div', { class: 'small bl-dim' }, '或輸入病例號'), inp),
        actions: [{ text: '取消', onClick: function () { ok(null); } }, { text: '放入', cls: 'primary', onClick: function () { var tb = blFindTube(D, inp.value); if (!tb) { bad('查無此病例號', inp); return false; } ok(tb); } }] });
    });
  }
  /* 成分分析 */
  function pComp(box) {
    var res = h('div', { class: 'bl-comp' }), tbl = h('div', { class: 'bl-ctbl' });
    box.appendChild(h('div', { class: 'bl-pt' }, '成分分析'));
    box.appendChild(h('div', { class: 'bl-note' }, '放入檢體，分析其中的成分組成。'));
    box.appendChild(h('button', { class: 'btn primary bl-wide', onclick: function () { getTube('放入檢體').then(function (t) { if (t) run(t); }); } }, host.icon('flask', 18), ' 放入檢體'));
    box.appendChild(res);
    box.appendChild(h('div', { class: 'bl-pt2' }, '已分析的檢體'));
    box.appendChild(tbl);
    drawTbl();
    function run(t) {
      blClear(res);
      var bar = h('i'), txt = h('div', { class: 'bl-dim small' }, '離心中…'), spin = h('div', { class: 'bl-spin' });
      res.appendChild(h('div', { class: 'bl-anal' }, spin, h('div', { class: 'grow' }, h('b', null, '檢體 ' + t.code), h('div', { class: 'bl-bar' }, bar), txt)));
      var steps = ['離心中…', '萃取上清液…', '質譜分析…', '比對資料庫…'], k = 0, p = 0;
      var iv = setInterval(function () {
        p += 4 + Math.random() * 6; bar.style.width = Math.min(100, p) + '%';
        var s = Math.min(steps.length - 1, Math.floor(p / 25)); if (s !== k) { k = s; txt.textContent = steps[s]; }
        if (p >= 100) {
          clearInterval(iv); blClear(res);
          if (!st.scans[t.id]) push({ ev: 'scan', tube: t.id });
          var list = h('div', { class: 'bl-clist' });
          blArr(t.comps).forEach(function (c, i) { var b = h('i'); list.appendChild(h('div', { class: 'bl-crow' }, h('span', null, c[0]), h('div', { class: 'bl-cbar' }, b), h('b', null, c[1] + '%'))); setTimeout(function () { b.style.width = Math.min(100, Number(c[1]) * 2) + '%'; }, 80 * i + 30); });
          res.appendChild(h('div', { class: 'bl-cres' }, h('div', { class: 'bl-mt' }, '檢體 ' + t.code + '　分析完成'), list));
          good(); drawTbl();
        }
      }, 180);
    }
    function drawTbl() {
      blClear(tbl);
      var ids = Object.keys(st.scans).sort(function (a, b) { return st.scans[a] - st.scans[b]; });
      if (!ids.length) { tbl.appendChild(h('div', { class: 'small bl-dim' }, '還沒有分析任何檢體')); return; }
      ids.forEach(function (id) { var t = D.tubeBy[id]; if (!t) return; tbl.appendChild(h('div', { class: 'bl-trow' }, h('b', null, t.code), h('span', null, blArr(t.comps).map(function (c) { return c[0]; }).join('、')))); });
    }
  }

  /* 系統維護：清醒碼 */
  var cool = blCool(host, K('cool-awake'));
  function pAwake(box) {
    box.appendChild(h('div', { class: 'bl-pt' }, '系統維護'));
    if (st.awake) { box.appendChild(h('div', { class: 'bl-big ok' }, '系統已清醒')); box.appendChild(h('div', { class: 'bl-note' }, st.awakeAuto ? (D.aiName || 'AI 母體') + '在 ' + blHm(st.awake) + ' 強制喚醒系統，用掉一次求救' + (st.aiExtra ? '（次數已用完，記為多用一次）' : '') + '。' : '門禁保護鎖定已解除，' + blHm(st.awake) + ' 完成。')); return; }
    box.appendChild(h('div', { class: 'bl-big warn' }, '保護鎖定中'));
    box.appendChild(h('div', { class: 'bl-note' }, '系統處於保護狀態，所有門禁無法操作。請輸入系統清醒碼。'));
    // 清醒碼一格一個字；awakenShow 指定的字（例如第二個 A）一開始就顯示，玩家只輸入其他字
    var code = Array.from(blNorm(D.awaken)), given = blAwakenShow(D, code.length);
    var cells = h('div', { class: 'bl-acells' }), need = code.length - Object.keys(given).length, val = '';
    var tip = h('div', { class: 'small bl-dim', style: { textAlign: 'center' } }, Object.keys(given).length ? '按下面的字，填進空格（共 ' + need + ' 個字）' : '按下面的字輸入清醒碼');
    var pad = h('div', { class: 'bl-apad' });
    var keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''); code.forEach(function (c) { if (keys.indexOf(c) < 0) keys.push(c); });   // 清醒碼有數字等其他字也放進鍵盤
    keys.forEach(function (k, ki) {
      pad.appendChild(h('button', { class: 'bl-key', 'data-k': k, onclick: function () { if (Array.from(val).length >= need) return; val += k; blSfx('key', '', ki); draw(); } }, k));
    });
    pad.appendChild(h('button', { class: 'bl-key fn', onclick: function () { val = Array.from(val).slice(0, -1).join(''); blSfx('clear', ''); draw(); } }, '退格'));
    pad.appendChild(h('button', { class: 'bl-key fn', onclick: function () { val = ''; blSfx('clear', ''); draw(); } }, '清除'));
    pad.appendChild(h('button', { class: 'bl-key fn ok', onclick: go }, '送出'));
    box.appendChild(cells); box.appendChild(tip); box.appendChild(pad);
    // 有實體鍵盤（電腦）也可以直接打
    var onKey = function (e) {
      if (!document.body.contains(pad)) return document.removeEventListener('keydown', onKey);
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === 'Enter') { e.preventDefault(); go(); }
      else if (e.key === 'Backspace') { e.preventDefault(); val = Array.from(val).slice(0, -1).join(''); draw(); }
      else if (e.key.length === 1 && keys.indexOf(e.key.toUpperCase()) >= 0 && Array.from(val).length < need) { val += e.key.toUpperCase(); draw(); }
    };
    document.addEventListener('keydown', onKey);
    draw();
    /** 輸入的字照順序填進沒顯示的格子 */
    function full() { var v = Array.from(val), out = '', j = 0; for (var i = 0; i < code.length; i++) out += given[i] ? code[i] : (v[j++] || ''); return out; }
    function draw() {
      blClear(cells);
      var v = Array.from(val), j = 0;
      for (var i = 0; i < code.length; i++) { var c = given[i] ? code[i] : v[j++]; cells.appendChild(h('b', { class: given[i] ? 'given' : c ? 'on' : '' }, c || '')); }
    }
    function go() {
      if (cool.left()) return bad('嘗試太多次，請等 ' + cool.left() + ' 秒', cells);
      if (!val) return bad('請先按字輸入清醒碼', pad);
      var v = full();
      if (Array.from(val).length < need || v !== code.join('')) { val = ''; draw(); cool.fail(); return bad(cool.left() ? '清醒碼錯誤，請等 ' + cool.left() + ' 秒再試' : '清醒碼錯誤', cells); }
      cool.ok();
      if (blAwakenNeedQ(D, st.start, host.now())) return verify(v);
      push({ ev: 'awake', code: v });
      host.fx.banner('系統已清醒'); good(); show('awake');
    }
    /** 第一階段：清醒碼對了，還要答驗證題（題目、答案在活動設定） */
    function verify(v) {
      blClear(box);
      box.appendChild(h('div', { class: 'bl-pt' }, '系統維護'));
      box.appendChild(h('div', { class: 'bl-big warn' }, '身分驗證'));
      box.appendChild(h('div', { class: 'bl-note' }, '清醒碼正確。系統還需要確認你們真的完成了檢體排序。'));
      box.appendChild(h('div', { class: 'bl-vq' }, D.awakenQ || '（驗證題目待定）'));
      var ai = h('input', { class: 'input bl-in', placeholder: '輸入答案', autocomplete: 'off' });
      var send = function () {
        if (cool.left()) return bad('嘗試太多次，請等 ' + cool.left() + ' 秒', box);
        if (!blNorm(ai.value)) return bad('請輸入答案', ai);
        if (blNorm(ai.value) !== blNorm(D.awakenQA)) { cool.fail(); ai.value = ''; return bad(cool.left() ? '答案錯誤，請等 ' + cool.left() + ' 秒再試' : '答案錯誤', ai); }
        cool.ok(); push({ ev: 'awake', code: v, ans: blNorm(ai.value) });
        host.fx.banner('系統已清醒'); good(); show('awake');
      };
      ai.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
      box.appendChild(h('div', { class: 'row', style: { gap: '8px' } }, ai, h('button', { class: 'btn primary', onclick: send }, '送出')));
    }
  }

  /* 光譜儀 */
  function pSpec(box) {
    box.appendChild(h('div', { class: 'bl-pt' }, '光譜儀'));
    if (st.spec) return play(box, st.spec.order);
    var need = blValid(host, D).length, picked = [], slots = h('div', { class: 'bl-slots' }), res = h('div');
    box.appendChild(h('div', { class: 'bl-note' }, '一次放入 ' + need + ' 支檢體，依放入順序掃描。'));
    box.appendChild(slots);
    var addBtn = h('button', { class: 'btn primary bl-wide', onclick: function () { getTube('放入第 ' + (picked.length + 1) + ' 支檢體').then(function (t) { if (!t) return; if (picked.indexOf(t.id) >= 0) return bad('這支已經放進去了'); picked.push(t.id); draw(); }); } }, '放入檢體');
    var runBtn = h('button', { class: 'btn bl-wide', onclick: run }, '開始掃描');
    var clr = h('button', { class: 'btn sm', onclick: function () { picked = []; draw(); } }, '全部取出');
    box.appendChild(h('div', { class: 'col', style: { gap: '8px' } }, addBtn, runBtn, clr));
    box.appendChild(res);
    draw();
    function draw() {
      blClear(slots);
      for (var i = 0; i < need; i++) { var t = D.tubeBy[picked[i]]; slots.appendChild(h('div', { class: 'bl-slot' + (t ? ' on' : '') }, h('span', null, String(i + 1)), h('b', null, t ? t.code : '空'))); }
      addBtn.disabled = picked.length >= need; runBtn.disabled = picked.length < need; runBtn.classList.toggle('primary', picked.length >= need);
    }
    function run() {
      blClear(res);
      var bar = h('i'), txt = h('div', { class: 'bl-dim small' }, '校正光源…');
      res.appendChild(h('div', { class: 'bl-anal' }, h('div', { class: 'bl-spin' }), h('div', { class: 'grow' }, h('b', null, '掃描中'), h('div', { class: 'bl-bar' }, bar), txt)));
      addBtn.disabled = runBtn.disabled = clr.disabled = true;
      var p = 0, iv = setInterval(function () {
        p += 3 + Math.random() * 5; bar.style.width = Math.min(100, p) + '%';
        txt.textContent = p < 30 ? '校正光源…' : p < 70 ? '掃描檢體 ' + Math.min(need, 1 + Math.floor((p - 30) / (40 / need))) + ' / ' + need + '…' : '產生光譜…';
        if (p < 100) return;
        clearInterval(iv);
        var ok = picked.slice().sort().join(',') === blValid(host, D).map(function (t) { return t.id; }).sort().join(',');
        push({ ev: 'spec', tubes: picked.slice() });
        if (!ok) { blClear(res).appendChild(h('div', { class: 'bl-big bad' }, '掃描失敗')); bad('掃描失敗'); picked = []; clr.disabled = false; draw(); return; }
        host.fx.banner('掃描完成'); good(); show('spec');
      }, 160);
    }
  }
  /** 連續播放光譜，不能暫停 */
  function play(box, order) {
    var ws = order.map(function (id) { var t = D.tubeBy[id]; return t && D.waveBy[t.wave]; }).filter(Boolean);
    if (!ws.length) { box.appendChild(h('div', { class: 'bl-note' }, '光譜資料不完整，請找關主')); return; }
    var stage = h('div', { class: 'bl-scr' }), lbl = h('div', { class: 'bl-scrl' }), dots = h('div', { class: 'bl-sdots' });
    box.appendChild(h('div', { class: 'bl-note' }, '光譜資料連續播放中。'));
    box.appendChild(h('div', { class: 'bl-scope' }, lbl, stage, dots));
    var i = 0;
    function step() {
      blClear(stage).appendChild(blSvg(ws[i], { cls: 'draw' }));
      lbl.textContent = '光譜 ' + (i + 1) + ' / ' + ws.length;
      blClear(dots); ws.forEach(function (_, j) { dots.appendChild(h('i', { class: j === i ? 'on' : '' })); });
      i = (i + 1) % ws.length;
    }
    step(); specTimer = setInterval(step, 4500);
  }

  /* 隔離系統 */
  function pIso(box) {
    box.appendChild(h('div', { class: 'bl-pt' }, '隔離系統'));
    if (st.iso) {
      box.appendChild(h('div', { class: 'bl-big ok' }, '管制完成'));
      box.appendChild(h('div', { class: 'bl-note' }, '管制對象已隔離。剩下最後一道門。'));
      return;
    }
    box.appendChild(h('div', { class: 'bl-note' }, '勾選管制對象後執行隔離。'));
    var sel = {}, list = h('div', { class: 'bl-plist' });
    D.patients.forEach(function (p) {
      var row = h('button', { class: 'bl-prow', onclick: function () { sel[p.name] = !sel[p.name]; row.classList.toggle('on', !!sel[p.name]); } }, h('span', { class: 'bl-chk' }), h('b', null, p.name), h('span', { class: 'bl-dim small' }, '一般病患'));
      list.appendChild(row);
    });
    box.appendChild(list);
    box.appendChild(h('button', { class: 'btn primary bl-wide', onclick: function () {
      var names = Object.keys(sel).filter(function (k) { return sel[k]; });
      if (!names.length) return bad('請先勾選管制對象');
      var ok = names.slice().sort().join('|') === blInfected(host, D).map(function (p) { return p.name; }).sort().join('|');
      push({ ev: 'iso', names: names });
      if (!ok) return bad('資料不符，未執行', list);
      host.fx.banner('隔離完成'); good(); show('iso');
    } }, '執行隔離'));
  }

  function pSop(box) {
    box.appendChild(h('div', { class: 'bl-pt' }, '感染者辨識 SOP'));
    box.appendChild(blSopDoc(h, D, D.sop, '程序綱要', '本文件僅列程序綱要。各節細則另見附件，依編號查閱。'));
  }

  /* 求救 AI 母體：送請求 → 關主授予提示（玩家看不到題目清單，不會洩漏步驟） */
  function pHelp(box) {
    box.appendChild(h('div', { class: 'bl-pt' }, '求救 ' + (D.aiName || 'AI 母體')));
    var talk = h('div', { class: 'bl-talk' });
    if (st.pending.length) {
      var dots = h('span', { class: 'bl-dots3' }, h('i'), h('i'), h('i'));
      var wait = h('div', { class: 'bl-wait' }, blCore(110, 'busy'), h('div', { class: 'bl-big warn' }, '正在突破封鎖', dots),
        h('div', { class: 'bl-note' }, '變異 AI 正在攔截通訊。' + (D.aiName || 'AI 母體') + '正在想辦法把線索送過來，請稍候。'));
      host.fx.glitch(wait.querySelector('.bl-big'), true);
      box.appendChild(wait);
    } else {
      box.appendChild(h('div', { class: 'bl-hhead' }, blCore(64), h('div', { class: 'bl-note' }, '還可以求救 ' + st.helpLeft + ' 次。每次求救，我會冒著被發現的風險傳一段線索給你們。')));
      var btn = h('button', { class: 'btn primary bl-wide', onclick: function () {
        if (!st.helpLeft) return bad('求救次數已用完');
        btn.disabled = true;
        push({ ev: 'req', rid: host.now().toString(36) + Math.floor(Math.random() * 1296).toString(36) }, true);
        host.fx.buzz(60); show('help');
      } }, '呼叫 ' + (D.aiName || 'AI 母體'));
      btn.disabled = !st.helpLeft || !!st.escaped;
      box.appendChild(btn);
    }
    box.appendChild(talk);
    st.helps.slice().reverse().forEach(function (x) { talk.appendChild(h('div', { class: 'bl-hmsg' }, h('div', { class: 'bl-dim small' }, blHm(x.at) + '　' + (D.aiName || 'AI 母體') + ' 傳來線索'), h('div', null, x.text || hintText(x.n, x.tier)))); });
  }
  function hintText(n, tier) {
    var s = D.steps.filter(function (x) { return Number(x.n) === n; })[0], hs = s ? blArr(s.hints) : [];
    return hs.length ? hs[Math.min(hs.length, tier) - 1] : '……訊號被干擾了，請直接問關主。';
  }

  function ending() {
    ended = true;
    var left = st.start ? st.start + D.minutes * 60000 - st.escaped : 0;
    body.appendChild(h('div', { class: 'bl-end' }, blCore(140, 'end'), h('div', { class: 'bl-big ok' }, '封鎖解除'), h('div', null, '出口已開啟。感染者已管制，研究站恢復安全。'),
      h('div', { class: 'bl-endt' }, blHm(st.escaped) + ' 逃出' + (st.start ? (left >= 0 ? '，剩 ' + blClock(left) : '，超時 ' + blClock(-left).slice(1)) : '')),
      st.aiExtra ? h('div', { class: 'bl-note' }, '註記：系統自動清醒時求救次數已用完，AI 多協助了一次。') : null));
  }

  function tick() {
    drawInteg();
    if (!st.start) { cd.textContent = blPad(D.minutes) + ':00'; stat.textContent = '待命'; return; }
    var left = st.start + D.minutes * 60000 - (st.escaped || host.now());
    cd.textContent = blClock(left);
    stat.textContent = st.escaped ? '已逃出' : left < 0 ? '超時' : st.awake ? '系統清醒' : '入侵中';
    root.classList.toggle('bl-late', !st.escaped && left < 5 * 60000);
  }
  function refresh() {
    return blLoad(host, D, sq).then(function (srv) {
      // 伺服器的＋自己還沒送到的（用自己的 at 比對）
      var seen = {}; srv.forEach(function (x) { if (x.d) seen[x.d.at + '|' + x.d.ev] = 1; });
      var mine = items.filter(function (x) { return x.d && !seen[x.d.at + '|' + x.d.ev] && host.now() - x.t < 10 * 60000; });
      var before = JSON.stringify([st.awake, !!st.spec, st.iso, st.escaped, Object.keys(st.dec).length > 0, st.helpLeft, st.pending.length]), nHelp = st.helps.length;
      var locks0 = Object.keys(st.locks), awake0 = st.awake;
      items = srv.concat(mine); host.save(K('items'), items.slice(-300));
      st = blState(host, D, items);
      // 關主重設了：回到開機畫面，按「進入系統」重新計時
      if (st.resetAt && !st.start && Number(host.load(K('booted'), 0)) < st.resetAt && !booting) { ended = false; host.save(K('booted'), 0); host.save(K('dechist'), []); boot(); return; }
      if (booting) return;   // 開機畫面還沒按「進入系統」：先不跳頁
      if (!awake0 && st.awakeAuto) { host.fx.banner((D.aiName || 'AI 母體') + '強制喚醒系統'); host.fx.buzz([120, 60, 120]); if (host.fx.sound) host.fx.sound('ok'); }
      // 電子鎖剛被打開（大門另外有結束畫面）：隊員手機也響一聲、跳提示
      D.locks.forEach(function (l) {
        if (!st.locks[l.id] || locks0.indexOf(l.id) >= 0 || st.escaped) return;
        host.fx.banner(l.name + '已解鎖'); host.fx.buzz([120, 60, 200]);
        blSfx('open', l.skin || (String(l.code) === 'auto' || l.type === 'greek' ? 'gate' : 'cabinet'));
      });
      var after = JSON.stringify([st.awake, !!st.spec, st.iso, st.escaped, Object.keys(st.dec).length > 0, st.helpLeft, st.pending.length]);
      if (st.helps.length > nHelp) { host.fx.banner('收到 ' + (D.aiName || 'AI 母體') + ' 的線索'); host.fx.buzz([80, 60, 80]); if (host.fx.sound) host.fx.sound('ok'); if (page !== 'help') { show('help'); return; } }
      if (st.escaped && !ended) { host.fx.confetti({ colors: ['#9ed8ff', '#ffffff', '#4aa8ff'] }); show('home'); return; }
      if (before !== after && (page === 'home' || page === 'awake' || page === 'iso' || page === 'help')) show(page);
    }, function () {});
  }

  if ((host.load(K('booted'), 0) && !(st.resetAt && !st.start && Number(host.load(K('booted'), 0)) < st.resetAt)) || st.start) show('home'); else boot();
  tick(); host.every(1000, tick);
  host.every(8000 + Math.floor(Math.random() * 3000), refresh, { now: true });
  host.every(4000, function () { if (st.pending.length) refresh(); });   // 等關主回應時更新快一點
  window.addEventListener('online', function () { setTimeout(refresh, 1500); });
}

/* ---------------- 關主 ---------------- */
function blMaster(el, host, D) {
  var h = host.h, nSq = Math.max(1, Number(D.squads) || 8), sqSel = String(host.load('sq', '1')), data = {};
  var pick = h('div', { class: 'bl-sqs' }), steps = h('div', { class: 'bl-steps' }), info = h('div', { class: 'small bl-dim' }), board = h('div', { class: 'bl-board' });
  el.appendChild(h('div', { class: 'card bl-m' }, h('div', { class: 'bl-mtitle' }, (D.title || '研究站') + '・關主'),
    h('div', { class: 'row wrap', style: { gap: '6px', marginTop: '6px' } },
      h('a', { class: 'btn sm', href: host.link({ view: 'lock' }) }, '電子鎖'),
      h('button', { class: 'btn sm', onclick: answers }, '答案總表'))));
  var reqCard = h('div', { class: 'card bl-m bl-reqs', style: { display: 'none' } }), seenReq = {};
  el.appendChild(reqCard);
  var startBtn = h('button', { class: 'btn sm', onclick: function () { send({ ev: 'start' }, '開始計時'); } }, '開始計時');
  el.appendChild(h('div', { class: 'card bl-m' }, h('div', { class: 'bl-sec' }, '小隊'), pick, info,
    h('div', { class: 'bl-sec' }, '進度打勾'), steps,
    h('div', { class: 'row wrap', style: { gap: '6px', marginTop: '10px' } }, startBtn,
      h('button', { class: 'btn sm', onclick: function () { send({ ev: 'grant' }, '多給一次求救'); } }, '多給一次求救'),
      h('button', { class: 'btn sm danger', onclick: reset }, '重設這一隊'))));
  var rf = h('button', { class: 'btn sm', onclick: function () { rf.disabled = true; load(true).then(function () { rf.disabled = false; }); } }, '重新整理');
  el.appendChild(h('div', { class: 'card bl-m' }, h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', { class: 'bl-sec' }, '各隊總覽'), rf), board));
  host.qr(h('div'), 'x', 40);

  function send(d, label, sqTo) {
    d.at = host.now();
    var sq = sqTo || sqSel;
    host.submit(blTeamCh(host, sq), d).catch(function () {});
    (data[sq] = data[sq] || []).push({ t: d.at, d: d, c: 'w', local: true });
    host.toast('第 ' + sq + ' 隊：' + label);
    draw();
  }
  function reset() {
    host.modal({ title: '重設第 ' + sqSel + ' 隊', body: h('div', null, '這一隊的計時、解碼、掃描、清醒、隔離、求救、打勾全部清掉，重新開始。隊員手機下次更新時（約 10 秒內）會回到開機畫面，按「進入系統」重新計時。'),
      actions: [{ text: '取消' }, { text: '重設', cls: 'danger', onClick: function () { send({ ev: 'reset' }, '已重設'); } }] });
  }
  function stOf(sq) { return blState(host, D, data[sq] || []); }
  function draw() {
    blClear(pick);
    for (var i = 1; i <= nSq; i++) (function (n) {
      var s = stOf(n);
      pick.appendChild(h('button', { class: 'btn sm' + (n === sqSel ? ' on' : ''), onclick: function () { sqSel = n; host.save('sq', n); draw(); } }, '第 ' + n + ' 隊' + (s.escaped ? '（逃出）' : s.start && s.cur ? '・第 ' + s.cur + ' 題' : '')));
    })(String(i));
    var s = stOf(sqSel), now = host.now();
    info.textContent = s.start ? '開始 ' + blHm(s.start) + '　' + (s.escaped ? blHm(s.escaped) + ' 逃出' : '剩 ' + blClock(s.start + D.minutes * 60000 - now)) + '　求救剩 ' + s.helpLeft + ' 次' + (s.awakeAuto ? '　自動清醒' + (s.aiExtra ? '（AI 多用 1 次）' : '（扣 1 次求救）') : '') : '還沒開始（玩家按「進入系統」或你按「開始計時」）';
    startBtn.disabled = !!s.start;
    blClear(steps);
    for (var n = 1; n <= 8; n++) (function (k) {
      var man = s.ticks[k], au = s.auto[k], on = !!(man || au), late = '';
      if (s.cur === k && s.start && !s.escaped) {
        var t0 = s.start; for (var j = 1; j < k; j++) if (s.done[j]) t0 = Math.max(t0, s.done[j]);
        var mins = Number((D.steps.filter(function (x) { return Number(x.n) === k; })[0] || {}).mins) || 0, used = Math.floor((now - t0) / 60000);
        late = '進行中 ' + used + ' 分' + (mins ? (used > mins ? '（超過預估 ' + (used - mins) + ' 分）' : '／預估 ' + mins) : '');
        if (mins && used > mins) late = { t: late, over: 1 };
      }
      steps.appendChild(h('button', { class: 'bl-step' + (on ? ' on' : '') + (s.cur === k ? ' cur' : '') + (late && late.over ? ' late' : ''), onclick: function () { send({ ev: 'tick', n: k, on: !man }, '第 ' + k + ' 題' + (man ? '取消打勾' : '打勾')); } },
        h('span', { class: 'bl-chk' }), h('b', null, k + '. ' + blStepName(D, k)),
        h('span', { class: 'small bl-dim' }, man ? blHm(man) + ' 關主打勾' : au ? blHm(au) + ' 系統偵測' : late ? (late.t || late) : '')));
    })(n);
    drawBoard(); drawReqs();
  }
  /** 求救請求：所有小隊等待中的，最上面一張卡；新的一進來就震動提醒 */
  function drawReqs() {
    blClear(reqCard);
    var list = [], now = host.now(), fresh = false;
    for (var n = 1; n <= nSq; n++) stOf(String(n)).pending.forEach(function (r) { list.push({ sq: String(n), r: r }); if (!seenReq[r.rid]) { seenReq[r.rid] = 1; fresh = true; } });
    reqCard.style.display = list.length ? '' : 'none';
    if (!list.length) return;
    if (fresh) { host.toast('有小隊請求支援'); host.fx.buzz([120, 80, 120]); if (host.fx.sound) host.fx.sound('buzz'); }
    reqCard.appendChild(h('div', { class: 'bl-sec' }, '求救請求（' + list.length + '）'));
    list.sort(function (a, b) { return a.r.at - b.r.at; }).forEach(function (x) {
      reqCard.appendChild(h('div', { class: 'bl-req' }, h('b', null, '第 ' + x.sq + ' 隊'), h('span', { class: 'small bl-dim grow' }, '等了 ' + blClock(now - x.r.at)),
        h('button', { class: 'btn sm primary', onclick: function () { grantModal(x.sq, x.r); } }, '選提示')));
    });
  }
  /** 授予提示：建議目前這一題（下一層），也列出前後題的提示，或自己寫 */
  function grantModal(sq, r) {
    var s = stOf(sq), cur = s.cur || 8, i = BL_CHAIN.indexOf(cur), cand = [];
    if (i > 0) cand.push(BL_CHAIN[i - 1]);
    cand.push(cur);
    if (i >= 0 && i < BL_CHAIN.length - 1) cand.push(BL_CHAIN[i + 1]);
    if (!s.awake && cand.indexOf(5) < 0) cand.push(5);
    var given = {}; s.helps.forEach(function (x) { given[x.n + ':' + x.tier] = 1; });
    var curHs = blArr((D.steps.filter(function (x) { return Number(x.n) === cur; })[0] || {}).hints);
    var sugTier = Math.max(1, Math.min(curHs.length || 2, s.helps.filter(function (x) { return x.n === cur; }).length + 1)), pick = { n: cur, tier: sugTier };
    var rows = h('div', { class: 'bl-hopts' }), own = h('textarea', { class: 'input', rows: 2, placeholder: '或自己寫一段提示（會用這段）' });
    function draw() {
      blClear(rows);
      cand.forEach(function (n) {
        var st0 = D.steps.filter(function (x) { return Number(x.n) === n; })[0] || { hints: [] };
        rows.appendChild(h('div', { class: 'bl-hstep' }, n + '. ' + blStepName(D, n) + (n === cur ? '（推估目前在這題）' : s.done[n] ? '（已完成）' : '')));
        blArr(st0.hints).forEach(function (t, j) {
          var on = pick.n === n && pick.tier === j + 1, tags = [];
          if (n === cur && j + 1 === sugTier) tags.push('建議');
          if (given[n + ':' + (j + 1)]) tags.push('給過');
          rows.appendChild(h('button', { class: 'bl-hopt' + (on ? ' on' : ''), onclick: function () { pick = { n: n, tier: j + 1 }; draw(); } },
            h('span', { class: 'bl-chk' }), h('span', { class: 'grow' }, (['方向：', '做法：', '關鍵：'][j] || '提示：') + t), tags.length ? h('em', null, tags.join('・')) : null));
        });
      });
    }
    draw();
    host.modal({ title: '第 ' + sq + ' 隊請求支援', wide: true, body: h('div', { class: 'col', style: { gap: '8px' } },
      h('div', { class: 'small bl-dim' }, '進度：' + (s.cur ? '推估在第 ' + s.cur + ' 題' : '8 題都完成，差大門') + '　求救剩 ' + s.helpLeft + ' 次（這次已算進去）'), rows, own),
      actions: [
        { text: '退回（不扣次數）', onClick: function () { send({ ev: 'decline', rid: r.rid }, '已退回求救', sq); } },
        { text: '送出提示', cls: 'primary', onClick: function () {
          var t = String(own.value || '').trim();
          send({ ev: 'hint', rid: r.rid, n: pick.n, tier: pick.tier, text: t || hintText(pick.n, pick.tier) }, '已送出提示', sq);
        } }
      ] });
  }
  function hintText(n, tier) { var x = D.steps.filter(function (y) { return Number(y.n) === n; })[0], hs = x ? blArr(x.hints) : []; return hs[Math.min(hs.length, tier) - 1] || ''; }
  function drawBoard() {
    blClear(board);
    var now = host.now();
    for (var n = 1; n <= nSq; n++) {
      var s = stOf(String(n)), k = 0; for (var j = 1; j <= 8; j++) if (s.done[j]) k++;
      board.appendChild(h('div', { class: 'bl-brow' }, h('b', { class: 'bl-bsq' }, '第 ' + n + ' 隊'),
        h('span', { class: 'bl-dots' }, [1, 2, 3, 4, 5, 6, 7, 8].map(function (j) { return h('i', { class: s.done[j] ? 'on' : '' }); })),
        h('span', { class: 'small bl-dim grow' }, (s.escaped ? blHm(s.escaped) + ' 逃出' : !s.start ? '未開始' : k + '/8・' + blClock(s.start + D.minutes * 60000 - now) + (s.helps.length ? '・求救 ' + s.helps.length : '') + (s.pending.length ? '・等待提示' : '')) + (s.aiExtra ? '・AI 多用 1 次' : ''))));
    }
  }
  // 沒在玩的隊（頻道是空的）每 4 輪才讀一次：只開 2 隊時，關主不用每 8 秒讀 8 隊
  var cyc = 0;
  function load(all) {
    var jobs = []; cyc++;
    for (var i = 1; i <= nSq; i++) (function (n) {
      var cur = data[n] || [], idle = data[n] && !cur.some(function (x) { return !x.local; });
      if (idle && !all && cyc % 4) return;
      jobs.push(blLoad(host, D, n).then(function (it) { data[n] = it.concat(cur.filter(function (x) { return x.local && !it.some(function (y) { return y.d && x.d && y.d.at === x.d.at && y.d.ev === x.d.ev; }); })); }, function () {}));
    })(String(i));
    return Promise.all(jobs).then(draw);
  }
  function answers() {
    var v = blValid(host, D);
    host.modal({ title: '答案總表', wide: true, body: h('div', { class: 'bl-ans' },
      h('div', null, h('b', null, 'Big5 目標字：'), Object.keys(D.decoder).map(function (c) { return c + ' ' + D.decoder[c]; }).join('、')),
      h('div', null, h('b', null, '目標試管：'), D.targets.map(function (t) { return t.id + '（' + t.code + '・瓶蓋 ' + t.cap + '・' + t.date + (blExpired(host, D, t) ? '・過期' : '') + '）'; }).join('、')),
      h('div', null, h('b', null, '重複成分（隔間）：'), D.marker || ''),
      h('div', null, h('b', null, '清醒碼：'), D.awaken || ''),
      h('div', null, h('b', null, '光譜儀要放的：'), v.map(function (t) { return t.id + '（' + t.code + '）' + (t.wave ? ' ' + t.wave + ' ' + ((D.waveBy[t.wave] || {}).n || '?') + ' 峰' : ''); }).join('、')),
      h('div', null, h('b', null, '感染者：'), blInfected(host, D).map(function (p) { return p.name + '（' + p.no + '・' + p.wave + '）'; }).join('、')),
      h('div', null, h('b', null, '電子鎖：'), D.locks.map(function (l) { return l.name + ' ' + blLockCode(host, D, l); }).join('、')),
      h('div', { class: 'small bl-dim' }, '判斷過期用的日期：' + new Date(blToday(host, D) + 8 * 3600000).toISOString().slice(0, 10) + '（有效期 ' + (Number(D.expiryMonths) || 6) + ' 個月）'))
    });
  }
  draw();
  host.every(8000, load, { now: true });
}

/* ---------------- 電子鎖（關主平板） ---------------- */
function blLock(el, host, D) {
  // 不記住鎖定：重新整理／重新登入就回到這裡，可以換鎖（現場有人看著，不怕學員跳出去）
  var h = host.h; host.save('lock', null);
  var nSq = Math.max(1, Number(D.squads) || 8), lk = D.locks[0] && D.locks[0].id, sq = '1';
  var lb = h('div', { class: 'bl-sqs' }), sb = h('div', { class: 'bl-sqs' });
  el.appendChild(h('div', { class: 'card bl-m' }, h('div', { class: 'bl-mtitle' }, '電子鎖設定'),
    h('div', { class: 'small bl-dim' }, '選好鎖和小隊後，整頁變成電子鎖，畫面上沒有返回按鈕。要換鎖：重新整理這一頁（或長按右上角 2 秒輸入退出密碼）。'),
    h('div', { class: 'bl-sec' }, '哪一個鎖'), lb, h('div', { class: 'bl-sec' }, '哪一隊'), sb,
    h('div', { class: 'row', style: { gap: '8px', marginTop: '12px' } }, h('a', { class: 'btn', href: host.link({}) }, '‹ 回關主畫面'), h('button', { class: 'btn primary', onclick: function () { blClear(el); lockScreen(lk, sq); } }, '鎖定這一頁'))));
  function draw() {
    blClear(lb); blClear(sb);
    D.locks.forEach(function (l) { lb.appendChild(h('button', { class: 'btn sm' + (l.id === lk ? ' on' : ''), onclick: function () { lk = l.id; draw(); } }, l.name)); });
    for (var i = 1; i <= nSq; i++) (function (n) { sb.appendChild(h('button', { class: 'btn sm' + (n === sq ? ' on' : ''), onclick: function () { sq = n; draw(); } }, '第 ' + n + ' 隊')); })(String(i));
  }
  draw();

  function lockScreen(id, sqN) {
    var l = D.locks.filter(function (x) { return x.id === id; })[0], code = blLockCode(host, D, l), st = blState(host, D, []), val = '';
    document.body.classList.add('bl-locked');
    try { history.pushState({ bl: 1 }, '', location.href); } catch (e) {}
    window.addEventListener('popstate', function () { try { history.pushState({ bl: 1 }, '', location.href); } catch (e) {} });
    var disp = h('div', { class: 'bl-ldisp' }), msg = h('div', { class: 'bl-lmsg' }), pad = h('div', { class: 'bl-pad' });
    var exit = h('div', { class: 'bl-exit' }), noise = h('div', { class: 'bl-lnoise' });
    // 兩種外觀：隔間＝樣本安全櫃（cabinet），大門＝防護大門（gate）；lock.skin 可指定
    var skin = l.skin || (String(l.code) === 'auto' || l.type === 'greek' ? 'gate' : 'cabinet');
    var sub = skin === 'gate' ? 'MAIN GATE　主出入口防護門' : 'SPECIMEN CABINET　樣本隔間安全櫃';
    var lname = h('div', { class: 'bl-lname' }, l.name + '　第 ' + sqN + ' 隊'), lsub = h('div', { class: 'bl-lsub' }, sub);
    var root = h('div', { class: 'bl-lock skin-' + skin }, noise, exit, h('div', { class: 'bl-lframe' }, h('i', { class: 'c1' }), h('i', { class: 'c2' }), h('i', { class: 'c3' }), h('i', { class: 'c4' }),
      skin === 'gate' ? h('div', { class: 'bl-hazard' }) : null,
      lsub, lname, h('div', { class: 'bl-lring' }, h('div', { class: 'bl-lstat' }, host.icon('lock', 40))), msg, h('div', { class: 'bl-ldbox' }, disp), pad,
      skin === 'gate' ? h('div', { class: 'bl-hazard' }) : null));
    el.appendChild(root);
    var holdT = 0;
    exit.addEventListener('pointerdown', function () { holdT = setTimeout(askExit, 2000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { exit.addEventListener(e, function () { clearTimeout(holdT); }); });
    function askExit() {
      var inp = h('input', { class: 'input', type: 'password', inputmode: 'numeric', placeholder: '退出密碼' });
      host.modal({ title: '退出電子鎖', body: inp, actions: [{ text: '取消' }, { text: '退出', cls: 'primary', onClick: function () {
        if (String(inp.value) !== String(D.lockPin || '1234')) { host.toast('密碼錯誤', true); return false; }
        document.body.classList.remove('bl-locked'); location.href = host.link({ view: 'lock' });
      } }] });
    }
    var text = l.type === 'text';
    if (text) {
      var inp = h('input', { class: 'input bl-lin', placeholder: '輸入密碼', autocomplete: 'off' });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { val = inp.value; tryOpen(); } });
      inp.addEventListener('input', function () { if (root.classList.contains('bad')) { root.classList.remove('bad'); drawState(); } });
      pad.appendChild(inp); pad.appendChild(h('button', { class: 'btn primary bl-lgo', onclick: function () { val = inp.value; tryOpen(); } }, '確認'));
      pad.classList.add('text'); disp.parentNode.style.display = 'none';
    } else {
      var base = Array.isArray(l.keys) && l.keys.length ? l.keys.map(String) : l.type === 'greek' ? D.waves.map(function (w) { return w.g; }).slice(0, 9) : l.type === 'alpha' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') : null;
      var keys = base ? base.concat(['清除', '確認']) : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '清除', '0', '確認'];
      if (l.type === 'greek') pad.classList.add('greek');
      if (l.type === 'alpha') pad.classList.add('alpha');
      keys.forEach(function (k, ki) {
        pad.appendChild(h('button', { class: 'bl-key' + (k.length > 1 ? ' fn' : '') + (k === '確認' ? ' ok' : ''), onclick: function () {
          if (blocked()) { blSfx('guard', skin); host.fx.shake(root); host.fx.buzz(80); return; }
          if (k !== '確認') blSfx(k === '清除' ? 'clear' : 'key', skin, ki);
          if (root.classList.contains('bad')) { root.classList.remove('bad'); drawState(); } if (k === '清除') val = ''; else if (k === '確認') return tryOpen(); else if (Array.from(val).length < 12) val += k;
          drawDisp();
        }, 'data-k': k }, k));
      });
    }
    function blocked() { return (l.awaken && !st.awake) ? '保護鎖定' : (l.isolate && !st.iso) ? '保護鎖定：尚未完成管制' : ''; }
    // 沒輸入時只顯示「輸入密碼」，不透露密碼有幾個字
    function drawDisp() { if (text) return; disp.classList.toggle('empty', !val); disp.textContent = val ? (l.type === 'digits' || !l.type ? val.replace(/./g, '●') : Array.from(val).join(' ')) : '輸入密碼'; }
    /** 保護鎖定＝被入侵：紅色、亂碼跑動、按鍵變亂碼 */
    var gl = 0, GL = '#%&@?!<>/\\|=+*~^ΞΣΔ▒░▓■01';
    function garble(n) { var o = ''; for (var i = 0; i < n; i++) o += GL[Math.floor(Math.random() * GL.length)]; return o; }
    function hacked(on) {
      if (on && !gl) {
        gl = setInterval(function () {
          root.querySelectorAll('.bl-key').forEach(function (b) { if (Math.random() < 0.5) b.textContent = garble(b.getAttribute('data-k').length > 1 ? 2 : 1); });
          lname.textContent = Math.random() < 0.3 ? garble(8) : l.name + '　第 ' + sqN + ' 隊';
          disp.textContent = garble(6);
          var line = ''; for (var i = 0; i < 4; i++) line += garble(18) + '  ERR 0x' + Math.floor(Math.random() * 4096).toString(16).toUpperCase() + '  ';
          noise.textContent = (line + '\n' + noise.textContent).slice(0, 3000);
        }, 140);
        host.fx.glitch(msg, true);
      } else if (!on && gl) {
        clearInterval(gl); gl = 0; host.fx.glitch(msg, false); noise.textContent = '';
        root.querySelectorAll('.bl-key').forEach(function (b) { b.textContent = b.getAttribute('data-k'); });
        lname.textContent = l.name + '　第 ' + sqN + ' 隊'; drawDisp();
      }
    }
    function drawState() {
      root.classList.toggle('open', !!st.locks[l.id]);
      var b = blocked();
      root.classList.toggle('guard', !st.locks[l.id] && !!b);
      hacked(!st.locks[l.id] && !!b);
      if (!root.classList.contains('bad') || st.locks[l.id] || b) { root.classList.remove('bad'); msg.textContent = st.locks[l.id] ? '已開鎖' : b ? '系統遭入侵・' + b : '請輸入密碼'; }
      blClear(root.querySelector('.bl-lstat')).appendChild(host.icon(st.locks[l.id] ? 'check' : b ? 'shield' : 'lock', 40));
    }
    var cool = blCool(host, 'cool-lock-' + l.id + '-' + sqN);
    function tryOpen() {
      if (st.locks[l.id]) return;
      if (cool.left()) { blSfx('bad', skin); host.fx.shake(root); msg.textContent = '嘗試太多次，請等 ' + cool.left() + ' 秒'; root.classList.add('bad'); val = ''; if (text) inp.value = ''; drawDisp(); return; }
      if (blocked()) { blSfx('guard', skin); host.fx.shake(root); host.fx.buzz(120); val = ''; drawDisp(); return; }
      if (blNorm(val) !== blNorm(code)) { cool.fail(); if (cool.left()) { blSfx('bad', skin); host.fx.shake(root); host.fx.buzz([60, 40, 60]); msg.textContent = '密碼錯誤，請等 ' + cool.left() + ' 秒再試'; root.classList.add('bad'); val = ''; if (text) inp.value = ''; drawDisp(); return; } blSfx('bad', skin); host.fx.shake(root); host.fx.buzz([60, 40, 60]); root.classList.add('err'); setTimeout(function () { root.classList.remove('err'); }, 700); msg.textContent = '密碼錯誤'; root.classList.add('bad'); val = ''; if (text) inp.value = ''; drawDisp(); return; }
      cool.ok(); unlock(false);
    }
    /** 開鎖：送到小隊頻道（斷網先排隊，連上補送）、這台馬上變成已開鎖。manual＝關主四角暗號 */
    function unlock(manual) {
      var d = { ev: 'lock', lock: l.id, code: blNorm(code), at: host.now() }; if (manual) d.manual = 1;
      host.submit(blTeamCh(host, sqN), d).catch(function () {});
      items.push({ t: d.at, d: d, c: 'w', local: true });
      st = blState(host, D, items); drawState(); host.fx.flash('#7fffd4'); host.fx.buzz(200); blSfx('open', skin);
    }
    // 關主備援：畫面四個角是看不見的按鈕，照活動設定的順序（cornerSeq）敲就直接開鎖。完全在這台手機上判斷，不用連線，也不管保護鎖定
    var seq = blCornerSeq(D), taps = [], tapT = 0;
    document.addEventListener('pointerdown', function (e) {
      if (!seq.length || st.locks[l.id] || !document.body.contains(root)) return;
      var w = window.innerWidth, hh = window.innerHeight, z = Math.min(110, Math.min(w, hh) * 0.22), x = e.clientX, y = e.clientY;
      var c = x < z && y < z ? 'TL' : x > w - z && y < z ? 'TR' : x < z && y > hh - z ? 'BL' : x > w - z && y > hh - z ? 'BR' : '';
      if (!c) return;
      if (Date.now() - tapT > 5000) taps = [];
      tapT = Date.now(); taps.push(c); if (taps.length > seq.length) taps = taps.slice(-seq.length);
      if (taps.join() === seq.join()) { taps = []; cool.ok(); unlock(true); }
    }, true);
    var items = [];
    function load() { return blLoad(host, D, sqN).then(function (it) { var loc = items.filter(function (x) { return x.local; }); items = it.concat(loc.filter(function (x) { return !it.some(function (y) { return y.d && y.d.at === x.d.at && y.d.ev === 'lock'; }); })); st = blState(host, D, items); drawState(); }, function () {}); }
    drawDisp(); drawState();
    host.every(6000, load, { now: true });
  }
}

/* ---------------- 列印：試管標籤＋光譜對照圖 ---------------- */
function blPrint(el, host, D) {
  var h = host.h;
  el.appendChild(h('div', { class: 'bl-noprint row', style: { gap: '8px', margin: '8px 0' } }, h('a', { class: 'btn', href: host.link({}) }, '‹ 回關主畫面'), h('button', { class: 'btn primary', onclick: function () { window.print(); } }, '列印')));
  var pg = h('div', { class: 'bl-print' });
  pg.appendChild(h('h2', null, '試管標籤（剪下貼在試管上）'));
  var g = h('div', { class: 'bl-labels' });
  D.tubes.forEach(function (t) {
    var q = h('div', { class: 'bl-lq' });
    g.appendChild(h('div', { class: 'bl-label' }, h('div', { class: 'bl-lc' }, t.code), q, h('div', { class: 'bl-ld' }, '萃取日 ' + t.date), h('div', { class: 'bl-lcap' }, '瓶蓋：' + (t.cap || '')), h('div', { class: 'bl-lid' }, t.id)));
    host.qr(q, 'LAB-' + t.id, 96);
  });
  pg.appendChild(g);
  pg.appendChild(h('h2', { class: 'bl-break' }, '光譜對照圖'));
  var sg = h('div', { class: 'bl-sgrid' });
  D.waves.forEach(function (w) { sg.appendChild(h('div', { class: 'bl-scard' }, h('div', { class: 'bl-sg' }, w.g + ' wave'), blSvg(w))); });
  pg.appendChild(sg);
  // SOP 細則：一節一張，打散放在場地裡
  if (D.sopDocs.length) {
    pg.appendChild(h('h2', { class: 'bl-break' }, 'SOP 細則（一節一張，剪開打散放在場地裡）'));
    var dg = h('div', { class: 'bl-dgrid' });
    D.sopDocs.forEach(function (x) { dg.appendChild(blSopDoc(h, D, [x], '附件・細則', '本頁為程序細則，僅限站內人員查閱。', true)); });
    pg.appendChild(dg);
  }
  el.appendChild(pg);
}
