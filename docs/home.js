(() => {
'use strict';
const $=id=>document.getElementById(id), modal=$('modal'),panel=$('panel'),cap=12*1024*1024;
const built=window.JUICE_APPS,portable=window.JUICE_FILE===true;
const pins=window.JuicePins;
const $el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const group=(...kids)=>{const e=$el('div','hrow');e.append(...kids);return e};
const action=(label,fn,cls='',ico='')=>{const b=$el('button','ctl '+cls);b.type='button';if(ico)b.innerHTML=glyph(ico);if(label)b.append(label);b.onclick=protect(fn);return b};
const iconButton=(label,fn,icon)=>{const b=action('',fn,'round',icon);b.ariaLabel=label;b.title=label;return b};
const help=t=>$el('p','',t), heading=t=>$el('h3','',t);
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
let db,apps,active,cleanup,toastTimer,backup;
const defaults=()=>({v:1,custom:[],order:[],hidden:[],style:'grotesk',clock24:false,paper:'pulse',photos:[],rev:0});
let config=defaults();
function notify(msg){
 const e=$('toast');e.textContent=msg;e.hidden=false;(modal.open?modal:document.body).append(e);
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,5000);
}
function protect(fn){return async e=>{try{await fn(e)}catch(x){notify(x?.name==='QuotaExceededError'?'Storage full. Back up before closing.':x?.message||'Could not finish. Try again.')}}}
function openDB(){
 return new Promise((ok,no)=>{
 const o=indexedDB.open('juice.os.github',1);
 o.onupgradeneeded=()=>o.result.createObjectStore('store');
 o.onsuccess=()=>{db=o.result;db.onversionchange=()=>db.close();ok()};
 o.onerror=()=>no(o.error);o.onblocked=()=>no(Error('Close the other window and reopen.'));
 });
}
function tx(write,fn){
 if(!db)throw Error('No device storage here. Open in Safari or Folio.');
 return new Promise((ok,no)=>{
 const t=db.transaction('store',write?'readwrite':'readonly'),s=t.objectStore('store');
 let r;try{r=fn(s,t)}catch(e){t.abort();no(e);return}t.oncomplete=()=>ok(r?.result);t.onabort=()=>no(t.error||Error('A newer save exists. Reopen before editing.'));t.onerror=()=>no(t.error||Error('Could not write to this device.'));
 });
}
const read=k=>tx(false,s=>s.get(k));
const stateKey=id=>'state.'+id;
function verify(s,t){
 const q=s.get('cfg');q.onsuccess=()=>{if((q.result?.rev??0)!==config.rev)t.abort()};
}
// Only metadata is read at launch. App bodies have their own keys, independent of user data.
const filesIn=c=>c.custom.concat(c.perch?[c.perch]:[]).flatMap(a=>a.kind==='link'||a.kind==='shortcut'?[]:a.previous?[a,a.previous]:[a]);
function writeCatalog(store,next,reset=false){
 const keep=new Set();
 for(const a of filesIn(next)){
  if(typeof a.html==='string'){
   a.file='file.'+uid();store.put(a.html,a.file);delete a.html;
  }
  if(!a.file)throw Error('App body missing.');
  keep.add(a.file)
 }
 if(!reset)for(const f of filesIn(config))if(!keep.has(f.file))store.delete(f.file);
 store.put(next,'cfg')
}
let busy=false;
async function change(fn,extra){
 if(busy)throw Error('Finishing a save. Try again.');
 busy=true;
 try{
 const next=structuredClone(config);fn(next);next.rev++;
 await tx(true,(s,t)=>{verify(s,t);writeCatalog(s,next);extra?.(s)});
 config=next;render()
 }finally{busy=false}
}
function close(){if(backup?.working())return;modal.close();panel.replaceChildren()}
function show(title,back,...parts){
 $('toast').hidden=true;
 $('title').textContent=title;$('previous').hidden=!back;$('previous').onclick=back?protect(back):null;
 panel.replaceChildren(...parts);if(!modal.open)modal.showModal();
 panel.scrollTop=0;$('dismiss').focus({preventScroll:true});
}
const ask=(title,txt,label,fn,back,cls='strong')=>show(title,back,help(txt),action(label,fn,cls),action('Cancel',back||close));
function download(content,filename,type='application/json'){
 const a=$el('a');a.href=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));a.download=filename;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function pick(accept,fn,multiple=false,folder=false){
 const el=$el('input');el.type='file';el.multiple=multiple;el.accept=accept;if(folder)el.webkitdirectory=true;el.hidden=true;
 el.onchange=protect(async()=>{try{if(el.files?.length)await fn(multiple?[...el.files]:el.files[0])}finally{el.remove()}});
 el.oncancel=()=>el.remove();modal.append(el);el.click();
}
function tick(){
 const now=new Date(),hour=now.getHours();
 $('hours').textContent=config.clock24?String(hour).padStart(2,'0'):String(hour%12||12);
 $('minutes').textContent=String(now.getMinutes()).padStart(2,'0');
 $('period').textContent=config.clock24?'':hour<12?'AM':'PM';
 $('digits').setAttribute('aria-label',now.toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit',hour12:!config.clock24}));
 $('date').textContent=now.toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'});
}
const all=()=>[...built.map(app=>app.id==='perch'&&config.perch ? {...app,...config.perch,detail:'Local copy · Version '+config.perch.version}:app),...config.custom];
function arranged(){
 const list=all(),sorted=config.order.map(id=>list.find(a=>a.id===id)).filter(Boolean);
 return sorted.concat(list.filter(a=>!sorted.includes(a)));
}
// Keep symbols, tints and the app registry independent of device artwork.
const artwork=id=>config.iconArt?.find(row=>row.id===id);
const tile=a=>appIcon(a,artwork(a.id)?.current);
function render(){
 apps=arranged().filter(a=>!config.hidden.includes(a.id));
 const dock=$('dock');dock.replaceChildren();
 for(const app of apps){
 const launch=$el('button','launch');
 launch.append(tile(app),$el('span','',app.name));
 launch.title=app.kind==='link'?app.name+' · Website':app.kind==='shortcut'?app.name+' · Run '+app.target:app.name;
 if(app.kind==='shortcut')launch.dataset.pin=app.id;
 launch.setAttribute('aria-label',launch.title);launch.onclick=protect(()=>launchApp(app));dock.append(launch);
 }
 const add=$el('button','launch'),plus=$el('span','tile add');plus.innerHTML=glyph('plus');
 add.append(plus,$el('span','','Add app'));add.onclick=addApp;dock.append(add);
 dock.style.setProperty('--cols',String(Math.min(6,apps.length+1)));
 $('clock').className=config.style;tick();
 const paper=$('canvas'),photo=config.photos.find(p=>p.id===config.paper);
 $('home').classList.toggle('withphoto',!!photo);paper.classList.toggle('photo',!!photo);
 paper.style.backgroundImage=photo?'url("'+photo.data+'")':config.paper==='black'?'none':'';
 paper.style.filter=config.paper==='solar'?'hue-rotate(132deg)':'';
}

function perchSource(text){
 // Never evaluate imported pages or their registries during installation.
 const encoded=text.match(/window\.JUICE_APPS=(\[.*?\]);[\r\n]/);
 if(encoded){
   const app=JSON.parse(encoded[1]).find(x=>x.id==='perch'&&x.kind==='built');
   if(typeof app?.html==='string')text=app.html;
 }
 if(!/<title[^>]*>\s*Perch Studio/i.test(text)||!text.includes('PerchPortable')||text.length>cap)return null;
 return text.replaceAll('@media(prefers-color-scheme:dark)','@media all').replaceAll('color-scheme:light dark','color-scheme:dark');
}
async function loadPerch(file){
 let html;
 if(file.name.toLowerCase().endsWith('.zip')){
   const rows=await window.bundleFiles([file]);
   for(const r of rows)if(r.html && (html=perchSource(r.html)))break;
 }else if(file.size<=cap) html=perchSource(await file.text());
 if(!html)throw Error('Choose your original portable Perch Studio HTML or ZIP, or your first JUICE-OS.html.');
 const hash=await fingerprint(html);
 if(hash&&config.perch?.hash===hash)return notify('Already installed.');
 ask('Use this copy?',file.name+' will run locally when you open Perch. Only choose a file you trust. Existing collection data stays on this device.','Install on this device',async()=>{
   await change(c=>{
    const prior=c.perch;
    c.perch={kind:'local',version:1+Math.max(prior?.version||0,prior?.previous?.version||0),hash,html};
    if(prior)c.perch.previous={file:prior.file,hash:prior.hash,version:prior.version};
   });
   close();notify('Perch Studio is ready. Tap the icon to open it.');
 },close)
}
function perchPicker(){
 show('Perch Studio',null,help('Install your private portable app from Files. Select Perch_Studio.html, its ZIP or your original JUICE-OS.html. Your collection stays on this device.'),action('Choose from Files',()=>pick('.html,.htm,.zip',loadPerch),'strong','folder'));
}
async function launchApp(a){
 if(a.kind==='shortcut'){
  // Only a user's tap can reach this branch. Stay in this view on return.
  const link=$el('a');link.href=pins.url(a.target);document.body.append(link);link.click();link.remove();return;
 }
 if(a.kind==='local'&&!a.file)return perchPicker();
 if(a.kind==='link'){
  if(navigator.onLine===false)return notify('This shortcut opens a website. Reconnect to use it.');
  const link=$el('a');link.href=a.url;link.rel='noopener noreferrer';link.target='_blank';document.body.append(link);link.click();link.remove();return;
 }
 close();if(active)await home();
 active=a;$('home').hidden=true;$('work').hidden=false;$('appTitle').textContent=a.name;
 const area=$('surface');area.classList.toggle('frame',a.kind!=='desk');area.scrollTop=0;
 $('closeApp').focus({preventScroll:true});
 try{
  if(a.kind==='desk')cleanup=window.mountDesk(area);
  else{
   const html=a.file?await read(a.file):a.html;if(active!==a)return;
   if(typeof html!=='string')throw Error('This file is missing. Restore a backup.');
   if(['pdf','text','zip'].includes(a.kind)){cleanup=documentView(area,a,html);return}
   const rec=await read(stateKey(a.id));if(active!==a)return;
   let rev=rec?.rev||0;
   cleanup=window.runTool(area,{...a,html},rec?.value||{},async value=>{
    await tx(true,(s,t)=>{const q=s.get(stateKey(a.id));q.onsuccess=()=>{if((q.result?.rev||0)!==rev)t.abort();else s.put({rev:rev+1,value},stateKey(a.id))}});rev++
   });
  }
 }catch(e){await home();throw e}
}
async function home(){
 active=null;close();
 const c=cleanup;cleanup=null;const saved=await c?.();$('surface').replaceChildren();$('work').hidden=true;$('home').hidden=false;tick();
 if(saved===false)notify('The latest app change could not be saved.');
}
function library(){
 const list=$el('div','listing'),filter=$el('input');filter.type='search';filter.placeholder='Find an app';filter.setAttribute('aria-label','Find an app');
 function draw(){
 list.replaceChildren();for(const a of arranged()){
 if(!a.name.toLowerCase().includes(filter.value.toLowerCase()))continue;
 const row=$el('div','item'),open=$el('button','run'),text=$el('span');
 const desc=a.kind==='shortcut'?'Apple Shortcut · '+a.target:a.kind==='link'?'Website':a.kind==='local'?(a.file?'Offline · v'+a.version:'Install from Files'):a.file?a.kind.toUpperCase()+' · v'+a.version:a.kind==='desk'?'Offline · v'+a.version:'Offline · Portable';
 text.append($el('b','',a.name),$el('small','',(config.hidden.includes(a.id)?'Hidden · ':'')+desc));
 open.append(tile(a),text);open.onclick=protect(()=>launchApp(a));row.append(open,iconButton(a.name+' options',()=>details(a),'more'));list.append(row);
 }
 if(!list.children.length)list.append(help('No matching apps.'));
 }
 draw();filter.oninput=draw;show('My apps',null,action('Add app',()=>addApp(library),'strong','plus'),filter,list,help('A globe marks a website. Tap ••• to arrange, hide or update an app.'));
}
function details(a){
 const inApp=!!active,hidden=config.hidden.includes(a.id);
 const parts=[help(a.kind==='shortcut'?'Runs “'+a.target+'” in Apple Shortcuts. Removing this tile keeps the original.':a.detail||(a.kind==='link'?new URL(a.url).hostname:a.kind.toUpperCase()+' · Local version '+a.version))];
 if(inApp){
 parts.push(action('Return to app',close,'strong'),action('Go home',home));show(a.name,close,...parts);return;
 }
 const back=()=>details(a);
 if(a.kind==='local')parts.push(action(a.file?'Update from Files':'Install from Files',perchPicker,'strong','folder'));
 if(a.file){
 if(a.kind!=='local')parts.push(action('Install update',()=>pickSource(false,a),'strong','update'));
 if(ownsFolder&&a.kind==='html')parts.push(action('Update from folder',()=>pickSource(true,a),'','folder'));
 if(a.previous)parts.push(action('Use version '+a.previous.version,()=>ask('Switch version?','This switches the code and keeps current data. Back up first if formats have changed.','Switch version',async()=>{
 await change(c=>{const v=a.id==='perch'?c.perch:c.custom.find(v=>v.id===a.id);[v.file,v.previous.file]=[v.previous.file,v.file];[v.hash,v.previous.hash]=[v.previous.hash,v.hash];[v.version,v.previous.version]=[v.previous.version,v.version]});library()
 },back)));
 if(a.kind==='html')parts.push(action('Save HTML to Files',async()=>download(await read(a.file),a.name.replace(/[^A-Za-z0-9 -]/g,'_')+'.html','text/html'),'','download'));
 }
 if(config.custom.some(v=>v.id===a.id))parts.push(action('Edit name and icon',()=>editApp(a,back)));
 if(!hidden){
 const i=apps.findIndex(v=>v.id===a.id);
 const move=d=>async()=>{const ids=apps.map(v=>v.id);ids.splice(i,1);ids.splice(i+d,0,a.id);await change(c=>c.order=ids);library()};
 const earlier=action('Earlier',move(-1),'','up'),later=action('Later',move(1),'','down');earlier.disabled=i===0;later.disabled=i===apps.length-1;
 parts.push(heading('Dock position'),group(earlier,later))
 }
 parts.push(action(hidden?'Show in dock':'Hide from dock',async()=>{await change(c=>c.hidden=hidden?c.hidden.filter(id=>id!==a.id):c.hidden.concat(a.id));library()}));
 if(config.custom.some(v=>v.id===a.id))parts.push(action('Remove app',()=>ask('Remove '+a.name+'?','This removes its local files and saved data. Back up first to keep them.','Remove from this device',async()=>{
 await change(c=>{c.custom=c.custom.filter(v=>v.id!==a.id);c.order=c.order.filter(x=>x!==a.id);c.hidden=c.hidden.filter(x=>x!==a.id);
 if(c.iconArt)c.iconArt=c.iconArt.filter(row=>row.id!==a.id)
 },s=>s.delete(stateKey(a.id)));library();
 },back,'danger'),'danger'));
 show(a.name,library,...parts)
}
function pickSource(folder=false,target=null){
 pick('',files=>stage(files,target),true,folder);
}
const ownsFolder='webkitdirectory' in document.createElement('input');
function addApp(back){
 const fields=[
 action('Choose from Files',()=>pickSource(),'strong','plus'),
 ...(ownsFolder?[action('Choose a folder',()=>pickSource(true),'','folder')]:[]),
 help('Select one or more HTML apps, ZIPs, PDFs or text files. Include local scripts, styles and images with a page. You can also drop files here from Files.'),
 help('For a folder, you can also hold it in Files, choose Compress, then select the ZIP here. The original stays in Files.'),
 heading('Local copies'),help('Choose trusted files only. Allow 12 MB per finished app and 32 MB per expanded ZIP. Each app has its own saves. Pages that need a server, modules or full browser storage may need Folio instead.'),
 action('Add website',()=>editApp({id:uid(),kind:'link',url:'',name:'',icon:'web',tint:6},addApp),'','web'),
 action('Manage existing apps',library,'','grid')];
 show('Add app',typeof back==='function'?back:null,...fields);
}
const dataURL=file=>new Promise((ok,no)=>{const r=new FileReader();r.onerror=()=>no(Error('Cannot read this file.'));r.onload=()=>ok(r.result);r.readAsDataURL(file)});
function fileTitle(name){return name.split('/').pop().replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim().slice(0,38)||'My tool'}
async function fingerprint(s){
 if(!crypto.subtle)return '';
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('')
}
let batchSerial=0;
async function stage(files,target=null){
 if(!files.length)return;
 const back=target?()=>details(target):addApp;
 const serial=++batchSerial;
 show('Reading files',back,help('Checking '+files.length+' local files. Nothing runs during import.'));
 const marker=panel.firstChild;
 const docs=[],sources=[];
 try{
  let docSize=0;
  for(const file of files){
   if(!file.webkitRelativePath&&/\.(pdf|md|txt|markdown)$/i.test(file.name)){
    const pdf=/\.pdf$/i.test(file.name);
    if(file.size>cap||!file.size||(docSize+=file.size)>32*1024*1024){docs.push({filename:file.name,error:'Choose documents up to 12 MB each and 32 MB per batch.'});continue}
    if(pdf&&!(await file.slice(0,5).text()).startsWith('%PDF-')){docs.push({filename:file.name,error:'Invalid PDF.'});continue}
    docs.push({name:fileTitle(file.name),filename:file.name,kind:pdf?'pdf':'text',html:pdf?(await dataURL(file)).split(',')[1]:await file.text()})
   }else sources.push(file)
  }
  const rows=[...docs,...(sources.length?await window.bundleFiles(sources):[])];
  for(const row of rows){
   if(!row.error?.startsWith('No HTML page found'))continue;
   const archive=sources.find(f=>(f.webkitRelativePath||f.name)===row.filename&&/\.zip$/i.test(f.name)&&f.size<=cap);
   if(!archive)continue;
   Object.assign(row,{name:fileTitle(archive.name),kind:'zip',html:(await dataURL(archive)).split(',')[1],error:null,warning:'No HTML app inside. Add as a ZIP to keep an offline copy.'})
  }
  const entries=[],labels=new Set(all().map(a=>a.name.toLowerCase())),hashes=new Set(config.custom.map(a=>a.hash).filter(Boolean));
  for(const row of rows){
   if(row.error||!row.html){entries.push({label:row.filename||'File',error:row.error||'No HTML entry found.'});continue}
   const kind=row.kind||'html',hash=await fingerprint(row.html);
   const raw=(row.name||fileTitle(row.filename)).replace(/\s+/g,' ').trim().slice(0,38)||'My tool';
   let name=raw;
   const current=config.custom.find(a=>a.kind===kind&&a.name.toLowerCase()===raw.toLowerCase());
   if(target&&target.kind!==kind){entries.push({label:raw,error:'Choose the same file type for this update.'});continue}
   if(kind==='html' && /<title[^>]*>\s*Perch Studio/i.test(row.html) && row.html.includes('PerchPortable')){
     entries.push({label:raw,error:'Tap Perch Studio on your dock to install or update its local copy.'});continue
   }
   if(hash&&hashes.has(hash)){
     entries.push({label:raw,error:'Already included. Duplicate skipped.'});continue
   }
   if(hash)hashes.add(hash);
   const match=target||current;
   let suffix=2;while(labels.has(name.toLowerCase()))name=raw.slice(0,31)+' ('+(suffix++)+')';
   labels.add(name.toLowerCase());
   let hint=row.warning||'';
   if(!target&&/message[- _]desk[- _]pilot/i.test(row.filename||''))hint='The updated desk is already on your dock. Import this only if you also want the original pilot.';
   const fresh={kind,name,html:row.html,hash,id:uid(),version:1,icon:kind==='html'?(/music|loop|audio|sound|voice|radio/i.test(name)?'music':'code'):'page',tint:(config.custom.length+entries.length+5)%7};
   entries.push({label:raw,filename:row.filename,fresh,match,hint});
  }
  if(serial!==batchSerial||!modal.open||!panel.contains(marker))return;
  present(entries,back,target)
 }catch(e){if(modal.open&&panel.contains(marker))show('Could not import',back,help(e.message||'The folder or ZIP could not be opened.'),action('Choose other files',back))}
}
function present(rows,back,target){
 const list=$el('div','listing'),ready=rows.filter(v=>v.fresh);
 const apply=action('Add to dock',commit,'strong','plus');
 const sync=()=>{
  const chosen=ready.filter(v=>v.select.value!=='skip');
  apply.disabled=!chosen.length||(!!target&&chosen.length!==1);
  const count=chosen.filter(v=>v.select.value==='update').length;
  apply.textContent=target?'Install update':count?'Apply selection ('+chosen.length+')':'Add to dock ('+chosen.length+')'
 };
 for(const r of rows){
 const row=$el('div','importRow');
 row.append($el('b','',r.label));
 if(r.error)row.append(help(r.error));
 else{
 const s=$el('select');s.setAttribute('aria-label','Action for '+r.label);r.select=s;
 s.add(new Option('Skip','skip'));
 if(!target)s.add(new Option('Add '+r.fresh.name,'new'));
 if(r.match)s.add(new Option('Update '+r.match.name+' · Keep data','update'));
 s.value=target&&ready.length===1?'update':target||r.match||r.hint?'skip':'new';s.onchange=sync;
 row.append($el('small','',r.filename||r.fresh.kind.toUpperCase()));
 if(r.hint)row.append(help(r.hint));
 row.append(s);
 }
 list.append(row)
 }
 async function commit(){
 const selected=ready.filter(r=>r.select.value!=='skip');
 if(!selected.length)return;
 const changed=selected.filter(r=>r.select.value==='update');
 if(new Set(changed.map(v=>v.match.id)).size!==changed.length)throw Error('Choose one update per app.');
 async function write(){
  await change(c=>{
   for(const r of selected){
    if(r.select.value==='new')c.custom.push(r.fresh);
    else{
     const a=c.custom.find(v=>v.id===r.match.id);
     if(!a||a.version!==r.match.version)throw Error('Reopen the picker to update this app.');
     const version=Math.max(a.version,a.previous?.version||0)+1;
     a.previous={file:a.file,hash:a.hash,version:a.version};delete a.file;
     a.html=r.fresh.html;a.hash=r.fresh.hash;a.version=version;
    }
   }
  });
  close();$('dock').scrollTop=$('dock').scrollHeight;
  notify(changed.length?'Updated. Existing app data kept.':'Added to this device.')
 }
 if(changed.length)ask('Install updates?','New files can read the existing saves for '+changed.map(v=>v.match.name).join(', ')+'. The previous code stays available. Back up first if the data format changed.','Install updates',write,()=>present(rows,back,target));
 else await write()
 }
 sync();
 show(target?'Update '+target.name:'Review files',back,help(ready.length?('Nothing opens until you tap its icon. '+(target?'Choose one matching entry.':'Use ••• in My apps to change names and colours.')):'No new app found. Select an HTML file or a folder or ZIP containing one.'),list,...(ready.length?[apply]:[]),action('Choose again',back));
}
async function readDrop(dt){
 const list=[...dt.files],entries=[...dt.items].map(o=>o.webkitGetAsEntry?.()).filter(Boolean);
 if(!entries.some(e=>e.isDirectory))return list;
 const out=[];
 async function walk(e,path){
  if(out.length>500)throw Error('Try a smaller selection.');
  if(e.isFile){
   const f=await new Promise((ok,no)=>e.file(ok,no));
   if(path)Object.defineProperty(f,'webkitRelativePath',{value:path+f.name});
   out.push(f)
  }else{
   const reader=e.createReader();
   for(;;){
    const batch=await new Promise((ok,no)=>reader.readEntries(ok,no));if(!batch.length)break;
    for(const child of batch)await walk(child,path+e.name+'/')
   }
  }
 }
 for(const e of entries)await walk(e,'');return out
}
document.addEventListener('dragover',e=>{if(!active&&e.dataTransfer.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',protect(async e=>{
 if(active||!e.dataTransfer.types.includes('Files'))return;
 e.preventDefault();
 if(!backup||backup.working())return;
 const files=await readDrop(e.dataTransfer);
 if(files.length)await stage(files);else notify('Try Choose from Files or compress the folder into a ZIP.')
}));
function documentView(area,a,body){
 if(a.kind==='text'){
 const pre=$el('pre','readtext',body);area.append(pre);return ()=>pre.remove()
 }
 const raw=atob(body),data=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
 if(a.kind==='zip'){
  const info=$el('div','readtext');info.append(heading('Offline ZIP'),help('This archive has no HTML app. Save a copy in Files to extract it.'),action('Save ZIP to Files',()=>download(data,a.name+'.zip','application/zip'),'strong','download'));area.append(info);return
 }
 const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
 const frame=$el('iframe','pdf');frame.title=a.name;frame.src=url;
 const open=$el('a','ctl','Open full PDF');open.href=url;open.target='_blank';open.rel='noopener noreferrer';
 area.append(group(open,action('Save to Files',()=>download(data,a.name+'.pdf','application/pdf'),'','download')),frame);
 return ()=>URL.revokeObjectURL(url)
}
function webURL(text){
 let url;try{url=new URL(text)}catch{}
 if(url?.protocol!=='https:'||url.username||url.password||url.href.length>2048)throw Error('Use a full https:// address without credentials.');
 return url.href
}
const symbols=['code','star','music','bolt','photo','web','grid','page'];
function editApp(app,back){
 const a={...app},idx=config.custom.findIndex(v=>v.id===a.id),name=$el('input'),url=$el('input'),label=$el('label','','App name');name.maxLength=38;name.value=a.name;name.autocomplete='off';label.append(name);
 const fields=[label];
 if(a.kind==='link'){const l=$el('label','','Web address');url.value=a.url;url.type='url';url.placeholder='https://';l.append(url);fields.push(l)}
 const choices=$el('div','swatches'),icons=$el('div','swatches'),preview=$el('div','item');
 function draw(){
  preview.replaceChildren(appIcon(a),$el('b','',name.value||'New app'));choices.replaceChildren();icons.replaceChildren();
  symbols.forEach((key,i)=>{if(i<7){
   const c=iconButton(['Gold','Violet','Pink','Mint','Coral','Lime','Blue'][i],()=>{a.tint=i;draw()},'check');
   c.className='t'+i;if(a.tint!==i)c.replaceChildren();choices.append(c)}
   const b=iconButton(key,()=>{a.icon=key;draw()},key);b.className='ctl '+(a.icon===key?'strong':'');icons.append(b)
  })
 }
 name.oninput=draw;draw();
 show(idx>=0?'Edit app':'New app',back,preview,...fields,heading('Colour and icon'),choices,icons,action(idx>=0?'Save changes':'Add to dock',async()=>{
  a.name=name.value.trim();if(!a.name||all().some(v=>v.id!==a.id&&v.name.toLowerCase()===a.name.toLowerCase()))throw Error('Choose a unique name.');
  if(a.kind==='link')a.url=webURL(url.value);
  await change(c=>{if(idx>=0)c.custom[idx]=a;else c.custom.push(a)});close();$('dock').scrollTop=$('dock').scrollHeight;
 },'strong'));
}
async function photoData(file){
 if(!file.type.startsWith('image/')||file.size>35e6||file.type.includes('svg'))throw Error('Choose photos under 35 MB.');
 const img=new Image();img.src=URL.createObjectURL(file);
 try{
  await img.decode();const canvas=document.createElement('canvas'),scale=Math.min(1,2400/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',.91);if(!data.startsWith('data:image/jpeg;base64,'))throw Error();
  return {id:uid(),data}
 }catch{throw Error('Could not read that photo. Try JPEG or PNG.')}finally{URL.revokeObjectURL(img.src)}
}
function personalise(){
 const tiles=$el('div','rowgrid');
 const options=[['pulse','Pulse'],['solar','Solar'],['black','Black'],...config.photos.map((p,i)=>[p.id,'Photo '+(i+1),p.data])];
 for(const [id,name,data] of options){
 const b=$el('button','preview'+(id===config.paper?' on':''));b.setAttribute('aria-pressed',String(id===config.paper));
 if(id==='black')b.append($el('div','blank'));
 else{const img=$el('img');img.src=data||window.JUICE_PULSE||'pulse.webp';if(id==='solar')img.style.filter='hue-rotate(132deg)';img.alt='';b.append(img)}
 b.append($el('span','',name));b.onclick=protect(async()=>{await change(c=>c.paper=id);close()});tiles.append(b)
 }
 const add=action('Add photos',()=>pick('image/*',async files=>{
 if(config.photos.length+files.length>20)throw Error('Save up to 20 backgrounds. Remove a photo to make space.');
 const batch=[];for(const f of files)batch.push(await photoData(f));
 await change(c=>{c.photos.push(...batch);c.paper=batch[0].id});close()
 },true),'strong','photo');
 const groupPhoto=group(add);
 if(config.photos.some(p=>p.id===config.paper))groupPhoto.append(action('Forget photo',()=>ask('Forget this photo?','Your original in Photos will stay untouched.','Forget local copy',async()=>{await change(c=>{c.photos=c.photos.filter(p=>p.id!==c.paper);c.paper='pulse'});personalise()},personalise,'danger'),'danger'));
 const types=group();for(const [k,name,font] of [['grotesk','Grotesk','700 1.1rem var(--sans)'],['speed','SPEED','italic 700 1.4rem var(--display)'],['mono','Mono','1rem var(--mono)']]){
  const b=action(name,async()=>{await change(c=>c.style=k);close()},config.style===k?'on':'');b.style.font=font;types.append(b)
 }
 show('Wallpaper & type',null,tiles,groupPhoto,help('Select several photos at once. Copies stay on this device.'),heading('Clock type'),types,group(...[false,true].map(v=>action(v?'24 hour':'12 hour',async()=>{await change(c=>c.clock24=v);personalise()},config.clock24===v?'on':''))));
}
function validState(s){
 if(!s||typeof s!=='object'||Array.isArray(s))return false;
 let bytes=0;for(const [k,v] of Object.entries(s)){if(typeof v!=='string')return false;bytes+=k.length+v.length}
 return bytes<=1048576
}
function badCopy(){throw Error('Invalid JUICE OS backup. Current data kept.')}
function checkedBody(kind,body){
 const binary=['pdf','zip'].includes(kind);
 if(typeof body!=='string'||!body.length||body.length>(binary?cap*4/3:cap))badCopy();
 if(binary){
  if(body.length%4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(body))badCopy();
  if(kind==='pdf'?!body.startsWith('JVBERi0'):!body.startsWith('UEs'))badCopy();
 }
 if(kind==='local'){
  body=perchSource(body);
  if(!body)badCopy();
 }
 return body
}
// Metadata and the original format share one allowlist. File keys in a backup
// can never address the destination database.
function validateCopy(obj,metadata=false){
 const c=obj?.config,bad=badCopy,id=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
 if(obj?.type!=='juice-os-v1'||c?.v!==1||!Array.isArray(c.custom)||!Array.isArray(c.photos)||c.photos.length>20||typeof c.clock24!=='boolean'||!['speed','mono','grotesk'].includes(c.style))bad();
 const ids=new Set(built.map(a=>a.id)),targets=new Set(),savable=new Set(['perch']);
 function version(a,kind){
  if(!Number.isSafeInteger(a?.version)||a.version<1)bad();
  const r={version:a.version,hash:typeof a.hash==='string'?a.hash:''};
  if(metadata){if('html' in a||'file' in a)bad()}
  else r.html=checkedBody(kind,a.html);
  return r
 }
 function body(a){
  const r=version(a,a.kind);
  if(a.previous!==undefined)r.previous=version(a.previous,a.kind);
  return r
 }
 c.custom=c.custom.map(a=>{
  if(!a||!id(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>38||!symbols.includes(a.icon)||!Number.isInteger(a.tint)||a.tint<0||a.tint>6)bad();
  ids.add(a.id);
  const {kind,name,icon,tint}=a,r={kind,id:a.id,name,icon,tint};
  if(kind==='link')return {...r,url:webURL(a.url)};
  if(kind==='shortcut'){pins.validate(a,targets);return {...r,target:a.target}}
  if(!['html','pdf','text','zip'].includes(kind))bad();
  savable.add(a.id);
  return {...r,...body(a)}
 });
 for(const keys of [c.order,c.hidden])if(!Array.isArray(keys)||keys.some(k=>!ids.has(k))||keys.length!==new Set(keys).size)bad();
 if(c.photos.some(p=>!p||!id(p.id)||typeof p.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.data)))bad();
 if(new Set(c.photos.map(p=>p.id)).size!==c.photos.length||!['pulse','solar','black',...c.photos.map(p=>p.id)].includes(c.paper))bad();
 if(c.perch!==undefined){
  if(c.perch?.kind!=='local')bad();
  c.perch={kind:'local',...body(c.perch)}
 }
 if(c.iconArt!==undefined)window.JuiceIconStore.validate(c.iconArt,ids);
 const seen=new Set();
 if(!Array.isArray(obj.states))bad();
 for(const pair of obj.states){
  if(!Array.isArray(pair)||pair.length!==2||!savable.has(pair[0])||seen.has(pair[0])||!validState(pair[1]))bad();
  seen.add(pair[0])
 }
 if(obj.desk!==null)obj.desk=window.checkDeskBackup(obj.desk);
 return obj
}
function settings(){
 if(!backup)return notify('Device storage unavailable or still opening. Try again in a moment.');
 show('Settings',null,action('My apps',library,'','grid'),action('Wallpaper & type',personalise,'','photo'),
 action('Installation & updates',install,'','update'),heading('Backups'),
 group(action('Back up to Files',backup.create,'strong','download'),action('Verify or restore',backup.choose)),
 help('Full backup includes Message Desk, app saves, documents, shortcuts and wallpapers. Website data and Apple Shortcut actions stay outside JUICE OS.'),
 help('The password protects the exported file only. Live saves remain accessible to scripts on this origin and can be erased under storage pressure. Keep a verified copy elsewhere.'),
 heading('JUICE OS 1.1 · Backup edition · '+(window.JUICE_REV||'Local').slice(0,8)));
}
function install(){
 const stand=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 const parts=[heading($('offlabel').textContent),help(window.offlineNote||'Checking your saved files…')];
 if(!portable){
 if(!stand)parts.push(heading('Install on iPad'),help('Open in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App and tap Add. Open that icon once while online and wait for Offline ready.'));
 parts.push(action('Check for updates',async()=>{notify('Checking the latest release…');const msg=await window.checkUpdate();install();notify(msg)},'strong','update'),action('Check & repair offline files',async()=>{await window.repairOffline();install()},'','download'))
 }
 parts.push(heading('On this device'),help('Message Desk is bundled. Install Perch Studio once from Files. A globe on an icon means a separate website. For local storage protection, ask the browser to keep this app’s files. Keep a backup too.'));
 if(navigator.storage?.persist)parts.push(action('Request persistent storage',async()=>notify(await navigator.storage.persist()?'Storage protection granted.':'Storage protection unavailable. Keep a backup.')));
 if(!portable)parts.push(heading('Folio edition'),help('A single offline HTML file with the same tools. Personal edits travel separately via Back up to Files.'),action('Download Folio ZIP',()=>{const a=$el('a');a.href='./JUICE-OS-Folio.zip';a.download='JUICE-OS-Folio.zip';a.click()},'','download'));
 show('Offline & updates',null,...parts)
}
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=glyph(n.dataset.icon));
$('library').onclick=library;$('wall').onclick=personalise;$('settings').onclick=settings;$('offline').onclick=install;
$('dismiss').onclick=close;$('closeApp').onclick=protect(home);$('more').onclick=()=>details(active);
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&!document.querySelector('dialog[open]'))home()});
$('home').inert=true;render();setInterval(tick,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
(async()=>{
 try{
  await openDB();
  const engine=window.createJuiceBackup({read,tx,uid,filesIn,stateKey,validateCopy,validState,checkedBody,
    defaults,config:()=>config,apply:next=>{config=next;render()},all,show,action,group,heading,help,$el,
    modal,panel,pick,settings,download,close,notify});
  await engine.recover();
  const saved=await read('cfg');if(saved){config=saved;render()}
  backup=engine;$('home').inert=false;
 }
 catch(e){
  show('Storage unavailable',null,help(e.message||'Device storage could not open.'),
   help('Close other JUICE OS windows. Use a viewer with IndexedDB and local storage enabled.'),
   action('Try again',()=>location.reload(),'strong'))
 }
})();
})();
