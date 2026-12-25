export function initialState() {
 return {version:1,profile:'first',profiles:{first:{sessions:[],checks:{}},second:{sessions:[],checks:{}}},
  settings:{input:'touch',labels:true,fingers:true,goal:'先生と相談して選ぶ'},homework:null,custom:{}};
}

export function readBackup(value,parseCustom) {
 if (value?.version!==1 || !value.settings || !value.custom || !value.profiles) throw Error('バックアップの形式が違います。');
 const oldIds=Object.keys(value.profiles);
 const usesPortableIds=oldIds.includes('first')&&oldIds.includes('second');
 const ids=usesPortableIds?['first','second']:oldIds;
 if (ids.length!==2 || !ids.includes(value.profile)) throw Error('練習する人の情報が違います。');
 const restored=initialState();
 for (const [i,id] of ids.entries()) {
  const profile=value.profiles[id];
  if (!profile || !Array.isArray(profile.sessions) || profile.sessions.length>3000 ||
   !profile.checks || typeof profile.checks!=='object' ||
   profile.sessions.some(session=>!session || typeof session.title!=='string' ||
    !Number.isInteger(session.stars) || session.stars<0 || session.stars>5 || typeof session.date!=='string')){
   throw Error('練習記録の形式が違います。');
  }
  const name=typeof profile.name==='string'?profile.name.slice(0,24):'';
  const sessions=profile.sessions.map(session=>({
   ...session,accuracy:Number.isFinite(session.accuracy)?session.accuracy:0
  }));
  restored.profiles[i===0?'first':'second']={...profile,name,sessions};
 }
 restored.profile=ids.indexOf(value.profile)===0?'first':'second';
 restored.settings={...restored.settings,...value.settings};
 if (!['touch','midi','mic'].includes(restored.settings.input)) restored.settings.input='touch';
 if (typeof restored.settings.goal!=='string') restored.settings.goal='先生と相談して選ぶ';
 if (value.homework) {
  if (typeof value.homework.text!=='string' || value.homework.text.length>40000 ||
   !/^\d{4}-\d{2}-\d{2}$/.test(value.homework.lessonDate)) throw Error('宿題の形式が違います。');
  restored.homework={text:value.homework.text,lessonDate:value.homework.lessonDate,book:Number(value.homework.book)||0};
 }
 restored.custom=Object.fromEntries(Object.entries(value.custom).map(([id,score])=>{
  if (!score || typeof score.text!=='string' || !Number.isFinite(score.bpm) || score.bpm<30 || score.bpm>200) throw Error('自作譜面の形式が違います。');
  return [id,{text:score.text,bpm:score.bpm,meter:4,source:'自作のれんしゅう',hand:'旋律',
   title:typeof score.title==='string'?score.title.slice(0,120):'自作のれんしゅう',events:parseCustom(score.text)}];
 }));
 return restored;
}
