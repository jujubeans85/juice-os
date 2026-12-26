/* Data-only snapshot format. Keep user pins outside the replaceable catalogue. */
(function(root) {
  'use strict';
  const MAP='https://crate-juice-map.xntfsstt5z.chatgpt.site';
  const PRIVATE_OS='https://juice-os.xntfsstt5z.chatgpt.site';
  const RAW='https://raw.githubusercontent.com/jujubeans85/JUICE/main/CRATE_MAP/';
  const bad=()=>{throw Error('Incomplete or invalid Crate Map')};
  const string=(v,max=2048)=>typeof v==='string'?v.slice(0,max):'';
  const required=(v,max=2048)=>typeof v==='string' && v.trim() && v.length<=max?v:bad();
  function url(value){
    try {
      const u=new URL(value);
      return u.protocol==='https:' && !u.username && !u.password && u.href.length<=8192 ? u.href : '';
    }catch{return ''}
  }
  function list(data,owner=false) {
    if(!Array.isArray(data)||!data.length||data.length>15000)bad();
    let ids=new Set(),count=0;
    return data.map(c=>{
      if(!c||!/^CJ-\d{3,8}$/.test(c.id)||ids.has(c.id)||!url(c.url))bad();
      if(!owner&&(c.visibility==='private'||c.archive_visibility==='owner-only'||
        (c.source_platform==='private'&&c.tracks?.length)))bad();
      ids.add(c.id);
      const status=c.tracklist_status||'index-only';
      if(!['complete','partial','index-only'].includes(status)||!Array.isArray(c.tracks??[])||
         (status==='complete'&&!Array.isArray(c.tracks)))bad();
      const tracks=(c.tracks||[]).map((t,i)=>{
        if(++count>120000||!t||t.position!==i+1)bad();
        const link=url(t.url);
        // Local Files references in legacy private records never leave their device.
        if(!link && !(owner && (t.local===true||String(t.url).startsWith('file:'))))bad();
        const row={position:i+1,artist:required(t.artist),title:required(t.title),
          version:required(t.version),url:link,duration:string(t.duration,40)};
        if(!link)row.local=true;
        if(t.seed===true)row.seed=true;
        if(t.rework===true)row.rework=true;
        if(t.start)row.start=string(t.start,40);
        if(t.chapter_title)row.chapter_title=string(t.chapter_title,160);
        if(t.youtube_id && /^[a-zA-Z0-9_-]{11}$/.test(t.youtube_id))row.youtube_id=t.youtube_id;
        return row;
      });
      return {id:c.id,title:required(c.title),url:url(c.url),symbol:string(c.symbol,10),
        family:string(c.family,140)||'Other',color:/^#[0-9a-f]{6}$/i.test(c.color)?c.color:'#C6EE6B',
        source_platform:string(c.source_platform,60).toLowerCase()||'soundcloud',
        updated_at:string(c.updated_at,32),owned:!!c.owned,note:string(c.note,6000),
        visibility:owner?'private':'public',duration_snapshot:string(c.duration_snapshot,36),
        tracklist_status:status,tracks};
    });
  }
  function validateUpgrade(last,next){
    const byID=new Map(next.map(c=>[c.id,c]));
    for(const c of last){
      const n=byID.get(c.id);
      if(!n||c.tracklist_status==='complete'&&n.tracklist_status!=='complete'||
         c.tracks.length>0&&!n.tracks.length||
         c.updated_at&&n.updated_at&&n.updated_at.slice(0,10)<c.updated_at.slice(0,10))bad();
    }
    return next;
  }
  function merge(pub,privateRows){
    const slots=new Map(pub.map(c=>[c.id,c]));
    for(const c of privateRows)slots.set(c.id,c);
    return [...slots.values()].sort((a,b)=>Number(b.id.slice(3))-Number(a.id.slice(3)));
  }
  function queues(tracks){
    if(!tracks.length||!tracks.every(t=>/^[\w-]{11}$/.test(t.youtube_id||'')))return [];
    const links=[];
    for(let i=0;i<tracks.length;i+=50)links.push('https://www.youtube.com/watch_videos?video_ids='+tracks.slice(i,i+50).map(x=>x.youtube_id).join(','));
    return links;
  }
  function overlay(input){
    if(input?.format!=='crate-juice-library-v1'||input.visibility!=='private')bad();
    return list(input.crates,true);
  }
  function imported(text,known){
    if(text.length>64000000)bad();
    if(text.trimStart().startsWith('{'))return overlay(JSON.parse(text));
    // Never load the imported document, HTML, images or scripts.
    const marker='window.CJ_OFFLINE=', start=text.indexOf(marker),end=text.indexOf(';</script>',start);
    if(start<0||end<0)bad();
    const arr=JSON.parse(text.slice(start+marker.length,end));
    if(!Array.isArray(arr))bad();
    const privateIDs=new Set(known.map(c=>c.id));
    return list(arr.filter(c=>privateIDs.has(c.id)||c.visibility==='private'||c.archive_visibility==='owner-only'),true);
  }
  function meta(x){
    if(!x||!/^[0-9a-f]{16}$/.test(x.revision)||!Number.isSafeInteger(x.entries)||
       !Number.isSafeInteger(x.complete_tracklists)||x.entries<1||x.complete_tracklists<0)bad();
    return x;
  }
  async function digest(text){
    const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);
  }
  async function publicUpdate(current,read) {
    const revision=async()=>meta(JSON.parse(await read('revision.json')));
    const before=await revision();
    if(before.revision===current.revision)return null;
    const [raw,js,css,shell]=await Promise.all(['catalogue.json','app.js','style.css','template.html'].map(read));
    // Same revision recipe as CRATE_MAP/music_lists.py. These sources are hashed, never evaluated.
    if(await digest(raw+js+css+shell)!==before.revision)bad();
    const next=list(JSON.parse(raw));
    if(before.entries!==next.length||before.complete_tracklists!==next.filter(x=>x.tracklist_status==='complete').length||
       (await revision()).revision!==before.revision)bad();
    return {revision:before.revision,crates:validateUpgrade(current.crates,next)};
  }
  function ownerUpdate(current,packet,nonce){
    if(!packet||packet.type!=='juice:owner-crates'||packet.nonce!==nonce||packet.error||
       !/^[a-f0-9]{16}$/.test(packet.revision))bad();
    if(packet.revision===current.revision&&packet.payload===null)return null;
    return {revision:packet.revision,crates:validateUpgrade(current.crates,overlay(packet.payload))};
  }
  function fold(v){return String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'')}
  function searchKey(c){
    return fold([c.id,c.symbol,c.title,c.family,c.source_platform,...c.tracks.map(t=>[t.artist,t.title,t.version,t.chapter_title].join(' '))].join(' '));
  }
  const api={MAP,PRIVATE_OS,RAW,list,overlay,validateUpgrade,merge,queues,imported,publicUpdate,ownerUpdate,
    fold,searchKey,digest,url};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CrateCore=api;
})(globalThis);
