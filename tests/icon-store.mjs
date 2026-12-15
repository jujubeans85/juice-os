import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {crc32,deflateSync} from 'node:zlib';

const source=readFileSync(new URL('../docs/icon-store.js',import.meta.url),'utf8');
function load(Image){
 const window={};
 runInNewContext(source,{window,atob,btoa,Image});
 return window.JuiceIconStore;
}

function chunk(type,data=Buffer.alloc(0)){
 const bytes=Buffer.alloc(12+data.length);
 bytes.writeUInt32BE(data.length);
 bytes.write(type,4);
 data.copy(bytes,8);
 bytes.writeUInt32BE(crc32(bytes.subarray(4,-4)),bytes.length-4);
 return bytes;
}
const url=bytes=>'data:image/png;base64,'+bytes.toString('base64');
function tile(width=256){
 const header=Buffer.alloc(13);
 header.writeUInt32BE(width);
 header.writeUInt32BE(256,4);
 header.set([8,6],8);
 return Buffer.concat([
  Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
  chunk('IDAT',deflateSync(Buffer.alloc((1+4*width)*256))),chunk('IEND')
 ]);
}
const ids=new Set(['desk','other']),png=url(tile()),row={id:'desk',current:png,previous:null};
const {validate}=load();

test('accept legacy backups, new swaps and resets',async()=>{
 validate(undefined,ids);
 validate([],ids);
 validate([row,{id:'other',current:null,previous:png}],ids);
 validate([{...row,previous:png}],ids);
 await load().verify();
});

test('reject unknown, duplicate or incomplete overrides',()=>{
 for(const rows of [null,{},[row,row],[null],[{...row,id:'missing'}],[{...row,src:png}],
     [{...row,current:null}],[{id:'desk',current:png}],[{...row,previous:false}]]){
  assert.throws(()=>validate(rows,ids),/Invalid icon/);
 }
});

test('reject invalid data in either slot before image loading',()=>{
 const corrupt=tile();
 corrupt[48]^=1;
 for(const bad of ['https://example.invalid/icon.png','data:image/svg+xml;base64,AAAA',
     'data:image/png;base64,%%%','data:image/png;base64,'+'A'.repeat(524292),
     url(Buffer.alloc(60)),url(tile(255)),url(tile().subarray(0,-12)),url(corrupt),png+'\n']){
  for(const slot of ['current','previous'])assert.throws(()=>validate([{...row,[slot]:bad}],ids),/Invalid icon/);
 }
});

test('restore checks the previous tile too and fails on a decode error',async()=>{
 let calls=0;
 const {verify}=load(class {
  naturalWidth=256;
  naturalHeight=256;
  async decode(){assert.equal(this.src,png);if(++calls===2)throw Error('Decoder failed')}
 });
 await assert.rejects(verify([{...row,previous:png}]),/Invalid icon/);
 assert.equal(calls,2);
});

test('swap, replace, undo, reset and forget are per app and never edit the underlying catalogue',()=>{
 const {update}=load();
 const app={id:'desk',icon:'star',tint:4,file:'file.sample'};
 const c={custom:[app],hidden:['desk'],order:['other','desk'],photos:[{id:'unrelated'}]};
 const original=structuredClone(c);
 const cropped=tile(),start=cropped.subarray(0,33);
 // A second valid tile with opaque white pixels.
 const second=url(Buffer.concat([start,chunk('IDAT',deflateSync(Buffer.concat(
  Array.from({length:256},()=>Buffer.concat([Buffer.alloc(1),Buffer.alloc(1024,255)]))
 ))),chunk('IEND')]));
 update(c,'desk','swap',png);
 update(c,'other','swap',png);
 update(c,'desk','swap',second);
 assert.equal(c.iconArt.length,2);
 assert.equal(c.iconArt[1].current,second);
 assert.equal(c.iconArt[1].previous,png);
 update(c,'desk','undo');
 assert.equal(c.iconArt[1].current,png);
 assert.equal(c.iconArt[1].previous,second);
 update(c,'desk','default');
 assert.equal(c.iconArt[1].current,null);
 update(c,'desk','undo');
 assert.equal(c.iconArt[1].current,png);
 update(c,'desk','forget');
 assert.equal(c.iconArt.length,1);
 assert.equal(c.iconArt[0].id,'other');
 update(c,'other','forget');
 assert.deepEqual(c,original);
});

test('stale and invalid icon actions cannot destroy existing history',()=>{
 const c={}, {update}=load();
 assert.throws(()=>update(c,'desk','undo'));
 update(c,'desk','swap',png);
 const old=JSON.stringify(c);
 for(const [mode,data] of [['swap',null],['swap',png],['swap','data:image/png;base64,a'],['unrecognised',null]]){
  assert.throws(()=>update(c,'desk',mode,data));
  assert.equal(JSON.stringify(c),old);
 }
});
