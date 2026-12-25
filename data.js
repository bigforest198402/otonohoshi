import {catalog} from './materials.js';
export {catalog};

// Generate original practice patterns with no textbook material.
function exercise(title,hand,base,steps,chord=false) {
 const events=steps.map((step,beat)=>{
  const root=base+step;
  const notes=chord?[root,root+4,root+7]:[root];
  return {beat,duration:1,notes,leftNotes:hand==='左手'?notes:[],rightNotes:hand==='左手'?[]:notes};
 });
 return {title,hand,meter:4,bpm:72,source:'アプリの基礎れんしゅう',events};
}
const fiveFingers=[0,2,4,5,7,5,4,2,0];
export const scores=Object.assign(Object.create(null),{
 warmup:exercise('ドレミの おさんぽ','右手',60,fiveFingers),
 left:exercise('ひだりての おさんぽ','左手',48,fiveFingers),
 chords:exercise('いっしょに ポン','両手',60,[0,0,5,0],true)
});
export const originalIds=Object.keys(scores);

export const names=['ド','ド♯','レ','レ♯','ミ','ファ','ファ♯','ソ','ソ♯','ラ','ラ♯','シ'];
export const noteName=n=>names[((n%12)+12)%12];
export const noteFull=n=>`${noteName(n)}${Math.floor(n/12)-1}`;
export function sequence(text){let beat=0;return text.trim().split(/\s+/).map(token=>{const [pitch,dur='1',finger='']=token.split(':');const duration=Number(dur);const notes=pitch==='-'?[]:pitch.split('+').map(Number);const e={beat,duration,notes,fingers:finger?finger.split('').map(Number):[]};beat+=duration;return e;});}
export function titleOf(id){return catalog.find(s=>s.id===id)?.title||scores[id]?.title||'じぶんのれんしゅう';}
export const normalize=s=>s.normalize('NFKC').replace(/[\s・･ー―〜～「」『』（）()、。.,!！?？]/g,'').replace(/バスデ[ィイ]/g,'バスデ').replace(/さぁみつけよう/g,'さあみつけよう').toLowerCase();
export function matchHomework(text,book=0){
 const label=text.normalize('NFKC').replace(/\s/g,'');
 const series=[...label.matchAll(/(?:ぷらいまり|プライマリ)[ー-]?3[-ー−‐―–](1|2)/g)];
 if(!book&&series.length===1)book=Number(series[0][1])+2;
 const n=normalize(text),seen=new Set();return catalog.filter(s=>{if(book&&s.book!==book)return false;const key=normalize(s.title);if(!n.includes(key)||seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>n.indexOf(normalize(a.title))-n.indexOf(normalize(b.title)));}
export function parseCustom(text){
 const tokens=text.trim().split(/\s+/);if(!text.trim()||tokens.length>1000)throw Error('1〜1000個の音を入力してください。');
 for(const token of tokens){if(!/^(?:-|\d{2,3}(?:\+\d{2,3})*)(?::(?:\d+(?:\.\d+)?))?$/.test(token))throw Error(`読めない音：${token}`);const [p,d='1']=token.split(':');if(+d<=0||+d>16||p!=='-'&&p.split('+').some(n=>+n<36||+n>96))throw Error('音はMIDI番号36〜96、長さは0より大きく16拍以下にしてください。');}
 return sequence(text);
}

