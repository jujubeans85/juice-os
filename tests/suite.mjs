import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
import {posix} from 'node:path';
const read=f=>readFileSync(new URL('../docs/'+f,import.meta.url),'utf8');
const registry=JSON.parse(readFileSync(new URL('../assets/apps.json',import.meta.url)));
const pages=registry.filter(a=>a.kind==='suite');
const scripts=html=>[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!m[1].includes('application/json')&&!m[1].includes('src=')).map(m=>m[2]);
test('the bundled apps have stable IDs, local entry points and one editor',()=>{
 const apps=registry.filter(a=>['suite','swapper'].includes(a.kind));
 assert.deepEqual(Object.fromEntries(apps.map(a=>[a.id,a.name])),{
  scan:'Juice Scanner',cans:'Juice Cans','crate-map':'Crate Map',road:'Hit the Road Juice',care:'Care Desk',
  brush:'Juice Brush','play-art':'Play Art Layers',extract:'Extract Juice',beeps:'Between Beeps',swap:'Juice Swapper'
 });
 assert.equal(registry.filter(a=>a.kind==='swapper').length,1);
 assert.equal(new Set(registry.map(a=>a.id)).size,registry.length);
 for(const a of pages)assert.ok(!a.url&&read('apps/'+a.id+'/index.html').includes('<title>'));
 const context={window:{}};
 vm.runInNewContext(read('registry.js'),context);
 assert.equal(JSON.stringify(context.window.JUICE_APPS),JSON.stringify(registry));
});
test('all local pages, scripts, styles and relative assets exist in the verified offline set',()=>{
 const sw=read('sw.js');
 const files=readdirSync(new URL('../docs/apps/',import.meta.url),{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>'apps/'+f.parentPath.split('/docs/apps/').at(-1)+'/'+f.name);
 for(const path of files){
  assert.ok(sw.includes(JSON.stringify(path)+':'),path);
  if(!/\.(html|css|js|mjs)$/.test(path))continue;
  const source=read(path);
  assert.doesNotMatch(source,/navigator\.serviceWorker\.(register|getRegistrations)\(/,path);
  if(path.endsWith('.html')){
   for(const code of scripts(source))new vm.Script(code,{filename:path});
   for(const m of source.split(/<script\b[^>]*>/i).map((x,i)=>i?x.slice(x.indexOf('</script>')+9):x).join('\n').matchAll(/<(?:script|img|link|a|audio)\b[^>]*?\s(?:src|href)="([^"]+)"/gi)){
    const f=m[1].split(/[?#]/)[0];if(!f||/^(?:https?:|data:|blob:)/.test(f))continue;
    assert.ok(files.includes(posix.join(posix.dirname(path),f)),path+' → '+f);
   }
   for(const m of source.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)){
    const f=m[1].split('?')[0];
    assert.ok(files.includes(posix.join(posix.dirname(path),f)),path+' → '+f);
   }
  }
  if(path.endsWith('.css'))for(const m of source.matchAll(/url\(\s*['"]?([^'")]+)['"]?\)/g)){
   if(!m[1].startsWith('data:'))assert.ok(files.includes(posix.join(posix.dirname(path),m[1])),path+' → '+m[1]);
  }
  if(path.endsWith('.js')&&!source.includes('import {controls,'))new vm.Script(source,{filename:path});
 }
 assert.ok(files.length>=60);
});
test('Care Desk has no embedded log and can open its own encrypted backup',async()=>{
 const html=read('apps/care/index.html');
 assert.ok(!/const seed\s*=|earlier log code|importEarlier|\\"salt\\"|\\"iv\\"/i.test(html));
 const code=scripts(html).find(t=>t.includes('function decrypt('));
 const start=code.indexOf('const STORE='),end=code.indexOf('return {key,salt,d:checkDB(d)}');
 assert.ok(start>0&&end>start);
 const env={crypto,atob,btoa,TextEncoder,TextDecoder};
 const care=vm.runInNewContext(code.slice(start,code.indexOf('\n}',end)+2)+';({blank,keyFor,rand,seal,decrypt})',env);
 const blank=care.blank();
 assert.equal(blank.people.length+blank.entries.length,0);
 const salt=care.rand(16),key=await care.keyFor('synthetic only test',salt);
 const out=await care.seal(blank,key,salt);
 assert.equal((await care.decrypt(out,'synthetic only test')).d.entries.length,0);
 await assert.rejects(()=>care.decrypt(out,'incorrect passphrase'),/Nothing changed/);
});
test('only the active registered child can hand off links or a recording',()=>{
 const listeners=new Set(),origin='https://test.invalid',baseURI=origin+'/juice-os/';
 const win={JUICE_APPS:registry,addEventListener:(n,f)=>listeners.add(f),removeEventListener:(n,f)=>listeners.delete(f)};
 const document={baseURI,createElement:()=>({setAttribute(){},addEventListener(){},remove(){},contentWindow:{location:{}}})};
 vm.runInNewContext(read('suite.js'),{window:win,URL,document,location:{origin},ArrayBuffer});
 const {mount,validLinks}=win.JuiceSuite;
 const area={replaceChildren(p,f){this.f=f;f.contentWindow.location=new URL(f.src)}};
 const jump=[],open=(id,payload)=>jump.push({id,payload}),notice=()=>{};
 const player=registry.find(a=>a.id==='play-art');
 const leave=mount(area,player,null,open,notice);
 assert.equal(area.f.src,baseURI+'apps/play-art/index.html');
 assert.equal(area.f.referrerPolicy,'no-referrer');
 assert.equal(area.f.title,player.name);
 leave();
 assert.equal(listeners.size,0);
 const scan=registry.find(a=>a.id==='scan');
 assert.throws(()=>mount(area,{...scan},null,open,notice));
 const stop=mount(area,scan,null,open,notice);
 const urls=Array.from({length:250},(_,i)=>'https://soundcloud.com/example/track-'+i);
 const rows=urls.map(url=>({artist:'Act',title:'Test',url}));
 for(const link of ['file:///a','javascript:alert(1)','https://user@example.com/','https://a.example/\nnext'])assert.ok(!validLinks([link]));
 assert.ok(validLinks(urls));
 assert.ok(!validLinks(Array(251).fill(urls[0])));
 const send=(source,origin,data)=>listeners.forEach(f=>f({origin,source,data}));
 const sender=area.f.contentWindow,msg={type:'juice:links',links:urls,rows};
 send(sender,origin,{...msg,rows:[...rows,{artist:'Act',title:'One too many',url:''}]});
 send({},origin,msg);send(sender,'null',msg);send(sender,origin,{type:'juice:track',bytes:new ArrayBuffer(3)});
 assert.equal(jump.length,0);send(sender,origin,msg);send(sender,origin,msg);stop();
 assert.equal(jump.length,1);assert.equal(jump[0].id,'cans');assert.equal(listeners.size,0);
 const done=mount(area,registry.find(a=>a.id==='cans'),jump[0].payload,open,notice);
 const deliveries=[];area.f.contentWindow.postMessage=(data,to)=>deliveries.push({data,to});
 for(let i=0;i<2;i++)send(area.f.contentWindow,origin,{type:'juice:cans-ready'});
 assert.equal(deliveries.length,1);assert.equal(deliveries[0].to,origin);
 assert.deepEqual(deliveries[0].data.links,urls);
 assert.deepEqual(deliveries[0].data.rows,rows);
 done();
});
