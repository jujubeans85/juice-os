window.JUICE_REV="1453f9b00e2c7349";
// Based on JUICE Scanner's channel check. A valid cache must match this screen's release.
(() => {
 const label=document.getElementById('offlabel'),btn=document.getElementById('offline');
 let reg,verified=false,reason='';
 function status(text,note,good=false){
  label.textContent=text;btn.setAttribute('aria-label',text+' · Offline status and installation');btn.title=note;btn.classList.toggle('good',good);
  window.offlineNote=note;verified=good;
 }
 const failed=()=>status('Check offline','Offline files have not been verified. Open online in Safari and try Check & repair. If unavailable, use the Folio edition below.'+reason);
 if(window.JUICE_FILE){status('Local file','The local file includes Message Desk, Juice Swapper and imports. Globe tiles open in Safari. To update, back up and replace the file in the same Folio entry.',true);return}
 const sw=navigator.serviceWorker;
 const updated=()=>status('Update ready','Finish your edits, then close and reopen JUICE OS to use the new release.',verified);
 async function inspect(repair=false){
  const worker=sw?.controller;if(!worker){if(repair)failed();return}
  const result=await new Promise(ok=>{
   const pair=new MessageChannel(),timeout=setTimeout(()=>finish(null),repair?90000:25000);
   function finish(data){clearTimeout(timeout);pair.port1.close();ok(data)}
   pair.port1.onmessage=e=>finish(e.data);
   try{worker.postMessage({type:repair?'CJ_OFFLINE_REPAIR':'CJ_OFFLINE_CHECK'},[pair.port2])}catch{finish(null)}
  });
  if(worker!==sw.controller)return;
  if(result?.type!=='CJ_OFFLINE_CHECK'||!result.complete)return failed();
  if(result.revision!==window.JUICE_REV||reg?.waiting)return updated();
  status('Offline ready','The saved release includes all seven apps, Message Desk, fonts and wallpaper. Live search and directions need a connection. Reopen in Airplane Mode to test this device.',true);
 }
 async function register(){
  if(!sw||!window.isSecureContext){reason=' This viewer cannot install web apps.';return failed()}
  try{
   reg=await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
   const watch=()=>{const w=reg.installing;if(!w)return;w.addEventListener('statechange',()=>{
    if(w.state==='installed'&&sw.controller)updated();
    if(w.state==='redundant'&&!verified)failed();
    if(w.state==='activated')inspect();
   })};reg.addEventListener('updatefound',watch);watch();
   if(reg.waiting)updated();else if(sw.controller)await inspect();
   if(!reg.active&&!reg.installing&&!reg.waiting)failed();
  }catch(e){reason=' '+e.name+' while registering offline access.';if(!sw.controller)failed();else await inspect()}
 }
 window.checkUpdate=async()=>{
  if(!reg)await register();
  if(!reg)return 'Updates unavailable in this viewer. Try Safari.';
  try{await reg.update();if(reg.waiting||reg.installing)return 'Update detected. Close and reopen after it finishes.';await inspect();return verified?'This release is current.':'Recheck your offline files.'}
  catch{return 'No update connection. The last saved copy is unchanged.'}
 };
 window.repairOffline=async()=>{if(!sw?.controller){await register();if(!sw?.controller)return}await inspect(true)};
 sw?.addEventListener('message',e=>{if(e.data?.type==='juice-error'){reason=' File unavailable: '+e.data.file;if(!verified)failed()}});
 sw?.addEventListener('controllerchange',()=>inspect());window.addEventListener('online',()=>{if(!verified)window.repairOffline()});
 window.addEventListener('pageshow',e=>{if(e.persisted)inspect()});
 setTimeout(()=>{if(label.textContent==='Checking offline')failed()},18000);
 register();
})();
