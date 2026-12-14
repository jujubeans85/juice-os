import {readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const text=f=>readFileSync(f,'utf8'),read=f=>text('docs/'+f),write=(f,s)=>writeFileSync('docs/'+f,s);
const base64=f=>readFileSync('docs/'+f).toString('base64');
const hash=s=>createHash('sha256').update(s).digest('hex');
const apps=JSON.parse(text('assets/apps.json'));
if(apps.some(a=>!['link','desk','local'].includes(a.kind)||a.file||a.html))throw Error('Do not bundle private files.');
write('registry.js','window.JUICE_APPS='+JSON.stringify(apps).replaceAll('<','\\u003c')+';\n');
const template=text('assets/sw.template.js').replace('__HOME__',()=>JSON.stringify(read('index.html')))
 .replace('cj-track-scanner-shell:', 'juice-os-shell:')
 .replace('await self.skipWaiting();','// Use Perch Studio’s update policy. Activate after all old clients close.')
 .replace(" || address === resolveAsset('scanner/')",'')
 .replace('if (await cache.match(address)) continue;',`const old = await cache.match(address);
          if(old) { try { await verifyResponse(file,old); continue; } catch {} }`)
 .replace('complete = Array.from(knownPaths).every(url => entries.has(url));',`complete = Array.from(knownPaths).every(url => entries.has(url));
        if (complete) for (const file of Object.keys(assets)) await verifyResponse(file,await cache.match(resolveAsset(file)));`);
const status=text('assets/status.js');
const getList=()=>readdirSync('docs',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>x.parentPath.replace(/^docs/,'').replace(/^\//,'')+(x.parentPath==='docs'?'':'/')+x.name).filter(f=>!['.nojekyll','sw.js','JUICE-OS.html','JUICE-OS-Folio.zip','offline.js'].includes(f)).sort();
const sources=Object.fromEntries(getList().map(f=>[f,hash(readFileSync('docs/'+f))]));
const revision=hash(JSON.stringify(sources)+template+status).slice(0,16);
write('offline.js','window.JUICE_REV="'+revision+'";\n'+status);
sources['offline.js']=hash(read('offline.js'));
write('sw.js',template.replace('__APP_REVISION__',revision).replace('__ASSET_DIGESTS__',JSON.stringify(sources,null,2)));
const pulse='data:image/webp;base64,'+base64('pulse.webp');
let html=read('index.html')
 .replace(/<link rel="(manifest|apple-touch-icon|icon)".*?>/g,'')
 .replace(/<link rel="stylesheet" href="(.*?)">/g,(_,src)=>'<style>'+read(src)
 .replace(/url\((fonts\/.*?\.woff)\)/g,(_,src)=>'url(data:font/woff;base64,'+base64(src)+')')+'</style>')
 .replace(/<script src="(.*?)"><\/script>/g,(_,src)=>'<script>'+read(src).replace(/<\/script/ig,'<\\/script')+'</script>')
 .replace('url(pulse.webp)','var(--pulse)')
 .replace('</head>',()=>'<script>window.JUICE_FILE=true;window.JUICE_PULSE="'+pulse+'";document.documentElement.style.setProperty("--pulse","url("+window.JUICE_PULSE+")")</script></head>');
html+='\n<!--\n'+getList().filter(f=>f.endsWith('OFL.txt')).map(read).join('\n').replaceAll('--','- -')+'\n-->';
write('JUICE-OS.html',html);
rmSync('docs/JUICE-OS-Folio.zip',{force:true});
execFileSync('zip',['-j','-X','-q','docs/JUICE-OS-Folio.zip','docs/JUICE-OS.html','assets/Start-here.txt']);
console.log(revision,Object.keys(sources).length,'offline assets');
