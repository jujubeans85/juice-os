import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import cans from '../docs/apps/cans/command-builder.js';

// Exercise the actual Scanner writer, including its spreadsheet-safe quoting and BOM.
const html = readFileSync(new URL('../docs/apps/scan/index.html', import.meta.url), 'utf8');
const script = html.match(/<script data-component="track-core\.js">([\s\S]*?)<\/script>/)[1];
const scanner = vm.runInNewContext(script + '\nTrackCore', { URL });
const youtube = 'https://www.youtube.com/watch?v=abcdefghijk';
const soundcloud = 'https://soundcloud.com/example/recording';
const searches = ['https://www.youtube.com/results?search_query=demo', 'https://soundcloud.com/search/sounds?q=demo'];

test('96 unmatched Scanner rows cannot become 192 downloads', () => {
  const rows = Array.from({ length: 96 }, (_, i) => ({ artist: 'Example', title: 'Track ' + i }));
  const csv = scanner.toCSV(rows);
  assert.equal(csv.match(/https:/g).length, 192);
  assert.throws(() => cans.csv(csv), /No recording links.*Juice Scanner/);
});

test('full CSV takes recording columns in play order and ignores URLs in OCR and credits', () => {
  const rows = [
    { title: 'A, "test"', artist: 'Example', raw: 'https://example.org/a\r\nline, "quoted"', soundcloud },
    { title: 'Next', artist: 'https://example.org/b', source: 'https://example.org/c', youtube },
    { title: 'Repeat', soundcloud, youtube },
    { title: 'Unmatched', raw: 'https://www.youtube.com/watch?v=98765432101' }
  ];
  assert.deepEqual(cans.csv(scanner.toCSV(rows)), [soundcloud, youtube]);
  assert.deepEqual(cans.csv(scanner.linksCSV(rows)), [soundcloud, youtube]);
});

test('reordered columns and search pages copied into recording cells stay safe', () => {
  const header = '\uFEFF"soundcloud_url","raw","youtube_url"\n';
  const invalid = searches[1] + ',https://example.org/raw,' + searches[0] + '\n';
  assert.throws(() => cans.csv(header + invalid), /No recording links/);
  assert.deepEqual(cans.csv(header + invalid + soundcloud + ',,' + youtube), [youtube, soundcloud]);
  assert.throws(() => cans.csv('youtube_search_url,raw\n' + searches[0] + ',' + soundcloud), /No recording links/);
});

test('private and embedded SoundCloud recording links survive import', () => {
  const rows = [
    { title: 'One', soundcloud: soundcloud + '/s-example' },
    { title: 'Two', soundcloud: soundcloud + '?secret_token=s-example' },
    { title: 'Three', soundcloud: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F12345' }
  ];
  assert.deepEqual(cans.csv(scanner.toCSV(rows)), rows.map(row => row.soundcloud));
});

test('ordinary CSV, tab lists and existing error handling still work', () => {
  assert.deepEqual(cans.csv('name,url\n"one, two",https://example.org/a?si=abc\n\thttps://example.org/b'), ['https://example.org/a', 'https://example.org/b']);
  assert.throws(() => cans.csv('title,url\n"unfinished'), /unfinished quoted/);
  assert.throws(() => cans.csv('title,url\nEmpty,'), /No web links/);
  assert.throws(() => cans.csv('x'.repeat(2000001)), /2 MB/);
  assert.throws(() => cans.csv('https://example.org/a\n'.repeat(201)), /200 links/);
});
