(() => {
  'use strict';
  const m=window.BGMLab, $=id=>document.getElementById(id);
  const strings={
    title:['旋律實驗室','Melody Lab','旋律ラボ'],
    intro:['⚡ 先聽三段，再依喜好從第一名點到第三名。只有旋律音高不同。','⚡ Listen to all three, then rank from best to last. Only pitches change.','⚡ 3曲を聴き、好きな順に選択。違いは旋律の音高だけです。'],
    play:['試聽','Listen','試聴'],pick:['選入','Rank','選択'],ranking:['喜好順序','Your ranking','好みの順'],
    clear:['清除排序','Clear','選び直す'],save:['↻ 記錄並生成下一輪','↻ Save & generate','↻ 保存して次へ'],
    why:['ⓘ 偏好模型','ⓘ Preference model','ⓘ 好みのモデル'],
    explain:['數值是歷次排序學到的權重。正值偏好較高特徵值。每輪保留冠軍，再從 2,048 個變體選出近似和探索版本。','Positive weights favor larger values. Keep the winner and choose a near and a distant variant from 2,048 proposals.','正の重みは大きい値を優先。前回の1位を残し、2,048案から近い案と離れた案を選びます。'],
    history:['ⓘ 試聽紀錄','ⓘ Sessions','ⓘ 履歴'],
    local:['⚡ 只存此瀏覽器。匯入會替換目前紀錄，請先匯出備份。','⚡ Local only. Export before replacing this session via import.','⚡ この端末のみ。読み込み前に書き出してください。'],
    undo:['復原','Undo','戻す'],redo:['重做','Redo','やり直す'],
    download:['匯出 JSON','Export JSON','書き出す'],load:['匯入 JSON','Import JSON','読み込む'],
    error:['紀錄不相容或損壞','Invalid session','無効な記録'],
    warn:['無法自動儲存，請匯出 JSON','Storage unavailable. Export JSON.','保存できません。書き出してください。'],
    fields:['同音重複 跳進回落 級進 音程熵 動機相似 強拍和弦音 音域 高音比例','Repetition Recovery Steps Entropy Motif Chord-tones Range High-register','同音反復 跳躍回復 順次進行 エントロピー 動機 和声音 音域 高音率']
  };
  const key='bgm_lab_v1', lang=$('lang'), player=$('player');
  const langs=['zh','en','ja'];
  const param=new URLSearchParams(location.search).get('lang');
  lang.value=langs.includes(param)?param:'zh';
  const tr=k=>strings[k][langs.indexOf(lang.value)];
  const text=(id,value)=>$(id).textContent=value;
  let state=m.fresh(), options, order=[], heard=new Set(), future=[], playing=-1, revision=0;
  const urls=new Map();
  let storage=true;
  try {
    const raw=localStorage.getItem(key);
    if(raw) state=m.restore(JSON.parse(raw));
  } catch {storage=false;}
  function persist(){
    try {localStorage.setItem(key,JSON.stringify(state));storage=true;} catch {storage=false;}
  }
  function download(href,filename) {
    const a=document.createElement('a');a.href=href;a.download=filename;a.click();
  }
  function source(i) {
    if(!urls.has(i)) urls.set(i,URL.createObjectURL(new Blob([m.wav(options[i])],{type:'audio/wav'})));
    return urls.get(i);
  }
  function start(i) {
    if(playing!==i) {
      player.src=source(i);playing=i;
    }
    player.currentTime=0;
    const token=revision;
    player.play().then(()=>{
      if(token===revision && playing===i){heard.add(i);update();}
    }).catch(()=>{});
  }
  function update(){
    text('order',order.map(i=>'ABC'[i]).join(' › ')||'–');
    $('save').disabled=order.length!==3 || state.log.length>=300;
    $('clear').disabled=!order.length;
    $('undo').disabled=!state.log.length;
    $('redo').disabled=!future.length;
    [...$('choices').children].forEach((row,i)=>{
      row.classList.toggle('active',playing===i);
      const [play,pick]=row.querySelectorAll('button');
      play.textContent=(heard.has(i)?'✓ ':'▶ ')+tr('play');
      pick.textContent=order.includes(i)?'#'+(1+order.indexOf(i)):tr('pick');
      pick.disabled=heard.size!==3 || order.includes(i);
    });
  }
  function draw(){
    document.documentElement.lang=lang.value==='zh'?'zh-Hant':lang.value;
    for(const id of Object.keys(strings)) if($(id)) text(id,tr(id));
    text('round','ROUND '+String(state.log.length+1).padStart(2,'0')+' / '+state.seed);
    text('status',!storage?tr('warn'):state.log.length>=300?'300 / 300':'');
    $('choices').replaceChildren();
    options.forEach((notes,i)=>{
      const row=document.createElement('div');row.className='row';
      const title=document.createElement('strong');title.textContent='ABC'[i]; row.append(title);
      for(const [label,action] of [[tr('play'),()=>start(i)],[tr('pick'),()=>{order.push(i);update();}],
        ['WAV',()=>download(source(i),'Lab-'+state.seed+'-'+(state.log.length+1)+'-'+'ABC'[i]+'.wav')]]) {
        const button=document.createElement('button');button.textContent=label;button.onclick=action;
        button.title='⚡ '+label+' · '+'ABC'[i];row.append(button);
      }
      $('choices').append(row);
    });
    $('chart').replaceChildren();
    const weights=m.train(state.log);
    tr('fields').split(' ').forEach((field,i)=>{
      for(const value of [field,weights[i].toFixed(3)]){
        const el=document.createElement('span');el.textContent=value;$('chart').append(el);
      }
    });
    $('logs').replaceChildren();
    state.log.forEach(({rank,options},i)=>{
      const row=document.createElement('details'),head=document.createElement('summary');
      head.textContent='#'+(i+1)+'   '+rank.map(j=>'ABC'[j]).join(' › ');
      row.append(head);
      options.forEach((notes,j)=>{
        const b=document.createElement('button');b.textContent='ABC'[j]+' · WAV';
        b.onclick=()=>{
          const link=URL.createObjectURL(new Blob([m.wav(notes)],{type:'audio/wav'}));
          download(link,'Round-'+(i+1)+'-'+'ABC'[j]+'.wav');setTimeout(()=>URL.revokeObjectURL(link),30000);
        };row.append(b);
      });
      $('logs').prepend(row);
    });
    update();
  }
  function reset(){
    revision++;player.pause();player.removeAttribute('src');player.load();
    urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();
    playing=-1;heard.clear();order=[];options=m.round(state);draw();
  }
  $('clear').onclick=()=>{order=[];update();};
  $('save').onclick=()=>{state=m.record(state,order);future=[];persist();reset();};
  $('undo').onclick=()=>{future.push(state.log.pop());persist();reset();};
  $('redo').onclick=()=>{state.log.push(future.pop());persist();reset();};
  $('download').onclick=()=>{
    const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
    download(u,'Melody-Lab-'+state.log.length+'.json');setTimeout(()=>URL.revokeObjectURL(u),30000);
  };
  $('load').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    try {
      if(file.size>2000000)throw Error();
      state=m.restore(JSON.parse(await file.text()));future=[];persist();reset();
    } catch {text('status',tr('error'));}
  };
  lang.onchange=draw;
  reset();
})();
