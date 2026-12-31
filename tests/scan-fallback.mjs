import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const read=file=>readFileSync(new URL('../docs/apps/scan/'+file,import.meta.url),'utf8');
const scripts=Object.fromEntries([...read('index.html').matchAll(/<script data-component="([^"]+)">([\s\S]*?)<\/script>/g)]
  .map(([,name,src])=>[name,src]));
const demo={artist:'Silts',title:'Moon'};
const widget=title=>Response.json({provider_name:'SoundCloud',type:'rich',title:title+' by Silts',author_name:'Silts',
  html:'<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123&foo"></iframe>'});
const video='https://www.youtube.com/watch?v=abcdefghijk';
const primary='www.theaudiodb.com',sc='soundcloud.com';
function scanner(fetch,tracks=[demo],filter='all') {
  const result=[],elements=new Map(),urls=[];
  const getElementById=id=>{
    if(!elements.has(id))elements.set(id,{open:false,value:id==='row-filter'?filter:''});
    return elements.get(id);
  };
  const ctx=vm.createContext({URL,URLSearchParams,Response,DOMException,AbortController,setTimeout,clearTimeout,
    document:{getElementById},parent:{postMessage:packet=>result.push(packet)},navigator:{onLine:true},
    localStorage:{setItem(){}},location:{origin:'https://example.invalid'},
    fetch:(url,options)=>{urls.push(new URL(url).hostname);return fetch(new URL(url),options);}});
  ctx.window=ctx;
  for(const file of ['track-core.js','portable-lookup.js','command-builder.js'])vm.runInContext(scripts[file],ctx);
  vm.runInContext(read('recordings.js'),ctx);
  // Use the production scheduler's lookup, packet and handoff paths, replacing only painting.
  vm.runInContext(scripts['app.js'].replace('  setup();',`
    renderTracks=renderExport=()=>{};
    window.scan={state,armTransfer,resolveMissing,deliver,uncheckedRows,
      stop(){state.lookupPaused=true;batch.control.abort();}};
  `),ctx);
  const rows=tracks.map((r,i)=>({...r,_id:String(i)}));
  ctx.scan.state.sources=[{phase:'ready',layout:'auto',kind:'text',rows}];
  ctx.scan.armTransfer();
  return {...ctx.scan,rows,result,urls,status:()=>getElementById('resolve-status').textContent};
}
const failure=status=>new Response(null,{status});
function secondary(url,backup=false){
  if(url.hostname==='musicbrainz.org'){
    const id='aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
    const recording={id,title:'Moon','artist-credit':[{name:'Silts'}]};
    if(!backup)return Response.json({recordings:[]});
    if(url.pathname.endsWith(id))return Response.json({...recording,
      relations:[{'target-type':'url',url:{resource:video},type:'streaming'}]});
    return Response.json({recordings:[recording]});
  }
  if(url.hostname==='www.wikidata.org')return Response.json({query:{search:[]}});
  throw Error('Unexpected metadata service');
}
test('a 500 opens one circuit per batch, then SoundCloud matches each track once, in order',async()=>{
  const scan=scanner(url=>url.hostname===primary?failure(500):
    widget(url.searchParams.get('url').endsWith('/moon')?'Moon':'Sky'),[demo,{...demo,title:'Sky'},demo]);
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls,[primary,sc,sc]);
  assert.equal(scan.result.length,1,scan.status());
  assert.deepEqual(Array.from(scan.result[0].rows,r=>r.url),['https://soundcloud.com/silts/moon','https://soundcloud.com/silts/sky','https://soundcloud.com/silts/moon']);
  assert.equal(scan.result[0].links.length,2);
  assert.equal(scan.rows[0]._lookup.youtube.checkedAt,0);
  assert.match(scan.status(),/SoundCloud fallback/);
});
for(const backup of [false,true]) test(backup?'a confirmed alternate YouTube ID rescues a SoundCloud miss':'a completed SoundCloud miss is an honest gap after a failed primary',async()=>{
  const scan=scanner(url=>url.hostname===primary?failure(500):url.hostname===sc?failure(404):secondary(url,backup));
  await scan.resolveMissing(true);
  assert.equal(scan.result.length,1,scan.status());
  assert.deepEqual(scan.urls.slice(0,2),[primary,sc]);
  assert.equal(scan.urls.filter(h=>h===primary).length,1);
  assert.equal(scan.result[0].rows[0].url,backup?video:'');
  assert.equal(scan.rows[0]._lookup.youtube.deferred,true);
  assert.ok(scan.rows[0]._lookup.soundcloud.checkedAt);
  if(!backup){
    scan.rows[0].title='Moon (Dub)';
    assert.equal(scan.uncheckedRows(scan.rows),true);
  }
});
test('a primary rate limit does not delay a different provider or accept the wrong version',async()=>{
  const scan=scanner(url=>url.hostname===primary?new Response(null,{status:429,headers:{'retry-after':'300'}}):
    url.hostname===sc?widget('Moon (Live)'):secondary(url));
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls.slice(0,2),[primary,sc]);
  assert.equal(scan.result.length,1,scan.status());
  assert.equal(scan.result[0].links.length,0);
});
test('an outage on both services holds the scan for retry',async()=>{
  const scan=scanner(()=>failure(503));
  await scan.resolveMissing(true);
  scan.deliver(true);
  assert.deepEqual(scan.urls.slice(0,2),[primary,sc]);
  assert.equal(scan.result.length,0);
  assert.equal(scan.uncheckedRows(scan.rows),true);
});
test('stopping in the fallback prevents any handoff, including a stale click',async()=>{
  let began;
  const pending=new Promise(resolve=>{began=resolve});
  const scan=scanner(url=>{if(url.hostname===primary)return failure(500);began();return new Promise(()=>{});});
  const run=scan.resolveMissing(true);
  await pending;
  scan.deliver(true);scan.stop();await run;scan.deliver(true);
  assert.deepEqual(scan.urls,[primary,sc]);
  assert.equal(scan.result.length,0);
});
test('a healthy primary recovers on the next batch, and a specific YouTube request stays on YouTube',async()=>{
  const scan=scanner(url=>url.hostname===primary?Response.json({track:[{strArtist:'Silts',strTrack:'Moon',strMusicVid:video}]}):failure(503));
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls,[primary]);
  assert.equal(scan.result[0].rows[0].url,video);
  const only=scanner(url=>url.hostname===primary?failure(500):secondary(url),[demo],'youtube');
  await only.resolveMissing(false);
  assert.ok(!only.urls.includes(sc));assert.equal(only.result.length,0);
});

test('both apps and the release stop calling the old music search proxy',()=>{
  for(const file of ['recordings.js','index.html','../cans/lookup.js','../cans/index.html']){
    assert.doesNotMatch(read(file),/ytm\.vrma\.dev/);
  }
});
test('a saved failed scan gets a new attempt while a manual link survives',async()=>{
  const prior={engine:3,key:JSON.stringify(['Silts','Moon']),attempts:2,attemptedAt:Date.now(),checkedAt:0};
  const manual='https://www.youtube.com/watch?v=12345678901';
  const scan=scanner(()=>Response.json({track:[{strArtist:'Silts',strTrack:'Moon',strMusicVid:video}]}),
    [{...demo,_lookup:{youtube:prior,soundcloud:prior}},
      {...demo,youtube:manual,youtube_origin:'manual',_edited:true}]);
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls,[primary]);
  assert.equal(scan.result.length,1,scan.status());
  assert.deepEqual(Array.from(scan.result[0].rows,r=>r.url),[video,manual]);
  assert.equal(scan.rows[0]._lookup.youtube.engine,4);
});
test('a clean primary miss tries SoundCloud immediately without repeating the video catalogue',async()=>{
  const scan=scanner(url=>url.hostname===primary?Response.json({track:null}):widget('Moon'));
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls,[primary,sc]);
  assert.ok(scan.rows[0]._lookup.youtube.checkedAt);
  assert.equal(scan.result[0].rows[0].url,'https://soundcloud.com/silts/moon');
});
test('a stalled auxiliary cannot erase another catalogue’s confirmed YouTube result',async()=>{
  const scan=scanner(url=>url.hostname===primary?failure(500):url.hostname===sc?failure(404):
    url.hostname==='www.wikidata.org'?new Promise(()=>{}):secondary(url,true));
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls.slice(0,2),[primary,sc]);
  assert.equal(scan.urls.filter(h=>h===primary).length,1);
  assert.equal(scan.result.length,1,scan.status());
  assert.equal(scan.result[0].rows[0].url,video);
});
test('a hanging primary falls back once and cannot deliver a late answer',async()=>{
  let finish;
  const scan=scanner(url=>url.hostname===primary?new Promise(resolve=>{finish=resolve}):widget('Moon'));
  await scan.resolveMissing(true);
  assert.deepEqual(scan.urls,[primary,sc]);
  finish(Response.json({track:[{strArtist:'Silts',strTrack:'Moon',strMusicVid:video}]}));
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(scan.result.length,1,scan.status());
  assert.equal(scan.result[0].rows[0].url,'https://soundcloud.com/silts/moon');
  assert.ok(!scan.rows[0].youtube);
});
test('a primary miss and unmatched widget still check independent YouTube credits',async()=>{
  const scan=scanner(url=>url.hostname===primary?Response.json({track:null}):
    url.hostname===sc?failure(404):secondary(url,true));
  await scan.resolveMissing(true);
  assert.equal(scan.urls.filter(h=>h===primary).length,1);
  assert.ok(scan.rows[0]._lookup.youtube.checkedAt);
  assert.equal(scan.result.length,1,scan.status());
  assert.equal(scan.result[0].rows[0].url,video);
});

// Metadata only. Exercise the complete route on the same two public probes
// as scan-recordings, including the browser's cross-origin read constraints.
if(process.env.GITHUB_ACTIONS==='true' || process.env.SCANNER_LIVE==='1'){
  for(const row of [{artist:'Forss',title:'Flickermood'},{artist:'Sabrina Carpenter',title:'Espresso'}]){
    test('Live Scanner handoff · '+row.artist,async t=>{
      const origin='https://jujubeans85.github.io', routes=[];
      const scan=scanner(async(url,options)=>{
        const response=await fetch(url,{...options,headers:{Origin:origin,Accept:'application/json'}});
        const ok=['*',origin].includes(response.headers.get('access-control-allow-origin'));
        routes.push(url.hostname+' '+response.status+(ok?'':' (no CORS)'));
        if(!ok)throw new Error('Unavailable in a browser');
        return response;
      },[row]);
      await scan.resolveMissing(true);
      const link=scan.result[0]?.rows[0]?.url;
      t.diagnostic(routes.join(' → ')+' · '+(link?new URL(link).hostname:scan.status()));
      if(!scan.result.length){t.skip('Live metadata services unavailable for this recording');return;}
      assert.equal(scan.result.length,1);
      assert.equal(scan.result[0].rows[0].artist,row.artist);
      if(!link){
        assert.ok(scan.rows[0]._lookup.soundcloud?.checkedAt);
        t.skip('Live catalogue returned no exact link for the probe');
        return;
      }
      assert.equal(new URL(link).hostname,row.artist==='Forss'?sc:'www.youtube.com');
    });
  }
}
