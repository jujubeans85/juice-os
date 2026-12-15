const Capture=(()=>{
 const AC=window.AudioContext||window.webkitAudioContext;
 const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 const Recogniser=window.SpeechRecognition||window.webkitSpeechRecognition;
 const rateLimit=24000;
 // Check metadata before asking Web Audio to allocate all the channels of
 // a large compressed recording. Some local files expose no duration until
 // decoded, so a missing estimate must not prevent a valid import.
 function durationHint(file){
  if(typeof Audio==='undefined'||typeof URL==='undefined'||!URL.createObjectURL)return Promise.resolve(0);
  return new Promise(resolve=>{
   const el=new Audio(),url=URL.createObjectURL(file);
   const timer=setTimeout(finish,1800);
   function finish(){
    const duration=el.duration;
    el.onloadedmetadata=el.onerror=null;
    clearTimeout(timer);el.removeAttribute('src');URL.revokeObjectURL(url);
    resolve(Number.isFinite(duration)?duration:0);
   }
   el.preload='metadata';el.onerror=el.onloadedmetadata=finish;el.src=url;
  });
 }
 async function decode(file){
  if(!file?.size||file.size>80*1024*1024)throw Error('Choose an audio file up to 80 MB.');
  const max=BrushSound.maxSeconds+.1; // Allow codec priming on a ten-minute recording.
  if(await durationHint(file)>max)throw RangeError('Choose a track up to 10 minutes.');
  const bytes=await file.arrayBuffer();
  if(!Offline||bytes.byteLength<=2*1024*1024){
   const raw=BrushSound.readPCM(bytes,rateLimit);
   if(raw)return {...raw,blob:file};
  }
  if(!Offline&&!AC)throw Error('Try a 16-bit PCM WAV file in this browser.');
  // The mono copy drives letter shaping, with the original file retained
  // for playback and export. Offline decoding needs no microphone access.
  let context;
  try{
   if(Offline)try{context=new Offline(1,1,rateLimit)}catch{}
   if(!context)context=new AC();
   const clip=await new Promise((ok,fail)=>context.decodeAudioData(bytes,ok,fail));
   if(clip.duration>max)throw RangeError('Choose a track up to 10 minutes.');
   const rate=Math.min(clip.sampleRate,rateLimit),len=Math.round(clip.length*rate/clip.sampleRate);
   const pcm=new Float32Array(len);
   for(let i=0;i<clip.numberOfChannels;i++){
    const channel=clip.getChannelData(i);
    if(rate===clip.sampleRate){
     for(let j=0;j<len;j++)pcm[j]+=channel[j]/clip.numberOfChannels;
    }else{
     let from=0;
     for(let j=0;j<len;j++){
      const to=Math.min(clip.length,Math.floor((j+1)*clip.sampleRate/rate));
      let sum=0;for(let k=from;k<to;k++)sum+=channel[k];
      pcm[j]+=sum/(to-from)/clip.numberOfChannels;from=to;
     }
    }
   }
   return {pcm,rate,blob:file,clipped:false};
  }catch(e){throw e instanceof RangeError?e:Error('Could not read that audio. Try WAV, M4A or MP3.')}
  finally{if(context?.close)context.close().catch(()=>{})}
 }
 const worklet=`class VoiceTake extends AudioWorkletProcessor {
 constructor(){super();this.samples=new Float32Array(1024);this.pos=0}
 process(inputs){
  const input=inputs[0][0];
  if(input)for(let i=0;i<input.length;i++){
   this.samples[this.pos++]=input[i];
   if(this.pos===this.samples.length){this.port.postMessage(this.samples);this.pos=0}
  }
  return true;
 }
}
registerProcessor('voice-take',VoiceTake);`;
 function begin({dictate,ready,chunk,partial,done,fail}){
  let stream,ctx,input,processor,output,rec,timer,watchdog,finalWait;
  let stopped=false,finished=false,transcript='',spokenError=false,recEnded=true;
  // Store mic data in one-second PCM16 pages. A short recording stays small,
  // and a long one never reallocates a growing float buffer on every chunk.
  const pages=[];
  let rate,factor,cap,size=0,sum=0,count=0;
  function disconnect(){
   clearTimeout(timer);clearTimeout(watchdog);
   if(processor){if(processor.port)processor.port.onmessage=null;else processor.onaudioprocess=null}
   for(const obj of [processor,input,output]){try{obj?.disconnect()}catch{}}
   stream?.getTracks().forEach(t=>t.stop());
   if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
  }
  function abort(){
   if(finished)return;
   stopped=finished=true;clearTimeout(finalWait);disconnect();pages.length=0;
   try{rec?.abort()}catch{}
  }
  function finish(){
   if(finished)return;
   finished=true;clearTimeout(finalWait);
   if(!recEnded)try{rec?.abort()}catch{}
   if(!size){fail('No audio reached the brush. Import a voice memo or try again.');return}
   let pcm;
   try{pcm=new Float32Array(size)}
   catch{fail('Not enough memory to finish the recording. Try a shorter take.');return}
   for(let p=0;p<pages.length;p++){
    const page=pages[p],offset=p*rate,n=Math.min(rate,size-offset);
    for(let j=0;j<n;j++)pcm[offset+j]=page[j]/32768;
   }
   pages.length=0;
   done({pcm,rate,transcript:spokenError?'':transcript,clipped:size===cap});
  }
  function stop(){
   if(stopped)return;
   stopped=true;disconnect();
   if(!recEnded){
    finalWait=setTimeout(finish,1600);
    try{rec.stop()}catch{finish()}
   }else finish();
  }
  function got(samples){
   if(stopped||!samples?.length)return;
   let power=0;
   for(let i=0;i<samples.length&&size<cap;i++){
    const v=samples[i];power+=v*v;sum+=v;
    if(++count!==factor)continue;
    if(size%rate===0){
     try{pages.push(new Int16Array(rate))}
     catch{stop();return}
    }
    pages[pages.length-1][size%rate]=Math.max(-32768,Math.min(32767,Math.round(sum/count*32768)));
    sum=0;count=0;size++;
   }
   chunk(Math.sqrt(power/samples.length),size/rate);
   if(size===cap)stop();
  }
  function recognise(){
   if(!dictate||!Recogniser)return;
   try{
    rec=new Recogniser();rec.lang='en-AU';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
    rec.onresult=e=>{
     if(finished)return;
     const words=[];
     for(let i=0;i<e.results.length;i++)words.push(e.results[i][0].transcript);
     transcript=words.join(' ').trim();
     if(transcript)partial(transcript);
    };
    rec.onerror=e=>{if(!stopped&&!transcript)spokenError=true};
    rec.onend=()=>{recEnded=true;if(stopped&&!finished)finish()};
    recEnded=false;rec.start();
   }catch{recEnded=true;spokenError=true}
  }
  async function init(){
   if(!AC||!navigator.mediaDevices?.getUserMedia)throw Error('Mic access is unavailable here. Use Import to open a voice memo.');
   ctx=new AC();
   const resumed=ctx.resume().catch(()=>{});
   watchdog=setTimeout(()=>{if(!stopped){abort();fail('Mic access timed out. Check permission or import audio.')}},25000);
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,autoGainControl:false,echoCancellation:false,noiseSuppression:false}});
   if(stopped){stream.getTracks().forEach(t=>t.stop());return}
   await resumed;
   if(stopped)return;
   factor=Math.ceil(ctx.sampleRate/rateLimit);
   rate=Math.round(ctx.sampleRate/factor);cap=rate*BrushSound.maxSeconds;
   input=ctx.createMediaStreamSource(stream);
   output=ctx.createGain();output.gain.value=0;
   if(ctx.audioWorklet&&window.AudioWorkletNode){
    const url=URL.createObjectURL(new Blob([worklet],{type:'text/javascript'}));
    try{
     await ctx.audioWorklet.addModule(url);
     if(stopped)return;
     processor=new AudioWorkletNode(ctx,'voice-take',{channelCount:1,channelCountMode:'explicit'});
     processor.port.onmessage=e=>got(e.data);
    }catch{processor=null}finally{URL.revokeObjectURL(url)}
   }
   if(stopped)return;
   if(!processor){
    if(!ctx.createScriptProcessor)throw Error('Audio capture is unavailable. Import a voice memo instead.');
    processor=ctx.createScriptProcessor(1024,1,1);
    processor.onaudioprocess=e=>got(e.inputBuffer.getChannelData(0));
   }
   input.connect(processor);processor.connect(output);output.connect(ctx.destination);
   clearTimeout(watchdog);timer=setTimeout(stop,BrushSound.maxSeconds*1000+200);
   stream.getAudioTracks()[0].onended=stop;
   ready();recognise();
  }
  init().catch(e=>{
   if(stopped)return;
   abort();
   fail(e.name==='NotAllowedError'||e.name==='SecurityError'?'Mic access was blocked. Import a memo or allow microphone access in a browser.':e.name==='Error'?e.message:'No usable microphone. Check access or import a short audio clip.');
  });
  return {abort,stop};
 }
 return {begin,decode,hasSpeech:!!Recogniser};
})();
