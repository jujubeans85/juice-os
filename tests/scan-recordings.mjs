import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=f=>readFileSync(new URL('../docs/apps/scan/'+f,import.meta.url),'utf8');
const ctx=vm.createContext({URL,URLSearchParams,DOMException,Response,AbortController,clearTimeout,setTimeout});
ctx.window=ctx;
const html=read('index.html');
for(const [,name,src] of html.matchAll(/<script data-component="([^"]+)">([\s\S]*?)<\/script>/g)){
  if(['track-core.js','starter.js','recall.js','portable-lookup.js'].includes(name))vm.runInContext(src,ctx);
}
for(const file of ['catalogue.js','recordings.js'])vm.runInContext(read(file),ctx);
const m=ctx.TrackRecordings;
const row={artist:'The Band',title:'All Day (Club Mix)'};
const track={type:'song',artist:row.artist,title:row.title,videoId:'abcdef12345'};
const yt='https://www.youtube.com/watch?v=abcdef12345';
const sc='https://soundcloud.com/the-band/all-day-club-mix';
test('recording credits, versions, reversed pairs and competing uploads',()=>{
 const get=(results,r=row)=>m.songCandidates(r,{success:true,results});
 assert.equal(get([track])[0].url,yt);
 assert.equal(get([track])[0].confidence,'exact');
 assert.equal(get([{...track,type:'playlist'}]).length,0);
 assert.equal(get([{...track,videoId:'abc?bad=x'}]).length,0);
 for(const bad of [{title:'All Day'},{artist:'Someone else'},{title:'All Day (Dub Mix)'}])
   assert.ok(get([{...track,...bad}]).every(c=>c.confidence==='review'));
 assert.ok(get([track,{...track,videoId:'abcdefghijk'}]).every(c=>c.confidence==='review'));
 const reversed={artist:row.title,title:row.artist};
 assert.ok(get([track],reversed).every(c=>c.confidence==='review'));
 assert.equal(get([track],{...reversed,allowReverse:true})[0].reverse,true);
 assert.ok(!m.valid({...row,title:'https://example.com/'}));
});
test('SoundCloud requires matching recording metadata and a numeric track widget',async()=>{
 const data={provider_name:'SoundCloud',type:'rich',title:'All Day (Club Mix) by The Band',html:'<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F239&auto_play=false"></iframe>'};
 const [hit]=await m.sound(row,async url=>{assert.equal(new URL(url).searchParams.get('url'),sc);return data});
 assert.equal(hit.url,sc);
 assert.equal(hit.confidence,'exact');
 for(const mismatch of [{title:'All Day by The Band'},{title:'All Day (Club Mix) by Somebody'},{html:data.html.replace('tracks','playlists')}]){
   assert.equal(m.soundResult(row,{...data,...mismatch},sc),null);
 }
 assert.equal((await m.sound(row,async()=>{throw Object.assign(Error('not found'),{status:404})})).length,0);
});
test('public catalogue resolves actual direct recordings offline without a query or a credential',()=>{
 const records=ctx.TrackPublic;
 assert.ok(records.length>=2400);
 const all=ctx.TrackRecall.createIndex([...ctx.TrackStarter,...records]);
 const hits=all.matchRows(records.map(({artist,title})=>({artist,title})));
 for(const [i,r] of records.entries()){
   for(const site of ['youtube','soundcloud'])if(r[site]){
     assert.equal(ctx.TrackCore.cleanUrl(r[site],site),r[site]);
     assert.doesNotMatch(r[site],/secret_token|soundcloud\.com\/[\w-]+\/[\w-]+\/s-|\/search\//);
     assert.equal(hits[i][site],r[site]);
   }
 }
});
test('one preferred link per row, deduplicated in play order with gaps retained',()=>{
 const packet=m.batch([{...row,youtube:yt,soundcloud:sc},{artist:'Act',title:'Track'},row,
  {...row,youtube:yt,soundcloud:sc,soundcloud_origin:'manual'},{youtube:yt},{youtube:'https://www.youtube.com/results?search_query=bad'}]);
 assert.deepEqual(Array.from(packet.links),[yt,sc]);
 assert.deepEqual(Array.from(packet.rows,r=>r.url),[yt,'','',sc,yt,'']);
});
test('portable resolver reaches song search with artist/title only and produces a real watch URL shape',async()=>{
 const calls=[];
 ctx.fetch=async (url,opts)=>{
  const query=new URL(url);
  calls.push(query.host);assert.equal(query.searchParams.get('q'),row.artist+' '+row.title);
  assert.equal(query.searchParams.get('type'),'songs');
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  return Response.json({success:true,results:[track]});
 };
 const resp=await ctx.TrackPortableLookup({...row,platform:'youtube',raw:'private',source:'sample.jpeg'},new AbortController().signal);
 assert.equal((await resp.json()).candidates[0].url,yt);
 assert.deepEqual(calls,['ytm.vrma.dev']);
});

// Public examples only. A third-party outage must not hold up offline releases.
if(process.env.GITHUB_ACTIONS==='true' || process.env.SCANNER_LIVE==='1'){
  for(const [service,query] of [
    ['YouTube Music',read=>m.songs({artist:'Sabrina Carpenter',title:'Espresso'},read)],
    ['SoundCloud',read=>m.sound({artist:'Forss',title:'Flickermood'},read)]
  ])test('Live availability · '+service,async t=>{
    let route='no response';
    try {
      const matches=await query(async url=>{
        const Origin='https://jujubeans85.github.io';
        const r=await fetch(url,{headers:{Origin,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
        const cors=r.headers.get('access-control-allow-origin');
        route='HTTP '+r.status+', CORS '+(cors||'absent');
        if(!r.ok||!['*',Origin].includes(cors))throw Error('Unavailable from the web app');
        return r.json();
      });
      const exact=matches.find(c=>c.confidence==='exact');
      if(!exact)throw Error('No unambiguous match from '+matches.length+' candidates');
      t.diagnostic('Service probe '+service+' '+route+' confirmed '+exact.url);
    }catch(e){
      const reason='Service probe '+service+' '+route+' '+e.message;
      t.diagnostic(reason);
      t.skip(reason);
    }
  });
}
