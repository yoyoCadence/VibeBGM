# BGM Studio — 生成式背景音樂工作站

> 純瀏覽器、核心生成與算繪在本機完成、以**亂數種子完全決定論**驅動的程序化背景音樂產生器。
> 內建即時合成引擎(12 種風格,稱「Live」)＋ 商業級品質管線(稱「Studio」,12 種 HQ 風格),
> 支援匯入音檔/影片做變調重混、WAV/FLAC/MP3/分軌/MIDI/JSON 匯出,以及可量化、可回歸、可自動修正的音樂品質系統。
> 核心工作流程不需後端或雲端算力；目前冷啟動仍會從 CDN 載入 React、Babel、lamejs 與字型資源。

**Repository:** <https://github.com/yoyoCadence/VibeBGM> · 引擎版本 **v5.1.0** · 自測 **81/81** · 部署目標:GitHub Pages(見 [部署](#部署github-pages))
**專案治理:** [AGENTS.md](AGENTS.md)(協作契約與修改規則)· [tasks.md](tasks.md)(execution backlog)· [task.md](task.md)(prototype 開發日誌)· [test-plan.md](test-plan.md)(發版門檻)

<p align="center">
  <a href="showcase/01-hero.png">
    <img src="showcase/hero.png" alt="BGM Studio：把一顆 seed 做成可交付的背景音樂" width="100%">
  </a>
</p>

---

## 目錄

1. [產品展示](#產品展示)
2. [專案目標](#專案目標)
3. [核心特色](#核心特色)
4. [系統架構與實作邏輯](#系統架構與實作邏輯)
5. [檔案結構](#檔案結構)
6. [兩套引擎](#兩套引擎)
7. [品質系統(Pro v3)](#品質系統pro-v3)
8. [混音目標 MixTarget](#混音目標-mixtarget)
9. [素材 / 授權模型](#素材--授權模型)
10. [執行與使用](#執行與使用)
11. [測試](#測試)
12. [⚠️ 重要注意事項](#️-重要注意事項)
13. [部署(GitHub Pages)](#部署github-pages)
14. [更新紀錄 Changelog](#更新紀錄-changelog)
15. [未來規劃路線 Roadmap](#未來規劃路線-roadmap)
16. [技術棧與相依](#技術棧與相依)
17. [名詞對照](#名詞對照)

---

## 產品展示

BGM Studio 的工作流從一顆可重現的 seed 出發：先用 Live 快速找方向，再用 Studio 深化編曲、檢查品質、控制混音，最後交付可繼續製作的音訊與事件資料。

<table>
  <tr>
    <td width="50%"><a href="showcase/02-dual-engine.png"><img src="showcase/02-dual-engine.png" alt="先用 Live 找方向，再用 Studio 做到底"></a></td>
    <td width="50%"><a href="showcase/03-determinism.png"><img src="showcase/03-determinism.png" alt="同一 seed，回到同一首"></a></td>
  </tr>
  <tr>
    <td><a href="showcase/04-quality-pipeline.png"><img src="showcase/04-quality-pipeline.png" alt="品質是一條看得見的管線"></a></td>
    <td><a href="showcase/05-mix-and-delivery.png"><img src="showcase/05-mix-and-delivery.png" alt="讓用途進入混音"></a></td>
  </tr>
  <tr>
    <td><a href="showcase/06-creator-exports.png"><img src="showcase/06-creator-exports.png" alt="帶走音樂與後續製作控制權"></a></td>
    <td><a href="showcase/07-local-workstation.png"><img src="showcase/07-local-workstation.png" alt="核心生成留在瀏覽器，架構邊界說清楚"></a></td>
  </tr>
</table>

完整素材可查看 [campaign contact sheet](showcase/contact-sheet.png)；可驗證的功能宣稱、畫面來源與 QA 結果記錄於 [campaign metadata](showcase/campaign.json)。

---

## 專案目標

打造一個**不需後端、不需 AI 大模型、不需雲端算力**,就能在瀏覽器裡產生「可商用級」背景音樂的工具。設計原則:

- **決定論優先(deterministic-first)**:相同設定 + 相同種子 + 相同引擎版本 → 完全相同的音樂與事件資料。可重現、可版本控管、可回歸測試。
- **品質可量測、可重複、可改善**:音樂好不好聽不只靠耳朵,而是有 `MusicQualityReport` / `AudioQAReport` 量化指標、黃金種子回歸、自動修正評論家(Critic)。
- **零版權風險**:引擎輸出為原創、版稅自由(royalty-free);內建樂器為合成佔位音色,資產合約(Asset Contract)已準備好讓你換上 CC0 / 自有 / 已授權的取樣。
- **隱私設計**:所有運算在本機;匯入的參考音檔「只分析特徵曲線,不擷取旋律或和弦」。

---

## 核心特色

### 基礎引擎(Live — 即時合成)
- **12 種風格**:Lo-fi、Trap、Jazz、Classical、Ambient、Cinematic、Synthwave、House、Chiptune、Bossa Nova、Corporate、Drum & Bass。
- **7 種用途預設**(影響編曲):通用/影片、YouTube、直播/遊戲、Podcast/旁白、店面/空間、App/網站、運動/健身。
- 完整即時控制:速度 BPM、循環長度(滑桿,自動對齊整小節)、情緒(明亮↔陰暗)、樂器密度/複雜度、混響/空間感、調性(大/小/自動)、音色種子、鼓組開關。
- **素材重混**:拖入音檔或影片 → 抽音軌 → 切片 → 依所選風格和弦自動變調、隨機重組成新曲。
- 即時視覺化(含波形外框 + 狀態 caption)、4 種介面主題、6 種重點色、三語介面(繁中 / English / 日本語)。
- **介面分區**:兩套引擎在 UI 各有一條**可收合的橫幅**(Live / Studio),橫幅右側即使收合也持續顯示該區狀態膠囊(Live:風格·BPM·循環;Studio:風格·MixTarget·商用分,並在算繪/測試/候選/回歸/匯出時顯示進行中狀態)。**生成紀錄獨立**於兩條橫幅之外,不受收合影響。

### Pro 引擎(Studio,v2/v3 — 離線高品質)
- **分層架構**:SongPlan → Composition → Performance → Instruments → Mix → Render → QA。
- **12 種 HQ 風格**(全部專屬作曲器):`lofi_cozy`(慵懶嘻哈)、`cinematic_epic`(電影感管弦)、`jazz_lounge`(爵士酒廊:走路貝斯+Rhodes 伴奏+刷鼓搖擺)、`ambient_drift`(環境漂浮:演化 pad+鐘聲動機+柔和脈動)、`house_groove`(浩室:四四踩鼓+off-beat hat+和弦 stab+滾動貝斯)、`synthwave_drive`(合成波:16 分琴音貝斯+gated pad+80s 鼓)、`trap_night`(陷阱:808 滑音貝斯+half-time 鼓+滾動 hi-hat)、`dnb_runner`(鼓打貝斯:~174bpm 碎拍+reese/sub+off-beat stab)、`bossa_cafe`(巴薩諾瓦:尼龍吉他+two-feel 貝斯+clave 節奏)、`classical_grand`(古典:Alberti 分解和弦+對位鋼琴+弦樂)、`corporate_bright`(企業正向:明亮鋼琴+off-beat 琶音)、`chiptune_8bit`(芯片:方波琶音+1-bit 噪音打擊)。
- **段落編曲**:intro / A / A' / B / break / build / outro,依長度比例自動分配。
- **動機優先(motif-first)旋律**:1 小節動機 → 重複 / 移調 / 節奏變形 / 終止解決。
- **取樣樂器系統**:sample zones、velocity layers、round-robin、ADSR、pitch randomization、license metadata。
- **6 匯流排混音**:Drum / Bass / Music / Lead / FX / Master,各帶 EQ + 壓縮、reverb/delay sends、**kick→bass 側鏈閃避**、master glue + brickwall 限幅、M/S 立體聲寬度。
- **匯出**:WAV(無損,內含 `smpl` 循環點)、**FLAC**(無損壓縮,純 JS 編碼)、MP3(Studio 可選 128–320 kbps,預設 192)、**分軌 stems**、**標準 MIDI 檔 .mid**(每個樂器一軌、鼓在第 10 軌、段落標記、作曲時的速度)、**MIDI 式 JSON 事件**(含 seed/preset/style/license/QA)。

### 創作工作流程
- **生成紀錄**:每次記錄只存參數(不存音檔),可加星號收藏、取名、加 `#標籤`、搜尋(名稱、種子、BPM、#標籤),匯出/匯入 JSON;「清空」保留收藏。
- **分享連結**:任一筆紀錄可複製 `#bgm=` 連結,對方打開就套用同一組設定(引擎決定論,聽到同一首)。
- **批次匯出**:把目前列出的 Live 紀錄(最多 12 筆)離線算成 WAV,打包成一個 ZIP。
- **自訂和弦進行**:Live 參數區與 Studio 旋律規則都能寫 `I V vi IV`、`ii7 V7 I` 或 `1 5 6 4`,旋律與節奏仍是該種子的。
- **命中點對齊**:輸入影片或遊戲事件的時間,顯示每個點落在第幾小節第幾拍與誤差,建議讓所有點都對上拍的 BPM,並可在那幾拍自動加打擊重音(Live 與 Studio 皆可)。
- **循環點**:Live 與 Studio 的 WAV 都帶 `smpl` 循環點,遊戲引擎與取樣器可無縫循環。
- **鍵盤快捷**:空白鍵播放/停止、R 記錄、D 換種子、? 開快捷鍵一覽。

### 品質管線(v3)
- **AudioQAReport**(訊號層)+ **MusicQualityReport**(音樂層),雙報告分開呈現。
- **MelodyCritic / GrooveCritic**:偵測弱點並自動修正(降大跳、補換氣、和弦音收束、補過門、側鏈鎖點…)。
- **黃金種子回歸**:20 顆固定種子的快照 + 與基準 diff;**候選曲生成 + 依 commercialReadiness 排名 + 匯出最佳**。
- **ReferenceProfile 比對**:匯入參考音檔,只比對 tempo/energy/spectral/density/width 曲線。
- **5 種 MixTarget**:streaming_preview / game_background / dialogue_safe / mobile_speaker / cinematic_trailer。
- **資產合約 + 驗證**:缺 license 拒絕、peak 過熱 / 取樣率不一致 / 缺必要 family 警告。

---

## 系統架構與實作邏輯

### 資料流(Pro 引擎)

```
settings (preset, seed, bpm, mood, density, reverb, key, loopSec, drums...)
   │
   ▼
SongPlan.build()        ── 決定論：bpm/調性/音階/段落結構/和弦進行/授權
   │  plan
   ▼
Composition.compose()   ── 「彈什麼音」(以 beats 計)：依 plan.composer 分支
   │                        lofi → 慵懶 comp/鼓；cinematic → 弦樂鋪底/管弦打擊
   │  comp { chords, pad, bass, lead, drums, motifA, motifB }
   ▼
MelodyCritic.fix()      ── 自動修正旋律(可關閉)
GrooveCritic.fix()      ── 自動修正節奏/鼓組(可關閉)
   │
   ▼
Performance.perform()   ── 「怎麼彈」(轉成秒)：swing、微時序、人性化力度、
   │                        指派樂器(plan.feel.inst 覆蓋)與匯流排
   │  perf { events[], kickTimes[] }
   ├───────────────► Quality.analyzeMusic()  → MusicQualityReport(符號層,免算繪)
   ▼
Render.render()         ── OfflineAudioContext 算繪
   │  · Instruments.ensureBuffers()  烘焙(快取)所需取樣
   │  · Mix.build()                  6 匯流排 + 側鏈 + 限幅 + MixTarget
   │  · 整小節裁切 + 殘響尾巴回繞 + 等功率 crossfade(無縫循環)
   │  loop { channels[], qa }
   ├───────────────► QA.analyze()    → AudioQAReport(訊號層)
   ▼
匯出：encodeWav / exportMp3 / renderStems / exportJSON / BGMMidi.encodeMidi
播放：把算繪好的 buffer 以 loop=true 循環(最佳循環品質)
```

### 為什麼這樣設計

- **符號層 vs 訊號層分離**:作曲/品質分析都在「事件(beats)」層運作,不需算繪音訊就能評分、排名、回歸 → 快且穩定。只有真的要聽/匯出時才走昂貴的離線算繪。
- **`composer` 分支保護既有風格**:新增風格用獨立作曲器分支,不動既有路徑,確保 `lofi_cozy` 的輸出**逐位元不變**(golden 20/20 不破)。
- **`feel` 設定驅動樂器路由**:`preset.feel.inst` 覆蓋預設樂器、`preset.feel.kit` 指定鼓組、`preset.feel.straight` 標記直拍 → 同一套 Performance/Mix 服務所有風格。
- **決定論來源**:所有亂數都用 `mulberry32(seed + 固定偏移)`;連混響脈衝(impulse)與佔位取樣都用固定種子合成並快取 → 沒有任何 `Math.random()` 洩漏進輸出。

---

## 檔案結構

```
index.html            外殼：載入順序、全部 CSS、主題變數
app.jsx               主應用(React)：Live 控制 + Studio 面板 + 狀態/事件
components.jsx        UI 元件:Knob/Segmented/Toggle/StyleGrid/Visualizer/Dropzone…
viz.jsx / viz-core.js / viz-live.js / viz-studio.js   視覺化(共用核心 + 兩引擎各自模式)
pet.jsx               桌面寵物吉祥物(可拖曳,資產在 pets/)
prompt.js             文字提示→音樂設定 → window.BGMPrompt(關鍵字/AI 雙模式)
help.js               InfoDot 說明註冊表(小白+專業,三語)
selftest.js           ?selftest=1 頁內自測執行器(→ window.__selftest)
styles-data.js        Live 的 12 風格、7 用途、12 調性定義
audio-engine.js       Live 即時合成引擎 → window.BGMEngine
audio-input.js        音檔/影片解碼 + 切片重混取樣器 → window.BGMInput
i18n.js               繁中 / English / 日本語 字典 → window.BGM_I18N / BGM_LABELS / BGM_LANGS（+ bgmUI/bgmLabel/bgmBlurb 助手）
studio/
  plan.js             SongPlan + 樂理(音階/和弦/段落範本) → BGMTheory / BGMSongPlan
  arrange.js          Composer v2:curated 進行池/voicing/音域分帶 → BGMArrange
  melody2.js          旋律引擎 v2(節奏 cell bank/骨架音高/調性答句)
  melody-rules.js     旋律規則層(canon 複音等)
  composition.js      CompositionEngine(12 風格專屬作曲器)+ PerformanceEngine
  instruments.js      InstrumentEngine:取樣合成/zones/RR/ADSR → BGMInstruments
  synthvoices.js      Native-node 合成音色(24 樂器 patch,v5 預設發聲路徑)
  samples.js          SampleLibrary:真實 WAV 多重取樣/惰性載入/分區/授權驗證 → BGMSamples
  mix.js              MixEngine:6 匯流排/側鏈/限幅/M-S 寬度 → BGMMix
  render.js           RenderEngine + QAEngine → BGMRender / BGMQA
  midi.js             標準 MIDI 檔匯出(type 1)+ 讀回 → BGMMidi
  flac.js             FLAC 無損編碼(FIXED 預測 + Rice)+ 讀回 → BGMFlac
  quality.js          MusicQualityReport + Melody/GrooveCritic + QA v4 垂直面 → BGMQuality
  mixtargets.js       5 種 MixTarget 設定檔 → BGMMixTargets
  assets.js           資產合約 schema + 驗證 → BGMAssets
  golden.js           黃金種子回歸 + 候選排名 + 12 風格雜湊基準 → BGMGolden
  golden-hashes.json  12 風格事件雜湊基準(回歸用)
  reference.js        ReferenceProfile 分析/比對 → BGMReference
  studio.js           Orchestrator + 預設 + 播放 + 匯出 + 測試 → BGMStudio / BGM_PRESETS
samples/              34 個取樣包(24 音高樂器 + 10 鼓組,決定論建模 WAV + MANIFEST)
pets/                 寵物 sprite(otter/fox/cat/corgi/rabbit,catalog + manifest + sheet)
showcase/             產品行銷 campaign：7 張素材、縮圖、contact sheet、manifest 與證據 metadata
tests/                selftest.spec.js(Playwright)· abtest.html(盲測)· regen-golden.html(基準再生)· melody-rules-test.html
server/               可選:AI 提示後端代理(Cloudflare Worker / Vercel·Netlify / Node 三選一,金鑰只在伺服器)
.github/workflows/    selftest.yml — CI:serve → Playwright selftest → JUnit
check-samples.html    取樣包快速檢查工具頁
AGENTS.md / tasks.md / task.md / test-plan.md   治理:協作契約 / backlog / 開發日誌 / 發版門檻
```

**全域物件(瀏覽器 window)**:`BGMEngine`、`BGMInput`、`BGMStudio`、`BGM_PRESETS`、`BGMTheory`、`BGMSongPlan`、`BGMComposition`、`BGMPerformance`、`BGMInstruments`、`BGMMix`、`BGMRender`、`BGMQA`、`BGMQuality`、`BGMMixTargets`、`BGMAssets`、`BGMGolden`、`BGMReference`、`BGM_ACTIVE`、`BGM_I18N`/`BGM_LABELS`/`BGM_LANGS`（+ `bgmUI`/`bgmLabel`/`bgmBlurb`）。

---

## 兩套引擎

| | **v1 即時引擎(Live / BGMEngine)** | **Pro 引擎(Studio / BGMStudio v2/v3)** |
|---|---|---|
| 合成方式 | Web Audio 即時排程(lookahead scheduler) | OfflineAudioContext 離線算繪後循環播放 |
| 風格數 | 12(廣度) | 12 HQ(深度,可量測品質) |
| 樂器 | 程序化合成 voices | 取樣引擎(zones/RR/velocity/ADSR) |
| 混音 | 單一母線 + 殘響 | 6 匯流排 + 側鏈 + MixTarget + 限幅 |
| 用途 | 快速試聽、廣風格、素材重混 | 商用級單曲、品質把關、分軌交付 |

兩者共用同一個視覺化分析器(`BGM_ACTIVE.analyser`),UI 同頁並存。

---

## 品質系統(Pro v3)

### AudioQAReport(訊號層)
`durationSec`、`sampleRate`、`peakDbfs`、`rmsDbfs`、`clippingSamples`、`dcOffset`、`loopSeamScore`、`warnings`、`pass`。

### MusicQualityReport(音樂層)
`motifScore`、`phraseBalanceScore`、`sectionContrastScore`、`harmonicStabilityScore`、`grooveScore`、`repetitionScore`、`densityCurveScore`、`bassMudRisk`、`loopMusicalityScore`、`commercialReadinessScore`、`warnings`、`pass`。

**通過門檻**(`BGMQuality.THRESH`):

| 指標 | 門檻 |
|---|---|
| motifScore | ≥ 0.70 |
| sectionContrastScore | ≥ 0.65 |
| grooveScore | ≥ 0.70 |
| loopMusicalityScore | ≥ 0.90 |
| commercialReadinessScore | ≥ 0.75 |
| verticalDissonanceScore(僅 v2) | ≥ 0.85 |
| voiceLeadingCost(僅 v2) | ≤ 5.0 |
| registerCollisionScore(僅 v2) | ≤ 0.15 |
| motifFidelityScore(僅 v2) | ≥ 0.90 |

**QA v4 垂直面指標**(v4.3.0，Composer v2 Phase 3，`BGMQuality.THRESH4`):`verticalDissonanceScore`(強拍跨軌不協和)、`voiceLeadingCost`(相鄰和弦聲部平均移動半音數)、`registerCollisionScore`(lead 與 chord/pad 持續小二度貼臉比率)、`motifFidelityScore`(同動機×同和聲相位必須完全一致，抓 R2 型重擲回歸)。四項永遠回報；**只在 v2 路徑（`plan.arrange === 'v2'`）作為通過門檰**，legacy 僅報告不把關。v2 下 `commercialReadinessScore` 重新加權：0.7 舊權重 + 0.3 垂直面混合。門檰依 12 風格 × 20 顆黃金種子實測極值校準（最差 vds 0.91、vlc 4.4、rcs 0.12、mfs 1.00）——它們是**回歸防線**：建構即正確的生成器天然接近滿分，踩線 = 生成器有 bug。聽感驗收用隱藏頁 `?abtest=1`（盲測 A/B，`tests/abtest.html`）。

### Critic 自動修正
- **MelodyCritic**:縮小大跳(>7 半音)、register 校正到 [54,80]、過密小節簡化、每段尾與每 4 小節換氣、動機每 2 小節重述、樂句收束到和弦音。
- **GrooveCritic**:力度變化(避免機械感)、intro/break/outro 降密度、確保 ghost notes、段落轉換前補過門、貝斯部分鎖到最近的 kick。

### 黃金種子回歸(`BGMGolden`)
- 20 顆固定種子;`snapshot()` 記錄每顆的事件雜湊 + 分數;`regression(baseline)` 比對變更/退步,基準存於 `localStorage`(依風格分開:`bgm_golden_baseline_<preset>`)。
- `candidates(n)` 隨機生成 N 顆,依 `commercialReadinessScore` 排名,UI 可一鍵「採用」或「匯出最佳」。

---

## 混音目標 MixTarget

每個目標調整:master 響度、lead/bass 增益、reverb 送出、立體聲寬度(M/S)、中頻(~500Hz)遮蔽削減、限幅天花板。

| Profile | 場景 | 特性 |
|---|---|---|
| `streaming_preview` | 串流試聽 | 中性基準 |
| `game_background` | 遊戲背景 | 降 lead、加寬、中頻退讓 |
| `dialogue_safe` | 旁白/對白下墊 | 大幅降 lead、中頻挖深、低響度 |
| `mobile_speaker` | 手機喇叭 | 砍低頻、窄、提 lead |
| `cinematic_trailer` | 預告片 | 寬、深殘響、強低頻 |

---

## 素材 / 授權模型

- **引擎輸出**:原創、版稅自由,可商用。
- **內建樂器**:預設是**程序化合成的佔位音色**(零版權音檔);Studio 另可切換 **真實取樣引擎(SampleLibrary)** 載入多重取樣樂器(首例大鋼琴),走相同 zones/RR/ADSR 路徑。
- **資產合約**(`studio/assets.js`):每個取樣以 schema 描述 — `id / family / rootNote / noteRange / velocityRange / roundRobinGroup / sampleRate / bitDepth / license / sourceUrl / localPath / loopable / peakDbfs / noiseFloorDbfs`。
- **換上真實取樣**:把 manifest 的 `sourceUrl` / `localPath` 指向你的 **CC0 / royalty-free / 自有** 檔案即可;`BGMAssets.validate()` 會擋掉缺 license、警告 peak 過熱 / 取樣率不一致 / 缺必要 family。
- **匯入素材**:`BGMInput`(v1 重混)與 `BGMReference`(參考比對)都只在本機處理,不上傳。

---

## 執行與使用

### 取得專案

```bash
git clone https://github.com/yoyoCadence/VibeBGM.git
cd VibeBGM
```

無需 `npm install` — 專案零建置、零本地依賴(React/Babel/lamejs 由 CDN 載入,需網路)。

### 直接執行
這是純靜態前端,用本機伺服器 serve 專案根目錄後開 `index.html`(必須經 HTTP,`file://` 會被 fetch 取樣包/manifest 的同源限制擋住):

```bash
npx serve .
# 或
python3 -m http.server 8000
```

### 程式化呼叫(範例)

```js
// 產生並播放一首 HQ 電影感循環
BGMStudio.setMixTarget('cinematic_trailer');
BGMStudio.generate({ preset: 'cinematic_epic', seed: 4242, loopSec: 32, mood: 0.35 });
await BGMStudio.play();

// 匯出
const wav  = await BGMStudio.exportWav();
const mp3  = await BGMStudio.exportMp3();      // 需 lamejs
const stems = await BGMStudio.exportStems();   // { DrumBus, BassBus, MusicBus, LeadBus }
const json = await BGMStudio.exportJSON();     // MIDI 式事件 + metadata
const mid  = await BGMStudio.exportMidi();     // 標準 MIDI 檔(.mid)
const flac = await BGMStudio.exportFlac();     // 無損 FLAC

// 品質與回歸
const { quality } = BGMStudio.buildOne({ preset: 'lofi_cozy', seed: 7 });
const ranked = BGMGolden.candidates(20, { preset: 'lofi_cozy' });
const report = await BGMStudio.runTests();     // { passed, total, tests[] }
```

---

## 測試

UI 最底 **Pro 面板 → 執行測試**,或呼叫 `await BGMStudio.runTests()`;也可開 **`index.html?selftest=1`** 跑頁內自測執行器(完整測試 + DOM 檢查,結果渲染成報告頁並寫入 `window.__selftest`)。目前 **81/81 通過**(2026-08-09 本機實測,engine v5.1.0、console 零錯誤),涵蓋:

- 同種子 → 相同 SongPlan / 事件 JSON / 事件雜湊(決定論)
- 編曲含所有必需段落、旋律使用動機變換、過門出現在段落轉換前
- 算繪無破音、無縫循環 seam 分數達標、**真實取樣路徑亦無破音**
- **AudioQA LUFS(ITU-R BS.1770)+ true-peak(4× 過取樣)**、MixTarget 相對響度排序
- **WAV 匯出**:RIFF header、精確位元組長度、時長 ≈ loop
- MusicQualityReport 欄位穩定、MelodyCritic 提升弱旋律、GrooveCritic 補過門
- ReferenceProfile 不儲存旋律/和弦/音符資料
- 資產 manifest 缺 license 會被拒絕、內建 manifest 通過驗證
- **取樣包註冊完整性**(34 包無未引用/懸空)、**播放層不污染作曲**(seek/速度/強度/真實取樣/混音器切換,事件雜湊不變)
- **12 風格事件雜湊基準回歸**(`studio/golden-hashes.json`,非預期變動即 FAIL)
- **參數 wiring + 決定論往返**(每個符號參數改變輸出且可重現;mood/density thread 進 plan)
- **i18n zh/en/ja 鍵集合一致** + help registry 涵蓋所有 InfoDot id
- **真實 React 往返**(記錄→產生紀錄→套用)、無原始鍵外漏、無水平溢出、UI 煙霧
- 黃金種子 loopMusicality ≥ 0.90、同種子+同版本 → 相同事件 JSON

`BGMGolden`:**12 風格**(lofi / cinematic / jazz / ambient / house / synthwave / trap / dnb / bossa / classical / corporate / chiptune)的 20 顆黃金種子皆 **20/20** 通過品質門檻;`hashAll()`/`regressAll()` 對 12 風格事件雜湊做基準回歸。

**CI / 自動化**:`tests/selftest.spec.js`(Playwright:讀 `window.__selftest` 斷言全綠 + 主控台零錯誤)+ `.github/workflows/selftest.yml`(serve → 跑 → 上傳 JUnit)。發版門檻見 `test-plan.md`。

> **跑 Playwright 時請用根路徑 `/?selftest=1`,不要用 `/index.html?selftest=1`**:`npx serve` 預設啟用 clean-urls,會把 `/index.html` 301 到 `/index` 並**丟棄 query string**,自測就不會啟動(spec 已改用根路徑,並在 query 遺失時立即失敗)。
>
> **執行時間**:完整自測含 12 風格離線算繪,是分鐘級而非秒級 — 暖快取約 40–50 秒,CPU 降速 6 倍約 90 秒,冷啟動更久。spec 等待上限預設 **900 秒**,可用環境變數 `SELFTEST_TIMEOUT_MS` 覆寫;執行中每 30 秒輸出一次心跳,方便區分「跑很慢」與「卡住」。

---

## ⚠️ 重要注意事項

> 匯出/正式開發前務必讀過這一節。

1. **「商業可賣級」的誠實定義**
   本引擎是高品質**程序化合成 + 混音/母帶處理**,適合自媒體、直播、店面、遊戲、App 背景音。它**不是** AI 母帶模型,不會達到大型生成模型那種錄音室擬真度。要更高擬真度,請走「資產合約換上真實 CC0 取樣」這條路。

2. **離線算繪速度(效能)**
   HQ 算繪在瀏覽器約 **0.4× 實時**(32 秒循環 ≈ 需等十幾秒,UI 有轉圈提示)。`renderStems` 會算 4 趟。**候選排名、黃金回歸、品質報告是純符號運算,不需算繪 → 很快**。長循環(>60s)請預期等待,正式版可考慮搬到 Web Worker / WASM 或伺服器端 offline render 加速。

3. **影片/音檔解碼的備援路徑**
   `BGMInput` 先試 `decodeAudioData`;失敗時退回「以 media element + MediaRecorder 錄製再解碼」,此備援**上限約 30 秒**且依瀏覽器編碼支援度而定。冷門容器/編碼可能失敗,請以 mp3/wav/m4a/mp4/mov/webm 等主流格式為主。

4. **MP3 匯出相依 `lamejs`**
   目前由 CDN 載入。離線/正式版請改成本機打包,並確認授權(LAME/lamejs 為 LGPL)。沒有 `lamejs` 時 MP3 會丟 `mp3-unavailable`,WAV 不受影響。

5. **決定論的邊界**
   決定論成立於「相同 settings + seed + **引擎版本**(`BGMStudio.ENGINE_VERSION`)」。**任何會改變音樂邏輯的修改都應該 bump 版本號**,否則黃金基準會與舊版不可比。改演算法前先存好基準、改完跑回歸。

6. **`localStorage` 鍵位**
   使用者設定 `bgm_settings`、主題 `bgm_theme`、重點色 `bgm_accent`、語言 `bgm_lang`、混音目標 `bgm_mixtarget`、HQ 風格 `bgm_hqpreset`、黃金基準 `bgm_golden_baseline_<preset>`。清除這些會重置使用者狀態,請勿在程式他處覆寫。

7. **瀏覽器自動播放政策**
   AudioContext 需要使用者手勢才能啟動;首次播放一定要由點擊觸發(UI 已遵守)。

8. **生產建置:移除 in-browser Babel**
   目前用 `@babel/standalone` 在瀏覽器即時轉譯 JSX(主控台會有提醒)。正式版請**預先編譯** JSX、固定/自帶相依版本(React 18.3.1 已釘版+SRI),避免 CDN 失效與執行期轉譯成本。

9. **數值精度**
   QA 的 `peakDbfs` 以正規化到 ~−1 dBFS 為目標;若改了 Mix 增益鏈,務必重看 QA 確認沒有破音(`clippingSamples` 應為 0)。

10. **已知警告:播放時 React「Maximum update depth exceeded」**
   development build 下點「▶ 播放」後 console 會出現 2 則此警告(某 useEffect 高頻 setState);功能不受影響,載入時與 `?selftest=1` 模式下不出現。修復列於 [tasks.md](tasks.md) B1。

---

## 部署(GitHub Pages)

架構與 GitHub Pages **完全相容**:純靜態、零建置、所有資產相對路徑(`samples/…`、`pets/…`)、無 SPA routing、無 server 需求;repo 約 21MB。步驟:

1. GitHub repo → **Settings → Pages → Deploy from a branch** → 選 `main` / root。
2. 部署後開 `https://<user>.github.io/VibeBGM/` 驗證:可生成、可播放(需點擊手勢)、可匯出;再開 `?selftest=1` 線上跑一輪全綠。

注意:頁面仰賴 unpkg CDN(React/Babel/lamejs)與 Google Fonts;要做到「完全自足離線」需先完成生產建置管線(tasks.md R-A)。`server/` AI 代理是**另外部署**的可選件(Cloudflare/Vercel/Node,見 [server/README.md](server/README.md)),與 Pages 靜態站互相獨立。

---

## 更新紀錄 Changelog

### v1.0 — 即時合成器
- 12 風格 × 7 用途的即時生成、素材重混(音檔/影片抽軌切片變調)、WAV/MP3 匯出、4 主題、三語介面。

### v2.0 — Pro 架構
- 分層引擎(SongPlan/Composition/Performance/Instruments/Mix/Render/QA)。
- 首個 HQ 風格 `lofi_cozy`;段落編曲、動機優先旋律、取樣樂器、6 匯流排混音、側鏈、無縫循環、AudioQAReport、分軌/JSON 匯出、測試套件。

### v3.0 — 品質可控
- MusicQualityReport + MelodyCritic/GrooveCritic 自動修正。
- 黃金種子回歸(20 顆)+ 候選排名 + 匯出最佳。
- ReferenceProfile 比對(隱私設計)、資產合約 + 驗證、5 種 MixTarget。
- 雙報告 UI、警告依嚴重度排序、16/16 測試、golden 20/20。

### v3.0(本次)— 第二個 HQ 風格 + 正確性/效能
- 新增 **`cinematic_epic`(電影感)** HQ 風格:獨立作曲器(弦樂鋪底、七和弦、稀疏鋼琴動機、管弦打擊)、4 種新管弦樂器、走完整品質管線(commercial 0.93、零警告)。
- **Lo-fi 逐位元不變**(golden 仍 20/20);混響改為**種子決定論**(原 `Math.random` 會讓每次匯出殘響不同);**取樣只烘焙當前用到的**並加 PCM 快取;修掉測試競態 → 16/16。
- UI 新增 **HQ 風格切換**,黃金基準改為依風格分開儲存。

### v3.1(本次)— 第三個 HQ 風格 + 更穩健的 motif 指標
- 新增 **`jazz_lounge`(爵士酒廊)** HQ 風格:獨立作曲器 `composeJazz`(走路貝斯、七和弦 Rhodes 伴奏、ride「spang-a-lang」+ 刷鼓 2/4、三連音搖擺直接寫進音符位置)、新增立奏貝斯 + 爵士刷鼓組(共 6 個新佔位取樣並登記進資產合約)。
- **bassMudRisk** 新增 `tightBass` 修正:pizzicato 立奏貝斯衰減快,走路貝斯(4 音/小節)不再被誤判為低頻混濁。
- **motif 指標**改為「小節輪廓 recall」與「樂句音程重現 recurrence」的**單調融合**(只加不減)→ 去除單一指標的離散雜訊,三風格 golden 全部 **20/20**,且 lofi/cinematic 事件輸出逐位元不變。
- 引擎版本 bump 至 **v3.1.0**;Jazz 離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音、縫接 0.99)。

### v3.2(本次)— 第四、五個 HQ 風格(Ambient + House)
- 新增 **`ambient_drift`(環境漂浮)**:演化 pad 鋪底(每 2 小節長音 + 八度泛光)、sub drone 根音、稀疏鐘聲動機(大量留白)、柔和脈動鼓床(felt kick + shaker + rim);五聲音階、高殘響。
- 新增 **`house_groove`(浩室)**:四四踩鼓、off-beat 開鈸、2/4 拍手、七和弦 off-beat stab、滾動 pluck 貝斯、pluck 主旋律;energy 分段給出清楚的 intro/break/build 動態。
- 新增 13 個佔位取樣(演化 pad×2、鐘聲×2、drone、shaker、rim、house kick、開鈸、拍手、house bass×2、pluck×2)並登記進資產合約(總 46 項、18 family、零缺 license)。
- **五風格 golden 全部 20/20**,既有三風格事件輸出逐位元不變;兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音)。引擎版本 bump 至 **v3.2.0**。

### v3.3(本次)— 第六、七個 HQ 風格(Synthwave + Trap)
- 新增 **`synthwave_drive`(合成波駕駛)**:16 分音琴音貝斯驅動、gated 類比 pad(8th 脈衝)、明亮鋸齒 lead 動機、80s gated 鼓(kick 1&3、大小鼓 2&4)。
- 新增 **`trap_night`(堤克夜)**:808 貝斯(滑音)、half-time 鼓骨架、滾動三連音/16 分 hi-hat、陰暗鐘聲動機、低頻留白。
- 新增 17 個佔位取樣 + 7 個樂器/鼓組 manifest,並登記進資產合約(總 64 項)。
- **七風格 golden 全部 20/20**,既有五風格無回歸;兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音、縫接 0.99+)。引擎版本 bump 至 **v3.3.0**。

### v3.4(本次)— 第八、九個 HQ 風格(Drum & Bass + Bossa Nova)
- 新增 **`dnb_runner`(鼓打貝斯)**:~174bpm two-step 碎拍、reese/sub 滾動貝斯、明亮 off-beat stab、切分 lead 動機、16 分 hi-hat + ghost snare。
- 新增 **`bossa_cafe`(巴薩諾瓦)**:尼龍吉他切分伴奏、two-feel 軟貝斯(根–五)、clave rim 節奏 + 沙鈴、柔和尼龍 lead;為過對比門檻 break 不放打擊、build 加密。
- 新增 16 個佔位取樣 + 8 個樂器/鼓組 manifest,並登記進資產合約(總 80 項、19 family)。
- **九風格 golden 全部 20/20**,既有七風格無回歸;兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音)。引擎版本 bump 至 **v3.4.0**。

### v5.1.0(本次)— Composer v2 Phase 5c:低音層脈動化(R9)
第三輪盲測(R8 換 native-node 後低音仍難聽、與 Live 有差距):證明差距不在發聲方式,在**低音層編曲密度**。挖 Live 低音配方(根音 −12、每小節 2–4 顆短衰減音、midi 50 以下無他物)對照 Studio,發現 cinematic/ambient/classical 的低音都是**一顆音撐滿整小節**(100% coverage 的不換氣踏板)→ 持續壓耳 → 聽 5 秒就煩躁。
- **三處長踏板改寫成 Live 式脈動**(`composition.js`,只動這 3 個 preset 的 bass 事件):cinematic 一小節兩顆衰減根音(1.7+1.5 拍)、ambient sub 留 28% 小節尾氣口、classical two-feel(根音+五度/根音,有間隙)。synthvoices 對應把 subbass/adrone 的 ADSR sustain 降低、release 縮短,長音真衰減而非平推。
- **反 drone 不變量**(selftest):midi<48 低音**單音時長 ≤80% 小節**——genre-neutral,catch 牆式踏板卻放行密集但正當的低音(jazz walking bass 時間覆蓋 95% 但每音是短撥奏,longest note 僅 23% 小節)。曾試「union coverage ≤92%」被 jazz 誤殺,改用 longest-note 才對。
- **只 cinematic_epic / ambient_drift / classical_grand 三風格雜湊改變**(INTENTIONAL,已重簽 v5.1.0 baseline),其餘 9 風格逐位元不變;selftest **81/81**。
聽感驗收:`?abtest=1` 音色模式複測 cinematic / classical / ambient(此輪比同一發聲層下、新舊低音編曲),低頻不再持續壓耳;bossa/jazz 不退步。

### v5.0.0 — Composer v2 Phase 5b:音色引擎重寫(R8,native-node 合成)
第二輪盲測定案(cinematic 更糟、classical/synthwave/trap 低音依舊煩躁):單樣本烘焙 + 變速播放這個架構每修一處冒新 artifact,而 Live 同批音色用戶認可——差異在 Live 每音符真頻率發聲。故不再修補,把 Live 驗證過的 native-node 架構移植進離線算繪(R8):
- **`studio/synthvoices.js`(新)**:24 個樂器 node patch——真 OscillatorNode(band-limited、零 aliasing)、真 BiquadFilter(bass 固定 Hz 永遠暗、lead 溫和 key-track)、ADSR 依實際音長(無斷氣、無 loop 接縫)、固定 Hz LFO 颫音、cents 制 detune、mono-low 政策(midi<50 單聲部+sine 基底)、trap tbell 改調泛音。
- **接線**:`playNote` 優先度 = 真取樣包 → node 合成(預設)→ 烘焙 PCM(`useNodeSynth:false` 退路);鼓維持烘焙。render 層改動,作曲/混音/QA/golden 零改動(雜湊與 v4.4.0 全同)。
- **盲測頁「音色 A/B」模式(預設)**:同一 v2 作曲烘焙 vs 合成隨機盲放;舊「作曲 A/B」保留。
- **selftest 80/80**:patch 覆蓋、三風格 node 算繪零破音、重複算繪穩定(容差內)、烘焙退路乾淨、golden 20/20;record 檢查改 localStorage 計數(修面板收合誤報)。
聽感驗收:`?abtest=1` 音色模式複測 cinematic / classical / synthwave / trap / lofi。

### v4.4.0 — Composer v2 Phase 5:樂器引擎升級(R7 低音層音色修復)
對應《音樂生成邏輯重設計.md》R7 + Phase 5,由 2026-07 盲測定案(用戶回報:多風格低音循環層不舒服,cinematic 渾濁、house「破嗓」,bossa 正常)。render 層改造:
- **多 zone 採樣**:每樂器不再是單一樣本硬拉 0–127——bass 族 4 個 root(C1/C2/C3/C4)、旋律族 6 個 root(C2–C7),`mz()` 以中點切界,播放速率永遠 ≤ ±6 半音(1.41×)。同一產生器以 `_KT` key-tracking 每 zone 烘一份原生音高樣本;`lp()` 截止隨 zone root 追蹤,polyBLEP 依各 zone 基頻 band-limit——內建濾波/包絡/顫音不再被重採樣拉歪。修復前實測偏移:house bass +14 半音(2.24×)、synthwave +22(3.56×)、corporate +31(5.99×)。
- **sustain loop**:pad / strings / subbass / apad / adrone / swpad / sqlead / sqbass 設穩態段 loop 點(等功率 crossfade 烘焙、無縫回繞),長音不再中途斷氣(修復前 ambient 2 小節 pad 6.86s > 樣本 4.2s)。
- **樣本加長**:swlead 1.0→2.0s、reese 1.0→1.6s、dsub 1.1→1.6s、sqlead 0.7→1.6s、sqbass 0.5→1.2s(加 sustain floor),消除衰減中途截斷的尾部咔聲。
- **corporate bass 轉位 bug**(作曲層):反拍填音誤用中音域和弦音(midi 55–67),改回 bass 音域 root/fifth −12(`composition.js`)。**只有 corporate 雜湊改變**(246bf764 → 6f084c43),其餘 11 風格與 v4.2.0 逐位元相同,基準已重簽。
- **sampleCoverage 自檢**(selftest ×2):全風格掃描斷言「每音符離最近 zone root ≤7 半音」+「非 loop 非自然衰減樂器的音長不超過樣本」——render 層自己的 correct-by-construction 防線。
- 驗證:selftest **74/74**、12 風格 golden 20/20、QA4 極值不變、決定論通過。注意:多 zone 烘焙使首次生成/自測稍慢(快取後不影響)。聽感驗收:用 `?abtest=1` 複測 cinematic_epic / house_groove。

### v4.3.0 — Composer v2 Phase 3:QA v4 垂直面指標 + 門檻校準 + 盲測頁
對應《音樂生成邏輯重設計.md》Phase 3(L5 + §6)。**純分析層發布——事件雜湊與 v4.2.0 完全相同,音樂邏輯零改動**:
- **四個垂直面指標**(`quality.js analyzeVertical`,符號層、免算繪):`verticalDissonanceScore`(強拍跨軌 m2/M7/三全音,jazz/lofi/bossa 七和弦語彙白名單減罰)、`voiceLeadingCost`(相鄰和弦聲部平均移動半音數)、`registerCollisionScore`(lead 與 chord/pad 持續 ≥0.2 拍的小二度貼臉;shimmer 層排除)、`motifFidelityScore`(同動機×同和聲相位必須完全一致;終止改寫小節與 outro 排除——抓的正是 R2 型「每次出現重擲」回歸)。
- **動機識別標籤**:`melody2.js` 音符新增 `mkey`(動機+發展參數)與 `skel`(骨架音)欄位,供指標精確對齊「同一動機」;不影響事件雜湊。
- **門檻校準**:12 風格 × 20 黃金種子掃描極值後定案 vds ≥ 0.85、vlc ≤ 5.0、rcs ≤ 0.15、mfs ≥ 0.90;**只把關 v2 路徑**,legacy 僅報告。v2 的 `commercialReadinessScore` 重新加權納入垂直面(0.7/0.3)。
- **盲測頁**:`?abtest=1` → `tests/abtest.html`。每風格 5 顆固定種子 × {v1(legacy), v2} 共 10 段隨機盲放,1–5 評分 +「難聽時刻」時間戳,完成後揭盲出中位數與 §6 驗收判定(v2 ≥ 4 且不輸 v1),結果存 localStorage、可匯出 JSON。
- 驗證:12 風格 golden **20/20 含新門檻**、事件雜湊與 v4.2.0 全部一致(基準僅 bump 版號)、決定論通過、VARIETY 8/8;regen-golden harness 新增 QA4 極值掃描。

### v4.2.0 — Seed Variety Pack:同風格不同種子=真的不同的歌
問題:Composer v2 收緊隨機性後,換種子常聽起來幾乎一樣。解法:把種子接上**多條安全變化軸**(全部仍在和弦音/級進約束內——更不同,但不會更難聽):
- **進行**:4 條 curated 進行均勻抽選(原本 3 條且 50% 偏壓首條);另有 ~28% 種子改半速和聲(每和弦撐 2 小節),整體氛圍立刻不同。
- **旋律**:cell bank 擴充到每風格 4–6 個;輪廓模板 3→5(新增 valley/wave);種子另選「色彩音」(動機從根音/三音/五音起)、音域偏移(±2 半音)、發展策略(Avar/build 三種方案)。
- **琶音**:4 種行進形狀(上行/下行交替/鐘擺/斷裂三度)。
- 驗證:12 風格 golden 20/20、決定論通過、**8 顆種子旋律簽名 8/8 全不同**(harness 新增 VARIETY 檢查)、基準重建。

### v4.1.0 — Composer v2 Phase 2:旋律引擎 v2(correct by construction)
對應《音樂生成邏輯重設計.md》Phase 2,新增 `studio/melody2.js`,`arrange:'v2'` 下**完全取代**隨機漫步 lead:
- **節奏 cell bank**:每風格 2–4 個 16 分格節奏 cell(含重音位),旋律節奏天生具風格語彙(lofi 後半拍慵懶、jazz swing、bossa 切分、cinematic 長音),句尾固定留白換氣。
- **骨架優先音高**:重音位=和弦音(依 arch/rise/descend 輪廓模板,apex 靠黃金分割);弱拍=骨架間級進經過/鄰音。不協和音**生不出來**,不再靠事後補丁。
- **調性答句移植**:動機跨和弦重複=「第 k 個和弦音→第 k 個和弦音」純函數映射,零重擲 → 每次重複聽得出是同一動機。
- **問答句終止**:A/Avar 句尾停屬音(半終止)、B/build 停和弦根音、全曲收在主音(或末和弦根音)+級進導入;最終音強制對齊三和弦音(loop cadence)。
- **melodyRole**:hook(lofi/jazz/bossa/cinematic/synthwave/classical/dnb)完整旋律;arp(house/corporate/chiptune)和弦音琶音+方向翻轉;texture(ambient/trap)稀疏長音。
- melody-rules 層在 v2 下僅保留 canon 複音;MelodyCritic 降為音域保險網(舊路徑 `arrange:'legacy'` 完整保留)。
- 品質指標對齊:動機簽名改方向量化(調性答句算同一動機)。12 風格 golden **全部 20/20**、決定論驗證通過、基準重建。

### v4.0.0 — Composer v2 Phase 1:讓每種風格都更好聽(止血包)
對應《音樂生成邏輯重設計.md》Phase 1,四個 quick wins(新增 `studio/arrange.js`):
- **Curated 進行池**:刪除 SongPlan 的隨機 ±1 度變體(可能撞出減和弦/怪進行);每風格改為 3 條人工挑選的循環進行,seed 從池中選(約半數機率用風格原進行)。
- **Voicer 聲部連接**:chord/pad 和弦堆疊不再是平行根位;以「最近轉位 + 每聲部最小移動」重新配置,並收進固定伴奏音域帶(MIDI 50–67)。
- **減和弦代換**:對根音的 b5 在非慣用風格(jazz/lofi/bossa 白名單外)自動剔除、改雙根音。
- **Lead 音域分帶**:主旋律中位數落在伴奏帶內時整軌 +12,與和弦不再同八度打架。
- **旋律規則層 keyed rng**:同一動機在同一和弦相位下的修飾決策改用位置鍵雜湊 → 每次出現長得一樣(動機同一性),不再逐音重擲。
- 全部決定論;`settings.arrange='legacy'` 可走舊路徑。12 風格 golden 全部 **20/20**、雜湊基準重建(`tests/regen-golden.html` 可再生)。引擎版本 bump 至 **v4.0.0**。

### v3.5 – v3.15(本階段彙整)— 完整化、互動與測試
- **12 風格專屬作曲器**(補 Classical / Corporate / Chiptune;v3.5)。
- **真實取樣引擎 SampleLibrary**(v3.7):多重取樣分區、惰性載入、決定論建模音色;**34 包全建模**(音高 24 + 鼓組 10),12 風格皆可切「真實取樣」,golden 不受影響。
- **互動升級**:進度條(seek)+ 速度倍率(變調/不變調雙模式)、復原/重做(undo/redo)、各聲部樂器替換、單段重生(section reroll)、自適應分層(vertical remix,Live+Studio)、段落序列(Intro/Loop/Outro 三段匯出)。
- **音色修正**:去諧過量(detune beating)全面校正(ambient/synthwave pad+lead、cinematic 弦樂)。
- **全參數涵蓋**:記錄/還原/匯出對齊所有會影響輸出的參數;混音器 preview vs 匯出烘焙分離。
- **品質量測**:AudioQAReport 加 **LUFS(BS.1770)+ true-peak**;**12 風格事件雜湊基準回歸**(`golden-hashes.json`)。
- **測試體系**:`runTests()` 擴至 **69/69**;`?selftest=1` 頁內執行器 + `window.__selftest`;Playwright spec + GitHub Actions CI;完整 `test-plan.md`。
- 引擎版本 **v3.15.0**。

### v3.4 — 第八、九個 HQ 風格(Drum & Bass + Bossa Nova)

---

## 未來規劃路線 Roadmap

> 以下為建議方向,未排定時程。

**短期**
- [x] 第三～九個 HQ 風格(Jazz / Ambient / House / Synthwave / Trap / DnB / Bossa),沿用品質管線。
- [ ] 候選曲「批次算繪 + 打包 ZIP 下載」。
- [x] 把真實 CC0 取樣接進資產合約(明顯提升音質)— SampleLibrary v3.7.0:真實 WAV 多重取樣 + 惰性載入,首例大鋼琴(classical/jazz/corporate);bundled WAV 為決定論物理建模(免版稅),MANIFEST 的 dropIn 已對應 VCSL Kawai(CC0)檔名,換真錄音不需改碼。
- [ ] 變調素材重混改用 phase-vocoder(變調不變速)。

**中期**
- [ ] 離線算繪搬到 Web Worker / WASM(或伺服器 offline render),解長循環速度。
- [x] LUFS 整合響度量測(ITU-R BS.1770)+ true-peak — 已進 AudioQAReport(v3.15);MixTarget 絕對 LUFS 對齊由「響度正規化」開關完成;響度範圍 LRA 與短期響度最大值(EBU Tech 3342)也已進 AudioQA,Studio 的響度表會畫出整合 LUFS 與目標刻度。
- [ ] 真正的 MIDI(.mid)匯出(目前是 MIDI 式 JSON)。
- [ ] 預設/專案存讀(匯出設定檔)、使用者自訂風格範本。

**長期**
- [ ] 使用者可調的編曲範本編輯器(段落/能量曲線)。
- [ ] 取樣包格式與市集(社群可上傳 CC0 樂器包)。
- [ ] 影片時間軸對齊(依場景長度/節點自動生成段落)。
- [ ] 行動裝置優化與 PWA 離線安裝。

---

## 技術棧與相依

- **執行環境**:現代瀏覽器(Web Audio API、OfflineAudioContext、MediaRecorder)。
- **UI**:React 18.3.1(UMD,釘版 + SRI)+ 瀏覽器端 Babel(正式版請預編譯)。
- **MP3**:`lamejs` 1.2.1(LGPL,目前 CDN,正式版請自帶)。
- **無建置步驟、無 npm 相依、無後端**:純靜態檔案即可部署。

---

## 名詞對照

| 英文 | 中文 | 說明 |
|---|---|---|
| SongPlan | 樂曲計畫 | 決定論的曲子骨架(速度/調性/段落/和弦) |
| motif | 動機 | 旋律的最小記憶單元 |
| voicing / comp | 和弦配置 / 伴奏 | 和弦怎麼彈 |
| round-robin | 輪奏 | 同一音重複觸發時換不同取樣,避免機械感 |
| sidechain ducking | 側鏈閃避 | kick 響時短暫壓低 bass,讓低頻不打架 |
| seam score | 接縫分數 | 循環點是否會「啵」一聲的量化 |
| stem | 分軌 | 各匯流排單獨匯出的音軌 |
| golden seed | 黃金種子 | 用來回歸測試的固定種子集 |

---

_本專案所有音樂為引擎即時/離線生成,版稅自由可商用;內建樂器為合成佔位音色,零版權音檔。_
