/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 離線打開：把網頁本身（各頁的 HTML、assets/ 的程式與樣式、圖示）存在手機裡。
 *   有網路：照樣先上網拿最新的（改版馬上生效），拿到就順便更新手機裡那份；3 秒拿不到就先用手機裡的（下次打開就是新的）。
 *   沒網路：用手機裡的那份，頁面照樣打得開；資料由各頁自己用上次存的（app.js、game.js）。
 * 不管：後端 API（Apps Script，跨網域 POST）、games/（game.js 自己存資源包）。
 * 第一次要在有網路時打開過一次，之後才能離線打開。
 */
var CACHE = 'ia-shell-v22';
var SLOW_MS = 3000;   // 網路超過這麼久沒回來、手機裡有存：先用存的
var slowUntil = 0;    // 網路慢的時候：這個時間以前直接用存的（背景照樣拿新的）
var SHELL = ['./', 'index.html', 'app.html', 'game.html', 'camps.html', 'admin.html', 'bench.html',
  'assets/style.css', 'assets/config.js', 'assets/core.js', 'assets/richtext.js', 'assets/render.js', 'assets/app.js', 'assets/game.js',
  'assets/qrcode.min.js', 'assets/jsqr.min.js', 'assets/staff.js', 'assets/camps.js', 'assets/admin.js', 'assets/editor.js', 'assets/pkgadmin.js', 'assets/fxadmin.js', 'assets/login.js', 'assets/admin-boot.js', 'assets/camps-boot.js', 'assets/bench.js', 'assets/crashfx.js', 'assets/puzzle.js', 'assets/rift.js',
  'icon-192.png', 'icon-512.png'];
// 掃 QR code 的 jsQR 已放在本地（assets/jsqr.min.js，在 SHELL 裡）
var CDN = [];

function scope() { return self.registration.scope; }
/** 存的時候不管網址參數（app.html?c=…&s=… 都是同一頁） */
function keyOf(url) { var u = new URL(url); return u.origin === location.origin ? u.origin + u.pathname : u.href; }

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // 一個一個存：某個檔案拿不到也不要整個失敗
    return Promise.all(SHELL.map(function (p) {
      var url = new URL(p, scope()).href;
      return fetch(url, { cache: 'reload' }).then(function (r) { if (r.ok) return c.put(keyOf(url), r); }).catch(function () {});
    }).concat(CDN.map(function (url) {
      return fetch(url, { mode: 'cors' }).then(function (r) { if (r.ok) return c.put(url, r); }).catch(function () {});
    })));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return /^ia-shell-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  var same = u.origin === location.origin;
  if (same) {
    var base = new URL(scope());
    if (u.pathname.indexOf(base.pathname) !== 0) return;
    if (/^games\//.test(u.pathname.slice(base.pathname.length))) return;   // 遊戲資源包 game.js 自己管
  } else if (CDN.indexOf(u.href) < 0) return;

  var key = keyOf(req.url);
  // 網路很慢（山上、很多人擠同一個 Wi-Fi）：3 秒還沒回來、手機裡又有存，就先用存的打開；網路那份照樣在背景拿回來存好，下次打開就是新的（12/24）
  var net = fetch(req).then(function (r) {
    if (r && r.ok && (r.type === 'basic' || r.type === 'cors')) {
      var copy = r.clone();
      return caches.open(CACHE).then(function (c) { return c.put(key, copy); }).catch(function () {}).then(function () { return r; });
    }
    return r;
  });
  e.waitUntil(net.catch(function () {}));
  function cached() {
    return caches.open(CACHE).then(function (c) {
      return c.match(key).then(function (hit) {
        if (hit) return hit;
        // 沒存過的網址（例如 ./?xxx）：打開頁面時退回登入頁
        if (req.mode === 'navigate') return c.match(keyOf(new URL('index.html', scope()).href));
        return null;
      });
    });
  }
  e.respondWith(new Promise(function (resolve, reject) {
    var done = false;
    var t = setTimeout(function () {
      caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (hit) {
        if (hit && !done) { done = true; slowUntil = Date.now() + 30000; resolve(hit); }
      }).catch(function () {});
    }, Date.now() < slowUntil ? 0 : SLOW_MS);   // 剛剛才有檔案等太久：接下來 30 秒的其他檔案直接用存的，不要每個都再等 3 秒
    net.then(function (r) { clearTimeout(t); if (!done) { done = true; resolve(r); } }, function (err) {
      clearTimeout(t);
      if (done) return;
      cached().then(function (hit) { if (done) return; done = true; if (hit) resolve(hit); else reject(err); }, function () { if (!done) { done = true; reject(err); } });
    });
  }));
});
