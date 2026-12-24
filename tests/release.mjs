import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
const dist=f=>readFileSync(new URL('../docs/'+f,import.meta.url));
const worker=dist('sw.js').toString();
const origin='https://test.invalid/juice-os/';
function stub(corrupt=false){
 const handlers={},sets=new Map([['other-app',new Map()]]), net={online:true,requests:[],corrupt};
 const caches={
  keys:async()=>[...sets.keys()],has:async n=>sets.has(n),delete:async n=>sets.delete(n),
  open:async n=>{
   if(!sets.has(n))sets.set(n,new Map());const m=sets.get(n);
   return {
    match:async k=>m.get(k)?.clone(),
    put:async(k,v)=>{
     if(net.quota===k)throw new DOMException('full','QuotaExceededError');
     m.set(k,v.clone())
    }
   };
  }
 };
 const self={registration:{scope:origin},addEventListener:(key,fn)=>handlers[key]=fn,clients:{claim:async()=>{},matchAll:async()=>[]}};
 const fetch=async url=>{
  assert.ok(url.startsWith(origin));
  const file=url.slice(origin.length);
  net.requests.push(file);
  if(!net.online||net.failed===file)throw Error('network disabled');
  return new Response(net.corrupt&&file==='desk.js'?'old':dist(file))
 };
 vm.runInNewContext(worker,{self,crypto,URL,Headers,caches,fetch,Response});
 function call(k,opt={}){
  let p;handlers[k]({...opt,waitUntil:v=>p=v,respondWith:v=>p=v});return p
 }
 async function report(type='CJ_OFFLINE_CHECK'){
  let result;await call('message',{data:{type},ports:[{postMessage:r=>result=r}]});return result
 }
 const verify=async type=>(await report(type)).complete;
 return {net,call,sets,verify,report};
}
test('offline cold start returns the exact home document, fonts and local tools without network',async()=>{
 const {net,call,sets,verify}=stub();await call('install');await call('activate');net.online=false;
 assert.equal(await verify(),true);assert.ok(sets.has('other-app'));
 const keys=[...sets.values()][1];assert.ok(keys.size>=18);
 for(const url of keys.keys()){
  const request={method:'GET',mode:'navigate',url:url===origin+'index.html'?origin+'?start':url};
  const resp=await call('fetch',{request});assert.deepEqual(Buffer.from(await resp.arrayBuffer()),dist(url.slice(origin.length)));
 }
 assert.equal(call('fetch',{request:{method:'GET',url:'https://elsewhere.invalid/'}}),undefined)
});
test('incomplete or corrupted cache fails closed and can be repaired online',async()=>{
 const {call,sets,verify}=stub();await call('install');
 const cache=[...sets.values()][1];cache.delete(origin+'home.css');cache.set(origin+'registry.js',new Response('broken'));
 assert.equal(await verify(),false);assert.equal(await verify('CJ_OFFLINE_REPAIR'),true)
});
test('mixed release is rejected, other app caches are untouched',async()=>{
 const {call,sets}=stub(true);await assert.rejects(call('install'),/desk.js/);assert.deepEqual([...sets.keys()],['other-app'])
});
test('missing cache is reported without creating it, and repairing can rebuild it',async()=>{
 const {sets,report,net}=stub();
 const before=await report();
 assert.equal(before.type,'CJ_OFFLINE_CHECK');assert.equal(before.complete,false);
 assert.equal(before.checked,0);assert.ok(before.total>60);
 assert.equal(before.problems.length,before.total);
 assert.ok(before.problems.includes('apps/cans/index.html'));
 assert.deepEqual([...sets.keys()],['other-app']);assert.equal(net.requests.length,0);
 const after=await report('CJ_OFFLINE_REPAIR');
 assert.equal(after.complete,true);assert.equal(after.repaired,before.total);
 assert.equal(after.checked,after.total);assert.equal(after.problems.length,0);
 assert.equal(after.revision,before.revision);
});
test('checks report every damaged path and concurrent repair requests share one pass', async()=>{
 const {call,sets,net,report}=stub();await call('install');net.requests.length=0;
 const cache=[...sets.values()][1];
 const knownGood=cache.get(origin+'registry.js');
 const bad=['apps/cans/index.html','desk.js','home.css','home.js'];
 for(const f of bad)cache.delete(origin+f);
 cache.set(origin+'desk.js',new Response('broken'));
 const previous=await report();
 assert.deepEqual([...previous.problems],bad);assert.equal(previous.checked,previous.total-bad.length);
 assert.equal(previous.repaired,0);assert.equal(net.requests.length,0);
 net.failed=bad[0];net.corrupt=true;net.quota=origin+'home.css';
 const [a,b]=await Promise.all([report('CJ_OFFLINE_REPAIR'),report('CJ_OFFLINE_REPAIR')]);
 assert.deepEqual(net.requests,bad);
 for(const r of [a,b]){
  assert.equal(r.complete,false);assert.equal(r.repaired,1);
  assert.equal(r.checked,r.total-3);assert.deepEqual([...r.problems],bad.slice(0,3));
  assert.equal(r.storageError,'QuotaExceededError');
 }
 assert.equal(await cache.get(origin+'desk.js').clone().text(),'broken');
 assert.equal(cache.get(origin+'registry.js'),knownGood);
 net.corrupt=false;net.quota=null;net.failed=null;net.requests.length=0;
 const final=await report('CJ_OFFLINE_REPAIR');
 assert.equal(final.complete,true);assert.equal(final.repaired,3);
 assert.equal(final.storageError,'');assert.deepEqual(net.requests,bad.slice(0,3));
});
test('a damaged script cannot run offline and a good response can restore it online',async()=>{
 const {call,sets,net}=stub();await call('install');
 const request={method:'GET',url:origin+'home.js'};
 const cache=[...sets.values()][1];cache.set(request.url,new Response('broken'));
 net.online=false;await assert.rejects(call('fetch',{request}),/network disabled/);
 net.online=true;assert.equal(await (await call('fetch',{request})).text(),dist('home.js').toString());
 assert.equal(await cache.get(request.url).text(),dist('home.js').toString());
});
test('waiting install leaves active cache and neighbouring JUICE OS scope intact',async()=>{
 const {call,sets}=stub();
 const prefix='juice-os-shell:'+encodeURIComponent(origin)+':';
 const active=prefix+'old',neighbour='juice-os-shell:'+encodeURIComponent(origin+'other/')+':old';
 sets.set(active,new Map());sets.set(neighbour,new Map());
 await call('install');
 assert.ok(sets.has(active));assert.ok(sets.has(neighbour));assert.equal(sets.size,4);
 await call('activate');
 assert.equal(sets.has(active),false);assert.ok(sets.has(neighbour));assert.ok(sets.has('other-app'));
});
test('Folio edition bundles all dependencies with parseable scripts',()=>{
 const txt=dist('JUICE-OS.html').toString();
 assert.ok(txt.includes('window.JUICE_FILE=true;'));assert.ok(txt.includes('data:image/webp;base64,'));
 assert.equal(txt.match(/data:font\/woff;base64,/g).length,4);
 assert.doesNotMatch(txt,/<script src=|<link rel="stylesheet"|url\(pulse.webp\)/);
 let n=0;for(const m of txt.matchAll(/<script>([\s\S]*?)<\/script>/g)){new vm.Script(m[1]);n++}
 const scripts=[...dist('index.html').toString().matchAll(/<script src="([^"]+)"><\/script>/g)].map(m=>m[1]);
 assert.equal(n,1+scripts.length);
 for(const file of ['studio.js','icon-store.js','penguins.js','home.js']){
  assert.ok(scripts.includes(file));
  assert.ok(txt.includes(dist(file).toString().replace(/<\/script/ig,'<\\/script')));
 }
});
test('web and Folio releases exclude private app payloads and only use scoped URLs',()=>{
 const registry=dist('registry.js').toString();
 const env={window:{}};vm.runInNewContext(registry,env);
 const apps=env.window.JUICE_APPS;
 assert.ok(apps.every(app=>!app.html&&!app.file&&['desk','link','local','suite','swapper'].includes(app.kind)));
 assert.equal(apps.find(a=>a.id==='perch').kind,'local');
 assert.equal(apps.filter(a=>a.kind==='desk').length,1);
 assert.ok(dist('JUICE-OS.html').toString().includes(registry));
 const manifest=JSON.parse(dist('manifest.webmanifest'));
 for(const url of [manifest.id,manifest.scope,manifest.start_url,...manifest.icons.map(i=>i.src)]){
   assert.ok(new URL(url,origin).href.startsWith(origin));
 }
});

test('the offline PNG edition reuses the editor without a second catalogue or a network dependency',()=>{
 const txt=dist('JUICE-Icon-Studio.html').toString();
 assert.doesNotMatch(txt,/<script src=|<link rel="stylesheet"|indexedDB|localStorage|window\.JUICE_APPS|fetch\(/);
 assert.match(txt,/shortcuts:\/\/create-shortcut/);
 assert.equal(txt.match(/data:font\/woff;base64,/g).length,4);
 for(const f of ['studio.js','penguins.js','studio.css'])assert.ok(txt.includes(dist(f).toString()));
 for(const m of txt.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
});
