export const scoreEnd=score=>score.events.reduce((end,e)=>Math.max(end,e.beat+e.duration),0);

export function notesForPart(event,part='all'){
 if(part==='all')return [...event.notes];
 const notes=part==='left'?(event.leftNotes??event.notes.filter(n=>n<60)):(event.rightNotes??event.notes.filter(n=>n>=60));
 return notes.filter(n=>event.notes.includes(n));
}

export function leftHandChords(score){
 return score.events.flatMap(event=>{
  const notes=notesForPart(event,'left');
  return notes.length>=3?[{beat:event.beat,notes}]:[];
 });
}

export function ensembleScore(score,choices){
 const chords=new Map(leftHandChords(score).map(({beat,notes})=>[beat,notes]));
 if(!chords.size||!choices||typeof choices!=='object')return null;
 for(const [beat,notes] of chords){
  if(!Object.hasOwn(choices,beat)||choices[beat]!==null&&!notes.includes(choices[beat]))return null;
 }
 const events=score.events.map(event=>{
  const originalLeft=chords.get(event.beat);
  if(!originalLeft)return event;
  const note=choices[event.beat];
  const right=notesForPart(event,'right');
  const notes=event.notes.filter(n=>n===note||!originalLeft.includes(n)||right.includes(n));
  const replacement={...event,notes,leftNotes:note===null?[]:[note]};
  if(event.noteDurations){
   replacement.noteDurations=Object.fromEntries(notes.filter(n=>Object.hasOwn(event.noteDurations,n)).map(n=>[n,event.noteDurations[n]]));
  }
  return replacement;
 });
 if(!events.some(event=>event.notes.length))return null;
 return {...score,events};
}

export function prepareScore(score,{part='all',range='all',bpm=score.bpm}={}){
 const start=range==='all'?0:Number(range),end=range==='all'?scoreEnd(score):Math.min(scoreEnd(score),start+score.meter*4);
 const events=score.events.filter(e=>e.beat>=start&&(range==='all'||e.beat<end)).map(e=>({...e,beat:e.beat-start,notes:notesForPart(e,part),duration:Math.min(e.duration,end-e.beat),noteDurations:e.noteDurations?Object.fromEntries(Object.entries(e.noteDurations).map(([n,d])=>[n,Math.min(d,end-e.beat)])):undefined}));
 if(end>start&&!events.some(e=>e.beat===end-start&&!e.notes.length))events.push({beat:end-start,duration:0,notes:[],leftNotes:[],rightNotes:[],noteDurations:{}});
 return {...score,bpm,events,startBeat:start};
}

export function voiceEvents(events,part){
 let heldUntil=-1;
 return events.map(e=>{
  const notes=notesForPart(e,part),continuation=notes.length===0&&heldUntil>e.beat+1e-6;
  for(const n of notes)heldUntil=Math.max(heldUntil,e.beat+(e.noteDurations?.[n]??e.duration));
  return {...e,notes,continuation};
 });
}

export function preferredName(note,flats=false){
 return (flats?['ド','レ♭','レ','ミ♭','ミ','ファ','ソ♭','ソ','ラ♭','ラ','シ♭','シ']:['ド','ド♯','レ','レ♯','ミ','ファ','ファ♯','ソ','ソ♯','ラ','ラ♯','シ'])[((note%12)+12)%12];
}

export const usesFlatSpelling=(note,score)=>!!score?.preferFlats&&!score.sharpPitchClasses?.includes(note%12);
