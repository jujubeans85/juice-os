import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const dist=f=>readFileSync(new URL('../docs/'+f,import.meta.url),'utf8');
const window={};
vm.runInNewContext(dist('pins.js'),{window});
const p=window.JuicePins;
const id=()=>'3'.repeat(24);

test('exact names and simple Apple run or edit links always produce single-target URLs',()=>{
 for(const name of ['Swell','Pause & Play? #9','My + 👍 / Loop=1', '10% softer','Māori · 海', 'A?x=1&input=clipboard','%25 & "clip"',"'single'"]){
  for(const edit of [true,false]){
   const url=p.url(name,edit);
   assert.equal(p.parse(url),name);
   const u=new URL(url);
   assert.equal(u.protocol,'shortcuts:');
   assert.equal(u.hostname,edit?'open-shortcut':'run-shortcut');
   assert.deepEqual([...u.searchParams],[['name',name]]);
   assert.equal(u.hash,'');
  }
 }
 assert.equal(p.parse('  Night time  '),'Night time');
 assert.equal(p.parse('shortcuts://run-shortcut?name=100%2520'), '100%20');
});
test('pastes reject hidden actions, added inputs, redirects, callback schemes and malformed values',()=>{
 for(const s of [null,'',' ','\ud83e','\u202eTest','abc\rdef','x'.repeat(257),'shortcuts://run-shortcut?name=hello&input=clipboard',
  'shortcuts://x-callback-url/run-shortcut?name=Hello','shortcuts://create-shortcut','shortcuts://run-shortcut?name=f#other',
  'shortcuts://run-shortcut?name=%00','shortcuts://run-shortcut?name=%xx','http://x.test','javascript:noop','data:,tag','file://a']){
  assert.throws(()=>p.parse(s))
 }
});
test('staging changes nothing, duplicate targets reuse the original ID, icon and short label',()=>{
 const cfg={custom:[],hidden:[]};
 const newPin=p.resolve(cfg.custom,'Morning & noon',id);
 assert.equal(cfg.custom.length,0);
 p.save(cfg,newPin);cfg.custom[0].name='Coffee';cfg.custom[0].tint=6;
 cfg.hidden=[newPin.id];
 const existing=p.resolve(cfg.custom,p.url(newPin.target),()=>assert.fail('must not allocate an id'));
 p.save(cfg,existing);
 assert.equal(cfg.custom.length,1);assert.equal(cfg.hidden.length,0);
 const updated=p.resolve(cfg.custom,'Afternoon',id,existing);p.save(cfg,updated);
 assert.equal(cfg.custom[0].target,'Afternoon');assert.equal(cfg.custom[0].name,'Coffee');assert.equal(cfg.custom[0].tint,6);
 const extra=p.resolve(cfg.custom,'Other',()=>'2'.repeat(24));p.save(cfg,extra);
 assert.throws(()=>p.resolve(cfg.custom,'Other',id,updated));
 assert.throws(()=>p.save(cfg,{...updated,target:'Other'}));
 assert.equal(cfg.custom[0].target,'Afternoon');
});
test('long names and reserved dock labels are disambiguated without changing the destination',()=>{
 const a=p.resolve([{name:'Message Desk'}],'Message Desk',id);
 assert.equal(a.name,'Message Desk · 2');assert.equal(a.target,'Message Desk');
 const b=p.resolve([],'z'.repeat(37)+'🎚️🎶',id);
 assert.ok(b.name.length<=38);assert.equal(b.name.length,37);
 assert.ok(p.url(b.target).endsWith('%F0%9F%8E%B6'));
});
test('pin restore has a closed schema and rejects duplicate targets',()=>{
 const a=p.resolve([],'Hello',id),targets=new Set();p.validate(a,targets);
 assert.throws(()=>p.validate({...a,id:'d'.repeat(24)},targets));
 for(const extra of [{file:'file.other'},{url:'https://example.net'},{html:'test'},{target:'shortcuts://create-shortcut'},{target:1},{previous:{}}]){
  assert.throws(()=>p.validate({...a,...extra},new Set()))
 }
});
test('the same helper is present in both offline exports',()=>{
 for(const edition of ['JUICE-OS.html','JUICE-Icon-Studio.html']){
  const html=dist(edition);
  assert.equal(html.split(dist('pins.js')).length,2);
  assert.ok(html.indexOf(dist('pins.js'))<html.indexOf(dist('studio.js')))
 }
});
