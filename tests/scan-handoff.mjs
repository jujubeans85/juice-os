import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../docs/apps/scan/'+file,import.meta.url),'utf8');
const scripts=Object.fromEntries([...read('index.html').matchAll(/<script data-component="([^"]+)">([\s\S]*?)<\/script>/g)]
  .map(([,name,src])=>[name,src]));
const link='https://www.youtube.com/watch?v=abcdefghijk';

function scanner(autoCans=true){
  const messages=[],elements=new Map();
  const getElementById=id=>{
    if(!elements.has(id))elements.set(id,{open:false});
    return elements.get(id);
  };
  const ctx=vm.createContext({URL,document:{getElementById},localStorage:{setItem(){}},
    parent:{postMessage:m=>messages.push(m)},location:{origin:'https://example.invalid'},
    navigator:{onLine:true},TrackPortableLookup:()=>assert.fail('Unexpected external lookup')});
  ctx.window=ctx;
  vm.runInContext(scripts['track-core.js'],ctx);
  vm.runInContext(scripts['command-builder.js'],ctx);
  vm.runInContext(read('recordings.js'),ctx);
  // Exercise the actual controller and packet builder without starting the page UI.
  vm.runInContext(scripts['app.js'].replace('  setup();',`
    window.scan={state,armTransfer,deliver,renderHandoff,setLookup,
      busy(job,pending=false){batch=job;autoPending=pending;}};
  `),ctx);
  const rows=[{artist:'West',title:'Dusk',youtube:link}];
  const {state,armTransfer}=ctx.scan;
  state.autoCans=autoCans;
  state.sources=[{kind:'image',layout:'auto',phase:'ready',rows}];
  armTransfer();
  return {...ctx.scan,rows,messages,navigator:ctx.navigator,button:getElementById('send-cans')};
}

function held(scan){
  scan.renderHandoff();
  assert.equal(scan.button.disabled,true);
  scan.deliver();
  scan.deliver(true); // A stale click must be harmless even when the control is disabled.
  assert.equal(scan.messages.length,0);
}

test('first link never bypasses queued OCR, the debounce, an active lookup or Stop',()=>{
  const scan=scanner();
  const image={kind:'image',rows:[]};
  scan.state.sources.push(image);
  for(const phase of ['waiting','reading','error']){
    image.phase=phase;
    held(scan);
  }
  scan.state.sources.pop();
  scan.busy(null,true);held(scan);
  scan.busy({});held(scan);
  scan.busy(null);scan.state.lookupPaused=true;held(scan);
});

test('unreviewed stacked lines block automatic and manual handoff',()=>{
  const scan=scanner();
  scan.rows.push(...['Rain','North','Clouds','East'].map(title=>({title})));
  held(scan);
});

test('an offline, partial, stale or edited lookup cannot complete an unlinked row',()=>{
  const scan=scanner();
  const row={artist:'North',title:'Dawn'};
  scan.rows.push(row);
  scan.navigator.onLine=false;held(scan);
  scan.navigator.onLine=true;
  scan.setLookup(row,'youtube',[],Date.now());
  for(const checkedAt of [0,Date.now()-2*86400000]){
    scan.setLookup(row,'soundcloud',[],checkedAt,Date.now(),1);
    held(scan);
  }
  scan.setLookup(row,'soundcloud',[],Date.now());
  row.title='Dawn (Extended Mix)';
  held(scan);
});

for(const auto of [false,true])test((auto?'automatic':'manual')+' handoff keeps checked gaps and sends once',()=>{
  const scan=scanner(auto);
  const row={artist:'North',title:'Dawn'};
  scan.rows.push(row);
  for(const p of ['youtube','soundcloud'])scan.setLookup(row,p,[],Date.now());
  scan.renderHandoff();
  assert.equal(scan.button.disabled,false);
  scan.deliver();
  assert.equal(scan.messages.length,Number(auto));
  scan.deliver(true);scan.deliver(true);
  assert.equal(scan.messages.length,1);
  const [packet]=scan.messages;
  assert.equal(packet.type,'juice:links');
  assert.deepEqual(Array.from(packet.rows,r=>r.url),[link,'']);
  assert.equal(packet.rows[1].title,row.title);
});

test('Scanner holds 251 rows and hands off all 250 in order after correction',()=>{
  const scan=scanner();
  for(let i=1;i<=250;i++)scan.rows.push({artist:'Act',title:'Title '+i,
    youtube:'https://www.youtube.com/watch?v='+String(i).padStart(11,'0')});
  held(scan);
  assert.match(scan.button.textContent,/250/);
  scan.rows.pop();
  scan.deliver();
  assert.equal(scan.messages.length,1);
  assert.equal(scan.messages[0].rows.length,250);
  assert.deepEqual(Array.from(scan.messages[0].links),scan.rows.map(row=>row.youtube));
});

test('completed searches with zero links preserve every row for Cans review',()=>{
  const scan=scanner();
  const [row]=scan.rows;
  delete row.youtube;
  for(const p of ['youtube','soundcloud'])scan.setLookup(row,p,[],Date.now());
  scan.deliver();
  assert.equal(scan.messages.length,1);
  assert.equal(scan.messages[0].links.length,0);
  assert.equal(scan.messages[0].rows[0].title,row.title);
});
