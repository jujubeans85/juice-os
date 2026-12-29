import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const script=readFileSync(new URL('../docs/offline.js',import.meta.url),'utf8');
const origin='https://mock.example/juice-os/';
const hour=3600000,epoch=1800000000000;
const tick=()=>new Promise(done=>setImmediate(done));
function setup({offline=false,file=false,storage=new Map(),blocked=false,other=false}={}){
 const callbacks={},calls=[],events={},clock={time:epoch},page={hidden:false,baseURI:origin+'?health',
  getElementById:()=>({setAttribute(){},classList:{toggle(){}}}),
  addEventListener:(key,fn)=>callbacks[key]=fn};
 const worker={scriptURL:origin+'sw.js',postMessage({type},[port]){
  calls.push(type);if(worker.fail)throw Error('no response');
  port.answer({type:'CJ_OFFLINE_CHECK',revision:env.JUICE_REV,complete:true,total:3,checked:3,problems:[]});
 }};
 const reg={scope:origin,active:worker,update:async()=>{calls.push('update');if(reg.failing)throw Error('network')},
  addEventListener:(key,fn)=>events[key]=fn};
 const sw={controller:other?{scriptURL:'https://mock.example/sw.js',postMessage(){calls.push('wrong')}}:worker,
  register:async()=>reg,getRegistration:async()=>reg,addEventListener:(key,fn)=>events[key]=fn};
 const env={document:page,URL,navigator:{serviceWorker:sw,onLine:!offline},isSecureContext:true,JUICE_FILE:file,
  localStorage:{getItem:k=>storage.get(k),setItem(k,v){if(blocked)throw Error('storage full');storage.set(k,v)}},
  Date:{now:()=>clock.time},MessageChannel:class{port1={close(){}};port2={answer:data=>this.port1.onmessage({data})}},
  setTimeout,clearTimeout,setInterval(fn,wait){callbacks.interval=fn;assert.ok(wait<=5*60000)},
  addEventListener:(key,fn)=>callbacks[key]=fn,
  checkJuiceImports:async()=>{calls.push('imports');return {issues:[],verified:0,total:0}}
 };
 env.window=env;vm.runInNewContext(script,env);
 const health=env.JuiceHealth, count=event=>calls.filter(x=>x===event).length;
 return {health,clock,page,callbacks,events,reg,env,calls,count,worker,storage};
}
test('daily update defaults, catch-up on resume, foreground timers and manual check coalescing',async()=>{
 const {health,clock,page,callbacks,count}=setup();
 await health.run();
 assert.equal(count('update'),1);assert.equal(health.state.hours,24);
 assert.equal(health.state.title,'Offline ready');assert.equal(health.state.next,epoch+24*hour);
 clock.time+=23*hour;callbacks.interval();await tick();assert.equal(count('update'),1);
 page.hidden=true;clock.time+=2*hour;callbacks.interval();await tick();assert.equal(count('update'),1);
 page.hidden=false;callbacks.visibilitychange();callbacks.pageshow();await tick();assert.equal(count('update'),2);
 await Promise.all([health.run(true),health.run(true)]);assert.equal(count('update'),3);
 assert.equal(count('CJ_OFFLINE_REPAIR'),3);
 clock.time+=25*hour;callbacks.interval();await tick();assert.equal(count('update'),4);
});
test('only schedule and timestamps persist and a relaunch checks local files without re-polling',async()=>{
 const one=setup();await one.health.run();one.health.frequency(6);
 const values=[...one.storage.values()];assert.equal(values.length,1);
 assert.deepEqual(Object.keys(JSON.parse(values[0])).sort(),['hours','releaseAt','rev']);
 const two=setup({storage:one.storage});await two.health.run();
 assert.equal(two.health.state.hours,6);assert.equal(two.count('update'),0);assert.equal(two.count('imports'),1);
 two.health.frequency(1);assert.equal(two.health.state.hours,6);
 two.clock.time+=7*hour;two.callbacks.interval();await tick();assert.equal(two.count('update'),1);
 two.clock.time=epoch-1;two.callbacks.interval();await tick();assert.equal(two.count('update'),2);
});
test('Update during a local startup pass forces exactly one release check',async()=>{
 const first=setup();await first.health.run();
 const next=setup({storage:first.storage});
 await Promise.all([next.health.run(true),next.health.run(true)]);
 assert.equal(next.count('update'),1);
 assert.equal(next.health.state.title,'Offline ready');
});
test('offline launch remains read-only and reconnect checks, repairs and reports connection failures',async()=>{
 const {health,env,count,callbacks,reg,clock}=setup({offline:true});
 await health.run();assert.equal(count('update'),0);assert.equal(count('CJ_OFFLINE_CHECK'),1);
 assert.equal(count('CJ_OFFLINE_REPAIR'),0);assert.equal(health.state.releaseAt,0);
 env.navigator.onLine=true;callbacks.online();await tick();assert.equal(count('update'),1);
 assert.equal(count('CJ_OFFLINE_REPAIR'),1);
 reg.failing=true;clock.time+=24*hour;callbacks.interval();await tick();
 assert.equal(health.state.releaseAt,epoch);assert.match(health.state.network,/could not reach/i);
 reg.failing=false;clock.time+=hour;callbacks.interval();await tick();assert.equal(count('update'),3);
 assert.equal(health.state.releaseAt,clock.time);assert.equal(health.state.network,'');
});
test('failed and unrelated workers never get a fresh verification timestamp',async()=>{
 const {health,worker,clock}=setup();await health.run();
 clock.time+=hour;worker.fail=true;await health.run(true);
 assert.equal(health.state.checkedAt,epoch);assert.match(health.state.error,/did not finish/);
 assert.equal(health.state.report,null);
 const other=setup({other:true});await other.health.run();
 assert.equal(other.count('wrong'),0);assert.equal(other.health.state.checkedAt,0);
});
test('a waiting release is staged with no forced reload or cross-release repairs',async()=>{
 const {reg,health,count}=setup();await health.run();
 reg.waiting={};await health.run(true);
 assert.equal(health.state.title,'Update ready');assert.equal(count('CJ_OFFLINE_CHECK'),1);
 assert.equal(count('CJ_OFFLINE_REPAIR'),1);assert.equal(count('update'),1);
});
test('Folio never contacts a service worker and denied persistence does not break checks',async()=>{
 const portable=setup({file:true});await portable.health.run();assert.deepEqual(portable.calls,['imports']);
 assert.equal(portable.health.state.title,'Local file');portable.health.frequency(168);
 portable.clock.time+=167*hour;portable.callbacks.interval();await tick();assert.deepEqual(portable.calls,['imports']);
 portable.clock.time+=hour;portable.callbacks.interval();await tick();assert.deepEqual(portable.calls,['imports','imports']);
 const blocked=setup({blocked:true});await blocked.health.run();
 assert.equal(blocked.health.state.temporary,true);assert.equal(blocked.health.state.title,'Offline ready');
});
