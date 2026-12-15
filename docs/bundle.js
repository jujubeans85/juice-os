/* Offline, non-executing packer for trusted static HTML and ordinary ZIP32 archives.
   No HTML is attached to a document. The runner applies its own policy on launch. */
(() => {
  'use strict';
  const MiB = 1024 * 1024, maxApp = 12 * MiB, maxArchive = 32 * MiB;
  const decoder = new TextDecoder('utf-8', {fatal: true});
  const encoder = new TextEncoder();
  const htmlPath = /\.html?$/i;
  const types = {
    jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
    ico:'image/x-icon',svg:'image/svg+xml',avif:'image/avif',bmp:'image/bmp',
    woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',
    mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',
    mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',vtt:'text/vtt'
  };
  function check(ok, msg = 'Damaged or unsupported ZIP.') {
    if (!ok) throw Error(msg);
  }
  function validPath(s) {
    check(s && s.length <= 1024 && !/[\\:\x00-\x1f]/.test(s) &&
      !s.split('/').some(n => !n || n === '.' || n === '..'), 'Unsafe or invalid path.');
    return s.normalize('NFC');
  }
  function add(map, path, entry) {
    const key = validPath(path);
    check(!map.has(key), 'Duplicate path in package.');
    if (!/(^|\/)(__MACOSX\/|\._|\.DS_Store$)/.test(key)) map.set(key, entry);
  }
  const crcTable = Uint32Array.from({length:256}, (_, n) => {
    for(let i=0; i<8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    let crc = -1;
    for(const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
    return (~crc) >>> 0;
  }
  async function inflate(raw, size) {
    let stream;
    try {stream = new DecompressionStream('deflate-raw');}
    catch {throw Error('Unzip in Files first. This viewer cannot decompress ZIPs.');}
    const reader = new Blob([raw]).stream().pipeThrough(stream).getReader();
    const data = new Uint8Array(size);
    let pos = 0;
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        check(pos + value.length <= size, 'ZIP expanded beyond its declared size.');
        data.set(value, pos);
        pos += value.length;
      }
      check(pos === size);
      return data;
    } finally {await reader.cancel().catch(() => {});}
  }
  async function unzip(file) {
    check(file.size <= maxArchive, 'ZIP exceeds 32 MiB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const u16 = i => view.getUint16(i, true), u32 = i => view.getUint32(i, true);
    let e = bytes.length - 22;
    while (e >= 0 && e >= bytes.length - 65557 &&
      !(u32(e) === 0x06054b50 && e + 22 + u16(e+20) === bytes.length)) e--;
    check(e >= 0 && e >= bytes.length - 65557 && !u32(e+4) && u16(e+8) === u16(e+10));
    const count = u16(e+10), origin = u32(e+16), out = new Map(), ranges = [];
    check(count <= 512 && origin + u32(e+12) === e, 'Use an ordinary single ZIP with up to 512 entries.');
    let p = origin, expanded = 0;
    for (let i=0; i<count; i++) {
      check(p+46 <= e && u32(p) === 0x02014b50 && !u16(p+34));
      const flags = u16(p+8), method = u16(p+10), crc = u32(p+16);
      const compressed = u32(p+20), size = u32(p+24), n = u16(p+28), start = u32(p+42);
      check(!(flags & 0x2041), 'Encrypted ZIP. Unlock it in Files first.');
      check((method === 0 || method === 8) && (method || size === compressed), 'Unsupported ZIP compression.');
      check((expanded += size) <= maxArchive, 'Expanded ZIP exceeds 32 MiB.');
      check(start + 30 <= origin && u32(start) === 0x04034b50 && u16(start+6) === flags &&
        u16(start+8) === method && u16(start+26) === n);
      if (!(flags & 8)) check(u32(start+14) === crc && u32(start+18) === compressed && u32(start+22) === size);
      const a = start + 30 + n + u16(start+28), b = a + compressed;
      check(b <= origin && !ranges.some(([lo, hi]) => start < hi && b > lo));
      ranges.push([start,b]);
      const name = decoder.decode(bytes.subarray(p+46,p+46+n));
      check(name === decoder.decode(bytes.subarray(start+30,start+30+n)));
      check(((u32(p+38) >>> 16) & 0xf000) !== 0xa000, 'ZIP shortcuts are unsupported.');
      p += 46 + n + u16(p+30) + u16(p+32);
      check(p <= e);
      if (name.endsWith('/')) {validPath(name.slice(0,-1));continue;}
      add(out, name, {size, async read() {
        const raw = bytes.subarray(a,b);
        const data = method === 8 ? await inflate(raw,size) : raw;
        check(crc32(data) === crc, 'ZIP integrity check failed.');
        return data;
      }});
    }
    check(p === e);
    return out;
  }

  function base64(data) {
    let raw = '';
    for (let i=0; i<data.length; i+=8192) raw += String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(raw);
  }
  const sizeError = 'Compiled app exceeds 12 MiB.';
  async function rewrite(s, pattern, fn) {
    let pos=0, out='', count=0;
    for (const match of s.matchAll(pattern)) {
      check(++count <= 50000, 'Too many resources in one app.');
      out += s.slice(pos,match.index) + await fn(...match);
      check(out.length <= maxApp, sizeError);
      pos = match.index + match[0].length;
    }
    out += s.slice(pos);
    check(out.length <= maxApp, sizeError);
    return out;
  }
  function attr(tag, name) {
    return new RegExp('\\s'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i').exec(tag);
  }
  const val = m => (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
  function resolve(path, ref) {
    const parts = path.split('/'); parts.pop();
    for (const piece of decodeURIComponent(ref.split(/[?#]/)[0].replace(/&amp;/gi,'&')).split('/')) {
      if (!piece || piece === '.') continue;
      if (piece === '..') check(parts.pop(), 'Outside package.');
      else parts.push(piece);
    }
    return validPath(parts.join('/'));
  }
  async function compile(map, path) {
    const warnings = new Set(), cache = new Map();
    const warn = s => warnings.add(s);
    let inputSize=0, cacheSize=0;
    async function read(key) {
      const file = map.get(key);
      check(file.size <= maxApp && (inputSize += file.size) <= maxArchive, sizeError);
      return file.read();
    }
    const source = decoder.decode(await read(path));
    check(source.trim(), 'Empty HTML file.');
    function lookup(from, ref) {
      if (!ref || /^(?:data:|blob:|#)/i.test(ref)) return;
      if (/^(?:[\w+.-]+:|\/)/.test(ref)) {warn('Online or absolute links');return;}
      let key;
      try {key = resolve(from, ref);} catch {}
      if (key && map.has(key)) return key;
      warn('Missing local assets');
    }
    async function asset(from, ref) {
      const key = lookup(from,ref);
      if (!key) return ref;
      const type = types[key.split('.').pop().toLowerCase()];
      if (typeof type !== 'string') {warn('Unsupported assets');return ref;}
      if (!cache.has(key)) {
        const data = 'data:'+type+';base64,'+base64(await read(key));
        check((cacheSize += data.length) <= maxApp, sizeError);
        cache.set(key,data);
      }
      return cache.get(key) + (ref.match(/#[\w-]+$/)?.[0] || '');
    }
    function css(from, text) {
      if (/@import\s/i.test(text)) warn('CSS imports');
      return rewrite(text,/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi,
        async (full,a,b,c) => {
          const ref = a ?? b ?? c;
          const result = await asset(from,ref);
          return result === ref ? full : 'url('+result+')';
        });
    }
    function inspect(code) {
      if (/\b(?:fetch\s*\(|XMLHttpRequest\b|WebSocket\b|indexedDB\b|import\s*\(|new\s+(?:Shared)?Worker\b)/.test(code))
        warn('Fetch, storage or worker APIs');
    }
    if (/<base\s/i.test(source)) warn('Custom base paths');
    const pattern = /<!--[\s\S]*?-->|(<script\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)<\/script\s*>|(<style\b[^>]*>)([\s\S]*?)<\/style\s*>|<(link|img|video|audio|track|source|object|iframe|embed)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
    const html = await rewrite(source,pattern,async (full,script,code,style,sheet,rawTag) => {
      if (script) {
        const src = attr(script,'src');
        if (val(attr(script,'type')).toLowerCase() === 'module') {warn('ES modules');return full;}
        if (!src) {inspect(code);return full;}
        const key = lookup(path,val(src));
        if (!key) return full;
        const js = decoder.decode(await read(key));
        inspect(js);
        if (/\s(?:defer|async)\b/i.test(script)) warn('Script timing may differ');
        return script.replace(src[0],'') + js.replace(/<\/script/gi,'<\\/script') + '\n<\/script>';
      }
      if (style) return style + await css(path,sheet) + '</style>';
      if (!rawTag) return full;
      const tag = rawTag.toLowerCase();
      if (tag === 'link') {
        const rel = val(attr(full,'rel')).toLowerCase();
        if (rel.includes('modulepreload')) warn('ES modules');
        if (!rel.includes('stylesheet')) return full;
        const key = lookup(path,val(attr(full,'href')));
        if (!key) return full;
        const content = await css(key,decoder.decode(await read(key)));
        return '<style'+(attr(full,'media')?.[0] || '')+'>'+content.replace(/<\/style/gi,'<\\/style')+'</style>';
      }
      if (['object','iframe','embed'].includes(tag)) {warn('Embedded pages');return full;}
      if (attr(full,'srcset')) warn('Responsive image sets');
      for (const field of ['src','poster']) {
        const m = attr(full,field);
        if (!m) continue;
        const ref = val(m), data = await asset(path,ref);
        if (ref !== data) full = full.replace(m[0], ' '+field+'="'+data+'"');
      }
      return full;
    });
    check(encoder.encode(html).length <= maxApp, sizeError);
    const title = html.match(/<title\b[^>]*>([^<>]{1,100})<\/title\s*>/i)?.[1].trim();
    const fallback = /(^|\/)index\.html?$/i.test(path) && path.includes('/') ? path.split('/').at(-2) : path.split('/').at(-1).replace(htmlPath,'');
    const result = {name:(title || fallback).replace(/&amp;/gi,'&'), html, filename:path};
    if (warnings.size) result.warning = [...warnings].join(' · ') + '. Some features may need Folio or the original site.';
    return result;
  }

  window.bundleFiles = async function bundleFiles(files) {
    const result = [], groups = new Map(), selected = Array.from(files);
    let total = 0;
    if (selected.length > 512) return [{filename:'Selection', error:'Select at most 512 files.'}];
    const fail = (filename, e) => result.push({filename, error:e.message || 'Unsupported package.'});
    async function pack(map, name, loose) {
      const pages = [...map.keys()].filter(p => htmlPath.test(p));
      const indexes = pages.filter(p => /(^|\/)index\.html?$/i.test(p));
      const main = indexes.filter(p => !indexes.some(other => other !== p &&
          other.split('/').length < p.split('/').length && p.startsWith(other.slice(0,other.lastIndexOf('/')+1))));
      // Keep standalone exports that sit above the source folder, e.g. Perch.
      const standalone = pages.filter(p => !indexes.includes(p) && !main.some(m => p.startsWith(m.slice(0,m.lastIndexOf('/')+1))));
      const entries = !loose && main.length ? [...standalone,...main] : pages;
      if (!entries.length) {
        if (!loose) fail(name,Error('No HTML page found. Choose an HTML app or a ZIP containing index.html.'));
        return;
      }
      if (entries.length>32) return fail(name,Error('Too many HTML pages. Choose a smaller folder.'));
      let guardPack;
      // Read text entries even when the packer does not inline them (e.g. a module or second page).
      // The install screen independently checks the exact compiled bytes for each candidate.
      if (!loose || map.size>pages.length) {
        try {
          guardPack=await window.JuiceGuard.inventory(map,bytes=>decoder.decode(bytes));
        } catch(e) {return fail(name || 'Selection',e);}
      }
      for (const p of entries) {
        try {
          const entry = await compile(map,p);
          if(guardPack)entry.guardPack=guardPack;
          total += encoder.encode(entry.html).length;
          check(total <= maxArchive, 'Selection exceeds 32 MiB. Import fewer apps at once.');
          if (entries.length === 1 && /\.zip$/i.test(name)) {
            entry.filename = name;
            if (entry.name.toLowerCase() === 'index') entry.name = name.replace(/\.zip$/i,'');
          }
          result.push(entry);
        } catch (e) {fail(name && entries.length === 1 ? name : p,e);}
        if (total > maxArchive) break;
      }
    }
    for (const f of selected) {
      const path = f.webkitRelativePath || f.name;
      const root = path.includes('/') ? path.split('/')[0] : '';
      // Inside an app folder, a nested ZIP is an opaque attachment, as it is in a ZIP app.
      if (/\.zip$/i.test(path) && !(root && selected.some(v=>
          v.webkitRelativePath?.startsWith(root+'/') && htmlPath.test(v.webkitRelativePath)))) {
        try {await pack(await unzip(f),path,false);} catch(e) {fail(path,e);}
        continue;
      }
      if (!groups.has(root)) groups.set(root,new Map());
      const group = groups.get(root);
      if (!group) continue;
      try {
        add(group,path,{size:f.size,read:async () => new Uint8Array(await f.arrayBuffer())});
      } catch (e) {groups.set(root,null);fail(path,e);}
    }
    for (const [root,group] of groups) if(group) await pack(group,root,!root);
    if(!result.length && selected.length) fail(selected[0].name, Error('Choose an HTML file with its supporting files.'));
    return result;
  };
})();
