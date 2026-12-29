import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Raster-only tests. No captured pixels, catalogue, OCR worker or network.
const scope=vm.createContext({});
vm.runInContext(readFileSync(new URL('../docs/apps/scan/pairing.js',import.meta.url),'utf8'),scope);
const {visualRows,isolateBadges}=scope.TrackPairs;
const green=[29,215,96];
const gray=n=>[n,n,n];

function sheet({light=false,left=20,top=14,cut=0,missing=false,uniform=false}={}){
  const width=640, pitch=94, bottom=top+3*pitch+45;
  const height=bottom+1+cut, data=new Uint8ClampedArray(width*height*4);
  const bg=gray(light?249:17), ink=gray(light?12:241), sub=gray(light?85:166);
  const pixels={width,height,data};
  function pixel(x,y,c){
    if(x<0||x>=width||y<0||y>=height)return;
    data.set(c,(y*width+x)*4);data[(y*width+x)*4+3]=255;
  }
  function box(x,y,w,h,c){
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)pixel(i,j,c);
  }
  function circle(x,y,r,c=green){
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)if(i*i+j*j<=r*r)pixel(x+i,y+j,c);
  }
  function mark(x,y,c){
    // E, useful both as a real initial and as a negative cutout.
    box(x+4,y+3,2,10,c);
    for(const [offset,length] of [[3,8],[7,7],[11,8]])box(x+4,y+offset,length,2,c);
  }
  function tile(x,y){
    box(x,y,16,16,sub);mark(x,y,bg);
  }
  box(0,0,width,height,bg);
  for(let row=0;row<4;row++){
    const y=top+pitch*row;
    for(let i=0;i<16;i++){
      box(left+10*i,y,6,20,ink);
      if(!(missing&&row===3))box(left+10*i,y+30,6,uniform?20:16,uniform?ink:sub);
    }
  }
  return {pixels,box,circle,mark,tile,bg,sub,ink,left,top,pitch,bottom};
}
function inspect(f){
  const before=f.pixels.data.slice();
  const rows=visualRows(f.pixels);
  assert.equal(rows?.length,4);
  const original=structuredClone(rows);
  const cropped=isolateBadges(f.pixels,rows);
  assert.deepEqual(f.pixels.data,before,'input pixels must survive both stages byte for byte');
  return {original,rows:structuredClone(cropped)};
}
for(const light of [false,true]){
  const theme=light?'light':'dark';
  test(theme+' background: isolate a saved circle and a credit tile only on their row',()=>{
    const f=sheet({light,cut:16});
    const {left,top,pitch,bg,box,tile,circle}=f;
    const y=top+pitch;
    box(left,y+30,30,16,bg);
    tile(left,y+30);
    circle(605,y+23,12);
    box(601,y+22,8,3,bg); // opening in the green saved control
    const {original,rows}=inspect(f);
    const r=rows[1];
    assert.ok(r.right>left+160 && r.right<605-12,'crop in the blank gap before the circle');
    assert.ok(r.credit[0]>=left+16 && r.credit[0]<left+30,'crop between the tile and the first letter');
    assert.deepEqual(r.credit.slice(1),original[1].credit.slice(1));
    assert.deepEqual(r.title,original[1].title);
    for(const i of [0,2,3])assert.deepEqual(rows[i],original[i]);
  });
  test(theme+' background: retain initials, an apostrophe and a solid square',()=>{
    const f=sheet({light,cut:16});
    const {left,top,pitch,bg,sub,box,mark}=f;
    for(let i=0;i<4;i++){
      const y=top+pitch*i+30;
      box(left,y,30,16,bg);
      if(i===0)mark(left,y,sub);
      if(i===1){box(left,y,16,16,sub);box(left+2,y+2,12,12,bg)} // O
      if(i===2)box(left,y,3,6,sub);
      if(i===3)box(left,y,16,16,sub);
    }
    const {rows,original}=inspect(f);
    assert.deepEqual(rows,original);
  });
  test(theme+' background: a tile-like first glyph with no gap belongs to the word',()=>{
    const f=sheet({light,cut:16});
    f.tile(f.left,f.top+30);
    f.box(f.left+16,f.top+30,6,16,f.sub);
    const {rows,original}=inspect(f);
    assert.deepEqual(rows,original);
  });
}

test('green text, inline coloured glyphs and terminal punctuation stay in the crop',()=>{
  const f=sheet({cut:16});
  const {top,pitch,box,circle,ink}=f;
  // A word with green letters, a round symbol in the text, a round glyph
  // followed by punctuation and an ellipsis in green at the end of a title.
  for(let i=0;i<4;i++)box(587+10*i,top,5,20,green);
  circle(591,top+pitch+23,12);
  box(570,top+pitch,9,20,ink);
  box(605,top+pitch,8,20,ink);
  circle(605,top+pitch*2+23,12);
  box(625,top+pitch*2+14,4,6,ink);
  for(let i=0;i<3;i++)box(596+8*i,top+pitch*3+17,3,3,green);
  const {rows,original}=inspect(f);
  assert.deepEqual(rows,original);
});

test('edge padding is virtual and all boxes stay inside the original sheet',()=>{
  for(const light of [false,true]){
    const f=sheet({light,left:0,top:0});
    const {rows}=inspect(f);
    assert.equal(rows[0].title[1],0);
    assert.equal(rows.at(-1).credit[2],f.pixels.height-1);
    assert.equal(rows[0].edge,true);
    assert.equal(rows.at(-1).edge,true);
    for(const r of rows){
      assert.ok(r.pad>0);
      for(const [x,y,z] of [r.title,r.credit]){
        assert.equal(x,0);
        assert.ok(y>=0 && z>=y && z<f.pixels.height);
      }
    }
  }
});
test('a narrow margin alone needs no clipping warning',()=>{
  const f=sheet({left:3,cut:16});
  const {rows}=inspect(f);
  assert.ok(rows.every(r=>r.pad>0 && !r.edge && r.title[0]<=3 && r.credit[0]<=3));
});
test('virtual padding cannot rescue a fragment, missing credit or uniform hierarchy',()=>{
  for(const opts of [{cut:-9},{top:-10,cut:16},{missing:true},{uniform:true,cut:16}]){
    const {pixels}=sheet({left:2,...opts});
    const before=pixels.data.slice();
    assert.equal(visualRows(pixels),null,JSON.stringify(opts));
    assert.deepEqual(pixels.data,before);
  }
});
test('a partial row without a credit stays available for review',()=>{
  const f=sheet({cut:16});
  f.circle(605,f.top+23,12);
  const rows=[{title:[20,14,33],credit:null}];
  const copy=structuredClone(rows);
  assert.deepEqual(isolateBadges(f.pixels,rows),copy);
});

test('thin punctuation one or two pixels from either side of a green glyph vetoes the crop',()=>{
  for(const light of [false,true]){
    const f=sheet({light,cut:16});
    const strokes=[591,592,618,619]; // The circle spans x=593…617 inclusive.
    for(const [i,x] of strokes.entries()){
      const y=f.top+i*f.pitch;
      f.circle(605,y+23,12);
      f.box(x,y+14,1,6,f.ink);
    }
    const {rows,original}=inspect(f);
    assert.deepEqual(rows,original,'the OCR window must still contain every stroke');
  }
});

test('a credit tile touching column zero still leaves the adjacent name intact',()=>{
  for(const light of [false,true]){
    const f=sheet({light,left:0,cut:16});
    const y=f.top+30;
    f.box(0,y,30,16,f.bg);
    f.tile(0,y); // Tile occupies x=0…15, first real glyph starts at x=30.
    const {rows,original}=inspect(f);
    assert.equal(original[0].credit[0],0);
    assert.ok(rows[0].credit[0]>=16 && rows[0].credit[0]<30,'start strictly before the name, after the tile');
    assert.deepEqual(rows[0].credit.slice(1),original[0].credit.slice(1));
    assert.deepEqual(rows[0].title,original[0].title);
    assert.deepEqual(rows.slice(1),original.slice(1));
  }
});
