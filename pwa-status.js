let registration;
let installPrompt;
let status = 'オフライン起動を準備しています。';
let installed = matchMedia('(display-mode: standalone)').matches;

function showStatus() {
 const indicator=document.querySelector('#offlineStatus');
 if (indicator) indicator.textContent=status;
 const install=document.querySelector('#installPwa');
 if (install) install.hidden=!installPrompt || installed;
 const update=document.querySelector('#updatePwa');
 if (update) update.hidden=!registration?.waiting;
}

export function wirePwaControls() {
 showStatus();
 document.querySelector('#installPwa').onclick=async()=>{
  const prompt=installPrompt;
  if (!prompt) return;
  try { await prompt.prompt(); }
  finally { installPrompt=undefined;showStatus(); }
 };
 document.querySelector('#updatePwa').onclick=()=>registration?.waiting?.postMessage({update:true});
 document.querySelector('#checkUpdate').onclick=async()=>{
  if (!registration) return;
  try {
   const active=registration.active?.scriptURL;
   await registration.update();
   if (!registration.waiting && !registration.installing && registration.active?.scriptURL===active) {
    status='この端末のアプリは最新です。オフラインで起動できます。';
    showStatus();
   }
  } catch {
   status='更新を確認できませんでした。端末に保存済みの版を使えます。';
   showStatus();
  }
 };
}

export function startPwa() {
 const serviceWorker=navigator.serviceWorker;
 if (!serviceWorker) {
  status='このブラウザーではオフライン起動を設定できません。HTTPSでChromeから開いてください。';
  showStatus();
  return;
 }
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installPrompt=event;
  showStatus();
 });
 window.addEventListener('appinstalled',()=>{
  installed=true;
  installPrompt=undefined;
  showStatus();
 });
 let ready=!!serviceWorker.controller;
 serviceWorker.addEventListener('controllerchange',()=>{
  if (ready) location.reload();
  else ready=true;
 });
 serviceWorker.register('./sw.js').then(result=>{
  registration=result;
  if (result.active) status='オフラインで起動できます。';
  const observe = worker=>worker?.addEventListener('statechange',()=>{
   if (worker.state==='redundant' && !result.active) status='オフラインの準備が中断されました。ネットにつないで開き直してください。';
   if (worker.state==='installed' && result.waiting) status='更新版の準備ができました。';
   showStatus();
  });
  observe(result.installing);
  result.addEventListener('updatefound',()=>observe(result.installing));
  showStatus();
  serviceWorker.ready.then(()=>{
   status=result.waiting?'更新版の準備ができました。':'オフラインで起動できます。';
   showStatus();
  });
 }).catch(()=>{
  status='オフラインの準備ができませんでした。ネットにつないで開き直してください。';
  showStatus();
 });
}
