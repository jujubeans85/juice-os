// Measured Orange chisel + original captures share one layout with cutouts from Sketch.
// Each exported SVG carries only those individual marks actually used in the phrase.
const Hand=(()=>{
 'use strict';
 const chars="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.,:;!?'\"-_@#$%&*+=/\\()[]{}<>~^|";
 const punctuation={'.':[.12,0],',':[.22,.10],':':[.48,-.16],';':[.58,.04],
   "'":[.24,-.69],'"':[.25,-.69],'-':[.10,-.42],'_':[.06,.08],'~':[.18,-.40],'^':[.24,-.62]};
 const cache=[new Map(),new Map()],pending=[new Map(),new Map()];
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const fmt=n=>String(+n.toFixed(4));
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const units=s=>Array.from(s.toUpperCase().replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/\r\n?/g,'\n'));
 // Use the same longest match for coverage, decoding and drawing. A saved
 // wordmark stays a single scan, never joined across a space or punctuation.
 function marks(text,entries){
  const letters=units(text);
  if(!entries)return letters;
  const result=[];
  for(let i=0;i<letters.length;){
   let mark=letters[i],run=mark;
   if(/[A-Z0-9]/.test(mark)){
    for(let j=i+1;j<letters.length&&j<i+12&&/[A-Z0-9]/.test(letters[j]);j++){
     run+=letters[j];
     if(entries[run]?.src)mark=run;
    }
   }
   result.push(mark);
   i+=Array.from(mark).length;
  }
  return result;
 }
 const missing=(text,entries={})=>[...new Set(marks(text,entries).filter(c=>!(/\s/.test(c)||entries[c]?.src)))];
 // Match the original sequence. Repeated letters skip the previous variant.
 function select(k,text,seed,entries={}){
  const capture=k==='hand'?{glyphs:globalThis.FONT_JUICE_GLYPHS}:globalThis.FONT_JUICE_CAPTURE03;
  const previous=new Map();
  let state=(21+(Number(seed)||0))>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  let i=0;
  return marks(text,k==='mine'?entries:null).map(c=>{
   if(/\s/.test(c))return {space:true,newline:c==='\n'};
   const entry=k==='mine'&&entries[c]?.src?entries[c]:null;
   const sources=capture?.glyphs?.[c]||[];
   if(!entry&&!sources.length)throw Error('No captured mark for '+c+'. Choose another letter or add your own.');
   let variant=Math.floor(random()*sources.length);
   if(previous.get(c)===variant&&sources.length>1)variant=(variant+1)%sources.length;
   previous.set(c,variant);
   const src=entry?.src||sources[variant];
   const metric=entry?null:capture?.metrics?.[c]?.[variant];
   const size=1+(random()*2-1)*.02,rotation=(random()*2-1)*.8,shift=(random()*2-1)*1.2;
   const span=Array.from(c).length,start=i;
   i+=span;
   return {i:start,span,c,src,personal:!!entry,metric,em:capture?.emHeight,size,rotation,shift};
  });
 }
 // Luminance is only used for opaque scans. Never mistake a translucent dark stroke for white paper.
 function extract(image,personal){
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h)throw Error('The cropped letter is empty.');
  const canvas=document.createElement('canvas'),ratio=personal?Math.min(1,512/Math.max(w,h)):1;
  const W=canvas.width=Math.max(1,Math.round(w*ratio)),H=canvas.height=Math.max(1,Math.round(h*ratio));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Drawing memory is low. Try a smaller crop.');
  ctx.drawImage(image,0,0,W,H);
  const rgba=ctx.getImageData(0,0,W,H),p=rgba.data;
  const luma=j=>.2126*p[j]+.7152*p[j+1]+.0722*p[j+2];
  const alpha=new Uint8ClampedArray(W*H);
  let clear=false,edge=0,n=0,count=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const j=(x+W*y)*4;
   if(p[j+3]!==255)clear=true;
   if(!x||!y||x===W-1||y===H-1){edge+=luma(j);n++}
  }
  for(let i=0;i<alpha.length;i++){
   const a=clear?p[4*i+3]:edge/n>127?255-luma(i*4):luma(i*4);
   alpha[i]=a;
   if(a>12)count++;
  }
  if(!personal&&(!count||count>.98*W*H))throw Error('Invalid handwriting mask. Reload the captured letters.');
  // Offset the alpha toward the lower right, leaving only the upper catches of light.
  // For a colour cutout include internal light-dark boundaries as well.
  const d=Math.max(1,Math.round(Math.min(W,H)*.035));
  const shine=new Uint8ClampedArray(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x,j=i-d*(W+1);
   const inside=y>=d&&x>=d;
   const rise=personal&&inside?(luma(4*i)-luma(4*j))*.9:0;
   shine[i]=Math.min(alpha[i],Math.max(0,alpha[i]-(inside?alpha[j]:0),rise)*1.32);
  }
  canvas.width=canvas.height=1;
  const light=png(W,H,shine,'#f5f4eb');
  return personal?{w,h,light}:{w,h,light,alpha};
 }
 // Releasing each backing store promptly avoids the iPad canvas limit as the artist remixes.
 function png(w,h,mask,colour){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  try{
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('Drawing memory is low. Close another tab and try again.');
   const rgba=ctx.createImageData(w,h),p=rgba.data;
   const v=parseInt(colour.slice(1),16);
   for(let i=0;i<mask.length;i++){
    p[4*i]=v>>16;p[4*i+1]=(v>>8)&255;p[4*i+2]=v&255;p[4*i+3]=mask[i];
   }
   ctx.putImageData(rgba,0,0);
   return canvas.toDataURL('image/png');
  }finally{canvas.width=canvas.height=1}
 }
 function paint(mask,ink){
  if(mask.last!==ink){mask.tinted=png(mask.w,mask.h,mask.alpha,ink);mask.last=ink}
  return mask.tinted;
 }
 async function load(g){
  const store=cache[+g.personal],waiting=pending[+g.personal],key=g.src;
  if(store.has(key))return;
  if(waiting.has(key))return waiting.get(key);
  if(typeof key!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(key))throw Error('The saved '+g.c+' cutout needs a valid PNG. Reopen its crop.');
  const work=new Promise((ok,no)=>{
   const img=new Image();
   img.onload=()=>{
    try{store.set(key,extract(img,g.personal));ok()}
    catch(error){no(error)}
   };
   img.onerror=()=>no(Error('Could not load the '+g.c+' cutout. Reopen the source sketch.'));
   img.src=g.src;
  });
  waiting.set(key,work);
  try{await work}finally{waiting.delete(key)}
 }
 async function prepare(k,text,seed,entries={}){
  const glyphs=select(k,text,seed,entries).filter(g=>!g.space);
  // Forget superseded individual scans and never decode an entire photo collection at once.
  if(k==='mine'){
   const active=new Set(Object.values(entries).map(e=>e.src));
   for(const key of cache[1].keys())if(!active.has(key))cache[1].delete(key);
  }
  for(let j=0;j<glyphs.length;j+=6)await Promise.all(glyphs.slice(j,j+6).map(load));
 }
 // Balance by rendered width, not character count. Prefer word breaks over splitting a word.
 function wrap(items){
  const max=1240,lines=[],groups=[];
  let word=[];
  const measure=arr=>arr.reduce((w,a,i)=>w+a.w+(i?a.before:0),0);
  function finishWord(){
   if(!word.length)return;
   const width=measure(word),parts=Math.ceil(width/max);
   let part=[];
   for(const item of word){
    if(part.length&&measure(part.concat(item))>Math.min(max,width/parts+item.w*.5)){
     groups.push(part);part=[];
    }
    part.push(item);
   }
   if(part.length)groups.push(part);
   word=[];
  }
  function finishRow(){
   finishWord();
   const best=[{rows:[],score:0}];
   for(let i=1;i<=groups.length;i++){
    for(let j=i-1;j>=0;j--){
     const a=groups.slice(j,i).flat(),w=measure(a);
     if(w>max&&j<i-1)break;
     const prev=best[j],score=prev.score+w*w;
     if(!best[i]||best[i].rows.length>prev.rows.length+1||(best[i].rows.length===prev.rows.length+1&&best[i].score>score)){
      best[i]={rows:prev.rows.concat([{a,w}]),score};
     }
    }
   }
   lines.push(...best[groups.length].rows);groups.length=0;
  }
  for(const g of items){
   if(g.newline)finishRow();
   else if(g.space)finishWord();
   else word.push(g);
  }
  finishRow();return lines;
 }
 function expression(profile,{i,span}){
  if(span===1)return profile[i]||{};
  const v={};
  for(const key of ['weight','pitch','beat','gap','accent']){
   let sum=0;
   for(let j=i;j<i+span;j++)sum+=profile[j]?.[key]||0;
   v[key]=sum/span;
  }
  return v;
 }
 function draw(k,text,seed,view='art',transparent=false,profile=[],entries={},ink){
  if(!/^#[0-9a-f]{6}$/i.test(ink||''))ink=k==='hand'?'#f1eee3':'#fd9613';
  const light=view==='light',assets=new Map();
  let gap=0;
  const items=select(k,text,seed,entries).map(g=>{
   if(g.space){gap+=50;return g}
   const mask=cache[+g.personal].get(g.src);
   if(!mask)throw Error('Wait for the handwriting to finish loading.');
   if(!assets.has(mask)){
    const src=light?mask.light:g.personal?g.src:paint(mask,ink);
    assets.set(mask,{src,id:'mark'+assets.size});
   }
   const v=expression(profile,g);
   const [height,baseline]=punctuation[g.c]||[1,0];
   const maxWidth=242+110*(g.span-1);
   const factor=g.personal?Math.min(116/mask.h,maxWidth/mask.w):g.metric?100/g.em*g.size:100*height*g.size/mask.h;
   const shift=g.personal?0:g.metric?(mask.h-g.metric.baseline)*factor:baseline*100;
   const strength=1+(v.weight||0)*.16;
   const rise=(v.pitch||0)*.22,attack=v.accent||0,swing=v.beat||0;
   const scale=factor*(g.personal?strength+rise*.6:1);
   const w=scale*mask.w*(g.personal?1:strength);
   const h=scale*mask.h*(g.personal?1:1+rise);
   const rotation=(g.personal?0:g.rotation)-attack*5;
   const bottom=shift*(1+rise)+(g.personal?0:g.shift)-attack*5+swing*5;
   const before=gap+Math.max(2,7+swing*10)+(v.gap||0)*63;
   gap=0;
   // Wide tilted wordmarks can extend far above or below their baseline.
   const pad=g.span>1?Math.abs(Math.sin(rotation*Math.PI/180))*w/2:0;
   return {i:g.i,span:g.span,id:assets.get(mask).id,w,h,pad,bottom,rotation,before,pause:(v.gap||0)*35};
  });
  const lines=wrap(items),width=Math.max(75,...lines.map(r=>r.w))+65;
  let y=25,art='',defs='';
  for(const {id,src} of assets.values()){
   defs+='<image id="'+id+'" x="-50" y="-50" width="100" height="100" preserveAspectRatio="none" xlink:href="'+src+'"/>';
  }
  for(const row of lines){
   let x=(width-row.w)/2;
   const ascent=Math.max(0,...row.a.map(g=>g.h+g.pad-g.bottom)),descent=Math.max(0,...row.a.map(g=>g.bottom+g.pad));
   y+=row.a[0].pause+ascent;
   for(const [j,g] of row.a.entries()){
    if(j)x+=g.before;
    const transform='translate('+fmt(x+g.w/2)+' '+fmt(y+g.bottom-g.h/2)+') rotate('+fmt(g.rotation)+') scale('+fmt(g.w/100)+' '+fmt(g.h/100)+')';
    const span=g.span>1?' data-span="'+g.span+'"':'';
    art+='<g data-part="glyph" data-i="'+g.i+'"'+span+' transform="'+transform+'"><use xlink:href="#'+g.id+'"/></g>';
    x+=g.w;
   }
   y+=descent+30;
  }
  const h=Math.max(70,y),scale=1900/Math.max(width,h);
  const title=esc(({hand:'Original handwriting',chisel:'Orange chisel',mine:'My letters'})[k]+' · '+text);
  const bg=transparent?'':'<rect width="100%" height="100%" fill="#07080d"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+Math.round(scale*width)+'" height="'+Math.round(scale*h)+'" viewBox="0 0 '+fmt(width)+' '+fmt(h)+'" role="img" aria-label="'+title+'"><title>'+title+'</title><defs>'+defs+'</defs>'+bg+art+'</svg>';
 }
 return {prepare,draw,missing,chars};
})();
