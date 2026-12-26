import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import C from '../docs/apps/crate-map/core.js';
const seed=JSON.parse(readFileSync(new URL('../docs/apps/crate-map/starter.json',import.meta.url)));
const t={position:1,title:'One',artist:'Léa',version:'Full',url:'https://example.org/song'};
const sample={id:'CJ-001',title:'Sample',url:'https://example.org',tracks:[t],tracklist_status:'complete',updated_at:'2026-12-17'};
const current={revision:'0000000000000000',crates:C.list([sample])};
const privateList=crates=>({format:'crate-juice-library-v1',visibility:'private',crates});
test('public offline seed has covers and never contains the owner overlay',()=>{
 assert.equal(seed.owner,undefined);
 const checked=C.list(seed.crates);
 assert.ok(checked.length>=285);
 assert.ok(checked.every(c=>seed.covers[c.id]&&c.visibility==='public'&&(c.source_platform!=='private'||!c.tracks.length)));
 assert.equal(checked.length,C.merge(checked,[]).length);
 assert.throws(()=>C.list([{...sample,visibility:'private'}]));
 assert.match(C.searchKey(sample),/lea/);
});
test('public update verifies content, stable revision and coverage before replacing anything',async()=>{
 const files={'catalogue.json':JSON.stringify([sample,{...sample,id:'CJ-002'}]),'app.js':'throw Error()','style.css':'a','template.html':'b'};
 const revision=await C.digest(Object.values(files).join(''));
 files['revision.json']=JSON.stringify({revision,entries:2,complete_tracklists:2});
 const next=await C.publicUpdate(current,async key=>files[key]);
 assert.equal(next.crates.length,2);
 const requested=[];
 assert.equal(await C.publicUpdate(next,async key=>{requested.push(key);return files[key]}),null);
 assert.deepEqual(requested,['revision.json']);
 let count=0;
 await assert.rejects(C.publicUpdate(current,async key=>key==='revision.json'&&count++?files[key].replace(revision,'dddddddddddddddd'):files[key]));
 await assert.rejects(C.publicUpdate(current,async key=>key==='catalogue.json'?'[]':files[key]));
 await assert.rejects(C.publicUpdate(current,async()=>'<html>sign in</html>'));
 await assert.rejects(C.publicUpdate(current,async()=>{throw Error('offline')}));
 assert.equal(current.crates.length,1);
});
test('regressions, duplicate IDs, broken ordering and unsafe links are rejected',()=>{
 for(const a of [[sample,sample],[{...sample,tracks:[{...t,position:2}]}],[{...sample,url:'javascript:void(0)'}],[{...sample,tracks:[{...t,url:'http://user:pw@example.org'}]}]])assert.throws(()=>C.list(a));
 for(const row of [[],[{...sample,tracks:[]}],[{...sample,tracklist_status:'partial'}],[{...sample,updated_at:'2020-01-01'}]])assert.throws(()=>C.validateUpgrade(current.crates,row));
});
test('private layer survives public replacement and refuses login HTML and wrong nonces',()=>{
 const owner={...sample,title:'My hidden list',visibility:'private'};
 const data=privateList([owner]),packet={type:'juice:owner-crates',nonce:'n',revision:'1234567890abcdef',payload:data};
 const update=C.ownerUpdate(current,packet,'n');
 assert.equal(C.merge(current.crates,update.crates)[0].title,owner.title);
 assert.equal(C.ownerUpdate(update,{...packet,payload:null},'n'),null);
 assert.throws(()=>C.ownerUpdate(current,packet,'wrong'));
 assert.throws(()=>C.ownerUpdate(current,{...packet,payload:'login'},'n'));
 assert.throws(()=>C.imported('<html>login</html>',[]));
 const html='<script>window.CJ_OFFLINE='+JSON.stringify([owner])+';</script><script>throw Error()</script>';
 assert.deepEqual(C.imported(html,[]),C.imported(JSON.stringify(data),[]));
 assert.equal(C.overlay(privateList([{...owner,tracks:[{...t,url:'file:///private/example'}]}]))[0].tracks[0].url,'');
});
test('YouTube replay splits on 50 and never omits an unmatched row',()=>{
 const tracks=Array.from({length:102},(_,i)=>({youtube_id:String(i).padStart(11,'0')}));
 assert.deepEqual(C.queues(tracks).map(q=>q.split(',').length),[50,50,2]);
 assert.deepEqual(C.queues(tracks.concat(t)),[]);
});
