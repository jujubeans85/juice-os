// Wall templates use one frame and a single transform in millimetres across all passes.
// The PDF reuses each monochrome stencil on every tile. No printer driver or web service is required to make it.
const Wall=(()=>{
 const el=id=>document.getElementById('wb-'+id);
 const layerNames={complete:'Combined trace',outline:'Outer shape',paint:'Colour edges',joins:'Joins',light:'Highlights'};
 const fields=['width','height','stock','overlap','facing','pass'];
 const fmt=x=>String(+x.toFixed(3)),size=x=>String(+x.toFixed(1));
 const density=p=>Math.min(4,8000/p.w,8000/p.h,Math.sqrt(10000000/(p.w*p.h)));
 const rc=(i,j)=>'R'+String(i+1).padStart(2,'0')+' C'+String(j+1).padStart(2,'0');
 let api,cache,aspect=1,axis='width',turn=0,timer,busy=false,stale=false;
 const status=s=>el('status').textContent=s;
 function frame(svg){
  const tag=svg.match(/<svg\b[^>]*>/i)?.[0]||'';
  const box=tag.match(/\bviewBox\s*=\s*["']([^"']+)/i)?.[1].trim().split(/[ ,\s]+/).map(Number);
  if(box?.length===4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0)return box;
  throw Error('The artwork needs a valid frame. Choose a design first.');
 }
 function plan(){
  const n=Number(el(axis).value);
  if(!(n>=1&&n<=2500&&Number.isFinite(n)))throw Error('Use a length between 1 and 2,500 cm.');
  const w=axis==='width'?n*10:n*10*aspect,h=w/aspect;
  if(w>25000.01||h>25000.01)throw Error('The longer side can be up to 25 m. Reduce the size.');
  const overlap=Number(el('overlap').value),paper=el('stock').value;
  const [a,b]=paper==='A3'?[297,420]:[210,297];
  function fit(pw,ph,orientation){
   const cols=Math.max(1,Math.ceil((w-overlap)/(pw-28-overlap)-1e-8));
   const rows=Math.max(1,Math.ceil((h-overlap)/(ph-40-overlap)-1e-8));
   // Share spare space between sheets so there are no narrow offcuts.
   const tw=(w+overlap*(cols-1))/cols,th=(h+overlap*(rows-1))/rows;
   return {pw,ph,orientation,w,h,cols,rows,tw,th,overlap,stepX:tw-overlap,stepY:th-overlap,sheets:cols*rows,paper};
  }
  const port=fit(a,b,'portrait'),land=fit(b,a,'landscape'),f=el('facing').value;
  if(f!=='auto')return f==='portrait'?port:land;
  return (land.sheets<port.sheets||land.sheets===port.sheets&&w>=h)?land:port;
 }
 function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 function free(c){if(c){c.width=c.height=1}}
 async function raster(svg,box,w,h){
  const vb=frame(svg);
  if(vb.some((n,i)=>Math.abs(n-box[i])>.04))throw Error('Layer geometry differs. Select a design with matching frames.');
  const fixed=svg.replace(/<svg\b[^>]*>/i,tag=>tag.slice(0,-1).replace(/\s+(?:width|height|preserveAspectRatio)\s*=\s*["'][^"']*["']/gi,'')+' width="'+w+'" height="'+h+'" preserveAspectRatio="none">');
  const pic=new Image();
  await new Promise((ok,no)=>{
   pic.onload=ok;pic.onerror=()=>no(Error('Artwork could not be drawn. Try a shorter phrase.'));
   pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fixed);
  });
  const c=canvas(w,h);
  try{
   const ctx=c.getContext('2d',{willReadFrequently:true});
   if(!ctx)throw Error('Low drawing memory. Close another tab or try a smaller design.');
   ctx.drawImage(pic,0,0,w,h);
   return ctx.getImageData(0,0,w,h).data;
  }finally{free(c)}
 }
 // Use one bit per pixel. Alpha gives the outer contour, strong colour steps give interior paint boundaries.
 async function stencil(src,w,h,requested=null){
  const stride=Math.ceil(w/8),bytes=stride*h,layers={},counts={};
  const needed=k=>!requested||requested.includes(k);
  const fresh=k=>{counts[k]=0;return layers[k]=new Uint8Array(bytes)};
  const board=(needed('complete')||!requested)?fresh('complete'):null;
  if(board||needed('outline')||needed('paint')){
   const art=await raster(src.art,src.box,w,h);
   const outside=fresh('outline'),seams=fresh('paint');
   const contrast=(a,b)=>Math.abs(art[a]-art[b])+Math.abs(art[a+1]-art[b+1])+Math.abs(art[a+2]-art[b+2])>140;
   for(let y=0;y<h;y++){
    let pos=4*w*y;
    for(let x=0;x<w;x++,pos+=4){
     const alpha=art[pos+3]>=128,idx=y*stride+(x>>3),bit=128>>(x&7);
     const l=x!==0&&art[pos-1]>=128,u=y!==0&&art[pos+3-4*w]>=128;
     if(alpha!==l||alpha!==u||(alpha&&(x===w-1||y===h-1))){
      outside[idx]|=bit;counts.outline++;
      if(board)board[idx]|=bit;
     }else if(alpha&&(contrast(pos,pos-4)||contrast(pos,pos-4*w))){
      seams[idx]|=bit;counts.paint++;
      if(board)board[idx]|=bit;
     }
    }
   }
  }
  for(const name of ['joins','light']){
   if(!src[name]||!(needed(name)||board&&name==='light'))continue;
   const pixels=await raster(src[name],src.box,w,h),mask=fresh(name),joins=name==='joins';
   let left=0;
   const col=new Uint8Array(w);
   for(let y=0,p=0;y<h;y++){
    left=0;
    for(let x=0;x<w;x++,p+=4){
     const on=pixels[p+3]>(joins?160:54)&&(!joins||pixels[p]>205&&pixels[p+1]>207&&pixels[p+2]<165)?1:0;
     if(on!==left||on!==col[x]||(on&&(x===w-1||y===h-1))){
      const idx=y*stride+(x>>3),bit=128>>(x&7);
      mask[idx]|=bit;counts[name]++;
      if(board&&!joins)board[idx]|=bit;
     }
     left=col[x]=on;
    }
   }
  }
  if(board)counts.complete=counts.outline+counts.paint+(counts.light||0);
  for(const key of Object.keys(layers))if(!counts[key])delete layers[key];
  return {w,h,stride,layers};
 }
 function passList(s){
  const value=el('pass').value;
  return value==='stack'?['outline','paint','joins','light'].filter(k=>s.layers[k]):[value];
 }
 function preview(s,pass,p){
  const c=el('map'),w=Math.max(260,Math.round(c.clientWidth||430)),h=Math.max(140,Math.round(c.clientHeight||220));
  c.width=w*2;c.height=h*2;
  const g=c.getContext('2d'),r=Math.min((w-18)/p.w,(h-18)/p.h);
  const dw=p.w*r,dh=p.h*r,x=(w-dw)/2,y=(h-dh)/2;
  g.scale(2,2);g.fillStyle='#f4f3ec';g.fillRect(x,y,dw,dh);
  const bits=s.layers[pass]||s.layers.complete;
  if(bits){
   g.fillStyle='#0e111a';
   for(let j=0;j<s.h;j++)for(let i=0;i<s.w;i++){
    if(bits[j*s.stride+(i>>3)]&(128>>(i&7)))g.fillRect(x+i*dw/s.w,y+j*dh/s.h,Math.max(.65,dw/s.w),Math.max(.65,dh/s.h));
   }
  }
  g.strokeStyle='#4051a6';g.lineWidth=.75;g.beginPath();
  for(let i=1;i<p.cols;i++){const u=x+(p.stepX*i+p.overlap/2)*r;g.moveTo(u,y);g.lineTo(u,y+dh)}
  for(let i=1;i<p.rows;i++){const v=y+(p.stepY*i+p.overlap/2)*r;g.moveTo(x,v);g.lineTo(x+dw,v)}
  g.stroke();
  if(p.tw*r>28&&p.th*r>18){
   g.font='bold 10px system-ui';
   for(let i=0;i<p.rows;i++)for(let j=0;j<p.cols;j++){
    const u=x+r*(j*p.stepX+(j?p.overlap/2:0)),v=y+r*(i*p.stepY+(i?p.overlap/2:0));
    const text=String(i*p.cols+j+1),span=g.measureText(text).width+6;
    g.fillStyle='#313e8d';g.fillRect(u,v,span,13);g.fillStyle='#fff';g.fillText(text,u+3,v+10);
   }
  }
 }
 function show(){
  if(!cache||busy)return;
  const other=axis==='width'?'height':'width';
  el(other).removeAttribute('aria-invalid');
  try{
   const p=plan(),keys=passList(cache.stencil);
   el(axis).removeAttribute('aria-invalid');el(other).value=fmt((axis==='width'?p.h:p.w)/10);
   const count=p.sheets*keys.length;
   el('count').textContent=count+' trace sheet'+(count===1?'':'s')+' + guide';
   el('grid').textContent=p.cols+' across × '+p.rows+' down · '+p.paper+' '+p.orientation;
   preview(cache.stencil,el('pass').value,p);
   const description=keys.length>1?keys.length+' layers, '+p.sheets+' sheets each. Every layer uses the same registration marks.':'Print the scale check first. Each tile covers '+size(p.tw)+' × '+size(p.th)+' mm.';
   status(description+(density(p)<2?' Allow about '+size(1/density(p))+' mm per trace pixel at this size.':''));
   el('save').disabled=el('guide').disabled=!keys.length;
  }catch(e){
   status(e.message);el(axis).setAttribute('aria-invalid','true');el('count').textContent=el('grid').textContent='';
   el('save').disabled=el('guide').disabled=true;
  }
 }
 function reference(visible){
  el('map').hidden=visible;el('proof').hidden=!visible;
  el('toggle').setAttribute('aria-pressed',String(visible));
  el('toggle').textContent=visible?'Show tile map':'Colour reference';
  if(visible&&cache)el('proof').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(cache.src.art);
  else el('proof').removeAttribute('src');
  if(!visible)show();
 }
 function refresh(){
  if(!api)return;
  if(busy){stale=true;return}
  const id=++turn;
  clearTimeout(timer);
  cache=null;el('toggle').disabled=el('save').disabled=el('guide').disabled=true;
  reference(false);el('title').textContent='';
  if(!api.text().trim()){
   status('Enter a phrase to make a blueprint.');el('count').textContent=el('grid').textContent='';free(el('map'));return;
  }
  status('Preparing the trace…');
  timer=setTimeout(async()=>{
   try{
    const src={art:api.svg('art',true),light:api.svg('light',true),text:api.text(),font:api.font()};
    src.box=frame(src.art);
    const study=api.svg('joins',true);
    if(/#faff76/i.test(study))src.joins=study;
    if(src.light===src.art)src.light=null;
    const ratio=src.box[2]/src.box[3];
    const lines=await stencil(src,Math.max(4,Math.round(Math.min(1350,1050*ratio))),Math.max(4,Math.round(Math.min(1050,1350/ratio))));
    if(id!==turn)return;
    if(!lines.layers.complete)throw Error('No edges found. Try another phrase or sketch.');
    for(const key of Object.keys(layerNames)){
     const opt=el('pass').querySelector('[value="'+key+'"]');
     opt.hidden=opt.disabled=!lines.layers[key];
     if(opt.disabled&&opt.selected)el('pass').value='complete';
    }
    cache={src,stencil:lines};aspect=ratio;
    el('title').textContent=src.text+' · '+src.font;el('toggle').disabled=false;show();
   }catch(e){if(id===turn){free(el('map'));el('grid').textContent=el('count').textContent='';status(e.message)}}
  },130);
 }
 // Minimal PDF 1.4 writer. All streams have byte-accurate offsets, even without CompressionStream.
 const enc=new TextEncoder(),mm=72/25.4;
 const clean=s=>String(s).replace(/[‘’]/g,"'").replace(/[^ -~]/g,' ').replace(/[()\\]/g,'\\$&');
 function documentPDF(){
  const objects=[null,null,null],pages=[];
  const add=d=>objects.push(d)-1;
  const stream=(dict,bytes)=>add(['<< '+dict+' /Length '+bytes.length+' >>\nstream\n',bytes,'\nendstream']);
  const regular=add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']);
  const bold=add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>']);
  async function mask(stencil,pass){
   let bytes=stencil.layers[pass],filter='';
   if(!bytes)throw Error('This layer has no traceable edges at this size. Choose Combined trace.');
   if(window.CompressionStream){
    try{
     const z=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
     bytes=new Uint8Array(await new Response(z).arrayBuffer());filter=' /Filter /FlateDecode';
    }catch{}
   }
   return stream('/Type /XObject /Subtype /Image /ImageMask true /Decode [1 0] /BitsPerComponent 1 /Width '+stencil.w+' /Height '+stencil.h+filter,bytes);
  }
  function page(w,h,content,ref){
   const wide=fmt(w*mm),high=fmt(h*mm);
   const contentId=stream('',enc.encode('q\n'+mm+' 0 0 -'+mm+' 0 '+high+' cm\n'+content+'Q\n'));
   pages.push(add(['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+wide+' '+high+'] /Resources << /Font << /F '+regular+' 0 R /B '+bold+' 0 R >> /XObject << /Art '+ref+' 0 R >> >> /Contents '+contentId+' 0 R >>']));
  }
  function blob(){
   objects[1]=['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'];
   objects[2]=['<< /Type /Pages /Kids ['+pages.map(v=>v+' 0 R').join(' ')+'] /Count '+pages.length+' >>'];
   const output=[],offsets=[];let cursor=0;
   function push(v){const b=typeof v==='string'?enc.encode(v):v;output.push(b);cursor+=b.byteLength}
   push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
   for(let i=1;i<objects.length;i++){
    offsets.push(cursor);push(i+' 0 obj\n');objects[i].forEach(push);push('\nendobj\n');
   }
   const start=cursor;
   push('xref\n0 '+objects.length+'\n0000000000 65535 f \n');
   for(const n of offsets)push(String(n).padStart(10,'0')+' 00000 n \n');
   push('trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
   return new Blob(output,{type:'application/pdf'});
  }
  return {mask,page,blob};
 }
 const str=(x,y,s,z=3,b=false)=>'BT /'+(b?'B':'F')+' '+fmt(z)+' Tf 1 0 0 -1 '+fmt(x)+' '+fmt(y)+' Tm ('+clean(s)+') Tj ET\n';
 const line=(x,y,X,Y)=>[x,y].map(fmt).join(' ')+' m '+[X,Y].map(fmt).join(' ')+' l S\n';
 const rect=(x,y,w,h)=>[x,y,w,h].map(fmt).join(' ')+' re ';
 const place=(x,y,w,h)=>'q '+fmt(w)+' 0 0 '+fmt(-h)+' '+fmt(x)+' '+fmt(y+h)+' cm /Art Do Q\n';
 function ruler(x,y,vertical=false){
  let out='q 0 G 0.22 w '+(vertical?'0 1 -1 0 ':'1 0 0 1 ')+fmt(x)+' '+fmt(y)+' cm\n'+line(0,0,100,0);
  for(let j=0;j<=100;j+=10){const v=j%50===0?2.3:1;out+=line(j,-v,j,v)}
  return out+str(103,1,'100 mm',2.9,true)+'Q\n';
 }
 function guide(p,doc,map,src,passes){
  const {pw,ph,cols,rows,stepX,stepY,overlap,w,h}=p;
  const across=pw>ph,wide=across?pw-71:pw-48;
  let out=str(14,19,'WALL  /  '+p.paper+'   '+p.orientation.toUpperCase(),3.2,true);
  out+=str(14,29,'Transfer plan',7.2,true);
  out+=str(14,36,src.text.slice(0,36)+(src.text.length>36?'...':'')+'     /     '+src.font.slice(0,26),3.4);
  out+=str(14,44,size(w)+' x '+size(h)+' mm     /     '+cols+' across x '+rows+' down     /     '+overlap+' mm overlap',3.4,true);
  out+=str(14,50,p.sheets+' sheets per layer     /     '+passes.map(k=>layerNames[k]).join(' + '),3);
  const mapH=ph-152,mapW=wide-6,r=Math.min(mapW/w,mapH/h),W=w*r,H=h*r;
  const x=14+(mapW-W)/2,y=56+(mapH-H)/2;
  out+=str(14,54.8,'Layout only. Do not trace this page.',2.6);
  out+='q .58 g '+place(x,y,W,H)+'Q\n0.22 w '+rect(x,y,W,H)+'S\n';
  out+='q 0.3 G [1.5 1] 0 d\n';
  for(let j=1;j<cols;j++){const a=x+(stepX*j+overlap/2)*r;out+=line(a,y,a,y+H)}
  for(let i=1;i<rows;i++){const a=y+(stepY*i+overlap/2)*r;out+=line(x,a,x+W,a)}
  out+='Q\n';
  if(W/cols>9&&H/rows>6){
   for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const X=x+(stepX*j+(j?overlap/2:0))*r,Y=y+(stepY*i+(i?overlap/2:0))*r;
    const label=String(i*cols+j+1);
    out+='q 1 g '+rect(X+.38,Y+.38,2+label.length*1.8,4.2)+'f Q\n'+str(X+1.1,Y+3.5,label,3,true);
   }
  }
  out+=ruler(pw-16,56,true);
  const y0=ph-87;
  out+='0.25 w '+line(14,y0,pw-29,y0);
  const instructions=[
   ['01   CHECK SCALE','Print this page at 100% or Actual Size. Turn off Fit. Both bars must measure 100 mm.'],
   ['02   SET OUT','Mark the top-left corner of the entire layout on the wall. Set a level top edge.'],
   ['03   ALIGN','Trim the dotted frames. Start at R01 C01, then match both + marks on each seam.'],
   ['04   TRACE','Tape the sheets. Put transfer paper coated side to the wall. Omit frames and crosses.'],
   ['05   PAINT','Keep one origin. Block the shape, add colour and joins, then the broken highlights.']
  ];
  instructions.forEach(([title,body],i)=>{
   const Y=y0+7+i*13;
   out+=str(14,Y,title,3.1,true)+str(14,Y+5.1,body,3.25);
  });
  out+=ruler(14,ph-14);
  doc.page(pw,ph,out,map);
 }
 function tile(p,i,j,key,id,total,doc,ref){
  const {pw,ph,tw,th,stepX,stepY,rows,cols,w,h,overlap}=p;
  const x=(pw-tw)*.5,y=(ph-th)*.5,dx=j*stepX,dy=i*stepY;
  const number=i*cols+j+1;
  let out=str(14,13,rc(i,j)+'     /     '+layerNames[key],3.9,true);
  out+=str(pw-68,13,'Layer '+id+'/'+total+'     /     Sheet '+number+'/'+p.sheets,3.15,true);
  out+=str(14,17.5,'TOP    /    Left '+size(dx)+' mm    /    Down '+size(dy)+' mm    /    Overlap '+overlap+' mm',2.7);
  // Crop precisely in paper space. The same full-size image is translated on each page.
  out+='q '+rect(x,y,tw,th)+'W n\n'+place(x-dx,y-dy,w,h)+'Q\n';
  out+='q .47 G 0.2 w [1 1] 0 d '+rect(x,y,tw,th)+'S Q\n';
  const cross=(a,b)=>{
   const bars=line(a-3,b,a+3,b)+line(a,b-3,a,b+3);
   out+='q 1 G 1.15 w '+bars+'0 G .26 w '+bars+'Q\n';
  };
  for(const side of [j>0?overlap/2:null,j<cols-1?tw-overlap/2:null]){
   if(side!==null)for(const d of [.21,.79])cross(x+side,y+d*th);
  }
  for(const side of [i>0?overlap/2:null,i<rows-1?th-overlap/2:null]){
   if(side!==null)for(const d of [.21,.79])cross(x+d*tw,y+side);
  }
  out+=ruler(14,ph-13);
  out+=str(pw-65,ph-12,'100%   /   '+p.paper+'   /   Trim dotted frame',2.7);
  doc.page(pw,ph,out,ref);
 }
 async function save(check){
  if(!cache||busy)return;
  busy=true;for(const id of [...fields,'guide','save'])el(id).disabled=true;
  try{
   const active=cache,{src}=active,p=plan(),keys=passList(active.stencil),doc=documentPDF();
   const map=await doc.mask(active.stencil,'complete');
   guide(p,doc,map,src,keys);
   if(!check){
    status('Tracing '+p.sheets*keys.length+' sheets…');
    const scale=density(p);
    const w=Math.max(4,Math.round(scale*p.w)),h=Math.max(4,Math.round(scale*p.h));
    const detailed=await stencil(src,w,h,keys);
    for(let n=0;n<keys.length;n++){
     const key=keys[n],ref=await doc.mask(detailed,key);
     for(let i=0;i<p.rows;i++)for(let j=0;j<p.cols;j++){
      tile(p,i,j,key,n+1,keys.length,doc,ref);
      if((i*p.cols+j)%80===79)await new Promise(resolve=>setTimeout(resolve,0));
     }
    }
   }
   const slug=src.text.replace(/[^A-Za-z0-9]+/g,'-').slice(0,28);
   const name='Wall-'+slug+'-'+(check?'guide':el('pass').value)+'-'+size(p.w)+'mm-'+p.paper+'.pdf';
   await api.download(doc.blob(),name);
   status(check?'Check both 100 mm bars before printing the tiles.':'Blueprint prepared. Print the first page and measure both bars before printing all sheets.');
  }catch(e){status(e.message||'PDF unavailable. Try a smaller design.')}
  finally{
   busy=false;for(const id of [...fields,'guide','save'])el(id).disabled=false;
   if(stale){stale=false;refresh()}
  }
 }
 function init(a){
  api=a;
  for(const id of fields){
   const dimension=id==='width'||id==='height';
   el(id).addEventListener(dimension?'input':'change',()=>{if(dimension)axis=id;if(el('map').hidden)reference(false);else show()});
  }
  el('toggle').onclick=()=>reference(!el('map').hidden);
  el('save').onclick=()=>save(false);el('guide').onclick=()=>save(true);
  window.addEventListener('resize',()=>{if(cache&&!busy)show()});
  refresh();
 }
 return {init,refresh};
})();
