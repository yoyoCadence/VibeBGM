// Eight bars in D minor. Only pitch changes within a trial.
// Rebuild the model from the log so an undo or import cannot leave stale weights.
(function (root) {
  'use strict';
  const initial = [
    [62,65,69,67,65, 60,64,67,65,64, 62,64,65,65,64,62,60, 57,60,62,62,65,64,60,62],
    [62,62,69,67,65, 60,60,67,65,64, 62,64,65,67,69,67,65, 60,62,65,64,65,64,60,62],
    [62,65,67,69,65, 60,62,67,69,67, 65,67,69,72,69,67,65, 69,67,65,62,65,67,65,62]
  ];
  const grid = [0,1,3,6,8, 16,17,19,22,24, 32,33,35,38,39,40,43, 48,49,50,51,53,56,57,59];
  const keys = [57,58,60,62,64,65,67,69,70,72,74];
  const harmony = [[53,57,60,62],[55,60,62,64],[53,57,60,64],[53,57,60,65]];
  const names = ['repeat','recover','step','entropy','motif','chord','range','high'];
  function features(notes) {
    const d = notes.slice(1).map((v,i)=>v-notes[i]);
    const count = predicate => d.filter(predicate).length / d.length;
    const buckets = new Map();
    for (const v of d) buckets.set(v,(buckets.get(v)||0)+1);
    let h=0;
    for (const n of buckets.values()) h -= n/d.length*Math.log2(n/d.length);
    const strong = grid.flatMap((t,i)=>t%8 ? [] : [harmony[t>>4].some(m=>m%12===notes[i]%12)]);
    return [
      count(x=>x===0), count((x,i)=>Math.abs(x)>=5 && x*d[i+1]<0 && Math.abs(d[i+1])<=3),
      count(x=>Math.abs(x)<=2 && x!==0), h/Math.log2(d.length),
      d.slice(0,4).filter((x,i)=>Math.sign(x)===Math.sign(d[5+i])).length/4,
      strong.filter(Boolean).length/strong.length, (Math.max(...notes)-Math.min(...notes))/17,
      notes.filter(x=>x>=69).length/notes.length
    ];
  }
  function rng(seed) {
    return () => {
      let t=seed=(seed+0x6D2B79F5)|0;
      t=Math.imul(t^(t>>>15),t|1);
      t^=t+Math.imul(t^(t>>>7),t|61);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }
  const dot=(w,f)=>f.reduce((s,x,i)=>s+x*w[i],0);
  function train(log) {
    let w=names.map(()=>0);
    for (const {options,rank} of log) {
      const f=rank.map(i=>features(options[i]));
      const delta=w.map(()=>0);
      for (const [a,b] of [[0,1],[0,2],[1,2]]) {
        const diff=f[a].map((x,k)=>x-f[b][k]);
        const error=1/(1+Math.exp(dot(w,diff)));
        diff.forEach((x,k)=>delta[k]+=x*error);
      }
      w=w.map((x,k)=>.94*x+delta[k]);
    }
    return w;
  }
  function quality(notes,f) {
    const rough=notes.slice(1).filter((v,i)=>Math.abs(v-notes[i])>7).length;
    return .7*f[5]+.36*f[4]+.8*f[1]-.9*Math.abs(f[3]-.59)-.22*rough-.45*Math.abs(f[2]-.5);
  }
  const distance=(a,b)=>a.filter((x,i)=>x!==b[i]).length;
  function round(state) {
    const {seed,log}=state, w=train(log);
    if (!log.length) return initial.map(n=>n.slice());
    const last=log[log.length-1], anchor=last.options[last.rank[0]];
    const random=rng(seed+log.length*7919);
    const pick=a=>a[Math.floor(random()*a.length)];
    let close,far;
    for(let k=0;k<2048;k++) {
      const n=anchor.slice(), explore=k%2===1;
      const edits=explore?17:5;
      for(let j=0;j<edits;j++) {
        const i=Math.floor(random()*24);
        const base=explore ? (i ? n[i-1] : 62) : anchor[i];
        const pool=keys.filter(v=>Math.abs(v-base)<=(explore?7:4));
        n[i]=pick(pool);
      }
      const diff=distance(n,anchor);
      if(diff<2 || (explore && diff<8)) continue;
      const f=features(n);
      const score=quality(n,f)+dot(w,f)*(explore?.4:1.4);
      if(explore) {
        if(!far || score>far.score) far={score,n};
      } else if(!close || score>close.score) close={score,n};
    }
    const result=[anchor.slice(),close.n,far.n];
    for(let i=2;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  }
  function record(state,rank) {
    if(!Array.isArray(rank)||rank.length!==3||![0,1,2].every(x=>rank.includes(x))) throw Error('rank');
    return {...state,log:[...state.log,{options:round(state),rank:rank.slice()}]};
  }
  const fresh=(seed=4242)=>({version:1,seed,log:[]});
  function restore(input) {
    if(input?.version!==1 || !Number.isSafeInteger(input.seed) || !Array.isArray(input.log) || input.log.length>300) throw Error('format');
    let state=fresh(input.seed);
    for(const item of input.log) {
      state=record(state,item.rank);
      if(JSON.stringify(state.log.at(-1).options)!==JSON.stringify(item.options)) throw Error('replay');
    }
    return state;
  }
  const lab={fresh,round,features,names,train,record,restore,grid,harmony};
  if(typeof module!=='undefined') module.exports=lab;
  else root.BGMLab=lab;
})(globalThis);
