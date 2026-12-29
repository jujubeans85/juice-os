// Two same-origin client windows in one fresh Chrome profile, using only loopback.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
const chrome=process.env.CHROME_BIN||'/usr/bin/google-chrome';
const hash=b=>createHash('sha256').update(b).digest('hex');

async function exercise(before,after){
 const steps=[], pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 async function wait(msg,fn){
  const end=performance.now()+20000;
  do {if(await fn()){steps.push(msg);return}await pause(100)} while(performance.now()<end);
  throw Error('Timeout waiting for '+msg);
 }
 const registration=()=>navigator.serviceWorker.getRegistration('/juice-os/');
 const title=f=>f.contentDocument?.getElementById('offlabel')?.textContent;
 async function launch(id,rev){
  const f=document.createElement('iframe');
  f.width=920;f.height=740;f.src='/juice-os/?window='+id;document.body.append(f);
  await wait(id+' offline ready',()=>title(f)==='Offline ready'&&f.contentWindow.JUICE_REV===rev);
  return f;
 }
 async function saved(write){
  const value=await new Promise((resolve,reject)=>{
   const q=indexedDB.open('juice.os.github',1);
   q.onerror=()=>reject(q.error);
   q.onsuccess=()=>{
    const db=q.result;
    const tx=db.transaction('store',write?'readwrite':'readonly');
    const store=tx.objectStore('store');
    const request=write?store.put('synthetic draft','state.upgrade-test'):store.get('state.upgrade-test');
    tx.oncomplete=()=>{db.close();resolve(request.result)};
    tx.onabort=()=>reject(tx.error);
   };
  });
  return value;
 }
 let error=null;
 try{
  const a=await launch('first',before),b=await launch('second',before);
  localStorage.setItem('upgrade-test','saved');
  await saved(true);
  const other=await caches.open('independent-cache');
  await other.put('/test-only',new Response('other'));
  a.contentWindow.unsaved='one';b.contentWindow.unsaved='two';
  const shell=a.contentDocument;
  shell.querySelector('[data-app="desk"]').click();
  await wait('Message Desk with Update button',()=>shell.querySelector('#surface .md')&&shell.getElementById('appUpdate').offsetWidth);
  const desk=shell.querySelector('#surface .md');
  await fetch('/publish',{method:'POST'});
  shell.getElementById('appUpdate').click();
  await wait('in-app updater',()=>shell.getElementById('modal').open && shell.getElementById('title').textContent==='Update JUICE OS');
  await wait('both windows see update',async()=> (await registration())?.waiting?.state==='installed'&&
   title(a)==='Update ready' && title(b)==='Update ready');
  await wait('verified release visible inside app',()=>shell.querySelector('.jh-title')?.textContent==='Update ready');
  shell.getElementById('dismiss').click();
  check(shell.querySelector('#surface .md')===desk && !shell.getElementById('work').hidden,'App closed during update');
  check(a.contentWindow.unsaved==='one'&&b.contentWindow.unsaved==='two','Active window reloaded');
  const names=await caches.keys();
  check([before,after].every(rev=>names.some(k=>k.endsWith(rev))),'Both releases must remain cached');
  a.remove();await pause(250);
  check((await registration())?.waiting?.state==='installed'&&b.contentWindow.unsaved==='two','Second window interrupted');
  b.remove();
  await wait('activated after last close',async()=>{
   const reg=await registration(),keys=await caches.keys();
   return reg?.active?.state==='activated'&&!reg.waiting&&keys.some(k=>k.endsWith(after))&&!keys.some(k=>k.endsWith(before));
  });
  await fetch('/disconnect',{method:'POST'});
  await launch('offline',after);
  check(await saved(false)==='synthetic draft'&&localStorage.getItem('upgrade-test')==='saved','Missing saved state');
  const independent=await caches.open('independent-cache');
  check(await (await independent.match('/test-only')).text()==='other','Unrelated cache removed');
  steps.push('IndexedDB, preferences and unrelated cache preserved');
 }catch(e){error=e.message}
 await fetch('/finish',{method:'POST',body:JSON.stringify({error,steps})});
}

test('two open clients stage the next release, then reopen offline with their saves',
 {skip:existsSync(chrome)?false:'Run on Linux with Chrome or set CHROME_BIN.',timeout:110000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'juice-upgrade-'));
 const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url));
 const original=read('offline.js').toString(), before=original.match(/JUICE_REV="([a-f0-9]+)"/)[1];
 const after=hash('next-'+before).slice(0,before.length);
 const updated=original.replace(before,after);
 const sw=read('sw.js').toString();
 const next=sw.replace(before,after).replace(hash(original),hash(updated));
 assert.ok(next.includes(hash(updated))&&next.includes(after));
 const allowed=new Set(Object.keys(JSON.parse(sw.match(/const assets = (\{[\s\S]+?\});/)[1])));
 const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.woff':'font/woff','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
 let publish=false,offline=false,done;
 const report=new Promise(ok=>done=ok);
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/test'){
   res.setHeader('Content-Type','text/html;charset=utf-8');
   res.end('<!doctype html><body><script>('+exercise.toString()+')("'+before+'","'+after+'")</script>');return;
  }
  if(path==='/publish'){publish=true;res.end();return}
  if(path==='/disconnect'){offline=true;res.end();return}
  if(path==='/finish'){
   let s='';req.on('data',chunk=>s+=chunk);req.on('end',()=>{res.end();done(JSON.parse(s))});return;
  }
  const file=path.slice('/juice-os/'.length)||'index.html';
  if(offline||!path.startsWith('/juice-os/')||(!allowed.has(file)&&file!=='sw.js')){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(publish&&file==='sw.js'?next:publish&&file==='offline.js'?updated:read(file));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const child=spawn(chrome,['--headless','--user-data-dir='+dir,'--no-first-run','--disable-background-networking',
  '--disable-dev-shm-usage','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  'http://127.0.0.1:'+server.address().port+'/test'],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',b=>{stderr=(stderr+b).slice(-750)});
 child.on('error',e=>done({error:e.message}));
 child.on('exit',code=>done({error:'Chrome exited '+code+' '+stderr}));
 const timer=setTimeout(()=>done({error:'Upgrade test timed out. '+stderr}),95000);
 t.after(async()=>{
  clearTimeout(timer);server.closeAllConnections();server.close();
  if(child.exitCode===null&&child.pid){const exit=once(child,'exit');child.kill();await exit}
  rmSync(dir,{recursive:true,force:true,maxRetries:4});
 });
 const outcome=await report;
 t.diagnostic((outcome.steps||[]).join(' → '));
 assert.equal(outcome.error,null,outcome.error||'Browser failed');
});
