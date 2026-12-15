// Exercise actual Icon Studio and shell event handlers against in-memory
// controls. No Apple app, browser renderer or device clipboard is invoked.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const dist=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
function controls(){
 const nodes=new Map(),links=[],body=[];
 const noop=()=>{},ctx=new Proxy({},{get:()=>noop});
 class Control{
  value='';dataset={};style={setProperty:noop};classList={toggle:noop};children=[];lastChild={};firstElementChild={replaceWith:noop};
  constructor(tag){this.tag=tag}
  set innerHTML(v){for(const [,id] of v.matchAll(/id="(jis-[a-z-]+)"/g))nodes.set('#'+id,new (id==='jis-board'?Canvas:Control)('item'))}
  querySelector(sel){if(!nodes.has(sel)&&!sel.startsWith('#jis-'))nodes.set(sel,new Control('div'));return nodes.get(sel)}
  querySelectorAll(){return []}
  append(...args){this.children.push(...args)}
  replaceChildren(...args){this.children=args}
  setAttribute(k,v){this[k]=v}
  removeAttribute(k){delete this[k]}
  addEventListener(){}
  insertBefore(el){this.append(el)}
  showModal(){this.open=true}
  close(){this.open=false}
  focus(){}
  remove(){this.removed=true}
  add(o){if(!this.value)this.value=o.value}
  click(){if(this.href)links.push(this.href);if(!this.disabled)return this.onclick?.({target:this})}
 }
 class Canvas extends Control{
  getContext(){return ctx}
  toDataURL(){return 'data:image/png;base64,fixture'}
 }
 const document={
  createElement:t=>t==='canvas'?new Canvas(t):new Control(t),
  getElementById:id=>{if(!nodes.has(id))nodes.set(id,new Control(id));return nodes.get(id)},
  addEventListener:noop,querySelector:()=>null,body:{append:el=>body.push(el)}
 };
 const scope={document,crypto,URL,HTMLCanvasElement:Canvas,setTimeout:noop,clearTimeout:noop,
  Option:class{constructor(_,value){this.value=value}},JuicePenguins:[{name:'test',paint:noop}],
  navigator:{onLine:false},structuredClone,TextEncoder};
 scope.window=scope;
 const env=vm.createContext(scope);
 for(const f of ['icons.js','pins.js','registry.js','studio.js'])vm.runInContext(dist(f),env);
 const source=dist('home.js').split("document.querySelectorAll('[data-icon]')")[0];
 const shell=vm.runInContext(source+'return {launchApp,pinScreen,setDB:()=>{db=true},get:()=>config,stub:fn=>{change=fn}}})();',env);
 return {w:scope,shell,links,body,control:id=>nodes.get('#jis-'+id),at:id=>document.getElementById(id)}
}
const demo={kind:'desk',id:'desk',icon:'desk',name:'Message Desk',tint:0};
test('Icon Studio → shortcut → No saves and launches nothing. Yes calls the host once and only a dock tap hands off.',async()=>{
 const {w,shell,links,control:q}=controls(),calls=[];
 const resolvePin=s=>w.JuicePins.resolve([demo],s,()=>'b'.repeat(24));
 w.JuiceStudio.open({apps:[demo],writable:true,pin:(...args)=>calls.push(args),resolvePin});
 q('shortcut').click();q('target').value='Beats & bass #1';
 q('create').click();
 assert.equal(q('confirmation').open,true);
 q('cancel').click();assert.equal(q('confirmation').open,false);
 assert.equal(calls.length,0);assert.deepEqual(links,[]);
 q('create').click();await Promise.all([q('confirm').click(),q('confirm').click()]);
 assert.equal(calls.length,1);assert.equal(calls[0][0].target,'Beats & bass #1');
 assert.equal(calls[0][1],'data:image/png;base64,fixture');
 assert.deepEqual(links,[]);
 await shell.launchApp(calls[0][0]);
 assert.deepEqual(links,['shortcuts://run-shortcut?name=Beats%20%26%20bass%20%231']);
});
test('Swap icon preserves the old tile on No and offers retry if saving fails',async()=>{
 const {w,control:q,links}=controls(),calls=[];
 w.JuiceStudio.open({apps:[demo],writable:true,commit:(...args)=>{calls.push(args);if(calls.length===1)throw Error('Full')}});
 q('review').click();q('cancel').click();assert.equal(calls.length,0);
 q('review').click();await q('confirm').click();
 assert.equal(q('confirmation').open,true);assert.equal(q('explain').textContent,'Full');
 await q('confirm').click();
 assert.equal(q('confirmation').open,false);assert.equal(calls[1][0],'desk');assert.equal(calls[1][1],'swap');assert.deepEqual(links,[]);
});
test('iOS Home opens the editor, rejects unsafe links and never runs a target',()=>{
 const {w,control:q,links}=controls();w.JuiceStudio.open();
 q('editor').value='Café 100%';q('editor').oninput();q('open').click();
 q('editor').value='shortcuts://run-shortcut?name=x&input=clipboard';q('editor').oninput();q('open').click();
 assert.deepEqual(links,['shortcuts://open-shortcut?name=Caf%C3%A9%20100%25']);
});
test('JUICE OS quick pin uses the existing catalogue without a separate shortcut store',async()=>{
 const {at,shell,links}=controls();
 shell.setDB();let writes=0;
 shell.stub(fn=>{writes++;fn(shell.get())});
 const input=()=>at('panel').children[0].children[0];
 const choose=i=>at('panel').children[3].children[i].click();
 shell.pinScreen();input().value='Sound check';input().oninput();await choose(0);assert.equal(writes,0);
 for(let i=0;i<2;i++){
  shell.pinScreen();input().value='shortcuts://run-shortcut?name=Sound%20check';input().oninput();await choose(1);
 }
 assert.equal(writes,1);assert.equal(shell.get().custom.length,1);
 assert.equal(shell.get().custom[0].target,'Sound check');assert.deepEqual(links,[]);
});
