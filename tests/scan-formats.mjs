import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Feed the same strings to the live paste preview and OCR controller, without a network.
const read=file=>readFileSync(new URL('../docs/apps/scan/'+file,import.meta.url),'utf8');
const ctx=vm.createContext({URL});
ctx.window=ctx;
const scripts=Object.fromEntries([...read('index.html').matchAll(/<script data-component="([^"]+)">([\s\S]*?)<\/script>/g)]
  .map(([,name,src])=>[name,src]));
for(const script of ['track-core.js','starter.js','recall.js'])vm.runInContext(scripts[script],ctx);
for(const path of ['pairing.js','recordings.js'])vm.runInContext(read(path),ctx);
vm.runInContext(scripts['app.js'].replace('  setup();','  window.ui={readSourceText,needsOrderCheck};'),ctx);
const parse=(text,kind,layout='auto')=>ctx.ui.readSourceText(text,layout,kind && {kind,name:'List',rows:[],layout});
const pairs=rows=>Array.from(rows,r=>[r.artist,r.title]);

for(const kind of ['text','image']) {
  test(kind+' accepts inline credits, punctuation, version names and both label orders',()=>{
    const input='Artist: Cloud – Title: Morning (Studio Edit)\nWind • Rain\nTitle: Moon | Artist: Night\nShores\tTides - Blue Mix';
    const rows=parse(input,kind);
    assert.deepEqual(pairs(rows),[['Cloud','Morning (Studio Edit)'],['Wind','Rain'],['Night','Moon'],['Shores','Tides - Blue Mix']]);
    assert.equal(rows.map(r=>r.raw).join('\n'),input);
  });
  test(kind+' accepts two-line artist first or title first, even with unfamiliar titles',()=>{
    for(const entry of ['Artist: North\nTrack: Night - Basin Remix','Title: Night - Basin Remix\nArtist: North']){
      const rows=parse(entry,kind);
      assert.deepEqual(pairs(rows),[['North','Night - Basin Remix']]);
      assert.equal(rows[0].raw,entry);
    }
    for(const entry of ['Bill Withers\nNew Moon','New Moon\nBill Withers']){
      const rows=parse(entry,kind);
      assert.deepEqual(pairs(rows),[['Bill Withers','New Moon']]);
      assert.equal(rows[0]._pairUncertain,true);
    }
  });
  test(kind+' handles changing layouts inside a list and preserves repeats',()=>{
    const input='Cloud — Morning\nArtist: North\nTrack: Dawn - Club Mix\nCloud — Morning\nDusk\nArtist: South';
    const rows=parse(input,kind);
    assert.deepEqual(pairs(rows),[['Cloud','Morning'],['North','Dawn - Club Mix'],['Cloud','Morning'],['South','Dusk']]);
    assert.equal(rows.map(r=>r.raw).join('\n'),input);
  });
  test(kind+' leaves ambiguous pairs reviewable with explicit 1-line, 2-line and title-only choices',()=>{
    const text='Blue\nGold';
    const rows=parse(text,kind);
    assert.deepEqual(pairs(rows),[['','Blue'],['','Gold']]);
    assert.ok(ctx.ui.needsOrderCheck({kind,rows,layout:'auto',phase:'ready'}));
    assert.deepEqual(pairs(parse(text,kind,'stacked-artist-title')),[['Blue','Gold']]);
    assert.deepEqual(pairs(parse(text,kind,'stacked-title-artist')),[['Gold','Blue']]);
    assert.deepEqual(pairs(parse(text,kind,'one-title')),pairs(rows));
    assert.deepEqual(pairs(parse('Gold – Club Mix – Blue',kind,'title-artist')),[['Blue','Gold – Club Mix']]);
    assert.deepEqual(pairs(parse('Blue – Gold – Club Mix',kind,'artist-title')),[['Blue','Gold – Club Mix']]);
  });
}
test('a new paste previews the same pairs as a saved source, and explicit column order wins',()=>{
  const input='Artist: Frost\nSong: Cold';
  assert.deepEqual(pairs(parse(input)),pairs(parse(input,'text')));
  assert.deepEqual(pairs(parse('Lovely Day – Bill Withers','text')),[['Bill Withers','Lovely Day']]);
  assert.deepEqual(pairs(parse('Artist\tTitle\nLovely Day\tBill Withers','image')),[['Lovely Day','Bill Withers']]);
  assert.deepEqual(pairs(parse('Artist\tTitle\nLovely Day\tBill Withers','text')),[['Lovely Day','Bill Withers']]);
});
test('direct recording links cannot become a partner line',()=>{
  const link='https://www.youtube.com/watch?v=abcdefghijk';
  const rows=parse('North – Rain '+link+'\nArtist: East\nSong: Glow','text');
  assert.deepEqual(pairs(rows),[['North','Rain'],['East','Glow']]);
  assert.equal(rows[0].youtube,link);
  assert.equal(rows[1].youtube,'');
});
test('reopening a corrected two-line credit retains its title, URL and reading order',()=>{
  const input='Artist: North\nSong: Rain';
  const rows=parse(input,'text');
  Object.assign(rows[0],{_edited:true,title:'Rain (Live)',youtube:'https://www.youtube.com/watch?v=abcdefghijk'});
  const preview=ctx.ui.readSourceText(input,'auto',{kind:'text',name:'List',layout:'auto',rows});
  assert.deepEqual(pairs(preview),[['North','Rain (Live)']]);
  assert.equal(preview[0].youtube,rows[0].youtube);
});
