import {notesForPart,scoreEnd,preferredName,usesFlatSpelling} from './score-tools.js';
const EPS=1e-6,esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The playhead follows time, not the first unanswered note. Pickups and cropped
// practice sections keep the original measure boundaries.
export function measureSpans(score){
 const offset=score.startBeat||0,end=scoreEnd(score),pickup=score.pickupBeats||0,result=[];
 let beat=0;
 while(beat<end-EPS){
  const absolute=offset+beat,isPickup=absolute<pickup-EPS;
  const number=isPickup?0:Math.floor((absolute-pickup+EPS)/score.meter)+1;
  const next=isPickup?pickup:pickup+number*score.meter;
  const finish=Math.min(end,next-offset);
  result.push({start:beat,end:finish,number,pickup:isPickup});beat=finish;
 }
 return result;
}

const durations=[
 {ticks:48,value:4},{ticks:36,value:2,dot:true},{ticks:24,value:2},
 {ticks:18,value:1,dot:true},{ticks:12,value:1},{ticks:9,value:.5,dot:true},
 {ticks:6,value:.5},{ticks:3,value:.25},
 {ticks:32,value:4,triplet:true},{ticks:16,value:2,triplet:true},
 {ticks:8,value:1,triplet:true},{ticks:4,value:.5,triplet:true},
 {ticks:2,value:.25,triplet:true}
];
export function notatedDurations(beats){
 const ticks=Math.round(beats*12),best=Array(ticks+1).fill(null);best[0]=[];
 for(let t=1;t<=ticks;t++)for(const d of durations){if(t<d.ticks||!best[t-d.ticks])continue;const candidate=[d,...best[t-d.ticks]];if(!best[t]||candidate.length<best[t].length)best[t]=candidate;}
 if(!best[ticks])return [{beats,value:1}];
 return best[ticks].map(d=>({...d,beats:d.ticks/12}));
}

export function prepareNotation(score){
 const measures=measureSpans(score),end=scoreEnd(score),voices=[];
 for(const hand of ['right','left']){
  const attacks=[];
  score.events.forEach((event,index)=>{
   const groups=new Map();
   for(const note of notesForPart(event,hand)){const duration=event.noteDurations?.[note]??event.duration;const group=groups.get(duration)||[];group.push(note);groups.set(duration,group);}
   for(const [duration,notes] of groups)attacks.push({start:event.beat,end:Math.min(end,event.beat+duration),notes,eventIndex:index});
  });
  if(!attacks.length)continue;
  const items=[];
  function split(attack){
   const pieces=[];
   for(const measure of measures){const from=Math.max(attack.start,measure.start),to=Math.min(attack.end,measure.end);if(to-from<=EPS)continue;
    if(!attack.notes.length&&Math.abs(from-measure.start)<EPS&&Math.abs(to-measure.end)<EPS){pieces.push({...attack,start:from,end:to,wholeRest:true,value:4});continue;}
    let at=from;
    for(const duration of notatedDurations(to-from)){pieces.push({...attack,...duration,start:at,end:at+duration.beats});at+=duration.beats;}
   }
   pieces.forEach((piece,i)=>items.push({...piece,tieFrom:attack.notes.length>0&&i>0,tieTo:attack.notes.length>0&&i<pieces.length-1}));
  }
  for(const attack of attacks)split(attack);
  let covered=0;
  for(const attack of [...attacks].sort((a,b)=>a.start-b.start)){
   if(attack.start>covered+EPS)split({start:covered,end:attack.start,notes:[],eventIndex:-1});covered=Math.max(covered,attack.end);
  }
  if(covered<end-EPS)split({start:covered,end,notes:[],eventIndex:-1});
  const notes=attacks.flatMap(a=>a.notes),clef=hand==='right'?'treble':score.leftClef||(notes.reduce((a,n)=>a+n,0)/notes.length>=60?'treble':'bass');
  voices.push({hand,clef,items:items.sort((a,b)=>a.start-b.start||a.eventIndex-b.eventIndex)});
 }
 return {score,measures,voices,end};
}

export function notationPage(model,beat,width=1000,previewPage=null){
 let barsPerSystem=width<520?1:width<850?2:4;
 const density=Math.max(1,...model.measures.map(m=>new Set(model.score.events.filter(e=>e.notes.length&&e.beat>=m.start-EPS&&e.beat<m.end-EPS).map(e=>e.beat)).size));
 while(barsPerSystem>1&&(width-112)/barsPerSystem<density*23+32)barsPerSystem=barsPerSystem===4?2:1;
 const found=model.measures.findIndex(m=>beat<m.end-EPS),measureIndex=found<0?Math.max(0,model.measures.length-1):found;
 const pageCount=Math.max(1,Math.ceil(model.measures.length/(barsPerSystem*2)));
 const page=Math.min(pageCount-1,Math.max(0,previewPage??Math.floor(measureIndex/(barsPerSystem*2))));
 const first=page*barsPerSystem*2,systems=[];
 for(let i=first;i<Math.min(model.measures.length,first+barsPerSystem*2);i+=barsPerSystem){const measures=model.measures.slice(i,i+barsPerSystem);systems.push({measures,start:measures[0].start,end:measures.at(-1).end});}
 return {page,pageCount,systems,width:Math.max(320,width),barsPerSystem};
}

function pitchStep(note,score){return [0,0,1,1,2,3,3,4,4,5,5,6][note%12]+Math.floor(note/12)*7+(usesFlatSpelling(note,score)&&[1,3,6,8,10].includes(note%12)?1:0);}
function restSvg(x,y,item){
 if(item.wholeRest||item.value>=4)return `<rect x="${x-7}" y="${y-10}" width="14" height="5" fill="currentColor"/>`;
 if(item.value===2)return `<rect x="${x-7}" y="${y-5}" width="14" height="5" fill="currentColor"/>${item.dot?`<circle cx="${x+12}" cy="${y-2}" r="2"/>`:''}`;
 return `<text x="${x}" y="${y+11}" text-anchor="middle" class="music-symbol" font-size="30">${item.value>=1?'𝄽':item.value>=.5?'𝄾':'𝄿'}</text>${item.dot?`<circle cx="${x+13}" cy="${y-2}" r="2" fill="currentColor"/>`:''}`;
}

export function renderNotation(model,page,{labels=false}={}){
 return page.systems.map((system,systemIndex)=>{
  const width=page.width,left=88,right=24,usable=width-left-right,span=system.end-system.start;
  // Each measure gets a little breathing room before its first note.
  const barWidths=system.measures.map(m=>m.end-m.start+1.1),weight=barWidths.reduce((a,b)=>a+b,0);
  let cursor=left;const geometry=system.measures.map((m,i)=>{const size=usable*barWidths[i]/weight,result={...m,left:cursor,right:cursor+size,noteLeft:cursor+18,noteRight:cursor+size-14};cursor+=size;return result;});
  const at=beat=>{const m=geometry.find(m=>beat<m.end-EPS)||geometry.at(-1);return m.noteLeft+(m.noteRight-m.noteLeft)*Math.max(0,Math.min(1,(beat-m.start)/(m.end-m.start)));};
  let top=50;const staves=model.voices.map(voice=>{
   const items=voice.items.filter(item=>item.start>=system.start-EPS&&item.start<system.end-EPS);
   const base=voice.clef==='bass'?25:37,ys=model.score.rhythmOnly?[]:items.flatMap(item=>item.notes.map(n=>-(pitchStep(n,model.score)-base)*5));
   const extraTop=Math.max(0,-Math.min(0,...ys)-40+14),staffTop=top+extraTop,bottom=staffTop+40;
   const low=Math.max(40,...ys),height=extraTop+Math.max(105,low+40+(labels?22:0));
   const result={...voice,items,top:staffTop,bottom,base};top+=height;return result;
  });
  const height=top+12;
  let svg=`<svg class="notation-system" viewBox="0 0 ${width} ${height}" role="img" aria-label="楽譜 ${page.page*2+systemIndex+1}段目。金色の線が今弾く位置です。" data-system-start="${system.start}" data-system-end="${system.end}"><g class="score-playhead" data-playhead style="display:none"><rect x="-9" y="28" width="18" height="${height-40}" rx="7"/><line x1="0" y1="24" x2="0" y2="${height-12}"/><path d="M-6 20L6 20L0 27Z"/></g>`;
  for(const m of geometry)svg+=`<text x="${m.left+5}" y="22" class="measure-number">${m.pickup?'はじめ':m.number}</text><rect class="beat-map" x="${m.noteLeft}" y="0" width="${m.noteRight-m.noteLeft}" height="0" data-from="${m.start}" data-to="${m.end}"/>`;
  for(const voice of staves){
   for(let i=0;i<5;i++)if(!model.score.rhythmOnly||i===2)svg+=`<line class="staff-line" x1="16" y1="${voice.top+i*10}" x2="${width-right}" y2="${voice.top+i*10}"/>`;
   svg+=`${model.score.rhythmOnly?'<text x="22" y="'+(voice.top+26)+'">リズム</text>':`<text class="music-symbol clef" x="20" y="${voice.clef==='bass'?voice.top+27:voice.top+43}" font-size="${voice.clef==='bass'?43:57}">${voice.clef==='bass'?'𝄢':'𝄞'}</text>`}<text class="time-signature" x="66" y="${voice.top+17}">${model.score.meter}</text><text class="time-signature" x="66" y="${voice.top+37}">4</text>`;
   for(const m of geometry)svg+=`<line class="bar-line" x1="${m.right}" y1="${voice.top}" x2="${m.right}" y2="${voice.bottom}"/>`;
   for(const item of voice.items){
    const x=item.wholeRest?(at(item.start)+at(item.end-EPS))/2:at(item.start),middle=voice.top+20;
    if(!item.notes.length){svg+=`<g class="notation-rest">${restSvg(x,middle,item)}${item.triplet?`<text class="triplet" x="${x}" y="${middle-25}">3</text>`:''}</g>`;continue;}
    const noteYs=item.notes.map(n=>model.score.rhythmOnly?middle:voice.bottom-(pitchStep(n,model.score)-voice.base)*5),stemDown=noteYs.reduce((a,n)=>a+n,0)/noteYs.length<middle;
    item.notes.forEach((note,noteIndex)=>{
     const y=noteYs[noteIndex],shift=noteIndex>0&&Math.abs(noteYs[noteIndex-1]-y)===5?(stemDown?-10:10):0,nx=x+shift;
     svg+=`<g class="notation-note" data-event="${item.eventIndex}" data-pitch="${note}" data-note-start="${item.start}" data-note-end="${item.end}"><ellipse class="note-glow" cx="${nx}" cy="${y}" rx="13" ry="12"/>`;
     if(y>voice.bottom)for(let ly=voice.bottom+10;ly<=y+1;ly+=10)svg+=`<line class="note-stroke" x1="${nx-11}" y1="${ly}" x2="${nx+11}" y2="${ly}"/>`;
     if(y<voice.top)for(let ly=voice.top-10;ly>=y-1;ly-=10)svg+=`<line class="note-stroke" x1="${nx-11}" y1="${ly}" x2="${nx+11}" y2="${ly}"/>`;
     if(!model.score.rhythmOnly&&[1,3,6,8,10].includes(note%12))svg+=`<text class="music-symbol accidental" x="${nx-21}" y="${y+5}">${usesFlatSpelling(note,model.score)?'♭':'♯'}</text>`;
     svg+=model.score.rhythmOnly?`<path class="note-stroke" d="M${nx-6} ${y-5}l12 10m0-10l-12 10"/>`:`<ellipse class="note-head ${item.value>=2?'open':''}" cx="${nx}" cy="${y}" rx="6.5" ry="4.6" transform="rotate(-18 ${nx} ${y})"/>`;
     if(item.value<4){const stemX=nx+(stemDown?-6:6),tip=y+(stemDown?29:-29);svg+=`<line class="note-stroke" x1="${stemX}" y1="${y}" x2="${stemX}" y2="${tip}"/>`;
      if(item.value<1)for(let flag=0;flag<(item.value<.5?2:1);flag++)svg+=`<path class="note-stroke" d="M${stemX} ${tip+(stemDown?-flag*6:flag*6)}q13 ${stemDown?-8:8} 4 ${stemDown?-18:18}" fill="none"/>`;
     }
     if(item.dot)svg+=`<circle cx="${nx+12}" cy="${y+(Math.abs((y-voice.top)%10)<1?-4:0)}" r="2" fill="currentColor"/>`;
     if(item.tieTo){const next=voice.items.find(other=>other.eventIndex===item.eventIndex&&other.start>=item.end-EPS&&other.notes.includes(note));const target=next?at(next.start)-7:width-right;svg+=`<path class="note-tie" d="M${nx+7} ${y+10}Q${(nx+7+target)/2} ${y+23} ${target} ${y+10}"/>`;}
     if(item.tieFrom&&Math.abs(item.start-system.start)<EPS)svg+=`<path class="note-tie" d="M${left-2} ${y+10}Q${(left+nx)/2} ${y+22} ${nx-7} ${y+10}"/>`;
     svg+='</g>';
    });
    if(item.triplet)svg+=`<text class="triplet" x="${x}" y="${Math.min(...noteYs)-36}">3</text>`;
    if(labels&&!model.score.rhythmOnly)svg+=`<text class="score-note-name" x="${x}" y="${voice.bottom+42}">${esc(item.notes.map(n=>preferredName(n,usesFlatSpelling(n,model.score))).join('・'))}</text>`;
   }
  }
  if(staves.length===2)svg+=`<line class="bar-line" x1="16" x2="16" y1="${staves[0].top}" y2="${staves[1].bottom}"/>`;
  return svg+'</svg>';
 }).join('');
}
