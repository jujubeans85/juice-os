import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const load=f=>readFileSync(new URL('../docs/'+f,import.meta.url),'utf8');
const calls=[];
function forbidden(){calls.push('unexpected');throw Error('No browser calls during inspection');}
const env=vm.createContext({TextDecoder,URL,atob,fetch:forbidden,WebSocket:forbidden,
  XMLHttpRequest:forbidden,DOMParser:forbidden,Image:forbidden,document:{createElement:forbidden}},
  {codeGeneration:{strings:false,wasm:false}});
vm.runInContext('window=globalThis;',env);
for(const f of ['acorn.js','guard.js'])vm.runInContext(load(f),env);
const G=env.JuiceGuard, scan=html=>G.inspect(html), script=code=>scan('<script>'+code+'</script>');
const ids=report=>new Set(report.items.map(i=>i.id));
function contains(report,...expected) {
  const codes=ids(report);
  for(const id of expected) assert.ok(codes.has(id),id+' missing in '+[...codes]);
}
const hash=t=>createHash('sha256').update(t).digest('hex');

test('plain offline HTML, local storage, inline media, comments and explanatory prose stay quiet',()=>{
  const result=scan('<title>Pocket Notes</title><p>fetch("demo")</p><img src="data:image/png;base64,AA=="><a href="#notes">Notes</a>'+
    '<!-- <iframe src="//example.invalid"></iframe> -->'+
    '<script>/* fetch("/demo") */ const s="navigator.geolocation";localStorage.setItem("k","v");'+
    'const s2="http://www.w3.org/2000/svg"; document.body.textContent="Hi";</script>');
  assert.equal(result.level,0);
  assert.equal(result.items.length,0);
});
test('the scanner neither requests external images nor executes imports, inline handlers or scripts',()=>{
  const r=scan('<img src="//images.example.invalid/x" onerror="fetch(\'/test\')">'+
    '<iframe src="https://frames.example.invalid"></iframe><script>window.wasRun=true; fetch("/test")</script>');
  contains(r,'asset','frame','remote','fetch');
  assert.equal(env.wasRun,undefined);assert.deepEqual(calls,[]);
});
test('canonical origins only, without URL credentials, paths or queries',()=>{
  const r=scan('<meta http-equiv="refresh" content="0; url=HTTP://ignored:PASSWORD@127.0.0.1:8080/private?token=SECRET">'+
    '<a href="https&colon;//bücher.example.invalid">Profile</a><a href="//bit.ly/example">Link</a>');
  contains(r,'redirect','credentials','insecure','numeric','unusual','link');
  const encoded=JSON.stringify(r);
  assert.match(encoded,/http:\/\/127.0.0.1:8080/);
  assert.match(encoded,/xn--bcher-kva/);
  assert.doesNotMatch(encoded,/PASSWORD|private|token|SECRET|ignored/);
});
test('CSS, srcset, script modules, form actions and embedded pages are visible',()=>{
  const r=scan('<link rel=preconnect href="//edge.example.invalid"><style>@import "https://css.example.invalid/theme";'+
    'a{background:url(//picture.example.invalid/x)}</style><img srcset="local 1x, //large.example.invalid/x 2x">'+
    '<form action="https://forms.example.invalid/submit"></form><script type=module src="//scripts.example.invalid/start.js"></script>'+
    '<iframe srcdoc="&lt;img src=&quot;//inner.example.invalid&quot;>"></iframe>');
  contains(r,'fetch','asset','form','remote','frame');
  for(const name of ['css','picture','large','forms','scripts','inner','edge'])
    assert.ok(r.items.some(x=>x.origin==='https://'+name+'.example.invalid'),name);
});
test('finds static and computed requests, background channels, redirects, browser capabilities',()=>{
  const r=script(String.raw`if(false){
    const host="https://notes.example.invalid";window["fe"+"tch"](host+"/sync");
    navigator.sendBeacon("/ping");new XMLHttpRequest();new WebSocket("wss://s.example.invalid");
    new EventSource("/listen");new RTCPeerConnection();navigator.serviceWorker.register("/demo.js");
    location.replace("/welcome");window.location.href="//new.example.invalid";
    navigator.clipboard.readText();navigator.mediaDevices.getUserMedia({audio:true});
    navigator.mediaDevices.getDisplayMedia();navigator.geolocation.getCurrentPosition(show);
    navigator.permissions.query({name:"camera"});navigator.bluetooth.requestDevice({});
    showOpenFilePicker(); navigator.credentials.get({}); import("./data.mjs");
  }`);
  contains(r,'fetch','beacon','socket','sw','redirect','clipboard','microphone','display','geo','permission','devices','files','identity','loader');
  assert.ok(r.items.some(i=>i.id==='fetch'&&i.origin==='https://notes.example.invalid'));
  assert.ok(r.items.some(i=>i.id==='redirect'&&i.origin==='https://new.example.invalid'));
});
test('identifies obfuscation cues and dynamic code without evaluating it',()=>{
  const r=script(String.raw`if(false){const s="\x68\x65\x6c\x6c\x6f"; atob("SGk=");new Function("return 7");eval("1+1");}`);
  contains(r,'hidden','dynamic','encoded');
  assert.deepEqual(calls,[]);
});
test('template controls and embedded JavaScript URLs are checked as text',()=>{
  const code=Buffer.from('window.wasRun=true; if(false) navigator.clipboard.readText()').toString('base64');
  const r=scan('<script>const ui=`<input type="file" capture>`;</script><script src="data:text/javascript;base64,'+code+'"></script>');
  contains(r,'files','media','inline','clipboard');
  assert.equal(env.wasRun,undefined);
  contains(scan('<script src="data:text/javascript;base64,***"></script>'),'activeData');
});
test('a broken script warns about partial coverage and scan limits stop instead of passing',()=>{
  const bad=script('let = ; fetch("https://demo.invalid")');
  contains(bad,'invalid','fetch');assert.equal(bad.level,3);
  assert.throws(()=>scan(Array.from({length:121},(_,k)=>'<img src="//i'+k+'.example.invalid">').join('')),/too complex/);
  assert.throws(()=>scan('<b>'.repeat(70001)),/too complex/);
});
test('update diff ignores secret query changes but flags new origins, capability changes and missing APIs',()=>{
  const old=script('fetch("https://a.example.invalid/one?x=1"); navigator.geolocation.getCurrentPosition(ok)');
  const current=script('fetch("https://a.example.invalid/one?x=2"); fetch("https://b.example.invalid/one");navigator.clipboard.readText();');
  const d=G.compare(current,old);
  assert.equal(d.added.length,2);
  assert.ok(d.added.some(i=>i.origin==='https://b.example.invalid'));
  assert.equal(d.removed.length,1);assert.equal(d.removed[0].id,'geo');
});
test('receipt follows only the approved SHA-256 under the current rule version',()=>{
  const a=hash('first'),b=hash('second'),record={hash:a,guard:G.stamp(a)};
  assert.equal(G.approved(record,a),true);
  assert.equal(G.approved(record,b),false);assert.equal(G.approved({hash:a},a),false);
  record.guard.version++;assert.equal(G.approved(record,a),false);
  assert.throws(()=>G.stamp(''),/SHA-256/);
});
test('review does not persist source snippets or display text controls in filenames',()=>{
  const r=G.inspect('<script>if (false) fetch("/private?name=demo");</script>','\u202ereview.js');
  assert.equal(r.items[0].file,'�review.js');
  assert.doesNotMatch(JSON.stringify(r),/private|name=demo/);
});

test('an update adding camera and POST on an existing host still has two new findings',()=>{
  const before=script('navigator.mediaDevices.getUserMedia({audio:true,video:false});fetch("https://sample.invalid/")');
  const after=script('navigator.mediaDevices.getUserMedia({audio:true,video:{width:480}});fetch("https://sample.invalid/",{method:"POST",body:"demo"})');
  const delta=G.compare(after,before);
  assert.deepEqual(Array.from(delta.added,i=>i.id).sort(),['camera','transmit']);
  assert.equal(delta.removed.length,0);
});
test('CSS imports and ordinary forms are distinct from explicit external form targets',()=>{
  const r=scan('<style>@import url("https://fonts.example.invalid/a");</style><form id=notes><input></form>');
  contains(r,'asset','localForm');assert.equal(ids(r).has('form'),false);
  assert.equal(r.items[0].origin,'https://fonts.example.invalid');
});
