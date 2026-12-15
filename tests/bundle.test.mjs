import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync,crc32} from 'node:zlib';
globalThis.window = {acorn:(await import('../docs/acorn.js')).default};
await import('../docs/guard.js');
await import('../docs/bundle.js');
const pack = window.bundleFiles;
const file = (path,data) => Object.assign(new File([data],path.split('/').pop()),{webkitRelativePath:path});
const page = '<!doctype html><title>A &amp; B</title><link rel="stylesheet" href="styles/theme.css"><script src="go.js"></script><img src="picture%201.png">';
const files = [['app/index.html',page],['app/extra.html','other'],['app/styles/theme.css','h1{background:url("../picture 1.png?v=2")}'],['app/picture 1.png','abc'],['app/go.js','throw Error("not during import")']];
function zip(entries,{stored=false,flags=0,delta=0,crcDelta=0}={}) {
  const local = [], central = [];
  let offset = 0;
  for (const [path,text] of entries) {
    const name=Buffer.from(path), data=Buffer.from(text);
    const raw=stored ? data : deflateRawSync(data);
    const l=Buffer.alloc(30), c=Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);
    l.writeUInt16LE(flags,6);l.writeUInt16LE(stored?0:8,8);
    l.writeUInt32LE((crc32(data)+crcDelta)>>>0,14);l.writeUInt32LE(raw.length,18);
    l.writeUInt32LE(data.length+delta,22);l.writeUInt16LE(name.length,26);
    c.writeUInt32LE(0x02014b50);l.copy(c,6,4,30);
    c.writeUInt32LE(offset,42);
    local.push(l,name,raw);central.push(c,name);
    offset+=l.length+name.length+raw.length;
  }
  const e=Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50);
  e.writeUInt16LE(entries.length,8);e.writeUInt16LE(entries.length,10);
  e.writeUInt32LE(Buffer.concat(central).length,12);e.writeUInt32LE(offset,16);
  return file('kit.zip', Buffer.concat([...local,...central,e]));
}
test('folder, deflate and stored ZIPs produce identical offline output',async () => {
  const [a] = await pack(files.map(([path,value]) => file(path,value)));
  assert.equal(a.name,'A & B');
  assert.equal(a.warning,undefined);
  assert.equal(a.html.match(/data:image\/png;base64,YWJj/g).length,2);
  assert.ok(a.html.includes('<script>throw Error'));
  for (const stored of [false,true]) {
    const output = await pack([zip(files,{stored})]);
    assert.equal(output.length,1);
    assert.equal(output[0].html,a.html);
    assert.equal(output[0].filename,'kit.zip');
  }
});
test('loose apps keep scripts inert, flag modules, fetch and missing or external assets',async () => {
  const [a,b]=await pack([file('a.html','<script type="module" src="mod.js"></script><script>fetch("/a")</script><img src="foo">'),file('b.html','<img src="https://example.com/test">')]);
  assert.match(a.warning,/ES modules.*Fetch.*Missing/);
  assert.match(b.warning,/Online/);
});
test('invalid archives have individual failures, independent ZIPs open',async () => {
  const main=[['index.html','Hello']];
  const results = await pack([
    zip(main,{flags:1}),zip(main,{delta:1<<26}),zip(main,{delta:-1}),zip(main,{crcDelta:1}),
    zip([...main,...main]),zip([['../index.html','x']]),zip([['hello.txt','x']]),
    file('broken.zip','x'),zip(main)
  ]);
  assert.equal(results.length,9);
  for (const r of results.slice(0,-1)) assert.ok(r.error, JSON.stringify(r));
  assert.equal(results.at(-1).html,'Hello');
});
test('large repeated assets respect compiled size limit',async () => {
 const [a] = await pack([file('a.html','<img src="a.png">'.repeat(10)),file('a.png',new Uint8Array(1<<20))]);
 assert.match(a.error,/12 MiB/);
});

test('GUARD checks unused JS, alternate pages, CSS, modules and nested content separately',async()=>{
 const entries=[['index.html','<title>A</title><script src="app.js"></script>'],
  ['app.js','if(false)fetch("https://first.example.invalid/api");'],
  ['other.html','<meta http-equiv=refresh content="0;url=//second.example.invalid">'],
  ['unused.mjs','if(false) navigator.clipboard.readText()'],
  ['nested.zip','opaque'],['extra.css','body{background:url(//img.example.invalid/test)}']];
 for(const f of [[zip(entries)],[zip(entries,{stored:true})],entries.map(([name,text])=>file('folder/'+name,text))]){
  const rows=await pack(f);
  assert.equal(rows.length,1);
  const r=rows[0];assert.ok(r.guardPack,r.error);
  const g=window.JuiceGuard.review(r.html,r.guardPack);
  assert.equal(g.files,5);
  assert.deepEqual(g.app.items.map(i=>i.id),['fetch']);
  assert.deepEqual(g.extra.map(i=>i.id).sort(),['asset','clipboard','opaque','redirect']);
  assert.ok(g.extra.some(i=>i.file.endsWith('unused.mjs')));
  assert.equal(g.level,3);
 }
});
test('GUARD does not waive a CRC failure in an unused script',async()=>{
 const z=zip([['index.html','<p>Hi</p>'],['unused.js','const sentinel=17;']],{stored:true});
 const raw=Buffer.from(await z.arrayBuffer());raw[raw.indexOf('sentinel')]^=1;
 const [r]=await pack([file('broken.zip',raw)]);
 assert.match(r.error,/integrity/);assert.equal(r.html,undefined);
});
test('GUARD rejects a missing scanner and keeps non-app ZIPs in document mode',async()=>{
 const save=window.JuiceGuard;
 try{
  window.JuiceGuard=undefined;
  const [broken,doc]=await pack([zip([['index.html','sample']]),zip([['notes.txt','sample']])]);
  assert.ok(broken.error&&!broken.html);assert.match(doc.error,/No HTML/);
 }finally{window.JuiceGuard=save;}
});
