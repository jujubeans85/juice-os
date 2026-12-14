// Run with node --test tests/desk.model.mjs. Exercises the deployed model in isolation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const src = readFileSync(new URL('../docs/desk.js',import.meta.url),'utf8');
const model = src.slice(0,src.indexOf('const paths=')) +
  'return {build,blank,unpack,setNote,monday,shift,today};})();';
const {build,blank,unpack,setNote,monday,shift,today}=runInNewContext(model);

test('v1 imports the original pilot week, not this device’s current week',()=>{
  const old=build();
  old.who=1; old.day=6;
  const state=unpack(old);
  assert.equal(state.version,2);
  assert.equal(state.date,'2026-12-20');
  assert.equal(state.people.length,4);
  assert.equal(state.people[0].notes.length,14);
  const keys=state.people[0].notes.map(n=>n.date+'@'+n.time);
  assert.equal(new Set(keys).size,14);
  assert.ok(keys.includes('2026-12-14@10:00'));
  assert.ok(keys.includes('2026-12-14@16:30'));
  assert.equal(state.people[1].notes.length,4);
  assert.equal(state.people[1].notes[3].pin,true);
  assert.equal(state.people[1].notes[3].date,'2026-12-20');
  assert.equal(JSON.stringify(unpack(JSON.parse(JSON.stringify(state)))),JSON.stringify(state));
});

test('time slots belong to one person, one date and one time',()=>{
  const [a,b]=unpack(build()).people;
  const input={date:'2026-12-14',time:'10:00',text:'Test'};
  assert.match(setNote(a,-1,input),/another/);
  assert.equal(setNote(b,-1,input),'');
  assert.equal(setNote(a,-1,{...input,date:'2026-12-21'}),'');
  const n=a.notes[14];
  assert.equal(n.pin,true);
  n.approved=true;
  assert.match(setNote(a,14,{...input,date:n.date,time:'09:30'}),/Unpin/);
  assert.match(setNote(a,14,{...input,date:'2026-12-25'}),/Unpin/);
  assert.equal(n.approved,true);
  assert.equal(setNote(a,14,{...input,date:n.date,text:'Changed'}),'');
  assert.equal(n.approved,false);
  assert.equal(n.pin,true);
});

test('invalid backups rejected before overwrite',()=>{
  for (const change of [
    s=>s.people.push(null),s=>s.who=3,s=>s.version=9,s=>s.date='2026-02-30',
    s=>s.people[0].notes[0].time='00:60',s=>s.people[0].notes[0].text='',
    s=>s.people[0].notes[0].pin=1,s=>s.people[0].paused='false',
    s=>s.people[0].notes.push(s.people[0].notes[0])
  ]) {
    const s=unpack(build());
    change(s);
    assert.throws(()=>unpack(s));
  }
  assert.equal(unpack(blank()).people.filter(Boolean).length,0);
});

test('Sydney date boundaries and clock changes use calendar days',()=>{
  for(const [instant,expected] of [
    ['2026-01-01T13:15Z','2026-01-02'],
    ['2026-07-01T13:15Z','2026-07-01']
  ]) {
    assert.equal(today(new Date(instant)),expected);
  }
  for(const d of ['2026-04-05','2026-10-04']) {
    assert.equal(shift(monday(d),6),d);
    assert.equal(monday(shift(d,1)),shift(d,1));
  }
});
test('a fresh install opens empty and only neutral examples are available on request',()=>{
 assert.ok(src.includes('source===null ? blank()'));
 assert.equal(build().people.map(p=>p?.name).join(','),'Example A,Example B,,');
 assert.ok(build().people.every(p=>!p||p.notes.every(n=>/sample|example/.test(n.text))));
});
