const assert = require('node:assert/strict');
const test = require('node:test');
const lab = require('../studio/melody-lab.js');
require('../studio/lab-audio.js');
test('same input replays exactly, rejects invalid rankings or edited trials',()=>{
  let s=lab.fresh();
  assert.throws(()=>lab.record(s,[2,2,1]));
  for(let i=0;i<5;i++) s=lab.record(s,[2,0,1]);
  const restored=lab.restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(s,restored);
  assert.deepEqual(lab.round(s),lab.round(restored));
  restored.log[1].options[1][0]++;
  assert.throws(()=>lab.restore(restored));
});
test('opposite rankings reverse the initial update',()=>{
  const a=lab.train(lab.record(lab.fresh(),[0,1,2]).log);
  const b=lab.train(lab.record(lab.fresh(),[2,1,0]).log);
  assert(a.some(v=>v!==0));
  a.forEach((v,k)=>assert(Math.abs(v+b[k])<1e-10));
});
test('all rankings preserve winner and create two distinct variants',()=>{
  for(const seed of [0,4242,-42,123456]) {
    for(const rank of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,1,0],[2,0,1]]) {
      const s=lab.record(lab.fresh(seed),rank);
      const base=s.log[0].options[rank[0]];
      const distances=lab.round(s).map(n=>{
        assert.equal(n.length,lab.grid.length);
        assert(lab.features(n).every(Number.isFinite));
        return n.filter((v,i)=>v!==base[i]).length;
      }).sort((x,y)=>x-y);
      assert.equal(distances[0],0);
      assert(distances[1]>=2 && distances[1]<=5 && distances[2]>=8);
    }
  }
});
test('deterministic, audible, un-clipped PCM',()=>{
  const notes=lab.round(lab.fresh())[1],data=lab.wav(notes);
  assert.deepEqual(data,lab.wav(notes));
  assert.equal(data.length,44+32000*15.5*2);
  const pcm=new Int16Array(data.buffer,44);
  assert(pcm.some(v=>Math.abs(v)>10000));
  assert(pcm.every(v=>Math.abs(v)<32767));
});
