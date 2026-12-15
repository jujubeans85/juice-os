/* Local film exporter. The renderer receives time on the original timeline,
   including when the exported selection starts halfway through a subtitle. */
const Clip=(()=>{
 'use strict';
 const fps=24,rate=44100,AC=window.AudioContext||window.webkitAudioContext;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const clock=t=>{const cs=Math.round(Math.round(t*1000)/10);return Math.floor(cs/6000)+':'+((cs%6000)/100).toFixed(2).padStart(5,'0')};
 const wait=t=>new Promise(ok=>setTimeout(ok,t));
 const el=k=>document.getElementById('clip-'+k);
 let dialog,source,task,result,previewURL='';
 const requireOK=(v,msg)=>{if(!v)throw Error(msg)};
 function status(s,bad=false){
  el('status').textContent=s;
  el('status').style.color=bad?'var(--rose)':'';
 }
 function alive(j){
  if(document.hidden)j.cancelled=true;
  requireOK(!j.cancelled,'Export cancelled.');
  if(j.failed)throw j.failed;
 }
 function progress(j,n,what){
  alive(j);
  const p=Math.floor(n*100);
  if(p!==j.percent||j.what!==what){
   j.percent=p;j.what=what;el('progress').value=n;
   status(what+' · '+p+'%');
  }
 }
 function recorderTypes(sound){
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||(sound&&!AC))return [];
  return ['video/mp4',sound?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8','video/webm']
   .filter(m=>{try{return !MediaRecorder.isTypeSupported||MediaRecorder.isTypeSupported(m)}catch{return false}});
 }
 function canEncode(sound){
  return !!(window.VideoEncoder&&window.VideoFrame&&(!sound||window.AudioEncoder&&window.AudioData));
 }
 // Small ISO BMFF writer for monotonic AVC frames and optional AAC-LC.
 // Interleave one-second chunks. Keep payloads in Blobs, never concatenate a
 // full recording into a single in-memory buffer just to add the index.
 const bytes=(...x)=>Uint8Array.from(x);
 const byte4=n=>bytes(n>>>24,n>>>16,n>>>8,n);
 const byte2=n=>bytes(n>>>8,n);
 const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
 const zeros=n=>new Uint8Array(n);
 function concat(...arrays){
  const a=new Uint8Array(arrays.reduce((s,x)=>s+x.length,0));
  let pos=0;for(const x of arrays){a.set(x,pos);pos+=x.length}return a;
 }
 const box=(name,...parts)=>concat(byte4(8+parts.reduce((s,x)=>s+x.length,0)),ascii(name),...parts);
 const full=(tag,flags,...parts)=>box(tag,byte4(flags),...parts);
 const table=values=>{
  const a=new Uint8Array(4*values.length),v=new DataView(a.buffer);
  values.forEach((n,i)=>v.setUint32(i*4,n));return a;
 };
 const matrix=table([65536,0,0,0,65536,0,0,0,1073741824]);
 function track(video,w,h){
  const lengths=[],keyframes=[],parts=[];
  let pending=[],config,last=-Infinity,first=0;
  function pack(){
   if(!pending.length)return;
   parts.push({count:pending.length,blob:new Blob(pending)});pending=[];
  }
  function output(chunk,meta){
   if(chunk.timestamp<=last)throw Error('The encoder reordered frames.');
   if(!lengths.length)first=chunk.timestamp;
   last=chunk.timestamp;
   const d=meta?.decoderConfig?.description;
   if(d?.byteLength){
    const next=new Uint8Array(d);
    if(config&&(next.length!==config.length||next.some((n,i)=>config[i]!==n)))throw Error('The encoder changed formats.');
    config=next;
   }
   const a=new Uint8Array(chunk.byteLength);chunk.copyTo(a);
   pending.push(a);lengths.push(a.length);
   if(video&&chunk.type==='key')keyframes.push(lengths.length);
   if(pending.length>=(video?fps:43))pack();
  }
  function sample(){
   if(video){
    requireOK(config&&keyframes[0]===1,'Missing video configuration.');
    return box('avc1',zeros(6),byte2(1),zeros(16),byte2(w),byte2(h),table([72<<16,72<<16,0]),byte2(1),
     zeros(32),byte2(24),byte2(65535),box('avcC',config));
   }
   const asc=config||bytes(18,16); // 44.1 kHz stereo AAC-LC
   requireOK(asc.length<96,'Unsupported audio profile.');
   const desc=(tag,...p)=>{const b=concat(...p);return concat(bytes(tag,b.length),b)};
   const dec=desc(4,bytes(64,21,0,24,0),table([320000,160000]),desc(5,asc));
   const esds=full('esds',0,desc(3,bytes(0,2,0),dec,desc(6,bytes(2))));
   return box('mp4a',zeros(6),byte2(1),zeros(8),byte2(2),byte2(16),zeros(4),byte4(rate*65536),esds);
  }
  function index(offset,millis){
   const n=lengths.length,scale=video?24000:rate,id=video?1:2;
   const skip=video?0:Math.max(0,Math.round(-first*rate/1e6));
   const dur=video?Math.min(n*1000,Math.max(1,Math.round(millis*scale/1000))):n*1024;
   const lastInterval=video?dur-(n-1)*1000:1024;
   requireOK(n&&lastInterval>0&&dur>=Math.floor(millis*scale/1000)-scale*.05,'Incomplete media stream.');
   const header=full('tkhd',7,table([0,0,id,0,millis]),zeros(12),byte2(video?0:256),byte2(0),
    matrix,byte4(w<<16),byte4(h<<16));
   const edit=box('edts',full('elst',0,table([1,millis,skip,65536])));
   const media=full('mdhd',0,table([0,0,scale,dur]),byte2(0x55c4),byte2(0));
   const handler=full('hdlr',0,zeros(4),ascii(video?'vide':'soun'),zeros(12),ascii(video?'Video':'Sound'),bytes(0));
   const head=video?full('vmhd',1,zeros(8)):full('smhd',0,zeros(4));
   const dinf=box('dinf',full('dref',0,byte4(1),full('url ',1)));
   const stsd=full('stsd',0,byte4(1),sample());
   const time=full('stts',0,table(video&&n>1&&lastInterval!==1000?[2,n-1,1000,1,lastInterval]:[1,n,lastInterval]));
   const sync=video?full('stss',0,byte4(keyframes.length),table(keyframes)):zeros(0);
   const chunks=[];
   parts.forEach((p,i)=>{if(p.count!==parts[i-1]?.count)chunks.push(i+1,p.count,1)});
   const map=full('stsc',0,byte4(chunks.length/3),table(chunks));
   const size=full('stsz',0,byte4(0),byte4(n),table(lengths));
   const offs=full('stco',0,byte4(parts.length),table(parts.map(p=>p.at+offset)));
   const minf=box('minf',head,dinf,box('stbl',stsd,time,sync,map,size,offs));
   return box('trak',header,edit,box('mdia',media,handler,minf));
  }
  return {output,parts,pack,index,count:()=>lengths.length};
 }
 function mp4(video,audio,duration){
  const ms=Math.round(duration*1000);
  const type=box('ftyp',ascii('isom'),byte4(512),ascii('isomiso2avc1mp41'));
  const movie=full('mvhd',0,table([0,0,1000,ms,65536]),byte2(256),zeros(10),matrix,zeros(24),byte4(3));
  const tracks=audio?[video,audio]:[video],payload=[];
  let offset=0;
  for(let i=0;i<Math.max(...tracks.map(t=>t.parts.length));i++){
   for(const t of tracks){
    const part=t.parts[i];if(!part)continue;
    part.at=offset;payload.push(part.blob);offset+=part.blob.size;
   }
  }
  const moov=start=>box('moov',movie,...tracks.map(t=>t.index(start,ms)));
  // Keep the movie index on a separate 64 KiB page for large files.
  // Some WebKit media caches otherwise decode stale bytes from range reads.
  const gap=offset>=8388608?box('free',zeros(65536-type.length-8)):zeros(0);
  const header=moov(type.length+gap.length+moov(0).length+8);
  return new Blob([type,gap,header,byte4(offset+8),ascii('mdat'),...payload],{type:'video/mp4'});
 }
 async function decoded(j){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const ctx=Offline?new Offline(2,1,rate):new AC({sampleRate:rate});
  try{
   const file=await j.audio.arrayBuffer();
   alive(j);
   const buf=await new Promise((ok,no)=>ctx.decodeAudioData(file,ok,no));
   requireOK(buf.duration+.1>=j.to,'Audio ends before this selection.');
   return buf;
  }finally{if(ctx.close)ctx.close().catch(()=>{})}
 }
 async function throttle(enc,j,limit){
  const start=performance.now();
  do{
   alive(j);requireOK(performance.now()-start<12000,'Encoder stalled.');
   await wait(5);
  }while(enc.encodeQueueSize>limit);
 }
 function callbacks(stream,j){
  return {output:(a,b)=>{try{stream.output(a,b)}catch(e){j.failed=e}},error:e=>{j.failed=e}};
 }
 async function flushed(enc,j){
  let done=false;enc.flush().then(()=>done=true,e=>{j.failed=e});
  const start=performance.now();
  while(!done){alive(j);requireOK(performance.now()-start<15000,'Encoder did not finish.');await wait(12)}
  alive(j);
 }
 async function soundTrack(j){
  const cfg={codec:'mp4a.40.2',numberOfChannels:2,sampleRate:rate,bitrate:160000};
  requireOK((await AudioEncoder.isConfigSupported(cfg)).supported,'AAC unavailable.');
  const a=track(false,0,0),buf=await decoded(j);
  const enc=new AudioEncoder(callbacks(a,j));
  try{
   requireOK(buf.sampleRate===rate,'Unsupported sample rate.');
   enc.configure(cfg);
   const left=buf.getChannelData(0),right=buf.getChannelData(buf.numberOfChannels>1?1:0);
   const start=Math.round(j.from*rate),samples=Math.round(j.length*rate);
   for(let i=0;i<samples;i+=1024){
    const d=new Float32Array(2048),p=start+i,end=Math.min(p+1024,start+samples);
    d.set(left.subarray(p,end));d.set(right.subarray(p,end),1024);
    const input=new AudioData({format:'f32-planar',numberOfChannels:2,numberOfFrames:1024,
     sampleRate:rate,timestamp:Math.round(i*1e6/rate),data:d});
    try{enc.encode(input)}finally{input.close()}
    if(enc.encodeQueueSize>=36||i%262144===0)await throttle(enc,j,10);
    progress(j,.08*i/samples,'Preparing sound');
   }
   await flushed(enc,j);a.pack();
   requireOK(a.count()*1024>=samples-1024,'Audio encoder stopped early.');
   return a;
  }finally{if(enc.state!=='closed')enc.close()}
 }
 async function encode(j,canvas,painter){
  const {width,height}=canvas;
  const cfg={codec:'avc1.420020',width,height,bitrate:4100000,framerate:fps,latencyMode:'realtime',avc:{format:'avc'}};
  requireOK((await VideoEncoder.isConfigSupported(cfg)).supported,'H.264 unavailable.');
  const a=j.audio?await soundTrack(j):null;
  const v=track(true,width,height),enc=new VideoEncoder(callbacks(v,j));
  try{
   enc.configure(cfg);
   const frames=Math.max(1,Math.ceil(Math.round(j.length*1000)*fps/1000));
   for(let i=0;i<frames;i++){
    alive(j);
    const t=i/fps;
    if(i)await painter.render(j.from+t);
    alive(j);
    const stamp=Math.round(t*1e6);
    const f=new VideoFrame(canvas,{timestamp:stamp,duration:Math.max(1,Math.round(Math.min(j.length,(i+1)/fps)*1e6)-stamp)});
    try{enc.encode(f,{keyFrame:i%(fps*2)===0})}finally{f.close()}
    if(enc.encodeQueueSize>2||i%12===0)await throttle(enc,j,1);
    if(i>24)requireOK(v.count()>i-24,'Too many dropped video frames.');
    progress(j,(a ? .08 : 0)+(a ? .91 : .99)*(i+1)/frames,'Rendering MP4');
   }
   await flushed(enc,j);v.pack();
   requireOK(v.count()===frames,'Video encoder dropped frames.');
   return mp4(v,a,j.length);
  }finally{if(enc.state!=='closed')enc.close()}
 }
 // Some recorders leave the fragmented MP4 duration at zero. WebKit then
 // displays the length of just the first fragment. Recover the duration
 // from actual sample runs only, never from the requested clip length.
 async function fixDuration(blob,j){
  const head=new DataView(await blob.slice(0,65536).arrayBuffer());
  function boxes(v,at,end,kind){
   const out=[];
   while(at+8<=end){
    const len=v.getUint32(at);
    if(len<8||at+len>end)break;
    if(v.getUint32(at+4)===kind)out.push({p:at+8,end:at+len});
    at+=len;
   }
   return out;
  }
  const sub=(v,b,k)=>boxes(v,b.p,b.end,k)[0];
  const movie=boxes(head,0,head.byteLength,0x6d6f6f76)[0]; // moov
  if(!movie)return blob;
  const mv=sub(head,movie,0x6d766864),ex=sub(head,movie,0x6d766578);
  if(!mv||!ex||head.getUint8(mv.p)||head.getUint32(mv.p+16))return blob;
  const scale=head.getUint32(mv.p+12),timing=sub(head,ex,0x6d656864);
  if(!scale||!timing||head.getUint8(timing.p)!==1||head.getUint32(timing.p+8))return blob;
  const tracks=new Map();
  for(const trak of boxes(head,movie.p,movie.end,0x7472616b)){
   const tk=sub(head,trak,0x746b6864),md=sub(head,trak,0x6d646961);
   const dh=md&&sub(head,md,0x6d646864);
   if(!dh||!tk||head.getUint8(tk.p)||head.getUint8(dh.p))return blob;
   tracks.set(head.getUint32(tk.p+12),{rate:head.getUint32(dh.p+12),end:0});
  }
  // Read only the final fragments. Skip alternate layouts we cannot verify.
  const tail=new DataView(await blob.slice(-4194304).arrayBuffer());
  for(let i=4;i+12<tail.byteLength;i++){
   if(tail.getUint32(i)!==0x6d6f6f66)continue;
   const len=tail.getUint32(i-4);
   if(len<24||len+i-4>tail.byteLength)continue;
   for(const traf of boxes(tail,i+4,i-4+len,0x74726166)){
    const hd=sub(tail,traf,0x74666864),dt=sub(tail,traf,0x74666474),run=sub(tail,traf,0x7472756e);
    if(!hd||!dt||!run||tail.getUint32(run.p)!==0x701)return blob;
    const tr=tracks.get(tail.getUint32(hd.p+4));
    if(!tr?.rate||tail.getUint8(dt.p))return blob;
    let end=tail.getUint32(dt.p+4);
    const n=tail.getUint32(run.p+4);
    if(run.p+12+12*n>run.end)return blob;
    for(let k=0;k<n;k++)end+=tail.getUint32(run.p+12+12*k);
    tr.end=Math.max(tr.end,end/tr.rate);
   }
   i+=len-1;
  }
  const ends=[...tracks.values()].map(t=>t.end);
  if(!ends.length||ends.includes(0))return blob;
  requireOK(Math.min(...ends)>=j.length-.15,'Recording stopped early. Try again.');
  const length=Math.round(Math.max(...ends)*scale);
  head.setUint32(mv.p+16,length);head.setUint32(timing.p+8,length);
  return new Blob([head.buffer,blob.slice(head.byteLength)],{type:blob.type});
 }
 // Older browsers use the same renderer in real time. The audio engine is
 // the master clock and both tracks feed one recorder, never a microphone.
 async function realtime(j,canvas,painter,ctx,formats){
  const chunks=[];
  let stream,rec,node;
  try{
   let dest;
   if(j.audio){
    requireOK(ctx,'Audio recording is unavailable.');
    await Promise.race([ctx.resume(),wait(1800)]);alive(j);
    requireOK(ctx.state==='running','Allow audio playback and retry.');
    dest=ctx.createMediaStreamDestination();
    node=ctx.createBufferSource();node.buffer=await decoded(j);node.connect(dest);
   }
   alive(j);await painter.render(j.from);
   stream=canvas.captureStream(fps);
   if(dest)stream.addTrack(dest.stream.getAudioTracks()[0]);
   for(const mimeType of formats){
    try{rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:4100000});break}catch{}
   }
   requireOK(rec,'Video recording is unavailable.');
   let failed=false,stopped=false;
   rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
   rec.onerror=()=>{failed=true};rec.onstop=()=>{stopped=true};
   const clock=()=>ctx?ctx.currentTime:performance.now()/1000;
   const zero=clock(),requested=performance.now();
   rec.start(1000);
   if(node)node.start(zero,j.from,j.length);
   let prev=-1,frames=0;
   while(true){
    alive(j);
    const t=clock()-zero;
    requireOK(!failed&&!stopped&&performance.now()-requested<1000*j.length+6000,'Video recording was interrupted.');
    if(t>=j.length+.26)break;
    if(t-prev<1/fps){await wait(6);continue}
    prev=t;await painter.render(Math.min(j.to-.0001,j.from+t));frames++;
    progress(j,.99*Math.min(1,t/j.length),'Recording in real time');
   }
   requireOK(frames>=2,'The browser could not keep up. Try a shorter clip.');
   rec.stop();const stop=performance.now();
   while(!stopped&&!failed&&performance.now()-stop<9000){alive(j);await wait(30)}
   requireOK(stopped&&!failed&&chunks.length,'Video recording did not finish.');
   const mime=(rec.mimeType||chunks[0].type).split(';')[0].toLowerCase();
   requireOK(/^video\/(mp4|webm)$/.test(mime),'Unsupported video format.');
   const clip=new Blob(chunks,{type:mime});
   return mime==='video/mp4'?await fixDuration(clip,j):clip;
  }finally{
   try{if(rec&&rec.state!=='inactive')rec.stop()}catch{}
   try{node?.stop()}catch{}
   stream?.getTracks().forEach(t=>t.stop());
  }
 }
 function clearPreview(){
  const v=el('video');v.pause();v.removeAttribute('src');v.load();
  if(previewURL)URL.revokeObjectURL(previewURL);
  previewURL='';result=null;el('ready').hidden=true;
 }
 async function show(j,blob){
  alive(j);requireOK(blob.size>128,'No video data was produced.');
  const video=el('video');
  async function preview(){
   if(previewURL)URL.revokeObjectURL(previewURL);
   previewURL=URL.createObjectURL(blob);video.src=previewURL;
   const start=performance.now();
   while(video.readyState<2&&!video.error&&performance.now()-start<6000){await wait(30);alive(j)}
   return video.videoWidth>0&&video.videoHeight>0&&!video.error;
  }
  let playable=await preview();
  // A WebKit media reader can fail a range read on a composite Blob. Only
  // retry with contiguous bytes when the extra copy fits a small budget.
  if(!playable&&blob.size<=32*1024*1024){
   blob=new Blob([await blob.arrayBuffer()],{type:blob.type});
   alive(j);playable=await preview();
  }
  // Native encoding already verified every frame, track length and index.
  // A failed local preview must not throw that work away.
  requireOK(playable||j.indexed,'No playable video. Try recording again.');
  video.hidden=!playable;
  if(playable&&Number.isFinite(video.duration)){
   requireOK(video.duration>=j.length-.15&&video.duration<=j.length+1,'The recorded length is wrong. Try again.');
  }
  if(playable&&j.audio&&video.audioTracks)requireOK(video.audioTracks.length,'Missing audio track. Try again.');
  const ext=blob.type.split('/')[1];
  const label=(source.name||'Juice Brush').replace(/[^A-Za-z0-9 _-]+/g,' ').trim().slice(0,50)||'Juice Brush';
  const stamp=t=>clock(t).replace(':','m').replace('.','s');
  const name=label+(j.from===0&&j.to===source.duration?'-Full':'-'+stamp(j.from)+'-'+stamp(j.to))+'.'+ext;
  result={blob,name};
  let share=false;
  try{
   result.file=new File([blob],name,{type:blob.type});
   share=!!navigator.share&&(navigator.canShare?navigator.canShare({files:[result.file]}):true);
  }catch{}
  el('share').hidden=!share;
  el('save').textContent='Save '+ext.toUpperCase();
  el('save').classList.toggle('vb-cta',!share);
  el('ready').hidden=false;
  el('settings').hidden=true;
  el('summary').textContent=clock(j.length)+' · '+(j.audio?'With sound':'Silent')+' · '+(blob.size/1048576).toFixed(1)+' MB';
  if(!playable)status('Preview unavailable here. Save the MP4 and check it in Files before sharing.',true);
  else status(share?'Play the clip to check it before sharing.':'Save the clip, then share it from Files.');
 }
 function value(id){return el(id).valueAsNumber}
 function range(){
  const a=value('start'),b=value('end');
  return {from:a,to:b,length:b-a,audio:el('sound').checked?source.audio:null};
 }
 function settings(){
  if(!source||task)return;
  clearPreview();
  el('settings').hidden=false;
  el('real').parentElement.hidden=!canEncode(el('sound').checked)||!recorderTypes(el('sound').checked).length;
  const j=range(),valid=j.from>=0&&j.to<=source.duration+.001&&j.length>=Math.min(.12,source.duration-.001);
  const supported=canEncode(!!j.audio)||!!recorderTypes(!!j.audio).length;
  el('make').disabled=!valid||!supported;
  el('summary').textContent=valid?clock(j.length)+' · '+(j.audio?'With sound':'Silent'):'Choose a range';
  if(!valid)status('Keep at least 0.12 seconds within the track.',true);
  else if(!supported)status('Video export is unavailable in this viewer. Open Juice Fonts in Safari.',true);
  else status('Keep this window open while it renders. Your file stays on this device.');
 }
 function lock(busy){
  el('work').hidden=!busy;el('settings').hidden=busy||!!result;
  el('close').disabled=busy;
  el('cancel').disabled=false;
 }
 async function make(){
  if(task||el('make').disabled)return;
  const j=task=range(),formats=recorderTypes(!!j.audio);
  const canvas=document.createElement('canvas');
  let painter,ctx,wake;
  const native=canEncode(!!j.audio)&&(!el('real').checked||!formats.length);
  lock(true);progress(j,0,'Preparing animation');
  try{
   if(j.audio&&formats.length){
    try{ctx=new AC();ctx.resume().catch(()=>{})}catch{}
   }
   if(navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>{if(task===j)wake=w;else w.release()}).catch(()=>{});
   painter=await source.create(canvas);alive(j);
   await painter.render(j.from);alive(j);
   let blob;
   if(native){
    try{blob=await encode(j,canvas,painter);j.indexed=true}
    catch(e){
     if(j.cancelled||!formats.length)throw e;
     console.warn('MP4 encoding failed. Recording in real time.',e.message);
     j.failed=null;alive(j);
    }
   }
   if(!blob){
    progress(j,0,'Preparing real-time recording');
    blob=await realtime(j,canvas,painter,j.audio?ctx:null,formats);
   }
   progress(j,1,'Checking video');await show(j,blob);
  }catch(e){
   clearPreview();
   status(j.cancelled?'Cancelled. Your track is unchanged.':e.message||'Could not make this clip. Try a shorter selection.',!j.cancelled);
  }finally{
   try{painter?.release?.()}catch{}
   if(ctx)ctx.close().catch(()=>{});
   wake?.release().catch(()=>{});
   canvas.width=canvas.height=1;
   task=null;lock(false);
  }
 }
 function cancel(){if(task){task.cancelled=true;el('cancel').disabled=true;status('Stopping…')}}
 function init(){
  const css=document.createElement('style');
  css.textContent=`
   #clip-dialog{width:min(92vw,488px);padding:16px clamp(14px,3vw,22px) 21px;overflow-y:auto;overscroll-behavior:contain}
   #clip-dialog .micro{letter-spacing:.06em;font-variant-numeric:tabular-nums}
   #clip-summary{display:block;color:var(--lime);margin:8px 0 12px}
   #clip-dialog .clip-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0 4px}
   #clip-dialog label{display:block;color:#dddde7;font-size:14px;min-width:0}
   #clip-dialog input[type=number]{display:block;width:100%;margin:6px 0;font-variant-numeric:tabular-nums}
   #clip-dialog input[type=checkbox]{margin-right:7px}
   #clip-dialog button:not(.vb-quiet){width:100%}
   #clip-dialog .clip-check{display:flex;align-items:center;min-height:42px;flex-wrap:wrap;gap:6px 16px;margin:8px 0 12px}
   #clip-dialog .clip-check label{display:flex;align-items:center;padding:8px 0}
   #clip-dialog .clip-pair button{font-size:13px;padding:0 6px}
   #clip-dialog .clip-actions{display:flex;gap:10px}
   #clip-dialog progress{width:100%;margin:11px 0 18px;accent-color:var(--lime)}
   #clip-status{margin-bottom:0;font-size:14px;overflow-wrap:anywhere}
   #clip-video{background:#07080d;display:block;width:100%;object-fit:contain;max-height:46svh;margin:12px 0;border-radius:9px}
  `;document.head.append(css);
  dialog=document.createElement('dialog');dialog.id='clip-dialog';dialog.setAttribute('aria-labelledby','clip-heading');
  dialog.innerHTML=`
   <div class="flex spread"><h2 id="clip-heading">Save or share clip</h2><button class="vb-quiet" id="clip-close">Close</button></div>
   <output id="clip-summary" class="micro"></output>
   <div id="clip-settings">
    <button id="clip-full">Full track</button>
    <div class="clip-pair">
     <label>Start, seconds<input type="number" id="clip-start" inputmode="decimal" min="0" step="0.001"></label>
     <label>End, seconds<input type="number" id="clip-end" inputmode="decimal" min="0" step="0.001"></label>
     <button id="clip-in">Start here</button><button id="clip-out">End here</button>
    </div>
    <p class="help" id="clip-playhead"></p>
    <div class="clip-check">
     <label><input type="checkbox" id="clip-sound">Include sound</label>
     <label><input type="checkbox" id="clip-real">Real-time recording</label>
    </div>
    <button class="vb-cta" id="clip-make">Make clip</button>
   </div>
   <div id="clip-work" hidden><progress id="clip-progress" max="1" value="0" aria-label="Clip progress"></progress><button id="clip-cancel">Cancel export</button></div>
   <div id="clip-ready" hidden>
    <video id="clip-video" controls playsinline preload="auto" aria-label="Clip preview"></video>
    <div class="clip-actions"><button id="clip-save">Save</button><button id="clip-share" class="vb-cta">Share</button></div>
    <button class="vb-quiet" id="clip-edit">Change selection</button>
   </div>
   <p role="status" id="clip-status"></p>`;
  document.body.append(dialog);
  dialog.oncancel=e=>{if(task){e.preventDefault();cancel()}};
  dialog.onclose=()=>{if(!dialog.open){clearPreview();source=null}};
  el('close').onclick=()=>dialog.close();
  el('cancel').onclick=cancel;
  el('make').onclick=make;el('edit').onclick=settings;
  el('start').oninput=el('end').oninput=el('sound').onchange=settings;
  el('in').onclick=()=>{el('start').value=source.position;settings()};
  el('out').onclick=()=>{el('end').value=source.position;settings()};
  el('full').onclick=()=>{el('start').value='0';el('end').value=source.duration;settings()};
  el('save').onclick=()=>{if(result)source.download(result.blob,result.name)};
  el('share').onclick=async()=>{
   if(!result?.file)return;
   el('video').pause();
   try{await navigator.share({files:[result.file]})}
   catch(e){if(e.name!=='AbortError')status('Sharing was unavailable. Save the clip, then share it from Files.')}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 }
 function open(src){
  if(task||dialog?.open)return;
  if(!dialog)init();
  const duration=+src.duration.toFixed(3);
  source={...src,duration,position:+clamp(src.position||0,0,duration).toFixed(3)};
  el('start').max=el('end').max=duration;
  el('sound').disabled=!source.audio;
  el('sound').checked=!!source.audio;el('real').checked=false;
  el('full').textContent='Full track · '+clock(duration);
  el('playhead').textContent='Playhead at '+clock(source.position);
  el('full').click();
  dialog.showModal();
 }
 return {open};
})();
