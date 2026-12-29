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
let db,apps,active,cleanup,toastTimer;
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
function close(){modal.close();panel.replaceChildren();window.renderJuiceHealth=null}
function show(title,back,...parts){
 window.renderJuiceHealth=null;
 $('toast').hidden=true;
 $('title').textContent=title;$('previous').hidden=!back;$('previous').onclick=back?protect(back):null;
 panel.replaceChildren(...parts);if(!modal.open)modal.showModal();
 panel.scrollTop=0;$('dismiss').focus({preventScroll:true});
}
const ask=(title,txt,label,fn,back,cls='strong')=>show(title,back,help(txt),action(label,fn,cls),action('Cancel',back||close));
function download(content,filename,type='application/json'){
 const a=$el('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=filename;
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
const tile=a=>appIcon(portable&&a.kind==='suite'?{...a,kind:'link'}:a,artwork(a.id)?.current);
async function openStudio(target,draft){
 await ready;
 if(active||document.querySelector('dialog.jis'))return;
 const revision=config.rev;
 const choices=arranged().map(({id,name,icon,tint,kind,target})=>({
  id,name,icon,tint,kind,target,hidden:config.hidden.includes(id),art:artwork(id)
 }));
 const returnTo=modal.open?()=>modal.showModal():null;
 if(returnTo)modal.close();
 window.JuiceStudio.open({
  apps:choices,selected:target?.id??config.iconArt?.at(-1)?.id,writable:!!db,draft,
  resolvePin:text=>pins.resolve(all(),text,uid),
  async pin(entry,image){
   if(config.rev!==revision)throw Error('Apps changed. Reopen Juice Swapper.');
   const current=artwork(entry.id)?.current;
   await change(c=>{
    pins.save(c,entry);
    if(image!==current)window.JuiceIconStore.update(c,entry.id,'swap',image);
   });
   panel.replaceChildren();
   showPin(entry,choices.some(a=>a.id===entry.id)?'Shortcut updated':'Shortcut created');
  },
  onClose:()=>{if(returnTo&&!modal.open)returnTo()},
  async commit(id,mode,image){
   if(!choices.some(a=>a.id===id)||config.rev!==revision)throw Error('Apps changed. Reopen Juice Swapper.');
   await change(c=>window.JuiceIconStore.update(c,id,mode,image));
   panel.replaceChildren();
   notify(choices.find(a=>a.id===id).name+(mode==='forget'?' · Icon and history cleared.':' · Icon updated in JUICE OS.'));
  }
 });
}
function render(){
 apps=arranged().filter(a=>!config.hidden.includes(a.id));
 const dock=$('dock');dock.replaceChildren();
 for(const app of apps){
 const launch=$el('button','launch');
 launch.append(tile(app),$el('span','',app.name));
 launch.dataset.app=app.id;
 launch.title=app.kind==='link'||(portable&&app.kind==='suite')?app.name+' · Website':app.kind==='shortcut'?app.name+' · Run '+app.target:app.name;
 if(app.kind==='shortcut')launch.dataset.pin=app.id;
 launch.setAttribute('aria-label',launch.title);launch.onclick=protect(()=>launchApp(app));dock.append(launch);
 }
 const add=$el('button','launch'),plus=$el('span','tile add');plus.innerHTML=glyph('plus');
 add.append(plus,$el('span','','Add app'));add.onclick=addApp;dock.append(add);
 dock.style.setProperty('--cols',String(Math.min(8,apps.length+1)));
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
 const serial=++batchSerial;
 show('Checking Perch Studio',perchPicker,help('Reading the local copy without running it…'));
 const marker=panel.firstChild;
 try{
  let html,source;
  if(file.name.toLowerCase().endsWith('.zip')){
   const rows=await window.bundleFiles([file]);
   for(const r of rows)if(r.html && (html=perchSource(r.html))){source=r;break}
   if(!html&&rows[0]?.error)throw Error(rows[0].error)
  }else if(file.size<=cap){
   source={html:await file.text()};html=perchSource(source.html)
  }
  if(!html)throw Error('Choose your portable Perch Studio HTML or ZIP, or your first JUICE-OS.html.');
  const hash=await fingerprint(html),match=config.perch?all().find(a=>a.id==='perch'):null;
  const fresh={kind:'local',version:1,hash,html};
  const pack=source.guardPack||(source.html!==html?{...guard.inspect(source.html,file.name),files:1,other:0}:null);
  const review=await checkCode(fresh,pack,match);
  if(serial!==batchSerial||!modal.open||!panel.contains(marker))return;
  const same=match&&review.old.hash===hash;
  present([{label:'Perch Studio',filename:file.name,perch:true,fresh,match,review,
    hint:source.warning,error:same?'Already installed. Use My apps to review it.':''}],perchPicker,match);
 }catch(e){if(modal.open&&panel.contains(marker))show('Import stopped',perchPicker,help(e.message),action('Choose again',perchPicker))}
}
function perchPicker(){
 show('Perch Studio',null,help('Install your private portable app from Files. Select Perch_Studio.html, its ZIP or your original JUICE-OS.html. Your collection stays on this device.'),action('Choose from Files',()=>pick('.html,.htm,.zip',loadPerch),'strong','folder'));
}
async function launchApp(a,transfer){
 if(a.kind==='swapper' && built.includes(a)){close();return openStudio()}
 if(a.kind==='suite' && portable && built.includes(a)){
  const link=$el('a');link.href='https://jujubeans85.github.io/juice-os/?app='+a.id+(transfer?.health?'#health':'');
  link.target='_blank';link.rel='noopener noreferrer';document.body.append(link);link.click();link.remove();return;
 }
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
  else if(a.kind==='suite'&&built.includes(a)){
   cleanup=window.JuiceSuite.mount(area,a,transfer,(id,data)=>{
    const target=built.find(app=>app.id===id&&app.kind==='suite');
    if(active===a&&target)protect(()=>launchApp(target,data))();
   },notify);
  }
  else{
   const html=a.file?await read(a.file):a.html;if(active!==a)return;
   if(typeof html!=='string')throw Error('This file is missing. Restore a backup.');
   if(['pdf','text','zip'].includes(a.kind)){cleanup=documentView(area,a,html);return}
   // Backups, legacy imports and rollbacks cannot supply a trusted receipt.
   const hash=await fingerprint(html);if(active!==a)return;
   requireHash(hash);
   if(!guard.approved(a,hash)){
    await home();return reviewInstalled(a,close,html);
   }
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
 const desc=a.kind==='suite'?(portable?'Open in Safari':'Built in · Offline'):a.kind==='swapper'?'Built in · Icons & pins':a.kind==='shortcut'?'Apple Shortcut · '+a.target:a.kind==='link'?'Website':a.kind==='local'?(a.file?'Offline · v'+a.version:'Install from Files'):a.file?a.kind.toUpperCase()+' · v'+a.version:a.kind==='desk'?'Offline · v'+a.version:'Offline · Portable';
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
 parts.push(action('Juice Swapper',()=>openStudio(a),'','studio'));
 if(a.kind==='shortcut'){
  const raw=$el('input');raw.hidden=raw.readOnly=true;raw.setAttribute('aria-label','Run link');
  parts.push(pinLink('Open in Shortcuts ↗',pins.url(a.target,true)),
   help('For an iOS icon, open Details → Add to Home Screen → Add.'),
   action('Copy run link',async()=>notify(await pins.copy(pins.url(a.target),raw)?'Link copied.':'Select the link and copy it.')),raw,
   action('Change linked shortcut',()=>pinScreen(back,a)));
 }
 if(a.kind==='local')parts.push(action(a.file?'Update from Files':'Install from Files',perchPicker,'strong','folder'));
 if(a.file){
 if(executable(a))parts.push(action('Review installed code',()=>reviewInstalled(a,back),'','shield'));
 if(a.kind!=='local')parts.push(action('Install update',()=>pickSource(false,a),'strong','update'));
 if(ownsFolder&&a.kind==='html')parts.push(action('Update from folder',()=>pickSource(true,a),'','folder'));
 if(a.previous)parts.push(action('Use version '+a.previous.version,()=>ask('Switch version?','This switches the code and keeps current data. Back up first if formats have changed.','Switch version',async()=>{
 await change(c=>{const v=a.id==='perch'?c.perch:c.custom.find(v=>v.id===a.id);[v.file,v.previous.file]=[v.previous.file,v.file];[v.hash,v.previous.hash]=[v.previous.hash,v.hash];[v.version,v.previous.version]=[v.previous.version,v.version];[v.guard,v.previous.guard]=[v.previous.guard,v.guard]});library()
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
function pinLink(label,url){
 const link=$el('a','ctl',label);link.href=url;return link
}
function showPin(entry,status){
 const btn=$('dock').querySelector('[data-pin="'+entry.id+'"]');
 btn?.scrollIntoView({block:'nearest'});
 notify(status+' in JUICE OS · '+entry.name)
}
function pickerHelp(){
 const box=$el('details','pin-help'),text=$el('textarea');
 text.value=pins.prompt;text.readOnly=text.hidden=true;text.setAttribute('aria-label','Picker setup instructions');
 box.append($el('summary','','Set up the picker once'),
  help('On a compatible iPad with Apple Intelligence, copy the instructions below. Tap New shortcut and paste into Describe a Shortcut. Check the actions and name it JUICE Pin.'),
  group(action('Copy instructions',async()=>notify(await pins.copy(pins.prompt,text)?'Instructions copied.':'Select and copy the instructions.')),pinLink('New shortcut ↗','shortcuts://create-shortcut')),
  text,help('For a simpler, copy-only picker, tap + in Shortcuts and name it JUICE Pin.'),
  help('Get My Shortcuts (All Shortcuts) → Choose from List → Get Name → URL Encode → Text → Copy to Clipboard (Local Only).'),
  help('In Text, put shortcuts://run-shortcut?name= followed immediately by the URL Encoded Text variable.'),
  help('Tap JUICE Pin, select one, choose Copy link if asked, then return here and paste.'));
 return box
}
function pinScreen(back,editing,initial=''){
 const input=$el('input'),field=$el('label','','Shortcut name or run link'),preview=$el('div','item pin-card');
 input.value=editing?.target??initial;
 input.placeholder='Exact name in Shortcuts';input.id='pin-name';input.spellcheck=false;input.autocomplete='off';
 input.setAttribute('autocapitalize','off');input.setAttribute('autocorrect','off');field.append(input);
 const paste=action('Paste',async()=>{
  try{const value=await navigator.clipboard.readText();if(input.isConnected){input.value=value;update()}}
  catch{input.focus();notify('Touch and hold the field, then tap Paste.')}
 });
 const pick=pinLink('JUICE Pin ↗',pins.url('JUICE Pin'));
 pick.onclick=()=>notify('Use JUICE Pin → Copy link. Return here and tap Paste.');
 const option=action('Choose an icon',()=>openStudio(null,entry.target),'','studio');
 const cancel=action('No',close);
 const yes=action('Yes, pin',async()=>{
  if(!entry||yes.disabled)return;
  const chosen=entry;
  if(config.rev!==rev)throw Error('Apps changed. Reopen this form.');
  yes.disabled=true;
  try{
   const exists=config.custom.some(a=>a.id===chosen.id),hidden=config.hidden.includes(chosen.id);
   if(editing||!exists||hidden)await change(c=>pins.save(c,chosen,!editing));
   close();showPin(chosen,editing?'Shortcut updated':hidden?'Shortcut restored':exists?'Already pinned':'Shortcut created')
  }finally{yes.disabled=false}
 },'strong','check');
 const rev=config.rev;
 let entry;
 function update(){
  entry=null;
  let note=db?'Use the exact name of an existing shortcut. The JUICE Pin picker needs one-time setup.':'Open in a viewer with device storage to save pins.';
  if(db&&input.value.trim())try{
   entry=pins.resolve(all(),input.value,uid,editing);
   const existing=all().some(a=>a.id===entry.id);
   note=editing?'Keep this icon and link it to “'+entry.target+'”?':
    existing?(config.hidden.includes(entry.id)?'Show this tile on your dock?':'Already on your dock. Keep the original tile?'):
    'Add “'+entry.target+'” to your JUICE OS dock?';
  }catch(e){note=e.message}
  yes.disabled=option.disabled=!entry;
  yes.textContent=editing?'Yes, update':entry&&config.hidden.includes(entry.id)?'Yes, show':entry&&config.custom.some(a=>a.id===entry.id)?'Yes, keep':'Yes, pin';
  preview.replaceChildren(entry?tile(entry):appIcon({icon:'bolt',tint:3}),help(note));
 }
 input.oninput=update;update();
 show(editing?'Change shortcut':'Apple Shortcut',back,field,group(pick,paste),preview,group(cancel,yes),
  ...(!editing?[option]:[]),pickerHelp());
 if(!initial&&!editing)input.focus({preventScroll:true});
}
function addApp(back){
 const fields=[
 action('Apple Shortcut',()=>pinScreen(()=>addApp(back)),'','bolt'),
 action('Choose from Files',()=>pickSource(),'strong','plus'),
 ...(ownsFolder?[action('Choose a folder',()=>pickSource(true),'','folder')]:[]),
 $el('p','guardInfo','JUICE GUARD checks local apps before installation. Review the findings here. Nothing is uploaded.'),
 help('Choose HTML, ZIP, PDF or text. Include scripts, styles and images with a page. You can also drop files here.'),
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
const guard=window.JuiceGuard;
const executable=a=>a.kind==='html'||a.kind==='local';
const vNext=a=>1+Math.max(a?.version||0,a?.previous?.version||0);
const bodySize=s=>new Blob([s]).size;
const sizeText=n=>n>=1048576?(n/1048576).toFixed(2)+' MiB':n>=1024?(n/1024).toFixed(1)+' KiB':n+' B';
function requireHash(hash){
 if(!guard||!window.acorn?.parse)throw Error('JUICE GUARD is missing. Reopen the complete edition.');
 if(!hash)throw Error('SHA-256 unavailable. Choose a viewer with secure browser storage.');
}
async function checkCode(fresh,pack,prior){
 requireHash(fresh.hash);
 const g=guard.review(fresh.html,pack);
 g.hash=fresh.hash;g.size=bodySize(fresh.html);
 if(prior){
  const html=await read(prior.file);
  if(typeof html!=='string')throw Error('Installed code missing. Restore a trusted backup first.');
  const hash=await fingerprint(html);requireHash(hash);
  const trusted=guard.approved(prior,hash);
  g.old={hash,size:bodySize(html),version:prior.version,trusted,
    mismatch:!!prior.hash&&prior.hash!==hash};
  g.diff=guard.compare(g.app,guard.inspect(html));
  if(!trusted)g.level=Math.max(g.level,g.old.mismatch?3:2);
 }
 return g
}
function guardIntro(){
 const top=$el('div','guardIntro'),brand=$el('div','guardBrand');
 const shield=$el('span');
 shield.innerHTML=glyph('shield');
 brand.append(shield,'JUICE GUARD',$el('small','','ON DEVICE'));
 top.append(brand,help('Checked locally. No imported code ran. Nothing was uploaded.'));
 return top
}
function guardNote(){
 return $el('p','guardNote','This checks app code only. It can miss risks and cannot scan iOS. Scripts can still navigate their own frame. Install only from a source you trust.')
}
function fold(title,...body){
 const d=$el('details','guardFold');d.append($el('summary','',title),...body);return d
}
function signals(list,extra=false){
 const box=$el('div','guardSignals');
 for(const item of list){
  const e=$el('div','guardSignal severity'+item.level);
  const line=$el('div','guardLine');
  line.append($el('b','',item.title));
  e.append(line);
  if(item.origin)e.append($el('code','guardOrigin',item.origin));
  const unknown=!item.origin&&['fetch','transmit','socket','beacon','redirect'].includes(item.id);
  e.append(help(item.why+(unknown?' No fixed web address was identified.':'')),
   $el('small','guardPlace',(extra?item.file:'App')+' · line '+item.line));
  box.append(e);
 }
 return box
}
function findings(row,g){
 const hero=$el('div','guardVerdict severity'+g.level);
 hero.append($el('strong','',['No patterns flagged','For your information','Check before trusting','High concern'][g.level]));
 if(g.origins.length)hero.append(help(g.origins.length+(g.origins.length===1?' web destination found.':' web destinations found.')));
 if(g.level===3)hero.append(help('Skip this version unless you can explain the warnings.'));
 else if(!g.level)hero.append(help('No listed warning signs found. That does not prove the app is safe.'));
 row.append(hero);
 let current=g.app.items;
 if(g.old){
  const prior=g.old,delta=$el('div','guardDelta'),{added,removed}=g.diff;
  delta.append($el('b','',prior.trusted?'Compared with trusted v'+prior.version:'Compared with installed v'+prior.version));
  if(!prior.trusted)delta.append(help(prior.mismatch?
    'The saved fingerprint does not match the installed code. Do not rely on this comparison.':
    'This copy has no matching GUARD approval. Its code is an unverified reference.'));
  const change=prior.hash===g.hash?'Identical app code':'Code changed';
  delta.append($el('small','',change+'  ·  '+sizeText(prior.size)+' → '+sizeText(g.size)));
  if(!added.length&&!removed.length)delta.append(help('No change in detected patterns or origins.'));
  if(added.length)delta.append($el('div','guardSection','New findings · '+added.length),signals(added));
  if(removed.length)delta.append(fold('No longer detected · '+removed.length,...removed.map(i=>help(i.title+(i.origin?' · '+i.origin:'')))));
  row.append(delta);
  current=current.filter(i=>!added.includes(i));
  if(current.length)row.append(fold('Still present · '+current.length,signals(current)));
 }else if(current.length){
  row.append(signals(current.slice(0,3)));
  if(current.length>3)row.append(fold('More findings · '+(current.length-3),signals(current.slice(3))));
 }
 if(g.extra.length){
  row.append($el('div','guardSection','Elsewhere in the package · '+g.extra.length),
   help('Found in source files, outside the compiled app findings. These files may never run.'),
   signals(g.extra.slice(0,2),true));
  if(g.extra.length>2)row.append(fold('More package findings · '+(g.extra.length-2),signals(g.extra.slice(2),true)));
 }
 const facts=[];
 if(g.files!==undefined)facts.push(help(g.files+' package source files checked · '+g.other+' other files not read as code.'));
 if(g.origins.length)facts.push(help('Web origins only. Paths, credentials and queries are hidden.'),...g.origins.map(v=>$el('code','guardOrigin',v)));
 if(g.old)facts.push(help('Installed v'+g.old.version),$el('code','guardHash',g.old.hash));
 facts.push(help('Reviewed HTML · '+sizeText(g.size)),$el('code','guardHash',g.hash));
 row.append(fold('SHA-256 & sources',...facts))
}
function consent(row,name,onchange){
 const label=$el('label','guardConsent'),check=$el('input');
 check.type='checkbox';check.checked=false;check.onchange=onchange;
 check.setAttribute('aria-label','I trust the source of '+name+' and understand the findings');
 label.append(check,$el('span','','I trust this source and understand the findings.'));
 row.append(label);return check
}
async function reviewInstalled(a,back,body){
 show('Review installed app',back,help('Checking the installed copy…'));
 const marker=panel.firstChild;
 try{
  const html=body??await read(a.file);
  if(typeof html!=='string')throw Error('File missing. Restore a trusted backup.');
  const hash=await fingerprint(html);
  const g=await checkCode({html,hash},null,a.previous);
  if(!modal.open||!panel.contains(marker))return;
  const trusted=guard.approved(a,hash),mismatch=!!a.hash&&hash!==a.hash;
  if(mismatch)g.level=3;
  const row=$el('div','importRow guarded');
  row.append($el('b','guardName',guard.label(a.name)+' · v'+a.version),
    help(trusted?'Reviewed on this device. The fingerprint still matches.':mismatch?
    'Fingerprint changed outside an approved update. Check the source before continuing.':
    'This version needs approval before it can open or use its saved data.'));
  findings(row,g);
  const parts=[guardIntro(),row,guardNote()];
  if(!trusted){
   const approve=action('Trust this version',async()=>{
    if(!ack.checked)return;
    await change(c=>{
     const v=a.id==='perch'?c.perch:c.custom.find(v=>v.id===a.id);
     if(v?.file!==a.file||v.version!==a.version)throw Error('App changed. Review it again.');
     v.hash=hash;v.guard=guard.stamp(hash);
    });
    close();notify('Approved. Tap the icon to open it.');
   },'strong');
   const ack=consent(row,a.name,()=>approve.disabled=!ack.checked);
   approve.disabled=true;parts.push(approve);
  }
  parts.push(action(trusted?'Done':'Cancel',back));
  show(trusted?'Installed code':'Review before opening',back,...parts);
 }catch(e){if(modal.open&&panel.contains(marker))show('Review stopped',back,help(e.message),action('Go back',back))}
}
function previousCode(a){
 return {file:a.file,hash:a.hash,version:a.version,...(a.guard?{guard:a.guard}:{})};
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
   const raw=(guard?guard.label(row.name||fileTitle(row.filename)):(row.name||fileTitle(row.filename))).replace(/\s+/g,' ').trim().slice(0,38)||'My tool';
   let name=raw;
   const current=config.custom.find(a=>a.kind===kind&&a.name.toLowerCase()===raw.toLowerCase());
   if(target&&target.kind!==kind){entries.push({label:raw,error:'Choose the same file type for this update.'});continue}
   if(kind==='html' && /<title[^>]*>\s*Perch Studio/i.test(row.html) && row.html.includes('PerchPortable')){
     entries.push({label:raw,error:'Tap Perch Studio on your dock to install or update its local copy.'});continue
   }
   const duplicate=hash&&hashes.has(hash);
   const match=target||current;
   let review;
   if(kind==='html'){
    try{review=await checkCode({html:row.html,hash},row.guardPack,match)}
    catch(e){entries.push({label:raw,error:'Import stopped. '+e.message});continue}
   }
   if(duplicate){
    entries.push({label:raw,filename:row.filename,review,error:'Identical code already included. Duplicate skipped.'});continue
   }
   if(hash)hashes.add(hash);
   let suffix=2;while(labels.has(name.toLowerCase()))name=raw.slice(0,31)+' ('+(suffix++)+')';
   labels.add(name.toLowerCase());
   let hint=row.warning||'';
   if(!target&&/message[- _]desk[- _]pilot/i.test(row.filename||''))hint=[hint,'The updated desk is already on your dock. Add this only if you also want the original pilot.'].filter(Boolean).join(' ');
   const fresh={kind,name,html:row.html,hash,id:uid(),version:1,icon:kind==='html'?(/music|loop|audio|sound|voice|radio/i.test(name)?'music':'code'):'page',tint:(config.custom.length+entries.length+5)%7};
   entries.push({label:raw,filename:row.filename,fresh,match,hint,review});
  }
  if(serial!==batchSerial||!modal.open||!panel.contains(marker))return;
  present(entries,back,target)
 }catch(e){if(modal.open&&panel.contains(marker))show('Could not import',back,help(e.message||'The folder or ZIP could not be opened.'),action('Choose other files',back))}
}
function present(rows,back,target){
 const list=$el('div','listing'),ready=rows.filter(v=>v.fresh&&!v.error);
 const guarded=rows.some(r=>r.review),single=ready.length===1&&rows.length===1;
 const apply=action('',commit,'strong');
 const choice=r=>r.select?r.select.value:r.mode;
 const chosen=()=>ready.filter(r=>['new','update'].includes(choice(r)));
 const allowed=selected=>selected.length>0&&(!target||selected.length===1)&&
  selected.every(r=>(!r.ack||r.ack.checked)&&(!executable(r.fresh)||r.review?.hash===r.fresh.hash)&&
    (choice(r)!=='update'||r.match)&&(!target||choice(r)==='update'));
 function sync(){
  const selected=chosen(),hasApp=selected.some(r=>r.review);
  apply.disabled=!allowed(selected);
  const updating=selected.some(r=>choice(r)==='update');
  const label=single?(updating?'update':'add to dock'):'apply ('+selected.length+')';
  apply.textContent=!selected.length?'Choose an action':hasApp?'Trust & '+label:updating?'Install update':'Add to dock';
 }
 for(const r of rows){
  const row=$el('div','importRow'+(r.review?' guarded':''));
  row.append($el('b','guardName',guard?guard.label(r.label):r.label));
  if(r.fresh){
   const filename=r.filename||r.fresh.kind.toUpperCase();
   row.append($el('small','guardFile',(guard?guard.label(filename):filename)+(r.review?'  ·  '+sizeText(r.review.size):'')));
  }
  if(r.error)row.append(help(r.error));
  if(r.review)findings(row,r.hint&&r.review.level===0?{...r.review,level:2}:r.review);
  if(r.hint)row.append($el('p','guardHint',r.hint));
  if(!r.error){
   r.ack=null;r.select=null;r.mode=null;
   // No batch or name match silently selects an app or grants access to existing saves.
   if(single&&(target||!r.match)){
    r.mode=target?'update':'new';
   }else{
    const s=$el('select');s.setAttribute('aria-label','Action for '+r.label);r.select=s;
    s.add(new Option('Skip','skip'));
    if(!target)s.add(new Option('Add '+r.fresh.name,'new'));
    if(r.match)s.add(new Option('Update '+r.match.name+' · Keep data','update'));
    s.value='skip';s.onchange=()=>{if(r.ack)r.ack.checked=false;sync()};
    row.append(s);
   }
   if(r.review&&(r.review.level>0||r.hint))r.ack=consent(row,r.label,sync);
  }
  list.append(row);
 }
 async function commit(){
  const selected=chosen();
  if(!allowed(selected))return;
  const plans=selected.map(r=>({r,mode:choice(r)}));
  const changed=plans.filter(p=>p.mode==='update').map(p=>p.r);
  if(new Set(changed.map(v=>v.match.id)).size!==changed.length)throw Error('Choose one update per app.');
  async function write(){
   if(!allowed(selected))return;
   await change(c=>{
    for(const {r,mode} of plans){
     const fresh={...r.fresh};
     if(executable(fresh))fresh.guard=guard.stamp(fresh.hash);
     if(mode==='new'){
      if(r.perch){
       if(c.perch)throw Error('Review the installed Perch copy again.');
       c.perch=fresh;
      }else c.custom.push(fresh);
     }else{
      const a=r.perch?c.perch:c.custom.find(v=>v.id===r.match.id);
      if(!a||a.version!==r.match.version||a.file!==r.match.file)throw Error('Reopen the picker to update this app.');
      const version=vNext(a);
      a.previous=previousCode(a);delete a.file;
      a.html=fresh.html;a.hash=fresh.hash;a.version=version;
      if(fresh.guard)a.guard=fresh.guard;
     }
    }
   });
   close();$('dock').scrollTop=$('dock').scrollHeight;
   notify(changed.length?(active?'Updated. Return Home and reopen the app. Your data is kept.':'Updated. Existing app data kept.'):'Added to this device.')
  }
  if(changed.length)ask('Install updates?','New files can read the existing saves for '+changed.map(v=>v.match.name).join(', ')+'. The previous code stays available. Back up first if the data format changed.','Install updates',write,()=>present(rows,back,target));
  else await write()
 }
 sync();
 const parts=[];
 if(guarded)parts.push(guardIntro());
 else parts.push(help(ready.length?'Documents are saved as local copies.':'No new app found. Check the files below.'));
 if(!single&&ready.length)parts.push(help(target?'Choose one matching entry.':'Choose an action for each file you want to keep.'));
 parts.push(list);
 if(guarded)parts.push(guardNote());
 if(ready.length)parts.push(apply);
 parts.push(action(ready.length?'Cancel':'Choose again',back));
 show(target?'Review update':guarded?'Review import':'Review files',back,...parts);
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
 if(document.querySelector('.jis[open]'))return;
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
 const covered=artwork(a.id)?.current;
 if(covered)fields.push(help('This is the symbol underneath your artwork. Use Juice Swapper to show it again.'));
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
 show(idx>=0?'Edit app':'New app',back,preview,...fields,heading(covered?'Default colour and symbol':'Colour and icon'),choices,icons,action(idx>=0?'Save changes':'Add to dock',async()=>{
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
const localDate=()=>new Date().toISOString().slice(0,10);
function validState(s){
 if(!s||typeof s!=='object'||Array.isArray(s))return false;
 let bytes=0;for(const [k,v] of Object.entries(s)){if(typeof v!=='string')return false;bytes+=k.length+v.length}
 return bytes<=1048576
}
function validateCopy(obj){
 const bad=()=>{throw Error('Invalid JUICE OS backup. Current data kept.')};
 const c=obj?.config,id=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
 if(obj?.type!=='juice-os-v1'||c?.v!==1||!Array.isArray(c.custom)||!Array.isArray(c.photos)||c.photos.length>20||typeof c.clock24!=='boolean'||!['speed','mono','grotesk'].includes(c.style))bad();
 const ids=new Set(built.map(a=>a.id));
 const targets=new Set();
 for(const a of c.custom){
 if(!a||!id(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.length>38||!symbols.includes(a.icon)||!Number.isInteger(a.tint)||a.tint<0||a.tint>6)bad();
 ids.add(a.id);
 if(a.kind==='link')a.url=webURL(a.url);
 else if(a.kind==='shortcut')pins.validate(a,targets);
 else if(['html','pdf','text','zip'].includes(a.kind)){
 for(const entry of a.previous?[a,a.previous]:[a]){
  if(typeof entry.html!=='string'||entry.html.length>(['pdf','zip'].includes(a.kind)?cap*4/3:cap)||!Number.isSafeInteger(entry.version)||entry.version<1)bad();
  if(a.kind==='pdf'&&!/^JVBERi0[A-Za-z0-9+/]+=*$/.test(entry.html))bad();
  if(a.kind==='zip'&&!/^UEs[A-Za-z0-9+/]+=*$/.test(entry.html))bad();
  delete entry.file;delete entry.guard;
 }
 }else bad()
 }
 for(const keys of [c.order,c.hidden])if(!Array.isArray(keys)||keys.some(k=>!ids.has(k))||keys.length!==new Set(keys).size)bad();
 if(c.photos.some(p=>!p||!id(p.id)||typeof p.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.data)))bad();
 if(!['pulse','solar','black',...c.photos.map(p=>p.id)].includes(c.paper))bad();
 if(c.perch!==undefined){
  if(c.perch?.kind!=='local')bad();
  const portableCopy=p=>{
   if(typeof p?.html!=='string'||p.html.length>cap||!Number.isSafeInteger(p.version)||p.version<1)bad();
   const html=perchSource(p.html);
   if(!html)bad();
   return {html,version:p.version,hash:typeof p.hash==='string'?p.hash:''}
  };
  const local={kind:'local',...portableCopy(c.perch)};
  if(c.perch.previous!==undefined)local.previous=portableCopy(c.perch.previous);
  c.perch=local;
 }
 window.JuiceIconStore.validate(c.iconArt,ids);
 if(!Array.isArray(obj.states)||obj.states.some(([key,s])=>!ids.has(key)||!validState(s)))bad();
 if(obj.desk!==null)obj.desk=window.checkDeskBackup(obj.desk);
 return obj
}
async function exportAll(){
 const states=[];
 for(const a of all()){
 if(['desk','link','shortcut','suite','swapper'].includes(a.kind))continue;
 const r=await read(stateKey(a.id));if(r)states.push([a.id,r.value])
 }
 const desk=JSON.parse(localStorage.getItem('juice.os.github.desk.v2')||localStorage.getItem('juice.os.github.desk.sample.v1')||'null');
 const catalog=structuredClone(config);
 for(const entry of filesIn(catalog))entry.html=await read(entry.file);
 const json=JSON.stringify(validateCopy({type:'juice-os-v1',config:catalog,states,desk}));
 if(new Blob([json]).size>500e6)throw Error('Export is over 500 MB. Save individual apps to Files first.');
 download(json,'JUICE-OS-'+localDate()+'.json');notify('Check Files for the private backup.');
}
async function restoreAll(f){
 if(f.size>500e6)throw Error('This backup exceeds 500 MB.');
 let o;try{o=validateCopy(JSON.parse(await f.text()));await window.JuiceIconStore.verify(o.config.iconArt)}catch{throw Error('Invalid JUICE OS backup. No changes made.')}
 // Rebuild hashes locally. Receipts and hashes in backup JSON are not proof of review.
 for(const entry of filesIn(o.config)){
  delete entry.guard;
  entry.hash=await fingerprint(entry.html);
 }
 ask('Restore this backup?',o.config.custom.length+' added apps, '+o.config.photos.length+' wallpapers and '+(o.config.iconArt?.length||0)+' icon records. Replaces local apps, saves, artwork, undo history and Message Desk. Restored imports need a fresh GUARD review. Built-in apps keep their own data. Use your own trusted backup.','Replace local copy',async()=>{
 const key='juice.os.github.desk.v2',old=localStorage.getItem(key);
 const swap=v=>v===null?localStorage.removeItem(key):localStorage.setItem(key,v);
 swap(o.desk?JSON.stringify(o.desk):null);
 try{
 const c=o.config;c.rev=config.rev+1;
 await tx(true,(s,t)=>{verify(s,t);s.clear();writeCatalog(s,c,true);for(const [id,value] of o.states)s.put({rev:Date.now(),value},stateKey(id))});
 config=c
 }catch(e){swap(old);throw e}
 render();close();notify('Restored on this device.')
 },settings,'danger')
}
function settings(){
 show('Settings',null,action('My apps',library,'','grid'),action('Juice Swapper',()=>openStudio(),'','studio'),action('Wallpaper & type',personalise,'','photo'),
 action('Health & updates',install,'','update'),heading('Private backup'),
 help('Includes Message Desk, local imports and their saves, wallpapers, pins and icon history. Use Care Desk’s encrypted backup for your log. Other built-in apps and websites keep their own data. Backups are unencrypted. Keep them in a private folder. Other web apps on the same domain can access browser storage. For sensitive data use the private edition or Folio.'),
 group(action('Back up to Files',exportAll,'strong','download'),action('Restore',()=>pick('.json,application/json',restoreAll))),
 help('The Home Screen app and Safari can have separate data. Use the same icon each time. Removing the app or clearing website data can erase local saves.'),
 heading('JUICE OS 1.4 · '+(window.JUICE_REV||'Local').slice(0,8)));
}
// Read-only. The checker never runs a private app or reads its saved state.
window.checkJuiceImports=async()=>{
 await ready;
 const stored=await read('cfg')||defaults();
 const imports=stored.custom.concat(stored.perch?[stored.perch]:[]).filter(a=>a.kind!=='link'&&a.kind!=='shortcut');
 const result={total:imports.length,issues:[],verified:0};
 for(const app of imports){
  const body=app.file?await read(app.file):null;
  const hash=typeof body==='string'?await fingerprint(body):'';
  const why=typeof body!=='string'?'Missing file':!hash||!app.hash?'No fingerprint':
   hash!==app.hash?'File changed':executable(app)&&!guard.approved(app,hash)?'Review required':'';
  if(why)result.issues.push({name:app.name,why});
  else result.verified++;
 }
 // Do not report a clean scan if another tab changed the catalogue mid-check.
 if(((await read('cfg'))?.rev||0)!==stored.rev)throw Error('Catalogue changed');
 return result;
};
// A private import has no inherent Git identity. Only check a public source
// selected for this tile. The app sandbox itself still has no network access.
function githubUpdate(app){
 const key='juice.os.public-source.'+app.id;
 const input=$el('input');
 input.type='url';input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;
 input.placeholder='GitHub link to the HTML or ZIP';
 input.setAttribute('aria-label','Public GitHub file');
 try{input.value=localStorage.getItem(key)||''}catch{}
 const info=help('Use a public HTML or ZIP on the main branch of jujubeans85. Review changes before installing. The file link stays on this device.');
 info.setAttribute('role','status');
 const forget=action('Forget link',()=>{
  input.value='';
  try{localStorage.removeItem(key)}catch{}
  forget.hidden=true;
 });
 forget.hidden=!input.value;
 const check=action('Check GitHub file',async()=>{
  const target=input.value.trim();
  if(navigator.onLine===false){info.textContent='Offline. Reconnect to check GitHub. Your app is unchanged.';return}
  const match=/^https:\/\/(?:github\.com\/jujubeans85\/([\w.-]+)\/blob\/main|raw\.githubusercontent\.com\/jujubeans85\/([\w.-]+)\/(?:refs\/heads\/)?main)\/(.{1,1024}\.(?:html?|zip))$/i.exec(target);
  const invalid='Use a public jujubeans85 link to an HTML or ZIP file on main. Leave out credentials, queries and fragments.';
  if(!match){info.textContent=invalid;return}
  let parts;
  try{parts=[match[1]||match[2],...match[3].split('/').map(decodeURIComponent)]}catch{info.textContent=invalid;return}
  if(parts.some(v=>!v || /^\.+$/.test(v) || !/^[\p{L}\p{N}_. +()–—-]+$/u.test(v))){info.textContent=invalid;return}
  const filename=parts.at(-1);
  const raw='https://raw.githubusercontent.com/jujubeans85/'+parts[0]+'/main/'+parts.slice(1).map(encodeURIComponent).join('/');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  check.disabled=input.disabled=forget.disabled=true;
  info.textContent='Checking '+filename+' on GitHub…';
  try{
   const res=await fetch(raw,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
   if(!res.ok||!res.body)throw Error('Could not read that public file. Check its branch and path.');
   const limit=/\.zip$/i.test(filename)?32*1024*1024:cap;
   const reader=res.body.getReader(),chunks=[];
   let total=0;
   for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    if(active!==app || !modal.open || !panel.contains(input)){await reader.cancel();return}
    if((total+=value.byteLength)>limit){await reader.cancel();throw Error('File too large for this app.')}
    chunks.push(value);
   }
   if(!total)throw Error('The GitHub file is empty.');
   if(active!==app || !modal.open || !panel.contains(input))return;
   const file=new File(chunks,filename);
   if(/\.zip$/i.test(filename)){
    if((await file.slice(0,2).text())!=='PK')throw Error('Expected a ZIP file.');
   }else if(!/<(?:!doctype\s+html|html|head|title|body|main|script|div|section)\b/i.test(await file.text())){
    throw Error('Expected an HTML app.');
   }
   if(active!==app || !modal.open || !panel.contains(input))return;
   try{localStorage.setItem(key,target)}catch{}
   // Reuse the same non-executing inspection, review, version guard and
   // rollback as an update selected through Files. No installation on fetch.
   if(app.kind==='local')await loadPerch(file);
   else await stage([file],app);
  }catch(error){
   info.textContent=(error.name==='AbortError'?'GitHub timed out.':error.message||'GitHub unavailable.')+' Your app is unchanged.';
  }finally{
   clearTimeout(timer);check.disabled=input.disabled=forget.disabled=false;
  }
 });
 return [heading('Update from GitHub'),info,input,group(check,forget)];
}
function install(){
 return window.openJuiceHealth({$el,show,group,action,help,heading,library,notify,built,app:active,close,githubUpdate,
  cans:()=>launchApp(built.find(a=>a.id==='cans'),{health:true})});
}
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=glyph(n.dataset.icon));
$('iconStudio').onclick=protect(()=>openStudio());
$('library').onclick=library;$('wall').onclick=personalise;$('settings').onclick=settings;$('offline').onclick=install;
$('appUpdate').onclick=protect(install);
$('dismiss').onclick=close;$('closeApp').onclick=protect(home);$('more').onclick=()=>details(active);
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&!document.querySelector('dialog[open]'))home()});
if(window.JUICE_TRIAL){
 $('top').querySelector('h1').append($el('small','guardTrial','GUARD'));
}
render();setInterval(tick,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
const ready=(async()=>{
 try{await openDB();const saved=await read('cfg');if(saved){config=saved;render()}}
 catch{db?.close();db=null;notify('App storage unavailable. Use Safari or Folio.')}
})();
if(!portable && window.location?.search){
 const requested=new URLSearchParams(window.location.search).get('app');
 const target=built.find(app=>app.kind==='suite'&&app.id===requested);
 if(target)ready.then(protect(()=>{if(!active&&!modal.open)return launchApp(target,target.id==='cans'&&location.hash==='#health'?{health:true}:undefined)}));
 else if(new URLSearchParams(window.location.search).has('health'))ready.then(protect(()=>{if(!active&&!modal.open)install()}));
}
})();
