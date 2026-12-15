// Local audio-to-letter analysis. No speech service, network or dependencies.
(() => {
  'use strict';
  const FPS=25, N=2048, HALF=N/2, TAU=2*Math.PI;
  const notes=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const clip=(x,hi=1)=>Math.min(hi,Math.max(0,x));
  const round=x=>Math.round(x*1e4)/1e4;
  const db=x=>10*Math.log10(1e-12+x);
  const mean=(xs,a=0,b=xs.length)=>{
    let s=0;
    for(let k=a;k<b;k++)s+=xs[k];
    return s/Math.max(1,b-a);
  };
  const percentile=(xs,q)=>{
    const sorted=xs.slice().sort();
    return sorted[Math.floor(q*(sorted.length-1))];
  };
  const smoothed=(x,amt)=>{
    const a=Math.exp(-1.5/amt),y=x.slice();
    for(let i=1;i<x.length;i++)y[i]+=a*(y[i-1]-y[i]);
    for(let i=x.length-2;i>=0;i--)y[i]+=a*(y[i+1]-y[i]);
    return y;
  };

  // Is a regular A5 pulse present? Test both phase and the short raised-cosine
  // envelope. An ordinary sustained A, including a tuning tone, must not match.
  function pulseClock(x,rate){
    const size=Math.round(rate*.13), step=rate*2;
    const start=Math.round(rate*.5), count=Math.floor((x.length-start-size)/step)+1;
    if(count<5||count>100)return null;
    const re=new Float32Array(size),im=re.slice();
    let power=0;
    for(let k=0;k<size;k++){
      const w=Math.sin(Math.PI*k/size)**2,angle=TAU*880*k/rate;
      re[k]=w*Math.cos(angle);im[k]=w*Math.sin(angle);
      power+=w*w/2;
    }
    const project=pos=>{
      let a=0,b=0;
      for(let k=0;k<size;k++){a+=x[pos+k]*re[k];b+=x[pos+k]*im[k]}
      return [a/power,b/power];
    };
    const samples=Math.min(count,8);
    let best=0,first=start;
    for(let shift=-.06;shift<=.061;shift+=.002){
      const pos=start+Math.round(shift*rate);
      if(pos+(samples-1)*step+size>x.length)break;
      let a=0,b=0;
      for(let j=0;j<samples;j++){
        const [r,i]=project(pos+j*step);
        a+=r;b+=i;
      }
      const strength=Math.hypot(a,b)/samples;
      if(strength>best){first=pos;best=strength}
    }
    if(best<.0001)return null;
    if(Math.abs(first-start)<.004*rate)first=start;
    const coords=[],offsets=[];
    for(let p=first;p+size<=x.length;p+=step){
      coords.push(project(p));offsets.push(p);
    }
    const r=percentile(Float32Array.from(coords,p=>p[0]),.5);
    const i=percentile(Float32Array.from(coords,p=>p[1]),.5);
    const mag=Math.hypot(r,i);
    if(mag<.0001)return null;
    const matches=coords.filter(([a,b],j)=>Math.hypot(a-r,b-i)<.23*mag
      && Math.hypot(...project(offsets[j]-size))<.45*mag);
    if(matches.length<Math.max(5,coords.length*(coords.length >= 12 ? .68 : .8)))return null;
    // Remove only the coherent pulse from our decimated working copy.
    for(const p of offsets)for(let k=0;k<size;k++)x[p+k]-=r*re[k]+i*im[k];
    return offsets.map(p=>({time:round(p/rate),peak:round(p/rate+.065)}));
  }

  function onsetGrid(attack,duration){
    const count=Math.min(100,Math.max(3,Math.round(duration/2)));
    const span=duration*FPS/count;
    const marks=[];
    for(let j=0;j<count;j++){
      const center=j*span;
      let idx=Math.round(center),best=.12;
      // Leave each mark enough room to draw before the next one arrives.
      if(j)for(let n=Math.ceil(center-.31*span);n<=center+.31*span;n++){
        const v=attack[n]-.85*Math.abs(center-n)/span;
        if(v>best){best=v;idx=n}
      }
      let peak=idx;
      const end=Math.min(attack.length,idx+Math.max(2,Math.floor(.13*span)));
      for(let n=idx+1;n<end;n++)if(attack[n]>attack[peak])peak=n;
      marks.push({time:idx/FPS,peak:peak/FPS});
    }
    return marks;
  }

  async function analyse(input,sampleRate,onProgress=()=>{},aborted=()=>false){
    if(!input?.length||!Number.isFinite(sampleRate)||sampleRate<2000)
      throw new Error('Choose a playable audio file.');
    const duration=input.length/sampleRate;
    if(duration<.4||duration>601)throw new Error('Choose a clip between 1 second and 10 minutes.');
    let lastYield=0;
    function check(){
      if(aborted())throw new DOMException('Analysis stopped','AbortError');
    }
    async function progress(value){
      check();onProgress(clip(value));
      if(value<1&&Date.now()-lastYield>24){
        await new Promise(resolve=>setTimeout(resolve,0));lastYield=Date.now();
      }
      check();
    }
    await progress(0);
    const rate=Math.min(16000,Math.floor(sampleRate)),ratio=sampleRate/rate;
    const len=Math.ceil(duration*FPS),x=new Float32Array(Math.floor(input.length/ratio));
    // Average source intervals into a small mono buffer. Never touch the source.
    let largest=0;
    for(let j=0;j<x.length;j++){
      const l=j*ratio,r=l+ratio,a=Math.floor(l),b=Math.floor(r);
      let v=input[a]*(a+1-l);
      for(let u=a+1;u<b;u++)v+=input[u];
      if(b<input.length)v+=input[b]*(r-b);
      v=Number.isFinite(v)?v/ratio:0;
      largest=Math.max(largest,Math.abs(v));x[j]=v;
      if((j&262143)===262143)await progress(.1*j/x.length);
    }
    if(largest<1e-7)throw new Error('This clip is silent. Try a recording with sound.');
    const clock=pulseClock(x,rate);
    await progress(.1);

    // Radix-2 FFT. Reuse the Hann window, twiddles and sample buffers.
    const rev=new Uint16Array(N),hann=new Float32Array(N);
    const re=new Float32Array(N),im=new Float32Array(N);
    const wr=new Float32Array(HALF),wi=new Float32Array(HALF);
    for(let k=0;k<N;k++){
      rev[k]=(rev[k>>1]>>1)|((k&1)*HALF);
      hann[k]=.5-.5*Math.cos(TAU*k/N);
      if(k<HALF){wr[k]=Math.cos(TAU*k/N);wi[k]=-Math.sin(TAU*k/N)}
    }
    const frequencies=new Float32Array(HALF),bins=new Int8Array(HALF);
    for(let k=0;k<HALF;k++){
      frequencies[k]=k*rate/N;
      bins[k]=Math.floor(Math.log(frequencies[k]/48)*32/Math.log(7600/48));
    }
    const vectors=Array.from({length:36},()=>new Float32Array(len));
    const flux=new Float32Array(len),pitch=flux.slice(),tonal=flux.slice();
    const power=new Float32Array(HALF),prev=power.slice();
    for(let frame=0;frame<len;frame++){
      const left=Math.round(rate*frame/FPS)-HALF;
      im.fill(0);
      for(let k=0;k<N;k++)re[rev[k]]=left+k>=0&&left+k<x.length?x[left+k]*hann[k]:0;
      for(let half=1;half<N;half*=2){
        const stride=HALF/half;
        for(let base=0;base<N;base+=half*2){
          for(let a=base,z=0;a<base+half;a++,z+=stride){
            const b=a+half,cr=wr[z]*re[b]-wi[z]*im[b],ci=wr[z]*im[b]+wi[z]*re[b];
            re[b]=re[a]-cr;im[b]=im[a]-ci;
            re[a]+=cr;im[a]+=ci;
          }
        }
      }
      let body=0,bass=0,mid=0,top=0,diff=0;
      for(let k=1;k<HALF;k++){
        const f=frequencies[k],s=power[k]=(re[k]*re[k]+im[k]*im[k])*(16/(N*N));
        if(f<18)continue;
        body+=s;
        if(f<210)bass+=s;
        if(f>=300&&f<1650)mid+=s;
        if(f>=1800)top+=s;
        const b=bins[k];
        if(b>=0&&b<32)vectors[b+4][frame]+=s;
        const amplitude=Math.sqrt(s);
        diff+=Math.max(0,amplitude-prev[k]);prev[k]=amplitude;
      }
      flux[frame]=diff;
      vectors[0][frame]=body;vectors[1][frame]=bass;vectors[2][frame]=mid;vectors[3][frame]=top;
      // Salient peak plus partials. Use a parabolic fit to log power for
      // sub-bin pitch and fold octaves only for the letter display.
      let best=0,loud=0;
      for(let k=Math.max(2,Math.ceil(49*N/rate));k<HALF-1&&frequencies[k]<=2100;k++){
        if(power[k]<power[k-1]||power[k]<=power[k+1])continue;
        const l=db(power[k-1]),m=db(power[k]),r=db(power[k+1]);
        const center=k+.5*(l-r)/(l+r-2*m||1);
        let sal=Math.sqrt(power[k]);
        for(let h=2;h<=4;h++){
          const a=Math.round(center*h);
          if(a<HALF)sal+=Math.min(sal,Math.sqrt(power[a]))/h;
        }
        if(frequencies[k]<130)sal*=.63;
        if(sal>best){
          best=sal;loud=power[k];
          pitch[frame]=Math.round(69+12*Math.log2(center*rate/N/440));
        }
      }
      tonal[frame]=clip(Math.sqrt(loud/(body+1e-12))*1.6);
      if((frame&63)===63)await progress(.1+.75*frame/len);
    }
    await progress(.85);
    const ref=percentile(vectors[0],.99);
    const bands=vectors.map((xs,j)=>{
      const top=db(Math.max(1e-10,ref*.00001,percentile(xs,.99)));
      const range=[40,36,37,38][j]||42;
      return smoothed(xs.map(v=>clip(1+(db(v)-top)/range,1.05)),[2,1.65,1.05,.85][j]||1.75);
    });
    const [body,bass,mid,top]=bands;
    const base=smoothed(flux,5);
    const delta=flux.map((x,i)=>Math.max(0,x-base[i]));
    const ceiling=Math.max(.00001,percentile(delta,.995),Math.sqrt(ref)*.045);
    const attack=smoothed(delta.map(x=>clip(x/ceiling)),.65);
    const average=smoothed(body,15);
    const energy=body.map((x,i)=>clip(x+1.35*(x-average[i])));
    const conf=smoothed(tonal.map((v,i)=>v*clip((body[i]-.09)*1.7)),1);
    const contour=smoothed(pitch.map((m,i)=>m&&conf[i]>.035?m:69),1.4);
    await progress(.94);
    const ticks=clock||onsetGrid(attack,duration);
    ticks.forEach((mark,j)=>{
      const end=Math.min(len,Math.ceil((ticks[j+1]?.time??duration)*FPS));
      const start=Math.min(end-1,Math.ceil((mark.time+(clock?.14:0))*FPS));
      const votes=new Float32Array(128);
      let best=0,m=clock?81:69;
      for(let k=start;k<end;k++){
        if(!pitch[k])continue;
        const score=votes[pitch[k]]+=conf[k]**1.5*(.05+body[k]);
        if(score>best){m=pitch[k];best=score}
      }
      const tone=best<Math.min(.23,.025*(end-start));
      if(tone&&clock)m=81;
      while(m<49)m+=12;
      while(m>84)m-=12;
      const avg=xs=>round(mean(xs,start,end));
      Object.assign(mark,{note:notes[m%12],m,tone,a:avg(body),b:avg(bass),h:avg(top),r:avg(attack)});
    });
    const channels=[],spectrum=[];
    for(let i=0;i<len;i++){
      channels.push([body[i],bass[i],mid[i],top[i],attack[i],contour[i],conf[i],energy[i]].map(round));
      const row=[];
      for(let j=4;j<36;j++)row.push(round(bands[j][i]));
      spectrum.push(row);
    }
    await progress(1);
    return {ticks,channels,spectrum,duration};
  }
  globalThis.MusicAnalysis={analyse};
})();
