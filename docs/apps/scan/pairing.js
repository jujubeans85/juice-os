// Recognise one-line and stacked credits in screenshots and pasted lists.
// The original text remains available to the reading-order picker.
(function (root) {
  'use strict';
  const fold=s=>s.normalize('NFKC').trim().toLowerCase();
  const credit=/^(?:artist\s*[:：]|(?:.{0,4}\bvideo\s*[•·.«:»+-]+)|[©ⓔ]|\[E\])\s*/iu;
  const cleanCredit=text=>text.trim().replace(credit,'').trim();
  const title=/^(?:title|track|song)\s*[:：]\s*/iu;
  const version=/[([][^()[\]]*\b(?:feat|ft|remix|edit|version|mix|vip|live|unplugged|acoustic|dub|extended|remaster(?:ed)?)\b/iu;
  const dash=/\s[-–—−]\s/u;
  // Inspect the suffix after the FIRST separator. "Band - Song (Club Mix)"
  // and "Band - Song - Live" are still ordinary two-column candidates.
  const performance=/^(?:MTV\s+)?live(?=$|[ /]?(?:\d|[/;,(])|\s+(?:on|at|from|in|version|acoustic|mtv|unplugged|edit|remix|mix|concert|session|remaster(?:ed)?)\b)/iu;
  const variant=/^(?:(?:MTV\s+)?(?:unplugged|acoustic|extended|remaster(?:ed)?|remix|edit|mix|vip|dub)\b|[^()[\]]+?\s(?:remix|mix|edit|dub|version|remaster(?:ed)?|live\s+(?:on|at|from))\b)/iu;
  const qualifier=s=>performance.test(s) || variant.test(s);
  const clipped=/(?:\.{3}|…)$/u;
  const badge=/ {4,}[@©¢]$/u;
  const protectedRow=r=>r._edited || r.youtube || r.soundcloud || r.url || r._omit_youtube || r._omit_soundcloud;

  function parse(text,source,sources=[],index) {
    if(source?.layout!=='auto' || source.rows?.some(protectedRow))return null;
    if(!text || /\t|https?:\/\/|\b(?:youtu\.be|youtube\.com|soundcloud\.com)\//iu.test(text))return null;
    const core=root.TrackCore, name=source.name;
    const rows=core.parseTracks(text,{source:name,layout:'one-title'});
    if(rows.length<2 || rows.some(protectedRow))return null;
    // Keep raw OCR intact. Only detach a lone badge behind a wide empty
    // gutter. A literal @ in the name, or a handle, remains part of the text.
    const plain=core.parseTracks(text,{source:name});
    if(plain.length!==rows.length)return null;
    const labels=[], versions=[], split=new Set();
    const count=Math.floor(rows.length/2);
    for(const [i,row] of rows.entries()) {
      const status=badge.test(row.raw);
      const clean=status ? row.title.replace(/\s+[@©¢]$/u,'') : row.title;
      const label=clean.replace(credit,'').replace(title,'').trim();
      if(!label || /^[@©¢|~_]+$/u.test(label))return null;
      labels.push(label);
      const parts=label.split(dash);
      const suffix=parts.length>1 && qualifier(parts[1]);
      versions.push(suffix || (parts.length===1 && version.test(label)));
      if(!plain[i].artist || (status && /^[@©¢]$/u.test(plain[i].title)))continue;
      if(title.test(clean) && !/\bartist\s*[:：]/iu.test(label)){split.add(i);continue;}
      if(!suffix && !(parts.length===2 && clipped.test(parts[1])))return null;
      split.add(i);
    }
    if(split.size>Math.ceil(rows.length/2))return null;

    // Look for independent evidence across the batch. Never assume that a list
    // of 32 titles is 16 recordings just because its length is even.
    const artists=new Set(), titles=new Set();
    let sibling=false, preferred='';
    for(const other of source.kind==='image'?sources:[]) {
      if(other===source || other.kind!=='image' || other.phase!=='ready' || !other.rows?.length)continue;
      const complete=other.rows.filter(r=>r.artist && r.title && !r._pairUncertain);
      for(const r of complete){artists.add(fold(r.artist));titles.add(fold(r.title));}
      if(count>=4 && Math.abs(other.rows.length-count)<=1 && complete.length>=other.rows.length*.8) {
        sibling=true;
        if(other.layout?.startsWith('stacked-'))preferred=other.layout.slice(8);
      }
    }

    // A positive vote favours title above artist, negative favours artist above title.
    let votes=0, explicit=0, hints=0, numbered=0, timed=0, creditHints=0, known=0;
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
      if(artists.has(value)!==titles.has(value)){votes+=artists.has(value)?3*sign:-3*sign;hints++;creditHints++;}
      if(versions[i]){votes-=2*sign;hints++;}
      if(seen[parity].has(value)){votes+=sign;hints++;creditHints++;}
      seen[parity].add(value);
      if(!parity || !index)continue;
      const a=labels[i-1], b=labels[i];
      if(index.artistOnly)known+=Number(index.artistOnly(b))-Number(index.artistOnly(a));
      const match=index.parseAuto(a+'\n'+b,name);
      if(match.length===1 && match[0].artist && match[0].raw.includes('\n')) {
        const order=match[0].artist===a?-1:1;
        exact.set(i-1,order);votes+=order*5;
      }
    }
    const repeatedLayout=count>=2 && (Math.abs(numbered)===count || Math.abs(timed)===count);
    // A real artist on a consistent side can orient previously unknown tracks.
    // A name also used as a title is insufficient. Keep these pairs reversible.
    if(Math.abs(known)>count/2){votes+=3*known;hints+=2;creditHints++;}
    // A suffix can orient a stack but cannot by itself establish one.
    if((split.size || versions.some(Boolean)) && !explicit && !repeatedLayout && !exact.size && !sibling && !creditHints)return null;
    if(!explicit && !repeatedLayout && !exact.size && !sibling && Math.abs(known)<=count/2 &&
       !(count>=3 && hints>=2 && Math.abs(votes)>=2))return null;
    if(rows.length%2 && !explicit && !exact.size && !repeatedLayout)return null;
    if(!votes && preferred)votes=preferred==='artist-title'?-1:1;
    const result=[];
    for(let i=0;i<count*2;i+=2) {
      const titleFirst=(exact.get(i) || explicit || votes || 1)>0;
      // A version on the artist side signals a missing line or mixed layout.
      if(split.has(titleFirst?i+1:i))return null;
      result.push({...rows[i],raw:rows[i].raw+'\n'+rows[i+1].raw,
        artist:labels[titleFirst?i+1:i],title:labels[titleFirst?i:i+1],
        _autoPair:titleFirst?'title-artist':'artist-title',
        _pairUncertain:(!exact.has(i) && !explicit) || clipped.test(labels[i]) || clipped.test(labels[i+1])});
    }
    if(rows.length%2)result.push(rows.at(-1));
    return result;
  }

  function read(text,source,sources,index) {
    if(source.kind==='image' && text.startsWith('Artist\tTitle\n'))
      return root.TrackCore.parseTracks(text,{source:source.name,image:true});
    if(source.rows?.some(protectedRow)){
      // Reopening a saved stack must preview its actual edited rows. Changed
      // lines use the catalogue's protected-line logic instead of regrouping.
      if(source.rows.map(row=>row.raw).join('\n')===text.trim().replace(/\r\n?/g,'\n'))return source.rows;
      return fallback(text,source,index);
    }
    const paired=parse(text,source,sources,index);
    if(paired)return paired;
    const rows=fallback(text,source,index);
    // A complete inline row or a URL is a hard boundary. Inspect each
    // remaining run independently so mixed lists need no global conversion.
    if(!rows.some(row=>row.artist || protectedRow(row)))return rows;
    const out=[], run=[];
    function flush() {
      const pairs=run.length>1 && parse(run.map(row=>row.raw).join('\n'),source,sources,index);
      out.push(...(pairs || run));
      run.length=0;
    }
    for(const row of rows) {
      const labelledTitle=title.test(row.raw) && !/\bartist\s*[:：]/iu.test(row.raw);
      if((!row.artist || labelledTitle) && !protectedRow(row)){run.push(row);continue;}
      flush();
      out.push(row);
    }
    flush();
    return out;
  }

  // A failed layout is not permission to turn "Song - Club Mix"
  // into artist "Song". Keep uncertain image text in one editable field.
  // Explicit columns, links and user-chosen layouts always take priority.
  function fallback(text,source,index) {
    const rows=index.parseAuto(text,source.name,source.rows || []);
    if(source.kind!=='image' || source.layout!=='auto' || source.rows?.some(protectedRow))return rows;
    return rows.map(row=>{
      if(!row.artist || protectedRow(row) || /[\t\n]/u.test(row.raw))return row;
      const status=badge.test(row.raw);
      const raw=status ? row.raw.replace(badge,'').trim() : row.raw;
      const suffix=raw.split(dash)[1];
      if(!(suffix && (qualifier(suffix) || clipped.test(suffix))) && !(status && /^[@©¢]$/u.test(row.title)))return row;
      const [single]=root.TrackCore.parseTracks(raw,{source:source.name,layout:'one-title'});
      return single?.title ? {...row,artist:'',title:single.title,_pairUncertain:true} : row;
    });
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
    // Virtual padding is equivalent to a blank frame for the column and
    // edge tests. Avoid a second page-sized allocation on iPad. Keep all
    // candidate boxes in native coordinates, then pad only the OCR crops.
    const locate=pad=>{
      const offsets=[];
      let blank=pad;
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
        const firstClipped=lines[0].a<2, lastClipped=lines.at(-1).b>=h-2;
        if(firstClipped || lastClipped){
          if(!pad)continue;
          // Ignore a fragment of an outer row. It cannot stand in for a
          // complete line even when the other pairs have perfect spacing.
          const size=band=>band.b-band.a+1;
          if((firstClipped && size(lines[0])<.65*size(lines[2])) ||
             (lastClipped && size(lines.at(-1))<.65*size(lines.at(-3))))continue;
        }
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
        if(rows.length*2===lines.length && prominent>=rows.length*.75){
          if(pad)for(const r of rows)r.pad=pad;
          if(firstClipped)rows[0].edge=true;
          if(lastClipped)rows.at(-1).edge=true;
          return rows;
        }
      }
      return null;
    };
    return locate(0) || locate(Math.max(12,Math.round(w*.022)));
  }
  // Look only inside a confirmed row. Return crop boundaries in the
  // original coordinate system. Never paint over artwork or the source.
  function isolateBadges({width:w,data},rows) {
    const level=(x,y)=>{
      const i=4*(y*w+x);
      return (data[i]+2*data[i+1]+data[i+2])>>2;
    };
    for(const row of rows){
      if(!row.credit)continue;
      const [left,top,bottom]=row.credit, h=bottom-top+1, a=row.title[1];
      // Sample the space between lines, even if the first glyph is
      // flush with the left edge. A single pixel can fall on a letter.
      const mid=Math.floor((row.title[2]+top)/2);
      const base=[0,1,2,3,4].map(k=>level(Math.min(w-1,left+k*4),mid)).sort((a,b)=>a-b)[2];
      const occupied=(x,y)=>Math.abs(level(x,y)-base)>55;
      // An explicit-content tile is a dense square with a small knockout
      // and a gap before the credit. A plain E or a round initial stays.
      const column=x=>{
        for(let y=top;y<=bottom;y++)if(occupied(x,y))return true;
        return false;
      };
      let first=left;
      while(first<Math.min(w,left+h) && !column(first))first++;
      let end=first;
      while(end<Math.min(w,first+2*h) && column(end))end++;
      const size=end-first;
      if(size>=h*.6 && size<=h*1.15){
        let next=end;
        while(next<Math.min(w,end+h) && !column(next))next++;
        if(next-end>=size*.16 && next<Math.min(w,end+h)){
          let n=0,y0=bottom,y1=top;
          for(let y=top;y<=bottom;y++)for(let x=first;x<end;x++)if(occupied(x,y)){
            n++;y0=Math.min(y0,y);y1=Math.max(y1,y);
          }
          const height=y1-y0+1, fill=n/(size*height);
          if(Math.abs(size-height)<=size*.15 && fill>.72 && fill<.96){
            row.credit[0]=end+Math.floor((next-end)/2);
          }
        }
      }

      // Green saved-track controls sit between the title and the credit,
      // at the far right. Check shape, area, alignment AND clear margins.
      const high=bottom-a+1;
      let x0=w,x1=-1,y0=bottom,y1=a,n=0;
      for(let y=a;y<=bottom;y++)for(let x=Math.floor(w*.89);x<w;x++){
        const i=(y*w+x)*4,g=data[i+1];
        if(g>105 && g-data[i]>52 && g-data[i+2]>23){
          x0=Math.min(x0,x);x1=Math.max(x1,x);
          y0=Math.min(y0,y);y1=Math.max(y1,y);n++;
        }
      }
      if(!n){
        // A right cut through an actual letter may have no ellipsis.
        // Ignore a single noisy pixel at a compressed edge.
        let edge=0;
        for(let y=a;y<=bottom;y++){
          for(let x=w-Math.max(1,Math.round(w*.003));x<w;x++){
            if(occupied(x,y)){edge++;break;}
          }
        }
        if(edge>=3)row.edge=true;
        continue;
      }
      const dx=x1-x0+1,dy=y1-y0+1,fill=n/(dx*dy);
      if(dy<high*.26 || dy>high*.73 || dx<dy*.72 || dx>dy*1.15 ||
         Math.abs((y0+y1)-(a+bottom))>high*.36 || fill<.5 || fill>.88)continue;
      const gap=Math.ceil(dy*.13), right=x0-Math.max(2,Math.round(dy*.06));
      const stroke=(x,y)=>{
        const i=(y*w+x)*4;
        // Ignore only the faint green antialias around the circular control.
        return occupied(x,y) && !(data[i+1]-data[i]>16 && data[i+1]-data[i+2]>8);
      };
      let clear=right-gap>left;
      for(let y=a;y<=bottom && clear;y++){
        for(let x=right-gap;x<x0;x++)if(stroke(x,y)){clear=false;break}
        for(let x=x1+1;x<w;x++)if(stroke(x,y)){clear=false;break}
      }
      if(clear)row.right=right;
    }
    return rows;
  }
  root.TrackPairs={parse,read,cleanCredit,fallback,upgrade,visualRows,isolateBadges};
})(globalThis);
