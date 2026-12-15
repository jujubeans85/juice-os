// Seconds are always relative to the uncut playback in this view. A cut in
// the video dialog never rewrites the lyric sheet or its timecodes.
const Captions=(()=>{
 'use strict';
 const MAX=30000, span=32;
 function split(text){
  let lines=[];
  for(const raw of text.replace(/\r\n?/g,'\n').split('\n')){
   let row='';
   for(const word of raw.trim().split(/\s+/u)){
    if(!word)continue;
    if(row&&row.length+1+word.length>span){lines.push(row);row=''}
    if(word.length>span){
     const chars=Array.from(word);
     while(chars.length>span)lines.push(chars.splice(0,span).join(''));
     row=chars.join('');
    }else row+=(row?' ':'')+word;
   }
   if(row)lines.push(row);
  }
  return lines;
 }
 function space(lines,start,end){
  const weights=lines.map(s=>Math.max(4,Array.from(s).length)+3);
  const total=weights.reduce((a,b)=>a+b,0);
  let previous=start,used=0;
  return lines.map((text,i)=>{
   const from=previous;used+=weights[i];
   previous=i===lines.length-1?end:start+(end-start)*used/total;
   return {text,start:from,end:previous};
  });
 }
 function score(text,duration){
  const lines=split(text);
  return space(lines,0,duration||lines.reduce((sum,line)=>sum+Math.max(1.2,line.replace(/ /g,'').length*.155+.25),0));
 }
 function at(rows,t){
  let a=0,b=rows.length;
  while(a<b){const m=(a+b)>>1;if(rows[m].start<=t)a=m+1;else b=m}
  return Math.max(0,a-1);
 }
 function active(row,t,duration){
  return !!row&&t>=row.start&&(t<row.end||t>=duration&&row.end>=duration-.001);
 }
 function stamp(t){
  let value=Math.round(t*1000);
  const part=(units,width=2)=>{const n=Math.floor(value/units);value-=n*units;return String(n).padStart(width,'0')};
  return part(3600000)+':'+part(60000)+':'+part(1000)+','+part(1,3);
 }
 function srt(rows){
  return rows.map(({text,start,end},i)=>[i+1,stamp(start)+' --> '+stamp(end),text,''].join('\r\n')).join('\r\n');
 }
 function parse(raw,duration){
  const text=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
  if(!text)throw Error('This subtitle file is empty.');
  if(!text.includes('-->')){
   if(/^WEBVTT\b/.test(text))throw Error('No subtitle times found.');
   if(text.length>MAX)throw Error('Use a text file of up to 30,000 characters.');
   return {text,rows:null};
  }
  const seconds=value=>{
   const parts=value.replace(',','.').split(':');
   return parts.reduce((a,part)=>a*60+Number(part),0);
  };
  const cue=/^\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)(?:\s+.*)?$/;
  let rows=[];
  for(const block of text.split(/\n[ \t]*\n+/)){
   if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(block))continue;
   const lines=block.split('\n'),k=lines.findIndex(v=>v.includes('-->'));
   if(k<0)continue;
   const match=cue.exec(lines[k]);if(!match)throw Error('Check the subtitle timecode near line '+(rows.length+1)+'.');
   const start=seconds(match[1]),end=seconds(match[2]);
   const words=lines.slice(k+1).join(' ').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();
   if(!Number.isFinite(start)||!Number.isFinite(end)||!words||end<=start||start<(rows.at(-1)?.end??0)-.00001)throw Error('Use increasing subtitle times without overlaps.');
   if(duration&&(start>=duration||end>duration+.1))throw Error('Subtitles run past the audio. Load the full track or shorten the last cue.');
   rows.push(...space(split(words),start,duration?Math.min(duration,end):end));
  }
  const joined=rows.map(r=>r.text).join('\n');
  if(!joined)throw Error('No subtitle lines found.');
  if(joined.length>MAX)throw Error('Use subtitles of up to 30,000 characters.');
  return {text:joined,rows};
 }
 // Group note letters without losing the onsets calculated by Music.
 function notes(text,times,duration){
  if(!Array.isArray(times)||times.length!==text.length||!text.length)return null;
  const out=[];
  for(let i=0;i<text.length;i+=7){
   const start=i===0?0:times[i],end=times[i+7]??duration;
   out.push({text:text.slice(i,i+7),start,end,marks:times.slice(i,i+7).map(t=>t-start)});
  }
  return out;
 }
 return {MAX,split,score,at,active,parse,srt,notes};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Captions;
