// Small deterministic PCM synthesizer for offline blind trials and WAV export.
(function (lab) {
  'use strict';
  const rate=32000, beat=rate*60/128, tau=2*Math.PI;
  function wav(notes) {
    const size=rate*15.5, lead=new Float32Array(size), bed=new Float32Array(size);
    let seed=42;
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
    const sin=Math.sin, exp=Math.exp;
    function play(bus,start,length,midi,amp,voice) {
      const offset=Math.round(start*beat), count=Math.round(length*beat);
      const freq=440*2**((midi-69)/12);
      for(let k=0;k<count && k+offset<size;k++) {
        const t=k/rate,p=t*tau*freq;
        const env=Math.min(1,k/195,(count-k)/1320);
        let sample;
        if(voice==='sub') sample=Math.tanh(1.4*sin(p)+.26*sin(2*p)+.15*sin(3*p))*exp(-1.1*t);
        if(voice==='keys') sample=(sin(p+.47*sin(2*p)*exp(-9*t))+.46*sin(1.003*p)+.13*sin(3*p))*exp(-2.1*t);
        if(voice==='lead') {
          const q=p+.105*sin(33*t)-.62*(1-exp(-52*t));
          sample=(sin(q+.5*sin(2*q)*exp(-7*t))+.37*sin(q*2.005)+.19*sin(3*q)+.13*sin(4*q)*exp(-8*t))*exp(-1.54*t);
        }
        bus[offset+k]+=amp*env*sample;
      }
    }
    for(let i=0;i<32;i++) {
      const chord=i>>3, root=[34,36,38,33][chord];
      if(i%2===0) lab.harmony[chord].forEach((m,j)=>play(bed,i+j*.013,2.2,m,.053,'keys'));
      play(bed,i+.16,.85,root,.21,'sub');
      play(bed,i+.52,.39,lab.harmony[chord][(i*3)%4]+12,.043,'keys');
      let prev=0;
      for(let k=0;k<beat;k++) {
        const t=k/rate,n=noise(),h=t-.234375;
        const kick=sin(tau*(49*t+3.2*(1-exp(-36*t))))*exp(-8*t);
        const clap=i%2?n*exp(-23*t):0;
        bed[i*beat+k]+=.36*kick+.135*clap+(h>0?.065*(n-prev)*exp(-38*h):0);
        prev=n;
      }
    }
    notes.forEach((m,j)=>{
      const start=lab.grid[j], end=Math.min(lab.grid[j+1]??64,Math.floor(start/16)*16+14);
      play(lead,start/2,(end-start)*.488,m,.236,'lead');
      play(lead,start/2,.59,m+12,.049,'keys');
    });
    const data=new ArrayBuffer(44+size*2), view=new DataView(data);
    const tag=(at,s)=>[...s].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));
    tag(0,'RIFF'); tag(8,'WAVEfmt '); tag(36,'data');
    for(const [at,v] of [[4,size*2+36],[16,16],[24,rate],[28,rate*2],[40,size*2]]) view.setUint32(at,v,true);
    for(const [at,v] of [[20,1],[22,1],[32,2],[34,16]]) view.setUint16(at,v,true);
    for(let i=0;i<size;i++) {
      const echo=.21*(lead[i-beat*.75]||0)+.095*(lead[i-beat*1.5]||0);
      const mix=bed[i]+lead[i]+echo;
      view.setInt16(44+2*i,Math.round(29000*Math.tanh(mix)*Math.min(1,(size-i)/16000)),true);
    }
    return new Uint8Array(data);
  }
  lab.wav=wav;
})(typeof module!=='undefined'?require('./melody-lab.js'):window.BGMLab);
