# Tasks — VibeBGM (BGM Studio)

本檔是後續 AI Agent / 開發者的 execution backlog。歷史開發記錄(功能完成細節、驗收證據)在 [task.md](task.md),兩檔並存:`task.md` 是 prototype 階段的開發日誌(唯讀參考),本檔是接下來的任務板。

狀態:`TODO` / `READY`(可直接開工)/ `BLOCKED` / `IN PROGRESS` / `DONE`

---

## Migration / Initialization

### M1. Prototype 遷移進 Git repository — DONE(2026-08-09)
- 自 `BGM音樂生成器設計.zip` 遷移全部產品檔案(252 檔,約 20.5MB);排除開發暫存 `uploads/`(32MB)、`screenshots/`、`.thumbnail`(程式碼零引用,已驗證)。
- 驗證:selftest **81/81 ALL GREEN**(engine v5.1.0)、UI 煙霧測試通過、Live 播放啟動正常、無水平溢出、CDN 依賴可達。
- Template 治理結構保留:AGENTS.md(Section 0 已填)、tasks.md(本檔)、.gitignore。

---

## Bugs / Immediate Fixes

### B1. 播放時 React「Maximum update depth exceeded」警告 — DONE(未重現,2026-12-23)
- **Result:** 在 CI 的 headless Chromium 用 Live 引擎播放 8 秒再停止,三種情境(預設、開啟桌寵+視覺檢視器+全域監看、手機寬 390px)console 都是零 error,警告已不再出現(推測被 8 月之後的改動消掉)。沒有改 `app.jsx`。
- **Guard:** `tests/play.spec.js` 留在 CI(selftest workflow 的 "Run playback smoke test"),之後任何播放時的 console error 都會讓 CI 失敗。若在真機上仍看到警告,記下瀏覽器與操作步驟,加進這支測試再修。

- **Why:** development build 下每次播放觸發 2 則 console error 警告;換 production React 前這會被 CI 的「console 零錯誤」檢查抓到(目前 selftest 模式下不觸發播放所以 CI 過)。潛在效能損耗(某 useEffect 高頻 setState)。
- **Current state:** 載入時無警告;點「▶ 播放」(Live)後出現 2 則。功能不受影響(播放正常)。
- **Scope:** 找出高頻 setState 的 useEffect(可疑處:播放進度/視覺化狀態同步,`app.jsx`),修依賴陣列或改 ref/rAF。
- **Risks:** 動 `app.jsx` 狀態流可能影響 UI 行為;golden 不受影響(播放層)。
- **Acceptance:** 播放/停止/切引擎過程 console 零 error;selftest 仍 81/81。

### B2. CI selftest 從未真正執行(`serve` clean-urls 丟掉 query string)— DONE(2026-08-09)
- **Symptom:** CI 兩次失敗於 `waitForFunction timeout`(170s、900s)。
- **False lead:** 起初判為「CI 太慢」,把上限從 170s 拉到 900s —— 只是把失敗從 3 分鐘拖成 15 分鐘。
- **真因:** workflow 用 `npx serve`,其 `cleanUrls` 預設開啟,對 `/index.html?selftest=1` 回 **301 → `/index`,並丟棄 query string**。瀏覽器最終停在沒有 `?selftest=1` 的網址,而 `selftest.js` 首行就是 `if (!/[?&]selftest=1/.test(location.search)) return;` → **自測從未啟動**,`window.__selftest` 永遠不會出現。此 workflow 是隨 prototype 一起帶進來的,在本 repo 從未驗證過。
- **證據:** CI 探針顯示主執行緒全程空閒(evaluate 延遲 2–4ms)、`runTests` 從未被呼叫;直接呼叫 `runTests()` 在 CI 只要 **38 秒**就回傳 71/71。本機 `curl` 重現:`GET /index.html?selftest=1 → 301 Location: /index`。
- **Fix:** spec 改請求根路徑 `/?selftest=1`(不會被重導),並加上 fail-fast 斷言 —— 若 query 遺失立即以可讀訊息失敗,而非空等到 timeout。保留 900s 上限(`SELFTEST_TIMEOUT_MS` 可覆寫)與 30s 心跳;workflow 加 `timeout-minutes: 30`、明確安裝 `wait-on`。
- **Verified:** 本機以 **CI 完全相同的 `npx serve`** 實跑 spec → **81/81 passed(49s)**;另驗證 CPU 降速 6 倍仍 81/81(89s)。

---

## Deployment / Infrastructure

### D1. GitHub Pages 部署 — READY(高優先,下一步首選)
- **Goal:** 把 app 部署到 GitHub Pages,取得公開網址。
- **Why:** 產品已可用(selftest 全綠),部署後才能真機/手機實測與分享;`DEPLOYMENT_TARGET: GitHub Pages`。
- **Current state:** 架構完全相容 — 純靜態、無建置、資產全相對路徑(`samples/…`、`pets/…`、`studio/…`),無 SPA routing、無 server 需求。repo 約 21MB(遠低於 Pages 1GB 上限);React CDN 有 SRI。
- **Suggested approach:** repo Settings → Pages → Deploy from branch(main / root)即可,無需 build workflow。或加一個 `actions/deploy-pages` workflow。部署後驗證:HTTPS 下 AudioContext、取樣包 fetch、`?selftest=1` 線上跑一輪。
- **Dependencies:** migration PR 合併進 main。
- **Risks:** 幾乎無;唯 CDN(unpkg)離線時 app 不可用(見 T2)。
- **Acceptance:** 公開網址可開、可生成可匯出、線上 selftest 全綠。

### D2. `server/` AI 代理部署(可選)— TODO
- **Goal:** 三選一部署 AI 提示代理(Cloudflare Worker 建議),讓「AI 智慧」模式開箱可用。
- **Why:** 目前 AI 模式需使用者自備金鑰;代理讓金鑰留在伺服器。關鍵字模式已可用,故非必要。
- **Dependencies:** 需要 Anthropic API 金鑰與帳號決策(涉及費用,**需使用者決定**)。
- **Acceptance:** 前端「後端代理」貼上端點即可用;金鑰不進前端。

---

## Architecture / Refactoring

> 現況評估:架構品質**遠高於**一般 prototype(分層清楚、決定論、回歸防線、81 自測)。無急迫 refactor。以下依「不做的未來成本」排序,均為中低優先。

### R-A. 生產建置管線(預編譯 JSX + 自帶依賴)— TODO
- **Why(不做的成本):** 瀏覽器端 Babel 每次載入即時轉譯 ~150KB JSX(行動裝置首載慢數秒);React development build 體積大且慢;unpkg 斷線/被牆 = app 全掛。這是唯一「上線品質」等級的架構工作。
- **Scope:** 引入最小建置(如 esbuild/Vite):預編譯 4 個 .jsx、釘 production React、自帶 lamejs(注意 LGPL)、產出仍是純靜態。**保持零後端**。
- **Preserve:** 所有 runtime 行為、golden hash、localStorage 鍵、`?selftest=1` 路徑。
- **Risks:** script 載入順序/全域物件依賴是隱式契約,打包時序錯會壞;需 CI 全綠 + golden 驗證。
- **Acceptance:** 部署版首載明顯變快、離線 CDN 依賴歸零、selftest 81/81、12 風格 golden 20/20。

### R-B. `app.jsx`(92KB)分檔 — TODO(僅在其成為開發瓶頸時)
- **Why(不做的成本):** 單檔 92KB 的主元件對後續功能開發是合併衝突與理解成本;但目前功能完整、改動頻率未知,先不動。
- **Note:** 若做 R-A(有了建置管線)後順勢以 ES modules 拆分,成本最低。不建議在無建置管線下拆(script 全域契約會更碎)。

### R-C. 離線算繪搬 Web Worker — TODO(原 roadmap 既有項)
- **Why(不做的成本):** HQ 算繪 ~0.4× 實時且佔主執行緒,長循環 UI 卡頓。使用者已在 roadmap 列為中期。
- **Risks:** OfflineAudioContext 於 Worker 的相容性、決定論驗證要全跑。

---

## Product Development(承接 task.md「執行順序總表」未完項)

- **P1. 文字提示→音樂(AI 模式收尾)** — TODO:關鍵字模式已完成;AI 模式決策記錄見 task.md #9(2026-06-25:傾向 Claude CLI 走訂閱額度;`server/` 代理已備)。需使用者定案走哪條路。
- **P2. 真實 .mid 匯出 + 匯出格式選項**(OGG/FLAC/AAC、bitrate)— 部分完成(2026-12-23):Studio 的「MIDI」按鈕下載標準 MIDI 檔(`studio/midi.js`,type 1、每個樂器一軌、鼓走 GM 第 10 軌、段落標記、自測 6b 會讀回驗證)。另有「FLAC」按鈕(`studio/flac.js`,純 JS 無依賴的無損 16-bit 編碼,ffmpeg 解碼位元相同,自測 6d 讀回驗證)。Studio 的 MP3 可選 128/192/256/320 kbps(記在 `bgm_mp3_kbps`)。2026-12-24:Studio 加「OGG」按鈕(Ogg Opus 約 160 kbps,`studio/ogg.js`:瀏覽器內建 WebCodecs Opus 編碼器壓縮、轉 48 kHz、自己封裝 Ogg 頁;沒有 Opus 編碼器的瀏覽器不顯示按鈕;自測 6e 與 `tests/ogg-export.spec.js` 驗證頁面 CRC、長度、可解碼)。AAC 仍 TODO。
- **P3. 對影片/命中點同步**(場景 marker 對齊)— 部分完成(2026-12-24):Live 速度列下方的「🎯 命中點對齊」輸入影片／遊戲事件時間(秒或 分:秒),列出每個點落在第幾小節第幾拍與誤差毫秒,並找出目前 BPM ±15% 內能讓所有點都在 25 ms 內對上拍(或小節開頭)的設定,點一下套用;計入風格／用途／心情種子對 BPM 的加減與播放速度(`sync.js`,`tests/hit-sync.spec.js` 在 CI 驗證)。Studio 速度列下方也有同一個面板(用 Studio 編曲的 BPM 與拍號;Studio 匯出的 WAV 從第 0 秒就是第 1 小節)。Live 面板的「💥 在這些拍加重音」把每個點最接近的拍(或小節開頭)記成 `hitBeats`,Live 引擎在那幾拍加大鼓+開鈸+拍手(加在 humanize 之後,其餘音符不變;改 BPM 時跟著拍子走;生成紀錄與分享連結一併帶走)。Studio 面板也能加,共用同一組 `hitBeats`,Studio 在那幾拍加大鼓+銅鈸(加在演奏的所有亂數之後,沒有重音時編曲計畫與輸出完全不變)。Live 面板在有重音時多一個「🥁 重音前加過門(Live)」勾選:每個重音的前一拍加四下漸強的小鼓(前一拍本身是重音或重音在第 0 拍時不加,不用亂數,其餘音符不變;存在 `hitFill`,分享連結帶走,`tests/hit-sync.spec.js` 驗證)。Studio 也支援(2026-12-24,同一個 `hitFill`;加在演奏的所有亂數之後,沒勾時編曲計畫與輸出完全不變)
- **P4. 歌曲結構編輯器 + A–B 循環 + piano-roll 手編** — 部分完成(2026-12-24):Live 速度列上方的「循環區段」可選從第幾小節到第幾小節;循環開著時先播到結束小節一次,之後只重複這幾個小節(進度條跟著走,換種子或 BPM 時保留小節數、超過曲長時自動縮短;循環關掉時照舊整首播完)。Live 的 WAV／MP3 匯出在有循環區段時算到結束小節為止(加殘響尾巴),WAV 的 `smpl` 循環點就是這段小節;批次匯出用每筆紀錄自己的區段。存在生成紀錄的 `liveLoop`,分享連結一併帶走(`share.js` 驗證),`tests/live-loop.spec.js` 在 CI 驗證排程與介面。Studio 原本就有依段落的循環區。結構編輯器與 piano-roll 仍 TODO
- **P5. 手動和弦進行/調式編輯** — 部分完成(2026-12-24):Live 參數區的「和弦進行(Live)」可輸入 `I V vi IV`、`ii7 V7 I` 或 `1 5 6 4`(每小節一個和弦循環,最多 16 個,七和弦用羅馬數字加 7;大小調仍由調式/音階決定),看不懂的字會列出且不套用;旋律與節奏仍是該種子的(`audio-engine.js` 的 `parseProgression`)。存在設定 `progression`,生成紀錄顯示 ♫ 標記,分享連結帶走(`share.js` 驗證,超過 80 字丟棄),`tests/progression.spec.js` 在 CI 驗證。Studio:旋律規則「進階」的和弦進行選單多了「✎ 自訂」,同樣的寫法(Studio 一律七和弦),存在 `melodyCustom.progressionText`、經 `melodyRules.progressionCustom` 進入編曲(與命名進行一樣不走種子變化;未使用時輸出不變)。調式(2026-12-24,Live):調性旁的「調式…」選單可選 Dorian、Mixolydian、Lydian、Phrygian,整首(和弦、旋律、低音)改用該調式音階;選回「調式…」回到自動,自動／大調／小調的輸出不變。存在 `mode`,分享連結只接受已知的調式(`share.js`),生成紀錄顯示調式名稱,`tests/progression.spec.js` 驗證。Studio 也支援(2026-12-24):選了調式時取代預設的音階(`settings.scale`),自動／大調／小調時 Studio 照舊用預設音階
- **P6. 參考曲匹配生成 + stem 分離** — TODO
- **P7. 完整專案存讀/瀏覽 + 預設收藏 + 鍵盤快捷 + 批次匯出** — 部分完成(2026-12-23):空白鍵播放／停止最後使用的引擎(Live 或 Studio),在輸入框與按鈕上不觸發;播放鍵滑過會顯示提示,`tests/keyboard.spec.js` 在 CI 驗證。生成紀錄可以搜尋(名稱、種子、BPM、調性等,多個字都要符合)與取名(展開一筆後在最上面的欄位輸入,Enter 儲存、Esc 取消、清空回到自動名稱;存在 `name` 欄位),也可加星號收藏(☆/★),「★ N」按鈕只顯示收藏,「清空」會保留收藏,超過 500 筆時也不會擠掉收藏;星號存在 `bgm_history` 的 `fav` 欄位,匯出／匯入一併帶走,`tests/history-favorites.spec.js` 在 CI 驗證。專案存讀可用生成紀錄的匯出／匯入(已存在)。按 ? 會打開快捷鍵一覽(Esc 關閉)。生成紀錄可加標籤(展開一筆後在名稱下面的欄位輸入 `#boss #夜景`,空白或逗號分開,最多 8 個,大小寫不同算同一個;存在 `tags` 欄位,匯出／匯入一併帶走,分享連結不帶),列上的標籤點一下就只看那個標籤,篩選列有「標籤」下拉(依使用次數排序),搜尋也能打 `#標籤`,`tests/history-favorites.spec.js` 第四個測試驗證。另有 R 鍵記錄新曲、D 鍵換一個種子(同樣在輸入框與按鈕上不觸發,按鈕滑過有提示,`tests/keyboard.spec.js` 第二個測試驗證)。生成紀錄每筆可「🔗 分享連結」:複製一個網址,`#bgm=` 後面帶這筆設定(只有參數、沒有音檔;引擎決定論,對方打開會聽到同一首),打開時只套用一次並清掉網址的 hash,壞掉或被改過的連結會被拒(`share.js` 逐欄檢查型別與已知選項),`tests/share-link.spec.js` 在 CI 驗證。需要 D1 部署後才能跨裝置分享。批次匯出(2026-12-24):生成紀錄列上方的「▤ WAV × N」把目前列出的 Live 紀錄(依列表順序,最多 12 筆,可先用搜尋／標籤／收藏篩選)離線算成 WAV,打包成一個 ZIP 下載(`zip.js`,不壓縮、UTF-8 檔名;每筆用 Live 引擎的副本算,不影響正在播放的曲子),`tests/batch-export.spec.js` 在 CI 讀回 ZIP 驗證。Studio 紀錄也一起匯出(2026-12-24:在 Studio 引擎的副本上用該筆的編曲、混音目標、響度、混音台、音色、強度、速度、段落重抽與循環區算繪,與套用該筆後按 Studio 的 WAV 匯出得到同一首(格式、長度、循環點相同,取樣只差離線算繪本身每次都有的幾十個 16-bit 單位以內);正在載入或播放的曲子不受影響,`tests/batch-export.spec.js` 第二個測試比對)
- **P8. 遊戲用 loop metadata**(樣本級循環點給 Unity/Unreal)— 部分完成(2026-12-23):Studio 匯出的 WAV 與分段匯出的 loop 檔都帶 `smpl` 循環點(2026-12-24 起 Live 的 WAV 匯出與批次匯出也帶:從第一個音開始一整個循環、不含殘響尾巴,依速度換算,`tests/batch-export.spec.js` 讀回驗證)(循環區或整首,依檔長換算,涵蓋 tape/tempo 變速),自測 6c 讀回驗證。Wwise/FMOD/取樣器可直接讀;Unity/Unreal 原生不讀 `smpl`,OGG 的 LOOPSTART/LOOPLENGTH 標籤待 P2 的 OGG 匯出一起做。
- **P9. 行動裝置優化與 PWA 離線安裝** — TODO(D1 部署後真機實測驅動)

---

## Testing / Quality

- **T1. CI 上線驗證** — DONE(2026-12-23):`.github/workflows/selftest.yml` 在 GitHub Actions 綠燈(PR #5:selftest 全過,加上 `tests/play.spec.js` 播放冒煙測試三種情境全過)。
- **T4. 響度表補上 LUFS 與 LRA** — DONE(2026-12-23):Studio 視覺檢視器的「響度表」原本只有 True Peak/RMS 並標「LUFS 待實作」。現在多一列整合 LUFS(BS.1770,刻度是目前混音目標或自訂目標),並顯示響度範圍 LRA 與短期響度最大值(EBU Tech 3342,`BGMQA.loudnessRange`,也寫進 AudioQA 的 `lra`/`shortTermMaxLufs`,品質面板多一列 LRA)。不改音樂輸出(整合 LUFS 的算法與數值不變)。自測:穩定音 ≈ 0 LU、10 dB 階梯 ≈ 10 LU。
- **T3. 盲測輪次持續** — TODO:`?abtest=1` 聽感驗收流程已建(task.md R8/R9 記錄),新音色/作曲改動後複測。

## Technical Debt

- **TD1. lamejs 無 SRI 且 CDN 載入**(LGPL 授權審視)— 併入 R-A。
- **TD2. React development build 上線** — 併入 R-A。
- **TD3. `check-samples.html` / `tests/melody-rules-test.html` 為開發工具頁**,無 CI 涵蓋 — 保持現狀即可,列入知識。
- **TD4. OneDrive 資料夾內的 repo**:雲端同步與 git 偶有鎖檔衝突;若遇 `.git` 鎖錯誤,考慮把 repo 移出 OneDrive 或排除同步。

## Future Ideas

- 使用者自訂風格範本 / 編曲範本編輯器(roadmap 長期項)
- 取樣包市集(社群 CC0 上傳)
- 影片時間軸自動配樂
- MixTarget 絕對 LUFS 對齊自動正規化(BS.1770 量測已在,正規化 UI 已於 v3.16 完成,絕對對齊細項見 task.md)

---

## Marketing

- **MKT1. Evidence-backed product marketing asset campaign** — DONE (2026-08-09): created a complete `showcase/` package with seven verified campaign assets, real UI proof, metadata, thumbnail, contact sheet, provenance, and passing contract/image QA reports.

## Done

- M1 — Prototype 遷移進 Git repository(見上)
- B2 — selftest spec timeout 修正(見上)
- B1 — 播放時的 React 警告已不再重現,改由 `tests/play.spec.js` 在 CI 守住(見上)
- T1 — CI 在 GitHub Actions 綠燈(見上)
