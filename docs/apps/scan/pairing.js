// Pair only automatic screenshot OCR. The original text remains available to
// the reading-order picker, including a choice of one title on each line.
(function (root) {
  'use strict';
  const fold=s=>s.normalize('NFKC').trim().toLowerCase();
  const credit=/^(?:artist\s*[:：]|(?:.{0,4}\bvideo\s*[•·.«:-])|[©ⓔ]|\[E\])\s*/iu;
  const title=/^(?:title|track|song)\s*[:：]\s*/iu;
  const version=/[([][^()[\]]*\b(?:feat|ft|remix|edit|version|mix|vip|live|dub|extended|remaster(?:ed)?)\b|\s[-–—]\s.*\b(?:mix|edit|remix|dub|version)\b/iu;
  const protectedRow=r=>r._edited || r.youtube || r.soundcloud || r._omit_youtube || r._omit_soundcloud;

  function parse(text,source,sources=[],index) {
    if(source?.kind!=='image' || source.layout!=='auto' || source.rows?.some(protectedRow))return null;
    if(!text || /\t|https?:\/\/|\b(?:youtu\.be|youtube\.com|soundcloud\.com)\//iu.test(text))return null;
    const core=root.TrackCore, name=source.name;
    const rows=core.parseTracks(text,{source:name,layout:'one-title'});
    if(rows.length<2 || rows.some(protectedRow))return null;
    // Leave ordinary Artist – Title lines alone. A version suffix belongs to
    // the recording title, even when separated with a spaced dash.
    const plain=core.parseTracks(text,{source:name});
    if(plain.filter(r=>r.artist).length>rows.length/2 || plain.some(r=>r.artist && !version.test(r.raw)))return null;
    const count=Math.floor(rows.length/2), labels=rows.map(r=>r.title.replace(credit,'').replace(title,'').trim());
    if(labels.some(s=>!s))return null;

    // Look for independent evidence across the batch. Never assume that a list
    // of 32 titles is 16 recordings just because its length is even.
    const artists=new Set(), titles=new Set();
    let sibling=false, preferred='';
    for(const other of sources) {
      if(other===source || other.kind!=='image' || other.phase!=='ready' || !other.rows?.length)continue;
      const complete=other.rows.filter(r=>r.artist && r.title && !r._pairUncertain);
      for(const r of complete){artists.add(fold(r.artist));titles.add(fold(r.title));}
      if(count>=4 && Math.abs(other.rows.length-count)<=1 && complete.length>=other.rows.length*.8) {
        sibling=true;
        if(other.layout?.startsWith('stacked-'))preferred=other.layout.slice(8);
      }
    }

    // A positive vote favours title above artist, negative favours artist above title.
    let votes=0, explicit=0, hints=0, numbered=0, timed=0;
    const exact=new Map(), seen=[new Set(),new Set()];
    for(let i=0;i<count*2;i++) {
      const entry=rows[i], value=fold(labels[i]), parity=i%2, sign=parity?1:-1;
      if(credit.test(entry.title) || title.test(entry.title)) {
        const direction=credit.test(entry.title)?sign:-sign;
        if(explicit && Math.sign(explicit)!==direction)return null;
        explicit+=direction;
      }
      if(/^\s*(?:#?\d{1,3}[.)]|\[\d{1,3}\])\s/u.test(entry.raw))numbered+=sign;
      if(/\s\d{1,2}:\d{2}$/u.test(entry.raw))timed+=sign;
      if(artists.has(value)!==titles.has(value)){votes+=artists.has(value)?3*sign:-3*sign;hints++;}
      if(version.test(entry.title)){votes-=2*sign;hints++;}
      if(seen[parity].has(value)){votes+=sign;hints++;}
      seen[parity].add(value);
      if(!parity || !index)continue;
      const a=labels[i-1], b=labels[i];
      const match=index.parseAuto(a+'\n'+b,name);
      if(match.length===1 && match[0].artist && match[0].raw.includes('\n')) {
        const order=match[0].artist===a?-1:1;
        exact.set(i-1,order);votes+=order*5;
      }
    }
    const repeatedLayout=count>=2 && (Math.abs(numbered)===count || Math.abs(timed)===count);
    if(!explicit && !repeatedLayout && !exact.size && !sibling &&
       !(count>=3 && hints>=2 && Math.abs(votes)>=2))return null;
    if(rows.length%2 && !explicit && !exact.size && !repeatedLayout)return null;
    if(!votes && preferred)votes=preferred==='artist-title'?-1:1;
    const result=[];
    for(let i=0;i<count*2;i+=2) {
      const titleFirst=(exact.get(i) || explicit || votes || 1)>0;
      result.push({...rows[i],raw:rows[i].raw+'\n'+rows[i+1].raw,
        artist:labels[titleFirst?i+1:i],title:labels[titleFirst?i:i+1],
        _autoPair:titleFirst?'title-artist':'artist-title',
        _pairUncertain:!exact.has(i) && !explicit});
    }
    if(rows.length%2)result.push(rows.at(-1));
    return result;
  }

  function upgrade(source,sources,index) {
    if(source.kind!=='image' || source.phase!=='ready' || source.layout!=='auto' ||
       !source.rows?.some(r=>!r.artist) || source.rows.some(r=>protectedRow(r) || r._autoPair))return false;
    const pairs=parse(source.text,source,sources,index);
    // A row removed by the user can still be present in the OCR text.
    return !!pairs && pairs.length<source.rows.length &&
      pairs.map(r=>r.raw).join('\n')===source.rows.map(r=>r.raw).join('\n');
  }
  // Fallback for coverless or light-mode playlists. Only crop a whole page
  // when aligned title/credit bands form regular pairs with a visual hierarchy.
  // Incomplete pairs, uniform rows and irregular layouts go to full-page OCR.
  function visualRows({width:w,height:h,data}) {
    if(w<240 || h<180 || !data || data.length!==4*w*h)return null;
    const light=(x,y)=>{
      const i=4*(y*w+x);
      return (data[i]+2*data[i+1]+data[i+2])>>2;
    };
    const sample=Math.max(1,Math.floor(h/600)), bins=new Uint32Array(32);
    let total=0;
    for(let y=0;y<h;y+=sample)for(let x=Math.floor(.15*w);x<.8*w;x+=Math.ceil(w/180)){
      bins[light(x,y)>>3]++;total++;
    }
    const peak=Math.max(...bins);
    if(peak<total*.45)return null;
    const background=bins.indexOf(peak)*8+4;
    const ink=(x,y)=>Math.abs(light(x,y)-background);
    // Find a stable gutter before the text, optionally following a cover column.
    const offsets=[];
    let blank=0;
    for(let x=0;x<.42*w && offsets.length<3;x++){
      let hits=0;
      for(let y=0;y<h;y+=sample)if(ink(x,y)>38)hits++;
      const density=hits*sample/h;
      if(density<.02){blank++;continue;}
      if(blank>=w*.009)offsets.push(Math.max(0,x-Math.round(w*.004)));
      blank=0;
    }
    for(const left of offsets) {
      const end=left+Math.floor(w*.32), dx=Math.ceil(w/1800);
      const bands=[];
      let last;
      for(let y=0;y<h;y++) {
        let n=0,strength=0;
        for(let x=left;x<end;x+=dx){
          const d=ink(x,y);
          if(d>38){n++;strength=Math.max(strength,d);}
        }
        if(n<3)continue;
        if(!last || y-last.b>1+Math.floor(w*.0015)) {
          last={a:y,b:y,strong:strength};bands.push(last);
        } else {last.b=y;last.strong=Math.max(last.strong,strength);}
      }
      const lines=bands.filter(r=>r.b-r.a+1>=Math.max(4,w*.006));
      if(lines.length<6 || lines.length>240 || lines.length%2)continue;
      if(lines[0].a<2 || lines.at(-1).b>=h-2)continue;
      const step=(lines.at(-2).a-lines[0].a)/(lines.length/2-1);
      const rows=[];
      let prominent=0;
      for(let i=0;i<lines.length;i+=2){
        const t=lines[i],c=lines[i+1],next=lines[i+2];
        const titleHeight=t.b-t.a+1, creditHeight=c.b-c.a+1;
        if(next && Math.abs(next.a-t.a-step)>.15*step)break;
        if(c.a-t.a>.47*step || c.b-t.a>.85*step || creditHeight>titleHeight*1.3)break;
        if(titleHeight>1.13*creditHeight || t.strong>1.2*c.strong)prominent++;
        rows.push({title:[left,t.a,t.b],credit:[left,c.a,c.b]});
      }
      if(rows.length*2===lines.length && prominent>=rows.length*.75)return rows;
    }
    return null;
  }
  root.TrackPairs={parse,upgrade,visualRows};
})(globalThis);
