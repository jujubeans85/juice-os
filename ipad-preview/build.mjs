// From the repo root, run node ipad-preview/build.mjs <empty output directory>.
// Keep the tested release unchanged. Generate the test-only shell separately.
import {readFileSync,writeFileSync,renameSync,cpSync,mkdtempSync,mkdirSync,rmSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
if(!process.argv[2])throw Error('Supply an empty destination');
const out=resolve(process.argv[2]);
mkdirSync(out,{recursive:true});
if(readdirSync(out).length)throw Error('Destination must be empty');
const root=mkdtempSync(join(tmpdir(),'juice-ipad-'));
const file=name=>join(root,'docs',name);
function edit(name,from,to){
 const s=readFileSync(file(name),'utf8');
 if(!s.includes(from))throw Error('Review preview integration for '+name);
 writeFileSync(file(name),s.replaceAll(from,()=>to))
}
try{
 for(const name of ['build.mjs','assets','docs'])cpSync(name,join(root,name),{recursive:true});
 for(const name of ['home.js','backup.js','desk.js'])edit(name,'juice.os.github','juice.os.ipad.backuptest');
 // Use a distinct asset name on preview hosts with a previously cached icons.js.
 renameSync(file('icons.js'),file('juice-backup-icons.js'));
 edit('index.html','src="icons.js"','src="juice-backup-icons.js"');
 edit('index.html','<title>JUICE OS</title>','<title>JUICE OS · Backup test</title>');
 edit('index.html','content="JUICE OS"','content="JUICE Test"');
 edit('manifest.webmanifest','"JUICE OS"','"JUICE Test"');
 edit('index.html','<div id="date"></div>', '<div id="date"></div><button id="testBackup" class="ctl strong" type="button" data-icon-test="backup">Backup test</button>');
 edit('home.css','#period:empty', '#testBackup{margin-top:clamp(12px,2.7vh,28px);font:700 1rem var(--sans);letter-spacing:normal;gap:10px;padding-inline:22px;text-shadow:none}#testBackup:before{content:"";border-radius:50%;width:9px;height:9px;background:#101506}#testBackup:hover{color:#0c1004}.trial-pass{font:1.06rem var(--mono);color:var(--lime);user-select:all;-webkit-user-select:all}#period:empty');
 edit('backup.js','function choose(expected){','function choose(expected,fixture){');
 edit('backup.js','  pick(\'\',async file=>{','  const loadFile=async file=>{');
 edit('backup.js',"   await enter()\n  })","   await enter()\n  };\n  if(fixture)return loadFile(fixture);\n  pick('',loadFile)");
 edit('backup.js',"field('Password',p),\n     action('Check file'", "...(fixture?[help('Sample password'),$el('code','trial-pass','lime paper moon 42')]:[]),field('Password',p),\n     action('Check file'");
 edit('backup.js','return {recover,create,choose:','return {trySample:file=>choose(undefined,file),recover,create,choose:');
 const demo=readFileSync('ipad-preview/demo.js','utf8')
  .replace('__NOTE__',readFileSync('ipad-preview/Moon-note.juice').toString('base64'))
  .replace('__PROOF__',readFileSync('ipad-preview/Moon-receipt.json').toString('base64'));
 edit('home.js','function settings(){',demo+'\nfunction settings(){');
 edit('home.js',"heading('Backups'),","heading('Backups'),action('Backup test',testPanel,'','star'),");
 for(const name of ['home.js','backup.js','desk.js'])execFileSync(process.execPath,['--check',file(name)]);
 execFileSync(process.execPath,['build.mjs'],{cwd:root,stdio:'inherit'});
 cpSync(join(root,'docs'),out,{recursive:true});
}finally{rmSync(root,{recursive:true,force:true})}
