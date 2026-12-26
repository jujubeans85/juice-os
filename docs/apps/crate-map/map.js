(() => {
'use strict';
const C=window.CrateCore, $=id=>document.getElementById(id), el=(tag,txt,cls)=>{
  const node=document.createElement(tag);
  if(txt!==undefined)node.textContent=txt;
  if(cls)node.className=cls;
  return node;
};
const HOSTED=location.origin===C.PRIVATE_OS;
const key='juice.crate-map.pins.v1';
let pub,owner,art={},items=[],indexed=[],pins=new Set(),pinned=false,active=null,checking=false;
let db,slot,publicState='',privateState='',storageIssue='',lastCheck='',ready=false;
function a(text,href,cls){
  const node=el('a',text,cls);
  node.href=C.url(href);node.target='_blank';node.rel='noopener noreferrer';
  return node;
}
function button(name,run,cls){
  const b=el('button',name,cls);b.type='button';b.onclick=run;return b;
}
function download(name,value,type){
  const x=el('a');x.href=URL.createObjectURL(new Blob([value],{type}));
  x.download=name;document.body.append(x);x.click();x.remove();
  setTimeout(()=>URL.revokeObjectURL(x.href),10000);
}
function pin(id){
  if(pins.has(id))pins.delete(id);else pins.add(id);
  try{localStorage.setItem(key,JSON.stringify([...pins]))}
  catch{$('notice').textContent='Pins will last only until you close the map.'}
  if(active)pinLabel();
  render();
}
function pinLabel(){
  $('pin').textContent=pins.has(active.id)?'★ Pinned':'☆ Pin';
  $('pin').setAttribute('aria-pressed',String(pins.has(active.id)));
}
function refreshView(){
  items=C.merge(pub.crates,owner?.crates||[]);
  indexed=items.map(c=>[c,C.searchKey(c)]);
  const family=$('family'),old=family.value;
  family.replaceChildren(new Option('Every collection',''));
  for(const name of [...new Set(items.map(c=>c.family))].sort())family.add(new Option(name,name));
  family.value=old;if(family.selectedIndex<0)family.selectedIndex=0;
  const total=items.reduce((sum,c)=>sum+c.tracks.length,0);
  $('stats').textContent=items.length.toLocaleString()+' crates · '+total.toLocaleString()+' track entries · '+(owner?'Private + public':'Public index');
  $('storage').textContent=items.filter(c=>c.tracklist_status==='complete').length+' full lists · '+
    items.filter(c=>c.tracklist_status==='partial').length+' partial · '+items.filter(c=>c.tracklist_status==='index-only').length+' index only.';
  render();
}
function render(){
  const q=C.fold($('q').value.trim()).split(/\s+/),family=$('family').value;
  const visible=indexed.filter(([c,k])=>(!pinned||pins.has(c.id))&&(!family||c.family===family)&&q.every(s=>k.includes(s))).map(([c])=>c);
  const order=$('sort').value;
  if(order==='az')visible.sort((a,b)=>a.title.localeCompare(b.title));
  if(order==='size')visible.sort((a,b)=>b.tracks.length-a.tracks.length);
  $('all').setAttribute('aria-pressed',String(!pinned));
  $('pins').setAttribute('aria-pressed',String(pinned));
  $('pins').textContent='★ Pins'+(pins.size?' '+pins.size:'');
  $('empty').hidden=visible.length!==0;
  const frag=document.createDocumentFragment();
  for(const c of visible){
    const row=el('article');
    const open=button('',()=>show(c),'cover'),pic=art[c.id];
    if(pic&&pic.title===c.title){
      const img=el('img',undefined,'art');img.alt='';img.loading='lazy';img.decoding='async';
      img.src='data:image/svg+xml;base64,'+pic.src;
      open.append(img);
    }else{
      const fallback=el('span',c.symbol||c.id,'art');fallback.style.backgroundColor=c.color;open.append(fallback);
    }
    const size=c.tracklist_status==='index-only'?'Index only':c.tracklist_status==='partial'?'Partial':c.tracks.length+' tracks';
    open.append(el('strong',c.title),el('small',c.id+' · '+size));
    const saved=pins.has(c.id),star=button(saved?'★':'☆',()=>pin(c.id),'star');
    star.setAttribute('aria-label',(saved?'Unpin ':'Pin ')+c.title);
    star.setAttribute('aria-pressed',String(saved));
    row.append(open,star);frag.append(row);
  }
  $('grid').replaceChildren(frag);status();
}
function show(c){
  active=c;pinLabel();
  $('title').textContent=c.title;$('code').textContent=c.id;
  $('info').textContent=[c.family,c.tracklist_status==='index-only'?'Index only':c.tracks.length+' tracks',c.duration_snapshot,
    c.tracklist_status==='partial'?'Partial list':'',c.visibility==='private'?'Private':''].filter(Boolean).join(' · ');
  const ops=$('actions');ops.replaceChildren();
  const label={'soundcloud':'SoundCloud','spotify':'Spotify','youtube':'YouTube','private':'private map'}[c.source_platform];
  const site=new URL(c.url).origin===C.MAP;
  ops.append(a(site?'Open private map':label?'Open '+label:'Open source',c.url,'primary'));
  const qs=C.queues(c.tracks);qs.forEach((href,i)=>ops.append(a('YouTube queue'+(qs.length>1?' '+(i+1):''),href)));
  if(c.tracks.length){
    ops.append(button('Save list',()=>download(c.id+'.json',JSON.stringify(c,null,2),'application/json')));
    const csv=()=>['artist,title,album,position,url,version,start,duration,seed',...c.tracks.map(t=>
      [t.artist,t.title,'',t.position,t.url,t.version,t.start,t.duration,t.seed?'yes':'no'].map(v=>{
        let s=String(v??'');if(/^[=+@-]/.test(s))s="'"+s;
        return '"'+s.replaceAll('"','""')+'"';
      }).join(','))].join('\r\n');
    ops.append(button('CSV',()=>download(c.id+'.csv','\ufeff'+csv(),'text/csv;charset=utf-8')));
  }
  $('notes').textContent=c.note;$('find').value='';$('find').hidden=!c.tracks.length;
  renderTracks();$('details').showModal();$('details').scrollTop=0;
}
function renderTracks(){
  const words=C.fold($('find').value.trim()).split(/\s+/);
  const frag=document.createDocumentFragment();
  for(const t of active.tracks){
    const s=C.fold([t.position,t.title,t.artist,t.version,t.chapter_title||'',t.start||''].join(' '));
    if(!words.every(w=>s.includes(w)))continue;
    const row=t.url?a('',t.url,'track'):el('div',undefined,'track');
    const mid=el('span');mid.append(el('strong',t.title),el('small',t.artist));
    const extra=[t.seed?'SEED':'',t.rework?'REWORK':'',!t.url?'LOCAL FILE':''].filter(Boolean).join(' · ');
    if(extra)mid.append(el('b',extra));
    row.append(el('span',t.position),mid,el('time',[t.start,t.duration].filter(Boolean).join('\n')));
    frag.append(row);
  }
  $('tracks').replaceChildren(frag);
  if(!$('tracks').childElementCount)$('tracks').textContent=active.tracks.length?'No matching tracks.':
      active.tracklist_status==='complete'?'Empty at the last check.':'The source link is available. This list has no archived tracks yet.';
}
function status(){
  const msg=[publicState,privateState,lastCheck,storageIssue].filter(Boolean).join(' · ');
  const issue=/failed|offline|sign in|kept|only this session/i.test(msg);
  $('light').className=checking?'':issue?'warn':'good';
  $('notice').textContent=$('grid').childElementCount!==items.length?$('grid').childElementCount+' of '+items.length+' crates':
    checking?'Checking for updates…':msg||'Local copy ready';
  $('checkstate').textContent=checking?'Checking for updates…':msg||'Local copy ready';
  $('check').disabled=checking||!ready;$('import').disabled=checking||!ready;
  $('connect').disabled=checking||!ready;
}
function openDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('juice.os.crate-map.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');
    req.onblocked=req.onerror=()=>reject(Error('No local map storage'));
    req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
  });
}
function saved(k){
  return new Promise((resolve,reject)=>{
    const r=db.transaction('snapshots').objectStore('snapshots').get(k);
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
async function restore(base,k,isOwner){
  if(!db)return base;
  try{
    const snap=await saved(k);
    if(!snap)return base;
    if(!/^[a-f0-9]{16}$/.test(snap.revision))throw Error();
    const next=C.validateUpgrade(base.crates,C.list(snap.crates,isOwner));
    return {revision:snap.revision,crates:next};
  }catch{storageIssue='Saved update failed validation. Using built-in copy.';return base}
}
async function persist(kind,next,previous){
  if(!next)return;
  if(db){
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('snapshots','readwrite'),store=tx.objectStore('snapshots'),id=slot+kind;
      const get=store.get(id);
      get.onsuccess=()=>{
        // Do not let a slower tab undo a completed update in another window.
        const rev=get.result?.revision;
        if(rev&&rev!==previous.revision&&rev!==next.revision){tx.abort();return}
        store.put(next,id);
      };
      tx.oncomplete=resolve;tx.onabort=()=>reject(Error('Write failed'));
    });
  }else storageIssue='New data available only this session.';
  if(kind==='public')pub=next;else owner=next;
  refreshView();
}
async function readRaw(path){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),24000);
  try{
    const r=await fetch(C.RAW+path,{cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});
    if(!r.ok||r.redirected||Number(r.headers.get('Content-Length'))>64000000)throw Error();
    const s=await r.text();if(!s||s.length>64000000)throw Error();
    return s;
  }finally{clearTimeout(timer)}
}
function syncOwner(popup){
  return new Promise((resolve,reject)=>{
    if(!HOSTED||!owner)return reject(Error('Owner only'));
    const nonce=crypto.randomUUID(),url=C.MAP+'/juice-sync.html',prior=owner;
    let frame,target,interval,timeout;
    function finish(err,value){
      clearInterval(interval);clearTimeout(timeout);removeEventListener('message',onMessage);
      if(frame)frame.remove();
      if(popup&&target&&!err)try{target.close()}catch{}
      if(err)reject(err);else resolve(value);
    }
    function request(){
      if(!target||target.closed){finish(Error('No sign-in window'));return}
      target.postMessage({type:'juice:request-crates',nonce,revision:prior.revision},C.MAP);
    }
    function onMessage(e){
      if(e.origin!==C.MAP||e.source!==target||e.data?.type!=='juice:owner-crates'||e.data.nonce!==nonce)return;
      try{finish(null,C.ownerUpdate(prior,e.data,nonce))}catch(err){finish(err)}
    }
    addEventListener('message',onMessage);
    timeout=setTimeout(()=>finish(Error('Sign-in required')),popup?90000:22000);
    if(popup){
      target=window.open(url,'_blank');
      if(!target)return finish(Error('Blocked'));
      interval=setInterval(request,700);
    }else{
      frame=el('iframe');frame.hidden=true;frame.referrerPolicy='no-referrer';
      frame.onload=request;frame.src=url;document.body.append(frame);target=frame.contentWindow;
    }
  });
}
async function check(popup=false){
  if(!ready||checking||document.hidden)return;
  if(!navigator.onLine){publicState='Offline. Using local map.';privateState='';lastCheck='';status();return}
  checking=true;status();
  try{
    const jobs=[];
    if(owner&&HOSTED){
      const prior=owner;
      jobs.push(syncOwner(popup).then(async next=>{
        await persist('owner',next,prior);privateState=next?'Private updated':'Private current';
      }).catch(()=>privateState='Private copy kept. Sign in via Updates.'));
    }
    if(!popup){
      const prior=pub;
      jobs.push(C.publicUpdate(prior,readRaw).then(async next=>{
        await persist('public',next,prior);publicState=next?'Public updated':'Public current';
      }).catch(()=>publicState='Public check failed. Local copy kept.'));
    }
    await Promise.all(jobs);
    lastCheck='Checked '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  }finally{checking=false;status()}
}
async function importFile(file){
  if(!file||!owner||checking)return;
  checking=true;status();
  try{
    if(file.size>64000000)throw Error();
    const text=await file.text();
    const crates=C.validateUpgrade(owner.crates,C.imported(text,owner.crates));
    await persist('owner',{revision:await C.digest(text),crates},owner);
    privateState='Private copy updated from Files';
  }catch{privateState='File check failed. Previous private copy kept.'}
  finally{checking=false;status()}
}
async function start(){
  const r=await fetch('./starter.json',{credentials:'same-origin',redirect:'error'});
  if(!r.ok)throw Error();
  const seed=await r.json();
  pub={revision:seed.revision,crates:C.list(seed.crates)};
  if(seed.owner)owner={revision:seed.owner.revision,crates:C.list(seed.owner.crates,true)};
  for(const c of C.merge(pub.crates,owner?.crates||[]))if(seed.covers[c.id])art[c.id]={title:c.title,src:seed.covers[c.id]};
  slot='map.'+seed.revision+'.'+(owner?.revision||'public')+'.';
  try{pins=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(id=>/^CJ-\d+$/.test(id)))}catch{}
  $('full').href=C.MAP+'/';$('atlas').href=C.MAP+'/atlas/';
  $('connect').hidden=!(HOSTED&&owner);$('backup').hidden=!owner;
  if(!owner){$('full').href=C.PRIVATE_OS+'/?app=crate-map';$('full').textContent='Open private JUICE OS'}
  $('mode').textContent=owner?HOSTED?'The public catalogue and the signed-in private map update separately. If private sync is blocked, use Sign in & sync or refresh from Files.':'This local edition checks public updates automatically. Private records stay on your drive. Refresh them from Files.':
    'This edition updates the public catalogue. Owner-only tracklists stay in private JUICE OS.';
  refreshView();
  try{db=await openDB()}catch{storageIssue='Updates available only this session.'}
  pub=await restore(pub,slot+'public',false);
  if(owner)owner=await restore(owner,slot+'owner',true);
  refreshView();ready=true;status();
  addEventListener('online',()=>check());
  addEventListener('offline',()=>check());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  addEventListener('pageshow',e=>{if(e.persisted)check()});
  setInterval(()=>check(),1800000);
  check();
}
$('all').onclick=()=>{pinned=false;$('q').value='';$('family').value='';render()};
$('pins').onclick=()=>{pinned=!pinned;render()};
$('q').oninput=$('sort').onchange=$('family').onchange=render;
$('settings').onclick=()=>$('prefs').showModal();$('done').onclick=()=>$('prefs').close();
$('back').onclick=()=>$('details').close();$('details').onclose=()=>active=null;
$('find').oninput=renderTracks;$('pin').onclick=()=>pin(active.id);
$('check').onclick=()=>check();$('connect').onclick=()=>check(true);
$('import').onclick=()=>$('file').click();
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';importFile(f)};
status();
start().catch(()=>{$('stats').textContent='Local map unavailable. Check offline files in JUICE OS and reopen.';$('notice').textContent='Saved copies have not been deleted.';$('light').className='warn'});
})();
