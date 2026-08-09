/* ============================================================================
   BGM Studio — Style definitions
   Each style is a recipe the generative engine reads. Degrees are 0-based
   scale degrees; seventh adds a 4th stacked tone. drum = pattern key in engine.
   ========================================================================== */
window.BGM_STYLES = [
  {
    id: 'lofi', name: 'Lo-fi Hip Hop', zh: '慵懶嘻哈', emoji: '🌙',
    hue: 268, bpm: 78, beats: 4, mode: 'minor', scale: 'dorian',
    prog: [{d:1,s:true},{d:4,s:true},{d:0,s:true},{d:5,s:true}],
    inst: { chord:'epiano', bass:'bass', lead:'epiano', pad:'warmpad' },
    drum: 'lofi', swing: 0.62, reverb: 0.34, arpRate: 1, lead: 'melody',
    pad: true, bass: true, vinyl: true,
    blurb: '溫暖電鋼琴、慵懶鼓組、黑膠雜訊。讀書與放鬆首選。'
  },
  {
    id: 'trap', name: 'Trap', zh: '陷阱', emoji: '🔥',
    hue: 330, bpm: 142, beats: 4, mode: 'minor', scale: 'minor',
    prog: [{d:0,s:false},{d:0,s:false},{d:5,s:true},{d:3,s:true}],
    inst: { chord:'pluck', bass:'sub808', lead:'pluck', pad:'darkpad' },
    drum: 'trap', swing: 0.5, reverb: 0.22, arpRate: 2, lead: 'melody',
    pad: true, bass: true,
    blurb: '滾動 hi-hat、808 低音、陰暗旋律 pluck。半拍重節奏。'
  },
  {
    id: 'jazz', name: 'Jazz', zh: '爵士', emoji: '🎷',
    hue: 36, bpm: 120, beats: 4, mode: 'major', scale: 'major',
    prog: [{d:1,s:true},{d:4,s:true},{d:0,s:true},{d:5,s:true}],
    inst: { chord:'epiano', bass:'upright', lead:'epiano', pad:null },
    drum: 'jazz', swing: 0.64, reverb: 0.28, arpRate: 2, lead: 'melody',
    pad: false, bass: true,
    blurb: '七和弦、行走貝斯、刷鼓。搖擺律動的咖啡館爵士。'
  },
  {
    id: 'classical', name: 'Classical', zh: '古典', emoji: '🎻',
    hue: 18, bpm: 96, beats: 4, mode: 'major', scale: 'major',
    prog: [{d:0,s:false},{d:4,s:false},{d:5,s:false},{d:3,s:false}],
    inst: { chord:'piano', bass:'cello', lead:'piano', pad:'strings' },
    drum: 'none', swing: 0.5, reverb: 0.46, arpRate: 2, lead: 'arp',
    pad: true, bass: true,
    blurb: '原聲鋼琴、弦樂鋪底、流動琶音。優雅而無打擊。'
  },
  {
    id: 'ambient', name: 'Ambient', zh: '環境音', emoji: '🌫️',
    hue: 196, bpm: 70, beats: 4, mode: 'major', scale: 'pentaMaj',
    prog: [{d:0,s:false},{d:3,s:false}],
    inst: { chord:'warmpad', bass:'subpad', lead:'bell', pad:'warmpad' },
    drum: 'none', swing: 0.5, reverb: 0.72, arpRate: 0.5, lead: 'sparse',
    pad: true, bass: true,
    blurb: '綿延 pad、空靈鐘聲、大量殘響。冥想與專注空間。'
  },
  {
    id: 'cinematic', name: 'Cinematic', zh: '電影配樂', emoji: '🎬',
    hue: 222, bpm: 88, beats: 4, mode: 'minor', scale: 'minor',
    prog: [{d:5,s:false},{d:3,s:false},{d:0,s:false},{d:4,s:false}],
    inst: { chord:'strings', bass:'cello', lead:'piano', pad:'strings' },
    drum: 'cine', swing: 0.5, reverb: 0.58, arpRate: 1, lead: 'melody',
    pad: true, bass: true,
    blurb: '宏大弦樂、低音鼓、史詩堆疊。預告片與敘事張力。'
  },
  {
    id: 'synthwave', name: 'Synthwave', zh: '合成波', emoji: '🌆',
    hue: 300, bpm: 104, beats: 4, mode: 'minor', scale: 'minor',
    prog: [{d:0,s:false},{d:5,s:false},{d:3,s:false},{d:4,s:false}],
    inst: { chord:'saw', bass:'synbass', lead:'saw', pad:'darkpad' },
    drum: 'synth', swing: 0.5, reverb: 0.38, arpRate: 2, lead: 'arp',
    pad: true, bass: true,
    blurb: '80s 鋸齒 lead、gated pad、四四拍。霓虹復古駕駛。'
  },
  {
    id: 'house', name: 'House', zh: '浩室', emoji: '🪩',
    hue: 150, bpm: 124, beats: 4, mode: 'minor', scale: 'dorian',
    prog: [{d:5,s:true},{d:3,s:true},{d:0,s:true},{d:4,s:true}],
    inst: { chord:'stab', bass:'synbass', lead:'pluck', pad:'warmpad' },
    drum: 'house', swing: 0.5, reverb: 0.3, arpRate: 2, lead: 'arp',
    pad: true, bass: true,
    blurb: '四四踩鼓、off-beat hat、和弦 stab。律動舞池能量。'
  },
  {
    id: 'chiptune', name: 'Chiptune', zh: '8-bit', emoji: '👾',
    hue: 110, bpm: 132, beats: 4, mode: 'major', scale: 'major',
    prog: [{d:0,s:false},{d:4,s:false},{d:5,s:false},{d:3,s:false}],
    inst: { chord:'square', bass:'squarebass', lead:'square', pad:null },
    drum: 'chip', swing: 0.5, reverb: 0.16, arpRate: 4, lead: 'arp',
    pad: false, bass: true,
    blurb: '方波琶音、噪音鼓、復古遊戲機。快速明亮像素風。'
  },
  {
    id: 'bossa', name: 'Bossa Nova', zh: '巴薩諾瓦', emoji: '🌴',
    hue: 64, bpm: 118, beats: 4, mode: 'major', scale: 'major',
    prog: [{d:1,s:true},{d:4,s:true},{d:0,s:true},{d:0,s:true}],
    inst: { chord:'nylon', bass:'upright', lead:'nylon', pad:null },
    drum: 'bossa', swing: 0.52, reverb: 0.32, arpRate: 2, lead: 'melody',
    pad: false, bass: true,
    blurb: '尼龍吉他、柔和貝斯、clave 節奏。慵懶海灘咖啡。'
  },
  {
    id: 'corporate', name: 'Corporate', zh: '企業簡報', emoji: '📈',
    hue: 210, bpm: 112, beats: 4, mode: 'major', scale: 'major',
    prog: [{d:0,s:false},{d:4,s:false},{d:5,s:false},{d:3,s:false}],
    inst: { chord:'piano', bass:'bass', lead:'pluck', pad:'warmpad' },
    drum: 'corp', swing: 0.5, reverb: 0.3, arpRate: 2, lead: 'arp',
    pad: true, bass: true,
    blurb: '明亮鋼琴、撥奏、輕快拍手。正向上揚的簡報背景。'
  },
  {
    id: 'dnb', name: 'Drum & Bass', zh: '鼓打貝斯', emoji: '⚡',
    hue: 168, bpm: 172, beats: 4, mode: 'minor', scale: 'minor',
    prog: [{d:0,s:false},{d:5,s:false},{d:3,s:false},{d:4,s:false}],
    inst: { chord:'saw', bass:'sub808', lead:'pluck', pad:'darkpad' },
    drum: 'dnb', swing: 0.5, reverb: 0.34, arpRate: 2, lead: 'melody',
    pad: true, bass: true,
    blurb: '高速碎拍、滾動 sub bass、空間 pad。倫敦地下能量。'
  }
];

/* Purpose presets — adjust the generation to fit where the BGM will be used. */
window.BGM_PURPOSES = [
  { id:'general',  name:'通用 / 影片', emoji:'🎯', adj:{} },
  { id:'youtube',  name:'YouTube 配樂', emoji:'▶️', adj:{ density:+0.05, reverb:+0.04 } },
  { id:'stream',   name:'直播', emoji:'📡', adj:{ density:+0.16, bpm:+6, mood:+0.06 } },
  { id:'game',     name:'遊戲音樂', emoji:'🎮', adj:{} },
  { id:'podcast',  name:'Podcast / 旁白', emoji:'🎙️', adj:{ density:-0.3, reverb:+0.08, mood:-0.05, duckLead:true } },
  { id:'retail',   name:'店面 / 空間', emoji:'🛍️', adj:{ density:-0.12, reverb:+0.1, bpm:-6 } },
  { id:'app',      name:'App / 網站', emoji:'📱', adj:{ density:-0.2, reverb:+0.02, drumsOff:true } },
  { id:'workout',  name:'運動 / 健身', emoji:'💪', adj:{ density:+0.2, bpm:+10, mood:+0.12 } }
];

/* Game-genre sub-presets — only shown when purpose = 遊戲. Each genre meaningfully
   reshapes tempo / density / mood / mode so the BGM fits that kind of game. */
window.BGM_GAME_GENRES = [
  { id:'action',  name:'動作 / 戰鬥', emoji:'⚔️',  adj:{ bpm:+14, density:+0.22, mood:-0.05, modeBias:'minor' } },
  { id:'boss',    name:'Boss 戰',     emoji:'🐉',  adj:{ bpm:+20, density:+0.32, mood:-0.12, reverb:+0.06, modeBias:'minor' } },
  { id:'rpg',     name:'RPG / 冒險',  emoji:'🗺️',  adj:{ bpm:-4,  density:+0.06, mood:+0.06, reverb:+0.14 } },
  { id:'racing',  name:'競速 / 賽車', emoji:'🏁',  adj:{ bpm:+22, density:+0.26, mood:+0.08 } },
  { id:'puzzle',  name:'解謎 / 益智', emoji:'🧩',  adj:{ bpm:-2,  density:-0.16, mood:+0.12 } },
  { id:'casual',  name:'休閒 / 手遊', emoji:'🍬',  adj:{ bpm:+4,  density:-0.04, mood:+0.2 } },
  { id:'arcade',  name:'復古街機',    emoji:'👾',  adj:{ bpm:+12, density:+0.16, mood:+0.12, reverb:-0.06 } },
  { id:'horror',  name:'恐怖 / 驚悚', emoji:'👻',  adj:{ bpm:-14, density:-0.32, mood:-0.34, reverb:+0.26, drumsOff:true, modeBias:'minor' } },
  { id:'stealth', name:'潛行 / 緊張', emoji:'🥷',  adj:{ bpm:-6,  density:-0.22, mood:-0.16, reverb:+0.1, modeBias:'minor' } },
  { id:'menu',    name:'選單 / 大廳', emoji:'🎛️',  adj:{ bpm:-8,  density:-0.24, mood:+0.04, reverb:+0.12 } }
];

/* Key roots for the selector */
window.BGM_KEYS = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

/* ----------------------------------------------------------------------------
   Mood seeds (心情種子) — MULTI-SELECT emotional tags blended into generation.
   adj fields: bpm, density, mood(亮↔暗), reverb, swing(節奏搖擺),
   dur(發音長短: <1斷奏 / >1圓滑), mode(大小調傾向), ext(和弦色彩),
   tension(不和諧張力 0-1), fill(過門/強度 0-1). When several are picked the
   engine averages the deltas and votes on mode, so combos stay musical.
   -------------------------------------------------------------------------- */
window.BGM_MOODS = [
  { id:'brisk',     name:'輕快', emoji:'🍃', adj:{ bpm:+8,  density:+0.05, mood:+0.15, swing:+0.02, dur:0.7, mode:'major' } },
  { id:'joyful',    name:'歡樂', emoji:'😄', adj:{ bpm:+6,  density:+0.08, mood:+0.22, dur:0.85, mode:'major', ext:'add6' } },
  { id:'celebrate', name:'慶祝', emoji:'🎉', adj:{ bpm:+10, density:+0.16, mood:+0.2,  dur:0.8,  mode:'major', ext:'maj7', fill:0.6 } },
  { id:'leisure',   name:'悠閒', emoji:'🌿', adj:{ bpm:-8,  density:-0.12, mood:+0.05, reverb:+0.08, swing:+0.03, dur:1.3 } },
  { id:'romantic',  name:'浪漫', emoji:'💗', adj:{ bpm:-4,  density:-0.04, mood:+0.06, reverb:+0.12, dur:1.4, ext:'maj7' } },
  { id:'dreamy',    name:'夢幻', emoji:'✨', adj:{ bpm:-4,  density:-0.06, mood:+0.1,  reverb:+0.22, dur:1.5, ext:'maj7' } },
  { id:'tense',     name:'緊張', emoji:'😬', adj:{ bpm:+6,  density:+0.1,  mood:-0.18, swing:-0.02, dur:0.6, mode:'minor', tension:0.5 } },
  { id:'crisis',    name:'危機', emoji:'🚨', adj:{ bpm:+10, density:+0.2,  mood:-0.28, dur:0.55, mode:'minor', tension:0.7, fill:0.5 } },
  { id:'mystery',   name:'神秘', emoji:'🌙', adj:{ bpm:-6,  density:-0.08, mood:-0.1,  reverb:+0.15, dur:1.2, mode:'minor', tension:0.3 } },
  { id:'sad',       name:'哀傷', emoji:'😢', adj:{ bpm:-10, density:-0.1,  mood:-0.25, reverb:+0.1,  dur:1.4, mode:'minor', ext:'min7' } },
  { id:'tragic',    name:'悲情', emoji:'💔', adj:{ bpm:-14, density:-0.06, mood:-0.32, reverb:+0.16, dur:1.5, mode:'minor', ext:'min7' } },
  { id:'epic',      name:'史詩', emoji:'🛡️', adj:{ bpm:+0,  density:+0.2,  mood:-0.04, reverb:+0.14, dur:1.2, fill:0.5 } }
];

/* Per-role instrument swap options. Roles: lead / chord / bass / pad.
   Each engine has its own synth palette; ''=use the style's default instrument.
   Display names are tri-lingual (zh/en/ja). Deterministic: the swap only
   remaps an event's instrument id; golden never passes instSwap so defaults
   (byte-identical) are used. */
window.BGM_INST_NAMES = {
  // Live (VOICES)
  piano:{zh:'平台鋼琴',en:'Grand Piano',ja:'グランドピアノ'}, epiano:{zh:'電鋼琴',en:'Electric Piano',ja:'エレピ'},
  nylon:{zh:'尼龍吉他',en:'Nylon Guitar',ja:'ナイロンギター'}, pluck:{zh:'撥弦',en:'Pluck',ja:'プラック'},
  square:{zh:'方波',en:'Square',ja:'スクエア'}, saw:{zh:'鋸齒',en:'Saw',ja:'ソウ'}, stab:{zh:'和弦 Stab',en:'Stab',ja:'スタブ'},
  bell:{zh:'鐘琴',en:'Bell',ja:'ベル'}, warmpad:{zh:'暖 Pad',en:'Warm Pad',ja:'ウォームPad'},
  darkpad:{zh:'暗 Pad',en:'Dark Pad',ja:'ダークPad'}, strings:{zh:'弦樂',en:'Strings',ja:'ストリングス'},
  subpad:{zh:'低音 Pad',en:'Sub Pad',ja:'サブPad'}, bass:{zh:'柔和貝斯',en:'Soft Bass',ja:'ソフトベース'},
  upright:{zh:'直立貝斯',en:'Upright Bass',ja:'ウッドベース'}, cello:{zh:'大提琴',en:'Cello',ja:'チェロ'},
  synbass:{zh:'合成貝斯',en:'Synth Bass',ja:'シンセベース'}, squarebass:{zh:'方波貝斯',en:'Square Bass',ja:'スクエアベース'},
  sub808:{zh:'808 Sub',en:'808 Sub',ja:'808サブ'},
  // Studio extras
  ep:{zh:'Lo-fi 電鋼琴',en:'Lo-fi E.Piano',ja:'Lo-fiエレピ'}, pad:{zh:'暖 Pad',en:'Warm Pad',ja:'ウォームPad'},
  apad:{zh:'環境 Pad',en:'Ambient Pad',ja:'アンビエントPad'}, swpad:{zh:'Synthwave Pad',en:'Synthwave Pad',ja:'シンセウェーブPad'},
  swlead:{zh:'Synthwave Lead',en:'Synthwave Lead',ja:'シンセウェーブLead'}, sqlead:{zh:'芯片 Lead',en:'Chip Lead',ja:'チップLead'},
  dstab:{zh:'DnB Stab',en:'DnB Stab',ja:'DnBスタブ'}, tbell:{zh:'暗色鐘',en:'Dark Bell',ja:'ダークベル'},
  hbass:{zh:'House 貝斯',en:'House Bass',ja:'ハウスベース'}, swbass:{zh:'Synthwave 貝斯',en:'Synthwave Bass',ja:'シンセウェーブベース'},
  reese:{zh:'Reese 貝斯',en:'Reese Bass',ja:'リースベース'}, bbass:{zh:'Bossa 貝斯',en:'Bossa Bass',ja:'ボサベース'},
  sqbass:{zh:'方波貝斯',en:'Square Bass',ja:'スクエアベース'}, subbass:{zh:'低音弦',en:'Sub/Low Strings',ja:'低弦'},
  adrone:{zh:'環境 Drone',en:'Ambient Drone',ja:'アンビエントドローン'}, dsub:{zh:'DnB Sub',en:'DnB Sub',ja:'DnBサブ'}
};
window.BGM_ROLE_INSTS = {
  live: {
    lead: ['epiano','piano','nylon','pluck','square','saw','bell','stab'],
    chord:['epiano','piano','nylon','pluck','stab','saw','square','warmpad','strings','bell'],
    bass: ['bass','upright','cello','synbass','squarebass','sub808'],
    pad:  ['warmpad','darkpad','strings','subpad']
  },
  studio: {
    lead: ['ep','piano','bell','nylon','pluck','swlead','sqlead','tbell','dstab'],
    chord:['ep','piano','nylon','pluck','strings','pad','swpad','bell'],
    bass: ['bass','upright','hbass','swbass','sub808','reese','bbass','sqbass'],
    pad:  ['pad','apad','swpad','strings','subbass','adrone']
  }
};
