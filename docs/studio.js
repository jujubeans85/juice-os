// JUICE SWAPPER. Artwork is temporary until a host confirms a swap.
(() => {
 'use strict';
 const size=1024;
 const palette=['#b498ff','#ffc62f','#7cffee','#ff5c8c','#598aff','#fff6e4','#131122'];
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 function canvas(side){
  const c=document.createElement('canvas');
  c.width=c.height=side;
  return c;
 }
 function context(c){
  const g=c.getContext('2d');
  if(!g)throw Error('Could not allocate the canvas. Close other tabs and try again.');
  return g;
 }

 // One renderer for the workspace, the dock, confirmations and exported files.
 function compose(c,source,s){
  const g=context(c),inner=size-2*s.inset,turned=s.rotate%2;
  const w=turned?source.height:source.width,h=turned?source.width:source.height;
  const k=inner/(s.fit?Math.max(w,h):Math.min(w,h))*s.zoom;
  const extentX=(w*k+inner)/2-20,extentY=(h*k+inner)/2-20;
  s.x=clamp(s.x,-extentX,extentX);s.y=clamp(s.y,-extentY,extentY);
  g.save();
  g.scale(c.width/size,c.height/size);
  g.fillStyle=s.bg;g.fillRect(0,0,size,size);
  g.translate(512,512);
  g.beginPath();
  if(s.mask==='circle')g.arc(0,0,inner/2,0,Math.PI*2);
  else if(s.mask==='soft')g.roundRect(-inner/2,-inner/2,inner,inner,inner*.23);
  else g.rect(-inner/2,-inner/2,inner,inner);
  g.clip();
  g.translate(s.x,s.y);g.rotate(s.rotate*Math.PI/2);
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(source,-source.width*k/2,-source.height*k/2,source.width*k,source.height*k);
  g.restore();
 }
 async function readPhoto(file){
  if(!file?.size||file.size>35e6||!/^image\/(png|jpe?g|webp|hei[cf]|avif|gif|bmp|x-png|pjpeg)$/i.test(file.type))
   throw Error('Choose a raster photo or screenshot under 35 MB. Try PNG or JPEG.');
  const img=new Image(),url=URL.createObjectURL(file);
  try{
   img.src=url;await img.decode();
   const w=img.naturalWidth,h=img.naturalHeight;
   if(!w||!h||w*h>65000000)throw Error();
   const ratio=Math.min(1,4096/Math.max(w,h)),copy=canvas(1);
   copy.width=Math.max(1,Math.round(w*ratio));copy.height=Math.max(1,Math.round(h*ratio));
   context(copy).drawImage(img,0,0,copy.width,copy.height);
   return copy;
  }catch{throw Error('Cannot open that image here. Try a smaller JPEG or PNG.')}
  finally{URL.revokeObjectURL(url)}
 }
 function markup(){
  // The template contains no filenames, app names, image data or other user input.
  return `
  <header class="js-head">
   <div class="js-title"><span>${glyph('studio')}</span><h2 id="jis-title">JUICE <em>SWAPPER</em></h2></div>
   <button id="jis-jump">Use icon ↓</button>
   <button id="jis-close" aria-label="Close Juice Swapper">${glyph('close')}</button>
  </header>
  <div class="js-scroll">
   <div class="js-layout">
    <section class="js-left" aria-label="Icon canvas">
     <div class="js-source">
      <button id="jis-image">${glyph('photo')}<span>Photo / screenshot</span></button>
      <button id="jis-camera"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/></svg>Camera</button>
      <button id="jis-sketch">${glyph('studio')}Sketch</button>
      <input hidden id="jis-file" type="file" accept="image/*">
      <input hidden id="jis-capture" type="file" accept="image/*" capture="environment">
     </div>
     <div class="js-stage">
      <div class="js-tag"><span id="jis-source">DJ</span><span>1 × 1</span></div>
      <div class="js-bounds">
       <canvas id="jis-board" width="1024" height="1024" tabindex="0" aria-label="Icon crop. Drag to move, pinch to zoom or use arrow keys."></canvas>
      </div>
      <div class="js-hint" id="jis-hint">Drag to move · Pinch to zoom</div>
     </div>
     <div class="js-crew" id="jis-crew"><span>Penguins</span></div>
     <div id="jis-brush" hidden>
      <div class="js-brush-row"><label class="js-colour">Ink <input id="jis-ink" aria-label="Ink colour" type="color" value="#151322"></label>
       <button id="jis-erase">Eraser</button><button id="jis-backstroke">Undo line</button>
       <button id="jis-clean">Clear</button></div>
      <label class="js-range">Width <input type="range" min="3" max="135" value="32" id="jis-width"><output id="jis-pen">32</output></label>
     </div>
    </section>
    <section class="js-controls" aria-label="Edit and save">
     <div class="js-adjust">
      <div class="js-row"><h3>Framing</h3><button class="js-link" id="jis-reset">Reset</button></div>
      <div class="js-modes">
       <div class="js-seg"><button id="jis-fill">Fill</button><button id="jis-fit">Fit</button></div>
       <button id="jis-turn" aria-label="Rotate 90 degrees">${glyph('update')}Rotate</button>
       <button id="jis-centre" aria-label="Centre image">Centre</button>
      </div>
      <label class="js-range">Zoom <input type="range" min="-200" max="432" id="jis-zoom" value="0"><output id="jis-mag">100%</output></label>
      <label class="js-range">Inset <input type="range" min="0" max="34" value="0" id="jis-inset"><output id="jis-margin">0%</output></label>
      <div class="js-shapes" aria-label="Image frame">
       <button data-shape="square"><i></i>Square</button><button data-shape="soft"><i></i>Soft</button><button data-shape="circle"><i></i>Circle</button>
      </div>
     </div>
     <div class="js-bg">
      <div class="js-row"><h3>Background</h3><span class="js-code" id="jis-hex"></span></div>
      <p hidden id="jis-border">Increase Inset to show a border.</p>
      <div class="js-paints" id="jis-paints"><label title="Custom background"><input type="color" id="jis-bg" aria-label="Custom background"></label></div>
     </div>
     <div class="js-out">
      <div class="js-seg" id="jis-dest"><button id="jis-os">JUICE OS</button><button id="jis-shortcut">Shortcut</button><button id="jis-native">iOS Home</button></div>
      <div id="jis-pin" hidden>
       <label class="js-pick">Apple shortcut name or run link
        <input id="jis-target" placeholder="Exact name in Shortcuts" autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false">
       </label>
       <button id="jis-create" class="js-main">Create shortcut</button>
       <p id="jis-pin-note">Adds this icon to the JUICE OS dock.</p>
      </div>
      <div id="jis-local">
       <div class="js-compare"><div class="js-pair" id="jis-pair"></div>
        <label class="js-pick">Choose app<select id="jis-app" aria-label="Choose JUICE OS app"></select></label>
       </div>
       <button class="js-main" id="jis-review">Swap icon ${glyph('back')}</button>
       <div class="js-history" id="jis-history" hidden>
        <button id="jis-undo">Undo swap</button><button id="jis-default">Use default</button><button id="jis-forget">Clear history</button>
       </div>
       <p id="jis-foot">Changes only the icon in this copy of JUICE OS.</p>
      </div>
      <div id="jis-ios" hidden>
       <div class="js-export">
        <img id="jis-png" alt="Square PNG for Shortcuts">
        <button class="js-main" id="jis-save">${glyph('download')}Save PNG</button>
        <button id="jis-share" hidden>Share</button>
       </div>
       <label class="js-pick">Existing Apple shortcut
        <input id="jis-editor" placeholder="Exact name or run link" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">
       </label>
       <a id="jis-open">Open in Shortcuts ↗</a>
       <p>Save PNG → open your shortcut → Details → Add to Home Screen → icon → Choose File → Add.</p>
       <details><summary>Starting with an app?</summary><p><a href="shortcuts://create-shortcut">New shortcut ↗</a> → Open App → pick the app. Then follow the steps above. The original app icon stays.</p></details>
      </div>
     </div>
    </section>
   </div>
  </div>
  <div role="status" id="jis-note" hidden></div>
  <dialog id="jis-confirmation" aria-labelledby="jis-question">
   <h3 id="jis-question">Swap icon?</h3><div id="jis-proof"></div><p id="jis-explain"></p>
   <div class="js-confirm-row"><button id="jis-cancel">Cancel</button><button id="jis-confirm" class="js-main">Confirm swap</button></div>
  </dialog>`;
 }
 function open({apps=[],writable=false,selected,commit,onClose,resolvePin,pin,draft}={}){
  if(document.querySelector('dialog.jis'))return;
  const root=document.createElement('dialog');
  root.className='jis';root.setAttribute('aria-labelledby','jis-title');
  root.innerHTML=markup();
  document.body.append(root);
  const $=key=>root.querySelector('#jis-'+key);
  const button=(id,fn)=>$(id).onclick=fn;
  const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
  const board=$('board'),review=$('confirmation'),preview=canvas(256);
  const ink=canvas(size),strokes=[],contacts=new Map();
  let source=null,preset=-1,painting=false,erasing=false,letter=null,base=null;
  let pending=false,token=0,decoding=false,timer,sharedFile=null;
  const s={bg:palette[0]};
  const selectedApp=()=>apps.find(v=>v.id===$('app').value);
  function notice(text){
   const n=$('note');clearTimeout(timer);
   n.textContent=text;n.hidden=!text;
   if(text)timer=setTimeout(()=>n.hidden=true,5600);
  }
  function exit(saved=false){
   if(pending)return;
   ++token;clearTimeout(timer);clearTimeout(pngTimer);
   root.close();root.remove();
   for(const c of [board,preview,ink,source])if(c)c.width=0;
   if(!saved)onClose?.();
  }
  button('close',()=>exit());
  root.oncancel=e=>{e.preventDefault();exit()};
  review.oncancel=e=>{e.stopPropagation();e.preventDefault();if(!pending)review.close()};
  button('cancel',()=>{if(!pending)review.close()});
  const scroll=root.querySelector('.js-scroll');
  const atOutput=()=>scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<40;
  const updateJump=()=>$('jump').textContent=atOutput()?'Edit ↑':'Use icon ↓';
  button('jump',()=>{scroll.scrollTop=atOutput()?0:scroll.scrollHeight;updateJump()});
  scroll.onscroll=updateJump;
  function reset(){
   contacts.clear();base=letter=null;
   Object.assign(s,{zoom:1,inset:0,x:0,y:0,rotate:0,mask:'square',fit:false});
  }
  function refresh(){
   const show=source!==ink||!!strokes.length;
   $('create').disabled=$('review').disabled=!show||!writable||decoding;
   $('save').disabled=$('share').disabled=!show||decoding;
   $('backstroke').disabled=$('clean').disabled=!strokes.length;
   $('zoom').value=Math.round(Math.log2(s.zoom)*100);
   $('mag').textContent=Math.round(s.zoom*100)+'%';
   $('inset').value=Math.round(s.inset/10.24);
   $('margin').textContent=$('inset').value+'%';
   $('border').hidden=source===ink||preset>=0||s.inset!==0||s.fit||s.mask!=='square'||s.zoom<1;
   compose(board,source,s);
   context(preview).drawImage(board,0,0,256,256);
   if(!$('ios').hidden)queuePNG();
  }
  function draw(){
   $('crew').hidden=painting;$('brush').hidden=!painting;
   $('sketch').lastChild.textContent=painting?'Done':'Sketch';
   $('hint').textContent=painting?'Draw with a finger or Pencil':'Drag to move · Pinch to zoom';
   board.style.cursor=painting?'crosshair':'grab';
   board.setAttribute('aria-label',painting?'Sketch pad':'Crop image. Drag, pinch or use arrow keys.');
   root.classList.toggle('drawing',painting);
   $('source').textContent=source===ink?'Sketch':preset<0?'Photo':JuicePenguins[preset].name;
   $('hex').textContent=s.bg.toUpperCase();$('bg').value=s.bg;
   for(const b of $('paints').querySelectorAll('button'))pressed(b,b.dataset.bg===s.bg);
   for(const b of $('crew').querySelectorAll('button'))pressed(b,Number(b.dataset.idx)===preset);
   for(const b of root.querySelectorAll('[data-shape]'))pressed(b,b.dataset.shape===s.mask);
   pressed($('fit'),s.fit);pressed($('fill'),!s.fit);
   pressed($('sketch'),painting);pressed($('erase'),erasing);
   refresh();
  }
  function replace(next,index=-1){
   ++token;decoding=false;notice('');
   if(source&&source!==ink&&source!==next)source.width=0;
   source=next;preset=index;painting=next===ink;reset();
   if(index>=0)s.bg=palette[index];
   draw();
  }
  function starter(index){
   const next=canvas(size);
   JuicePenguins[index].paint(context(next));
   replace(next,index);
  }
  JuicePenguins.forEach(({name,paint},i)=>{
   const b=document.createElement('button'),c=canvas(144),g=context(c);
   b.title=name;b.setAttribute('aria-label',name+' penguin');b.dataset.idx=i;
   c.style.background=palette[i];g.scale(144/size,144/size);paint(g);
   b.append(c);b.onclick=()=>starter(i);$('crew').append(b);
  });
  const swatchNames=['Lilac','Gold','Mint','Punch','Blue','Cream','Ink'];
  palette.forEach((colour,i)=>{
   const b=document.createElement('button');
   b.setAttribute('aria-label',swatchNames[i]+' background');
   b.dataset.bg=colour;b.style.setProperty('--paint',colour);
   b.onclick=()=>{s.bg=colour;draw()};
   $('paints').insertBefore(b,$('bg').parentNode);
  });
  $('bg').oninput=()=>{s.bg=$('bg').value;draw()};
  for(const b of root.querySelectorAll('[data-shape]'))b.onclick=()=>{s.mask=b.dataset.shape;draw()};
  // Finish drawing before transforming, so ink always follows the pointer.
  const framing=root.querySelector('.js-adjust');
  for(const event of ['input','click'])framing.addEventListener(event,()=>{
   if(painting){painting=false;contacts.clear();letter=null;queueMicrotask(draw)}
  },true);
  button('reset',()=>{reset();draw()});
  button('turn',()=>{s.rotate=(s.rotate+1)%4;[s.x,s.y]=[-s.y,s.x];draw()});
  button('centre',()=>{s.x=s.y=0;refresh()});
  for(const key of ['fit','fill'])button(key,()=>{s.x=s.y=0;s.zoom=1;s.fit=key==='fit';draw()});
  function scaleTo(zoom,x=0,y=0,dx=0,dy=0){
   const old=s.zoom;
   s.zoom=clamp(zoom,.25,20);
   s.x=(s.x-x)*s.zoom/old+x+dx;s.y=(s.y-y)*s.zoom/old+y+dy;
  }
  $('zoom').oninput=()=>{scaleTo(2**(Number($('zoom').value)/100));refresh()};
  $('inset').oninput=()=>{
   const old=size-2*s.inset;s.inset=Number($('inset').value)*10.24;
   const ratio=(size-2*s.inset)/old;s.x*=ratio;s.y*=ratio;refresh();
  };
  async function take(file){
   if(!file||review.open)return;
   const seq=++token;decoding=true;refresh();notice('Opening image…');
   try{
    const next=await readPhoto(file);
    if(seq===token)replace(next);else next.width=0;
   }catch(e){if(seq===token){decoding=false;refresh();notice(e.message)}}
  }
  for(const [key,input] of [['image','file'],['camera','capture']]){
   button(key,()=>$(input).click());
   $(input).onchange=()=>{const f=$(input).files[0];$(input).value='';take(f)};
  }
  root.ondragover=e=>{e.preventDefault();e.stopPropagation()};
  root.ondrop=e=>{e.preventDefault();e.stopPropagation();take(e.dataTransfer.files[0])};
  root.onpaste=e=>{
   const f=Array.from(e.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'));
   if(f){e.preventDefault();take(f)}
  };

  // Sketch strokes stay in memory. Editing starts in an unclipped square.
  function trace(stroke,start=0){
   const g=context(ink),pts=stroke.pts;
   g.save();
   g.globalCompositeOperation=stroke.erase?'destination-out':'source-over';
   g.lineJoin=g.lineCap='round';g.strokeStyle=g.fillStyle=stroke.colour;g.lineWidth=stroke.width;
   g.beginPath();g.moveTo(pts[start].x,pts[start].y);
   if(pts.length===1){g.arc(pts[0].x,pts[0].y,stroke.width/2,0,Math.PI*2);g.fill()}
   else{for(let i=start+1;i<pts.length;i++)g.lineTo(pts[i].x,pts[i].y);g.stroke()}
   g.restore();
  }
  function redrawInk(){
   context(ink).clearRect(0,0,size,size);
   for(const line of strokes)trace(line);
   refresh();
  }
  button('sketch',()=>{
   if(painting){painting=false;contacts.clear();letter=null;draw();return}
   erasing=false;replace(ink);
  });
  button('erase',()=>{erasing=!erasing;pressed($('erase'),erasing)});
  $('ink').oninput=()=>{erasing=false;pressed($('erase'),false)};
  $('width').oninput=()=>$('pen').textContent=$('width').value;
  button('backstroke',()=>{strokes.pop();redrawInk()});
  button('clean',()=>{strokes.length=0;redrawInk()});

  function position(e){
   const r=board.getBoundingClientRect();
   return {x:(e.clientX-r.left)*size/r.width,y:(e.clientY-r.top)*size/r.height};
  }
  function gesture(){
   const [a,b]=contacts.values();
   if(!b)return a&&{...a,d:0};
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  board.onpointerdown=e=>{
   if(e.button!==0||contacts.size>=(painting?1:2))return;
   e.preventDefault();if(e.isTrusted)board.setPointerCapture(e.pointerId);
   const p=position(e);contacts.set(e.pointerId,p);
   if(painting){
    if(erasing&&!strokes.length)return;
    letter={pts:[p],width:Number($('width').value),erase:erasing,colour:$('ink').value};
    strokes.push(letter);trace(letter);refresh();
   }else base=gesture();
  };
  board.onpointermove=e=>{
   if(!contacts.has(e.pointerId))return;
   const p=position(e);contacts.set(e.pointerId,p);
   if(painting){
    if(!letter)return;
    letter.pts.push(p);trace(letter,letter.pts.length-2);
   }else{
    const next=gesture();
    scaleTo(base.d?s.zoom*next.d/base.d:s.zoom,base.x-512,base.y-512,next.x-base.x,next.y-base.y);
    base=next;
   }
   refresh();
  };
  board.onpointerup=board.onpointercancel=board.onlostpointercapture=e=>{
   if(!contacts.delete(e.pointerId))return;
   letter=null;base=gesture();
  };
  board.onkeydown=e=>{
   const d={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!d||painting)return;
   e.preventDefault();s.x+=d[0]*(e.shiftKey?32:5);s.y+=d[1]*(e.shiftKey?32:5);refresh();
  };
  // Keep sharing synchronous with a tap on iOS. Prepare the full PNG when idle.
  let pngTimer,serial=0;
  const fileName='JUICE-Icon-1024.png';
  function queuePNG(){
   const id=++serial;
   clearTimeout(pngTimer);sharedFile=null;$('share').disabled=true;
   pngTimer=setTimeout(()=>{
    if(!root.isConnected||$('ios').hidden)return;
    try{
     $('png').src=board.toDataURL('image/png');
     if(!navigator.share||!navigator.canShare)return;
     board.toBlob(blob=>{
      if(id!==serial||!blob||!root.isConnected)return;
      const file=new File([blob],fileName,{type:'image/png'});
      if(navigator.canShare({files:[file]})){
       sharedFile=file;$('share').hidden=false;$('share').disabled=$('save').disabled;
      }
     },'image/png');
    }catch{notice('Could not prepare the PNG. Try a smaller image.')}
   },140);
  }
  button('save',()=>{
   try{
    const link=document.createElement('a');
    link.href=board.toDataURL('image/png');
    if(!link.href.startsWith('data:image/png;'))throw Error();
    link.download=fileName;root.append(link);link.click();link.remove();
    notice('Check Downloads in Files. You can also press and hold the small PNG.');
   }catch{notice('Hold the small PNG to save a copy.')}
  });
  button('share',async()=>{
   if(!sharedFile)return;
   try{await navigator.share({files:[sharedFile]})}
   catch(e){if(e.name!=='AbortError')notice('Sharing unavailable here. Use Save PNG.')}
  });
  function pair(container,a,next,labels,first='Current'){
   container.replaceChildren();
   function image(data,name){
    const wrap=document.createElement('span');
    if(data instanceof HTMLCanvasElement){
     const tile=appIcon(a);
     tile.firstElementChild.replaceWith(data);wrap.append(tile);
    }else wrap.append(appIcon(a,data));
    if(labels){
     const text=document.createElement('small');text.textContent=name;wrap.append(text);
    }
    return wrap;
   }
   const arrow=document.createElement('i');arrow.innerHTML=glyph('back');
   container.append(image(a.art?.current,first),arrow,image(next,'New'));
  }
  function showApp(){
   const a=selectedApp();if(!a)return;
   pair($('pair'),a,preview,false);
   $('history').hidden=!a.art||!writable;
   $('default').hidden=!a.art?.current||a.art?.previous===null;
   $('undo').textContent=a.art?.current?'Undo swap':'Restore image';
   $('forget').textContent=a.art?.current?'Forget artwork':'Clear history';
   $('foot').textContent=!writable?'Storage unavailable. You can still export a PNG.':a.hidden?
    'Hidden app. Swapping keeps it hidden.':'Changes only the icon in this copy of JUICE OS.';
  }
  function confirm(mode,entry){
   const a=entry||selectedApp();
   if(pending||!a||!writable)return;
   const image=mode==='swap'||mode==='pin'?preview.toDataURL('image/png'):mode==='undo'?a.art.previous:null;
   if(mode==='swap'&&image===a.art?.current)return notice('That icon is already in use.');
   const forget=mode==='forget';
   const old=apps.find(v=>v.id===a.id);
   $('question').textContent=({pin:old?'Update shortcut for ':'Create shortcut for ',swap:'Swap icon for ',undo:'Undo icon change for ',default:'Use default for ',forget:'Forget artwork for '})[mode]+(entry?a.target:a.name)+'?';
   pair($('proof'),entry&&old?old:a,image,true,entry&&!old?'Default':'Current');
   $('explain').textContent=entry?(old?'Updates the existing JUICE OS tile. ':'Adds a tile to your JUICE OS dock. ')+'Tap the tile to run it in Apple Shortcuts.':
    forget?'Removes both images from JUICE OS. This cannot be undone.':
    'Only this JUICE OS tile changes. '+(a.hidden?'It stays hidden. ':'')+'You can undo the swap.';
   $('cancel').textContent=forget?'Cancel':'No';
   $('confirm').textContent=({pin:'Yes',swap:'Yes',undo:'Yes',default:'Yes',forget:'Forget'})[mode];
   $('confirm').classList.toggle('js-danger',forget);
   button('confirm',async()=>{
    if(pending)return;
    pending=$('confirm').disabled=$('cancel').disabled=true;
    try{
     if(entry)await pin(entry,image);
     else await commit(a.id,mode,image);
     pending=false;review.close();exit(true);
    }catch(e){
     pending=$('confirm').disabled=$('cancel').disabled=false;
     $('explain').textContent=e.name==='QuotaExceededError'?'Storage full. Current icon kept.':e.message||'Could not save. Current icon kept.';
    }
   });
   notice('');review.showModal();$('cancel').focus({preventScroll:true});
  }
  for(const key of ['undo','default','forget'])button(key,()=>confirm(key));
  button('review',()=>confirm('swap'));
  button('create',()=>{
   try{
    const entry=resolvePin($('target').value);
    const old=apps.find(a=>a.id===entry.id);
    if(old?.art?.current===preview.toDataURL('image/png')&&!old.hidden)return notice('Already on your dock with this icon.');
    confirm('pin',entry);
   }catch(e){notice(e.message);$('target').focus()}
  });
  function editor(){
   const link=$('open');
   try{link.href=JuicePins.url(JuicePins.parse($('editor').value),true);link.removeAttribute('aria-disabled')}
   catch{link.removeAttribute('href');link.setAttribute('aria-disabled','true')}
  }
  $('editor').oninput=editor;
  $('target').oninput=()=>{$('editor').value=$('target').value};
  function output(mode){
   $('ios').hidden=mode!=='native';$('local').hidden=mode!=='os';$('pin').hidden=mode!=='shortcut';
   for(const key of ['os','shortcut','native'])pressed($(key),mode===key);
   if(mode==='native'){
    if(!$('editor').value)$('editor').value=$('target').value||selectedApp()?.target||'';
    editor();queuePNG();
   }else if(mode==='os')showApp();
   else if(!$('target').value)$('target').value=selectedApp()?.target||'';
  }
  for(const key of ['os','shortcut','native'])button(key,()=>{
   output(key);
   if(scroll.scrollHeight>scroll.clientHeight)scroll.scrollTop=scroll.scrollHeight;
  });
  for(const a of apps)$('app').add(new Option(a.name+(a.hidden?' · Hidden':''),a.id));
  if(selected&&apps.some(a=>a.id===selected))$('app').value=selected;
  $('app').onchange=()=>{showApp();$('editor').value=selectedApp()?.target||''};
  $('dest').hidden=!apps.length;
  $('shortcut').hidden=!pin;
  if(draft)$('target').value=draft;
  if(!writable)$('pin-note').textContent='Device storage unavailable. You can still export a PNG.';
  starter(0);output(!apps.length?'native':draft?'shortcut':'os');
  root.showModal();
  $('close').focus({preventScroll:true});
  updateJump();
 }
 window.JuiceStudio=Object.freeze({open});
})();
