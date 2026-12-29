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
  // TheAudioDB's free catalogue allows 30 requests per minute. A provider
  // cooldown never delays another catalogue or the SoundCloud widget check.
  let nextSearch=0,blockedUntil=0;
  function check(signal){
    if(signal?.aborted)throw new DOMException('Stopped','AbortError');
    if(Date.now()<blockedUntil)throw Object.assign(Error('Catalogue cooling down'),
      {status:429,retryAfter:Math.ceil((blockedUntil-Date.now())/1000)});
  }
  async function pace(signal){
    check(signal);
    const wait=Math.max(0,nextSearch-Date.now());
    nextSearch=Date.now()+wait+2050;
    if(wait)await new Promise((resolve,reject)=>{
      function cancel(){clearTimeout(timer);reject(new DOMException('Stopped','AbortError'));}
      const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},wait);
      signal?.addEventListener('abort',cancel,{once:true});
    });
    check(signal);
  }
  function direction(row,artist,title) {
    if(!valid(row))return 0;
    if(same(artist,row.artist)&&same(title,row.title))return 1;
    if(row.allowReverse && same(artist,row.title)&&same(title,row.artist))return -1;
    return 0;
  }
  // Only accept a direct video link from a track record. Discard extraneous
  // query parameters and pass the canonical link through each app's validator.
  function videoLink(raw){
    if(typeof raw!=='string'||/[\s\\\x00-\x1f\x7f]/u.test(raw.trim()))return '';
    let url;
    try{url=new URL(raw.trim());}catch{return '';}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port)return '';
    let id;
    if(/^(?:www\.)?youtu\.be$/.test(url.hostname))id=url.pathname.slice(1);
    else if(/^(?:(?:www|m|music)\.)?youtube\.com$/.test(url.hostname)){
      if(url.pathname==='/watch'&&url.searchParams.getAll('v').length===1)id=url.searchParams.get('v');
      else id=/^\/embed\/([\w-]{11})$/.exec(url.pathname)?.[1];
    }
    if(!id||!/^[\w-]{11}$/.test(id))return '';
    return root.TrackCore.cleanUrl('https://www.youtube.com/watch?v='+id,'youtube');
  }
  function songCandidates(row,data) {
    if(data?.track===null)return [];
    if(!Array.isArray(data?.track))throw Error('Incomplete track lookup');
    const byURL=new Map();
    for(const track of data.track) {
      const url=videoLink(track?.strMusicVid);
      if(!url)continue;
      const artist=clean(track.strArtist),title=clean(track.strTrack);
      if(!artist || !title)continue;
      const dir=direction(row,artist,title);
      if(!dir && !same(artist,row.artist) && !same(title,row.title))continue;
      const hit={platform:'youtube',url,artist,title,provider:'TheAudioDB',
        confidence:dir?'exact':'review',reverse:dir===-1,
        evidence:dir?'Artist and title match a track with a linked YouTube video.':
          'Nearby track record. Check the artist and recording version.'};
      if(!byURL.has(url)||dir)byURL.set(url,hit);
    }
    const hits=Array.from(byURL.values());
    // Never drop the mix name, guess from a title alone or choose between competing versions.
    const exact=hits.filter(c=>c.confidence==='exact');
    if(exact.length>1)for(const c of exact)c.confidence='review';
    return hits.sort((a,b)=>Number(b.confidence==='exact')-Number(a.confidence==='exact')).slice(0,6);
  }
  async function songs(row,read,signal,key='123') {
    if(!valid(row))return [];
    const lookup=async(artist,title)=>{
      await pace(signal);
      const url=new URL('https://www.theaudiodb.com/api/v1/json/'+encodeURIComponent(key)+'/searchtrack.php');
      url.search=new URLSearchParams({s:clean(artist),t:clean(title)});
      try{
        const data=await read(url.href);
        check(signal);
        return songCandidates(row,data);
      }catch(error){
        if(error?.status===429)blockedUntil=Date.now()+Math.max(60,Number(error.retryAfter)||0)*1000;
        throw error;
      }
    };
    const direct=await lookup(row.artist,row.title);
    if(!direct.length && row.allowReverse && !same(row.artist,row.title))return lookup(row.title,row.artist);
    return direct;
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
