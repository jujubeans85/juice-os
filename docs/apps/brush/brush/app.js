/* Juice Brush. One immutable rendering per edit serves playback, the recipient and every wall pass. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
const field=$('phrase'),font=$('font-choice'),amount=$('amount'),lock=$('lock'),ink=$('ink'),
 routes=all('#routes button'),tabs=all('[data-tab]'),modes=all('[data-view]'),record=$('record'),
 dictate=$('dictate'),play=$('play'),slider=$('seek'),wave=$('wave'),audio=new Audio(),poster=$('poster');
const pressed=(e,b)=>e.setAttribute('aria-pressed',String(!!b)),down=e=>e.getAttribute('aria-pressed')==='true';
const toggle=e=>{pressed(e,!down(e));return down(e)};
const status=m=>$('status').textContent=m,uri=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);
const label=(e,s)=>e.setAttribute('aria-label',s),time=t=>t<60?Number(t||0).toFixed(2)+' s':Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const motion=$('motion'),showCC=$('cc-show');
for(const item of Animate.styles)motion.add(new Option(item.label,item.id));
let resumeOnRender=false,sequence=null,sheet=null,current=-1,wanted=-1,prefer='',captionChoice=null,holdTime=0;
const captioned=()=>captionChoice??(!sheet?.[0]?.marks&&(field.value.trim().includes('\n')||field.value.trim().length>32));
const atTime=()=>Number(slider.value)||0;
const sample=()=>BrushSound.readPCM(Uint8Array.from(atob(SYNTHETIC),c=>c.charCodeAt(0)).buffer);
const handwritten=k=>['mine','chisel','hand'].includes(k),connected=k=>Ink.styles.some(s=>s.id===k);
const storage='juice-voice-brush-v2';
let take=null,previous=null,seed=0,view='art',page='studio',cues=null,bg=null,back=null;
let recording=null,importing=0,live=[],job=0,frame=null,drawID=0,url='',timer=0,tick=0,running=false;
let wallStarted=false,playID=0,silentStart=0,paint=()=>{},pending=0;
const busy=()=>!!(recording||importing);
function notify(m){
 $('toast').textContent=m;$('toast').hidden=false;clearTimeout(timer);
 timer=setTimeout(()=>$('toast').hidden=true,4200);
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),120000);
}
function normalise(){
 const source=field.value.trim(),first=source.slice(0,64);
 const visible=Playback.normalise(first,font.value);
 $('limit').textContent=!visible&&source?'Use subtitles to show other scripts':'New line = new cue';
 $('count').value=field.value.length.toLocaleString('en-AU')+' / 30,000';
 return visible;
}
const memory=()=>({music:musicLayer.value,text:field.value,take,cues,sheet,prefer,captionChoice,font:font.value,seed,ink:ink.value,view,lock:lock.value,amount:amount.value,routes:routes.map(down)});
function remember(){previous=memory();$('undo').hidden=false}
function persist(){
 if(busy())return;
 const {take:clip,cues:starts,...options}=memory();
 try{localStorage.setItem(storage,JSON.stringify({...options,demo:!!clip?.demo}))}catch{}
}
function options(s){
 field.value=String(s.text??'').slice(0,Captions.MAX);
 musicLayer.value=['helix','ring','sky'].includes(s.music)?s.music:'off';
 prefer=Animate.styles.some(i=>i.id===s.prefer)?s.prefer:'';
 captionChoice=typeof s.captionChoice==='boolean'?s.captionChoice:null;
 sheet=Array.isArray(s.sheet)&&s.sheet.every((v,i)=>typeof v?.text==='string'&&Number.isFinite(v.start)&&Number.isFinite(v.end)&&v.start>=(s.sheet[i-1]?.end||0)&&v.end>v.start)?s.sheet:null;
 seed=Number(s.seed)>>>0;
 font.value=Array.from(font.options).some(o=>o.value===s.font)?s.font:'blast';
 view=['joins','light'].includes(s.view)?s.view:'art';
 ink.value=/^#[0-9a-f]{6}$/i.test(s.ink)?s.ink:font.value==='hand'?'#f2efe7':'#fd9613';
 amount.value=s.amount??70;lock.value=s.lock??82;routes.forEach((e,i)=>pressed(e,s.routes?.[i]!==false));
}
function pack(raw,name,demo=false,a=0,b=raw.pcm.length/raw.rate){
 const rate=raw.rate,pcm=raw.pcm.subarray(Math.round(a*rate),Math.round(b*rate));
 const data=BrushSound.analyse(pcm,rate);
 return {data,name,raw,a,b,demo,blob:(!a&&pcm.length===raw.pcm.length&&raw.blob)||new Blob([BrushSound.wav(pcm,rate)],{type:'audio/wav'})};
}
function restore(){
 let state=null;
 try{
  state=JSON.parse(localStorage.getItem(storage));
  if(!state){
   const classic=JSON.parse(localStorage.getItem('font-juice-state-v2'));
   if(classic?.text)state={text:classic.text,seed:classic.seed,font:classic.dataset==='original'?'hand':'chisel',
    ink:classic.color&&parseInt(classic.color.slice(1),16)>0x404040?classic.color:null};
  }
 }catch{}
 if(!state)state={text:'JUICE J',demo:true};
 options(state);put(state.demo?pack(sample(),'Synthetic demo',true):null,null,sheet);
 if(!state.demo)status('Restored the lettering. Add a take or play a silent animation.');
}
function schedule(text,sound,custom,span){
 if(!text.trim())return {timings:[{start:0,end:span}],duration:span,starts:[],words:[]};
 const words=text.split(' '),n=text.replaceAll(' ','').length;
 const duration=span;
 const points=sound?BrushSound.project(sound,text,1,undefined,custom).map(v=>v.at):[];
 const end=sound?Math.min(duration,sound.active.at(-1).at+.044):duration-Math.min(.18,.12*duration);
 const start=sound?Math.max(0,sound.active[0].at-.025):Math.min(.05,duration*.04);
 const auto=Array.from({length:n+1},(_,i)=>{
  const w=i/n;
  if(!i)return start;if(i===n)return end;
  const a=points[i-1],b=points[i],p=points.length?(b-a>.24?b-.095:(a+b)/2):start+w*(end-start);
  return .97*Math.max(start,Math.min(end,p))+.03*(start+w*(end-start));
 });
 const index=[];let count=0;
 for(const word of words){index.push(count);count+=word.length}
 const starts=custom?.length===words.length?custom.slice():index.map(i=>auto[i]);
 const timings=[];
 for(let j=0;j<words.length;j++){
  const l=index[j],r=index[j+1]??n,t=starts[j],finish=starts[j+1]??(custom?duration:end);
  const project=i=>t+(auto[r]-auto[l]>1e-6?(auto[i]-auto[l])/(auto[r]-auto[l]):(i-l)/(r-l))*(finish-t);
  for(let i=l;i<r;i++){
   const a=project(i),b=project(i+1),pause=points[i+1]-points[i]>.24;
   timings.push({start:a,end:a+(b-a)*(pause?.36:.98)});
  }
 }
 return {timings,duration,starts,words};
}
function photo(w,h){
 const key=[w,h].join('/');
 if(back?.key!==key){
  const c=document.createElement('canvas'),r=1900/Math.max(w,h);
  c.width=Math.max(1,Math.round(w*r));c.height=Math.max(1,Math.round(h*r));
  bg.draw(c.getContext('2d'),{color:'#07080d',transparent:false});
  back={key,src:c.toDataURL('image/jpeg',.92)};c.width=c.height=1;
 }
 return back.src;
}
const musicLayer=$('music-layer'),stage=$('sound-stage');
const analysed=new WeakMap();
let effect=null,staged=null,stageAt=-1;
async function backdrop(clip){
 if(!clip||musicLayer.value==='off'||clip.data.duration<.95)return null;
 const variant=musicLayer.value;
 if(!analysed.has(clip)){
  if(clip.raw.music&&clip.a===0&&clip.raw.pcm.length===Math.round(clip.b*clip.raw.rate)){
   analysed.set(clip,Promise.resolve(clip.raw.music.data));
  }else{
   const {rate,pcm}=clip.raw;
   status('Reading the music layer…');
   const task=MusicAnalysis.analyse(pcm.subarray(Math.round(clip.a*rate),Math.round(clip.b*rate)),rate,()=>{},()=>take!==clip);
   analysed.set(clip,task);
   task.then(()=>{if(take===clip)status('Music layer ready. Press play to see it move.')},()=>analysed.delete(clip));
  }
 }
 const [data]=await Promise.all([analysed.get(clip),MusicArt.init()]);
 return {data,variant};
}
function setBackdrop(seq){
 const data=seq.music?.data;
 if(staged!==data){
  effect?.release();effect=null;
  stage.width=stage.height=data?840:1;
  staged=data;
  if(data)effect=MusicArt.create(data,stage);
 }
 stage.hidden=!data;stageAt=-1;
 $('work').classList.toggle('layered',!!data);
 $('matte').hidden=!seq.background;
 $('matte').style.backgroundImage=seq.background?'url("'+seq.background+'")':'';
}
function drawBackdrop(t,cover=false){
 if(!effect||!sequence?.music)return;
 const at=cover?-2:Math.floor(t*24);
 if(stageAt===at)return;
 stageAt=at;
 const d=sequence.duration;
 effect.frame(cover?.76*d:t,'song',cover,sequence.music.variant);
}
function controls(){
 const stop=busy(),invalid=!frame||stop;
 for(const el of [...tabs,$('demo'),$('import'),dictate,$('reset-time'),$('undo'),$('more')])el.disabled=stop;
 for(const el of [slider,play,$('save'),$('save-clip'),$('timing'),$('cc-list'),$('cc-edit'),$('cc-srt')])el.disabled=invalid;
 $('cc-load').disabled=stop;
 motion.disabled=stop;
 if(page==='music')$('save').disabled=!Music.canSave();
 $('undo').hidden=!previous||stop;
 $('clear-audio').disabled=stop||!(take||previous?.take);
 $('erase').disabled=stop||!field.value;
 $('compare').disabled=invalid||!take;
 $('record').disabled=!!importing;
}
function refresh(){
 controls();
 if(page==='message')Dispatch.refresh();
 if(page==='wall'&&wallStarted)Wall.refresh();
 if(page==='sketch')Sketch.refresh();
}
function queue(){
 resumeOnRender=false;pause();sequence=null;frame=null;current=wanted=-1;drawID++;cancelAnimationFrame(pending);controls();
 pending=requestAnimationFrame(render);
}
async function render(){
 const ticket=++drawID;
 try{
  $('layer-controls').hidden=!take||take.data.duration<.95;
  normalise();const text=field.value.trim(),k=font.value,s=seed,hand=handwritten(k),join=connected(k),personal=k==='mine';
  const entries=Sketch.entries(),colour=ink.value,interlock=lock.value/100;
  if(!join&&view==='joins')view='art';
  const layer=view;
  $('joining').hidden=!join;$('locknum').value=lock.value+'%';$('remix').hidden=Lettering.isSilver(k);
  ink.parentElement.hidden=!hand||personal;
  modes.forEach(b=>{b.hidden=b.dataset.view==='joins'&&!join;pressed(b,b.dataset.view===view)});
  all('#font-strip button').forEach(e=>pressed(e,e.dataset.style===k));
  $('poster-title').textContent=Lettering.label(k);
  amount.disabled=!take||!routes.some(down);$('amountnum').value=(amount.disabled?0:amount.value)+'%';
  field.classList.toggle('multiline',field.value.length>23||field.value.includes('\n'));
  $('coverage').hidden=!personal;
  if(personal){
   const miss=Hand.missing(Playback.normalise(text,k),entries);
   const canAdd=miss.some(c=>/[A-Z0-9]/.test(c));
   $('coverage').textContent=miss.length?'Orange chisel fills '+miss.join(' ')+'.'+(canAdd?' Add letters or joins in Sketches.':''):'All letters from your sketchbook.';
  }
  if(!take||!text)pressed($('compare'),false);
  const compare=down($('compare'));
  poster.classList.toggle('compare',compare);poster.classList.toggle('long',text.length>12||text.includes('\n'));
  $('plain').hidden=$('withvoice').hidden=!compare;
  if(!compare)$('base').removeAttribute('src');
  persist();
  if(!text){
   setBackdrop({});frame=null;paint=()=>{};$('art').replaceChildren();$('cues').replaceChildren();
   $('cc-nav').hidden=$('subline').hidden=true;$('art').style.backgroundImage='';
   $('work').classList.remove('has-cc');$('art').classList.remove('in-gap');
   setTiming(false);scrub(0,false);refresh();return;
  }
  const rows=sheet||Captions.score(text,take?.data.duration);
  const duration=take?.data.duration||(sheet?.length?Math.max(sheet.at(-1).end,sheet[0].duration||0):rows.at(-1).end);
  motion.value=prefer||((duration>15||rows.length>1)?'pulse':'trace');
  showCC.checked=captioned();
  const setup={rows,duration,sound:take?.data,audio:take?.blob||null,style:motion.value,subtitles:showCC.checked,
    font:k,seed:s,layer,entries,interlock,colour,power:amount.value/100,routes:routes.map(down),manual:cues,schedule};
  try{setup.music=await backdrop(take)}
  catch(err){
   if(ticket!==drawID)return;
   musicLayer.value='off';notify('Music layer unavailable. '+err.message);
  }
  if(ticket!==drawID)return;
  const bgActive=bg&&$('backgroundSlot').value!=='-1';
  if(bgActive){
   let w=16,h=9;
   if(setup.music)w=h=1;
   else if(rows.length===1){
    const peek=await Playback.make(setup).page(0);if(ticket!==drawID)return;
    [, ,w,h]=peek.svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
   }
   setup.background=photo(w,h);
  }
  const seq=Playback.make(setup);
  const pos=Math.min(holdTime,duration),index=Captions.at(rows,pos);
  const first=await seq.page(index);
  if(ticket!==drawID)return;
  sequence=seq;slider.max=duration;
  $('cc-nav').hidden=rows.length<2&&!sheet&&!showCC.checked;
  $('cc-list').replaceChildren(...rows.map((v,i)=>new Option((i+1)+' / '+rows.length+'  ·  '+v.text,i)));
  $('work').classList.toggle('has-cc',seq.subtitles);
  setBackdrop(seq);
  wanted=index;
  display(first,pos,!pos);
  scrub(pos,false);refresh();meter();
  if(resumeOnRender&&page==='studio'){resumeOnRender=false;start()}
 }catch(e){
  if(ticket!==drawID)return;
  frame=null;$('art').replaceChildren();refresh();
  console.error(e);status('Could not draw this version. '+e.message);
 }
}
function display(part,t,posterOnly=false){
 const seq=sequence;
 current=part.index;
 const row=seq.rows[current];
 frame={...part,duration:seq.duration,audio:seq.audio,font:seq.font};
 $('cc-list').value=current;
 $('cc-prev').disabled=!current;$('cc-next').disabled=current===seq.rows.length-1;
 if(down($('compare')))$('base').src=uri(part.draw(frame.layer,false,true));
 const mounted=Animate.mount($('art'),seq.background||seq.music?part.clear:part.svg,part.timings,part.options);
 $('subline').textContent=row.text;
 paint=(seconds,posterFrame=false)=>{
  drawBackdrop(seconds,posterFrame);
  const visible=posterFrame||Captions.active(row,seconds,seq.duration);
  $('subline').hidden=!seq.subtitles||!visible;
  $('art').classList.toggle('in-gap',!visible);
  if(visible)mounted(posterFrame?row.end-row.start:Math.max(0,Math.min(row.end-row.start,seconds-row.start)));
 };
 paint(t,posterOnly);timingUI();
 if(current+1<seq.rows.length)seq.page(current+1).catch(()=>{});
}
function paintAt(t){
 if(!sequence)return;
 const seq=sequence,i=Captions.at(seq.rows,t);
 if(i===current){wanted=i;paint(t);return}
 if(i===wanted)return;
 wanted=i;
 seq.page(i).then(part=>{
  if(sequence===seq&&wanted===i)display(part,holdTime);
 }).catch(e=>{if(sequence===seq&&wanted===i){wanted=-1;pause();notify(e.message)}});
}
function openClip(info={}){
 if(!frame||!sequence||busy())return;
 pause();Clip.open(Playback.movie(sequence,frame,atTime(),info,download));
}
$('save-clip').onclick=()=>openClip();
motion.onchange=()=>{
 const resume=running;
 prefer=motion.value;queue();
 if(resume)resumeOnRender=true;
};
musicLayer.onchange=()=>{const resume=running;queue();resumeOnRender=resume};
showCC.onchange=()=>{captionChoice=showCC.checked;queue()};
function changePage(next){
 if(busy())return;
 if(page==='music'&&next!=='music')Music.leave();
 document.body.classList.toggle('in-music',next==='music');
 if(location.hash==='#music'||next==='music')try{history.replaceState(null,'',next==='music'?'#music':'#'+next)}catch{}
 $('toast').hidden=true;pause();page=next;zoom(false);$('desk').dataset.page=page;
 tabs.forEach(b=>{pressed(b,b.dataset.tab===page);$(b.dataset.tab+'-panel').hidden=b.dataset.tab!==page});
 if(page==='music')Music.enter(api);
 if(page==='wall'&&!wallStarted){wallStarted=true;Wall.init(api)}
 else refresh();
 window.scrollTo(0,0);meter();
}
function pick(k){
 font.value=k;
 if(k==='hand')ink.value='#f1eee3';if(k==='chisel')ink.value='#fd9613';
 if(page!=='studio')changePage('studio');
 queue();
}
const api={
 text:()=>frame?.text||'',font:()=>frame?.font||'',
 svg:(layer,clear)=>frame?.draw(layer,clear)||'',snapshot:()=>frame&&({text:frame.text,font:frame.font,
  svg:frame.svg,timings:frame.timings,duration:frame.duration,audio:frame.audio,sequence}),
 openClip,
 musicReady:controls,
 musicTake(text,style,clip,full=false,marks){
  if(busy())return;
  const part=pack(clip,full?'Full track':'Music passage');
  const notes=Captions.notes(text,marks,part.data.duration);
  remember();field.value=notes?notes.map(r=>r.text).join('\n'):text;font.value=style;view='art';captionChoice=null;musicLayer.value=clip.music?.variant||'off';
  put(part,null,notes);changePage('studio');status((full?'Full track':'Music passage')+' ready. Paste words or import subtitles. Undo restores the previous take.');
 },
 notify,download,pause,play:()=>play.click(),useFont:()=>pick('mine'),
 changed:()=>{if(font.value==='mine')queue()}
};
function zoom(on){
 document.body.classList.toggle('zoom',on);pressed($('expand'),on);label($('expand'),on?'Exit full view':'Expand artwork');
 if(on)setTiming(false);meter();
}
function setTiming(on){
 if(on&&document.body.classList.contains('zoom'))zoom(false);
 $('timingpanel').hidden=!on;pressed($('timing'),on);
 if(on)timingUI();
}
function timingUI(){
 if(!frame||$('timingpanel').hidden)return;
 $('trim').parentElement.hidden=!take;
 if(take){
  for(const [id,val] of [['cut-in',take.a],['cut-out',take.b]]){
   $(id).value=val.toFixed(2);$(id).max=(take.raw.pcm.length/take.raw.rate+.005).toFixed(2);
  }
 }
 const row=sequence.rows[current];
 $('cc-name').textContent='Line '+(current+1)+' of '+sequence.rows.length;
 $('cc-in').value=+row.start.toFixed(3);$('cc-out').value=+row.end.toFixed(3);
 const list=$('cues');const scroll=list.scrollLeft;list.replaceChildren();
 frame.words.forEach((word,j)=>{
  const cell=document.createElement('div'),btn=document.createElement('button'),input=document.createElement('input');
  btn.textContent=word;label(btn,'Set '+word+' to current time');input.type='number';input.step='.01';
  label(input,word+' start in seconds');input.value=(row.start+frame.starts[j]).toFixed(2);input.min=String(row.start);input.max=String(row.end);
  function move(to){
   if(!frame)return;
   to-=row.start;
   if(!Number.isFinite(to)||to<0||to<=(frame.starts[j-1]??-1)||to>=(frame.starts[j+1]??(row.end-row.start))){
    notify('Keep each start between its neighbours.');input.value=(row.start+frame.starts[j]).toFixed(2);return;
   }
   remember();const edited=frame.starts.slice();edited[j]=to;cues={...cues,[current]:edited};queue();
  }
  btn.onclick=()=>move(+slider.value);input.onchange=()=>move(input.valueAsNumber);
  cell.append(btn,input);list.append(cell);
 });
 list.scrollLeft=scroll;
}
$('trim').onclick=()=>{
 if(!take||busy())return;
 const a=$('cut-in').valueAsNumber,b=Math.min($('cut-out').valueAsNumber,take.raw.pcm.length/take.raw.rate);
 if(!(a>=0&&b>a+.12)){notify('Keep at least 0.12 seconds.');return}
 try{
  const next=pack(take.raw,take.name,take.demo,a,b);remember();put(next);notify('Take trimmed. Word starts recalculated.');
 }catch(e){notify(e.message)}
};
$('reset-time').onclick=()=>{if(busy())return;remember();put(take&&pack(take.raw,take.name,take.demo))};
function meter(){
 const ratio=Math.min(window.devicePixelRatio||1,2);
 const width=wave.clientWidth,height=wave.clientHeight;
 if(!width||!height)return;
 wave.width=width*ratio;wave.height=height*ratio;
 const c=wave.getContext('2d');c.scale(ratio,ratio);
 const data=recording?live:(take?.data.meter||[]),n=Math.max(1,data.length);
 const grad=c.createLinearGradient(0,0,width,0);
 grad.addColorStop(0,'#41e3dc');grad.addColorStop(.57,'#ceff72');grad.addColorStop(1,'#fff1ae');
 c.fillStyle=recording?'#ff8eaa':grad;
 if(!data.length){c.fillRect(0,height/2,width,1);return}
 const total=Math.min(n,Math.floor(width/3.1));
 for(let i=0;i<total;i++){
  const d=data.slice(Math.floor(i*n/total),Math.floor((i+1)*n/total));
  const a=Math.max(...d.map(f=>f.v))*(height-6);
  c.globalAlpha=a<2?.28:.97;
  const w=Math.max(1,width/total*.66);
  c.fillRect(i*width/total,(height-Math.max(a,2))/2,w,Math.max(a,2));
 }
 c.globalAlpha=1;
 if(!recording&&take?.data.mid){
  let start=true;c.beginPath();
  data.forEach((d,i)=>{
   if(!d.p){start=true;return}
   const x=(i+.5)*width/n,y=Math.min(height-3,Math.max(3,height*.5-Math.log2(d.p/take.data.mid)*height*.66));
   if(start)c.moveTo(x,y);else c.lineTo(x,y);start=false;
  });
  c.strokeStyle='#120f27';c.lineWidth=3.6;c.stroke();
  c.strokeStyle='#ff94bc';c.lineWidth=1.8;c.stroke();
 }
}
function scrub(t,draw=true){
 holdTime=t;
 const d=frame?.duration||take?.data.duration||0;
 slider.value=Math.min(t,d);$('needle').style.left=(d?Math.min(99.7,t*100/d):0)+'%';
 $('clock').textContent=d?(t>0&&t<d?time(t)+' / ':'')+time(d):'';
 if(draw&&frame)paintAt(t);
}
function pause(){
 playID++;running=false;audio.pause();cancelAnimationFrame(tick);
 $('playpath').setAttribute('d','M6 4v16l14-8Z');label(play,'Play animation');
}
function ended(){
 if(!running||!frame)return;
 pause();scrub(frame.duration);
 if(down($('loop')))start();
}
function update(){
 if(!running||!frame)return;
 const t=take?audio.currentTime:(performance.now()-silentStart)/1000;
 if(t>=frame.duration){ended();return}
 scrub(t);tick=requestAnimationFrame(update);
}
async function start(){
 if(!frame||busy())return;
 const id=++playID;
 const t=Number(slider.value)>=frame.duration-.003?0:Number(slider.value);
 running=true;$('playpath').setAttribute('d','M5 4h5v16H5ZM14 4h5v16h-5Z');label(play,'Pause animation');
 try{
  scrub(t);
  if(take){audio.currentTime=t;await audio.play()}
  else silentStart=performance.now()-t*1000;
  if(id===playID)update();
 }catch{
  if(id===playID){pause();notify('Audio playback unavailable here. Open in a browser or clear audio to play silently.')}
 }
}
audio.onended=ended;
play.onclick=()=>running?pause():start();
slider.oninput=()=>{
 if(!frame)return;
 const t=+slider.value;
 if(take){try{audio.currentTime=t}catch{}}
 else silentStart=performance.now()-t*1000;
 scrub(t);
};
$('loop').onclick=()=>toggle($('loop'));
$('timing').onclick=()=>setTiming(!down($('timing')));
function idle(){
 recording=null;importing=0;pressed(record,false);record.querySelector('span').textContent='Record';
 if(!take)musicLayer.value='off';
 $('source').textContent=take?.name||'Silent';
 const a=take?.data;
 $('analysis').textContent=a?[(a.mid?Math.round(a.mid)+' Hz median pitch':'No stable pitch'),a.pauses.length+' pauses',a.peaks.length+' peaks'].join(' · '):'Add a take to use voice effects.';
 meter();queue();
}
function put(next,starts=null,lines=null){
 pause();audio.removeAttribute('src');
 if(url)URL.revokeObjectURL(url);url='';
 take=next;cues=starts;sheet=lines;holdTime=0;
 if(take){url=URL.createObjectURL(take.blob);audio.src=url}
 else audio.load();
 idle();
}
function cancel(){
 job++;
 if(recording){recording.capture?.abort();if(recording.dictating)field.value=recording.before.text}
 idle();status('Cancelled. Your previous take is unchanged.');
}
function replaceWords(rec,words){
 const {before,a,b}=rec;
 if(!words)return before.text;
 if(before.take?.demo||!before.text.trim())return words;
 if(a===b)return before.text.trimEnd()+' '+words;
 return before.text.slice(0,a)+words+before.text.slice(b);
}
record.onclick=()=>{
 if(recording){
  if(!recording.started){cancel();return}
  record.disabled=true;status('Finishing the take…');recording.capture.stop();return;
 }
 if(importing)return;
 pause();
 const rec={before:memory(),dictating:dictate.checked&&Capture.hasSpeech,started:false,a:field.selectionStart,b:field.selectionEnd};
 const valid=()=>recording===rec;
 live=Array.from({length:112},()=>({v:0}));recording=rec;
 controls();pressed(record,true);record.querySelector('span').textContent='Cancel';
 $('source').textContent='Starting mic';$('clock').textContent='';status('Allow microphone access to begin.');
 rec.capture=Capture.begin({
  dictate:rec.dictating,
  ready(){
   if(!valid())return;
   rec.started=true;record.querySelector('span').textContent='Stop';$('source').textContent='Listening';
   status('Speak now. Tap Stop when done, up to 10 minutes.');
  },
  partial(words){
   if(valid()&&rec.dictating){field.value=replaceWords(rec,words);queue()}
  },
  chunk(rms,t){
   if(!valid())return;
   live.shift();live.push({v:Math.min(1,Math.sqrt(rms)*2.2)});
   $('clock').textContent=time(t);meter();
  },
  done(data){
   if(!valid())return;
   try{
    const next=pack(data,'Your voice'),words=(data.transcript||'').trim();
    if(rec.dictating)field.value=replaceWords(rec,words);
    previous=rec.before;put(next);
    status(rec.dictating&&!words?'No transcript came through. Edit the text or use keyboard dictation.':
      !field.value.trim()?'Take recorded. Type the words to draw.':'Take ready. Press play or try Compare.');
   }catch(e){if(rec.dictating)field.value=rec.before.text;idle();status(e.message)}
  },
  fail(message){
   if(!valid())return;
   if(rec.dictating)field.value=rec.before.text;
   idle();status(message);
  }
 });
};
dictate.onchange=()=>{
 if(dictate.checked&&!Capture.hasSpeech){
  dictate.checked=false;status('Use your keyboard mic to enter text here, then record the delivery.');field.focus();field.select();
 }
 $('privacy').hidden=!dictate.checked;
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file||busy())return;
 const id=++job;importing=id;pause();controls();status('Reading audio on this device…');
 try{
  const raw=await Capture.decode(file);if(importing!==id)return;
  const result=pack(raw,'Imported audio');
  const fits=sheet&&sheet.at(-1).end<=result.data.duration+.001;
  remember();put(result,null,fits?sheet:null);
  status(!fits&&previous.sheet?'The new track is shorter. Lines were retimed to fit. Undo restores the old timing.':'Full audio ready. Paste lyrics or import subtitles.');
 }catch(err){if(importing===id){idle();status(err.message||'Try a shorter recording.')}}
};
$('undo').onclick=()=>{
 if(!previous||busy())return;
 const back=previous;previous=null;options(back);put(back.take,back.cues,sheet);status('Previous version restored.');
};
$('clear-audio').onclick=()=>{previous=null;put(null);status('Audio cleared. Press play for the silent version.')};
$('demo').onclick=()=>{
 if(busy())return;
 remember();options({text:'JUICE J'});changePage('studio');put(pack(sample(),'Synthetic demo',true));
 status('Press play to hear the demo. Replace it with your own take.');
};
function leave(){if(busy())cancel();pause()}
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
 if(busy())cancel();else zoom(false);
});
function editText(){
 cues=null;
 if(sheet){
  const lines=Captions.split(field.value);
  if(lines.length===sheet.length&&!sheet[0]?.marks)sheet=sheet.map((r,i)=>r.text===lines[i]?r:{start:r.start,end:r.end,text:lines[i]});
  else{sheet=null;notify('Line count changed. Timing redistributed across the track.')}
 }

 if(recording)recording.dictating=false;
 if(take?.demo&&!busy())put(null);else queue();
 status(recording?'Recording. Your typed words will be kept.':take?'The same take shapes your new words.':'Press play or add a voice to shape the letters.');
}
field.oninput=e=>{if(!e.isComposing)editText()};
field.oncompositionend=editText;
field.onpaste=e=>{
 const words=e.clipboardData?.getData('text/plain');
 if(words&&words.length+field.value.length-(field.selectionEnd-field.selectionStart)>Captions.MAX){
  e.preventDefault();notify('Paste up to 30,000 characters. Your current words are unchanged.');
 }
};
field.onfocus=()=>{if(take?.demo&&field.value==='JUICE J')field.select()};
$('erase').onclick=()=>{if(!busy()){remember();field.value='';editText();field.focus()}};
function goLine(index){
 if(!sequence||!sequence.rows[index])return;
 const row=sequence.rows[index];pause();
 const pos=row.start;slider.value=pos;
 if(take)try{audio.currentTime=pos}catch{}
 scrub(pos);
 if(motion.value==='trace')sequence.page(index).then(()=>{if(index===current&&!running)paint(pos,true)});
}
$('cc-prev').onclick=()=>goLine(current-1);
$('cc-next').onclick=()=>goLine(current+1);
$('cc-list').onchange=event=>goLine(+event.target.value);
$('cc-edit').onclick=()=>{setTiming(!down($('timing')));if(down($('timing')))$('cc-timing').scrollIntoView({block:'nearest'})};
$('cc-srt').onclick=()=>{if(sequence)download(new Blob([Captions.srt(sequence.rows)],{type:'application/x-subrip;charset=utf-8'}),'Juice-Brush.srt')};
function setLine(a,b){
 if(!sequence||!frame)return;
 const rows=sequence.rows.slice(),i=current,row=rows[i],left=rows[i-1],right=rows[i+1];
 const dur=sequence.duration;
 if(Math.abs(b-dur)<.00051)b=dur;
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>dur||b<=a||a<=(left?.start??-1)||b>=(right?.end??Infinity)){
  notify('Keep the line in the track and between its neighbours.');timingUI();return;
 }
 remember();
 if(left&&(Math.abs(left.end-row.start)<.001||a<left.end))rows[i-1]={text:left.text,start:left.start,end:a};
 if(right&&(Math.abs(right.start-row.end)<.001||right.start<b))rows[i+1]={text:right.text,start:b,end:right.end};
 rows[i]={start:a,end:b,text:row.text};rows[0]={...rows[0],duration:dur};
 sheet=rows;cues=null;holdTime=a;queue();
}
$('cc-set').onclick=()=>setLine($('cc-in').valueAsNumber,$('cc-out').valueAsNumber);
$('cc-mark').onclick=()=>setLine(atTime(),$('cc-out').valueAsNumber);
$('cc-finish').onclick=()=>setLine($('cc-in').valueAsNumber,atTime());
$('cc-auto').onclick=()=>{remember();sheet=null;cues=null;queue()};
$('cc-load').onclick=()=>$('cc-file').click();
$('cc-file').onchange=async e=>{
 const file=e.target.files?.[0];e.target.value='';
 if(!file||busy())return;
 try{
  if(file.size>3*1024*1024)throw Error('Choose an SRT, VTT or text file up to 3 MB.');
  const parsed=Captions.parse(await file.text(),take?.demo?0:take?.data.duration);
  if(busy())return;
  remember();field.value=parsed.text;captionChoice=true;
  put(take?.demo?null:take,null,parsed.rows);
  status(parsed.rows?'Subtitle times loaded. Use Timing to adjust them.':'Lyrics spaced across the track. Use Timing to adjust the estimate.');
 }catch(err){notify(err.message||'Check the subtitle file and try again.')}
};

function tile(parent,k,large){
 const btn=document.createElement('button'),img=new Image(),name=Lettering.label(k);
 img.alt='';btn.dataset.style=k;btn.title=name;label(btn,name);pressed(btn,font.value===k);
 btn.append(img);if(large)btn.append(document.createTextNode(name));parent.append(btn);
 btn.onclick=()=>{if($('library').open)$('library').close();pick(k)};
 const entries=Sketch.entries(),own=Object.keys(entries).find(key=>key.length>1)||Object.keys(entries).join('').slice(0,5);
 if(k==='mine'&&!own){
  btn.textContent='+ Add sketches';btn.onclick=()=>{$('library').close();changePage('sketch')};return;
 }
 const text=large?((k==='mine'&&own)||normalise().replace(/[^A-Z0-9]/g,'').slice(0,6)||'JUICE'):'JAM';
 if(!handwritten(k))img.src=uri(Lettering.draw(k,text,.82,0,'art',true,[]));
 else Hand.prepare(k,text,0,entries).then(()=>{
  img.src=uri(Hand.draw(k,text,0,'art',true,[],entries));
 }).catch(()=>{img.alt=name});
}
$('browse').onclick=()=>{
 const grid=$('stylegrid');grid.replaceChildren();
 for(const o of font.options)tile(grid,o.value,true);
 $('library').showModal();
};
$('more').onclick=()=>$('tools').showModal();
all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
tabs.forEach(b=>b.onclick=()=>changePage(b.dataset.tab));
document.querySelector('.brand').onclick=e=>{e.preventDefault();changePage('studio')};
font.onchange=()=>pick(font.value);ink.oninput=amount.oninput=lock.oninput=queue;
$('remix').onclick=()=>{seed++;queue()};
$('compare').onclick=()=>{toggle($('compare'));queue()};
$('expand').onclick=()=>zoom(!down($('expand')));
modes.forEach(b=>b.onclick=()=>{view=b.dataset.view;queue()});
routes.forEach(b=>b.onclick=()=>{toggle(b);queue()});
window.addEventListener('resize',meter);
const dialog=$('saveart');
let links=[],revision=0;
function release(){for(const u of links)URL.revokeObjectURL(u);links=[]}
function offer(id,blob,name){
 const u=URL.createObjectURL(blob);
 links.push(u);$(id).href=u;$(id).download=name+'.'+id;$(id).hidden=false;
 return u;
}
async function exportArt(){
 if(!frame)return;
 const id=++revision;
 release();
 const clear=$('transparent').checked,svg=clear?frame.draw(frame.layer,true):frame.svg;
 const title=(frame.text.replace(/[^A-Z0-9]+/g,'-').slice(0,50)||'Art')+'-'+frame.font.replaceAll(' ','-')+'-'+frame.layer+(clear?'-clear':'');
 const src=offer('svg',new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),title);
 $('proof').src=src;$('png').hidden=true;$('save-note').textContent='Preparing PNG…';
 try{
  const img=new Image();img.src=src;await img.decode();
  if(id!==revision)return;
  const c=document.createElement('canvas'),s=3000/Math.max(img.naturalWidth,img.naturalHeight);
  c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const blob=await new Promise(ok=>c.toBlob(ok,'image/png'));
  if(!blob)throw Error();
  if(id!==revision)return;
  $('proof').src=offer('png',blob,title);
  $('save-note').textContent='Long edge 3,000 px. Hold the image to copy it.';
 }catch{if(id===revision)$('save-note').textContent='PNG unavailable in this viewer. The SVG is ready.'}
}
$('save').onclick=()=>{if(page==='music')return Music.save();pause();dialog.showModal();exportArt()};
$('transparent').onchange=exportArt;
dialog.onclose=()=>{revision++;release();$('proof').removeAttribute('src')};
try{
 $('desk').hidden=false;$('loading').hidden=true;$('desk').dataset.page=page;
 Dispatch.init(api);
 Sketch.init(api).catch(e=>notify('Sketchbook could not load. '+e.message));
 for(const k of Ink.styles)tile($('font-strip'),k.id,false);
 restore();
 if(location.hash==='#music')changePage('music');
 window.addEventListener('hashchange',()=>{if(location.hash==='#music'||page==='music')changePage(location.hash==='#music'?'music':'studio')});
 if(typeof Portable!=='undefined')Portable.init(download);else $('portable').disabled=true;
 JuiceBackgrounds.attach({onChange(){back=null;queue()}}).then(handle=>{
  bg=handle;if($('backgroundSlot').value!=='-1')queue();
 }).catch(()=>{$('backgroundStatus').textContent='Backgrounds unavailable in this browser.'});
}catch(e){
 $('desk').hidden=true;$('loading').hidden=false;console.error(e);
 $('load-note').textContent='A file did not load. Refresh the page to try again.';
}
})();
