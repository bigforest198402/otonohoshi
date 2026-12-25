const songId = '(?:b[12]-[0-9]{1,3}|p3-[12]-[0-9]{1,3}|warmup|left|chords|twinkle)';
const timingId = new RegExp('^'+songId+'(?:@(?:file|practice|player-[1-9][0-9]{0,2}|duration-[0-9]{1,4}))?$');

export function usableTiming(entry){
 return entry && Number.isFinite(entry.bpm) && entry.bpm>=30 && entry.bpm<=240 &&
  Number.isFinite(entry.offset) && entry.offset>=0 && entry.offset<=7200;
}

export function extractWindowsTimings(backup) {
 if (backup?.version!==1 || !backup.settings || typeof backup.settings!=='object') {
  throw Error('Windows版で保存した「おとのほしの記録.json」を選んでください。');
 }
 const entries={};
 const {timings,previousTimings}=backup.settings;
 const add=(values,previous)=>{
  for(const [key,value] of Object.entries(values??{})){
   if (!timingId.test(key)||Object.hasOwn(entries,key)||!usableTiming(value)||value.method==='measured') continue;
   entries[key]={bpm:value.bpm,offset:value.offset,includeIntro:value.includeIntro!==false,
    method:value.method==='audio-match'?'audio-match':'manual', ...(previous?{previous:true}:{})};
  }
 };
 add(timings,false);
 add(previousTimings,true);
 return entries;
}

export function availableFileTimings(settings,id){
 const prefix=id+'@';
 return Object.entries(settings.windowsTimings??{})
  .filter(([key,entry])=>timingId.test(key) && usableTiming(entry) &&
   (key===id||key.startsWith(prefix) && key!==prefix+'practice'))
  .map(([key,entry])=>{
   const suffix=key.slice(id.length);
   let name='ヤマハの一番上の音源';
   if (suffix==='@file') name='Windowsで使った音源ファイル';
   else if (suffix.startsWith('@player-')) name='ヤマハの'+(Number(suffix.slice(8))+1)+'番目の音源';
   else if (suffix.startsWith('@duration-')) name='ヤマハの約'+suffix.slice(10)+'秒の音源';
   if (entry.previous) name+='（以前の調整）';
   else if (entry.method==='audio-match') name+='（Windowsで推定）';
   return {key,entry,name};
  });
}

export function resolveTiming(settings,id,source){
 const stored=settings.timings??{};
 const transferred=settings.windowsTimings??{};
 if (source!=='file') {
  const key=id+'@practice';
  return {key,entry:stored[key]??transferred[key],choice:'auto'};
 }
 const key=id+'@file';
 const choice=settings.fileTimingChoices?.[id]??'auto';
 const options=availableFileTimings(settings,id);
 let selected=options.find(option=>option.key===choice);
 if (choice==='auto' && !usableTiming(stored[key])){
  selected=options.find(option=>option.key===key);
  if (!selected && settings.useWindowsFirstRecording) selected=options.find(option=>option.key===id);
 }
 if (!selected) return {key,entry:stored[key],choice:choice==='local'?'local':'auto'};
 // Keep edits to one recording independent of other versions of that song.
 const selectedKey=key+'/windows/'+selected.key;
 return {key:selectedKey,entry:stored[selectedKey]??selected.entry,choice,selected};
}
