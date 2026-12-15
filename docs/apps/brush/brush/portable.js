// Bundle the published shell, never the live DOM, local settings, sketches or audio.
const Portable=(()=>{
 const home='https://jujubeans85.github.io/juice-os/apps/brush/';
 async function bundle(){
  const entry=new URL('index.html',location.href);
  async function read(path){
   const url=new URL(path,entry);
   if(url.origin!==entry.origin)throw Error('Only local assets can be packaged.');
   const response=await fetch(url,{cache:'no-store',mode:'same-origin'});
   const body=await response.text();
   if(!response.ok||!body.trim()||(url.href!==entry.href&&/^\s*<(?:!doctype html|html)/i.test(body)))
    throw Error('Could not load '+url.pathname.split('/').pop()+'.');
   return body;
  }
  // Data URLs keep defer order and isolate script strings containing HTML end tags.
  async function embed(el,attr,mime){
   const data=await read(el.getAttribute(attr));
   const reader=new FileReader();
   el.setAttribute(attr,await new Promise((ok,fail)=>{
    reader.onload=()=>ok(reader.result);
    reader.onerror=()=>fail(Error('Could not package an asset.'));
    reader.readAsDataURL(new Blob([data],{type:mime+';charset=utf-8'}));
   }));
  }
  const doc=new DOMParser().parseFromString(await read(entry.href),'text/html');
  if(!doc.getElementById('portable')||!doc.querySelector('script[src^="brush/app.js"]'))
   throw Error('The studio page has changed. Reload it first.');
  doc.documentElement.dataset.portable='true';
  doc.querySelectorAll('script:not([src]), link:not([rel="stylesheet"])').forEach(node=>node.remove());
  for(const link of doc.querySelectorAll('a[href]:not([href^="#"])'))
   link.href=new URL(link.getAttribute('href'),home).href;
  await Promise.all([
   ...Array.from(doc.querySelectorAll('link[rel="stylesheet"]'),el=>embed(el,'href','text/css')),
   ...Array.from(doc.querySelectorAll('script[src]'),el=>embed(el,'src','text/javascript')),
   ...Array.from(doc.querySelectorAll('img[src]'),el=>embed(el,'src','image/svg+xml'))
  ]);
  return new Blob(['<!doctype html>\n',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'});
 }
 function init(download){
  const button=document.getElementById('portable');
  const note=document.createElement('p');
  note.className='help';
  note.setAttribute('role','status');
  button.parentElement.after(note);
  if(document.documentElement.hasAttribute('data-portable')||location.protocol==='file:'){
   button.disabled=true;
   button.textContent='Offline app';
   note.textContent='Import audio or record if your browser allows it. Dictation may need a connection. The sheet and classic composer open online.';
   return;
  }
  let file;
  button.onclick=async()=>{
   button.disabled=true;
   note.textContent='Packing the studio and lettering styles…';
   try{
    // Allow a synchronous retry on devices that block downloads after async work.
    if(!file)file=await bundle();
    download(file,'Juice-Brush-offline.html');
    note.textContent='Open the HTML file in a browser. If the download was blocked, tap Save offline app again.';
   }catch(error){
    note.textContent='Could not save the app. '+error.message+' Check your connection and try again.';
   }finally{
    button.disabled=false;
   }
  };
 }
 return {init};
})();
