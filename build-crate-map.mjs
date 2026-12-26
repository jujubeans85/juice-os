// Rebuild the PUBLIC starter from the checked-out, public JUICE/CRATE_MAP only.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import core from './docs/apps/crate-map/core.js';
const base=process.argv[2];
if(!base)throw Error('Supply the checked-out public JUICE/CRATE_MAP directory');
const read=f=>readFileSync(join(base,f),'utf8');
const raw=read('catalogue.json'), meta=JSON.parse(read('revision.json'));
if(meta.revision!==await core.digest(raw+read('app.js')+read('style.css')+read('template.html')))throw Error('Mismatched revision');
const crates=core.list(JSON.parse(raw));
if(crates.length!==meta.entries||crates.filter(c=>c.tracklist_status==='complete').length!==meta.complete_tracklists)throw Error('Mismatched catalogue');
const covers=Object.fromEntries(crates.map(c=>[c.id,Buffer.from(read('covers/'+c.id+'.svg')).toString('base64')]));
writeFileSync(new URL('docs/apps/crate-map/starter.json',import.meta.url),JSON.stringify({revision:meta.revision,crates,covers}));
console.log(meta.revision,crates.length,crates.reduce((n,c)=>n+c.tracks.length,0));
