// Exercise the bridge and the actual emitted bootstrap in two isolated JS contexts.
// Browser sandbox and CSP behaviour still require an on-device acceptance check.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const runner = readFileSync(new URL('../docs/runner.js', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
function mount(initial = {}, save = () => {}) {
  class Stub extends EventTarget {
    style = {};
    attributes = {};
    contentWindow = {};
    children = [];
    setAttribute(k, v) {this.attributes[k] = v;}
    append(...kids) {this.children.push(...kids);}
    replaceChildren(...kids) {this.children = kids;}
    remove() {this.removed = true;}
  }
  const shell = new Stub(), container = new Stub();
  vm.runInNewContext(runner, {
    crypto, window: shell, document: {createElement: () => new Stub()},
    setTimeout: () => 1, clearTimeout: () => {}
  });
  const close = shell.runTool(container, {id: 'test', name: 'Test', html: '<!doctype html><h1>App</h1>'}, initial, save);
  const [note, frame] = container.children;
  const source = frame.contentWindow;
  function relay(data, from = source, origin = 'null') {
    shell.dispatchEvent(Object.assign(new Event('message'), {source: from, origin, data: structuredClone(data)}));
  }
  const code = frame.srcdoc.split('<script>')[1].split('</script>')[0];
  let token;
  const page = new Stub();
  vm.runInNewContext(code, {
    document: Object.assign(new Stub(), {currentScript: new Stub()}),
    parent: {postMessage: msg => {token = msg.token; relay(msg);}},
    window: page, queueMicrotask, DOMException, MutationObserver: class {observe() {}}
  });
  return {page, frame, close, note, relay, token};
}

test('frame is opaque and offline, unsafe closing tags stay inert', () => {
  const risk = '</script><script>missing()</script>';
  const {page, frame, close} = mount({risk, ['__proto__']: 'safe'});
  assert.equal(page.localStorage.getItem('__proto__'), 'safe');
  assert.equal(page.localStorage.risk, risk);
  assert.equal(frame.attributes.sandbox, 'allow-scripts allow-downloads');
  assert.match(frame.srcdoc, /connect-src 'none'/);
  assert.match(frame.srcdoc, /form-action 'none'/);
  assert.ok(!frame.srcdoc.includes(risk));
  assert.ok(!runner.includes('</script>'));
  close();
});

test('storage syncs one full string dictionary per turn, session is ephemeral', async () => {
  const writes = [];
  const {page, close} = mount({id: '1'}, v => writes.push(structuredClone(v)));
  const s = page.localStorage;
  s.count = 3;
  s.setItem('__proto__', 'safe');
  s.setItem('length', 7);
  page.sessionStorage.name = 'session';
  assert.equal(s.key(0), 'id');
  assert.equal(s.length, 4);
  assert.equal(s.getItem('length'), '7');
  assert.equal(s.getItem('absent'), null);
  assert.equal(s.__proto__, 'safe');
  assert.deepEqual(Object.keys(s), ['id','count','__proto__','length']);
  delete s.id;
  await tick();
  assert.deepEqual(writes, [{count:'3', ['__proto__']:'safe', length:'7'}]);
  s.clear();
  await tick();
  assert.deepEqual(writes[1], {});
  await close();
});

test('unrelated sources, malformed data and stale frames cannot update storage', async () => {
  let writes = 0;
  const {token, relay, close, note} = mount({}, () => writes++);
  const valid = {token, type:'save', state:{foo:'bar'}};
  relay(valid, {});
  relay(valid, undefined, 'https://host.example');
  relay({...valid, token: 'wrong'});
  relay({...valid, state: {foo: []}});
  assert.equal(note.hidden, false);
  await tick();
  assert.equal(writes, 0);
  relay(valid);
  await close();
  relay(valid);
  await tick();
  assert.equal(writes, 1);
});

test('out-of-quota setItem is atomic and invokes an alert', async () => {
  const {page, close, note} = mount({id:'1'});
  assert.throws(() => page.localStorage.setItem('id', 'x'.repeat(1048576)), {name:'QuotaExceededError'});
  assert.equal(page.localStorage.id, '1');
  assert.equal(note.hidden, false);
  await close();
});

test('async saves are serialized and coalesced, disk failure is surfaced', async () => {
  const history = [];
  let resolve;
  const {page, close, note} = mount({}, s => {
    history.push(s.key);
    if (history.length === 1) return new Promise(done => resolve = done);
    throw Error('disk');
  });
  for (const k of ['1','2','3']) {
    page.localStorage.setItem('key', k);
    await tick();
  }
  assert.deepEqual(history, ['1']);
  resolve();
  await tick();
  assert.deepEqual(history, ['1', '3']);
  assert.equal(note.hidden, false);
  assert.equal(await close(), false);
});
