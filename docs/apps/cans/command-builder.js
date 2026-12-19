/* Cans batch command builder. Media downloads run in a-Shell, not the browser. */
(function (root) {
  'use strict';
  const MAX_URLS = 200;
  function cleanUrl(value) {
    const raw = String(value || '').trim();
    if (!raw || /[\x00-\x20\x7f]/.test(raw)) throw new Error('Use a complete web link, without spaces.');
    let url;
    try { url = new URL(raw); } catch { throw new Error('Use a complete https:// or http:// link.'); }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      throw new Error('Use a public HTTP or HTTPS link without a login.');
    // Keep functional query parameters (video IDs, playlists, signatures and timestamps).
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(key) || ['si', 'fbclid', 'igsh', 'igshid'].includes(key)) url.searchParams.delete(key);
    }
    return url.href;
  }
  function quote(value) { return "'" + String(value).replace(/'/g, "'\"'\"'") + "'"; }
  function normalizeBatch(text) {
    // Recover encoded line breaks only at a boundary before a new web address.
    const lines = String(text)
      .replace(/(?:%(?:25)?0d)?%(?:25)?0a(?=[ \t]*https?:\/\/)|%(?:25)?0d(?=[ \t]*https?:\/\/)/gi, '\n')
      .replace(/[\u2028\u2029]/g, '\n');
    // Some rich-text targets copy the visual wrap after watch? or v=.
    return lines.replace(/(https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?)[ \t]*(?:\r?\n[ \t]*)+(?=v=)/gi, '$1')
      .replace(/(youtube\.com\/watch\?v=)[ \t]*(?:\r?\n[ \t]*)+(?=[\w-]{11}(?:\s|&|$))/gi, '$1');
  }
  function inspect(text) {
    const result = { urls: [], errors: [], count: 0, duplicates: 0 };
    const seen = new Set();
    normalizeBatch(text).split(/\r\n?|\n/).forEach((line, index) => {
      if (!line.trim()) return;
      result.count++;
      try {
        const cleaned = cleanUrl(line);
        if (seen.has(cleaned)) result.duplicates++;
        else { seen.add(cleaned); result.urls.push(cleaned); }
      } catch (error) { result.errors.push(`Line ${index + 1}: ${error.message}`); }
    });
    if (result.count > MAX_URLS) result.errors.unshift(`Use up to ${MAX_URLS} links per batch (${result.count} pasted). Split this list into smaller batches.`);
    return result;
  }
  function urls(text) {
    const result = inspect(text);
    if (!result.count) throw new Error('Paste at least one link.');
    if (result.errors.length) throw new Error(result.errors.join('\n'));
    return result.urls;
  }
  function build(text, format = 'MP3', playlist = false) {
    return buildURLs(urls(text), format, playlist);
  }
  function buildURLs(links, format = 'MP3', playlist = false) {
    const modes = {
      MP3: ['-x', '--audio-format', 'mp3', '--audio-quality', '0'],
      WAV: ['-x', '--audio-format', 'wav'],
      VIDEO: ['--merge-output-format', 'mp4'],
      VIDAUD: ['--write-thumbnail', '--embed-metadata', '--merge-output-format', 'mp4']
    };
    if (!Object.hasOwn(modes, format)) throw new Error('Choose a supported format.');
    const folder = format === 'VIDAUD' ? 'VIDEO' : format;
    const selectors = folder === 'VIDEO'
      ? ['bv*+ba/b', 'b[ext=mp4]/b/bv[ext=mp4]+ba[ext=m4a]/bv+ba']
      : ['ba/b', 'ba[ext=m4a]/ba[ext!=webm]/b/ba'];
    const args = ['--check-formats', '--no-abort-on-error', '--continue', '--retries', '3',
      '--fragment-retries', '3', '--no-overwrites', playlist ? '--yes-playlist' : '--no-playlist',
      ...modes[format], '-o', '%(title)s [%(id)s].%(ext)s'];
    // a-Shell cannot rely on subprocesses. Keep the entire paste on one line.
    const runner = String.raw`import sys, uuid, tempfile, yt_dlp
from pathlib import Path
folder = Path.home() / "Documents" / "CRATE" / "${folder}"
folder.mkdir(parents=True, exist_ok=True)
retry = folder / ("Cans-retry-${format}-" + uuid.uuid4().hex[:10] + ".txt")
args = ${JSON.stringify(args)} + ["-P", str(folder)]
failed = []
with tempfile.TemporaryDirectory() as tmp:
    archive = str(Path(tmp) / "done.txt")
    for url in sys.argv[1:]:
        for attempt, selector in enumerate(${JSON.stringify(selectors)}):
            if attempt:
                print("Cans: trying an alternative format")
            try:
                opts = yt_dlp.parse_options(args + ["--download-archive", archive, "-f", selector, "--", url])
                with yt_dlp.YoutubeDL(opts.ydl_opts) as ydl:
                    if ydl.download([url]) == 0:
                        break
            except Exception as err:
                print("Cans:", err)
        else:
            failed.append(url)
            with retry.open("a", encoding="utf-8") as out:
                print(url, file=out)
            print("Retry list:", retry)
print("Cans:", len(sys.argv)-1-len(failed), "completed,", len(failed), "failed")
if failed:
    print("Import in Cans:", retry)
    sys.exit(1)`;
    return 'python3 -c ' + quote('exec(' + JSON.stringify(runner) + ')') + ' ' + links.map(quote).join(' ');
  }
  function script(text, format = 'MP3', playlist = false) {
    const command = build(text, format, playlist);
    return `#!/bin/sh\n# Cans: ${urls(text).length} URLs, ${format}. Run in a-Shell with yt-dlp and ffmpeg installed.\n# Downloads continue past unavailable items; review any errors in a-Shell.\n# Existing files are not overwritten.\n${command}\n`;
  }
  // Scanner writes canonical recording links. Search pages and OCR text are never inputs.
  function scannerRecording(value, platform) {
    if (!value || /[\s\\]|%(?:25)?0[ad]/i.test(value)) return false;
    let url;
    try { url = new URL(value); } catch { return false; }
    if (url.username || url.password || url.port || !/^https?:$/.test(url.protocol)) return false;
    const { hostname, pathname, searchParams } = url;
    if (platform === 'youtube_url') {
      if (hostname === 'youtu.be') return /^\/[\w-]{11}$/.test(pathname);
      return /^(?:(?:www|m|music)\.)?youtube\.com$/.test(hostname) &&
        pathname === '/watch' && /^[\w-]{11}$/.test(searchParams.get('v') || '');
    }
    if (hostname === 'w.soundcloud.com') {
      return pathname === '/player/' &&
        /^https:\/\/api\.soundcloud\.com\/tracks\/\d+(?:\?secret_token=s-[\w-]+)?$/.test(searchParams.get('url') || '');
    }
    return /^(?:(?:www|m)\.)?soundcloud\.com$/.test(hostname) &&
      /^\/(?!search\/)[\w-]+\/[\w-]+(?:\/s-[\w-]+)?$/i.test(pathname);
  }
  function csv(text) {
    if (text.length > 2000000) throw new Error('Use a CSV smaller than 2 MB.');
    const found = [];
    let row = [], field = '', quoted = false, scannerColumns;
    function finishRow() {
      row.push(field.trim()); field = '';
      if (scannerColumns === undefined && row.some(Boolean)) {
        const header = row.map(cell => cell.toLowerCase());
        const columns = ['youtube_url', 'soundcloud_url'];
        const scanner = columns.every(name => header.includes(name)) ||
          header.includes('youtube_search_url') || header.includes('soundcloud_search_url');
        scannerColumns = scanner ? columns.map(name => [name, header.indexOf(name)]) : null;
      }
      if (scannerColumns) {
        for (const [name, index] of scannerColumns) {
          if (scannerRecording(row[index], name)) found.push(row[index]);
        }
      } else {
        for (const value of row) if (/^https?:\/\//i.test(value)) found.push(value);
      }
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && (c === ',' || c === '\t')) { row.push(field.trim()); field = ''; }
      else if (!quoted && (c === '\r' || c === '\n')) {
        finishRow();
        if (c === '\r' && text[i + 1] === '\n') i++;
      } else field += c;
    }
    if (quoted) throw new Error('CSV contains an unfinished quoted field.');
    finishRow();
    if (scannerColumns && !found.length) throw new Error('No recording links in this tracklist. Confirm matches in Juice Scanner, then export again.');
    if (!found.length) throw new Error('No web links found in the CSV.');
    return urls(found.join('\n'));
  }
  const api = { MAX_URLS, normalizeBatch, cleanUrl, quote, inspect, urls, build, buildURLs, script, csv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CansCommands = api;
})(globalThis);


