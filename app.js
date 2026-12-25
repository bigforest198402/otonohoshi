import {beatAtMediaTime,mediaTimeAtBeat,playbackStart} from './audio-timing.js';
import {catalog,scores,originalIds,titleOf,noteName,noteFull,matchHomework,parseCustom} from './data.js';
import {scores as materialsScores,ensemblePresets as primaryEnsemblePresets,bookNames,spreadCount,
 appScope,loadBooks,readPack,installBooks,deleteBook,installedBooks,bookImage} from './materials.js';
import {MidiInput} from './midi-input.js';
import {initialState,readBackup} from './backup.js';
import {extractWindowsTimings,availableFileTimings,resolveTiming} from './timing-import.js';
import {wirePwaControls,startPwa} from './pwa-status.js';
import {PracticeEngine} from './engine.js';
import {prepareScore,voiceEvents,notesForPart,preferredName,usesFlatSpelling,leftHandChords,ensembleScore} from './score-tools.js';
import {detectPitch} from './pitch.js';
import {prepareNotation,notationPage,renderNotation} from './score-view.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='otonohoshi.pwa.state.v1:'+appScope;
let state;
try {
 const saved=localStorage.getItem(KEY);
 state=saved?readBackup(JSON.parse(saved),parseCustom):initialState();
} catch {state=initialState();}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch{toast('保存容量が不足しています。おうちのひとへ → バックアップを保存してください。');}};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const profile=()=>state.profiles[state.profile];
const labelFor=id=>state.profiles[id].name||(id==='first'?'1人目':'2人目');
const child=()=>labelFor(state.profile);
let page='home',libraryTab='1',filter='',activeId='warmup',practiceMode=['wait','rhythm','score'].includes(state.settings.practiceMode)?state.settings.practiceMode:'wait',view='stars',speed=.8,part='all',range='all';
let engine,raf,lastTick=0,feedbackUntil=0,feedbackText='',completedOnce=false,quiz=null,quizTimers=[],midi=null,mic=null,micFrame=0,inputEpoch=0,held=new Set(),pointerNotes=new Map(),context=null,notesPlaying=new Map(),heard='—',inputMessage='画面のけんばんで練習できます。',connected=false,resizeObserver;
let audio=new Audio(),audioUrl=null,audioFilename='',sourceType='none',audioPlaying=false,lastMetronome=-10;
let toastTimer;function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),4000);}
const stars=()=>profile().sessions.reduce((a,s)=>a+s.stars,0);
function record(kind,title,data={}){profile().sessions.push({kind,title,date:today(),at:Date.now(),stars:data.stars??1,...data});if(profile().sessions.length>3000)profile().sessions.shift();save();updateTop();}
function completedToday(id){return profile().sessions.some(s=>s.date===today()&&(s.id===id||s.kind===id));}
function scoreFor(id){return scores[id]||materialsScores[id]||state.custom[id];}
function flatSpelling(n){return page==='practice'&&usesFlatSpelling(n,scoreFor(activeId));}
function displayNote(n){return preferredName(n,flatSpelling(n));}
function displayNoteFull(n){return `${displayNote(n)}${Math.floor(n/12)-1}`;}
function labelsVisible(){return page==='practice'&&practiceMode==='score'?!!state.settings.scoreLabels:state.settings.labels;}
function updateTop(){
 for (const button of $$('[data-profile]')) {
  const selected=button.dataset.profile===state.profile;
  button.classList.toggle('selected',selected);
  button.setAttribute('aria-pressed',String(selected));
  button.querySelector('.profile-name').textContent=labelFor(button.dataset.profile);
 }
 const chip=$('#inputChip');
 chip.textContent=connected?(state.settings.input==='midi'?'● USB MIDI':'● マイク'):
  state.settings.input==='midi'?'○ USB MIDIをつなぐ':state.settings.input==='mic'?'○ マイクをつなぐ':'● 画面のけんばん';
 chip.classList.toggle('connected',connected);
}
function navigate(next){stopPractice();cancelQuiz();page=next;$$('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===next));$('#pageLabel').textContent=({home:'きょうのれんしゅう',library:'きょくをえらぶ',learn:'おとのぼうけん',record:'あつめたほし',settings:'おうちのひとへ',practice:'ほしをあつめよう',quiz:'おとのぼうけん',sheet:'きょうかしょでれんしゅう'})[next]||'';render();window.scrollTo(0,0);}
$$('[data-nav]').forEach(b=>b.onclick=()=>navigate(b.dataset.nav));
$$('[data-profile]').forEach(b=>b.onclick=()=>{stopPractice();cancelQuiz();state.profile=b.dataset.profile;save();updateTop();if(['practice','quiz','sheet'].includes(page))navigate('home');else render();});
$('#inputChip').onclick=connectFromPractice;
function render(){if(page==='home')renderHome();else if(page==='library')renderLibrary();else if(page==='learn')renderLearn();else if(page==='record')renderRecord();else if(page==='settings')renderSettings();else if(page==='practice')renderPractice();else if(page==='sheet')renderSheet();else if(page==='quiz')renderQuiz();}
function heading(title,sub='',right=''){return `<div class="page-heading"><div><span class="eyebrow">PIANO TIME · ${esc(child())}</span><h1>${title}</h1>${sub?`<p class="muted">${sub}</p>`:''}</div>${right}</div>`;}
const forest=`<svg viewBox="0 0 480 270" aria-hidden="true"><g fill="#99b39a" opacity=".65"><circle cx="390" cy="74" r="43" fill="#e6dcb0"/><path d="M190 270Q300 126 490 195V280Z" fill="#426552"/><path d="M10 280Q130 163 340 267" fill="#365e50"/><path d="m342 244 37-105 40 105Zm64 20 38-138 46 138Z" fill="#698368"/><path d="m269 250 22-71 26 71Z" fill="#7b9575"/></g><g stroke="#c7cf9b" stroke-width="1" opacity=".3"><path d="m85 46 42 23 43-31 36 38 35-12" fill="none"/><circle cx="85" cy="46" r="2"/><circle cx="127" cy="69" r="2"/><circle cx="170" cy="38" r="2"/><circle cx="206" cy="76" r="2"/><circle cx="241" cy="64" r="2"/></g><g fill="#e6ce84"><path d="m260 66 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/><path d="m440 42 2 6 7 2-7 2-2 7-2-7-7-2 7-2Z"/><circle cx="321" cy="32" r="2"/><circle cx="306" cy="121" r="2"/><circle cx="173" cy="130" r="2"/></g><g transform="translate(237 165)"><ellipse cx="34" cy="75" rx="39" ry="10" fill="#193d36" opacity=".6"/><path d="M10 44Q-7 22 5 3L25 18Q37 11 49 19L66 3Q82 25 61 47Q75 82 38 83Q-1 82 10 44Z" fill="#d2b98d"/><path d="M16 58Q37 43 57 59L58 79H15Z" fill="#e6d9b6"/><ellipse cx="27" cy="35" rx="2" ry="3" fill="#314c3b"/><ellipse cx="47" cy="35" rx="2" ry="3" fill="#314c3b"/><path d="m34 43 3 3 3-3" stroke="#6b7956" fill="none"/><path d="M61 65Q92 70 88 46" stroke="#d2b98d" stroke-width="13" fill="none" stroke-linecap="round"/></g><g transform="translate(130 210) rotate(-12)"><rect width="115" height="36" rx="7" fill="#b7c7aa"/><g fill="#f2efda"><rect x="5" y="4" width="13" height="27" rx="2"/><rect x="20" y="4" width="13" height="27" rx="2"/><rect x="35" y="4" width="13" height="27" rx="2"/><rect x="50" y="4" width="13" height="27" rx="2"/><rect x="65" y="4" width="13" height="27" rx="2"/><rect x="80" y="4" width="13" height="27" rx="2"/><rect x="95" y="4" width="13" height="27" rx="2"/></g><path d="M15 4h7v16h-7Zm15 0h7v16h-7Zm30 0h7v16h-7Zm15 0h7v16h-7Zm15 0h7v16h-7Z" fill="#365449"/></g></svg>`;
function taskRow(number,icon,title,sub,id,tag=''){return `<div class="task"><span class="task-number">${completedToday(id)?'✓':number}</span><span class="task-art">${icon}</span><div class="task-info"><h3>${esc(title)}${tag?`<span class="tag">${tag}</span>`:''}</h3><small>${esc(sub)}</small></div><button data-action="${id}" aria-label="${esc(title)}をはじめる">→</button></div>`;}
function hwFresh(){if(!state.homework)return false;return Date.now()-new Date(state.homework.lessonDate+'T00:00:00+09:00').getTime()<15*86400000;}
function homeworkSongs(){return state.homework?matchHomework(state.homework.text,state.homework.book):[];}
function renderHome(){const sessions=profile().sessions,done=sessions.filter(s=>s.date===today()).length,days=new Set(sessions.map(s=>s.date)),hw=homeworkSongs(),recommended=hw.find(s=>scoreFor(s.id))?.id||catalog.find(s=>scoreFor(s.id))?.id||'warmup';
 $('#main').innerHTML=heading(`${esc(child())}、こんにちは。`,'きょうは、どんな音にあえるかな。',`<span class="date">${new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'}).format(new Date())}</span>`)+`<section class="hero"><div class="hero-content"><span class="eyebrow">A LITTLE NOTE, A LITTLE STAR</span><h2>きょうも、ひとつずつ。<br>音のぼうけんに<span class="mobile-break"></span> でかけよう。</h2><p>じょうずにできても、まちがえても。<br>ピアノにむかった きみのじかんが、星になるよ。</p><button class="primary" data-start="${recommended}" data-stars>▶　ほしをあつめにいく</button></div><span class="hero-badge">✧ 1日 5〜10分から</span>${forest}</section><section class="stats"><div class="stat"><span class="stat-icon">☆</span><div><b>${stars()}<small>こ</small></b><span class="label">あつめた ほし</span></div></div><div class="stat"><span class="stat-icon">♧</span><div><b>${days.size}<small>にち</small></b><span class="label">ピアノに むかった日</span></div></div><div class="stat"><span class="stat-icon">✓</span><div><b>${Math.min(3,done)}<small>/ 3 こ</small></b><span class="label">きょうの ちいさな一歩</span></div></div></section><div class="two-col"><section><div class="section-title"><h2>きょうの おすすめ</h2><button class="text-button" id="allSongs">きょくをえらぶ ↗</button></div><p class="section-sub">まずは ゆっくり。できたら、つぎの一歩へ。</p>${hw.length?hw.slice(0,1).map((s,i)=>taskRow(`0${i+1}`,'♬',s.title,`${bookNames[s.book]} · p.${s.page} · ${scoreFor(s.id)?'星でも練習できるよ':'きょうかしょで練習'}`,s.id,'しゅくだい')).join(''):taskRow('01','♬',titleOf(recommended),'正しい音まで待つ',recommended,'ほしあつめ')}${taskRow('02','♮','おんぷを よんでみよう','1分 · 5つのおんぷを見つけよう','reading')}${taskRow('03','♫','きいて、まねしてみよう','1分 · おなじ音をさがそう','ear')}<div class="homework-banner"><b>▤</b><span>${state.homework?`${esc(state.homework.lessonDate)}の宿題 ${hwFresh()?'':'（日付を確認してください）'}`:'しゅくだいを みる'}</span><button id="hwSetup">${state.homework?'みる':'おうちのひとへ →'}</button></div></section><aside><div class="section-title"><h2>ピアノの 小さなヒント</h2><span>✧</span></div><div class="card tip-card"><span class="eyebrow">TODAY’S LITTLE TIP</span><h3>音のなまえを うたってから、<br>ひいてみよう。</h3><p>「ド・レ・ミ」と声に出すと、耳と指がつながります。星の上の楽譜も、ときどき見てみてね。</p><div class="tip-note">✿ 「できたね」のひとことで、つぎの一歩に。</div></div><div class="card" style="margin-top:15px"><h3 style="font-size:12px">こんしゅうの あしあと</h3>${weekView(days)}</div></aside></div>`;
 if(state.homework){const box=document.createElement('section');box.className='card homework-list';box.innerHTML='<div class="section-title"><h2>こんしゅうの しゅくだい</h2><span class="pill">'+esc(state.homework.lessonDate)+'</span></div><p class="muted">先生のことばを見ながら、ひとつずつ。終えたらチェックしよう。</p>'+state.homework.text.split(/\n/).filter(t=>t.trim()).map((line,i)=>'<label class="work-check"><input type="checkbox" data-work="'+i+'" '+(profile().checks['hw-'+state.homework.lessonDate+'-'+i]?'checked':'')+'><span>'+esc(line)+'</span></label>').join('');$('#main').append(box);$$('[data-work]').forEach(b=>b.onchange=()=>{profile().checks['hw-'+state.homework.lessonDate+'-'+b.dataset.work]=b.checked;save();});}$('#allSongs').onclick=()=>navigate('library');$('#hwSetup').onclick=()=>navigate('settings');bindStarts();bindActions();}
function weekView(days){const now=new Date(today()+'T12:00:00+09:00'),weekday=(now.getUTCDay()+6)%7;return `<div class="week">${Array.from({length:7},(_,i)=>{const d=new Date(now);d.setUTCDate(d.getUTCDate()-weekday+i);const key=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(d);return `<div class="day ${days.has(key)?'done':''} ${key===today()?'today':''}">${['月','火','水','木','金','土','日'][i]}<b>${days.has(key)?'✦':'·'}</b></div>`;}).join('')}</div>`;}
function bindStarts(){$$('[data-start]').forEach(b=>b.onclick=()=>openSong(b.dataset.start,{showStars:b.hasAttribute('data-stars')}));}
function bindActions(){$$('[data-action]').forEach(b=>b.onclick=()=>{const id=b.dataset.action;if(['reading','ear','rhythm'].includes(id))startQuiz(id);else openSong(id);});}

function renderSongGrid(){const list=libraryTab==='original'?originalIds.map(id=>({id,title:titleOf(id),kind:'きほん',page:null})):catalog.filter(s=>s.book===+libraryTab);const found=list.filter(s=>s.title.includes(filter));$('#songGrid').innerHTML=found.length?found.map((s,i)=>`<article class="song-card"><div class="song-cover">${['♬','♮','♫','☆'][i%4]}</div><h3>${esc(s.title)}</h3><p>${s.page?`p.${s.page} · `:''}${esc(s.kind)} ${scoreFor(s.id)?'　★ 星あつめ対応':''}</p><button data-start="${s.id}" ${scoreFor(s.id)?'data-stars':''}>${scoreFor(s.id)?'ほしを あつめる →':s.page?'きょうかしょで れんしゅう →':'きょうかしょで れんしゅう →'}</button></article>`).join(''):'<p class="empty">そのきょくは みつからなかったよ。</p>';bindStarts();}
function renderLearn(){$('#main').innerHTML=heading('おとのぼうけん','「よむ」「きく」「リズム」。1分ずつ、音楽のちからを育てよう。')+`<div class="learn-grid"><article class="card learn-card"><span>♮</span><h2>おんぷの たからさがし</h2><p>五線譜を見て、おなじ音を見つけよう。ドレミのヒントは少しずつ卒業。</p><button class="primary" data-action="reading">よんでみる →</button></article><article class="card learn-card"><span>♫</span><h2>おみみの たんけん</h2><p>きこえた音を、けんばんでまねしてみよう。まずは1音から。</p><button class="primary" data-action="ear">きいてみる →</button></article><article class="card learn-card"><span>♩</span><h2>リズムの おさんぽ</h2><p>4つの拍をきいたら、ポン、ポン。おなじテンポでたたいてみよう。</p><button class="primary" data-action="rhythm">リズムであそぶ →</button></article><article class="card learn-card"><span>♧</span><h2>はっぴょうの じゅんび</h2><p>先生に教わった曲で練習。星の点数だけでなく、音をきく力や表現も大切に。</p><button id="gradeGo">じゅんびを みる →</button></article></div>`;bindActions();$('#gradeGo').onclick=()=>navigate('record');}
function renderRecord(){const sessions=profile().sessions,performance=sessions.filter(s=>s.kind==='piano'),reads=sessions.filter(s=>s.kind==='reading'),ears=sessions.filter(s=>s.kind==='ear');$('#main').innerHTML=heading('あつめた星は、きみのちから。','くらべるのは、きのうの自分。ふたりの記録は別々に残ります。')+`<div class="card"><div class="section-title"><h2>${esc(child())}の 星のびん</h2><b>${stars()} こ</b></div><div class="stars-jar">${'✦'.repeat(Math.min(stars(),50))||'☆　☆　☆'}</div><p class="muted">練習をひとつ終えたら1つ。通してひけたら、もうひとつ。</p><div class="badge-grid">${[[sessions.length>=1,'🌱','はじめの一歩'],[new Set(sessions.map(s=>s.date)).size>=3,'🌿','3日のおと'],[reads.length>=3,'♮','おんぷとなかよし'],[ears.length>=3,'♫','おみみのたんけん'],[performance.some(s=>s.mode!=='wait'&&s.accuracy>=85),'★','とおしてひけた']].map(([ok,icon,title])=>`<div class="badge-item ${ok?'':'locked'}"><b>${icon}</b>${title}</div>`).join('')}</div></div><section class="card" style="margin-top:20px"><span class="eyebrow">READY FOR YOUR NEXT STEP</span><h2>先生と決める、つぎの目標</h2><p class="muted">目標：${esc(state.settings.goal)}。受験級・試験の種類・課題曲は先生に確認して設定してください。</p><div class="readiness"><div><b>${performance.length} 回</b>曲のれんしゅう</div><div><b>${reads.length} 回</b>おんぷを読む</div><div><b>${ears.length} 回</b>きいてまねる</div></div><div class="checklist">${[['posture','姿勢と、まるい手でひけた'],['sing','音のなまえをうたってからひけた'],['steady','止まらず、最後までひけた'],['expression','強弱や音のつながりを意識できた']].map(([id,t])=>`<label><input type="checkbox" data-check="${id}" ${profile().checks[id]?'checked':''}>${t}</label>`).join('')}</div><p class="muted">この記録は家庭練習の目安です。音の強弱、指使い、姿勢や音楽表現はおうちの人・先生と確認します。</p><a class="sources" href="https://www.yamaha-mf.or.jp/grade/" target="_blank" rel="noopener">ヤマハのグレード公式案内 ↗</a></section><section class="card" style="margin-top:20px"><h2>れんしゅうの あしあと</h2>${sessions.length?sessions.slice(-20).reverse().map(s=>`<div class="journal-row"><small>${esc(s.date)}</small><span><b>${esc(s.title)}</b><br><small>${s.kind==='piano'?`${s.mode==='score'?'楽譜で弾く':s.mode==='wait'?'待つ練習':'通す練習'} · ${Number.isFinite(s.mode==='wait'?s.pitchScore:s.score)?(s.mode==='wait'?s.pitchScore:s.score)+'点':s.accuracy+'%'} · ${s.input==='touch'?'画面':s.input==='midi'?'MIDI':'マイク'}`:s.kind==='manual'?'おうちの人と確認して記録':'基礎れんしゅう'}</small></span><b style="color:#bc963d">+${s.stars} ✦</b></div>`).join(''):'<p class="empty">はじめの星を、あつめにいこう。</p>'}</section>`;$$('[data-check]').forEach(b=>b.onchange=()=>{profile().checks[b.dataset.check]=b.checked;save();});}
let materialsBusy=false;

function renderSettings(){
 const installed=installedBooks();
 const profiles=['first','second'];
 const timingCount=Object.keys(state.settings.windowsTimings??{}).length;
 $('#main').innerHTML=heading('おうちのひとへ')+`<div class="settings-grid">
  <section class="card">
   <h2>ピアノをつなぐ</h2>
   <label class="field">弾き方<select id="inputMode">
    <option value="touch">画面のけんばん</option>
    <option value="midi">USB MIDI（和音対応）</option>
    <option value="mic">マイク（単音）</option>
   </select></label>
   <div class="button-row"><button class="primary" id="connectInput">入力を接続</button><button id="disconnectInput">切断</button></div>
   <p class="status" id="inputStatus" role="status">${esc(inputMessage)}</p>
   <p>弾いた音 <b id="heard">${esc(heard)}</b></p>
   <p>ピアノの USB TO HOST をデータ通信対応のケーブルでつなぎ、ChromeでMIDIを許可してください。</p>
  </section>
  <section class="card">
   <h2>教材パック</h2>
   <p>Google ドライブや端末のファイルから、Android用の教材パックを選びます。取り込んだ教材は差し替えまでこの端末に保存します。</p>
   <label class="field">教材パックを選ぶ<input type="file" id="bookPack" accept="application/octet-stream,application/json"></label>
   <p class="status" id="bookStatus" role="status">${installed.length?installed.length+'巻を保存済み':'教科書は未登録です。基礎れんしゅうはすぐに使えます。'}</p>
   <ul class="book-list">${installed.map(book=>`<li><span><strong>${esc(bookNames[book.number])}</strong><br><small>版 ${book.revision} · 採点 ${book.scores}件 · 画像 ${book.pages}枚</small></span><button type="button" data-delete-book="${book.number}">削除</button></li>`).join('')}</ul>
  </section>
  <section class="card">
   <h2>ホーム画面・オフライン</h2>
   <p id="offlineStatus" class="status" role="status"></p>
   <p>Chromeのメニューから「ホーム画面に追加」を選べます。</p>
   <div class="button-row"><button id="installPwa" hidden>アプリをインストール</button><button id="checkUpdate">更新を確認</button><button id="updatePwa" class="primary" hidden>更新して開き直す</button></div>
  </section>
  <section class="card">
   <h2>練習するひと・記録</h2>
   ${profiles.map((id,i)=>`<label class="field">${i+1}人目の表示名<input type="text" id="name-${id}" maxlength="24" value="${esc(state.profiles[id].name??'')}" placeholder="${i+1}人目"></label>`).join('')}
   <label class="field">練習の目標<input id="goal" maxlength="120" value="${esc(state.settings.goal)}"></label>
   <button id="saveProfiles">名前と目標を保存</button>
   <div class="backup"><button id="exportBackup">練習記録・設定を保存</button>
   <label class="field">バックアップから復元<input id="backupImport" type="file" accept=".json,application/json"></label>
   <p>教材画像と採点データは、教材パックから取り込めます。</p></div>
  </section>
  <section class="card">
   <h2>Windowsの音源調整</h2>
   <p>Windows版の「おとのほしの記録.json」から、曲ごとに保存した開始位置とBPMを読み込みます。</p>
   <label class="field">音源調整だけを取り込む<input id="windowsTimingImport" type="file" accept=".json,application/json"></label>
   <p id="windowsTimingStatus" class="status" role="status">${timingCount?timingCount+'件の設定を取り込み済み':'取り込んだ設定はありません。'}</p>
   <label class="inline-label"><input id="windowsFirstRecording" type="checkbox" ${state.settings.useWindowsFirstRecording?'checked':''}>
    一番上のヤマハ音源と同じ録音ファイルを使う</label>
   <p>オンにすると、ファイル用の設定がない曲では、一番上の音源用の調整を使います。別の録音の場合は、曲の画面で切り替えてください。</p>
  </section>
  <section class="card">
   <h2>宿題メモ</h2>
   <p>保護者が確認した宿題を貼り付けられます。この端末に保存し、教材と照合しておすすめに表示します。</p>
   <label class="field">日付<input id="homeworkDate" type="date" value="${esc(state.homework?.lessonDate??today())}"></label>
   <label class="field">教材<select id="homeworkBook"><option value="0">すべて</option>${Object.entries(bookNames).map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
   <label class="field">宿題<textarea id="homeworkText" maxlength="40000" rows="4">${esc(state.homework?.text)}</textarea></label>
   <button id="importHomework">この端末に保存</button>
  </section>
 </div>`;
 $('#inputMode').value=state.settings.input;
 $('#inputMode').onchange=event=>{
  disconnectInput();
  state.settings.input=event.target.value;
  inputMessage='「入力を接続」を押してください。';
  save();updateTop();updateInputStatus();
 };
 $('#connectInput').onclick=()=>connectInput();
 $('#disconnectInput').onclick=disconnectInput;
 $('#bookPack').onchange=async event=>{
  const file=event.target.files[0];
  if (!file || materialsBusy) return;
  setMaterialControls(true);
  try {
   const parsed=await readPack(file);
   const existing=installedBooks();
   const duplicates=parsed.filter(book=>existing.some(saved=>saved.number===book.number));
   const replaced=duplicates.map(book=>bookNames[book.number]).join('、');
   if (replaced && !confirm(replaced+' の教材を選んだ版に入れ替えますか？')) return;
   await installBooks(parsed);
   navigator.storage?.persist?.().catch(()=>{});
   toast(parsed.length+'巻の教材を保存しました。');
   if (page==='settings') renderSettings();
  } catch(error) {
   toast(error.name==='QuotaExceededError'?'空き容量が足りません。端末の容量を確認してください。':error.message);
  } finally {
   event.target.value='';
   setMaterialControls(false);
  }
 };
 for (const button of $$('[data-delete-book]')) button.onclick=async()=>{
  const number=Number(button.dataset.deleteBook);
  if (materialsBusy || !confirm(bookNames[number]+' の譜面と画像をこの端末から削除しますか？ 練習記録は残ります。')) return;
  setMaterialControls(true);
  try {
   await deleteBook(number);
   toast('教材を削除しました。');
   if (page==='settings') renderSettings();
  } catch(error) { toast(error.message); }
  finally { setMaterialControls(false); }
 };
 $('#saveProfiles').onclick=()=>{
  for (const id of profiles) state.profiles[id].name=$('#name-'+id).value.trim();
  state.settings.goal=$('#goal').value.trim();
  save();updateTop();toast('設定を保存しました。');
 };
 $('#exportBackup').onclick=()=>download(JSON.stringify(state,null,2),'おとのほしの記録.json','application/json');
 $('#backupImport').onchange=importBackup;
 $('#windowsTimingImport').onchange=importWindowsTimings;
 $('#windowsFirstRecording').onchange=event=>{
  state.settings.useWindowsFirstRecording=event.target.checked;
  save();
 };
 $('#homeworkBook').value=String(state.homework?.book??0);
 $('#importHomework').onclick=()=>{
  const lessonDate=$('#homeworkDate').value;
  const text=$('#homeworkText').value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lessonDate) || !text) return toast('宿題の日付と本文を入力してください。');
  state.homework={lessonDate,text,book:Number($('#homeworkBook').value)};
  save();toast('宿題を保存しました。');
 };
 wirePwaControls();
 setMaterialControls(materialsBusy);
}

function setMaterialControls(busy) {
 materialsBusy=busy;
 for (const element of $$('#bookPack, [data-delete-book]')) element.disabled=busy;
 if (busy && $('#bookStatus')) $('#bookStatus').textContent='教材を処理しています…';
 else if ($('#bookStatus')) {
  const count=installedBooks().length;
  $('#bookStatus').textContent=count?count+'巻を保存済み':'教科書は未登録です。基礎れんしゅうはすぐに使えます。';
 }
}

async function importBackup(event) {
 const file=event.target.files[0];
 if (!file) return;
 try {
  if (file.size>5*1024*1024) throw Error('バックアップが大きすぎます。');
  const restored=readBackup(JSON.parse(await file.text()),parseCustom);
  if (!confirm('この端末の練習記録・設定を、選んだバックアップに入れ替えますか？')) return;
  localStorage.setItem(KEY,JSON.stringify(restored));
  disconnectInput();
  state=restored;
  if (['wait','rhythm','score'].includes(state.settings.practiceMode)) practiceMode=state.settings.practiceMode;
  updateTop();
  if (page==='settings') renderSettings();
  toast('記録と設定を読み込みました。');
 } catch(error) { toast('復元できませんでした。'+error.message); }
 finally { event.target.value=''; }
}

async function importWindowsTimings(event) {
 const file=event.target.files[0];
 if (!file) return;
 try {
  if (file.size>5*1024*1024) throw Error('バックアップが大きすぎます。');
  const entries=extractWindowsTimings(JSON.parse(await file.text()));
  const count=Object.keys(entries).length;
  if (!count) throw Error('このバックアップには取り込める保存値がありません。');
  const nextSettings={...state.settings,windowsTimings:{...state.settings.windowsTimings,...entries}};
  localStorage.setItem(KEY,JSON.stringify({...state,settings:nextSettings}));
  state.settings=nextSettings;
  if (page==='settings') renderSettings();
  toast(count+'件の音源調整を取り込みました。');
 } catch(error) { toast('音源調整を取り込めませんでした。'+error.message); }
 finally { event.target.value=''; }
}

function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function renderLibrary(){
 const installed=installedBooks();
 const tabs=[...installed.map(book=>[String(book.number),bookNames[book.number]]),['original','きほんのれんしゅう']];
 if (!tabs.some(([id])=>id===libraryTab)) libraryTab=tabs[0][0];
 $('#main').innerHTML=heading('きょうは、なにを ひこう？')+`<div class="tabs">
  ${tabs.map(([id,title])=>`<button data-tab="${id}" class="${libraryTab===id?'active':''}">${esc(title)}</button>`).join('')}
  <input id="songSearch" class="search" aria-label="曲をさがす" placeholder="きょくを さがす" value="${esc(filter)}">
 </div><div id="songGrid" class="library-grid"></div><p><button id="manageBooks">教材パックを管理する</button></p>`;
 renderSongGrid();
 for (const button of $$('[data-tab]')) button.onclick=()=>{
  libraryTab=button.dataset.tab;
  filter='';
  renderLibrary();
 };
 $('#songSearch').oninput=event=>{filter=event.target.value;renderSongGrid();};
 $('#manageBooks').onclick=()=>navigate('settings');
}

function openSong(id,{showStars=false}={}){
 const song=catalog.find(item=>item.id===id);
 if (!song&&!scoreFor(id)) return navigate('library');
 if (showStars&&practiceMode==='score') practiceMode='wait';
 if (id!==activeId && audioUrl) {
  stopPractice();
  URL.revokeObjectURL(audioUrl);
  audio.removeAttribute('src');
  audio.load();
  audioUrl=null;
  audioFilename='';
 }
 activeId=id;
 part='all';
 range='all';
 completedOnce=false;
 sheetSpread=0;
 loadTiming();
 navigate(scoreFor(id)?'practice':'sheet');
}

let sheetSpread=0;
function renderSheet(){
 const song=catalog.find(item=>item.id===activeId);
 if (!song) return navigate('library');
 if (!sheetSpread) sheetSpread=song.spread??(song.page===null?1:Math.floor(song.page/2)+1);
 const image=bookImage(song.book,sheetSpread);
 const maximum=spreadCount(song.book);
 $('#main').innerHTML=`<div class="practice-head"><button class="back" id="back" aria-label="曲一覧に戻る">←</button>
 <div><h1>${esc(song.title)}</h1><p>${esc(bookNames[song.book])}${song.page?' · p.'+song.page:''}</p></div></div>
 <div class="sheet-actions">
  <button id="prevSheet" ${sheetSpread<=1?'disabled':''}>← 前のページ</button>
  <span>見開き ${sheetSpread} / ${maximum}</span>
  <button id="nextSheet" ${sheetSpread>=maximum?'disabled':''}>次のページ →</button>
  ${scoreFor(song.id)?'<button id="goStars" class="primary">★ 星あつめ・採点へ</button>':''}
 </div>
 <div id="sheetContent" class="card">${!image?'<p>紙の教科書か、画像を含む教材パックを使って練習してください。</p>':''}</div>
 <div class="card sheet-record"><button id="manualDone" class="primary" ${completedOnce?'disabled':''}>${completedOnce?'きょうの1回を記録しました':'おうちの人と確認して、できた！'}</button></div>`;
 if (image) {
  const img=document.createElement('img');
  img.className='sheet-image';
  img.src=image;
  img.alt=bookNames[song.book]+'の見開き '+sheetSpread;
  $('#sheetContent').append(img);
 }
 $('#back').onclick=()=>navigate('library');
 $('#prevSheet').onclick=()=>{sheetSpread=Math.max(1,sheetSpread-1);renderSheet();};
 $('#nextSheet').onclick=()=>{sheetSpread=Math.min(maximum,sheetSpread+1);renderSheet();};
 if ($('#goStars')) $('#goStars').onclick=()=>openSong(song.id,{showStars:true});
 $('#manualDone').onclick=()=>{
  if (completedOnce) return;
  record('manual',song.title,{id:song.id});
  completedOnce=true;
  toast('星をひとつ あつめたよ！');
  renderSheet();
 };
}

let assignedScore=null;

function setupEnsembleControls(score,song){
 assignedScore=null;
 if(![3,4].includes(song?.book))return;
 const chords=leftHandChords(score);
 if(!chords.length)return;
 const saved=profile().ensembleParts?.[song.id];
 const savedScore=ensembleScore(score,saved?.choices);
 if(saved?.enabled&&savedScore)assignedScore=savedScore;
 const preset=primaryEnsemblePresets[song.id];
 const panel=document.createElement('section');
 panel.className='ensemble-panel card';
 panel.setAttribute('aria-label','左手のアンサンブル');
 const assignedNames=savedScore?chords.map(chord=>saved.choices[chord.beat]).filter(Number.isInteger).map(displayNote):[];
 const selectedNotes=[...new Set(assignedNames)].join('・');
 panel.innerHTML=`<div class="ensemble-toolbar">
  <strong>左手のアンサンブル</strong>
  ${assignedScore?`<span role="status">${esc(child())}の担当を反映中${selectedNotes?`（左手の和音を${esc(selectedNotes)}に変更）`:''}</span>`:''}
  ${preset?'<button type="button" id="ensembleSolDo" class="soft">ソ・ドの担当で練習</button>':''}
  ${savedScore&&!assignedScore?'<button type="button" id="ensembleResume" class="soft">保存した担当で練習</button>':''}
  ${assignedScore?'<button type="button" id="ensembleFull">教科書の譜面に戻す</button>':''}
  </div>
  <details><summary>${savedScore?'担当をえらび直す':'担当の音をえらぶ'}</summary>
  <p>左手の音が3つ以上重なったところだけ、担当の音をえらぼう。右手と左手のほかの音は譜面どおりです。</p>
  <form id="ensembleForm"><div class="ensemble-choices">${chords.map((chord,index)=>{
   const current=savedScore?saved.choices[chord.beat]:undefined;
   const measure=Math.floor((chord.beat-(score.pickupBeats||0))/score.meter)+1;
   const options=chord.notes.map(note=>`<option value="${note}" ${current===note?'selected':''}>${esc(displayNoteFull(note))}</option>`).join('');
   return `<label class="field">${index+1}回目（${measure>0?`${measure}小節`:'弱起'}）<select data-beat="${chord.beat}" required><option value="">音をえらぶ</option>${options}<option value="rest" ${current===null?'selected':''}>おやすみ</option></select></label>`;
  }).join('')}</div><button type="submit" class="primary">担当の星で練習</button></form></details>`;
 $('.game-toolbar').before(panel);

 const selectPart=(choices,enabled)=>{
  if(enabled&&!ensembleScore(score,choices))return toast('弾く音を1つ以上えらんでください。');
  profile().ensembleParts||={};
  profile().ensembleParts[song.id]={choices,enabled};
  if(enabled){
   part='all';
   if(practiceMode==='score')practiceMode='wait';
  }
  save();
  renderPractice();
 };
 if(preset)$('#ensembleSolDo').onclick=()=>selectPart(preset,true);
 if(savedScore&&!assignedScore)$('#ensembleResume').onclick=()=>selectPart(saved.choices,true);
 if(assignedScore)$('#ensembleFull').onclick=()=>selectPart(saved.choices,false);
 $('#ensembleForm').onsubmit=event=>{
  event.preventDefault();
  const choices=Object.fromEntries([...event.currentTarget.querySelectorAll('select')].map(select=>[
   select.dataset.beat,select.value==='rest'?null:Number(select.value)
  ]));
  selectPart(choices,true);
 };
}

function filteredScore(){
 const score=(assignedScore??scoreFor(activeId));
 if(part==='middle'&&score.middleEvents) return prepareScore({...score,events:score.middleEvents,hand:'②'},{range,bpm:bpmOverride||score.bpm});
 return prepareScore(score,{part,range,bpm:bpmOverride||score.bpm});
}
function renderPractice(){const s=scoreFor(activeId);if(!s)return navigate('sheet');if(s.rhythmOnly)part='all';const c=catalog.find(c=>c.id===activeId),total=s.events.reduce((m,e)=>Math.max(m,e.beat+e.duration),0);if(range!=='all'&&+range>=total)range='all';$('#main').innerHTML=`<div class="practice-head"><button class="back" id="back">←</button><div><h1>${esc(titleOf(activeId))}</h1><p>${esc(s.source)} · ${bpmOverride||s.bpm} BPM · ${partCaption(s)}</p></div></div><div class="mode-tabs"><button data-mode="wait" class="${practiceMode==='wait'?'active':''}">✧ 正しい音まで まつ</button><button data-mode="rhythm" class="${practiceMode==='rhythm'?'active':''}">★ 星で とおす・採点</button><button data-mode="score" class="${practiceMode==='score'?'active':''}">♮ 楽譜で ひく・採点</button>${c?'<button id="paperView">▤ 教科書を見る</button>':''}</div><div class="practice-layout"><div class="game-column"><div class="game-toolbar"><label class="field">はやさ<select id="speed">${[[.5,'ゆっくり · 0.5'],[.65,'すこしゆっくり · 0.65'],[.8,'おすすめ · 0.8'],[1,'そのまま · 1.0']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label><label class="field">れんしゅうするところ<select id="range"><option value="all">ぜんぶ</option>${Array.from({length:Math.ceil(total/(s.meter*4))},(_,i)=>`<option value="${i*s.meter*4}">${i*4+1}〜${Math.min(Math.ceil(total/s.meter),i*4+4)}小節</option>`).join('')}</select></label><label class="field">パート<select id="part"><option value="all">両方 / 旋律</option><option value="right">右手</option><option value="left">左手</option></select></label><button id="fullScreen" aria-label="練習画面を全画面にする">⛶</button><button id="restart" aria-label="最初から">↺</button><button id="play" class="primary">▶ はじめる</button></div><section class="score-panel"><div class="score-label"><span>♮ がくふガイド（音の出だし）</span><label><input id="showLabels" type="checkbox" ${state.settings.labels?'checked':''}> ドレミ</label></div><div id="scoreArea"></div></section><section class="game"><div class="game-meta"><span id="position">4つ かぞえたら、はじめよう。</span><span>あつめた星 <b id="hitCount">0</b></span></div><div class="runway"><canvas id="sky" aria-label="音符の星が鍵盤に向かって進みます"></canvas><div id="gameFeedback" class="game-feedback" role="status">じゅんびができたら、はじめるをおしてね。</div><div class="hit-line"><span>ここで ひこう</span></div></div><div id="keyboard" class="keyboard" aria-label="ピアノの鍵盤"></div><div class="game-progress"><i id="progress"></i></div></section><div class="game-help"><span>★ 黄色＝右手・旋律　✦ ミント＝左手</span><span>長いしっぽ＝音のながさ</span></div><p class="muted" id="modeHelp">${practiceMode==='wait'?'星が線に来たら止まります。正しい音を全部ひくと進みます。':'星が線に来たらひきます。まちがえても止まらず、つぎの音へ。'}</p><p class="muted" style="font-size:10px">音の高さと弾き始めを判定します。長さ・指使い・強弱は楽譜と音を聞いて確認しよう。和音はMIDIで練習してください。</p></div><aside class="practice-side"><section class="card now-card"><span class="eyebrow">NEXT LITTLE NOTE</span><h3>つぎの おと</h3><div id="nextNote" class="now-note">—</div><div id="fingerNote" class="finger-note"></div><p id="heardPractice">ひいた音：${esc(heard)}</p><button id="inputSettings">🎹 ${connected?'入力せつぞく中':'ピアノをつなぐ'}</button></section><section class="card"><h3>♫ いっしょに きく</h3><label class="field">音源<select id="audioSource"><option value="none">音源なし</option><option value="guide">音のガイド（アプリ）</option><option value="file">手元の音源ファイル</option></select></label><div id="audioOptions"></div><p id="audioStatus" class="audio-status"></p>
</section><section class="card"><h3>れんしゅうのコツ</h3><p>① 音をきく<br>② ドレミでうたう<br>③ ゆっくりひく<br>④ 楽譜を見て、とおしてひく</p><p>親指＝1、人さし指＝2、中指＝3、薬指＝4、小指＝5。</p></section></aside></div>`;
 setupEnsembleControls(s,c);
 if(practiceMode==='score')setupNotationUI();
 const partSelect=$('#part'),availableEvents=(assignedScore??s).events;
 if(s.middleEvents)partSelect.innerHTML='<option value="all">① と ③</option><option value="right">① 上のパート</option><option value="middle">② 真ん中のパート</option><option value="left">③ 下のパート</option>';

 for(const hand of ['right','left'])partSelect.querySelector(`option[value="${hand}"]`).disabled=!availableEvents.some(event=>notesForPart(event,hand).length);
 if(partSelect.querySelector(`option[value="${part}"]`)?.disabled)part='all';
 if(s.rhythmOnly){$('#part').disabled=true;$('#showLabels').closest('label').style.display='none';$('#modeHelp').textContent='リズムの曲です。星に合わせて好きな鍵盤を押そう。音の高さは採点しません。';$('#modeHelp').nextElementSibling.textContent='弾くタイミングを判定します。長さや強弱は教科書と音を聞いて確認しよう。';$('.game-help').innerHTML='<span>★ どの鍵盤でもリズムを判定します</span><span>2つのパートが同時に鳴る所は1回でOK</span>';if(practiceMode!=='score')$('.score-label span').textContent='♩ リズムガイド（音の高さはありません）';}
 $('#back').onclick=()=>navigate('library');$$('[data-mode]').forEach(b=>b.onclick=()=>{stopPractice();practiceMode=b.dataset.mode;state.settings.practiceMode=practiceMode;save();renderPractice();});if($('#paperView'))$('#paperView').onclick=()=>navigate('sheet');$('#speed').value=speed;$('#range').value=range;$('#part').value=part;for(const [id,fn] of [['speed',v=>speed=+v],['range',v=>range=v],['part',v=>part=v]])$('#'+id).onchange=e=>{stopPractice();fn(e.target.value);setupEngine();updateAudioStatus();};$('#fullScreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if($('.practice-layout').requestFullscreen)await $('.practice-layout').requestFullscreen();else toast('このブラウザーは全画面表示に対応していません。');}catch{toast('全画面表示を利用できませんでした。');}};$('#restart').onclick=()=>{stopPractice();setupEngine();};$('#play').onclick=togglePlay;$('#showLabels').onchange=e=>{if(practiceMode==='score'){state.settings.scoreLabels=e.target.checked;notationRendered='';}else state.settings.labels=e.target.checked;save();buildKeyboard(filteredScore().events);renderStaff();};$('#inputSettings').onclick=connectFromPractice;$('#audioSource').value=sourceType;$('#audioSource').onchange=event=>{
 stopPractice();
 sourceType=event.target.value;
 loadTiming();
 renderPractice();
};
 renderAudioOptions();setupEngine();}

function renderAudioOptions() {
 const panel=$('#audioOptions');
 if (!panel) return;
 panel.replaceChildren();
 if (sourceType==='file') {
  const candidates=availableFileTimings(state.settings,activeId);
  const timing=resolveTiming(state.settings,activeId,sourceType);
  panel.innerHTML=`<label class="field">音源ファイル<input id="audioFile" type="file" accept="audio/*,video/mp4"></label>
   <p id="audioFileName" class="muted"></p>
   ${candidates.length?`<label class="field">音源の調整値<select id="fileTimingSource">
    <option value="auto">端末の設定に従う</option><option value="local">この曲のファイル用の設定</option>
    ${candidates.map(({key,name,entry})=>`<option value="${esc(key)}">${esc(name)} · ${entry.bpm} BPM ／ ${entry.offset.toFixed(2)} 秒</option>`).join('')}
   </select></label><p id="fileTimingLabel" class="muted"></p>`:''}
   <label class="field">楽譜の始まり（秒）<input id="audioOffset" type="number" min="0" max="7200" step="0.01" value="${audioOffset}"></label>
   <label class="inline-label"><input id="includeIntro" type="checkbox" ${includeIntro?'checked':''}>前奏を最初からきく</label>
   <label class="field">楽譜のテンポ（BPM）<input id="syncBpm" type="number" min="30" max="240" step="0.1" value="${bpmOverride||scoreFor(activeId).bpm}"></label>`;
  $('#audioFileName').textContent=audioFilename||'ファイルは端末内で再生します。';
  if ($('#fileTimingSource')) {
   $('#fileTimingSource').value=timing.choice;
   $('#fileTimingLabel').textContent=timing.selected?'使用中：'+timing.selected.name+'。同じ録音ファイルを選んでください。':'使用中：この曲のファイル用の設定。';
   $('#fileTimingSource').onchange=event=>{
    state.settings.fileTimingChoices??={};
    state.settings.fileTimingChoices[activeId]=event.target.value;
    save();loadTiming();renderAudioOptions();setupEngine();
   };
  }
  $('#audioFile').onchange=event=>{
   const file=event.target.files[0];
   if (!file) return;
   stopPractice();
   if (audioUrl) URL.revokeObjectURL(audioUrl);
   audioUrl=URL.createObjectURL(file);
   audioFilename=file.name;
   audio.src=audioUrl;
   audio.load();
   $('#audioFileName').textContent=audioFilename;
   setupEngine();updateAudioStatus();
  };
  $('#audioOffset').onchange=event=>{
   audioOffset=Math.min(7200,Math.max(0,Number(event.target.value)||0));
   persistTiming();setupEngine();
  };
  $('#includeIntro').onchange=event=>{
   includeIntro=event.target.checked;
   persistTiming();setupEngine();
  };
  $('#syncBpm').onchange=event=>{
   bpmOverride=Math.min(240,Math.max(30,Number(event.target.value)||scoreFor(activeId).bpm));
   persistTiming();setupEngine();
  };
 }
 updateAudioStatus();
}

let audioOffset=0, bpmOverride=null, includeIntro=true, playbackEpoch=0, practiceFresh=true, introGate=null;
const guidePlayed=new Set(),guideSounds=new Set();
let activeTimingKey='';
function loadTiming(){
 const {key,entry:saved}=resolveTiming(state.settings,activeId,sourceType);
 activeTimingKey=key;
 bpmOverride=Number.isFinite(saved?.bpm)?Math.min(240,Math.max(30,saved.bpm)):null;
 audioOffset=Number.isFinite(saved?.offset)?Math.min(7200,Math.max(0,saved.offset)):0;
 includeIntro=saved?.includeIntro!==false;
}
function persistTiming(){
 state.settings.timings??={};
 state.settings.timings[activeTimingKey]={bpm:bpmOverride||scoreFor(activeId).bpm,offset:audioOffset,includeIntro,method:'manual'};
 save();
}
function audioTiming(){
 return {offset:audioOffset,bpm:bpmOverride||scoreFor(activeId).bpm,startBeat:range==='all'?0:Number(range)};
}
function advancePractice(dt){
 if (!engine?.running) return;
 if (introGate!==null && engine.beat<introGate) {
  engine.advanceTo(Math.min(introGate,engine.beat+Math.max(0,Math.min(dt,.1))*engine.rate));
 } else if (sourceType==='file' && audioPlaying) {
  engine.advanceTo(beatAtMediaTime(audio.currentTime,audioTiming()));
 } else {
  engine.update(dt);
 }
}
function updateAudioStatus(){
 const status=$('#audioStatus');
 if (!status) return;
 if (state.settings.input==='mic') status.textContent='マイク中は音源を流しません。';
 else if (sourceType==='file') status.textContent=audioFilename?'練習と音源の再生・停止が連動します。':'端末の音源ファイルを選んでください。';
 else if (sourceType==='guide') status.textContent='譜面の音を端末で鳴らします。';
 else status.textContent='ピアノの音をよくきいてね。';
}

let startingPractice=false;
async function togglePlay(){
 if (engine?.running) {stopPractice();return;}
 if (startingPractice) return;
 startingPractice=true;
 const requestedId=activeId;
 try {
  if (!engine || engine.finished) setupEngine();
  notationPreview=null;
  notationRendered='';
  if (state.settings.input==='midi'&&!connected&&!midi) await connectInput();
  if (requestedId!==activeId || page!=='practice') return;
  if (state.settings.input!=='touch'&&!connected) return toast(inputMessage||'ピアノの入力を接続してください。');
  if (state.settings.input==='mic'&&engine.events.some(event=>event.notes.length>1)) return toast('和音にはUSB MIDIか画面のけんばんを使ってください。');
  if (!engine.events.some(event=>event.notes.length)) return toast('弾く音があるパートを選んでください。');
  if (sourceType==='file'&&!audioUrl) return toast('音源ファイルを選んでください。');
  getContext();
  const epoch=playbackEpoch;
  if (sourceType==='file'&&state.settings.input!=='mic') {
   const cue=playbackStart({beat:engine.beat,...audioTiming(),includeIntro,fresh:practiceFresh});
   if (practiceFresh) {
    introGate=cue.beat;
    engine.beat=Math.min(cue.beat,includeIntro&&range==='all'?-engine.rate:-4);
    practiceFresh=false;
   }
   if (introGate===null||engine.beat>=introGate) {
    try {
     await playLocalAudio(cue.time,epoch);
     if (epoch!==playbackEpoch) return;
     engine.beat=cue.beat;
     introGate=null;
    } catch(error) {
     if (epoch===playbackEpoch) audioFailed(error);
     return;
    }
   }
  }
  engine.start();
  lastTick=performance.now();
  if ($('#play')) $('#play').textContent='Ⅱ おやすみ';
 } finally { startingPractice=false; }
}

function stopPractice(){
 playbackEpoch++;
 for (const sound of guideSounds) {
  try {sound.stop();} catch {}
 }
 guideSounds.clear();
 engine?.pause();
 audio.pause();
 audioPlaying=false;
 if ($('#play')) $('#play').textContent='▶ はじめる';
}

let audioPending=false;
async function playLocalAudio(time,epoch) {
 audioPending=true;
 try {
  audio.currentTime=Math.min(time,Number.isFinite(audio.duration)?audio.duration:time);
  audio.playbackRate=speed;
  await audio.play();
  if (epoch!==playbackEpoch) {audio.pause();return;}
  audioPlaying=true;
 } finally {audioPending=false;}
}
function audioFailed(error) {
 stopPractice();
 practiceFresh=true;
 toast(error.name==='NotAllowedError'?'音源の再生が許可されませんでした。音源なしやガイドで練習できます。':'音源を再生できません。ファイルの形式を確認してください。');
}
function syncAudio(){
 if (!engine?.running||state.settings.input==='mic'||sourceType!=='file'||audioPending) return;
 if (introGate!==null&&engine.beat<introGate) return;
 if (engine.waiting) {
  audio.pause();
  audioPlaying=false;
 } else if (!audioPlaying) {
  const epoch=playbackEpoch;
  introGate=null;
  playLocalAudio(mediaTimeAtBeat(engine.beat,audioTiming()),epoch).catch(error=>{
   if (epoch===playbackEpoch) audioFailed(error);
  });
 }
}

let keyboardGeometry=new Map(),keyboardLow=60,keyboardHigh=72;
function setupEngine(){stopPractice();const s=filteredScore();engine=new PracticeEngine(s.events,{mode:practiceMode,bpm:s.bpm,speed,rhythmOnly:!!s.rhythmOnly,onHit:(note)=>{const key=$(`[data-note="${note}"]`);key?.classList.add('correct');setTimeout(()=>key?.classList.remove('correct'),230);feedbackText=s.rhythmOnly?'リズムがとれたね！':practiceMode==='score'?'音がとれたよ。つぎも楽譜を見よう。':['いいね、その音！','そうそう！','星を みつけたね！'][Math.floor(Math.random()*3)];feedbackUntil=performance.now()+900;},onFinish:finishPractice});engine.practiceScore=s;updateTempoCaption();completedOnce=false;practiceFresh=true;introGate=null;lastMetronome=-10;guidePlayed.clear();notationModel=practiceMode==='score'?prepareNotation(s):null;notationRendered='';notationPreview=null;currentStaff=-1;buildKeyboard(s.events);renderStaff();lastTick=performance.now();resizeObserver?.disconnect();resizeObserver=new ResizeObserver(()=>{drawSky();renderStaff();});resizeObserver.observe(practiceMode==='score'?$('#scoreArea'):$('#sky'));cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);}
function buildKeyboard(events){const ns=events.flatMap(e=>e.notes);const min=ns.length?Math.min(...ns):60,max=ns.length?Math.max(...ns):72;keyboardLow=Math.max(36,min-1);while([1,3,6,8,10].includes(keyboardLow%12))keyboardLow--;keyboardHigh=Math.min(96,Math.max(keyboardLow+12,max+1));while([1,3,6,8,10].includes(keyboardHigh%12))keyboardHigh++;const whites=[];for(let n=keyboardLow;n<=keyboardHigh;n++)if(![1,3,6,8,10].includes(n%12))whites.push(n);const w=100/whites.length;keyboardGeometry=new Map();let html='';for(let n=keyboardLow;n<=keyboardHigh;n++){const black=[1,3,6,8,10].includes(n%12);const index=whites.filter(x=>x<n).length;const left=black?index*w-w*.29:index*w;const width=black?w*.58:w;keyboardGeometry.set(n,{center:left+width/2,left,width,black});html+=`<button class="pkey ${black?'black':'white'}" data-note="${n}" style="left:${left}%;width:${width}%" aria-label="${displayNoteFull(n)}"><span>${labelsVisible()?displayNote(n):''}</span><small>${n===60?'まんなかのド':''}</small></button>`;}$('#keyboard').innerHTML=html;$$('.pkey').forEach(k=>{k.onpointerdown=e=>{if(state.settings.input!=='touch')return;e.preventDefault();k.setPointerCapture(e.pointerId);pointerNotes.set(e.pointerId,+k.dataset.note);noteOn(+k.dataset.note,'touch');};k.onpointerup=k.onpointercancel=k.onlostpointercapture=e=>{const n=pointerNotes.get(e.pointerId);if(n===undefined)return;pointerNotes.delete(e.pointerId);if(![...pointerNotes.values()].includes(n))noteOff(n);};});}
function getContext(){if(!context)context=new (window.AudioContext||window.webkitAudioContext)();context.resume().catch(()=>{});return context;}
function tone(n,duration=.7,volume=.1){if(state.settings.input==='mic')return;try{const c=getContext(),o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=440*2**((n-69)/12);g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(volume,c.currentTime+.012);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+duration);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+duration+.05);return o;}catch{}}
function noteOn(note,source='midi'){if(held.has(note))return;held.add(note);heard=displayNoteFull(note);if($('#heard'))$('#heard').textContent=heard;if($('#heardPractice'))$('#heardPractice').textContent='ひいた音：'+heard;$(`[data-note="${note}"]`)?.classList.add('pressed');if(source==='touch'&&state.settings.input!=='mic'){const o=tone(note);if(o)notesPlaying.set(note,o);}if(page==='practice'){const ok=engine?.input(note);if(engine?.running&&!ok&&engine.beat>=0){feedbackText='だいじょうぶ。つぎの音を みてみよう。';feedbackUntil=performance.now()+1100;}renderStaff();}else if(page==='quiz'&&quiz?.kind==='ear')quizAnswer(note);}
function noteOff(n){held.delete(n);$(`[data-note="${n}"]`)?.classList.remove('pressed');try{notesPlaying.get(n)?.stop();}catch{}notesPlaying.delete(n);}
const keyNotes={a:60,w:61,s:62,e:63,d:64,f:65,t:66,g:67,y:68,h:69,u:70,j:71,k:72};
document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.repeat||state.settings.input!=='touch')return;if(page==='quiz'&&quiz?.kind==='rhythm'&&e.code==='Space'){e.preventDefault();rhythmTap();return;}const n=keyNotes[e.key.toLowerCase()];if(n&&['practice','quiz'].includes(page)){e.preventDefault();noteOn(n,'touch');}});document.addEventListener('keyup',e=>{const n=keyNotes[e.key.toLowerCase()];if(n)noteOff(n);});window.addEventListener('blur',()=>{midi?.releaseAll();pointerNotes.clear();[...held].forEach(noteOff);});
function updateInputStatus(){
 if ($('#inputStatus')) $('#inputStatus').textContent=inputMessage;
 if ($('#inputSettings')) $('#inputSettings').textContent=connected?'🎹 入力せつぞく中':'🎹 ピアノをつなぐ';
}
async function connectInput(){
 disconnectInput();
 const epoch=inputEpoch;
 try {
  const mode=state.settings.input;
  if (mode==='touch') {
   inputMessage='画面のけんばんで練習できます。';
  } else if (mode==='midi') {
   if (!navigator.requestMIDIAccess) throw Error('Web MIDIが使えません。ChromeのHTTPS版を開いてください。');
   midi=new MidiInput({
    requestAccess:options=>navigator.requestMIDIAccess(options),
    noteOn,noteOff,
    onPorts:ports=>{
     const wasConnected=connected;
     connected=ports.length>0;
     if (wasConnected&&!connected) stopPractice();
     inputMessage=connected?'MIDI接続中：'+ports.map(port=>port.name||'電子ピアノ').join('、'):'ピアノが見つかりません。電源とUSBケーブルを確認してください。';
     updateTop();updateInputStatus();
    }
   });
   inputMessage='ピアノを探しています…';
   updateInputStatus();
   await midi.open();
   if (epoch!==inputEpoch) return;
  } else {
   await connectMicrophone(epoch);
  }
  if (epoch!==inputEpoch) return;
  updateTop();updateInputStatus();
 } catch(error) {
  if (epoch!==inputEpoch) return;
  disconnectInput();
  inputMessage=['NotAllowedError','SecurityError'].includes(error.name)
   ?'接続が許可されませんでした。Chromeのサイト設定と保護者の設定を確認してください。'
   :error.message;
  updateTop();updateInputStatus();
 }
}

function disconnectInput(){
 stopPractice();
 inputEpoch++;
 cancelAnimationFrame(micFrame);
 if (mic) {
  mic.stream.getTracks().forEach(track=>track.stop());
  mic.source.disconnect();
  mic=null;
 }
 midi?.close();
 midi=null;
 pointerNotes.clear();
 for (const note of held) noteOff(note);
 connected=false;
 inputMessage='入力を切断しました。';
 updateTop();updateInputStatus();
}
function connectFromPractice(){
 if (state.settings.input==='midi'&&!connected) {
  connectInput().then(()=>{if(!connected&&page==='practice') toast(inputMessage);});
 } else navigate('settings');
}

async function connectMicrophone(epoch){if(!navigator.mediaDevices?.getUserMedia)throw Error('このブラウザーではマイクを利用できません。HTTPSまたはlocalhostで開いてください。');audio.pause();sourceType='none';const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});if(epoch!==inputEpoch){stream.getTracks().forEach(t=>t.stop());return;}const c=getContext(),source=c.createMediaStreamSource(stream),analyser=c.createAnalyser();analyser.fftSize=4096;source.connect(analyser);mic={stream,source,analyser};const buffer=new Float32Array(4096);let candidate=null,stable=0,silence=0,last=0,heldMic=null;function listen(now){if(epoch!==inputEpoch)return;if(now-last>35){last=now;analyser.getFloatTimeDomainData(buffer);const r=detectPitch(buffer,c.sampleRate,.012);if(r.note===null){stable=0;candidate=null;if(++silence>=3){if(heldMic!==null)noteOff(heldMic);heldMic=null;}}else{silence=0;stable=candidate===r.note?stable+1:1;candidate=r.note;if(stable>=2&&heldMic!==candidate){if(heldMic!==null)noteOff(heldMic);heldMic=candidate;noteOn(candidate,'mic');}}}micFrame=requestAnimationFrame(listen);}micFrame=requestAnimationFrame(listen);stream.getAudioTracks().forEach(t=>t.onended=()=>{if(epoch===inputEpoch){disconnectInput();toast('マイクが切れました。再接続してください。');}});connected=true;inputMessage='マイク接続中。1音ずつ、音を切って弾いてください。和音は判定できません。';
}
function tick(now){const dt=(now-lastTick)/1000;lastTick=now;if(page!=='practice')return;advancePractice(dt,now);if(engine?.running){const b=Math.floor(engine.beat);if(b!==lastMetronome){lastMetronome=b;if(state.settings.input!=='mic'&&(b<0&&(sourceType!=='file'||introGate!==null&&engine.beat<introGate)||practiceMode==='score'&&state.settings.scoreMetronome))tone(b<0?84:76,.06,.035);}if(sourceType==='guide'&&state.settings.input!=='mic'&&engine.beat>=0){engine.events.forEach((e,i)=>{if(e.beat>engine.beat||guidePlayed.has(i))return;guidePlayed.add(i);for(const n of e.notes){const sound=scoreFor(activeId).rhythmOnly?tone(76,.06,.045):tone(n,Math.min(5,(e.noteDurations?.[n]??e.duration)/engine.rate),.045);if(sound){guideSounds.add(sound);sound.onended=()=>guideSounds.delete(sound);}}});}syncAudio();}drawSky();updatePracticeUI(now);raf=requestAnimationFrame(tick);}
function updatePracticeUI(now){if(!engine||!$('#hitCount'))return;$('#hitCount').textContent=engine.result().hits;$('#progress').style.width=Math.max(0,Math.min(100,engine.beat/engine.end*100))+'%';const i=engine.expected,e=engine.events[i];$('#position').textContent=engine.beat<0&&['yamaha','file'].includes(sourceType)?`前奏をきこう · あと ${Math.ceil(-engine.beat/engine.rate)} 秒`:engine.beat<0?`${Math.ceil(-engine.beat)} · いっしょに かぞえよう`:`${Math.min(Math.floor(engine.beat/engine.practiceScore.meter)+1,Math.ceil(engine.end/engine.practiceScore.meter))} 小節 / ${Math.ceil(engine.end/engine.practiceScore.meter)} 小節`;
 const feedback=engine.beat<0&&engine.running?(['yamaha','file'].includes(sourceType)?'前奏をきいて、星をまとう。':'いち、に、さん、し。'):engine.waiting?'この音を ひいたら、つぎへすすむよ。':now<feedbackUntil?feedbackText:engine.running?'いいペース。音を きいてみよう。':'じゅんびができたら、はじめるをおしてね。';if(practiceMode==='score'){updateNotationPlayback(now);return;}if($('#gameFeedback').textContent!==feedback)$('#gameFeedback').textContent=feedback;
 $('#nextNote').textContent=e?(scoreFor(activeId).rhythmOnly?'好きな鍵盤':state.settings.labels?e.notes.map(displayNote).join('・'):'♪'):'おしまい';$('#fingerNote').textContent=e&&state.settings.fingers&&e.fingers?.length?`${engine.practiceScore.hand} · ゆび ${e.fingers.join('・')}`:'';
 $$('.pkey').forEach(k=>k.classList.toggle('target',!!e&&!scoreFor(activeId).rhythmOnly&&e.notes.includes(+k.dataset.note)));const idx=i<0?engine.events.length-1:i;if(currentStaff!==idx){currentStaff=idx;renderStaff();}}
let currentStaff=-1;
let notationModel=null,notationRendered='',notationPreview=null,notationActiveSystem=-1;
function partCaption(score){
 return score.middleEvents?({right:'① 上のパート',middle:'② 真ん中のパート',left:'③ 下のパート',all:'①と③'}[part]):score.hand;
}
function updateTempoCaption(){
 if(page!=='practice')return;const score=scoreFor(activeId);
 const caption=$('.practice-head p');if(caption)caption.textContent=`${score.source} · ${bpmOverride||score.bpm} BPM · ${partCaption(score)}`;
 for(const id of ['scoreBpm','syncBpm'])if($('#'+id))$('#'+id).value=bpmOverride||score.bpm;
}
function setupNotationUI(){
 $('.practice-layout').classList.add('notation-mode');
 $('#pageLabel').textContent='楽譜でひく・採点';
 $('.score-panel').innerHTML=`<div class="notation-heading"><div><span class="eyebrow">READ THE MUSIC</span><h2>楽譜で、ひいてみよう。</h2></div><label class="inline-label"><input id="showLabels" type="checkbox" ${state.settings.scoreLabels?'checked':''}>ドレミのヒント</label></div><div class="notation-pages"><button id="scorePrev" aria-label="楽譜の前のページ">←</button><span id="scorePageLabel">1 / 1</span><button id="scoreNext" aria-label="楽譜の次のページ">→</button><span>演奏中は自動でつぎへ</span></div><div id="scoreArea" class="reading-score"></div><div class="notation-legend"><span><i class="gold"></i>いま弾くところ</span><span><i class="green"></i>ひけた音</span><span><i class="rose"></i>弾けなかった音</span></div>`;
 $('.game').innerHTML=`<div class="game-meta"><span id="position">4つ かぞえたら、はじめよう。</span><span>ひけた音 <b id="hitCount">0</b></span></div><div id="gameFeedback" class="reading-feedback" role="status">金色の線に合わせて、楽譜を左から右へたどろう。</div><div class="game-progress"><i id="progress"></i></div><details class="score-keyboard" ${state.settings.input==='touch'?'open':''}><summary>画面の鍵盤でためす</summary><div id="keyboard" class="keyboard" aria-label="ピアノの鍵盤"></div></details>`;
 $('.game-help').innerHTML='<span>音源なしでも同じように採点できます。</span><span>タイでつながった音は弾き直しません。</span>';
 $('#modeHelp').textContent='金色の線は拍に合わせて進みます。まちがえても止まらず、さいごまでひこう。楽譜は練習用に組み直しています。強弱・指使い・スラーは教科書も見て確かめてね。';
 $('.now-card').innerHTML=`<span class="eyebrow">YOUR PERFORMANCE</span><h3>いまの演奏</h3><div id="nextNote" class="now-note">0 / 0</div><div id="fingerNote" class="finger-note">さいごに点数が出るよ。</div><p id="heardPractice">ひいた音：${esc(heard)}</p><button id="inputSettings">🎹 ${connected?'入力せつぞく中':'ピアノをつなぐ'}</button>`;
 const tempo=document.createElement('label');tempo.className='field';tempo.innerHTML=`テンポ<input id="scoreBpm" type="number" min="30" max="240" step="0.1" value="${bpmOverride||scoreFor(activeId).bpm}">`;
 $('.game-toolbar').insertBefore(tempo,$('#fullScreen'));
 $('#scoreBpm').onchange=e=>{stopPractice();bpmOverride=Math.max(30,Math.min(240,+e.target.value||80));e.target.value=bpmOverride;persistTiming();updateTempoCaption();setupEngine();};
 const click=document.createElement('label');click.className='inline-label score-click';click.innerHTML=`<input id="scoreClick" type="checkbox" ${state.settings.scoreMetronome?'checked':''}>拍の音をつける`;
 $('.notation-pages').after(click);$('#scoreClick').onchange=e=>{state.settings.scoreMetronome=e.target.checked;save();};
 for(const [id,delta] of [['scorePrev',-1],['scoreNext',1]])$('#'+id).onclick=()=>{if(engine?.running)return;const info=notationPage(notationModel,engine.beat,$('#scoreArea').clientWidth,notationPreview);notationPreview=info.page+delta;notationRendered='';renderScoreReading();updateNotationPlayback(performance.now());};
}
function renderScoreReading(){
 if(!notationModel||!$('#scoreArea'))return;
 if(!notationModel.voices.length){$('#scoreArea').innerHTML='<p class="empty">このパートには弾く音がありません。別のパートを選んでね。</p>';return;}
 const info=notationPage(notationModel,engine.beat,$('#scoreArea').clientWidth,notationPreview),key=`${info.page}:${info.width}:${!!state.settings.scoreLabels}`;
 if(key!==notationRendered){notationRendered=key;$('#scoreArea').innerHTML=renderNotation(notationModel,info,{labels:!!state.settings.scoreLabels});notationActiveSystem=-1;}
 $('#scorePageLabel').textContent=`${info.page+1} / ${info.pageCount}`;
 $('#scorePrev').disabled=engine.running||info.page===0;$('#scoreNext').disabled=engine.running||info.page>=info.pageCount-1;
 $('#scoreArea').dataset.page=info.page;
}
function updateNotationPlayback(now){
 renderScoreReading();
 const beat=engine.beat,result=engine.result();$('#scoreArea').dataset.beat=beat.toFixed(3);
 $('#nextNote').textContent=`${result.hits} / ${result.total}`;
 $('#fingerNote').textContent=engine.running?'楽譜を見て、拍に合わせよう。':'さいごに100点満点で採点するよ。';
 const feedback=beat<0&&engine.running?`${Math.ceil(-beat)} · いっしょに かぞえよう`:now<feedbackUntil?feedbackText:engine.running?'金色の線に合わせて、つぎの音へ。':'じゅんびができたら、はじめるをおしてね。';
 if($('#gameFeedback').textContent!==feedback)$('#gameFeedback').textContent=feedback;
 $$('.pkey').forEach(key=>key.classList.remove('target'));
 $$('.notation-note').forEach(note=>{const index=+note.dataset.event,hit=engine.hits.get(index)?.has(+note.dataset.pitch);note.classList.toggle('correct',!!hit);note.classList.toggle('missed',!hit&&engine.missed.has(index));note.classList.toggle('current',beat>=+note.dataset.noteStart-1e-6&&beat<+note.dataset.noteEnd-1e-6);});
 $$('.notation-system').forEach((svg,index)=>{
  const active=beat>=+svg.dataset.systemStart&&beat<+svg.dataset.systemEnd,playhead=svg.querySelector('[data-playhead]');playhead.style.display=active?'':'none';
  if(!active)return;
  const maps=[...svg.querySelectorAll('.beat-map')],map=maps.find(m=>beat<+m.dataset.to)||maps.at(-1);
  if(map){const x=+map.getAttribute('x')+(+map.getAttribute('width'))*(beat-(+map.dataset.from))/((+map.dataset.to)-(+map.dataset.from));playhead.setAttribute('transform',`translate(${x} 0)`);}
  if(notationActiveSystem!==index){notationActiveSystem=index;if(engine.running)svg.scrollIntoView({block:'nearest',inline:'nearest'});}
 });
}
function staffSvg(events,selected=0,labels=true,clef='treble'){const width=Math.max(290,Math.min(640,($('#scoreArea')||$('#quizScore'))?.clientWidth||640)),left=58,top=30,spacing=12,bottom=top+spacing*4;const shown=events.slice(0,8);const step=(width-left-24)/Math.max(4,shown.length);const noteY=n=>{const natural=[0,0,1,1,2,3,3,4,4,5,5,6][n%12]+Math.floor(n/12)*7+(flatSpelling(n)&&[1,3,6,8,10].includes(n%12)?1:0);const base=clef==='bass'?4+3*7:2+5*7;return bottom-(natural-base)*6;};let svg=`<svg class="score-svg" viewBox="0 0 ${width} 145" role="img" aria-label="五線譜。いま弾く音を金色で表示。">`;for(let l=0;l<5;l++)svg+=`<line x1="15" y1="${top+l*spacing}" x2="${width-15}" y2="${top+l*spacing}" stroke="#c8d0c0" stroke-width="1"/>`;svg+=`<text x="15" y="${clef==='bass'?61:80}" font-family="Georgia,serif" font-size="${clef==='bass'?48:68}" fill="#64775e">${clef==='bass'?'𝄢':'𝄞'}</text>`;
 shown.forEach((e,i)=>{const x=left+i*step+12,fill=i===selected?'#ba9446':'#3c534a';if(i===selected)svg+=`<rect x="${x-20}" y="9" width="41" height="112" rx="10" fill="#f6eed8" opacity=".7"/>`;if(e.continuation){svg+=`<text x="${x}" y="58" text-anchor="middle" font-size="12" fill="#a4ad9e">─</text>`;return;}if(!e.notes.length){svg+=`<text x="${x-7}" y="57" font-size="25" fill="${fill}">𝄽</text>`;return;}e.notes.forEach(n=>{const y=noteY(n),duration=e.noteDurations?.[n]??e.duration;if(y>bottom)for(let ly=bottom+12;ly<=y+2;ly+=12)svg+=`<line x1="${x-12}" y1="${ly}" x2="${x+12}" y2="${ly}" stroke="${fill}"/>`;if(y<top)for(let ly=top-12;ly>=y-2;ly-=12)svg+=`<line x1="${x-12}" y1="${ly}" x2="${x+12}" y2="${ly}" stroke="${fill}"/>`;svg+=`<ellipse cx="${x}" cy="${y}" rx="8" ry="5.7" transform="rotate(-18 ${x} ${y})" fill="${duration>=2?'#fff':fill}" stroke="${fill}" stroke-width="2"/>`;if(duration<4)svg+=`<line x1="${x+7}" y1="${y}" x2="${x+7}" y2="${y-29}" stroke="${fill}" stroke-width="2"/>`;if(duration<1)svg+=`<path d="M${x+7} ${y-29}q15 10 3 21" stroke="${fill}" fill="none" stroke-width="2"/>`;if([1,3,6,8,10].includes(n%12))svg+=`<text x="${x-23}" y="${y+5}" font-size="20" fill="${fill}">${flatSpelling(n)?'♭':'♯'}</text>`;});if(labels)svg+=`<text x="${x}" y="130" text-anchor="middle" font-size="12" fill="${fill}">${e.notes.map(displayNote).join('・')}</text>`;});return svg+'</svg>';}
function renderStaff(){
 if(!$('#scoreArea')||!engine)return;
 if(practiceMode==='score'){renderScoreReading();return;}
 const idx=Math.max(0,engine.expected),count=$('#scoreArea').clientWidth<450?4:8,start=Math.floor(idx/count)*count,shown=engine.events.slice(start,start+count);
 if(scoreFor(activeId).rhythmOnly){const width=480,step=width/Math.max(4,shown.length);let svg=`<svg class="score-svg" viewBox="0 0 ${width} 100" role="img" aria-label="音の高さのないリズム譜"><line x1="10" y1="53" x2="470" y2="53" stroke="#a4ad9e"/>`;shown.forEach((e,i)=>{const x=step*i+step/2;if(i===idx-start)svg+=`<rect x="${x-20}" y="8" width="40" height="82" rx="9" fill="#f6eed8"/>`;if(e.notes.length)svg+=`<path d="M${x-6} 47l12 12m0-12l-12 12M${x+6} 53v-29" stroke="#3c534a" stroke-width="2" fill="none"/>`;});$('#scoreArea').innerHTML=svg+'</svg>';return;}
 const left=voiceEvents(engine.events,'left'),right=voiceEvents(engine.events,'right');
 const leftNotes=left.flatMap(e=>e.notes),rightNotes=right.flatMap(e=>e.notes),hasLeft=leftNotes.length>0,hasRight=rightNotes.length>0;
 const leftClef=scoreFor(activeId).leftClef||(leftNotes.length&&leftNotes.reduce((a,n)=>a+n,0)/leftNotes.length>=60?'treble':'bass');
 if(hasLeft&&hasRight&&part==='all'){$('.practice-layout').classList.add('has-grand');$('#scoreArea').innerHTML='<div class="grand-staff">'+staffSvg(right.slice(start,start+count),idx-start,state.settings.labels,'treble')+staffSvg(left.slice(start,start+count),idx-start,state.settings.labels,leftClef)+'</div>';}
 else{$('.practice-layout').classList.remove('has-grand');$('#scoreArea').innerHTML=staffSvg(shown,idx-start,state.settings.labels,part==='left'||!hasRight?leftClef:'treble');}
}

function drawSky(){const canvas=$('#sky');if(!canvas||!engine)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(rect.width*dpr)||canvas.height!==Math.round(rect.height*dpr)){canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);}const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);const w=rect.width,h=rect.height;c.clearRect(0,0,w,h);for(let i=0;i<28;i++){c.globalAlpha=.12+(i%4)*.04;c.fillStyle='#e0ead5';c.beginPath();c.arc((i*97+19)%w,(i*61+7)%h,1,0,Math.PI*2);c.fill();}c.globalAlpha=1;for(const g of keyboardGeometry.values()){if(!g.black){c.strokeStyle='#cae4cb0b';c.beginPath();c.moveTo(g.left/100*w,0);c.lineTo(g.left/100*w,h);c.stroke();}}const beat=engine.beat,line=h-13,px=48;engine.events.forEach((e,i)=>{const delta=e.beat-beat;if(delta>7||delta<-.8)return;const y=line-delta*px;e.notes.forEach(n=>{if(engine.hits.get(i)?.has(n))return;const g=keyboardGeometry.get(n);if(!g)return;const x=scoreFor(activeId).rhythmOnly?w/2:g.center/100*w;const color=engine.missed.has(i)?'#7e9695':notesForPart(e,'left').includes(n)?'#a9d8cb':'#f3d584';const length=Math.max(0,(e.noteDurations?.[n]??e.duration)*px-20);c.fillStyle=color+'45';c.beginPath();c.roundRect(x-6,y-length,12,length+2,6);c.fill();c.fillStyle=color;c.shadowColor=color;c.shadowBlur=engine.waiting?15:4;c.beginPath();for(let j=0;j<10;j++){const a=-Math.PI/2+j*Math.PI/5,r=j%2===0?13:6;const xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;if(!j)c.moveTo(xx,yy);else c.lineTo(xx,yy);}c.closePath();c.fill();c.shadowBlur=0;});});}
function finishPractice(result){
 if(completedOnce)return;
 completedOnce=true;
 stopPractice();
 const waiting=practiceMode==='wait';
 const rhythmOnly=!!scoreFor(activeId).rhythmOnly;
 const earned=!waiting&&result.accuracy>=85?2:1;
 const points=waiting?result.pitchScore:result.score;
 const pitchLabel=rhythmOnly?'リズムの正確さ':'音の正確さ';
 const timingMetric=waiting?'':`<span><b>${result.timingScore}<small>点</small></b>タイミング</span>`;
 const timingDetail=waiting?'':`　・　早め ${result.early}　・　遅め ${result.late}`;
 const explanation=waiting
  ? '「まつ」では正しく押せた割合を採点します。ちがう鍵盤や余分な入力は減点し、タイミングは採点しません。'
  : `総合点は${pitchLabel}70％とタイミング30％です。余分に押した音があると正確さの点が下がります。タイミングは拍からのずれで計算し、弾けなかった音は0点です。`;
 const next=waiting?'できたら「星で とおす・採点」でタイミングも練習しよう。'
  :points>=85?'いいリズムで、さいごまでひけたね。':'つぎは、すこしゆっくりで拍をそろえてみよう。';
 record('piano',titleOf(activeId),{...result,id:activeId,mode:practiceMode,input:state.settings.input,stars:earned,speed,range,part,audioSource:sourceType,...(assignedScore?{ensemble:true}:{})});
 $('#resultTitle').textContent=points>=85?'きょうも、できたね！':'さいごまで、がんばったね！';
 $('#resultBody').innerHTML=`<p>${esc(child())}の「${esc(titleOf(activeId))}」${assignedScore?' · 左手の和音のみ担当音に変更':''}</p>
  <div class="performance-score"><b>${points}</b><span> / 100 点</span></div>
  <div class="result-metrics"><span><b>${result.pitchScore}<small>点</small></b>${pitchLabel}</span>${timingMetric}</div>
  <p class="performance-detail">ひけた音 ${result.hits} / ${result.total}　・　弾けなかった音 ${result.missed}<br>余分な音 ${result.wrong}${timingDetail}</p>
  <p>＋${earned} ✦　${next}</p>
  <details class="score-explanation"><summary>点数の見方</summary><p>${rhythmOnly?'好きな鍵盤を押すリズム練習です。':''}${explanation}長さ・強弱・指使いは採点に含みません。</p></details>`;
 $('#result').showModal();
}
$('#resultAgain').onclick=()=>{$('#result').close();if(page==='practice')setupEngine();else startQuiz(quiz?.kind||'reading');};$('#resultClose').onclick=()=>{$('#result').close();navigate('home');};
function cancelQuiz(){quizTimers.forEach(clearTimeout);quizTimers=[];quiz=null;}
function startQuiz(kind){stopPractice();cancelQuiz();quiz={kind,round:0,correct:0,answer:null,busy:false,clef:'treble',notes:[]};page='quiz';renderQuiz();}
function renderQuiz(){if(!quiz)return;const titles={reading:'このおんぷ、なあに？',ear:'おなじ音を、さがしてね。',rhythm:'ポン、ポン。リズムであるこう。'};$('#main').innerHTML=`<div class="practice-head"><button id="quizBack">←</button><h1>${titles[quiz.kind]}</h1></div><section class="card quiz"><span class="eyebrow" id="quizCount">${quiz.round+1} / 5 · ${esc(child())}</span>${quiz.kind==='reading'?'<div class="tabs" style="justify-content:center"><button id="treble">ト音記号</button><button id="bass">ヘ音記号</button></div><div id="quizScore"></div><div class="quiz-answers" id="quizAnswers"></div>':quiz.kind==='ear'?'<p>きこえた音を、下のけんばんで まねしてみよう。</p><button id="listen" class="primary">♫ もういちど きく</button><div id="keyboard" class="keyboard" style="margin:30px 0 20px"></div>':'<p id="rhythmIntro">4つの音をきいたら、同じ速さで4回たたこう。</p><button id="rhythmStart" class="primary">♫ おてほんを きく</button><div style="margin:25px 0"><button id="rhythmPad" class="rhythm-pad" disabled>ポン！</button></div>'}<p id="quizStatus" class="quiz-status" role="status">じゅんびは いいかな。</p></section>`;$('#quizBack').onclick=()=>navigate('learn');if(quiz.kind==='reading'){$('#treble').onclick=()=>{quiz.clef='treble';newQuestion();};$('#bass').onclick=()=>{quiz.clef='bass';newQuestion();};}if(quiz.kind==='ear'){buildKeyboard([{notes:[60,62,64,65,67,69,71,72]}]);$('#listen').onclick=()=>tone(quiz.answer,.8,.12);}if(quiz.kind==='rhythm'){$('#rhythmStart').onclick=rhythmExample;$('#rhythmPad').onclick=rhythmTap;}newQuestion();}
function newQuestion(){if(!quiz)return;quiz.busy=false;quiz.answer=(quiz.clef==='bass'?[48,50,52,53,55]:[60,62,64,65,67])[Math.floor(Math.random()*5)];if($('#quizCount'))$('#quizCount').textContent=`${quiz.round+1} / 5 · ${child()}`;if(quiz.kind==='reading'){$('#quizScore').innerHTML=staffSvg([{notes:[quiz.answer],duration:1}],-1,false,quiz.clef);$('#quizAnswers').innerHTML=['ド','レ','ミ','ファ','ソ'].map((n,i)=>`<button data-answer="${i}">${n}</button>`).join('');$$('[data-answer]').forEach(b=>b.onclick=()=>quizAnswer((quiz.clef==='bass'?[48,50,52,53,55]:[60,62,64,65,67])[+b.dataset.answer]));}else if(quiz.kind==='ear'){if(state.settings.input==='mic'){$('#quizStatus').textContent='耳の練習は画面入力またはMIDIで使ってください。';return;}quizTimers.push(setTimeout(()=>{if(quiz?.kind==='ear')tone(quiz.answer,.8,.12);},300));}}
function quizAnswer(n){if(!quiz||quiz.busy)return;const ok=n===quiz.answer;if(!ok){$('#quizStatus').textContent='もういちど、よく みて・きいてみよう。';return;}quiz.correct++;quiz.round++;quiz.busy=true;$('#quizStatus').textContent='そう、その音！ よくできたね。';if(quiz.round>=5){quizTimers.push(setTimeout(finishQuiz,700));}else quizTimers.push(setTimeout(newQuestion,800));}
function rhythmExample(){if(!quiz||quiz.busy)return;if(state.settings.input==='mic')return toast('リズムの練習は画面入力で使ってください。');quiz.busy=true;quiz.notes=[];$('#rhythmStart').disabled=true;$('#rhythmPad').disabled=true;const start=performance.now()+300;for(let i=0;i<4;i++)quizTimers.push(setTimeout(()=>{tone(79,.1,.08);if($('#quizStatus'))$('#quizStatus').textContent=`${i+1} · きいてね`;},300+i*750));quizTimers.push(setTimeout(()=>{if(!quiz)return;quiz.rhythmTarget=start+4*750;quiz.busy=false;$('#rhythmPad').disabled=false;$('#quizStatus').textContent='つぎは きみのばん。ポン、ポン！';},300+3*750+300));}
function rhythmTap(){if(!quiz||quiz.busy||!quiz.rhythmTarget||$('#rhythmPad')?.disabled)return;const at=performance.now();quiz.notes.push(at);tone(72,.09,.08);$('#quizStatus').textContent=`${quiz.notes.length} / 4`;if(quiz.notes.length===4){const errors=quiz.notes.map((t,i)=>Math.abs(t-(quiz.rhythmTarget+i*750)));const ok=errors.filter(e=>e<250).length;quiz.round++;quiz.correct+=ok>=3?1:0;quiz.busy=true;$('#rhythmPad').disabled=true;$('#quizStatus').textContent=ok>=3?'いいリズム！':'もういちど、おなじ速さを きいてみよう。';if(quiz.round>=5)quizTimers.push(setTimeout(finishQuiz,900));else quizTimers.push(setTimeout(()=>{if(!quiz)return;quiz.busy=false;quiz.rhythmTarget=null;$('#rhythmStart').disabled=false;$('#quizCount').textContent=`${quiz.round+1} / 5 · ${child()}`;},1000));}}
function finishQuiz(){if(!quiz)return;const kind=quiz.kind;record(kind,({reading:'おんぷのたからさがし',ear:'おみみのたんけん',rhythm:'リズムのおさんぽ'})[kind],{correct:quiz.correct,total:5});$('#resultTitle').textContent='ちいさな ぼうけん、だいせいこう。';$('#resultBody').innerHTML='<strong>＋1 ✦</strong><p>よく見て、よくきけたね。つぎは曲をひいてみよう。</p>';$('#result').showModal();quiz.busy=true;}

document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPractice();if(state.settings.input==='mic')disconnectInput();}});window.addEventListener('pagehide',()=>{audio.pause();disconnectInput();});
startPwa();
updateTop();
try {await loadBooks();}
catch {toast('教材の保存領域を開けませんでした。端末の空き容量とブラウザー設定を確認してください。');}
render();



