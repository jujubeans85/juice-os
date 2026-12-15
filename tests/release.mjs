import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
const dist=f=>readFileSync(new URL('../docs/'+f,import.meta.url));
const worker=dist('sw.js').toString();
const origin='https://test.invalid/juice-os/';
function stub(corrupt=false){
 const handlers={},sets=new Map([['other-app',new Map()]]), net={online:true};
 const caches={
  keys:async()=>[...sets.keys()],has:async n=>sets.has(n),delete:async n=>sets.delete(n),
  open:async n=>{
   if(!sets.has(n))sets.set(n,new Map());const m=sets.get(n);
   return {match:async k=>m.get(k)?.clone(),put:async(k,v)=>m.set(k,v.clone()),keys:async()=>[...m.keys()].map(url=>({url}))};
  }
 };
 const self={registration:{scope:origin},addEventListener:(key,fn)=>handlers[key]=fn,clients:{claim:async()=>{},matchAll:async()=>[]}};
 const fetch=async url=>{
  if(!net.online)throw Error('network disabled');
  assert.ok(url.startsWith(origin));
  const file=url.slice(origin.length);
  return new Response(corrupt&&file==='desk.js'?'old':dist(file))
 };
 vm.runInNewContext(worker,{self,crypto,URL,Headers,caches,fetch,Response});
 function call(k,opt={}){
  let p;handlers[k]({...opt,waitUntil:v=>p=v,respondWith:v=>p=v});return p
 }
 async function verify(type='CJ_OFFLINE_CHECK'){
  let result;await call('message',{data:{type},ports:[{postMessage:r=>result=r}]});return result.complete
 }
 return {net,call,sets,verify};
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
