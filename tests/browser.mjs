// A clean browser profile on the Linux release runner. No browser packages or user data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const chrome=process.env.CHROME_BIN||'/usr/bin/google-chrome';

async function browserTest(){
 const steps=[];
 const app=document.querySelector('iframe');
 const shell=()=>app.contentDocument;
 const el=id=>shell()?.getElementById(id);
 const current=()=>el('surface')?.querySelector('iframe')?.contentDocument;
 const inner=id=>current()?.getElementById(id);
 async function waitFor(label,fn,seconds=12){
  const end=performance.now()+seconds*1000;
  while(performance.now()<end){
   if(fn()){steps.push(label);return}
   await new Promise(res=>setTimeout(res,100));
  }
  throw Error(label+' timed out. Last screen '+[el('appTitle'),el('toast'),el('offlabel'),inner('mu-status'),inner('load-note')].map(e=>e?.textContent?.slice(0,115)).join(' / '));
 }
 async function home(){
  el('closeApp').click();
  await waitFor('Home',()=>!el('home').hidden&&!current());
 }
 async function open(id,probe){
  const b=shell().querySelector('[data-app="'+id+'"]');
  if(!b)throw Error('Missing '+id);
  b.click();
  await waitFor(id,()=>current()?.readyState==='complete'&&probe());
 }
 async function finish(error){
  await fetch('/finish',{method:'POST',body:JSON.stringify({steps,error})});
 }
 try{
  app.src='/juice-os/';
  await waitFor('Offline ready',()=>el('offlabel')?.textContent==='Offline ready',35);
  await shell().fonts.ready;
  const issues=[];
  for(const [w,h] of [[1366,1024],[1024,1366],[1180,820],[820,1180],[768,1024],[390,844],[375,667],[320,568],[844,390],[667,375]]){
   app.width=w;app.height=h;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const rect=e=>e.getBoundingClientRect();
   const dock=el('dock'),tiles=Array.from(dock.children);
   const bad=[];
   if(tiles.length!==12)bad.push('count');
   if(dock.scrollHeight>dock.clientHeight+2)bad.push('dock '+dock.scrollHeight+'/'+dock.clientHeight);
   if(rect(el('clock')).bottom>rect(dock).top)bad.push('clock');
   if(rect(el('top').querySelector('.tools')).right>w)bad.push('toolbar');
   for(const t of tiles){
    const label=t.lastElementChild;
    if(label.scrollHeight>label.clientHeight+2||rect(t).left<0||rect(t).right>w)bad.push(label.textContent);
   }
   if(bad.length)issues.push(w+'x'+h+' '+bad.join(', '));
  }
  if(issues.length)throw Error('Layout: '+issues.join(' / '));
  steps.push('10 tablet and phone layouts');
  app.width=1024;app.height=792;
  // The test server stops serving all application files for the rest of this run.
  await fetch('/disconnect',{method:'POST'});
  const old=shell();
  app.src='/juice-os/?launch=offline';
  await waitFor('Cold start from cache',()=>shell()!==old&&el('offlabel')?.textContent==='Offline ready');
  await open('road',()=>inner('place-list')?.childElementCount>0);
  await home();
  await open('care',()=>inner('pass')&&inner('repeat')&&current().querySelector('[data-act="restore"]'));
  current().querySelector('[data-act="demo"]').click();
  await waitFor('Temporary Care Desk sample',()=>current()?.querySelector('.hero'));
  await home();
  await open('cans',()=>inner('batch-status')?.textContent.includes('200'));
  current().querySelector('a[href="prompt.html"]').click();
  await waitFor('Audio recipe editor',()=>inner('presets')?.childElementCount>0);
  await home();
  await open('scan',()=>inner('runtime')?.textContent.includes('On-device OCR'));
  inner('paste-text').click();
  const link='https://www.youtube.com/watch?v=abcdef12345';
  const input=inner('source-text');
  input.value='Test Artist - Test Track '+link;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  inner('source-form').requestSubmit();
  await waitFor('Scanner export',()=>inner('send-cans')&&!inner('send-cans').disabled);
  inner('send-cans').click();
  await waitFor('Scanner to Cans',()=>inner('source-url')?.value===link&&!inner('copy-command').disabled);
  await home();
  await open('brush',()=>inner('desk')&&!inner('desk').hidden&&inner('mu-file'));
  await home();
  await open('beeps',()=>inner('track')?.duration>180&&inner('track').duration<185);
  inner('to-brush').click();
  await waitFor('Between Beeps to Brush',()=>inner('mu-name')?.textContent==='Between Beeps',40);
  await home();
  shell().querySelector('[data-app="swap"]').click();
  await waitFor('Juice Swapper',()=>shell().querySelector('dialog.jis[open] #jis-close'));
  shell().getElementById('jis-close').click();
  await waitFor('Close editor',()=>!shell().querySelector('dialog.jis[open]'));
  await finish(null);
 }catch(error){await finish(error.message)}
}
test('browser opens the seven apps offline and transfers both the links and the original audio',
 {skip:existsSync(chrome)?false:'Run on Linux with Google Chrome or set CHROME_BIN.',timeout:155000},async t=>{
 const temp=mkdtempSync(join(tmpdir(),'juice-test-'));
 const root=new URL('../docs/',import.meta.url);
 const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.jpeg':'image/jpeg','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff':'font/woff'};
 let offline=false,done,timeout;
 const result=new Promise(resolve=>done=resolve);
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/finish'){
   let data='';req.on('data',c=>data+=c);req.on('end',()=>{res.end('ok');done(JSON.parse(data))});return;
  }
  if(path==='/disconnect'){offline=true;res.end('ok');return}
  if(path==='/test'){
   res.setHeader('Content-Type','text/html');
   res.end('<!doctype html><iframe width="1024" height="792"></iframe><script>('+browserTest.toString()+')()</script>');return;
  }
  if(offline||!path.startsWith('/juice-os/')){res.writeHead(404);res.end();return}
  const file=path.slice('/juice-os/'.length)||'index.html';
  try{
   const bytes=readFileSync(new URL(file,root));
   res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
   res.end(bytes);
  }catch{res.writeHead(404);res.end()}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const child=spawn(chrome,['--headless','--user-data-dir='+temp,'--no-first-run','--disable-background-networking','--disable-dev-shm-usage','--disable-gpu','--window-size=1200,900','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','http://127.0.0.1:'+server.address().port+'/test'],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',b=>{stderr=(stderr+b).slice(-800)});
 child.on('error',e=>done({error:e.message}));
 child.on('exit',code=>done({error:'Chrome exited '+code+' '+stderr}));
 t.after(async()=>{
  clearTimeout(timeout);server.closeAllConnections();server.close();
  if(child.exitCode===null&&child.pid){const exit=once(child,'exit');child.kill();await exit}
  rmSync(temp,{recursive:true,force:true,maxRetries:4});
 });
 timeout=setTimeout(()=>done({error:'Browser test timed out. '+stderr}),135000);
 const report=await result;
 t.diagnostic((report.steps||[]).join(' → '));
 assert.equal(report.error,null,report.error||'Browser failed');
});
