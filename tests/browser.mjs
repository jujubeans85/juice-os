// A clean browser profile on the Linux release runner. No browser packages or user data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const chrome=process.env.CHROME_BIN||'/usr/bin/google-chrome';

async function browserTest(){
 const steps=[];
 const app=document.querySelector('iframe');
 const shell=()=>app.contentDocument;
 const el=id=>shell()?.getElementById(id);
 const current=()=>el('surface')?.querySelector('iframe')?.contentDocument;
 const inner=id=>current()?.getElementById(id);
 async function waitFor(label,fn,seconds=12){
  const end=performance.now()+seconds*1000;
  while(performance.now()<end){
   if(fn()){steps.push(label);return}
   await new Promise(res=>setTimeout(res,100));
  }
  throw Error(label+' timed out. Last screen '+[el('appTitle'),el('toast'),el('offlabel'),inner('mu-status'),inner('load-note'),inner('track-count'),inner('resolve-status'),inner('links-summary'),inner('match-hint'),inner('scan-count'),inner('toast')].map(e=>e?.textContent?.slice(0,115)).join(' / '));
 }
 async function home(){
  el('closeApp').click();
  await waitFor('Home',()=>!el('home').hidden&&!current());
 }
 async function open(id,probe){
  const b=shell().querySelector('[data-app="'+id+'"]');
  if(!b)throw Error('Missing '+id);
  b.click();
  await waitFor(id,()=>current()?.readyState==='complete'&&probe());
 }
 async function finish(error){
  await fetch('/finish',{method:'POST',body:JSON.stringify({steps,error})});
 }
 try{
  app.src='/juice-os/';
  await waitFor('Offline ready',()=>el('offlabel')?.textContent==='Offline ready',35);
  el('offline').click();
  await waitFor('Health dashboard',()=>el('title')?.textContent==='Health & updates' && el('health-check')&&!el('health-check').disabled);
  const health=shell().defaultView.JuiceHealth;
  if(!health.state.report?.complete||health.state.report.checked!==health.state.report.total||
     !el('panel').textContent.includes('Juice Cans')||!el('panel').textContent.includes('Play Art Layers'))throw Error('Incomplete health report');
  const period=shell().querySelector('.jh-period');
  period.value='6';period.dispatchEvent(new Event('change'));
  if(health.state.hours!==6)throw Error('Check interval was not applied');
  const openCans=[...el('panel').querySelectorAll('button')].find(x=>x.textContent.includes('a-Shell health'));
  openCans.click();
  await waitFor('Open Cans health',()=>inner('health')?.open&&inner('health-due')?.textContent.includes('due'));
  const originalCans=current();
  el('appUpdate').click();
  await waitFor('Check GitHub Pages updates inside Cans',()=>el('title').textContent==='Update JUICE OS' &&
    el('health-check') && !el('health-check').disabled);
  el('dismiss').click();
  if(current()!==originalCans || !inner('health')?.open)throw Error('Updater interrupted a running Cans session');
  const tools=current().defaultView.CansHealth;
  if(!tools.command('update').includes('UPDATE')||tools.command('check').includes('urlopen'))throw Error('Unexpected Cans maintenance commands');
  inner('health-done').click();
  if(!inner('health-due').textContent.includes('Next reminder'))throw Error('Cans reminder was not reset');
  await home();
  await shell().fonts.ready;
  const issues=[];
  for(const [w,h] of [[1366,1024],[1024,1366],[1180,820],[820,1180],[768,1024],[390,844],[375,667],[320,568],[844,390],[667,375]]){
   app.width=w;app.height=h;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const rect=e=>e.getBoundingClientRect();
   const dock=el('dock'),tiles=Array.from(dock.children);
   const bad=[];
   if(tiles.length!==shell().defaultView.JUICE_APPS.length+1)bad.push('count');
   if(dock.scrollHeight>dock.clientHeight+2)bad.push('dock '+dock.scrollHeight+'/'+dock.clientHeight);
   if(rect(el('clock')).bottom>rect(dock).top)bad.push('clock');
   if(rect(el('top').querySelector('.tools')).right>w)bad.push('toolbar');
   for(const t of tiles){
    const label=t.lastElementChild;
    if(label.scrollHeight>label.clientHeight+2||rect(t).left<0||rect(t).right>w)bad.push(label.textContent);
   }
   if(bad.length)issues.push(w+'x'+h+' '+bad.join(', '));
  }
  if(issues.length)throw Error('Layout: '+issues.join(' / '));
  steps.push('10 tablet and phone layouts');
  app.width=1024;app.height=792;
  // The test server stops serving all application files for the rest of this run.
  await fetch('/disconnect',{method:'POST'});
  const old=shell();
  app.src='/juice-os/?launch=offline';
  await waitFor('Cold start from cache',()=>shell()!==old&&el('offlabel')?.textContent==='Offline ready');
  if(shell().defaultView.JuiceHealth.state.hours!==6)throw Error('Check interval missing on relaunch');
  await open('crate-map',()=>inner('grid')?.childElementCount>0);
  inner('q').value='CJ-001';inner('q').dispatchEvent(new Event('input'));
  await waitFor('Search offline Crate Map',()=>inner('grid').childElementCount===1);
  current().querySelector('.cover').click();
  if(!inner('details').open||inner('code').textContent!=='CJ-001')throw Error('Crate Map lookup failed');
  inner('back').click();
  await home();
  await open('play-art',()=>current().querySelector('input') && current().URL.endsWith('/apps/play-art/index.html'));
  await home();
  await open('extract',()=>inner('mode')&&inner('pick'));
  await home();
  await open('road',()=>inner('place-list')?.childElementCount>0);
  await home();
  await open('care',()=>inner('pass')&&inner('repeat')&&current().querySelector('[data-act="restore"]'));
  current().querySelector('[data-act="demo"]').click();
  await waitFor('Temporary Care Desk sample',()=>current()?.querySelector('.hero'));
  await home();
  await open('cans',()=>inner('batch-status')?.textContent.includes('0 / 250'));
  // No Scanner round trip, network or real track data. Exercise file selection,
  // action buttons and both search providers in the installed offline iframe.
  const cans=current().defaultView;
  const box=inner('source-url');
  const paste=text=>{box.value=text;box.dispatchEvent(new cans.Event('input'))};
  const full=Array.from({length:250},(_,i)=>'https://example.org/recording/'+(i+1)).join('\n');
  paste(full);
  if(!inner('batch-status').textContent.includes('250 / 250')||inner('copy-command').disabled||
     inner('save-script').disabled||!inner('generated-command').textContent.includes('/recording/250'))
    throw Error('Full URL batch unavailable');
  const overflow=full+'\nhttps://example.org/recording/251';
  paste(overflow);
  if(!inner('copy-command').disabled||!inner('save-script').disabled||inner('batch-errors').hidden||
     !inner('batch-errors').textContent.includes('251 pasted')||box.value!==overflow)
    throw Error('Oversized URL batch must be preserved for correction');
  paste('');
  async function importTracks(data,txt=false){
    const select=new cans.DataTransfer(),file=inner('csv-input');
    select.items.add(new cans.File([data],txt?'Retry.txt':'Tracks.csv',{type:txt?'text/plain':'text/csv'}));
    file.files=select.files;
    file.dispatchEvent(new cans.Event('change'));
    await waitFor(txt?'Retry TXT parsed':'CSV parsed',()=>!file.disabled && (txt || !inner('csv-panel').hidden));
  }
  await importTracks(full,true);
  if(box.value!==full || inner('save-links').disabled)throw Error('Retry TXT lost links');
  paste('');
  const requests=[];
  cans.fetch=async address=>{
    const url=new URL(address);
    requests.push(url.href);
    if(url.hostname==='www.theaudiodb.com')return cans.Response.json({
      track:url.searchParams.get('s')==='Example' && url.searchParams.get('t')==='First'
        ? [{strArtist:'Example',strTrack:'First',strMusicVid:'https://www.youtube.com/watch?v=12345678901'}] : null});
    if(url.hostname==='soundcloud.com' && url.searchParams.get('url')==='https://soundcloud.com/example/second')
      return cans.Response.json({type:'rich',provider_name:'SoundCloud',author_name:'Example',title:'Second by Example',
        html:'<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123&x"></iframe>'});
    throw Error('Unavailable');
  };
  await importTracks('artist,title,youtube_url,soundcloud_url,youtube_search_url\nExample,First,,,https://www.youtube.com/results?search_query=ignore\nExample,Second,,,');
  await waitFor('Zero-link CSV finds both platforms',()=>inner('csv-count').textContent==='2 of 2 linked');
  if(requests.length!==3||inner('source-url').value!=='https://www.youtube.com/watch?v=12345678901\nhttps://soundcloud.com/example/second'||
    inner('copy-command').disabled||inner('save-script').disabled)throw Error('CSV auto search or order failed');
  inner('clear-csv').click();
  await importTracks('artist,title\nExample,Offline');
  if(inner('copy-command').disabled||!inner('generated-command').textContent.includes('scsearch5:')||
    !inner('save-links').disabled)throw Error('No-link batch did not offer automatic device search');
  inner('auto-find').click();
  if(!inner('copy-command').disabled)throw Error('Auto-find off ignored');
  inner('clear-csv').click();
  inner('auto-find').click();
  await importTracks('artist,title,youtube_url\nExample,First,\nExample,Known,https://youtu.be/12345678902\n,Unknown,');
  await waitFor('Mixed CSV preserves the existing link',()=>inner('source-url').value.endsWith('https://youtu.be/12345678902')&&inner('csv-count').textContent==='2 of 3 linked');
  inner('csv-review').open=true;
  inner('csv-rows').lastElementChild.querySelector('button').click();
  inner('edit-artist').value='Example';
  inner('edit-url').value='https://youtu.be/12345678903';
  inner('edit-track').requestSubmit();
  await waitFor('Edit unresolved track in Cans',()=>inner('csv-count').textContent==='3 of 3 linked');
  inner('clear-csv').click();
  if(inner('source-url').readOnly||inner('source-url').value)throw Error('CSV reset failed');
  current().querySelector('a[href="prompt.html"]').click();
  await waitFor('Audio recipe editor',()=>inner('presets')?.childElementCount>0);
  await home();
  await open('scan',()=>inner('runtime')?.textContent.includes('On-device OCR'));
  // Simulate four OCR results. No original images or live catalogue calls.
  const scan=current().defaultView;
  const check=(ok,why)=>{if(!ok)throw Error('Scanner: '+why)};
  const store=shell().defaultView.localStorage;
  const storage=()=>JSON.parse(store.getItem('cratejuice.trackscanner.v1'));
  // Keep an ambiguous 96-row fixture with no corroborating sibling image.
  const toggle=enabled=>{
    inner('auto-cans').checked=enabled;
    inner('auto-cans').dispatchEvent(new scan.Event('change'));
  };
  check(inner('auto-cans').checked,'automatic transfer off on first scan');
  toggle(false);
  const mockText=Array.from({length:4},(_,i)=>Array.from({length:i%2?18:12},(_,j)=>{
    const n=[0,12,30,42][i]+j+1;
    return i%2?'Cut '+n+'\nTest Act '+n:'Test Act '+n+'\tCut '+n;
  }).join('\n'));
  scan.TrackOCR.recognize=async file=>mockText[parseInt(file.name)];
  // Test cancellation even when the metadata bridge ignores the abort signal.
  scan.TrackPortableLookup=()=>new Promise(()=>{});
  let copied='',downloaded;
  Object.defineProperty(scan.navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied=text}}});
  current().addEventListener('click',e=>{
    if(e.target.matches('a[download]')){e.preventDefault();downloaded=scan.fetch(e.target.href).then(r=>r.text())}
  });
  const upload=new scan.DataTransfer();
  mockText.forEach((_,i)=>upload.items.add(new scan.File(['test'],i+'.jpeg',{type:'image/jpeg'})));
  inner('image-input').files=upload.files;
  inner('image-input').dispatchEvent(new scan.Event('change'));
  await waitFor('96 rows and visible progress',()=>inner('track-count').textContent==='96'&&
    inner('resolve-status').textContent.includes('1 / 192')&&inner('resolve-status').getClientRects().length);
  check(!inner('track-details').open && !inner('lookup-progress').hidden,'progress hidden in disclosure');
  check(!inner('save-links-csv').disabled && !inner('copy-tracks').disabled,'tracklist locked');
  check(['copy-links-txt','send-cans','generate-command'].every(id=>inner(id).disabled),'unmatched link actions enabled');
  check(storage().sources.map(s=>s.rows.length).join(',')==='12,36,12,36','source order');
  inner('save-links-csv').click();
  const csv=await downloaded;
  check(csv.split('\r\n').length===98 && csv.includes('"96",') && csv.includes('"Test Act 60"'),'incomplete CSV');
  inner('copy-tracks').click();
  check(copied.split('\n').length===96 && copied.startsWith('Test Act 1 — Cut 1\n') && copied.endsWith('Test Act 60'),'bad tracks TXT '+JSON.stringify([copied.split('\n').length,copied.slice(0,30),copied.slice(-25)]));
  inner('copy').click();
  check(copied.replace(/^\uFEFF/, '')===csv,'CSV Copy differs from Download');
  inner('cancel-resolve').click();
  await waitFor('Stop releases pending lookup',()=>!inner('resolve-missing').hidden&&storage().lookupPaused);
  check(inner('send-cans').disabled,'Stop allowed an incomplete handoff');
  check(!inner('check-order').hidden,'missed split lines');
  inner('check-order').click();
  check(inner('source-caption').textContent.startsWith('1.jpeg'),'wrong image flagged');
  inner('source-layout').value='stacked-title-artist';
  inner('source-layout').dispatchEvent(new scan.Event('change'));
  check(inner('parse-preview').textContent.includes('18 tracks')&&inner('parse-preview').textContent.includes('Test Act 13 — Cut 13'),'bad pair preview');
  inner('source-dialog').close();
  check(inner('track-count').textContent==='96','preview mutated a scan');
  let calls=0;
  scan.TrackPortableLookup=async()=>{calls++;throw Error('catalogue unavailable')};
  inner('resolve-missing').click();
  await waitFor('Catalogue outage pauses',()=>inner('resolve-status').textContent.includes('three failed checks'));
  check(calls===3 && !inner('resolve-missing').hidden,'outage did not release batch');
  check(storage().lookupPaused && inner('send-cans').disabled,'unavailable catalogue treated as complete');
  let retries=0;
  scan.TrackPortableLookup=async fields=>{
    retries++;
    const hit=fields.title==='Cut 1'&&fields.platform==='youtube';
    return scan.Response.json({status:'ok',candidates:hit?[{...fields,confidence:'exact',url:'https://youtu.be/abcdef12345',provider:'Test',evidence:'Test record'}]:[]});
  };
  inner('resolve-missing').click();
  await waitFor('Retry and 192 checks',()=>inner('resolve-status').textContent.includes('Lookup finished'),25);
  check(retries===192 && inner('clean-links').childElementCount===1,'retry missed checks or accepted false links');
  inner('copy-links-txt').click();
  check(copied==='https://www.youtube.com/watch?v=abcdef12345','bad link-only copy');
  inner('find-missing').click();
  check(inner('track-list').querySelectorAll('.track-row').length===95,'unlinked review count');
  inner('check-order').click();
  inner('source-layout').value='stacked-title-artist';
  inner('source-form').requestSubmit();
  check(storage().sources[1].rows.length===18 && storage().sources[1].rows[0].artist==='Test Act 13','applied pairs');
  check(inner('track-count').textContent==='78','another image changed');
  // Clear only this synthetic batch, then test the ordinary paste and handoff.
  scan.confirm=()=>true;
  inner('new-scan').click();
  toggle(true);
  const mixed=Array.from({length:4},(_,i)=>Array.from({length:16},(_,j)=>{
    const n=16*i+j+1;
    return i%2?'Song '+n+'\nGroup '+n:'Group '+n+'\tSong '+n;
  }).join('\n'));
  let read=0,searches=0,releaseFourth;
  scan.TrackOCR.recognize=async file=>{
    await new Promise(ok=>setTimeout(ok,35));
    return mixed[read++];
  };
  scan.TrackPortableLookup=async fields=>{
    check(read===4,'lookup ran before the last image');
    searches++;
    if(searches===4)await new Promise(res=>{releaseFourth=res});
    const n=Number(fields.title.slice(5));
    const isYT=fields.platform==='youtube';
    const url=isYT?'https://youtu.be/'+String(n).padStart(11,'0'):'https://soundcloud.com/band/song-'+n;
    const match=n!==33 && (n!==17 || !isYT);
    return scan.Response.json({status:'ok',candidates:match?[{...fields,confidence:'exact',url,provider:'Test',evidence:'Test recording'}]:[]});
  };
  // A file input clears its assigned FileList after each change. Supply a
  // new selection, as the iPad picker does when the next batch is selected.
  const selection=new scan.DataTransfer();
  mixed.forEach((_,i)=>selection.items.add(new scan.File(['test'],i+'.jpeg',{type:'image/jpeg'})));
  inner('image-input').files=selection.files;
  inner('image-input').dispatchEvent(new scan.Event('change'));
  check(storage().sources.length===4 && storage().autoCans,'second selection or automatic mode missing');
  await waitFor('All four new images read',()=>read===4);
  await waitFor('Three links while matching is in flight',()=>releaseFourth && inner('clean-links').childElementCount===3);
  check(inner('send-cans').disabled && !inner('save-links-csv').disabled,'premature send or locked CSV');
  // Simulate a stale event even if the disabled button cannot receive a tap.
  inner('send-cans').dispatchEvent(new scan.Event('click'));
  check(!storage().handedOff,'partial packet sent before lookup finished');
  releaseFourth();
  await waitFor('64 pairs auto-sent with one unresolved title',()=>inner('scan-count')?.textContent.includes('63 of 64'),25);
  const autoURLs=inner('source-url').value.split('\n');
  const autoRows=storage().sources.flatMap(s=>s.rows);
  check(autoRows.length===64 && autoRows.every((r,i)=>r.artist==='Group '+(i+1)&&r.title==='Song '+(i+1)),'auto pair order');
  check(searches===66 && autoURLs.length===63 && autoURLs[16]==='https://soundcloud.com/band/song-17' &&
    autoURLs[32].endsWith('00000000034') && autoURLs[62].endsWith('00000000064'),'wrong order, platform fallback or unexpected query');
  check(inner('scan-gap-list').textContent.includes('Group 33 — Song 33'),'missing title was lost');
  await home();
  await open('scan',()=>inner('track-count')?.textContent==='64');
  const reopened=current().defaultView;
  reopened.confirm=()=>true;
  inner('new-scan').click();
  // The actual portable resolver sees a failed YouTube catalogue request and a
  // matching SoundCloud widget. No traffic leaves this browser test.
  const called=[];
  reopened.fetch=async url=>{
    const host=new URL(url).hostname;
    called.push(host);
    if(host==='www.theaudiodb.com')return new reopened.Response(null,{status:500});
    if(host!=='soundcloud.com')throw Error('Unexpected secondary request');
    return reopened.Response.json({provider_name:'SoundCloud',type:'rich',title:'Moon by Silts',author_name:'Silts',
      html:'<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F123&foo"></iframe>'});
  };
  inner('paste-text').click();
  inner('source-text').value='Artist: Silts\nTrack: Moon';
  inner('source-form').requestSubmit();
  await waitFor('Two lines and HTTP 500 to verified SoundCloud handoff',()=>inner('source-url')?.value==='https://soundcloud.com/silts/moon');
  check(called.join(',')==='www.theaudiodb.com,soundcloud.com','incorrect fallback route');
  await home();
  await open('scan',()=>inner('track-count')?.textContent==='01');
  const manual=current().defaultView;
  manual.confirm=()=>true;
  inner('new-scan').click();
  inner('auto-cans').checked=false;
  inner('auto-cans').dispatchEvent(new manual.Event('change'));
  manual.TrackPortableLookup=async()=>manual.Response.json({status:'ok',candidates:[]});
  inner('paste-text').click();
  const link='https://www.youtube.com/watch?v=abcdef12345';
  const input=inner('source-text');
  input.value='Test Artist - Test Track '+link;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  inner('source-form').requestSubmit();
  await waitFor('Scanner export',()=>inner('send-cans')&&!inner('send-cans').disabled);
  inner('send-cans').click();
  await waitFor('Scanner to Cans',()=>inner('source-url')?.value===link&&!inner('copy-command').disabled);
  const batch=()=>inner('generated-command').textContent;
  const local=batch();
  check(inner('dest-local').checked && !local.includes('pickFolder'),'MP3 should start in CRATE');
  inner('dest-player').click();
  check(!inner('player-guide').hidden && batch().includes('pickFolder') && batch().includes(link),'external player batch');
  check(inner('script-run').textContent==='sh "$HOME/Documents/cans-batch-mp3-player.sh"','external script location');
  current().querySelector('[data-format="WAV"]').click();
  check(inner('mp3-destination').hidden && !batch().includes('pickFolder'),'player leaked to WAV');
  current().querySelector('[data-format="MP3"]').click();
  check(!inner('mp3-destination').hidden && batch().includes('pickFolder'),'player selection lost');
  inner('dest-local').click();
  check(inner('player-guide').hidden && batch()===local,'local batch changed');
  steps.push('MP3 player and CRATE destinations');
  await home();
  await open('brush',()=>inner('desk')&&!inner('desk').hidden&&inner('mu-file'));
  await home();
  await open('beeps',()=>inner('track')?.duration>180&&inner('track').duration<185);
  inner('to-brush').click();
  await waitFor('Between Beeps to Brush',()=>inner('mu-name')?.textContent==='Between Beeps',40);
  await home();
  shell().querySelector('[data-app="swap"]').click();
  await waitFor('Juice Swapper',()=>shell().querySelector('dialog.jis[open] #jis-close'));
  shell().getElementById('jis-close').click();
  await waitFor('Close editor',()=>!shell().querySelector('dialog.jis[open]'));
  await finish(null);
 }catch(error){await finish(error.message)}
}
test('browser opens bundled entry points offline and transfers both the links and the original audio',
 {skip:existsSync(chrome)?false:'Run on Linux with Google Chrome or set CHROME_BIN.',timeout:155000},async t=>{
 const temp=mkdtempSync(join(tmpdir(),'juice-test-'));
 const root=new URL('../docs/',import.meta.url);
 const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.jpeg':'image/jpeg','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff':'font/woff'};
 let offline=false,done,timeout;
 const result=new Promise(resolve=>done=resolve);
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/finish'){
   let data='';req.on('data',c=>data+=c);req.on('end',()=>{res.end('ok');done(JSON.parse(data))});return;
  }
  if(path==='/disconnect'){offline=true;res.end('ok');return}
  if(path==='/test'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end('<!doctype html><iframe width="1024" height="792"></iframe><script>('+browserTest.toString()+')()</script>');return;
  }
  if(offline||!path.startsWith('/juice-os/')){res.writeHead(404);res.end();return}
  const file=path.slice('/juice-os/'.length)||'index.html';
  try{
   const bytes=readFileSync(new URL(file,root));
   res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
   res.end(bytes);
  }catch{res.writeHead(404);res.end()}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const child=spawn(chrome,['--headless','--user-data-dir='+temp,'--no-first-run','--disable-background-networking','--disable-dev-shm-usage','--disable-gpu','--window-size=1200,900','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','http://127.0.0.1:'+server.address().port+'/test'],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',b=>{stderr=(stderr+b).slice(-800)});
 child.on('error',e=>done({error:e.message}));
 child.on('exit',code=>done({error:'Chrome exited '+code+' '+stderr}));
 t.after(async()=>{
  clearTimeout(timeout);server.closeAllConnections();server.close();
  if(child.exitCode===null&&child.pid){const exit=once(child,'exit');child.kill();await exit}
  rmSync(temp,{recursive:true,force:true,maxRetries:4});
 });
 timeout=setTimeout(()=>done({error:'Browser test timed out. '+stderr}),135000);
 const report=await result;
 t.diagnostic((report.steps||[]).join(' → '));
 assert.equal(report.error,null,report.error||'Browser failed');
});
