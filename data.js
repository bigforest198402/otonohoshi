export let COURSE_URL='https://lms.school.jp.yamaha.com/';
export let HOMEWORK_URL='https://lms.school.jp.yamaha.com/';
const book1=[['らららミュージック',4,'歌唱'],['いけのあめ',6,'ソルフェージュ'],['だいすきなパン',8,'レパートリー'],['すてきなくつやさん',10,'レパートリー'],['くちぶえふいてはたらこう',12,'ソルフェージュ'],['つなひきぞうさん',14,'レパートリー'],['はとどけい',16,'レパートリー'],['みつばちマーチ',18,'レパートリー'],['たんけんキッズ',20,'歌唱'],['アルプスいちまんじゃく',22,'ソルフェージュ'],['よるのおはなし',24,'レパートリー'],['ようせいたちのおはなし',26,'ハーモニー'],['かわいいおどり',28,'レパートリー'],['アメージング・グレース',30,'ソルフェージュ'],['ゆうしゃたちのぼうけん',32,'ハーモニー'],['ロンドンばし',34,'レパートリー'],['フレールジャック',36,'アンサンブル'],['プールサイド',38,'フィンガー'],['からくり時計のへいたいさん',40,'フィンガー'],['メリーゴーランド',42,'フィンガー'],['さんぽ道',44,'フィンガー'],['森の仲間でパレードだ',46,'フィンガー'],['虹をかけよう',48,'フィンガー'],['ちいさなコックさん',50,'プラス'],['ランランピクニック',52,'プラス'],['よろこびのうた',54,'プラス'],['くつ音ならして',56,'プラス'],['よぞらのパーティー',58,'プラス'],['フレールジャック',60,'プラス']];
const book2=[['にじいろのうた',4,'歌唱'],['ハッピー・バースデイ・トゥー・ユー',6,'ソルフェージュ'],['ドルフィンダンス',8,'ハーモニー'],['こぐまのマーチ',10,'レパートリー'],['みつばちマーチ',12,'アレンジ'],['ギャングキャット',14,'ソルフェージュ'],['ひみつのふねをさがして',16,'ハーモニー'],['あかいくつ',18,'レパートリー'],['ひとまねオウム',20,'ソルフェージュ'],['かわいいはなたば',22,'レパートリー'],['ごめんねといえるゆうき',24,'歌唱'],['おはなのワルツ',26,'レパートリー'],['おはなのワルツ',28,'アレンジ'],['たびしょうにん',30,'ソルフェージュ'],['おばけのかくれんぼ',32,'レパートリー'],['ジプシーのおどり',34,'レパートリー'],['こぐまのマーチ',36,'アンサンブル'],['そよ風ドライブ',38,'フィンガー'],['オルゴールの国で',40,'フィンガー'],['スクエア・ダンス',42,'フィンガー'],['ピロシキのうんどうかい',44,'フィンガー'],['みずうみのふしぎなおはなし',46,'フィンガー'],['かわいいパティシエさん',48,'フィンガー'],['きらきらぼし',50,'プラス'],['やまのぼり',52,'プラス'],['ギャングキャット',54,'プラス'],['かえるのうた',56,'プラス'],['ビート・ザ・ドラムス！',58,'プラス'],['ライオンのこうしん',60,'プラス']];
export const catalog=[...book1.map((x,i)=>({id:`b1-${i}`,book:1,title:x[0],page:x[1],kind:x[2]})),...book2.map((x,i)=>({id:`b2-${i}`,book:2,title:x[0],page:x[1],kind:x[2]}))];
export const names=['ド','ド♯','レ','レ♯','ミ','ファ','ファ♯','ソ','ソ♯','ラ','ラ♯','シ'];
export const noteName=n=>names[((n%12)+12)%12];
export const noteFull=n=>`${noteName(n)}${Math.floor(n/12)-1}`;
export function sequence(text){let beat=0;return text.trim().split(/\s+/).map(token=>{const [pitch,dur='1',finger='']=token.split(':');const duration=Number(dur);const notes=pitch==='-'?[]:pitch.split('+').map(Number);const e={beat,duration,notes,fingers:finger?finger.split('').map(Number):[]};beat+=duration;return e;});}
// The complete textbook library is prepared from the family-provided scans.
export const scores={
 'warmup':{title:'ドレミの おさんぽ',bpm:80,meter:4,hand:'右手',source:'アプリオリジナル・5本の指',events:sequence('60:1:1 62:1:2 64:1:3 - 64:1:3 65:1:4 67:1:5 - 67:1:5 65:1:4 64:1:3 62:1:2 60:2:1 -:2')},
 'left':{title:'ひだりての おさんぽ',bpm:76,meter:4,hand:'左手',source:'アプリオリジナル・ヘ音記号',events:sequence('48:1:5 50:1:4 52:1:3 - 52:1:3 53:1:2 55:1:1 - 55:1:1 53:1:2 52:1:3 50:1:4 48:2:5 -:2')},
 'chords':{title:'いっしょに ポン',bpm:72,meter:4,hand:'両手',source:'アプリオリジナル・和音',events:sequence('60+64:2:13 -:2 60+65:2:14 -:2 59+67:2:15 -:2 60+64+67:2:135 -:2')},
 'twinkle':{title:'きらきらぼし〈旋律れんしゅう〉',bpm:84,meter:4,hand:'右手',source:'伝承曲・アプリ独自の旋律版（教科書の両手譜とは別）',events:sequence('60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2 67 67 65 65 64 64 62:2 67 67 65 65 64 64 62:2 60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2')}
};
export const originalIds=['warmup','left','chords','twinkle'];
export function titleOf(id){return catalog.find(s=>s.id===id)?.title||scores[id]?.title||'じぶんのれんしゅう';}
export const normalize=s=>s.normalize('NFKC').replace(/[\s・･ー―〜～「」『』（）()、。.,!！?？]/g,'').replace(/バスデ[ィイ]/g,'バスデ').toLowerCase();
export function matchHomework(text){const n=normalize(text),seen=new Set();return catalog.filter(s=>{const key=normalize(s.title);if(!n.includes(key)||seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>n.indexOf(normalize(a.title))-n.indexOf(normalize(b.title)));}
for(const id of originalIds)for(const e of scores[id].events){e.leftNotes=scores[id].hand==='左手'?[...e.notes]:[];e.rightNotes=scores[id].hand==='左手'?[]:[...e.notes];}
export function parseCustom(text){
 const tokens=text.trim().split(/\s+/);if(!text.trim()||tokens.length>1000)throw Error('1〜1000個の音を入力してください。');
 for(const token of tokens){if(!/^(?:-|\d{2,3}(?:\+\d{2,3})*)(?::(?:\d+(?:\.\d+)?))?$/.test(token))throw Error(`読めない音：${token}`);const [p,d='1']=token.split(':');if(+d<=0||+d>16||p!=='-'&&p.split('+').some(n=>+n<36||+n>96))throw Error('音はMIDI番号36〜96、長さは0より大きく16拍以下にしてください。');}
 return sequence(text);
}


const LIBRARY_KEY='otonohoshi.pages.library';
export function installLibrary(library){
 const urls=[library?.courseUrl,library?.homeworkUrl];
 const validUrl=(value,route)=>{try{const u=new URL(value);return u.origin==='https://lms.school.jp.yamaha.com'&&u.pathname===route;}catch{return false;}};
 if(!validUrl(urls[0],'/course/')||!validUrl(urls[1],'/homeworkList/')||!catalog.every(s=>{
  const score=library.scores?.[s.id];
  return validUrl(library.audioUrls?.[s.id],'/page/')&&score&&typeof score.source==='string'&&typeof score.hand==='string'&&Number.isFinite(score.bpm)&&score.bpm>=30&&score.bpm<=200&&Number.isFinite(score.meter)&&score.meter>0&&Array.isArray(score.events)&&score.events.length>0&&score.events.length<=1000&&score.events.every(e=>Number.isFinite(e.beat)&&Number.isFinite(e.duration)&&Array.isArray(e.notes)&&e.notes.every(n=>Number.isInteger(n)&&n>=0&&n<=127));
 }))throw Error('GitHub版の教材パックを選んでください。');
 localStorage.setItem(LIBRARY_KEY,JSON.stringify(library));
 COURSE_URL=urls[0];HOMEWORK_URL=urls[1];
 for(const s of catalog){scores[s.id]=library.scores[s.id];s.audioUrl=library.audioUrls[s.id];}
}
try{const saved=localStorage.getItem(LIBRARY_KEY);if(saved)installLibrary(JSON.parse(saved));}catch{}
