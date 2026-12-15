// Store one exact target name. Never execute a pasted URL or import a callback.
(() => {
 'use strict';
 const max=256,root='shortcuts://',run=root+'run-shortcut?name=',edit=root+'open-shortcut?name=';
 const bad=()=>{throw Error('Use the exact shortcut name or a plain shortcuts://run-shortcut?name=… link.')};
 function name(value){
  if(typeof value!=='string'||!value||value!==value.trim()||value.length>max||
     /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/u.test(value)||
     /^(?:[a-z][a-z0-9+.-]*:\/\/|javascript:|shortcuts:|data:|file:)/i.test(value))bad();
  try{encodeURIComponent(value)}catch{bad()}
  return value
 }
 function parse(input){
  if(typeof input!=='string')bad();
  const text=input.trim();
  if(!/^shortcuts:/i.test(text))return name(text);
  const match=/^shortcuts:\/\/(?:run|open)-shortcut\?name=([^&#\s]+)$/i.exec(text);
  if(!match)bad();
  let decoded;
  try{decoded=decodeURIComponent(match[1])}catch{bad()}
  return name(decoded)
 }
 const url=(value,editor=false)=>(editor?edit:run)+encodeURIComponent(name(value));
 const key=text=>text.normalize('NFC').toLowerCase();
 function resolve(items,input,makeId,editing){
  const target=parse(input);
  const match=items.find(a=>a.kind==='shortcut'&&a.target===target);
  if(editing){
   if(match&&editing.id!==match.id)throw Error('Already linked to '+match.name+'.');
   return {...editing,target}
  }
  if(match)return match;
  // The label can be shorter than the target and may be changed independently.
  const names=new Set(items.map(a=>key(a.name)));
  const label=tail=>target.slice(0,38-tail.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+tail;
  let title=label(''),i=1;
  while(names.has(key(title)))title=label(' · '+(++i));
  return {id:makeId(),kind:'shortcut',name:title,target,icon:'bolt',tint:3}
 }
 function validate(a,targets){
  if(Object.keys(a).some(k=>!['kind','id','name','icon','tint','target'].includes(k)))bad();
  const target=name(a.target);
  if(targets.has(target))bad();
  targets.add(target)
 }
 function save(c,entry,reveal=true){
  const row=c.custom.find(a=>a.id===entry.id);
  const seen=new Set(c.custom.filter(a=>a.kind==='shortcut'&&a.id!==entry.id).map(a=>a.target));
  validate(entry,seen);
  if(row){
   if(row.kind!=='shortcut')bad();
   row.target=entry.target;
  }else c.custom.push({...entry});
  if(reveal)c.hidden=c.hidden.filter(id=>id!==entry.id)
 }
 async function copy(text,input){
  try{await navigator.clipboard.writeText(text);return true}
  catch{
   if(input){input.hidden=false;input.value=text;input.focus();input.select()}
   return false
  }
 }
 const prompt=`Create a shortcut called JUICE Pin. Get My Shortcuts from All Shortcuts. Choose one from List. Get Name of the chosen item and URL Encode that name. Choose from Menu with four options.
New shortcut — Copy this sentence to the local clipboard, replacing [Name] with the original Name variable: “Make a new shortcut with just one Run Shortcut action targeting my existing shortcut named [Name]. Use a different name for the new shortcut.” Then open shortcuts://create-shortcut.
Home Screen icon — Open shortcuts://open-shortcut?name= followed immediately by the URL Encoded Text variable.
Copy link — Copy shortcuts://run-shortcut?name= followed immediately by the URL Encoded Text variable to the local clipboard.
No — Stop This Shortcut. Never run the chosen shortcut during setup.`;
 window.JuicePins=Object.freeze({name,parse,url,resolve,save,validate,copy,prompt})
})();
