/* Juice Brush • local replay cards. Videos use the same clip editor as Studio. */
const Dispatch=(()=>{
  'use strict';
  const $=key=>document.getElementById('ds-'+key);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
  const read64=blob=>new Promise((ok,no)=>{
    const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));
    r.onerror=()=>no(Error('Could not read this take.'));r.readAsDataURL(blob);
  });
  let api,job=null,result=null,cardURL='',ready=false,include=true;
  function status(s,warn=false){$('status').textContent=s;$('status').dataset.alert=String(warn)}
  function message(){
    return {to:$('to').value.trim(),from:$('from').value.trim(),caption:$('line').value.trim(),sound:$('sound').checked};
  }

  // This function travels with a card. Keep one slide mounted and unpack only
  // that slide and the next, even on a ten-minute recording.
  function playCard(){
    const get=id=>document.getElementById(id);
    const host=get('art'),play=get('go'),scrub=get('seek'),audio=get('voice'),caption=get('subtitles');
    const rows=JSON.parse(get('schedule').textContent),duration=+scrub.max;
    const first=host.querySelector('svg').outerHTML;
    const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
    const warn=text=>get('alert').textContent=text;
    let t=0,playing=false,raf=0,clock=0,stamp=0,op=0,silent=!audio,sync=false;
    let music=null,variant='ring',lastFrame=-1;
    function backdrop(){
      if(!music||Math.floor(t*24)===lastFrame)return;
      try{
        lastFrame=Math.floor(t*24);
        music.frame(t,'song',false,variant);
      }catch{
        music.release();music=null;
        warn('Music backdrop unavailable. The lettering can still play.');
      }
    }
    if(get('score')){
      (async()=>{
        const config=JSON.parse(get('score').textContent);
        variant=config.variant;
        await MusicArt.init();
        music=MusicArt.create(config.data,get('music'));
        backdrop();
      })().catch(()=>warn('Music backdrop unavailable. The lettering can still play.'));
    }
    const cache=new Map();
    async function unpack(i){
      const node=get('cue-'+i);
      let raw=node.textContent;
      if(node.hasAttribute('data-gz')){
        const bin=atob(raw),bytes=new Uint8Array(bin.length);
        for(let j=0;j<bin.length;j++)bytes[j]=bin.charCodeAt(j);
        const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        raw=await new Response(stream).text();
      }
      const entry=JSON.parse(raw);
      if(i===0)entry.svg=first;
      else entry.svg=entry.svg.replace(/href="cid:(\d+)"/g,(_,n)=>'href="'+get('asset-'+n).textContent+'"');
      return entry;
    }
    function read(i){
      if(!cache.has(i))cache.set(i,unpack(i).catch(()=>null));
      return cache.get(i);
    }
    let pending=-1,mounted=-1,draw;
    function stop(){
      op++;playing=false;cancelAnimationFrame(raf);if(audio)audio.pause();
      play.textContent=t>=duration?'Replay':t?'Resume':'Play';
    }
    function display(i){
      host.style.visibility=i>=0&&mounted===i?'visible':'hidden';
      const text=i<0?'':rows[i].text;
      if(caption.textContent!==text)caption.textContent=text;
      if(i<0){pending=-1;return}
      if(mounted===i){pending=-1;draw(t-rows[i].start);return}
      if(pending===i)return;
      pending=i;
      for(const index of cache.keys())if(index!==i&&index!==i+1)cache.delete(index);
      read(i).then(cue=>{
        if(pending!==i)return;
        if(!cue)throw Error();
        draw=Animate.mount(host,cue.svg,cue.timings,cue.options);
        mounted=i;pending=-1;
        draw(t-rows[i].start);
        host.style.visibility='visible';
        if(i+1<rows.length)read(i+1);
      }).catch(()=>{
        stop();host.innerHTML=first;host.style.visibility='visible';
        if(audio){audio.hidden=false;audio.controls=true}
        get('player').hidden=true;
        warn('This browser cannot animate the card. Try a newer browser or ask for the video.');
      });
    }
    function show(v){
      t=Math.max(0,Math.min(duration,v));scrub.value=t;
      get('tick').textContent=time(t)+' / '+time(duration);
      backdrop();
      const j=Captions.at(rows,t);
      display(Captions.active(rows[j],t,duration)?j:-1);
    }
    function loop(){
      if(!playing)return;
      const now=performance.now();
      if(sync&&!audio.ended){clock=audio.currentTime;stamp=now}
      show(clock+(now-stamp)/1000);
      if(t>=duration)stop();else raf=requestAnimationFrame(loop);
    }
    async function start(){
      if(playing){stop();return}
      if(t>=duration-.01)show(0);
      const id=++op;
      playing=true;play.textContent='Pause';sync=false;
      if(!silent&&(!Number.isFinite(audio.duration)||t<audio.duration)){
        try{audio.currentTime=t;await audio.play();if(op===id)sync=true}
        catch{
          if(op!==id)return;
          silent=true;warn('Sound unavailable in this viewer. Open the file in a browser for audio.');
        }
      }
      if(op!==id)return;
      clock=t;stamp=performance.now();loop();
    }
    let resume=false;
    scrub.oninput=()=>{if(playing){resume=true;stop()}show(+scrub.value);play.textContent=t>=duration?'Replay':t?'Resume':'Play'};
    scrub.onchange=()=>{if(resume){resume=false;if(t<duration)start()}};
    play.onclick=start;
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
    if(audio){
      audio.onended=()=>{sync=false;clock=audio.duration||t;stamp=performance.now()};
      audio.hidden=true;
    }
    get('player').hidden=false;
    get('tick').textContent='0:00 / '+time(duration);
    read(0);
  }

  // A card is built in pieces. No giant srcdoc copy, no unused scans, and
  // only one instance of each repeated handwriting crop or background.
  async function card(s,task){
    const {to,from,caption}=s;
    const seq=s.sequence||{rows:[{text:s.text,start:0,end:s.duration}],page:()=>s};
    const rows=seq.rows.map(r=>({start:r.start,end:r.end,text:seq.subtitles?r.text:''}));
    const background=seq.background&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(seq.background)?seq.background:'';
    const music=seq.music?.data?seq.music:null;
    const check=()=>{if(task.cancelled||$('preview').closest('[hidden]')){task.cancelled=true;throw Error()}};
    const assets=new Map(),parts=[];
    let poster;
    let compress=rows.length>12&&window.CompressionStream&&window.DecompressionStream&&Blob.prototype.stream;
    for(let i=0;i<rows.length;i++){
      check();
      const page=await seq.page(i);
      let svg=((background||music)&&page.clear)||page.svg;
      if(!svg||typeof svg!=='string')throw Error('Could not draw line '+(i+1)+'.');
      if(i===0){poster=svg;svg=''}
      else svg=svg.replace(/href="(data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*)"/g,(_,data)=>{
        if(!assets.has(data))assets.set(data,assets.size);
        return 'href="cid:'+assets.get(data)+'"';
      });
      const o=page.options||{};
      let code=json({svg,timings:page.timings,options:{style:o.style,duration:o.duration,offset:o.offset,levels:Array.from(o.levels||[])}});
      let zipped=false;
      if(compress&&code.length>16000){
        try{
          const stream=new Blob([code]).stream().pipeThrough(new CompressionStream('gzip'));
          code=await read64(await new Response(stream).blob());zipped=true;
        }catch{compress=false}
      }
      parts.push(new Blob(['<script type="application/json" id="cue-'+i+'"'+(zipped?' data-gz':'')+'>',code,'<\/script>']));
      if(!(i%4)){
        status('Building card · '+(i+1)+' / '+rows.length);
        await new Promise(ok=>setTimeout(ok,0));
      }
    }
    for(const [data,id] of assets)parts.push(new Blob(['<script type="text/plain" id="asset-'+id+'">',data,'<\/script>']));
    assets.clear();
    if(music)parts.push(new Blob(['<script type="application/json" id="score">',json({data:music.data,variant:music.variant}),'<\/script>']));
    const runtime=Animate.serialize()+'\n;'+(music?MusicArt.serialize():'')+'\n;const Captions={at:'+Captions.at.toString()+',active:'+Captions.active.toString()+'};\n('+playCard.toString()+')();';
    const head=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${from?'A message from '+esc(from):to?'A message for '+esc(to):'Juice Brush'}</title>
<style>
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;color:#f5f6fa;background:#07080d;font:16px/1.4 -apple-system,BlinkMacSystemFont,Arial,sans-serif;min-height:100vh;min-height:100svh;display:grid;place-items:center;color-scheme:dark}
main{min-width:0;width:min(100%,1080px);padding:clamp(14px,3vw,38px);text-align:center;overflow-wrap:anywhere}p{margin:0}header{font-size:clamp(16px,3vw,26px);font-weight:580;color:#d5ff70;letter-spacing:-.025em}
#stage{margin:10px auto;position:relative;height:53vh;height:53svh;max-height:720px;overflow:hidden}
#art{position:absolute;inset:0;display:grid;place-items:center}#art>svg{display:block;position:absolute;width:100%;height:100%}
#stage.captioned #art{bottom:clamp(45px,10vw,72px)}
#stage.photo{height:auto;aspect-ratio:16/9;width:min(100%,94vh);width:min(100%,94svh)}#stage img{display:block;width:100%;height:100%;object-fit:cover}
#stage.music{height:auto;aspect-ratio:1;width:min(100%,55vh);width:min(100%,55svh);isolation:isolate}
#stage.music canvas,#stage.music img{position:absolute;inset:0;width:100%;height:100%}
#stage.music img{opacity:.33;mix-blend-mode:screen}
#stage.music #art{inset:21% 13.5%}
#subtitles{position:absolute;bottom:4%;left:50%;transform:translateX(-50%);width:max-content;max-width:95%;background:#05070cd9;text-wrap:balance;font-size:clamp(13px,2.8vw,22px);font-weight:600;border-radius:8px;padding:.18em .55em;white-space:pre-line}
#subtitles:empty{display:none}
.note{font-size:clamp(16px,3.5vw,25px);max-width:42ch;margin:12px auto 0;text-wrap:balance;letter-spacing:-.02em}
.sig{color:#c0c1ce;margin:8px 0;font-size:clamp(15px,2.6vw,20px)}
#player{display:flex;gap:14px;align-items:center;margin:20px auto 0;max-width:570px}audio{max-width:100%;margin-top:12px}
button{background:#d5ff70;color:#121704;border:none;border-radius:25px;min-height:46px;padding:0 19px;font-family:inherit;font-size:15px;font-weight:640;cursor:pointer}
input{flex:1;min-width:20px;width:100%;accent-color:#d5ff70;margin:0;cursor:pointer;height:42px}#tick,#alert{font-variant-numeric:tabular-nums;color:#bec0cb;font-size:13px;white-space:nowrap}
#alert{white-space:normal}#alert:not(:empty){margin-top:10px}
@media(max-height:560px){#stage{height:44vh}main{padding:12px}#player{margin-top:12px}.note{font-size:16px}}
@media(max-width:360px){#player{gap:8px}#tick{font-size:12px}button{padding:0 12px}}
</style></head><body><main>
${to?'<header>For '+esc(to)+'</header>':''}
<div id="stage" class="${music?'music ':background?'photo ':''}${seq.subtitles?'captioned':''}">
${music?'<canvas id="music" width="840" height="840" aria-hidden="true"></canvas>':''}
${background?'<img alt="" src="'+background+'">':''}<div id="art">${poster}</div><p id="subtitles" dir="auto">${esc(rows[0].text)}</p></div>
${caption?'<p class="note">'+esc(caption)+'</p>':''}${from?'<p class="sig">— '+esc(from)+'</p>':''}
<div hidden id="player"><button id="go">Play</button><input aria-label="Message position" id="seek" type="range" min="0" max="${Number(s.duration)}" value="0" step=".001"><span id="tick"></span></div>
<p role="status" id="alert"></p><noscript>Open this file in a browser to play the animation.</noscript>`;
    const audio=[];
    if(s.voice){
      status('Adding the recording…');
      const mime=/^audio\/[a-z0-9.+-]+$/i.test(s.audio.type)?s.audio.type:
        ({mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac',ogg:'audio/ogg',wav:'audio/wav'})[s.audio.name?.split('.').pop().toLowerCase()]||'audio/mpeg';
      audio.push('<audio id="voice" controls preload="metadata" src="data:'+mime+';base64,');
      // Slice on multiples of three to concatenate base64 without interior padding.
      const size=3*512*1024;
      for(let pos=0;pos<s.audio.size;pos+=size){
        check();
        audio.push(new Blob([await read64(s.audio.slice(pos,pos+size))]));
      }
      audio.push('"></audio>');
    }
    check();
    return new Blob([head,...audio,'</main><script type="application/json" id="schedule">',json(rows),'<\/script>',
      ...parts,'<script>',runtime,'<\/script></body></html>'],{type:'text/html;charset=utf-8'});
  }

  function release(){
    $('content').replaceChildren();if(cardURL)URL.revokeObjectURL(cardURL);
    cardURL='';result=null;
  }
  function open(blob,s){
    release();
    const fileName='Juice-Brush.html';
    result={blob,fileName};
    let share=false;
    if(navigator.share&&navigator.canShare&&window.File){
      try{
        result.file=new File([blob],fileName,{type:'text/html'});
        share=navigator.canShare({files:[result.file]});
      }catch{}
    }
    $('title').textContent='Card · '+(s.voice?'With sound':'Silent');
    $('save').textContent='Save HTML';$('share').hidden=!share;
    const frame=document.createElement('iframe');
    frame.title='Recipient preview';frame.setAttribute('sandbox','allow-scripts');
    cardURL=URL.createObjectURL(blob);frame.src=cardURL;
    $('content').append(frame);
    $('info').textContent=(blob.size/1048576).toFixed(1)+' MB · Open in a browser for playback. For direct playback in Messages, use Make video.';
    $('preview').showModal();
  }
  async function prepare(){
    if(job)return;
    const task={cancelled:false};
    try{
      api.pause?.();
      const s={...api.snapshot(),...message()};
      if(!s.svg||!(s.duration>0))throw Error('Add some lettering first.');
      s.voice=!!s.audio&&s.sound;
      job=task;
      for(const id of ['to','from','line','sound'])$(id).disabled=true;
      $('card').hidden=$('clip').hidden=true;$('cancel').hidden=false;
      status('Building your message…');
      const built=await card(s,task);
      if(!task.cancelled)open(built,s);
    }catch(err){
      task.error=err.message||'Could not make a card.';
    }finally{
      job=null;
      for(const id of ['to','from','line'])$(id).disabled=false;
      $('card').hidden=$('clip').hidden=false;$('cancel').hidden=true;
      refresh();
      if(task.error&&!task.cancelled)status(task.error,true);
      if(task.cancelled)status('Export cancelled. Your artwork is unchanged.');
    }
  }
  function refresh(){
    if(!ready||job)return;
    const snap=api.snapshot();
    const valid=!!(snap?.svg&&snap?.duration>0);
    $('sound').disabled=!snap?.audio;
    $('sound').checked=!!snap?.audio&&include;
    $('length').textContent=valid?snap.font+' · '+Number(snap.duration).toFixed(1)+' s':'';
    const voice=!!snap?.audio&&$('sound').checked;
    $('privacy').textContent=!snap?.audio?'Silent animation. Record or import audio in Studio to add sound.':
      voice?'The card includes the full take and any embedded audio tags.':'Only the animation and words travel with the file.';
    $('card').disabled=$('clip').disabled=!valid;
    status(!valid?'Add some lettering in Studio.':'Make a replay card or save and share a video of the full track or a selected clip.');
  }
  function init(parent){
    api=parent;if(ready)return;ready=true;
    $('sound').onchange=()=>{include=$('sound').checked;refresh()};
    $('card').onclick=prepare;
    $('clip').onclick=()=>api.openClip(message());
    $('cancel').onclick=()=>{if(job)job.cancelled=true};
    $('close').onclick=()=>$('preview').close();
    $('preview').onclose=()=>{if(!$('preview').open)release()};
    $('save').onclick=()=>{if(result)api.download(result.blob,result.fileName)};
    $('share').onclick=async()=>{
      if(!result?.file)return;
      try{await navigator.share({files:[result.file]})}
      catch(e){if(e.name!=='AbortError')$('info').textContent='Sharing unavailable. Save the file and attach it manually.'}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)job.cancelled=true});
    refresh();
  }
  return {init,refresh};
})();
