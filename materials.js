export const packFormat = 'otonohoshi-materials-v2';
const maxFileSize = 50 * 1024 * 1024;
const bookNumbers = [1, 2, 3, 4];
export const bookNames = {1:'プレジュニア1', 2:'プレジュニア2', 3:'ぷらいまりー③-1', 4:'ぷらいまりー③-2'};
export const catalog = [];
export const scores = Object.create(null);
export const ensemblePresets = Object.create(null);
const books = new Map();
let database;
export const appScope = new URL('./', import.meta.url).pathname;

function check(valid, message) {
 if (!valid) throw new Error(message);
}
const isText = (value, size) => typeof value === 'string' && value.length <= size;
const isNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const isInt = (value, min, max) => Number.isInteger(value) && isNumber(value, min, max);
const isNote = value => isInt(value, 0, 127);
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
const isNoteList = list => Array.isArray(list) && list.length <= 16 && list.every(isNote);
const isPitchClass = value => isInt(value, 0, 11);

function readEvent(event) {
 check(isRecord(event) && isNumber(event.beat,0,4096) && isNoteList(event.notes) &&
  isNumber(event.duration,event.notes.length?0.01:0,64), '譜面の音またはリズムを読み込めません。');
 const {beat,duration,notes,leftNotes,rightNotes,noteDurations,fingers} = event;
 check([leftNotes,rightNotes].every(list=>list===undefined || (isNoteList(list) && list.every(note=>notes.includes(note)))),
  '左手・右手のデータを読み込めません。');
 check(fingers===undefined || (Array.isArray(fingers) && fingers.length<=16 && fingers.every(n=>isInt(n,1,5))),
  '指番号を読み込めません。');
 check(noteDurations===undefined || (isRecord(noteDurations) &&
  Object.entries(noteDurations).every(([n,d])=>notes.includes(Number(n)) && isNumber(d,0.01,64))),
  '音の長さを読み込めません。');
 return {beat,duration,notes,leftNotes,rightNotes,noteDurations,fingers};
}

function readEvents(events) {
 check(Array.isArray(events) && events.length>0 && events.length<=1500, '採点用の音符データが不足しています。');
 const clean = events.map(readEvent);
 check(clean.every((event,i)=>i===0 || clean[i-1].beat<=event.beat), '音符の並びを読み込めません。');
 return clean;
}

function readScore(score) {
 if (score===undefined) return undefined;
 check(isRecord(score) && isNumber(score.bpm,30,240) && isInt(score.meter,1,16) &&
  isText(score.hand,120) && isText(score.source,300), '採点用の譜面を読み込めません。');
 const {bpm,meter,hand,source,pickupBeats,sharpPitchClasses}=score;
 check(pickupBeats===undefined || isNumber(pickupBeats,0,16), '弱起を読み込めません。');
 check(sharpPitchClasses===undefined || (Array.isArray(sharpPitchClasses) && sharpPitchClasses.length<=12 &&
  sharpPitchClasses.every(isPitchClass)), '調号を読み込めません。');
 return {bpm,meter,hand,source,pickupBeats,sharpPitchClasses,preferFlats:score.preferFlats===true,
  rhythmOnly:score.rhythmOnly===true,events:readEvents(score.events),
  middleEvents:score.middleEvents===undefined?undefined:readEvents(score.middleEvents)};
}

function readBook(book) {
 check(isRecord(book) && bookNumbers.includes(book.number) && isInt(book.revision,1,99999) &&
  Array.isArray(book.songs) && book.songs.length>0 && book.songs.length<=150 &&
  Array.isArray(book.pages) && book.pages.length<=64 &&
  isInt(book.spreadCount,1,64), '巻の情報を読み込めません。');
 const prefix = ['','b1-','b2-','p3-1-','p3-2-'][book.number];
 const ids = new Set();
 const songs = book.songs.map(song=>{
  check(isRecord(song) && typeof song.id==='string' && song.id.startsWith(prefix) &&
   /^\d{1,3}$/.test(song.id.slice(prefix.length)) && !ids.has(song.id) &&
   isText(song.title,120) && song.title.trim() && isText(song.kind,80) &&
   (song.page===null || isInt(song.page,1,300)) &&
   (song.spread===undefined || isInt(song.spread,1,book.spreadCount)), '曲目を読み込めません。');
  ids.add(song.id);
  const {id,title,page,spread,kind}=song;
  return {id,title,page,spread,kind,book:book.number,score:readScore(song.score)};
 });
 const spreads = new Set();
 const pages = book.pages.map(page=>{
  check(isRecord(page) && isInt(page.spread,1,book.spreadCount) && !spreads.has(page.spread) &&
   isText(page.image,3_000_000) && /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(page.image),
   '教科書画像を読み込めません。');
  spreads.add(page.spread);
  return {spread:page.spread,image:page.image};
 });
 check(book.ensemble===undefined || isRecord(book.ensemble), '担当音データを読み込めません。');
 const ensemble = Object.fromEntries(Object.entries(book.ensemble??{}).map(([id,choices])=>{
  check(ids.has(id) && isRecord(choices) && Object.entries(choices).every(([beat,n])=>
   /^\d+(?:\.\d+)?$/.test(beat) && isNumber(Number(beat),0,4096) && (n===null || isNote(n))),
   '担当音データを読み込めません。');
  return [id,choices];
 }));
 return {number:book.number,revision:book.revision,spreadCount:book.spreadCount,songs,pages,ensemble};
}

export function validatePack(value) {
 check(value?.type===packFormat && Array.isArray(value.books) && value.books.length>0 && value.books.length<=4,
  'Android用の教材パックを選んでください。');
 const parsed = value.books.map(readBook);
 check(new Set(parsed.map(book=>book.number)).size===parsed.length, '教材パックに同じ巻が重複しています。');
 return parsed;
}

export async function readPack(file) {
 check(file.size>0 && file.size<=maxFileSize, '教材パックは50 MiB以下のファイルを選んでください。');
 let parsed;
 try { parsed = JSON.parse(await file.text()); }
 catch { throw new Error('ファイルを読み取れません。端末に保存した教材パックを選び直してください。'); }
 return validatePack(parsed);
}

function openDatabase() {
 if (!database) database = new Promise((resolve,reject)=>{
  const request = indexedDB.open('otonohoshi-pwa-materials:'+appScope,1);
  request.onupgradeneeded = ()=>request.result.createObjectStore('books',{keyPath:'number'});
  request.onsuccess = ()=>resolve(request.result);
  request.onerror = ()=>reject(request.error);
 }).catch(error=>{database=undefined;throw error;});
 return database;
}

export async function loadBooks() {
 const db = await openDatabase();
 const stored = await new Promise((resolve,reject)=>{
  const request = db.transaction('books').objectStore('books').getAll();
  request.onsuccess = ()=>resolve(request.result);
  request.onerror = ()=>reject(request.error);
 });
 books.clear();
 catalog.length = 0;
 for (const id of Object.keys(scores)) delete scores[id];
 for (const id of Object.keys(ensemblePresets)) delete ensemblePresets[id];
 for (const book of stored) {
  books.set(book.number,book);
  for (const {score,...song} of book.songs) {
   catalog.push(song);
   if (score) scores[song.id] = score;
  }
  Object.assign(ensemblePresets,book.ensemble);
 }
}

async function writeBooks(change) {
 const db = await openDatabase();
 await new Promise((resolve,reject)=>{
  const transaction = db.transaction('books','readwrite');
  transaction.oncomplete = resolve;
  transaction.onabort = ()=>reject(transaction.error??new Error('教材を保存できませんでした。'));
  try { change(transaction.objectStore('books')); }
  catch(error) { transaction.abort();reject(error); }
 });
 await loadBooks();
}

export const installBooks = parsed => writeBooks(store=>{
 for (const book of parsed) store.put(book);
});
export const deleteBook = number => writeBooks(store=>store.delete(number));
export const installedBooks = () => [...books.values()].map(({number,revision,pages,songs})=>({
 number,revision,pages:pages.length,scores:songs.filter(song=>song.score).length
}));
export const spreadCount = number => books.get(number)?.spreadCount??1;
export const bookImage = (number,spread) => books.get(number)?.pages.find(page=>page.spread===spread)?.image;
