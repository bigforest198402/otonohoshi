// Cues are strictly increasing in both dimensions. Invert exactly the same
// segments for drawing/scoring and for seeks after pauses or wrong notes.
function mapCue(value,{anchors,offset=0,bpm=80},axis){
 const slope=axis?bpm/60:60/bpm;
 const first=anchors?.[0]??[0,offset];
 if(!anchors?.length||value<=first[axis])return first[1-axis]+(value-first[axis])*slope;
 for(let i=1;i<anchors.length;i++){
  const a=anchors[i-1],b=anchors[i];
  if(value<=b[axis])return a[1-axis]+(value-a[axis])*(b[1-axis]-a[1-axis])/(b[axis]-a[axis]);
 }
 const last=anchors.at(-1);
 return last[1-axis]+(value-last[axis])*slope;
}
export const beatAtMediaTime=(time,opts={})=>mapCue(time,opts,1)-(opts.startBeat??0);
export const mediaTimeAtBeat=(beat,opts={})=>Math.max(0,mapCue((opts.startBeat??0)+beat,opts,0));
export function playbackStart({beat=0,startBeat=0,includeIntro=true,fresh=true,introStart=0,...opts}={}){
 const timing={...opts,startBeat};
 const time=fresh&&includeIntro&&startBeat===0?introStart:mediaTimeAtBeat(Math.max(0,beat),timing);
 return {time,beat:beatAtMediaTime(time,timing)};
}
