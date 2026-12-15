const BrushSound=(()=>{
 const maxSeconds=600;
 const limit=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
 const mean=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length);
 const q=(xs,p)=>xs.length?[...xs].sort((a,b)=>a-b)[Math.round(p*(xs.length-1))]:0;
 // Both waveform events and pitch frames are sorted. A cue near the end
 // of a long recording should not need to scan the whole song.
 function lower(items,time){
  let a=0,b=items.length;
  while(a<b){
   const i=(a+b)>>>1,x=items[i];
   if((typeof x==='number'?x:x.at)<time)a=i+1;else b=i;
  }
  return a;
 }
 // A small PCM reader lets the built-in example work without starting the audio system.
 function readPCM(bytes,maxRate=Infinity){
  const d=new DataView(bytes), str=(at)=>String.fromCharCode(...new Uint8Array(bytes,at,4));
  if(d.byteLength<44||str(0)!=='RIFF'||str(8)!=='WAVE')return null;
  let rate=0,channels=0;
  for(let offset=12;offset+8<=d.byteLength;){
   const tag=str(offset),n=d.getUint32(offset+4,true);
   offset+=8;
   if(offset+n>d.byteLength)return null;
   if(tag==='fmt '&&n>=16){
    if(d.getUint16(offset,true)!==1||d.getUint16(offset+14,true)!==16)return null;
    channels=d.getUint16(offset+2,true);rate=d.getUint32(offset+4,true);
    if(channels<1||channels>8||rate<4000||rate>192000)return null;
   }
   if(tag==='data'&&rate){
    const length=Math.floor(n/2/channels);
    if(length>maxSeconds*rate)throw RangeError('Choose a track up to 10 minutes.');
    const target=Math.min(maxRate,rate),pcm=new Float32Array(Math.round(length*target/rate));
    let a=0;
    for(let j=0;j<pcm.length;j++){
     const b=Math.min(length,Math.floor((j+1)*rate/target))*channels;
     let sum=0;
     for(let i=a;i<b;i++)sum+=d.getInt16(offset+2*i,true);
     pcm[j]=sum/32768/(b-a);a=b;
    }
    return {pcm,rate:target,clipped:false};
   }
   offset+=n+(n%2);
  }
  return null;
 }
 function wav(pcm,rate){
  const a=new ArrayBuffer(44+pcm.length*2),v=new DataView(a);
  const put=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  const n=(o,x)=>v.setUint32(o,x,true),h=(o,x)=>v.setUint16(o,x,true);
  put(0,'RIFF');n(4,a.byteLength-8);put(8,'WAVEfmt ');n(16,16);h(20,1);h(22,1);n(24,rate);n(28,rate*2);h(32,2);h(34,16);put(36,'data');n(40,a.byteLength-44);
  for(let j=0;j<pcm.length;j++)v.setInt16(44+j*2,Math.round(limit(pcm[j],-1,1)*32767),true);
  return a;
 }
 function downsample(pcm,rate){
  const r=rate/8000, samples=new Float32Array(Math.floor(pcm.length/r));
  let last=0,hp=0;
  for(let j=0;j<samples.length;j++){
   const a=Math.floor(j*r),b=Math.max(a+1,Math.floor((j+1)*r));
   let sum=0;for(let i=a;i<b;i++)sum+=pcm[i]||0;
   const x=sum/(b-a);hp=x-last+.965*hp;last=x;samples[j]=hp;
  }
  return samples;
 }
 function pitch(s,offset,size){
  const corr=new Float32Array(127);
  for(let lag=14;lag<corr.length;lag++){
   let cross=0,energy=1e-12;
   for(let i=offset;i<offset+size-lag;i++){
    const x=s[i],y=s[i+lag];
    cross+=x*y;energy+=x*x+y*y;
   }
   corr[lag]=2*cross/energy;
  }
  let best=0;
  for(let i=15;i<126;i++)if(corr[i]>.56&&corr[i]>corr[i-1]&&corr[i]>=corr[i+1]&&corr[i]>corr[best]+.065)best=i;
  if(!best)return 0;
  const a=corr[best-1],b=corr[best],c=corr[best+1];
  return 8000/(best+.5*(a-c)/(a+c-2*b||-1));
 }
 function analyse(pcm,rate){
  const duration=pcm.length/rate,long=duration>20;
  const s=downsample(pcm,rate),size=320,hop=long?192:96,dt=hop/8000,frames=[];
  for(let off=0;off+size<=s.length;off+=hop){
   let power=0;
   for(let j=off;j<off+size;j++)power+=s[j]**2;
   const db=10*Math.log10(power/size+1e-12);
   frames.push({off,db,hz:0,at:frames.length*dt+.02});
  }
  const top=q(frames.map(f=>f.db),long ? .999 : .99);
  if(!frames.length||top< -62)throw Error('Too quiet to draw. Move closer to the mic and try again.');
  const floor=q(frames.map(f=>f.db),.09);
  const gate=Math.max(top-34,Math.min(top-18,floor+8));
  const active=[];
  // Keep transient timing at 24 ms for songs but bound the substantially
  // costlier pitch estimation work. Short voice takes retain the original grid.
  const stride=Math.max(1,Math.ceil(frames.length/3200));
  let measured=-stride,hz=0;
  for(let i=0;i<frames.length;i++){
   const f=frames[i];
   if(f.db<gate)continue;
   if(i-measured>=stride||active.at(-1)?.index!==i-1){
    hz=pitch(s,f.off,size);measured=i;
   }
   f.index=i;f.hz=hz;
   active.push(f);
  }
  if(active.length<9)throw Error('Try a longer take with a clear sound.');
  const hi=q(active.map(f=>f.db),.91),lo=q(active.map(f=>f.db),.13);
  const hzList=active.filter(f=>f.hz>0).map(f=>f.hz),mid=q(hzList,.5),anchor=Math.sqrt(q(hzList,.15)*q(hzList,.85));
  const pauses=[],peaks=[],radius=long?2:4,history=long?6:11;
  let last=-100;
  active.forEach((f,i)=>{
   const prev=active[i-1];
   const gap=prev?(f.index-prev.index-1)*dt:0;
   if(gap>=.12)pauses.push({where:i/active.length,duration:gap,at:f.at-gap/2});
   const near=frames.slice(Math.max(0,f.index-radius),f.index+radius+1);
   const earlier=frames.slice(Math.max(0,f.index-history),Math.max(0,f.index-radius+1));
   const rise=f.db-(earlier.length?mean(earlier.map(g=>g.db)):gate);
   f.level=limit((f.db-(hi+lo)/2)/Math.max(7,(hi-lo)/2)+limit((hi+21)/25,-.42,.32),-1,1);
   f.emphasis=limit(.58*limit((f.db-hi+14)/14)+.42*limit(rise/16));
   if(f.db>=hi-17&&rise>2&&near.every(g=>g.db<=f.db)&&f.at-last>.095){
    peaks.push(f.at);last=f.at;
   }
  });
  const meter=Array.from({length:112},(_,i)=>{
   const a=Math.floor(i*frames.length/112),b=Math.max(a+1,Math.floor((i+1)*frames.length/112));
   const group=frames.slice(a,b);
   return {v:limit((Math.max(...group.map(f=>f.db))-gate+3)/Math.max(8,top-gate+3)),p:q(group.filter(f=>f.hz>0).map(f=>f.hz),.5)};
  });
  return {active,peaks,pauses,mid,hi,gate,dt,meter,anchor,duration};
 }
 // Slice by timeline, not by active-frame count. Preserve song-wide pitch
 // and loudness references so quiet words remain quieter across cue changes.
 function section(data,start=0,end=data.duration){
  const a=limit(start,0,data.duration),b=limit(end,a,data.duration),duration=b-a;
  if(!(duration>0))throw RangeError('Give the caption a positive duration.');
  if(!a&&b===data.duration)return data;
  const {mid,hi,gate,dt,anchor}=data,pauses=[];
  const active=data.active.slice(lower(data.active,a),lower(data.active,b)).map(f=>({
   ...f,at:f.at-a,index:Math.round((f.at-a)/dt),off:Math.round((f.at-a)*8000)
  }));
  const peaks=data.peaks.slice(lower(data.peaks,a),lower(data.peaks,b)).map(t=>t-a);
  // A caption may land entirely in a rest. Give it a neutral schedule
  // instead of stealing a neighbouring note or producing NaN transforms.
  if(!active.length){
   const count=Math.max(2,Math.ceil(duration/.09));
   for(let i=0;i<count;i++){
    const at=duration*i/count;
    active.push({at,index:Math.round(at/dt),off:Math.round(at*8000),db:-120,hz:0,level:0,emphasis:0});
   }
  }else for(let i=1;i<active.length;i++){
   const f=active[i],gap=(f.index-active[i-1].index-1)*dt;
   if(gap>=.12)pauses.push({where:i/active.length,duration:gap,at:f.at-gap/2});
  }
  const meter=data.meter.slice(Math.floor(a/data.duration*data.meter.length),Math.ceil(b/data.duration*data.meter.length));
  return {active,peaks,pauses,mid,hi,gate,dt,meter,anchor,duration};
 }
 // Long, unbroken finishes can take up more than half a delivery. Find
 // short consonant breaks before a sustained note instead of dividing its
 // vowel between several words. Where evidence is weak keep normal timing.
 function heldFinish(sound,words){
  const {active,pauses,dt}=sound;
  const parts=words.split(' '),first=active[0].at,last=active.at(-1).at;
  if(parts.length<2||pauses.length||last-first<.17*words.replace(/[^A-Z0-9]/g,'').length)return null;
  let run=0,gaps=0;
  for(let i=active.length-1;i>=0;i--){
   if(!active[i].hz){if(++gaps>5)break}
   else {gaps=0;run++}
  }
  if(run*dt<Math.max(.48,(last-first)*.31))return null;
  const breaks=[];
  for(let i=5;i<active.length-6;i++){
   if(active[i].hz||active[i].at-first<.165)continue;
   const prev=active.slice(i-5,i).filter(f=>f.hz);
   if(prev.length<4)continue;
   let j=i;
   while(j<active.length&&!active[j].hz)j++;
   const next=active.slice(j,j+6).filter(f=>f.hz);
   if(next.length>=4&&last-active[i].at>.25){
    const shift=Math.abs(Math.log2(q(next.map(f=>f.hz),.5)/q(prev.map(f=>f.hz),.5)));
    const before=mean(prev.map(f=>f.db)),dip=before-Math.min(...active.slice(i,j).map(f=>f.db));
    if(shift>.045||dip>2.5||j-i>=3)breaks.push(active[i].at);
   }
   i=j-1;
  }
  if(breaks.length<parts.length-1)return null;
  const starts=[Math.max(0,first-.025)];
  let budget=Math.min(.15,(last-first)*.82/words.replace(/[^A-Z0-9]/g,'').length);
  for(const word of parts.slice(0,-1)){
   const prev=starts.at(-1),target=prev+Math.max(.24,word.replace(/[^A-Z0-9]/g,'').length*budget);
   const pick=breaks.filter(t=>t>prev+.16).sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0];
   if(!pick||Math.abs(pick-target)>.32)return null;
   starts.push(pick);
  }
  return last-starts.at(-1)>=run*dt*.9?starts:null;
 }
 function project(sound,words,power=1,routes=[true,true,true,true,true],starts=null){
  const chars=words.replaceAll(' ','');
  const n=chars.length;
  if(!n||!power||!routes.some(Boolean))return [];
  const {active,pauses,peaks,mid,anchor,dt}=sound;
  const spaces=[],seams=new Map(),segments=[[0,0]];
  let count=0;
  for(const ch of words){if(ch===' ')spaces.push(count);else count++}
  for(const p of [...pauses].sort((a,b)=>b.duration-a.duration)){
   if(n<2)break;
   const edge=p.where*n;
   let index=limit(Math.round(edge),1,n-1);
   const close=spaces.filter(i=>!seams.has(i)).sort((a,b)=>Math.abs(a-edge)-Math.abs(b-edge))[0];
   if(close&&(spaces.length===pauses.length||Math.abs(close-edge)<=Math.max(1.25,n*.18)))index=close;
   if(seams.has(index))continue;
   if(segments.some(([x,y])=>(x-index)*(y-p.where)<0))continue;
   seams.set(index,p.duration);segments.push([index,p.where]);
  }
  // Manual word starts govern which audio frames shape each letter as well
  // as when it appears. Keep neighbouring windows monotone for rapid takes.
  if(starts&&starts.length===spaces.length+1){
   segments.length=0;
   starts.forEach((t,j)=>{
    segments.push([j?spaces[j-1]:0,lower(active,t)/active.length]);
   });
  }
  segments.push([n,1]);segments.sort((a,b)=>a[0]-b[0]);
  const mapped=[];
  for(let j=1;j<segments.length;j++){
   const [left,start]=segments[j-1],[right,end]=segments[j];
   for(let i=left;i<right;i++){
    const slice=(end-start)/(right-left);
    const a=Math.min(active.length-1,Math.floor(active.length*(start+(i-left)*slice)));
    const b=Math.min(active.length,Math.max(a+1,Math.round(active.length*(start+(i+1-left)*slice))));
    const range=active.slice(a,b),center=range[Math.floor(range.length/2)].at;
    const nearby=active.slice(lower(active,center-.135),lower(active,center+.135)).filter(f=>Math.abs(f.at-center)<.135&&f.hz);
    const freq=q(nearby.map(f=>f.hz).concat(range.filter(f=>f.hz).map(f=>f.hz)),.5);
    const tone=freq&&mid?limit(3.1*Math.log2(freq/anchor)+.18*Math.log2(mid/146),-1,1):0;
    const level=.65*mean(range.map(f=>f.level))+.35*q(range.map(f=>f.level),.82);
    const accent=q(range.map(f=>f.emphasis),.8);
    const next=lower(peaks,center);
    const near=next&&(next===peaks.length||center-peaks[next-1]<=peaks[next]-center)?next-1:next;
    const d1=peaks[near]-peaks[near-1],d2=peaks[near+1]-peaks[near];
    const interval=mean([d1,d2].filter(t=>t>.08&&t<.48))||Math.min(.48,(b-a)*dt*3);
    const rhythm=limit(.55*(interval-.24)/.19+.45*((b-a)*dt-.085)/.112,-1,1);
    const pause=seams.get(i)||0;
    const value=(channel,x)=>routes[channel]?x*power:0;
    mapped.push({weight:value(0,level),pitch:value(1,tone),beat:value(2,rhythm),
     gap:value(3,pause?limit((pause+.06)/.52):0),accent:value(4,accent),at:center});
   }
  }
  return mapped;
 }
 return {analyse,section,project,heldFinish,readPCM,wav,maxSeconds};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=BrushSound;
