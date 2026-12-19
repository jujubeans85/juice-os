// node tests/cans-retry.cjs · deterministic offline a-Shell command test
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const cans = require('../docs/apps/cans/command-builder.js');
const home = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'cans-'));
try {
  fs.writeFileSync(home+'/yt_dlp.py', `
from types import SimpleNamespace
def parse_options(args):
    assert '--check-formats' in args and '--no-overwrites' in args
    return SimpleNamespace(ydl_opts=args)
class YoutubeDL:
    def __init__(self,args): self.args=args
    def __enter__(self): return self
    def __exit__(self,*args): pass
    def extract_info(self,url,download=False):
        print('lookup',url)
        if url.startswith('ytsearch5:'):
            return dict(entries=[dict(channel='Artist',title='Track',id='aaaaaaaaaaa'),
                dict(channel='Artist',title='Track (Remix)',id='ccccccccccc'),
                dict(channel='Imposter',title='Track',id='ddddddddddd'),
                dict(channel='Artist - Topic',title='Track',id='bbbbbbbbbbb')])
        if url.startswith('scsearch5:'):
            return dict(entries=[dict(uploader='Artist',title='Track',webpage_url='https://soundcloud.com/artist/track')])
        return dict(title='Artist - Track')
    def download(self,urls):
        url=urls[0]
        f=self.args[self.args.index('-f')+1]
        print('attempt',url,f)
        if 'aaaaaaaaaaa' in url or 'bbbbbbbbbbb' in url: return 1
        if '/blocked' in url: raise RuntimeError('HTTP Error 403: Forbidden')
        if '/recover' in url and '[' not in f: return 1
        return 0
`);
  const links = ["https://example.org/recover","https://example.org/blocked?a=1,b&x='hi'","https://example.org/last"];
  for(const mode of ['MP3','WAV','VIDEO','VIDAUD']){
    const command = cans.build(links.join('\n'),mode);
    assert(!command.includes('\n'));
    const run = cmd=>spawnSync('sh',['-c',cmd],{cwd:home,env:{...process.env,HOME:home},encoding:'utf8'});
    const result=run(command);
    assert.equal(result.status,1,result.stderr);
    assert.match(result.stdout,/2 completed, 1 failed/);
    assert.equal(result.stdout.match(/^attempt /gm).length,5);
    const file=result.stdout.split('Unresolved links: ')[1].trim();
    assert.deepEqual(cans.urls(fs.readFileSync(file,'utf8')),[cans.cleanUrl(links[1])]);
    const success=run(cans.script(links[0],mode,true));
    assert.equal(success.status,0,success.stderr);
    assert.match(success.stdout,/1 completed, 0 failed/);
    assert(!success.stdout.includes('Retry list:'));
    const original='https://youtu.be/aaaaaaaaaaa';
    const source=new Map([[original,['Artist','Track']]]);
    for(const hints of [source,new Map()]){
      const trial=run(cans.build(original,mode,false,true,hints));
      assert.match(trial.stdout,/lookup ytsearch5:artist track/);
      assert.equal(trial.stdout.includes('lookup https:'),!hints.size);
      assert(!trial.stdout.includes('ccccccccccc')&&!trial.stdout.includes('ddddddddddd'));
      assert.match(trial.stdout,/attempt .*bbbbbbbbbbb/);
      if(['MP3','WAV'].includes(mode)){
        assert.equal(trial.status,0,trial.stdout+trial.stderr);
        assert.match(trial.stdout,/lookup scsearch5:artist track/);
        assert.match(trial.stdout,/1 recovered/);
        assert(!trial.stdout.includes('Retry list:'));
      }else{
        assert(!trial.stdout.includes('scsearch5:'));
        assert.equal(trial.status,1);
      }
    }
    for(const cmd of [cans.build(original,mode,false,false),cans.script(original,mode,true)]){
      assert(!run(cmd).stdout.includes('lookup '));
    }
    console.log(mode,'passed');
  }
} finally {fs.rmSync(home,{recursive:true,force:true})}
