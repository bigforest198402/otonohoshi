export class PracticeEngine {
 constructor(events,{mode='wait',bpm=80,speed=1,rhythmOnly=false,onHit=()=>{},onFinish=()=>{}}={}){this.events=events;this.mode=mode;this.rhythmOnly=rhythmOnly;this.rate=bpm*speed/60;this.onHit=onHit;this.onFinish=onFinish;this.end=events.reduce((m,e)=>Math.max(m,e.beat+e.duration),0);this.reset();}
 reset(){this.beat=-4;this.running=false;this.finished=false;this.hits=new Map();this.missed=new Set();this.wrong=0;this.timing=[];this.timingBeats=[];this.waiting=false;}
 start(){if(!this.finished)this.running=true;}
 pause(){this.running=false;}
 get expected(){return this.events.findIndex((e,i)=>e.notes.length&&!this.complete(i)&&!this.missed.has(i));}
 complete(i){return this.events[i].notes.every(n=>this.hits.get(i)?.has(n));}
 update(dt){this.advanceTo(this.beat+Math.max(0,Math.min(dt,.1))*this.rate);}
 advanceTo(target){if(!this.running||this.finished||!Number.isFinite(target))return;const next=Math.max(this.beat,target);this.waiting=false;
  if(this.mode==='wait'){const i=this.expected;if(i>=0&&next>=this.events[i].beat){this.beat=this.events[i].beat;this.waiting=true;}else this.beat=next;}
  else{this.beat=next;this.events.forEach((e,i)=>{if(e.notes.length&&e.beat<this.beat-.65&&!this.complete(i))this.missed.add(i);});}
  if(this.beat>=this.end+.6){this.finished=true;this.running=false;this.onFinish(this.result());}
 }
 input(note){if(!this.running||this.beat<-.5)return false;let i;
  if(this.mode==='wait'){i=this.expected;if(i<0||Math.abs(this.beat-this.events[i].beat)>.55)return false;}
  else{i=-1;let distance=Infinity;this.events.forEach((e,j)=>{const delta=Math.abs(e.beat-this.beat),expected=this.rhythmOnly?e.notes[0]:note;if(e.notes.includes(expected)&&!this.hits.get(j)?.has(expected)&&!this.missed.has(j)&&delta<=.65&&delta<distance){i=j;distance=delta;}});}
  if(i<0||!this.events[i]?.notes.length||!this.rhythmOnly&&!this.events[i].notes.includes(note)){this.wrong++;return false;}
  const expected=this.rhythmOnly?this.events[i].notes[0]:note;
  if(!this.hits.has(i))this.hits.set(i,new Set());if(this.hits.get(i).has(expected))return false;
  this.hits.get(i).add(expected);const offset=this.beat-this.events[i].beat;this.timing.push(Math.abs(offset)/this.rate);this.timingBeats.push(offset);this.onHit(note,i);this.waiting=false;return true;
 }
 result(){const total=this.events.reduce((a,e)=>a+e.notes.length,0),hits=[...this.hits.values()].reduce((a,s)=>a+s.size,0);
  const pitch=total?100*hits/(total+this.wrong):0;
  const timing=total?100*this.timingBeats.reduce((sum,offset)=>sum+Math.max(0,1-Math.max(0,Math.abs(offset)-.1)/.55),0)/total:0;
  return {hits,total,wrong:this.wrong,missed:total-hits,accuracy:total?Math.round(hits/total*100):0,timing:this.timing.length?this.timing.reduce((a,n)=>a+n,0)/this.timing.length:0,
   score:Math.round(.7*pitch+.3*timing),pitchScore:Math.round(pitch),timingScore:Math.round(timing),onTime:this.timingBeats.filter(n=>Math.abs(n)<=.1+1e-8).length,early:this.timingBeats.filter(n=>n<-.1-1e-8).length,late:this.timingBeats.filter(n=>n>.1+1e-8).length};}
}
