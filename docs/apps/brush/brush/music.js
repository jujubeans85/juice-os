// Full songs stay separate from the voice recorder. Playback time is the only animation clock.
const Music=(()=>{
 'use strict';
 const $=id=>document.getElementById('mu-'+id);
 const audio=$('audio'),canvas=$('art'),style=$('font'),title=$('title');
 const motion=$('motion');
 const modes=Array.from(document.querySelectorAll('[data-music]'));
 let api,current,engine,url='',mode='notes',active=false,first=true,loading=false,saving=false;
 let loadID=0,faceID=0,score,waiting,raf=0,last=-1,changing=false,typing=0,manual=false;
 const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
 const tick=()=>Math.max(0,MusicArt.indexAt(current.data,audio.currentTime));
 const pause=()=>{audio.pause();cancelAnimationFrame(raf)};
 const canSave=()=>!!current&&!loading&&!saving&&!changing;
 const clean=text=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[‘’]/g,"'").replace(/[–—]/g,'-').toUpperCase().replace(/[^A-Z0-9 '.,!?-]/g,' ').replace(/\s+/g,' ').trim();
 function msg(value){
  $('status').textContent=value;
  if(!current)$('wait').textContent=value;
 }
 function state(){
  const invalid=!current||loading;
  for(const key of ['prev','next','play','expand'])$(key).disabled=invalid;
  for(const key of ['studio','passage','clip'])$(key).disabled=!canSave();
  for(let b of modes){b.disabled=invalid;b.setAttribute('aria-pressed',String(mode===b.dataset.music))}
  style.disabled=title.disabled=motion.disabled=invalid;
  $('demo').disabled=loading;
  title.hidden=mode!=='song';
  const info=mode==='song'?title.value.length.toLocaleString('en-AU')+' / 30,000 characters. '+
   (score?.cues?.length>1?score.cues.length+' timed lines. Adjust timing in Studio. ':'Paste lyrics above, one line per cue. '):
   mode==='weave'?'The last seven notes overlap as you play. ':'Each mark follows the strongest pitch in a passage. ';
  $('hint').textContent=info+(style.value==='mine'?'Missing sketches use Orange chisel.':mode==='notes'?'Tap the picture to play or pause.':'');
  api.musicReady();
 }
 // A cue is rasterised once, then shared by the stage and both exports.
 // Keep only a few tiles on an iPad, even for a full set of lyrics.
 function makeScore(kind,font,text,duration){
  const cues=kind==='song'?Captions.score(text,duration):[];
  const buffer=new Map();
  const index=t=>cues.length?Math.max(0,Captions.at(cues,t)):0;
  function get(j){
   const word=kind==='song'?clean(cues[j]?.text||''):'';
   if(!buffer.has(word)){
    const entry={};
    entry.ready=(kind==='song'&&!word?Promise.resolve({}):MusicArt.face(font,word)).then(value=>entry.tiles=value);
    buffer.set(word,entry);
    if(buffer.size>4){
     const key=buffer.keys().next().value,old=buffer.get(key);
     buffer.delete(key);
     // Let WebKit reclaim a long lyric sheet promptly, even with slow GC.
     old.ready.then(x=>{if(x.title)x.title.width=x.title.height=1}).catch(()=>{});
    }
   }else{
    const recent=buffer.get(word);buffer.delete(word);buffer.set(word,recent);
   }
   return buffer.get(word);
  }
  function read(t){
   const i=index(t),entry=get(i);
   if(entry.tiles&&i+1<cues.length)get(i+1).ready.catch(()=>{});
   return entry;
  }
  return {read,cues,kind};
 }
 function stageTime(){
  const d=current.data;
  if(!first)return audio.currentTime;
  if(mode==='song'&&score?.cues?.length>1)return 0;
  const i=Math.floor(.76*(d.ticks.length-1)),b=d.ticks[i];
  return b.time+.45*((d.ticks[i+1]?.time??d.duration)-b.time);
 }
 function paint(force=true){
  if(!engine||!active||!score||loading||changing)return;
  const t=audio.currentTime,d=current.data,f=Math.floor(t*24);
  if(!force&&last===f)return;
  last=f;
  const index=MusicArt.indexAt(d,t),pos=first?Math.floor(.76*(d.ticks.length-1)):Math.max(0,index);
  const b=d.ticks[pos],at=stageTime(),entry=score.read(at);
  if(entry.tiles){
   engine.setFace(entry.tiles);
   engine.frame(at,mode,first,motion.value);
  }else if(waiting!==entry){
   waiting=entry;
   entry.ready.then(()=>{if(waiting===entry){waiting=null;paint()}})
    .catch(()=>{if(waiting===entry)msg('This line could not load. Try a different lettering style.')});
  }
  $('count').textContent=first?d.ticks.length+' marks · '+time(Math.round(d.duration)):(index+1)+' / '+d.ticks.length+' · '+time(t);
  $('note').textContent=first?(motion.value==='ring'?'Full circle':'Full score'):(index<0?'…':b.note.replace('#','♯'));
  $('prev').disabled=loading||first||index<1;
  $('next').disabled=loading||(!first&&index>=d.ticks.length-1);
 }
 function animate(){
  if(!active||audio.paused)return;
  paint(false);raf=requestAnimationFrame(animate);
 }
 function step(delta){
  if(!current||loading)return;
  pause();
  const list=current.data.ticks;
  const i=Math.min(list.length-1,Math.max(0,(first?-1:MusicArt.indexAt(current.data,audio.currentTime))+delta));
  const mark=list[i].time,end=list[i+1]?.time??current.data.duration;
  first=false;
  audio.currentTime=mark+Math.min(.65,(end-mark)*.37);
  paint();
 }
 function play(){
  if(!current||loading)return;
  if(!audio.paused){pause();return}
  if(audio.ended||audio.currentTime>=current.data.duration-.025)audio.currentTime=0;
  audio.play().catch(()=>msg('Tap play on the audio bar. If it stays silent, open the Music link in Safari.'));
 }
 function playback(){
  $('play').lastElementChild.textContent=audio.paused?'Play music':'Pause';
  if(audio.paused){cancelAnimationFrame(raf);paint();return}
  if(loading||!active){pause();return}
  first=false;cancelAnimationFrame(raf);paint();animate();
 }
 function heading(){
  return title.value.trim()||'MUSIC';
 }
 async function lettering(){
  if(!current||loading)return;
  const key=++faceID;
  changing=true;state();
  try{
   const next=makeScore(mode,style.value,heading(),current.data.duration);
   await next.read(first?0:audio.currentTime).ready;
   if(key!==faceID)return;
   score=next;waiting=null;
  }catch(e){
   if(key===faceID){
    style.value='loop';mode='notes';score=makeScore(mode,style.value,'',current.data.duration);
    msg('This lettering could not load. Using Slipstream.');
   }
  }finally{if(key===faceID){changing=false;state();paint()}}
 }
 async function load(file){
  const id=++loadID;
  pause();loading=true;changing=false;faceID++;clearTimeout(typing);state();
  msg(file?'Reading audio on this device…':'Preparing a short instrumental demo…');
  try{
   await new Promise(ok=>setTimeout(ok,24));
   const raw=file?await Capture.decode(file):musicDemo();
   if(raw.pcm.length/raw.rate<.95||raw.pcm.length/raw.rate>600.1)throw Error('Choose a track between 1 second and 10 minutes.');
   if(id!==loadID)return;
   const data=await MusicAnalysis.analyse(raw.pcm,raw.rate,
    n=>{if(id===loadID)msg('Drawing notes · '+Math.floor(n*100)+'%')},()=>id!==loadID);
   if(id!==loadID)return;
   const name=file?file.name.replace(/\.[^.]+$/,'').replaceAll('_',' '):'Afterglow';
   const word=manual&&title.value.trim()?title.value:(clean(name)||'MUSIC');
   await MusicArt.init();
   const next=makeScore(mode,style.value,word,data.duration);
   await next.read(0).ready;
   if(id!==loadID)return;
   const instance=MusicArt.create(data,canvas);
   if(engine)engine.release();
   engine=instance;score=next;waiting=null;
   current={data,name,pcm:raw.pcm,rate:raw.rate,blob:raw.blob};
   first=true;last=-1;
   $('name').textContent=name+(file?'':' · Demo');
   title.value=word;
   const old=url;url=URL.createObjectURL(raw.blob);
   audio.src=url;audio.load();
   if(old)URL.revokeObjectURL(old);
   $('wait').hidden=true;canvas.hidden=false;
   msg(data.ticks.length+' marks ready. Press play to start.');
  }catch(e){
   if(id===loadID)msg((e.message||'Could not draw this track.')+(current?' The previous track is still loaded.':' Choose another track or load the demo.'));
  }finally{
   if(id===loadID){loading=false;state();paint()}
  }
 }
 function expand(on){
  document.body.classList.toggle('mu-zoom',on);
  $('expand').setAttribute('aria-pressed',String(on));
  $('expand').setAttribute('aria-label',on?'Exit full view':'Expand music artwork');
 }
 function passage(full){
  if(!canSave())return;
  pause();
  const {data,rate,pcm,blob}=current;
  const start=full?0:Math.min(Math.max(0,audio.currentTime),Math.max(0,data.duration-12));
  const end=full?data.duration:Math.min(data.duration,start+12);
  const marks=data.ticks.filter((b,i)=>b.time<end&&(data.ticks[i+1]?.time??data.duration)>start);
  const text=mode!=='song'?marks.map(b=>b.note[0]).join('')||data.ticks[tick()].note[0]:
   full?heading():score.cues.filter(c=>c.start<end&&c.end>start).map(c=>c.text).join('\n')||heading();
  const raw=full?{rate,pcm,blob,music:{data,variant:motion.value}}:{rate,pcm:pcm.slice(Math.floor(start*rate),Math.floor(end*rate))};
  try{api.musicTake(text,style.value,raw,full,full&&mode!=='song'?marks.map(b=>b.time):undefined)}
  catch(e){msg('Try a louder passage. '+e.message)}
 }
 function clip(){
  if(!canSave())return;
  pause();
  const {data,blob,name}=current,track=score,variant=motion.value;
  Clip.open({
   duration:data.duration,position:audio.currentTime,name,audio:blob,download:api.download,
   async create(output){
    output.width=output.height=960;
    const image=MusicArt.create(data,output);
    return {
     async render(t){
      const cue=track.read(t);
      image.setFace(cue.tiles||await cue.ready);
      image.frame(t,track.kind,false,variant);
     },
     release(){image.release()}
    };
   }
  });
 }
 async function save(){
  if(!canSave())return;
  pause();saving=true;state();
  let image,output;
  try{
   const t=stageTime(),track=score,variant=motion.value,cover=first;
   const filename=(clean(heading()).slice(0,36).replace(/[^A-Z0-9]+/g,'-')||'Music')+'-'+(first?'cover':Math.round(100*t)) +'.png';
   output=document.createElement('canvas');
   output.width=output.height=3000;
   image=MusicArt.create(current.data,output);
   image.setFace(await track.read(t).ready);image.frame(t,track.kind,cover,variant);
   const blob=await new Promise((ok,no)=>output.toBlob(file=>file?ok(file):no(Error('PNG unavailable.')),'image/png'));
   api.download(blob,filename);api.notify('PNG ready · 3000 × 3000');
  }catch{
   const file=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
   if(file){api.download(file,'Music-frame.png');api.notify('Saved at screen resolution.')}
   else api.notify('No image available. Try saving in Safari.');
  }finally{
   image?.release();if(output)output.width=output.height=1;
   saving=false;state();
  }
 }
 function init(){
  style.innerHTML=document.getElementById('font-choice').innerHTML;
  style.value='loop';
  style.onchange=lettering;
  motion.onchange=()=>{canvas.setAttribute('aria-label',motion.selectedOptions[0].textContent+' animated letter art');paint()};
  $('import').onclick=()=>$('file').click();
  $('file').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)load(f)};
  $('demo').onclick=()=>load(null);
  $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('play').onclick=canvas.onclick=play;
  $('studio').onclick=()=>passage(true);
  $('passage').onclick=()=>passage(false);
  $('clip').onclick=clip;
  $('expand').onclick=()=>expand(!document.body.classList.contains('mu-zoom'));
  title.oninput=()=>{manual=!!title.value.trim();faceID++;changing=true;state();clearTimeout(typing);typing=setTimeout(lettering,140)};
  for(let button of modes)button.onclick=()=>{mode=button.dataset.music;lettering()};
  audio.onplay=playback;audio.onpause=playback;audio.onended=playback;
  audio.onseeking=audio.onseeked=()=>{if(!loading&&current&&(audio.currentTime>.001||!first)){first=false;paint()}};
  audio.ontimeupdate=()=>{if(active&&!first)paint(false)};
  audio.onerror=()=>{if(current&&!loading)msg('Playback failed. Try a locally saved MP3, M4A or WAV.')};
  document.addEventListener('keydown',e=>{
   if(!active)return;
   if(e.key==='Escape')expand(false);
   if(e.key===' '&&e.target===document.body){e.preventDefault();play()}
  });
  window.addEventListener('pagehide',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  const panel=document.getElementById('music-panel');
  panel.ondragover=e=>e.preventDefault();
  panel.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])load(e.dataTransfer.files[0])};
 }
 let pending=false;
 function enter(bridge){
  active=true;
  if(!api){api=bridge;init()}
  if(!current&&!loading&&location.search==='?from=beeps'&&parent!==window){
   if(!pending){
    pending=true;
    const receive=e=>{
     if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='juice:audio')return;
     const bytes=e.data.bytes;
     if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>12000000)return;
     window.removeEventListener('message',receive);
     pending=false;
     load(new File([bytes],'Between Beeps.mp3',{type:'audio/mpeg'}));
    };
    window.addEventListener('message',receive);
    parent.postMessage({type:'juice:brush-ready'},location.origin);
    setTimeout(()=>{if(pending){pending=false;window.removeEventListener('message',receive);if(!current&&!loading)load(null)}},6000);
   }
  }else if(!current&&!loading)load(null);
  else if(!loading)lettering();
 }
 function leave(){active=false;pause();expand(false)}
 return {enter,leave,canSave,save,clip};
})();
