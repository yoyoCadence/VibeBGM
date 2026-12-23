# BGM Studio — 待辦實作清單(task.md)

## 🆕 Studio 面板折疊分組 + 旋律規則總開關 + 寵物拖曳 ✅ 已完成(v3.16.0)
- **Studio 折疊分組**:18 個區塊歸成 3 組可折疊群組(`StudioGroup` 元件)— 🎼 創作設定(預設展開)/ 🔊 聲音·混音·編輯(收合)/ 📊 品質與分析(收合)。`grpOpen` state + localStorage `bgm_grpopen` 持久;三語標題。
- **旋律規則總開關**:Studio「旋律規則」最上方「開/關」— 關閉時 `plan.melodyRules=null` 走引擎原始旋律、隱套組顯提示;同 seed 開↔關即可 A/B 比較。狀態進 paramSnap/undo/history。
- **寵物可拖曳**:pointer 事件(滑鼠+觸控)抓寵物拖到任意位置(水平+垂直),放開後在新高度續走;位置存 `bgm_pet_pos`。
- 全程 golden 12/12 逐位元不變。

## 🆕 段落序列(Intro/Loop/Outro · horizontal resequencing)✅ 已完成(v3.14.0)
- Studio 標記哪些段落是「循環」,前面自動=intro、後面=outro。**App 內即時試聽 + 三段匯出**(使用者標完不用匯出就能聽)。
- 引擎:`setLoopRegion(start,end)` 以小節邊界定義;預覽時 BufferSource loopStart/loopEnd 鎖循環區(0→end 播一次=intro,再循環),`releaseToOutro()` 設 loop=false 播完尾段;`exportRegions()` 依樣本邊界切 intro/loop/outro 三檔(tape 變速先重取樣再切)。
- snap.loop 記錄/還原。驗收:三段檔大小正確(intro 1.1M/loop+outro 2.3M)、整首=只 loop、golden 20/20。InfoDot `sequence` 三語。

## 🆕 自適應分層音樂(vertical remix)✅ 已完成(v3.13.0,Live+Studio v3.13.1)
- **Studio + Live 兩引擎都有**「強度」滑桿:低=和聲(平靜)→ 依序加貝斯→鼓→主旋律(→FX,Studio)→ 100%=全部。
- **Live(v3.13.1)**:`_allEvents` 標記每事件 layer(harmony/bass/drums/lead),`_fire` 依 `_layerGain` 套即時 gain——**真即時、零重算**(改 intensity 立刻影響後續音符);export 走 renderOffline → _fire 自然烘焙;snap.liveIntensity 記錄/還原。
- **Studio**:`_layerGain` 折進 busGain(預覽)+ mix bus(匯出烘焙)。
- 兩者 smoothstep 淡入窗一致;強度=1 逐位元中性、golden 20/20。驗收:Live/Studio 低=只和聲、export 烘焙(diff>100)。

## ⚠️ 跨功能必做檢查表(每加一個新參數/狀態都要走一遍 — 避免再漏)
> 教訓:任何**會影響音樂輸出的新參數**,都必須同步接進以下所有點,否則記錄/還原/復原/匯出會漏。

### 🔍 全參數記錄/匯出審查(v3.12.1)✅ 已逐一檢查
逐一檢查所有可調整音訊參數的「記錄」與「匯出」涵蓋:
- ✅ **已完整涵蓋**(記錄+匯出):風格/用途/遊戲類型、心情種子、BPM、情緒、密度、混響、調性、種子、鼓組開關、循環長度、素材重混(mix/shift)、樂器替換(instSwap)、段落重生(sectionVars)、混音器(mixState)、混音目標(mixTarget)、速度+模式(speed)、HQ 風格/preset。
- 🛠 **本次修補:即時音色(tone:明亮/溫暖/空間)** — 原本只在預覽生效,**記錄與匯出都漏**。已修:`_applyToneOffline` 在匯出時離線套用同一條 brightness LPF→warmth shelf→space reverb 鏈(seeded IR 確保可重現);snap 補 tone、applyHistory 還原。驗收:tone 改變匯出位元組(diff 3958)、同 tone 匯出決定論一致、golden 20/20。
- ✅ **useRealSamples(真實取樣開關)**:現已納入記錄(v3.12.1)— snap 存布林,applyHistory 還原並自動 preload 樣本包再切換;匯出本就讀當前值。


**A. 新增「影響輸出的參數」時,必接的 6 個點**(以 instSwap / sectionVars 為範本):
1. [ ] React state + localStorage 持久化
2. [ ] 引擎讀取(Live: settings.X 進 generate;Studio: plan.X 進 buildOne/perform)
3. [ ] **生成紀錄 snap**(recordHistory 的 `snap: {...}`)+ **applyHistory 還原**
4. [ ] **復原/重做**(undo 的 paramSnap + applyParams 還原)
5. [ ] Studio 自動重生 effect 的**依賴陣列**(否則改它不會標 stale)
6. [ ] **決定論驗證**:不傳該參數時 golden 必須仍 20/20(逐位元等同預設)

**B. 已知的狀態涵蓋現況**(✅=已涵蓋全部 6 點):
- ✅ st 全部欄位(bpm/mood/density/…/seed/instSwap)、hqPreset、hqPurpose、mixTarget、hqInstSwap、hqSectionVars(段落重生)
- ⚠️ **mixState(混音器)/ tone(即時音色)刻意不進記錄/undo**:它們是 preview-only(不影響決定論輸出),記錄只在 mixState(歷史 snap 有存 mixState、undo 無)。若日後要讓 undo 也涵蓋混音,需另接。
- ⚠️ **useRealSamples(真實取樣開關)不進記錄/undo**:屬引擎模式而非創作參數;切換僅影響音色來源、不影響事件。如需納入需另接 6 點。

**C. 每個新 UI 控制必附**:三語 i18n、InfoDot(小白+專業)、「⚡即時」或「↻ 需重新生成」標籤、行動裝置 RWD。

**D. 決定論鐵則**:seek/速度/混音器/即時音色 = 播放層,永不進 buildOne/SongPlan/事件/種子;golden 全風格 20/20 是每次提交的硬門檻。

## 🗺 執行順序總表(後續全做 — 依此推進)
> 確認:以下全部都要做,依價值/相依性排序。完成一項就打勾並移到對應的「已完成」區。
1. [x] **進度條(seek)+ 速度倍率** ✅ v3.9.0 — 見下方完成記錄
2. [x] **復原/重做(undo/redo)** ✅ v3.9.0 — 見下方完成記錄
3. [x] **各聲部樂器替換** ✅ v3.10.0 — 見下方完成記錄
4. [x] **單段重生** ✅ v3.11.0 — 見下方完成記錄
5. [x] **自適應分層音樂(vertical remix)** ✅ v3.13.0 — 見下方完成記錄
6. [x] **段落轉場 / stinger(horizontal resequencing)** ✅ v3.14.0 — 見下方
7. [ ] **對影片/命中點同步** — 對齊場景 marker/剪輯點
8. [x] **真實 LUFS + true-peak 計量** ✅ v3.16.0 — 量測 BS.1770 已於 v3.15;本次補**LUFS 正規化到 MixTarget 目標響度**(串流 −14/電影 −16/遊戲 −18/對白 −23)+ 4× true-peak 守峰,**可自訂目標值**(LUFS + dBTP 可編輯,預設跟隨 profile),可開關、進記錄/還原/undo。
9. [ ] **文字提示→音樂** — `window.BGMPrompt` 雙模式:**關鍵字**(三語字典即時解析,離線)+ **AI 智慧**(呼叫 Claude CLI 走訂閱額度;使用者亦可選 Anthropic/OpenAI 金鑰,LLM 回傳受限 JSON → 驗證/夾值)。兩者走同一條 `update()` 驅動 Live+Studio;AI 失敗自動回退關鍵字。
   - **決策記錄(2026-06-25)**:不依賴 API key token 購買,改呼叫 Claude CLI,只吃訂閱額度。優點:成本透明、無額外支出、與開發流程整合。實作檢查清單:
     - [ ] Claude CLI 環境可用(anthropic/prompt-caching 相容)
     - [ ] HTML client 呼叫 CLI(IPC/stdio/socket 方案)
     - [ ] 落回關鍵字(CLI 不可用/超時)
     - [ ] 決定論:同提示詞 → 同 JSON 輸出(seed seeding)
10. [ ] **真實 .MID 匯出** + 匯出格式/位元率選項(OGG/FLAC/AAC、bitrate、bit depth)
11. [ ] **歌曲結構編輯器** + A–B 循環區段 + piano-roll 手編
12. [ ] **手動和弦進行/調式編輯**
13. [ ] **參考曲匹配生成** + 匯入音訊 stem 分離
14. [ ] **完整專案存讀/瀏覽** + 使用者預設/收藏/標籤 + 鍵盤快捷 + 批次匯出
15. [ ] **遊戲用 loop metadata**(OGG/WAV 樣本級循環點)+ 變速 tempo map + 各軌 EQ/聲像
16. [x] **CC0 音色包**逐批建模(高→中→低優先)✅ v3.15.0 — 33/33 全完成



## 🆕 速度雙模式(變調/不變調)+ 記錄/匯出 ✅ 已完成(v3.12.0)
- 速度控制加模式切換:**不變調(tempo)**=變速音高不變;**變調(tape/nightcore)**=變速且升高(電影 2 倍速爽感)。
- Live:兩模式都即時(tape 在 _fire 把音高×rate;tempo 時間軸縮放)。Studio:tape 即時 playbackRate;tempo 走重新算繪(_speedAdjusted 把 perf 時間×1/rate、bpm×rate,音高不變)。
- 匯出正確:tape 把成品重新取樣(變快+升高);tempo 重新算繪縮放(音高不變)。修了 export 用快取導致 tempo 沒縮放的 bug。
- 速度+模式進記錄/套用(snap.speed = {liveRate,liveSpMode,hqRate,hqSpMode})。驗收:UI 兩組模式鈕、Live/Studio 雙模式、tape/tempo 匯出各半長、golden 20/20。

## 🆕 紀錄涵蓋 Studio 全參數修正 ✅ 已完成(v3.11.0)
- 發現缺口:生成紀錄的 snap 原本只存 `{ st, hqPreset, mixTarget, mixState }`,**漏掉** hqPurpose、樂器替換、段落重生 → 套用無法重現。
- 修正:snap 補上 `hqPurpose / instSwap / sectionVars`;applyHistory 還原全部,段落重生在 regenerate 後以 setTimeout(90ms)重新套用(applyingHistory ref 防止 param effect 清掉)。
- 段落重生可完整重現:salted seed 決定論 → 相同 (seed, 重骰次數) 必得相同 splice。驗收:reroll B×2 → 記錄 → 切走 → 還原 → perf 逐位元相同;golden 20/20。

## 🆕 單段重生(段落 reroll)✅ 已完成(v3.11.0)
- Studio 可只重骰一個編曲段落(intro/A/Avar/B/build/outro),其餘**逐位不變**。
- 實作:`rerollSection(name)` 以 salted seed 產生變體,只把該段落**時間範圍**內的 perf 事件覆寫進 base(連 humanize 微抖都保留),避開 perform 順序 RNG 外溢;comp 同步拼接供 quality/viz。架構確認:arrangement 與 seed 無關 → 邊界對齊。
- 渲染保留:`hqRenderPlay` 偵測 sectionVars 非空時渲染現有 this.last(不 regenerate);改參數或重生整首 → sectionVars 重置。
- UI:段落籌 + 🎲 重骰 + ·次數徽章 + ↺ 還原。驗收:只變 B、外部逐位不變、重骰決定論、還原=重生、golden 20/20。InfoDot `reroll` 三語。

## 🆕 各聲部樂器替換 ✅ 已完成(v3.10.0)
- 4 聲部(主旋律/和聲/貝斯/鋪底 Pad)可各自選樂器。`BGM_ROLE_INSTS`(live/studio 各自調色盤)+ `BGM_INST_NAMES`(三語)。
- Live:`settings.instSwap` 覆寫 `S.inst[role]`(generate 即時);Studio:`plan.instSwap` 在 perform() 覆寫(`role 'chord'→'chords'`,走重生路徑)。`InstSwap` 元件 4 個下拉(預設=風格原樂器)。
- 已接進 undo 快照、hqSettings/hqBase、regen 依賴、持久化。驗收:Live lead→nylon/bass→upright 即時生效、Studio 同樣、UI 8 選單;**golden lofi 20/20 不變**(不傳 instSwap 逐位元等同預設)。InfoDot `instSwap` 三語。

## 🆕 復原/重做(undo/redo)✅ 已完成(v3.9.0,v3.11.0 補 sectionVars)
- 維護 undo/redo 雙堆疊,快照「可編輯參數」(st 全部、hqPreset、hqPurpose、mixTarget、hqInstSwap、**hqSectionVars 段落重生**)。以 380ms debounce 把連續拖曳合併成單一還原步。
- UI:topbar 新增 ↶/↷ 兩鈕(空堆疊時 disabled);鍵盤 Cmd/Ctrl+Z 還原、Cmd/Ctrl+Shift+Z 或 Ctrl+Y 重做(輸入框內不攔截)。套用走既有 regen 路徑、續播。
- 決定論:純 app 層 UI 狀態,不進作曲;golden lofi 20/20 不變。驗收(eval):90→140 → undo→90 → redo→140;鍵盤 Ctrl+Z/Ctrl+Shift+Z 同效;最多 120 步。

## 🆕 進度條(seek)+ 速度倍率 ✅ 已完成(v3.9.0):新增可拖曳 `SeekBar` 元件(顯示 經過/總長 時間 + 拖把),點按或拖動到任意段落即時定位。Live = 重設 loopBase/ptr/startedAt(_rebase);Studio = 以新 offset 重建 BufferSource(單軌 play 與 5 軌 stems 預覽都支援),重用既有 gain graph。已接進 **Live transport、Studio transport、全域監看**(監看內為 compact 版,可邊捲動 Studio 邊 scrub)。
- **速度倍率**:新增 `SpeedRow`(×0.5/×0.75/×1/×1.1/×1.3/×1.5/×2/×3)。**Live = 時間軸縮放(tempo,不變調)**——音符起始與長度同步縮放、音高不變;**Studio = playbackRate 即時預覽(會輕微變調)**,匯出仍依 SongPlan BPM(已於 InfoDot 三語說明此差異)。
- **決定論**:速度/seek 皆為播放層,絕不進 buildOne/SongPlan/事件/種子;golden lofi 驗證 **20/20** 不變。
- 驗收(eval 實測):Live seek→0.5 位置正確、setSpeed(2) 保持位置且續播;Studio seek→0.5、src.playbackRate=2 續播;UI 2 seekbar + 2 speedrow + 16 速度鈕。InfoDot `speed`/`speedStudio` 三語。

## 🔭 競品功能缺口分析(vs Suno/Udio/AIVA/Soundraw/Mubert · Logic/Ableton/FL · FMOD/Wwise)
依「對遊戲/影片/App BGM 工具的價值」排序,🔴=高差異化、🟡=中、🟢=後期。
**🎮 遊戲/影片專屬(我們的本命,缺口最大)**
- 🔴 自適應分層音樂(vertical remix:依強度增減 stem,平滑切換 calm↔combat)— FMOD/Wwise 招牌
- 🔴 段落轉場/stinger(horizontal resequencing:依狀態 intro→loop→outro + 轉場 cue)
- 🔴 對影片/命中點同步(對齊場景 marker/剪輯點;目前只抓影片音訊、未對畫面)
- 🟡 遊戲用 loop metadata(OGG/WAV 樣本級循環點給 Unity/Unreal)
- 🟢 變速 tempo map
**✏️ 編輯/編排(目前能生成不能編輯)**
- 🔴 單段重生(只重骰副歌、其餘不動)、🔴 復原/重做(undo/redo)
- 🟡 歌曲結構編輯器(拖曳重排 intro/A/B/break、各段長度)、🟡 piano-roll 手編、🟡 A–B 循環區段
**🎹 音色/樂器**
- 🔴 各聲部樂器替換(自選主旋律/貝斯用哪個樂器)
- 🟡 真實 .MID 匯出(目前是 JSON-like)、🟡 手動和弦進行/調式編輯、🟢 各樂器音量/聲像
**🤖 AI/生成**
- 🔴 文字提示→音樂(「下雨咖啡廳的 lofi」)— Suno/Soundraw 核心差異化
- 🟡 參考曲匹配生成(目前只分析不據以生成)、🟢 匯入音訊的 stem 分離
**🎚 混音/母帶**
- 🔴 真實 LUFS + true-peak 計量(目前顯示 unavailable)
- 🟡 匯出格式/位元率選項(OGG/FLAC/AAC、MP3 bitrate、bit depth)、🟢 各軌 EQ/多頻段壓縮
**💾 專案/流程**
- 🟡 完整專案存讀 + 專案瀏覽(目前 history 只存參數)、🟡 使用者預設/收藏/標籤(收藏與標籤已完成,2026-12-24)、🟡 鍵盤快捷(空白=播放)、🟢 批次匯出
**✅ 已優於多數消費級 AI 工具**:決定論種子重現、golden 回歸、雙品質報告+自動修正 critics、混音目標交付、12 專屬作曲器、真實取樣管線、三語小白/專業說明、候選排名。



## ✅ 真實取樣引擎管線(SampleLibrary v3.7.0)— 已完成
目標:把 Studio 從「合成佔位」升級成可載入真實多重取樣(multisample)樂器。器的引擎,並用大鋼琴第一個實例驗證。
- **新模組 `studio/samples.js`(window.BGMSamples)**:真實 WAV 載入 + **惰性載入(只抓當前風格用到的包)** + **multisample 分區**(每取樣固定根音,引擎用 playbackRate 變調到鄰近音)+ 解碼快取(per url@sampleRate,離線 ctx 線性重採樣)+ manifest/license 驗證 + 狀態快照/訂閱。
- **第一個實例:大鋼琴 `samples/grandpiano/`**(5 根音 C2/C3/D4/C5/C6,675KB,32kHz/16-bit mono)。**注意**:環境工具無法抓取外部錄音二進位(GitHub import 過濾音檔、sandbox 不能跨來源 fetch),故 bundled WAV 為**決定論物理建模鋼琴**(免版稅),走的是與真實錄音**完全相同**的載入/分區/播放路徑。`MANIFEST.json` 的 `dropIn` 已對應 **VCSL Kawai Legacy(CC0 1.0)** 確切檔名+根音 → 換成真錄音是「不改碼、換檔」即可。
- **引擎接線**:`instruments.js` 的 `ensureBuffers`/`playNote` 透過 `buffers._real` 走真實多重取樣分支;**opt-in(`opts.useRealSamples`)**,golden/測試從不傳 → 合成路徑逐位元不變。`render.js`/`studio.js` 串接 `useRealSamples`(play/export/stems),`setRealSamples()` 失效快取重算。
- **風格→包映射**:grandpiano 升級「piano」樂器 → 套用於 **classical / jazz / corporate**(lofi 用電鋼琴 ep,刻意不套)。
- **UI**:Studio 新增「樂器音源」段(合成 ⇄ 真實取樣 分段切換 + 包狀態膠囊 + 授權標示 + 載入中轉圈),標「↻ 需重新生成」;InfoDot 小白/專業三語說明。
- **驗收(已驗證)**:38/38 測試(含 5 個新取樣測試)、lofi+classical golden 20/20、真實取樣 render 無削波(peak −1.01 / clip 0 / seam 0.97)、載入前後 **event hash 不變**(e76432f1)、決定論不受影響。引擎 **v3.7.0**。

## 🔜 規劃中(尚未實作 — 依序進行)

### 🎛 全域播放監看:情境化控制列(v3.8.1)✅ 已完成
全域播放監看(可置頂/懸浮/縮放)新增**主控按鈕列**,依「目前正在播放的引擎,否則最近使用的引擎」自動切換:
- **Live 情境**:● 記錄新曲、▶ 播放/◼ 停止、⟳ 循環 開/關(對齊參考圖一)。
- **Studio 情境**:▶ HQ(/◼ 停止 /↻ 重新生成,隨狀態變)、● 記錄、⤓ WAV、⤓ 分軌、⤓ JSON、⤓ MP3、✓ 執行測試、⟳ 自動重生(對齊參考圖二)。
- 控制列在展開與收合時都顯示(置頂+收合仍可操作);判定用實際 playing 狀態(不依賴可能殘留的 BGM_ACTIVE.engine);`lastEngine` 持久化。按鈕直接複用引擎既有 handler。



### 🎼 CC0 音色包完整路線圖(逐步建模 / 替換)— ✅ 34/34 全完成 + 稽核通過(v3.15.0)
**稽核(逐一檢查,無缺漏):** 34 包(24 音高 + 10 鼓組)manifest 欄位完整(id/engineInst/license/dropIn/adsr)、所引用 WAV 全部存在、無孤兒檔;samples.js 34 PACK_URLS 全註冊、12 風格 STYLE_PACKS 無未引用包/無懸空參照;各風格作曲器實際發出的 drumType 全被對應鼓組涵蓋(無 silent fallback);12 風格真實取樣 render **全部 clip=0、peak −1.01dBFS**、真實 vs 合成音訊確實不同(非空殼)、golden **12 風格 20/20**。
**✅ 已完成(33/33)**:
- 基礎 5:`grandpiano`、`strings`、`swpad`、`swlead`、`apad`。
- 🔴 高優先 9(v3.15):`ep`、`pad`、`bell`、`nylon`、`tbell`、`pluck`、`dstab`、`sqlead`、`subbass`。
- 🟡 中優先 10(v3.15):`bass`、`upright`、`hbass`、`swbass`、`sub808`、`reese`、`dsub`、`bbass`、`sqbass`、`adrone`。
- 🟢 低優先 10 鼓組(v3.15):`kit`、`cinekit`、`jazzkit`、`ambientkit`、`housekit`、`swkit`、`trapkit`、`dnbkit`、`bossakit`、`chipkit`— 鼓組為 one-shot 式真實包(非加總建模);擴充 SampleLibrary(validate/load 收 drums map)+ instruments.js `playNote`/`ensureBuffers` 新增真實鼓分支(`real.drums[drumType]` one-shot,不變調,保持同一 RNG 抽取)。
- 接線:`STYLE_PACKS` 每風格映射其旋律/貝斯/鼓組包;惰性載入、opt-in。驗收:12 風格全 golden **20/20**、真實鼓 render 無削波(peak −ㆥ1.7)、各樂器確實發聲。每包 MANIFEST `dropIn` 標注 CC0 來源(VCSL/VSCO2 CE/Freesound)。bundled WAV 為決定論建模(免版稅),換真錄音「換檔不改碼」。

--- 原路線圖（供參考）---。共 33 個引擎樂器,**已完成 5**。

**✅ 已完成(5)**:`grandpiano`→piano、`strings`、`swpad`、`swlead`、`apad`。

**🔴 高優先(旋律/持續/最暴露,合成瑕疵最明顯)— 9**
- [ ] `ep` Lo-fi 電鋼琴(lofi)— CC0 Rhodes/Wurli
- [ ] `pad` 溫暖 Pad(lofi)— CC0 analog warm pad
- [ ] `bell` 柔和鐘琴/mallet(ambient·lofi)— CC0 glockenspiel/celesta
- [ ] `nylon` 尼龍吉他(bossa)— CC0 classical guitar
- [ ] `tbell` Trap 暗色鐘(trap)— CC0 bell/pluck
- [ ] `pluck` House 撥弦/stab(house)— CC0 synth pluck
- [ ] `dstab` DnB Stab(dnb)— CC0 synth stab
- [ ] `sqlead` 芯片方波 Lead(chiptune)— CC0 chip/NES
- [ ] `subbass` 低音弦/contrabass(cinematic)— CC0 low strings

**🟡 中優先(貝斯,重要但較不暴露)— 10**
- [ ] `bass` 柔和貝斯(lofi)、`upright` 直立貝斯(jazz)、`hbass` House 貝斯(house)
- [ ] `swbass` Synthwave 貝斯(synthwave)、`sub808` 808(trap)、`reese` Reese(dnb)
- [ ] `dsub` DnB Sub(dnb)、`bbass` Bossa 貝斯(bossa)、`sqbass` 芯片貝斯(chiptune)、`adrone` 環境 drone(ambient)

**🟢 低優先(鼓組,合成鼓可接受,最後再換)— 9**
- [ ] `kit`(lofi)、`cinekit`(cinematic)、`jazzkit`(jazz)、`ambientkit`(ambient)、`housekit`(house)
- [ ] `swkit`(synthwave)、`trapkit`(trap)、`dnbkit`(dnb)、`bossakit`(bossa)、`chipkit`(chiptune)
- 註:鼓需 one-shot 取樣(kick/snare/hat),非加總式建模;建模路線可先維持合成鼓,優先換真實 CC0 鼓組。



### 🎹 建模音色擴充:弦樂 / Pad / Lead(v3.8.0)✅ 已完成
延續「先用決定論物理建模產生高品質內建音色」(下載真實 CC0 遇阻),新增 4 個走真實取樣管線的 multisample 包,大幅取代合成瑕疵最重的樂器:
- `strings`(cinematic 弦樂)、`swpad`(synthwave 和聲)、`swlead`(synthwave 主旋律)、`apad`(ambient 和聲)。
- **關鍵品質法**:離線**加總式band-limited 合成**——只疊 Nyquist 以下的泛音 → **零混疊(zero aliasing)**,這正是 runtime 合成升調會吵的根因;加上**克制的去諧(cents 級)**、warm rolloff、延遲顫音、緩慢演化濾波。
- 接線:`STYLE_PACKS` 對應 cinematic_epic→strings、synthwave_drive→[swpad,swlead]、ambient_drift→apad;惰性載入,opt-in。檔案 ~4MB(32kHz mono,5 音/包 + 變調)。
- 每包 `MANIFEST.json` 的 `dropIn` 已標注 VSCO2 CE / Freesound(CC0)替換指引 → 日後換真錄音不改碼。
- 驗收:4 包全 ready/resolve、synthwave 真實 render 乾淨(峰值 −5.5dB 無削波、98% 非靜音、用到真 pad)、**golden synthwave/cinematic/ambient/lofi/classical 全 20/20**(只動 opt-in 取樣、event hash 不變)。引擎 **v3.8.0**。

### 🛠 全面去諧過量修正(v3.7.3)✅ 已完成
使用者實測紀錄 #006(`synthwave_drive` seed 2347)和聲+主旋律仍有異音 → 系統性排查所有合成樂器的去諧量,發現 v3.7.2 只修了 ambient pad,**同樣的「去諧寬到變成微分音叢集」bug 還存在於多個樂器**:
- `swpad`(synthwave 和聲)±8–9% → ±0.6–2.4%
- `swlead`(synthwave 主旋律)±7–8% → ±0.4–2.2%
- `str_s1/s2/l1/l2`(cinematic 弦樂)±5–7% → ±0.4–1.8%
- (確認 OK 未動:house pluck 0.5%、dnb stab 0.6%、reese bass ±3% 為刻意 growl 且低音域)
- 驗收:synthwave 主旋律去諧由「半音叢集」收成 3–6Hz 悅耳 chorus(740/743/746Hz)、和聲高頻能量下降;**golden synthwave/cinematic/ambient/lofi 全 20/20**(只動音色合成、event hash 不變)。

### 🛠 環境 Pad 異音修正(v3.7.2)✅ 已完成
使用者實際匯出附件(`ambient_drift` seed 57729)佐證和聲異音。FFT 診斷:`apad` 環境 pad 的去諧偏移高達 **±5–7%**,但 6% ≈ 一個全音 → 每個 pad 音不是「合一(unison)」而是**橫跨約 2.3 半音的微分音叢集(microtonal cluster)**,在 A5–A6 高音域產生刺耳的拍頻/不諧(主頻 938/940/987/990Hz 緊鄰叢集)。**這是音色合成 bug,非使用者誤聽。**
- 修正:`apad_1/2` 去諧由 ±5–7% 收窄到 **±0.6–1.5%**(數個 cents 的柔和 chorus)、濾波再壓暗(lp 0.08→0.05)。
- 驗收:主頻回到乾淨基音 441/444Hz(去諧間距 ~50Hz→~3Hz 的悅耳 chorus)、高頻能量 0.156→0.092、**event hash 不變、golden ambient+lofi 20/20**。
- 專有名詞(供查證):detune beating、microtonal cluster、excessive detune、frequency masking。

### 🛠 和聲音色修正(v3.7.1)✅ 已完成
使用者回報「只聽和聲(MusicBus)有一種很吵/不合理的聲音」。診斷:(1)`ep` 電鋼琴和弦堆疊 3–4 音時**超過 0 dBFS(+1.5dB)→ 加總破音**;(2)`pad` 是**過亮的去諧鋸齒**(ZCR 640Hz),又被升調到 +19 半音在和弦上方嗡鳴。
- 修正:`ep` 各力度層音量下修(0.7→0.5、0.85→0.62)消除堆疊破音;`pad` 收窄去諧、降低截止頻率、整體音量下修,並把 `pad` manifest 根音 60→72 **降一個八度** → 變成和弦底下的溫暖鋪底而非上方嗡鳴。
- 驗收:pad ZCR 640→315(平滑)、ep 峰值 +1.5→−0.6(不破音)、全混 −1.01dBFS/零削波/縫接 0.987;**event hash 不變、golden lofi+house 20/20**(只動取樣合成、不動作曲)。

### R1. 補齊 HQ 風格到 12 種(對齊 v1)✅ 已完成(含專屬作曲器)
v1 有 12 種、HQ 補齊到 12 種,全部 **專屬作曲器**(非複用),golden 全 20/20:
- **Classical**:`composeClassical` — Alberti 分解和弦、對位鋼琴動機、弦樂鋪底、低弦根音、柔和定音鼓(非鼓組)。
- **Corporate**:`composeCorporate` — 明亮鋼琴和弦、off-beat 撥奏琶音、2/4 拍手、正向上揚動機。
- **Chiptune**:`composeChiptune` — 16 分方波琶音、方波脈動貝斯、高八度 lead 動機、1-bit 噪音打擊。
- 12 風格皆有專屬作曲器(lofi 用預設邏輯);引擎 **v3.5.0**;**12 風格 golden 20/20、33/33 測試**。

### R2. 把「用途」加進 v2(和 MixTarget 並存)✅ 已完成
- Studio 新增「用途」選擇器(7 種,對齊 Live,排除 game 子類):通用/YouTube/直播/Podcast/店面/App/運動。
- 用途套作曲層 deltas(density/bpm/mood/reverb/drumsOff)進 SongPlan,走重新生成路徑、決定論;與 MixTarget(混音交付)正交並存。
- 驗證:app→關鼓(175 音 vs 303)、workout→+10bpm/更多音(342)、各用途改 plan;golden 20/20(golden 用 general 預設不受影響)。InfoDot 小白/專業說明三語。

### R3. 把「心情種子」接進 v2 ✅ 已完成(方案2:作曲層+即時音色分離)
- **心情種子 → 作曲層**:moodSeeds 接進 SongPlan(density/mood/swing/reverb/bpm/調式偏向),走「重新生成」路徑(脈動鈕/可取消/可自動),不偷偷半套用。決定論:同種子集 = 同 event hash。
- **即時音色 macro(新增)**:明亮(master LPF)/溫暖(220Hz low-shelf)/空間(殘響 wet)掛在 stems 預覽圖,**即時生效、免重算**,不影響 golden。
- UI 兩區分離 + InfoDot 小白/專業說明(即時音色標「⚡即時」、心情種子標「↻ 需重新生成」)。三語。
- 驗證:golden 20/20 不受 tone 影響;mood 改變 composition 且決定論;tone live 無 render(LPF/shelf/wet 即時)。

### R4. UI 動線:v2 的共用控制獨立化(消除誤會)✅ 已完成
- 已將共用控制(速度/循環/情緒/密度/混響/調性/種子/鼓組)抽成 `ParamControls` 元件,v1 區與 v2 區**各放一份、綁同一份 `st` 資料**;改任一邊即時同步(已驗證:Pro 區改 95 BPM → v1 區同步 95)。
- v2 區該叢集標題加「共用控制項 · 與基礎引擎同步」標籤,消除誤會。

### R5. 設定頁說明 v1 / v2 差異 ✅ 已完成
- 設定頁新增「兩套引擎的本質差異」段落:Live(即時/輕量/廣度,振盪器即時合成)vs Studio(離線/高品質/深度,取樣式+品質管線),三語對照卡片。
- 註明共用控制(速度/循環/情緒/密度/混響/調性/種子/鼓組/心情種子)兩套同步;兩者並行而非先後,切換=換引擎演奏聲音會不同。

### R6. 命名統一(Live / Studio)+ 顯示引擎版號 ✅ 已完成
- 行銷標籤拿掉混淆的 v2/v3:基礎引擎標 **Live(即時)**、Pro 引擎標 **Studio(高品質)**。
- Pro 面板徽章由 `v2` 改為 **`STUDIO`**,並**把 `ENGINE_VERSION`(如 v3.4.0)顯示給使用者**,讓人清楚自己用的版本。
- 「Pro v3 — 品質控制」標題去掉 v3。內部 ENGINE_VERSION 維持語意版號(回歸測試 / JSON metadata / 基準比對仍依賴),現額外顯示於 UI。

---

## 最新批次 — 第八、九個 HQ 風格(Drum & Bass + Bossa Nova)接入品質管線 ✅

新增兩個 HQ 風格,皆走完整品質管線:
- **`dnb_runner`(鼓打貝斯)**:`composeDnB` — ~174bpm two-step 碎拍、reese/sub 滾動貝斯、off-beat stab、切分 lead、16 分 hi-hat + ghost snare。
- **`bossa_cafe`(巴薩諸瓦)**:`composeBossa` — 尼龍吉他伴奏、two-feel 軟貝斯、clave rim + 沙鈴、柔和尼龍 lead。
- 新增 16 個佔位取樣 + 8 個樂器/鼓組 manifest,資產合約共 80 項、19 family。

### 驗收(已驗證)
- [x] **九風格 golden 全部 20/20**,既有七風格無回歸。
- [x] 兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音)。
- [x] 16/16 測試;資產 80 項無誤;UI 出現全部九種風格 chip。
- [x] 引擎版本 bump 至 **v3.4.0**。

---

## 前一批次 — 第六、七個 HQ 風格(Synthwave + Trap)接入品質管線 ✅

新增兩個 HQ 風格,皆走完整品質管線:
- **`synthwave_drive`(合成波駕駛)**:`composeSynthwave` — 16 分音琴音貝斯驅動、gated pad(8th 脈衝)、明亮鋸齒 lead 動機、80s gated 鼓。
- **`trap_night`(堤克夜)**:`composeTrap` — 808 滑音貝斯、half-time 鼓骨架、滾動三連音/16 分 hi-hat、陰暗鐘聲動機。
- 新增 17 個佔位取樣 + 7 個樂器/鼓組 manifest,資產合約共 64 項。

### 驗收(已驗證)
- [x] **七風格 golden 全部 20/20**,既有五風格無回歸。
- [x] 兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音、縫接 0.99+)。
- [x] 16/16 測試;資產 64 項無誤;UI 出現全部七種風格 chip。
- [x] 引擎版本 bump 至 **v3.3.0**。

---

## 前一批次 — 第四、五個 HQ 風格(Ambient + House)接入品質管線 ✅

新增兩個 HQ 風格,皆走完整 SongPlan → Composition → Performance → Instruments → Mix → Render → QA 管線:
- **`ambient_drift`(環境漂浮)**:`composeAmbient` — 演化 pad 床(每 2 小節長音+八度泛光)、sub drone 根音、稀疏鐘聲動機(大量留白)、柔和脈動鼓床(felt kick+shaker+rim);五聲音階、高殘響。
- **`house_groove`(浩室)**:`composeHouse` — 四四踩鼓、off-beat 開鈸、2/4 拍手、七和弦 off-beat stab、滾動 pluck 貝斯、pluck 主旋律;energy 分段給出 intro/break/build 動態。
- 新增 13 個佔位取樣 + 6 個樂器/鼓組 manifest,並登記進資產合約(總 46 項、18 family)。
- 為讓 Ambient 過段落對比門檻:break 不放打擊、build 加密鐘聲與 shaker → 自然拉開動態。

### 驗收(已驗證)
- [x] **五風格 golden 全部 20/20**(lofi/cinematic/jazz/ambient/house),既有三風格事件逐位元不變。
- [x] 兩新風格離線算繪 AudioQA 通過(peak −1.01 dBFS、零破音;ambient 縫接 0.998、house 0.867)。
- [x] 16/16 測試;資產合約 46 項無誤;UI 風格 chip 出現全部五種。
- [x] 引擎版本 bump 至 **v3.2.0**。

---

## 前一批次 — 第三個 HQ 風格（Jazz Lounge）接入品質管線 ✅

新增 **`jazz_lounge`(爵士酒廊)** HQ 風格,走完整 SongPlan → Composition → Performance → Instruments → Mix → Render → QA 管線:
- **獨立作曲器 `composeJazz`**:走路貝斯(每拍一音 + 半音引導)、七和弦 Rhodes 拍外伴奏(comping)、ride「spang-a-lang」打法 + 刷鼓在 2/4 拍、動機優先鋼琴旋律。
- **三角搖擺(swing)** 直接寫進音符位置(三連音 0.66),預設以 straight 播出,不動原有 Performance 摆動邏輯。
- **新增樂器**:立奏貝斯(upright)、爵士刷鼓組(jazzkit:ride/brush/feathered kick/hat-foot)。加上 6 個新佔位取樣並登記進資產合約(總 32 項、無缺 license)。
- **混音感知**:bassMudRisk 新增 `tightBass` 修正 — 立奏貝斯 pizzicato 衰減快,不像持續 synth 低頻混濁,故走路貝斯(4 音/小節)不被誤判為混濁。
- **品質指標優化**:motif 分改為「小節輪廓 recall」與「樂句音程重現 recurrence」的**單調融合**(只加不減),去除單一指標的離散雜訊 → 三風格都更穩。

### 驗收(已驗證)
- [x] **三個 HQ 風格 golden 全部 20/20**(lofi / cinematic / jazz),且 lofi/cinematic 事件輸出逐位元不變。
- [x] Jazz 離線算繪 AudioQA 通過:peak -1.01 dBFS、破音 0、纫接 0.99。
- [x] 16/16 測試通過;資產合約 32 項無錯誤;UI 風格切換出現 Jazz Lounge 並可播放/評分。
- [x] 引擎版本 bump 至 **v3.1.0**(metric 演算變更 + 新風格)。

---

## 前一批次(2026-06)— 說明/紀錄 UX ✅

1. **驚嘆號說明不再超出窗格** — InfoDot 改用 React Portal 掛到 `<body>`,並依視窗邊界自動水平夾住 / 上下翻轉,永遠在畫面內。
2. **心情種子加上說明** — `moodSeeds` 欄位說明(三語)。
3. **音樂製作流程改採市售軟體慣例** —
   - 大按鈕由「生成新曲」改為 **「記錄新曲」**:即時調參數會持續預覽,按下才把參數快照存進生成紀錄;Pro 面板也有「記錄新曲」。
   - 種子骰子仍負責「換一個隨機變化」(不寫紀錄),記錄與變化分離。
   - **紀錄只存參數、不存音檔**,故可記超多(上限 500 筆);要匯出時才依參數重新算繪 → 不佔空間。
   - 套用 = 重現該設定繼續編輯;之後再按「記錄新曲」會新增一筆,**不覆寫原紀錄**。
4. **生成紀錄強化** — 序號(#001…全域遞增)、依日期分群(今天/昨天/日期)、引擎(v1/PRO)與風格篩選、預設收合需展開才看細節、**匯出 / 匯入 JSON**(避免遺失)。
5. **音樂品質報告詳細說明** — 10 項指標(motif/phrase/contrast/harmonic/groove/repetition/density/bassMud/loop/commercial)+ AudioQA 各有 InfoDot,含「這是什麼 + 如何提升 + 門檻」。
6. **修正紀錄參數被框線切到** — chip padding/line-height/wrap 與面板內距重整。

### 驗收(已驗證)
- [x] InfoDot 已 portal 到 body,右緣彈窗夾在視窗內(right 1304 < 1480)。
- [x] 「記錄新曲」寫入帶序號紀錄;套用可還原;再記錄為新筆不覆寫。
- [x] 篩選(引擎/風格)、日期分群、匯出/匯入 JSON round-trip 正常。
- [x] 10 個品質指標 + AudioQA tooltip 顯示「如何提升」。
- [x] golden 雙風格 20/20、主控台無錯誤。

---

## 既有架構(前幾批,維持相容)
- v1 即時引擎(12 風格 × 7 用途)+ 素材重混;三語;4 主題。
- Pro v2 分層管線:SongPlan → Composition(動機優先)→ Performance → Instruments → Mix(6 匯流排+側鏈+限幅)→ Render(無縫循環)→ QA。
- Pro v3 品質可控:MusicQualityReport + Melody/GrooveCritic 自動修正、候選排名、黃金回歸、參考比對、5 種 MixTarget、資產合約驗證。
- **3 種 HQ 風格**:Lo-fi Cozy、Cinematic Epic、Jazz Lounge。

## 🆕 旋律組成規則庫 — ✅ 已實作（v3.16.0，Studio）
有些旋律組合是根據人類經驗總結出來會讓人感到好聽的，例如卡農或規律的旋律進行。已調查、參數化、做成可套用設定並接進 Studio 引擎。實作見 **`studio/melody-rules.js`**（`window.BGMMelodyRules`）。

### 拍板決策（2026-06）
- **(i) 預設「開箱即悅耳」** — 預設套組 = 悅耳優先（強拍和弦音 + gap-fill 級進 + arch 高潮），不再預設「自由/隨機漫步」。「自由」改為可選套組保留與舊版相容。
- **(ii) 第一階段只做 Studio**，Live 引擎暫不動。→ 見下方「Live 對齊」待辦，避免忘記。
- **(iii) 黃金比例兩者都做**（高潮點位置 0.618 + 協和音程比偏好），以**好聽**為準，由 A/B 與品質指標找最優選擇。

- [x] **調查常見旋律規則**（卡農、循環進行、黃金比例等）✅ → 見 **`旋律規則研究.md`**
- [x] 整理成參數化規則集 ✅ → `MelodyRules` schema(stepBias/gapFill/maxLeap/leapToConsonant/chordToneOnBeat/resolveTendency/contour/climaxAt/singleClimax/sequence/period/cadence/canon/progressionPreset)
- [x] 設計套用介面（預設套組 / 自訂調整；預設=悅耳優先）✅ → `MelodyPanel` 元件 + i18n 三語 + InfoDot 三語說明;6 套組(自由/悅耳優先/古典樂句/流行抓耳/史詩/卡農)+ 進階自訂(進行/和弦音/級進/高潮/單一高潮/模進/問答/卡農)
- [x] 接進 **Studio** composition 層（compose 包一層、不傳即走舊路徑；MelodyCritic 有規則時退讓）✅
- [x] 第一階段：A4 強拍和弦音 + A3 gap-fill 級進 + A2 arch 黃金高潮 + 終止式 ✅
- [x] 第二階段：B3 問答句 + B2 模進 + D 循環進行預設(6 條) ✅
- [x] 第三階段：C1 卡農（octave echo,配帕海貝爾進行,loose 吸附和弦音）✅
- [x] 驗證與黃金回歸相容：不傳 melodyRules → 12 風格 golden **逐位元等同**(實測 12/12);帶規則決定論一致、樂理健全 ✅(`tests/melody-rules-test.html`)
- [x] 6 點檢查表:localStorage 持久化 / 引擎讀取(hqSettings) / history snap+apply / undo-redo paramSnap / auto-regen 依賴 / golden 決定論 ✅
- [ ] **黃金比例最優選擇(調優)**:climaxAt 預設 0.618 + leapToConsonant 皆已上線;後續再 A/B 比較高潮點位置 vs 協和音程比並依好聽 + quality 定案(非阻塞)

### Live 引擎對齊（第二批，先掛著別忘）
- [ ] 把已驗證的 Studio 旋律規則庫對齊回 Live（audio-engine.js）即時引擎，使兩套引擎旋律品質一致。

## 未來可做
- History:命名 / 我的最愛 / 標星排序。
- 素材重混改用 phase-vocoder 變調(不變速)。
