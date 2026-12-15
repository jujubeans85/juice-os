/* All strokes are drawn in a common 90-unit cap height. A slash starts a new pen pass. */
const Ink = (function inkFactory(){
const styles = [
  {id:'blast',label:'Crossfire', note:'An arm cuts diagonally through the next letter and comes out as an arrow.'},
  {id:'loop',label:'Slipstream', note:'Hook the last curve through the next bowl. Break the light where the strip goes under.'},
  {id:'fold',label:'Scaffold', note:'Two letters share a post. Turn the corner onto a second plane and carry the edge across.'},
  {id:'melt',label:'Heartwire', note:'Fuse the outside silhouette. Leave one bright notch where the two shapes pinch together.'}
];
const cuts={
 A:'0 90 11 27 40 0 59 93/5 64 60 54',
 B:'5 88 4 0 45 3 59 22 19 44 49 43 66 66 38 86 2 90',
 C:'65 16 39 1 4 29 11 83 37 89 65 63',
 D:'5 92 3 0 45 9 65 43 50 77 13 89',
 E:'63 4 1 6 10 44 3 89 61 82/11 45 52 39',
 F:'7 92 15 40 2 3 66 9/6 48 55 38',
 G:'60 19 40 0 3 25 13 80 46 91 65 45 34 50',
 H:'2 0 13 44 3 91/55 0 48 40 61 90/6 53 59 34',
 I:'0 4 49 0/21 2 29 42 16 86/0 90 45 83',
 J:'10 4 60 0/51 3 55 63 24 90 0 70',
 K:'3 0 9 47 0 92/66 0 11 48 60 90',
 L:'3 0 14 49 3 90 67 76',
 M:'0 92 7 0 35 45 68 0 74 89',
 N:'2 90 4 0 62 90 55 0',
 O:'34 0 60 13 64 62 29 90 1 74 6 24 34 0',
 P:'4 93 9 52 2 4 43 0 67 24 38 48 9 52',
 Q:'35 0 62 22 56 72 28 90 1 71 5 19 35 0/31 58 71 99',
 R:'2 90 11 49 3 4 44 0 64 23 11 49 69 88',
 S:'63 15 32 0 3 28 60 58 31 90 0 72',
 T:'0 1 69 6/33 4 41 40 24 92',
 U:'2 0 8 71 29 90 57 69 62 0',
 V:'0 1 24 90 61 0',
 W:'0 0 11 90 37 50 60 89 75 1',
 X:'0 0 62 90/64 0 31 52 1 86',
 Y:'3 0 27 46 65 4/27 46 16 91',
 Z:'0 11 63 1 3 89 65 80/14 50 50 40',
 0:'27 0 59 16 54 70 28 90 1 73 4 24 27 0/11 68 53 21',
 1:'0 22 28 2 32 87/6 90 52 84',
 2:'1 20 29 0 61 16 54 43 2 87 64 83',
 3:'2 9 62 1 33 43 62 67 36 91 0 79',
 4:'27 0 0 60 65 53/49 5 43 93',
 5:'63 2 7 5 2 42 43 37 61 62 40 88 0 81',
 6:'52 1 9 33 1 71 35 90 60 58 46 41 5 53',
 7:'0 3 61 5 22 89/15 49 55 38',
 8:'29 42 0 17 31 0 61 19 29 42 63 69 32 90 0 71 29 42',
 9:'56 37 13 48 1 21 25 1 57 7 54 60 24 91'
};
const curls={
 A:'0 89 4 25 21 0 58 1 59 90/0 54 30 49 63 52',
 B:'3 91 3 0 41 0 60 14 57 34 31 45 58 48 67 65 53 89 3 91',
 C:'60 22 53 3 25 0 2 16 1 67 16 90 51 89 66 67',
 D:'4 90 4 0 28 0 60 12 66 51 53 81 29 90 4 90',
 E:'62 10 48 0 16 1 0 20 11 40 43 46 10 46 1 70 17 90 49 90 64 79',
 F:'5 92 4 22 14 0 54 0 65 10/0 46 51 41',
 G:'62 20 51 1 21 0 2 17 0 63 14 89 48 90 64 76 62 47 35 49',
 H:'1 0 3 90/62 0 60 90/2 52 22 38 61 45',
 I:'0 1 43 1/21 2 21 89/0 89 43 89',
 J:'5 2 62 0/51 1 55 62 48 88 15 91 1 70',
 K:'4 0 4 90/64 1 54 27 10 47 47 51 64 91',
 L:'2 0 1 64 10 89 45 91 61 80',
 M:'2 90 2 18 12 0 33 0 38 23 38 65/38 26 45 0 64 0 78 15 77 90',
 N:'2 90 2 0 60 91 60 0',
 O:'31 0 55 4 64 27 63 68 50 89 19 91 2 75 1 23 12 2 31 0',
 P:'4 90 3 0 40 0 63 14 61 39 43 54 5 54',
 Q:'32 0 56 7 64 36 58 75 42 88 14 88 1 65 2 21 16 0 32 0/34 63 50 85 71 96',
 R:'4 90 4 0 37 0 62 9 63 34 41 47 11 48 44 50 63 88',
 S:'59 18 47 1 13 2 1 20 12 37 52 51 63 68 49 89 14 90 0 75',
 T:'0 4 30 0 66 4/34 1 31 64 36 88',
 U:'1 0 2 62 10 88 42 91 61 75 61 1',
 V:'1 1 17 63 28 92 48 65 64 0',
 W:'0 1 0 68 10 89 30 91 39 71 39 29/39 62 45 89 65 90 78 72 78 0',
 X:'0 0 63 90/62 0 32 47 1 90',
 Y:'1 0 5 37 17 53 43 54 60 39 64 0/33 54 33 91',
 Z:'0 9 26 0 68 6 1 85 35 91 63 83',
 0:'31 0 56 10 63 48 49 86 19 91 1 72 1 26 11 5 31 0/18 63 44 23',
 1:'0 22 29 0 29 89/4 90 51 90',
 2:'1 21 13 1 45 1 62 11 60 33 38 51 3 69 0 89 62 89',
 3:'0 15 20 0 50 2 63 17 51 44 22 45 53 45 64 66 49 88 15 90 1 76',
 4:'27 0 0 53 0 59 64 59/48 7 48 91',
 5:'58 1 9 1 4 41 45 34 61 53 59 79 42 90 13 88 0 75',
 6:'52 2 32 0 6 27 0 65 12 90 43 90 62 74 57 45 34 38 5 54',
 7:'1 2 65 2 33 46 22 90',
 8:'31 43 4 32 4 8 33 0 60 9 60 31 31 43 1 56 1 80 30 91 61 82 62 57 31 43',
 9:'57 32 49 48 13 46 2 26 10 2 46 0 61 22 58 62 44 84 15 92'
};
const beams={
 A:'0 90 0 18 18 0 56 0 56 90/0 52 56 52',
 B:'0 90 0 0 56 0 56 33 36 45 0 45/36 45 62 45 62 90 0 90',
 C:'61 0 0 0 0 90 61 90',
 D:'0 90 0 0 37 0 59 22 59 70 39 90 0 90',
 E:'60 0 0 0 0 90 60 90/0 45 44 45',
 F:'60 0 0 0 0 90/0 46 43 46',
 G:'59 0 0 0 0 90 61 90 61 46 32 46',
 H:'0 0 0 90/0 45 57 45/57 0 57 90',
 I:'0 0 43 0/22 0 22 90/0 90 43 90',
 J:'0 0 57 0 57 90 0 90 0 62',
 K:'0 0 0 90/59 0 0 45 60 90',
 L:'0 0 0 90 60 90',
 M:'0 90 0 0 37 0 37 67/37 0 73 0 73 90',
 N:'0 90 0 0 60 90 60 0',
 O:'0 0 60 0 60 90 0 90 0 0',
 P:'0 90 0 0 58 0 58 51 0 51',
 Q:'0 0 60 0 60 90 0 90 0 0/34 62 72 101',
 R:'0 90 0 0 56 0 56 47 0 47/20 47 64 90',
 S:'60 0 0 0 0 45 60 45 60 90 0 90',
 T:'0 0 62 0/31 0 31 90',
 U:'0 0 0 90 60 90 60 0',
 V:'0 0 0 65 28 92 57 63 57 0',
 W:'0 0 0 90 37 90 37 25/37 90 73 90 73 0',
 X:'0 0 60 90/60 0 0 90',
 Y:'0 0 0 45 56 45 56 0/28 45 28 90',
 Z:'0 0 60 0 0 90 60 90',
 0:'0 0 60 0 60 90 0 90 0 0/0 90 60 0',
 1:'0 22 22 0 22 90/0 90 46 90',
 2:'0 0 60 0 60 45 0 45 0 90 60 90',
 3:'0 0 60 0 60 90 0 90/60 45 18 45',
 4:'0 0 0 54 60 54/46 0 46 90',
 5:'60 0 0 0 0 45 60 45 60 90 0 90',
 6:'60 0 0 0 0 90 60 90 60 45 0 45',
 7:'0 0 60 0 60 90',
 8:'0 0 60 0 60 90 0 90 0 0/0 45 60 45',
 9:'60 45 0 45 0 0 60 0 60 90 0 90'
};
function strokes(k,ch){
 if(ch==="'")return [[[3,-4],[3,7],[-1,13]]];
 if(ch==='!')return [[[2,0],[1,56]],[[1,79],[1,83]]];
 if(ch==='?')return [[[1,16],[15,0],[45,4],[55,26],[27,46],[27,56]],[[26,79],[26,83]]];
 if(ch==='.')return [[[0,79],[1,83]]];
 if(ch===',')return [[[3,78],[3,86],[-4,96]]];
 if(ch==='-')return [[[0,48],[31,46]]];
 const raw=(k==='blast'?cuts:k==='fold'?beams:curls)[ch];
 return raw.split('/').map(line=>{
  const numbers=line.split(' ').map(Number), points=[];
  for(let i=0;i<numbers.length;i+=2)points.push(numbers.slice(i,i+2));
  return points;
 });
}
const fmt=n=>String(Math.round(n*100)/100);
const pt=p=>p.map(fmt).join(' ');
const add=(p,v,f=1)=>[p[0]+v[0]*f,p[1]+v[1]*f];
const sub=(p,v)=>[p[0]-v[0],p[1]-v[1]];
const length=v=>Math.hypot(...v);
const dir=(a,b)=>{const d=sub(b,a);return d.map(t=>t/(length(d)||1))};
const lerp=(a,b,t)=>add(a,sub(b,a),t);
const normal=d=>[-d[1],d[0]];
const path=a=>'M'+a.map(pt).join('L');
const closed=a=>path(a)+'Z';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const svgPath=(d,fill,extra='')=>'<path d="'+d+'" fill="'+fill+'" '+extra+'/>';
const line=(d,c,w,more='')=>svgPath(d,'none','stroke="'+c+'" stroke-width="'+fmt(w)+'" '+more);
function randomiser(s){
 let v=17;
 for (const c of String(s))v=(Math.imul(v,31)+c.charCodeAt(0))>>>0;
 return ()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296};
}
function roundPath(p,amount=.93){
 if(p.length<3)return p;
 const ring=length(sub(p[0],p[p.length-1]))<.1;
 const pts=ring?p.slice(0,-1):p;
 const out=ring?[]:[p[0]];
 for(let i=ring?0:1;i<pts.length-(ring?0:1);i++){
  const a=pts[(i+pts.length-1)%pts.length],b=pts[i],c=pts[(i+1)%pts.length];
  const v=lerp(b,a,amount/2),w=lerp(b,c,amount/2);
  for(let j=0;j<=10;j++)out.push(lerp(lerp(v,b,j/10),lerp(b,w,j/10),j/10));
 }
 out.push(ring?out[0]:p[p.length-1]);
 return out.filter((p,i)=>!i||length(sub(p,out[i-1]))>.02);
}
function rail(points,offset){
 const ring=length(sub(points[0],points[points.length-1]))<.01;
 return points.map((p,i)=>{
  const prev=points[i-1]||(ring?points[points.length-2]:null);
  const next=points[i+1]||(ring?points[1]:null);
  const a=normal(prev?dir(prev,p):dir(p,next)),b=next?normal(dir(p,next)):a;
  const bisect=dir([0,0],add(a,b));
  const value=typeof offset==='function'?offset(i):offset;
  return add(p,bisect,value/Math.max(.52,dot(bisect,a)));
 });
}
function strip(points,width,variation=0){
 const half=i=>width*.5*(1+variation*Math.cos(i*2.2+.65));
 return closed([...rail(points,half),...rail(points,i=>-half(i)).reverse()]);
}
function sample(points,t){
 const lengths=points.slice(1).map((p,i)=>length(sub(p,points[i])));
 let rest=lengths.reduce((a,b)=>a+b,0)*t;
 for(let i=0;i<lengths.length;i++){
  if(rest<=lengths[i])return lerp(points[i],points[i+1],rest/(lengths[i]||1));
  rest-=lengths[i];
 }
 return points[points.length-1];
}
function glint(points,start,end,w){
 const n=16,curve=[];
 for(let j=0;j<=n;j++)curve.push(sample(points,start+(end-start)*j/n));
 const swell=i=>Math.pow(Math.max(0,Math.sin(i*Math.PI/n)),.63)*w*.5;
 return closed([...rail(curve,swell),...rail(curve,i=>-swell(i)).reverse()]);
}
function arrow(points,w,head=2){
 const tip=points[points.length-1],base=points[points.length-2];
 const u=dir(base,tip),n=normal(u);
 const end=add(tip,u,-Math.min(w*head,length(sub(base,tip))*.76));
 const stem=[...points.slice(0,-1),end];
 return closed([...rail(stem,w/2),add(add(end,u,-w*.72),n,w*1.24),tip,
   add(add(end,u,-w*.4),n,-w*1.1),...rail(stem,-w/2).reverse()]);
}
function socket(letter,side,level){
 let best,score=Infinity;
 const [x0,x1,y0,y1]=letter.box,edge=side>0?x1:x0;
 const y=y0+(y1-y0)*level;
 for(const p of letter.samples){
  const cost=Math.abs(p[0]-edge)*1.45+Math.abs(p[1]-y);
  if(cost<score){best=p;score=cost}
 }
 return best;
}
function bounds(pts){
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 return [Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
}
function composition(k,value,t,seed,voice=[]){
 const word=value.toUpperCase().replace(/[^A-Z0-9 '.,!?-]/g,'').trim().replace(/ +/g,' ').slice(0,18)||'JUICE';
 const rng=randomiser(word+seed+k),letters=[],joins=[],flourishes=[];
 const blast=k==='blast',loop=k==='loop',fold=k==='fold',melt=k==='melt';
 const base=blast?22:fold?14:loop?21:30;
 let x=0,gap=false;
 for(const ch of word){
  if(ch===' '){gap=true;x+=35;continue}
  if("'.,!?-".includes(ch))x+=base*.9;
  const i=letters.length,raw=strokes(k,ch),[left,right]=bounds(raw.flat()),width=right-left;
  const v=voice[i]||{weight:0,pitch:0,beat:0,gap:0,accent:0};
  x+=v.gap*64;
  if(v.gap>.33)gap=true;
  const punct="'.,!?-".includes(ch);
  const even=(i+seed)%2===0,sign=even?1:-1;
  const lean=blast?.25+sign*.20+(rng()-.5)*.24:loop?.04+sign*.14:melt?.16+sign*.11:0;
  const stretch=1+t*((rng()-.4)*.30+(melt?sign*.17:0));
  const rotation=(blast?.24:loop?.12:melt?.28:0)*(rng()-.5);
  const y=(blast?sign*(7+rng()*12):fold?(i%3===0?12:i%3===1?-23:5):loop?-sign*(8+rng()*9):sign*8);
  const map=([u,v])=>{
   const a=u-left,b=v-45;
   if(fold)return [x+a*.9,45+b*(1+.25*t)+t*(y+(a-width/2)*sign*.53)];
   return [x+a-b*lean*t,45+b*stretch+t*(y+rotation*(a-width/2))];
  };
  const dynamics=([u,y])=>{
   const edge=(y-45)/45;
   return [u+edge*v.accent*11+(u-x-width/2)*v.weight*.14,
    76+(y-76)*(1+.42*v.pitch)+v.beat*11-v.accent*7+v.accent*(u-x-width/2)*.22];
  };
  const paths=raw.map(seq=>seq.map(map).map(dynamics)).map(p=>loop||melt?roundPath(p,loop?.96:1):p);
  const samples=paths.flatMap(seq=>seq.slice(1).flatMap((p,n)=>Array.from({length:6},(_,j)=>lerp(seq[n],p,j/5))));
  const box=bounds(samples);
  const colour=blast?([0,0,1,0,1,1])[(i+seed)%6]:fold?(i+seed)%4:melt?(i+seed)%3:i%2;
  const w=base*(1+.085*sign*t)*Math.max(.51,1+.38*v.weight)*(punct?.67:1);
  const letter={ch,i,punct,paths,box,samples,w,colour,gap,accent:v.accent,beat:v.beat};
  letters.push(letter);
  gap=false;
  const space=base+16;
  const joined=blast?-15:fold?-16:loop?-8:-12;
  x+=width*(fold?.9:1)+(punct?base+6:space*(1-t)+joined*t+v.beat*15+v.weight*6);
 }
 for(let i=0;i<letters.length-1&&t>.01;i++){
  const a=letters[i],b=letters[i+1];
  if(b.gap||a.punct||b.punct)continue;
  const bias=((a.ch.charCodeAt(0)*5+b.ch.charCodeAt(0)*3+seed+i)%4);
  const high=bias%2===0;
  const dir=high?-1:1;
  const pick=(letter,from,height)=>{
   const [x0,x1,y0,y1]=letter.box;
   const focus=[x0+(x1-x0)*from,y0+(y1-y0)*height];
   return letter.samples.reduce((best,p)=>length(sub(p,focus))<length(sub(best,focus))?p:best);
  };
  const ap=pick(a,.62,high?.12:.9),bp=pick(b,.38,high?.86:.15);
  const mid=lerp(ap,bp,.52);
  const bend=(18+20*t+rng()*7)*(1-.32*a.beat);
  let spine;
  if(blast)spine=[ap,[mid[0]+dir*bend*.82,mid[1]-dir*16],bp];
  if(loop)spine=bias<2
     ?roundPath([ap,add(ap,[bend,dir*12]),add(mid,[bend*.58,dir*5]),add(mid,[-bend*.54,-dir*10]),add(bp,[-bend,-dir*14]),bp])
     :roundPath([ap,add(ap,[3,-dir*28]),add(mid,[bend*1.23,dir*4]),add(bp,[bend*.71,-dir*26]),bp]);
  if(fold)spine=[ap,[mid[0],ap[1]+(mid[0]-ap[0])*.54*dir],[mid[0],bp[1]-(mid[0]-bp[0])*.54*dir],bp];
  if(melt)spine=roundPath([ap,[ap[0]+21,mid[1]+dir*31],[bp[0]-21,mid[1]-dir*31],bp]);
  spine=spine.filter((point,j)=>!j||length(sub(point,spine[j-1]))>.015);
  if(spine.length>1)joins.push({points:spine,w:(voice.length?(a.w+b.w)*.5:base)*(loop?.78:fold?.88:melt?.63:.66)*(.5+.5*t),colour:a.colour,i,front:(i+seed)%2===0||fold,accent:a.accent*.55});
 }
 const [left,right,top,bottom]=bounds(letters.flatMap(l=>l.samples));
 const first=letters[0],last=letters[letters.length-1];
 if(t>.01){
  const tail=socket(first,-1,.68),head=socket(last,1,.36);
  if(blast){
   flourishes.push({points:[tail,[left+13,59],[left-61*t,80]],w:15,colour:1,arrow:true});
   flourishes.push({points:[head,[right-8,24],[right+57*t,9]],w:17,colour:0,arrow:true});
   for(let i=0;i<letters.length;i++){
    if(letters[i].punct)continue;
    const l=letters[i],up=(i+seed)%2?1:-1;
    const p=socket(l,up,up>0?.77:.2);
    const q=[p[0]+(rng()-.58)*67,p[1]+up*17];
    const r=[q[0]+up*(35+18*rng())*t,(up>0?bottom:top)+up*(19+rng()*24)*t];
    flourishes.push({points:[p,q,r],w:16+5*rng(),colour:1-l.colour,arrow:true});
   }
  }else if(loop){
   const m=(left+right)/2,d=Math.max(45,(right-left)*.21);
   flourishes.push({points:roundPath([tail,[left-12,tail[1]+25],[left-23,bottom+34],[left+d*.9,bottom-24],[m,bottom+27],[right-d*.83,bottom-21],[right+26,bottom+21],[right+12,head[1]+14],head]),w:13,colour:1});
   flourishes.push({points:roundPath([socket(first,1,.2),[left+d*.75,top-42],[m-11,top+30],[right-d*.45,top-37],head]),w:10,colour:0});
   for(let i=0;i<letters.length-1;i+=2){
    if(letters[i].punct||letters[i+1].punct)continue;
    const p=socket(letters[i],1,.38),q=socket(letters[i+1],-1,.85);
    flourishes.push({points:roundPath([p,add(p,[43,-40]),add(p,[44,30]),add(q,[0,30]),q]),w:11,colour:0});
   }
  }else if(melt){
   const m=(left+right)/2;
   flourishes.push({points:roundPath([tail,[left-18,bottom+18],[m-18,bottom-7],[m,bottom+23],[m+18,bottom-9],[right+20,bottom+15],head]),w:13,colour:1});
   const crown=[[m,top+20],[m-40,top-12],[m-12,top-37],[m,top-9],[m+19,top-40],[m+38,top-14],[m,top+20]];
   flourishes.push({points:roundPath(crown),w:11,colour:2});
  }
 }
 return {k,word,letters,joins,flourishes,box:[left,right,top,bottom],rng};
}
const palette={
 blast:[['#84faff','#25cae3','#027dbb','#17357e'],['#ffe985','#ffad13','#ff7722','#bd310e']],
 loop:[['#ebff68','#bcee29','#52c335','#009f9f'],['#95ffec','#05dedd','#00a6b0','#086579']],
 fold:[['#e1cdff','#ad8fe9','#845fc9','#5537a1'],['#ffde8c','#ff9242','#f76b18','#ae3b0b'],['#c5f6fd','#49b5e3','#2872ba','#17376a'],['#fffce2','#eee1c9','#d0c2b8','#706b83']],
 melt:[['#ffb7e3','#ff329e','#f30071','#a90460'],['#fff3db','#ffb476','#f25155','#ad1356'],['#fca6ff','#e062ff','#be1aaf','#541c9c']]
};
const rims={blast:'#4adade',loop:'#56efe1',fold:'#e4dfff',melt:'#fff0d8'};
function background(k,b,rng,t){
 const [x,y,w,h]=b,accent=rims[k];
 let out='<rect width="'+fmt(w)+'" height="'+fmt(h)+'" x="'+fmt(x)+'" y="'+fmt(y)+'" fill="url(#wall)"/>';
 const mid=w/2+x;
 if(k==='fold'){
  let d='';
  for(let j=0;j<14;j++){
   const xx=mid+(j-6.5)*(w/16);
   const yy=46+(rng()-.5)*90;
   d+=path([[xx,yy-76],[xx,yy+70]])+path([[xx-60,yy-32],[xx+60,yy+32]])+path([[xx-60,yy+32],[xx+60,yy-32]]);
  }
  out+=line(d,'#c9bfe2',.43,'opacity=".48"');
 }else if(t>.1){
  let strokes='',splash='';
  for(let j=0;j<Math.min(65,w/7);j++){
   const sx=x+w*(.18+rng()*.64),sy=rng()>.5?22:70;
   const dy=sy===22?-1:1;
   const dx=sx<mid?-1:1;
   const p=[sx+dx*rng()*44,sy+dy*(35+28*rng())];
   if(k==='melt'){
    strokes+='M'+pt([sx,sy])+'Q'+pt([p[0]+22,p[1]])+' '+pt(p)+'T'+pt([sx-12,sy]);
   }else{
    strokes+=path([[sx,sy],p,[p[0]+dx*13,p[1]-dy*27],[p[0]+dx*29,p[1]+dy*5]]);
   }
   if(j%3===0)splash+=closed([[sx,sy],[sx+12*dx,sy+dy*7],p]);
  }
  out+=svgPath(splash,accent,'opacity=".22"')+line(strokes,k==='loop'?'#c5ff4d':accent,.8,'opacity=".50" stroke-linejoin="round"');
  if(k!=='melt')for(let j=0;j<9;j++){
    const dx=mid+(rng()-.5)*w*.63,y0=82+rng()*13,drop=12+rng()*32;
    out+=line('M'+pt([dx,y0])+'v'+fmt(drop),accent,.75,'opacity=".47"')+'<circle cx="'+fmt(dx)+'" cy="'+fmt(y0+drop)+'" r="1.15" fill="'+accent+'" opacity=".75"/>';
  }
 }
 out+='<rect width="'+fmt(w)+'" height="'+fmt(h)+'" x="'+fmt(x)+'" y="'+fmt(y)+'" fill="url(#dust)" opacity=".68"/>';
 return out;
}
function buildDefs(k){
 const wall={blast:'#173044',loop:'#09343a',fold:'#242238',melt:'#491031'}[k];
 const rng=randomiser('dusty'+k);
 let defs='<radialGradient id="wall"><stop stop-color="'+wall+'"/><stop offset=".76" stop-color="#0a0c14"/><stop offset="1" stop-color="#07080d"/></radialGradient>';
 palette[k].forEach((tone,i)=>{
  defs+='<linearGradient id="tone'+i+'" x1="12" y1="-14" x2="34" y2="111" gradientUnits="userSpaceOnUse">'+tone.map((c,j)=>'<stop offset="'+(j/3)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
 });
 defs+='<pattern id="dust" width="69" height="59" patternUnits="userSpaceOnUse">';
 for(let i=0;i<138;i++){
  const c=i%5===0?'#fffdd2':i%3===0?rims[k]:'#050614';
  const r=Math.pow(rng(),5)*.64+.07;
  defs+='<circle cx="'+fmt(69*rng())+'" cy="'+fmt(59*rng())+'" r="'+fmt(r)+'" fill="'+c+'" opacity="'+fmt(.18+rng()*.5)+'"/>';
 }
 return defs+'</pattern>';
}
function piece(k,word,t=.82,seed=0,view='art',transparent=false,voice=[]){
 const c=composition(k,word,t,seed,voice);
 const {rng,letters,joins,flourishes}=c,round=k==='melt'||k==='loop',fold=k==='fold',melt=k==='melt',blast=k==='blast';
 
 const ext=bounds([...letters.flatMap(g=>g.samples),...flourishes.flatMap(f=>f.points),...joins.flatMap(j=>j.points)]);
 const x0=ext[0]-(blast?26:35),x1=ext[1]+(blast?26:35);
 const width=x1-x0,hh=Math.max(blast?245:180,ext[3]-ext[2]+(fold?68:59)),y0=(ext[2]+ext[3]-hh)/2+3;
 const box=[x0,y0,width,hh];
 const pens=randomiser('light'+c.word+seed+k);
 let defs=buildDefs(k)+'<radialGradient id="cut"><stop offset=".42" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>',id=0;
 const bg=background(k,box,rng,t);
 const flat=[],layers=[],marks=[],construction=[],burrs=[];
 const highlight=view==='light',study=view==='joins',rim=rims[k];
 const black=fold?'#110f22':melt?'#340b2b':'#06101b';
 function band(g,link=false,extra=false){
  const giant=!!g.arrow,cid='b'+id++,w=g.w;
  const segments=g.paths||[g.points];
  const outlines=segments.map(p=>giant?arrow(p,w):strip(p,w,blast?.18:0)).join('');
  const shape=round?segments.map(p=>path(p)).join(''):outlines;
  const cap=round?'round':fold?'square':'butt';
  defs+='<path id="'+cid+'" d="'+shape+'" stroke-linecap="'+cap+'" stroke-linejoin="'+(round?'round':fold?'miter':'bevel')+'" stroke-miterlimit="3.5" '+(round?'fill="none"':'fill-rule="nonzero"')+'/>';
  function coat(color,pad,ox=0,oy=0,alpha=1){
   const stroke=round?w+pad*2:Math.max(0,pad*2);
   return '<use href="#'+cid+'" xlink:href="#'+cid+'" fill="'+(round?'none':color)+'" stroke="'+color+'" stroke-width="'+fmt(stroke)+'" opacity="'+alpha+'" transform="translate('+fmt(ox)+' '+fmt(oy)+')"/>';
  }
  let hue=study?(link?'#faff76':extra?'#725286':'#40546e'):'url(#tone'+g.colour+')';
  if(link&&!study&&g.front){
   const b=letters[g.i+1],a=letters[g.i],p=g.points[0],q=g.points[g.points.length-1];
   const tone=(letter,p)=>{
    const v=Math.min(3,Math.max(0,(p[1]+14)*3/125));
    const lo=Math.min(2,Math.floor(v));
    const pair=palette[k][letter.colour];
    const rgb=i=>[1,3,5].map(offset=>parseInt(pair[i].slice(offset,offset+2),16));
    const c1=rgb(lo),c2=rgb(lo+1);
    return 'rgb('+c1.map((value,i)=>Math.round(value+(c2[i]-value)*(v-lo))).join(',')+')';
   };
   defs+='<linearGradient id="join'+cid+'" gradientUnits="userSpaceOnUse" x1="'+fmt(p[0])+'" y1="'+fmt(p[1])+'" x2="'+fmt(q[0])+'" y2="'+fmt(q[1])+'"><stop stop-color="'+tone(a,p)+'"/><stop offset="1" stop-color="'+tone(b,q)+'"/></linearGradient>';
   hue='url(#join'+cid+')';
  }
  const shade=study?'#182030':melt?'#571356':fold?'#494268':blast?'#173368':'#04565e';
  const zone=extra?letters.reduce((idx,glyph,n)=>Math.abs((glyph.box[0]+glyph.box[1])/2-g.points[0][0])<Math.abs((letters[idx].box[0]+letters[idx].box[1])/2-g.points[0][0])?n:idx,0):g.i;
  const kind=extra?'tail':link?'join':'glyph';
  const part=contents=>'<g data-part="'+kind+'" data-i="'+zone+'">'+contents+'</g>';
  if(!link&&!extra)defs+='<path data-trace="'+zone+'" data-width="'+fmt(w)+'" d="'+segments.map(path).join('')+'"/>';
  flat.push(part(coat(black,fold?1.3:5.8,fold?-6:2,7)+coat(study?'#8d9db3':rim,fold?.52:4.7)+coat(black,fold?.32:3.65)));
  let out='';
  if(fold){
   out+=coat(black,.9,-7,5.8);
   for(let q=7;q>0;q-=1)out+=coat(shade,0,-q,q*.73);
   out+=coat(black,.87);
   for(const seq of segments){
    for(let j=0;j<seq.length-1;j++){
     const v=normal(dir(seq[j],seq[j+1]));
     const delta=[-7,5.11],side=dot(delta,v)>0?1:-1;
     const a=add(seq[j],v,w*.5*side),b=add(seq[j+1],v,w*.5*side);
     out+=svgPath(closed([a,b,add(b,delta),add(a,delta)]),Math.abs(v[0])>.7?'#393056':'#655483','stroke="#160f23" stroke-width=".45"');
    }
   }
  }else{
   const depth=melt?5:7;
   out+=coat(black,3,1,depth);
   for(let j=depth-1;j>0;j-=2)out+=coat(shade,1,j*.27,j);
   out+=coat(black,melt?2.1:2.9);
   if(!study)out+=coat(melt?'#ffceb8':rim,melt?1.25:1.1);
   out+=coat(black,melt?.75:.62);
  }
  if(link&&g.front&&!study){
   // Open up the two ends of the outline where the band grows out of its neighbours.
   const mask=cid+'-end';
   const region=' x="'+fmt(x0)+'" y="'+fmt(y0)+'" width="'+fmt(width)+'" height="'+fmt(hh)+'"';
   defs+='<mask id="'+mask+'" maskUnits="userSpaceOnUse"'+region+'><rect'+region+' fill="#fff"/>';
   for(const p of [g.points[0],g.points[g.points.length-1]]){
    defs+='<circle cx="'+fmt(p[0])+'" cy="'+fmt(p[1])+'" r="'+fmt(w*.77+3)+'" fill="url(#cut)"/>';
   }
   defs+='</mask>';
   out='<g mask="url(#'+mask+')">'+out+'</g>';
  }
  out+=coat(hue,0);
  if(!study)out+=coat('url(#dust)',0,0,0,fold?.21:melt?.25:.67);
  if(melt&&!study){
   out+=coat('#540534',-w*.18,1,3,.16)+coat('#ffb1eb',-w*.32,-1,-2,.21);
  }
  for(const seq of segments){
   const railA=rail(seq,-w*.40),railB=rail(seq,w*.41);
   if(!study){
    if(blast||k==='loop'){
     out+=line(path(rail(seq,k==='loop'?0:-w*.30)),black,k==='loop'?.57:.5,'opacity=".69" stroke-linejoin="round"');
    }
    if(fold){
     let d='';
     for(const p of [seq[0],seq[seq.length-1]]){
      d+=path([[p[0],p[1]-23-rng()*13],[p[0],p[1]+24+rng()*17]]);
      d+=path([[p[0]-23,p[1]+12.2],[p[0]+22,p[1]-11.65]]);
     }
     construction.push(part(line(d,'#fffbed',.4,'opacity=".44"')));
     out+=line(path(rail(seq,-w*.45)),'#fff4d9',.64,'opacity=".76"');
    }
   }
   const start=pens()*.14,stop=Math.min(.51,.23+pens()*.26);
   const stress=g.accent||0;
   const shine=glint(railA,start,stop+stress*.13,(melt?2.4:fold?.85:1.45)*(1+stress*1.88));
   const tip=glint(railB,.63+pens()*.12,.97,(melt?1.35:1)*(1+stress*.8));
   let light=svgPath(shine,'#fffbdc')+svgPath(tip,'#e5faff');
   if(stress>.53&&!link&&!extra){
    const p=sample(railA,(start+stop)*.5),r=2+stress*6;
    light+=svgPath(closed([[0,-r],[.17*r,-.14*r],[.9*r,0],[.13*r,.12*r],[0,r],[-.13*r,.12*r],[-.93*r,0],[-.16*r,-.12*r]].map(v=>add(p,v))),'#fffcef');
   }
   if(melt&&seq.length>1){
    const p=seq[0];
    light+='<ellipse cx="'+fmt(p[0]-w*.21)+'" cy="'+fmt(p[1]-w*.27)+'" rx="3.5" ry="1.4" fill="#fffde5" transform="rotate(-36 '+pt(p)+')"/>';
   }
   if(!study)out+=light;
   if(giant&&!study)out+=svgPath(glint(rail(seq,-w*.3),.41,.89,1.7),'#fffbee');
   if(!extra)marks.push(part(light));
   if(link&&study)out+=line(path(seq),black,.82,'stroke-dasharray="3 2" stroke-linecap="round"');
  }
  if(blast&&!study&&!link){
   const a=segments[0][0],b=segments[0][1],v=dir(a,b),n=normal(v);
   const p=add(a,v,4);
   out+=line(path([add(p,n,-w*.36),add(add(p,n,w*.26),v,2)]),black,.67,'opacity=".75"');
  }
  layers.push(part(out));
 }
 for(const f of flourishes)band(f,false,true);
 for(const join of joins)if(!join.front&&!study)band(join,true);
 const order=letters.slice().sort((a,b)=>(a.i+seed)%2-(b.i+seed)%2);
 for(const g of order)band(g);
 if(blast&&t>.24&&!study){
  for(const [idx,sgn] of [[0,-1],[letters.length-1,1]]){
   const g=letters[idx];
   const from=socket(g,sgn,sgn===1?.69:.45);
   const tip=[sgn===-1?ext[0]+6:ext[1]-5,Math.max(y0+12,Math.min(y0+hh-17,from[1]+sgn*(20+22*t)))];
   const knee=add(lerp(from,tip,.37),[0,-sgn*10*t]);
   if(length(sub(tip,from))>32)band({points:[from,knee,tip],w:11,colour:g.colour,arrow:true},false,true);
  }
 }
 for(const join of joins)if(join.front||study)band(join,true);
 if(!study&&t>.05){
  for(const g of letters){
   const a=socket(g,-1,.23),b=socket(g,1,.8);
   let spot='';
   for(let j=0;j<(melt?4:17);j++){
    const p=j%2===0?a:b;
    const pos=add(p,[(rng()-.5)*42,(rng()-.5)*47]);
    const radius=.09+.71*Math.pow(rng(),3);
    spot+='<circle cx="'+fmt(pos[0])+'" cy="'+fmt(pos[1])+'" r="'+fmt(radius)+'" fill="'+(j%5?black:rim)+'"/>';
   }
   burrs.push('<g data-part="tail" data-i="'+g.i+'" opacity=".63">'+spot+'</g>');
  }
 }
 const base=transparent?'':(highlight||study?'<rect x="'+fmt(x0)+'" y="'+fmt(y0)+'" width="'+fmt(width)+'" height="'+fmt(hh)+'" fill="#07080d"/>':bg);
 const title=styles.find(s=>s.id===k).label+' · '+c.word;
 const inner=highlight?marks.join(''):flat.join('')+layers.join('')+construction.join('')+burrs.join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="'+box.map(fmt).join(' ')+'" width="1800" height="'+Math.round(1800*hh/width)+'" role="img" aria-label="'+title+'"><title>'+title+'</title><defs>'+defs+'</defs>'+base+inner+'</svg>';
}
return {piece,composition,strokes,styles,serialize:()=> 'const Ink=('+inkFactory.toString()+')();'};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Ink;
