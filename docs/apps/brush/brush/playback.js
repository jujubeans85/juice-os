// The picture, the recipient card and the movie all sample the same cue clock.
// Keep only a handful of pages in memory, even for long subtitle files.
const Playback=(()=>{
 'use strict';
 const ns='http://www.w3.org/2000/svg';
 function levels(data,duration){
  if(!data)return [];
  const samples=Array(Math.max(2,Math.ceil(duration*25))).fill(0);
  for(const f of data.active){
   const i=Math.max(0,Math.min(samples.length-1,Math.floor(f.at*25)));
   samples[i]=Math.max(samples[i],Math.max(0,Math.min(100,Math.round(100*((f.db-data.gate)/(data.hi-data.gate||1)*.75+f.emphasis*.23)))));
  }
  return samples.map(n=>n/100);
 }
 function normalise(s,k){
  const value=s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').toUpperCase();
  return (['mine','chisel','hand'].includes(k)?Array.from(value,c=>Hand.chars.includes(c)?c:' ').join(''):value.replace(/[^A-Z0-9 '.,!?-]/g,' ')).replace(/\s+/g,' ').trim();
 }
 function make({rows,duration,sound,audio,style,subtitles,font,seed,layer,entries,interlock,colour,power,routes,manual,schedule,background,music}){
  const cache=new Map(),hand=['mine','chisel','hand'].includes(font);
  async function compose(index){
   const row=rows[index],text=normalise(row.text,font),d=row.end-row.start;
   if(hand&&text)await Hand.prepare(font,text,seed,entries);
   const segment=sound?BrushSound.section(sound,row.start,row.end):null;
   const times=manual?.[index]||(segment&&text&&BrushSound.heldFinish(segment,text))||null;
   const rhythm=schedule(text||' ',segment,times,d);
   if(row.marks?.length===text.length){
    rhythm.timings=row.marks.map((t,i)=>({start:t,end:Math.min(d,t+Math.min(.55,.83*((row.marks[i+1]??d)-t)))}));
   }
   const options={style,duration:d,offset:row.start,levels:levels(segment,d)};
   const profile=segment&&text?BrushSound.project(segment,text,power,routes,times):[];
   function draw(which=layer,transparent=false,original=false){
    if(!text)return '<svg xmlns="'+ns+'" viewBox="0 0 1600 900" width="1600" height="900"><title>Subtitle</title></svg>';
    const v=original?[]:profile,clear=!!background||!!music||transparent;
    if(which==='joins'&&!Ink.styles.some(s=>s.id===font))which='art';
    let svg=hand?Hand.draw(font,text,seed,which,clear,v,entries,colour):
       Lettering.draw(font,text,interlock,seed,which,clear,v);
    if(background&&!transparent){
     const box=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
     const [x,y,w,h]=box;
     // Single posters keep their original proportions. Photo-backed sequences
     // share one fixed matte so changing lyrics never resize the photograph.
     if(rows.length>1){
      svg=svg.replace(/^<svg[^>]+>/,tag=>tag.replace(/ width="[^"]+"/,' width="1520"').replace(/ height="[^"]+"/,' height="822"').replace('<svg ','<svg x="40" y="39" '));
      svg='<svg xmlns="'+ns+'" width="1600" height="900" viewBox="0 0 1600 900"><title>Lettering</title><image width="1600" height="900" href="'+background+'"/>'+svg+'</svg>';
     }else svg=svg.replace('</title>','</title><image xmlns:xlink="http://www.w3.org/1999/xlink" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" xlink:href="'+background+'"/>');
    }
    return svg;
   }
   const svg=draw(),clear=background?draw(layer,true):svg;
   return {...rhythm,svg,clear,draw,options,text:text||row.text,layer,raw:row.text,index};
  }
  function page(i){
   if(!cache.has(i)){
    if(cache.size>=4)cache.delete(cache.keys().next().value);
    cache.set(i,compose(i));
   }
   return cache.get(i);
  }
  return {rows,duration,subtitles,music,background:(rows.length>1||music)?background:null,audio,font:Lettering.label(font),page};
 }
 function image(src){
  const img=new Image();
  return new Promise((ok,no)=>{
   img.onload=()=>ok(img);img.onerror=()=>no(Error('Could not render the lettering. Try another style.'));
   img.src=src;
  });
 }
 // SVG elements and their masks are sampled at each frame's exact timestamp.
 // Foreground only. The photo is decoded once, not embedded in every frame.
 function movie(seq,first,position,info={},download){
  const {duration,audio,rows,subtitles}=seq;
  return {duration,position,audio:info.sound===false?null:audio,download,
   name:rows[0].text.slice(0,35).replace(/[^\p{L}\p{N} _-]/gu,'').trim()||'Juice Brush',
   async create(canvas){
    const box=first.svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number),aspect=box[2]/box[3];
    const wide=rows.length>1||aspect>1.45,tall=rows.length===1&&aspect<.8;
    const w=canvas.width=seq.music?960:wide?1280:tall?720:960,h=canvas.height=seq.music?960:wide?720:tall?1280:960;
    const ctx=canvas.getContext('2d',{alpha:false});
    const backdrop=seq.music?document.createElement('canvas'):null;
    if(backdrop)backdrop.width=backdrop.height=w;
    const effect=backdrop?MusicArt.create(seq.music.data,backdrop):null;
    const host=document.createElement('div'),serializer=new XMLSerializer();
    const photo=seq.background?await image(seq.background):null;
    host.style.cssText='position:fixed;top:0;left:-14000px;visibility:hidden;pointer-events:none;width:'+w+'px;height:'+h+'px';
    host.setAttribute('aria-hidden','true');document.body.append(host);
    let prev=-1,draw,root,pw=0,ph=0,still=null,pulses=null;
    const tile=document.createElement('canvas');
    const font=n=>{ctx.font='600 '+n+'px -apple-system,BlinkMacSystemFont,Arial,sans-serif'};
    function write(str,y,n,color){
     font(n);ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(str,w/2,y,w*.92);
    }
    const note=info.caption||'',lines=[];
    font(29);
    if(note){
     let row='';
     for(const c of note){
      if(ctx.measureText(row+c).width>w*.88){lines.push(row);row=''}
      row+=c;
     }
     if(row)lines.push(row);
    }
    const top=info.to?80:16;
    const base=h-18-(info.from?54:0)-lines.length*37;
    const bottom=base-(subtitles?78:0);
    async function load(i){
     const p=await seq.page(i);
     draw=Animate.mount(host,photo||effect?p.clear:p.svg,p.timings,p.options);
     root=host.querySelector('svg');const bb=root.viewBox.baseVal;
     const ratio=effect?Math.min(w*.73/bb.width,Math.min(h*.58,bottom-top)/bb.height):Math.min((w-36)/bb.width,(bottom-top)/bb.height);
     pw=Math.max(1,Math.round(bb.width*ratio));ph=Math.max(1,Math.round(bb.height*ratio));
     root.setAttribute('width',pw);root.setAttribute('height',ph);
     // A single transparent Pulse row only changes scale and alpha. Cache
     // its paint once per cue and read the exact live animation transforms.
     pulses=null;still=null;
     if((photo||effect)&&p.options.style==='pulse'&&!root.querySelector('svg')){
      const nodes=root.querySelectorAll('[data-pulse]');
      if(nodes.length===3&&nodes[2].parentNode===root){
       draw(p.options.duration);
       const ink=await image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(serializer.serializeToString(root)));
       tile.width=pw;tile.height=ph;
       tile.getContext('2d').drawImage(ink,0,0,pw,ph);
       pulses=nodes;
      }
     }
     prev=i;
    }
    async function render(t){
     const i=Captions.at(rows,t),row=rows[i],show=Captions.active(row,t,duration);
     if(show&&i!==prev)await load(i);
     let ink=null;
     if(show){
      draw(Math.min(row.end,t)-row.start);
     }
     if(show&&!pulses){
      const xml=serializer.serializeToString(root);
      if(still?.xml===xml)ink=still.ink;
      else{
       ink=await image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml));
       still={xml,ink};
      }
     }
     ctx.fillStyle='#07080d';ctx.fillRect(0,0,w,h);
     if(effect){
      effect.frame(t,'song',false,seq.music.variant);
      ctx.drawImage(backdrop,0,0,w,h);
     }
     if(photo){
      ctx.save();
      if(effect){ctx.globalCompositeOperation='screen';ctx.globalAlpha=.33}
      ctx.drawImage(photo,0,0,w,h);ctx.restore();
     }
     if(show&&pulses){
      ctx.save();
      for(const node of pulses){
       const scale=node.transform.baseVal.getItem(0).matrix.a;
       ctx.globalAlpha=Number(node.getAttribute('opacity')??1);
       ctx.drawImage(tile,(w-pw*scale)/2,(top+bottom-ph*scale)/2,pw*scale,ph*scale);
      }
      ctx.restore();
     }else if(ink)ctx.drawImage(ink,(w-pw)/2,top+(bottom-top-ph)/2,pw,ph);
     if(info.to)write('For '+info.to,46,36,'#d5ff70');
     if(subtitles&&show){
      const size=wide?42:35;font(size);
      const len=Math.min(w*.92,ctx.measureText(row.text).width)+40;
      ctx.fillStyle='rgba(6,7,13,.87)';ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect((w-len)/2,base-69,len,65,14);else ctx.rect((w-len)/2,base-69,len,65);
      ctx.fill();write(row.text,base-35,size,'#ffffff');
     }
     lines.forEach((s,k)=>write(s,base+k*37+16,29,'#f4f6fd'));
     if(info.from)write('— '+info.from,h-43,29,'#c3c5d0');
    }
    return {render,release(){effect?.release();if(backdrop)backdrop.width=backdrop.height=1;tile.width=tile.height=1;host.remove();pulses=still=root=draw=null}};
   }
  };
 }
 return {make,normalise,movie};
})();
