import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../docs/apps/' + path, import.meta.url), 'utf8');
const site = 'https://soundcloud.com/act/';
const yt = 'https://www.youtube.com/watch?v=12345678901';
const pair = {artist:'Act', title:'A Song'};
const song = {strArtist:pair.artist, strTrack:pair.title, strMusicVid:yt};
const host = 'www.theaudiodb.com';
function load(catalogue = [], fetch, timer = setTimeout) {
  const context = vm.createContext({
    URL, URLSearchParams, DOMException, setTimeout:timer, clearTimeout, AbortController, fetch, TrackPublic:catalogue
  });
  for (const file of ['cans/command-builder.js','scan/recordings.js','cans/lookup.js'])
    vm.runInContext(read(file), context);
  return context.CansLookup;
}

test('local matching requires full credits, preserves versions and refuses competing catalogue URLs', () => {
  const m = load([
    {artist:'Áct', title:'Act – A Song (feat. Duo & Trio)', soundcloud:site+'song'},
    {artist:'Solo, Collaborator', title:'Solo - Short (Original Mix)', soundcloud:site+'short'},
    {artist:'Solo', title:'Short (DJ Remix)', soundcloud:site+'mix'},
    {...pair, title:'Web', youtube:yt, soundcloud:site+'web'},
    {...pair, title:'Two', soundcloud:site+'a'},
    {...pair, title:'Two', soundcloud:site+'b'},
    {...pair, title:'Private', soundcloud:site+'p/s-example'},
    {...pair, title:'Search', soundcloud:'https://soundcloud.com/search/test'}
  ]);
  const rows = [
    {...pair, artist:'Trio, Act, Duo'}, {...pair, title:'A Song ft. Duo & Trio'},
    {artist:'Solo',title:'Short'}, {artist:'Solo, DJ',title:'Short - DJ Remix'}, {...pair,title:'Web'},
    {...pair,url:'https://example.org/saved'}, {...pair}, {...pair,title:'Two'},
    {...pair,title:'Private'}, {...pair,title:'Search'}, {artist:'Solo',title:'Short (Live)'},
    {artist:'Solo, DJ',title:'Short - DJ Remux'}
  ];
  assert.equal(m.local(rows), rows);
  assert.deepEqual(rows.map(r=>r.url), [site+'song',site+'song',site+'short',site+'mix',yt,
    'https://example.org/saved',undefined,undefined,undefined,undefined,undefined,undefined]);
  assert.equal(rows[0].via,'CRATE MAP');
  assert.equal(m.local([{artist:'Solo',title:'Short'}],{youtubeOnly:true})[0].url, undefined);
});

test('only artist/title are sent. Duplicates, resolved rows and private text need no request', async () => {
  const calls = [], progress = [];
  const m = load([], async (url, options) => {
    calls.push([url,options]);
    return Response.json({track:[song]});
  });
  const invalid = ['https://example.org/a', 'secret_token=s-secret', 'On My iPad/folder',
    'clip.m4a', 'someone@example.org', 'private.jpg', 'www.example.org', 's-abcdefghi', ''];
  const rows = [{...pair, raw:'private text', source:'private.jpg'}, {...pair}, {...pair,url:site+'saved'},
    ...invalid.map(title=>({...pair,title})), {...pair,private:true}];
  const result = await m.search(rows, {onProgress:state => progress.push({...state})});
  assert.deepEqual({...result},{done:2,total:2,errors:0});
  assert.deepEqual(progress.map(p=>p.done),[0,1,2]);
  assert.deepEqual(rows.slice(0,3).map(r=>r.url),[yt,yt,site+'saved']);
  assert.equal(rows[0].via,'TheAudioDB');
  await m.search([{...pair}]);
  assert.equal(calls.length,1);
  const [[url,options]] = calls;
  assert.equal(url,'https://www.theaudiodb.com/api/v1/json/123/searchtrack.php?s=Act&t=A+Song');
  assert.equal(options.credentials,'omit');
  assert.equal(options.referrerPolicy,'no-referrer');
  assert.equal(options.redirect,'error');
});

test('competing results never auto-select. SoundCloud fallback requires a verified matching widget',async () => {
  const calls = [];
  const m = load([], async url => {
    calls.push(url);
    if (new URL(url).hostname===host) return Response.json({track:[song,{...song,strMusicVid:'https://www.youtube.com/watch?v=abcdefghijk'}]});
    return Response.json({provider_name:'SoundCloud',type:'rich',title:'A Song by Act',author_name:'Act',
      html:'<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123&foo"></iframe>'});
  });
  const row = {...pair};
  await m.search([row]);
  assert.equal(row.url,site+'a-song');
  assert.equal(row.via,'SoundCloud');
  assert.equal(new URL(calls[1]).searchParams.get('url'),row.url);
  const video = {...pair};
  await m.search([video],{youtubeOnly:true});
  assert.equal(video.url,undefined);
  assert.equal(calls.length,3);
});

test('cancel stops the current request, including any fallback. Service outages stop repeated requests',async () => {
  const control = new AbortController();
  let calls = 0;
  const m = load([], async (url,options) => {
    calls++;
    control.abort();
    assert.ok(options.signal.aborted);
    return Response.json({track:[song]});
  });
  const row = {...pair};
  await assert.rejects(m.search([row],{signal:control.signal}), {name:'AbortError'});
  assert.equal(row.url,undefined);
  assert.equal(calls,1);
  const down = load([],async () => {calls++; return new Response(null,{status:429})});
  const result = await down.search(Array.from({length:100},(_,n)=>({...pair,title:'Track '+n})));
  assert.deepEqual({...result},{total:100,done:100,errors:2});
  assert.equal(calls,3);
});

test('TheAudioDB 500 switches the remaining audio rows to SoundCloud without retrying the failing host',async()=>{
  const hosts=[];
  const m=load([],async url=>{
    hosts.push(new URL(url).hostname);
    return new Response(null,{status:new URL(url).hostname===host?500:404});
  });
  const rows=[pair,{...pair,title:'Second'}].map(r=>({...r}));
  const state=await m.search(rows);
  assert.deepEqual(hosts,[host,'soundcloud.com','soundcloud.com']);
  assert.equal(state.done,2);
  assert.equal(state.errors,1);
  assert.ok(rows.every(r=>!r.url));
});

test('video mode accepts exact YouTube links and never substitutes audio on a miss or outage',async()=>{
  for (const [response, expected, errors] of [
    [Response.json({track:[song]}),yt,0],
    [Response.json({track:null}),undefined,0],
    [Response.json({track:[{...song,strTrack:'A Song (Live)'}]}),undefined,0],
    [new Response(null,{status:500}),undefined,1]
  ]) {
    const hosts=[];
    const m=load([],async url=>{hosts.push(new URL(url).hostname);return response});
    const row={...pair};
    const state=await m.search([row],{youtubeOnly:true});
    assert.equal(row.url,expected);
    assert.equal(state.errors,errors);
    assert.deepEqual(hosts,[host]);
  }
});

test('a network failure or stalled video lookup falls back once per credit without hanging', {timeout:1500},async()=>{
  for(const fail of [()=>{throw TypeError('No network')},()=>new Promise(()=>{}),
    ()=>({ok:true,json:()=>new Promise(()=>{})})]){
    const hosts=[];
    const m=load([],async url=>{
      const name=new URL(url).hostname;
      hosts.push(name);
      if(name===host)return fail();
      return new Response(null,{status:404});
    },cb=>setTimeout(cb,5));
    const state=await m.search([{...pair},{...pair,title:'Second'}]);
    assert.deepEqual(hosts,[host,'soundcloud.com','soundcloud.com']);
    assert.deepEqual({...state},{done:2,total:2,errors:1});
  }
});

test('a late response cannot replace edits or send a new private row',async()=>{
  const first={...pair},second={...pair,title:'Second'};
  let count=0;
  const m=load([],async()=>{
    count++;
    first.title='Revised';
    second.private=true;
    return Response.json({track:[song]});
  });
  const state=await m.search([first,second]);
  assert.equal(count,1);
  assert.equal(first.url,undefined);
  assert.equal(second.url,undefined);
  assert.equal(state.done,2);
});
