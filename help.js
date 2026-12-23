/* ============================================================================
   BGM Studio — Help & explanation content (中文 / English / 日本語)
   window.BGM_HELP.fields[id][lang] = { t, what, how }   field tooltips
   window.BGM_HELP.guide[topic][level][lang] = { title, sections:[{h,p}] }
     topic: 'app' | 'pro'   level: 'beginner' | 'pro'
   Helpers: window.bgmField(id,lang) · window.bgmGuide(topic,level,lang)
   ========================================================================== */
(function () {
  'use strict';

  const F = {
    // ---- v1 / shared controls ----
    style: {
      zh: { t: '風格', what: '決定整首曲子的樂器、和弦走向與節奏個性。', how: '先選風格,再用下方參數微調。換風格會自動帶入該風格的合適速度與混響。' },
      en: { t: 'Style', what: 'Sets the instruments, chord motion and rhythmic character of the whole track.', how: 'Pick a style first, then fine-tune with the controls below. Switching styles loads its fitting tempo & reverb.' },
      ja: { t: 'スタイル', what: '曲全体の楽器・コード進行・リズムの個性を決めます。', how: 'まずスタイルを選び、下のパラメータで微調整。切替で最適なテンポと残響が自動で入ります。' }
    },
    purpose: {
      zh: { t: '用途', what: '依播放場景調整編曲(密度、速度、情緒)。例如 Podcast 會變稀疏、運動會更熱烈。', how: '選擇這首音樂主要用在哪,生成結果會自動更合適。' },
      en: { t: 'Purpose', what: 'Adapts the arrangement (density, tempo, mood) to where it will play — e.g. Podcast gets sparser, Workout more energetic.', how: 'Choose where the music will be used; generation adapts automatically.' },
      ja: { t: '用途', what: '再生シーンに合わせて編曲(密度・テンポ・気分)を調整します。例:Podcastは控えめ、運動は高揚。', how: '主な用途を選ぶと、生成結果が自動で最適化されます。' }
    },
    bpm: {
      zh: { t: '速度 BPM', what: '每分鐘拍數,決定快慢。數字越大越快。', how: '慵懶氛圍用 70–90,舞曲/運動用 120+。拖動滑桿即時改變。' },
      en: { t: 'Tempo (BPM)', what: 'Beats per minute — how fast the track feels. Higher = faster.', how: 'Use 70–90 for chill, 120+ for dance/workout. Drag to change live.' },
      ja: { t: 'テンポ (BPM)', what: '1分間の拍数。大きいほど速くなります。', how: 'まったり系は70–90、ダンス/運動は120以上。スライダーで即変更。' }
    },
    loopSec: {
      zh: { t: '循環長度', what: '一段循環的長度(秒)。系統會自動對齊到整數小節,所以實際長度會接近你設定的值。', how: '短循環(8–30秒)適合背景墊底;長一點適合完整聆聽。' },
      en: { t: 'Loop length', what: 'Length of one loop in seconds. It auto-aligns to whole bars, so the real length is near your value.', how: 'Short loops (8–30s) suit background beds; longer for full listening.' },
      ja: { t: 'ループ長', what: '1ループの長さ(秒)。自動で小節単位に揃うため、実際の長さは設定値に近くなります。', how: '短いループ(8–30秒)は背景向け、長めはじっくり聴く用。' }
    },
    mood: {
      zh: { t: '情緒(明亮↔陰暗)', what: '控制音色亮度與整體氛圍。偏右更明亮溫暖,偏左更陰暗深沉。', how: '想要正向上揚往右拉,想要神秘/憂鬱往左拉。' },
      en: { t: 'Mood (bright↔dark)', what: 'Controls timbre brightness and overall vibe. Right = brighter/warmer, left = darker/deeper.', how: 'Pull right for uplifting, left for moody/mysterious.' },
      ja: { t: '気分(明↔暗)', what: '音色の明るさと全体の雰囲気を調整。右=明るく暖かい、左=暗く深い。', how: '前向きにしたいなら右、神秘的/憂いなら左へ。' }
    },
    density: {
      zh: { t: '密度 / 複雜度', what: '音符與樂器的繁忙程度。越高層次越多、越熱鬧;越低越簡約留白。', how: '當背景墊底建議偏低,當主角聆聽可調高。' },
      en: { t: 'Density / complexity', what: 'How busy the notes & instruments are. Higher = more layers/energy, lower = sparse & minimal.', how: 'Keep low for background beds, raise it for foreground listening.' },
      ja: { t: '密度 / 複雑さ', what: '音符と楽器の賑やかさ。高い=層が多く賑やか、低い=シンプルで余白多め。', how: '背景なら低め、主役として聴くなら高めに。' }
    },
    reverb: {
      zh: { t: '混響 / 空間感', what: '聲音的殘響與空間大小。越高越像在大廳、越遠;越低越乾、越近。', how: '想要空靈氛圍調高,想要清晰貼耳調低。' },
      en: { t: 'Reverb / space', what: 'Tail and room size. Higher = bigger hall/further away, lower = dry & close.', how: 'Raise for atmospheric space, lower for clear & up-front.' },
      ja: { t: 'リバーブ / 空間', what: '残響と空間の広さ。高い=広いホール/遠い、低い=ドライで近い。', how: '幻想的にしたいなら高め、クリアにしたいなら低め。' }
    },
    key: {
      zh: { t: '調性', what: '樂曲的根音與大小調。大調明亮、小調感性。自動=依風格決定。', how: '想配合既有素材或品牌調性時手動指定;否則用「自動」即可。' },
      en: { t: 'Key', what: 'Root note and major/minor. Major = bright, minor = emotional. Auto = decided by style.', how: 'Set manually to match existing material or branding; otherwise leave on Auto.' },
      ja: { t: 'キー', what: '主音と長/短調。長調=明るい、短調=情緒的。自動=スタイル準拠。', how: '既存素材やブランドに合わせる時は手動、それ以外は自動でOK。' }
    },
    seed: {
      zh: { t: '音色種子', what: '一個數字決定這次的「隨機長相」。相同種子 + 相同設定 = 完全一樣的曲子,可重現。', how: '按骰子換新曲;記下喜歡的種子就能隨時重現。' },
      en: { t: 'Seed', what: 'A number that fixes this random variation. Same seed + same settings = exactly the same track (reproducible).', how: 'Hit the dice for a new variation; note a seed you like to recreate it anytime.' },
      ja: { t: 'シード', what: 'ランダムの「当たり」を固定する数値。同じシード+同じ設定=全く同じ曲(再現可能)。', how: 'サイコロで新しい曲に。気に入ったシードを控えればいつでも再現可。' }
    },
    drums: {
      zh: { t: '鼓組 / 打擊', what: '開關節奏打擊樂。關掉會變成純氛圍/旋律,適合冥想或旁白下墊。', how: '需要律動感就開,要安靜背景就關。' },
      en: { t: 'Drums / percussion', what: 'Toggles the rhythmic percussion. Off = pure ambient/melodic, good under meditation or narration.', how: 'On for groove, off for a calm bed.' },
      ja: { t: 'ドラム / 打楽器', what: 'リズム打楽器のオン/オフ。オフで純アンビエント/メロディに(瞑想やナレーション下地向け)。', how: 'ノリが欲しいならオン、静かな背景ならオフ。' }
    },
    moodSeeds: {
      zh: { t: '心情種子', what: '可複選的「氛圍標籤」(如溫暖、夢幻、緊張…),會在生成時混入對應的情緒色彩。', how: '點選一個或多個來疊加氛圍;選越多會融合成更複雜的情緒。再點一次可取消。' },
      en: { t: 'Mood seeds', what: 'Multi-select vibe tags (warm, dreamy, tense…) blended into the generation as emotional color.', how: 'Pick one or several to layer the vibe; more selections blend into a richer mood. Click again to remove.' },
      ja: { t: 'ムードシード', what: '複数選択できる雰囲気タグ(暖かい・夢幻的・緊張…)。生成時に感情の色として混ぜます。', how: '1つ以上選んで雰囲気を重ねます。多く選ぶほど複雑な気分に。再クリックで解除。' }
    },
    sourceMix: {
      zh: { t: '素材混入', what: '你上傳的音檔/影片切片,被重新編排進這首曲子的比例。', how: '拉高就更明顯聽到你的素材;0 則純引擎生成。' },
      en: { t: 'Source mix', what: 'How much of your uploaded audio/video slices are woven into the track.', how: 'Raise to hear your material more; 0 = pure engine output.' },
      ja: { t: '素材ミックス', what: 'アップロードした音声/動画のスライスを曲に織り込む量。', how: '上げるほど素材が際立ち、0なら純粋にエンジン生成。' }
    },
    sourceShift: {
      zh: { t: '素材變調', what: '把你的素材切片整體升降幾個半音,讓它融入這首曲子的調性。', how: '若素材聽起來「走音」,微調幾個半音對齊。' },
      en: { t: 'Source pitch', what: 'Shifts your source slices up/down by semitones to fit the track key.', how: 'If the source sounds out of tune, nudge a few semitones to align.' },
      ja: { t: '素材ピッチ', what: '素材スライスを半音単位で上下させ、曲のキーに馴染ませます。', how: '素材が音痴に聞こえたら数半音ずらして合わせます。' }
    },
    // ---- Pro ----
    tone: {
      zh: { t: '即時音色', what: '【小白】調整整體聽感的三個旋鈕:明亮、溫暖、空間。**動就馬上聽到**,不用等算繪。\n【專業】掛在 stems 預覽圖上的即時節點:brightness=master 低通截止、warmth=220Hz low-shelf、space=殘響 wet 量;不改音符、不重算、不影響決定論。', how: '【小白】拉一拉就即時變化(第一次會先建立分軌預覽幾秒)。這只改「音色」,不會換掉曲子。想改旋律/和弦請用下方「心情種子」。\n【專業】純混音層,匯出時若需要可另行套用;與作曲層完全分離,所以即時、可預期。' },
      en: { t: 'Instant tone', what: '[Beginner] Three knobs for the overall feel: Brightness, Warmth, Space. **Changes are instant** — no render wait.\n[Pro] Live nodes on the stems-preview graph: brightness = master low-pass cutoff, warmth = 220Hz low-shelf, space = reverb wet. No notes changed, no re-render, determinism untouched.', how: '[Beginner] Just drag — you hear it immediately (the first touch builds the stems preview, a few seconds). This only changes the TONE, not the song. To change melody/chords use Mood seeds below.\n[Pro] Pure mix layer, fully separate from composition — that is why it can be instant and predictable.' },
      ja: { t: '即時トーン', what: '【初心者】全体の聞こえ方を変える3つ:明るさ・温かみ・空間。**動かせば即反映**、レンダリング待ち無し。\n【プロ】ステムプレビューのライブノード:brightness=マスターLPF、warmth=220Hz低シェルフ、space=リバーブwet。音符は変えず再レンダリング無し、決定論に影響なし。', how: '【初心者】動かすと即変化(初回は数秒でプレビュー構築)。これは「音色」だけ変え、曲は変えません。旋律/和音は下の「ムードシード」で。\n【プロ】純ミックス層で作曲層と分離、ゆえに即時かつ予測可能。' }
    },
    reroll: {
      zh: { t: '單段重生', what: '【小白】把曲子分成段落(前奏/A/B/build/尾奏…),你可以只「重骰」其中一段,其餘完全不動。例:覺得 B 段不夠好,只重生 B,A 段一模一樣保留。每段可重骰多次(顯示 ·次數)。', how: '【小白】按段落上的 🎲 就重生那段;按 ↺ 還原該段。重生後按「↻ 重新生成音樂」才會重算音檔聽到。\n【專業】以時間軸切片合成(splice):用 salted seed 產生變體,只把該段落的演出事件覆蓋進去,其餘事件逐位元保留(連 humanize 微抖動都不變)。決定論:相同 (seed, 段落重骰次數) 必得相同結果;清除即還原。golden 不受影響(只透過此 API 設定)。' },
      en: { t: 'Reroll section', what: '[Beginner] The track is split into sections (intro/A/B/build/outro…). You can “reroll” just one section while everything else stays exactly the same. e.g. only B feels off → reroll B, A is untouched. Each section can be rerolled repeatedly (shows ·count).', how: '[Beginner] Press 🎲 on a section to reroll it; ↺ resets it. After rerolling press “↻ Regenerate” to re-render and hear it.\n[Pro] Time-range splice: a salted-seed variant is generated and only that section’s performance events overwrite the base; all other events stay byte-identical (even humanize jitter). Deterministic: same (seed, reroll counts) → same result; clearing restores exactly. Golden unaffected (only set via this API).' },
      ja: { t: 'セクション再生成', what: '【初心者】曲はセクション(イントロ/A/B/build/アウトロ…)に分かれ、1つだけ「振り直し」でき他は完全に不変。例:Bだけ気に入らない→Bを再生成、Aはそのまま。各セクション複数回可(·回数表示)。', how: '【初心者】セクションの🎲で再生成、↺で戻す。再生成後「↻再生成」でレンダリングして確認。\n【プロ】時間範囲スプライス:salted seedの変体を生成しそのセクションの演奏イベントのみ上書き、他はビット同一(ヒューマナイズの揺れも保持)。決定論:同じ(seed,振り直し回数)で同結果、クリアで完全復元。goldenは不変。' }
    },
    instSwap: {
      zh: { t: '樂器替換', what: '【小白】每個聲部(主旋律/和聲/貝斯/鋪底 Pad)可以單獨換成別的樂器,旋律不變但音色不同 → 整首氣氛改變。例:lofi 主旋律從電鋼琴換尼龍吉他變 bossa 味、換方波變復古遊戲味。選「預設」就用該風格原本的樂器。', how: '【小白】每個聲部一個下拉選單,挑你要的樂器即可。即時引擎馬上換;Studio 會標「↻ 需重新生成」,按重新生成才套用。\n【專業】只重映射事件的 inst id(不動音符/節奏/種子);兩引擎各有自己的音色調色盤(Live=VOICES 合成、Studio=取樣式樂器)。決定論:不傳 instSwap 時逐位元等同預設,golden 20/20 不變。' },
      en: { t: 'Instrument swap', what: '[Beginner] Swap the instrument of each part (lead/chords/bass/pad) independently — same notes, different timbre → whole mood changes. e.g. lofi lead from e-piano to nylon guitar = bossa vibe; to square = retro game. “Default” uses the style’s built-in instrument.', how: '[Beginner] One dropdown per part — pick the instrument you want. Live swaps instantly; Studio marks “↻ regenerate” and applies on regenerate.\n[Pro] Only remaps each event’s inst id (notes/rhythm/seed untouched); each engine has its own palette (Live = synth VOICES, Studio = sample-style instruments). Deterministic: with no instSwap it is byte-identical to defaults, golden 20/20 unchanged.' },
      ja: { t: '楽器差替', what: '【初心者】各パート(リード/コード/ベース/パッド)の楽器を個別に差替え。音符は同じで音色が変わり全体の雰囲気が変化。例:lofiのリードをエレピ→ナイロンギターでボサ風、スクエアでレトロゲーム風。「デフォルト」はスタイル既定の楽器。', how: '【初心者】パートごとにドロップダウンで選ぶだけ。Liveは即時、Studioは「↻再生成」で適用。\n【プロ】イベントのinst idのみ再マップ(音符/リズム/シードは不変)。各エンジンに専用パレット(Live=合成VOICES、Studio=サンプル系)。決定論:instSwap無しならデフォルトとビット同一、golden20/20不変。' }
    },
    sequence: {
      zh: { t: '段落序列(Intro/Loop/Outro)', what: '【小白】遊戲音樂常拆三段:前奏(只播一次)→ 循環(無限重複的主體)→ 尾段(離場時播)。這裡標記哪幾段是「循環」,前面自動當前奏、後面當尾段。\n【專業】Horizontal resequencing:loopRegion 以小節邊界定義;預覽時 BufferSource loopStart/loopEnd 鎖在循環區(0→end 播一次=intro,再循環 [start,end]),「試聽尾段」從循環結束前 2 小節起播、設 loop=false 聽「循環尾→尾段」銘接。匯出依樣本邊界切三段 WAV(每檔都是乾淨切口、**不含過渡**;過渡只是試聽用)。', how: '【小白】用「循環從/到」選起訖段落 → 按「試聽 Intro→Loop」聽前奏接循環 → 按「試聽尾段」聽循環接尾段 → 滿意按「匯出三段」得 intro/loop/outro 三個檔。**匯出的三檔是各自獨立的乾淨段落,不會含試聽的過渡引子。**\n【專業】三段邊界對齊小節、無縫;會被記錄/還原。tape 變速時先重取樣再切,邊界仍正確。' },
      en: { t: 'Section sequence (Intro/Loop/Outro)', what: '[Beginner] Game music is often 3 parts: intro (plays once) → loop (the endlessly repeating body) → outro (on exit). Mark which sections are the loop; before = intro, after = outro.\n[Pro] Horizontal resequencing: loopRegion by bar boundaries; preview locks BufferSource loopStart/loopEnd to the loop (0→end once = intro, then loops [start,end]); “Preview outro” starts ~2 bars before the loop end so you hear the loop→outro transition. Export slices 3 region WAVs at sample boundaries (each file is a clean cut, **no transition bleed** — the lead-in is preview-only).', how: '[Beginner] Pick loop from/to sections → “Preview Intro→Loop” → “Preview outro” to hear loop→tail → “Export 3 parts” for intro/loop/outro files. **The 3 exported files are clean independent parts — they do NOT include the preview transition lead-in.**\n[Pro] Boundaries are bar-aligned & seamless; recorded/restored. With tape speed it resamples then slices so boundaries stay correct.' },
      ja: { t: 'セクション連結(Intro/Loop/Outro)', what: '【初心者】ゲーム音楽は3部:イントロ(1回)→ループ(無限反復の本体)→アウトロ(退場時)。ループにする区間を指定、前=イントロ・後=アウトロ。\n【プロ】Horizontal resequencing:loopRegionは小節境界。プレビューはBufferSourceのloopStart/loopEndをループに固定(0→endで1回=intro、以後[start,end]反復)、「アウトロ試聴」はループ末の2小節前から再生し連結を聴く。書出は3区間WAVをサンプル境界で分割(各ファイルは清潔な切口、**連結は含まない**)。', how: '【初心者】開始/終了を選ぶ→「Intro→Loop試聴」→「アウトロ試聴」→「3パート書出」。**書出3ファイルは独立した清潔なパートで、試聴の連結引子は含まない。**\n【プロ】境界は小節整合・シームレス、記録/復元対応。tape速度時は再サンプル後に分割し境界維持。' }
    },
    adaptive: {
      zh: { t: '自適應分層(強度)', what: '【小白】像遊戲音樂一樣,用一條「強度」滑桿讓樂器分層淡入淡出:低強度只有和聲(平靜),往上依序加入貝斯→鼓→主旋律→氛圍(緊張/戰鬥)。100% = 全部樂器。\n【專業】Vertical remix:強度 0–1 以 smoothstep 對每個 bus 套淡入窗(Music 常駐、Bass .15–.35、Drums .35–.55、Lead .55–.78、FX .68–.9)。即時改 stem 預覽的 busGain,不重算;匯出時於 mix bus 烘焙。', how: '【小白】拖滑桿即時聽分層變化(需先有分軌預覽);想要平靜段就調低、要高潮就拉滿。會被記錄/匯出。\n【專業】強度=1 時所有 bus full → 與無分層逐位元相同(golden 安全)。下方標籤顯示各層目前是否發聲。' },
      en: { t: 'Adaptive layers (intensity)', what: '[Beginner] Like game music: one “intensity” slider fades instrument layers in/out — low = harmony only (calm), rising adds bass → drums → lead → FX (tense/combat). 100% = everything.\n[Pro] Vertical remix: intensity 0–1 applies a smoothstep fade window per bus (Music always on, Bass .15–.35, Drums .35–.55, Lead .55–.78, FX .68–.9). Live-ramps the stems-preview busGains (no re-render); baked at the mix bus on export.', how: '[Beginner] Drag to hear layers change live (needs a stems preview); lower for calm, full for climax. Recorded & exported.\n[Pro] At intensity 1 all buses are full → byte-identical to no-layering (golden safe). The chips below show which layers are currently sounding.' },
      ja: { t: 'アダプティブ層(強度)', what: '【初心者】ゲーム音楽のように「強度」スライダーで楽器層をフェード:低=和声のみ(静)、上げるとベース→ドラム→リード→FX(緊張/戦闘)。100%=全部。\n【プロ】Vertical remix:強度0–1でbus毎にsmoothstepフェード窓(Music常時、Bass.15–.35、Drums.35–.55、Lead.55–.78、FX.68–.9)。stemプレビューのbusGainを即時、書出時にmix busで焼込。', how: '【初心者】ドラッグで即時(stemプレビュー要)。記録・書出対応。\n【プロ】強度1で全bus full=無層とビット同一(golden安全)。下のチップで発音中の層を表示。' }
    },
    speed: {
      zh: { t: '播放速度', what: '【小白】把音樂變慢或變快幾倍。×1 是原速,×0.5 半速,×2 兩倍快。即時引擎變速「不會變調」(音高不變,只是快慢),聽起來自然。', how: '【小白】播放時點任一倍率鈕即可,馬上生效;再點 ×1 回到原速。\n【專業】即時引擎以時間軸縮放實作(tempo scaling),音符起始與長度同步縮放、音高不變;速度為播放層設定,不影響作曲種子。' },
      en: { t: 'Playback speed', what: '[Beginner] Slow down or speed up the music. ×1 = original, ×0.5 = half, ×2 = twice as fast. The Live engine changes speed WITHOUT changing pitch — it sounds natural.', how: '[Beginner] Tap any multiplier while playing; it applies instantly. Tap ×1 to return to original.\n[Pro] Implemented as time-axis (tempo) scaling — note starts and durations scale together, pitch preserved. Speed is a playback-layer setting; it does not affect the composition seed.' },
      ja: { t: '再生速度', what: '【初心者】音楽を遅く・速く。×1=原速、×0.5=半分、×2=2倍。Liveエンジンは「音程を変えずに」速度変更、自然に聞こえる。', how: '【初心者】再生中に倍率ボタンを押すと即反映。×1で原速に戻る。\n【プロ】時間軸スケーリング(テンポ)で実装、音価と開始位置が同期スケール・ピッチ保持。再生層の設定で作曲シードに影響しない。' }
    },
    progressionLive: {
      zh: { t: '和弦進行(Live)', what: '自己決定每小節用哪個和弦,取代風格預設的和弦進行。旋律與節奏仍是這個種子的。', how: '用羅馬數字或數字寫,空白或 - 分開:I V vi IV、ii7 V7 I、1 5 6 4。大小寫都可以(大小調由調式決定),數字 7 結尾是七和弦,最多 16 個、循環播放。Enter 套用,Esc 取消,清空回到風格預設。Studio 在「旋律規則 → 進階 → 和弦進行 → ✎ 自訂」。' },
      en: { t: 'Chord progression (Live)', what: 'Choose the chord for each bar yourself, replacing the style\'s progression. Melody and rhythm stay those of the seed.', how: 'Write Roman numerals or digits separated by spaces or dashes: I V vi IV, ii7 V7 I, 1 5 6 4. Any case (the mode decides major or minor); a trailing 7 makes a seventh; up to 16, looped. Enter applies, Esc cancels, empty goes back to the style. For Studio: Melody rules → Advanced → Progression → ✎ Custom.' },
      ja: { t: 'コード進行(Live)', what: '各小節のコードを自分で決め、スタイル標準の進行を置き換えます。メロディとリズムはそのシードのまま。', how: 'ローマ数字か数字をスペースや - で区切って:I V vi IV、ii7 V7 I、1 5 6 4。大文字小文字どちらでも(長短は調で決まる)、末尾 7 で 7th、最大 16 個でループ。Enter で適用、Esc で取消、空欄でスタイル標準。Studio は「メロディ規則 → 詳細 → コード進行 → ✎ カスタム」。' }
    },
    hitSync: {
      zh: { t: '命中點對齊', what: '把影片剪接點、遊戲事件的時間對到拍子上:每個點落在第幾小節第幾拍、早或晚幾毫秒,並列出能讓所有點都對上拍(或小節開頭)的附近 BPM。', how: '輸入時間(秒或 分:秒,例如 4.5 12 0:31.2),選「對拍」或「對小節」,點建議的 BPM 套用。「💥 在這些拍加重音」會在那幾拍加打擊重音(Live 與 Studio 共用)。時間以匯出的檔案為準:第 0 秒就是第 1 小節。' },
      en: { t: 'Hit-point sync', what: 'Line up video cuts or game events with the beat: shows the bar and beat each cue lands on and how many ms early or late, and lists nearby BPMs at which every cue lands on a beat (or a bar line).', how: 'Type the times (seconds or m:ss, e.g. 4.5 12 0:31.2), choose On a beat or On a bar, and click a suggested BPM. "💥 Accent these beats" adds a percussion hit on those beats (shared by Live and Studio). Times follow the exported file: 0 s is the start of bar 1.' },
      ja: { t: 'ヒットポイント同期', what: '映像のカットやゲームのイベントを拍に合わせます。各点が何小節目の何拍目か、何 ms ずれているかを表示し、すべての点が拍(または小節頭)に合う近くの BPM を提案します。', how: '時刻(秒 または 分:秒、例 4.5 12 0:31.2)を入れ、「拍に合わせる」か「小節に合わせる」を選び、提案 BPM をクリック。「💥 この拍にアクセント」でその拍に打撃アクセントを追加(Live と Studio 共通)。時刻は書き出したファイル基準:0 秒が 1 小節目の頭です。' }
    },
    speedStudio: {
      zh: { t: '播放速度(Studio)', what: '【小白】Studio 是「已算繪好的音檔」,所以變速是快轉/慢放,會「輕微改變音高」(像錄音帶快放)。要不變調的正式變速,請改 BPM 後重新生成。', how: '【小白】播放時點倍率鈕即時試聽快慢;匯出的檔案用的是原速(BPM)。想正式改速度 → 調 BPM → ↻ 重新生成。\n【專業】Studio 變速以 playbackRate 即時套用(會 pitch shift),屬預覽性質;決定論輸出與匯出仍依 SongPlan 的 BPM。' },
      en: { t: 'Playback speed (Studio)', what: '[Beginner] Studio plays an already-rendered file, so speed is fast/slow playback that SLIGHTLY shifts pitch (like a tape sped up). For a proper pitch-correct tempo change, adjust BPM and regenerate.', how: '[Beginner] Tap a multiplier while playing to preview faster/slower; exported files use the original tempo (BPM). For a real tempo change → adjust BPM → ↻ Regenerate.\n[Pro] Studio speed applies via playbackRate instantly (pitch-shifts) — preview only; deterministic output and exports still follow the SongPlan BPM.' },
      ja: { t: '再生速度(Studio)', what: '【初心者】Studioはレンダリング済み音声なので、速度変更は早送り/スロー再生で「音程が少し変わる」(テープ早回し風)。音程を保つ正式な速度変更はBPMを変えて再生成。', how: '【初心者】再生中に倍率で試聴;書き出しは原テンポ(BPM)。正式な速度変更はBPM→↻再生成。\n【プロ】StudioはplaybackRateで即時適用(ピッチシフト)・プレビュー用途;決定論出力と書き出しはSongPlanのBPMに従う。' }
    },
    purposeStudio: {
      zh: { t: '用途(Studio)', what: '【小白】這首音樂主要用在哪(YouTube/直播/Podcast/店面/App/運動),會調整編曲的密度、速度、情緒與是否有鼓。\n【專業】用途套用作曲層 deltas(density/bpm/mood/reverb/drumsOff),與 MixTarget(混音交付)並存:用途管編曲、MixTarget 管混音。', how: '【小白】選一個用途 → 按「↻ 重新生成音樂」套用(它改的是編曲)。例如 Podcast 會變稀疏、App 會關鼓、運動會更快更熱。\n【專業】走重新生成路徑,決定論;與 MixTarget 正交,可任意搭配。' },
      en: { t: 'Purpose (Studio)', what: '[Beginner] Where the music will be used (YouTube/stream/podcast/retail/app/workout); adjusts arrangement density, tempo, mood and whether drums play.\n[Pro] Applies composition-layer deltas (density/bpm/mood/reverb/drumsOff), coexisting with MixTarget (mix delivery): purpose shapes arrangement, MixTarget shapes the mix.', how: '[Beginner] Pick a purpose → press “↻ Regenerate” to apply (it changes the arrangement). e.g. Podcast gets sparse, App drops drums, Workout gets faster/hotter.\n[Pro] Regenerate path, deterministic; orthogonal to MixTarget — combine freely.' },
      ja: { t: '用途(Studio)', what: '【初心者】どこで使うか(YouTube/配信/Podcast/店舗/App/運動)。編曲の密度・テンポ・気分・ドラム有無を調整。\n【プロ】作曲層deltas(density/bpm/mood/reverb/drumsOff)を適用、MixTargetと併存:用途=編曲、MixTarget=ミックス。', how: '【初心者】用途を選び「↻再生成」で適用(編曲が変わる)。例:Podcastは控えめ、Appはドラム無し、運動は速く熱く。\n【プロ】再生成パス・決定論、MixTargetと直交し自由に組合せ可。' }
    },
    moodSeedsStudio: {
      zh: { t: '心情種子(Studio)', what: '【小白】氛圍標籤(輕快/夢幻/緊張…),會改變曲子的速度、密度、調性與和弦色彩。\n【專業】影響 SongPlan 的 density/mood/swing/reverb/bpm 與調式偏向,屬作曲層。', how: '【小白】點了之後,因為等於換了一段不同的曲子,要按上面脈動的「↻ 重新生成音樂」才會聽到完整變化(不會偷偷半套用)。想即時微調聽感請用上方「即時音色」。\n【專業】走重新生成路徑(可取消/可自動);與「即時音色」分離,避免單一控制半套用的困惑。' },
      en: { t: 'Mood seeds (Studio)', what: '[Beginner] Vibe tags (brisk/dreamy/tense…) that change the track’s tempo, density, key and chord color.\n[Pro] Affects SongPlan density/mood/swing/reverb/bpm and mode bias — composition layer.', how: '[Beginner] Since this is effectively a different piece of music, press the pulsing “↻ Regenerate” above to hear the full change (nothing half-applies silently). For instant feel use Instant tone above.\n[Pro] Goes through the regenerate path (cancellable/auto); kept separate from Instant tone to avoid a single control half-applying.' },
      ja: { t: 'ムードシード(Studio)', what: '【初心者】雰囲気タグ(軽快/夢幻/緊張…)。曲のテンポ・密度・調・和音の色を変えます。\n【プロ】SongPlanのdensity/mood/swing/reverb/bpmと旋法傾向に作用、作曲層。', how: '【初心者】別の曲になるため、上の点滅する「↻ 再生成」を押すと全変化が反映(こっそり半適用しません)。即時の微調整は上の即時トーンで。\n【プロ】再生成パス(キャンセル/自動可)。即時トーンと分離し半適用の混乱を回避。' }
    },
    mixer: {
      zh: { t: '混音器', what: '【小白】把整首音樂拆成 5 條音軌(鼓組/貝斯/和聲/主旋律/效果),可以分別關掉或調大小聲,用來找出並修掉刺耳或低沉的怪聲。\n【專業】MixEngine 的 per-bus gain 控制,讀取唯一、不影響作曲決定論。', how: '【小白】先動任一控制 → 等幾秒建立預覽 → 之後即時聽到效果。M=靜音這軌,S=只聽這軌。覺得哪軌怪就按它的 M。匯出時會套用。\n【專業】M 與 S 可同時啟用(DAW 標準,Solo 優先、Mute 記憶);預覽走 5 條 stems→GainNode,調整不重算;匯出時才把 mixState 離線套用。' },
      en: { t: 'Mixer', what: '[Beginner] Splits the whole track into 5 parts (Drums/Bass/Music/Lead/FX) you can each turn off or adjust — use it to find and fix a harsh or boomy sound.\n[Pro] Per-bus gain control on the MixEngine; read-only and does not affect compositional determinism.', how: '[Beginner] Touch any control → wait a few seconds to build the preview → then changes are instant. M = mute this track, S = hear only this track. If one track sounds wrong, hit its M. Export applies it.\n[Pro] M and S can both be active (DAW standard: Solo wins, Mute is remembered); preview plays 5 stems→GainNodes with no re-render; mixState is applied offline only at export.' },
      ja: { t: 'ミキサー', what: '【初心者】曲全体を5パート(ドラム/ベース/和音/リード/FX)に分け、各々オフや音量調整が可能。耳障り・低音の変な音の発見と修正に。\n【プロ】MixEngineのper-busゲイン制御。読み取り専用で作曲の決定論に影響しません。', how: '【初心者】いずれか操作→数秒でプレビュー構築→以降は即時。M=このトラックをミュート、S=このトラックのみ再生。変なトラックはMを。書き出しに反映。\n【プロ】MとSは同時可(DAW標準:Solo優先・Mute記憶)。プレビューは5ステム→GainNodeで再レンダリング無し。mixStateは書き出し時のみオフライン適用。' }
    },
    hqRender: {
      zh: { t: '重新生成音樂', what: 'Live 改參數會即時變;Studio 是離線高品質算繪,改參數後需要重新算繪幾秒才會套用到聲音(編曲藍圖與品質分數是即時更新的)。', how: '改完參數後,主按鈕會變成醒目的「↻ 重新生成音樂」並閃動,按下即算繪並播放;算繪中可按「取消」。也可開「自動重生成」讓它改完自動算。' },
      en: { t: 'Regenerate', what: 'Live applies changes instantly; Studio renders offline for high quality, so after changing settings the audio needs a few-second re-render (the arrangement plan and quality scores update live).', how: 'After editing, the main button turns into a pulsing “↻ Regenerate” — press it to render & play; press Cancel during a render. Or enable Auto-render to render on every change.' },
      ja: { t: '再生成', what: 'Liveは即時反映;Studioはオフライン高品質レンダリングのため、設定変更後は数秒の再レンダリングが必要です(構成と品質スコアは即時更新)。', how: '編集後、メインボタンが点滅する「↻ 再生成」に変わります。押すとレンダリング&再生、レンダリング中はキャンセル可。自動再生成も選べます。' }
    },
    progression: {
      zh: { t: '和弦進行', what: '【小白】整首曲子底下不斷循環的和弦順序,是「好不好聽」的地基。每條進行有不同個性:有的明亮百搭、有的復古甜美、有的莊重史詩。\n【專業】以級數表示(I=主和弦…vi=關係小調…),於 plan 階段覆寫該風格的 prog 並跳過種子變體,讓選定進行可被聽辨。', how: '【小白】不確定就選「★ Axis」最百搭;想要日系催淚選「王道」、莊重史詩選「帕海貝爾」、小調黑暗選「小調循環」。選好後看下方說明卡確認風味,再按「↻ 重新生成」。\n【專業】「跟隨風格」= 不覆寫(走風格內建 prog + 種子變體)。卡農套組會自動鎖帕海貝爾。' },
      en: { t: 'Chord progression', what: '[Beginner] The looping chord order under the whole track — the foundation of how good it sounds. Each has its own character: bright & universal, retro & sweet, or grand & epic.\n[Pro] Given as scale degrees (I=tonic … vi=relative minor …); overrides the style’s prog at plan time and skips the seeded variant so the chosen loop is recognizable.', how: '[Beginner] When unsure pick “★ Axis” (most versatile); “Royal Road” for anime tearjerkers, “Pachelbel” for grand/epic, “Minor loop” for dark. Check the info card below, then hit “↻ Regenerate”.\n[Pro] “Follow style” = no override (style prog + seeded variant). The Canon preset auto-locks Pachelbel.' },
      ja: { t: 'コード進行', what: '【初心者】曲全体の下でループするコードの並び。「良い響き」の土台です。明るく万能、レトロで甘い、荘厳で壮大など個性があります。\n【プロ】度数表記(I=主和音…vi=平行短調…)。plan段階でスタイルのprogを上書きし、シード変体をスキップして選んだ進行を聴き分け可能に。', how: '【初心者】迷ったら「★ Axis」が万能。アニメ泣き=「王道」、荘厳=「パッヘルベル」、ダーク=「短調ループ」。下の説明カードで雰囲気を確認し「↻再生成」。\n【プロ】「スタイル準拠」=上書きなし。カノンプリセットは自動でパッヘルベルに固定。' }
    },
    melodyRules: {
      zh: { t: '旋律規則', what: '【小白】讓旋律「更好聽」的一鍵套組。電腦原本是隨機走音,容易時好時壞;套用規則後會像人寫的旋律:重拍落在和弦音、以級進(相鄰音)為主、大跳之後回填、樂句有一個明確高潮、結尾收在主音。預設「悅耳優先」即開箱好聽,想完全自由可選「自由」。\n【專業】opt-in 的後處理層(plan.melodyRules);在 scale-degree 空間重塑 lead:強拍吸附和弦音、聲導(stepBias/gapFill/maxLeap/leapToConsonant)、傾向音解決、單一拱形高潮落黃金分割(0.618)、終止式;結構層加模進(sequence)與問答句(period),複音層加卡農(canon);可選 6 條循環進行(Axis/50s/帕海貝爾/王道/安達盧西亞/小調)。', how: '【小白】直接用「悅耳優先」就好;想要不同個性再試「古典樂句/流行抓耳/史詩/卡農」。改了要按「↻ 重新生成」。展開「進階自訂」可微調強拍和弦音比例、級進、高潮位置等。\n【專業】不傳 melodyRules = 走原本隨機走音,12 風格 golden 逐位元不變(完全相容)。每條規則都是 seed 的純函數 → 同設定同旋律。目前只接 Studio;Live 之後對齊。' },
      en: { t: 'Melody rules', what: '[Beginner] One-tap presets that make melodies sound better. The engine’s raw line is a random walk (hit or miss); with rules it behaves like a human-written tune: strong beats land on chord tones, motion is mostly stepwise, leaps are filled in, each phrase has one clear climax, and it ends on the tonic. The default “Pleasant” is good out of the box; pick “Free” for the old random feel.\n[Pro] An opt-in post-processor (plan.melodyRules) that reshapes the lead in scale-degree space: chord tones on strong beats, voice leading (stepBias/gapFill/maxLeap/leapToConsonant), tendency-tone resolution, a single arch climax at the golden section (0.618), and a real cadence; structure adds sequence + period, polyphony adds canon; plus 6 loop progressions (Axis/50s/Pachelbel/Royal Road/Andalusian/Minor).', how: '[Beginner] Just use “Pleasant”; try “Classical / Catchy / Epic / Canon” for other characters. Press “↻ Regenerate” after changing. Expand “Advanced” to fine-tune chord-tone %, stepwise motion, climax position, etc.\n[Pro] No melodyRules = the original random walk, so all 12 golden hashes stay bit-identical (fully compatible). Every rule is a pure function of the seed → same settings, same melody. Studio only for now; Live aligns later.' },
      ja: { t: 'メロディ規則', what: '【初心者】メロディを「より良く」する1タップのプリセット。元はランダム進行で当たり外れがありますが、規則を適用すると人が書いたように:強拍はコード音、基本は順次進行、跳躍後は埋め戻し、フレーズに明確なクライマックス、最後は主音で終止。既定「美メロ」で十分良く、完全自由は「自由」。\n【プロ】opt-inの後処理層(plan.melodyRules)。音度空間でリードを再構成:強拍のコード音、声部進行(stepBias/gapFill/maxLeap/leapToConsonant)、導音解決、黄金比(0.618)の単一アーチ頂点、終止形;構造層にゼクエンツ+問答フレーズ、ポリフォニーにカノン;6つのループ進行(Axis/50s/パッヘルベル/王道/アンダルシア/短調)。', how: '【初心者】まず「美メロ」でOK。個性を変えたいなら「古典/キャッチー/壮大/カノン」。変更後は「↻再生成」。「詳細設定」でコード音率・順次進行・クライマックス位置などを微調整。\n【プロ】melodyRules未指定=元のランダム進行で、12スタイルのgoldenハッシュはビット完全一致(完全互換)。各規則はseedの純関数=同設定で同メロディ。現在はStudioのみ、Liveは後で対応。' }
    },
    hqStyle: {
      zh: { t: 'HQ 風格', what: 'Pro 引擎的高品質風格。每種都走完整的「段落編曲+取樣樂器+專業混音」管線。', how: '選風格後,上方參數會帶入 HQ;按「播放 HQ」聆聽離線算繪結果。' },
      en: { t: 'HQ style', what: 'High-quality Pro styles. Each runs the full “arrangement + sampled instruments + pro mix” pipeline.', how: 'Pick a style; the controls above feed into HQ. Hit “Play HQ” to hear the offline-rendered result.' },
      ja: { t: 'HQスタイル', what: 'Proエンジンの高品質スタイル。各々「構成+サンプル音源+プロミックス」を通します。', how: 'スタイルを選ぶと上のパラメータがHQに反映。「HQ再生」でレンダリング結果を試聴。' }
    },
    realSamples: {
      zh: { t: '樂器音源', what: '【小白】Studio 的聲音可以用兩種來源:「合成」=程式即時算出的聲音(零下載、永遠可用);「真實取樣」=載入真正錄音的樂器檔(目前是大鋼琴),聽起來更真實。\n【專業】真實取樣走多重取樣(multisample)分區:每個取樣有固定根音,引擎用 playbackRate 變調到鄰近音;惰性載入(只抓當前風格用到的包)、解碼快取、可換成 CC0/自有 WAV。', how: '【小白】點「真實取樣」→ 等狀態變「已就緒」→ 按「↻ 重新生成音樂」就會用真鋼琴重算。想回到原本就點「合成」。第一次切換要等幾秒下載樣本,之後就很快。\n【專業】切換只影響算繪音訊,不動作曲/事件/種子,golden 雜湊不變。測試與 golden 一律用合成以維持決定論。目前鋼琴包覆蓋古典/爵士/企業;弦樂覆蓋電影;超級鋸齒 pad+lead 覆蓋 synthwave;演化 pad 覆蓋環境。其餘風格顯示「無取樣包」走合成。' },
      en: { t: 'Instrument source', what: '[Beginner] Studio sound can come from two sources: “Synth” = generated on the fly (zero download, always works); “Real samples” = loads real recorded instrument files (a grand piano for now) for a more realistic sound.\n[Pro] Real samples use multisample zones: each sample has a fixed root, the engine pitch-shifts to nearby notes via playbackRate; lazy-loaded per style, decode-cached, swappable for CC0/own WAVs.', how: '[Beginner] Tap “Real samples” → wait for “ready” → press “↻ Regenerate” to re-render with the real piano. Tap “Synth” to go back. First switch downloads samples (a few seconds), then it’s fast.\n[Pro] The switch only affects rendered audio — not composition/events/seed; golden hashes are unchanged. Tests & golden always use synth for determinism. The piano pack currently covers classical/jazz/corporate; strings cover cinematic; supersaw pad + lead cover synthwave; an evolving pad covers ambient. Other styles show “no pack” and use synth.' },
      ja: { t: '楽器ソース', what: '【初心者】Studioの音は2種類:「合成」=その場で生成(DL不要・常に使える)、「実サンプル」=本物の録音楽器(現在グランドピアノ)を読み込みより自然。\n【プロ】実サンプルはマルチサンプル分割:各サンプルに固定ルート、playbackRateで近傍音へピッチシフト。スタイル単位の遅延読込・デコードキャッシュ・CC0/自前WAVに差替可。', how: '【初心者】「実サンプル」をタップ→「準備完了」まで待つ→「↻再生成」で実ピアノで再レンダリング。戻すには「合成」。初回はDLで数秒。\n【プロ】切替は音声のみ、作曲/イベント/シードは不変、goldenハッシュも不変。テストとgoldenは決定論のため常に合成。ピアノパックはクラシック/ジャズ/企業、弦楽はシネマ、スーパーソーpad+leadはシンスウェーブ、進化padはアンビエントをカバー。他は「パック無し」で合成。' }
    },
    mixTarget: {
      zh: { t: '混音目標', what: '依最終播放場景調整混音(響度、立體聲寬度、低頻、中頻讓位等)。', how: '對白下墊選 Dialogue-safe,手機選 Mobile,預告片選 Cinematic。' },
      en: { t: 'Mix target', what: 'Tunes the mix for the final playback context (loudness, stereo width, bass, midrange ducking…).', how: 'Pick Dialogue-safe under voice, Mobile for phones, Cinematic for trailers.' },
      ja: { t: 'ミックスターゲット', what: '最終再生シーンに合わせミックスを調整(音量・ステレオ幅・低域・中域回避など)。', how: 'ナレーション下地はDialogue-safe、スマホはMobile、予告編はCinematic。' }
    },
    loudnessNorm: {
      zh: { t: '響度正規化', what: '【小白】把成品自動調到各平台「該有的響度」,不會做完比別人小聲或爆音。\n【專業】用 ITU-R BS.1770 量測整合 LUFS,套增益打中該混音目標的 LUFS(串流 −14、電影 −16、遊戲 −18、對白 −23),再用 4× true-peak 守住峰值上限(≤ −1~−2 dBTP)。決定論:量測→固定增益→限峰,逐位元可重現。', how: '交付前開著就好;要和別人的原始混音逐位元比對時再關掉。匯出 WAV/MP3 都會吃到。' },
      en: { t: 'Loudness normalize', what: '[Beginner] Auto-levels the finished track to the loudness each platform expects — no more being too quiet or clipping.\n[Pro] Measures integrated LUFS (ITU-R BS.1770) and applies makeup gain to hit the mix target’s LUFS (streaming −14, cinematic −16, game −18, dialogue −23), then a 4× true-peak guard holds the ceiling (≤ −1…−2 dBTP). Deterministic: measure → fixed gain → peak guard, byte-reproducible.', how: 'Leave it on for delivery; turn it off only to byte-compare against an as-mixed render. Applies to WAV/MP3 export.' },
      ja: { t: 'ラウドネス正規化', what: '【初心者】完成曲を各プラットフォームの想定音量へ自動調整。小さすぎ・割れを防ぎます。\n【プロ】統合LUFS(ITU-R BS.1770)を測定し、ミックスターゲットのLUFS(配信−14・映画−16・ゲーム−18・ナレーション−23)へゲイン補正。さらに4×トゥルーピークで上限を保持(≤−1〜−2 dBTP)。決定論的で再現可能。', how: '納品時はオンのままで。as-mixedとバイト比較する時だけオフに。WAV/MP3書出に反映。' }
    },
    candidates: {
      zh: { t: '候選曲排名', what: '一次生成 20 首不同種子的曲子,依「商用就緒分數」自動排名。', how: '按「生成 20 候選」,挑分數高的按「採用」,或「匯出最佳」直接下載第一名。' },
      en: { t: 'Candidate ranking', what: 'Generates 20 seed variations at once, auto-ranked by commercial-readiness score.', how: 'Click “Generate 20”, “Use” a high-scoring one, or “Export best” to download #1.' },
      ja: { t: '候補ランキング', what: '異なるシードの曲を一度に20生成し、商用準備スコアで自動ランク付け。', how: '「20生成」を押し、高得点を「採用」、または「ベスト書き出し」で1位をDL。' }
    },
    golden: {
      zh: { t: '黃金種子回歸', what: '用 20 顆固定種子檢查引擎品質是否穩定。改了引擎後可比對是否退步。', how: '按「執行回歸」看通過數;滿意目前版本就「儲存基準」當作比較基準。' },
      en: { t: 'Golden regression', what: '20 fixed seeds that check engine quality stays stable — compare before/after engine changes.', how: 'Run regression to see pass count; “Save baseline” to lock the current version as reference.' },
      ja: { t: 'ゴールデン回帰', what: '20個の固定シードでエンジン品質の安定性を確認。改修前後の劣化比較に。', how: '「回帰実行」で合格数を確認、「基準保存」で現バージョンを基準化。' }
    },
    reference: {
      zh: { t: '參考曲比對', what: '匯入一首參考曲,比對你的曲子在節奏/能量/頻譜/密度上的相似度。只分析特徵,不擷取旋律或和弦。', how: '匯入後看各項相似度;用來讓成品「氣質」靠近某首參考。' },
      en: { t: 'Reference compare', what: 'Import a reference track and compare tempo/energy/spectral/density similarity. Analyzes traits only — no melody or chords copied.', how: 'Import to see match scores; use it to steer the vibe toward a reference.' },
      ja: { t: 'リファレンス比較', what: '参考曲を読み込み、テンポ/エネルギー/スペクトル/密度の類似度を比較。特徴のみ解析し旋律や和音は抽出しません。', how: '読み込んで一致度を確認。雰囲気を参考曲に寄せる用途に。' }
    },
    exportWav: {
      zh: { t: '匯出 WAV', what: '無損音質的完整循環檔(44.1kHz 立體聲)。Studio 匯出的 WAV 內含循環點(smpl):有設循環區就是那一段,否則整首。', how: '需要最高品質、後製或上架時用 WAV。Wwise、FMOD 與取樣器會直接讀到循環點,放進遊戲不用自己對齊。' },
      en: { t: 'Export WAV', what: 'Lossless full-loop file (44.1kHz stereo). Studio WAVs carry loop points (smpl): your loop region if set, otherwise the whole file.', how: 'Use WAV for top quality, post-production or publishing. Wwise, FMOD and samplers read the loop points directly, so no manual alignment in-game.' },
      ja: { t: 'WAV書き出し', what: 'ロスレスのループ全体(44.1kHzステレオ)。Studio の WAV にはループポイント(smpl)入り:ループ区間があればその区間、なければ全体。', how: '最高品質・後処理・配信にはWAV。Wwise・FMOD・サンプラーがループポイントをそのまま読みます。' }
    },
    mp3Kbps: {
      zh: { t: 'MP3 位元率', what: 'Studio 匯出 MP3 的位元率。越高音質越好、檔案越大:128 約 1 MB/分鐘,320 約 2.4 MB/分鐘。', how: '分享或網頁用 128–192;要給人後製或放進影片用 256–320。按匯出時才套用,不用重新生成。' },
      en: { t: 'MP3 bitrate', what: 'Bitrate of the Studio MP3 export. Higher sounds better and makes bigger files: 128 is about 1 MB a minute, 320 about 2.4 MB.', how: 'Use 128–192 for sharing or the web, 256–320 for editing or video. Applied when you export; no regenerate needed.' },
      ja: { t: 'MP3 ビットレート', what: 'Studio の MP3 書き出しのビットレート。高いほど高音質・大容量:128 は約1MB/分、320 は約2.4MB/分。', how: '共有やWebは128〜192、編集や動画用は256〜320。書き出し時に適用され、再生成は不要です。' }
    },
    exportMp3: {
      zh: { t: '匯出 MP3', what: '壓縮格式(預設 192kbps,Studio 可選 128–320),檔案小、相容性高。', how: '快速分享或網路使用時用 MP3。' },
      en: { t: 'Export MP3', what: 'Compressed (192kbps by default; 128–320 in the Studio) — small file, widely compatible.', how: 'Use MP3 for quick sharing or web.' },
      ja: { t: 'MP3書き出し', what: '圧縮形式(既定192kbps、Studioでは128〜320を選択可)。小容量で互換性高。', how: '手軽な共有やWeb用途にMP3。' }
    },
    exportStems: {
      zh: { t: '匯出分軌', what: '把鼓/貝斯/和聲/旋律分開成多個音檔,方便在 DAW 裡各別調整。', how: '要進一步混音或重新編排時匯出分軌。' },
      en: { t: 'Export stems', what: 'Separate WAVs for drums/bass/music/lead — adjust each in a DAW.', how: 'Export stems when you want to remix or re-balance in a DAW.' },
      ja: { t: 'ステム書き出し', what: 'ドラム/ベース/和音/メロをWAVで分離。DAWで個別調整可。', how: 'DAWで再ミックス/再編曲したい時に。' }
    },
    exportFlac: {
      zh: { t: '匯出 FLAC', what: '和 WAV 同一段聲音(含混音、音色與變速),無損壓縮,通常小 25–45%。', how: '要無損又想省空間、或上傳到收無損格式的平台時用 FLAC。改了作曲設定要先重新生成。' },
      en: { t: 'Export FLAC', what: 'The same audio as the WAV (mix, tone and speed applied), losslessly compressed — usually 25–45% smaller.', how: 'Use FLAC when you want lossless audio in less space, or for platforms that take lossless files. After changing composition settings, regenerate first.' },
      ja: { t: 'FLAC書き出し', what: 'WAVと同じ音声(ミックス・音色・速度込み)をロスレス圧縮。通常25〜45%小さくなります。', how: 'ロスレスで容量を抑えたい時や、ロスレス対応の配信先に。作曲設定を変えたら先に再生成を。' }
    },
    exportJSON: {
      zh: { t: '匯出 JSON', what: 'MIDI 式的事件資料(含種子、設定、品質報告、授權)。', how: '要程式化處理、存檔或交給開發者時匯出 JSON。' },
      en: { t: 'Export JSON', what: 'MIDI-like event data (seed, settings, QA report, license).', how: 'Export JSON for programmatic use, archiving, or developer handoff.' },
      ja: { t: 'JSON書き出し', what: 'MIDI風のイベントデータ(シード・設定・QA・ライセンス)。', how: 'プログラム処理・保存・開発者連携にJSON。' }
    },
    exportMidi: {
      zh: { t: '匯出 MIDI', what: '標準 MIDI 檔(.mid):每個樂器一軌、鼓在第 10 軌,保留段落標記與作曲時的速度。只有音符,沒有音色、混音或效果。', how: '要在 DAW 換音色或改編時匯出。播放速度、混音器和即時音色不會寫進 MIDI;改了作曲設定要先重新生成。' },
      en: { t: 'Export MIDI', what: 'Standard MIDI file (.mid): one track per instrument, drums on channel 10, section markers and the composed tempo. Notes only — no sounds, mix or effects.', how: 'Export it to change sounds or rearrange in a DAW. Playback speed, the mixer and live tone are not written to the MIDI; after changing composition settings, regenerate first.' },
      ja: { t: 'MIDI書き出し', what: '標準MIDIファイル(.mid):楽器ごとに1トラック、ドラムは10ch、セクションマーカーと作曲時のテンポ付き。音符のみで、音色・ミックス・エフェクトは含みません。', how: 'DAWで音色を替えたり編曲する時に。再生速度・ミキサー・ライブ音色はMIDIに入りません。作曲設定を変えたら先に再生成を。' }
    },
    q_motif: {
      zh: { t: '動機 Motif', what: '旋律是否有一段「可記憶、會回來」的主題。越高代表記憶點越明確。', how: '提高:讓主旋律重複出現(別每小節都換),降低密度與大跳。門檻 ≥0.70。' },
      en: { t: 'Motif', what: 'Whether the melody has a memorable, recurring theme. Higher = clearer hook.', how: 'Raise: repeat the main phrase, lower density & big leaps. Threshold ≥0.70.' },
      ja: { t: 'モチーフ', what: '記憶に残る「戻ってくる」主題があるか。高いほどフックが明確。', how: '上げる:主旋律を繰り返し、密度と跳躍を抑える。閾値≥0.70。' }
    },
    q_phrase: {
      zh: { t: '樂句平衡', what: '樂句長度與「呼吸/留白」是否恰當,不會塞太滿或太空。', how: '提高:每 4 小節留一點空隙,避免整段不停。' },
      en: { t: 'Phrase balance', what: 'Whether phrases breathe — not too crammed, not too empty.', how: 'Raise: leave a gap every 4 bars; avoid non-stop notes.' },
      ja: { t: 'フレーズ均衡', what: 'フレーズの息継ぎ/余白が適切か。', how: '上げる:4小節ごとに隙間を、途切れない演奏を避ける。' }
    },
    q_contrast: {
      zh: { t: '段落對比', what: '各段落(主歌/副歌/過門)差異是否明顯,曲子才有起伏。', how: '提高:加大段落間密度差(intro/break 安靜、build/副歌熱鬧)。門檻 ≥0.65。' },
      en: { t: 'Section contrast', what: 'How clearly sections differ — gives the track dynamics.', how: 'Raise: widen density gap between sections. Threshold ≥0.65.' },
      ja: { t: 'セクション対比', what: 'セクションの差が明確か。曲の起伏になります。', how: '上げる:セクション間の密度差を広げる。閾値≥0.65。' }
    },
    q_harmonic: {
      zh: { t: '和聲穩定', what: '旋律音是否大多落在所選音階/和弦內,聽起來不走音。', how: '提高:減少音階外音,讓樂句收束到和弦音。' },
      en: { t: 'Harmonic stability', what: 'Whether melody notes stay in the chosen scale/chords — sounds in tune.', how: 'Raise: fewer out-of-scale notes; resolve to chord tones.' },
      ja: { t: '和声安定', what: '旋律音が音階/和音に収まり音痴に聞こえないか。', how: '上げる:音階外を減らし、和音構成音で終える。' }
    },
    q_groove: {
      zh: { t: '律動 Groove', what: '鼓組的力度變化、搖擺與過門是否自然有人味,而非機械。', how: '提高:開鼓組、加 ghost notes 與段落過門、力度別都一樣。門檻 ≥0.70。' },
      en: { t: 'Groove', what: 'Whether drums feel human — velocity variation, swing, fills.', how: 'Raise: enable drums, add ghost notes & fills, vary velocity. Threshold ≥0.70.' },
      ja: { t: 'グルーヴ', what: 'ドラムが人間的か(ベロシティ変化・スウィング・フィル)。', how: '上げる:ドラムをオン、ゴーストノート/フィル、ベロシティ変化。閾値≥0.70。' }
    },
    q_repetition: {
      zh: { t: '重複度', what: '重複與變化的平衡。太重複單調、太雜失去記憶點,中間最好。', how: '提高:主題重複但每次略加變化(移調、節奏變形)。' },
      en: { t: 'Repetition', what: 'Balance of repetition vs variation — middle is best.', how: 'Raise: repeat the theme but vary it slightly each time.' },
      ja: { t: '反復度', what: '反復と変化のバランス。中庸が最良。', how: '上げる:主題を繰り返しつつ毎回少し変化。' }
    },
    q_density: {
      zh: { t: '密度曲線', what: '音符繁忙程度是否隨段落能量起伏(該熱鬧時熱鬧)。', how: '提高:build/副歌音符變多、intro/break 變少,與能量同步。' },
      en: { t: 'Density curve', what: 'Whether note busyness follows section energy.', how: 'Raise: more notes in build/chorus, fewer in intro/break.' },
      ja: { t: '密度カーブ', what: '音符の賑やかさがエネルギーに沿うか。', how: '上げる:build/サビは増やし、intro/breakは減らす。' }
    },
    q_bassmud: {
      zh: { t: '低頻混濁風險', what: '低頻是否過多易糊成一團(這項越低越好)。', how: '降低:減少貝斯密度、降低混響,讓低頻乾淨。' },
      en: { t: 'Bass mud risk', what: 'Whether the low end is overcrowded/muddy (lower is better).', how: 'Lower it: reduce bass density & reverb.' },
      ja: { t: '低域濁りリスク', what: '低域が過密で濁らないか(低いほど良い)。', how: '下げる:ベース密度とリバーブを減らす。' }
    },
    q_loop: {
      zh: { t: '循環音樂性', what: '循環接點是否樂理上順暢 — 落在拍點、有適當收束。', how: '提高:最後一小節收束到和弦音、第一拍有重音。門檻 ≥0.90。' },
      en: { t: 'Loop musicality', what: 'Whether the loop point is musically smooth.', how: 'Raise: resolve last bar to a chord tone, accent the downbeat. Threshold ≥0.90.' },
      ja: { t: 'ループ音楽性', what: 'ループ接点が音楽的に滑らかか。', how: '上げる:最終小節を和音構成音で解決、頭拍にアクセント。閾値≥0.90。' }
    },
    q_commercial: {
      zh: { t: '商用就緒', what: '綜合上述所有指標的總分,代表能不能直接拿去用。', how: '提高:把各分項拉到門檻以上;用「生成 20 候選」挑最高分。門檻 ≥0.75。' },
      en: { t: 'Commercial readiness', what: 'Overall score combining all metrics.', how: 'Raise: get each metric above threshold; use “Generate 20”. Threshold ≥0.75.' },
      ja: { t: '商用準備度', what: '全指標を統合した総合スコア。', how: '上げる:各指標を閾値以上に、「20生成」で最高得点を選ぶ。閾値≥0.75。' }
    },
    audioQA: {
      zh: { t: '音訊 QA(訊號層)', what: '從實際算繪的波形量測:峰值、響度(RMS)、破音數、直流偏移、循環接縫分數。', how: 'Peak 應 ≤ -1dBFS 且破音=0;接縫分數越高越無縫。異常時降低音量或混響。' },
      en: { t: 'Audio QA (signal)', what: 'Measured from the rendered waveform: peak, RMS, clipped samples, DC offset, loop-seam score.', how: 'Peak ≤ -1dBFS with 0 clipping; higher seam = more seamless. If off, lower volume/reverb.' },
      ja: { t: 'オーディオQA(信号)', what: 'レンダリング波形の測定:ピーク・RMS・クリップ数・DCオフセット・ループ接合スコア。', how: 'Peakは≤-1dBFSでクリップ0。異常時は音量/リバーブを下げる。' }
    }
  };

  // ---- long-form guides ----
  const GUIDE = {
    app: {
      beginner: {
        zh: { title: 'BGM Studio 是什麼?', sections: [
          { h: '一句話', p: '一個能自動「作」背景音樂的工具 — 選風格、按播放,就有原創音樂,還能下載。' },
          { h: '三步驟上手', p: '① 左邊選一個風格(例如 Lo-fi)。② 中間按「播放」聽聽看,不喜歡就按「生成新曲」換一首。③ 滿意了按「WAV / MP3」下載。' },
          { h: '想微調?', p: '中間的滑桿可以調快慢(速度)、熱鬧程度(密度)、明亮或陰暗(情緒)、空間感(混響)。每個旁邊的「!」都有說明。' },
          { h: '可以放心用嗎?', p: '可以。所有音樂都是這裡即時做出來的原創曲,沒有版權問題,能用在影片、直播、店面等。' }
        ] },
        en: { title: 'What is BGM Studio?', sections: [
          { h: 'In one line', p: 'A tool that automatically “composes” background music — pick a style, press play, get original music you can download.' },
          { h: '3 steps', p: '① Pick a style on the left (e.g. Lo-fi). ② Press Play in the middle; press “New track” for another. ③ Download as WAV / MP3.' },
          { h: 'Want to tweak?', p: 'The sliders change speed (tempo), busyness (density), bright/dark (mood) and space (reverb). Each “!” explains itself.' },
          { h: 'Safe to use?', p: 'Yes — every track is original and royalty-free, fine for video, streaming, shops, etc.' }
        ] },
        ja: { title: 'BGM Studioとは?', sections: [
          { h: '一言で', p: '背景音楽を自動で「作る」ツール。スタイルを選んで再生すれば、DLできるオリジナル曲ができます。' },
          { h: '3ステップ', p: '①左でスタイル選択(例:Lo-fi)。②中央で再生、気に入らなければ「新しい曲」。③WAV/MP3でDL。' },
          { h: '微調整は?', p: 'スライダーで速さ(テンポ)・賑やかさ(密度)・明暗(気分)・空間(リバーブ)を調整。各「!」に説明あり。' },
          { h: '安心して使える?', p: 'はい。全てオリジナルでロイヤリティフリー。動画・配信・店舗等に使えます。' }
        ] }
      },
      pro: {
        zh: { title: 'BGM Studio — 功能總覽', sections: [
          { h: '兩套引擎', p: 'v1 即時合成(12 風格 × 7 用途,廣度與素材重混);Pro v2/v3 離線高品質(目前 2 種 HQ 風格,深度與品質把關)。' },
          { h: '決定論', p: '相同 settings + seed + 引擎版本 → 完全相同輸出,可重現、可版本控管。記下種子即可重建任何一首。' },
          { h: '素材重混', p: '上傳音檔/影片 → 抽軌切片 → 依和弦自動變調重組。用「素材混入/變調」控制融合程度。' },
          { h: '匯出', p: 'WAV(無損)、MP3(192k)、分軌 stems、MIDI 式 JSON(含 seed/設定/QA/授權)。' },
          { h: '品質', p: 'Pro 面板提供 AudioQA(訊號層)與 MusicQuality(音樂層)雙報告,加上候選排名、黃金回歸、參考比對。' }
        ] },
        en: { title: 'BGM Studio — feature overview', sections: [
          { h: 'Two engines', p: 'v1 real-time synth (12 styles × 7 purposes, breadth + source remix); Pro v2/v3 offline HQ (2 HQ styles, depth + QA).' },
          { h: 'Determinism', p: 'Same settings + seed + engine version → identical output. Reproducible & versionable. Note a seed to rebuild any track.' },
          { h: 'Source remix', p: 'Upload audio/video → extract & slice → auto pitch-shift to chords. Control blend with Source mix / pitch.' },
          { h: 'Export', p: 'WAV (lossless), MP3 (192k), stems, MIDI-like JSON (seed/settings/QA/license).' },
          { h: 'Quality', p: 'The Pro panel shows AudioQA (signal) and MusicQuality (musical) reports, plus candidate ranking, golden regression and reference compare.' }
        ] },
        ja: { title: 'BGM Studio — 機能概要', sections: [
          { h: '2つのエンジン', p: 'v1リアルタイム合成(12スタイル×7用途、広さ+素材リミックス);Pro v2/v3オフラインHQ(2スタイル、深さ+QA)。' },
          { h: '決定論', p: '同じ設定+シード+エンジン版=同一出力。再現・バージョン管理可。シードを控えれば再構築可能。' },
          { h: '素材リミックス', p: '音声/動画をアップ→抽出&スライス→コードへ自動ピッチ。素材ミックス/ピッチで融合度を調整。' },
          { h: '書き出し', p: 'WAV(ロスレス)、MP3(192k)、ステム、MIDI風JSON(シード/設定/QA/ライセンス)。' },
          { h: '品質', p: 'ProパネルにAudioQA(信号)とMusicQuality(音楽)の二重レポート、候補ランキング、ゴールデン回帰、参照比較。' }
        ] }
      }
    },
    pro: {
      beginner: {
        zh: { title: 'Pro 引擎 在做什麼?(白話版)', sections: [
          { h: '和上面的差別', p: '上面的播放是「即時哼給你聽」;Pro 是「進錄音室仔細做一首」,音質與編曲更完整,但要等它算幾秒。' },
          { h: '怎麼用最簡單', p: '① 選一個 HQ 風格。② 按「播放 HQ」聽。③ 喜歡就按 WAV 下載。其他按鈕是進階用的,可以先不管。' },
          { h: '那些分數是什麼', p: '它會幫你打分數(像作業評分),分數越高代表越「能直接拿去用」。你不用懂細節,看綠色 PASS 就好。' },
          { h: '想要更多選擇', p: '按「生成 20 候選」,它一次做 20 首並排好名次,你挑第一名按「採用」就好。' }
        ] },
        en: { title: 'What does the Pro engine do? (plain)', sections: [
          { h: 'Difference', p: 'The player above “hums it live”; Pro “goes into the studio” for a fuller mix & arrangement — it just takes a few seconds to render.' },
          { h: 'Easiest way', p: '① Pick an HQ style. ② Press “Play HQ”. ③ Like it? Download WAV. The other buttons are advanced — ignore them for now.' },
          { h: 'Those scores?', p: 'It grades the music (like marking homework). Higher = more ready-to-use. You don’t need the details — green PASS is good.' },
          { h: 'More choices', p: 'Press “Generate 20” — it makes 20 tracks ranked best-first; just “Use” the top one.' }
        ] },
        ja: { title: 'Proエンジンとは?(やさしい)', sections: [
          { h: '違い', p: '上の再生は「その場で歌う」、Proは「スタジオで丁寧に作る」。音質と編曲が上だが数秒かかります。' },
          { h: '一番簡単な使い方', p: '①HQスタイルを選ぶ。②「HQ再生」。③気に入ればWAVでDL。他のボタンは上級者向けで今は無視でOK。' },
          { h: 'スコアとは', p: '音楽を採点します(宿題の採点のように)。高いほど「そのまま使える」。緑のPASSなら良し。' },
          { h: 'もっと選択肢', p: '「20生成」で20曲を順位付き生成。1位を「採用」するだけ。' }
        ] }
      },
      pro: {
        zh: { title: 'Pro v2 / v3 — 專業說明', sections: [
          { h: 'v2:架構', p: '分層管線 SongPlan → Composition(動機優先)→ Performance(swing/微時序/人性化)→ Instruments(zones/RR/ADSR)→ Mix(6 匯流排+側鏈+限幅)→ Render(無縫循環)→ QA。' },
          { h: 'v3:品質可控', p: 'MusicQualityReport(motif/contrast/groove/loop/commercial 等)+ MelodyCritic/GrooveCritic 自動修正;門檻:motif≥.70、contrast≥.65、groove≥.70、loop≥.90、commercial≥.75。' },
          { h: '候選 / 黃金', p: '候選排名以 commercialReadiness 排序(純符號運算,免算繪);黃金 20 顆固定種子做回歸,基準存於 localStorage,改演算法請先 bump 引擎版本再比對。' },
          { h: 'MixTarget', p: '5 種交付目標調整響度、lead/bass、reverb、M/S 寬度、中頻遮蔽與限幅天花板,對應串流/遊戲/對白/手機/預告片。' },
          { h: '參考比對', p: '只萃取 tempo/energy/spectral/density/width 曲線(隱私設計,不取旋律或和弦),輸出相似度報告。' }
        ] },
        en: { title: 'Pro v2 / v3 — technical', sections: [
          { h: 'v2: architecture', p: 'Layered pipeline SongPlan → Composition (motif-first) → Performance (swing/microtiming/humanize) → Instruments (zones/RR/ADSR) → Mix (6 buses + sidechain + limiter) → Render (seamless loop) → QA.' },
          { h: 'v3: quality control', p: 'MusicQualityReport (motif/contrast/groove/loop/commercial…) + MelodyCritic/GrooveCritic auto-fix; thresholds motif≥.70, contrast≥.65, groove≥.70, loop≥.90, commercial≥.75.' },
          { h: 'Candidates / golden', p: 'Candidate ranking by commercialReadiness (symbolic, render-free); 20 fixed golden seeds for regression, baseline in localStorage — bump engine version before comparing after algorithm changes.' },
          { h: 'MixTarget', p: '5 delivery targets tune loudness, lead/bass, reverb, M/S width, midrange ducking and limiter ceiling for streaming/game/dialogue/mobile/trailer.' },
          { h: 'Reference compare', p: 'Extracts only tempo/energy/spectral/density/width curves (privacy-by-design; no melody/chords) and outputs a similarity report.' }
        ] },
        ja: { title: 'Pro v2 / v3 — 技術', sections: [
          { h: 'v2:構成', p: '階層パイプライン SongPlan → Composition(モチーフ優先)→ Performance(スウィング/微タイミング/人間味)→ Instruments(zones/RR/ADSR)→ Mix(6バス+サイドチェイン+リミッター)→ Render(シームレスループ)→ QA。' },
          { h: 'v3:品質制御', p: 'MusicQualityReport(motif/contrast/groove/loop/commercial等)+ Melody/GrooveCritic自動修正;閾値 motif≥.70, contrast≥.65, groove≥.70, loop≥.90, commercial≥.75。' },
          { h: '候補 / ゴールデン', p: '候補はcommercialReadinessで順位付け(記号演算でレンダリング不要);20個の固定ゴールデンシードで回帰、基準はlocalStorage。アルゴリズム変更後はエンジン版を上げて比較。' },
          { h: 'MixTarget', p: '5つの納品ターゲットが音量・lead/bass・リバーブ・M/S幅・中域回避・リミッター上限を調整(配信/ゲーム/対話/モバイル/予告編)。' },
          { h: 'リファレンス比較', p: 'tempo/energy/spectral/density/width曲線のみ抽出(プライバシー設計、旋律/和音なし)、類似度レポートを出力。' }
        ] }
      }
    }
  };

  window.BGM_HELP = { fields: F, guide: GUIDE };
  window.bgmField = function (id, lang) { const m = F[id]; return (m && (m[lang] || m.zh)) || null; };
  window.bgmGuide = function (topic, level, lang) { const g = GUIDE[topic] && GUIDE[topic][level]; return (g && (g[lang] || g.zh)) || null; };
})();
