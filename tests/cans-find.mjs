import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import '../docs/apps/cans/find-recordings.js';

const command = globalThis.JuiceFind.command;
const yt='https://www.youtube.com/watch?v=abcdefghij1', sc='https://soundcloud.com/test/club-mix';
const fake = `
import json, os
class YoutubeDL:
    def __init__(self, opts):
        assert opts["extract_flat"] and opts["simulate"] and opts["skip_download"]
    def __enter__(self): return self
    def __exit__(self,*args): pass
    def extract_info(self, query, download):
        assert download == False
        with open("queries", "a") as f: print(query,file=f)
        data=json.loads(os.environ["FIXTURES"]).get(query,[])
        if data=="error": raise RuntimeError("Synthetic outage")
        return {"entries":data}
`;
function exercise(rows,fixtures={},clipboard=true){
  const dir=mkdtempSync(join(tmpdir(),'juice-find-'));
  try{
    mkdirSync(join(dir,'Documents'));
    writeFileSync(join(dir,'yt_dlp.py'),fake);
    writeFileSync(join(dir,'pbcopy'),clipboard?'#!/bin/sh\ncat > clipboard\n':'#!/bin/sh\nexit 1\n',{mode:0o700});
    const cmd=command(rows);
    assert.equal(cmd.split('\n').length,1);
    const result=spawnSync('/bin/sh',['-c',cmd],{cwd:dir,encoding:'utf8',timeout:6000,
      env:{PATH:dir+':'+process.env.PATH,HOME:dir,FIXTURES:JSON.stringify(fixtures),PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'}});
    assert.ok(!result.error,result.error);
    const read=name=>readFileSync(join(dir,name),'utf8');
    const files=readdirSync(join(dir,'Documents'));
    const txt=files.filter(f=>/^Juice-Cans-\w+\.txt$/.test(f));
    assert.ok(txt.length<=1);
    assert.ok(readdirSync(dir).every(n=>['pbcopy','yt_dlp.py','queries','Documents'].includes(n)),'unexpected shell output');
    return {...result,urls:txt.length?read('Documents/'+txt[0]):'',clipboard:files.includes('clipboard')?read('Documents/clipboard'):'',
      queries:readdirSync(dir).includes('queries')?read('queries').trim().split('\n'):[]};
  }finally{rmSync(dir,{recursive:true,force:true})}
}

test('metadata lookup retains links, preserves repeats and confirms exact YouTube or SoundCloud credits',()=>{
  const first={artist:'Test',title:'Track'}, second={artist:'Test',title:'Track (Club Mix)'};
  const saved='https://soundcloud.com/example/preserved/s-A_B';
  const result=exercise([first,{url:saved},second,first],{
    'ytsearch5:Test Track':[{id:'abcdefghij1',title:'Test - Track (Official Audio)',channel:'Test - Topic'}],
    'ytsearch5:Test Track (Club Mix)':'error',
    'scsearch5:Test Track (Club Mix)':[{
      title:'Test - Track (Club Mix)',track:'Test - Track (Club Mix)',artists:['Test'],webpage_url:sc,url:'https://api.soundcloud.com/tracks/1234'
    }]
  });
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.urls,[yt,saved,sc,yt,''].join('\n'));
  assert.equal(result.clipboard,result.urls);
  assert.equal(result.queries.length,3);
});
test('rejects wrong mixes, wrong uploaders, ambiguous matches, invalid IDs and search URLs',()=>{
  const row={artist:'Act',title:'Track'};
  const hit={title:'Track',uploader:'Act',id:'abcdefghij1'};
  const result=exercise([row,{...row,title:'Two'},{url:'https://soundcloud.com/search/sounds'},{url:'https://youtube.com/results?search_query=abc'},{url:yt+'\n'+sc},{title:'Solo'}],{
    'ytsearch5:Act Track':[hit,{...hit,id:'abcdefghij2'}],
    'ytsearch5:Act Two':[{...hit,title:'Two (Live)'},{...hit,title:'Two',id:'not an id'},{...hit,title:'Two',uploader:'Else'}],
    'scsearch5:Act Track':[{...hit,webpage_url:'https://soundcloud.com/act/sets'},{...hit,webpage_url:'https://soundcloud.com.evil.test/act/title'}]
  });
  assert.equal(result.status,1);
  assert.equal(result.urls,'');
  assert.match(result.stdout,/Unresolved rows 1 2 3 4 5 6/);
  assert.equal(result.queries.length,4);
});
test('quoted, non-ASCII and adversarial titles stay inert and local file survives missing clipboard',()=>{
  const artist="L'Été",title="Ça ' \" $(touch INJECTED) `touch INJECTED`";
  const result=exercise([{artist,title},{artist,title:'Unresolved'}],{
    ['ytsearch5:'+artist+' '+title]:[{id:'abcdefghij1',artist,title}]
  },false);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.urls,yt+'\n');
  assert.equal(result.clipboard,'');
  assert.equal(result.queries[0],'ytsearch5:'+artist+' '+title);
  assert.match(result.stdout,/Unresolved rows 2/);
  assert.throws(()=>command([]),/250/);
  assert.doesNotThrow(()=>command(Array(250).fill({artist,title})));
  assert.throws(()=>command(Array(251).fill({artist,title})),/250/);
});
