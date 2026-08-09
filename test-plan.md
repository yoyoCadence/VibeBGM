# BGM Studio — 完整測試計畫(Test Plan)

> 版本對應引擎 v3.15.0。本文件是測試的**規格與實現方案**;勾選框代表「計畫涵蓋」,並標注「✅ 已有 / 🟡 部分 / 🔴 待建」。
> 核心原則:**決定論優先**(同 seed+版本→逐位元相同)、**golden 是發版硬門檻**、**播放層永不污染作曲層**。

---

## 0. 測試金字塔與現況

| 層級 | 範圍 | 現況 | 執行方式 |
|---|---|---|---|
| L1 單元 | 樂理 / 作曲 / 演奏 / 品質 critic / 取樣 manifest | ✅ 已有(`BGMStudio.runTests()` ~40 項) | 瀏覽器內 in-app |
| L2 黃金回歸 | 12 風格 × 20 seed 品質門檻 + 事件雜湊快照 | 🟡 有 golden 計算,缺「快照比對」 | `BGMGolden.snapshot()` |
| L3 音訊 QA | clip / peak / DC / loop seam / true-peak / LUFS | 🟡 有 AudioQAReport,缺 LUFS/true-peak | OfflineAudioContext 離線算繪 |
| L4 整合 | 引擎參數→記錄→還原→匯出 全鏈 | 🔴 待建自動化(目前手動 eval) | DOM + eval 腳本 |
| L5 UI/互動 | 控制項、Tweaks、彈窗、RWD、i18n | 🔴 待建 | 自動點擊 + 斷言 |
| L6 跨瀏覽器/效能 | Chrome/Safari/Firefox、算繪耗時、記憶體 | 🔴 待建 | 手動矩陣 + 計時 |

**實現方案總綱**:把 L1–L4 全部收斂進一個**瀏覽器內測試執行器**(`tests.js`,擴充現有 `runTests()`),輸出結構化 JSON 報告 + pass/fail 表;L5 用一個 `?selftest=1` 模式驅動 DOM;L6 維持人工矩陣 + 內建效能計時器。**全部離線、無需後端、無需安裝**。

---

## 1. L1 單元測試(決定論核心)

### 1.1 樂理 / RNG
- [ ] ✅ `mulberry32` 同 seed → 相同序列(決定論 RNG 基石)
- [ ] 🔴 SCALES/和弦表完整性:每個 scale 度數在範圍內、無 NaN
- [ ] 🔴 `mtof` 對照表抽樣(A4=440、C0 等)

### 1.2 作曲(Composition)
- [ ] ✅ 同 seed → 相同 SongPlan + 事件(前 20 筆雜湊)
- [ ] ✅ 編曲含必要段落(intro/A/B/outro…)
- [ ] ✅ 旋律使用動機變換(repeat + transpose/contrast/cadence)
- [ ] 🔴 **12 風格各自**:每個 composer 都產出 chords/bass/lead/drums 非空(防某風格空軌)
- [ ] 🔴 音域合理:lead/bass MIDI 落在預期區間(防超高/超低)
- [ ] 🔴 段落重生(reroll)決定論:同 (seed, 重骰次數) → 相同 splice;外部段落逐位元不變

### 1.3 演奏(Performance)
- [ ] ✅ 同 plan+comp → 相同事件
- [ ] 🔴 swing/microtiming 在容差內;ghost note 力度 < 主拍
- [ ] 🔴 鼓 fill 出現在段落轉換前一小節

### 1.4 品質 critic(自動修正)
- [ ] ✅ MelodyCritic 改善弱旋律分數
- [ ] ✅ GrooveCritic 在轉場前補 fill
- [ ] 🔴 critic 為**冪等**:修正後再跑一次不應再變(防無限振盪)
- [ ] 🔴 critic 不破壞決定論:修正後事件仍可重現

### 1.5 取樣 manifest / 資產
- [ ] ✅ 資產 manifest 缺 license 被拒
- [ ] ✅ SampleLibrary 缺 license 被拒
- [ ] 🟡→🔴 **34 包全稽核**(已手動跑過,需固化成測試):manifest 欄位完整、引用 WAV 存在、無孤兒、drumType 涵蓋作曲器輸出

---

## 2. L2 黃金回歸(Golden Regression)

### 2.1 品質門檻
- [ ] ✅ 12 風格 × 20 seed → MusicQualityReport 全部 pass(motif≥0.70 / sectionContrast≥0.65 / groove≥0.70 / loopMusicality≥0.90 / commercialReadiness≥0.75)
- [ ] ✅ loopMusicalityScore ≥ 0.90(golden 種子)

### 2.2 事件雜湊快照(防回歸的關鍵,**待補**)
- [ ] 🔴 為 12 風格各存一份「事件雜湊基準檔」(`golden-hashes.json`)
- [ ] 🔴 每次跑測試比對當前雜湊 vs 基準;**不符即 FAIL** 並列出差異風格
- [ ] 🔴 引擎版本變更時,提供「核准新基準」流程(明確人工確認,不靜默覆蓋)
- **實現**:`BGMGolden.hashAll()` → 產生 `{style: hash}`;`BGMGolden.regress(baseline)` → diff 報告。

### 2.3 決定論鐵則回歸
- [ ] ✅ 同 seed+preset+版本 → 相同事件 JSON
- [ ] 🔴 **播放層不污染**:seek / 速度 / 混音器 / 即時音色 / 強度(intensity)/ 真實取樣 各自切換後,事件雜湊與 golden 不變(逐項斷言)

---

## 3. L3 音訊 QA(離線算繪)

### 3.1 既有 AudioQAReport
- [ ] ✅ 無削波(clip=0)、peak ≤ −0.1 dBFS
- [ ] ✅ loop seam score ≥ 0.6(crossfade 後)
- [ ] 🔴 DC offset ≈ 0、無 NaN/Inf 樣本(全 12 風格)
- [ ] 🔴 **真實取樣路徑** 12 風格 render 全部 clip=0(已手動驗,需固化)

### 3.2 待建:LUFS + true-peak(對應路線 #8)
- [ ] 🔴 ITU-R BS.1770 整合響度(LUFS)計算
- [ ] 🔴 true-peak(4× oversample)計量
- [ ] 🔴 各 MixTarget 達標斷言:streaming −14、cinematic −16…(±1 容差),true-peak ≤ 上限

### 3.3 匯出正確性
- [ ] 🔴 WAV header 合法(RIFF/fmt/data、聲道、取樣率、長度一致)
- [ ] 🔴 匯出長度 = loopSec(±1 sample);tape 變速 = loopSec/rate
- [ ] 🔴 匯出 JSON metadata 含 seed/preset/style/license ✅(已有)+ instSwap/sectionVars/intensity/loop/speed(**待補斷言**)
- [ ] 🔴 三段匯出(intro/loop/outro)邊界對齊小節、長度正確

---

## 4. L4 整合(全參數記錄/還原/匯出鏈)— 對應「跨功能檢查表」

> 每個「會影響輸出的參數」必須走完:state→引擎→記錄 snap→還原→undo→匯出。自動化逐參數驗證。

- [ ] 🔴 **記錄/還原往返**:對每個參數 設值 A→記錄→改 B→套用該記錄→斷言回到 A 的事件雜湊
- [ ] 🔴 涵蓋清單(逐項):bpm/mood/density/reverb/key/seed/drums/loopSec、moodSeeds、purpose、mixTarget、instSwap、sectionVars、mixState、tone、intensity、liveIntensity、speed+mode、useRealSamples、hqLoop
- [ ] 🔴 **匯出吃到設定**:改 tone/intensity/instSwap/speed 後匯出位元組確實改變(diff>閾值)
- [ ] 🔴 **匯出不吃播放層誤差**:mixer neutral 時匯出 = 基準
- [ ] 🔴 記錄匯出/匯入 JSON round-trip 不失真

---

## 5. L5 UI / 互動

- [ ] 🔴 `?selftest=1` 啟動:自動掛載、跑 L1–L4、把報告渲染成頁內表格
- [ ] 🔴 所有 InfoDot 都有對應 help 條目(三語齊全,無漏鍵)— 掃描 `id` vs `BGM_HELP`
- [ ] 🔴 i18n 完整性:zh/en/ja 三本字典鍵集合一致(無缺鍵 → 防 UI 漏出原始 key,如先前 `hist_records`)
- [ ] 🔴 控制項煙霧測試:點每個風格/用途/樂器替換下拉 → 不丟例外、標 stale
- [ ] 🔴 transport:play→seek→speed→stop 無例外;全域監看控制列 Live/Studio 切換正確
- [ ] 🔴 RWD:360/768/1280 寬度無水平捲動、彈窗不出界
- [ ] 🔴 彈窗邊界:InfoDot 在四角不裁切(已修,需回歸)

---

## 6. L6 跨瀏覽器 / 效能 / 韌性

- [ ] 🔴 瀏覽器矩陣:Chrome / Safari / Firefox(WebAudio、OfflineAudioContext、decodeAudioData、download)
- [ ] 🔴 效能預算:32s 算繪 < 3s(桌機);記錄面板 500 筆不卡
- [ ] 🔴 記憶體:連續算繪 50 次無洩漏(buffer/source 有釋放)
- [ ] 🔴 韌性:壞音檔/壞影片匯入 → 友善錯誤不崩;localStorage 滿/壞 JSON → 降級
- [ ] 🔴 取消算繪:render 中按取消 → 舊 job 結果被忽略(renderJobId)

---

## 7. 實現方案(落地步驟)

**階段 A — 固化現有(1 個工作段)**
1. [x] ✅ 已完成(v3.15.0):稽核固化進 `runTests()` — 取樣包註冊完整性(34 包無未引用/無懸空)、播放層不污染(intensity/speed/realsamples 切換事件雜湊不變)。
2. [x] ✅ 已完成:`BGMGolden.hashAll()` + `regressAll()` + `studio/golden-hashes.json` 基準(12 風格事件雜湊);runTests 載入基準比對,不符即 FAIL(版本 bump 時提示重新核准)。驗收:12 風格全 match 基準。

**階段 B — 補關鍵缺口**
3. L3.2 LUFS/true-peak(與路線 #8 合併做)。
4. L4 全參數記錄/還原/匯出往返自動化(資料驅動:一張參數表跑迴圈)。
5. i18n / InfoDot 鍵集合一致性掃描。

**階段 C — UI 自動化與 CI 化**
6. `?selftest=1` 頁內測試執行器 + 結構化報告(可截圖存檔)。
7. (可選)Playwright/Puppeteer 腳本跑 selftest、解析報告、產生 JUnit;接 GitHub Actions。

**報告格式**:每次輸出 `{ engineVersion, total, passed, failed:[{name,detail}], golden:{style:'20/20'}, audioQA:{style:{clip,peak,lufs,tp}} }`,可存成 `test-report-<version>.json` 供版本間比對。

**階段 B — 補關鍵缺口** ✅ 已完成(v3.15.0)
3. [x] L3.2 LUFS/true-peak(BS.1770 K-weighting + 4× true-peak)— 進 AudioQAReport + UI。
4. [x] L4 全參數 wiring/決定論往返 + mood/density thread 進 plan 斷言。
5. [x] i18n zh/en/ja 鍵集合一致性 + help registry 涵蓋掃描。
6. [x] L3 真實取樣路徑 clip 固化、MixTarget 相對響度排序、WAV header/長度匯出正確性。

**階段 C — UI 自動化與 CI 化** ✅ 已完成(v3.15.0)
7. [x] `?selftest=1` 頁內執行器(`selftest.js`)+ 結構化報告 `window.__selftest`;DOM 檢查含**真實 React 記錄→套用往返**、無原始鍵外漏、無溢出、UI 煙霧。
8. [x] `tests/selftest.spec.js`(Playwright,斷言全綠 + 主控台零錯誤)+ `.github/workflows/selftest.yml`(serve→跑→上傳 JUnit)。
9. **最終:69/69 全綠**,12 風格 golden 雜湊全 match。

**剩餘已知缺口(壓力/相容,非核心正確性)**:跨瀏覽器矩陣、記憶體洩漏壓測、壞檔/壞 localStorage 韌性壓測 — 建議於正式 repo 用 Playwright 多瀏覽器專案補。

---

## 原始計畫(供參考)

一次提交要過:
1. L1 單元 100% pass
2. L2 golden 12 風格 20/20 + 事件雜湊 = 基準(或已核准新基準)
3. L3 真實+合成兩路徑 12 風格 clip=0、各 MixTarget LUFS 達標
4. L4 全參數往返一致
5. 主控台零錯誤、i18n 無缺鍵

> 任何一項紅燈不發版。
