/* Keep the original one-line renderer intact. Each additional line uses its own SVG IDs. */
const Lettering=(()=>{
 const widths=SilverWidths;
 const isSilver=k=>Object.prototype.hasOwnProperty.call(widths,k);
 const label=k=>document.querySelector('#font-choice option[value="'+k+'"]').textContent;
 const scene=(title,w,h,contents)=>{
  const s=1900/Math.max(w,h);
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+Math.round(w*s)+'" height="'+Math.round(h*s)+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+title+'"><title>'+title+'</title>'+contents+'</svg>';
 };
 function wrap(text){
  const parts=[];
  for(let word of text.split(' ')){
   if(!word)continue;
   const size=Math.ceil(word.length/Math.ceil(word.length/18));
   for(let at=0;at<word.length;at+=size)parts.push(word.slice(at,at+size));
  }
  // Use the fewest rows, then choose breaks that balance the amount of lettering on each row.
  const best=[{lines:[],score:0}];
  for(let i=1;i<=parts.length;i++){
   for(let start=i-1;start>=0;start--){
    const line=parts.slice(start,i).join(' ');
    if(line.length>12&&start<i-1)break;
    const prev=best[start],score=prev.score+line.length**2;
    if(!best[i]||best[i].lines.length>prev.lines.length+1||
       (best[i].lines.length===prev.lines.length+1&&score<=best[i].score)){
     best[i]={lines:[...prev.lines,line],score};
    }
   }
  }
  return best[parts.length].lines;
 }
 const backing=(transparent,colour)=>transparent?'':'<rect width="100%" height="100%" fill="'+colour+'"/>';
 function joined(k,lines,t,seed,view,clear,voice){
  if(lines.length===1)return Ink.piece(k,lines[0],t,seed,view,clear,voice);
  let index=0;
  const rows=lines.map((word,i)=>{
   const count=word.replaceAll(' ','').length;
   const v=voice.slice(index,index+count);
   const start=index;index+=count;
   const svg=Ink.piece(k,word,t,seed,view,clear,v);
   const [x,y,w,h]=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
   const content=svg.substring(svg.indexOf('<defs>'),svg.lastIndexOf('</svg>'))
    .replace(/(data-(?:i|trace)=")(\d+)"/g,(_,key,n)=>key+(Number(n)+start)+'"')
    .replace(/(id="|href="#|url\(#)/g,'$1line'+i+'-');
   return {x,y,w,h,content,space:i&&v.length?v[0].gap*65:0};
  });
  const W=Math.max(...rows.map(r=>r.w));
  let y=0,body=backing(clear,'#07080d');
  for(const row of rows){
   y+=row.space;
   body+='<svg x="'+(W-row.w)/2+'" y="'+y+'" width="'+row.w+'" height="'+row.h+'" viewBox="'+[row.x,row.y,row.w,row.h].join(' ')+'">'+row.content+'</svg>';
   y+=row.h;
  }
  return scene(label(k)+' · '+lines.join(' '),W,y,body);
 }
 // The original silver studies have no numerals. Draw matching ones from the connected stroke library.
 function numeral(k,ch,light){
  const [kind,weight,skew]=({original:['loop',15,0],bubbly:['loop',25,0],street:['fold',17,-4],gothic:['blast',20,0],cursive:['loop',8,-14]})[k];
  const round=kind==='loop', cap=round?'round':'square';
  const trace=Ink.strokes(kind,ch).map(pts=>{
   const p=i=>pts[i].join(' ');
   let d='M'+p(0);
   for(let i=1;i<pts.length;i++){
    if(!round||i===pts.length-1){d+='L'+p(i);continue}
    d+='Q'+p(i)+' '+pts[i].map((a,j)=>(a+pts[i+1][j])/2).join(' ');
   }
   return d;
  }).join('');
  const def='<path fill="none" d="'+trace+'" stroke-linecap="'+cap+'" stroke-linejoin="'+(round?'round':'bevel')+'" ';
  return '<g transform="translate('+(15-skew*.89)+' 14) skewX('+skew+') scale(.92)">'+
   (light?'':def+'stroke="#635366" stroke-width="'+weight+'"/>')+
   def+'stroke="#eeeaf0" stroke-width="2.6" stroke-dasharray="42 22 12 26" transform="translate('+(-weight*.29)+' '+(-weight*.26)+')"/></g>';
 }
 function silver(k,lines,view,clear,voice){
  const glyphs=new Map(),light=view==='light',gap=k==='cursive'?-2:6;
  const advance=ch=>ch===' '?37:(widths[k][ch]|| (k==='cursive'?100:90))+gap;
  let i=0,top=0;
  const tracks=lines.map(line=>{
   let x=0,ascent=0,descent=0;
   const chars=[];
   for(const ch of line){
    if(ch===' '){x+=37;continue}
    const f=voice[i++]||{weight:0,pitch:0,beat:0,gap:0,accent:0};
    const sx=1+f.weight*.24,sy=1+f.pitch*.4,tilt=-f.accent*9;
    const dx=advance(ch)*sx,dy=98*(1-sy)-f.accent*6+f.beat*7;
    if(x)x+=f.gap*65;else top+=f.gap*35;
    ascent=Math.max(ascent,-dy);descent=Math.max(descent,dy+118*(sy-1));
    chars.push({ch,f,x,dy,sx,sy,tilt});
    x+=dx+f.beat*15;
   }
   const y=top+15+ascent;
   top+=126+ascent+descent;
   return {chars,y,x};
  });
  const width=Math.max(...tracks.map(r=>r.x))+68,height=top+22;
  let body='',defs='';
  for(const ch of new Set(lines.join(''))){
   if(ch===' ')continue;
   const name=k+'-'+(ch==="'"?'apostrophe':ch);
   let paths='';
   if(!/[A-Z]/.test(ch))paths=numeral(k,ch,light);
   else{
    if(!light)paths=document.getElementById('body-'+name).outerHTML;
    for(let i=1;;i++){
     const glyph=document.getElementById('ink-'+name+'-'+i);
     if(!glyph)break;
     paths+=glyph.outerHTML;
    }
   }
   const id='glyph-'+name;
   defs+='<g id="'+id+'" color="#635366">'+paths+'</g>';
   glyphs.set(ch,'<use href="#'+id+'" xlink:href="#'+id+'"/>');
  }
  let slot=0;
  for(const row of tracks){
   for(const {ch,f,x,dy,sx,sy,tilt} of row.chars){
    const pos=(width-row.x)/2+x;
    const boosted=f.accent>.08?'<use href="#glyph-'+k+'-'+(ch==="'"?'apostrophe':ch)+'" xlink:href="#glyph-'+k+'-'+(ch==="'"?'apostrophe':ch)+'" transform="translate(0 '+(-1.8*f.accent)+')" opacity=".83"/>':'';
    body+='<g data-i="'+(slot++)+'" data-part="glyph" transform="translate('+pos+' '+(row.y+dy)+') scale('+sx+' '+sy+') skewX('+tilt+')">'+boosted+glyphs.get(ch)+'</g>';
   }
  }
  return scene(label(k)+' · '+lines.join(' '),width,height,'<defs>'+defs+'</defs>'+backing(clear,'#07080d')+body);
 }
 function draw(k,text,t,n,view,clear=false,voice=[]){
  const lines=wrap(text);
  return isSilver(k)?silver(k,lines,view,clear,voice):joined(k,lines,t,n,view,clear,voice);
 }
 return {isSilver,label,draw,wrap};
})();
