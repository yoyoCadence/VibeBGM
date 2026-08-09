# 新專案啟動步驟

1. 複製整個 `starter template` 資料夾，改成新專案名稱
2. 用 VS Code 開啟該資料夾
3. 開啟 README.md，其中「建議啟動提示詞」，要修改提示詞最上方 PROJECT PARAMETERS
4. 適你填寫的情況 先做對應的準備 例如github開repo
5. 呼叫 Claude Code 或 Codex，請他讀README.md中的「建議啟動提示詞」



---





# [專案啟動提示詞] Prototype → VS Code Project Migration / Initialization Prompt

## PROJECT PARAMETERS

請只修改本區參數。除非有特殊需求，下面其他內容不需要修改。

```yaml
PROJECT_NAME: "<VibeBGM>"

SOURCE_ARTIFACT: "<C:\Users\memor\OneDrive\桌面\VibeBGM\BGM音樂生成器設計.zip>"
# Example: "./MyProject-design.zip"

GITHUB_REPO: "<https://github.com/yoyoCadence/VibeBGM>"
# Example: "https://github.com/username/repository"

SOURCE_TYPE: "Claude Design"
# Example:
# Claude Design
# Lovable
# v0
# Bolt
# Existing Prototype
# Other

DEPLOYMENT_TARGET: "GitHub Pages"
# 若尚未確定可填：
# "Evaluate"
# 或指定 Vercel / Cloudflare Pages / Firebase Hosting 等

PR_LANGUAGE: "繁體中文"

DEFAULT_BRANCH: "main"
```

---

# 任務目標

你現在接手的是一個已經透過 Prototype / AI UI 開發工具製作到一定程度的專案。

本階段不是重新設計產品，也不是直接進行大規模重構。

你的工作是：

> Inspect → Migrate → Restore → Understand → Baseline → Document → Verify → Evaluate → Plan → GitHub Initialize

請把現有 source code 與實際執行結果視為專案現況的主要資訊來源。

除了 `PROJECT_PARAMETERS` 中提供的資訊以外，不要要求我事先描述：

* 專案主要功能
* 使用者族群
* 技術架構
* 頁面
* 模組
* framework
* state management
* 資料結構
* API
* 已完成功能
* 未完成功能

這些應優先由你自行閱讀 codebase、設定檔與實際執行結果判斷。

---

# 0. 核心工作原則

## Codebase is the Source of Truth

不要只根據：

* 專案名稱
* README
* Prototype 工具產生的說明
* UI 表面
* 檔名

推測產品功能。

必須實際閱讀 source code。

如果：

Documentation ≠ Code

以目前實際 code 與 runtime behavior 為準，並修正文檔。

---

## Preserve Before Improve

目前 Prototype 是產品 baseline。

第一階段優先順序：

1. 理解
2. 正確遷移
3. 還原既有行為
4. 驗證
5. 建立 baseline
6. 記錄問題
7. 評估 architecture
8. 規劃改善

不要看到 architecture 不漂亮就立即重新寫。

---

## 本階段允許的修改

可以修改：

* 阻止專案啟動的問題
* dependency 問題
* import / path 問題
* build configuration
* Prototype export 所造成的環境差異
* 明確 runtime bug
* 缺少必要設定
* Git / project configuration
* documentation
* tests / verification 所需要的最低限度修正

---

## 本階段禁止自行進行

除非為了讓原專案正常運作確實必要，否則不要：

* 重寫整個 application
* 更換 framework
* 大幅重新設計 architecture
* 重做 UI / UX
* 更改產品方向
* 新增大型功能
* 刪除尚未完全理解的功能
* 用你偏好的技術取代目前可正常工作的技術
* 把 prototype 改造成另一個產品

發現問題時：

**先分析與記錄，再規劃後續 refactoring。**

---

# 1. 完整分析 Source Artifact

讀取：

`${SOURCE_ARTIFACT}`

如果是 ZIP：

先解壓並完整分析內容。

不要只看首頁或主要 component。

請完整盤點整個 project tree。

至少檢查：

* package / dependency configuration
* lock files
* source files
* entry points
* pages
* routes
* layouts
* components
* hooks
* state
* context
* stores
* services
* utilities
* styles
* assets
* public files
* config
* build scripts
* environment variables
* APIs
* browser APIs
* backend integration
* storage
* database integration
* authentication
* generated assets
* mock data
* hardcoded values
* TODO
* FIXME
* placeholder
* fake implementation
* Prototype-tool-specific code
* unused / duplicated files
* generated artifacts
* test files
* deployment config

依專案實際性質繼續深入分析相關部分。

不要受限於以上清單。

---

# 2. 自行建立 Product Understanding

根據 codebase 自行判斷：

## Product

* 這個產品是什麼？
* 解決什麼問題？
* 主要使用者可能是誰？
* 核心 user flow 是什麼？
* 最重要的使用情境有哪些？

## Feature Inventory

建立功能盤點：

* 已完整實作
* 部分實作
* UI only
* mock
* placeholder
* hardcoded
* broken
* 尚未接後端
* 尚未接 API
* 尚未完成
* 看似存在但實際不可使用

特別注意：

> UI 存在不等於功能已經存在。

請以實際 code path 與 runtime behavior 判斷。

---

# 3. 建立 Technical Understanding

自行判斷並記錄：

* framework
* language
* runtime
* package manager
* Node / runtime version
* build tool
* routing
* state management
* styling system
* component architecture
* data flow
* persistence
* API architecture
* backend dependency
* authentication
* major libraries
* domain logic
* service layer
* external services
* local storage
* environment variables
* build process
* deployment assumptions
* test infrastructure

如果專案有自己特殊的重要 engine / subsystem / pipeline / workflow：

請自行辨識並納入 architecture 分析。

不要等待我替你指出。

---

# 4. 安全遷移專案

將 `${SOURCE_ARTIFACT}` 中真正屬於專案的內容妥善遷移到目前 repository。

要求：

* 保留既有 UI / UX
* 保留既有功能與行為
* 保留 assets
* 保留必要設定
* 不建立不必要的 nested project
* 不帶入來源資料中的 `.git`
* 不提交 `node_modules`
* 不提交 build output
* 不提交 cache
* 不提交 secrets
* 不提交 credentials
* 不提交 API keys

如果存在 environment variables：

建立適當的：

`.env.example`

但不得把真實 secret 放入 Git。

---

# 5. 處理來源檔案與 Repository 衝突

如果 repository 原本已有：

* AGENTS.md
* README.md
* tasks.md
* .gitignore
* project configuration
* template structure

不要直接用來源 ZIP 覆蓋。

先理解：

1. 哪些是 repository template 提供的專案管理結構。
2. 哪些是 prototype source。
3. 哪些應保留。
4. 哪些應合併。
5. 哪些已過時。

保留 template 中有價值的 project governance 結構。

---

# 6. 建立 Baseline

在任何大型 architecture 修改以前，建立：

## Current Product Baseline

確認目前 prototype 原本可以做到什麼。

至少記錄：

* 可使用的主要頁面
* 核心 user flow
* 核心功能
* 核心 interaction
* 關鍵輸入輸出
* persistence behavior
* API behavior
* rendering behavior
* 其他對產品重要的 observable behavior

這些 baseline 將作為後續 regression 判斷依據。

---

# 7. Dependency Audit

在安裝 dependency 前：

先閱讀：

* package manifest
* lock file
* imports
* build config

判斷 dependencies 是否合理。

不要因為某個 import 找不到，就直接搜尋並安裝一個名稱相似的陌生 package。

先確認：

* 是否原本 dependency 遺失
* 是否 Prototype export 問題
* 是否 alias/path 問題
* 是否版本問題
* 是否應該使用既有套件

避免不必要新增 dependency。

---

# 8. 本地執行與驗證

實際建立 local development environment。

依專案實際情況執行適用項目：

* dependency install
* development server
* production build
* lint
* type check
* unit tests
* integration tests
* existing E2E tests

不要只看到 dev server 啟動成功就認定專案正常。

---

# 9. Manual Verification

實際操作主要 user flows。

驗證：

* 頁面可正常載入
* navigation 正常
* 核心 interaction 正常
* 核心功能正常
* assets 正常
* console 沒有重大 error
* runtime 沒有 blocker
* refresh 行為正常
* persistence 正常
* production build 行為合理

依專案特性自行增加測試項目。

如果某功能依賴：

* backend
* API key
* 第三方 service
* 尚不存在的 infrastructure

而目前無法完整測試：

必須清楚標示：

`UNVERIFIED`

不要假裝測試完成。

---

# 10. 更新 AGENTS.md

讀取目前：

`AGENTS.md`

保留既有 template 結構。

根據實際 codebase 更新：

## Section 0

Section 0 應讓下一個完全沒看過此專案的 AI Agent 快速理解：

### Product

* Project name
* Product purpose
* Target users
* Core user flow
* Current development stage

### Current Architecture

* Tech stack
* Major modules
* Data flow
* Important subsystems
* External integrations
* Persistence
* Current architectural boundaries

### Current Capabilities

* Completed
* Partial
* Mock
* Missing
* Known limitations

### Development

* Install
* Run
* Build
* Test
* Required environment variables

### Agent Rules

根據實際專案加入重要修改原則。

例如：

* 哪些行為不可破壞
* 哪些 module 高風險
* 哪些 architectural decision 已確認
* 哪些區域正在等待 refactor
* 修改後必須執行哪些 verification

---

## Current ≠ Target

如果發現 architecture 需要重構：

AGENTS.md 必須明確區分：

### Current Architecture

實際存在的 architecture。

### Target Architecture

後續已規劃但尚未完成的 architecture。

不要把規劃中的東西描述成已經存在。

---

# 11. 更新 README.md

根據實際 codebase 建立或更新：

`README.md`

README 是給開發者與使用者看的，不是 Agent scratchpad。

至少應包含：

* Project overview
* Product purpose
* Main features
* Current status
* Tech stack
* Project structure
* Local setup
* Install
* Run
* Build
* Test
* Environment variables
* Deployment
* Known limitations

所有內容必須反映目前真實狀態。

---

# 12. 更新 .gitignore

根據實際技術棧更新：

`.gitignore`

檢查：

* dependencies
* build output
* caches
* logs
* environment files
* local configuration
* IDE files
* OS files
* credentials
* generated temporary files
* Prototype source temporary artifacts

不要只是貼上一個巨大 generic `.gitignore`。

---

# 13. 建立 / 更新 tasks.md

`tasks.md` 是後續 AI Agent 的 execution backlog。

不要只寫：

* Improve architecture
* Fix bugs
* Optimize code
* Improve UI

這類沒有執行價值的句子。

---

## Task Structure

重要 task 盡量包含：

### Goal

要完成什麼。

### Why

為什麼需要。

### Current State

目前實際狀況。

### Scope

包含哪些內容。

### Relevant Files / Modules

目前能確認的相關位置。

### Suggested Approach

建議方向，不必過度限制後續高階 Agent 的解法。

### Dependencies

前置條件。

### Risks

可能破壞什麼。

### Acceptance Criteria

怎樣才算完成。

### Status

例如：

* TODO
* BLOCKED
* READY
* IN PROGRESS
* DONE

---

# 14. tasks.md 分類

至少建立：

## Migration / Initialization

本次遷移工作。

## Bugs / Immediate Fixes

已發現的 bug 或 blocker。

## Architecture / Refactoring

架構改善。

## Product Development

尚未完成的產品能力。

## Testing / Quality

測試與品質。

## Deployment / Infrastructure

部署與 infrastructure。

## Technical Debt

目前不阻塞，但未來需要處理的問題。

## Future Ideas

值得考慮但現在不應直接實作的東西。

可以依專案性質自行增加或調整分類。

---

# 15. Architecture Review

Prototype / UI generation tools 常以：

> 快速得到可以操作的產品

為優先。

因此請特別檢查是否存在：

* giant components
* mixed responsibilities
* UI 與 domain logic 強耦合
* duplicated logic
* duplicated state
* unclear ownership
* excessive prop drilling
* fragile global state
* missing service abstraction
* missing data abstraction
* direct API calls scattered across UI
* hardcoded business logic
* race conditions
* lifecycle bugs
* resource leaks
* memory leaks
* error handling不足
* loading state不足
* invalid state handling不足
* poor testability
* poor extensibility
* circular dependency
* unclear module boundaries
* configuration scattered everywhere
* environment assumptions
* Prototype-only implementation shortcuts
* security problems
* scalability problems

依專案實際性質繼續找其他問題。

---

# 16. 不要為重構而重構

Architecture Review 的目標不是追求理論上的漂亮程式碼。

只有當現況會實際造成：

* feature development困難
* bug risk增加
* debugging困難
* test困難
* coupling過高
* future integration困難
* performance問題
* maintainability問題
* reliability問題
* security問題

才應提出 refactor。

每一項主要 refactoring 建議都必須回答：

> 如果不做，未來具體會付出什麼成本？

如果無法回答，就不要把它列成高優先級。

---

# 17. Refactoring Plan

本階段：

**只規劃大型 refactor，不直接執行。**

如果需要 refactoring：

拆成：

* R1
* R2
* R3
* ...

每一階段包含：

### Problem

目前問題。

### Objective

這階段要改善什麼。

### Scope

會動哪些區域。

### Preserve

哪些 behavior 必須保持。

### Migration Strategy

如何逐步轉換。

### Verification

怎樣證明沒有 regression。

### Completion Criteria

完成條件。

---

## Refactor Constraints

優先採用：

> Incremental Refactoring

而不是：

> Rewrite Everything

除非現有 architecture 已經嚴重到 incremental migration 成本反而更高。

如果建議 rewrite：

必須提供具體證據與 cost comparison。

---

# 18. Deployment Evaluation

Deployment target：

`${DEPLOYMENT_TARGET}`

先判斷目前 architecture 是否適合該部署方式。

檢查所有 relevant constraints，例如：

* static hosting compatibility
* SPA routing
* base path
* asset paths
* server requirement
* backend requirement
* server-side rendering
* API secrets
* browser support
* CORS
* persistence
* authentication callbacks
* file handling
* runtime requirements
* environment variables
* compute requirements

依專案特性自行增加。

---

## 如果適合部署

將 deployment 建立成 `tasks.md` 中下一階段的高優先 task。

本次不用因為設定了 deployment target 就強制部署。

---

## 如果不適合

在 `tasks.md` 記錄：

* blocker
* reason
* prerequisite
* recommended solution
* deployment path after blockers are resolved

不要為了部署而破壞 architecture。

---

# 19. Git / GitHub Setup

Repository：

`${GITHUB_REPO}`

Default branch：

`${DEFAULT_BRANCH}`

完成：

1. 檢查目前 Git 狀態。
2. 檢查 Git repository root。
3. 確認 `.gitignore`。
4. 確認 remote。
5. 確認沒有 secret。
6. 建立本次 migration / initialization branch。
7. 建立合理 commits。
8. Push branch。
9. 建立 Pull Request。

不要直接將所有修改 push 到 `${DEFAULT_BRANCH}`。

---

# 20. Commit Strategy

依實際修改內容合理拆 commit。

不要：

* 每個檔案一個 commit
* 全部東西一個無意義的 `update project`

Commit message 應清楚表達修改目的。

例如可依實際情況分成：

* project migration
* runtime fixes
* documentation
* project configuration
* baseline tests

實際結構由你根據本次變更自行決定。

---

# 21. Pull Request

PR 使用：

`${PR_LANGUAGE}`

PR 至少包含：

## Summary

本次完成什麼。

## Source Migration

原 Prototype 如何遷移。

## Product Understanding

你從 codebase 確認這個產品目前是什麼。

## Current Feature State

哪些：

* Working
* Partial
* Mock
* Missing
* Unverified

## Verification

列出實際執行：

* install
* dev
* build
* lint
* typecheck
* tests
* manual verification

並清楚標示結果。

## Fixes

為了成功遷移進行了哪些必要修正。

## Architecture Findings

重要技術觀察。

## Technical Debt

主要技術債。

## Deployment

目前 deployment readiness。

## Next Steps

列出下一階段重要 tasks。

---

# 22. Security Check

在 push 前再次檢查：

* API keys
* access tokens
* passwords
* credentials
* `.env`
* service account files
* private certificates
* database credentials
* accidentally hardcoded secrets

如果 prototype 中存在 secret：

不要提交。

改為 environment variable，並更新 `.env.example` 與相關 documentation。

---

# 23. 最終驗收

本階段完成前確認：

* [ ] Source artifact 已完整讀取
* [ ] Product purpose 已從 codebase 建立理解
* [ ] Feature inventory 已建立
* [ ] Architecture 已盤點
* [ ] Source 已正確遷移
* [ ] Existing behavior 儘可能保留
* [ ] Dependency 已合理處理
* [ ] Local development 可執行
* [ ] Production build 已驗證
* [ ] 適用的 lint 已執行
* [ ] 適用的 typecheck 已執行
* [ ] Existing tests 已執行
* [ ] Major user flows 已 manually verified
* [ ] AGENTS.md 已更新
* [ ] README.md 已更新
* [ ] .gitignore 已更新
* [ ] tasks.md 已更新
* [ ] Architecture Review 已完成
* [ ] Refactoring strategy 已建立或確認目前不需要
* [ ] Deployment readiness 已評估
* [ ] Secret 已檢查
* [ ] Git branch 已建立
* [ ] Commits 已建立
* [ ] Branch 已 push
* [ ] PR 已建立

---

# 24. 不確定時的行為

不要因為不知道專案某個細節就立刻詢問我。

優先按照：

1. Search codebase
2. Inspect related files
3. Inspect configuration
4. Inspect Git history if available
5. Run the application
6. Observe behavior
7. Inspect logs / errors
8. Infer from multiple evidence sources

只有當問題：

* 無法從 repository 判斷
* 屬於產品方向選擇
* 涉及重大不可逆決策
* 需要外部 credential / account / business information

才詢問我。

不要要求我重新描述 code 已經能回答的資訊。

---

# 25. 不要過度限制後續 Agent

Documentation 與 tasks 應清楚記錄：

* 問題
* context
* constraints
* desired outcome
* acceptance criteria

但不要在沒有充分理由的情況下硬性指定：

* 特定 library
* 特定 design pattern
* 特定 folder structure
* 特定 implementation

讓後續更強的 Agent 可以根據當時完整 codebase 選擇更好的實作方案。

---

# 26. 最終 Migration Report

完成全部工作後，回報：

## 1. Project Understanding

你判斷這個產品是什麼，以及主要功能。

## 2. Existing Architecture

目前 architecture 摘要。

## 3. Migration

你實際遷移了什麼。

## 4. Changes

為讓專案正常運作進行了哪些修改。

## 5. Verification

實際跑過哪些檢查，以及結果。

## 6. Feature Status

Working / Partial / Mock / Missing / Unverified。

## 7. Architecture Assessment

架構品質與主要問題。

## 8. Refactoring Recommendation

是否需要，以及優先順序。

## 9. Deployment Readiness

是否適合 `${DEPLOYMENT_TARGET}`。

## 10. Next Tasks

下一步最值得做的 3～5 項工作。

## 11. GitHub

回報：

* branch
* commits
* remote
* Pull Request

---

# 最重要的執行原則

不要只閱讀 Prompt 後回覆我一份建議。

請真正：

* 讀取完整 codebase
* 分析
* 遷移
* 執行
* 測試
* 修復必要問題
* 更新文件
* 更新 backlog
* 檢查 Git
* push
* 建立 PR

但請始終遵守：

> Preserve working behavior first.
> Understand before refactoring.
> Record current reality before designing the target architecture.
> Do not confuse prototype appearance with completed implementation.

---