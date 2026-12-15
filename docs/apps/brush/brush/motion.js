/* Deterministic, reversible SVG playback. This factory is also the complete recipient runtime. */
const Animate = (function motionEngine(){
  const NS='http://www.w3.org/2000/svg';
  const clamp=n=>Math.min(1,Math.max(0,n));
  const ease=f=>f*f*(3-2*f);
  const num=n=>Math.round(n*1000)/1000;
  let serial=0;
  function attr(node,key,value){
    if(value==null)node.removeAttribute(key);
    else node.setAttribute(key,value);
  }
  function make(name,attrs,parent){
    const el=document.createElementNS(NS,name);
    for(const [k,v] of Object.entries(attrs))attr(el,k,v);
    if(parent)parent.appendChild(el);
    return el;
  }
  // The generator provides M/L centre lines. Preserve pen lifts, and never count
  // blank space between strokes as distance travelled by the tip.
  function pen(trace){
    const d=trace?.getAttribute('d')||'';
    if(!/^\s*M/.test(d)||/[^ML\d\s.,+eE-]/.test(d))return null;
    const parts=[];
    let total=0,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const path of d.split('M')){
      const ns=(path.match(/[-+]?(?:\d*\.)?\d+(?:[eE][-+]?\d+)?/g)||[]).map(Number);
      for(let j=0;j+1<ns.length;j+=2){
        const x=ns[j],y=ns[j+1];
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
        if(!j)continue;
        const a=ns[j-2],b=ns[j-1],dx=x-a,dy=y-b,len=Math.hypot(dx,dy);
        if(len>.0001){parts.push({a,b,dx,dy,len,start:total});total+=len}
      }
    }
    if(!total||!Number.isFinite(total))return null;
    const width=Number(trace.getAttribute('data-width'))||18;
    const pad=width+21;
    const bounds={x:num(x0-pad),y:num(y0-pad),width:num(x1-x0+2*pad),height:num(y1-y0+2*pad)};
    // Short catches of light follow the actual stroke, with a break before turns.
    let hints='';
    for(const [from,to] of [[.045,.24],[.44,.49],[.72,.81]]){
      for(const {a,b,dx,dy,len,start} of parts){
        const u=clamp((total*from-start)/len),v=clamp((total*to-start)/len);
        if(v<=u)continue;
        hints+='M'+num(a+u*dx)+' '+num(b+u*dy)+'L'+num(a+v*dx)+' '+num(b+v*dy);
      }
    }
    function nib(t){
      let path='',x=0,y=0;
      const stop=total*(.48*t+.52*ease(t));
      for(const {a,b,dx,dy,len,start} of parts){
        if(stop<=start)break;
        const u=Math.min(1,(stop-start)/len);
        x=num(a+u*dx);y=num(b+u*dy);
        path+='M'+num(a)+' '+num(b)+'L'+x+' '+y;
      }
      return {path,x,y};
    }
    return {width,bounds,hints,nib};
  }
  const styles=['Trace','Pulse','Wave','Orbit','Glint'].map(label=>({id:label.toLowerCase(),label}));
  // All motion is a function of the playhead. No RAF state, physics history or
  // browser-specific CSS transitions are needed when scrubbing or recording.
  function score(root,prefix,traces,timings,{style,levels=[],duration,offset=0}){
    const end=Number(duration)||+timings.at(-1).end||1;
    const tau=Math.PI*2;
    const level=t=>{
      const u=clamp(t/end)*(levels.length-1),i=Math.floor(u),f=u-i;
      const a=clamp(+levels[i]||0),b=clamp(+levels[i+1]||0);
      return levels.length?a+(b-a)*f:.36;
    };
    const move=(node,x,y)=>attr(node,'transform','translate('+num(x)+' '+num(y)+')');
    const point=(x,y)=>num(x)+' '+num(y);
    const localUse=(parent,id)=>{
      const node=make('use',{href:'#'+id},parent);
      node.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href','#'+id);
      return node;
    };
    const rows=new Map();
    for(const part of root.querySelectorAll('[data-i][data-part]')){
      const owner=part.parentNode;
      if(!rows.has(owner))rows.set(owner,[]);
      rows.get(owner).push(part);
    }
    // Group only the painted pieces. Leave every photo, background and SVG
    // definition in place. A nested row uses its own local viewBox.
    const players=Array.from(rows,([row,parts],index)=>{
      const id=prefix+'row'+index+'_';
      const [x,y,w,h]=(row.getAttribute('viewBox')||root.getAttribute('viewBox')).split(/[\s,]+/).map(Number);
      const cx=x+w/2,cy=y+h/2,small=Math.min(w,h);
      const before=make('g',{'aria-hidden':'true'},row);
      const face=make('g',{id:id+'ink'},row);
      const after=make('g',{'aria-hidden':'true'},row);
      for(const p of parts)face.appendChild(p);
      const zoom=(el,k,dx=0,dy=0)=>attr(el,'transform','matrix('+num(k)+' 0 0 '+num(k)+' '+point(cx*(1-k)+dx,cy*(1-k)+dy)+')');
      const defs=make('defs',{},row);
      const sparkle=()=>{
        if(!defs.firstChild||!defs.querySelector('radialGradient')){
          const grad=make('radialGradient',{id:id+'star'},defs);
          for(const [at,a] of [[0,.97],[.26,.48],[1,0]])make('stop',{offset:at,'stop-color':'#fff2c8','stop-opacity':a},grad);
        }
        const g=make('g',{},after);
        make('circle',{r:12,fill:'url(#'+id+'star)'},g);
        make('path',{fill:'#fffbee',d:'M-6 0Q-.4 -.45 0 -10Q.4 -.45 6 0Q.4 .45 0 10Q-.4 .45 -6 0Z'},g);
        return g;
      };
      if(style==='pulse'){
        // Two progressively lighter impressions expand behind one intact mark.
        const echoes=[localUse(before,face.id),localUse(before,face.id)];
        const core=make('g',{'data-pulse':'face'},row);
        for(const echo of echoes)attr(echo,'data-pulse','echo');
        core.appendChild(face);
        return (t,amount,beat)=>{
          const k=.845+.15*beat;
          zoom(core,1-(1-k)*amount);
          echoes.forEach((echo,i)=>{
            const f=((t+offset)*.86+.5*i)%1;
            zoom(echo,k+(1-k)*f);
            attr(echo,'opacity',num(amount*(1-f)*(.28+.32*beat)));
          });
        };
      }
      if(style==='wave'){
        const centers=new Map();
        // The same transform follows all coats of each glyph. Stretch a join
        // between the two moving centres so its ends move with their neighbours.
        const groups=parts.map(node=>{
          const i=+node.getAttribute('data-i'),base=node.getAttribute('transform');
          if(!centers.has(i)&&node.getAttribute('data-part')==='glyph'){
            const path=traces.get(i);
            const loc=base?.match(/translate\(([-.0-9]+)/);
            let center;
            if(path){
              const b=pen(path)?.bounds;
              if(b)center=b.x+b.width/2;
            }
            if(center==null&&loc)center=+loc[1]+(base.includes('skewX')?39:0);
            centers.set(i,center??cx);
          }
          return {node,i,base,isJoin:node.getAttribute('data-part')==='join'};
        });
        const dy=new Map();
        return (t,amount,beat)=>{
          const amp=Math.min(15,h*.091)*amount;
          attr(face,'transform',amount?'matrix(1 0 0 '+num(1-2*amp/h)+' 0 '+num(2*cy*amp/h)+')':null);
          for(const [i,q] of centers){
            const u=(q-x)/w,phase=tau*((t+offset)*.55-u*.90-index*.11);
            dy.set(i,-amp*((.48+.22*beat)*Math.sin(phase)+.3*(2*level(t-.4*u)-1)));
          }
          for(const {node,i,base,isJoin} of groups){
            if(!amount){attr(node,'transform',base);continue}
            const a=dy.get(i)||0,b=dy.get(i+1)??a,delta=centers.get(i+1)-centers.get(i);
            const slope=isJoin&&delta>0?Math.max(-.22,Math.min(.22,(b-a)/delta)):0;
            const transform=slope?'matrix(1 '+num(slope)+' 0 1 0 '+num((a+b-slope*(centers.get(i)+centers.get(i+1)))/2)+')':'translate(0 '+num(a)+')';
            attr(node,'transform',transform+(base?' '+base:''));
          }
        };
      }
      if(style==='orbit'){
        // A pair of broken brush arcs pass behind and in front of the ink.
        const tracks=[0,1].map(i=>{
          const g=make('g',{},after),tail=make('path',{fill:i?'#65ece6':'#ffddb5'},g);
          const fleck=make('path',{fill:'none',stroke:'#fffbe9','stroke-width':num(small*.003)},g);
          const star=sparkle();g.appendChild(star);
          return (theta,strength,beat)=>{
            const angle=theta+i*3.42,s=Math.sin(angle),front=s>=0;
            const owner=front?after:before;
            // Preserve depth order even when seeking across the crossing.
            if(!i&&owner.firstChild!==g)owner.insertBefore(g,owner.firstChild);
            if(i&&g.parentNode!==owner)owner.appendChild(g);
            const depth=(1+s)*.5,lean=i?.095:-.095;
            const span=.82+.6*beat;
            const dot=(p,d=0)=>{
              const a=angle-p*span;
              return point(cx+w*(.45+d)*Math.cos(a),cy+h*((.324+d)*Math.sin(a)+lean*Math.cos(a)));
            };
            const width=.004+.008*beat;
            let d='M'+dot(0),line='';
            for(let j=1;j<=20;j++){
              const p=j/20;
              d+='L'+dot(p);
              if(j>=5&&j<=11||j>=16)line+=(j===5||j===16?'M':'L')+dot(p,.021);
            }
            for(let j=19;j>0;j--)d+='L'+dot(j/20,-width*Math.sin(j*Math.PI/20));
            attr(tail,'d',d+'Z');attr(fleck,'d',line);
            attr(star,'transform','translate('+dot(0)+') scale('+num(small*(.003+.0025*depth+.002*beat))+')');
            attr(g,'opacity',num(strength*(.25+.72*depth)));
          };
        });
        return (t,amount,beat)=>{
          const angle=(t+offset)*1.62+index*.52;
          const gap=amount*(.105-.043*beat);
          zoom(face,1-gap,-w*gap*.29*Math.cos(angle),-h*gap*.32*Math.sin(angle));
          for(const track of tracks)track(angle,amount,beat);
        };
      }
      // Sweep broken highlights across the actual alpha of the lettering.
      // A trace is optional. Hand-drawn cutouts use only the masked reflection.
      const mask=make('mask',{id:id+'shine',maskUnits:'userSpaceOnUse',x,y,width:w,height:h,'mask-type':'alpha',style:'mask-type:alpha'},defs);
      localUse(mask,face.id);
      const grad=make('linearGradient',{id:id+'foil'},defs);
      for(const [pos,color,a] of [[0,'#80d7ec',0],[.38,'#8fe3ff',.22],[.44,'#e6fdff',0],[.48,'#fff9ed',.98],[.52,'#fff9ed',.98],[.53,'#fff4cb',.3],[.73,'#ffdfad',.1],[1,'#ffc790',0]]){
        make('stop',{offset:pos,'stop-color':color,'stop-opacity':a},grad);
      }
      const sheen=make('g',{mask:'url(#'+mask.id+')'},after),band=make('g',{},sheen);
      const width=Math.min(w*.55,small*1.02),lean=Math.min(w*.23,small*.42);
      make('rect',{x:-width/2,y:-h/2,width,height:h,transform:'skewX('+num(-Math.atan(lean/h)*180/Math.PI)+')',fill:'url(#'+grad.id+')'},band);
      const catches=[];
      for(const node of parts){
        if(node.getAttribute('data-part')!=='glyph')continue;
        const i=+node.getAttribute('data-i'),path=traces.get(i);
        if(!path||catches.some(c=>c.i===i))continue;
        const stroke=pen(path);
        if(!stroke)continue;
        const p=stroke.nib(.18+(i%5)*.11),px=p.x-.21*stroke.width,py=p.y-.19*stroke.width;
        catches.push({i,px,py,star:sparkle()});
      }
      return (t,amount,beat)=>{
        const u=((t+offset)*.39+.07+index*.12)%1;
        const center=x-w*.13+1.26*w*u;
        move(band,center,cy);attr(sheen,'opacity',num(amount*(.5+.42*beat)*Math.min(1,u*14,(1-u)*14)));
        for(const {px,py,star} of catches){
          const light=clamp(1-2*Math.abs((px-center+(py-cy)*lean/h)/width));
          const size=amount*ease(light)*(.5+beat)*Math.min(small*.0065,1.36);
          attr(star,'transform',size?'translate('+point(px,py)+') scale('+num(size)+')':'scale(0)');
        }
      };
    });
    return t=>{
      t=clamp(t/end)*end;
      const now=level(t),past=level(t-.091);
      const base=.5-.5*Math.cos(tau*(t+offset)*1.1);
      const beat=clamp(.17*base+.66*now+1.22*Math.max(0,now-past));
      const amount=ease(clamp((end-t)/Math.min(end*.22,.45)));
      for(const update of players)update(t,amount,beat);
    };
  }
  function mount(host,svg,timings=[],options={}){
    // Only mount the studio's generated art. Keep every original paint server,
    // use target and new mask local even if multiple stages are on one page.
    const prefix='vb'+(++serial)+'_';
    const markup=svg.replace(/(\sid\s*=\s*["']|\bhref\s*=\s*["']#|url\(\s*["']?#)([\w.:-]+)/g,
      (_,stem,name)=>stem+prefix+name);
    const template=document.createElement('template');
    template.innerHTML=markup;
    const root=template.content.querySelector('svg');
    if(!root)throw new Error('Missing lettering.');
    host.replaceChildren(root);
    const slots=new Map();
    for(const node of root.querySelectorAll('[data-i][data-part]')){
      const i=Number(node.getAttribute('data-i'));
      if(!Number.isInteger(i)||i<0)continue;
      if(!slots.has(i))slots.set(i,[]);
      slots.get(i).push({node,kind:node.getAttribute('data-part'),opacity:node.getAttribute('opacity'),mask:node.getAttribute('mask')});
    }
    if(!slots.size||!timings.length)return ()=>{};
    const traces=new Map();
    for(const node of root.querySelectorAll('path[data-trace]'))traces.set(+node.getAttribute('data-trace'),node);
    if(options.style!=='trace'&&styles.some(s=>s.id===options.style))return score(root,prefix,traces,timings,options);
    const end=Number(timings[timings.length-1].end);
    const defs=make('defs',{},root);
    const glow=make('radialGradient',{id:prefix+'glow'},defs);
    for(const [offset,c,a] of [[0,'#fffee0',.97],[.24,'#ffdcad',.37],[1,'#ffe3b9',0]]){
      make('stop',{offset,'stop-color':c,'stop-opacity':a},glow);
    }
    const items=[];
    for(const [i,nodes] of slots){
      const when=timings[i];if(!when)continue;
      // A saved ligature is one continuous mark across its whole run of letters.
      const span=Number(nodes[0].node.getAttribute('data-span'))||1;
      const start=Number(when.start),stop=Number((timings[i+span-1]||when).end);
      const next=timings[i+span];
      const joinStart=next?Math.max(start,Math.min(end,Number(next.start))-.04):start+.64*(stop-start);
      const joinEnd=next?Math.min(end,joinStart+.125,Number(next.end)):stop;
      const ink=nodes.filter(n=>n.kind==='glyph');
      const anchor=ink[ink.length-1]?.node;
      const stroke=pen(traces.get(i));
      const id=prefix+'paint'+i;
      const coord=anchor?.getAttribute('transform');
      const hints=make('g',{'aria-hidden':'true','pointer-events':'none',transform:coord});
      if(anchor&&stroke){
        const shift=-stroke.width*.27;
        make('path',{d:stroke.hints,fill:'none',stroke:'#f3f2e8','stroke-width':1.2,
          'stroke-linecap':'round',transform:'translate('+num(shift)+' '+num(shift)+')'},hints);
      }else if(anchor){
        // Images stay as a single embedded copy. An unlit impression of the
        // original mark sits beneath a diagonal wash, with no invented outline.
        const obj=anchor.querySelector('image,use');
        if(obj){
          if(!obj.id)obj.id=id+'Source';
          make('use',{href:'#'+obj.id},hints);
        }
      }
      let mask,brush,star,box;
      function begin(){
        if(!anchor||mask)return;
        if(stroke){
          mask=make('mask',{id,maskUnits:'userSpaceOnUse',...stroke.bounds},defs);
          brush=make('path',{fill:'none',stroke:'#fff','stroke-linecap':'round','stroke-linejoin':'round'},mask);
        }else{
          try{box=anchor.getBBox()}catch{box=null}
          if(box&&box.width&&box.height){
            // Mask in each glyph's local coordinates so the same reveal works
            // for skewed type and hand cutouts centred on their own origin.
            const pad=.09*Math.max(box.width,box.height);
            const x=box.x-pad,y=box.y-pad,width=box.width+2*pad,height=box.height+2*pad;
            mask=make('mask',{id,maskUnits:'userSpaceOnUse',x,y,width,height},defs);
            brush=make('path',{fill:'white',transform:'translate('+x+' '+y+') scale('+width+' '+height+')'},mask);
          }else{
            mask=make('mask',{id,maskUnits:'objectBoundingBox',maskContentUnits:'objectBoundingBox',x:0,y:0,width:1,height:1},defs);
            brush=make('path',{fill:'white'},mask);
          }
        }
        for(const {node} of ink)attr(node,'mask','url(#'+id+')');
        star=make('g',{'aria-hidden':'true','pointer-events':'none'});
        make('circle',{r:39,fill:'url(#'+prefix+'glow)'},star);
        make('path',{d:'M-16 0Q-1 -1 0 -21Q1 -1 16 0Q1 1 0 21Q-1 1 -16 0Z',fill:'#fffde3'},star);
        make('circle',{r:2.8,fill:'#fff'},star);
        anchor.parentNode.appendChild(star);
      }
      function finish(){
        if(!mask)return;
        mask.remove();star.remove();
        for(const obj of ink)attr(obj.node,'mask',obj.mask);
        mask=brush=star=null;
      }
      let last=NaN;
      const update=(time,done)=>{
        const f=done||time>=stop?1:time<=start?0:clamp((time-start)/(stop-start));
        const join=done||time>=joinEnd?1:time<=joinStart?0:ease(clamp((time-joinStart)/(joinEnd-joinStart)));
        if(f===last&&(!hasJoin||lastJoin===join))return;
        last=f;lastJoin=join;
        if(anchor&&f>0&&f<1){
          begin();
          let x,y,scale;
          if(stroke){
            const pos=stroke.nib(f);
            attr(brush,'d',pos.path);
            attr(brush,'stroke-width',num((stroke.width+21)*Math.min(1,Math.sqrt(f*10))));
            x=pos.x;y=pos.y;scale=1;
          }else{
            const v=.35*f+.65*ease(f);
            const edge=num(1.23*v);
            attr(brush,'d','M-.01 0H'+edge+'L'+num(edge-.23)+' 1H-.01Z');
            if(box&&box.width&&box.height){
              x=num(box.x+v*box.width);y=num(box.y+v*box.height);
              scale=Math.min(box.width,box.height)/100;
            }else scale=0;
          }
          attr(star,'transform',(coord||'')+' translate('+(x||0)+' '+(y||0)+') scale('+num(scale*Math.sqrt(Math.sin(Math.PI*f)))+')');
        }else finish();
        if(anchor&&f<1&&hints.childElementCount){
          if(!hints.parentNode)anchor.parentNode.insertBefore(hints,anchor);
          attr(hints,'opacity',num((stroke ? .42 : .16)*(1-f)));
        }else hints.remove();
        for(const {node,kind,opacity} of nodes){
          const a=kind==='join'?join:kind==='tail'?ease(clamp((f-.54)/.46)):
            kind==='quote'?ease(clamp((f-.33)/.56)):ease(clamp(f*9));
          attr(node,'opacity',a===1?opacity:num(a*(opacity==null?1:Number(opacity))));
        }
      };
      let lastJoin=NaN;
      const hasJoin=nodes.some(n=>n.kind==='join');
      items.push(update);
    }
    return function draw(time){
      const done=time>=end;
      for(const update of items)update(time,done);
    };
  }
  return {mount,styles,serialize:()=> 'const Animate=('+motionEngine.toString()+')();'};
})();
