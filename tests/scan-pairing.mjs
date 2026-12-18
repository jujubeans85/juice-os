import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../docs/apps/scan/'+file,import.meta.url),'utf8');
const env=vm.createContext({URL});
env.window=env;
const page=read('index.html');
for(const [,name,script] of page.matchAll(/<script data-component="([^"]+)">([\s\S]*?)<\/script>/g)){
  if(['track-core.js','starter.js','recall.js'].includes(name))vm.runInContext(script,env);
}
vm.runInContext(read('pairing.js'),env);
const index=env.TrackRecall.createIndex(env.TrackStarter), pairs=env.TrackPairs;
function image(text,name='image.jpg'){
  return {kind:'image',layout:'auto',phase:'ready',text,name,rows:index.parseAuto(text,name)};
}
const parse=(source,sources=[])=>pairs.parse(source.text,source,sources,index);
const fixtures=()=>Array.from({length:4},(_,i)=>image(Array.from({length:16},(_,j)=>{
  const n=16*i+j+1;
  return i%2?'Cut '+n+'\nTest Act '+n:'Test Act '+n+'\tCut '+n;
}).join('\n'),i+'.jpeg'));

test('adjacent complete screenshots repair an untouched 16 / 32 / 16 / 32 batch in play order',()=>{
  const batch=fixtures();
  assert.deepEqual(batch.map(s=>s.rows.length),[16,32,16,32]);
  assert.equal(parse(batch[1]),null);
  for(const source of batch){
    if(pairs.upgrade(source,batch,index))source.rows=parse(source,batch);
  }
  assert.deepEqual(batch.map(s=>s.rows.length),[16,16,16,16]);
  batch.flatMap(s=>s.rows).forEach((r,i)=>{
    assert.equal(r.artist,'Test Act '+(i+1));assert.equal(r.title,'Cut '+(i+1));
    assert.equal(r.source,Math.floor(i/16)+'.jpeg');
  });
  assert.equal(batch[1].rows[0].raw,'Cut 17\nTest Act 17');
  assert.equal(batch[1].rows[0]._pairUncertain,true);
  assert.ok(batch.every(s=>!pairs.upgrade(s,batch,index)));
});

test('explicit credits, badges, and versions preserve original composite text',()=>{
  const s=image('Night (Sunrise Remix)\nⓔ Lookout\nOutside - Club Mix\nVideo • Headland\nLast title');
  const rows=parse(s);
  assert.equal(rows.length,3);
  assert.equal(rows[0].artist,'Lookout');
  assert.equal(rows[0].title,'Night (Sunrise Remix)');
  assert.equal(rows[1].artist,'Headland');assert.equal(rows[1].title,'Outside - Club Mix');
  assert.equal(rows[1]._pairUncertain,false);assert.equal(rows[2].artist,'');
  assert.equal(rows.map(r=>r.raw).join('\n'),s.text);
  const forward=parse(image('Artist: Headland\nTitle: Wind\nArtist: Rumba\nTitle: Rain'));
  assert.equal(forward[0].artist,'Headland');assert.equal(forward[1].title,'Rain');
});

test('exact catalogue evidence can orient the rest of a stacked image either way',()=>{
  for(const text of ['Bill Withers\nLovely Day\nTest Band\nSong One','Lovely Day\nBill Withers\nSong One\nTest Band']){
    const rows=parse(image(text));
    assert.equal(rows[0].artist,'Bill Withers');assert.equal(rows[0]._pairUncertain,false);
    assert.equal(rows[1].artist,'Test Band');assert.equal(rows[1].title,'Song One');
    assert.equal(rows[1]._pairUncertain,true);
    assert.match(index.matchRows(rows)[0].youtube,/^https:\/\/www\.youtube\.com\/watch\?v=/);
  }
});

test('layout cues, recurring artist and neighboring credits support unknown catalogues',()=>{
  const rows=parse(image('1. Blue\nTest Band\n2. Red\nDifferent Band'));
  assert.equal(rows[0].title,'Blue');assert.equal(rows[1].artist,'Different Band');
  const repeated=parse(image('Test Band\nRed\nTest Band\nGreen\nTest Band\nBlue'));
  assert.equal(repeated[0]._autoPair,'artist-title');assert.equal(repeated[2].title,'Blue');
  const adjacent=image('Test Band\tOutside\nDifferent Band\tInside');
  const follow=parse(image('Test Band\nBlue\nDifferent Band\nRed\nThird Act\nGreen'),[adjacent]);
  assert.equal(follow[2].title,'Green');
});

test('single titles, URL sources, existing pairs, conflicting labels and user text are not regrouped',()=>{
  for(const text of ['Gold\nGreen\nNavy\nWhite','Headland — Test\nHeadland — Reply','Gold\nVideo • Headland\nVideo • Guest\nNavy',
      'Gold\nVideo • Headland\nBlue\nVideo • Guest https://youtu.be/abcdef12345']){
    assert.equal(parse(image(text)),null);
  }
  const batch=fixtures(), s=batch[1];
  assert.equal(parse({...s,kind:'text'},batch),null);
  assert.equal(parse({...s,layout:'one-title'},batch),null);
  assert.equal(parse({...s,layout:'stacked-artist-title'},batch),null);
});

test('newly available evidence must never resurrect removed rows or overwrite edits and links',()=>{
  const batch=fixtures(), s=batch[1];
  assert.ok(pairs.upgrade(s,batch,index));
  for(const patch of [{_edited:true},{_omit_youtube:true},{_omit_soundcloud:true},
    {youtube:'https://www.youtube.com/watch?v=abcdefghijk'},{soundcloud:'https://soundcloud.com/test/song'}]){
    const saved={...s,rows:[{...s.rows[0],...patch},...s.rows.slice(1)]};
    assert.equal(pairs.upgrade(saved,batch,index),false);
    assert.equal(parse(saved,batch),null);
  }
  const deleted={...s,rows:s.rows.slice(2)};
  assert.equal(pairs.upgrade(deleted,batch,index),false);
});

function raster({light=false,cover=false,offset=26,creditHeight=13,contrast=120,missing=false,shift=0}={}){
  const width=600,height=640,data=new Uint8ClampedArray(width*height*4);
  data.fill(light?255:0);
  const rect=(x,y,w,h,value)=>{
    for(let j=y;j<y+h;j++)data.fill(light?255-value:value,(j*width+x)*4,(j*width+x+w)*4);
  };
  for(let i=0;i<8;i++) {
    const y=12+i*80+(i===4?shift:0), x=cover?112:26;
    if(cover)rect(18,y-4,68,64,158);
    for(let j=0;j<12;j++){
      rect(x+j*11,y,7,18,225);
      if(!missing || i!==4)rect(x+j*9,y+offset,5,creditHeight,contrast);
    }
  }
  return {width,height,data};
}

test('visual fallback crops bright and dark themes with and without a cover column',()=>{
  for(const light of [true,false])for(const cover of [true,false]){
    const rows=pairs.visualRows(raster({light,cover}));
    assert.equal(rows.length,8);
    for(const [i,{title,credit}] of rows.entries()){
      assert.ok(title[0]<=(cover?112:26) && title[0]>(cover?86:0));
      assert.equal(title[1],12+80*i);assert.equal(title[2],29+80*i);
      assert.equal(credit[1],38+80*i);assert.equal(credit[2],50+80*i);
    }
  }
});

test('visual fallback rejects ambiguous, incomplete or irregular pages',()=>{
  for(const opts of [{offset:40},{missing:true},{shift:16},{creditHeight:18,contrast:225}]){
    assert.equal(pairs.visualRows(raster(opts)),null);
  }
  const blank=raster();blank.data.fill(255);
  assert.equal(pairs.visualRows(blank),null);
  assert.equal(pairs.visualRows({width:1,height:1,data:[]}),null);
});
