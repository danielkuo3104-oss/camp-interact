/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/* 共用程式：API、操作協定、畫面小工具（彈窗、確認、提示、圖示） */

var IA = { token: null, user: null, onAuth: null };

/** token：一般登入存 sessionStorage；勾「保持登入」存 localStorage */
function store(key, val, persist) {
  try {
    if (val === undefined) return sessionStorage.getItem(key) || localStorage.getItem(key);
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
    if (val !== null) (persist ? localStorage : sessionStorage).setItem(key, val);
  } catch (e) { return null; }
}
function jget(key, dflt) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; } }
function jset(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }

var NO_TOKEN_ = { gameHandoffUse: 1, login: 1, forgotPassword: 1, registerWithInvite: 1, workerLogin: 1, studentEnter: 1, studentLogin: 1, campPublicInfo: 1, workerDepts: 1 };

/**
 * 呼叫 Apps Script 後端（text/plain 避免 CORS 預檢）。錯誤帶 code：AUTH／LOCK／CONFLICT／NET
 * Apps Script 偶爾會回 404、回到健康檢查（沒有 result）或連不上：自動重試 3 次（操作有 op_id，重送不會重複執行）。
 * 同時最多送 3 個請求，其他的排隊，避免一次打太多讓 Apps Script 忙不過來。
 * 很多人同時用時，Apps Script 會回「忙碌」（同時執行數上限、寫入排隊太久）：隨機等一下再重送（最多 4 次），大家錯開不會又擠在一起。
 */
var BUSY_RE_ = /系統忙碌中|too many|simultaneous|invoked too many|Service .*(timed out|unavailable|error)|Exceeded maximum|請稍後再試/i;
var API_Q_ = { busy: 0, quiet: 0, wait: [] };
/** 背景一直在跑的請求（遊戲同步）：不顯示右下角的轉圈 */
var QUIET_FNS_ = { sync: 1 };
/** 送出（寫入）插隊到最前面：網路慢、讀取排了一長串時，關主給的提示、玩家按的求救不用等前面的讀取跑完 */
var PRIO_FNS_ = { gameSubmit: 1, op: 1 };
function apiSlot_(prio) {
  return new Promise(function (ok) {
    if (API_Q_.busy < 3) { API_Q_.busy++; netState_(); ok(); return; }
    var w = API_Q_.wait, i = w.length;
    if (prio) { i = 0; while (i < w.length && w[i].p) i++; }   // 排在其他送出後面、所有讀取前面
    w.splice(i, 0, { ok: ok, p: !!prio });
  });
}
function apiFree_() { var n = API_Q_.wait.shift(); if (n) n.ok(); else API_Q_.busy--; netState_(); }
/** 右下角的小轉圈：有請求在跑就顯示，讓人知道系統還在動 */
function netState_() {
  var el = document.getElementById('netBusy');
  if (!el && document.body) { el = document.createElement('div'); el.id = 'netBusy'; el.className = 'net-busy'; el.innerHTML = '<span class="spin"></span><span class="tx">連線中…</span>'; document.body.appendChild(el); }
  if (!el) return;
  clearTimeout(API_Q_.t);
  if (API_Q_.busy - API_Q_.quiet > 0) API_Q_.t = setTimeout(function () { el.classList.add('on'); }, 250);   // 很快就回來的不閃
  else el.classList.remove('on', 'retry');
}
/**
 * 請求最多等多久：手機換網路（Wi-Fi ↔ 行動網路）時，請求可能永遠不回來，還一直佔著同時 3 個的名額，後面全部卡住。
 * 一般讀取 60 秒、操作（op，後端有 op_id 去重，重送安全）170 秒；上傳檔案不限。超過就當作連線失敗，照常重試。
 * 遊戲收件（gameInbox 讀、gameSubmit 送）25 秒：網路差時回應常常掉在半路，等 60 秒太久；重送安全（同一筆 id 收件只算第一筆）。
 */
var API_TIMEOUT_ = { dflt: 60000, op: 170000, pkgUpload: 0, gameInbox: 25000, gameSubmit: 25000 };
function apiOnce_(url, body, ms) {
  var t0 = Date.now(), ac = ms && typeof AbortController === 'function' ? new AbortController() : null, timer = 0, late = false;
  if (ac) timer = setTimeout(function () { late = true; ac.abort(); }, ms);
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow', signal: ac ? ac.signal : undefined }).then(function (r) {
    if (!r.ok) throw Object.assign(new Error('連線失敗（HTTP ' + r.status + '）'), { code: 'NET', retry: r.status === 404 || r.status === 429 || r.status >= 500 });
    return r.json().catch(function () { throw Object.assign(new Error(late ? '伺服器太久沒有回應，請稍後再試' : '伺服器回應看不懂，請稍後再試'), { code: 'NET', retry: true }); });
  }, function () {
    throw Object.assign(new Error(late ? '伺服器太久沒有回應，請稍後再試' : '無法連線到伺服器，請檢查網路'), { code: 'NET', retry: true });
  }).then(function (j) {
    clearTimeout(timer);
    if (j && j.ok && !('result' in j)) throw Object.assign(new Error('伺服器暫時沒有正確回應，請稍後再試'), { code: 'NET', retry: true });
    if (j && !j.ok && BUSY_RE_.test(String(j.error || ''))) throw Object.assign(new Error('現在使用的人很多，請稍後再試'), { code: 'NET', retry: true, busy: true });
    if (j && j.now) clockSync_(t0, Date.now(), Number(j.now));
    return j;
  }, function (e) { clearTimeout(timer); throw e; });
}
function api(name) {
  var args = Array.prototype.slice.call(arguments, 1);
  if (!NO_TOKEN_[name]) args = [IA.token].concat(args);
  var url = window.INTERACT_CONFIG && INTERACT_CONFIG.API_URL;
  if (!url || /請填入/.test(url)) return Promise.reject(Object.assign(new Error('尚未設定後端網址：請編輯 assets/config.js 的 API_URL'), { code: 'SETUP' }));
  var body = JSON.stringify({ fn: name, args: args }), tries = 0;
  function go() {
    return apiOnce_(url, body, name in API_TIMEOUT_ ? API_TIMEOUT_[name] : API_TIMEOUT_.dflt).catch(function (e) {
      if (!e.retry || tries >= (e.busy ? 4 : 3)) throw e;
      tries++;
      var off = navigator.onLine === false;
      var el = document.getElementById('netBusy'); if (el) { el.classList.add('on', 'retry'); el.querySelector('.tx').textContent = off ? '網路斷線，等網路恢復…' : e.busy ? '使用的人很多，稍等一下（第 ' + tries + ' 次）…' : '連線不穩，重試第 ' + tries + ' 次…'; }
      // 斷網時不要一直重送：等網路回來（最多 30 秒）再試
      return new Promise(function (ok) {
        // 隨機 0.5～1.5 倍：很多人同時失敗時不要又在同一刻一起重送
        if (!off) { setTimeout(ok, (e.busy ? 1500 : 700) * Math.pow(2, tries - 1) * (0.5 + Math.random())); return; }
        var t = setTimeout(done, 30000);
        function done() { clearTimeout(t); window.removeEventListener('online', done); ok(); }
        window.addEventListener('online', done);
      }).then(go);
    });
  }
  var quiet = !!QUIET_FNS_[name];
  function free() { if (quiet) API_Q_.quiet--; apiFree_(); }
  return apiSlot_(!!PRIO_FNS_[name]).then(function () { if (quiet) API_Q_.quiet++; }).then(go).then(function (j) {
    free();
    var el = document.getElementById('netBusy'); if (el) el.querySelector('.tx').textContent = '連線中…';
    if (j.ok) return j.result;
    var msg = String(j.error || '發生錯誤').replace(/^(Exception|Error):\s*/, '');
    var m = msg.match(/^(AUTH|LOCK|CONFLICT):/);
    var err = new Error(m ? msg.slice(m[0].length) : msg);
    if (m) err.code = m[1];
    if (err.code === 'AUTH' && IA.onAuth) { IA.onAuth(err); return new Promise(function () {}); }
    throw err;
  }, function (e) { free(); throw e; });
}

/**
 * 看過的畫面不用再等：先用上次的資料馬上畫出來，背景再抓最新的，有變才重畫。
 * 資料放在記憶體與這個分頁的 sessionStorage（關掉分頁就清掉）。show(資料, 是否最新) 可能被呼叫兩次。
 */
var API_CACHE_ = {};
function apiCacheKey_(name, args) { return 'ia_c|' + ((IA.user && IA.user.email) || '') + '|' + name + '|' + JSON.stringify(args); }
function apiCacheGet(name, args) {
  var k = apiCacheKey_(name, args), j = API_CACHE_[k];
  if (j === undefined) { try { j = sessionStorage.getItem(k) || undefined; } catch (e) {} }
  return j === undefined ? null : JSON.parse(j);
}
function apiCachePut(name, args, d) {
  var k = apiCacheKey_(name, args), j = JSON.stringify(d);
  API_CACHE_[k] = j;
  try { sessionStorage.setItem(k, j); } catch (e) { try { sessionStorage.removeItem(k); } catch (e2) {} }
  return j;
}
function apiCached(name, args, show) {
  var hit = apiCacheGet(name, args), old = hit ? JSON.stringify(hit) : null;
  if (hit) show(hit, false);
  return api.apply(null, [name].concat(args)).then(function (d) {
    if (apiCachePut(name, args, d) !== old) show(d, true);
    return d;
  }, function (e) {
    if (hit) { toast('無法更新，畫面是上次的資料：' + e.message, true); return hit; }   // 已經有畫面，就不要整頁變成錯誤
    throw e;
  });
}

/** 操作協定：kind → [階段代碼, 預設動作] */
var OPK = {
  'user.password': ['member', 'update'], 'camp.create': ['camp', 'create'], 'camp.settings': ['camp', 'update'], 'camp.fx': ['camp', 'update'], 'camp.rehearsal.reset': ['camp', 'run'], 'camp.status': ['camp', 'update'], 'camp.upgrade': ['system', 'run'], 'system.reglink': ['system', 'update'],
  'member.add': ['member', 'create'], 'member.pkgGrant': ['member', 'create'], 'member.perms': ['member', 'update'], 'member.revoke': ['member', 'delete'],
  'member.closeCollabs': ['member', 'update'], 'member.leave': ['member', 'delete'], 'invite.create': ['member', 'create'], 'invite.redeem': ['member', 'create'],
  'notify.read': ['event', 'update'], 'event.mark': ['event', 'update'],
  'draft.autosave': ['draft', 'update'], 'draft.save': ['save', 'update'], 'draft.restore': ['save', 'restore'], 'side.publish': ['publish', 'replace'],
  'template.save': ['save', 'create'], 'template.apply': ['save', 'create'],
  'lock.acquire': ['lock', 'create'], 'lock.ping': ['lock', 'update'], 'lock.release': ['lock', 'delete'],
  'pkglock.ping': ['lock', 'update'], 'pkglock.release': ['lock', 'delete'], 'pkglock.take': ['lock', 'update'],
  'handoff.request': ['lock', 'create'], 'handoff.accept': ['lock', 'update'], 'handoff.reject': ['lock', 'update'],
  'pkg.install': ['package', 'create'], 'pkg.config': ['package', 'update'], 'pkg.data': ['data', 'update'],
  'pkg.update.prepare': ['package', 'create'], 'pkg.update.test': ['package', 'run'], 'pkg.update.apply': ['package', 'replace'],
  'pkg.migration.resume': ['package', 'run'], 'pkg.copy.delete': ['package', 'delete'], 'pkg.maintenance.enter': ['package', 'update'], 'pkg.maintenance.release': ['package', 'update'],
  'backup.create': ['backup', 'create'], 'backup.delete': ['backup', 'delete'], 'backup.restore': ['backup', 'restore'], 'backup.hourly': ['backup', 'update'],
  'front.action': ['front', 'create'],
  'egg.found': ['front', 'create'], 'egg.settings': ['camp', 'update'],
  'puzzle.knock': ['front', 'create'], 'puzzle.view': ['front', 'create'], 'puzzle.typo': ['front', 'create'], 'puzzle.star': ['front', 'create'], 'puzzle.gate': ['front', 'create'], 'puzzle.seek': ['front', 'create'], 'puzzle.wheel': ['front', 'create'], 'puzzle.later': ['front', 'create'], 'puzzle.code': ['front', 'create'], 'puzzle.ring': ['front', 'create'], 'puzzle.assemble': ['front', 'create'], 'puzzle.dial': ['front', 'create'], 'puzzle.chip': ['front', 'create'], 'puzzle.tech': ['front', 'create'], 'puzzle.seam': ['front', 'create'],
  'puzzle.reset': ['camp', 'delete'], 'puzzle.setstep': ['camp', 'update'], 'puzzle.guo': ['camp', 'update'], 'puzzle.award': ['camp', 'update']
};

function rid(prefix, n) {
  var cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', out = prefix || '';
  var a = new Uint32Array(n || 16);
  (window.crypto || window.msCrypto).getRandomValues(a);
  for (var i = 0; i < a.length; i++) out += cs[a[i] % cs.length];
  return out;
}

/**
 * 送出一個操作：o = {camp, action, target, data, ver}。
 * 同一個邏輯操作只產生一次 op_id；網路斷線時用同一個 ID 重試，伺服器保證不會重複執行。
 */
function op(kind, o) {
  o = o || {};
  var def = OPK[kind];
  if (!def) return Promise.reject(new Error('前端不認得的操作：' + kind));
  var req = { op_id: rid('op', 20), camp_id: o.camp || '', stage: def[0], action: o.action || def[1], kind: kind, target: o.target || {}, data: o.data || {} };
  if (o.ver !== undefined && o.ver !== null) req.expected_version = o.ver;
  var tries = 0;
  function go() {
    return api('op', req).then(function (r) {
      var x = r.result;
      if (r.extra && x && typeof x === 'object') Object.defineProperty(x, '_extra', { value: r.extra, enumerable: false });   // 附帶的最新畫面資料
      return x;
    }, function (e) {
      if (e.code === 'NET' && tries < 1) { tries++; req.retry = true; return new Promise(function (ok) { setTimeout(ok, 1000 * Math.pow(2, tries - 1)); }).then(go); }
      throw e;
    });
  }
  return go();
}

/* ---------------- DOM 小工具 ---------------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** h('div', {class:'x', onclick: fn}, '文字', node, [陣列]) */
function h(tag, props) {
  var el = document.createElement(tag);
  props = props || {};
  Object.keys(props).forEach(function (k) {
    var v = props[k];
    if (v === undefined || v === null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { if (s.indexOf('--') === 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s]; });   // --c 這種 CSS 變數要用 setProperty
    else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  var add = function (c) {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) { c.forEach(add); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  };
  for (var i = 2; i < arguments.length; i++) add(arguments[i]);
  return el;
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

/** 簡單的 Markdown：段落、換行、**粗體**、[文字](網址)、「- 」清單；先跳脫再轉換，不會插入任意 HTML */
function md(text) {
  var safeUrl = function (u) { return /^(https?:|mailto:|tel:)/i.test(u) ? u : '#'; };
  var inline = function (s) {
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, u) { return '<a href="' + esc(safeUrl(u.replace(/&amp;/g, '&'))) + '" target="_blank" rel="noopener">' + t + '</a>'; });
  };
  return String(text || '').split(/\n{2,}/).map(function (para) {
    var lines = para.split('\n');
    if (lines.every(function (l) { return /^\s*[-•]\s+/.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\s*[-•]\s+/, '')) + '</li>'; }).join('') + '</ul>';
    return '<p>' + lines.map(inline).join('<br>') + '</p>';
  }).join('');
}

function toast(msg, bad) {
  var root = $('.toast-root') || document.body.appendChild(h('div', { class: 'toast-root', role: 'status', 'aria-live': 'polite' }));
  var t = root.appendChild(h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg));
  // 時間到先往下淡出再拿掉（沒有動畫的瀏覽器／減少動態時 260ms 後直接拿掉）
  setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 260); }, bad ? 5200 : 2600);
}
function fail(e) { toast(e && e.message ? e.message : String(e), true); }
/** 收掉畫面上的錯誤提示條（例如登入成功後，剛剛「密碼錯誤」的提示不要還留在新畫面上） */
function toastClear() { $all('.toast-root .toast.bad').forEach(function (t) { t.remove(); }); }

/**
 * 沒接住的錯誤（按鈕的程式出錯、某個 api 呼叫忘了 .catch）：以前畫面上什麼都不會發生，看起來像「按了沒反應」。
 *   - 後端回的說明（中文訊息、LOCK／CONFLICT）：直接用提示條顯示，讓人知道為什麼沒成功。
 *   - 網路問題（NET）：不另外提示，右下角的「連線中／重試」與遊戲的連線提示已經在顯示。
 *   - 程式錯誤：提示「畫面出了點問題…」，同一個錯誤 1 分鐘內只提示一次；並自動回報後端（一頁最多 3 筆），
 *     系統終端在管理端「操作紀錄 → 最近的系統錯誤」看得到（代碼 F 開頭）。
 *   - 最近 20 筆也存在這台裝置（localStorage ia_errs），現場可以用 IA.errors() 查。
 * 不管：瀏覽器外掛、跨網域的「Script error.」、ResizeObserver 警告、圖片／程式檔載入失敗（各自有處理）。
 */
var ERR_ = { seen: {}, sent: 0 };
IA.errors = function () { return jget('ia_errs', []); };
function errBenign_(msg, file) {
  return !msg || /^Script error\.?$/i.test(msg) || /ResizeObserver loop|AbortError|The operation was aborted|NotAllowedError|play\(\) request was interrupted/i.test(msg) ||
    (!!file && String(file).replace(/^blob:/, '').indexOf(location.origin) !== 0);   // 外掛、別的網站的程式（遊戲資源包是同網域或 blob:同網域）
}
function errNote_(msg, stack, isBug) {
  msg = String(msg || '').slice(0, 500);
  try { console.warn('[ia-err] ' + msg + (stack ? '\n' + String(stack).slice(0, 400) : '')); } catch (e) {}
  var page = location.pathname.split('/').pop() || 'index.html';
  try { var log = jget('ia_errs', []); log.unshift({ at: new Date().toISOString(), page: page, msg: msg, stack: String(stack || '').slice(0, 1200) }); jset('ia_errs', log.slice(0, 20)); } catch (e) {}
  var now = Date.now(), k = msg.slice(0, 120);
  if (ERR_.seen[k] && now - ERR_.seen[k] < 60000) return;
  ERR_.seen[k] = now;
  if (document.visibilityState !== 'hidden' && document.body) toast(isBug ? '畫面出了點問題；如果按了沒有反應，請重新整理再試一次' : msg, true);
  if (!isBug || ERR_.sent >= 3) return;
  ERR_.sent++;
  var url = window.INTERACT_CONFIG && INTERACT_CONFIG.API_URL, q = new URLSearchParams(location.search);
  if (!url || /請填入/.test(url)) return;
  // 直接送（不排隊、不重試、不轉圈）：回報失敗就算了，不能再引發別的錯誤
  try { apiOnce_(url, JSON.stringify({ fn: 'clientError', args: [IA.token, { page: page + (q.get('s') ? '?s=' + q.get('s') : '') + (q.get('g') ? ' 遊戲 ' + q.get('g') : ''), camp: q.get('c') || '', msg: msg, stack: String(stack || '').slice(0, 1200) }] }), 15000).catch(function () {}); } catch (e) {}
}
window.addEventListener('error', function (e) {
  if (!e || !e.message || errBenign_(e.message, e.filename)) return;   // 圖片、程式檔載入失敗沒有 message
  var st = e.error && e.error.stack ? e.error.stack : (e.filename || '') + ':' + (e.lineno || 0) + ':' + (e.colno || 0);
  errNote_(e.message, st, true);
});
window.addEventListener('unhandledrejection', function (e) {
  var r = e && e.reason;
  if (!r) return;
  var msg = r && r.message ? String(r.message) : String(r);
  if (r.code === 'NET' || r.code === 'AUTH' || errBenign_(msg)) return;
  // 後端回的說明（不是程式錯誤）：有代碼（LOCK／CONFLICT／SETUP）、或是一般 Error 而且是中文
  var told = !!r.code || (r.name === 'Error' && /[\u3400-\u9fff]/.test(msg));
  errNote_(msg, r.stack, !told);
});

/**
 * 彈窗：modal({title, body, wide, actions:[{text, cls, onClick(close) → 回傳 false 不關閉，或 Promise}], onClose})
 */
/** 中文輸入法正在選字（Safari 按 Enter 選字時 isComposing 是 false、keyCode 229）：這時的 Enter／Esc／方向鍵是給輸入法的 */
function imeBusy(e) { return !!(e && (e.isComposing || e.keyCode === 229)); }

/** 開著的視窗（最上面的在最後）：Esc 只關最上面那一個 */
var MODALS_ = [];
/** 視窗裡所有可以填的欄位目前的值（用來判斷有沒有改過） */
function modalSnap_(el) {
  return $all('input, select, textarea, [contenteditable="true"]', el).map(function (x) {
    if (x.isContentEditable) return x.innerHTML;
    return x.type === 'checkbox' || x.type === 'radio' ? (x.checked ? 1 : 0) : x.value;
  }).join('\u0001') + '|' + $all('.pp-chip, .chip.on', el).length;
}
/** 視窗關掉時：內容馬上拿掉（不留在畫面上擋選取），只留一層空的暗底慢慢淡掉，不會「啪」一下整片變亮 */
function modalFade_() {
  if (!document.body || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var g = document.body.appendChild(h('div', { class: 'modal-fade', 'aria-hidden': 'true' }));
  setTimeout(function () { g.remove(); }, 240);
}
function modal(o) {
  var bg = h('div', { class: 'modal-bg' });
  var box = h('div', { class: 'modal' + (o.wide ? ' wide' : '') + (o.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || '' });
  var me = {}, closed = false, snap0 = null;
  var close = function () {
    if (closed) return; closed = true;
    bg.remove(); MODALS_ = MODALS_.filter(function (x) { return x !== me; });
    modalFade_();
    document.removeEventListener('keydown', onKey); if (o.onClose) o.onClose();
  };
  /** 按 Esc、點外面、按 ✕：有改過還沒儲存的就先問一下，免得一不小心整個表單不見 */
  var tryClose = function () {
    if (closed) return;
    if (o.guard === false || !o.actions || o.actions.length < 2 || snap0 === null || modalSnap_(body) === snap0) { close(); return; }
    if (me.asking) return;
    me.asking = true;
    confirmBox('還沒儲存', '這個視窗裡改的內容還沒儲存，關掉就不見了。', '不儲存，關掉', true).then(function (ok) { me.asking = false; if (ok) close(); });
  };
  var onKey = function (e) {
    if (MODALS_[MODALS_.length - 1] !== me) return;   // 上面還有別的視窗（例如確認框）：交給它
    if (imeBusy(e)) return;
    if (e.key === 'Escape' && !o.sticky) { e.preventDefault(); tryClose(); return; }
    // Ctrl／⌘＋Enter 或 Ctrl／⌘＋S：按下主要按鈕（儲存、確定）
    if ((e.key === 'Enter' || e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey)) { var pb = foot && (foot.querySelector('.btn.primary:not([disabled])') || foot.querySelector('.btn.danger:not([disabled])')); if (pb) { e.preventDefault(); pb.click(); } }
  };
  document.addEventListener('keydown', onKey);
  MODALS_.push(me);
  box.appendChild(h('div', { class: 'modal-head' }, h('h2', null, o.title || ''), o.sticky ? null : h('button', { class: 'btn ghost sm', onclick: tryClose, 'aria-label': '關閉' }, '✕')));
  var body = h('div', { class: 'modal-body' }, o.body);
  box.appendChild(body);
  var foot = null;
  if (o.actions && o.actions.length) {
    foot = h('div', { class: 'modal-foot' });
    o.actions.forEach(function (a) {
      var b = h('button', { class: 'btn ' + (a.cls || '') }, a.text);
      if (a.cls === 'primary' && o.actions.length > 1) b.title = '快速鍵：Ctrl／⌘＋Enter';
      b.addEventListener('click', function () {
        if (!a.onClick) { close(); return; }
        var r = a.onClick(close, b);
        if (r && r.then) {
          b.disabled = true;
          r.then(function (v) { b.disabled = false; if (v !== false) close(); }, function (e) { b.disabled = false; fail(e); });
        } else if (r !== false) close();
      });
      foot.appendChild(b);
    });
    box.appendChild(foot);
  }
  bg.appendChild(box);
  // 在外面按下「而且」在外面放開才算點外面（在欄位裡選文字拖到外面放開，不會整個關掉）
  if (!o.sticky) {
    var downBg = false;
    bg.addEventListener('mousedown', function (e) { downBg = e.target === bg; });
    bg.addEventListener('click', function (e) { if (downBg && e.target === bg) tryClose(); downBg = false; });
  }
  document.body.appendChild(bg);
  var first = box.querySelector('.modal-body input:not([type=checkbox]):not([type=radio]):not([disabled]), .modal-body select:not([disabled]), .modal-body textarea:not([disabled])');
  if (first) setTimeout(function () { if (!box.contains(document.activeElement)) first.focus(); }, 30);
  setTimeout(function () { if (!closed) snap0 = modalSnap_(body); }, 60);   // 有些內容是畫完才補上的
  me.close = close; me.el = box; me.body = body;
  return me;
}

function confirmBox(title, text, okText, danger) {
  return new Promise(function (ok) {
    modal({ title: title, body: h('div', { class: 'col' }, typeof text === 'string' ? h('p', { style: { margin: 0 } }, text) : text), onClose: function () { ok(false); },
      actions: [{ text: '取消' }, { text: okText || '確定', cls: danger ? 'danger' : 'primary', onClick: function () { ok(true); } }] });
  });
}

function askText(title, label, dflt, opt) {
  opt = opt || {};
  return new Promise(function (ok) {
    var inp = h(opt.multi ? 'textarea' : 'input', { class: 'input', value: dflt || '', placeholder: opt.placeholder || '' });
    var done = false;
    var m = modal({ title: title, body: h('label', { class: 'field' }, h('span', null, label), inp, opt.hint ? h('span', { class: 'hint' }, opt.hint) : null),
      onClose: function () { if (!done) ok(null); },
      actions: [{ text: '取消' }, { text: opt.okText || '確定', cls: 'primary', onClick: function () { done = true; ok(inp.value); } }] });
    if (!opt.multi) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !imeBusy(e)) { e.preventDefault(); done = true; ok(inp.value); m.close(); } });
  });
}

/** 按鈕執行期間鎖住，錯誤顯示提示 */
function busy(btn, fn, errEl) {
  if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
  var p;
  try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
  var done = function () { if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); } };
  // errEl：錯誤寫在欄位下方那一行就好（登入畫面），不要再跳一個提示條；同一句話出現兩次，而且提示條會留到登入以後
  return p.then(function (v) { done(); return v; }, function (e) { done(); if (errEl) errEl.textContent = e && e.message ? e.message : String(e); else fail(e); throw e; });
}

/* ---------------- 欄位小工具 ---------------- */
function field(label, input, hint) { return h('label', { class: 'field' }, h('span', null, label), input, hint ? h('span', { class: 'hint' }, hint) : null); }
function inp(value, attrs) { return h('input', Object.assign({ class: 'input', value: value === undefined || value === null ? '' : value }, attrs || {})); }
function area(value, attrs) { var t = h('textarea', Object.assign({ class: 'input' }, attrs || {})); t.value = value || ''; return t; }
function sel(options, value, attrs) {
  var s = h('select', Object.assign({ class: 'input' }, attrs || {}));
  options.forEach(function (o) {
    if (typeof o !== 'object') o = { value: o, label: o };
    s.appendChild(h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label));
  });
  return s;
}
/** 多選小圓片：items=[{value,label}]，回傳 {el, get()} */
function chips(items, selected) {
  var on = {};
  (selected || []).forEach(function (v) { on[String(v)] = 1; });
  var el = h('div', { class: 'chips' });
  items.forEach(function (it) {
    var c = h('span', { class: 'chip' + (on[String(it.value)] ? ' on' : ''), role: 'checkbox', tabindex: 0, 'aria-checked': on[String(it.value)] ? 'true' : 'false' }, it.label);
    var flip = function () { var k = String(it.value); if (on[k]) delete on[k]; else on[k] = 1; c.classList.toggle('on', !!on[k]); c.setAttribute('aria-checked', on[k] ? 'true' : 'false'); };
    c.addEventListener('click', flip);
    c.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
    el.appendChild(c);
  });
  if (!items.length) el.appendChild(h('span', { class: 'hint' }, '（沒有可選的項目）'));
  return { el: el, get: function () { return items.map(function (i) { return i.value; }).filter(function (v) { return on[String(v)]; }); } };
}

/**
 * 未儲存提示：el 裡的內容和上次儲存的不一樣時加上 .dirty（橘色框＋「● 尚未儲存」），儲存成功後呼叫 saved()（綠色「✓ 已儲存」）。
 * get() 回傳目前的內容；status 是要放在儲存按鈕旁邊的小標籤。onDirty(第一次改動) 用來取得 Package 編輯鎖。
 */
var DIRTY_ = [];
function dirtyTrack(el, get, o) {
  o = o || {};
  var base = JSON.stringify(get()), was = false;
  var status = h('span', { class: 'dirty-status' }, h('span', { class: 'd-on' }, '● 尚未儲存'), h('span', { class: 'd-ok' }, '✓ 已儲存'));
  var t = {
    el: el, status: status, btn: o.btn || null,
    isDirty: function () { return el.isConnected && JSON.stringify(get()) !== base; },
    check: function () {
      var d = t.isDirty();
      el.classList.toggle('dirty', d);
      if (d) el.classList.remove('saved');
      if (o.btn) o.btn.classList.toggle('primary', DIRTY_.some(function (x) { return x.btn === o.btn && x.isDirty(); }));
      if (d && !was && o.onDirty) o.onDirty();   // 每次從「沒改」變成「有改」都通知（存好後鎖自動放開，再改要再拿一次）
      was = d;
      return d;
    },
    /** 先當作已存（背景上傳中）；上傳失敗時用 restore 把原本的基準放回去，又會變成沒存 */
    accept: function () { var old = base; base = JSON.stringify(get()); el.classList.remove('dirty'); if (o.btn) o.btn.classList.toggle('primary', DIRTY_.some(function (x) { return x.btn === o.btn && x.isDirty(); })); return old; },
    restore: function (old) { base = old; t.check(); },
    saved: function () { base = JSON.stringify(get()); el.classList.remove('dirty'); el.classList.add('saved'); if (o.btn) o.btn.classList.toggle('primary', DIRTY_.some(function (x) { return x.btn === o.btn && x.isDirty(); })); setTimeout(function () { el.classList.remove('saved'); }, 3000); }
  };
  ['input', 'change', 'click', 'keyup'].forEach(function (ev) { el.addEventListener(ev, function () { setTimeout(t.check, 0); }); });
  t.fresh = true;   // 剛建立、還沒放進畫面的也要留著
  setTimeout(function () { t.fresh = false; }, 0);
  DIRTY_ = DIRTY_.filter(function (x) { return x.fresh || x.el.isConnected; });
  DIRTY_.push(t);
  return t;
}
function dirtyAny() { return DIRTY_.filter(function (t) { return t.isDirty(); }).length; }
/** 背景上傳中的批次數（還沒傳完就關分頁會先問） */
var UPLOADING_ = 0;
window.addEventListener('beforeunload', function (e) { if (dirtyAny() || UPLOADING_) { e.preventDefault(); e.returnValue = ''; } });

/** 這個瀏覽器分頁的識別碼（編輯鎖用：同一人開兩個分頁，第二個唯讀） */
function pageTab() {
  var t = '';
  try { t = sessionStorage.getItem('ia_tab') || ''; if (!t) { t = rid('', 16); sessionStorage.setItem('ia_tab', t); } } catch (e) { t = rid('', 16); }
  return t;
}

/* ---------------- 時間 ---------------- */
/** 動畫：使用者在系統設定「減少動態效果」時一律不動 */
function motionOk() { return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
/** 數字從 from 跳到 to（分數等），0.7 秒、先快後慢 */
function countUp(el, from, to) {
  if (!motionOk() || !isFinite(from) || !isFinite(to) || from === to) return;
  var t0 = null, dec = String(to).indexOf('.') >= 0 ? 1 : 0, txt = el.textContent;
  var step = function (t) {
    if (!el.isConnected) return;
    if (t0 === null) t0 = t;
    var k = Math.min(1, (t - t0) / 700), v = from + (to - from) * (1 - Math.pow(1 - k, 3));
    el.textContent = k < 1 ? v.toFixed(dec) : txt;
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = from.toFixed(dec);
  requestAnimationFrame(step);
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function fmt(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
/** 營隊所在地（台灣）的今天與現在時間，不受手機時區影響 */
/** 現在時間：編輯者預覽可以設定模擬時間（sessionStorage ia_sim） */
var SIM_OK_ = false;   // 只有前台預覽（app.html&preview）才用模擬時間
function simNow() { if (!SIM_OK_) return ''; try { return sessionStorage.getItem('ia_sim') || ''; } catch (e) { return ''; } }
function nowDate() { var v = simNow(), t = Date.parse(v); return v && isFinite(t) ? new Date(t) : new Date(Date.now() + CLOCK_.off); }
/** 對時：每次呼叫後端都帶回伺服器時間，取來回最快的那次算手機時鐘差多少（之後都在手機上自己算） */
var CLOCK_ = { off: 0, rtt: Infinity, at: 0 };
function clockSync_(t0, t1, srv) {
  var rtt = t1 - t0;
  if (!isFinite(srv) || rtt < 0 || rtt > 8000) return;
  if (rtt <= CLOCK_.rtt || t1 - CLOCK_.at > 600000) { CLOCK_.off = Math.round(srv - (t0 + t1) / 2); CLOCK_.rtt = rtt; CLOCK_.at = t1; }
}
/** 每到整分鐘呼叫一次（回傳 false 就不再呼叫）：現在線往下走、時間 +1 分鐘 */
var MIN_FNS_ = [];
function onMinute(fn) { MIN_FNS_.push(fn); if (MIN_FNS_.length === 1) minuteLoop_(); }
function minuteLoop_() {
  setTimeout(function () {
    MIN_FNS_ = MIN_FNS_.filter(function (f) { try { return f() !== false; } catch (e) { return false; } });
    if (MIN_FNS_.length) minuteLoop_();
  }, 60000 - nowDate().getTime() % 60000 + 40);
}
/** 現在線上跑的那一條：一分鐘從左跑到右，跑完剛好換下一分鐘 */
function nowRun() { return h('i', { class: 'nl-run', 'aria-hidden': 'true', style: 'animation-delay:-' + (nowDate().getTime() % 60000 / 1000).toFixed(2) + 's' }); }
/** 現在線上的標籤：下一項還要超過 30 分鐘才開始時，寫「X 小時 Y 分後開始」，免得看到時間以為快到了 */
function nowLabel(next) {
  var m = next ? Math.ceil((next - nowDate().getTime()) / 60000) : 0;
  if (m <= 30) return '現在 ' + taipei().hm;
  var hh = Math.floor(m / 60), mm = m % 60;
  return '下一項 ' + (hh ? hh + ' 小時' + (mm ? ' ' + mm + ' 分' : '') : mm + ' 分') + '後開始';
}
function taipei(d) {
  var p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d || nowDate()).forEach(function (x) { p[x.type] = x.value; });
  return { ymd: p.year + '-' + p.month + '-' + p.day, hm: p.hour + ':' + p.minute };
}
var WEEK_ = ['日', '一', '二', '三', '四', '五', '六'];
function dayLabel(ymd) {
  var d = new Date(ymd + 'T12:00:00+08:00');
  if (isNaN(d)) return ymd;
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '（' + WEEK_[d.getUTCDay()] + '）';
}
function param(k) { return new URLSearchParams(location.search).get(k) || ''; }

/* ---------------- 圖示（線條 SVG） ---------------- */
var ICON_PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  refresh: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0',
  sos: 'M12 3l9 16H3zM12 10v4m0 3v.5',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-13v5l3 2',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10a7 7 0 0 1 14 0m1-10a3 3 0 0 0 0-6m5 16a6 6 0 0 0-4-5.6',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zm4 4h4',
  back: 'M15 5l-7 7 7 7',
  page: 'M6 3h9l4 4v14H6zM14 3v5h5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14m6-12v14',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-10v6m0-9v.5',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  folder: 'M3 6h6l2 2h10v11H3z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  play: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8.5v7l6-3.5z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4m-4 3h8l-1-3H9z',
  screen: 'M3 4h18v12H3zM8 20h8m-4-4v4',
  wifioff: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.3M15 10.7A10 10 0 0 1 19 13M12 20h.01',
  wifi: 'M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a14 14 0 0 1 20 0M12 20h.01',
  upload: 'M12 16V4m-5 5l5-5 5 5M4 20h16',
  download: 'M12 4v12m-5-5l5 5 5-5M4 20h16',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  tent: 'M12 4L2.5 20h19zM12 4l-1.5-2M12 4l1.5-2M9 20l3-6 3 6',
  fire: 'M12 3c.5 3 4.5 4.5 4.5 8.5a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4 .2 1.6 1 2.5 2 2.8-.4-2.6 0-5 .5-7.3zM5 21l14-3M5 18l14 3',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  mountain: 'M2.5 19.5l6.5-11 4 6.5 2.5-3.5 6 8zM7.2 10.7l1.8 1.3 1.6-1.4',
  tree: 'M12 3l5 6.5h-3l4.5 6H5.5l4.5-6H7zM12 15.5V21',
  leaf: 'M5 19C5 10 10 5 20 4c-.5 9.5-6 15-15 15zM5 19l8.5-8.5',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2.2m0 15.6V22M2 12h2.2m15.6 0H22M4.9 4.9l1.6 1.6m11 11l1.6 1.6M4.9 19.1l1.6-1.6m11-11l1.6-1.6',
  cloud: 'M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18.5z',
  wave: 'M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2',
  heart: 'M12 20s-7.5-4.6-9.2-9.4A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 9.2 3.4C19.5 15.4 12 20 12 20z',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  mail: 'M3 5.5h18v13H3zM3 6.5l9 6.5 9-6.5',
  horn: 'M3 10v4h3l9 5V5l-9 5zM18.5 9a4 4 0 0 1 0 6M6 14l1.2 6h3l-1-5',
  calendar: 'M4 5.5h16V21H4zM4 10h16M8 3v4.5m8-4.5v4.5M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01',
  timer: 'M12 21.5a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9.5v4l2.5 2M9.5 2.5h5M12 2.5v3M19 6l1.5-1.5',
  sand: 'M6 3h12M6 21h12M7.5 3v2.5c0 2.5 4.5 4 4.5 6.5s-4.5 4-4.5 6.5V21M16.5 3v2.5c0 2.5-4.5 4-4.5 6.5s4.5 4 4.5 6.5V21M9.5 18.5h5',
  bus: 'M5 3.5h14v14H5zM5 11h14M8 17.5v3m8-3v3M8 14.5h.01M16 14.5h.01M9 6.5h6',
  food: 'M7 3v7.5M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 10.5V21M17.5 21V3c-2.2 1.2-3.5 4.5-3.5 9h3.5',
  bed: 'M3 5v15M3 16h18v4M21 16v-3.5a3 3 0 0 0-3-3h-7.5V16M6.8 13.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  firstaid: 'M3.5 7h17v13h-17zM9 7V4h6v3M12 10.5v6M9 13.5h6',
  shirt: 'M8.5 3L12 5l3.5-2L21 6.5 18.5 10l-2-1.2V21h-9V8.8L5.5 10 3 6.5z',
  bag: 'M5 8h14l-1 13H6zM9 8V6.5a3 3 0 0 1 6 0V8',
  book: 'M12 6.5C10 5 7 4.5 3.5 4.5v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14c-3.5 0-6.5.5-8.5 2zM12 6.5v14',
  scroll: 'M7 4h11.5a2 2 0 0 1 0 4H16v10a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h2zM7 4a2 2 0 0 0-2 2v10M10 9h3.5M10 12.5h3.5',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  bulb: 'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2v.5h5V16c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z',
  question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7m0 3v.5',
  check: 'M5 12.5l4.5 4.5L19 7',
  puzzle: 'M5 5h4.5a2.2 2.2 0 1 1 4.4 0H18.5v4.5a2.2 2.2 0 1 1 0 4.4V19H14a2.2 2.2 0 1 0-4.4 0H5v-5.1a2.2 2.2 0 1 0 0-4.4z',
  key: 'M8 16a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12.5 11.5H21M18 11.5v3M15 11.5v2',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM18.5 18.5H20V20h-1.5zM14 19.5h.01M19.5 14h.01M7 7h.01M17 7h.01M7 17h.01',
  route: 'M6 20.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16.5V10a3.5 3.5 0 0 1 3.5-3.5H11M18 7.5V14a3.5 3.5 0 0 1-3.5 3.5H13',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  medal: 'M8 3l2.5 6.2M16 3l-2.5 6.2M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 13v4',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 21.5h14',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S10.5 3 8.3 3a2 2 0 0 0 0 4M12 7s1.5-4 3.7-4a2 2 0 0 1 0 4',
  ticket: 'M3 6.5h18V10a2 2 0 0 0 0 4v3.5H3V14a2 2 0 0 0 0-4zM15 6.5v2m0 3v1m0 3v2',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.5 9h-3.3a1.6 1.6 0 0 0 0 3.2h1.6a1.6 1.6 0 0 1 0 3.2H9.5M12 7.2V9m0 6.4v1.6',
  cash: 'M2.5 6.5h19v11h-19zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5.5 9.5v5M18.5 9.5v5',
  bank: 'M3 9.5L12 4l9 5.5zM5.5 10v8m4.3-8v8m4.4-8v8m4.3-8v8M3 20.5h18',
  chart: 'M3 20.5h18M5 16l4.5-5.5 4 3.5L19 6.5M15 6.5h4v4',
  dice: 'M4.5 4.5h15v15h-15zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  cards: 'M8.5 3h10.5v14.5H8.5zM5 6.5v14.5h10.5M13.75 7.5l-2.2 2.75 2.2 2.75 2.2-2.75z',
  horse: 'M7 21v-5.5L4 13l1.5-5.5L11 3l1.5 2.5 3.5.5 4 6.5-2 2-3.5-2-1.5 3.5V21M14.5 8h.01',
  ballot: 'M4.5 11.5h15V21h-15zM8.5 11.5V3.5h7v8M10.5 7.5l1.2 1.2 2.3-2.4M8 16h8',
  castle: 'M4 21V8h3v2.5h3V8h4v2.5h3V8h3v13zM10 21v-4a2 2 0 0 1 4 0v4',
  gem: 'M6.5 3.5h11l3.5 5.5-9 12-9-12zM3 9h18M9.5 3.5L12 9l2.5-5.5M12 21L8 9m4 12l4-12',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2l2.1 2.1M5.3 18.7l2.1-2.1m9.2-9.2l2.1-2.1M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z',
  flask: 'M9 3h6M10 3v6.5L4.3 18.8A1.5 1.5 0 0 0 5.6 21h12.8a1.5 1.5 0 0 0 1.3-2.2L14 9.5V3M7 15h10',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  sword: 'M19.5 3H21v1.5L10 15.5 8.5 14zM6 12.5l5.5 5.5M3.5 20.5L7 17',
  bolt: 'M13 2.5L4.5 14H11l-1 7.5L19.5 10H13z',
  music: 'M9 18V5.5L20 3.5V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9h.01',
  // 以下給管理端／關主端用（沒有中文名稱，不會出現在圖示挑選格子）
  cross: 'M6 6l12 12M18 6L6 18',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  pause: 'M8.5 5v14M15.5 5v14',
  wrench: 'M14.5 4.2a5 5 0 0 0-5.6 6.6L3.5 16.2a2.1 2.1 0 0 0 3 3l5.4-5.4a5 5 0 0 0 6.6-5.6l-3 3-2.8-.8-.8-2.8z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  egg: 'M12 21.5c-3.9 0-6.5-2.7-6.5-6.5C5.5 9.5 8.6 2.5 12 2.5s6.5 7 6.5 12.5c0 3.8-2.6 6.5-6.5 6.5z',
  mic: 'M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21m-3.5 0h7',
  print: 'M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7z',
  swap: 'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 2.5h5L16 13h5',
  box: 'M3 7.5L12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
  store: 'M4 9.5V20h16V9.5M3 5h18l-1 4.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0zM9.5 20v-5h5v5',
  calc: 'M5 3h14v18H5zM8 6.5h8v3H8zM8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01',
  search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15.5 15.5L21 21',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  keyboard: 'M2.5 6h19v12h-19zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10'
};
/** 圖示中文名稱（頁面編輯器的挑選格子用） */
var ICON_LABELS = { home: '首頁', user: '個人', users: '小隊', page: '頁面', info: '說明', more: '更多', flag: '旗子', pin: '地點', map: '地圖', clock: '時間', calendar: '日程', timer: '計時', sand: '倒數', bell: '通知', horn: '公告', chat: '對話', mail: '信件', phone: '電話', sos: '緊急', firstaid: '醫護', moon: '夜間', sun: '白天', cloud: '天氣', star: '星星', heart: '愛心', smile: '笑臉', tent: '帳篷', fire: '營火', compass: '指南針', mountain: '山', tree: '樹', leaf: '葉子', wave: '水', bus: '交通', food: '用餐', bed: '住宿', shirt: '服裝', bag: '行李', book: '課程', scroll: '卷軸', pencil: '筆記', bulb: '靈感', question: '問題', check: '完成', puzzle: '解謎', key: '鑰匙', lock: '上鎖', qr: 'QR', route: '路線', target: '目標', trophy: '獎盃', medal: '獎牌', crown: '王冠', gift: '禮物', ticket: '票券', coin: '錢幣', cash: '紙鈔', bank: '銀行', chart: '股市', dice: '骰子', cards: '撲克牌', horse: '馬', ballot: '投票', castle: '城堡', gem: '寶石', gear: '齒輪', flask: '實驗', shield: '盾牌', sword: '劍', bolt: '閃電', music: '音樂', camera: '相機', image: '照片', video: '影片', folder: '資料夾', file: '檔案', link: '連結', play: '開始', screen: '投影', upload: '上傳', refresh: '重新整理', back: '返回', expand: '全螢幕', wifi: '連線', wifioff: '離線' };
function icon(name, size) {
  var s = size || 20;
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (ICON_PATHS[name] || ICON_PATHS.page) + '"/></svg>';
  return h('span', { class: 'ico', html: svg, style: { display: 'inline-flex' } });
}
/** 線條圖示＋文字（管理端、關主端的標題與按鈕用）：iconText('flask', '測試中') */
function iconText(name) { return h.apply(null, ['span', { class: 'ic-t' }, icon(name, 16)].concat([].slice.call(arguments, 1))); }
/** 登入畫面的「連不上、登入不了？」：內容全部寫在這裡（core.js 有離線快取），沒網路也點得開（Daniel 12/30）
 *  常見原因：系上／學校 Wi-Fi 要先登入（顯示已連線但沒網路，手機也不會自動改用行動數據）、網路擋 Google 網址 */
function netHelp() {
  var state = h('p', { class: 'net-state' });
  var upd = function () { state.textContent = navigator.onLine === false ? '這支手機現在沒有連上網路。' : ''; state.classList.toggle('hidden', navigator.onLine !== false); };
  upd(); window.addEventListener('online', upd); window.addEventListener('offline', upd);
  var item = function (t, d) { return h('li', null, h('b', null, t), h('span', null, d)); };
  return h('details', { class: 'net-help' },
    h('summary', null, '連不上、登入不了？'),
    h('div', { class: 'net-help-body' }, state,
      h('ol', null,
        item('先確認有網路', '打開其他網站（例如 Google 搜尋）看看能不能開。'),
        item('連了學校或系上的 Wi-Fi', '這種 Wi-Fi 常常要先登入：手機顯示已連線，其實還沒有網路，也不會自動改用行動數據。請先打開瀏覽器完成 Wi-Fi 的登入頁；或到手機設定把 Wi-Fi 關掉，只用行動數據再試一次。'),
        item('其他網站能開，這裡還是不行', '有些網路會擋本系統用到的 Google 網址。一樣先關掉 Wi-Fi、改用行動數據試試。'),
        item('在 LINE、Facebook 裡打開的', '點右上角（或右下角）的選單，改用 Safari 或 Chrome 開啟。'),
        item('還是不行', '重新整理這一頁；仍然不行請找隊輔或工作人員協助。'))));
}
/** 圖示挑選按鈕：按下去跳出所有線條圖示的格子。回傳的按鈕有 .value，選了會觸發 change 事件 */
function iconPick(value, attrs) {
  attrs = Object.assign({}, attrs || {}); var none = !!attrs.none; delete attrs.none;
  var b = h('button', Object.assign({ type: 'button', class: 'btn icon-pick' }, attrs));
  var paint = function () { clear(b); if (b.value && !ICON_PATHS[b.value]) b.value = iconName(b.value); if (!b.value) { b.appendChild(h('span', null, '不用圖示')); return; } b.appendChild(icon(b.value, 18)); b.appendChild(h('span', null, ICON_LABELS[b.value] || b.value)); };
  b.value = value || (none ? '' : 'page'); paint();
  b.addEventListener('click', function () {
    if (b.disabled) return;
    var m, grid = h('div', { class: 'icon-grid' }, (none ? [''] : []).concat(ICON_CHOICES).map(function (k) {
      if (!k) return h('button', { type: 'button', class: 'icon-cell' + (!b.value ? ' on' : ''), onclick: function () { b.value = ''; paint(); m.close(); b.dispatchEvent(new Event('change')); } }, h('span', { style: { height: '24px', display: 'grid', placeItems: 'center', fontSize: '20px', opacity: .5 } }, '—'), h('span', null, '不用'));
      return h('button', { type: 'button', class: 'icon-cell' + (k === b.value ? ' on' : ''), title: ICON_LABELS[k] || k, onclick: function () {
        b.value = k; paint(); m.close(); b.dispatchEvent(new Event('change'));
      } }, icon(k, 24), h('span', null, ICON_LABELS[k] || k));
    }));
    m = modal({ title: '選圖示', body: grid, wide: true });
  });
  return b;
}
/** 舊資料裡的表情 → 線條圖示名稱（簡介卡片、一次貼上用）；對不到的表情就不顯示 */
var EMOJI_ICON = { '🎲': 'dice', '🃏': 'cards', '♠': 'cards', '♥': 'cards', '🎯': 'target', '🐎': 'horse', '🏇': 'horse', '📈': 'chart', '📊': 'chart', '🏦': 'bank', '💰': 'coin', '🪙': 'coin', '💵': 'cash', '🎟': 'ticket', '🎫': 'ticket', '🎱': 'ticket', '🎁': 'gift', '🏆': 'trophy', '🥇': 'medal', '🏅': 'medal', '👑': 'crown', '🗳': 'ballot', '🔑': 'key', '🔒': 'lock', '🧩': 'puzzle', '📖': 'book', '📜': 'scroll', '🔥': 'fire', '⛺': 'tent', '🧭': 'compass', '⛰': 'mountain', '🏔': 'mountain', '🌲': 'tree', '🌳': 'tree', '🍃': 'leaf', '☀': 'sun', '🌙': 'moon', '⭐': 'star', '🌟': 'star', '❤': 'heart', '😀': 'smile', '😊': 'smile', '💬': 'chat', '✉': 'mail', '📣': 'horn', '📢': 'horn', '📅': 'calendar', '⏱': 'timer', '⏳': 'sand', '⌛': 'sand', '🚌': 'bus', '🍜': 'food', '🍴': 'food', '🛏': 'bed', '🩹': 'firstaid', '🚨': 'sos', '⚠': 'sos', '👕': 'shirt', '🎒': 'bag', '✏': 'pencil', '💡': 'bulb', '❓': 'question', '✅': 'check', '📍': 'pin', '🗺': 'map', '🏰': 'castle', '💎': 'gem', '💠': 'gem', '⚙': 'gear', '🧪': 'flask', '🛡': 'shield', '⚔': 'sword', '🗡': 'sword', '⚡': 'bolt', '🎵': 'music', '🎶': 'music', '📷': 'camera', '🖼': 'image', '🎬': 'video', '🎮': 'play', '🏠': 'home', '👥': 'users', '🔔': 'bell', '📞': 'phone' };
/** 圖示名稱或舊的表情 → 線條圖示名稱；對不到回 '' */
function iconName(v) { v = String(v || '').replace(/[\uFE0F\u200D]/g, '').trim(); return ICON_PATHS[v] ? v : EMOJI_ICON[v] || EMOJI_ICON[Array.from(v)[0]] || ''; }
var ICON_CHOICES = Object.keys(ICON_LABELS).filter(function (k) { return ICON_PATHS[k] && ['refresh', 'back', 'expand', 'wifi', 'wifioff', 'upload'].indexOf(k) < 0; });

/* ---------------- 匯出 .xlsx（Excel、Numbers、Google 試算表都打得開） ----------------
 * sheets: [{ name, cols: [寬度], rows: [[cell…]], merges: [[r0, c0, r1, c1]] }]
 * cell: 字串／數字，或 { v, bg: '#rrggbb', color, bold, size, align: 'center', border: false }
 */
function xlsxBlob(sheets) {
  var X = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); };
  var col = function (i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  var hex = function (c) { c = String(c || '').replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); return /^[0-9a-f]{6}$/i.test(c) ? 'FF' + c.toUpperCase() : ''; };
  var fonts = ['<font><sz val="11"/><name val="Arial"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], idx = {};
  var fontOf = function (c) { var f = '<font>' + (c.bold ? '<b/>' : '') + '<sz val="' + (c.size || 11) + '"/>' + (hex(c.color) ? '<color rgb="' + hex(c.color) + '"/>' : '') + '<name val="Arial"/></font>'; var i = fonts.indexOf(f); if (i < 0) { fonts.push(f); i = fonts.length - 1; } return i; };
  var fillOf = function (c) { if (!hex(c.bg)) return 0; var f = '<fill><patternFill patternType="solid"><fgColor rgb="' + hex(c.bg) + '"/><bgColor indexed="64"/></patternFill></fill>'; var i = fills.indexOf(f); if (i < 0) { fills.push(f); i = fills.length - 1; } return i; };
  var styleOf = function (c) {
    var k = [c.bold, c.size, c.color, c.bg, c.align, c.border].join('|');
    if (idx[k] !== undefined) return idx[k];
    var x = '<xf numFmtId="49" fontId="' + fontOf(c) + '" fillId="' + fillOf(c) + '" borderId="' + (c.border === false ? 0 : 1) + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyNumberFormat="1"><alignment vertical="center" wrapText="1"' + (c.align ? ' horizontal="' + c.align + '"' : '') + '/></xf>';
    xfs.push(x); idx[k] = xfs.length - 1; return idx[k];
  };
  var sst = [], sstI = {};
  var files = [];
  var sheetXml = sheets.map(function (sh) {
    var rows = (sh.rows || []).map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (c, ci) {
        if (c === null || c === undefined) c = '';
        if (typeof c !== 'object') c = { v: c };
        var ref = col(ci) + (ri + 1), s = styleOf(c), v = c.v === undefined || c.v === null ? '' : String(c.v);
        if (v === '') return '<c r="' + ref + '" s="' + s + '"/>';
        if (sstI[v] === undefined) { sstI[v] = sst.length; sst.push(v); }
        return '<c r="' + ref + '" s="' + s + '" t="s"><v>' + sstI[v] + '</v></c>';
      }).join('') + '</row>';
    }).join('');
    var cols = (sh.cols || []).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('');
    var mg = (sh.merges || []).map(function (m) { return '<mergeCell ref="' + col(m[1]) + (m[0] + 1) + ':' + col(m[3]) + (m[2] + 1) + '"/>'; }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/>' + (cols ? '<cols>' + cols + '</cols>' : '') + '<sheetData>' + rows + '</sheetData>' + (mg ? '<mergeCells count="' + sh.merges.length + '">' + mg + '</mergeCells>' : '') + '</worksheet>';
  });
  var names = sheets.map(function (sh, i) { var n = String(sh.name || ('工作表' + (i + 1))).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31); return n; });
  names = names.map(function (n, i) { return names.indexOf(n) < i ? (n.slice(0, 28) + ' ' + (i + 1)) : n; });
  files.push(['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' + sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>']);
  files.push(['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>']);
  files.push(['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map(function (n, i) { return '<sheet name="' + X(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>']);
  files.push(['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>']);
  sheetXml.forEach(function (x, i) { files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', x]); });
  files.push(['xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + sst.length + '" uniqueCount="' + sst.length + '">' + sst.map(function (s) { return '<si><t xml:space="preserve">' + X(s) + '</t></si>'; }).join('') + '</sst>']);
  files.push(['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="' + fonts.length + '">' + fonts.join('') + '</fonts><fills count="' + fills.length + '">' + fills.join('') + '</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9CFCC"/></left><right style="thin"><color rgb="FFC9CFCC"/></right><top style="thin"><color rgb="FFC9CFCC"/></top><bottom style="thin"><color rgb="FFC9CFCC"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']);
  return new Blob([zipStore_(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
/** 不壓縮的 zip（xlsx 用） */
function zipStore_(files) {
  var enc = new TextEncoder(), T = zipStore_.T;
  if (!T) { T = zipStore_.T = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
  var crc = function (b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  var parts = [], central = [], off = 0;
  var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
  files.forEach(function (f) {
    var name = enc.encode(f[0]), data = enc.encode(f[1]), c = crc(data);
    var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c), u32(data.length), u32(data.length), u16(name.length), u16(0));
    parts.push(new Uint8Array(head), name, data);
    central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
    off += head.length + name.length + data.length;
  });
  var csize = central.reduce(function (s, b) { return s + b.length; }, 0);
  var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(csize), u32(off), u16(0)));
  return new Blob(parts.concat(central, [end]));
}
function saveBlob(blob, name) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** 簽名板：手指／滑鼠簽；get() 回傳縮小過的 PNG（data URL），沒簽回傳 ''；「放大簽名」開全螢幕的大板子 */
function signPad(o) {
  o = o || {};
  var W = 600, H = 200, drawn = false;
  var cv = h('canvas', { class: 'sign-cv', width: W, height: H });
  var ctx2 = cv.getContext('2d');
  var line = function (c) { c.lineWidth = 3.2; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#111'; };
  var bind = function (canvas, c, onInk) {
    var last = null;
    var pt = function (e) { var r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); last = pt(e); line(c); c.beginPath(); c.arc(last[0], last[1], 1.2, 0, 7); c.fillStyle = '#111'; c.fill(); onInk(); });
    canvas.addEventListener('pointermove', function (e) { if (!last) return; var p = pt(e); line(c); c.beginPath(); c.moveTo(last[0], last[1]); c.lineTo(p[0], p[1]); c.stroke(); last = p; });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { canvas.addEventListener(ev, function () { last = null; }); });
    canvas.style.touchAction = 'none';
  };
  var ink = function () { drawn = true; el.classList.add('signed'); if (o.onChange) o.onChange(); };
  bind(cv, ctx2, ink);
  var clearIt = function () { ctx2.clearRect(0, 0, W, H); drawn = false; el.classList.remove('signed'); if (o.onChange) o.onChange(); };
  var big = function () {
    var bc = h('canvas', { class: 'sign-cv big', width: 1200, height: 400 }), bx = bc.getContext('2d'), any = false;
    bind(bc, bx, function () { any = true; });
    var m = modal({ title: o.title || '請簽名', full: true, body: h('div', { class: 'col', style: { gap: '8px' } }, h('div', { class: 'small muted' }, o.hint || '手機可以橫過來簽'), bc), actions: [
      { text: '清除', onClick: function () { bx.clearRect(0, 0, 1200, 400); any = false; return false; } },
      { text: '用這個簽名', cls: 'primary', onClick: function () { if (!any) { toast('還沒有簽名', true); return false; } ctx2.clearRect(0, 0, W, H); ctx2.drawImage(bc, 0, 0, W, H); ink(); } }] });
    return m;
  };
  var el = h('div', { class: 'sign-pad' }, h('div', { class: 'sign-box' }, cv, h('span', { class: 'sign-ph' }, o.placeholder || '在這裡簽名')),
    h('div', { class: 'row', style: { gap: '6px' } }, h('button', { class: 'btn sm', type: 'button', onclick: big }, '放大簽名'), h('button', { class: 'btn sm ghost', type: 'button', onclick: clearIt }, '清除')));
  return {
    el: el, clear: clearIt, isSigned: function () { return drawn; },
    get: function () {
      if (!drawn) return '';
      var sm = document.createElement('canvas'); sm.width = 360; sm.height = 120;
      var c = sm.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 360, 120); c.drawImage(cv, 0, 0, 360, 120);
      var png = sm.toDataURL('image/png');
      return png.length <= 40000 ? png : sm.toDataURL('image/jpeg', 0.6);
    }
  };
}

/* ---------------- 即時同步（給遊戲資源包用） ---------------- */
/**
 * 很多人一起玩時互相傳事件、看彼此狀態。遊戲本身在手機上算，只有要讓別人知道的才送。
 *   var s = gameSync(campId, 'race:room3', {
 *     onEvents: function (list) {},   // [{ c: 誰（裝置代號）, name, n, t: 伺服器時間, d: 內容 }]，照時間排好
 *     onStates: function (map) {},    // { 裝置代號: { name, st, sv, at } }，只給有變的
 *     onGap: function (cids) {},      // 太久沒同步、中間有事件被擠掉的人（遊戲可以改用他們的狀態補）
 *     onError: function (err) {},
 *     fast: 1500, slow: 8000          // 有動靜時多久同步一次；安靜時慢慢放慢到多久
 *     peek: true,                     // 只看不加入（沒有要送東西時）：看開獎、看主持人狀態的人用，頻道成員不會變多
 *   });
 *   s.send({ ... })；s.setState({ ... })；s.stop()；s.me（自己的代號）
 * 送出的事件會先排著，下一次同步一起送（一次最多 20 個）；分頁切到背景時暫停，切回來馬上同步。
 * 伺服器會依整個營隊的同步量回建議間隔（r.wait）：人多時大家一起放慢，不會把 Apps Script 擠爆。
 * 頻道範圍：sq3…（只有第 3 小隊）、w-…（只有工作人員）、in-…（學員只能送、看不到別人送的），其他名稱全營隊。
 * 同步是「盡量送到」；要留下來的結果請用 gameSubmit。
 */
function gameSync(campId, ch, o) {
  o = o || {};
  var fast = o.fast || 1500, slow = o.slow || 8000, wait = fast, cursor = null, out = [], state, hasState = false, timer = null, running = false, stopped = false, errs = 0;
  var dev = param('dev').replace(/[^A-Za-z0-9]/g, '').slice(0, 8);   // 測試台：同一個分頁裡的關主、玩家各用自己的裝置代號
  if (!dev) try { dev = sessionStorage.getItem('ia_dev') || ''; if (!dev) { dev = Math.random().toString(36).slice(2, 8); sessionStorage.setItem('ia_dev', dev); } } catch (e) { dev = Math.random().toString(36).slice(2, 8); }
  var me = { me: null, send: send, setState: setState, stop: stop, now: function () { tick(0); } };
  function send(d) { out.push(d); tick(150); }
  function setState(st) { state = st; hasState = true; tick(150); }
  function stop() { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', back); }
  function vis() { if (!document.hidden) tick(0); }
  function back() { errs = 0; tick(300 + Math.random() * 1200); }   // 網路回來了：馬上補同步（大家稍微錯開，不要同一瞬間全部打進來）
  function tick(ms) {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(run, ms);
  }
  function run() {
    if (stopped) return;
    if (running) { tick(300); return; }
    if (document.hidden) { tick(slow); return; }
    running = true;
    var batch = out.splice(0, 20), opts = { dev: dev };
    if (o.as) opts.as = o.as;   // 測試台的虛擬玩家（工作人員、編輯者才有用）
    if (o.peek && !batch.length && !hasState) opts.peek = true;   // o.peek：只看不加入（例如看開獎結果），不會被算進頻道成員
    if (hasState) { opts.state = state; hasState = false; }
    var sentState = 'state' in opts;
    api('sync', campId, ch, batch, cursor, opts).then(function (r) {
      running = false; errs = 0; gameSync.note(true);
      me.me = r.me; cursor = r.cursor;
      var busy = batch.length || r.events.length || Object.keys(r.states).length;
      wait = busy ? fast : Math.min(slow, Math.round(wait * 1.4));
      var floor = Number(r.wait) || 0;
      if (o.priority) floor = Math.min(floor, fast);   // 主持人、關主的裝置（只有幾台）：不跟著全場一起放慢，控場才即時   // 伺服器建議的最短間隔（整個營隊太多人在同步時）
      if (wait < floor) wait = floor;
      if (r.gaps.length && o.onGap) o.onGap(r.gaps);
      if (r.events.length && o.onEvents) o.onEvents(r.events);
      if (Object.keys(r.states).length && o.onStates) o.onStates(r.states);
      if (o.onOk) { try { o.onOk(r, batch); } catch (e2) {} }   // 這一輪送到了（batch：這次送出去的事件）
      // 安靜時的下一次同步前後錯開 10%：一百支手機同時收到同一件事後，不會永遠在同一瞬間一起打進來
      tick(out.length || hasState ? Math.max(150, floor) : Math.round(wait * (0.9 + Math.random() * 0.2)));
    }, function (e) {
      running = false;
      out = batch.concat(out);                 // 沒送出去的放回去，下次再送
      if (sentState && !hasState) hasState = true;
      errs++; gameSync.note(false);
      if (o.onError) o.onError(e);
      // 連續失敗越等越久（最多 30 秒），加一點隨機；網路回來（online）會馬上再試
      tick(Math.round(Math.min(30000, Math.max(fast, wait) * Math.pow(2, Math.min(errs, 5))) * (0.7 + Math.random() * 0.6)));
    });
  }
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('online', back);
  tick(0);
  return me;
}
/** 同步通不通（遊戲頁右下角的連線提示用）：連續失敗幾次；變化時發 ia-net 事件 */
gameSync.fails = 0;
gameSync.note = function (ok) {
  var was = gameSync.fails; gameSync.fails = ok ? 0 : was + 1;
  if ((was >= 2) !== (gameSync.fails >= 2)) { try { window.dispatchEvent(new Event('ia-net')); } catch (e) {} }
};

/**
 * 送出要留下來的結果（集章、下注、交答案、最後分數）：不排鎖，很多人同時送也很快。
 *   gameSubmit(campId, 'bet:r1', { horse: 3, amt: 100 }).then(...)
 * 先存在這台手機（localStorage），送成功才拿掉：網路斷掉、App 關掉，下次打開（或呼叫 gameSubmit.flush()）會自動補送；
 * 每筆有固定的 id，補送不會重複算。回傳的 Promise 在送到伺服器時完成（斷網時會一直等到送出為止），
 * 結果是 { id, sigOk }：內容帶 { signed, sig }（關主密鑰）時 sigOk 是伺服器驗的結果，沒有就是 null。
 */
var GS_KEY_ = 'ia_gsq';
function gameSubmit(campId, ch, d, as) {
  var id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  var q = jget(GS_KEY_, []); if (!Array.isArray(q)) q = [];
  var item = { camp: campId, ch: ch, id: id, d: d, tok: IA.token, who: gameSubmit.who || '', at: Date.now() };
  if (as) { item.as = as; item.fr = gameSubmit.frame; }   // 測試台的虛擬玩家：記是哪一格送的，各格只送自己的
  q.push(item);
  if (q.length > 300) q = q.slice(-300);
  jset(GS_KEY_, q);
  gameSubmit.changed_();
  return new Promise(function (ok, bad) { (gameSubmit.wait_[id] = { ok: ok, bad: bad }); gameSubmit.flush(); });
}
gameSubmit.wait_ = {};
gameSubmit.changed_ = function () { try { window.dispatchEvent(new Event('ia-net')); } catch (e) {} };   // 排隊的筆數變了（遊戲頁的連線提示會更新）
gameSubmit.frame = typeof location !== 'undefined' ? param('dev').replace(/[^A-Za-z0-9]/g, '').slice(0, 8) : '';
gameSubmit.who = '';   // 學員端／工作人員端打開時設成這個人（s學員代碼／w工作人員ID）
gameSubmit.flush = function () {
  if (gameSubmit.busy_) return;
  var q = jget(GS_KEY_, []); if (!Array.isArray(q) || !q.length) return;
  // 只送這個人的（重新登入換了 token 也算同一個人）；共用手機時別人的先留著，等他登入再送；放超過 4 天的丟掉
  var old = Date.now() - 4 * 86400000, all = q.filter(function (x) { return !(x.at < old); });
  if (all.length !== q.length) jset(GS_KEY_, all.length ? all : null);
  q = all.filter(function (x) { return gameSubmit.who && x.who ? x.who === gameSubmit.who : x.tok === IA.token; });
  q = q.filter(function (x) { return (x.fr || '') === (x.as ? gameSubmit.frame : ''); });
  if (!q.length || !IA.token) return;
  var head = q[0], batch = q.filter(function (x) { return x.camp === head.camp && x.ch === head.ch && (x.as ? x.as.p : '') === (head.as ? head.as.p : ''); }).slice(0, 20);
  gameSubmit.busy_ = true;
  api('gameSubmit', head.camp, head.ch, batch.map(function (x) { return { id: x.id, d: x.d }; }), head.as || undefined).then(function (r) {
    gameSubmit.busy_ = false;
    var ids = {}; batch.forEach(function (x, i) { ids[x.id] = 1; var w = gameSubmit.wait_[x.id]; if (w) { w.ok({ id: x.id, sigOk: r && r.sigOk ? r.sigOk[i] : null }); delete gameSubmit.wait_[x.id]; } });
    jset(GS_KEY_, (jget(GS_KEY_, []) || []).filter(function (x) { return !ids[x.id]; }));
    gameSubmit.changed_();
    gameSubmit.flush();
  }, function (e) {
    gameSubmit.busy_ = false;
    if (e.code === 'NET') { setTimeout(gameSubmit.flush, 5000 + Math.random() * 5000); return; }   // 網路或忙碌：等一下再送
    // 伺服器拒收（格式、權限）：丟掉這幾筆，告訴呼叫的地方
    var ids = {}; batch.forEach(function (x) { ids[x.id] = 1; var w = gameSubmit.wait_[x.id]; if (w) { w.bad(e); delete gameSubmit.wait_[x.id]; } });
    jset(GS_KEY_, (jget(GS_KEY_, []) || []).filter(function (x) { return !ids[x.id]; }));
    gameSubmit.changed_();
    gameSubmit.flush();
  });
};
if (typeof window !== 'undefined') window.addEventListener('online', function () { gameSubmit.flush(); });

/** 是不是從主畫面捷徑（加到主畫面的 App）打開的 */
function isIos_() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); }
function isStandalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }

/* ---------------- 加到主畫面的名稱 ---------------- */
/**
 * 圖示都一樣，所以名稱前面放身分（學員／工作／管理），後面接營隊名稱（拿掉年份和括號，iPhone 大約只顯示 12 個字）。
 * iPhone 有 manifest 時會用 manifest 的名稱，所以 iPhone 不放 manifest，只用 apple-mobile-web-app-title；
 * 其他手機用這一頁產生的 manifest（網址就是現在這一頁，帶著營隊 ID）。範圍只到 app.html：遊戲頁 game.html 會用瀏覽器打開（捷徑有些不能開相機）。
 */
function homeName(label, campName) {
  var short = String(campName || '').replace(/[（(《【［\[][^）)》】］\]]*[）)》】］\]]/g, '').replace(/^\s*\d{4}\s*(年)?/, '').replace(/\s+/g, '').trim() || '營隊';
  var nm = label + '｜' + short;
  var meta = function (name, content) { var m = document.querySelector('meta[name="' + name + '"]'); if (!m) { m = document.createElement('meta'); m.name = name; document.head.appendChild(m); } m.content = content; };
  meta('apple-mobile-web-app-title', nm); meta('apple-mobile-web-app-capable', 'yes'); meta('mobile-web-app-capable', 'yes');
  var old = document.querySelector('link[rel=manifest]'); if (old) old.remove();
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (!ios) {
    var abs = function (p) { try { return new URL(p, location.href).href; } catch (e) { return p; } };
    var tc = document.querySelector('meta[name=theme-color]');
    var man = { name: label + '｜' + (campName || '營隊互動'), short_name: nm, display: 'standalone', lang: 'zh-Hant', start_url: location.href.split('#')[0], scope: abs('app.html'), background_color: '#f4f3ee', theme_color: tc ? tc.content : '#2f5d62',
      icons: [{ src: abs('icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: abs('icon-512.png'), sizes: '512x512', type: 'image/png' }] };
    var l = document.createElement('link'); l.rel = 'manifest'; l.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(man)); document.head.appendChild(l);
  }
  return nm;
}

/** 離線打開：註冊 sw.js，把網頁本身存在手機裡（資料另外由各頁存）。要 https（或 localhost）才有 */
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext !== false && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
