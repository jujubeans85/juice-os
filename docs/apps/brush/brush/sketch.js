// A glyph is a snapshot of a crop. Original blobs are stored separately and never edited.
const Sketch=(()=>{
 'use strict';
 const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
 const modes=['dark','light','paper','night','raw'];
 const $=k=>document.getElementById('sk-'+k);
 const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const full=()=>({x:0,y:0,w:1,h:1});
 const mb=1024*1024;
 let api,db=null,persistent=false,ready=false,busy=false;
 let sheets=[],glyphs=[],picks={},sheet=null,source=null,rotation=0,box=full(),drag=null;
 let target='A',draft=null,turn=0,raf=0,grid=false,cell=0,failure=false;
 const keys=()=>new Set(glyphs.map(g=>g.letter));
 const validTarget=()=>($('joined').checked?/^[A-Z0-9]{2,12}$/:/^[A-Z0-9]$/).test(target);
 const chosen=letter=>glyphs.find(g=>g.letter===letter&&g.id===picks[letter])||glyphs.find(g=>g.letter===letter);
 function entries(){
  const out={};
  for(const letter of keys()){
   const g=chosen(letter);
   if(g)out[letter]={src:g.src,w:g.w,h:g.h,id:g.id,mode:g.mode};
  }
  return out;
 }
 function used(){return keys().size}
 function note(text,error=false){
  $('state').dataset.error=String(error);
  $('state').textContent=text;
 }
 function warn(text){note(text,true);api.notify(text)}
 function storage(){
  const count=sheets.length;
  const total=sheets.reduce((n,s)=>n+s.file.size,0);
  const stats=count+' original'+(count===1?'':'s')+' · '+(total/mb).toFixed(1)+' MB · '+glyphs.length+' crops. ';
  $('storage').dataset.error=String(!persistent);
  $('storage').textContent=stats+(persistent?'Stored in this browser. Back up before clearing website data, changing devices or updating a local file.':'Session only. Back up before closing this page.');
  $('backup').disabled=!count||busy;
  $('single').disabled=!sheet||busy;
  $('load').disabled=!ready||busy;
  $('add').disabled=$('empty').disabled=!ready||busy;
  $('assign').disabled=!draft||busy||!validTarget();
 }
 function noStore(){
  if(failure)return;
  failure=true;persistent=false;
  warn('Local storage unavailable. Back up your sketches before closing.');
  storage();
 }
 async function openStore(){
  try{
   const opened=new Promise((ok,fail)=>{
    const request=indexedDB.open('juice-ink-v1',1);
    request.onupgradeneeded=()=>{
     for(const name of ['sheets','glyphs','choices'])request.result.createObjectStore(name,{keyPath:'id'});
    };
    request.onsuccess=()=>ok(request.result);
    request.onerror=request.onblocked=()=>fail(Error());
   });
   const watchdog=new Promise((_,fail)=>setTimeout(()=>fail(Error()),6000));
   db=await Promise.race([opened,watchdog]);
   db.onversionchange=()=>{db.close();noStore()};
   const transaction=db.transaction(['sheets','glyphs','choices']);
   const all=await Promise.all(['sheets','glyphs','choices'].map(name=>new Promise((ok,fail)=>{
    const req=transaction.objectStore(name).getAll();
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
   })));
   [sheets,glyphs]=all;
   for(const x of all[2])picks[x.id]=x.pick;
   sheets.sort((a,b)=>a.stamp-b.stamp);glyphs.sort((a,b)=>a.stamp-b.stamp);
   persistent=true;
  }catch{noStore()}
 }
 function persist(add=[],remove=[]){
  if(!persistent)return;
  try{
   const tx=db.transaction(['sheets','glyphs','choices'],'readwrite');
   tx.onabort=tx.onerror=noStore;
   for(const item of remove)tx.objectStore(item.file?'sheets':'glyphs').delete(item.id);
   for(const item of add)tx.objectStore(item.file?'sheets':'glyphs').put(item);
   const table=tx.objectStore('choices');
   for(const id of new Set([...keys(),...remove.map(g=>g.letter).filter(Boolean)])){
    if(picks[id])table.put({id,pick:picks[id]});
    else table.delete(id);
   }
  }catch{noStore()}
 }
 function changed(){refresh();storage();api.changed()}
 function option(nodeStr,value){
  const o=document.createElement('option');o.value=o.textContent=value;$(nodeStr).append(o);
 }
 function chip(title,src,text,active,fn){
  const btn=document.createElement('button');btn.type='button';
  btn.title=title;btn.setAttribute('aria-label',title);btn.setAttribute('aria-pressed',String(active));
  if(src){const img=document.createElement('img');img.src=src;img.alt='';btn.append(img)}
  if(text){const tag=document.createElement('span');tag.textContent=text;btn.append(tag)}
  btn.onclick=fn;
  return btn;
 }
 function refresh(){
  const want=[...new Set((api.text()||'').toUpperCase().replace(/[^A-Z0-9]/g,''))];
  const absent=typeof Hand!=='undefined'&&typeof Hand.missing==='function'
    ?Hand.missing(api.text()||'',entries()).filter(c=>letters.includes(c)):want.filter(ch=>!chosen(ch));
  const count=used(),joined=[...keys()].filter(c=>c.length>1);
  $('count').textContent=(count-joined.length)+' / '+letters.length+(joined.length?' · '+joined.length+' joined':'');
  $('needed').textContent=absent.length?'Needed for your words · '+absent.join('  '):want.length?'All the letters in your words are here.':'Pick a letter to assign a crop or view its versions.';
  $('use').disabled=count===0;
  $('bank').replaceChildren();
  for(const c of letters){
   const g=chosen(c);
   const b=chip(c+(g?', saved':', empty'),g?.src,g?c:null,c===target,()=>selectLetter(c,true));
   if(!g)b.textContent=c;
   if(g)b.className='sk-have';
   else if(absent.includes(c))b.className='sk-missing';
   $('bank').append(b);
  }
  $('connected').hidden=!joined.length;
  $('joins').replaceChildren();
  for(const key of joined){
   const g=chosen(key);
   $('joins').append(chip(key+', joined',g.src,key,key===target,()=>selectLetter(key,true)));
  }
  const group=glyphs.filter(g=>g.letter===target),pick=chosen(target);
  $('saved').hidden=!group.length;
  $('choice').textContent=target+' · '+group.length+' version'+(group.length===1?'':'s');
  $('versions').replaceChildren();
  group.forEach((g,i)=>{
   const b=chip(target+', version '+(i+1),g.src,'Take '+(i+1),pick===g,()=>{
    picks[target]=g.id;persist();changed();api.notify('Using '+target+' · Take '+(i+1));
   });
   $('versions').append(b);
  });
  const joinedMode=$('joined').checked;
  $('single-label').hidden=joinedMode;
  $('word-label').hidden=!joinedMode;
  if(!joinedMode)$('target').value=target;
  $('assign').disabled=!draft||busy||!validTarget();
  $('assign').textContent=joinedMode?(pick?'Add variant':'Save join'):(pick?'Add '+target+' variant':'Save '+target);
  $('guide').textContent=joinedMode?'Crop the whole join as one mark. Enter 2–12 letters or numbers without spaces.':pick?'A new crop becomes active. You can switch back in My letters.':'Save keeps this crop and the untouched source.';
 }
 function selectLetter(c,fromBank=false){
  target=c;$('joined').checked=c.length>1;
  if(c.length>1)$('word').value=c;
  refresh();
  if(fromBank){
   const to=chosen(c)?$('saved'):sheet?$('viewport'):$('empty');
   to.scrollIntoView({block:'nearest'});
  }
 }
 function listSheets(){
  $('empty').hidden=!!sheets.length;
  $('work').hidden=!sheets.length;
  $('sources').replaceChildren();
  for(const s of sheets){
   $('sources').append(chip(s.name,s.thumb,s.name,s===sheet,()=>chooseSheet(s)));
  }
  const selected=$('sources').querySelector('[aria-pressed=true]');
  if(selected)$('sources').scrollLeft=Math.max(0,selected.offsetLeft-$('sources').offsetLeft-35);
  storage();
 }
 function decode(blob){
  return new Promise((ok,fail)=>{
   const url=URL.createObjectURL(blob),img=new Image();
   img.onload=()=>{URL.revokeObjectURL(url);ok(img)};
   img.onerror=()=>{URL.revokeObjectURL(url);fail(Error('This format cannot open here. Try PNG or JPEG.'))};
   img.src=url;
  });
 }
 const canvas=(w,h)=>{
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;
 };
 const free=c=>{c.width=c.height=1};
 function rawSize(){
  return rotation%2?[source.naturalHeight,source.naturalWidth]:[source.naturalWidth,source.naturalHeight];
 }
 function paint(c,rect){
  const ctx=c.getContext('2d'),[w,h]=rawSize();
  ctx.save();ctx.clearRect(0,0,c.width,c.height);
  ctx.scale(c.width/(rect.w*w),c.height/(rect.h*h));
  ctx.translate((.5-rect.x)*w,(.5-rect.y)*h);
  ctx.rotate(rotation*Math.PI/2);
  ctx.drawImage(source,-source.naturalWidth/2,-source.naturalHeight/2);
  ctx.restore();
 }
 function modeFor(c){
  const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let light=0,visible=0,transparent=0,coloured=0,total=0;
  for(let i=0;i<data.length;i+=4){
   total++;
   const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
   if(a<24){transparent++;continue}
   if(a<120)continue;
   visible++;if(.24*r+.68*g+.08*b>145)light++;
   if(Math.max(r,g,b)-Math.min(r,g,b)>43)coloured++;
  }
  if(transparent>total*.09)return light<visible*.15&&coloured<visible*.08?'dark':'raw';
  if(light>visible*.5)return coloured>visible*.12?'paper':'dark';
  return coloured>visible*.12?'night':'light';
 }
 function thumbFor(img){
  const ratio=Math.min(1,176/Math.max(img.naturalWidth,img.naturalHeight));
  const c=canvas(img.naturalWidth*ratio,img.naturalHeight*ratio);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const thumb=c.toDataURL(),mode=modeFor(c);free(c);
  return {thumb,mode};
 }
 function fit(){
  if(!source)return;
  const [w,h]=rawSize(),view=$('viewport');
  const ratio=Math.min((view.clientWidth-30)/w,(view.clientHeight-30)/h);
  if(ratio<=0)return;
  $('surface').style.width=Math.max(1,Math.round(w*ratio))+'px';
  $('surface').style.height=Math.max(1,Math.round(h*ratio))+'px';
 }
 function showSheet(){
  if(!source)return;
  const [w,h]=rawSize(),c=$('sheet'),ratio=Math.min(1,1800/Math.max(w,h));
  c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));
  paint(c,full());fit();showBox();
 }
 async function chooseSheet(s,version=null){
  const request=++turn;
  source=null;draft=null;sheet=s;drag=null;rotation=0;
  free($('sheet'));$('ink').hidden=true;$('blank').hidden=false;$('blank').textContent='Loading…';
  setGrid(false);listSheets();
  if(!sheet)return;
  $('name').textContent=sheet.name;
  try{
   const loaded=await decode(s.file);
   if(request!==turn)return;
   source=loaded;rotation=version?.rotation||0;box=version?.crop?{...version.crop}:full();
   $('mode').value=version?.mode||s.mode;$('clean').value=version?.clean??13;
   showSheet();
  }catch(err){if(request===turn)warn(err.message)}
 }
 function showBox(quick=false){
  const b=$('box');
  Object.assign(b.style,{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'});
  draft=null;$('assign').disabled=true;
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(()=>extract(quick));
 }
 function extract(quick=false){
  draft=null;$('assign').disabled=true;
  if(!source)return;
  let ink;
  $('clean-label').hidden=$('mode').value==='raw';$('pct').textContent=$('clean').value+'%';
  try{ink=makeCrop(box,quick?280:1024)}catch{
   $('ink').hidden=true;$('blank').hidden=false;$('blank').textContent='Preview unavailable. Try a smaller photo.';return;
  }
  $('ink').hidden=!ink;$('blank').hidden=!!ink;
  if(!ink){$('size').textContent='';$('blank').textContent='No visible ink. Lower Cleanup or change Extract.';return}
  $('ink').src=ink.src;$('size').textContent=quick?'':ink.w+' × '+ink.h+' px';
  if(!quick){draft=ink;$('assign').disabled=busy||!validTarget()}
 }
 function makeCrop(rect,maxSide=1024){
  const [sw,sh]=rawSize(),cw=rect.w*sw,ch=rect.h*sh;
  const ratio=Math.min(1,maxSide/Math.max(cw,ch));
  const c=canvas(cw*ratio,ch*ratio),w=c.width,h=c.height;
  const mode=$('mode').value,clean=+$('clean').value;
  paint(c,rect);
  const ctx=c.getContext('2d'),pixels=ctx.getImageData(0,0,w,h),p=pixels.data;
  let x0=w,y0=h,x1=-1,y1=-1;
  const cut=clean*2.55;
  for(let i=0,j=0;i<p.length;i+=4,j++){
   if(!p[i+3])continue;
   if(mode!=='raw'){
    const r=p[i],g=p[i+1],b=p[i+2],y=.24*r+.68*g+.08*b;
    const strength=mode==='dark'?255-y:mode==='light'?y:mode==='paper'?255-Math.min(r,g,b):Math.max(r,g,b);
    const alpha=limit((strength-cut)/(mode==='paper'||mode==='night'?Math.min(40,255-cut):255-cut),0,1);
    p[i+3]=Math.round(p[i+3]*alpha);
    if(mode==='dark'||mode==='light'){p[i]=242;p[i+1]=243;p[i+2]=252}
   }
   if(p[i+3]<9)continue;
   const x=j%w,y=Math.floor(j/w);
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
  }
  if(x1<x0||y1<y0){free(c);return null}
  if(mode==='raw'){x0=0;y0=0;x1=w-1;y1=h-1}
  const W=x1-x0+1,H=y1-y0+1;
  const cropped=canvas(W,H);
  cropped.getContext('2d').putImageData(pixels,-x0,-y0);
  const src=cropped.toDataURL('image/png');
  free(cropped);free(c);
  if(!src.startsWith('data:image/png;base64,'))throw Error('Not enough drawing memory.');
  return {src,w:W,h:H,mode,clean,crop:{...rect},rotation,sheet:sheet.id};
 }
 function reviewSheet(){
  if(!source||busy)return;
  const cols=+$('cols').value,rows=+$('rows').value,dialog=$('review');
  const bindings=[],order=$('order'),apply=$('apply');
  const count=cols*rows;
  order.maxLength=count;
  order.value=letters.slice(0,count);
  const refreshBatch=()=>{
   const value=order.value.toUpperCase().replace(/[^A-Z0-9-]/g,'-').slice(0,count);
   if(value!==order.value)order.value=value;
   let selected=0;
   bindings.forEach((binding,i)=>{
    const letter=value[i],{btn,ink,skip}=binding;
    binding.letter=letter;
    btn.disabled=!ink||!letter||letter==='-';
    binding.on=!btn.disabled&&!skip;
    if(binding.on)selected++;
    btn.setAttribute('aria-pressed',String(binding.on));
    btn.setAttribute('aria-label','Cell '+(i+1)+(letter?' · '+letter:''));
    btn.querySelector('span').textContent=ink?letter||'–':'Empty';
   });
   $('summary').textContent=selected+' selected · New versions become active. Older ones stay in My letters.';
   apply.disabled=selected===0;
  };
  $('contact').replaceChildren();
  try{
   for(let i=0;i<count;i++){
    const rect={x:i%cols/cols,y:Math.floor(i/cols)/rows,w:1/cols,h:1/rows};
    const ink=makeCrop(rect,123);
    const btn=chip('',ink?.src,'–',true,()=>{
     bindings[i].skip=!bindings[i].skip;refreshBatch();
    });
    bindings.push({btn,ink,rect,skip:false});$('contact').append(btn);
   }
  }catch{warn('Sheet preview unavailable. Try a smaller photo.');return}
  order.oninput=refreshBatch;refreshBatch();
  $('back').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(busy)e.preventDefault()};
  dialog.onclose=()=>{$('contact').replaceChildren();apply.onclick=order.oninput=null};
  apply.onclick=()=>lock(async()=>{
   const todo=bindings.filter(b=>b.on),added=[];
   apply.disabled=order.disabled=$('back').disabled=true;
   $('contact').inert=true;
   try{
    for(const [i,item] of todo.entries()){
     apply.textContent='Saving '+(i+1)+' / '+todo.length;
     if(!(i%3))await new Promise(ok=>setTimeout(ok,10));
     const d=makeCrop(item.rect);
     if(d)added.push({...d,id:uid(),letter:item.letter,stamp:Date.now()});
    }
    for(const g of added){glyphs.push(g);picks[g.letter]=g.id}
    persist(added);changed();dialog.close();
    const msg='Saved '+added.length+' crops. Choose a letter below to change versions.';
    note(msg);api.notify(msg);
   }finally{
    apply.disabled=order.disabled=$('back').disabled=false;$('contact').inert=false;
    apply.textContent='Use selected letters';
   }
  });
  dialog.showModal();
 }
 function setGrid(value){
  grid=value;cell=0;
  $('cell').hidden=!grid;$('grid').setAttribute('aria-pressed',String(grid));
  if(value)moveGrid(0);
 }
 function moveGrid(n){
  const cols=+$('cols').value,rows=+$('rows').value;
  cell=limit(n,0,cols*rows-1);
  $('prev').disabled=cell===0;$('next').disabled=cell===cols*rows-1;
  $('index').textContent=(cell+1)+' / '+cols*rows;
  box={x:(cell%cols)/cols,y:Math.floor(cell/cols)/rows,w:1/cols,h:1/rows};
  showBox();
 }
 function bindCrop(){
  const s=$('surface');
  const point=e=>{
   const r=s.getBoundingClientRect();
   return [limit((e.clientX-r.left)/r.width,0,1),limit((e.clientY-r.top)/r.height,0,1)];
  };
  s.onpointerdown=e=>{
   if(!source||drag||e.button!==0)return;
   e.preventDefault();s.setPointerCapture(e.pointerId);
   const [x,y]=point(e),knob=e.target.dataset.knob;
   const inside=e.target===$('box')&&box.w+box.h<1.9999;
   drag={id:e.pointerId,x,y,box:{...box},inside,anchor:knob?[knob.endsWith('e')?box.x:box.x+box.w,knob[0]==='s'?box.y:box.y+box.h]:[x,y]};
  };
  s.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const [x,y]=point(e),[a,b]=drag.anchor,origin=drag.box;
   if(drag.inside){
    box={...origin,x:limit(origin.x+x-drag.x,0,1-origin.w),y:limit(origin.y+y-drag.y,0,1-origin.h)};
   }else{
    const w=Math.abs(x-a),h=Math.abs(y-b);
    if(w<.005||h<.005)return;
    box={x:Math.min(a,x),y:Math.min(b,y),w,h};
   }
   showBox(true);
  };
  s.onpointerup=s.onpointercancel=s.onlostpointercapture=e=>{
   if(drag?.id!==e.pointerId)return;
   if(e.type==='pointercancel')box=drag.box;
   drag=null;showBox();
  };
  s.onkeydown=e=>{
   if(!source||!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();
   const dx=e.key==='ArrowLeft'?-.01:e.key==='ArrowRight'?.01:0;
   const dy=e.key==='ArrowUp'?-.01:e.key==='ArrowDown'?.01:0;
   if(e.shiftKey){box.w=limit(box.w+dx,.005,1-box.x);box.h=limit(box.h+dy,.005,1-box.y)}
   else{box.x=limit(box.x+dx,0,1-box.w);box.y=limit(box.y+dy,0,1-box.h)}
   showBox();
  };
  if(window.ResizeObserver)new ResizeObserver(fit).observe($('viewport'));
  window.addEventListener('resize',fit);
 }
 function assign(){
  if(!draft||busy||!sheet||draft.sheet!==sheet.id||!validTarget())return;
  const g={...draft,id:uid(),letter:target,stamp:Date.now()};
  const char=target;
  glyphs.push(g);picks[char]=g.id;persist([g]);
  const last=grid&&$('next').disabled;
  if(grid&&!last)moveGrid(cell+1);
  const next=letters.indexOf(char)+1;
  if(!last&&char.length===1)target=grid?letters[next%letters.length]:[...letters.slice(next)+letters.slice(0,next)].find(c=>!chosen(c))||char;
  const msg=char+' saved'+(last?' · End of grid':target!==char?' · Next '+target:'');
  changed();note(msg);api.notify(msg);
 }
 function confirmDelete(title,detail,fn){
  const d=$('dialog');
  $('question').textContent=title;$('warning').textContent=detail;
  $('confirm').onclick=()=>{d.close();fn()};
  $('cancel').onclick=()=>d.close();d.showModal();
 }
 function discard(which){
  if(busy)return;
  const original=which==='sheet'?sheet:null,found=chosen(target);
  if(!original&&!found)return;
  const gone=original?glyphs.filter(g=>g.sheet===original.id):[found];
  const warning=original?'This also removes '+gone.length+' saved crops from this photo. Back up first if you want to use them again.':'The original sketch stays here. Another saved version becomes active if available.';
  confirmDelete(original?'Remove '+original.name+'?':'Delete this '+target+'?',warning,()=>{
   glyphs=glyphs.filter(g=>!gone.includes(g));
   for(const g of gone)if(g.id===picks[g.letter]){
    delete picks[g.letter];const other=chosen(g.letter);if(other)picks[g.letter]=other.id;
   }
   if(original){
    sheets=sheets.filter(s=>s!==original);
    chooseSheet(sheets[0]||null);
   }
   persist([],original?[original,...gone]:gone);
   changed();note(original?'Sketch removed.':'Version removed.');
  });
 }
 const types=['image/png','image/jpeg','image/webp','image/heic','image/heif','image/avif'];
 const mime=file=>types.includes(file.type)?file.type:({'jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','heic':'image/heic','heif':'image/heif','avif':'image/avif','png':'image/png'})[file.name.toLowerCase().split('.').pop()];
 const check=ok=>{if(!ok)throw Error('Invalid or unsupported sketch backup.')};
 const validID=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const dataURI=blob=>new Promise((ok,fail)=>{
  const read=new FileReader();read.onload=()=>ok(read.result);read.onerror=()=>fail(Error('Could not read this sketch.'));read.readAsDataURL(blob);
 });
 function restoreFile(text){
  check(typeof text==='string'&&text.length<34*mb);
  const header=text.slice(0,40).split(',')[0],type=header.slice(5,-7);
  check(types.includes(type)&&header==='data:'+type+';base64');
  return new Blob([Uint8Array.from(atob(text.slice(header.length+1)),x=>x.charCodeAt(0))],{type});
 }
 function validCrop(g){
  check(g&&validID(g.id)&&typeof g.letter==='string'&&/^[A-Z0-9]{1,12}$/.test(g.letter)&&validID(g.sheet)&&modes.includes(g.mode));
  check(Number.isInteger(g.clean)&&g.clean>=0&&g.clean<=95&&[0,1,2,3].includes(g.rotation));
  const {x,y,w,h}=g.crop;
  check([x,y,w,h].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=1.00001&&y+h<=1.00001);
  check(typeof g.src==='string'&&g.src.length<7*mb);
  check(g.src.startsWith('data:image/png;base64,iVBORw0KGgo')&&!/[^A-Za-z0-9+/=]/.test(g.src.slice(22)));
  const buf=Uint8Array.from(atob(g.src.slice(22,54)),x=>x.charCodeAt(0));
  const dv=new DataView(buf.buffer);
  check(dv.getUint32(16)===g.w&&dv.getUint32(20)===g.h&&g.w>0&&g.w<=1024&&g.h>0&&g.h<=1024);
  return {id:g.id,sheet:g.sheet,letter:g.letter,src:g.src,w:g.w,h:g.h,crop:{x,y,w,h},mode:g.mode,rotation:g.rotation,clean:g.clean,stamp:Date.now()};
 }
 async function lock(fn){
  if(!ready||busy)return;
  busy=true;storage();
  try{await fn()}catch(e){warn(e instanceof Error?e.message:'Unable to open this file.')}
  finally{busy=false;storage()}
 }
 async function addFiles(list){
  const files=Array.from(list);if(!files.length)return;
  await lock(async()=>{
   const good=[];let skipped=0;
   for(const [n,file] of files.entries()){
    note('Reading '+(n+1)+' / '+files.length);
    try{
     const type=mime(file);
     if(!type||!file.size||file.size>24*mb){skipped++;continue}
     const input=file.slice(0,file.size,type);
     const img=await decode(input);
     const s={id:uid(),file:input,name:file.name.slice(0,160),stamp:Date.now(),...thumbFor(img)};
     good.push(s);sheets.push(s);persist([s]);
    }catch{skipped++}
   }
   if(good.length)await chooseSheet(good[0]);
   if(skipped)warn(good.length+' added. '+skipped+' skipped. Try a PNG or JPEG up to 24 MB per file.');
   else note(good.length+' added. Choose a letter, then save its crop.');
  });
 }
 async function backup(one){
  await lock(async()=>{
   const chosenSheets=one?[sheet]:sheets.slice();
   const crops=glyphs.filter(g=>chosenSheets.some(s=>s.id===g.sheet));
   const bytes=chosenSheets.reduce((n,s)=>n+s.file.size*1.34,0)+crops.reduce((n,g)=>n+g.src.length,0);
   if(bytes>88*mb)throw Error('This collection is large. Back up individual sheets from the strip above.');
   note('Packing your private originals and crops…');
   const pack={format:'juice-sketchbook',version:1,sheets:[],glyphs:crops,picks:{...picks}};
   for(const {id,name,file,mode} of chosenSheets)pack.sheets.push({id,name,mode,file:await dataURI(file)});
   const file=new Blob([JSON.stringify(pack)],{type:'application/json'});
   const name='Juice-Ink-'+(one?chosenSheets[0].id.slice(0,8)+'-':'')+new Date().toISOString().slice(0,10)+'.json';
   api.download(file,name);note('Backup ready. Check that your JSON file is saved.');api.notify('Backup ready');
  });
 }
 async function restoreOne(file){
  check(file.size>0&&file.size<=96*mb);
  const json=JSON.parse(await file.text());
  check(json?.format==='juice-sketchbook'&&json.version===1&&Array.isArray(json.sheets)&&Array.isArray(json.glyphs)&&json.picks&&typeof json.picks==='object');
  const newSheets=[],newGlyphs=[];
  const seen=new Set();
  for(const s of json.sheets){
   check(s&&validID(s.id)&&!seen.has(s.id)&&typeof s.name==='string'&&modes.includes(s.mode));
   seen.add(s.id);
   if(sheets.some(t=>t.id===s.id))continue;
   const original=restoreFile(s.file),img=await decode(original);
   const {thumb}=thumbFor(img);
   newSheets.push({id:s.id,file:original,name:s.name.slice(0,160),stamp:Date.now(),mode:s.mode,thumb});
  }
  const existing=new Set(glyphs.map(g=>g.id));
  for(const g of json.glyphs){
   check(g&&seen.has(g.sheet));
   if(existing.has(g.id))continue;
   const item=validCrop(g);
   newGlyphs.push(item);existing.add(item.id);
  }
  const before=entries();
  for(const s of newSheets)sheets.push(s);
  for(const g of newGlyphs)glyphs.push(g);
  for(const letter of keys()){
   if(before[letter])continue;
   const pick=newGlyphs.find(g=>g.id===json.picks[letter]&&g.letter===letter)||chosen(letter);
   if(pick)picks[letter]=pick.id;
  }
  persist([...newSheets,...newGlyphs]);
  return {s:newSheets.length,g:newGlyphs.length};
 }
 async function restore(list){
  const files=Array.from(list);
  if(!files.length)return;
  await lock(async()=>{
   let count=0,items=0,skipped=0;
   for(const file of files){
    note('Checking backup…');
    try{const {s,g}=await restoreOne(file);count+=s;items+=g}catch{skipped++}
   }
   if(!sheet&&sheets.length)await chooseSheet(sheets[0]);else listSheets();
   changed();
   const msg='Restored '+count+' originals and '+items+' crops. Existing copies kept.';
   if(skipped)warn(msg+' '+skipped+' backups invalid or over 96 MB.');else{note(msg);api.notify(msg)}
  });
 }
 async function init(host){
  api=host;
  for(const ch of letters)option('target',ch);
  for(let j=1;j<=12;j++){option('cols',j);option('rows',j)}
  $('cols').value=6;$('rows').value=5;
  $('add').onclick=$('empty').onclick=()=>$('files').click();
  $('files').onchange=e=>{addFiles(e.target.files);e.target.value=''};
  $('load').onclick=()=>$('import').click();
  $('import').onchange=e=>{restore(e.target.files);e.target.value=''};
  $('lab').ondragover=e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()};
  $('lab').ondrop=e=>{if(e.dataTransfer?.files.length){e.preventDefault();addFiles(e.dataTransfer.files)}};
  $('assign').onclick=assign;
  $('turn').onclick=()=>{rotation=(rotation+1)%4;box=full();setGrid(false);showSheet()};
  $('reset').onclick=()=>{box=full();setGrid(false);showBox()};
  $('grid').onclick=()=>setGrid(!grid);
  $('batch').onclick=reviewSheet;
  $('cols').onchange=$('rows').onchange=()=>moveGrid(0);
  $('next').onclick=()=>moveGrid(cell+1);$('prev').onclick=()=>moveGrid(cell-1);
  $('mode').onchange=()=>showBox();
  $('clean').oninput=()=>showBox(true);
  $('clean').onchange=()=>showBox();
  $('target').onchange=e=>selectLetter(e.target.value);
  const joinKey=()=>{
   const raw=$('word').value.toUpperCase();
   const clean=raw.replace(/[^A-Z0-9]/g,'').slice(0,12);
   if($('word').value!==clean)$('word').value=clean;
   target=clean.length>=2?clean:'';
   refresh();
  };
  $('joined').onchange=e=>{
   if(e.target.checked){joinKey();$('word').focus()}
   else selectLetter($('target').value||'A');
  };
  $('word').oninput=joinKey;
  $('remove').onclick=()=>discard('sheet');$('delete').onclick=()=>discard('version');
  $('backup').onclick=()=>backup(false);$('single').onclick=()=>backup(true);
  $('edit').onclick=async()=>{
   const g=chosen(target),s=sheets.find(s=>s.id===g?.sheet);
   if(s&&g){await chooseSheet(s,g);$('viewport').scrollIntoView({block:'center'})}
  };
  $('use').onclick=()=>api.useFont();
  bindCrop();refresh();storage();
  await openStore();ready=true;
  if(sheets.length)await chooseSheet(sheets[0]);else listSheets();
  changed();
 }
 return {init,entries,used,refresh};
})();
