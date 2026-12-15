// Run only via the fresh offline context in tests/run-browser.py.
(async function exerciseRecovery(){
'use strict';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const wait=n=>new Promise(ok=>setTimeout(ok,n));
const ensure=(c,m='Assertion failed')=>{if(!c) throw Error(m)};
const till=async(pred,desc='',n=250)=>{for(let i=0;i<n;i++){let v=pred();if(v)return v;await wait(25)}throw Error('Timeout '+desc+'\n'+$('#panel').innerText.slice(0,450))};
const button=s=>$$('#panel button').find(b=>!b.disabled&&b.getClientRects().length&&(typeof s==='string'?s===b.textContent.trim():s.test(b.textContent.trim())));
const press=async(s)=>{(await till(()=>button(s),s)).click();await wait(40)};
const status=()=>$('#title').innerText+'\n'+$('#panel').innerText+'\n'+$('#toast').textContent;
const setField=(e,v)=>{if(typeof e==='string')e=$(e);e.value=v; for(let type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}))};
const uploads=[],downloads=[],urls=new Map();
let inputClick=HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click=function(){
 if(this.type==='file'){
   const f=uploads.shift();ensure(f,'Select file missing');
   const dt=new DataTransfer();dt.items.add(f);this.files=dt.files;this.dispatchEvent(new Event('change',{bubbles:true}))
 }else inputClick.call(this)
};
let originalURL=URL.createObjectURL.bind(URL);
URL.createObjectURL=(blob)=>{let url=originalURL(blob);urls.set(url,blob);return url};
HTMLAnchorElement.prototype.click=function(){
 if(this.download){let blob=urls.get(this.href);ensure(blob,'Download blob missing');downloads.push(new File([blob],this.download,{type:blob.type}));return;}
 throw Error('Unexpected external link')
};
const db=await new Promise((ok,no)=>{let q=indexedDB.open('juice.os.github',1);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const get=k=>new Promise((ok,no)=>{let q=db.transaction('store','readonly').objectStore('store').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const deskKey='juice.os.github.desk.v2',appId='ef'.repeat(12),docId='ad'.repeat(12),photoId='ac'.repeat(12);
ensure(location.protocol==='file:'&&window.JUICE_FILE&&(round_no>0||(localStorage.length===0&&await get('cfg')===undefined)),'Requires a fresh disposable context');
const canvas=document.createElement('canvas');canvas.width=5;canvas.height=5;
const html='<title>Fox tool</title><p>'+('A🔷🐋Z '.repeat(115000))+'</p>';
const fiction={type:'juice-os-v1',config:{v:1,clock24:true,style:'mono',rev:1,custom:[
 {kind:'html',name:'Fox tool',icon:'code',id:appId,version:2,tint:1,html,previous:{version:1,html:'<title>Fox tool</title><p>old</p>'}},
 {kind:'text',name:'Sample doc',icon:'page',id:docId,version:1,tint:2,html:'Single fictional entry.'}
 ],order:['desk',appId,docId],hidden:['scan'],paper:photoId,photos:[{id:photoId,data:canvas.toDataURL('image/jpeg')}]},
 states:[[appId,{fox:'Fictional save 123 🌿'}]],desk:{version:2,sample:false,who:0,date:'2026-01-03',people:[{name:'Fox',paused:false,notes:[{date:'2026-01-03',time:'12:01',text:'Fictional words.',pin:true,approved:true}]},null,null,null]}};
const legacy=new File([JSON.stringify(fiction)],'test.json',{type:'application/json'});
const compare=async()=>{
 const c=await get('cfg'),a=c.custom.find(a=>a.id===appId),d=c.custom.find(a=>a.id===docId);
 ensure(a&&d,'IDs'); ensure(await get(a.file)===html,'HTML mismatch');
 ensure(await get(a.previous.file)===fiction.config.custom[0].previous.html,'older app');
 ensure(await get(d.file)===fiction.config.custom[1].html,'doc mismatch');
 ensure((await get('state.'+appId)).value.fox===fiction.states[0][1].fox,'app save mismatch');
 ensure(c.paper===photoId&&c.photos[0].data===fiction.config.photos[0].data,'photo mismatch');
 ensure(c.order.join()===fiction.config.order.join()&&c.hidden.join()==='scan','order, hidden');
 const desk=JSON.parse(localStorage.getItem(deskKey));
 ensure(desk.people[0].notes[0].pin&&desk.people[0].notes[0].text==='Fictional words.','Desk');
};
const openSettings=()=>$('#settings').click();
const tests=[];
const note=s=>tests.push(s);
const key='example🐳River 09 0042';
const fill=(k=key)=>{const list=$$('#panel input[type=password]').filter(e=>e.getClientRects().length);ensure(list.length,'No password field');for(let e of list)setField(e,k)};
const closeModal=()=>{if($('#modal').open)$('#dismiss').click()};
const openFile=async file=>{closeModal();openSettings();uploads.push(file);await press('Verify or restore');};
const check=async(k=key)=>{await till(()=>$('#panel input[type=password]'),'password');fill(k);await press('Check file')};
const verify=async()=>{await till(()=>$('#title').textContent==='Backup verified','Verified');return status()};
if(scenario==='volume'){
const seeds=8,chars=4*1024*1024,ids=Array.from({length:seeds},(_,i)=>('00'+i).padStart(24,'a'));
const records=ids.map((id,i)=>({kind:'html',name:'Volume '+i,id,icon:'star',version:1,tint:2,html:'<title>Volume '+i+'</title>'+'x'.repeat(chars)}));
const source={type:'juice-os-v1',config:{v:1,clock24:true,style:'mono',rev:1,custom:records,order:ids,hidden:[],paper:'black',photos:[]},states:[[ids[1],{song:'The violet rabbit'}]],desk:null};
const raw=new File([JSON.stringify(source)],'volume.json');
await openFile(raw);await press('Review restore');await press('Replace local copy');await till(()=>!$('#modal').open,'loaded',1500);
const trace={};const readMethod=IDBObjectStore.prototype.get,stream=Blob.prototype.arrayBuffer;
let reads,parts,maximum;
Blob.prototype.arrayBuffer=function(){maximum=Math.max(maximum,this.size);parts++;return stream.call(this)};
IDBObjectStore.prototype.get=function(k){if(typeof k==='string'&&k.startsWith('file.'))reads++;return readMethod.call(this,k)};
for(const only of [ids[1],'']){
 reads=parts=maximum=0;
 const start=performance.now();
 closeModal();openSettings();await press('Back up to Files');setField('#panel select',only);fill();await press('Prepare backup');
 await till(()=>button('Save to Files'),'download',2400);await press('Save to Files');
 const archive=downloads.shift();
 uploads.push(archive);await press('Verify saved file');await check();
 await till(()=>button('Save receipt'),'receipt',2400);
 trace[only?'single':'full']={bytes:archive.size,bodyReads:reads,blobReads:parts,maxBlobRead:maximum,elapsedMs:Math.round(performance.now()-start)};
 ensure(reads===(only?1:seeds),'Unrelated file read');ensure(maximum<=1048576,'Unbounded input read');
}
return trace

}
if(scenario==='interruption'){
const token='dc'.repeat(12),marker='restore.job.v1';
const files=['file.'+token+'.0','file.'+token+'.1','restore.save.'+token+'.'+appId];
const oldDesk=JSON.stringify(fiction.desk);
function makeDesk(s){const d=structuredClone(fiction.desk);d.people[0].notes[0].text=s;return JSON.stringify(d)}
const newDesk=makeDesk('Partial imaginary replacement'),otherDesk=makeDesk('Subsequent user edit');
const seed=async(n,current)=>{
 const job={token,start:Date.now()-900001,swap:true,before:oldDesk,after:newDesk};
 await new Promise((ok,no)=>{
   const tx=db.transaction('store','readwrite'),s=tx.objectStore('store');tx.oncomplete=ok;tx.onabort=()=>no(tx.error);
   s.add(job,marker);s.add('incoming',files[0]);s.add('prior incoming',files[1]);s.add({fox:'new save'},files[2]);
 });
 localStorage.setItem(deskKey,current);
 ensure(await get(marker),'missing job before reload');
 for(const f of files)ensure(await get(f),'missing staging key');
 db.close();
 return {reload:true,seeded:n,navigatorLocks:!!navigator.locks?.request};
};
if(round_no===0){
 uploads.push(legacy);openSettings();
 await press('Verify or restore');
 await press('Review restore');await press('Replace local copy');await till(()=>!$('#modal').open,'restore close');
 await compare();
 localStorage.setItem('baseline',JSON.stringify(await get('cfg')));
 localStorage.setItem('appSave',JSON.stringify(await get('state.'+appId)));
 return seed(1,newDesk);
}
const notification=$('#toast').textContent;
ensure(notification.includes('Interrupted restore'),'Recovery missing. '+notification);
ensure(await get(marker)===undefined,'job not discarded');
for(const f of files)ensure(await get(f)===undefined,'staged key not discarded');
ensure(JSON.stringify(await get('cfg'))===localStorage.baseline,'catalogue changed');
ensure(JSON.stringify(await get('state.'+appId))===localStorage.appSave,'app save changed');
const c=await get('cfg');
ensure(await get(c.custom[0].file)===html,'app source changed');
ensure(await get(c.custom[0].previous.file)===fiction.config.custom[0].previous.html,'prior source changed');
ensure(await get(c.custom[1].file)===fiction.config.custom[1].html,'doc changed');
if(round_no===1){
 ensure(localStorage.getItem(deskKey)===oldDesk,'lost original desk');
 return {...await seed(2,otherDesk),originalRestored:true,notification};
}
ensure(localStorage.getItem(deskKey)===otherDesk,'lost newer edit');
return {notification,oldDeskRestored:true,editsPreserved:true,noJobOrStaging:true,idsAndSourcesAndDocAndAppAndCatalogueIntact:true};

}
const replace=async()=>{
 await press('Review restore');
 await press('Replace local copy');
 await till(()=>!$('#modal').open,'close restore');
 await compare()
};
const stash=async()=>{
 const c=await get('cfg'),a=c.custom.find(a=>a.id===appId);
 return [c.rev, c.paper, a.file, (await get('state.'+appId)).value.fox, localStorage.getItem(deskKey)].join('|');
};
const modify=async()=>{
 const desk=JSON.parse(localStorage.getItem(deskKey));desk.people[0].notes[0].text='New fictional entry';localStorage.setItem(deskKey,JSON.stringify(desk));
 await new Promise((ok,no)=>{
   const t=db.transaction('store','readwrite');t.oncomplete=ok;t.onabort=()=>no(t.error);
   t.objectStore('store').put({rev:Date.now(),value:{fox:'New fictional entry'}},'state.'+appId);
 });
};
await openFile(legacy);
await till(()=>button('Review restore'),'legacy preview');
ensure(await get('cfg')===undefined&&!localStorage.getItem(deskKey),'Premature legacy restore');
await replace();
note('legacy JSON restored with Unicode, rollback, IDs, wallpaper, app saves, Message Desk pins, document, order and hidden apps');
openSettings();await press('Back up to Files');fill();await press('Prepare backup');
await press('Save to Files');
const backup=await till(()=>downloads.shift(),'saved file');
ensure(backup.size>1100000,'Shorter than expected file');
const text=await backup.text();
for(let secret of ['Fictional words.',appId,'Fox tool','Single fictional entry.',key])ensure(!text.includes(secret),'Exposed content');
note('encrypted export');
uploads.push(backup);await press('Verify saved file');await check();
const summary=await verify();
await press('Save receipt');
const receiptFile=downloads.shift(),receiptText=await receiptFile.text(),receipt=JSON.parse(receiptText);
$('#panel details').open=true;
uploads.push(receiptFile);await press('Compare saved receipt');
await till(()=>status().includes('matches the fingerprint'),'receipt matched');
ensure(receipt.checks.authenticated&&receipt.checks.matchedPreparedFile&&receipt.bytes===backup.size&&receipt.fingerprint===await JuiceArchive.fingerprint(backup),'Incorrect receipt');
for(const secret of [key,appId,'Fictional words.','Fox tool'])ensure(!receiptText.includes(secret),'Receipt leak');
note('receipt matches prepared file, excludes content, names and password');
note('verify re-selected encrypted file');
await modify();
const original=await stash();
const changed=async()=>ensure(await stash()===original,'Premature change');
await openFile(backup);await check('Failing password value');await till(()=>$('#title').textContent==='Could not finish');await changed();
ensure($('#title').textContent!=='Backup verified'&&!button('Review restore'),'Wrong password accepted');
const wrong=status().slice(-280);note('wrong password');
const damaged=new Uint8Array(await backup.arrayBuffer());damaged[damaged.length-1]^=1;
const corrupt=new File([damaged],backup.name,{type:backup.type});
await openFile(corrupt);await check();await till(()=>$('#title').textContent==='Could not finish');await changed();
ensure($('#title').textContent!=='Backup verified'&&!button('Review restore'),'Corruption accepted');
const damagedStatus=status().slice(-280);note('altered final byte');
await openFile(backup);await check();await verify();await changed();
await press('Review restore');await changed();closeModal();await changed();note('cancel after review');
await openFile(backup);await check();await verify();await changed();
await replace();note('encrypted restore');
const keys=()=>new Promise((ok,no)=>{const r=db.transaction('store').objectStore('store').getAllKeys();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const originalKeys=await keys();
const noStaging=async()=>ensure((await keys()).join('|')===originalKeys.join('|'),'Staging leaked');
const fail=async()=>{await till(()=>$('#title').textContent==='Could not finish','Rejected');ensure(!button('Save receipt')&&!button('Review restore'),'False success')};
const review=async file=>{await openFile(file);await check();await verify();await press('Review restore')};
const getFile=async(only='',plain=false)=>{
 closeModal();openSettings();await press('Back up to Files');
 const fields=$$('#panel select');
 setField(fields[0],only);ensure(fields[0].value===only,'Scope');
 if(plain){setField(fields[1],'plain');await press('Prepare unencrypted JSON')}
 else{fill();await press('Prepare backup')}
 await press('Save to Files');return downloads.shift()
};
await review(backup);await modify();
const latest=await stash();await press('Replace local copy');await fail();
ensure(await stash()===latest&&status().includes('Local data changed'),'Concurrent edit lost');
await noStaging();note('newer edit between preview and confirmation refused');
for(const mode of ['quota','abort']){
 await review(backup);
 const nativeDelete=IDBObjectStore.prototype.delete,nativeSet=Storage.prototype.setItem;
 let fired=false;
 if(mode==='quota')Storage.prototype.setItem=function(k,v){
  if(!fired&&k===deskKey){fired=true;throw new DOMException('Simulated storage failure','QuotaExceededError')}
  return nativeSet.call(this,k,v)
 };
 else IDBObjectStore.prototype.delete=function(k){
  if(!fired&&k==='restore.job.v1'){fired=true;this.transaction.abort();return}
  return nativeDelete.call(this,k)
 };
 await press('Replace local copy');await fail();
 Storage.prototype.setItem=nativeSet;IDBObjectStore.prototype.delete=nativeDelete;
 ensure(fired&&await stash()===latest,'Original lost on '+mode);
 await noStaging();note(mode==='quota'?'Desk quota failure rolled back':'database abort after Desk swap rolled back')
}
const justApp=await getFile(appId);
uploads.push(backup);await press('Verify saved file');await check();await fail();
ensure(status().includes('does not match'),'Accepted wrong file');note('different valid archive refused during receipt check');
await openFile(justApp);await check();await verify();
$('#panel details').open=true;uploads.push(receiptFile);
await press('Compare saved receipt');
await till(()=>$('#title').textContent==='Receipt mismatch','receipt mismatch');
ensure(!button('Review restore'),'Mismatch left a restore action');
note('saved receipt comparison accepted same file and blocked a different file');
const deskOnly=await getFile('desk');
ensure(deskOnly.size<4096,'Unexpected desk size');
const small=await getFile(docId);
ensure(small.size<4096,'Unexpected document size');
const docsBefore=(await get('cfg')).custom[1].file;
await new Promise((ok,no)=>{
 const t=db.transaction('store','readwrite');t.oncomplete=ok;t.onabort=()=>no(t.error);
 t.objectStore('store').put({rev:Date.now(),value:{fox:'A different app save'}},'state.'+appId)
});
await review(justApp);await press('Replace this item');await till(()=>!$('#modal').open);
const c=await get('cfg');
ensure(c.custom[1].file===docsBefore&&c.paper===photoId&&c.hidden[0]==='scan','Other data lost');
ensure(JSON.parse(localStorage.getItem(deskKey)).people[0].notes[0].text==='New fictional entry','Desk lost');
ensure((await get('state.'+appId)).value.fox==='New fictional entry','App state lost');
note('single-item restore preserved unrelated entries and current wallpaper');
await openFile(legacy);await replace();
const stateBefore=JSON.stringify(await get('state.'+appId));
await review(deskOnly);await press('Replace this item');await till(()=>!$('#modal').open);
ensure(JSON.parse(localStorage.getItem(deskKey)).people[0].notes[0].text==='New fictional entry','Desk not restored');
ensure(JSON.stringify(await get('state.'+appId))===stateBefore,'Wrong app affected');note('Desk-only restore preserved app data');
const json=await getFile('',true),parsed=JSON.parse(await json.text());
ensure(parsed.type==='juice-os-v1'&&parsed.config.custom[0].html===html&&parsed.config.custom[0].previous.version===1&&!parsed.config.custom[0].file,'JSON mismatch');
uploads.push(json);await press('Verify saved file');await press('Save receipt');
const plainReceipt=JSON.parse(await downloads.shift().text());
ensure(plainReceipt.checks.matchedPreparedFile&&!plainReceipt.checks.authenticated,'Incorrect JSON receipt');
note('plain v1 re-export, matched receipt and unauthenticated status');
const legacyFile=obj=>new File([JSON.stringify(obj)],'kit.json',{type:'application/json'});
parsed.states.push(parsed.states[0]);
await openFile(legacyFile(parsed));await fail();note('duplicate legacy save rejected');
parsed.states.pop();
const icon=document.createElement('canvas');icon.width=icon.height=256;
icon.getContext('2d').fillRect(0,0,256,256);
const art=icon.toDataURL('image/png'),pinId='ef0123456789abcdef123456';
parsed.config.custom.push({id:pinId,kind:'shortcut',target:'Synthetic timer 🪩',name:'Timer',icon:'bolt',tint:3});
parsed.config.iconArt=[{id:pinId,current:art,previous:art}];
parsed.config.perch={kind:'local',version:1,html:'<title>Perch Studio</title><b>PerchPortable</b>'};
parsed.states.push(['perch',{cards:'fictional'}]);
parsed.config.order.unshift(pinId);
const accept=async()=>{await press('Review restore');await press('Replace local copy');await till(()=>!$('#modal').open)};
await openFile(legacyFile(parsed));await accept();
const more=await getFile();
await openFile(legacy);await replace();
await review(more);await press('Replace local copy');await till(()=>!$('#modal').open);
const end=await get('cfg');
ensure(end.order[0]===pinId&&end.iconArt[0].previous===art&&end.iconArt[0].current===art&&end.custom[2].target==='Synthetic timer 🪩','Pins lost');
ensure(await get(end.perch.file)===parsed.config.perch.html&&(await get('state.perch')).value.cards==='fictional','Perch lost');
note('Shortcut targets, Pin artwork, history, Perch source and Perch saves');
await openFile(legacy);await replace();
const addDoc=structuredClone(fiction);
addDoc.config.custom.pop();addDoc.config.order.pop();
await openFile(legacyFile(addDoc));await accept();
await review(small);await press('Add this item');await till(()=>!$('#modal').open);
const last=await get('cfg'),added=last.custom.find(x=>x.id===docId);
ensure(added&&await get(added.file)===fiction.config.custom[1].html&&last.order.join()===addDoc.config.order.join(),'Added document or local dock changed');
note('single document added with original ID');
const emptyPerch=structuredClone(fiction);
emptyPerch.config.perch={kind:'local',version:1,html:parsed.config.perch.html};
await openFile(legacyFile(emptyPerch));await accept();
const emptyPerchFile=await getFile('perch');
delete emptyPerch.config.perch;emptyPerch.states.push(['perch',{key:'new collection'}]);
await openFile(legacyFile(emptyPerch));await accept();
await review(emptyPerchFile);
ensure(button('Replace this item')&&status().includes('clears the existing save'),'Missing save-loss warning');
closeModal();ensure((await get('state.perch')).value.key==='new collection','Orphan save lost');
note('Perch saves without installed code trigger a replacement warning');
return {tests,encryptedBytes:backup.size,docBytes:small.size,deskBytes:deskOnly.size,receipt};
})();
