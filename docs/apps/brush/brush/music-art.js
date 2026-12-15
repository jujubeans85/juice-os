// The same score, brushes and playback cursor serve the stage, stills and film.
const MusicArt=(function musicFactory(){
'use strict'
const createCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const loadImage=src=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(Error('A letter could not load. Try Slipstream.'));im.src=src})
const hand={}
async function hands(){
 for(let i=0;i<4;i++)for(let ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'){
  let s=FONT_JUICE_CAPTURE03.glyphs[ch][i]
  let h=await loadImage(s)
  let c=createCanvas(h.width,h.height),v=c.getContext('2d')
  v.drawImage(h,0,0);v.globalCompositeOperation='source-in'
  let inks=['#7bddd9','#ffda91','#fffbde','#dfa062','#00121a']
  hand[ch+i]=inks.map(col=>{v.fillStyle=col;v.fillRect(0,0,h.width,h.height);let z=createCanvas(h.width,h.height);z.getContext('2d').drawImage(c,0,0);return z})
 }
}

let ready
async function face(style,label){
 const entries=Sketch.entries(),tiles={},handStyle=['mine','hand','chisel'].includes(style)
 async function tile(key,word){
  if(handStyle)await Hand.prepare(style,word,0,entries)
  const svg=handStyle?Hand.draw(style,word,0,'art',true,[],entries,style==='chisel'?'#ffb674':'#ebfff4'):Lettering.draw(style,word,.82,0,'art',true,[])
  let img=await loadImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg))
  const factor=Math.min(1,(key==='title'?1440:620)/Math.max(img.width,img.height))
  let c=createCanvas(Math.ceil(img.width*factor),Math.ceil(img.height*factor))
  c.getContext('2d').drawImage(img,0,0,c.width,c.height)
  tiles[key]=c
 }
 if(!label&&style!=='loop')for(let ch of 'ABCDEFG')await tile(ch,ch)
 if(style==='loop'&&/^[A-Z]{1,3} [A-Z]{4,6} [A-Z]{2,7} [A-Z]{4,6}$/.test(label))tiles.words=label.split(' ')
 else if(label)await tile('title',label)
 return tiles
}
function create(D,output){
let tiles={}
const {sin,cos,PI,exp,pow,floor,sqrt,abs,min,max}=Math,TAU=PI*2,eps=.00001
const cl=(v,l=0,r=1)=>max(l,min(r,v)),smooth=x=>cl(x)**2*(3-2*cl(x)),ease=(x,a,b)=>smooth((x-a)/(b-a)),dec=(v,r)=>v<0?0:exp(-v*r),mix=(a,b,f)=>a+f*(b-a)
let seed=7,ran=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const n=output.width,R=n/1200,count=D.ticks.length
let g=output.getContext("2d")
function setup(c){g=c.getContext('2d');g.setTransform(R,0,0,R,n/2,n/2);g.lineJoin=g.lineCap='round';g.imageSmoothingEnabled=true;g.imageSmoothingQuality='low'}
function layer(fn){let c=createCanvas(n,n),p=g;setup(c);fn();g=p;return c}
function draw(c,f=1){if(f<=0)return;let prev=g.globalAlpha;g.globalAlpha=prev*cl(f);g.drawImage(c,-600,-600,1200,1200);g.globalAlpha=prev}
function fade(f,fn){if(f<=0)return;g.save();g.globalAlpha*=cl(f);fn();g.restore()}
function grad(p,stops){for(let [t,c] of stops)p.addColorStop(t,c);return p}
function wash(x,y,r,c,f=1){if(f<=0)return;let u=g.globalAlpha;g.globalAlpha*=cl(f);g.fillStyle=grad(g.createRadialGradient(x,y,0,x,y,r),[[0,c],[1,c.slice(0,7)+'00']]);g.fillRect(x-r,y-r,2*r,2*r);g.globalAlpha=u}
function dot(x,y,r,c){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=c;g.fill()}

const shapes=new WeakMap()
function path(points){
 let p=new Path2D(),len=0,dist=[0]
 p.moveTo(...points[0])
 for(let i=1;i<points.length;i++){
  p.lineTo(...points[i]);len+=Math.hypot(points[i-1][0]-points[i][0],points[i-1][1]-points[i][1])
  dist.push(len)
 }
 shapes.set(p,{points,len,dist})
 return p
}
function seg(p,f=1,start=0){
 if(f>=1&&start<=0)return p
 let sh=shapes.get(p);if(!sh)return p
 let {points,len,dist}=sh
 function point(pos){
   let n=1;while(n<points.length-1&&dist[n]<pos)n++
   let a=points[n-1],b=points[n],t=(pos-dist[n-1])/max(.00001,dist[n]-dist[n-1])
   return [mix(a[0],b[0],t),mix(a[1],b[1],t)]
 }
 let a=cl(start)*len,b=cl(f)*len,arr=[point(a)]
 for(let x=1;x<dist.length;x++)if(dist[x]>a&&dist[x]<b)arr.push(points[x])
 arr.push(point(b));return path(arr)
}

function line(p,w,c,x=0,y=0){if(x||y)g.translate(x,y);g.strokeStyle=c;g.lineWidth=w;g.stroke(p);if(x||y)g.translate(-x,-y)}
function arc(r,f,l,w,c){g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.arc(0,0,r,f-PI/2,l-PI/2);g.stroke()}
function polar(r,a){return [r*sin(a),-r*cos(a)]}
const sun='#ffaf54',sunlight='#ffedb5',cream='#fff9dd',ice='#aafdf3',teal='#15aea9',night='#010c15'
function star(x,y,size,k=1,hot=true){
 if(size<.35||k<=0)return
 g.save();g.translate(x,y);g.globalAlpha*=cl(k)
 const col=hot?sun:ice
 wash(0,0,size*2,col,.18);wash(0,0,size*.62,col,.56)
 g.scale(size,size);g.fillStyle=hot?'#fffbe0':'#e2fff9'
 g.beginPath();g.moveTo(0,-1)
 g.quadraticCurveTo(.04,-.035,.85,0);g.quadraticCurveTo(.04,.035,0,1);g.quadraticCurveTo(-.04,.035,-.85,0);g.quadraticCurveTo(-.04,-.035,0,-1)
 g.fill();g.restore()
}
function pen(ch,i,x,y,w,h,color,ang=0){
 let im=hand[ch+(i%4)][color];g.save();g.translate(x,y);if(ang)g.rotate(ang);g.drawImage(im,-w/2,-h/2,w,h);g.restore()
}
const stars=Array.from({length:154},()=>[TAU*ran(),ran(),ran(),ran()*TAU])
const fieldSeed=seed
function field(showRing=true){
 seed=fieldSeed
 g.fillStyle='#02070d';g.fillRect(-602,-602,1204,1204)
 wash(-70,-90,766,'#094754',.72);wash(30,95,580,'#093d48',.63)
 wash(230,200,510,'#15333b',.46);wash(-240,-200,490,'#13706d',.28)
 for(let i=0;i<105;i++){
  let a=ran()*TAU,r=240+ran()*211;g.save();g.rotate(a);g.translate(0,r);g.scale(1,.22+ran()*.76);wash(0,0,50+ran()*275,ran()>.56?'#228d98':'#00050d',ran()*.2);g.restore()
 }
 for(let i=0;i<17500;i++){
  let a=TAU*ran(),r=40+ran()**.65*728,th=ran()
  let [x,y]=polar(r,a)
  g.globalAlpha=ran()*(th>.94?.65:.26)
  let rr=.24+ran()**4*(th>.96?1.25:.5)
  dot(x,y,rr,i%5===0?sun:i%2?'#a4d7d8':'#459699')
 }
 g.globalAlpha=1
 if(!showRing)return
 // The outer rim is an imprint of the detected passages, sampled once.
 for(let j=0;j<count;j++){
  let b=D.ticks[j],a=TAU*j/count
  for(let k=0;k<14;k++){
   let rad=550+ran()*(5+16*b.a),theta=a+ran()*6/count
   arc(rad,theta,theta+ran()*.0018+.0003,.35+ran()*.95,k%4?'#56988b75':'#ffcb806b')
  }
  let rr=546+16*b.a
  arc(rr,a+.005,a+5.8/count,.45+b.a*.7,j%4===0?'#f8bc718f':'#33899183')
 }
 for(let [r,w,c] of [[490,.82,'#cfa36974'],[495,.35,'#ffcc8270'],[538,.7,'#f4ba72ab'],[542,.65,'#a673344d'],[575,.45,'#246366a0']])arc(r,0,TAU,w,c)
 for(let j=0;j<count;j++){
  let a=TAU*j/count;line(path([polar(538,a),polar(541+D.ticks[j].a*5,a)]),.88,'#dbb17e8c')
  dot(...polar(516,a),1.15,'#87aeae88')
  if(j%max(1,Math.round(count/13))===0){dot(...polar(575,a),2.3,sunlight);arc(575,a+.012,a+.098,.9,'#d8ab6c')}
 }
 let im=g.getImageData(0,0,n,n),data=im.data
 for(let i=0;i<data.length;i+=4){let s=(ran()+ran()-1)*9.5;data[i]+=s*.72;data[i+1]+=s;data[i+2]+=s}
 g.save();g.resetTransform();g.putImageData(im,0,0);g.restore()
}
function stamp(i,col){
 let b=D.ticks[i],letter=b.note[0],h=17+b.a*10,w=min(23,h*(letter==='A'?.74:.91)),sharp=b.note.length>1
 g.save();g.rotate(TAU*i/count)
 let x=sharp?-4:0
 pen(letter,(i+floor(b.m/5))%4,x,-516,w,h,col,((b.m%5)-2)*.04)
 if(sharp)pen('#',1,x+w*.5+4,-521,9.6,11.8,col)
 g.restore()
}
let bg,rim,skyField
function build(){
 bg=layer(field)
 rim=layer(()=>{for(let i=0;i<count;i++)stamp(i,D.ticks[i].tone?2: (D.ticks[i].m>=69?1:0))})
}
function ring(t,i,dt,k,poster){
 let frac=poster?1:cl((i+.5)/count),phi=TAU*frac
 if(frac>=1)draw(rim)
 else if(frac>0){g.save();g.beginPath();g.moveTo(0,0);g.arc(0,0,575,-PI/2-PI/count,phi-PI/2);g.closePath();g.clip();draw(rim);g.restore()}
 if(frac>0)arc(490,0,phi,1,'#ffd797b5')
 if(i<0||poster)return
 let a=TAU*i/count
 let [x,y]=polar(516,a)
 wash(x,y,70+30*k,sun,.21+k*.48)
 let p=dt/2
 fade(1-p,()=>{g.beginPath();g.arc(x,y,17+76*sqrt(p),0,TAU);g.lineWidth=.9;g.strokeStyle='#ffdb897e';g.stroke()})
 stamp(i,2)
 star(...polar(490,a),7+k*19,.98)
 star(...polar(543,a),4+k*10,.98)
}
function chan(t){return D.channels[cl(Math.round(t*25),0,D.channels.length-1)]}
let lerps=Array.from({length:193},(_,i)=>{
 const a=i*TAU/192,m=31*(.5-.5*cos(2*a)),k=min(30,floor(m))
 return [a,k,smooth(m-k),sin(a),-cos(a)]
})
function halo(t,A,k,op,angle){
 let [vol,lo,mi,hi,at,p,cf,energy]=A
 let E=.16+.84*vol,seed=angle/TAU
 g.save()
 g.rotate(.05*sin(.22*t)+t*.012)
 let n=11
 for(let j=n-1;j>=0;j--){
  let f=j/(n-1),q=t-j*.048,l=D.spectrum[cl(Math.round(25*q),0,D.channels.length-1)],z=chan(q)
  let c=new Path2D()
  for(let i=0;i<lerps.length;i++){
   let [a,b,h,u,v]=lerps[i],y=mix(l[b],l[b+1],h),twist=sin(5*a+f*3+q*.39)
   let r=462-(31+42*E)*y+8*sin(3*a-q*.17)+9*twist
      -f*(13+31*z[0]+17*z[1]+26*cos(7*a+q*.24))+(4*k+4*at)*cos(12*a-q)
   if(i)c.lineTo(u*r,v*r);else c.moveTo(u*r,v*r)
  }
  c.closePath()
  let gold=j===0||j===6||j===10
  fade(j===0?.46+.45*E:(.6-.31*f)*(.52+.48*E),()=>{line(c,j===0?1.32:.5+.4*(j%3),gold?'#f7cc7e':'#4ee2e2')})
 }
 g.restore()
 for(let z=0;z<3;z++){
  let a=t*.12+z*2.094, r=478+3*sin(t*.52+z)
  arc(r,a,a+.48+.12*lo,.8,'#ffdc96ad');arc(r,a+.51+.12*lo,a+.75+.12*lo,1.5,'#edbe8079')
  star(...polar(r,a),5+3*k,.87)
 }
 for(let i=0;i<stars.length;i++){
  let [a,d,s,h]=stars[i],r=281+d*196+11*sin(t*.21+h)-vol*17
  a+=t*.033*(1+s)+.007*sin(h+t)
  let [x,y]=polar(r,a),w=s**4*(.6+.4*sin(1.8*t+a*24)+.48*at+.36*hi)
  if(w>.65)star(x,y,6.5*w,.75,i%3)
  else dot(x,y,.42+1.85*w,i%3?'#ffe9ae9f':'#bfffffac')
 }
}
function handWord(text,y,sp,h,pr,t){
 if(pr<=0)return
 g.save()
 const shift=y===0
 for(let j=0;j<text.length;j++){
  const ch=text[j],x=sp*(j-(text.length-1)/2),v=chan(t-.113*j),k=cl(pr*text.length-j),r=h*(1+.055*v[4]+.06*(v[0]-.6))
  if(!k)continue
  fade(k,()=>{
   g.translate(x,y+2.6*sin(t*1.18+j*1.8)+(1-k)*14)
   g.rotate(.046*sin(j*3+.6)+.023*sin(t*2+j*2));g.scale(.82+k*.18,k)
   let w=(ch==='W'?1.05:.83)*r,sel=shift?[2,1,0,0,0,1,1][j]:[2,0,1][j]
   pen(ch,sel,0,2,w+7,r+9,4)
   pen(ch,sel,0,1.55,w+1.7,r+2,3)
   pen(ch,sel,0,0,w,r,2)
  })
 }
 g.restore()
}
const swatches=[
 ['#fff6c8','#ffe3a1','#fba557','#bb502f','#ffb568','#6b2029','#fff9c4','#dd9756'],
 ['#c6fff6','#87faed','#24b5be','#075072','#20c0c6','#072537','#d7fff9','#51d9d1']
]
function inkGradient(c,b,t,shift){
 const [x1,x2,y1,y2]=b
 let offset=.04*sin(t*.95+shift)
 return grad(g.createLinearGradient(x1*.24,y1-8,x2*.24,y2+6),[[0,c[0]],[.18+offset,c[1]],[.428+offset,c[2]],[.57+offset,c[2]],[.79,c[3]],[.97,c[4]],[1,c[1]]])
}
function ribbon(seq,w,c,gr,shine,detail=1,phase=0){
 let capsule=(extra,co,dx=0,dy=0)=>{for(let p of seq)line(p,w+extra,co,dx,dy)}
 capsule(6.8,'#01070d',.55,2.6)
 capsule(4.7,c[7],0,.33)
 capsule(3.8,'#020b13')
 capsule(0,c[5],0,.35)
 capsule(-.85,c[1],-.32,-.68)
 capsule(-2.15,gr)
 if(!detail)return
 capsule(-5.9,'#00172d30',.6,1.5)
 for(let u=0;u<seq.length;u++){
  let p=seq[u],z=.12+phase%1*.22
  line(p,.49,c[5]+'bd',.75,.55)
  line(seg(p,z+.175,z-.1),.77,c[6],-w*.22,-w*.275)
  line(seg(p,z+.22,z+.199),.84,c[6],-w*.22,-w*.275)
  line(seg(p,.9,.73),.58,c[7],w*.19,w*.27)
  let q=shine
  if(q>0&&q<1.05)line(seg(p,q,q-.053),1.39,cream,-w*.18,-w*.24)
 }
}
function makeWord(text,idx){
 let voices=[...text].map((c,i)=>{
  let a=floor((i/text.length+idx)*count/2),f=D.ticks.slice(a,a+max(1,floor(count/(text.length*2))))
  let avg=k=>f.reduce((a,v)=>a+v[k],0)/f.length
  return {beat:(avg('r')-.24)*.32,weight:(avg('a')-.62)*.6,pitch:cl((avg('m')-68)/35,-.22,.22),accent:avg('h')*.081,gap:0}
 })
 let set=Ink.composition('loop',text,.49,2+idx*4,voices)
 for(let z of set.letters)z.ps=z.paths.map(path)
 for(let z of [...set.joins,...set.flourishes])z.p=path(z.points)
 return set
}
let titles=[]
function row(set,idx,y,width,pr,t,A,k,note=false){
 if(pr<=0)return
 let [x0,x1,y0,y1]=set.box
 let [vol,bass,mid,hi,at,p,conf,q]=A
 g.save()
 g.translate(0,y)
 let sx=width/(x1-x0+21),sy=note?sx:238/(y1-y0+21)
 g.scale(sx,sy);g.translate(-(x0+x1)*.5,-(y0+y1)*.5)
 let rowcol=swatches[idx],oth=swatches[1-idx]
 let bg=inkGradient(oth,set.box,t,1)
 if(!note){
  for(let [j,h] of set.flourishes.entries()){
   let tr=cl((pr-.13)*1.28)
   if(tr<=0)continue
   let s=seg(h.p,tr),w=h.w*.7
   if(j<2)ribbon([s],w,oth,bg,0,0)
   else{line(s,5,night);line(s,2,oth[1])}
  }
  for(let h of set.joins){
   let v=cl(pr*5-h.i-.67);if(v>0)ribbon([seg(h.p,v)],h.w*.87,oth,bg,0,0)
  }
 }
 for(let j=0;j<set.letters.length;j++){
  let l=set.letters[j],f=cl(pr*set.letters.length-j)
  if(!f)continue
  let [a,b,c,d]=l.box,u=(a+b)/2
  let col=rowcol,delayed=chan(t-j*.17-idx*.43)
  let dy=sin(.96*t+j*1.28+idx*2)*1.72+1.8*(.42-delayed[7])-2*delayed[4]
  let turns=.024*sin(j*2+idx+t*.82)+.014*delayed[4]
  g.save()
  if(!note){
   g.translate(u,45+dy);g.rotate(turns);g.scale(1,1+.041*(delayed[0]-.55)+.017*delayed[7]);g.translate(-u,-45)
  }
  let gr=inkGradient(col,l.box,t,j)
  let seq=f>=1?l.ps:l.ps.flatMap((v,n)=>{let prog=cl(f*l.ps.length-n);return prog>0?[seg(v,prog)]:[]})
  let shine=((t*.2625+.16*j+.5*idx)%1.43)
  ribbon(seq,l.w*(note?.93:.96),col,gr,shine,1,j*.37+.1)
  if(f===1){
   let pp=l.paths[0],pt=pp[Math.min(pp.length-1,Math.floor(pp.length*shine))]
   if(shine<1&&shine>.05)star(pt[0]-l.w*.18,pt[1]-l.w*.24,3.6+4*hi+1.8*at,.85,idx===0)
   if(j%2===0&&l.paths.length){let pt=pp[Math.round(pp.length*.22)];star(pt[0]-l.w*.23,pt[1]-l.w*.28,5.3+3.3*k+2.7*at,.86,idx===0)}
  }
  g.restore()
 }
 g.restore()
}
function ornament(y,start,end,col,sw,t,f=1){
 for(let m of [-1,1]){
  g.save();g.scale(m,1);g.translate(0,y)
  let x=start+(end-start)*f
  let p=new Path2D();p.moveTo(start,0);p.bezierCurveTo(start+32,-sw,x-45,sw,x,0)
  line(p,1.5,col)
  let b=new Path2D();b.moveTo(start+18,-.7*sw);b.quadraticCurveTo(x-38,sw*1.5,x+4,-.35*sw)
  line(b,.6,col)
  star(x+13,0,7+sin(t),1,true)
  dot(start-6,0,1.7,col);g.restore()
 }
}
function title(t,A,k,p1,p2,p3,p4){
 let [vol,lo,mi,hi,at,p,cf,q]=A
 g.save();let s=.965+vol*.035+.008*k+.009*lo;g.scale(s,s)
 g.rotate(sin(t*.57)*.008)
 let by=170+vol*3
 fade(p1,()=>{ornament(-337,101,217,sunlight,11,t);ornament(339,28,177,ice,15,t);star(0,339,15+9*k+6*at,1)})
 row(titles[0],0,-by,752,p2,t,A,k)
 row(titles[1],1,by,737,p4,t,A,k)
 fade(p3,()=>ornament(1,252,403,sunlight,14,t))
 handWord(tiles.words[0],-339,57,50,p1,t)
 handWord(tiles.words[2],0,64,48,p3,t)
 g.restore()
}
let solo={}
for(let ch of 'ABCDEFG')for(let j=0;j<4;j++)solo[ch+j]=makeWord(ch,j%2)
function singing(t,i,b,dt,A,k){
 let [v,lo,m,h,at,p,conf,e]=A
 let y=-8-cl((p-69)*conf*2.7,-37,37)
 let off=(b.note.length===2?-35:0)
 g.save();g.translate(off,y);g.rotate(-.09+.067*sin(.66*t))
 let scale=.70+.155*v+.053*k+.022*e
 g.scale(scale,scale)
 const set=solo[b.note[0]+i%4]
 let wid=(set.box[1]-set.box[0]+21)/(set.box[3]-set.box[2]+21)*392
 if(tiles[b.note[0]]){wid=342;image(tiles[b.note[0]],390,414,.4+.6*ease(dt,0,.42))}
 else row(set,i%2,0,wid,.1+.9*ease(dt,0,.43),t,A,k,true)
 if(off)fade(ease(dt,.16,.4),()=>{pen('#',1,wid*.5+35,-126,96,107,4);pen('#',1,wid*.5+35,-132,94,102,2)})
 g.restore()
}
function flourish(t,i,A,dt,k){
 let [v,lo,mi,h,at,p,cf,q]=A
 let u=cl(dt*.5)
 g.save()
 let rot=.12*t+.08*sin(.61*t)+.015*sin(.73*t+.2)
 g.rotate(rot)
 let n=8
 for(let l=3;l>=0;l--){
  let root=max(0,i-l-1),prev=D.ticks[root],next=D.ticks[root+1]
  let rel=l+u,vel=prev.a
  let rim=239+rel*32+12*lo+8*sin(.6*t+rel*1.3)
  let len=130+38*mi-9*rel,hgt=110+40*vel
  let a=chan(t-.43*rel),chill=root%2===0
  let col=chill?ice:sunlight,mid=chill?'#18acb2':'#e59442'
  let vp=solo[prev.note[0]+(root%4)],box=vp.box,r=(box[0]+box[1])/2,s=(box[2]+box[3])/2
  if(i-l-1<0) continue
  let x=cl((dt+.09)*2.2)
  let opacity=(.94-rel*.11)*(.68+.32*v)*(1-ease(rel,3.35,4))
  if(l===0)opacity*=x
  for(let j=0;j<n;j++){
    g.save();g.rotate(j*TAU/n+rel*.22+sin(rel*.41+t*.6)*.135)
    g.translate(0,-rim-7*cos(t*.86+TAU*j/n*2)*h)
    g.rotate((root%2?-1:1)*(.55+sin(.34*t+rel)*.23)+.32*(a[0]-.5))
    g.transform(1,0,.3*(root%2?-1:1),1,0,0)
    g.scale(len/(box[1]-box[0]+10),hgt/(box[3]-box[2]+10))
    g.translate(-r,-s)
    g.globalAlpha*=opacity
    for(let z of vp.letters[0].ps){
     let y=l===0?seg(z,x):z
     line(y,15.2,'#000a14')
     line(y,13.1,mid)
     line(y,11.8,chill?'#03414e':'#54202a')
     line(y,6.7,chill?'#00747c':'#b96439',-1,-1)
     line(y,.87,col,-3.6,-4)
     line(seg(y,.43,.13),1.26,cream,1,1)
    }
    g.restore()
  }
 }
 g.restore()
}
function tracery(t,i,A,dt,k){
 let [v,lo,mi,h,at,p,cf,q]=A,F=8
 let a0=.12*t+.15*sin(.49*t)
 g.save();g.rotate(a0)
 for(let z=0;z<2;z++){
   let r0=z?214:348, r1=z?32:79
   let poly=new Path2D(),tip
   for(let j=0;j<=F*36;j++){
     let b=j*TAU/(F*36),r=r0+(.42+.58*v)*r1*cos(b*F+z*2)+3.2*k
     let [x,y]=polar(r,b+.115*sin(b*F+.6*sin(.79*t)))
     if(j)poly.lineTo(x,y);else {poly.moveTo(x,y);tip=[x,y]}
   }
   line(poly,z?.84:1.12,z?'#99fff7a2':'#ffd181bb')
   for(let j=0;j<F;j++){
    g.save();g.rotate(j*TAU/F)
    star(...tip,3+5*v+(z?6:12)*k,.92,!!z)
    g.restore()
   }
 }
 g.restore()
}
function script(t,i,dt,A,k,pr=1){
 let [v,lo,mi,h,at,p,cf,q]=A
 g.save()
 let sp=cl(.3+.7*v+.3*lo)
 g.rotate(-.08*t)
 let count=7
 for(let j=0;j<count;j++){
   let b=TAU*j/count
   g.save();g.rotate(b+.04*sin(t*.54+b*4))
   let P=new Path2D()
   P.moveTo(0,-240)
   let y=350+36*v+15*k,x=109+80*sp
   P.bezierCurveTo(x*.47,-y-75,x*.51,-y+12,x*.12,-y)
   P.bezierCurveTo(-x*.24,-y+7,-x*.52,-y+35,-x*.72,-y+112)
   P.quadraticCurveTo(-x*.61,-y+66,-x*.09,-y+78)
   P.quadraticCurveTo(x*1.19,-y+96,x*1.3,-y+326)
   let tr=seg(P,pr)
   line(tr,1.2,'#ffd29eaf')
   line(tr,.72,'#64fffcab',3,4)
   let shine=((t*.21+j*.18)%1.12)
   
   g.restore()
 }
 g.restore()
}

function choir(t,i,A,dt,k){
 let [v,lo,mi,h,at,p,cf,q]=A
 let u=cl(dt*.5)
 let phase=t*.071+.045*sin(t*.31)
 g.save()
 g.rotate(phase)
 let n=7, step=TAU/n
 for(let attempt=0;attempt<2;attempt++){
  for(let l=n-1;l>=0;l--){
   let j=i-l;if(j<0)continue;let b=D.ticks[j],a=step*(j%n)
   if((j%2)!==attempt)continue
   let root=solo[b.note[0]+(j%4)],box=root.box,center=(box[0]+box[1])/2,middle=(box[2]+box[3])/2
   let latest=l===0,reveal=latest?ease(dt,-.02,.48):l===6?1-ease(dt,1.68,2):1,live=latest?k:0
   let col=swatches[(j%7)%2]
   let vx=chan(t-.28*l)
   let r=264+9*sin(t*1.27+j)+9*(vx[7]-.5)+5*live
   let len=(171+31*b.a+18*h)*(1+.07*live),hgt=(218+53*b.a+8*v)*(1+.09*live)
   let rot=a+((b.m-70)*.015)+.11*sin(t*.61+j*3)
   g.save()
   g.rotate(a)
   g.translate(0,-r)
   g.rotate(rot-a-.23)
   g.scale(len/(box[1]-box[0]+20),hgt/(box[3]-box[2]+20))
   g.translate(-center,-middle)
   let grd=inkGradient(col,box,t,j*2)
   let seq=root.letters[0].ps.map(p=>seg(p,reveal))
   if(tiles[b.note[0]]){g.translate(center,middle);image(tiles[b.note[0]],box[1]-box[0]+20,box[3]-box[2]+20,reveal);g.translate(-center,-middle)}
   else if(reveal>0)ribbon(seq,18.5,col,grd,((t*.21+j*.11)%1.21),1,j*.31)
   if(b.note.length===2&&reveal>.86){pen('#',1,box[1]+9,box[2]+3,18,22,4);pen('#',1,box[1]+9,box[2],17,20,2)}
   g.restore()
  }
 }
 g.restore()
 let val=92+4*mi+5*k
 wash(0,0,val*1.66,night,.8)
 for(let j=0;j<9;j++){
   let z=new Path2D(),r=val-j*5.4
   for(let m=0;m<=144;m++){
    let a=m*TAU/144
    let y=r+(8+h*7+3*at)*sin(7*a-t*.7+j*.6)+3*cos(a*3+t*1.9)
    if(m)z.lineTo(...polar(y,a));else z.moveTo(...polar(y,a))
   }
   line(z,j%3?.78:1.56,j%3?'#39babc':'#ffc575')
 }
 star(0,0,16+k*24+12*at,1)
}
function image(pic,w,h,f=1){
 const sc=min(w/pic.width,h/pic.height)
 fade(f,()=>g.drawImage(pic,-pic.width*sc/2,-pic.height*sc/2,pic.width*sc,pic.height*sc))
}
// Each alternate arrangement shares the same clock and pitch votes as the ring.
// Draw the notes upright even where the painted strand crosses behind them.
function mark(j,x,y,size,angle,t,opacity=1){
 const b=D.ticks[j],ch=b.note[0],sharp=b.note.length>1
 const set=solo[ch+j%4],box=set.box,w=box[1]-box[0]+21,h=box[3]-box[2]+21
 const width=cl(w/h,.52,1)*size
 fade(opacity,()=>{
  g.translate(x,y);g.rotate(angle)
  if(tiles[ch])image(tiles[ch],size,size)
  else row(set,j%2,0,width,1,t,chan(t),0,true)
  if(sharp)pen('#',1,width*.43,-size*.31,size*.16,size*.19,2)
 })
}
function label(t,A,k,span=1){
 if(!tiles.title&&!tiles.words)return
 wash(0,0,505,night,.96)
 g.save()
 g.scale(span,span)
 if(tiles.words)title(t,A,k,1,1,1,1)
 else{
  g.rotate(.024*sin(t*.69)+.016*(A[4]-.3))
  const weight=.89+.075*A[0]+.018*k+.01*A[1]
  g.scale(weight,weight)
  image(tiles.title,795,592)
 }
 g.restore()
}
// Moving pairs of frequency ribbons. The depth parameter sets the size of
// the crossing marks, so the forward strand appears to pass over the other.
function helix(t,i,A,dt,k,mode,poster){
 const [level,bass,mid,high,attack,pitch,confidence]=A
 const weave=mode==='weave',song=mode==='song'
 const phase=-t*.74+.09*sin(t*1.3),roll=-.48+.085*sin(t*.34)
 const spectrum=D.spectrum[cl(Math.round(t*25),0,D.channels.length-1)]
 const body=248+49*level+11*k
 function node(u,side,offset=0){
  const b=(u+1)*15.499,a=floor(cl(b,0,30)),band=mix(spectrum[a],spectrum[a+1],smooth(b-a))
  const theta=phase+u*5.4+.12*sin(u*7-.7*t)+side*PI+offset*.038
  const depth=cos(theta),size=1+.11*depth
  const y=(body+24*band+offset*(4+3*band))*sin(theta)
  return [u*750+depth*44,y*size+26*sin(u*3+t*.51),depth]
 }
 g.save();g.rotate(roll)
 for(let j=0;j<stars.length;j++){
  const [a,d,s,h]=stars[j],x=((a/TAU*1800+t*13*(1+s))%1800)-900,y=1400*(d-.5)+35*sin(h+t*.28)
  const w=s**4*(1.2+.4*sin(t*1.2+h)+.85*high)
  if(w>.87)star(x,y,5.8*w,.7,j%2)
  else dot(x,y,.6+1.2*w,j%2?'#ffe9ae9f':'#bfffffac')
 }
 // Rungs and thin bars of light sit behind both bands.
 for(let j=0;j<50;j++){
  const u=2*((j+t*.72)%50)/50-1
  const a=node(u,0),b=node(u,1)
  const bright=.35+.58*mid
  fade(bright,()=>{
   line(path([a,b]),j%3?.68:1.36,j%3?'#79e7e685':'#ffbd65a3')
   const span=cl(.5+.47*sin(t*1.5+u*6))
   const x=mix(a[0],b[0],span),y=mix(a[1],b[1],span)
   dot(x,y,1.5+2.1*attack,j%3?ice:cream)
   if(j%5===0)star(x,y,8+10*k,.76,j%2)
  })
 }
 for(let face of [0,1]){
  const c=face?swatches[0]:swatches[1],color=face?sun:teal
  for(let j=0;j<12;j++){
   const u=(j+.5)/6-1,x=node(u,face)
   wash(x[0],x[1],200,color,.07+.06*level)
  }
  for(let f=-6;f<=6;f++){
   let p=new Path2D()
   for(let l=0;l<=144;l++){
    const [x,y]=node(l/72-1,face,f)
    if(l)p.lineTo(x,y);else p.moveTo(x,y)
   }
   if(f===0){
    line(p,18,night);line(p,14,c[2]);line(p,11,c[5]);line(p,6.7,c[3]);line(p,1.8,c[1],-.9,-3.3)
   }else{
    fade(.72-.054*abs(f),()=>line(p,f%3?.92:1.66,f===-5?cream:c[1]))
   }
  }
  for(let j=0;j<35;j++){
   const u=2*((j+t*.8)/35%1)-1,p=node(u,face,j%3===1?2:-2)
   const w=18+p[2]*5+5*bass
   const idx=(max(0,i)+j)%count,letter=D.ticks[idx]
   pen(letter.note[0],idx,p[0],p[1],w*.8,w,face?1:0,-roll-.15)
   if(j%4===0)star(p[0]-w*.7,p[1]-w*.38,10+6*p[2]+12*k,1,face)
  }
 }
 g.restore()
 if(song){label(t,A,k,1.14);return}
 if(i<0)return
 wash(0,0,445,night,.92)
 if(!weave){singing(t,i,D.ticks[i],dt,A,k);return}
 // Successive marks cross the fold from near right to far left.
 for(let j=min(6,i);j>=0;j--){
  const at=i-j,s=j+.5*dt
  const x=455-130*s,y=72*sin(.83*s-.55*t)+.42*(-x)
  const depth=smooth(1-abs(s-3.5)/4)
  wash(x,y,116,night,.68)
  mark(at,x,y,122+142*depth+15*D.ticks[at].a,-.26+.25*sin(s+t*.78),t,poster?1:cl((7-s)*3)*cl(s*5))
 }
}
// Place each passage on a phyllotactic spiral. Its semitone and energy
// displace the star. Neighbour links are computed once for each score.
let skyMap
function chart(){
 const points=D.ticks.map((v,j)=>{
  const d=sqrt((j+.66)/count),a=j*2.399963+(v.m-69)*.023
  return {r:211+367*d+35*(v.a-.6),a}
 })
 const pairs=new Set(),links=[]
 for(let j=0;j<count;j++){
  const p=points[j]
  const near=points.map(({r,a},h)=>[h,r*r+p.r*p.r-2*r*p.r*cos(a-p.a)]).sort((a,b)=>a[1]-b[1])
  for(const [h] of near.slice(1,4)){
   const key=Math.min(j,h)*count+Math.max(j,h)
   if(!pairs.has(key)){pairs.add(key);links.push([j,h])}
  }
 }
 return {points,links}
}
function sky(t,i,A,dt,k,mode,poster){
 const [level,bass,mid,high,attack,pitch,confidence]=A
 if(!skyMap)skyMap=chart()
 const {points,links}=skyMap
 const places=points.map(({r,a},j)=>{
  const wave=chan(t-(j%9)/17)
  return polar(r+16*sin(.7*t+3*j)+8*wave[1],a+t*.046+.018*sin(.63*t+j*1.2)+.013*wave[4])
 })
 for(let j=0;j<stars.length;j++){
  let [a,d,s,h]=stars[j],r=100+661*sqrt(d)+25*cos(.4*t+h)
  const [x,y]=polar(r,a+t*(.032+.016*s))
  const w=s**4*(1.12+.54*sin(t*1.4+h)+.69*high)
  if(w>.6)star(x,y,7.6*w,.74,j%4)
  else dot(x,y,.68+2.56*w,j%4?'#ffe9aeaf':'#bfffffcc')
 }
 // Off-axis trails track the shape of the spectrum.
 const spec=D.spectrum[cl(Math.round(t*25),0,D.channels.length-1)]
 for(let j=0;j<5;j++){
  const p=new Path2D()
  for(let l=0;l<=192;l++){
   const w=lerps[l],e=mix(spec[w[1]],spec[w[1]+1],w[2]),theta=w[0]+.088*t+PI*.4*j
   const r=420+74*sin(3*w[0]+j*1.28-t*.38)+49*e+19*level
   const [x,y]=polar(r,theta)
   if(l)p.lineTo(x,y);else p.moveTo(x,y)
  }
  line(p,j%2?1.5:1,j%2?'#48e9ed9c':'#fbc96f79')
 }
 for(let [a,b] of links){
  const u=places[a],v=places[b],warm=D.ticks[a].m>=69,hot=i===a||i===b
  const lit=poster||max(a,b)<=i
  const edge=path([u,v])
  line(edge,hot?2.7:lit?1.2:.82,hot?cream:lit?(warm?'#ffe6adbe':'#95ebe9b3'):'#53a6bea0')
  if(hot)line(seg(edge,cl(dt),cl(dt-.47)),4.5,warm?sun:ice)
  if(lit){
   const f=(t*(.24+.15*high)+a*.45)%1
   dot(mix(u[0],v[0],f),mix(u[1],v[1],f),1.2+1.5*k,warm?sunlight:ice)
  }
 }
 for(let j=0;j<count;j++){
  const [x,y]=places[j],tick=D.ticks[j],lit=poster||j<=i,hit=j===i
  const hot=tick.m>=69,col=hot?sun:ice
  const r=(count<25?33:23)+tick.a*9+(hit?12*k:0)
  if(lit||hit)wash(x,y,hit?125:83,col,hit?.72:.22)
  dot(x,y,r*.78,night)
  fade(lit?1:.43,()=>pen(tick.note[0],j,x,y,r*.85,r,hot?1:0))
  if(tick.note.length>1)pen('#',j,x+r*.47,y-r*.42,r*.34,r*.43,2)
  star(x-r*.45,y-r*.53,hit?22+34*k:lit?11+14*attack:6,.88,hot)
 }
 if(mode==='song'){label(t,A,k,1.08);return}
 if(i<0)return
 wash(0,0,354,night,.96)
 if(mode!=='weave'){singing(t,i,D.ticks[i],dt,A,k);return}
 // A second, hand-drawn constellation comprises the most recent seven notes.
 const steps=min(6,i)
 for(let j=steps;j>=0;j--){
  const at=i-j
  let [x,y]=j?polar(292+22*cos(t*.65+at),at*TAU/6+t*.076):[0,0]
  if(j)line(path([[0,0],[x,y]]),1.65,'#fcdfabb5')
  wash(x,y,154,night,.92)
  mark(at,x,y,j?152+26*D.ticks[at].a:306+38*level+.8*k,.09*sin(t+at),t,poster?1:j===6?1-ease(dt,1.74,2):j?1:.35+.65*ease(dt,0,.3))
 }
}

function frame(t,mode,poster=false,motion='ring'){
 const i=indexAt(D,t),b=D.ticks[max(0,i)],start=b.time,end=D.ticks[i+1]?.time??D.duration
 const span=max(.04,end-start),dt=max(0,t-start)*2/span
 const A=chan(t),[vol,lo,mi,hi,at,p,conf,e]=A
 const k=poster?.86:(i<0?0:ease(t-start,-.014,.064)*dec(max(0,t-start-.065),4.7))
 setup(output)
 if(motion==='helix'||motion==='sky'){
  if(!skyField)skyField=layer(()=>field(false))
  draw(skyField)
  if(motion==='helix')helix(t,i,A,dt,k,mode,poster)
  else sky(t,i,A,dt,k,mode,poster)
  return
 }
 if(!bg)build()
 draw(bg)
 wash(...polar(330,TAU*i/count),237,'#ff8726',.035+.13*k)
 wash(0,0,488,'#0a797c',.04+.24*vol)
 halo(t,A,k)
 const pos=t/D.duration
 const song=mode==='song',loom=mode==='weave'
 const weave=loom?1:(!poster&&!song&&i>=6?ease(pos,.286,.306)*(1-ease(pos,.456,.48)):0)
 const petals=poster?(.5+.5*!song):.18+.82*ease(i,0,5)*(.5+.5*vol)
 fade(petals*(1-weave)*(song?.63:1),()=>flourish(t,i,A,dt,k))
 fade(!song?(1-weave)*ease(t,.07,1.35):0,()=>{tracery(t,i,A,dt,k);wash(0,0,281,night,.92)})
 fade(song?.59:.18,()=>script(t,i,dt,A,k,.82+.18*mi))
 if(song){
  if(tiles.title){
   wash(0,0,439,night,.96)
   g.save()
   g.rotate(.024*sin(t*.69)+.016*(at-.3))
   let weight=.89+.075*vol+.018*k+.01*lo
   g.scale(weight,weight)
   image(tiles.title,795,592)
   g.restore()
   for(let side of [-1,1]){ornament(side*318,54,204,sunlight,12,t);star(0,side*318,11+12*k,.98)}
  }else if(tiles.words)title(t,A,k,1,1,1,1)
 }else{
  if(i>=0)fade((1-weave)*(1-ease(dt,1.81,2)),()=>singing(t,i,b,dt,A,k))
  if(weave&&i>=0)fade(weave,()=>choir(t,i,A,dt,k))
 }
 ring(t,i,dt,k,poster)
}
return {frame,setFace:x=>{if(x===tiles)return;tiles=x;if(tiles.words)titles=[makeWord(x.words[1],0),makeWord(x.words[3],1)]},release(){for(let c of [bg,rim,skyField])if(c)c.width=c.height=1}}
}
function indexAt(d,t){
 let i=-1
 while(i+1<d.ticks.length&&d.ticks[i+1].time<=t)i++
 return i
}
// Only the baked-in note glyphs are needed for the optional score in a card.
function serialize(){
 const glyphs=Object.fromEntries(Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ#',ch=>[ch,FONT_JUICE_CAPTURE03.glyphs[ch].slice(0,4)]))
 return (Ink.serialize()+';\nconst FONT_JUICE_CAPTURE03='+JSON.stringify({glyphs})+';\nconst MusicArt=('+musicFactory.toString()+')();').replace(/<\/script/gi,'<\\/script')
}
return {serialize,init(){return ready||(ready=hands().catch(e=>{ready=null;throw e}))},face,create,indexAt}
})()
