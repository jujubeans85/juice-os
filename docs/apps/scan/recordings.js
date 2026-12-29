// Read-only discovery. Only artist and title leave the scanner, never photos,
// private URLs, source filenames or the rest of the saved session.
(function(root){
  'use strict';
  const clean=value=>typeof value==='string' ? value.trim().replace(/\s+/gu,' ').slice(0,350) : '';
  const fold=value=>clean(value).normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/['’]/gu,'').replace(/&/gu,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const label=value=>fold(value).replace(/\b(?:featuring|ft)\b/gu,'feat');
  const invalid=/^(?:unknown(?: artist)?|artist unknown|various artists|n a|untitled)$/;
  const same=(a,b)=>!!label(a) && label(a)===label(b);
  const media=/\b(?:https?:\/\/|www\.)/iu;
  const clipped=row=>!!(row?._edge && !row._edited) ||
    [row?.artist,row?.title].some(value=>/(?:\.{3}|…)\s*$/u.test(value || ''));
  const valid=r=>!clipped(r) && !!fold(r.artist) && !!fold(r.title) && !invalid.test(fold(r.artist)) &&
    !media.test(r.artist+' '+r.title) && r.artist.length<=350 && r.title.length<=350;
  let nextSearch=0;
  async function pace(signal){
    const wait=Math.max(0,nextSearch-Date.now());
    nextSearch=Date.now()+wait+600;
    if(wait)await new Promise(ok=>setTimeout(ok,wait));
    if(signal?.aborted)throw new DOMException('Stopped','AbortError');
  }
  function direction(row,artist,title) {
    if(!valid(row))return 0;
    if(same(artist,row.artist)&&same(title,row.title))return 1;
    if(row.allowReverse && same(artist,row.title)&&same(title,row.artist))return -1;
    return 0;
  }
  function songCandidates(row,data) {
    if(data?.success===false || !Array.isArray(data?.results))throw Error('Music search unavailable');
    const byID=new Map();
    for(const song of data.results.slice(0,12)) {
      if(!song || song.type!=='song' || !/^[\w-]{11}$/.test(song.videoId || '') || typeof song.videoId!=='string')continue;
      const artist=clean(song.artist),title=clean(song.title);
      if(!artist || !title)continue;
      const dir=direction(row,artist,title);
      if(!dir && !same(artist,row.artist) && !same(title,row.title))continue;
      const hit={platform:'youtube',url:'https://www.youtube.com/watch?v='+song.videoId,
        artist,title,provider:'YouTube Music via ytm.vrma.dev',confidence:dir?'exact':'review',
        reverse:dir===-1,evidence:[clean(song.album),clean(song.duration)].filter(Boolean).join(' · ') || 'Music search result'};
      if(!byID.has(song.videoId)||dir)byID.set(song.videoId,hit);
    }
    const hits=Array.from(byID.values());
    // Never drop the mix name, guess from a title alone or choose between competing versions.
    const exact=hits.filter(c=>c.confidence==='exact');
    if(exact.length>1)for(const c of exact)c.confidence='review';
    return hits.sort((a,b)=>Number(b.confidence==='exact')-Number(a.confidence==='exact')).slice(0,6);
  }
  async function songs(row,read,signal) {
    if(!valid(row))return [];
    await pace(signal);
    const url=new URL('https://ytm.vrma.dev/search');
    url.search=new URLSearchParams({q:clean(row.artist)+' '+clean(row.title),type:'songs'});
    return songCandidates(row,await read(url.href));
  }
  // Candidate permalinks are probes only. Accept a link only on a matching
  // SoundCloud response with a real track widget ID and both recording credits.
  function soundResult(row,data,url) {
    if(!valid(row) || data?.provider_name!=='SoundCloud' || data.type!=='rich')return null;
    const widget=String(data.html || '').replace(/%3a/ig,':').replace(/%2f/ig,'/');
    if(!/https?:\/\/api\.soundcloud\.com\/tracks\/\d+(?=[&?"'\s]|$)/i.test(widget))return null;
    const title=clean(data.title),by=' by '+row.artist;
    const plain=title.toLowerCase().endsWith(by.toLowerCase())?title.slice(0,-by.length):title;
    const hasArtist=plain!==title || same(data.author_name,row.artist);
    if(!hasArtist || (data.author_name && !same(data.author_name,row.artist)))return null;
    if(!same(plain,row.title)&&!same(plain,row.artist+' - '+row.title))return null;
    return {platform:'soundcloud',artist:row.artist,title:row.title,url,provider:'SoundCloud',
      evidence:'SoundCloud track widget matched artist and title.',confidence:'exact'};
  }
  const handles=new Map();
  function indexArtists(rows){
    handles.clear();
    for(const row of rows) {
      const match=/^https:\/\/soundcloud\.com\/([\w-]+)\/[\w-]+$/.exec(row.soundcloud || '');
      if(!match||!row.artist)continue;
      const k=fold(row.artist);
      if(!handles.has(k))handles.set(k,new Set());
      handles.get(k).add(match[1]);
    }
  }
  const slug=value=>fold(value).replace(/ +/g,'-');
  async function sound(row,read) {
    if(!valid(row))return [];
    const known=handles.get(fold(row.artist));
    const artist=known?.size===1 ? [...known][0] : slug(row.artist);
    const title=slug(row.title);
    if(!/^[\w-]+$/.test(artist)||!/^[\w-]+$/.test(title))return [];
    const link=root.TrackCore.cleanUrl('https://soundcloud.com/'+artist+'/'+title,'soundcloud');
    if(!link)return [];
    const url=new URL('https://soundcloud.com/oembed');
    url.search=new URLSearchParams({format:'json',url:link});
    try{
      const record=soundResult(row,await read(url.href),link);
      return record?[record]:[];
    }catch(e){if(e.status===404||e.status===400)return [];throw e;}
  }
  function batch(rows){
    const links=new Set(),list=[];
    for(const row of rows){
      const youtube=root.TrackCore.cleanUrl(row.youtube,'youtube');
      const soundcloud=root.TrackCore.cleanUrl(row.soundcloud,'soundcloud');
      const preferred=p=>['confirmed_online','confirmed_catalogue','manual','image'].includes(row[p+'_origin']);
      const url=soundcloud&&preferred('soundcloud')&&!preferred('youtube') ? soundcloud : youtube||soundcloud;
      if(url)links.add(url);
      list.push({artist:clean(row.artist),title:clean(row.title),url});
    }
    return {links:[...links],rows:list};
  }
  root.TrackRecordings={songs,sound,songCandidates,soundResult,indexArtists,batch,direction,valid,clipped};
})(globalThis);
