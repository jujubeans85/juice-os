'use strict';
/* JUICE OS backup and recovery. The shell supplies its existing database,
 * catalogue validator and dialogue controls. No remote resources or key store.
 * The archive is a sequence of named strings, divided into authenticated
 * [name, last, text] frames. One source body or save is processed at a time. */
window.createJuiceBackup = function ({
 read,tx,uid,filesIn,stateKey,validateCopy,validState,checkedBody,defaults,config,apply,all,
 show,action,group,heading,help,$el,modal,panel,pick,settings,download,close,notify
}) {
 const A=window.JuiceArchive, MiB=1024*1024, legacyLimit=500000000, piece=192*1024;
 const deskKey='juice.os.github.desk.v2', pilotKey='juice.os.github.desk.sample.v1';
 const relevant=id=>id===null||id==='desk';
 const invalid=()=>Error('Invalid or incomplete JUICE OS backup. Current data kept.');
 const changed=()=>Error('Local data changed. Reopen JUICE OS and check the file again.');
 function requireOK(ok){if(!ok)throw invalid()}
 const range=prefix=>IDBKeyRange.bound(prefix,prefix+'\uffff');
 const localDesk=()=>[localStorage.getItem(deskKey),localStorage.getItem(pilotKey)];
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 const parse=text=>{try{return JSON.parse(text)}catch{throw invalid()}};
 function cleanDesk(raw){
  const source=raw[0]??raw[1];
  return source===null?null:window.checkDeskBackup(parse(source))
 }
 const withBody=a=>!['link','shortcut'].includes(a.kind);
 const stateIDs=(c,only)=>only===null?['perch',...c.custom.filter(withBody).map(a=>a.id)]:
  only==='perch'||c.custom.some(a=>a.id===only&&withBody(a))?[only]:[];
 function* entries(c){
  for(const a of c.custom.concat(c.perch?[c.perch]:[])){
   if(!withBody(a))continue;
   yield [a,a.kind];
   if(a.previous)yield [a.previous,a.kind]
  }
 }
 // Observe save revisions as well as the catalogue. Prior 1.1 windows may write
 // state.* without incrementing cfg.rev. Use the same test inside the final tx.
 function revisions(s,only,done){
  const list=[],q=s.get('cfg');
  q.onsuccess=()=>{
   const rev=q.result?.rev??0;
   const cursor=s.openCursor(only===null?range('state.'):IDBKeyRange.only(stateKey(only)));
   cursor.onsuccess=()=>{
    const c=cursor.result;
    if(!c){done({rev,states:JSON.stringify(list)});return}
    list.push([c.key,c.value.rev]);c.continue()
   }
  }
 }
 async function snapshot(only){
  let result;
  await tx(false,s=>{revisions(s,only,r=>{result=r})});
  if(result.rev!==config().rev)throw changed();
  result.desk=relevant(only)?localDesk():[];
  return result
 }
 const matches=(a,b)=>a.rev===b.rev&&a.states===b.states&&same(a.desk,b.desk);
 function select(c,only){
  if(only===null)return c;
  const item=c.custom.filter(a=>a.id===only),out={...defaults(),custom:item,hidden:c.hidden.filter(id=>id===only)};
  if(only==='perch'&&c.perch)out.perch=c.perch;
  if(c.iconArt)out.iconArt=c.iconArt.filter(i=>i.id===only);
  checkScope(out,only);
  return out
 }
 function checkScope(c,only){
  if(only===null)return;
  requireOK(typeof only==='string'&&!c.photos.length&&!c.order.length&&c.hidden.every(k=>k===only)
   &&(!c.iconArt||c.iconArt.every(r=>r.id===only))
   &&(only==='perch' ? !!c.perch&&!c.custom.length : !c.perch&&
    (only==='desk' ? !c.custom.length : c.custom.length===1&&c.custom[0].id===only)))
 }
 function metadata(c){
  const out={...c,custom:structuredClone(c.custom)};
  if(c.perch)out.perch=structuredClone(c.perch);
  for(const e of filesIn(out))delete e.file;
  validateCopy({type:'juice-os-v1',config:out,states:[],desk:null},true);
  return out
 }
 async function getState(id){
  const r=await read(stateKey(id));
  if(r===undefined)return null;
  requireOK(validState(r?.value));
  return r.value
 }
 function* parts(name,text){
  requireOK(typeof text==='string');
  for(let i=0;i<text.length;i+=piece)yield [name,i+piece>=text.length,text.slice(i,i+piece)]
 }
 async function* records(c,only,desk){
  const {photos,iconArt=[],...catalog}=metadata(c);
  const head={type:'juice-os-v2',made:new Date().toISOString(),only,catalog,photos:photos.length,art:iconArt.length};
  const header=JSON.stringify(head);
  if(header.length>8*MiB)throw Error('Catalogue too large. Choose an individual item.');
  yield* parts('header',header);
  for(const photo of photos){
   const value=JSON.stringify(photo);
   if(value.length>24*MiB)throw Error('A wallpaper is too large. Choose an individual item.');
   yield* parts('photo',value)
  }
  for(const icon of iconArt)yield* parts('icon',JSON.stringify(icon));
  for(const [e,kind] of entries(c))yield* parts('file',checkedBody(kind,await read(e.file)));
  for(const id of stateIDs(c,only))yield* parts('save.'+id,JSON.stringify(await getState(id)));
  if(relevant(only))yield* parts('desk',JSON.stringify(cleanDesk(desk)))
 }
 // Preserve the 1.1 wire format without joining the whole catalogue and all
 // bodies into one JSON string. The old reader still parses it as one object.
 async function plain(c,desk,progress){
  const {custom,perch,photos,iconArt,...rest}=metadata(c),chunks=[];
  let bytes=0;
  function add(text){
   const part=new Blob([text]);
   if((bytes+=part.size)>legacyLimit)throw Error('JSON exceeds 500 MB. Use an encrypted backup.');
   chunks.push(part);progress(bytes)
  }
  async function write(a,src,kind){
   const {previous,...head}=a;
   if(!withBody(a)&&!kind){add(JSON.stringify(a));return}
   add(JSON.stringify(head).slice(0,-1)+',"html":');
   add(JSON.stringify(checkedBody(kind||a.kind,await read(src.file))));
   if(previous){add(',"previous":');await write(previous,src.previous,a.kind)}
   add('}')
  }
  add('{"type":"juice-os-v1","config":'+JSON.stringify(rest).slice(0,-1)+',"custom":[');
  for(let i=0;i<custom.length;i++){if(i)add(',');await write(custom[i],c.custom[i])}
  add(']');
  if(perch){add(',"perch":');await write(perch,c.perch)}
  for(const [key,list] of [['photos',photos],['iconArt',iconArt]]){
   if(!list)continue;
   add(',"'+key+'":[');
   list.forEach((row,i)=>{if(i)add(',');add(JSON.stringify(row))});add(']')
  }
  add('},"states":[');
  let comma='';
  for(const id of stateIDs(c,null)){
   const value=await getState(id);
   if(value!==null){add(comma+JSON.stringify([id,value]));comma=','}
  }
  add('],"desk":'+JSON.stringify(cleanDesk(desk))+'}');
  return new Blob(chunks,{type:'application/json'})
 }
 async function prepare(only,password,progress){
  const before=await snapshot(only),c=select(config(),only);
  if(password===null&&only!==null)throw invalid();
  const file=password===null?await plain(c,before.desk,progress):await A.seal(records(c,only,before.desk),password,progress);
  if(!matches(before,await snapshot(only)))throw changed();
  return file
 }
 function reader(stream){
  return async (name,max)=>{
   const pieces=[];
   let size=0;
   for(;;){
    const {done,value:v}=await stream.next();
    requireOK(!done&&Array.isArray(v)&&v.length===3&&v[0]===name&&typeof v[1]==='boolean'
      &&typeof v[2]==='string'&&v[2].length>0&&v[2].length<=piece&&(size+=v[2].length)<=max);
    pieces.push(v[2]);
    if(v[1])return pieces.join('');
    requireOK(v[2].length===piece)
   }
  }
 }
 async function verifyImages(c){
  await window.JuiceIconStore.verify(c.iconArt);
  for(const photo of c.photos){
   const img=new Image();img.src=photo.data;
   try{await img.decode()}catch{throw invalid()}
   requireOK(img.naturalWidth>0&&img.naturalHeight>0&&Math.max(img.naturalWidth,img.naturalHeight)<=2400);
   img.removeAttribute('src')
  }
 }
 // Both readers normalise through the original v1 model. Pass one has no sink,
 // so even a bad last tag cannot put a single byte in the local store.
 async function inspect(file,password,progress,sink){
  const encrypted=password!==null;
  let c,only=null,desk=null,made=null,stream,take,old,count=0;
  if(encrypted){
   stream=A.open(file,password,progress);
   take=reader(stream);
   const h=parse(await take('header',8*MiB));
   requireOK(h?.type==='juice-os-v2'&&h.catalog&&Object.hasOwn(h,'only')&&
    typeof h.made==='string'&&Number.isFinite(Date.parse(h.made))&&
    Number.isInteger(h.photos)&&h.photos>=0&&h.photos<=20&&
    Array.isArray(h.catalog.custom)&&Number.isInteger(h.art)&&h.art>=0&&h.art<=h.catalog.custom.length+window.JUICE_APPS.length);
   only=h.only;made=h.made;c=h.catalog;
   requireOK(!('photos' in c)&&!('iconArt' in c));
   c.photos=[];
   for(let i=0;i<h.photos;i++)c.photos.push(parse(await take('photo',24*MiB)));
   if(h.art)c.iconArt=[];
   for(let i=0;i<h.art;i++)c.iconArt.push(parse(await take('icon',2*MiB)));
   validateCopy({type:'juice-os-v1',config:c,states:[],desk:null},true);
   checkScope(c,only)
  }else{
   if(file.size>legacyLimit)throw Error('The legacy JSON limit is 500 MB.');
   const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
   old=validateCopy(parse(text));c=old.config;desk=old.desk;
   progress(file.size)
  }
  await verifyImages(c);
  for(const [e,kind] of entries(c)){
   const value=encrypted?checkedBody(kind,await take('file',16*MiB)):e.html;
   delete e.html;
   if(sink)e.file=await sink.body(value)
  }
  async function state(id,value){
   requireOK(validState(value));
   count++;
   if(sink)await sink.save(id,value)
  }
  if(encrypted){
   for(const id of stateIDs(c,only)){
    const v=parse(await take('save.'+id,10*MiB));
    if(v!==null)await state(id,v)
   }
   if(relevant(only)){
    desk=parse(await take('desk',12*MiB));
    if(desk!==null)desk=window.checkDeskBackup(desk)
   }
   requireOK((await stream.next()).done)
  }else for(const [id,v] of old.states)await state(id,v);
  const name=only===null?'Full collection':only==='desk'?'Message Desk':only==='perch'?'Perch Studio':c.custom[0].name;
  const summary={scope:only===null?'full':'single',created:made,items:c.custom.length+Number(!!c.perch),
   files:filesIn(c).length,saves:count,wallpapers:c.photos.length,icons:c.iconArt?.length||0,
   shortcuts:c.custom.filter(a=>a.kind==='shortcut').length,messageDesk:desk!==null};
  return {only,name,summary,...(sink?{c,desk}:{})}
 }

 // Keep new bodies at random, unreferenced keys. The only visible switch is
 // the transaction that changes cfg, saves and ownership of the staged bodies.
 const marker='restore.job.v1',lock='juice.os.github.restore';
 const filePrefix=job=>'file.'+job.token+'.',savePrefix=job=>'restore.save.'+job.token+'.';
 const exclusive=fn=>navigator.locks?.request?navigator.locks.request(lock,{ifAvailable:true},held=>{
  if(!held)throw Error('Another window is restoring. Close it and reopen JUICE OS.');
  return fn()
 }):fn();
 function putDesk(value){
  if(value===null)localStorage.removeItem(deskKey);
  else localStorage.setItem(deskKey,value)
 }
 async function discard(job,undoDesk=true){
  if(!job||!/^[0-9a-f]{24}$/.test(job.token))throw invalid();
  // If another writer has edited the Desk since the interruption, keep it.
  await tx(true,(s,t)=>{
   const q=s.get(marker);
   q.onsuccess=()=>{
    if(q.result?.token!==job.token){t.abort();return}
    if(undoDesk&&job.swap&&localStorage.getItem(deskKey)===job.after)putDesk(job.before);
    s.delete(range(filePrefix(job)));s.delete(range(savePrefix(job)));s.delete(marker)
   }
  })
 }
 async function recover(){
  if(!await read(marker))return;
  await exclusive(async()=>{
   const job=await read(marker);if(!job)return;
   if(!navigator.locks?.request&&Date.now()-job.start<15*60*1000)
    throw Error('A restore may still be active. Close other windows and reopen in 15 minutes.');
   await discard(job);
   notify('Interrupted restore cancelled. Check your original entries.')
  })
 }
 function merged(c,only){
  if(only===null)return c;
  const live=config(),out={...live};
  if(only==='perch')out.perch=c.perch;
  else if(only!=='desk'){
   const item=c.custom[0],i=live.custom.findIndex(a=>a.id===only);
   out.custom=live.custom.slice();
   if(item.kind==='shortcut'&&out.custom.some(a=>a.id!==only&&a.kind==='shortcut'&&a.target===item.target))
    throw Error('This shortcut already has a different ID. Nothing replaced.');
   if(i<0){
    out.custom.push(item);
    if(c.hidden.includes(only))out.hidden=live.hidden.concat(only)
   }else out.custom[i]=item
  }
  if(live.iconArt||c.iconArt)out.iconArt=[...(live.iconArt||[]).filter(a=>a.id!==only),...(c.iconArt||[])];
  return out
 }
 async function commit(job,before,only,next,fileCount,saveCount){
  let fault;
  const live=config();
  next.rev=before.rev+1;
  const keep=new Set(filesIn(next).map(a=>a.file));
  const obsolete=filesIn(live).map(a=>a.file).filter(k=>!keep.has(k));
  try{
   await tx(true,(s,t)=>{
    function guard(fn){
     return ()=>{try{fn()}catch(e){fault=e;t.abort()}}
    }
    const q=s.get(marker);
    q.onsuccess=guard(()=>{
     if(q.result?.token!==job.token)throw changed();
     revisions(s,only,v=>{
      guard(()=>{
       if(v.rev!==before.rev||v.states!==before.states)throw changed();
       const check=s.count(range(filePrefix(job)));
       check.onsuccess=guard(()=>{
        if(check.result!==fileCount)throw invalid();
        for(const key of obsolete)s.delete(key);
        if(only===null)s.delete(range('state.'));
        else if(only!=='desk')s.delete(stateKey(only));
        const cur=s.openCursor(range(savePrefix(job)));
        let moved=0;
        cur.onsuccess=guard(()=>{
         const row=cur.result;
         if(row){
          const id=row.key.slice(savePrefix(job).length);
          s.put({rev:Date.now(),value:row.value},stateKey(id));
          moved++;row.delete();row.continue();return
         }
         if(moved!==saveCount)throw invalid();
         s.put(next,'cfg');
         if(relevant(only)&&!same(before.desk,localDesk()))throw changed();
         if(job.swap){putDesk(job.after);job.wrote=true}
         s.delete(marker)
        })
       })
      })()
     })
    })
   })
  }catch(e){throw fault||e}
 }
 async function restore(file,password,preview,progress){
  return exclusive(async()=>{
   const {only,before,digest}=preview;
   if(!matches(before,await snapshot(only)))throw changed();
   if(await read(marker))throw Error('Reopen JUICE OS to finish recovery.');
   const job={token:uid(),start:Date.now()};
   let files=0,saves=0;
   await tx(true,s=>s.add(job,marker));
   let next;
   try{
    const stage={
     async body(value){
      const file=filePrefix(job)+(files++);
      await tx(true,s=>s.add(value,file));return file
     },
     async save(id,value){await tx(true,s=>s.add(value,savePrefix(job)+id));saves++}
    };
    const incoming=await inspect(file,password,progress,stage);
    if(incoming.only!==only||digest!==await A.fingerprint(file,progress))throw Error('File changed. Check it again.');
    next=merged(incoming.c,only);
    if(relevant(only)){
     const [old,pilot]=before.desk;
     // A blank v2 Desk masks a surviving pilot without deleting that original.
     const empty={version:2,people:[null,null,null,null],who:0,sample:false,
       date:new Date().toISOString().slice(0,10)};
     const after=incoming.desk?JSON.stringify(incoming.desk):pilot!==null?JSON.stringify(empty):null;
     if(after!==old){
      Object.assign(job,{swap:true,before:old,after});
      await tx(true,s=>s.put(job,marker))
     }
    }
    await commit(job,before,only,next,files,saves)
   }catch(e){
    try{await discard(job,!!job.wrote)}catch{throw Error('Recovery is pending. Reopen this edition before editing.')}
    throw e
   }
   apply(next)
  })
 }

 // UI. A download is a request to the host. Only a fresh file selection can
 // issue a receipt. A receipt has no password, app names, notes or file paths.
 let working=false;
 const dismiss=document.getElementById('dismiss');
 modal.addEventListener('cancel',e=>{if(working)e.preventDefault()});
 modal.addEventListener('close',()=>{
  if(!modal.open){
   panel.replaceChildren();
   document.getElementById('previous').onclick=null;
   for(const input of modal.querySelectorAll('input[type=file]'))input.remove()
  }
 });
 const size=n=>n<MiB?Math.ceil(n/1024)+' KB':(n/MiB).toFixed(1)+' MiB';
 const option=(id,label)=>{const o=$el('option','',label);o.value=id;return o};
 const field=(label,control)=>{const l=$el('label','',label);l.append(control);return l};
 const password=creating=>{
  const p=$el('input');p.type='password';p.autocomplete=creating?'new-password':'current-password';
  p.setAttribute('autocapitalize','off');p.spellcheck=false;return p
 };
 const badge=(label,detail,tone='')=>{
  const b=$el('div','bk-badge '+tone);
  b.append($el('b','',label),help(detail));return b
 };
 const filename=()=> 'JUICE-OS-'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
 async function run(label,task,retry,canStop=true){
  if(working)return;
  working=true;dismiss.disabled=true;
  const meter=$el('progress','bk-meter'),text=help('Getting ready…');
  let stopped=false,last=0;
  const stop=action('Cancel',()=>{stopped=true;stop.disabled=true;text.textContent='Stopping…'});
  function progress(n,total){
   if(stopped)throw Error('Cancelled. No changes made.');
   if(total){meter.max=total;meter.value=n}
   else meter.removeAttribute('value');
   if(performance.now()-last>90||n===total){text.textContent=size(n)+(total?' of '+size(total):' processed');last=performance.now()}
  }
  text.setAttribute('role','status');
  show(label,null,meter,text,...(canStop?[stop]:[]));
  let next;
  try{
   next=await task(progress);
   if(stopped)throw Error('Cancelled. No changes made.')
  }catch(e){
   const reason=e?.name==='QuotaExceededError'?'Storage full. Free space without deleting JUICE OS and retry.':
    (e?.message||'Check the file and try again.');
   next=()=>show(stopped?'Cancelled':'Could not finish',settings,badge(stopped?'Stopped':'Check failed',reason,'warn'),
    action('Try again',retry,'strong'),action('Done',close))
  }finally{working=false;dismiss.disabled=false}
  next()
 }
 function create(){
  const scope=$el('select'),format=$el('select'),p=password(true),confirm=password(true);
  scope.append(option('','Full collection'));
  for(const a of all())if(a.kind==='desk'||(a.kind==='local'&&a.file)||config().custom.some(x=>x.id===a.id))
   scope.append(option(a.id,a.name+(config().hidden.includes(a.id)?' · hidden':'')));
  format.append(option('sealed','Encrypted · .juice'),option('plain','Readable JSON · 1.1'));
  const inputs=$el('div','bk-fields'),info=help(''),warning=badge('Anyone can read this file','JSON includes private saves and imported code. Store it privately.','warn');
  inputs.append(field('Password',p),field('Repeat password',confirm),help('Use 12+ characters. Keep the password separately. There is no reset.'));
  const prepareButton=action('Prepare backup',()=>{
   const only=scope.value||null,plainMode=format.value==='plain';
   if(!plainMode){
    if(p.value.trim().length<12){p.focus();return notify('Use at least 12 characters.')}
    if(p.value!==confirm.value){confirm.focus();return notify('Passwords do not match.')}
   }
   const secret=plainMode?null:p.value;
   p.value=confirm.value='';
   return run(plainMode?'Creating JSON':'Encrypting',async progress=>{
    const file=await prepare(only,secret,progress);
    const digest=await A.fingerprint(file,n=>progress(n,file.size));
    const name=filename()+(plainMode?'.json':'.juice');
    return ()=>prepared(file,name,{digest,encrypted:!plainMode})
   },create)
  },'strong','download');
  function sync(){
   if(scope.value)format.value='sealed';
   format.disabled=!!scope.value;
   const legacy=format.value==='plain';
   warning.hidden=!legacy;inputs.hidden=legacy;
   if(legacy)p.value=confirm.value='';
   info.textContent=scope.value?'Only this item, its saved data and any previous code. Other apps and wallpapers stay out.':
    'Everything stored by JUICE OS here. To keep memory use down, choose one item for everyday backups.';
   prepareButton.textContent=legacy?'Prepare unencrypted JSON':'Prepare backup'
  }
  scope.onchange=format.onchange=sync;sync();
  show('Back up to Files',settings,field('Include',scope),info,field('Format',format),inputs,warning,prepareButton)
 }
 function prepared(file,name,expected){
  const save=action('Save to Files',()=>{
   download(file,name);
   show('Verify your copy',settings,badge('Awaiting file check',name+' · '+size(file.size)),
    help('Finish saving. Choose that same file from Files to check its contents and get a receipt.'),
    action('Verify saved file',()=>choose(expected),'strong','check'),
    action('Save again',()=>download(file,name)),action('Done without checking',close))
  },'strong','download');
  show('Backup ready',create,badge(expected.encrypted?'Encrypted · AES-256-GCM':'Readable JSON',name+' · '+size(file.size),expected.encrypted?'':'warn'),
   save,help('Choose a folder outside JUICE OS. Save a second copy on a separate drive.'))
 }
 function choose(expected){
  // Some iPad document providers hide custom extensions with an accept filter.
  pick('',async file=>{
   const encrypted=await A.isArchive(file);
   if(expected&&expected.encrypted!==encrypted)throw Error('Different format. Choose the file you just saved.');
   if(!encrypted&&/\.juice$/i.test(file.name))throw invalid();
   const enter=()=>{
    const p=password(false);
    const check=()=>{
     if(encrypted&&!p.value)return notify('Enter the backup password.');
     const secret=encrypted?p.value:null;
     p.value='';
     return run('Checking file',async progress=>{
      if(!encrypted&&file.size>legacyLimit)throw Error('The legacy JSON limit is 500 MB.');
      const digest=await A.fingerprint(file,n=>progress(n,file.size));
      if(expected&&digest!==expected.digest)throw Error('This file does not match your prepared backup. Choose the saved copy.');
      const result=await inspect(file,secret,n=>progress(n,file.size));
      const before=await snapshot(result.only);
      return ()=>preview(file,secret,{...result,before,digest,matched:!!expected})
     },()=>choose(expected))
    };
    if(!encrypted)return check();
    show('Unlock backup',settings,badge('Encrypted backup',file.name+' · '+size(file.size)),field('Password',p),
     action('Check file',check,'strong','check'),help('This check runs offline and leaves all local data in place.'));
    p.onkeydown=e=>{if(e.key==='Enter')check()}
   };
   await enter()
  })
 }
 function preview(file,secret,result){
  const {only,name,digest,summary:s,matched}=result,encrypted=secret!==null,full=only===null;
  const receipt={type:'juice-os-receipt-v1',verifiedAt:new Date().toISOString(),format:encrypted?'JOSARCH-1':'juice-os-v1',
   bytes:file.size,algorithm:'SHA-256 of concatenated binary SHA-256 digests of sequential 1 MiB slices',fingerprint:digest,
   checks:{matchedPreparedFile:matched||null,authenticated:encrypted,structure:true,restored:false},contents:s};
  const count=(n,noun)=>n+' '+noun+(n===1?'':'s');
  const detail=full?[count(s.items,'added item'),count(s.saves,'save'),count(s.wallpapers,'wallpaper'),count(s.shortcuts,'shortcut')].join(' · '):
   only==='desk'?'Desk only':['One item',count(s.files,'file'),count(s.saves,'save')].join(' · ');
  const details=$el('details','bk-print');
  details.append($el('summary','','File fingerprint'),$el('code','',digest),help('Keep the receipt separately. It records this check and cannot unlock the file.'));
  const matchResult=help('');
  matchResult.setAttribute('role','status');
  details.append(action('Compare saved receipt',()=>pick('',async stored=>{
   if(stored.size>16384)throw Error('Choose a JUICE OS receipt.');
   const r=parse(await stored.text());
   if(r?.type!==receipt.type)throw Error('Choose a JUICE OS receipt.');
   if(r.fingerprint!==digest||r.bytes!==file.size||r.format!==receipt.format){
    show('Receipt mismatch',settings,badge('Different file','The saved receipt does not match this backup. Check your copies before restoring.','warn'),
     action('Choose backup',()=>choose(),'strong'),action('Done',close));
    return
   }
   matchResult.textContent='The file matches the fingerprint and size on this receipt.'
  })),matchResult);
  const verified=()=>show(encrypted?'Backup verified':'JSON checked',settings,
   badge(name,detail+(relevant(only)?' · Message Desk '+(s.messageDesk?'included':'empty'):'')),
   help((matched?'Matches your prepared export. ':'')+(encrypted?'Password and all authentication tags passed. ':'Readable JSON passed structural checks only. No authentication. ')+'No local data changed.'),
   ...(s.created?[help('Created '+new Date(s.created).toLocaleString('en-AU')+' · '+size(file.size))]:[]),
   action('Save receipt',()=>download(JSON.stringify(receipt,null,2),filename()+'-receipt.json'),'strong','download'),
   details,group(action('Done',close),action('Review restore',review)));
  function review(){
   const existingSave=!full&&JSON.parse(result.before.states).length>0;
   const exists=existingSave||(only==='perch'?!!config().perch:only==='desk'||config().custom.some(a=>a.id===only));
   const impact=full?'This replaces the entire local collection, including '+count(config().custom.length,'added item')+', app saves, the dock, wallpapers, Perch and Message Desk.':
    exists?'Replaces only this item and its saved data, including any newer edits. Other items stay in place.':
    'Adds this item under its original ID. Your current apps and settings stay in place.';
   const label=full?'Replace local copy':exists?'Replace this item':'Add this item';
   show('Confirm restore',verified,badge(name,impact,exists||full?'warn':''),
    help('Use only your own trusted backup. Close other JUICE OS windows. Back up newer work first. Restored code runs only when you open it.'),
    ...(relevant(only)&&!s.messageDesk?[help('The incoming Message Desk is empty. This clears your current Desk.')]:[]),
    ...(existingSave&&!s.saves?[help('There is no saved app data in this item. Replacing it clears the existing save.')]:[]),
    action('Cancel',close),action(label,()=>run('Restoring',async progress=>{
     await restore(file,secret,result,n=>progress(n,file.size));
     return ()=>{close();notify(full?'Collection restored.':'Item restored. Other items kept.')}
    },()=>choose(),false),exists||full?'danger':'strong'))
  }
  verified()
 }
 return {recover,create,choose:()=>choose(),working:()=>working}
};
