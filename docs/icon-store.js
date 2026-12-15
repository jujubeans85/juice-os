(() => {
 'use strict';
 const prefix='data:image/png;base64,';
 const invalid=()=>{throw Error('Invalid icon artwork. Current data kept.')};
 const crcTable=Uint32Array.from({length:256},(_,x)=>{
  for(let bit=0;bit<8;bit++)x=(x>>>1)^((x&1)?0xedb88320:0);
  return x;
 });

 // Generated tiles only. Check the envelope and chunk checksums before invoking
 // a decoder. Some decoders display partial images despite a bad PNG checksum.
 function checkPNG(data){
  if(typeof data!=='string'||!data.startsWith(prefix)||data.length>prefix.length+512*1024)invalid();
  const encoded=data.slice(prefix.length);
  let raw;
  try{raw=atob(encoded)}catch{invalid()}
  if(raw.length<57||!raw.startsWith('\x89PNG\r\n\x1a\n')||btoa(raw)!==encoded)invalid();
  const bytes=new Uint8Array(raw.length),view=new DataView(bytes.buffer);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  let pixels=0;
  for(let pos=8;pos+12<=raw.length;){
   const length=view.getUint32(pos),type=raw.slice(pos+4,pos+8),end=pos+8+length;
   if(end+4>raw.length||!/^[A-Za-z]{4}$/.test(type)||['acTL','fcTL','fdAT'].includes(type))invalid();
   if(pos===8){
    if(type!=='IHDR'||length!==13||view.getUint32(16)!==256||view.getUint32(20)!==256)invalid();
   }else if(type==='IHDR')invalid();
   let crc=0xffffffff;
   for(let i=pos+4;i<end;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
   if((~crc>>>0)!==view.getUint32(end))invalid();
   if(type==='IDAT')pixels+=length;
   pos=end+4;
   if(type==='IEND'){
    if(length||!pixels||pos!==raw.length)invalid();
    return;
   }
  }
  invalid();
 }

 function validate(rows,ids){
  if(rows===undefined)return; // Backups from JUICE OS 1.1
  if(!Array.isArray(rows)||rows.length>ids.size)invalid();
  const seen=new Set();
  for(const row of rows){
   if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==3||
      !['id','current','previous'].every(key=>Object.hasOwn(row,key))||
      typeof row.id!=='string'||!ids.has(row.id)||seen.has(row.id))invalid();
   seen.add(row.id);
   if(row.current===null&&row.previous===null)invalid();
   for(const data of [row.current,row.previous])if(data!==null)checkPNG(data);
  }
 }

 // Decode one at a time to limit peak memory during a full restore.
 async function verify(rows=[]){
  for(const row of rows)for(const data of [row.current,row.previous]){
   if(data===null)continue;
   checkPNG(data);
   const image=new Image();
   image.src=data;
   try{await image.decode()}catch{invalid()}
   if(image.naturalWidth!==256||image.naturalHeight!==256)invalid();
  }
 }
 // One reversible step per app. Null is the existing registry symbol.
 function update(c,id,mode,image){
  const rows=c.iconArt??[],last=rows.find(row=>row.id===id);
  const current=last?.current??null;
  const remaining=rows.filter(row=>row.id!==id);
  if(mode!=='forget'){
   if(mode==='undo'&&!last)throw Error('No earlier icon.');
   const next=mode==='undo'?last.previous:mode==='default'?null:mode==='swap'?image:undefined;
   if(next===current)throw Error('That icon is already in use.');
   if(mode==='swap'&&typeof next!=='string')invalid();
   const record={id,current:next,previous:current};
   validate([record],new Set([id]));
   remaining.push(record);
  }
  if(remaining.length)c.iconArt=remaining;
  else delete c.iconArt;
 }
 window.JuiceIconStore=Object.freeze({validate,verify,update});
})();
