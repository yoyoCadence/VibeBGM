# 動態寵物 — 素材規格(Pet Asset Spec)

> 給美術/AI 生圖用的**精確規格**。先用內建 CSS 佔位寵物驗證行為;正式素材按本規格產出後「換檔即用」(放進 `pet/` 並更新 `pet/manifest.json`)。

---

## 1. 總覽
- 一隻**側面視角(side-view)**的小寵物,站在畫面**底部**、沿底邊走動,並隨 App 狀態切換動作。
- 風格建議:**像素風(pixel-art)** 或 **扁平可愛(flat kawaii)**,乾淨去背。整體調性中性可愛,能融入深色 UI。
- **主體朝向「畫面右方」**為基準(向左走時程式自動水平翻轉,不需另畫)。

## 2. 技術規格(硬性)
| 項目 | 規格 |
|---|---|
| 檔案格式 | **PNG**(去背,straight alpha,非預乘) |
| 單格尺寸 | **128 × 128 px**(正方,1× 基準) |
| 高解析度版本(建議) | 另出 **256×256 / 格**(2×,檔名加 `@2x`),供高 DPI 螢幕 |
| 色彩 | sRGB,8-bit |
| 錨點(anchor) | **底部置中**(腳踩在 128×128 格的「下緣中點」;主體下緣貼齊格底,左右置中) |
| 留白 | 主體高度約佔格高 **75–85%**,四周留透明邊,避免動作幀超出 |
| 背景 | **完全透明**(不可有陰影烙進去;需要落地陰影請畫在「主體腳下」並含在格內,見 §5) |
| 一致性 | 所有動作幀的**腳底基準線 Y 必須一致**(同一條地平線),否則走動會「彈跳」 |

## 3. 交付方式:Spritesheet(精靈表)
- **一張總表 PNG**,**橫向 = 影格(frame)**,**縱向 = 動作(state)**。
- 欄數 = 最多影格數的動作(= **8 欄**);列數 = 動作數(= **8 列**)。
- 總表尺寸:**1024 × 1024 px**(1×) / 2048×2048(@2x)。每格 128×128,從左上 (0,0) 起,row-major。
- 不足 8 格的動作:**靠左對齊**,右側剩餘格留透明(manifest 標明該動作實際影格數)。

### 動作列表(每列一個 state)
| 列 row | state id | 影格數 | fps | 循環 | 說明 / 何時播放 |
|---|---|---|---|---|---|
| 0 | `walk` | 8 | 10 | loop | 待機無音樂時來回走動(行走循環) |
| 1 | `idle` | 4 | 4 | loop | 站定:呼吸起伏 + 偶爾眨眼 |
| 2 | `listen` | 6 | 由 BPM 決定 | loop | **戴耳機**、輕點頭隨拍。任何引擎播放中(通用) |
| 3 | `sway` | 8 | 由 BPM 決定 | loop | 慵懶搖擺(lofi / jazz / bossa / ambient / classical) |
| 4 | `dance` | 8 | 由 BPM 決定 | loop | 活潑跳動(house / synthwave / trap / dnb / chiptune) |
| 5 | `conduct` | 6 | 由 BPM 決定 | loop | 揮手指揮(cinematic / corporate;優雅) |
| 6 | `work` | 6 | 8 | loop | Studio 算繪中:盯著小螢幕/敲打(忙碌) |
| 7 | `sleep` | 4 | 2 | loop | 久未操作(待機 60s+):打盹、Zzz |

> 若製作成本要砍:**最小可用集 = `walk` / `idle` / `listen` / `dance`** 四列即可(其餘程式會 fallback 到 `listen`)。manifest 標明缺哪些即可。

## 4. 配件:耳機(headphones)
- `listen`/`sway`/`dance`/`conduct` 都應**戴耳機**。兩種做法擇一(manifest 標明):
  - **(A 推薦)耳機直接畫進**上述各動作幀(最自然)。
  - (B)耳機獨立成一張 **128×128 疊圖** `pet_headphones.png`(對齊同錨點),程式在播放狀態時疊在頭上 — 較省事但對位要準。

## 5. 落地陰影
- 建議畫一個**柔和橢圓陰影**在主體腳下,**含在每格內**(透明背景上的半透明黑橢圓)。
- 或獨立 `pet_shadow.png`(128×32,腳底用),程式恆顯;主體在其上做動作。manifest 標明採哪種。

## 6. 命名與檔案結構
```
pet/
  manifest.json            ← 規格宣告(見 §7)
  pet_sheet.png            ← 1024×1024 spritesheet(1×)
  pet_sheet@2x.png         ← 2048×2048(可選,高 DPI)
  pet_headphones.png       ← 若採配件做法 B(可選)
  pet_shadow.png           ← 若採獨立陰影(可選)
  pet_icon.png             ← 64×64 靜態頭像,給設定頁開關用(必出)
```

## 7. manifest.json 範例(程式讀這個 → 換檔不改碼)
```json
{
  "schema": "bgm-pet/1",
  "name": "Beat Buddy",
  "frameW": 128, "frameH": 128,
  "sheet": "pet/pet_sheet.png",
  "sheet2x": "pet/pet_sheet@2x.png",
  "anchor": "bottom-center",
  "facing": "right",
  "headphones": "baked",        // "baked" | "overlay"
  "shadow": "baked",            // "baked" | "separate"
  "license": "CC0",             // 必填,缺則拒用
  "states": {
    "walk":    { "row": 0, "frames": 8, "fps": 10, "loop": true },
    "idle":    { "row": 1, "frames": 4, "fps": 4,  "loop": true },
    "listen":  { "row": 2, "frames": 6, "fps": "bpm", "loop": true },
    "sway":    { "row": 3, "frames": 8, "fps": "bpm", "loop": true },
    "dance":   { "row": 4, "frames": 8, "fps": "bpm", "loop": true },
    "conduct": { "row": 5, "frames": 6, "fps": "bpm", "loop": true },
    "work":    { "row": 6, "frames": 6, "fps": 8,  "loop": true },
    "sleep":   { "row": 7, "frames": 4, "fps": 2,  "loop": true }
  },
  "genreState": {
    "lofi":"sway","jazz":"sway","bossa":"sway","ambient":"sway","classical":"conduct",
    "house":"dance","synthwave":"dance","trap":"dance","dnb":"dance","chiptune":"dance",
    "cinematic":"conduct","corporate":"conduct"
  }
}
```
- `fps: "bpm"` 表示節拍同步:程式以 `動作循環 = 1 拍(或半拍)` 對齊當前 BPM(`frameDuration = (60/bpm)/frames`),所以**畫的時候以「一個完整動作循環 = 一拍」為單位**設計動作(例如 dance 8 格 = 一拍從蹲到起再回)。

## 8. 行為對應(程式邏輯,供美術理解動作意圖)
| App 狀態 | 寵物動作 |
|---|---|
| 無播放、近期有操作 | `walk`(來回走);偶爾切 `idle` |
| 無播放、閒置 60s+ | `sleep` |
| 任一引擎播放中 | 先 `listen`(戴耳機點頭);依當前風格切 `sway`/`dance`/`conduct` |
| 節奏律動 | 動作速度同步 BPM;音量大時擺動幅度加大(程式用 analyser 能量微調縮放) |
| Studio 算繪中 | `work` |

## 9. 位置與互動(已實作於佔位版)
- 預設停在**視窗左下角**,沿底邊行走;`z-index` 低於彈窗、不擋控制項;`pointer-events` 僅限寵物本體。
- 設定頁可**開/關**(預設關)。(可選後續)點寵物 → 揮手/愛心彩蛋。
- 行動裝置:縮到 ~96px,靠左下,不擋 transport。

## 10. 給 AI 生圖的提示要點(濃縮)
- "side-view chibi <動物> mascot, pixel-art / flat kawaii, transparent background, full body, feet on ground baseline, wearing headphones variant, sprite sheet, consistent foot baseline across frames, 128px frames"。
- 一次生一個動作的連續影格(walk cycle 8 frames…),確保**腳底線一致**、**主體置中**、**乾淨去背**。
- 配色與深色 UI(深藍灰背景 + 青綠/靛藍重點色)協調,寵物本體中明度、避免純黑(會融進背景)。
