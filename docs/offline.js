window.JUICE_REV="c3c304d11719366c";
// One scheduler per window. Only timestamps and cadence survive a restart.
// The worker coalesces overlapping cache scans from different windows.
(() => {
 'use strict';
 const file = window.JUICE_FILE === true, rev = window.JUICE_REV;
 const sw = file ? null : navigator.serviceWorker;
 const hour = 3600000, intervals = [6,24,168];
 const key = 'juice.os.health.1.' + (file ? 'file' : new URL('./',document.baseURI).pathname);
 const label = document.getElementById('offlabel'), button = document.getElementById('offline');
 const appUpdate = document.getElementById('appUpdate');
 const state = {file,rev,hours:24,checkedAt:0,releaseAt:0,report:null,imports:null,working:false,
  network:'',error:'',waiting:false,installing:false,temporary:false};
 let reg, pending, retryAt=0, followUp=false, checkingRelease=false;
 const now = () => Date.now();
 const recent = time => Number.isSafeInteger(time) && time > 0 && time <= now() ? time : 0;
 function restore(){
  try{
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   if(intervals.includes(saved.hours))state.hours=saved.hours;
   if(saved.rev===rev)state.releaseAt=recent(saved.releaseAt);
  }catch{state.temporary=true}
 }
 function save(){
  try{localStorage.setItem(key,JSON.stringify({rev,hours:state.hours,releaseAt:state.releaseAt}))}
  catch{state.temporary=true}
 }
 function due(){
  const local=recent(state.checkedAt);
  const remote=file?local:recent(state.releaseAt);
  const last=Math.min(local,remote);
  return last ? last+state.hours*hour : 0;
 }
 function paint(){
  const report=state.report;
  state.waiting=!!reg?.waiting || !!(report && report.revision!==rev);
  state.installing=!!reg?.installing;
  state.offline=navigator.onLine===false;
  state.next=due();
  state.retry=retryAt;
  const ready=report?.complete && report.revision===rev;
  let text, note;
  if(state.waiting){
   text='Update ready';note='Save your work. Close all JUICE OS windows and reopen to switch releases.';
  }else if(state.installing){
   text='Updating…';note='Verifying the new release. Keep using the current copy.';
  }else if(state.error){
   text=ready?'Check update':'Check offline';note=state.error;
  }else if(!file && !ready){
   text=state.working?'Checking offline':'Check offline';
   note=state.working?'Verifying the saved app files…':'Some offline files need attention. Reconnect to repair them.';
  }else if(state.imports?.unavailable || state.imports?.issues.length){
   text='Check imports';note='Review your saved copies under My apps. No files were changed.';
  }else if(file){
   text='Local file';note='Folio checks your imports locally. Back up before replacing this entry with a newer file.';
  }else{
   text='Offline ready';note='Your installed files passed verification. Live services still need a connection.';
  }
  state.title=text;state.note=window.offlineNote=note;
  label.textContent=text;button.title=note;
  button.setAttribute('aria-label',text+' · Health & updates');
  button.classList.toggle('good',text==='Offline ready'||text==='Local file');
  button.classList.toggle('has-update',state.waiting);
  appUpdate.classList.toggle('has-update',state.waiting);
  appUpdate.setAttribute('aria-label',state.waiting?'Update ready · JUICE OS':'Update JUICE OS');
  window.renderJuiceHealth?.(state);
 }
 function ask(worker,repair){
  return new Promise(done=>{
   const pair=new MessageChannel();
   const finish=value=>{clearTimeout(timeout);pair.port1.close();done(value)};
   const timeout=setTimeout(()=>finish(null),repair?90000:30000);
   pair.port1.onmessage=e=>finish(e.data);
   try{worker.postMessage({type:repair?'CJ_OFFLINE_REPAIR':'CJ_OFFLINE_CHECK'},[pair.port2])}
   catch{finish(null)}
  });
 }
 const watched=new WeakSet();
 function watch(){
  const worker=reg?.installing;
  if(!worker||watched.has(worker))return;
  watched.add(worker);
  worker.addEventListener('statechange',()=>{
   if(worker.state==='redundant'&&!reg.waiting){
    state.error='New release could not be verified. Your saved files were kept.';
    state.releaseAt=0;retryAt=now()+hour;save();
   }
   if(worker.state==='activated')resumeAfterChange();
   paint();
  });
  paint();
 }
 function resumeAfterChange(){
  if(pending){followUp=true;return}
  run(false,true);
 }
 async function register(){
  if(reg&&(reg.active||reg.installing||reg.waiting))return;
  reg=null;
  const scope=new URL('./',document.baseURI).href;
  const found=await sw.getRegistration?.(scope);
  const current=found?.active||found?.installing||found?.waiting;
  reg=found?.scope===scope && current?.scriptURL===new URL('./sw.js',scope).href
   ? found : await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
  reg.addEventListener('updatefound',watch);watch();
 }
 async function web(checkRelease){
  if(!sw||!window.isSecureContext){
   state.error='This viewer cannot manage offline files. Open the web edition in Safari.';return;
  }
  try{await register()}catch{
   if(!sw.controller)state.error='Offline installation unavailable. Open online in Safari and check again.';
   else state.network='Could not contact the update service.';
  }
  const online=navigator.onLine!==false;
  if(!online)state.network='Offline. Updates will be checked on reconnect.';
  if(online && reg && checkRelease && !reg.installing && !reg.waiting){
   try{
    await reg.update();
    if(!state.error){state.releaseAt=now();save()}
    watch();
   }catch{
    state.network='Could not reach the update service. Your saved copy is unchanged.';
   }
  }
  const worker=sw.controller;
  if(!worker){
   if(!reg?.installing && !reg?.waiting && !state.error)state.error='Waiting for offline access. Reopen after installation.';
   return;
  }
  // Only the app's own worker may perform checks or repairs.
  if(worker.scriptURL!==new URL('./sw.js',document.baseURI).href){
   state.error='The JUICE OS worker does not control this window yet. Close and reopen it.';return;
  }
  const report=await ask(worker,online&&!reg?.waiting&&!reg?.installing);
  if(sw.controller!==worker){followUp=true;return}
  if(report?.type!=='CJ_OFFLINE_CHECK'){
   state.report=null;state.error='Offline verification did not finish. Try again when the device is ready.';return;
  }
  state.report=report;state.checkedAt=now();
  if(report.storageError)state.error=report.storageError==='QuotaExceededError'
    ? 'Storage is full. Back up and free space before checking again.'
    : 'Could not read or save offline files. Check device storage.';
 }
 async function runPass(checkRelease){
  state.working=true;state.error='';state.network='';retryAt=0;paint();
  try{
   const local=Promise.resolve().then(()=>window.checkJuiceImports?.())
    .catch(()=>({unavailable:true,issues:[]}));
   await Promise.all([local.then(value=>state.imports=value),file?null:web(checkRelease)]);
   if(file&&!state.imports?.unavailable)state.checkedAt=now();
  }catch{state.error='The check stopped early. Your saved work is unchanged.'}
  finally{
   if(state.error||state.network||(!file&&!state.report?.complete)||state.imports?.unavailable)retryAt=now()+hour;
   if(!file&&!reg?.active&&!reg?.installing&&!reg?.waiting)reg=null;
   state.working=false;paint();
  }
  return state;
 }
 function run(force=false,refresh=false){
  // A tap during a local-only startup pass still needs a release check.
  if(pending){
   if(force && !file && !checkingRelease && navigator.onLine!==false)return pending.then(()=>run(true));
   return pending;
  }
  if(!force&&!refresh && (document.hidden || now()<(retryAt||due())))return Promise.resolve(state);
  checkingRelease=force||!recent(state.releaseAt)||now()-state.releaseAt>=state.hours*hour;
  pending=runPass(checkingRelease).finally(()=>{
   pending=null;
   if(followUp){followUp=false;run(false,true)}
  });
  return pending;
 }
 function wake(){
  if(!document.hidden)run();
 }
 function frequency(hours){
  if(!intervals.includes(hours))return;
  state.hours=hours;save();paint();wake();
 }
 restore();
 window.JuiceHealth={state,run,frequency};
 window.checkUpdate=async()=>{const result=await run(true);return result.network||result.note};
 window.repairOffline=()=>run(true);
 sw?.addEventListener('controllerchange',resumeAfterChange);
 sw?.addEventListener('message',event=>{
  if(event.data?.type!=='juice-error'||event.source?.scriptURL!==new URL('./sw.js',document.baseURI).href)return;
  state.error='Update incomplete. Kept the previous release. Could not verify '+String(event.data.file).slice(0,150)+'.';
  state.releaseAt=0;retryAt=now()+hour;save();paint();
 });
 window.addEventListener('online',()=>{
  if(file)return;
  if(document.hidden){retryAt=0;state.releaseAt=0;return}
  if(pending)followUp=true;
  else run(true);
 });
 window.addEventListener('offline',paint);
 window.addEventListener('pageshow',wake);
 window.addEventListener('storage',event=>{if(event.key===key){restore();paint();wake()}});
 document.addEventListener('visibilitychange',wake);
 setInterval(wake,5*60*1000);
 run(false,true);
})();
