import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
const dist=f=>readFileSync(new URL('../docs/'+f,import.meta.url),'utf8');
function model(){
 const src=dist('home.js').split("document.querySelectorAll('[data-icon]')")[0];
 const window={};const document={getElementById:()=>({}),addEventListener:()=>{},createElement:()=>({})};
 const env=vm.createContext({window,document,URL,structuredClone,crypto,TextEncoder});
 for(const n of ['registry.js','desk.js'])vm.runInContext(dist(n),env);
 return vm.runInContext(src+'return {perchSource,validateCopy,writeCatalog,defaults,filesIn,fingerprint,webURL,assign:v=>config=v}})();',env);
}
test('code and data are independent through an upgrade, code rollback and restore',async()=>{
 const m=model(),a=m.defaults(),key='d'.repeat(24),data='state.'+key;
 const map=new Map([[data,{name:'a saved draft'}]]);
 const store={put:(v,k)=>map.set(k,structuredClone(v)),delete:k=>map.delete(k)};
 a.custom.push({id:key,kind:'html',icon:'star',tint:3,name:'Fixture',html:'<b>v1</b>',version:1});
 m.writeCatalog(store,a);m.assign(a);assert.equal(a.custom[0].html,undefined);
 const b=structuredClone(a),entry=b.custom[0];
 entry.previous={file:entry.file,version:1};delete entry.file;entry.html='<b>v2</b>';entry.version=2;
 m.writeCatalog(store,b);m.assign(b);
 assert.equal(map.get(entry.previous.file),'<b>v1</b>');
 assert.equal(map.get(entry.file),'<b>v2</b>');
 const c=structuredClone(b),v=c.custom[0];
 [v.file,v.previous.file]=[v.previous.file,v.file];
 [v.version,v.previous.version]=[v.previous.version,v.version];
 m.writeCatalog(store,c);
 assert.equal(map.get(v.file),'<b>v1</b>');assert.equal(map.get(data).name,'a saved draft');
 const catalog=structuredClone(c);
 for(const f of m.filesIn(catalog))f.html=map.get(f.file);
 const obj=m.validateCopy({type:'juice-os-v1',config:catalog,states:[[key,{"notes":"1"}]],desk:null});
 assert.equal(obj.config.custom[0].file,undefined);
 m.writeCatalog(store,obj.config,true);
 assert.equal(map.get(obj.config.custom[0].file),'<b>v1</b>');
 assert.notEqual(await m.fingerprint('A'),await m.fingerprint('B'))
});
test('malformed backups, reserved IDs and non-HTTPS shortcuts fail before writes',()=>{
 const m=model(),config=m.defaults();
 for(const value of ['data:text/html,x','javascript:demo','http://example.org','https://id:pw@example.org'])assert.throws(()=>m.webURL(value));
 const b={type:'juice-os-v1',config,states:[],desk:null};
 m.validateCopy(b);
 for(const state of [[['desk',{k:4}]],[['not-present',{}]]])assert.throws(()=>m.validateCopy({...b,states:state}));
 config.custom.push({id:'desk',name:'Other desk',tint:2,icon:'code',kind:'html',html:'abc',version:1});
 assert.throws(()=>m.validateCopy(b));
});
test('portable Perch remains local and keeps a stable key across installs and migration',()=>{
 const m=model(),config=m.defaults();
 const fixture='<title>Perch Studio</title><script>const PerchPortable=true;throw Error("do not execute on import")</script>';
 const old='window.JUICE_APPS='+JSON.stringify([{id:'perch',kind:'built',html:fixture}])+';\n';
 assert.equal(m.perchSource(old),fixture);
 assert.equal(m.perchSource(fixture),fixture);
 assert.equal(m.perchSource('<title>Not the portable app</title>'),null);
 const backup={type:'juice-os-v1',config,states:[['perch',{collection:'[]'}]],desk:null};
 assert.equal(m.validateCopy(backup).states[0][0],'perch');
 config.perch={id:'desk',file:'other',kind:'local',html:old,version:2,previous:{html:fixture,version:1}};
 m.validateCopy(backup);
 assert.equal(config.perch.id,undefined);
 assert.equal(config.perch.file,undefined);
 assert.equal(config.perch.html,fixture);
 assert.equal(m.filesIn(config).length,2);
 config.perch.previous.html='<title>Conflicting file</title>';
 assert.throws(()=>m.validateCopy(backup));
});
