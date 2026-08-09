# AGENTS.md

This file is the shared collaboration contract for Codex, Claude Code, and human contributors.

---

## 0. Project Context

### Product

- **Project name:** VibeBGM(產品名 BGM Studio — 生成式背景音樂工作站)
- **Project goal:** 純瀏覽器、離線可用、種子決定論的程序化 BGM 產生器。不需後端、不需 AI 大模型、不需雲端,在瀏覽器產生可商用(royalty-free)背景音樂,支援 WAV/MP3/分軌/JSON 匯出。
- **Target users:** 自媒體創作者、直播主、遊戲/App 開發者、店面/Podcast 經營者 — 需要零版權風險背景音樂的人。
- **Core user flow:** 選風格(或文字描述)→ 調參數(BPM/情緒/密度/種子…)→ 生成試聽 → 匯出 WAV/MP3/分軌。
- **Current stage:** 功能完整的成熟 prototype(引擎 v5.1.0,selftest 81/81),已可用;尚未部署上線。

### Current Architecture

- **Tech stack:** 純靜態前端、**無建置步驟、無 npm 依賴**。React 18.3.1 UMD + @babel/standalone(瀏覽器端即時轉譯 JSX)+ lamejs(MP3),皆由 CDN 載入(React 有 SRI 釘版)。其餘約 24 個本地 JS/JSX 以 `<script>` 依序載入,以 `window.*` 全域物件互通(BGMEngine、BGMStudio、BGMQuality…)。
- **兩套引擎:**
  - **Live**(`audio-engine.js` → `BGMEngine`):Web Audio 即時排程合成,12 風格,快速試聽/素材重混。
  - **Studio**(`studio/` 17 模組 → `BGMStudio`):OfflineAudioContext 離線算繪,12 HQ 風格,分層管線 SongPlan → Composition(+Melody2/Arrange)→ Critics → Performance → Instruments(合成/真實取樣)→ Mix(6 匯流排+側鏈)→ Render → QA。
- **Data flow:** 全部參數 → 決定論種子(`mulberry32`)→ 符號層事件(beats)→ 秒層 perf → 算繪 buffer。符號層與訊號層分離:品質分析/回歸在符號層,免算繪。
- **Important subsystems:** 品質管線(`quality.js` 雙報告+Critics)、黃金種子回歸(`golden.js` + `golden-hashes.json`,12 風格×20 種子)、取樣庫(`samples.js` + `samples/` 34 包)、文字提示(`prompt.js` 關鍵字/AI 雙模式)、i18n 三語(`i18n.js`)、寵物吉祥物(`pet.jsx` + `pets/`)、視覺化(`viz-*.js`)。
- **External integrations:** 全部可選 — CDN(unpkg:React/Babel/lamejs、Google Fonts);AI 提示可接使用者自備金鑰或 `server/` 後端代理(Cloudflare/Vercel/Node 三選一,金鑰只存伺服器)。
- **Persistence:** 僅 `localStorage`(設定 `bgm_settings`、主題、語言、混音目標、黃金基準 `bgm_golden_baseline_<preset>`、歷史 `bgm_history`、寵物位置等)。無後端、無資料庫。
- **Boundaries:** 播放層(seek/速度/混音器/即時音色)永不進作曲層;composer 依 preset 分支互不干擾;golden hash 是跨版本回歸防線。

### Current Capabilities

- **Working(已驗證):** Live 12 風格生成/播放、Studio 12 HQ 風格離線算繪、品質雙報告+Critics、黃金回歸、WAV/MP3/分軌/JSON 匯出、素材重混、undo/redo、seek/變速、樂器替換、段落重生、自適應分層、段落序列、LUFS 正規化、真實取樣 34 包、三語 UI、4 主題、寵物、關鍵字文字提示。
- **Partial:** AI 文字提示(關鍵字模式完整;AI 模式需使用者自備金鑰或自行部署 `server/` 代理,UNVERIFIED)。
- **Missing(backlog 於 tasks.md):** 真 .mid 匯出、影片命中點同步、歌曲結構編輯器、和弦手編、專案存讀、部署上線。
- **Known limitations:** 離線算繪 ~0.4× 實時;MP3 依賴 CDN lamejs;瀏覽器端 Babel 轉譯(生產應預編譯);React 為 development build;播放時有既有的 React「Maximum update depth」警告(見 tasks.md Bugs)。

### Development

- **Install:** 無需安裝(零依賴)。
- **Run:** 任何靜態伺服器 serve 專案根目錄,如 `npx serve .` 或 `python -m http.server 8000`,開 `index.html`。需網路(CDN)。
- **Build:** 無建置步驟。
- **Test:** 開 `index.html?selftest=1`(頁內 81 項自測,本機約 4–5 分鐘);CI 走 `tests/selftest.spec.js`(Playwright,`.github/workflows/selftest.yml`)。盲測 `?abtest=1`;黃金基準再生 `tests/regen-golden.html`。
- **Env vars:** 前端無。`server/` 代理需 `ANTHROPIC_API_KEY`(見 `server/.env.example`,金鑰絕不進前端/Git)。

### Agent Rules(本專案特有)

1. **決定論鐵則:** 任何會改變音樂輸出的修改都必須 bump `BGMStudio.ENGINE_VERSION`、重跑黃金回歸;12 風格 golden 20/20 + selftest 全綠是提交硬門檻。非預期的 hash 變動 = regression。
2. **播放層/作曲層分離:** seek、速度、混音器、即時音色只能在播放層,絕不能進 buildOne/SongPlan/事件/種子。
3. **新增影響輸出的參數必接 6 點**(state+persist、引擎讀取、生成紀錄 snap+還原、undo/redo、自動重生依賴、決定論驗證)— 詳見 task.md「跨功能必做檢查表」。
4. **新增風格用獨立 composer 分支**,不動既有路徑(保護既有風格逐位元不變)。
5. **高風險區:** `studio/composition.js`(12 風格作曲邏輯)、`studio/instruments.js`/`synthvoices.js`(音色)、`golden-hashes.json`(基準,只能由 regen-golden 重簽)。
6. **每個新 UI 控制必附:** 三語 i18n、InfoDot 說明、「⚡即時 / ↻ 需重新生成」標籤、RWD。
7. **修改後驗證:** 本機跑 `?selftest=1` 全綠再提交;改音樂邏輯另跑 `tests/regen-golden.html` 確認/重簽基準。

---

## 1. Execution Modes

Agents must operate in one of two modes:

### Mode A: Planning / Architecture
- Analyze the request
- Propose structure and changes
- Outline risks and next steps
- **DO NOT modify files yet**

### Mode B: Implementation
- Apply changes strictly based on the agreed plan
- Avoid introducing new design decisions mid-implementation

If the mode is unclear, default to **Mode A first**.

For clear low-risk tasks such as typo fixes, focused tests, or small documentation updates, agents may proceed in **Mode B** directly while still summarizing the change afterward.

---

## 2. Scope Control Rules

Agents must strictly limit changes to the requested scope.

Do NOT:
- Refactor unrelated files "while you are here"
- Rename or restructure directories outside the task scope
- Modify styling, formatting, or naming conventions globally without instruction

If an improvement is detected outside scope:
- Propose it instead of implementing it

---

## 3. Prohibited Behaviors

Do not:
- Silently replace or rewrite major files without instruction
- Mix a feature task with broad unrelated cleanup
- Sneak in schema, auth, or deployment edits under an unrelated feature PR
- Turn the repo into multiple conflicting architectural styles

---

## 4. Change Requirements

Every substantial change must make these clear:
- What changed
- Why this change was made
- What risks remain
- What the next recommended step is

The goal is handoff clarity, not just code delivery.

---

## 5. Canonical Baseline & Editing Rules

All changes must treat the current repository content as the canonical baseline.

- Preserve existing language, structure, and major content unless explicitly instructed otherwise
- Prefer **additive edits** over rewrites
- Do NOT replace entire files unless explicitly requested
- Do NOT reorganize large sections without clear instruction

---

## 6. Handoff Friendliness

Code and documentation should be written so another agent or human can continue without relying on private memory or one-off chat context.

- Write module responsibilities clearly
- Keep comments focused and actionable
- Make placeholders explicit
- Prefer obvious extension points over clever shortcuts

---

## 7. Branch / PR Hygiene

At the start of every task:
- Check current branch and worktree status first
- If starting from product baseline, switch to `main`, fetch, and fast-forward from `origin/main` before creating a new branch
- If already on a feature branch, confirm it is the intended branch for this task

Before opening or updating a PR:
- Fetch and fast-forward local `main` from `origin/main`
- Branch from current `main`, not from an older local checkout
- Before pushing, check the branch against `origin/main` again — if `main` moved, rebase first
- Do not re-submit duplicate generated assets or older runtime code under the same filenames

---

## 8. Task Lifecycle

Tasks must move through the following states:

**Backlog → Next → In Progress → Done**

Use `tasks.md` as the default lightweight task board unless the project explicitly uses GitHub Issues, Linear, Notion, or another tracker.

Rules:
- Do not start a task that is not in Next or In Progress
- Move task to In Progress before implementation
- Move to Done only when completed
- Do not silently skip or reorder tasks
- For tiny fixes or direct user requests, agents may complete the work first, then add or update the task record afterward

---

## 9. Task Granularity Rule

Tasks must be:
- Small enough to complete in one session
- Clear enough that no interpretation is needed
- Independent enough to not require large refactors

Avoid vague tasks like "implement system", "build feature", or "add 3D".

---

## 10. Security Baseline

### Environment variables
- Never print secret values to the terminal — only check existence:
  ```bash
  [ -n "$API_KEY" ] && echo "API_KEY is set" || echo "API_KEY is missing"
  ```
- Never use `echo $SECRET`, `printenv KEY`, or any command that outputs a value
- Never hardcode secrets in source files
- Never commit `.env` files (use `.env.example` as template)

### General
- Never use `service_role`, admin, server-only, or equivalent privileged keys on the client side
- Database, storage, and API access policies must be explicit — do not rely on default-open behavior
