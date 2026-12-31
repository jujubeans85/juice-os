import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import cans from '../docs/apps/cans/command-builder.js';

// Run the actual pasted one-liner or saved script with synthetic search results.
const stub = `
import json, os
from pathlib import Path
from types import SimpleNamespace
def parse_options(args): return SimpleNamespace(ydl_opts=args)
class YoutubeDL:
    def __init__(self, opts): self.opts = opts
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def extract_info(self, query, download):
        assert download is False
        print("query",query)
        found = json.loads(os.environ["HITS"]).get(query,[])
        if found == "outage": raise OSError("Search unavailable")
        return {"entries":found}
    def download(self, links):
        url, = links
        print("download", url)
        if "blocked" in url: return 1
        target = Path(self.opts[self.opts.index("-P")+1])
        with (target / "saved.mp3").open("a") as f: print(url,file=f)
        return 0
`;
const track = (title, artist='Act') => ({artist, title, url:''});
const hit = {artist:'Act', title:'Tune', id:'abcdefghijk'};
const yt = 'https://www.youtube.com/watch?v='+hit.id;
const sc = 'https://soundcloud.com/act/tune';
function run(t, rows, hits = {}, {script=false, player=false, auto=true, playlist=false, format='MP3'} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'cans-missing-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const home = join(dir, 'home'), external = join(dir, 'player'), crate = join(home,'Documents','CRATE',format);
  mkdirSync(external);
  writeFileSync(join(dir,'yt_dlp.py'), stub);
  const text = rows.map(r => r.url).filter(Boolean).join('\n');
  const cmd = (script ? cans.script : cans.build)(text, format, playlist, auto, new Map(), player ? 'external':'local', rows);
  if (!script) assert.ok(!cmd.includes('\n'));
  const result = spawnSync('sh',['-c',cmd],{cwd:external, input:'y\n', encoding:'utf8', timeout:6000,
    env:{...process.env,HOME:home,PYTHONPATH:dir,PYTHONDONTWRITEBYTECODE:'1',HITS:JSON.stringify(hits)}});
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  const logged = kind => result.stdout.split('\n').filter(s=>s.includes(kind+' ')).map(s=>s.split(kind+' ').at(-1));
  const retry = ext => {
    const file = readdirSync(crate).find(name=>name.endsWith(ext));
    return file ? readFileSync(join(crate,file),'utf8') : '';
  };
  return {...result, external, queries:logged('query'), downloads:logged('download'), retry};
}

test('credit-only CSV turns into an executable batch with automatic service fallback', t => {
  const rows = cans.csvRows('artist,title\nAct,Tune\nAct,Two\nAct,Tune');
  const result = run(t, rows, {
    'ytsearch5:act tune':[hit],
    'ytsearch5:act two':'outage',
    'scsearch5:act two':[{artist:'Act',title:'Two',webpage_url:sc}]
  });
  assert.equal(result.status,0,result.stdout);
  assert.deepEqual(result.queries,['ytsearch5:act tune','ytsearch5:act two','scsearch5:act two']);
  assert.deepEqual(result.downloads,[yt,sc]);
});

test('mixed saved script keeps row order, suppresses duplicate IDs and saves retry files locally', t => {
  const first = 'https://example.org/first', last = 'https://example.org/last', blocked='https://example.org/blocked';
  const gap = track('Missing, "mix"', '+Band');
  const result = run(t, [{url:first},track('Tune'),{url:'https://youtu.be/'+hit.id},{url:blocked},gap,{url:last}],
    {'ytsearch5:act tune':[hit]}, {script:true,player:true});
  assert.equal(result.status,1,result.stdout);
  assert.deepEqual(readdirSync(result.external),['saved.mp3']);
  assert.equal(readFileSync(join(result.external,'saved.mp3'),'utf8'),[first,yt,last,''].join('\n'));
  assert.deepEqual(cans.csvRows(result.retry('.csv')),[gap]);
  assert.equal(result.retry('.txt').trim(),blocked);
});

test('ambiguous, private, wrong-artist and wrong-mix results never reach the downloader', t => {
  const result = run(t,[track('Tune')],{
    'ytsearch5:act tune':[hit,{...hit,id:'12345678901'}],
    'scsearch5:act tune':[{artist:'Act',title:'Tune (Live)',webpage_url:sc},
      {artist:'Other',title:'Act - Tune',webpage_url:sc},
      {artist:'Act',title:'Tune',webpage_url:sc,availability:'private'}]
  });
  assert.equal(result.status,1);
  assert.deepEqual(result.downloads,[]);
  assert.deepEqual(cans.csvRows(result.retry('.csv')),[track('Tune')]);
});

test('an unplayable matched upload tries another source in audio mode only', t => {
  const hits = {'ytsearch5:act tune':[{...hit,id:'blocked1234'}], 'scsearch5:act tune':[{...hit,webpage_url:sc}]};
  const result = run(t,[track('Tune')],hits);
  assert.equal(result.status,0,result.stdout);
  assert.equal(result.downloads.at(-1),sc);
  const video = run(t,[track('Tune')],hits,{format:'VIDEO'});
  assert.equal(video.status,1);
  assert.deepEqual(video.queries,['ytsearch5:act tune']);
});

test('disabled lookup and whole playlists require a direct link and never search', t => {
  for (const mode of [{auto:false},{playlist:true}]) {
    assert.throws(()=>run(t,[track('Tune')],{},mode), /Auto-find/);
    const url = 'https://example.org/recording';
    const result = run(t,[track('Tune'),{url}],{},mode);
    assert.deepEqual(result.queries,[]);
    assert.deepEqual(result.downloads,[url]);
  }
});

test('a private row cannot trigger credit search or metadata lookup on direct-link failure', t => {
  const url = 'https://youtu.be/blocked1234';
  const rows = cans.csvRows('artist,title,url,visibility\nAct,Tune,,private\nAct,Two,'+url+',unlisted');
  const result = run(t,[{url},...rows,{...track('Three'),isPrivate:true}]);
  assert.equal(result.status,1);
  assert.deepEqual(result.downloads,[url,url]);
  assert.deepEqual(result.queries,[]);
  assert.equal(result.retry('.csv'),'');
  assert.equal(result.retry('.txt').trim(),url);
});

test('valid longer credits are searched up to 200 characters per field', t => {
  const artist = 'Artist '.repeat(20).trim(), title = 'Title '.repeat(25).trim();
  const result = run(t,[track(title,artist),track('X'.repeat(201))]);
  assert.equal(result.queries.length,2);
  assert.deepEqual(cans.csvRows(result.retry('.csv')),[track(title,artist)]);
});

test('shell text stays data, sensitive credits stay local and combined batches respect 250', t => {
  const result = run(t,[track("L'été $(touch INJECTED)"),track('https://example.org/private'),track('secret_token=hidden')]);
  assert.deepEqual(result.queries,["ytsearch5:act l'été $(touch injected)","scsearch5:act l'été $(touch injected)"]);
  assert.deepEqual(readdirSync(result.external),[]);
  const full = Array.from({length:250},(_,i)=>track('Track '+i));
  const mixed = rows=>cans.build('https://example.org/track','MP3',false,true,new Map(),'local',rows);
  assert.doesNotThrow(()=>mixed(full.slice(1)));
  assert.throws(()=>mixed(full), /250 tracks/);
});

test('all 250 URLs survive paste, CSV, copied command and saved script in order', t => {
  const urls = Array.from({length:250}, (_,i)=>'https://example.org/track/'+(i+1));
  const text = urls.join('\n');
  assert.deepEqual(cans.urls(text), urls);
  const rows = cans.csvRows('url\n'+text);
  assert.deepEqual(rows.map(row=>row.url), urls);
  for(const script of [false,true]){
    const result = run(t,rows,{}, {script});
    assert.equal(result.status,0,result.stdout);
    assert.deepEqual(result.downloads,urls);
  }
  const overflow = text+'\nhttps://example.org/track/251';
  assert.throws(()=>cans.build(overflow),/250 links per batch \(251 pasted\)/);
  assert.throws(()=>cans.script(overflow),/250 links/);
});
