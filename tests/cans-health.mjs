import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import commands from '../docs/apps/cans/command-builder.js';
import health from '../docs/apps/cans/health.js';

// Replace I/O in the same interpreter before executing the generated Python.
// No installer, media backend, shell subprocesses or actual sockets are used.
const setup = String.raw`
import os, sys, json, io, runpy, urllib.request, shutil
from importlib import metadata
from types import SimpleNamespace
def block(event, args):
    if event in ("socket.connect", "socket.getaddrinfo", "subprocess.Popen", "os.system"):
        raise AssertionError("forbidden I/O: " + event)
sys.addaudithook(block)
case = os.environ["MOCK_CASE"]
versions = {"yt-dlp":"2025.12.01", "yt-dlp-ejs":"0.7.1", "yt-dlp-apple-webkit-jsi":"2.1"}
if case == "missing":
    versions = {}
if case == "mismatch":
    versions["yt-dlp-ejs"] = "0.8.0"
if case == "exact":
    versions["yt-dlp-ejs"] = "0.9.0"
def version(name):
    if name not in versions:
        raise metadata.PackageNotFoundError(name)
    return versions[name]
def requirements(name):
    assert name == "yt-dlp"
    if case == "bad":
        return ["yt-dlp-ejs not_a_version"]
    if case == "exact":
        return ["yt-dlp-ejs==0.9.0; extra == 'pin'", "yt-dlp-ejs==0.9.0; extra == 'default'"]
    if version(name) == "2027.1.1":
        return ["yt-dlp-ejs>=0.9,<1; extra == 'default'"]
    return ["yt_dlp_ejs>=0.7,<0.8; extra == 'default'", "yt-dlp-ejs==0.7.5; extra == 'pin'"]
metadata.version = version
metadata.requires = requirements
shutil.which = lambda name: None
def mock_index(url, timeout):
    assert url == "https://pypi.org/pypi/yt-dlp/json" and timeout <= 20
    print("MOCK INDEX")
    if case == "offline":
        raise OSError("offline")
    rows = ["yt-dlp-ejs>=0.9,<1; extra == 'default'"]
    if case == "exact":
        rows = requirements("yt-dlp")
    if case == "unsafe":
        rows = ["yt-dlp-ejs @ https://example.invalid/file"]
    if case == "ambiguous":
        rows *= 2
    if case == "noRange":
        rows = ["yt-dlp-ejs"]
    info = {"version": "2027.1.1", "requires_dist":rows,
            "requires_python":">=99" if case == "oldPython" else ">=3.10"}
    response = io.BytesIO(json.dumps({"info":info}).encode())
    response.geturl = lambda: url
    return response
urllib.request.urlopen = mock_index
def mock_pip(name, run_name, alter_sys):
    assert name == "pip" and run_name == "__main__"
    assert all(p and os.path.realpath(p) != os.getcwd() for p in sys.path)
    print("MOCK PIP",json.dumps(sys.argv))
    if case == "pipFailure":
        sys.exit(1)
    if case != "stale":
        versions.update({"yt-dlp":"2027.1.1", "yt-dlp-ejs":"0.9.3", "yt-dlp-apple-webkit-jsi":"2.3"})
        if case == "exact":
            versions["yt-dlp-ejs"] = "0.9.0"
    sys.exit(0)
runpy.run_module = mock_pip
class Media:
    def __init__(self, args): pass
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def download(self, links):
        print("MOCK BATCH")
        return 0
sys.modules["yt_dlp"] = SimpleNamespace(parse_options=lambda args:SimpleNamespace(ydl_opts=args),YoutubeDL=Media)
`;
function run(t, mode, scenario = 'good', input = '') {
  const home = mkdtempSync(join(tmpdir(), 'cans-check-'));
  t.after(() => rmSync(home, {recursive:true, force:true}));
  const command = mode === 'batch' ?
    commands.build('https://example.org/mock', 'MP3', false, false) : health.command(mode);
  assert.ok(!command.includes('\n'));
  // shlex parses the literal a-Shell command. The host never evaluates it.
  const harness = setup + `
import shlex
args = shlex.split(os.environ["MOCK_CMD"])
assert args[:2] == ["python3", "-c"]
sys.argv = ["-c"] + args[3:]
exec(args[2])
`;
  const result = spawnSync('python3', ['-c', harness], {
    cwd:home, encoding:'utf-8', input, timeout:6000,
    env:{...process.env, HOME:home, MOCK_CASE:scenario, MOCK_CMD:command}
  });
  assert.ifError(result.error);
  return {status:result.status, out:result.stdout + result.stderr};
}

test('check uses the installed default EJS range and distinguishes bundled FFmpeg from a missing program', t => {
  const {status, out} = run(t, 'check');
  assert.equal(status,0,out);
  assert.match(out, /EJS 0.7.1 matches <0.8,>=0.7/);
  assert.match(out, /Apple WebKit plugin 2.1/);
  assert.match(out, /FFmpeg check built-in/);
  assert.doesNotMatch(out,/MOCK|UPDATE/);
  assert.equal(health.command('ffmpeg'), 'ffmpeg -version');
  assert.throws(() => health.command('unknown'));
});

test('new local and player batches include a read-only preflight. Missing or mismatched metadata never blocks them', t => {
  for (const scenario of ['missing','mismatch','bad']) {
    const {status,out} = run(t, 'batch', scenario);
    assert.equal(status,0,out);
    assert.match(out, scenario === 'mismatch' ? /EJS 0.8.0 needs/ : /compatibility unknown/);
    assert.match(out,/MOCK BATCH/);
    assert.doesNotMatch(out,/MOCK INDEX|MOCK PIP|UPDATE/);
  }
  for (const destination of ['local','external']) {
    const script = commands.script('https://example.org/mock', 'MP3',false,false, new Map(), destination);
    assert.match(script,/Cans local check/);
    assert.doesNotMatch(script,/urlopen|run_module|UPDATE|pypi.org/);
  }
});

test('updater cannot contact the package index or pip without explicit confirmation', t => {
  for (const input of ['', '\n', 'yes\n', 'update\n']) {
    const {status,out} = run(t,'update','good',input);
    assert.equal(status,0,out);
    assert.match(out,/cancelled/);
    assert.doesNotMatch(out,/MOCK/);
  }
});

test('confirmed update pins a stable yt-dlp wheel and constrains EJS in the same call, then verifies installed packages', t => {
  const {status,out} = run(t,'update','missing','UPDATE\n');
  assert.equal(status,0,out);
  const calls = Array.from(out.matchAll(/MOCK PIP (.+)/g));
  assert.equal(calls.length,1,out);
  const args = JSON.parse(calls[0][1]);
  assert.deepEqual(args.slice(-3), ['yt-dlp==2027.1.1','yt-dlp-ejs<1,>=0.9','yt-dlp-apple-webkit-jsi']);
  for (const expected of ['--only-binary=:all:', '--disable-pip-version-check','--no-deps','--no-input']) assert.ok(args.includes(expected));
  assert.match(out,/EJS 0.9.3 matches/);
  assert.match(out,/installed package versions verified/);
});

test('identical pin and default entries from separate extras resolve to one exact EJS pin', t => {
  const {status,out} = run(t,'update','exact','UPDATE\n');
  assert.equal(status,0,out);
  assert.match(out,/EJS 0.9.0 matches ==0.9.0/);
  assert.deepEqual(out.match(/yt-dlp-ejs==0\.9\.0/g), ['yt-dlp-ejs==0.9.0']);
  assert.match(out,/installed package versions verified/);
});

test('updater stops on unsafe metadata and does not claim success on failed or unverifiable installs', t => {
  for (const scenario of ['offline','unsafe','ambiguous','noRange','oldPython','pipFailure','stale']) {
    const {status,out} = run(t,'update',scenario,'UPDATE\n');
    assert.notEqual(status,0,out);
    if (!['pipFailure','stale'].includes(scenario)) assert.doesNotMatch(out,/MOCK PIP/);
    assert.doesNotMatch(out,/installed package versions verified/);
    assert.doesNotMatch(out,/Traceback/);
  }
});

test('seven-day reminder is due on first use, stale dates, clock rollback or damaged storage', () => {
  const now = 1900000000000, week = 7*86400000;
  for (const last of [0,null,'oops',now+1,now-week]) assert.equal(health.reminder(last, now).due,true);
  assert.deepEqual(health.reminder(String(now-week+1),now), {due:false, next:now+1});
});
