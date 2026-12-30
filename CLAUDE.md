# 營隊互動系統（camp-interact）— 給 Claude 的架構地圖

先讀這份，需要細節再開對應檔案；不要整包重讀。回覆 Daniel 一律繁體中文、簡短、步驟在前。

**Daniel 的設計原則**：給玩家／學員看的畫面（前台、遊戲手機畫面、投影、紙本單、活動簡介卡片）不要一直用表情符號，標題、按鈕、提示用文字就好；配色跟整體風格一致，不要另外加突兀的顏色。管理端／關主後台不限。需要圖示時用 `core.js icon(name)`（線條 SVG，`ICON_PATHS`）。管理端／關主端也統一用線條圖示：圖示＋文字用 `iconText(name, 文字)`；賭場包用 `CS.it(host, name, 文字)`。

## 程式放在哪

| 位置 | 內容 |
| --- | --- |
| 這個 repo（GitHub Pages 根目錄） | **只有前端**：`*.html`、`assets/`、`games/`、`sw.js`、`manifest.webmanifest`、圖示。改前端走 PR。 |
| `/mnt/project-files/camp-interact/backend/*.gs` | 後端 Apps Script。**不在 repo**，Daniel 手動貼到 Apps Script 再「管理部署作業 → 新版本」。回覆要列「這次改了哪些 .gs」。 |
| `/mnt/project-files/camp-interact/test/` | 測試與本機預覽。`mock.js` 載入 `../backend`，`preview-server.js` 讀 `../frontend`。 |
| `/mnt/project-files/camp-interact/docs/開發者/` | 開發者文件（12/24 整理）：架構、部署流程、後端／前端模組、遊戲資源包、隱藏解謎（含答案，只放專案資料夾）、測試、慣例。從 `00-從這裡開始.md` 讀起。 |
| `/mnt/project-files/camp-interact/HANDOFF.md`、`README.md` | 交接紀錄（精簡版：目前狀態、待辦、時間線、最近幾段原文）與部署說明。10/22～12/24 完整原文在 `archive/HANDOFF-完整-1022至1224.md`。 |
| `/mnt/project-files/camp-interact/frontend/` | 前端的工作副本；**以 repo 為準**（repo 多了 `manifest.webmanifest`，`config.js` 已填正式網址）。在專案資料夾跑測試前先把 repo 的前端同步過去。 |
| `/mnt/project-files/camp-interact/registration-patch/` | 10/22 舊的報名系統修改，已合進 camp-system。**不要用**，以 camp-system／更新包為準。 |

交付規則：不覆蓋 `assets/config.js`（API_URL 是正式 /exec）、不給 zip、不動圖示 png。

## 整體架構

- Google 試算表當資料庫 ＋ Apps Script 後端 ＋ GitHub Pages 前端；部署在系統帳號 campmanager（和報名系統同帳號，但是**兩套獨立**的 Apps Script／網址）。
- **全域資料庫**＝Apps Script 綁定的試算表，活頁（`Config.gs` 的 `G`）：帳號、營隊、授權、邀請碼、通知、操作紀錄、備份、設定。
- **營隊資料庫**＝每個營隊一份試算表（ID 記在「營隊」活頁），活頁（`C`）：`_meta _ops _pkglog _pages _blocks _history _snapshots _templates _locks _handoffs _events _eventuser _instances _pkgstate _migrations _data`。所有 Package 資料都在 `_data`（pkg, coll, id, version, data JSON…），用 `pkgList_/pkgRow_` 讀。
- 雲端硬碟：備份資料夾「營隊互動系統備份」（`Backup.gs`）、上傳根目錄「營隊互動系統檔案/營隊名（ID）」（`Registry.gs pkgUpload`，ID 存在設定 `uploadRootId`）。
- 遊戲密鑰金鑰在指令碼屬性 `gamekey_營隊ID`。
- 和報名系統（camp-system）用串接金鑰連：每小時拉名單（`Bridge.gs`），學員從報名系統學員專區帶 5 分鐘入場券進來。

## 前端 → 後端呼叫

- `core.js api(fn, ...args)`：POST `text/plain` 到 `INTERACT_CONFIG.API_URL`，body `{fn, args}`，回 `{ok, result|error}`。「系統忙碌中」自動重試 4 次。請求逾時 `API_TIMEOUT_`（讀取 60 秒、op 170 秒、上傳不限），逾時當 NET 錯誤重試。
- 錯誤：後端程式錯誤回「代碼 E…」（`WebApp.gs publicError_`）；前端沒接住的錯誤由 `core.js` 的 `error`／`unhandledrejection` 處理：後端說明直接提示、NET 不提示、程式錯誤提示「畫面出了點問題」＋存 `ia_errs`（`IA.errors()`）＋回報 `clientError`（代碼 F…，一頁最多 3 筆）。兩種都在管理端「操作紀錄 → 最近的系統錯誤」（只有系統終端）。
- `WebApp.gs api_()` 是**白名單**；新增後端 API 一定要加進去。讀取各有函式；**所有寫入只走 `op`**（`core.js op(kind, o)` → `Ops.gs`：operation_id 去重、階段代碼 `OP_STAGES`、版本檢查、權限在後端）。
- 唯讀 API（`READ_FNS_`：frontBoot、frontLive、campPublicInfo、workerDepts）走 `Util.gs` 快取（CacheService 存原始表格 60 秒，任何寫入換世代）。唯讀中要寫入會丟 RETRY 改一般模式重跑。
- 前台打開：`frontBoot(..., {live:true})` 一次拿發布快照＋所有動態區塊；之後 `frontLive` 50–70 秒更新。
- 遊戲：`sync / gameSubmit / gameInbox / gameMe / gameSign / gameMaster / gameHandoff / gameHandoffUse`（`Sync.gs`）。

## 前端檔案

| 檔案 | 角色 |
| --- | --- |
| `index.html` | 編輯者登入、邀請碼註冊；註冊 sw.js |
| `camps.html` + `assets/camps.js` | 我的營隊、建立營隊、報名後台連線 |
| `admin.html?c=` + `assets/admin.js` | 管理端外殼：總覽、成員、警示通知、操作紀錄、營隊設定與備份 |
| `assets/editor.js` | 兩端頁面編輯器（頁面樹／區塊／手機預覽、編輯鎖、儲存、發布） |
| `assets/pkgadmin.js`（最大，~2700 行） | 各 Package 管理畫面（人員、流程與活動、遊戲資源包分頁、計分、緊急、課程、Package 管理） |
| `assets/fxadmin.js` | 學員端動畫開關 |
| `app.html?c=&s=student\|worker[&preview=draft\|pub]` + `assets/app.js` | 前台：登入、boot、即時更新、離線顯示上次資料；再打開先畫上次存的內容（`S.quick`），伺服器回來內容一樣就不重畫；`puzzle.js`／`rift.js` 不在 HTML 裡，營隊有開解謎（boot 的 `ext.people.puzzle`）才由 `pzLoad()` 載入 |
| `assets/render.js` | 前台區塊與 Package 畫面（`Front`／`VIEWS`），前台與編輯器預覽共用；遊戲按鈕 `gameBtn` |
| `assets/core.js` | 共用：api、op、彈窗、圖示、gameSync／gameSubmit 離線佇列（localStorage `ia_gsq`） |
| `assets/staff.js` | 編輯者頁面共用（登入狀態等） |
| `assets/richtext.js` | 格式文字 `RT`（和報名系統信件編輯器同語法） |
| `game.html?c=&g=&a=&s=` + `assets/game.js` | 遊戲載入頁：提供 `host`、下載資源包到 Cache Storage（`ia-game-<id>`）、測試模式、關主通行碼、QR 掃描 |
| `bench.html?c=` + `assets/bench.js` | 遊戲測試台（編輯者用）：一頁用 iframe 同時開關主、玩家 1～3 位（可選小隊）、投影。選資源包會自動建立活動「測試台：包名」（舊的「🧪 測試台：」也認得）、連上、開測試模式；玩家格網址 `as=player&vp=p1&sq=1&dev=p1`，用後端虛擬玩家身分（`Sync.gs gameAs_`，cid `v` 開頭），資料和關主同一個範圍 |
| `assets/config.js` | 後端 API 網址（不要改） |
| `assets/login.js`、`assets/admin-boot.js`、`assets/camps-boot.js` | 原本寫在 index／admin／camps.html 裡的程式（搬出來才能用內容安全政策） |
| `sw.js` | 離線打開：快取 `ia-shell-vN`（SHELL 清單；掃 QR 的 jsQR 放本地 `assets/jsqr.min.js`，iPhone 頁面打開就先載入）；網路優先、斷網用快取；網路 3 秒沒回來且有存就先用存的（`SLOW_MS`，之後 30 秒直接用存的、背景照樣更新）；不管 API 與 `games/` |

新增前端檔案要加進 `sw.js` 的 `SHELL`；改了 shell 結構記得把 `CACHE` 版本加一。

**內容安全政策（CSP）**：六個 HTML（bench.html 的 `frame-src 'self'`，其他五個一樣） 的 `<meta http-equiv="Content-Security-Policy">` 不允許頁面內的 `<script>…</script>` 與 `onclick=` 屬性（程式一律放 `assets/*.js`、事件用 `h()` 的 `onclick: fn`）。要連新的外部網域（API、CDN、iframe）要同時改每個 HTML 的 CSP。

## 後端 .gs

| 檔案 | 負責 |
| --- | --- |
| `Config.gs` | 全域設定、活頁與欄位定義（`G`/`C`）、權限、角色、操作代碼 |
| `Util.gs` | 試算表讀寫（`T_`, `tAppend_`…）、快取、雜湊、時間 |
| `Auth.gs` | 編輯者登入、工作人員登入（姓名＋股別＋通行碼） |
| `Ops.gs` | `op` 唯一寫入入口、操作紀錄、清理 |
| `Camps.gs` | 建立／設定／結束營隊、`campDb_`、營期判斷、驗收日程 |
| `Members.gs` | 角色、權限、邀請碼、營期鎖 |
| `Pages.gs` | 頁面與區塊、歷史、發布快照、模板 |
| `Locks.gs` | 編輯鎖、心跳、交接 |
| `Events.gs` / `Notify.gs` | 警示 / 通知中心 |
| `Registry.gs` | Package 資源庫、安裝、更新與遷移、故障隔離 `isolate_`、`pkgCtx_`、驗收標記 `rhTag_`、上傳 |
| `Backup.gs` | 整庫備份與復原 |
| `Bridge.gs` | 報名系統串接、學員登入 |
| `Front.gs` | 前台讀取 `frontBoot/frontLive`、前台送出、`viewer_`（小隊以人員名單為準） |
| `Sync.gs` | 遊戲同步頻道（`sqN` / `w-` / `in-`）、收件、密鑰、關主、測試模式範圍、交接碼 |
| `Pkg_people.gs` | 人員與分隊、工作分配；工作人員帶的小隊 `workerSquads_`（`squads` 管理端指定＋`regSquads` 報名後台），小隊「編輯」直接挑隨輔（`squad.save` 的 `leaders`） |
| `Pkg_schedule.gs` | 營期流程與活動、快速展延、驗收流程、活動連遊戲（`data.game`）、遊戲入口 view；工作人員端活動列表／遊戲入口看 `actWorkerShow_`（測試台一律不列、`workerHide`） |
| `Pkg_studentflow.gs` | 學員行程 |
| `Pkg_emergency.gs` | 緊急應變與夜間模式 |
| `Pkg_courses.gs` | 課程簡介 |
| `Pkg_scoreboard.gs` | 團隊計分（遊戲上傳分數 `game.stage` → Game `gx<活動>`） |
| `WebApp.gs` | `doPost`、API 白名單、壓測 API |
| `Setup.gs` | `setupSystem`（補欄位、升級營隊庫）、每天／每小時工作 |

## 遊戲資源包 `games/`

- `games/index.json` 列出資源包；每包一個資料夾：`manifest.json`（id, version, entry, css, files, data, config）＋ `game.js`（`CampGame.register({mount(el, host)})`）＋ `README.md`（必要）＋素材。
- 遊戲只透過 `host` 溝通（me、data、ch、scope、save/load、sync、submit、inbox、score、scan、time、mode…），完整說明見 `games/README.md`。
- **改資源包任何檔案都要把 `version` 加一（manifest 和 index.json 一起）**，手機才會重新下載。
- `fogmap`（霧之校園，v0.6.x）：密鑰在手機上算（cyrb53），小隊頻道只用來補齊進度；有「2027 清大定向越野」預設；說明見 `games/fogmap/README.md`。
- 2027 測試包：`labescape`（密室級聯封鎖）、`factions`（雙陣營 RPG）、`horserace`（賭馬，不計分）。`godsrise`（阿匹居 RPG demo，照郭老師建議書，內容暫定，**答案不放進資源包**）：八家族／神明圖鑑／上古神諭卡（每隊 3 張序號、兩層提示）；工作人員畫面分關主／隊輔／控場三頁，控場用 `host.stage('ctrl')` 管階段（第一天／第二天第零關、築牆、攻防）、陣營分配、揭曉、神的低語；第二天塔防：關主計時算聖輝 → 防守自己主塔或攻擊對方，敵方試煉倍數／反噬，隊輔登記天賜詛咒，紀錄在 `w-tower`。新遊戲優先用 `host.key`／`host.scoreSafe`／`host.fx`／`host.every`（host.api 2）。
- 主持人控場包（host.api 3）：`quiz`（搶答問答，計分）、`buzzer`（搶答鈴，計分）、`vote`（即時投票，不計分）。都用 `host.stage(name)`（主持人寫狀態、手機 peek 跟著走，自動備份到收件 `w-名稱`）＋`host.at(伺服器時間, fn)`；統計是全域純函式（`qzTally`／`bzOrder`／`vtTally`），`test/loadtest-games.js` 直接載入。
- 遊戲頁共用：左下角連線提示 `gameNetPill`（離線／`gameSync.fails>=2`／`host.pending()`）、`GameFx`（fireworks／rain／countdown／float／typewriter／spotlight／sound）、`gameSync` 失敗退避（最多 30 秒）＋`online` 事件馬上補。
- 計分自動連動：manifest `scoring: true`（或活動「計分」開關）→ `Pkg_scoreboard.gs sbLinkAct_` 自動建／改名／移除 Game `gx<活動>`（測試 `-tN`）；活動的 save/delete/game/gameTest/reveal 都會呼叫。
- 遊戲頁（game.js）：編輯者有 `ia_token` 就直接用（side `staff`；關主連結＝關主、其他＝試玩，返回鍵回管理端）；有計分的遊戲上方有「🏆 分數」（`gameBoard` 唯讀 API）、`view=board` 投影分數榜；`view=show/board` 右上角工具列（主持人畫面／全螢幕／結束投影）。

## 測試（在 `/mnt/project-files/camp-interact/` 下跑）

```
node test/all.js /home/user/camp-interact         # 一鍵：前端檢查＋run.js＋瀏覽器冒煙（browser、36、25、60、63），複製到暫存資料夾跑，不動共用的 frontend/；--quick 不開瀏覽器
node test/run.js                                  # 後端情境測試（數百項，分段）
node test/preview-server.js 8791 > /tmp/p.log &   # 本機預覽：leader@example.com / leader1234、工作人員通行碼 camp2026、學員 /demo-student
node test/browserN.js 8791 /tmp /tmp/p.log        # 瀏覽器實測（Playwright），每支前重開預覽
REG_DIR=../camp-system node test/e2e-bridge.js    # 跨系統
node test/loadtest.js <exec> <營隊ID> <Email>     # 正式環境壓測
```

- browserN 主題：13 展延／驗收、14 六點修正、18–24 遊戲（18 寫死埠 8799；20 要獨立的預覽伺服器）、22 掃描、23 捷徑交接、24 工作人員遊戲入口、25 離線打開（sw.js）、31 計分自動連動＋密室、32 RPG、33 賭馬、34 投影工具列＋遊戲裡的分數榜＋編輯者開遊戲、36 CSP、37 共編接手、38 問答／搶答鈴／投票＋連線提示、39 遊戲測試台、42–44 隱藏解謎（田園、中世紀）、45 隱藏解謎工業前半（三環、轉盤、水晶摩斯）、60 手機端更快（先畫上次內容、解謎按需載入、遊戲再打開不等伺服器、網路慢用存的網頁）、62 管理端編輯舒適度（編輯鎖自動放開／接手、中文選字 Enter、視窗 Esc）、63 錯誤處理＋全站點一遍沒有程式錯誤、64 營期流程匯出 PDF、65 小隊直接指定隨輔＋工作人員端以帶的小隊為主、66 阿匹居 RPG demo（godsrise：神諭卡、圖鑑、陣營鑰匙、第二天計時聖輝＋防守／攻擊、天賜詛咒）、69 工作人員端可見活動（管理端「工作人員看得到」開關、測試台一律不列）。
- **前端自動檢查** `.github/check.js`（repo 裡，GitHub Actions `前端檢查` 每個 PR 跑；本機 `node .github/check.js origin/main`）：JS 語法、JSON、HTML 的 CSP／頁內程式／引用檔案、sw.js SHELL、config.js 是正式網址、資源包 id／版本一致；和 main 比：改了資源包沒加版本、SHELL 改了沒換 CACHE 都會擋。
- 瀏覽器測試受實際時間影響：深夜跑 browser5/9/11/13 可能失敗，屬已知現象。
- 改完要跑相關 browserN ＋ `run.js`，並在 HANDOFF.md 加一段（日期、改了什麼、測試數、這次改的 .gs）。
