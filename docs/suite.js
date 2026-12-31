// Same-origin access is restricted to the built-in registry. File imports use runner.js.
(() => {
 'use strict';
 const MAX_CANS_ROWS=250;
 function validLinks(list){
  return Array.isArray(list)&&list.length>0&&list.length<=MAX_CANS_ROWS&&list.every(s=>{
   if(typeof s!=='string'||s.length>8192||/[\s\x00-\x1f\x7f]/.test(s))return false;
   try{
    const u=new URL(s);
    return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password;
   }catch{return false}
  });
 }
 function validPacket(packet){
  if(!packet)return false;
  const {links,rows}=packet;
  if(rows===undefined)return validLinks(links);
  if(!Array.isArray(rows)||!rows.length||rows.length>MAX_CANS_ROWS||!Array.isArray(links)||
     (links.length && !validLinks(links)))return false;
  const ordered=new Set();
  for(const row of rows){
   if(!row||typeof row.artist!=='string'||row.artist.length>350||typeof row.title!=='string'||
      row.title.length>350||typeof row.url!=='string')return false;
   if(row.url)ordered.add(row.url);
  }
  return ordered.size===links.length && [...ordered].every((url,i)=>url===links[i]);
 }
 function mount(area,app,transfer,open,notice){
  if(!window.JUICE_APPS.includes(app)||app.kind!=='suite'||!/^[a-z0-9-]+$/.test(app.id))throw Error('Unknown built-in app.');
  const url=new URL('apps/'+app.id+'/index.html',document.baseURI);
  if(url.origin!==location.origin)throw Error('Incorrect app address.');
  const frame=document.createElement('iframe'),status=document.createElement('p');
  frame.className='suite-frame';
  frame.title=app.name;
  frame.referrerPolicy='no-referrer';
  frame.allow='microphone; camera; clipboard-write; fullscreen; web-share; autoplay';
  status.className='suite-load';
  status.setAttribute('role','status');
  status.textContent='Opening '+app.name+'…';
  if(app.id==='brush'&&transfer?.bytes)url.search='?from=beeps',url.hash='music';
  if(app.id==='cans'&&transfer?.health===true)url.hash='health';
  let closed=false,leaving=false;
  function receive(e){
   if(closed||leaving||e.source!==frame.contentWindow||e.origin!==location.origin||!e.data)return;
   try{if(frame.contentWindow.location.pathname!==url.pathname)return}catch{return}
   const {type,links,rows,bytes}=e.data;
   if(app.id==='scan'&&type==='juice:links'){
    if(!validPacket({links,rows}))return notice('Check the Scanner batch. Cans takes up to '+MAX_CANS_ROWS+' rows.');
    leaving=true;open('cans',{links,rows});
   }else if(app.id==='beeps'&&type==='juice:track'&&bytes instanceof ArrayBuffer&&bytes.byteLength&&bytes.byteLength<=12000000){
    leaving=true;open('brush',{bytes});
   }else if(app.id==='cans'&&type==='juice:cans-ready'&&validPacket(transfer)){
    e.source.postMessage({type:'juice:batch',links:transfer.links,rows:transfer.rows},location.origin);
    transfer=null;
   }else if(app.id==='brush'&&type==='juice:brush-ready'&&transfer?.bytes){
    const {bytes}=transfer;
    e.source.postMessage({type:'juice:audio',bytes},location.origin,[bytes]);
    transfer=null;
   }
  }
  window.addEventListener('message',receive);
  frame.addEventListener('load',()=>{
   if(closed)return;
   try{
    if(!frame.contentDocument?.body?.childElementCount)throw Error();
    status.remove();
   }catch{notice('Could not open '+app.name+'. Go Home and check offline files.')}
  });
  frame.src=url.href;
  area.replaceChildren(status,frame);
  return ()=>{
   closed=true;transfer=null;
   window.removeEventListener('message',receive);
   frame.remove();status.remove();
  };
 }
 window.JuiceSuite={mount,validLinks};
})();
