import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import cans from '../docs/apps/cans/command-builder.js';

// Simulate pickFolder by launching the generated command in the selected directory.
const stub = `
from pathlib import Path
from types import SimpleNamespace
def parse_options(args):
    print("downloader called")
    assert "--no-overwrites" in args and "--windows-filenames" in args
    assert args[args.index("--audio-format")+1] == "mp3"
    paths = [args[i+1] for i, arg in enumerate(args) if arg == "-P"]
    target, = [Path(p) for p in paths if not p.startswith("temp:")]
    stage, = [Path(p[5:]) for p in paths if p.startswith("temp:")]
    assert target.is_absolute() and stage.is_absolute()
    assert target != stage and target not in stage.parents
    return SimpleNamespace(ydl_opts=target)
class YoutubeDL:
    def __init__(self, target): self.target = target
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def download(self, urls):
        track = urls[0].split("/")[-1]
        if track == "blocked": return 1
        (self.target / (track + ".mp3")).write_text("audio")
        return 0
`;
const external = (url, format='MP3') => [url, format, false, false, new Map(), 'external'];
const link = 'https://example.org/track';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cans-external-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const home = join(dir, 'home'), docs = join(home, 'Documents');
  const player = join(dir, "JJ's Player", 'My Music'), modules = join(dir, 'modules');
  for (const path of [docs, player, modules]) mkdirSync(path, {recursive:true});
  writeFileSync(join(modules, 'yt_dlp.py'), stub);
  const run = (cmd, cwd=player, input='y\n') => spawnSync('sh', ['-c', cmd], {
    cwd, input, encoding:'utf8', timeout:6000,
    env:{...process.env, HOME:home, PYTHONPATH:modules, PYTHONDONTWRITEBYTECODE:'1'}
  });
  return {home, docs, player, run};
}

test('both Cans MP3 commands and saved scripts target the exact player folder', t => {
  const {docs, player, run} = fixture(t);
  const command = cans.build(...external(link));
  assert.ok(!command.includes('\n'));
  const script = join(docs, 'batch.sh');
  writeFileSync(script, cans.script(...external(link + '2')));
  for (const cmd of [command, 'sh "$HOME/Documents/batch.sh"']) {
    const result = run(cmd);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
  assert.deepEqual(readdirSync(player).sort(), ['track.mp3', 'track2.mp3']);
});

test('cancel, EOF and a-Shell home never start a player download', t => {
  const {home, docs, player, run} = fixture(t);
  const command = cans.build(...external(link));
  for (const [cwd, input] of [[player,'n\n'], [player,''], [home,'y\n'], [docs,'y\n']]) {
    const result = run(command, cwd, input);
    assert.ifError(result.error);
    assert.doesNotMatch(result.stdout, /downloader called/);
  }
  assert.deepEqual(readdirSync(player), []);
});

test('unresolved player links stay in CRATE while later MP3s reach the player', t => {
  const {docs, player, run} = fixture(t);
  const blocked = 'https://example.org/blocked';
  const result = run(cans.build(...external(blocked + '\n' + link)));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.deepEqual(readdirSync(player), ['track.mp3']);
  const folder = join(docs, 'CRATE', 'MP3');
  const files = readdirSync(folder);
  assert.equal(files.length, 1);
  assert.match(files[0], /^Cans-retry-MP3-.*\.txt$/);
  assert.equal(readFileSync(join(folder, files[0]), 'utf8').trim(), blocked);
});

test('the external player is MP3-only', () => {
  for (const format of ['WAV','VIDEO','VIDAUD']) {
    assert.throws(() => cans.build(...external(link, format)));
    assert.throws(() => cans.script(...external(link, format)));
  }
});
