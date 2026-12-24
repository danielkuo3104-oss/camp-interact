#!/usr/bin/env node
/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 前端自動檢查（GitHub Actions 每個 PR 都會跑；本機：node .github/check.js [比較的分支，例如 origin/main]）。
 * 不用安裝任何套件，只用 Node 內建的。檢查：
 *   1. assets/、games/、sw.js 的 .js 都能解析（少一個括號就會擋下來）
 *   2. JSON（games/index.json、各包 manifest.json、manifest.webmanifest）格式正確
 *   3. 六個 HTML：有內容安全政策、沒有頁面內 <script>…</script> 或 onclick= 屬性、引用的本地檔案都存在、CSP 允許後端網址
 *   4. sw.js 的 SHELL 清單裡的檔案都存在；assets/ 裡被 HTML 引用的 .js 都在 SHELL
 *   5. assets/config.js 的 API_URL 還是正式的 /exec（沒被測試網址蓋掉）
 *   6. 遊戲資源包：index.json 和各包 manifest 的 id、版本一致；entry／css／files、README.md 都在
 *   7. 有給比較分支時：改了某個資源包的檔案，版本一定要加（手機才會重新下載）；SHELL 改了 CACHE 也要換
 * 有錯就列出來並回傳 1。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BASE = process.argv[2] || '';
const errors = [], warns = [];
let checked = 0;
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function walk(dir, out) {
  for (const n of fs.readdirSync(dir)) {
    if (n === '.git' || n === 'node_modules') continue;
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const ALL = walk(ROOT, []).map(rel);

/* 1. JS 語法 */
for (const f of ALL.filter((f) => /\.js$/.test(f) && !/^\.github\//.test(f))) {
  checked++;
  try { new vm.Script(read(f), { filename: f }); }
  catch (e) { err(`${f}：程式語法錯誤（${e.message}）`); }
}

/* 2. JSON */
const jsonOf = {};
for (const f of ALL.filter((f) => /\.(json|webmanifest)$/.test(f))) {
  checked++;
  try { jsonOf[f] = JSON.parse(read(f)); }
  catch (e) { err(`${f}：JSON 格式錯誤（${e.message}）`); }
}

/* 5. 後端網址 */
let apiHost = '';
{
  const m = read('assets/config.js').match(/API_URL:\s*'([^']*)'/);
  if (!m || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(m[1])) err('assets/config.js：API_URL 不是正式的 Apps Script /exec 網址（不要覆蓋 config.js）');
  else apiHost = new URL(m[1]).origin;
}

/* 3. HTML */
const HTML = ALL.filter((f) => /^[^/]+\.html$/.test(f));
const htmlScripts = new Set();
for (const f of HTML) {
  checked++;
  const s = read(f);
  const csp = s.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i);
  if (!csp) err(`${f}：少了內容安全政策 <meta http-equiv="Content-Security-Policy">`);
  else {
    const conn = (csp[1].match(/connect-src([^;]*)/) || [, ''])[1];
    if (apiHost && conn.indexOf(apiHost) < 0) err(`${f}：CSP 的 connect-src 沒有允許後端 ${apiHost}`);
    if (/script-src[^;]*'unsafe-inline'/.test(csp[1])) err(`${f}：CSP 的 script-src 不可以有 'unsafe-inline'`);
  }
  const inline = [...s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const m of inline) {
    if (m[2].trim()) err(`${f}：頁面裡有 <script>…</script> 內容（CSP 會擋，程式要放 assets/*.js）`);
    const src = (m[1].match(/\bsrc="([^"]+)"/) || [])[1];
    if (src && !/^(https?:)?\/\//.test(src)) {
      const p = src.split(/[?#]/)[0];
      if (!exists(p)) err(`${f}：引用的 ${p} 不存在`);
      htmlScripts.add(p);
    }
  }
  const onattr = s.match(/<[a-z][^>]*\son[a-z]+\s*=\s*["'][^>]*>/i);
  if (onattr) err(`${f}：有 on…= 事件屬性（CSP 會擋，請用 h() 的 onclick: fn）：${onattr[0].slice(0, 80)}`);
  for (const m of s.matchAll(/<link\b[^>]*\bhref="([^"]+)"/gi)) {
    const p = m[1].split(/[?#]/)[0];
    if (p && !/^(https?:)?\/\//.test(p) && !exists(p)) err(`${f}：<link> 引用的 ${p} 不存在`);
  }
}

/* 4. sw.js SHELL */
let shell = [], cacheName = '';
{
  checked++;
  const s = read('sw.js');
  const m = s.match(/var SHELL = (\[[\s\S]*?\]);/);
  cacheName = (s.match(/var CACHE = '([^']+)'/) || [])[1] || '';
  if (!cacheName) err('sw.js：找不到 CACHE 名稱');
  if (!m) err('sw.js：找不到 SHELL 清單');
  else {
    try { shell = vm.runInNewContext(m[1]); } catch (e) { err('sw.js：SHELL 清單看不懂（' + e.message + '）'); }
    for (const p of shell) if (p !== './' && !exists(p)) err(`sw.js：SHELL 裡的 ${p} 不存在（安裝離線快取會整個失敗）`);
    for (const p of htmlScripts) if (/^assets\//.test(p) && shell.indexOf(p) < 0) err(`sw.js：${p} 有頁面在用，但不在 SHELL（離線打不開）`);
    for (const f of HTML) if (shell.indexOf(f) < 0) err(`sw.js：${f} 不在 SHELL`);
  }
}

/* 6. 遊戲資源包 */
const packs = (jsonOf['games/index.json'] || {}).packs || [];
if (!packs.length) err('games/index.json：沒有 packs');
const packVer = {};
for (const p of packs) {
  checked++;
  const dir = 'games/' + p.id;
  const mf = jsonOf[dir + '/manifest.json'];
  if (!mf) { err(`${dir}/manifest.json 不存在或格式錯誤`); continue; }
  packVer[p.id] = p.version;
  if (mf.id !== p.id) err(`${dir}/manifest.json：id 是 ${mf.id}，index.json 寫 ${p.id}`);
  if (mf.version !== p.version) err(`${p.id}：manifest 版本 ${mf.version} 和 index.json 的 ${p.version} 不一樣（兩邊要一起改）`);
  if (!/^\d+\.\d+\.\d+$/.test(String(p.version))) err(`${p.id}：版本「${p.version}」要像 1.2.3`);
  if (!exists(dir + '/README.md')) err(`${dir}/README.md 不存在（每個資源包都要有說明）`);
  for (const k of ['entry', 'css']) if (mf[k] && !exists(dir + '/' + mf[k])) err(`${dir}：manifest 的 ${k}「${mf[k]}」不存在`);
  for (const x of mf.files || []) if (!exists(dir + '/' + x)) err(`${dir}：manifest 的 files 裡「${x}」不存在`);
}
for (const d of fs.readdirSync(path.join(ROOT, 'games'))) {
  if (fs.statSync(path.join(ROOT, 'games', d)).isDirectory() && !packs.some((p) => p.id === d)) warn(`games/${d} 不在 index.json（管理端看不到這包）`);
}

/* 7. 和比較分支相比 */
if (BASE) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  let changed = [];
  try { changed = git('diff', '--name-only', BASE + '...HEAD').split('\n').filter(Boolean); }
  catch (e) { err(`沒辦法和 ${BASE} 比較（${String(e.stderr || e.message).trim()}）`); }
  let baseIndex = null;
  try { baseIndex = JSON.parse(git('show', BASE + ':games/index.json')); } catch (e) {}
  const oldVer = {};
  ((baseIndex && baseIndex.packs) || []).forEach((p) => { oldVer[p.id] = p.version; });
  const touched = new Set(changed.map((f) => (f.match(/^games\/([^/]+)\//) || [])[1]).filter(Boolean));
  for (const id of touched) {
    if (!(id in packVer) || !(id in oldVer)) continue;   // 新增或刪除的包
    checked++;
    if (packVer[id] === oldVer[id]) err(`games/${id} 有改檔案，但版本還是 ${oldVer[id]}：manifest.json 和 index.json 的 version 要一起加一`);
  }
  if (changed.indexOf('sw.js') >= 0 || changed.some((f) => shell.indexOf(f) >= 0)) {
    let oldSw = '';
    try { oldSw = git('show', BASE + ':sw.js'); } catch (e) {}
    const oldShell = (oldSw.match(/var SHELL = (\[[\s\S]*?\]);/) || [])[1];
    const oldCache = (oldSw.match(/var CACHE = '([^']+)'/) || [])[1];
    if (oldShell && JSON.stringify(vm.runInNewContext(oldShell)) !== JSON.stringify(shell) && oldCache === cacheName) err(`sw.js：SHELL 清單改了，CACHE 還是 ${cacheName}，請加一`);
  }
  console.log(`和 ${BASE} 相比改了 ${changed.length} 個檔案`);
}

warns.forEach((m) => console.log('  提醒：' + m));
if (errors.length) {
  console.log(`\n前端檢查：${errors.length} 個問題（檢查了 ${checked} 項）`);
  errors.forEach((m) => console.log('  ✗ ' + m));
  process.exit(1);
}
console.log(`前端檢查通過（${checked} 項）`);
