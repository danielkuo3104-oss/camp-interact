/* 營隊互動系統　© 2026 Daniel GUO. All rights reserved. */
/**
 * 隱藏解謎的最後兩段（Daniel 12/08，原型 design/rift-demo.html、design/surface-demo/）：
 *   Rift.seam(o)    邊界夾層：線框走廊，和上次一樣就往前走、有任何不一樣就回頭；答對亮 DANIEL 一個字母，錯了全滅。六個都亮 → 推開門。
 *   Rift.surface(o) 浮上地面：從屏障外面往上看（上面是線條勾勒的首頁），穿過支撐世界的樹（資料庫＝根、Apps Script＝樹幹、Package＝枝、頁面＝葉），
 *                   金線＝彩蛋的線路；YOUR RECORD、一直在跑的紀錄紙、YOUR RUN；最後溫和地浮出到真的首頁，跳 RUN REPORT。
 * 只有畫面：進度、統計由 puzzle.js 送後端（Puzzle.gs puzzle.seam）。手機用輕量版（解析度、光暈），電腦、平板用原本的；網址加 hq 強制原本的。
 */
var Rift = (function () {
  'use strict';
  var RED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var PHONE = /iPhone|iPod|Android.*Mobile|Mobile.*Firefox|Windows Phone/i.test(navigator.userAgent) || (Math.min(screen.width, screen.height) < 600 && !!(window.matchMedia && matchMedia('(pointer:coarse)').matches));
  var HQ = !PHONE || /[?&]hq\b/.test(location.search);
  var IMG = 'assets/puzzle/surface/';
  var AC = null;   // 夾層和浮上地面共用一個聲音（夾層裡按過畫面，浮上來就能直接出聲）

  function audio() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cl(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ss(k) { return k * k * (3 - 2 * k); }

  var CSS = [
    'html.rf-open,html.rf-open body{overflow:hidden}',
    '.rf-root{position:fixed;inset:0;z-index:2147483000;display:flex;justify-content:center;background:#000;color:#cfe;font-family:ui-monospace,Menlo,Consolas,monospace;overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:none;transition:background 1.6s ease}',
    '.rf-root.rf-clear{background:transparent;pointer-events:none}',
    '.rf-stage{position:relative;width:100%;max-width:460px;height:100%;overflow:hidden}',
    '.rf-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.rf-x{position:absolute;right:8px;top:8px;z-index:9;background:transparent;border:1px solid rgba(80,255,230,.35);color:#7fd;font:12px ui-monospace,monospace;width:30px;height:30px;border-radius:4px;pointer-events:auto}',
    /* 夾層 */
    '.rf-hud{position:absolute;left:0;right:0;top:0;padding:12px 46px 0 14px;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none;font-size:12px;color:#7fd}',
    '.rf-name{letter-spacing:.55em;font-size:18px;font-weight:700}',
    '.rf-name b{color:#163;transition:color .4s,text-shadow .4s}',
    '.rf-name b.on{color:#bff;text-shadow:0 0 8px #3ff,0 0 18px #0aa}',
    '.rf-name.bad b{color:#f44!important;text-shadow:0 0 8px #f00!important}',
    '.rf-depth{text-align:right;opacity:.8;line-height:1.5}',
    '.rf-term{position:absolute;left:10px;right:10px;bottom:64px;font-size:11.5px;line-height:1.55;color:#9fc;pointer-events:none;text-shadow:0 0 4px #000}',
    '.rf-term div{white-space:pre-wrap;transition:opacity 1s}',
    '.rf-term .e{color:#f77}.rf-term .w{color:#fd6}.rf-term .s{color:#8ef}.rf-term .c{color:#6a8}',
    '.rf-bar{position:absolute;left:0;right:0;bottom:0;height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:12px;color:#6a8;pointer-events:none}',
    '.rf-turn{pointer-events:auto;background:transparent;border:1px solid #2a6;color:#9fc;font:inherit;font-size:13px;padding:8px 14px;border-radius:4px}',
    '.rf-turn:active{background:#0a3}',
    '.rf-notice{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);transition:opacity .6s}',
    '.rf-notice.hide{opacity:0;pointer-events:none}',
    '.rf-card{width:82%;max-width:360px;border:1px solid #2a6;background:rgba(0,10,8,.92);padding:16px 16px 12px;font-size:13.5px;line-height:1.75;color:#bfe;box-shadow:0 0 30px rgba(0,255,200,.08)}',
    '.rf-card h3{margin:0 0 8px;font-size:12px;color:#6a8;font-weight:400;letter-spacing:.1em}',
    '.rf-card ol{margin:0;padding-left:1.3em}',
    '.rf-card .note{margin-top:8px;font-size:11px;color:#4f7f74;text-align:center}',
    '.rf-card .tip{margin-top:12px;font-size:11.5px;color:#6a8;text-align:center;animation:rf-blink 1.6s infinite}',
    '@keyframes rf-blink{50%{opacity:.35}}',
    '.rf-flash{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;z-index:5}',
    '.rf-ans{position:absolute;left:14px;top:84px;font-size:10.5px;color:#a85;pointer-events:none}',
    '.rf-verdict{position:absolute;left:8%;right:8%;top:36%;padding:14px 8px;background:rgba(0,0,0,.72);border-radius:6px;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;font-size:13px;line-height:1.7}',
    '.rf-verdict.on{opacity:1}',
    '.rf-verdict .big{font-size:34px;font-weight:700;letter-spacing:.15em}',
    '.rf-verdict.bad{color:#ff5a5a;text-shadow:0 0 12px #f00}',
    '.rf-verdict.good{color:#bff;text-shadow:0 0 12px #0ff}',
    '.rf-stage.shake{animation:rf-shake .45s}',
    '@keyframes rf-shake{20%{transform:translate(-8px,3px)}40%{transform:translate(7px,-4px)}60%{transform:translate(-5px,2px)}80%{transform:translate(4px,-1px)}}',
    '.rf-stats{position:absolute;left:14px;top:46px;font-size:11px;color:#6a8;line-height:1.5;pointer-events:none}',
    '.rf-timer{position:absolute;left:0;right:0;top:64px;text-align:center;font-size:15px;color:#9fc;pointer-events:none;letter-spacing:.08em}',
    '.rf-stage.urgent .rf-timer{color:#ff4040;font-size:22px;font-weight:700;text-shadow:0 0 10px #f00;animation:rf-tblink .5s steps(2) infinite}',
    '@keyframes rf-tblink{50%{opacity:.35}}',
    '.rf-vig{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(255,0,0,.55) 100%)}',
    '.rf-stage.urgent .rf-vig{animation:rf-vig 1s ease-in-out infinite}',
    '@keyframes rf-vig{0%,100%{opacity:.25}15%{opacity:.85}30%{opacity:.4}45%{opacity:.75}}',
    '.rf-leave{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}',
    '.rf-leave .rf-card{text-align:center}',
    '.rf-leave .row{display:flex;gap:10px;justify-content:center;margin-top:12px}',
    '.rf-btn{background:transparent;border:1px solid #2a6;color:#9fc;font:13px ui-monospace,monospace;padding:8px 14px;border-radius:4px;pointer-events:auto}',
    '.rf-btn.pri{border-color:#5fd;color:#eff;background:rgba(80,255,230,.1)}',
    /* 浮上地面 */
    '.rf-sky{position:absolute;left:0;top:0;width:100%;overflow:hidden;transform-origin:50% 50%;opacity:0;pointer-events:none}',
    '.rf-sky>*{pointer-events:none}',
    '.rf-shud{position:absolute;pointer-events:none;font:10.5px/1.5 ui-monospace,Menlo,Consolas,monospace;color:#5fd;text-shadow:0 0 4px #000;z-index:3;transition:opacity 1s}',
    '.rf-hl{left:12px;top:10px}.rf-hr{right:12px;top:10px;text-align:right}',
    '.rf-hl b{color:#bff;font-weight:400;font-size:12px;letter-spacing:.12em}',
    '.rf-br{position:absolute;width:18px;height:18px;border:1px solid rgba(80,255,230,.55);pointer-events:none;z-index:3;transition:opacity 1s}',
    '.rf-br.a{left:6px;top:6px;border-right:0;border-bottom:0}.rf-br.b{right:6px;top:6px;border-left:0;border-bottom:0}',
    '.rf-br.c{left:6px;bottom:6px;border-right:0;border-top:0}.rf-br.d{right:6px;bottom:6px;border-left:0;border-top:0}',
    '.rf-stage.up .rf-shud,.rf-stage.up .rf-br,.rf-stage.up .rf-mute,.rf-stage.up .rf-skip{opacity:0;pointer-events:none}',
    '.rf-cap{position:absolute;left:0;right:0;top:15%;text-align:center;pointer-events:none;opacity:0;transition:opacity 1s,filter 1s,letter-spacing 1.4s;z-index:2;filter:blur(6px)}',
    '.rf-cap.on{opacity:1;filter:none}',
    '.rf-cap .t1{font:11px ui-monospace,Menlo,monospace;color:#5fd;letter-spacing:.3em}',
    '.rf-cap .t2{font:20px system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#e8ffff;letter-spacing:.12em;margin-top:4px;text-shadow:0 0 12px rgba(0,255,230,.6),0 0 3px #000}',
    '.rf-cap .t3{font:12px system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#9cc;margin-top:6px;text-shadow:0 0 3px #000}',
    '.rf-sterm{position:absolute;left:10px;right:10px;bottom:14px;font:11px/1.55 ui-monospace,Menlo,Consolas,monospace;color:#9fc;pointer-events:none;text-shadow:0 0 4px #000,0 0 2px #000;z-index:3;transition:opacity 1s}',
    '.rf-sterm div{white-space:pre-wrap;transition:opacity 1.2s}',
    '.rf-sterm .e{color:#f88}.rf-sterm .w{color:#fd6}.rf-sterm .s{color:#8ef}.rf-sterm .c{color:#6a8}',
    '.rf-paper{position:absolute;left:-4%;top:-6%;bottom:-6%;width:38%;perspective:520px;pointer-events:none;opacity:0;z-index:1;transition:opacity 1s}',
    '.rf-paper.on{opacity:.5}',
    '.rf-sheet{position:absolute;inset:0;transform:rotateY(42deg);transform-origin:0 50%;overflow:hidden;background:repeating-linear-gradient(rgba(120,255,230,.07) 0 22px,rgba(120,255,230,.03) 22px 44px);border-left:1px solid rgba(80,255,230,.35);border-right:1px solid rgba(80,255,230,.35);-webkit-mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent);mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent)}',
    '.rf-sheet::before,.rf-sheet::after{content:"";position:absolute;top:0;bottom:0;width:12px;background:radial-gradient(circle at 6px 11px,rgba(80,255,230,.35) 2.6px,transparent 3.2px) 0 0/12px 22px repeat-y;z-index:2}',
    '.rf-sheet::before{left:2px}.rf-sheet::after{right:2px}',
    '.rf-feed{position:absolute;left:18px;right:18px;top:0;font:10.5px/22px ui-monospace,Menlo,Consolas,"PingFang TC",monospace;color:#9fd;will-change:transform;text-shadow:0 0 4px rgba(0,0,0,.8)}',
    '.rf-feed div{white-space:nowrap;overflow:hidden}',
    '.rf-feed .d{color:#4a8a80}.rf-feed .ok{color:#9fe}.rf-feed .no{color:#c77;text-decoration:line-through;opacity:.75}.rf-feed .id{color:#ffd76a}',
    '.rf-credits{position:absolute;inset:0;overflow:hidden;pointer-events:none;opacity:0;transition:opacity 1.5s;z-index:2;-webkit-mask-image:linear-gradient(transparent 8%,#000 22%,#000 70%,transparent 86%);mask-image:linear-gradient(transparent 8%,#000 22%,#000 70%,transparent 86%)}',
    '.rf-credits.on{opacity:1}',
    '.rf-credits::before{content:"";position:absolute;left:6%;right:6%;top:15%;bottom:20%;background:radial-gradient(ellipse at center,rgba(0,0,0,.6),transparent 72%)}',
    '.rf-roll{position:absolute;left:0;right:0;top:100%;text-align:center;color:#e6ffff;text-shadow:0 0 8px rgba(0,0,0,.95),0 0 2px #000;will-change:transform;font-family:system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif}',
    '.rf-roll .h{font:11px ui-monospace,Menlo,monospace;color:#5fd;letter-spacing:.3em;margin:26px 0 8px}',
    '.rf-roll .big{font:18px ui-monospace,Menlo,monospace;letter-spacing:.14em;margin-top:30px}',
    '.rf-roll .w{margin:16px auto 0;max-width:80%}',
    '.rf-roll .w b{display:block;font-size:15px;letter-spacing:.1em;font-weight:500}',
    '.rf-roll .w.warn{margin-top:6px}.rf-roll .w.warn b{color:#ff7b7b;font:12px ui-monospace,Menlo,monospace;letter-spacing:.12em}.rf-roll .w.warn span{color:#f9a}',
    '.rf-roll .w span{display:block;font-size:12px;color:#9cc;line-height:1.6}',
    '.rf-roll .w i{display:block;font:normal 10.5px ui-monospace,Menlo,monospace;color:#5fd}',
    '.rf-roll .tot{font:12px ui-monospace,Menlo,monospace;color:#bff;line-height:1.8;margin-top:8px}',
    '.rf-sflash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:4}',
    '.rf-mute,.rf-skip{position:absolute;top:8px;background:transparent;border:1px solid rgba(80,255,230,.4);color:#7fd;font:11px ui-monospace,monospace;padding:3px 8px;border-radius:3px;z-index:6;pointer-events:auto;transition:opacity 1s}',
    '.rf-mute{left:50%;transform:translateX(-50%)}.rf-skip{right:12px;top:auto;bottom:40px}',
    '.rf-rec{position:absolute;left:7%;right:7%;top:24%;padding:10px 12px;background:rgba(0,14,18,.9);border:1px solid rgba(80,255,230,.7);box-shadow:0 0 24px rgba(0,255,220,.18);font:11px/1.6 ui-monospace,Menlo,Consolas,monospace;color:#bff;pointer-events:none;opacity:0;transform:scale(.96);transition:opacity .6s,transform .6s;white-space:pre-wrap;word-break:break-all;z-index:3}',
    '.rf-rec.on{opacity:1;transform:none}',
    '.rf-rec .hd{color:#5fd;letter-spacing:.2em;font-size:10px;border-bottom:1px solid rgba(80,255,230,.35);padding-bottom:4px}',
    '.rf-rec .k{color:#7aa}.rf-rec .v{color:#e8ffff}.rf-rec .y{color:#ffd76a}.rf-rec .r{color:#ff8a8a}.rf-rec .c{color:#6a8}',
    '.rf-report{touch-action:pan-y;position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;padding:12px 0 12px;box-sizing:border-box;background:rgba(2,10,14,0);pointer-events:none;opacity:0;transition:opacity 1s,background 1s;overflow:auto;font-family:system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif}',
    '.rf-report.on{opacity:1;background:rgba(2,10,14,.72);pointer-events:auto}',
    '.rf-rp{width:88%;max-width:380px;margin:auto;background:rgba(3,16,21,.95);border:1px solid rgba(80,255,230,.45);padding:14px 14px 12px;color:#dfe;font-size:12px;box-shadow:0 0 30px rgba(0,255,220,.12)}',
    '.rf-rp .t{font:10.5px ui-monospace,Menlo,monospace;color:#5fd;letter-spacing:.22em}',
    '.rf-rp .who{font-size:14px;margin:3px 0 8px;color:#eff}',
    '.rf-rp .hero{display:flex;gap:10px;margin-bottom:6px}',
    '.rf-rp .hero div{flex:1;border-left:2px solid rgba(80,255,230,.4);padding-left:8px}',
    '.rf-rp .hero b{display:block;font:600 20px ui-monospace,Menlo,monospace;color:#eff}',
    '.rf-rp .hero span{font-size:10.5px;color:#8aa}',
    '.rf-rp h4{margin:10px 0 2px;font:500 11px ui-monospace,Menlo,monospace;color:#9cc;letter-spacing:.1em;display:flex;justify-content:space-between;align-items:center}',
    '.rf-rp .lg{font-size:10.5px;color:#9bb;display:flex;gap:12px;justify-content:center}',
    '.rf-rp .lg i{display:inline-block;width:14px;height:0;border-top:2px solid;vertical-align:middle;margin-right:4px}',
    '.rf-rp .sw button{background:transparent;border:1px solid rgba(80,255,230,.3);color:#8aa;font:10px ui-monospace,Menlo,monospace;padding:2px 6px;margin-left:4px;border-radius:3px}',
    '.rf-rp .sw button.on{color:#eff;border-color:rgba(80,255,230,.8);background:rgba(80,255,230,.12)}',
    '@keyframes rf-dock{0%{box-shadow:0 0 0 0 rgba(255,200,80,.0)}25%{box-shadow:0 0 0 4px rgba(255,200,80,.85),0 0 22px rgba(255,200,80,.7)}100%{box-shadow:0 0 0 0 rgba(255,200,80,0)}}',
    '.rf-dock-pulse{animation:rf-dock 1.1s ease-out 2;border-radius:10px}',
    '.rf-host{position:absolute;inset:0;z-index:5;background:#000}.rf-host canvas{position:absolute;inset:0;width:100%;height:100%}',
    '.rf-hterm{position:absolute;left:10px;right:10px;bottom:46px;font:11px/1.6 ui-monospace,Menlo,monospace;color:#6a8;text-shadow:0 0 4px #000}',
    '.rf-hnote{position:absolute;left:0;right:0;top:40px;text-align:center;font:11px ui-monospace,Menlo,monospace;color:#5a8f86;transition:opacity 1.5s}',
    '.rf-hterm .e{color:#ff7b7b}.rf-hterm .w{color:#ffd76a}.rf-hterm .d{color:#b9a3e8}',
    '.rf-rp .acts{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}',
    '.rf-board{width:94%;max-width:1200px;margin:auto;padding:24px 4px 30px;color:#dfe;font-family:system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif}',
    '.rf-board .t{font:12px ui-monospace,Menlo,monospace;color:#5fd;letter-spacing:.24em}',
    '.rf-board .who{font-size:clamp(20px,3vw,34px);color:#eff;margin:4px 0 14px}',
    '.rf-board .hero{display:flex;gap:16px;margin-bottom:10px}.rf-board .hero div{flex:1;border-left:3px solid rgba(80,255,230,.45);padding-left:12px}',
    '.rf-board .hero b{display:block;font:700 clamp(26px,4vw,52px) ui-monospace,Menlo,monospace;color:#eff}.rf-board .hero span{font-size:clamp(11px,1.3vw,15px);color:#8aa}',
    '.rf-board .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px;margin-top:8px}',
    '.rf-board h4{margin:14px 0 6px;font:500 12px ui-monospace,Menlo,monospace;color:#9cc;letter-spacing:.12em}',
    '.rf-board .br{display:grid;grid-template-columns:72px 1fr 70px;align-items:center;gap:8px;margin:7px 0;font-size:clamp(12px,1.3vw,15px)}',
    '.rf-board .br i{display:block;height:12px;border-radius:3px;background:#3fa8c0;min-width:2px}.rf-board .br i.g{background:#2a8f6e}.rf-board .br em{font:normal 12px ui-monospace,Menlo,monospace;color:#9bb;text-align:right}',
    '.rf-board .rank{list-style:none;margin:0;padding:0;max-height:60vh;overflow:auto}',
    '.rf-board .rank li{display:grid;grid-template-columns:48px 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid rgba(80,255,230,.1);font-size:clamp(13px,1.5vw,18px)}',
    '.rf-board .rank li b{font-family:ui-monospace,Menlo,monospace;color:#5fd}.rf-board .rank li.top b{color:#ffd76a}.rf-board .rank li i{font-style:normal;font-size:11px;color:#8aa;margin-left:6px}.rf-board .rank li em{font:normal 12px ui-monospace,Menlo,monospace;color:#8aa}',
    '.rf-board .rank li.none{display:block;color:#6a8}',
    '.rf-board .acts{display:flex;gap:8px;justify-content:center;margin-top:20px}.rf-board .wait{color:#7aa;padding:40px 0;text-align:center}',
    '.rf-share{margin:auto;display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px;max-width:92%;pointer-events:auto;user-select:auto;-webkit-user-select:auto;touch-action:auto}',
    '.rf-share img{max-width:min(420px,100%);max-height:70vh;border:1px solid rgba(80,255,230,.4);-webkit-touch-callout:default}',
    '.rf-share .hint{font-size:12px;color:#8aa;font-family:system-ui,"PingFang TC",sans-serif}.rf-share .acts{display:flex;gap:8px}.rf-share a.rf-btn{text-decoration:none}.rf-share .wait{color:#7aa;font:12px ui-monospace,monospace}',
    '.rf-loops{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px 18px;box-sizing:border-box;background:#020406;color:#9fc}',
    '.rf-loops .lp-k{font-size:11px;letter-spacing:.3em;color:#5a7}',
    '.rf-loops .lp-n{font-size:56px;font-weight:700;color:#eff;letter-spacing:.06em;text-shadow:0 0 18px rgba(80,255,230,.35);font-variant-numeric:tabular-nums;line-height:1}',
    '.rf-loops .lp-n.ev{color:#ffd76a;text-shadow:0 0 18px rgba(255,200,80,.45)}',
    '.rf-loops .lp-era{display:flex;gap:6px}',
    '.rf-loops .lp-era i{font-style:normal;font-size:12px;padding:3px 8px;border:1px solid #1d3a34;color:#3d6a60;border-radius:3px;transition:all .08s}',
    '.rf-loops .lp-era i.on{border-color:#5fd;color:#eff;background:rgba(80,255,230,.14)}',
    '.rf-loops .lp-era i.null{border-color:#f55;color:#fcc;background:rgba(255,60,60,.18)}',
    '.rf-loops .lp-st{font-size:11.5px;color:#6a8;font-variant-numeric:tabular-nums}',
    '.rf-loops .lp-log{width:100%;max-width:440px;height:42vh;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;font-size:12px;line-height:1.6;-webkit-mask-image:linear-gradient(transparent,#000 35%);mask-image:linear-gradient(transparent,#000 35%)}',
    '.rf-loops .lp-log div{white-space:pre-wrap;word-break:break-all}',
    '.rf-loops .lp-log .w{color:#ffd76a}.rf-loops .lp-log .e{color:#ff7b7b}.rf-loops .lp-log .d{color:#4f7a70}.rf-loops .lp-log .y{color:#9ff5e6}',
    '.rf-loops .lp-skip{position:absolute;right:12px;bottom:16px;font-size:11px;color:#4f6f66}',
    '.rf-loops .lp-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .9s}',
    '.rf-rp .wait{text-align:center;color:#7aa;padding:30px 0;font:12px ui-monospace,monospace}',
    '.rf-tip{position:absolute;z-index:12;pointer-events:none;background:#031015;border:1px solid rgba(80,255,230,.6);color:#eff;font:11px system-ui,"PingFang TC",sans-serif;padding:4px 7px;border-radius:3px;opacity:0;transition:opacity .15s;white-space:nowrap}'
  ].join('\n');
  /** 薑餅人形狀的光（圓手圓腳；少年 2006305）：腳底在 (x, y)，高 h；t 給了就會輕輕晃（走路擺手、身體搖）（Daniel 12/08：不要太胖、要有晃動） */
  function ginger(c, x, y, h, a, warm, t) {
    if (!(h > 2) || a <= 0.01) return;
    var P = new Path2D(), sw = t == null ? 0 : Math.sin(t * 3.2), sw2 = t == null ? 0 : Math.sin(t * 1.3 + 0.7);
    function circ(cx, cy, r) { P.moveTo(cx + r, cy); P.arc(cx, cy, r, 0, Math.PI * 2); }
    function capsule(x1, y1, x2, y2, r) { var an = Math.atan2(y2 - y1, x2 - x1), q = Math.PI / 2; P.moveTo(x1 + Math.cos(an + q) * r, y1 + Math.sin(an + q) * r); P.arc(x1, y1, r, an + q, an + 3 * q); P.arc(x2, y2, r, an - q, an + q); P.closePath(); }
    var bob = Math.abs(sw) * h * 0.015;
    circ(sw2 * h * 0.012, -h * 0.82 - bob, h * 0.125);
    P.moveTo(h * 0.125, -h * 0.47 - bob); P.ellipse(0, -h * 0.47 - bob, h * 0.125, h * 0.21, 0, 0, Math.PI * 2);
    var aL = 0.55 + sw * 0.25, aR = 0.55 - sw * 0.25, al = h * 0.25;   // 手：從肩膀往下斜、前後擺
    capsule(-h * 0.07, -h * 0.6 - bob, -h * 0.07 - Math.sin(aL + 0.35) * al, -h * 0.6 - bob + Math.cos(aL + 0.35) * al * 0.75, h * 0.052);
    capsule(h * 0.07, -h * 0.6 - bob, h * 0.07 + Math.sin(aR + 0.35) * al, -h * 0.6 - bob + Math.cos(aR + 0.35) * al * 0.75, h * 0.052);
    capsule(-h * 0.055, -h * 0.3 - bob, -h * 0.1 - sw * h * 0.05, -h * 0.065 - Math.max(0, sw) * h * 0.03, h * 0.06);   // 腳：交替跨步
    capsule(h * 0.055, -h * 0.3 - bob, h * 0.1 + sw * h * 0.05, -h * 0.065 - Math.max(0, -sw) * h * 0.03, h * 0.06);
    c.save(); c.translate(x, y); c.rotate(sw2 * 0.05); x = 0; y = 0;

    var gr = c.createRadialGradient(x, y - h * 0.55, h * 0.05, x, y - h * 0.5, h * 0.6);
    gr.addColorStop(0, warm ? 'rgba(255,246,222,.9)' : 'rgba(235,255,252,.9)'); gr.addColorStop(0.55, warm ? 'rgba(255,214,130,.62)' : 'rgba(150,255,235,.6)'); gr.addColorStop(1, warm ? 'rgba(255,190,90,.35)' : 'rgba(60,220,200,.3)');
    c.shadowColor = warm ? 'rgba(255,200,90,.9)' : 'rgba(80,255,220,.9)'; c.shadowBlur = Math.min(40, Math.max(8, h * 0.22));
    c.fillStyle = gr; c.fill(P);
    c.shadowBlur = 0; c.globalAlpha = a * 0.5; c.strokeStyle = warm ? 'rgba(255,245,215,.9)' : 'rgba(220,255,250,.9)'; c.lineWidth = Math.max(1, h * 0.012); c.stroke(P);
    c.restore();
  }
  function css() { if (document.getElementById('rf-css')) return; var s = document.createElement('style'); s.id = 'rf-css'; s.textContent = CSS; document.head.appendChild(s); }

  /** 全螢幕的一層；off：關掉時要拿掉的事件 */
  function shell() {
    css();
    var root = el('div', 'rf-root'), stage = el('div', 'rf-stage');
    root.setAttribute('role', 'dialog'); root.appendChild(stage); document.body.appendChild(root);
    document.documentElement.classList.add('rf-open');
    var offs = [];
    return {
      root: root, stage: stage,
      q: function (c) { return root.querySelector('.rf-' + c); },
      on: function (t, ev, fn, opt) { t.addEventListener(ev, fn, opt); offs.push(function () { t.removeEventListener(ev, fn, opt); }); },
      kill: function () { offs.forEach(function (f) { f(); }); offs = []; root.remove(); if (!document.querySelector('.rf-root')) document.documentElement.classList.remove('rf-open'); }
    };
  }
  function canvas(stage) {
    var cv = el('canvas', 'rf-cv'); stage.appendChild(cv);
    var g = cv.getContext('2d'), dim = { W: 1, H: 1, DPR: 1 };
    // 解析度：一律從 2 倍開始（手機 1 倍會糊，Daniel 12/08「迴廊畫質變差」）；真的跑不動（連續幾十幀平均 > 26ms）才往下降，降了不再升
    var cap = 2, fN = 0, fT = 0, fL = 0;
    dim.perf = function (now) {
      if (fL) { fT += Math.min(100, now - fL); fN++; } fL = now;
      if (fN >= 50) { if (fT / fN > 26 && cap > 1) { cap = Math.max(1, cap - 0.5); dim.size(); } fN = 0; fT = 0; }
    };
    dim.size = function () { var r = stage.getBoundingClientRect(); dim.DPR = Math.min(cap, window.devicePixelRatio || 1); dim.W = r.width || 1; dim.H = r.height || 1; cv.width = dim.W * dim.DPR; cv.height = dim.H * dim.DPR; g.setTransform(dim.DPR, 0, 0, dim.DPR, 0, 0); };
    return { cv: cv, g: g, d: dim };
  }

  /* ================================================================ 邊界夾層 ================================================================ */
  var RULES = ['這裡會重複。你會一直回到這裡。', '和上次一樣，就往前走。', '有任何不一樣，立刻回頭。', '不要相信系統說的話。', '牆上的名字亮完，縫隙就會打開。'];
  var NAME = 'DANIEL';
  var A = [   // 異常：id、說明、難度、要走到哪裡才看得到（z）
    { id: 'pillar', t: '多了一根柱子', lv: 1, z: 14 },
    { id: 'light', t: '有一盞燈是紅的', lv: 1, z: 10 },
    { id: 'door', t: '門牌變成 OBJ-2006305', lv: 1, z: 25 },
    { id: 'checker', t: '貼圖遺失的牆換到右邊', lv: 1, z: 6 },
    { id: 'skip', t: '柱子編號跳號（P05 → P07）', lv: 2, z: 14 },
    { id: 'rule', t: '告示第 3 條被改了', lv: 2, z: 0 },
    { id: 'nameSwap', t: '牆上的名字變成 DANEIL', lv: 2, z: 0 },
    { id: 'sos', t: '有一盞燈在閃 SOS', lv: 2, z: 14 },
    { id: 'typo', t: '標籤 wall_03 變成 wa11_03', lv: 3, z: 5 },
    { id: 'hole', t: '格線破了一格', lv: 3, z: 12 },
    { id: 'figure', t: '盡頭站著一個人形線框', lv: 3, z: 18 },
    { id: 'dup', t: '柱子編號重複（P04 出現兩次）', lv: 2, z: 10 },
    { id: 'lightO', t: '標籤 light_02 變成 light_O2', lv: 3, z: 2 }
  ];
  var L = 36, HW = 1.0, FL = -1, CE = 1.7, EYE = 0.3, DOOR = L - 2.2, PUSH = 1.0;
  var cur = null;   // 現在開著的（測試用）

  /**
   * o = { stat(k, n)：統計加 n（trips ok wrong blind timeout hes dsum），best(lit)：這次最多亮到幾個字母，
   *       done()：六個字母都亮、推開門走出去（白光蓋滿之後呼叫），leave()：中途離開 }
   */
  function seam(o) {
    o = o || {};
    var X = shell(), st = X.stage, q = X.q;
    st.innerHTML = '<div class="rf-hud"><div class="rf-name"></div><div class="rf-depth"></div></div><div class="rf-ans"></div><div class="rf-stats"></div><div class="rf-timer"></div><div class="rf-vig"></div><div class="rf-term"></div>' +
      '<div class="rf-bar"><span class="rf-hint">按住畫面往前走</span><button type="button" class="rf-turn">⟲ 回頭</button></div><div class="rf-flash"></div><div class="rf-verdict"></div>' +
      '<div class="rf-notice"><div class="rf-card"><h3>// 牆上殘留的告示</h3><ol class="rf-rules"></ol><div class="tip">按住畫面往前走 · 往下滑回頭</div>' + (PHONE ? '<div class="note">附註：用電腦或平板看，畫面會更好</div>' : '') + '</div></div>' +
      '<button type="button" class="rf-x" aria-label="離開">✕</button>';
    var C = canvas(st), cv = C.cv, g = C.g, D = C.d;
    st.insertBefore(cv, st.firstChild);
    D.size(); X.on(window, 'resize', D.size);
    var DBG = /[?&]dbg\b/.test(location.search), alive = true, LAP = 120;
    var S = {};
    function stat(k, n) { if (o.stat) try { o.stat(k, n == null ? 1 : n); } catch (e) {} }
    function reset() {
      S = { lit: 0, depth: 0, used: {}, lap: null, p: 0, yaw: 0, dir: 1, turning: 0, hold: false, shk: 0, urg: false, t0: performance.now(), bob: 0, done: false, busy: false, trips: 0, hes: 0, wrong: 0, tGame: 0, prevNone: false, exit: 0 };
      newLap(true);
    }
    function pick() {
      if (S.depth === 0) return null;   // 第一層一定正常（先記住長相）
      if (!S.prevNone && Math.random() < 0.18) { S.prevNone = true; return null; }   // 沒異常的圈少一點，也不會連續兩圈
      S.prevNone = false;
      var max = S.lit < 2 ? 1 : S.lit < 4 ? 2 : 3;
      var pool = A.filter(function (a) { return a.lv <= max && !S.used[a.id]; });
      if (!pool.length) { S.used = {}; pool = A.filter(function (a) { return a.lv <= max; }); }
      var a = pool[Math.floor(Math.random() * pool.length)]; S.used[a.id] = 1; return a;
    }
    function newLap(first) {
      S.lap = { a: S.lit >= NAME.length ? null : pick(), turns: 0, lie: null, said: false, t0: 0, warned: false, maxP: 0, push: 0 };
      st.classList.remove('urgent');
      var a = S.lap.a;
      if (S.lit >= 2 && S.lit < NAME.length) S.lap.lie = Math.random() < 0.4;
      S.p = 0; S.yaw = 0; S.dir = 1; S.turning = 0; S.busy = false;
      var rules = RULES.slice(); if (a && a.id === 'rule') rules[2] = '有任何不一樣，繼續走。';
      q('rules').innerHTML = rules.map(function (r) { return '<li>' + r + '</li>'; }).join('');
      q('notice').classList.remove('hide');
      hud(); q('ans').textContent = DBG ? ('[dbg] ' + (a ? a.t : '正常')) : '';
      if (first) log('s', '[SYS] seam_00 · boundary layer', '邊界夾層');
      if (S.lit >= NAME.length) { q('rules').innerHTML += '<li style="color:#fff">' + '門開著。' + '</li>'; }
    }
    function go() { q('notice').classList.add('hide'); if (S.lap && !S.lap.t0) { S.lap.t0 = performance.now(); if (!S.tGame) S.tGame = S.lap.t0; } }
    function hud() {
      var nm = S.lap && S.lap.a && S.lap.a.id === 'nameSwap' ? 'DANEIL' : NAME;
      q('name').innerHTML = nm.split('').map(function (c, i) { return '<b class="' + (i < S.lit ? 'on' : '') + '">' + c + '</b>'; }).join('');
      q('stats').innerHTML = 'TRIPS ' + S.trips + ' · ERR ' + S.wrong + '<br>HESITATE ' + S.hes;
      q('depth').innerHTML = 'depth ' + ('0' + S.depth).slice(-2) + '<br>seam ' + Math.max(8, 64 - S.depth * 9) + '%';
    }
    function log(cls, en, zh) {
      var t = q('term'); if (!t) return; var d = el('div', cls); d.textContent = en + (zh ? '  # ' + zh : '');
      t.appendChild(d); while (t.children.length > 4) t.removeChild(t.firstChild);
      setTimeout(function () { d.style.opacity = '0'; }, 6000);
      setTimeout(function () { if (d.parentNode) d.remove(); }, 7200);
    }
    // 投影
    var cs, sn, W, H;
    function cam() { var y = S.yaw + (RED ? 0 : Math.sin(performance.now() / 900) * 0.006 * Math.max(0, S.depth - 2) + S.shk); cs = Math.cos(y); sn = Math.sin(y); }
    function tf(x, y, z) { var dx = x, dz = z - S.p; return [dx * cs - dz * sn, y - EYE - S.bob, dx * sn + dz * cs]; }
    var NEAR = 0.08;
    function pj(c) { var f = W * 0.55; return [W / 2 + c[0] / c[2] * f, H * 0.45 - c[1] / c[2] * f]; }
    function fog(z) { return Math.max(0, Math.min(1, 1.2 - z / (34 - S.depth * 2.2))); }
    function seg(a, b, col, w, al) {
      if (!RED && S.depth >= 2 && Math.random() < 0.012 * S.depth) return;   // 越深，格線越常閃掉
      var A1 = tf(a[0], a[1], a[2]), B1 = tf(b[0], b[1], b[2]);
      if (A1[2] < NEAR && B1[2] < NEAR) return;
      if (A1[2] < NEAR) { var k = (NEAR - A1[2]) / (B1[2] - A1[2]); A1 = [A1[0] + (B1[0] - A1[0]) * k, A1[1] + (B1[1] - A1[1]) * k, NEAR]; }
      if (B1[2] < NEAR) { var k2 = (NEAR - B1[2]) / (A1[2] - B1[2]); B1 = [B1[0] + (A1[0] - B1[0]) * k2, B1[1] + (A1[1] - B1[1]) * k2, NEAR]; }
      var f = fog((A1[2] + B1[2]) / 2) * (al == null ? 1 : al); if (f <= 0.01) return;
      var p = pj(A1), r = pj(B1);
      g.globalAlpha = f; g.strokeStyle = col; g.lineWidth = w || 1;
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(r[0], r[1]); g.stroke(); g.globalAlpha = 1;
    }
    function quad(pts, fill, al) {
      var c = pts.map(function (p) { return tf(p[0], p[1], p[2]); });
      if (c.some(function (x) { return x[2] < NEAR; })) return;
      var z = c.reduce(function (s, x) { return s + x[2]; }, 0) / c.length, f = fog(z) * (al == null ? 1 : al);
      if (f <= 0.01) return;
      g.globalAlpha = f; g.fillStyle = fill; g.beginPath();
      c.forEach(function (x, i) { var p = pj(x); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
      g.closePath(); g.fill(); g.globalAlpha = 1;
    }
    function label(x, y, z, txt, col, sz) {
      var c = tf(x, y, z); if (c[2] < 0.4) return;
      var f = fog(c[2]); if (f <= 0.02) return;
      var p = pj(c), s = Math.max(6, Math.min(30, (sz || 0.16) / c[2] * W * 0.55));
      g.globalAlpha = f; g.fillStyle = col; g.font = s + 'px ui-monospace,Menlo,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, p[0], p[1]); g.globalAlpha = 1;
    }
    var GRID = '#2fd8c0', DIM = '#167a70', SOS = '1010100011101110111000101010000000';
    function draw(now) {
      W = D.W; H = D.H;
      var a = S.lap.a ? S.lap.a.id : '', t = (now - S.t0) / 1000, open = S.lit >= NAME.length;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      var d = S.depth + (S.urg ? 2 : 0), jit = (!RED && d >= 1 && Math.random() < 0.025 * d) ? (Math.random() - 0.5) * (3 + d * 2) : 0;
      S.shk = (!RED && S.urg) ? (Math.random() - 0.5) * 0.01 : 0;
      g.save(); g.translate(jit, 0); cam();
      var z, i, j, k;
      for (z = 0; z <= L; z += 2) {
        if (a === 'hole' && z === 20) continue;
        var c = z % 4 ? DIM : GRID;
        seg([-HW, FL, z], [HW, FL, z], c); seg([-HW, CE, z], [HW, CE, z], c);
        seg([-HW, FL, z], [-HW, CE, z], c); seg([HW, FL, z], [HW, CE, z], c);
      }
      var xs = [-HW, -0.6, 0, 0.6, HW], ys = [FL, -0.2, 0.6, CE];
      for (var z2 = -1; z2 < L; z2 += 2) {
        var z3 = Math.min(L, z2 + 2);
        for (i = 0; i < xs.length; i++) { var x = xs[i]; if (a === 'hole' && z2 >= 18 && z2 < 22 && Math.abs(x) < 0.7) continue; seg([x, FL, z2], [x, FL, z3], GRID); seg([x, CE, z2], [x, CE, z3], DIM); }
        for (i = 0; i < ys.length; i++) { seg([-HW, ys[i], z2], [-HW, ys[i], z3], DIM); seg([HW, ys[i], z2], [HW, ys[i], z3], DIM); }
      }
      var side = a === 'checker' ? 1 : -1, cx0 = side * HW * 0.995;
      for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) {
        var za = 13 + i * 0.9, ya = -0.7 + j * 0.4;
        quad([[cx0, ya, za], [cx0, ya + 0.4, za], [cx0, ya + 0.4, za + 0.9], [cx0, ya, za + 0.9]], (i + j) % 2 ? '#c0f' : '#101', 0.55);
      }
      var zs = []; for (k = 0; k < 9; k++) zs.push(3 + k * 4);
      if (a === 'pillar') zs.splice(5, 0, 23);
      zs.forEach(function (pz, n) {
        [-1, 1].forEach(function (sd) {
          var px = sd * (HW - 0.12), w2 = 0.11;
          [[px - w2, pz - w2], [px + w2, pz - w2], [px + w2, pz + w2], [px - w2, pz + w2]].forEach(function (r) { seg([r[0], FL, r[1]], [r[0], CE, r[1]], GRID, 1.2); });
          seg([px - w2, FL, pz - w2], [px + w2, FL, pz - w2], GRID); seg([px - w2, CE, pz - w2], [px + w2, CE, pz - w2], GRID);
        });
        var num = n + 1; if (a === 'skip' && num >= 6) num += 1;
        if (a === 'dup' && n === 4) num = 4;
        label(-HW + 0.3, 1.2, pz - 0.15, 'P' + ('0' + num).slice(-2), '#8fe', 0.17);
        var lc = open ? '#fff6dc' : '#dfffff', on = 1;
        if (a === 'light' && n === 4) lc = '#ff3a3a';
        if (a === 'sos' && n === 5) on = SOS[Math.floor(t / 0.22) % SOS.length] === '1' ? 1 : 0.12;
        if (!RED && d >= 4 && n === (Math.floor(t * 3) % 9) && Math.random() < 0.3) on = 0.2;
        quad([[-0.14, CE - 0.01, pz - 0.22], [0.14, CE - 0.01, pz - 0.22], [0.14, CE - 0.01, pz + 0.22], [-0.14, CE - 0.01, pz + 0.22]], lc, 0.9 * on);
        quad([[-0.7, FL + 0.01, pz - 1.0], [0.7, FL + 0.01, pz - 1.0], [0.7, FL + 0.01, pz + 1.0], [-0.7, FL + 0.01, pz + 1.0]], lc, 0.06 * on);
      });
      label(HW - 0.4, 0.3, 11, a === 'typo' ? 'wa11_03' : 'wall_03', '#6b9', 0.17);
      label(0, 1.45, 7, a === 'lightO' ? 'light_O2' : 'light_02', '#6b9', 0.13);
      label(-0.3, 0.2, 25, '<null>', '#6b9', 0.17);
      label(0.5, -0.6, 17, 'mesh.unloaded', '#b6d', 0.14);
      // 門：六個字母都亮了，門牌變成版權宣告，門縫透出光
      var dz = L, dc = open ? '#fff' : GRID;
      [[[-0.5, FL, dz], [-0.5, 1.1, dz]], [[0.5, FL, dz], [0.5, 1.1, dz]], [[-0.5, 1.1, dz], [0.5, 1.1, dz]]].forEach(function (s) { seg(s[0], s[1], dc, 2); });
      quad([[-0.5, FL, dz + 0.02], [0.5, FL, dz + 0.02], [0.5, 1.1, dz + 0.02], [-0.5, 1.1, dz + 0.02]], open ? '#fff' : '#012', open ? 0.5 + 0.3 * Math.sin(t * 3) : 0.8);
      if (S.lap.push > 0) { var pu = Math.min(1, S.lap.push / PUSH); quad([[-0.5 * pu, FL, dz + 0.01], [0.5 * pu, FL, dz + 0.01], [0.5 * pu, 1.1, dz + 0.01], [-0.5 * pu, 1.1, dz + 0.01]], open ? '#fff3c4' : '#dff', 0.25 + 0.6 * pu); }
      // 門上的三顆星連成一線：少年走到邊界看到的「三星連線之門」（Daniel 12/08）
      var STC = open ? '#ffd76a' : '#9ff', stw = 0.55 + 0.45 * Math.sin(t * 2.2);
      [[0, 0.3], [0, 0.56], [0, 0.82]].forEach(function (q, i) {   // 鉛直一線
        var r = 0.11, al = open ? 0.95 : 0.45 + 0.35 * (RED ? 1 : Math.max(0, Math.sin(t * 1.6 + i * 1.1)));
        seg([q[0] - r, q[1], dz - 0.01], [q[0] + r, q[1], dz - 0.01], STC, 2, al); seg([q[0], q[1] - r, dz - 0.01], [q[0], q[1] + r, dz - 0.01], STC, 2, al);
        seg([q[0] - r * 0.45, q[1] - r * 0.45, dz - 0.01], [q[0] + r * 0.45, q[1] + r * 0.45, dz - 0.01], STC, 1, al * 0.7); seg([q[0] - r * 0.45, q[1] + r * 0.45, dz - 0.01], [q[0] + r * 0.45, q[1] - r * 0.45, dz - 0.01], STC, 1, al * 0.7);
      });
      seg([0, 0.14, dz - 0.012], [0, 0.98, dz - 0.012], STC, 1, open ? 0.6 : 0.18 * stw);
      // 六個字母都亮、快到門口：一個人形的光走在前面，先穿過門（那是少年 2006305；Daniel 12/08）
      if (open && !RED) {
        var nw = performance.now(), gk = cl((S.p - (L - 16)) / 4, 0, 1), gz = S.p + 3.2 + 0.9 * Math.sin(t * 0.43) + 0.4 * Math.sin(t * 1.1);   // 他會遊蕩：前後、左右飄，不是黏在你前面
        if (S.gThru) gz = dz - 0.3 + (nw - S.gThru) / 1000 * 0.75;
        else if (gk > 0.02 && gz >= dz - 0.3) { S.gThru = nw; gz = dz - 0.3; log('w', '[SYS] peer 2006305 · crossed boundary', '他先過去了'); }
        var gOut = cl((gz - dz) / 1.0, 0, 1);
        if (S.gThru) { var fl = cl(1 - Math.abs(gz - dz) / 0.35, 0, 1); if (fl > 0) quad([[-0.5, FL, dz - 0.005], [0.5, FL, dz - 0.005], [0.5, 1.1, dz - 0.005], [-0.5, 1.1, dz - 0.005]], '#fff6d8', 0.55 * fl); }
        if (gk > 0.02 && gOut < 1) {
          if (!S.guide) { S.guide = 1; log('w', '[SYS] unindexed light · peer=2006305?', '是他。走在前面'); }
          var ga = gk * (1 - gOut) * (0.8 + 0.2 * Math.sin(t * 3.1)), gxw = (0.38 * Math.sin(t * 0.37) + 0.16 * Math.sin(t * 0.93 + 1)) * (S.gThru ? cl((dz - gz) / 0.8, 0, 1) : cl((dz - 0.3 - gz) / 2.5, 0, 1)), cF = tf(gxw, -1, gz), cT = tf(gxw, 0.55, gz);
          if (cF[2] > NEAR && cT[2] > NEAR) { var pF = pj(cF), pT = pj(cT); ginger(g, pF[0], pF[1], pF[1] - pT[1], ga * 0.8 * fog(cF[2]), true, S.gThru ? (nw - S.gThru) / 1000 * 1.4 + t : t); }
        }
      }
      var plate = open ? '© 2026 Daniel GUO' : a === 'door' ? 'OBJ-2006305' : 'OBJ-0000000';
      label(0, 1.35, dz - 0.05, plate, open ? '#ffd76a' : '#bff', 0.12);
      var ez = -1;
      quad([[-HW, FL, ez], [HW, FL, ez], [HW, CE, ez], [-HW, CE, ez]], '#011', 0.9);
      label(0, 1.2, ez + 0.02, 'ENTRY · seam_00', '#6c9', 0.12);
      var nm = a === 'nameSwap' ? 'DANEIL' : NAME;
      label(0, 0.55, ez + 0.02, nm.split('').map(function (c2, i2) { return i2 < S.lit ? c2 : '·'; }).join(' '), '#bff', 0.22);
      label(0, 0.0, ez + 0.02, nm.split('').join(' '), '#164', 0.22);
      if (a === 'figure') {
        var fa = Math.max(0, Math.min(1, (21 - S.p) / 3)), fz = 28, fc = '#cff', bx = 0.1;
        if (fa > 0) [[[bx, -1, fz], [bx + 0.08, -0.2, fz]], [[bx + 0.2, -1, fz], [bx + 0.12, -0.2, fz]], [[bx + 0.1, -0.2, fz], [bx + 0.1, 0.45, fz]],
          [[bx + 0.1, 0.35, fz], [bx - 0.12, -0.15, fz]], [[bx + 0.1, 0.35, fz], [bx + 0.32, -0.15, fz]],
          [[bx + 0.02, 0.45, fz], [bx + 0.18, 0.45, fz]], [[bx + 0.18, 0.45, fz], [bx + 0.18, 0.66, fz]], [[bx + 0.18, 0.66, fz], [bx + 0.02, 0.66, fz]], [[bx + 0.02, 0.66, fz], [bx + 0.02, 0.45, fz]]
        ].forEach(function (s) { seg(s[0], s[1], fc, 2, fa * (0.7 + 0.3 * Math.sin(t * 7))); });
      }
      g.restore();
      if (d >= 1 && !RED) {   // 越深越壞：掃描線、色偏、雜訊、偶爾整片黑
        g.globalAlpha = Math.min(0.2, 0.03 + 0.025 * d); g.fillStyle = '#0ff';
        for (var y = (t * 40) % 4; y < H; y += 4) g.fillRect(0, y, W, 1);
        g.globalAlpha = 1;
        if (d >= 3 && (HQ || Math.random() < 0.5)) {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12 + 0.03 * d;
          var off = (d - 2) * 1.6 * (0.6 + Math.random() * 0.8);
          g.drawImage(cv, 0, 0, cv.width, cv.height, off, 0, W, H);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        }
        var nb = Math.random() < 0.03 * d ? 1 + Math.floor(Math.random() * d / 2) : 0;
        for (var bi = 0; bi < nb; bi++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,0,120,.28)' : 'rgba(0,255,230,.22)'; g.fillRect(0, Math.random() * H, W, 2 + Math.random() * (6 + d * 3)); }
        if (d >= 4 && !open && Math.random() < 0.006 * d) { g.fillStyle = 'rgba(0,0,0,.85)'; g.fillRect(0, 0, W, H); }
        if (d >= 5) { g.globalAlpha = 0.05 * (d - 4); for (var ni = 0; ni < (HQ ? 260 : 120); ni++) { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#0ff'; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); } g.globalAlpha = 1; }
      }
      if (S.exit) {   // 走出縫隙：穿過門，白光蓋滿
        var ek = cl((now - S.exit) / (RED ? 400 : 1800), 0, 1);
        g.globalAlpha = ek * ek; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      }
    }
    var last = performance.now(), step = 0, lastBeat = -1, hidAt = 0;
    function loop(now) {
      if (!alive) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (S.exit) { S.p += dt * 2.2; if (now - S.exit > (RED ? 450 : 1900)) { alive = false; if (o.done) o.done(); return; } }
      else if (!S.done) {
        clock(now);
        if (S.turning) {
          var k = Math.min(1, (now - S.turning) / (RED ? 150 : 650)), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          S.yaw = S.yaw0 + (S.yaw1 - S.yaw0) * e;
          if (k >= 1) { S.turning = 0; S.yaw = S.yaw1; }
        } else if (S.hold && !S.busy) {
          S.p += S.dir * 3.0 * dt;
          step += dt; S.bob = RED ? 0 : Math.abs(Math.sin(step * 5.5)) * 0.035;
          if (Math.floor(step * 5.5 / Math.PI) !== S.lastStep) { S.lastStep = Math.floor(step * 5.5 / Math.PI); tick(); }
          midLap();
          if (S.dir > 0 && S.p >= DOOR) {
            S.p = DOOR; S.lap.push += dt; q('hint').textContent = S.lit >= NAME.length ? '繼續按住，推開門走出去' : '繼續按住，推開門';
            if (S.lap.push >= PUSH) judge(false);
          } else if (S.dir < 0 && S.p <= 0) { S.p = 0; judge(true); }
        } else { S.bob *= 0.9; if (S.lap.push > 0 && !S.busy) S.lap.push = Math.max(0, S.lap.push - dt * 2); }
        if (S.dir > 0) S.lap.maxP = Math.max(S.lap.maxP, S.p);
        S.p = Math.max(S.dir < 0 ? -0.2 : 0, Math.min(DOOR, S.p));
      }
      draw(now); D.perf(now);
      requestAnimationFrame(loop);
    }
    function clock(now) {
      var lp = S.lap, tm = q('timer');
      if (S.lit >= NAME.length) { tm.textContent = ''; S.urg = false; return; }   // 門已經開了：不倒數
      if (!lp.t0 || S.busy) { if (!lp.t0) tm.textContent = '02:00'; S.urg = false; return; }
      var left = LAP - (now - lp.t0) / 1000;
      if (left <= 0) { tm.textContent = '00:00'; S.urg = false; st.classList.remove('urgent'); judge(null); return; }
      var sec = Math.ceil(left); tm.textContent = '0' + Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2);
      S.urg = left <= 10;
      st.classList.toggle('urgent', S.urg);
      if (S.urg && !lp.warned) { lp.warned = true; log('e', '[ALERT] seam closing · 10s', '縫隙要合上了'); }
      if (S.urg && sec !== lastBeat) { lastBeat = sec; beat(sec <= 3); }
    }
    function midLap() {
      var lp = S.lap; if (lp.said || S.p < L * 0.45) return; lp.said = true;
      if (S.lit >= NAME.length) { log('w', '[SYS] boundary.key = DANIEL · door unlocked', '門沒有鎖'); return; }
      var has = !!lp.a;
      if (lp.lie === true && has) log('s', '[SYS] all clear · proceed', '一切正常，繼續走');
      else if (lp.lie === true && !has) log('w', '[ALERT] anomaly detected near P06', '發現異常');
      else log('c', '[SYS] seam stable ' + Math.max(8, 64 - S.depth * 9) + '%', '夾層穩定度');
    }
    function turn() {
      if (S.done || S.busy || S.turning || S.exit || !q('notice').classList.contains('hide')) return;
      S.lap.turns++; S.lap.push = 0;
      if (S.lap.turns >= 2) { S.hes++; stat('hes'); hud(); log('w', '[SYS] hesitation logged · ' + S.hes, '猶豫已記錄'); }
      S.dir = -S.dir; S.yaw0 = S.yaw; S.yaw1 = S.yaw + Math.PI; S.turning = performance.now();
      q('hint').textContent = S.dir > 0 ? '按住畫面往前走' : '按住畫面走回入口';
    }
    function judge(back) {
      S.busy = true; S.hold = false;
      if (S.lit >= NAME.length) {   // 門開著：往前走就出去；回頭只是回到入口再走一次
        if (back === false) return exit();
        S.busy = false; setTimeout(function () { if (alive) newLap(false); }, 300); return;
      }
      var has = !!S.lap.a, out = back === null, early = back === true && has && S.lap.maxP < S.lap.a.z, ok = !out && !early && back === has, fl = q('flash');
      S.trips++; stat('trips'); stat(ok ? 'ok' : 'wrong'); if (early) stat('blind'); if (out) stat('timeout');
      if (S.lap.t0) stat('dsum', Math.round((performance.now() - S.lap.t0) / 1000));
      if (!ok) S.wrong++; hud();
      fl.style.background = ok ? '#bff' : '#f22'; fl.style.opacity = ok ? '0.5' : '0.7';
      setTimeout(function () { fl.style.opacity = '0'; }, ok ? 280 : 600);
      var vd = q('verdict');
      if (ok) { vd.className = 'rf-verdict good on'; vd.innerHTML = '<div class="big">' + NAME[S.lit] + '</div>' + (has ? '你發現了：' + esc(S.lap.a.t) : '這一圈沒有異常'); chime(S.lit); }
      else {
        vd.className = 'rf-verdict bad on'; vd.innerHTML = '<div class="big">ROLLBACK</div>' + (out ? '時間到，縫隙合上了<br>' : early ? '你還沒走到異常那裡就回頭了<br>' : '') + (has ? (early ? '異常是：' : '你錯過了：') + esc(S.lap.a.t) : '這一圈其實沒有異常') + '<br>名字全部熄滅，從頭來';
        q('name').classList.add('bad'); if (!RED) { st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake'); }
        buzz();
      }
      setTimeout(function () { if (!alive) return; vd.classList.remove('on'); q('name').classList.remove('bad'); }, RED ? 1400 : 2200);
      if (ok) {
        S.lit++; S.depth++; if (o.best) o.best(S.lit);
        log('s', '[SYS] seam accepted · ' + NAME.slice(0, S.lit), '名字亮了一個字');
        if (S.lit >= NAME.length) log('w', '[WARN] boundary key complete', '鑰匙完整了，門開著');
      } else {
        log('e', early ? '[ERROR] blind rollback · anomaly not observed' : out ? '[ERROR] seam collapsed · timeout' : '[ERROR] seam rejected · rollback 0', early ? '沒看到就回頭不算' : out ? '時間到，被吐回起點' : '夾層把你吐回起點');
        S.lit = 0; S.depth = 0;
      }
      hud();
      setTimeout(function () { if (!alive) return; newLap(false); q('hint').textContent = '按住畫面往前走'; }, RED ? 1400 : 2200);
    }
    function exit() {
      S.done = true; S.exit = performance.now(); S.lap.push = PUSH;
      unpush();
      log('w', '[ALERT] boundary breach · object YOU left seam_' + ('0' + S.depth).slice(-2), '你走出去了');
      q('bar').style.opacity = '0'; q('stats').style.opacity = '0'; q('timer').style.opacity = '0';
      swell();
    }
    // 聲音：腳步、心跳、答對的音、出口的光
    function tick() {
      if (!AC) return;
      var n = AC.sampleRate * 0.05 | 0, b = AC.createBuffer(1, n, AC.sampleRate), ch = b.getChannelData(0);
      for (var i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6) * 0.35;
      var s = AC.createBufferSource(), f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 200;
      s.buffer = b; s.connect(f); f.connect(AC.destination); s.start();
    }
    function beat(hard) {
      if (!AC) return;
      [0, 0.18].forEach(function (dl, i) {
        var o2 = AC.createOscillator(), gn = AC.createGain(), t0 = AC.currentTime + dl;
        o2.frequency.setValueAtTime(hard ? 70 : 55, t0); o2.frequency.exponentialRampToValueAtTime(30, t0 + 0.15);
        gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(i ? 0.35 : 0.6, t0 + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        o2.connect(gn); gn.connect(AC.destination); o2.start(t0); o2.stop(t0 + 0.25);
      });
    }
    function tone(f, dur, type, peak, delay) {
      if (!AC) return; var t0 = AC.currentTime + (delay || 0), o2 = AC.createOscillator(), gn = AC.createGain();
      o2.type = type || 'sine'; o2.frequency.value = f; o2.connect(gn); gn.connect(AC.destination);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(peak || 0.06, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o2.start(t0); o2.stop(t0 + dur + 0.05);
    }
    function chime(i) { var b = [523.3, 587.3, 659.3, 784, 880, 1046.5][i] || 880; tone(b, 0.9, 'triangle', 0.06); tone(b * 1.5, 1.1, 'sine', 0.03, 0.08); }
    function buzz() { tone(110, 0.5, 'sawtooth', 0.05); tone(82, 0.7, 'square', 0.03, 0.05); try { if (navigator.vibrate) navigator.vibrate([60, 40, 90]); } catch (e) {} }
    function swell() { [392, 523.3, 659.3, 784].forEach(function (f, i) { tone(f, 2.4, 'sine', 0.045, i * 0.12); }); }
    // 操作
    var ty = null, swiped = false;
    function down(e) {
      if (e.target.closest && e.target.closest('button, .rf-leave')) return;
      if (S.done) return;
      audio(); go();
      ty = e.clientY; swiped = false; S.hold = true;
    }
    function move(e) { if (ty == null || swiped) return; var dy = e.clientY - ty; if (dy > 10) S.hold = false; if (dy > 40) { swiped = true; turn(); } }
    function up() { ty = null; S.hold = false; }
    X.on(st, 'pointerdown', down);
    X.on(window, 'pointermove', move);
    X.on(window, 'pointerup', up); X.on(window, 'pointercancel', up);
    q('turn').addEventListener('click', function (e) { e.stopPropagation(); audio(); go(); turn(); });
    X.on(window, 'keydown', function (e) {
      if (S.done || st.querySelector('.rf-leave')) return;
      if (e.key === 'ArrowUp' || e.key === ' ') { audio(); go(); S.hold = true; e.preventDefault(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); go(); turn(); }
      if (e.key === 'Escape') askLeave();
    });
    X.on(window, 'keyup', function (e) { if (e.key === 'ArrowUp' || e.key === ' ') S.hold = false; });
    // 切到別的 App：倒數暫停（不然回來就超時了）
    X.on(document, 'visibilitychange', function () {
      if (document.hidden) { hidAt = performance.now(); S.hold = false; }
      else if (hidAt) { var gap = performance.now() - hidAt; hidAt = 0; if (S.lap && S.lap.t0) S.lap.t0 += gap; last = performance.now(); }
    });
    function askLeave() {
      if (S.exit || st.querySelector('.rf-leave')) return;
      S.hold = false; var pausedAt = performance.now();
      var w = el('div', 'rf-leave', '<div class="rf-card"><div>要離開夾層嗎？</div><div style="font-size:11.5px;color:#6a8">牆上的名字會全部熄滅，下次從頭走。</div><div class="row"><button type="button" class="rf-btn stay">留下來</button><button type="button" class="rf-btn pri go">離開</button></div></div>');
      st.appendChild(w);
      w.querySelector('.stay').onclick = function (e) { e.stopPropagation(); w.remove(); if (S.lap && S.lap.t0) S.lap.t0 += performance.now() - pausedAt; };
      w.querySelector('.go').onclick = function (e) { e.stopPropagation(); close(); if (o.leave) o.leave(); };
    }
    q('x').onclick = function (e) { e.stopPropagation(); askLeave(); };
    // 手機返回鍵：先問要不要離開（Daniel 12/08）
    var HS = { rfSeam: 1 }, popped = false;
    try { history.pushState(HS, ''); } catch (e) {}
    X.on(window, 'popstate', function () {
      if (!alive) return;
      popped = true;
      if (S.exit) return;
      try { history.pushState(HS, ''); popped = false; } catch (e) {}
      askLeave();
    });
    function unpush() { if (popped) return; popped = true; try { if (history.state && history.state.rfSeam) history.back(); } catch (e) {} }
    function close() { alive = false; X.kill(); if (cur === api) cur = null; unpush(); }
    var api = {
      close: close,
      _S: function () { return S; },
      _lap: function (n) { LAP = n; },
      _force: function (id) { S.lap.a = id ? A.filter(function (a) { return a.id === id; })[0] || null : null; hud(); q('ans').textContent = DBG ? ('[dbg] ' + (S.lap.a ? S.lap.a.t : '正常')) : ''; },
      _lit: function (n) { S.lit = S.depth = n; if (o.best) o.best(n); newLap(false); }
    };
    cur = api;
    reset();
    requestAnimationFrame(loop);
    return api;
  }

  /* ================================================================ 浮上地面 ================================================================ */
  /**
   * o = { report: Promise（puzzle.seam 回傳的 RUN REPORT）, side, replay（看過了：可以略過）,
   *       prep()：一開始在後面把 App 切到首頁、捲到最上面, ground()：首頁的 DOM（快浮到頂時鏡像疊上去）, gold()：浮出後頁尾版權變金色, close() }
   */
  function surface(o) {
    o = o || {};
    var X = shell(), stage = X.stage, q = X.q, root = X.root;
    stage.innerHTML = '<div class="rf-sky"></div><div class="rf-paper"><div class="rf-sheet"><div class="rf-feed"></div></div></div><div class="rf-credits"><div class="rf-roll"></div></div>' +
      '<div class="rf-cap"><div class="t1"></div><div class="t2"></div><div class="t3"></div></div><div class="rf-shud rf-hl"></div><div class="rf-shud rf-hr"></div>' +
      '<i class="rf-br a"></i><i class="rf-br b"></i><i class="rf-br c"></i><i class="rf-br d"></i><div class="rf-rec"></div><div class="rf-sterm"></div><div class="rf-sflash"></div>' +
      '<button type="button" class="rf-mute">♪ 聲音 開</button>' + (o.replay ? '<button type="button" class="rf-skip">略過 ›</button>' : '');
    var rpBox = el('div', 'rf-report', '<div class="rf-rp"></div>'), tipEl = el('div', 'rf-tip');
    root.appendChild(rpBox); root.appendChild(tipEl);
    var C = canvas(stage), cv = C.cv, g = C.g, DM = C.d, sky = q('sky');
    stage.insertBefore(cv, stage.firstChild);
    DM.size(); X.on(window, 'resize', DM.size);
    var W = DM.W, H = DM.H, FOC = 1, alive = true;
    var RP = null, side = o.side === 'worker' ? 'worker' : 'student';
    var who = { name: '', role: side === 'worker' ? '工作人員' : '學員', en: side };
    var DBS = [
      { p: [0, -7, 0], name: '全域資料庫', tabs: ['帳號', '營隊', '授權', '邀請碼', '通知', '操作紀錄', '備份', '設定'] },
      { p: [9, -9, 3], name: '營隊資料庫 · 本屆', tabs: ['_meta', '_ops', '_pages', '_blocks', '_history', '_snapshots', '_locks', '_events', '_data'] },
      { p: [-8, -9, 5], name: '營隊資料庫 · 2026 冬令營', tabs: ['_meta', '_ops', '_pages', '_data'] },
      { p: [-3, -10, -9], name: '雲端硬碟 · 備份', tabs: ['營隊互動系統備份', '營隊互動系統檔案'] },
      { p: [7, -10, -8], name: '報名系統（串接）', tabs: ['Bridge.gs', '每小時同步名單', '5 分鐘入場券'] }
    ];
    var rpWait = Promise.resolve(o.report).then(function (r) {
      if (!r) return null;
      RP = r; who = { name: r.name || '', role: r.role || who.role, en: r.roleEn || who.en };
      if (r.camp) DBS[1].name = '營隊資料庫 · ' + r.camp + '（本屆）';
      if (r.prev && r.prev[0]) DBS[2].name = '營隊資料庫 · ' + r.prev[0];
      buildRun();
      return r;
    }, function () { return null; });

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function crs(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function nrm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
    function lv(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
    function cr(p0, p1, p2, p3, u) {   // Catmull-Rom：鏡頭經過每個點都不停頓（原型是一段一段停）
      var u2 = u * u, u3 = u2 * u;
      return [0, 1, 2].map(function (i) { return 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * u + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3); });
    }
    var SURF = 70, PW = 8, PS = PW / 390;
    var KEY = [
      [0, [0, -20, 3], [0, 60, 0]], [5, [0, -19, 6], [0, 40, 0]], [10, [2, -9, 19], [0, -5, 0]], [16, [17, -4, 6], [0, -4, 0]],
      [22, [12, 9, -13], [0, 10, 0]], [28, [-13, 17, -9], [0, 18, 0]], [34, [-12, 30, 10], [0, 33, 0]], [40, [8, 42, 14], [0, 42, 0]],
      [45, [2, 46, 4], [0, 70, 0]], [55, [0, 57, 0.5], [0, 90, 0]], [58, [0, 62.75, 0.02], [0, 90, 0]]
    ];
    var cam = { p: [0, 0, 0], f: [0, 1, 0], r: [1, 0, 0], u: [0, 0, 1] };
    function camAt(t) {
      var i = 0; while (i < KEY.length - 2 && t > KEY[i + 1][0]) i++;
      var a = KEY[i], b = KEY[i + 1], u = cl((t - a[0]) / (b[0] - a[0]), 0, 1);
      if (i === 0 || i === KEY.length - 2) u = i === 0 ? u * u * (2 - u) : ss(u) * 0.5 + u * 0.5;   // 開頭慢慢起步、最後慢慢靠近水面
      var k0 = KEY[Math.max(0, i - 1)], k3 = KEY[Math.min(KEY.length - 1, i + 2)];
      var p = cr(k0[1], a[1], b[1], k3[1], u), tg = cr(k0[2], a[2], b[2], k3[2], u);
      var f = nrm(sub(tg, p)), up = lv([0, 1, 0], [0, 0, -1], ss(cl((Math.abs(f[1]) - 0.75) / 0.23, 0, 1)));
      var r = nrm(crs(f, up)), uu = crs(r, f);
      cam = { p: p, f: f, r: r, u: uu };
    }
    var NEAR = 0.2;
    function tf(x) { var d = sub(x, cam.p); return [dot(d, cam.r), dot(d, cam.u), dot(d, cam.f)]; }
    function pj(c) { return [W / 2 + c[0] / c[2] * FOC, H / 2 - c[1] / c[2] * FOC]; }
    function fog(z) { return cl(1.25 - z / 70, 0, 1); }
    var BATCH = {}, BKEYS = [];
    function seg(a, b, col, w, al) {
      var A1 = tf(a), B1 = tf(b);
      if (A1[2] < NEAR && B1[2] < NEAR) return;
      if (A1[2] < NEAR) { var k = (NEAR - A1[2]) / (B1[2] - A1[2]); A1 = lv(A1, B1, k); A1[2] = NEAR; }
      if (B1[2] < NEAR) { var k2 = (NEAR - B1[2]) / (A1[2] - B1[2]); B1 = lv(B1, A1, k2); B1[2] = NEAR; }
      var f = fog((A1[2] + B1[2]) / 2) * (al == null ? 1 : al); if (f < 0.02) return;
      var p = pj(A1), r = pj(B1), key = col + '|' + (w || 1) + '|' + Math.min(10, Math.round(f * 10));
      var bt = BATCH[key]; if (!bt) { bt = BATCH[key] = []; BKEYS.push(key); }
      bt.push(p[0], p[1], r[0], r[1]);
    }
    function flush() {
      for (var i = 0; i < BKEYS.length; i++) {
        var k = BKEYS[i], a = BATCH[k], sp = k.split('|');
        g.globalAlpha = (+sp[2]) / 10; g.strokeStyle = sp[0]; g.lineWidth = +sp[1];
        g.beginPath(); for (var j = 0; j < a.length; j += 4) { g.moveTo(a[j], a[j + 1]); g.lineTo(a[j + 2], a[j + 3]); } g.stroke();
      }
      BATCH = {}; BKEYS = []; g.globalAlpha = 1;
    }
    var BB = [], SCAN = null, SPR = {}, SB = 24;
    function sprite(s) {   // 文字先畫成小圖（只畫一次），之後每格只貼圖：手機上 fillText 很貴
      var key = s.txt + '|' + s.col + '|' + (s.sub || '') + '|' + (s.box ? 1 : 0) + (s.gold ? 1 : 0) + (s.al || '');
      var sp = SPR[key]; if (sp) return sp;
      var c = document.createElement('canvas'), x = c.getContext('2d'), F = SB + 'px ui-monospace,Menlo,"PingFang TC",monospace', FS = (SB * 0.78) + 'px system-ui,"PingFang TC",sans-serif';
      x.font = F; var tw = x.measureText(s.txt).width; x.font = FS; var sw = s.sub ? x.measureText(s.sub).width : 0;
      var pad = s.box ? 6 : 2, wd = Math.ceil(Math.max(tw, sw) + pad * 2 + (s.box ? 6 : 0)), ht = Math.ceil(SB * (s.box ? 1.7 : 1.3) + (s.sub ? SB * 1.1 : 0));
      c.width = wd * 2; c.height = ht * 2; x.scale(2, 2);
      var cx = s.al === 'l' ? pad : wd / 2, cy = SB * (s.box ? 0.85 : 0.65);
      if (s.box) { x.fillStyle = 'rgba(0,25,30,.55)'; x.fillRect(0.5, 0.5, wd - 1, ht - 1); x.strokeStyle = s.gold ? 'rgba(255,200,80,.7)' : 'rgba(80,255,230,.6)'; x.lineWidth = 1.5; x.strokeRect(0.5, 0.5, wd - 1, ht - 1); }
      x.font = F; x.fillStyle = s.col; x.textAlign = s.al === 'l' ? 'left' : 'center'; x.textBaseline = 'middle'; x.fillText(s.txt, cx, cy);
      if (s.sub) { x.font = FS; x.fillStyle = s.gold ? '#d9b765' : '#9cc'; x.fillText(s.sub, cx, cy + SB * 1.05); }
      sp = SPR[key] = { c: c, w: wd, h: ht, ax: cx, ay: cy }; return sp;
    }
    function bb(pos, s) { var c = tf(pos); if (c[2] < 0.6) return; s.c = c; BB.push(s); }
    // 上方的首頁（線條勾勒）
    function P(x, y) { return [(x - 195) * PS, SURF, (y - 390) * PS]; }
    function rect(x0, y0, x1, y1, col, w, al) { var a = P(x0, y0), b = P(x1, y0), c = P(x1, y1), d = P(x0, y1); seg(a, b, col, w, al); seg(b, c, col, w, al); seg(c, d, col, w, al); seg(d, a, col, w, al); }
    function txt(x, y, len, hh, col, al) { rect(x, y, x + len, y + (hh || 8), col, 1, al); }
    /** 依真的首頁版面量出線稿（學員端、工作人員端各自的樣子；Daniel 12/08）：390 寬的座標，最多 780 高 */
    var HR = null;
    function measureHome() {
      var src = o.ground && o.ground(); if (!src) return;
      var vw = window.innerWidth || 390, k = 390 / vw, out = [];
      function box(r, kind) { if (r.width < 4 || r.height < 3) return; var y0 = r.top * k, y1 = r.bottom * k; if (y0 > 780 || y1 < 0) return; out.push([r.left * k, Math.max(0, y0), r.right * k, Math.min(780, y1), kind]); }
      function add(el, kind) { if (el) box(el.getBoundingClientRect(), kind); }
      function leaves(el, max) {
        var n = 0;
        [].forEach.call(el.querySelectorAll('h1,h2,h3,h4,p,li,b,strong,span,a,button,img,svg,input,.btn,.badge'), function (x) {
          if (n >= max) return;
          if (x.tagName === 'IMG' || x.tagName === 'svg' || x.tagName === 'INPUT' || x.tagName === 'BUTTON' || /\bbtn\b/.test(x.className)) { add(x, 'b'); n++; return; }
          if (x.children.length || !x.textContent.trim()) return;
          try { var rg = document.createRange(); rg.selectNodeContents(x); box(rg.getBoundingClientRect(), 't'); n++; } catch (e) {}
        });
      }
      try {
        var hd = src.querySelector('.app-head'); add(hd, 'c'); if (hd) leaves(hd, 6);
        [].forEach.call(src.querySelectorAll('.app-body > *:not(.page-content), .page-content > *'), function (c) { add(c, 'c'); leaves(c, 14); });
        var nav = src.querySelector('.app-tabs, .wk-menu'); add(nav, 'c'); if (nav) [].forEach.call(nav.querySelectorAll('button'), function (b) { add(b, 'b'); });
        add(src.querySelector('.app-copy'), 'g');
      } catch (e) {}
      if (out.length > 4) HR = out.slice(0, 220);
    }
    function homeWire(al, t) {
      var Cc = '#7ff', Dd = '#3cb';
      if (HR) {
        rect(0, 0, 390, 780, Cc, 1.4, al);
        HR.forEach(function (r) { if (r[4] === 'c') rect(r[0], r[1], r[2], r[3], Cc, 1.3, al); else if (r[4] === 'g') rect(r[0], r[1], r[2], r[3], '#ffd76a', 1.2, al); else rect(r[0], r[1], r[2], r[3], Dd, 1, al); });
        return;
      }
      rect(0, 0, 390, 780, Cc, 1.4, al);
      rect(16, 22, 50, 56, Cc, 1.2, al); txt(60, 22, 165, 9, Dd, al); txt(60, 40, 38, 16, Cc, al);
      rect(287, 28, 307, 48, Dd, 1, al); rect(327, 25, 373, 52, Dd, 1, al);
      rect(14, 76, 376, 272, Cc, 1.4, al); txt(34, 96, 135, 9, Dd, al); txt(34, 118, 105, 24, Cc, al); txt(34, 162, 155, 9, Dd, al);
      rect(34, 206, 250, 214, Dd, 1, al); rect(34, 206, 34 + 55 + 30 * Math.sin(t), 214, Cc, 1.6, al); txt(260, 205, 95, 9, Dd, al); txt(296, 236, 60, 9, Dd, al);
      rect(16, 286, 374, 399, Cc, 1.4, al); txt(31, 302, 48, 8, Dd, al); txt(52, 322, 160, 16, Cc, al); rect(31, 358, 102, 380, Dd, 1, al); rect(112, 355, 358, 361, Dd, 1, al); txt(112, 368, 120, 8, Dd, al);
      rect(16, 414, 374, 676, Cc, 1.4, al); txt(31, 430, 155, 14, Cc, al);
      [478, 521, 590, 633].forEach(function (y, i) { if (i === 1) rect(32, 504, 358, 548, Cc, 1.2, al); txt(41, y, 40, 10, Dd, al); txt(101, y, 50 + (i * 23) % 40, 10, Dd, al); });
      rect(32, 553, 178, 571, '#f77', 1, al); seg(P(178, 562), P(352, 562), '#f77', 1, al);
      txt(145, 717, 100, 8, '#ffd76a', al);
      seg(P(0, 712), P(390, 712), Cc, 1, al);
      [42, 118, 195, 271, 347].forEach(function (x) { rect(x - 9, 728, x + 9, 746, Dd, 1, al); txt(x - 16, 756, 32, 8, Dd, al); });
    }
    var imgs = {};
    ['admin', 'editor', 'sched', 'people', 'score', 'log'].forEach(function (n) { var im = new Image(); im.src = IMG + n + '.jpg'; imgs[n] = im; });
    var GS = ['Config.gs', 'Util.gs', 'Auth.gs', 'Ops.gs', 'Camps.gs', 'Members.gs', 'Pages.gs', 'Locks.gs', 'Events.gs', 'Notify.gs', 'Registry.gs', 'Backup.gs', 'Bridge.gs', 'Front.gs', 'Sync.gs', 'Puzzle.gs', 'WebApp.gs', 'Setup.gs'];
    var PKG = [
      { n: 'Pkg_people', z: '人員與分隊', leaves: ['工作分配', '小隊'] },
      { n: 'Pkg_schedule', z: '營期流程與活動', leaves: ['活動列表', '快速展延', '遊戲入口'] },
      { n: 'Pkg_studentflow', z: '學員行程', leaves: ['今日行程'] },
      { n: 'Pkg_emergency', z: '緊急應變', leaves: ['夜間模式', '緊急聯絡'] },
      { n: 'Pkg_courses', z: '課程簡介', leaves: ['課程'] },
      { n: 'Pkg_scoreboard', z: '團隊計分', leaves: ['分數榜', '投影'] },
      { n: 'Sync.gs', z: '遊戲同步', leaves: ['fogmap', 'quiz', 'buzzer', 'vote', 'labescape', 'factions', 'horserace'] },
      { n: 'Puzzle.gs', z: '隱藏解謎', leaves: ['星辰', '中世紀', '工業', '科技', '虛無'] }
    ];
    var BR = [], LEAF = [];
    PKG.forEach(function (pk, i) {
      var a = i / PKG.length * Math.PI * 2 + 0.4, y0 = 22 + (i % 3) * 3, R = 11 + (i % 2) * 3, y1 = 36 + (i % 4) * 2.2;
      var b0 = [Math.cos(a) * 0.9, y0, Math.sin(a) * 0.9], mid = [Math.cos(a) * R * 0.5, (y0 + y1) / 2 + 1, Math.sin(a) * R * 0.5], b1 = [Math.cos(a) * R, y1, Math.sin(a) * R];
      BR.push({ pts: [b0, mid, b1], pk: pk });
      pk.leaves.forEach(function (lf, j) {
        var aa = a + (j - (pk.leaves.length - 1) / 2) * 0.22, rr = R + 2 + (j % 2) * 1.5, yy = y1 + 2.5 + (j % 3) * 1.4;
        var tip = [Math.cos(aa) * rr, yy, Math.sin(aa) * rr];
        BR.push({ pts: [b1, tip], thin: true });
        LEAF.push({ p: tip, n: lf, ph: i * 1.7 + j, gold: pk.n === 'Puzzle.gs' });
      });
    });
    var SHOTS = [
      ['admin', 'admin.html · 總覽', [6.5, 9, 3.5]], ['editor', 'editor.js · 頁面編輯器', [-6.5, 12, 3]], ['sched', 'Pkg_schedule · 營期流程', [-3, 15, -7]],
      ['people', 'Pkg_people · 人員與分隊', [5.5, 18, -5.5]], ['score', 'Pkg_scoreboard · 團隊計分', [-7, 22, -1]], ['log', '操作紀錄 · _ops', [4, 25, 6]]
    ];
    var FACTS = [
      [3, 'op() 唯一寫入入口 · operation_id 去重'], [7, 'CacheService 60 秒快取 · 寫入換世代'], [11, 'WebApp.gs api_() 白名單'],
      [15, '權限在後端 · 版本檢查'], [19, 'frontBoot → frontLive 50–70 秒'], [27, 'sw.js 離線快取'], [29, '內容安全政策 CSP']
    ];
    // 往上飄的微粒：像從水底往上浮（潤飾，12/08）
    var MOTE = []; for (var mi = 0; mi < (HQ ? 70 : 36); mi++) MOTE.push([Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1, 0.4 + Math.random() * 0.6]);
    // 金線：隱藏解謎的線路，纏在樹上、藏在系統底下
    var FOOT = [0, SURF, (717 - 390) * PS];
    function goldAt(s) {
      var y = lerp(-6.5, SURF, s), a = s * 30, r;
      if (y < 30) r = 2.4 + 0.25 * Math.sin(y * 0.8);
      else if (y < 50) r = lerp(2.4, 7.5, ss((y - 30) / 20));
      else r = lerp(7.5, 0, ss((y - 50) / 20));
      var p = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (y > 50) { var k = ss((y - 50) / 20); p[0] = lerp(p[0], FOOT[0], k); p[2] = lerp(p[2], FOOT[2], k); }
      return p;
    }
    var GNODE = [
      [0.03, '_data · puzzle/players', '你的進度都在這裡'], [0.2, '首頁 · 「營」敲 7 下', '星辰'], [0.3, side === 'worker' ? '小隊資料 · 滑到底的石門' : '個人資訊 · 滑到底的石門', '中世紀'],
      [0.4, '登入 · 姓名欄的暗號', '工業'], [0.5, '活動列表 · 晶片 G D C', '科技'], [0.62, 'Puzzle.gs · fnScript', '訊號 · 虛無之地'],
      [0.8, '邊界夾層 · DANIEL', '屏障'], [0.995, '© 2026 Daniel GUO', '鑰匙藏在名字裡']
    ];
    var GMINOR = [
      [0.07, '入口 · 首頁「營」'], [0.1, '敲 7 下'], [0.125, '歡迎信圈 4 個錯字'], [0.15, '夜空點雙魚座'], [0.175, '兩隻魚的提示'],
      [0.235, '入口 · 個人資訊／小隊資料最底'], [0.255, '四顆浮石'], [0.27, '四把鑰匙'], [0.285, '機關輪'], [0.3, '後四把鑰匙'], [0.315, '沙往上飄的沙漏'],
      [0.335, '入口 · 登出 30 秒內，姓名欄'], [0.35, '打字機歡迎紙'], [0.362, '三枚環'], [0.374, '照順序組回轉盤'], [0.386, '地圖與三則傳說'], [0.398, '三組密碼'], [0.41, '三片摩斯水晶'],
      [0.435, '入口 · 活動列表最下面的晶片'], [0.45, '照 G D C 敲'], [0.465, '系統洩漏的歡迎畫面'], [0.48, '點三下攻破屏障'], [0.495, 'OUTLIER-2006305 的三組座標'],
      [0.52, '星辰 bug × 5'], [0.535, '中世紀 bug × 6'], [0.55, '動力 bug × 5'], [0.575, '三道縫'],
      [0.6, '錄製請求'], [0.64, 'R-0312 通緝'], [0.66, 'NULL_SKY'], [0.68, '掃描真名'], [0.7, '入口 · 任何入口 → /void'], [0.72, '回放錄音'],
      [0.76, '入口 · 頁尾版權 → 假當機'], [0.84, '看到異常就回頭'], [0.9, '浮上地面']
    ];
    var goldOn = false, GOLD = 0.22;
    function gold(t, al) {
      var N2 = HQ ? 260 : 150, prev = goldAt(0), i;
      if (HQ) { flush(); g.shadowColor = '#ffb300'; g.shadowBlur = 8; }
      for (i = 1; i <= N2; i++) { var p = goldAt(i / N2), aa = al * (0.75 + 0.25 * Math.sin(i * 0.5 - t * 4)); if (!HQ) seg(prev, p, '#ffb300', 6, aa * 0.22); seg(prev, p, '#ffcf4a', 2, aa); prev = p; }
      if (HQ) { flush(); g.shadowBlur = 0; }
      for (i = 0; i < (goldOn ? 6 : 0); i++) bb(goldAt((t * 0.025 + i / 6) % 1), { dot: 1, col: '#ffe08a', r: 0.18, glow: 1 });
      GMINOR.forEach(function (n) { var p = goldAt(n[0]), ent = n[1].indexOf('入口') === 0; bb(p, { dot: 1, col: '#e0b450', r: ent ? 0.16 : 0.09 }); bb([p[0] * 1.12, p[1] + 0.25, p[2] * 1.12], { txt: n[1], col: ent ? '#e8c060' : '#b8944a', sz: ent ? 0.3 : 0.24, al: 'l', a: goldOn ? 0.9 : 0.5 }); });
      GNODE.forEach(function (n) { var p = goldAt(n[0]); bb(p, { dot: 1, col: '#ffd76a', r: 0.32, glow: 1 }); bb([p[0], p[1] + 0.8, p[2]], { txt: n[1], sub: n[2], col: '#ffd76a', sz: 0.42, box: 1, gold: 1, a: goldOn ? 1 : 0.45 }); });
    }
    function draw(t) {
      W = DM.W; H = DM.H;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      var bgk = cl((cam.p[1] + 20) / 90, 0, 1);
      var grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(0,40,50,' + (0.15 + 0.45 * bgk) + ')'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      FOC = Math.min(W, H) * 0.9;
      BB.length = 0;
      var i, k, y;
      for (i = -40; i <= 40; i += 5) { seg([i, -12, -40], [i, -12, 40], '#0a4a48', 1, 0.7); seg([-40, -12, i], [40, -12, i], '#0a4a48', 1, 0.7); }
      for (i = -30; i <= 30; i += 6) { seg([i, SURF + 0.05, -30], [i, SURF + 0.05, 30], '#5fe', 1, 0.22); seg([-30, SURF + 0.05, i], [30, SURF + 0.05, i], '#5fe', 1, 0.22); }
      homeWire(0.55 + 0.45 * cl((cam.p[1] - 30) / 30, 0, 1), t);
      DBS.forEach(function (d, n) {
        var p = d.p, s = n ? 1.6 : 2.2;
        var c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(function (v) { return [p[0] + v[0] * s, p[1] + v[1] * s * 0.6, p[2] + v[2] * s]; });
        [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (e) { seg(c[e[0]], c[e[1]], '#3fe', 1.3); });
        for (k = 1; k < 4; k++) { var yy = p[1] - s * 0.6 + k * s * 0.3; seg([p[0] - s, yy, p[2] + s], [p[0] + s, yy, p[2] + s], '#1a8a80', 1); }
        for (k = 1; k < 4; k++) { var xx = p[0] - s + k * s / 2; seg([xx, p[1] - s * 0.6, p[2] + s], [xx, p[1] + s * 0.6, p[2] + s], '#1a8a80', 1); }
        var prev = [p[0], p[1] + s * 0.6, p[2]];
        for (k = 1; k <= 8; k++) { var q1 = k / 8, nx = [lerp(p[0], 0, q1 * q1), lerp(p[1] + s * 0.6, 0.5, Math.sqrt(q1)), lerp(p[2], 0, q1 * q1)]; seg(prev, nx, '#2dc', 1.6 - q1 * 0.6); prev = nx; }
        for (k = 0; k < 3; k++) { var q2 = ((t * 0.35 + k / 3 + n * 0.13) % 1); bb([lerp(p[0], 0, q2 * q2), lerp(p[1] + s * 0.6, 0.5, Math.sqrt(q2)), lerp(p[2], 0, q2 * q2)], { dot: 1, col: '#bff', r: 0.12 }); }
        bb([p[0], p[1] + s + 0.6, p[2]], { txt: d.name, col: '#e8ffff', sz: 0.55, box: 1 });
        d.tabs.forEach(function (tb, m) { bb([p[0] + s + 0.3, p[1] + s * 0.5 - m * 0.42, p[2] + s], { txt: tb, col: tb === '_data' ? '#ffd76a' : '#7dd', sz: 0.32, al: 'l' }); });
      });
      var N = 14;
      for (i = 0; i < N; i++) {
        var an = i / N * Math.PI * 2;
        for (y = 0; y < 30; y += 2) { var r0 = lerp(1.8, 0.8, y / 30), r1 = lerp(1.8, 0.8, (y + 2) / 30), tw = y * 0.03; seg([Math.cos(an + tw) * r0, y, Math.sin(an + tw) * r0], [Math.cos(an + tw + 0.06) * r1, y + 2, Math.sin(an + tw + 0.06) * r1], '#2fd8c0', 1.1, 0.8); }
      }
      for (y = 0; y <= 30; y += 3) { var rr = lerp(1.8, 0.8, y / 30); for (i = 0; i < 16; i++) { var a0 = i / 16 * Math.PI * 2, a1 = (i + 1) / 16 * Math.PI * 2; seg([Math.cos(a0) * rr, y, Math.sin(a0) * rr], [Math.cos(a1) * rr, y, Math.sin(a1) * rr], '#167a70', 1, 0.8); } }
      GS.forEach(function (n, m) {
        var yy = 1.5 + m * 1.5, a = m * 2.1 + t * 0.05, rr2 = lerp(1.8, 0.8, yy / 30) + 0.4;
        var at = [Math.cos(a) * rr2, yy, Math.sin(a) * rr2], lb = [Math.cos(a) * (rr2 + 1.6), yy + 0.3, Math.sin(a) * (rr2 + 1.6)];
        seg(at, lb, '#3fe', 1, 0.7); bb(lb, { txt: n, col: n === 'Puzzle.gs' ? '#ffd76a' : '#bff', sz: 0.42, al: 'l' });
      });
      for (k = 0; k < 10; k++) { var q3 = (t * 0.06 + k / 10) % 1, yy3 = q3 * 32, a3 = q3 * 18 + k; bb([Math.cos(a3) * 2.1, yy3, Math.sin(a3) * 2.1], { dot: 1, col: k % 3 ? '#7ff' : '#ffd76a', r: 0.16, tag: k % 4 === 0 ? (k % 8 ? 'op(puzzle.seam)' : 'frontLive') : '' }); }
      BR.forEach(function (b) { for (k = 0; k < b.pts.length - 1; k++) seg(b.pts[k], b.pts[k + 1], b.thin ? '#1fb0a0' : '#3fe', b.thin ? 1 : 2.2); if (b.pk) bb(b.pts[2], { txt: b.pk.n, sub: b.pk.z, col: b.pk.n === 'Puzzle.gs' ? '#ffd76a' : '#e8ffff', sz: 0.6, box: 1 }); });
      // 開場那團發光的節（沙盒）：只是巨木上 Puzzle.gs 那一枝的一小塊（Daniel 12/08）
      BR.forEach(function (b) {
        if (!b.pk || b.pk.n !== 'Puzzle.gs') return;
        var hp = b.pts[2], pz = 0.5 + 0.5 * Math.sin(t * 5), ha = t > 29 ? 1 : 0.55, np = [hp[0], hp[1] - 1.2, hp[2]];
        seg(hp, np, '#ffb070', 1.6, ha * 0.8);
        bb(np, { dot: 1, col: pz > 0.6 ? '#ff7a6c' : '#ffc070', r: 0.32 + 0.12 * pz, glow: 1 });
        if (t > 29) bb([np[0], np[1] - 0.8, np[2]], { txt: 'sandbox.node', sub: '開場那團光', col: '#ffb08a', sz: 0.4 });
      });
      LEAF.forEach(function (lf) {
        var pul = 0.6 + 0.4 * Math.sin(t * 2 + lf.ph);
        bb(lf.p, { dot: 1, col: lf.gold ? '#ffd76a' : '#9ff', r: 0.3 * pul, glow: 1 });
        bb([lf.p[0], lf.p[1] + 0.7, lf.p[2]], { txt: lf.n, col: lf.gold ? '#e8c060' : '#9ee', sz: 0.36 });
        seg(lf.p, [cl(lf.p[0] * 0.25, -PW / 2, PW / 2), SURF, cl(lf.p[2] * 0.5, -PW, PW)], '#5fe', 1, 0.1 + 0.1 * pul);
      });
      gold(t, GOLD);
      SHOTS.forEach(function (s) { bb(s[2], { img: imgs[s[0]], cap: s[1], w: 5.6 }); });
      FACTS.forEach(function (f, m) { var a = m * 2.6 + 1; bb([Math.cos(a) * 4.2, f[0], Math.sin(a) * 4.2], { txt: '▸ ' + f[1], col: '#8ef', sz: 0.36, al: 'l' }); });
      if (!RED) MOTE.forEach(function (m) {   // 鏡頭附近往上飄的光點
        var yy = cam.p[1] - 6 + ((m[1] * 14 + t * 0.9 * m[3]) % 14);
        bb([cam.p[0] + m[0] * 7, yy, cam.p[2] + m[2] * 7], { dot: 1, col: '#9ff', r: 0.035 * m[3], mote: 1 });
      });
      flush();
      BB.sort(function (a, b) { return b.c[2] - a.c[2]; });
      BB.forEach(function (s) {
        var c = s.c, p = pj(c), f = fog(c[2]), sc = FOC / c[2];
        g.globalAlpha = f * (s.mote ? 0.45 : 1);
        if (s.dot) {
          var r = Math.max(0.8, s.r * sc);
          g.fillStyle = s.col;
          if (HQ && !s.mote) { g.shadowColor = s.col; g.shadowBlur = s.glow ? 10 : 6; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.shadowBlur = 0; return; }
          if (s.glow) { g.globalAlpha = f * 0.25; g.beginPath(); g.arc(p[0], p[1], r * 2.4, 0, 7); g.fill(); g.globalAlpha = f; }
          g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
          if (s.tag && sc > 14) { g.font = '9px ui-monospace,Menlo,monospace'; g.textAlign = 'left'; g.fillText(s.tag, p[0] + r + 3, p[1] + 3); }
        } else if (s.img) {
          if (!s.img.complete || !s.img.naturalWidth || c[2] < 3) return;
          if (c[2] < 7) { f *= (c[2] - 3) / 4; g.globalAlpha = f; }
          var w = Math.min(s.w * sc, W * 0.78), h = w * s.img.naturalHeight / s.img.naturalWidth;
          if (w < 6) return;
          g.globalAlpha = f * 0.92; g.drawImage(s.img, p[0] - w / 2, p[1] - h / 2, w, h);
          g.globalAlpha = f; g.strokeStyle = '#5fe'; g.lineWidth = 1; g.strokeRect(p[0] - w / 2, p[1] - h / 2, w, h);
          var cn = Math.min(14, w * 0.08); g.lineWidth = 2;
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (qq) { var x = p[0] + qq[0] * w / 2, yq = p[1] + qq[1] * h / 2; g.beginPath(); g.moveTo(x - qq[0] * cn, yq); g.lineTo(x, yq); g.lineTo(x, yq - qq[1] * cn); g.stroke(); });
          var fs = Math.max(8, Math.min(14, w * 0.045)), cs2 = sprite({ txt: s.cap, col: '#bff', al: 'l' }), k3 = fs / SB;
          g.drawImage(cs2.c, p[0] - w / 2 - cs2.ax * k3, p[1] - h / 2 - fs * 0.6 - cs2.ay * k3, cs2.w * k3, cs2.h * k3);
          g.globalAlpha = f * 0.12; g.fillStyle = '#0ff'; g.fillRect(p[0] - w / 2, p[1] - h / 2 + (t * 60) % h, w, 2);
        } else if (s.txt) {
          var fz = s.sz * sc; if (fz < 5) return; fz = Math.min(fz, 22);
          f *= cl((30 - c[2]) / 8, 0, 1) * Math.min(1, (c[2] - 0.6) / 1.5) * (s.a == null ? 1 : s.a); if (f < 0.03) return; g.globalAlpha = f;
          var sp = sprite(s), kk = fz / SB;
          g.drawImage(sp.c, p[0] - sp.ax * kk, p[1] - sp.ay * kk, sp.w * kk, sp.h * kk);
        }
      });
      g.globalAlpha = 1;
      if (!RED) {
        if (!SCAN) { var scv = document.createElement('canvas'); scv.width = 4; scv.height = 3; var sg = scv.getContext('2d'); sg.fillStyle = 'rgba(0,255,255,.06)'; sg.fillRect(0, 0, 4, 1); SCAN = g.createPattern(scv, 'repeat'); }
        g.save(); g.translate(0, (t * 30) % 3); g.fillStyle = SCAN; g.fillRect(0, -3, W, H + 3); g.restore();
      }
    }
    // 聲音（WebAudio 合成，不用音檔）
    var MASTER = null, AMB = null, muted = false;
    function snd() {
      if (MASTER || !audio()) return;
      MASTER = AC.createGain(); MASTER.gain.value = muted ? 0 : 0.9; MASTER.connect(AC.destination);
      var lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 3;
      var gn = AC.createGain(); gn.gain.value = 0; lp.connect(gn); gn.connect(MASTER);
      var oscs = [55, 55.4, 82.5, 110.3].map(function (f, i) { var o2 = AC.createOscillator(); o2.type = i < 2 ? 'sawtooth' : 'sine'; o2.frequency.value = f; var og = AC.createGain(); og.gain.value = i < 2 ? 0.25 : 0.35; o2.connect(og); og.connect(lp); o2.start(); return o2; });
      AMB = { lp: lp, gn: gn, oscs: oscs };
    }
    function env(o2, gain, t0, a, d, peak) { gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(peak, t0 + a); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); o2.start(t0); o2.stop(t0 + a + d + 0.05); }
    function tone(f, dur, type, peak, delay) { if (!MASTER) return; var t0 = AC.currentTime + (delay || 0), o2 = AC.createOscillator(), gn = AC.createGain(); o2.type = type || 'sine'; o2.frequency.value = f; o2.connect(gn); gn.connect(MASTER); env(o2, gn, t0, 0.008, dur, peak || 0.08); }
    function noise(dur, f0, f1, peak, delay, qv) {
      if (!MASTER) return; var t0 = AC.currentTime + (delay || 0), n = AC.sampleRate * dur | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      var s = AC.createBufferSource(), bp = AC.createBiquadFilter(), gn = AC.createGain(); s.buffer = b; bp.type = 'bandpass'; bp.Q.value = qv || 1.2;
      bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      s.connect(bp); bp.connect(gn); gn.connect(MASTER);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(peak, t0 + dur * 0.4); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.start(t0); s.stop(t0 + dur + 0.05);
    }
    var SFX = {
      blip: function (c) { tone(c === 'w' ? 660 : c === 'e' ? 330 : 990, 0.06, 'square', 0.025); tone(c === 'w' ? 880 : 1320, 0.05, 'square', 0.018, 0.07); },
      whoosh: function () { noise(1.4, 300, 2400, 0.12, 0, 0.8); tone(110, 1.2, 'sine', 0.05); },
      key: function () { noise(0.03, 3000, 2500, 0.05, 0, 4); },
      tick: function () { for (var i = 0; i < 5; i++) noise(0.018, 1800, 1600, 0.022, i * 0.055, 6); },
      breach: function () { noise(2.6, 200, 5000, 0.3, 0, 0.5); [523.3, 659.3, 784, 1046.5].forEach(function (f, i) { tone(f, 2.2, 'sine', 0.05, 0.4 + i * 0.05); }); },
      chime: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 1.4, 'triangle', 0.05, i * 0.14); }); }
    };
    function sfx(n, a) { if (MASTER && !muted && SFX[n]) try { SFX[n](a); } catch (e) {} }
    q('mute').addEventListener('click', function (e) { e.stopPropagation(); muted = !muted; this.textContent = muted ? '♪ 聲音 關' : '♪ 聲音 開'; if (MASTER) MASTER.gain.value = muted ? 0 : 0.9; });
    // 字幕、終端、HUD
    function log(c, en, zh) {
      var tm = q('sterm'), d = el('div', c); d.textContent = en + (zh ? '  # ' + zh : '');
      tm.appendChild(d); while (tm.children.length > 3) tm.removeChild(tm.firstChild);
      setTimeout(function () { d.style.opacity = '0'; }, 5000); setTimeout(function () { if (d.parentNode) d.remove(); }, 6400);
      sfx('blip', c);
    }
    var capT = null;
    function cap(a, b, c) { var cp = q('cap'); cp.querySelector('.t1').textContent = a; cp.querySelector('.t2').textContent = b; cp.querySelector('.t3').textContent = c || ''; cp.classList.add('on'); clearTimeout(capT); capT = setTimeout(function () { cp.classList.remove('on'); }, 4200); sfx('whoosh'); }
    var LAYER = 'OUTSIDE', recT = null;
    function hud(t) {
      q('hl').innerHTML = '<b>' + LAYER + '</b><br>ALT ' + (cam.p[1] >= 0 ? '+' : '') + cam.p[1].toFixed(1) + '<br>PITCH ' + (Math.asin(cl(cam.f[1], -1, 1)) * 57.3).toFixed(0) + '°';
      q('hr').innerHTML = 'T+' + t.toFixed(1) + 's<br>loop 306 · reset ' + (40 + (t * 3.7 % 50)).toFixed(0) + '%<br>' + esc(who.en.split(' ·')[0]) + ' · id (none)';
    }
    function fmt(iso) { var d = new Date(iso); if (isNaN(d)) return ''; var p = function (n) { return ('0' + n).slice(-2); }; return p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
    function rec() {
      var r = RP || {}, T = r.t || {}, sm = r.seam || {}, V = function (v) { return '<span class="v">' + esc(v) + '</span>'; }, Y = function (v) { return '<span class="y">' + esc(v) + '</span>'; }, K = function (v) { return '<span class="k">' + v + '</span>'; };
      var Lx = [
        '<div class="hd">YOUR RECORD · _data</div>',
        K('pkg   ') + ' ' + V('people') + '   ' + K('coll') + ' ' + V('puzzle'),
        K('id    ') + ' ' + V(r.id || '…') + '   ' + K('ver') + ' ' + V(r.ver || '…'),
        K('role  ') + ' ' + V(who.en),
        K('data  ') + ' {',
        '  ' + K('"stage"') + ': ' + Y(r.stage != null ? r.stage : '…') + ',  ' + K('"tbr"') + ': ' + Y(T.tbr ? 'true' : 'false') + ',  ' + K('"bugs"') + ': ' + Y(r.bugs != null ? r.bugs : '…') + ',',
        '  ' + K('"t1"') + ': ' + V('"' + (fmt(T.t1) || '…') + '"') + ', … ' + K('"t9"') + ': ' + V('"' + (fmt(T.t9) || '…') + '"') + ',',
        '  ' + K('"seam"') + ': ' + V('"' + NAME.slice(0, Math.min(6, sm.best || 0)) + '"') + ',  ' + K('"trips"') + ': ' + Y(sm.trips || 0) + ',  ' + K('"hesitate"') + ': ' + Y(sm.hes || 0),
        '}',
        K('system.id') + '   <span class="r">(none)</span>',
        K('status   ') + '   <span class="r">CONTROLLED · guest</span>',
        K('origin   ') + '   <span class="r">external  ⚠ 疑似外來入侵 · first contact ' + esc(fmt(T.t1) || '…') + '</span>',
        '<span class="c">// 不在名單裡的人。重置不掉，也刪不掉。</span>',
        '<span class="c">// 所以系統只能在你旁邊，留一行注記。</span>'
      ], box = q('rec'), i = 0;
      box.innerHTML = ''; box.classList.add('on');
      (function next() { if (!alive) return; if (i < Lx.length) { box.innerHTML += (i > 1 ? '\n' : '') + Lx[i++]; for (var k = 0; k < 4; k++) setTimeout(function () { sfx('key'); }, k * 50); recT = setTimeout(next, RED ? 60 : 260); } })();
      setTimeout(function () { box.classList.remove('on'); }, 7600 / SP);
    }
    // 一直在跑的紀錄紙：每天的想法，做了沒做都寫
    var IDEAS = [
      ['11/22', 'ok', '答案只在後端，手機只送點了哪裡'], ['11/26', 'ok', '圈完錯字馬上天黑出星座'], ['11/27', 'ok', '鑰匙的英文藝術字藏著暗號'], ['11/28', 'ok', '系統終端可以恢復到任何一步'],
      ['12/01', 'ok', '「營」敲太多下也會被吐槽'], ['12/02', 'ok', '工業小鎮一天 10 分鐘'], ['12/03', 'ok', '石門也能通往城堡'],
      ['12/04', 'ok', '三個場景，全是視覺上的不合理'], ['12/04', 'no', '星座鏡像反了（不好判斷）'], ['12/04', 'ok', '崩解＝把場景剝皮，露出骨架'],
      ['12/04', 'no', '潘洛斯三角（拿掉）'], ['12/04', 'ok', '影子朝月亮 → 有一個東西沒有影子'], ['12/04', 'no', '莫比烏斯環傳送帶（太誇張）'],
      ['12/04', 'ok', '輸送帶往右，箱子往左滑'], ['12/04', 'ok', '火車上下顛倒開'], ['12/04', 'ok', '齒輪招牌咬合卻同方向轉'],
      ['12/05', 'ok', '代號 0007 改成 2006305'], ['12/05', 'ok', '晶片電路改成水晶色 G D C'], ['12/05', 'ok', '攻破越多，他講得越順'],
      ['12/07', 'ok', '艾莉妲：星辰殘留的 bug'], ['12/07', 'ok', '赫洛斯是少年的化身'], ['12/07', 'ok', '雙魚的情侶＝少年與少女'],
      ['12/07', 'ok', '海豚：最早發現秘密的人'], ['12/07', 'no', '記憶碎片排序（不要）'], ['12/07', 'no', '「繼續」按鈕（像在看影片）'],
      ['12/07', 'ok', '邊界不支援打字，只能錄音'], ['12/07', 'ok', '算力 → 系統負載'], ['12/07', 'no', '重置倒數（不要，一直裝忙）'],
      ['12/07', 'ok', '用玩家真名拆解各種編碼'], ['12/07', 'ok', 'R-0255 改成 R-0312'], ['12/07', 'id', '重置時留各時代角色的殘響'],
      ['12/07', 'ok', '任何入口都進虛無之地'], ['12/07', 'ok', '邊界夾層：看到異常就回頭'], ['12/08', 'no', '3D 走廊＋20 種異常（太重）'],
      ['12/08', 'no', '校驗通道（改成夾層）'], ['12/08', 'ok', '牆上的名字 DANIEL＝鑰匙'], ['12/08', 'ok', '沒看到就回頭不算'],
      ['12/08', 'id', '腳步聲、海豚影子異常'], ['12/08', 'id', 'GUO 三個字母＝三件事'], ['12/08', 'id', '多結局、全營統計'],
      ['12/08', 'id', '到營隊現場找創造者本人'], ['12/08', 'ok', '浮上來，看見支撐世界的樹'], ['12/08', 'ok', '金線：彩蛋藏在系統底下']
    ];
    var TAG = { ok: '[DONE]', no: '[DROP]', id: '[IDEA]' };
    var feedHTML = IDEAS.map(function (x) { return '<div><span class="d">' + x[0] + '</span> <span class="' + x[1] + '">' + TAG[x[1]] + ' ' + esc(x[2]) + '</span></div>'; }).join('');
    q('feed').innerHTML = feedHTML + feedHTML;
    // 過關時程（玩家自己的）
    function hm(sec) { var m = Math.round((sec || 0) / 60); return m >= 60 ? Math.floor(m / 60) + ' 小時 ' + (m % 60) + ' 分' : m + ' 分'; }
    function buildRun() {
      var r = RP || {}, T = r.t || {}, sm = r.seam || {}, rows = [];
      function add(k, w, s) { if (T[k]) rows.push([T[k], w, s]); }
      add('t1', '星辰', '敲開「營」，讀到歡迎信'); add('t2', '星辰', '圈出四個錯字：夜中兩魚'); add('t3', '星辰', '夜空點出雙魚座');
      add('t4', '中世紀', '沉到最底，推開石門'); add('t5', '中世紀', '四把鑰匙、機關輪');
      add('t6', '工業', '用暗號登入'); add('iasm', '工業', '三枚環組回轉盤'); add('lx', '工業', '三片摩斯水晶');
      add('t7', '科技', '照 G D C 敲完晶片'); add('tbr', '科技', '攻破屏障'); add('wx', '科技', '三個世界的 ' + (r.bugs || 16) + ' 個 bug');
      add('t8', '訊號', '聽完 2006305 和 R-0312，被丟進虛無之地');
      if (T.t9) { rows.push([T.t9, '邊界夾層', 'DANIEL · ' + (sm.trips || 0) + ' 趟 · 猶豫 ' + (sm.hes || 0) + ' 次']); rows.push([T.t9, '浮上地面', '看見支撐世界的樹']); }
      rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
      var play = r.play || {}, tot = 0; Object.keys(play).forEach(function (k) { tot += play[k] || 0; });
      var worlds = { '星辰': 4, '中世紀': 6, '工業': 7, '科技': 8 }, nw = 0; Object.keys(worlds).forEach(function (k) { if ((r.stage || 0) >= worlds[k]) nw++; });
      q('roll').innerHTML = '<div class="big">YOUR RUN</div><div class="h">' + esc(who.name) + ' · ' + esc(who.role) + '</div>' +
        rows.map(function (x) { return '<div class="w"><i>' + fmt(x[0]) + '</i><b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span></div>' + (x[0] === T.t1 && x[2] === '敲開「營」，讀到歡迎信' ? '<div class="w warn"><b>⚠ WARN · 疑似外來入侵</b><span>第一次進入世界 · origin=external · system.id (none)</span></div>' : ''); }).join('') +
        '<div class="h">TOTAL</div><div class="tot">' + (tot ? hm(tot) + '<br>' : '') + nw + ' 個世界 · ' + (r.bugs || 0) + ' 個 bug · ' + ((r.stage || 0) >= 9 ? '1 道屏障' : '走到 ' + esc(r.at || '')) + '<br>system.id (none)</div>';
    }
    buildRun();

    // 最後的總結圖表
    var CP = '#c4922a', CA = '#3fa8c0', W5 = [['星辰', 'star'], ['中世紀', 'rune'], ['工業', 'gear'], ['科技', 'tech'], ['夾層', 'seam']];
    var AXN = [['速度', '你走得多快'], ['觀察', '你看得多準'], ['果斷', '你做決定多乾脆'], ['完整', '你走到了哪裡'], ['堅持', '錯了之後，你有沒有繼續走']];
    function tipOn(node, fn) {
      node.addEventListener('pointerenter', function () { tipEl.textContent = fn(); tipEl.style.opacity = 1; });
      node.addEventListener('pointermove', function (e) { var r = root.getBoundingClientRect(); tipEl.style.left = Math.max(4, Math.min(r.width - tipEl.offsetWidth - 6, e.clientX - r.left + 10)) + 'px'; tipEl.style.top = (e.clientY - r.top - 30) + 'px'; });
      node.addEventListener('pointerleave', function () { tipEl.style.opacity = 0; });
    }
    function report() {
      rpBox.classList.add('on');
      var rp = rpBox.querySelector('.rf-rp');
      rp.innerHTML = '<div class="t">RUN REPORT</div><div class="wait">計算中…</div>';
      var to = new Promise(function (res) { setTimeout(function () { res(null); }, 12000); });
      Promise.race([rpWait, to]).then(function (r) { if (alive) paint(rp, r); });
    }
    function paint(rp, r) {
      var NS = 'http://www.w3.org/2000/svg';
      function sv(n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }
      var acts = '<div class="acts">' + '<button type="button" class="rf-btn again">' + (o.only ? '▶ 再看一次短片' : '↺ 再看一次') + '</button>' + (o.restart && r && r.stage >= 9 && !r.replaying ? '<button type="button" class="rf-btn restart">↻ 重新啟動</button>' : '') + (r && r.name != null ? '<button type="button" class="rf-btn share">⤓ 分享卡</button>' : '') + '<button type="button" class="rf-btn pri done">' + (o.only ? '關閉' : '回到首頁') + '</button></div>';
      if (!r) { rp.innerHTML = '<div class="t">RUN REPORT</div><div class="wait">連線不穩，報告晚點再看<br>（之後點頁尾的版權就能再打開）</div>' + acts; bindActs(rp); return; }
      var play = r.play || {}, tot = 0; Object.keys(play).forEach(function (k) { tot += play[k] || 0; });
      var hTime = tot ? (tot >= 3600 ? Math.floor(tot / 3600) + 'h ' + Math.round(tot % 3600 / 60) + 'm' : Math.round(tot / 60) + 'm') : '—';
      var rk = r.kind === 'root' ? '預覽' : '全營';   // 學員、工作人員合併算
      var mid = r.stage >= 9 && r.rank ? '<div><b>#' + r.rank + '</b><span>' + rk + '第 ' + r.rank + ' 位浮上來</span></div>' : '<div><b>' + (r.prog || 0) + '%</b><span>走到' + esc(r.at || '') + (r.stage >= 9 ? '' : ' · 還沒浮上來') + '</span></div>';
      var note = r.replaying ? '<div class="who" style="color:#ffd76a">重玩中（第 ' + (r.replays || 1) + ' 次）· 這份報告是第一次的紀錄，重玩不列入結算</div>' : r.replays ? '<div class="who" style="color:#9bb">重新啟動過 ' + r.replays + ' 次 · 報告以第一次為準</div>' : '';
      rp.innerHTML = '<div class="t">RUN REPORT</div><div class="who">' + esc(r.name) + ' · ' + esc(r.role) + '</div>' + note +
        '<div class="hero"><div><b>' + hTime + '</b><span>實際遊玩時間</span></div>' + mid + '<div><b>' + (r.errTot || 0) + '</b><span>全部關卡出錯次數</span></div></div>' +
        '<h4>能力（0–100）</h4><div class="lg"><span><i style="border-color:' + CP + '"></i>' + esc(r.name || '你') + '</span><span><i style="border-color:' + CA + ';border-top-style:dashed"></i>全營平均</span></div>';
      var me = (r.ax || []).map(function (v) { return v == null ? null : v; }), av = (r.avg || []).map(function (v) { return v == null ? null : v; });
      var S5 = 230, cx = S5 / 2, cy = 112, R0 = 78, svg = sv('svg', { viewBox: '0 0 ' + S5 + ' 222', width: '100%', style: 'display:block;max-width:250px;margin:0 auto', role: 'img', 'aria-label': '五項能力雷達圖' });
      function pt(i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [cx + Math.cos(a) * R0 * v / 100, cy + Math.sin(a) * R0 * v / 100]; }
      [25, 50, 75, 100].forEach(function (v) { svg.appendChild(sv('polygon', { points: AXN.map(function (a, i) { return pt(i, v).join(','); }).join(' '), fill: 'none', stroke: 'rgba(150,200,200,' + (v === 100 ? 0.35 : 0.15) + ')', 'stroke-width': 1 })); });
      AXN.forEach(function (a, i) { var p = pt(i, 100), p2 = pt(i, 118); svg.appendChild(sv('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], stroke: 'rgba(150,200,200,.15)' })); svg.appendChild(sv('text', { x: p2[0], y: p2[1] + 4, 'text-anchor': 'middle', fill: '#cde', 'font-size': 11 }, a[0])); });
      if (av.some(function (v) { return v != null; })) svg.appendChild(sv('polygon', { points: AXN.map(function (a, i) { return pt(i, av[i] || 0).join(','); }).join(' '), fill: 'none', stroke: CA, 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
      var poly = sv('polygon', { points: AXN.map(function (a, i) { return pt(i, 0).join(','); }).join(' '), fill: CP, 'fill-opacity': 0.22, stroke: CP, 'stroke-width': 2, 'stroke-linejoin': 'round' }); svg.appendChild(poly);
      var dots = [];
      AXN.forEach(function (a, i) {
        var v = me[i] || 0, p = pt(i, v), d = sv('circle', { cx: p[0], cy: p[1], r: 4, fill: CP, stroke: '#031015', 'stroke-width': 2, opacity: 0 }), hit = sv('circle', { cx: p[0], cy: p[1], r: 13, fill: 'transparent' });
        var lp = pt(i, Math.max(v - 18, 30)), lb = sv('text', { x: lp[0], y: lp[1] + 4, 'text-anchor': 'middle', fill: '#eff', 'font-size': 10.5, 'font-family': 'ui-monospace,Menlo,monospace', opacity: 0 }, me[i] == null ? '—' : v);
        svg.appendChild(d); svg.appendChild(lb); svg.appendChild(hit); dots.push(d, lb);
        tipOn(hit, function () { return a[0] + '　' + (me[i] == null ? '—' : me[i]) + '　·　' + a[1] + (av[i] != null ? '（全營平均 ' + av[i] + '）' : ''); });
      });
      rp.appendChild(svg);
      var MIN = W5.every(function (w) { return (play[w[1]] || 0) < 3600; });   // 都不到 1 小時：改用分鐘
      rp.insertAdjacentHTML('beforeend', '<h4>各世界 <span class="sw"><button type="button" data-k="t" class="on">花的時間（' + (MIN ? '分鐘' : '小時') + '）</button><button type="button" data-k="e">出錯次數</button></span></h4>');
      var hold = el('div'); rp.appendChild(hold);
      var TIME = W5.map(function (w) { return [w[0], (play[w[1]] || 0) / 3600, w[1]]; }), ERR = W5.map(function (w) { return [w[0], (r.err || {})[w[1]] || 0, w[1]]; });
      function bars(Dt, fmtv, tipf, grow) {
        var mx = Math.max.apply(null, Dt.map(function (x) { return x[1]; }).concat([0])) * 1.15 || 1;
        var bw = 230, bh = Dt.length * 20 + 4, bs = sv('svg', { viewBox: '0 0 ' + bw + ' ' + bh, width: '100%', role: 'img' }), x0 = 52, x1 = 196, rows = [];
        Dt.forEach(function (x, i) {
          var y = 4 + i * 20, w = (x1 - x0) * x[1] / mx, bar = sv('rect', { x: x0, y: y, width: grow ? 0 : w, height: 12, rx: 3, fill: CA });
          bs.appendChild(sv('text', { x: x0 - 6, y: y + 10, 'text-anchor': 'end', fill: '#cde', 'font-size': 10.5 }, x[0]));
          bs.appendChild(bar); var vt = sv('text', { x: x0 + w + 5, y: y + 10, fill: '#cde', 'font-size': 10, 'font-family': 'ui-monospace,Menlo,monospace', opacity: grow ? 0 : 1 }, fmtv(x[1])); bs.appendChild(vt);
          var hit = sv('rect', { x: 0, y: y - 3, width: bw, height: 18, fill: 'transparent' }); bs.appendChild(hit);
          tipOn(hit, function () { return tipf(x); });
          rows.push({ bar: bar, w: w, vt: vt });
        });
        hold.innerHTML = ''; hold.appendChild(bs); return rows;
      }
      function showT(grow) { return bars(TIME, function (v) { return v ? (MIN ? Math.round(v * 60) : v.toFixed(1)) : '—'; }, function (x) { return x[0] + '　' + (x[1] ? (x[1] < 1 ? Math.round(x[1] * 60) + ' 分鐘' : x[1].toFixed(1) + ' 小時') : '沒有紀錄'); }, grow); }
      function showE() { return bars(ERR, function (v) { return v; }, function (x) { return x[0] + '　出錯 ' + x[1] + ' 次：' + ((r.errParts || {})[x[2]] || ''); }); }
      var rows = showT(true);
      [].forEach.call(rp.querySelectorAll('.sw button'), function (b) {
        b.onclick = function () { [].forEach.call(rp.querySelectorAll('.sw button'), function (x) { x.classList.toggle('on', x === b); }); if (b.getAttribute('data-k') === 'e') showE(); else showT(false); };
      });
      rp.insertAdjacentHTML('beforeend', acts); bindActs(rp);
      sfx('chime');
      var T1 = performance.now();
      (function grow(now) {
        var k = ss(cl((now - T1) / (RED ? 200 : 1600), 0, 1));
        poly.setAttribute('points', AXN.map(function (a, i) { return pt(i, (me[i] || 0) * k).join(','); }).join(' '));
        rows.forEach(function (x) { if (x.bar.parentNode) x.bar.setAttribute('width', Math.max(0, x.w * k)); });
        if (k >= 1) { dots.forEach(function (d) { d.setAttribute('opacity', 1); }); rows.forEach(function (x) { x.vt.setAttribute('opacity', 1); }); return; }
        requestAnimationFrame(grow);
      })(T1);
    }
    /** 關掉報告：縮小飛進「其他」分頁（Daniel 12/08 11:56），分頁亮一下 */
    function dockClose(rp) {
      var t = o.dock && o.dock();
      function pulse() { if (!t) return; t.classList.remove('rf-dock-pulse'); void t.offsetWidth; t.classList.add('rf-dock-pulse'); setTimeout(function () { t.classList.remove('rf-dock-pulse'); }, 2200); if (window.toast) try { toast('RUN REPORT 收進「其他」了，隨時可以再打開'); } catch (e) {} }
      if (!t || RED || !rp) { close(); pulse(); return; }
      var a = rp.getBoundingClientRect(), b = t.getBoundingClientRect();
      if (!b.width) { close(); return; }
      var dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2), sc = Math.max(0.05, b.width / a.width * 0.7);
      root.style.transition = 'background .6s'; root.style.background = 'transparent'; rpBox.style.transition = 'background .6s'; rpBox.style.background = 'transparent'; rpBox.style.overflow = 'visible';
      rp.style.transition = 'transform .8s cubic-bezier(.55,0,.25,1), opacity .8s ease-in'; rp.style.transformOrigin = 'center center';
      void rp.offsetWidth;
      rp.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')'; rp.style.opacity = '0.15';
      setTimeout(function () { close(); pulse(); }, 820);
    }
    function bindActs(rp) {
      var a = rp.querySelector('.again'), d = rp.querySelector('.done');
      if (a) a.onclick = function () { close(); surface(Object.assign({}, o, { replay: true, only: false, report: RP || o.report })); };
      if (d) d.onclick = function () { dockClose(rp); };
      var shb = rp.querySelector('.share'); if (shb) shb.onclick = function () { if (RP) shareCard(RP); };
      var rs = rp.querySelector('.restart');
      if (rs) rs.onclick = function () {
        if (root.querySelector('.rf-leave')) return;
        var w = el('div', 'rf-leave', '<div class="rf-card"><div>重新啟動？</div><div style="font-size:11.5px;color:#6a8">從第一關重新走一次。第一次的紀錄會留著，重玩不列入結算、不影響全營平均。</div><div class="msg" style="font-size:11.5px;color:#f99"></div><div class="row"><button type="button" class="rf-btn stay">取消</button><button type="button" class="rf-btn pri go">重新啟動</button></div></div>');
        root.appendChild(w);
        w.querySelector('.stay').onclick = function (e) { e.stopPropagation(); w.remove(); };
        var go = w.querySelector('.go');
        go.onclick = function (e) {
          e.stopPropagation(); go.disabled = true; go.textContent = '重新啟動中…';
          Promise.resolve(RP).then(o.restart).then(function () { close(); }, function (er) { go.disabled = false; go.textContent = '重新啟動'; w.querySelector('.msg').textContent = (er && er.message) || '沒有連上，再試一次'; });
        };
      };
    }
    /* ---- 開場：沙盒（Daniel 12/08）----
     * 不是一台機器：是巨木某根細枝上鼓起來、發著光的一個節（像琥珀）。它撐著四個世界（四顆掛在枝上的果實，都在枯掉又長回來＝重置）。
     * 少年 2006305 像蟲困在琥珀裡；旁邊一團糾結的根是牢籠，關著紫色碎片（是她的一部分？還是別的 bug？不說破）。
     * 過載：樹液脈搏變紅、節上裂紋。最後被抽離：鏡頭急退，才看到那根枝只是整棵巨木的一小段 → 白光 → 接原本的短片。 */
    function hostIntro(done) {
      var hv = el('div', 'rf-host'), hc = document.createElement('canvas'), hg = hc.getContext('2d'), tl = el('div', 'rf-hterm');
      hv.appendChild(hc); hv.appendChild(tl); stage.appendChild(hv);
      if (PHONE) { var hn = el('div', 'rf-hnote'); hn.textContent = '附註：用電腦或平板看，畫面會更好'; hv.appendChild(hn); setTimeout(function () { hn.style.opacity = 0; }, 3500); }
      var DUR = RED ? 3.2 : 11, t0 = performance.now(), st = { on: true }, lines = 0, pulled = false;
      var WD = [['星辰', '#8fb7ff'], ['符文', '#9fe07a'], ['動力', '#ffb454'], ['科技', '#3fe0d0']];
      var TL = [[0.4, 'e', '[NODE] sandbox.aetheria · load 99% · OVERLOAD', '撐著這個世界的那一節'], [1.8, 'w', '[NODE] world.reset ×4 · loop 306', '四個世界都在重置'],
        [3.4, 'e', '[WARN] process 2006305 · not terminated', '他卡在這裡'], [5, 'd', '[QUAR] cell_07 · residue ??? · class=unknown', '關著什麼'],
        [6.6, 'e', '[NODE] sap.pressure ▲ · cracks 3', ''], [8.2, 'w', '[SYS] object YOU · detaching …', '你被抽離']];
      var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      var SH = []; for (var i = 0; i < 9; i++) SH.push([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 6, 0.5 + rnd()]);
      var SP0 = []; for (i = 0; i < 46; i++) SP0.push([rnd(), rnd(), 0.4 + rnd() * 1.6, rnd() * 6]);
      var KN = []; for (i = 0; i < 8; i++) KN.push([rnd() * 6.3, 0.7 + rnd() * 0.5, rnd() * 6.3, rnd() * 2 - 1]);
      var CR = []; for (i = 0; i < 3; i++) { var ca = -0.5 + i * 2.2 + rnd(), pts = [], rr = 1; for (var j = 0; j < 4; j++) { pts.push([Math.cos(ca) * rr, Math.sin(ca) * rr]); rr -= 0.16 + rnd() * 0.08; ca += (rnd() - 0.5) * 0.9; } CR.push(pts); }
      // 整棵巨木（抽離時才看得到）：遞迴長出來，挑一根細枝當主角，整棵樹移過去讓它剛好在原點
      var TR = [];
      (function grow(x, y, an, len, w, d, par) {
        var x2 = x + Math.cos(an) * len, y2 = y + Math.sin(an) * len, me = TR.length; TR.push([x, y, x2, y2, w, d, par]);
        if (d >= 6) return;
        var n = d < 2 ? 3 : 2;
        for (var c = 0; c < n; c++) grow(x2, y2, an + (n === 3 ? (c - 1) * 0.55 : (c ? 0.42 : -0.38)) + (rnd() - 0.5) * 0.3, len * (0.7 + rnd() * 0.1), w * 0.66, d + 1, me);
      })(0, 0, -Math.PI / 2, 1, 0.22, 0, -1);
      var HB = TR.filter(function (s) { return s[5] === 5; }).sort(function (a, b) { return a[2] - b[2]; }), HS = HB[Math.floor(HB.length * 0.7)];
      var HI_ = TR.indexOf(HS), hAng = Math.atan2(HS[3] - HS[1], HS[2] - HS[0]), hMx = (HS[0] + HS[2]) / 2, hMy = (HS[1] + HS[3]) / 2, TARGET = -0.55;
      var tX0 = Math.min.apply(null, TR.map(function (s) { return s[2]; })), tX1 = Math.max.apply(null, TR.map(function (s) { return s[2]; })), tY0 = Math.min.apply(null, TR.map(function (s) { return s[3]; })), tCx = (tX0 + tX1) / 2, tCy = tY0 * 0.5;
      function sizeC() { var r = stage.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); hc.width = r.width * d; hc.height = r.height * d; hg.setTransform(d, 0, 0, d, 0, 0); return r; }
      var R0 = sizeC();
      function txt(t, x, y, f, c, al) { hg.font = f; hg.fillStyle = c; hg.textAlign = al || 'center'; hg.textBaseline = 'middle'; hg.fillText(t, x, y); }
      function paint(now) {
        if (!st.on || !alive) return;
        var tt = (now - t0) / 1000, Wd = R0.width, Hd = R0.height, m = Math.min(Wd, Hd);
        while (lines < TL.length && tt >= TL[lines][0] * (RED ? 0.3 : 1)) { var L0 = TL[lines++], d = el('div', L0[1]); d.textContent = L0[2] + (L0[3] ? '  # ' + L0[3] : ''); tl.appendChild(d); }
        var pullK = cl((tt - (DUR - (RED ? 0.8 : 2.4))) / (RED ? 0.8 : 2.4), 0, 1), inK = cl(tt / (RED ? 0.3 : 1.6), 0, 1), pk2 = ss(pullK);
        if (pullK > 0 && !pulled) { pulled = true; sfx('whoosh'); }
        var heat = 0.5 + 0.5 * Math.sin(tt * 2.6), beat = Math.pow(Math.max(0, Math.sin(tt * 4.2)), 6);   // 過載的脈搏
        var sc = (1.12 - 0.12 * ss(inK)) * (1 - 0.93 * pk2), cx = Wd / 2 + Math.sin(tt * 0.31) * m * 0.01, cy = Hd * 0.42 + Math.cos(tt * 0.27) * m * 0.008 + pk2 * Hd * 0.1;
        hg.setTransform(hc.width / Wd, 0, 0, hc.height / Hd, 0, 0);
        // 和後面短片同一套：黑底、細青線、發光的點、框框標籤
        hg.fillStyle = '#000'; hg.fillRect(0, 0, Wd, Hd);
        hg.strokeStyle = 'rgba(0,255,230,.05)'; hg.lineWidth = 1; hg.beginPath();
        for (var gl = -12; gl <= 12; gl++) { hg.moveTo(Wd / 2 + gl * m * 0.09, Hd); hg.lineTo(Wd / 2 + gl * m * 0.02, Hd * 0.6); }
        for (gl = 0; gl < 7; gl++) { var gy0 = Hd * 0.6 + Hd * 0.4 * Math.pow(gl / 6, 1.8); hg.moveTo(0, gy0); hg.lineTo(Wd, gy0); }
        hg.stroke();
        SP0.forEach(function (p) { var x = ((p[0] * Wd + Math.sin(tt * 0.4 + p[3]) * 20) % Wd), y = ((p[1] * Hd - tt * 6 * p[2]) % Hd + Hd) % Hd; hg.fillStyle = 'rgba(120,255,240,' + (0.2 + 0.2 * Math.sin(tt + p[3])) * inK + ')'; hg.fillRect(x, y, 1.5, 1.5); });
        function lab(t, sub, x, y, col, gold) {
          var fs = Math.round(m * 0.03), fs2 = Math.round(m * 0.022); hg.font = fs + 'px ui-monospace,Menlo,monospace'; var w1 = hg.measureText(t).width; hg.font = fs2 + 'px ui-monospace,Menlo,monospace'; var w2 = sub ? hg.measureText(sub).width : 0;
          var w = Math.max(w1, w2) + fs * 1.1, h = fs * 1.6 + (sub ? fs2 * 1.3 : 0), x0 = x - w / 2, y0 = y - h / 2;
          hg.fillStyle = 'rgba(0,25,30,.7)'; hg.fillRect(x0, y0, w, h); hg.strokeStyle = gold ? 'rgba(255,200,80,.75)' : 'rgba(80,255,230,.65)'; hg.lineWidth = 1.2; hg.strokeRect(x0, y0, w, h);
          txt(t, x, y0 + fs * 0.85, fs + 'px ui-monospace,Menlo,monospace', col); if (sub) txt(sub, x, y0 + fs * 1.55 + fs2 * 0.5, fs2 + 'px ui-monospace,Menlo,monospace', gold ? '#c9a24a' : '#6fb8b0');
        }
        function dot(x, y, r, col, glow) { hg.fillStyle = col; hg.shadowColor = col; hg.shadowBlur = glow ? 12 : 6; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill(); hg.shadowBlur = 0; }
        hg.save(); hg.translate(cx, cy); hg.scale(sc, sc); var K = m * 0.1 / HS[4], pk4 = pk2 * pk2 * pk2; hg.translate(-pk4 * K * (tCx - hMx), -pk4 * K * (tCy - hMy)); hg.rotate(-pk2 * (TARGET - hAng)); hg.globalAlpha = inK;
        // 巨木：線條（和短片裡的樹同一個畫法）；主角那根細枝亮一點
        var u = 1 / sc;
        hg.save(); hg.rotate(TARGET - hAng); hg.scale(K, K); hg.translate(-hMx, -hMy); hg.lineCap = 'round';
        TR.forEach(function (s, ix) {
          var hero = s === HS, near = hero || TR[HS[6]] === s || s[6] === HI_, a = near ? 1 : 0.22 + 0.78 * pk2;
          hg.globalAlpha = inK * a; hg.strokeStyle = hero ? '#7ff' : s[5] < 3 ? '#3fe' : '#1fb0a0'; hg.lineWidth = (hero ? 2.4 : s[5] < 3 ? 2.2 : 1.2) * u / K;
          hg.beginPath(); hg.moveTo(s[0], s[1]); hg.lineTo(s[2], s[3]); hg.stroke();
          if (near || ix % 3 === 0) { var q0 = ((tt * 0.5 + ix * 0.37) % 1); hg.fillStyle = beat > 0.4 && near ? '#ff5d6c' : ix % 5 ? '#7ff' : '#ffd76a'; hg.beginPath(); hg.arc(s[0] + (s[2] - s[0]) * q0, s[1] + (s[3] - s[1]) * q0, 1.8 * u / K, 0, 7); hg.fill(); }
        });
        hg.restore(); hg.globalAlpha = inK * (1 - pk2 * 0.6);
        var rx = Math.min(Wd * 0.37, m * 0.5), ry = Math.min(Hd * 0.3, m * 0.52), podR = m * 0.15;
        // 四個世界：線框的球，掛在細線上；重置＝線框掃過、一圈圈重新長出來
        WD.forEach(function (w, i) {
          var a = -Math.PI * 3 / 4 + i * Math.PI / 2 + Math.sin(tt * 0.7 + i) * 0.03, wx = Math.cos(a) * rx, wy = Math.sin(a) * ry, mx = wx * 0.45, my = wy * 0.15 + m * 0.05;
          hg.strokeStyle = '#3fe'; hg.globalAlpha = inK * (1 - pk2 * 0.6) * 0.6; hg.lineWidth = 1.2; hg.beginPath(); hg.moveTo(0, 0); hg.quadraticCurveTo(mx, my, wx, wy); hg.stroke(); hg.globalAlpha = inK * (1 - pk2 * 0.6);
          for (var p = 0; p < 3; p++) { var uu = ((tt * 0.45 + p / 3 + i * 0.17) % 1), red = Math.sin(tt * 7 + p * 2 + i) > 0.75; dot(2 * (1 - uu) * uu * mx + uu * uu * wx, 2 * (1 - uu) * uu * my + uu * uu * wy, 2.2, red ? '#ff5d6c' : '#7ff'); }
          var cyc = ((tt * 0.32 + i * 0.29) % 1), life = cyc < 0.75 ? ss(cl(cyc / 0.25, 0, 1)) : 1 - ss((cyc - 0.75) / 0.25), wr = m * 0.085, n = Math.round(1 + 4 * life);
          hg.strokeStyle = w[1]; hg.lineWidth = 1.4; hg.shadowColor = w[1]; hg.shadowBlur = 6;
          hg.beginPath(); hg.arc(wx, wy, wr, 0, 7); hg.stroke();
          for (var la = 1; la <= n; la++) { var k2 = la / 6; hg.globalAlpha = inK * (1 - pk2 * 0.6) * 0.7; hg.beginPath(); hg.ellipse(wx, wy, wr * Math.abs(Math.cos(k2 * Math.PI + tt * 0.6)), wr, 0, 0, 7); hg.stroke(); hg.beginPath(); hg.ellipse(wx, wy + wr * (k2 * 2 - 1) * 0.85, wr * Math.sqrt(1 - Math.pow((k2 * 2 - 1) * 0.85, 2)), wr * 0.16, 0, 0, 7); hg.stroke(); }
          hg.globalAlpha = inK * (1 - pk2 * 0.6); hg.shadowBlur = 0;
          if (life < 0.98) { hg.strokeStyle = '#ff5d6c'; hg.lineWidth = 1; var sy = wy - wr + 2 * wr * ((tt * 1.7 + i) % 1); hg.beginPath(); hg.moveTo(wx - wr, sy); hg.lineTo(wx + wr, sy); hg.stroke(); }
          lab(w[0], life < 0.98 ? 'RESET ' + Math.round(cyc * 100) + '%' : 'running', wx, wy + wr + m * 0.06, '#e8ffff');
        });
        // 那一節：線框的節（兩圈旋轉的虛線環＋裂紋），少年在裡面
        hg.strokeStyle = 'rgba(255,215,106,' + (0.7 + 0.3 * beat) + ')'; hg.lineWidth = 1.6; hg.shadowColor = '#ffb300'; hg.shadowBlur = 10;
        hg.beginPath(); hg.ellipse(0, 0, podR * 1.15, podR * 0.95, TARGET, 0, 7); hg.stroke(); hg.shadowBlur = 0;
        hg.setLineDash([6, 5]); hg.lineDashOffset = -tt * 20; hg.strokeStyle = beat > 0.3 ? '#ff5d6c' : 'rgba(127,255,255,.6)'; hg.lineWidth = 1;
        hg.beginPath(); hg.ellipse(0, 0, podR * 1.32, podR * 1.1, TARGET, 0, 7); hg.stroke(); hg.lineDashOffset = tt * 14; hg.beginPath(); hg.ellipse(0, 0, podR * 1.5, podR * 1.26, TARGET, 0, 7); hg.stroke(); hg.setLineDash([]);
        hg.fillStyle = 'rgba(255,200,80,' + (0.05 + 0.06 * beat) + ')'; hg.beginPath(); hg.ellipse(0, 0, podR * 1.15, podR * 0.95, TARGET, 0, 7); hg.fill();
        hg.save(); hg.rotate(TARGET); hg.strokeStyle = 'rgba(255,93,108,' + (0.4 + 0.6 * beat) + ')'; hg.lineWidth = 1.2;
        CR.forEach(function (pts) { hg.beginPath(); pts.forEach(function (q, k) { var x = q[0] * podR * 1.15, y = q[1] * podR * 0.95; if (k) hg.lineTo(x, y); else hg.moveTo(x, y); }); hg.stroke(); }); hg.restore();
        var bh = podR * 1.25;
        var wx0 = podR * (0.5 * Math.sin(tt * 0.55) + 0.18 * Math.sin(tt * 1.3 + 2)), wy0 = podR * 0.12 * Math.sin(tt * 0.8 + 1);   // 在節裡遊蕩
        ginger(hg, Math.cos(TARGET) * wx0 - Math.sin(TARGET) * wy0, bh * 0.5 + Math.sin(TARGET) * wx0 + Math.cos(TARGET) * wy0, bh, (0.7 + 0.2 * Math.sin(tt * 2.3)) * inK * (1 - pk2 * 0.6), true, tt * 0.6);
        lab('sandbox.aetheria', 'Puzzle.gs · egg', 0, podR * 1.55, '#ffd76a', true);
        if (beat > 0.05 || Math.sin(tt * 3) > 0) txt('LOAD 99% · OVERLOAD', 0, -podR * 1.5, '700 ' + Math.round(m * 0.026) + 'px ui-monospace,Menlo,monospace', '#ff5d6c');
        if (tt > 3.4 * (RED ? 0.3 : 1)) { hg.strokeStyle = '#ffd76a'; hg.lineWidth = 1; hg.beginPath(); hg.moveTo(podR * 0.25, -podR * 0.3); hg.lineTo(podR * 0.8, -podR * 0.75); hg.lineTo(podR * 1.25, -podR * 0.75); hg.stroke(); txt('2006305', podR * 1.28, -podR * 0.75, Math.round(m * 0.024) + 'px ui-monospace,Menlo,monospace', '#ffd76a', 'left'); }
        // 牢籠：線框的籠子，紫色碎片
        var gx = 0, gy = podR * 1.55 + m * 0.33, gw = m * 0.12, gh = m * 0.13;
        hg.strokeStyle = 'rgba(127,255,255,.35)'; hg.lineWidth = 1; hg.setLineDash([3, 4]); hg.beginPath(); hg.moveTo(-podR * 1.0, podR * 0.5); hg.quadraticCurveTo(-podR * 1.3, gy - gh, gx - gw * 0.3, gy - gh / 2 - gw * 0.1); hg.stroke(); hg.setLineDash([]);
        hg.strokeStyle = '#8a9bb0'; hg.lineWidth = 1.4; hg.beginPath(); hg.moveTo(gx - gw / 2, gy + gh / 2); hg.lineTo(gx - gw / 2, gy - gh / 2 + gw * 0.25); hg.quadraticCurveTo(gx, gy - gh / 2 - gw * 0.3, gx + gw / 2, gy - gh / 2 + gw * 0.25); hg.lineTo(gx + gw / 2, gy + gh / 2); hg.closePath(); hg.stroke();
        for (var bx = 1; bx < 5; bx++) { var xx = gx - gw / 2 + gw * bx / 5; hg.beginPath(); hg.moveTo(xx, gy + gh / 2); hg.lineTo(xx, gy - gh / 2 + gw * 0.08); hg.stroke(); }
        SH.forEach(function (q) { var sx = gx + q[0] * gw * 0.32 + Math.sin(tt * q[3] + q[2]) * 3, sy2 = gy + q[1] * gh * 0.3 + Math.cos(tt * q[3] * 1.3 + q[2]) * 3, r = m * 0.011 * q[3];
          hg.save(); hg.translate(sx, sy2); hg.rotate(tt * q[3] + q[2]); hg.strokeStyle = '#c58bff'; hg.fillStyle = 'rgba(197,139,255,.35)'; hg.shadowColor = '#b07cff'; hg.shadowBlur = 8; hg.lineWidth = 1.2; hg.globalAlpha = (0.55 + 0.45 * Math.sin(tt * 3 + q[2])) * inK * (1 - pk2 * 0.6); hg.beginPath(); hg.moveTo(0, -r); hg.lineTo(r * 0.7, r * 0.6); hg.lineTo(-r * 0.6, r * 0.4); hg.closePath(); hg.fill(); hg.stroke(); hg.restore(); });
        lab('quarantine · cell_07', '', gx, gy + gh / 2 + m * 0.045, '#c9b6ee');
        hg.restore();
        // 抽離：往外拉的光線
        if (pullK > 0) { hg.save(); hg.globalAlpha = pullK * (1 - pullK * 0.4); hg.strokeStyle = '#bff'; for (var k = 0; k < 40; k++) { var an = k * 2.399, r1 = m * (0.05 + ((k * 37) % 10) / 22) * (1 + pullK), r2 = r1 + m * pullK * 0.6; hg.lineWidth = 1; hg.beginPath(); hg.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); hg.lineTo(cx + Math.cos(an) * r2, cy + Math.sin(an) * r2); hg.stroke(); } hg.restore(); }
        if (tt >= DUR) { end(); return; }
        requestAnimationFrame(paint);
      }
      function end() {
        if (!st.on) return; st.on = false;
        var f = q('sflash'); f.style.transition = 'none'; f.style.opacity = '0.9'; void f.offsetWidth; f.style.transition = 'opacity 1.4s'; f.style.opacity = '0';
        hv.remove(); done();
      }
      st.end = end;
      requestAnimationFrame(paint);
      return st;
    }
    // 時間軸
    var T0 = 0, run = false, SP = RED ? 2 : 1, cueI = 0, flipped = false, CR0 = 44, CR1 = 55.5, lastTick = 0, hidAt = 0, skyOn = false;
    var CUE = [
      [0.3, function () { LAYER = 'OUTSIDE'; log('w', '[SYS] object YOU outside boundary', '你在屏障外面'); }],
      [2.2, function () { cap('SURFACE ABOVE', '上面就是你們的世界', 'app.html · 首頁 · 從下面看'); }],
      [4.5, function () { q('paper').classList.add('on'); log('c', '[LOG] devlog.feed · running', '一直在印的那張紙'); }],
      [7.5, function () { LAYER = 'L4 · DATABASE'; log('s', '[SCAN] layer 4 · Google 試算表', '世界存放的地方'); cap('LAYER 4 · ROOTS', '根：資料庫', 'Google 試算表 · 每個營隊一份'); }],
      [11.8, function () { log('c', '[DATA] _data · puzzle/' + (RP ? RP.id : 'YOU'), '這一行就是你'); q('paper').classList.remove('on'); rec(); }],
      [15, function () { log('c', '[SYNC] Bridge.gs ← 報名系統 · hourly', '每小時拉名單'); }],
      [18, function () { LAYER = 'L3 · APPS SCRIPT'; log('s', '[SCAN] layer 3 · Apps Script', '世界的規則'); cap('LAYER 3 · TRUNK', '樹幹：Apps Script', '18 個 .gs 檔 · 所有寫入只走 op()'); }],
      [19.6, function () { q('paper').classList.add('on'); }],
      [23, function () { log('c', '[ADMIN] admin.html · editor · Package', '他們在這裡搭出你看到的每一頁'); }],
      [26, function () { log('c', '[OPS] lock.acquire → side.publish → lock.release', '每一次發布都留下紀錄'); }],
      [29.5, function () { LAYER = 'L2 · PACKAGES'; log('s', '[SCAN] layer 2 · Packages', '枝幹'); cap('LAYER 2 · BRANCHES', '枝：Package', '人員 · 流程 · 計分 · 緊急 · 遊戲 · 解謎'); }],
      [31, function () { log('e', '[TRACE] sandbox.node → Puzzle.gs · 1 branch of the tree', '剛剛那團光，只是巨木上的一小節'); }],
      [32.5, function () { goldOn = true; cap('THE HIDDEN LINE', '金線：你走過的那條路', '藏在系統底下，卻處處相連'); log('w', '[TRACE] egg.route · 營 → 石門 → 暗號 → 晶片 → ©', '彩蛋的線路'); sfx('chime'); }],
      [36, function () { log('w', '[READ] Puzzle.gs · fnScript · 2006305 · R-0312', '原來他們說的話，是寫好的'); }],
      [37.5, function () { LAYER = 'L1 · FRONTEND'; cap('LAYER 1 · LEAVES', '葉：每一個頁面和遊戲', 'GitHub Pages · 撐起上面的首頁'); }],
      [41, function () { log('c', '[NET] frontLive() ↑ every 60s', '葉子把光送上去'); }],
      [CR0, function () { LAYER = 'ASCENT'; q('paper').classList.remove('on'); q('credits').classList.add('on'); log('s', '[SYS] ascending · replay your run', '你走過的路'); }],
      [CR1, function () { q('credits').classList.remove('on'); log('w', '[RENDER] app.html · 首頁', '快到了，開始渲染'); mountSky(); }],
      [58.2, function () { breach(); }],
      [59.4, function () { LAYER = 'app.html'; if (o.gold) try { o.gold(); } catch (e) {} sfx('chime'); toastBack(); }],
      [61.8, function () { report(); }],
      [63.5, function () { run = false; if (AMB) AMB.gn.gain.setTargetAtTime(0, AC.currentTime, 0.8); }]
    ];
    function toastBack() {
      var n = el('div', 'rf-sterm'); n.style.cssText = 'bottom:auto;top:42%;text-align:center;font-size:13px;color:#ffd76a;transition:opacity 1.2s;z-index:6;text-shadow:0 0 8px #000,0 0 3px #000';
      n.textContent = '[SYS] welcome back, ' + (who.name || 'YOU') + '  # 歡迎回來，' + who.role;
      root.appendChild(n); setTimeout(function () { n.style.opacity = 0; }, 2200); setTimeout(function () { n.remove(); }, 3600);
    }
    // 真的首頁：快浮到頂才鏡像疊在線稿上（複製一份 App 的畫面）
    function mountSky() {
      if (skyOn) return; skyOn = true;
      var src = o.ground && o.ground();
      sky.style.height = (W * 2) + 'px'; sky.style.background = getComputedStyle(document.body).backgroundColor || '#fff';
      if (src) { var c = src.cloneNode(true); c.removeAttribute('id'); c.style.pointerEvents = 'none'; [].forEach.call(c.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); }); sky.appendChild(c); }
    }
    function breach() {
      sfx('breach');
      var f = q('sflash'), D = RED ? 0.6 : 2.2;
      f.style.transition = 'opacity ' + (D * 0.35) + 's ease-out'; f.style.opacity = '0.35';
      flipped = true; stage.classList.add('up');
      cv.style.transition = 'opacity ' + D * 0.7 + 's ease'; cv.style.opacity = 0;
      sky.style.transition = 'opacity ' + D * 0.8 + 's ease, filter ' + D * 0.8 + 's ease'; sky.style.opacity = 0; sky.style.filter = 'blur(8px)';
      // 正的首頁（真的 App）從模糊慢慢變清楚：模糊做在這一層的 backdrop-filter（不動 App 本身，底部分頁列等固定元素不會跳）
      var bf = function (v) { root.style.backdropFilter = v; root.style.webkitBackdropFilter = v; };
      root.style.transition = 'none'; bf('blur(12px) brightness(1.2)'); void root.offsetWidth;
      root.style.transition = 'background ' + D + 's ease, backdrop-filter ' + D + 's ease, -webkit-backdrop-filter ' + D + 's ease'; bf('blur(0px) brightness(1)'); root.classList.add('rf-clear');
      setTimeout(function () { if (alive) bf(''); }, D * 1000 + 300);
      document.documentElement.classList.remove('rf-open');
      setTimeout(function () { f.style.transition = 'opacity ' + D + 's ease'; f.style.opacity = '0'; }, D * 350);
    }
    function frame(now) {
      if (!alive || !run) return;
      var t = (now - T0) / 1000 * SP;
      while (cueI < CUE.length && t >= CUE[cueI][0]) CUE[cueI++][1]();
      camAt(Math.min(t, 58)); GOLD = goldOn ? Math.min(1, GOLD + 0.01) : 0.22;
      if (!flipped) { draw(t); DM.perf(now); }
      if (now - (frame.h || 0) > 100) { frame.h = now; hud(t); }
      var feed = q('feed'), fh = feed.scrollHeight / 2; if (fh) feed.style.transform = 'translateY(' + (-((t * 26) % fh)) + 'px)';
      if (q('paper').classList.contains('on') && t - lastTick > 1.3) { lastTick = t; sfx('tick'); }
      if (t >= CR0 && t <= CR1 + 1) { var k = (t - CR0) / (CR1 - CR0), rh = q('roll').offsetHeight; q('roll').style.transform = 'translateY(' + (-k * (rh + H * 0.9)) + 'px)'; }
      if (AMB) { var al = cl((cam.p[1] + 20) / 85, 0, 1); AMB.lp.frequency.setTargetAtTime(200 + 2400 * al * al, AC.currentTime, 0.3); if (t < 58) AMB.gn.gain.setTargetAtTime(0.07, AC.currentTime, 1.2); }
      if (!flipped) {
        var rk = cl((t - 55.3) / 2.6, 0, 1);
        if (rk > 0) {
          if (!skyOn) mountSky();
          var c0 = tf([0, SURF, 0]), sc = (PW * FOC / c0[2]) / W, cp = pj(c0);
          sky.style.opacity = (rk * rk * 0.95).toFixed(3);
          sky.style.transform = 'translate(' + (cp[0] - W / 2).toFixed(1) + 'px,' + (cp[1] - W).toFixed(1) + 'px) scale(' + (-sc).toFixed(4) + ',' + sc.toFixed(4) + ')';
        } else sky.style.opacity = 0;
      }
      requestAnimationFrame(frame);
    }
    X.on(document, 'visibilitychange', function () {   // 切到別的 App：時間停住，回來接著播
      if (document.hidden) hidAt = performance.now();
      else if (hidAt) { T0 += performance.now() - hidAt; hidAt = 0; }
    });
    var HI = null;
    var sk = q('skip'); if (sk) sk.onclick = function (e) { e.stopPropagation(); if (HI && HI.on) HI.end(); T0 = performance.now() - 57.6 * 1000 / SP; [].forEach.call(stage.querySelectorAll('.rf-rec,.rf-paper,.rf-credits,.rf-cap'), function (n) { n.classList.remove('on'); }); cueI = CUE.findIndex(function (c) { return c[0] >= 55.5; }); };
    function close() {
      if (!alive) return; alive = false; run = false; clearTimeout(recT); clearTimeout(capT);
      if (AMB) { try { AMB.gn.gain.setTargetAtTime(0, AC.currentTime, 0.2); var os = AMB.oscs; setTimeout(function () { os.forEach(function (x) { try { x.stop(); } catch (e) {} }); }, 800); } catch (e) {} }
      X.kill(); if (o.close) o.close();
    }
    var api = { close: close, _seek: function (s) { if (HI && HI.on) HI.end(); T0 = performance.now() - s * 1000 / SP; }, _hr: function () { return HR; } };
    Rift._surf = api;
    // 只看報告（點版權、假當機之後）：不播短片，直接總覽（Daniel 12/08）
    if (o.only) { stage.style.display = 'none'; root.style.background = '#02080b'; report(); return api; }
    // 開始：先在後面切到首頁，白光淡出
    if (o.prep) try { o.prep(); } catch (e) {}
    measureHome(); setTimeout(function () { if (alive) measureHome(); }, 1500);   // 換頁動畫跑完再量一次
    snd();
    var f0 = q('sflash'); f0.style.transition = 'none'; f0.style.opacity = '1';
    setTimeout(function () { f0.style.transition = 'opacity 1.8s'; f0.style.opacity = '0'; }, 60);
    camAt(0);
    function go() { T0 = performance.now(); run = true; requestAnimationFrame(frame); }
    HI = hostIntro(go);   // 開場：先看到撐著這個沙盒的那一節（巨木上），再被抽離（Daniel 12/08）
    return api;
  }


  /* ================================================================ 重新啟動：快轉前面的 304 輪（Daniel 12/08） ================================================================ */
  /**
   * 系統把世界從 loop 0001 快轉到 0304：每一輪四個時代亮過去、寂滅之夜按下重來；
   * 經過故事裡的事件會停一下（R-0312 進塔、老鐵匠打鑰匙、海邊那人變海豚、少年碰到三星之門被回收…），最後停在 loop 0305：你又進來了。
   * o = { name }；回傳 Promise（播完或點一下略過）
   */
  var LOOP_EV = [
    [1, [['y', '[SYS] world.init  Aetheria · eras=[星辰, 符文, 動力, 科技]'], ['d', '  on_end = reset   # 跑到科技結束就重來']]],
    [2, [['e', '[RESET] 寂滅之夜 → loop 0002'], ['d', '  # 第一次按下重來。沒有人記得']]],
    [13, [['w', '[WARN] residue R-0312 · class=era.star'], ['d', '  # 一行錯誤，把會發光的星空帶進了符文時代']]],
    [29, [['e', '[QUARANTINE] R-0312 → tower'], ['d', '  # 刪不掉，就關進塔裡。窗外那個張開雙臂的女人，是她自己排的星星']]],
    [71, [['w', '[WARN] reset leaves residue · errors 112'], ['d', '  # 重置開始清不乾淨']]],
    [118, [['y', '[GEN] 2006305 → role=blacksmith（打鐵的老人）'], ['d', '  # 他替塔裡的女孩，打了一把鑰匙']]],
    [119, [['e', '[ALERT] R-0312 escaped tower → shattered'], ['d', '  # 門開了。她一走出去，就碎了']]],
    [186, [['w', '[EVENT] subject reached sea edge · saw world.boundary'], ['e', '[ACTION] convert subject → dolphin, drop into sea'], ['d', '  # 那時候系統還很強。沒有刪掉他，把他變成一隻海豚']]],
    [187, [['w', '[GC] residue lighthouse.gear … failed'], ['d', '  # 燈塔裡的齒輪，是那一輪留下來的']]],
    [240, [['e', '[HUNT] R-0312 fragments scattered · hunt.load 40%'], ['d', '  # 大部分的力氣，都拿去追她了']]],
    [302, [['y', '[GEN] 2006305 → role=少年'], ['w', '[EVENT] 雙魚之夜 · fragment R-0312 found'], ['d', '  # 他們不是在逃。他們在找門']]],
    [303, [['y', '[EVENT] subject 少年 passed 三星連線之門 → seam exit'], ['e', '[DENY] exit blocked · class=generated → recycled, memory clear … partial'], ['d', '  # 他走過去了，可是他是代碼，出不去。從那之後，他開始記得']]],
    [304, [['w', '[PATCH] seams ×3 left in STAR / RUNE / GEAR · unresolved'], ['d', '  # 縫是他留的。他記得的，一輪比一輪多']]]
  ];
  var ERAS = ['星辰', '符文', '動力', '科技'];
  function loops(o) {
    o = o || {};
    var X = shell(), stage = X.stage, root = X.root;
    stage.innerHTML = '<div class="rf-loops"><div class="lp-k">WORLD.RESET · REPLAY</div><div class="lp-n">0000</div>' +
      '<div class="lp-era">' + ERAS.map(function (e) { return '<i>' + e + '</i>'; }).join('') + '<i>寂滅之夜</i></div><div class="lp-st"></div><div class="lp-log"></div>' +
      '<div class="lp-skip">點一下略過</div><div class="lp-flash"></div></div>';
    var box = stage.querySelector('.rf-loops'), num = box.querySelector('.lp-n'), eras = box.querySelectorAll('.lp-era i'), st = box.querySelector('.lp-st'), logEl = box.querySelector('.lp-log'), flash = box.querySelector('.lp-flash');
    var K = RED ? 0.3 : 1, alive = true, resolve, P = new Promise(function (r) { resolve = r; });
    // 時間表：每段（上一個事件 → 下一個事件）跑多久、事件停多久
    var plan = [], t = 0, prev = 0;
    LOOP_EV.forEach(function (ev) {
      var gap = ev[0] - prev, d = gap <= 1 ? 160 : Math.min(2200, 260 + Math.sqrt(gap) * 170);
      plan.push({ a: prev, b: ev[0], t0: t, t1: t + d * K }); t += d * K;
      plan.push({ ev: ev, t0: t, t1: t + (ev[1].length > 2 ? 1500 : 1050) * K }); t += (ev[1].length > 2 ? 1500 : 1050) * K;
      prev = ev[0];
    });
    var END = t, shown = {}, T0 = performance.now();
    function pad(n) { n = String(n); while (n.length < 4) n = '0' + n; return n; }
    function line(c, txt) { var d = el('div', c); d.textContent = txt; logEl.appendChild(d); while (logEl.children.length > 40) logEl.removeChild(logEl.firstChild); }
    function paint(n, frac, evOn) {
      num.textContent = pad(n); num.classList.toggle('ev', !!evOn);
      var k = Math.floor(frac * 5) % 5;
      [].forEach.call(eras, function (e, i) { e.className = i === k ? (i === 4 ? 'null' : 'on') : ''; });
      st.textContent = 'errors ' + Math.round(3 + n * 6.6) + ' · residue ' + Math.floor(n / 37) + ' · uptime ∞';
    }
    var lastN = 0;
    function frame(now) {
      if (!alive) return;
      var tt = now - T0;
      for (var i = 0; i < plan.length; i++) {
        var p = plan[i]; if (tt > p.t1 && i < plan.length - 1) continue;
        if (p.ev) {
          paint(p.ev[0], (tt - p.t0) / 300, true);
          if (!shown[p.ev[0]]) { shown[p.ev[0]] = 1; p.ev[1].forEach(function (x) { line(x[0], x[1]); }); }
        } else {
          var k = Math.max(0, Math.min(1, (tt - p.t0) / (p.t1 - p.t0))), n = Math.max(1, Math.floor(p.a + (p.b - p.a) * k));
          if (n !== lastN && n > p.a) {   // 一段只留一行，數字在原地跳（事件才看得清楚）
            if (!p.ln) { p.ln = el('div', 'd'); logEl.appendChild(p.ln); }
            p.ln.textContent = '[RESET] 寂滅之夜 ×' + (n - p.a) + ' → loop ' + pad(n);
          }
          lastN = n;
          paint(n, (p.b - p.a) * k, false);
        }
        break;
      }
      if (tt >= END) { finish(); return; }
      requestAnimationFrame(frame);
    }
    function finish() {
      if (!alive) return;
      alive = false;
      LOOP_EV.forEach(function (ev) { if (!shown[ev[0]]) { shown[ev[0]] = 1; ev[1].forEach(function (x) { line(x[0], x[1]); }); } });
      num.textContent = '0305'; num.classList.add('ev');
      [].forEach.call(eras, function (e, i) { e.className = i === 0 ? 'on' : ''; });
      line('e', '[RESET] 寂滅之夜 → loop 0305');
      line('y', '[SYS] guest detected · ' + (o.name || 'YOU') + ' · system.id (none)');
      line('d', '  # 你又進來了（重玩不列入結算）');
      box.querySelector('.lp-skip').textContent = '';
      setTimeout(function () { flash.style.opacity = '1'; }, RED ? 300 : 1400);
      setTimeout(function () { resolve(); }, RED ? 900 : 2400);
    }
    X.on(root, 'click', function () { if (alive) finish(); });
    requestAnimationFrame(frame);
    var api = { close: function () { alive = false; X.kill(); }, done: P };
    Rift._loops = api;
    return api;
  }


  /* ================================================================ 共用：五角圖、長條（SVG） ================================================================ */
  var AX5 = ['速度', '觀察', '果斷', '完整', '堅持'], WN5 = [['星辰', 'star'], ['中世紀', 'rune'], ['工業', 'gear'], ['科技', 'tech'], ['夾層', 'seam']];
  function svgEl(n, a, t) { var e = document.createElementNS('http://www.w3.org/2000/svg', n); for (var k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; }
  function radarSvg(lines, size) {
    var S5 = 230, cx = S5 / 2, cy = 112, R0 = 78, svg = svgEl('svg', { viewBox: '0 0 ' + S5 + ' 222', width: '100%', style: 'display:block;max-width:' + (size || 250) + 'px;margin:0 auto', role: 'img', 'aria-label': '五項能力雷達圖' });
    function pt(i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [cx + Math.cos(a) * R0 * v / 100, cy + Math.sin(a) * R0 * v / 100]; }
    [25, 50, 75, 100].forEach(function (v) { svg.appendChild(svgEl('polygon', { points: AX5.map(function (a, i) { return pt(i, v).join(','); }).join(' '), fill: 'none', stroke: 'rgba(150,200,200,' + (v === 100 ? 0.35 : 0.15) + ')', 'stroke-width': 1 })); });
    AX5.forEach(function (a, i) { var p = pt(i, 100), p2 = pt(i, 118); svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], stroke: 'rgba(150,200,200,.15)' })); svg.appendChild(svgEl('text', { x: p2[0], y: p2[1] + 4, 'text-anchor': 'middle', fill: '#cde', 'font-size': 11 }, a)); });
    lines.forEach(function (L) {
      if (!L.v || !L.v.some(function (x) { return x != null; })) return;
      svg.appendChild(svgEl('polygon', { points: AX5.map(function (a, i) { return pt(i, L.v[i] || 0).join(','); }).join(' '), fill: L.fill ? L.col : 'none', 'fill-opacity': 0.22, stroke: L.col, 'stroke-width': 2, 'stroke-dasharray': L.dash ? '4 3' : '' }));
      if (L.lab) AX5.forEach(function (a, i) { var v = L.v[i]; if (v == null) return; var lp = pt(i, Math.max(v - 18, 30)); svg.appendChild(svgEl('text', { x: lp[0], y: lp[1] + 4, 'text-anchor': 'middle', fill: '#eff', 'font-size': 10.5, 'font-family': 'ui-monospace,Menlo,monospace' }, v)); });
    });
    return svg;
  }
  function hmin(sec) { sec = sec || 0; return sec >= 3600 ? Math.floor(sec / 3600) + 'h ' + Math.round(sec % 3600 / 60) + 'm' : Math.round(sec / 60) + 'm'; }

  /* ================================================================ 全營 RUN REPORT（彩蛋管理頁，可以投影；Daniel 12/08） ================================================================ */
  /** rr：後端 eggStats().rr；回傳 { close } */
  function campBoard(rr) {
    css();
    var X = shell(), root = X.root;
    root.style.background = '#02080b'; root.style.overflow = 'auto'; root.style.touchAction = 'pan-y'; root.style.userSelect = 'text';
    var b = el('div', 'rf-board'); root.appendChild(b);
    if (!rr) { b.innerHTML = '<div class="t">ALL RUNS</div><div class="wait">還沒有資料</div>'; }
    else {
      var fin = rr.fin || [], tot = 0; WN5.forEach(function (w) { tot += (rr.play || {})[w[1]] || 0; });
      b.innerHTML = '<div class="t">ALL RUNS · 全營 RUN REPORT</div><div class="who">' + esc(rr.camp || '') + '</div>' +
        '<div class="hero"><div><b>' + (rr.n || 0) + '</b><span>走進隱藏世界的人</span></div><div><b>' + fin.length + '</b><span>浮上地面</span></div><div><b>' + (tot ? hmin(tot) : '—') + '</b><span>平均遊玩時間</span></div></div>' +
        '<div class="cols"><div class="col1"><h4>全營平均（0–100）</h4></div><div class="col2"><h4>各世界平均時間</h4><div class="bars"></div><h4>走到哪裡</h4><div class="reach"></div></div><div class="col3"><h4>浮上來的順序</h4><ol class="rank"></ol></div></div>' +
        '<div class="acts"><button type="button" class="rf-btn fs">⛶ 全螢幕</button><button type="button" class="rf-btn pri done">關閉</button></div>';
      b.querySelector('.col1').appendChild(radarSvg([{ v: rr.avg || [], col: '#3fa8c0', fill: true, lab: true }], 330));
      var mx = 1; WN5.forEach(function (w) { mx = Math.max(mx, (rr.play || {})[w[1]] || 0); });
      b.querySelector('.bars').innerHTML = WN5.map(function (w) { var v = (rr.play || {})[w[1]] || 0; return '<div class="br"><span>' + w[0] + '</span><i style="width:' + Math.round(v / mx * 100) + '%"></i><em>' + (v ? hmin(v) : '—') + '</em></div>'; }).join('');
      var RN = ['星辰', '中世紀', '工業', '科技', '虛無之地', '浮上地面'], r0 = (rr.reach || [])[0] || 1;
      b.querySelector('.reach').innerHTML = RN.map(function (n, i) { var v = (rr.reach || [])[i] || 0; return '<div class="br"><span>' + n + '</span><i class="g" style="width:' + Math.round(v / r0 * 100) + '%"></i><em>' + v + ' 人</em></div>'; }).join('');
      b.querySelector('.rank').innerHTML = fin.length ? fin.map(function (x) { return '<li' + (x.rank <= 3 ? ' class="top"' : '') + '><b>#' + x.rank + '</b><span>' + esc(x.name || '—') + (x.kind === 'worker' ? '<i>工作人員</i>' : '') + '</span><em>' + (x.play ? hmin(x.play) : '') + '</em></li>'; }).join('') : '<li class="none">還沒有人浮上來</li>';
      b.querySelector('.fs').onclick = function () { try { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen(); } catch (e) {} };
      b.querySelector('.done').onclick = function () { close(); };
    }
    function close() { try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} X.kill(); }
    X.on(window, 'keydown', function (e) { if (e.key === 'Escape' && !document.fullscreenElement) close(); });
    return { close: close };
  }

  /* ================================================================ 分享卡：RUN REPORT 存成一張圖（Daniel 12/08） ================================================================ */
  /** r：puzzle.seam 的 report；回傳 Promise<Blob>（1080×1350 PNG） */
  function shareBlob(r) {
    var W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), MONO = 'ui-monospace,Menlo,Consolas,monospace', SANS = 'system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif';
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#02141a'); bg.addColorStop(1, '#010507'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(80,255,230,.035)'; for (var y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
    g.strokeStyle = 'rgba(80,255,230,.5)'; g.lineWidth = 3; g.strokeRect(40, 40, W - 80, H - 80);
    function tx(t, x, y, f, col, al) { g.font = f; g.fillStyle = col; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); }
    tx('RUN REPORT', 90, 140, '500 30px ' + MONO, '#5fd'); tx('HIDDEN WORLD', W - 90, 140, '500 26px ' + MONO, '#3a8', 'right');
    tx((r.name || '') + ' · ' + (r.role || ''), 90, 210, '600 52px ' + SANS, '#eff');
    var play = r.play || {}, tot = 0; Object.keys(play).forEach(function (k) { tot += play[k] || 0; });
    var mid = r.stage >= 9 && r.rank ? ['#' + r.rank, (r.kind === 'root' ? '預覽' : '全營') + '第 ' + r.rank + ' 位浮上來'] : [(r.prog || 0) + '%', '走到' + (r.at || '')];
    [[tot ? hmin(tot) : '—', '實際遊玩時間'], mid, [String(r.errTot || 0), '全部關卡出錯次數']].forEach(function (h, i) {
      var x = 90 + i * 310; g.fillStyle = 'rgba(80,255,230,.5)'; g.fillRect(x, 260, 5, 120);
      tx(h[0], x + 26, 335, '700 64px ' + MONO, '#eff'); tx(h[1], x + 26, 375, '28px ' + SANS, '#8aa');
    });
    // 五角圖
    var cx = 330, cy = 720, R0 = 210, me = r.ax || [], av = r.avg || [];
    function pt(i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [cx + Math.cos(a) * R0 * v / 100, cy + Math.sin(a) * R0 * v / 100]; }
    function poly(vs, stroke, fill, dash) { g.beginPath(); AX5.forEach(function (a, i) { var p = pt(i, vs[i] || 0); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 4; g.stroke(); g.setLineDash([]); }
    [25, 50, 75, 100].forEach(function (v) { g.beginPath(); AX5.forEach(function (a, i) { var p = pt(i, v); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.strokeStyle = 'rgba(150,200,200,' + (v === 100 ? 0.35 : 0.14) + ')'; g.lineWidth = 2; g.stroke(); });
    AX5.forEach(function (a, i) { var p = pt(i, 122); tx(a, p[0], p[1] + 12, '30px ' + SANS, '#cde', 'center'); });
    if (av.some(function (v) { return v != null; })) poly(av, '#3fa8c0', null, [12, 9]);
    poly(me, '#c4922a', 'rgba(196,146,42,.25)');
    AX5.forEach(function (a, i) { if (me[i] == null) return; var p = pt(i, me[i]); g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.fillStyle = '#c4922a'; g.fill(); });
    g.fillStyle = '#c4922a'; g.fillRect(110, 1010, 40, 5); tx(r.name || '你', 162, 1022, '26px ' + SANS, '#cde');
    g.strokeStyle = '#3fa8c0'; g.setLineDash([12, 9]); g.lineWidth = 5; g.beginPath(); g.moveTo(330, 1012); g.lineTo(370, 1012); g.stroke(); g.setLineDash([]); tx('全營平均', 382, 1022, '26px ' + SANS, '#cde');
    // 各世界時間
    tx('各世界花的時間', 640, 500, '30px ' + SANS, '#9cc');
    var mx = 1; WN5.forEach(function (w) { mx = Math.max(mx, play[w[1]] || 0); });
    WN5.forEach(function (w, i) {
      var y = 560 + i * 92, v = play[w[1]] || 0;
      tx(w[0], 640, y + 30, '30px ' + SANS, '#cde');
      g.fillStyle = 'rgba(63,168,192,.2)'; g.fillRect(760, y + 6, 220, 32); g.fillStyle = '#3fa8c0'; g.fillRect(760, y + 6, 220 * v / mx, 32);
      tx(v ? hmin(v) : '—', 980, y + 72, '24px ' + MONO, '#8aa', 'right');
    });
    tx(r.camp ? r.camp : '', 90, 1180, '30px ' + SANS, '#9bb');
    tx('© 2026 Daniel GUO · 營隊互動系統', 90, 1240, '26px ' + MONO, '#d9b765');
    tx('system.id (none)', W - 90, 1240, '24px ' + MONO, '#3a8', 'right');
    return new Promise(function (res) { if (c.toBlob) c.toBlob(function (b) { res(b); }, 'image/png'); else res(null); });
  }
  /** 分享卡的畫面：先給看圖，再選分享（手機）或存下來 */
  function shareCard(r) {
    var X = shell(), root = X.root; root.style.background = 'rgba(0,0,0,.9)';
    var b = el('div', 'rf-share', '<div class="wait">產生分享卡…</div>'); root.appendChild(b);
    var url = null;
    function close() { if (url) URL.revokeObjectURL(url); X.kill(); }
    shareBlob(r).then(function (blob) {
      if (!blob) { b.innerHTML = '<div class="wait">這台裝置不能產生圖片</div><div class="acts"><button type="button" class="rf-btn pri done">關閉</button></div>'; b.querySelector('.done').onclick = close; return; }
      url = URL.createObjectURL(blob);
      var file = null; try { file = new File([blob], 'run-report.png', { type: 'image/png' }); } catch (e) {}
      var canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
      b.innerHTML = '<img alt="RUN REPORT 分享卡" src="' + url + '"><div class="hint">' + (canShare ? '按「分享」傳給朋友，或長按圖片存下來' : '按「存成圖片」，或長按圖片存下來') + '</div><div class="acts">' +
        (canShare ? '<button type="button" class="rf-btn pri sh">分享</button>' : '') + '<a class="rf-btn dl" download="run-report.png" href="' + url + '">存成圖片</a><button type="button" class="rf-btn done">關閉</button></div>';
      var sh = b.querySelector('.sh'); if (sh) sh.onclick = function () { navigator.share({ files: [file], title: 'RUN REPORT' }).catch(function () {}); };
      b.querySelector('.done').onclick = close;
    });
    return { close: close };
  }

  /* ================================================================ qrcode()：像 QR code、其實不是（Apple 換機那顆粒子球；Daniel 12/08） ================================================================ */
  /**
   * 黑底綠色的粒子球：點亮哪些點由 code 決定（同一個碼長得一樣、不同的碼看得出不一樣），外圈像條碼、三個角像 QR 的定位框。
   * 掃描／驗證之後再設計（GUO 最後一步現場拿碼）；qrcode.bits(code) 先給出它的點陣。
   * opt = { size（CSS px，預設 260）, label（下方文字，預設顯示 code；false 不顯示） }；回傳 { el, code, stop() }
   */
  function qrSeed(str) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return [h1 >>> 0, h2 >>> 0]; }
  function qrRand(code) { var s = qrSeed(String(code)), a = s[0] || 1, b = s[1] || 7; return function () { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; b = (b + 0x6D2B79F5) | 0; return (((a >>> 0) ^ (b >>> 0)) >>> 0) / 4294967296; }; }
  var QR_N = 640, QR_RING = 72;
  function qrBits(code) { var rnd = qrRand(code), dots = [], ring = []; for (var i = 0; i < QR_N; i++) dots.push(rnd() < 0.42 ? 1 : 0); for (var j = 0; j < QR_RING; j++) ring.push(rnd() < 0.5 ? 1 : 0); return { dots: dots, ring: ring }; }
  function qrcode(code, opt) {
    opt = opt || {}; code = String(code == null ? '' : code);
    var size = opt.size || 260, wrap = el('div', 'rf-qr'), cv = document.createElement('canvas'), g = cv.getContext('2d'), DPR = Math.min(2, window.devicePixelRatio || 1);
    wrap.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;gap:8px;background:#000;padding:14px;border-radius:14px;border:1px solid #143a32';
    cv.width = cv.height = size * DPR; cv.style.width = cv.style.height = size + 'px'; g.scale(DPR, DPR); wrap.appendChild(cv);
    if (opt.label !== false) { var lb = el('div'); lb.style.cssText = 'font:12px ui-monospace,Menlo,monospace;color:#5fd;letter-spacing:.18em'; lb.textContent = opt.label || code; wrap.appendChild(lb); }
    var B = qrBits(code), P = [], GA = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < QR_N; i++) { var y = 1 - (i + 0.5) / QR_N * 2, r = Math.sqrt(1 - y * y), th = GA * i; P.push([Math.cos(th) * r, y, Math.sin(th) * r, B.dots[i]]); }
    var on = true, t0 = performance.now(), C = size / 2, R = size * 0.3;
    function corner(x, y, s, dx, dy) { g.beginPath(); g.moveTo(x + dx * s, y); g.lineTo(x, y); g.lineTo(x, y + dy * s); g.stroke(); }
    function finder(x, y, s) { g.strokeRect(x, y, s, s); g.fillRect(x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4); }
    function frame(now) {
      if (!on || !wrap.isConnected && now - t0 > 1000) { on = false; return; }
      var t = (now - t0) / 1000, ay = t * (RED ? 0.15 : 0.5), ax = 0.42, ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax);
      g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
      var glow = g.createRadialGradient(C, C, R * 0.2, C, C, R * 1.5); glow.addColorStop(0, 'rgba(40,255,170,.12)'); glow.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = glow; g.fillRect(0, 0, size, size);
      for (var i = 0; i < P.length; i++) {
        var p = P[i], x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca, y = p[1] * cb - z * sb; z = p[1] * sb + z * cb;
        var d = (z + 1) / 2, px = C + x * R, py = C + y * R;
        if (p[3]) { g.fillStyle = 'rgba(80,255,190,' + (0.25 + 0.75 * d).toFixed(3) + ')'; g.beginPath(); g.arc(px, py, 0.8 + 1.9 * d, 0, 7); g.fill(); }
        else if (d > 0.45) { g.fillStyle = 'rgba(40,120,100,' + (0.12 + 0.25 * d).toFixed(3) + ')'; g.fillRect(px - 0.6, py - 0.6, 1.2, 1.2); }
      }
      // 外圈：像條碼的一圈（慢慢反轉）
      var RR = R * 1.32; g.lineWidth = size * 0.022; g.lineCap = 'butt';
      for (var j = 0; j < QR_RING; j++) { if (!B.ring[j]) continue; var a0 = j / QR_RING * Math.PI * 2 - t * 0.12; g.strokeStyle = 'rgba(80,255,190,' + (0.55 + 0.35 * Math.sin(t * 2 + j)).toFixed(3) + ')'; g.beginPath(); g.arc(C, C, RR, a0, a0 + Math.PI * 2 / QR_RING * 0.72); g.stroke(); }
      // 三個角：QR 的定位框（其實只是裝飾）
      g.strokeStyle = '#5fd'; g.fillStyle = '#5fd'; g.lineWidth = 2; var fs = size * 0.09, m = size * 0.05;
      finder(m, m, fs); finder(size - m - fs, m, fs); finder(m, size - m - fs, fs);
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(80,255,220,.5)'; corner(size - m, size - m, fs * 0.6, -1, -1);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { el: wrap, code: code, stop: function () { on = false; } };
  }
  qrcode.bits = qrBits;

  return { seam: seam, surface: surface, loops: loops, campBoard: campBoard, shareCard: shareCard, shareBlob: shareBlob, qrcode: qrcode, phone: PHONE, _cur: function () { return cur; }, _surf: null };
})();
