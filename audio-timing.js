export const beatAtMediaTime=(time,{offset=0,bpm=80,startBeat=0}={})=>(time-offset)*bpm/60-startBeat;
export const mediaTimeAtBeat=(beat,{offset=0,bpm=80,startBeat=0}={})=>Math.max(0,offset+(startBeat+beat)*60/bpm);
export function playbackStart({beat=0,offset=0,bpm=80,startBeat=0,includeIntro=true,fresh=true}={}){
 const time=fresh&&includeIntro&&startBeat===0?0:mediaTimeAtBeat(Math.max(0,beat),{offset,bpm,startBeat});
 return {time,beat:beatAtMediaTime(time,{offset,bpm,startBeat})};
}
