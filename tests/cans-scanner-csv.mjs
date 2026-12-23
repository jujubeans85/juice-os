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
  assert.deepEqual(cans.csv(csv), []);
  assert.deepEqual(cans.csvRows(csv), rows.map(row => ({...row, url:''})));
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
  assert.deepEqual(cans.csvRows(scanner.toCSV(rows)).map(row=>!!row.private), [true,true,false]);
  const marked = cans.csvRows('artist,title,visibility\nBand,Song,private\nDuo,Cut,unlisted\nSolo,Beat,public');
  assert.deepEqual(marked.map(row=>!!row.private), [true,true,false]);
});

test('ordinary CSV, tab lists and existing error handling still work', () => {
  assert.deepEqual(cans.csv('name,url\n"one, two",https://example.org/a?si=abc\n\thttps://example.org/b'), ['https://example.org/a', 'https://example.org/b']);
  assert.throws(() => cans.csv('title,url\n"unfinished'), /unfinished quoted/);
  assert.deepEqual(cans.csvRows('title,url\nEmpty,'), [{artist:'', title:'Empty', url:''}]);
  assert.throws(() => cans.csv('title,url\n,'), /No recording links/);
  assert.throws(() => cans.csv('x'.repeat(2000001)), /2 MB/);
  assert.throws(() => cans.csv('https://example.org/a\n'.repeat(201)), /200 links/);
});

test('partial headers and quoted metadata retain gaps and order, with no source or raw text', () => {
  const csv = '\uFEFFartist,title,soundcloud_url,source,raw\r\n' +
    'Example,"Cut, ""Live""",,shot.jpg,' + youtube + '\r\n' +
    ',"Two",' + soundcloud + ',shot.jpg,\r\n' +
    '"Three\r\nPeople",Demo,,,';
  assert.deepEqual(cans.csvRows(csv), [
    {artist:'Example',title:'Cut, "Live"',url:''},
    {artist:'',title:'Two',url:soundcloud},
    {artist:'Three People',title:'Demo',url:''}
  ]);
  assert.deepEqual(cans.csv(csv), [soundcloud]);
  assert.deepEqual(cans.csvRows('Track Name\tArtist(s)\nTitle\tBand, Singer'),
    [{artist:'Band, Singer',title:'Title',url:''}]);
  assert.deepEqual(cans.csvRows('artist,title\nExample,Demo\nExample,Demo'),
    Array(2).fill({artist:'Example',title:'Demo',url:''}));
  assert.throws(() => cans.csvRows('artist,title\n' + 'Act,Track\n'.repeat(201)), /200/);
});

test('choose one recording in Scanner order, honour the selected service and keep legacy URL exports', () => {
  const first = {artist:'Actor',title:'Show',youtube,soundcloud,youtube_origin:'catalog',soundcloud_origin:'catalog'};
  const csv = scanner.toCSV([first, {...first,soundcloud_origin:'confirmed_online'}, {title:'No link'}]);
  assert.deepEqual(cans.csvRows(csv).map(r=>r.url), [youtube,soundcloud,'']);
  assert.deepEqual(cans.csv(csv), [youtube,soundcloud]);
  assert.ok(cans.isRecording(youtube,'youtube_url'));
  assert.ok(cans.isRecording(soundcloud,'soundcloud'));
  assert.ok(!cans.isRecording(youtube,'soundcloud_url'));
  assert.ok(!cans.isRecording(searches[0]));
});

test('search links, private terms and spreadsheet formulas cannot become a recording or a query', () => {
  const csv = scanner.toCSV([
    {artist:'@Name',title:'+Beat'},
    {artist:'=Alias',title:'One'},
    {artist:'=HYPERLINK("https://example.org","Secret")',title:'Two'},
    {artist:'Secret_token=example',title:'Three'},
    {artist:'https://example.org',title:'Four',raw:youtube}
  ]);
  assert.deepEqual(cans.csvRows(csv).map(r=>r.artist), ['@Name','=Alias','','','']);
  assert.equal(cans.csvRows(csv)[0].title,'+Beat');
  assert.deepEqual(cans.csv(searches.concat(youtube).join('\n')), [youtube]);
  assert.deepEqual(cans.csv('url\n' + searches.concat(soundcloud).join('\n')), [soundcloud]);
  assert.throws(() => cans.csvRows('artist,title,raw\n,,https://example.org/'), /No recording links/);
  assert.throws(() => cans.csvRows('url\n' + searches.join('\n')), /No recording links/);
});

test('pair only well-supported title/artist lines within each screenshot, with an unpaired preview', () => {
  const exemplars = [{artist:'Band, Singer',title:'Example',source:'page-1.png'}];
  const split = ['Night', '| Band', 'Dawn', '~ Singer', '| New', '@ Video • Trio']
    .map(title => ({source:'page-2.jpeg',title}));
  const csv = scanner.toCSV([...exemplars, ...split]);
  assert.deepEqual(cans.csvRows(csv).slice(1), [
    {artist:'Band',title:'Night',url:'',paired:true},
    {artist:'Singer',title:'Dawn',url:'',paired:true},
    {artist:'Trio',title:'New',url:'',paired:true}
  ]);
  assert.equal(cans.csvRows(csv,{pair:false}).length,7);
  assert.equal(cans.csvRows(scanner.toCSV(split)).length,6);
  assert.equal(cans.csvRows(scanner.toCSV([...exemplars,...split.slice(1)])).length,6);
  const linked = scanner.toCSV([...exemplars, {...split[0],youtube}, ...split.slice(1)]);
  assert.equal(cans.csvRows(linked).length,7);
  assert.equal(cans.csvRows(linked)[1].url,youtube);
  const separate = split.map((row,i)=>({...row,source:i<2?'left.png':'right.png'}));
  assert.equal(cans.csvRows(scanner.toCSV([...exemplars,...separate])).length,7);
});
