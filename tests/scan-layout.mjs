import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Synthetic fields and rasters only. No network, saved scans or personal catalogue.
const read=p=>readFileSync(new URL('../docs/apps/'+p,import.meta.url),'utf8');
const scope=vm.createContext({URL});
scope.window=scope;
const run=src=>vm.runInContext(src,scope);
const html=read('scan/index.html');
run(html.match(/<script data-component="track-core\.js">([\s\S]*?)<\/script>/)[1]);
for (const f of ['scan/pairing.js','scan/recordings.js','cans/command-builder.js','cans/lookup.js']) run(read(f));
const {TrackCore:core,TrackPairs:pair,CansCommands:cans,CansLookup:lookup}=scope;
const img={kind:'image',name:'sheet.png',layout:'auto',rows:[]};
const parse=txt=>pair.parse(txt,img,[],null);
const auto=txt=>parse(txt) || core.parseTracks(txt,{source:img.name});
const frame=({x=19,last=false,uniform=false,drop=false,border=0}={})=>{
  const w=1000+2*border,h=396+2*border,data=new Uint8ClampedArray(4*w*h);
  for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=18;data[i+3]=255}
  function bar(y,height,width,luma){
    for(let j=0;j<height;j++)for(let k=0;k<width;k++){
      const i=((border+y+j)*w+border+x+k)*4;
      data[i]=data[i+1]=data[i+2]=luma;
    }
  }
  for(let n=0;n<4;n++){
    const y=(last?55:18)+n*100;
    bar(y,18,181,244);
    if(n!==3||!drop)bar(y+28,uniform?18:13,120,uniform?244:165);
  }
  return {width:w,height:h,data};
};
const count=opts=>pair.visualRows(frame(opts))?.length??0;
test('stable hierarchy, ordinary left margin',()=>assert.equal(count({}),4));
test('left margin 7 of 1000, identical text bands',()=>{
  assert.equal(count({x:7}),4);assert.equal(count({x:7,border:24}),4);
});
test('bottom credit reaches final scanline',()=>{
  assert.equal(count({last:true}),4);assert.equal(count({last:true,border:24}),4);
});
test('a missing credit or flat typography still cannot support a join',()=>{
  for(const border of [0,24])for(const o of [{uniform:true},{drop:true}])assert.equal(count({...o,border}),0);
});
const labeled=first=>[first,'Artist: North','Low Tide','Artist: East','Tall Oaks','Artist: West'].join('\n');
test('positive control for artist labels with full version suffix',()=>{
  const r=auto(labeled('Blue Maps - Basin Remix'));assert.equal(r.length,3);
  assert.equal(r[0].title,'Blue Maps - Basin Remix');assert.equal(r[0].artist,'North');
});
test('dash before a live qualifier must not split an explicitly labelled page',()=>{
  const t='Blue Maps - Live At Bay Hall',r=auto(labeled(t));
  assert.equal(r.length,3);
  assert.equal(r[0].artist,'North');
  assert.equal(r[0].title,t);
});
test('isolated right-side badge cannot become the title',()=>{
  const r=auto(labeled('Blue Maps                  @'));
  assert.equal(r.length,3);
  assert.equal(r[0].artist,'North');
  assert.equal(r[0].title,'Blue Maps');
  assert.ok(r[0].raw.includes('@'),'keep raw evidence');
});
test('clipped mix must stay with the title and remain incomplete',()=>{
  const t='Blue Maps - Basin Rem...',r=auto(labeled(t));
  assert.equal(r.length,3);
  assert.equal(r[0].artist,'North');
  assert.equal(r[0].title,t);
});
test('an even count alone does not support pairing, edited or linked rows stay protected',()=>{
  assert.equal(parse('Firs\nSails\nSeeds\nRoots\nBirds\nWaves'),null);
  for(const entry of [{_edited:true},{youtube:'https://www.youtube.com/watch?v=abcdefghijk'}])
    assert.equal(pair.parse(labeled('Blue Maps'),{...img,rows:[entry]},[],null),null);
  assert.equal(parse('North - Waves\nEast - Seeds\nWest - Leaves'),null);
});
test('explicit reading order keeps dashes and slash text',()=>{
  const r=core.parseTracks('Blue Maps - Live / Acoustic\nNorth\nTall Oaks - Glass Remix\nEast',{layout:'stacked-title-artist'});
  assert.deepEqual(Array.from(r,x=>[x.artist,x.title]),[['North','Blue Maps - Live / Acoustic'],['East','Tall Oaks - Glass Remix']]);
});
test('Cans can rejoin a badge and a clipped mix when independent credits support the same page',()=>{
  const seed={artist:'North, East',title:'Harbour',source:'one.png'};
  const split=[['Blue Maps','@'],['','North'],['','Low Tide'],['','East'],['Tall Oaks','Basin Rem...'],['','West']]
     .map(([artist,title])=>({artist,title,source:'two.png',raw:title}));
  const csv=core.toCSV([seed,...split]),r=cans.csvRows(csv);
  assert.equal(cans.csvRows(csv,{pair:false}).length,7);
  assert.equal(cans.csvRows(core.toCSV(split)).length,6);
  assert.equal(r.length,4);assert.equal(r[1].title,'Blue Maps');
  assert.equal(r[3].title,'Tall Oaks - Basin Rem...');
  assert.equal(lookup.eligible(r[3]),false,'review clipped titles before search');
});
test('keep slash versions literal on export and retain Cans privacy rules',()=>{
  const row={artist:'North',title:'Blue Maps - Live / Acoustic',url:''};
  assert.equal(lookup.eligible(row),false);
  assert.equal(lookup.eligible({...row,title:'Blue Maps - Live Acoustic'}),true);
  const link='https://www.youtube.com/watch?v=abcdefghijk';
  const [r]=cans.csvRows(core.toCSV([{...row,youtube:link}]));
  assert.equal(r.title,row.title);assert.equal(r.url,link);
});
test('keep paths, private data and unrelated URL columns out of lookup',()=>{
  const r={artist:'North',title:'Clouds'};
  for (const title of ['/home/demo/file','a/b/private/file','demo@example.org','https://example.org','secret_token=abc'])
    assert.equal(lookup.eligible({...r,title}),false);
  assert.equal(lookup.eligible({...r,private:true}),false);
  assert.equal(cans.csvRows('artist,title,spotify_reference\nNorth,Clouds,https://example.org/x')[0].url,'');
});

test('unreadable cells in confirmed image columns cannot cause a shift or a split',()=>{
  const title="Silk - Hill & Grove’s Extended Remix / Edit";
  const text=['Artist\tTitle','\t'+title,'Orchard\t','Elm\t1984','East\tTrack - Dub'].join('\n');
  const rows=core.parseTracks(text,{image:true,source:'proof.png'});
  assert.deepEqual(Array.from(rows,r=>[r.artist,r.title]),[['',title],['Orchard',''],['Elm','1984'],['East','Track - Dub']]);
  assert.equal(core.parseTracks('Artist - Dub')[0].artist,'Artist','ordinary text still parses as entered');
});
test('version terms alone cannot establish a page of stacked credits',()=>{
  assert.equal(parse('Bay - Sunrise Remix\nField\nBlue - Radio Edit\nIsland\nSilver - Extended Mix\nPort'),null);
  assert.equal(parse('Bright\nNorth - Sunrise Remix\nMile\nArtist: West'),null);
  assert.equal(parse('East - First (Night Remix)\nWest - Second (Day Remix)'),null);
});
test('a title in the page fallback stays whole without inventing an artist',()=>{
  const index={parseAuto:(text,source)=>core.parseTracks(text,{source})};
  for(const title of ['Bay - Sunrise Remix','Blue - Live / Acoustic','Silver – Extended Mix','Warm — Night Dub','Tall Oaks - Basin Rem...']){
    const [row]=pair.fallback(title,img,index);
    assert.equal(row.artist,'');assert.equal(row.title,title);assert.equal(row.raw,title);
  }
  for(const line of ['North - White (Radio Mix)','North - Bay - Club Mix','North\tBlue - Mix','North - Live Forever']){
    const [row]=pair.fallback(line,img,index);assert.equal(row.artist,'North',line);
  }
  const [txt]=pair.fallback('North - Live',{...img,kind:'text'},index);
  assert.equal(txt.artist,'North');
});
test('a real @, internal punctuation, quotes and exact remix names survive a Cans CSV round trip',()=>{
  const list=["Light @ Noon - Hill & Grove’s Remix",'One – V.I.P. Dub','Light @ Noon - Hill & Grove’s Remix','Sea, "Ink" - Radio Edit'];
  const rows=parse(list.map(t=>t+'\nArtist: East').join('\n'));
  assert.ok(rows);
  assert.deepEqual(Array.from(cans.csvRows(core.toCSV(rows)),r=>r.title),list);
  assert.equal(parse(labeled('An @'))[0].title,'An @');
});
test('edge warnings gate automatic matching, retain links and allow corrections',()=>{
  const engine=scope.TrackRecordings;
  const row={artist:'East',title:'Dawn - Club Remix',_edge:true};
  assert.equal(engine.valid(row),false);
  assert.equal(engine.valid({...row,_edited:true}),true);
  for(const title of ['Dawn - Club Rem…','Dawn - Club Rem...']){
    const clipped={...row,title,_edited:true};
    assert.equal(engine.valid(clipped),false);assert.equal(lookup.eligible(clipped),false);
    assert.equal(engine.direction(clipped,'East','Dawn'),0);
    const link='https://www.youtube.com/watch?v=abcdefghijk';
    assert.equal(engine.batch([{...clipped,youtube:link}]).rows[0].url,link);
  }
  assert.equal(engine.direction({...row,_edited:true},'East','Dawn'),0);
});

// Run the actual image router with synthetic pixels. The double returns
// fixed transcription strings so this test depends on layout, not a font.
async function route(options,answers) {
  const reads=[],positions=[];
  const screenshot=frame(options);
  class Image {
    naturalWidth=1500;
    naturalHeight=screenshot.height;
    set src(value){this.onload()}
  }
  class Worker {
    postMessage(msg){
      if(msg.init){this.onmessage({data:{ready:true}});return;}
      reads.push(msg.png);
      this.onmessage({data:{text:answers.shift() ?? ''}});
    }
    terminate(){}
  }
  class Canvas {
    getContext(){return this}
    fillRect(){}
    putImageData(){}
    drawImage(_image,...args){if(args.length===8)positions.push(args.slice(4,6))}
    getImageData(){
      const data=new Uint8ClampedArray(this.width*this.height*4).fill(18);
      for(let i=0;i<this.height;i++){
        const stride=screenshot.width*4;
        data.set(screenshot.data.subarray(i*stride,(i+1)*stride),this.width*4*i);
      }
      return {width:this.width,height:this.height,data};
    }
    toBlob(fn){fn({arrayBuffer:()=>[this.width,this.height]})}
  }
  const env=vm.createContext({URL,Image,Worker,Blob,document:{createElement:()=>new Canvas()}});
  env.window=env;
  vm.runInContext(read('scan/pairing.js'),env);
  vm.runInContext(html.match(/<script data-component="track-ocr\.js">([\s\S]*?)<\/script>/)[1],env);
  let details;
  const text=await env.TrackOCR.recognize(new Blob(),()=>{},info=>{details=info});
  env.TrackOCR.dispose();
  return {text,reads,positions,...details};
}

test('a tight valid page gets a real padded crop per field and never a whole-page read',async()=>{
  const answers=['Bay - Body & Soul Remix','Video • East','Cove','Sea','Day','North','Last - Dub',''];
  const first=await route({},answers.slice()), next=await route({x:2,last:true},answers.slice());
  assert.equal(first.mode,'rows');assert.equal(next.mode,'padded');
  assert.equal(first.reads.length,8);assert.equal(next.reads.length,8);
  assert.ok(next.positions.every(([x,y])=>x>8&&y>6));
  assert.equal(first.text,next.text);
  assert.equal(next.edges[0],'Last - Dub');
  const rows=core.parseTracks(next.text,{image:true});
  assert.equal(rows[0].artist,'East');assert.equal(rows[0].title,'Bay - Body & Soul Remix');
  assert.equal(rows.at(-1).title,'Last - Dub');assert.equal(rows.at(-1).artist,'');
});

test('ordinary OCR runs once after rejected geometry or a completely blank row OCR result',async()=>{
  for(const options of [{uniform:true,x:1},{drop:true,x:3},{}]){
    const blank=Object.keys(options).length===0;
    const result=await route(options,[...Array(blank?8:0).fill(''),'unstructured']);
    assert.equal(result.mode,'page');assert.equal(result.text,'unstructured');
    assert.equal(result.reads.length,blank?9:1);
    assert.equal(result.reads.at(-1)[0],1500);
  }
});

test('recognise labelled credits without removing an ordinary E, handle or unlabelled word',()=>{
  for(const credit of ['Video • Cedar','ⓔ Cedar','[E] Cedar','Video +» Cedar','(>) Video · Cedar'])
    assert.equal(pair.cleanCredit(credit),'Cedar');
  for(const name of ['E Rose','@TheClub','Video Games','E','Solo','Live'])assert.equal(pair.cleanCredit(name),name);
});
test('parenthesised mix names alone still cannot establish alternating credit lines',()=>{
  assert.equal(parse('Harbour (Mix)\nLand\nEstuary (Edit)\nSea\nClouds (Dub)\nSky'),null);
});
