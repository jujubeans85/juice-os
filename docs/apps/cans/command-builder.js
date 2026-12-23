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
  // pickFolder grants a-Shell access to the chosen directory. No device path
  // crosses the clipboard, and the browser never needs to see its contents.
  const playerSetup = String.raw`import os, sys
# Keep removable media out of the Python module search path.
sys.path[:] = [p for p in sys.path if p and os.path.realpath(p) != os.getcwd()]
from pathlib import Path
import tempfile
folder = Path.cwd().resolve()
home = Path.home().resolve()
if folder == home or home in folder.parents or folder == folder.parent:
    sys.exit("Cans: run pickFolder and choose the music folder on your player first.")
print("MP3 destination:", str(folder))
try:
    if input("Save MP3s here? [y/N] ").strip().lower() not in ("y", "yes"):
        sys.exit("Cans: cancelled.")
except (EOFError, KeyboardInterrupt):
    sys.exit("Cans: cancelled.")
try:
    selected = folder.stat()
    with tempfile.NamedTemporaryFile(dir=folder, prefix=".cans-") as probe:
        probe.write(b"MP3")
        probe.flush()
except OSError as err:
    sys.exit("Cans: cannot write to this folder. Check the player and run pickFolder again. " + str(err))
def check_player():
    try:
        if os.path.samestat(selected, folder.stat()) and os.access(folder, os.W_OK):
            return
    except OSError:
        pass
    sys.exit("Cans: player unavailable. Reconnect it, run pickFolder and repeat the batch.")
`;
  function build(text, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local') {
    return buildURLs(urls(text), format, playlist, auto, credits, destination);
  }
  function buildURLs(links, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local') {
    const modes = {
      MP3: ['-x', '--audio-format', 'mp3', '--audio-quality', '0'],
      WAV: ['-x', '--audio-format', 'wav'],
      VIDEO: ['--merge-output-format', 'mp4'],
      VIDAUD: ['--write-thumbnail', '--embed-metadata', '--merge-output-format', 'mp4']
    };
    if (!Object.hasOwn(modes, format)) throw new Error('Choose a supported format.');
    const player = destination === 'external';
    if (destination !== 'local' && (!player || format !== 'MP3')) throw new Error('Choose MP3 for an external player.');
    const folder = format === 'VIDAUD' ? 'VIDEO' : format;
    const selectors = folder === 'VIDEO'
      ? ['bv*+ba/b', 'b[ext=mp4]/b/bv[ext=mp4]+ba[ext=m4a]/bv+ba']
      : ['ba/b', 'ba[ext=m4a]/ba[ext!=webm]/b/ba'];
    const args = ['--check-formats', '--no-abort-on-error', '--continue', '--retries', '3',
      '--fragment-retries', '3', '--no-overwrites', playlist ? '--yes-playlist' : '--no-playlist',
      ...modes[format], '-o', '%(title)s [%(id)s].%(ext)s'];
    // a-Shell cannot rely on subprocesses. Keep the entire paste on one line.
    if (auto && !root.JuiceFind && typeof require === 'function') require('./find-recordings.js');
    const hints = links.map(url => credits.get(url) || ['', '']);
    const payload = btoa(Array.from(new TextEncoder().encode(JSON.stringify(hints)), b => String.fromCharCode(b)).join(''));
    const runner = String.raw`${player ? playerSetup : ''}import sys, uuid, tempfile, yt_dlp
from pathlib import Path
crate = Path.home() / "Documents" / "CRATE" / "${folder}"
crate.mkdir(parents=True, exist_ok=True)
${player ? '' : 'folder = crate'}
retry = crate / ("Cans-retry-${format}-" + uuid.uuid4().hex[:10] + ".txt")
args = ${JSON.stringify(args)} + ["-P", str(folder)]
import re, unicodedata, json, base64
from urllib.parse import urlsplit, parse_qs
hints = json.loads(base64.b64decode(sys.argv[1]))
urls = sys.argv[2:]
failed = []
recovered = 0
def download(url):
    for attempt, selector in enumerate(${JSON.stringify(selectors)}):
        ${player ? 'check_player()' : ''}
        if attempt:
            print("Cans: trying an alternative format")
        try:
            opts = yt_dlp.parse_options(args + ["--download-archive", archive, "-f", selector, "--", url])
            with yt_dlp.YoutubeDL(opts.ydl_opts) as ydl:
                result = ydl.download([url])
                ${player ? 'check_player()' : ''}
                if result == 0:
                    return True
        except Exception as err:
            print("Cans:", err)
    return False
${auto && !playlist ? root.JuiceFind.matching + String.raw`
def key(url):
    u = urlsplit(url)
    if u.hostname in ("youtube.com","www.youtube.com","music.youtube.com","m.youtube.com","youtu.be"):
        vid = u.path[1:] if u.hostname == "youtu.be" else parse_qs(u.query).get("v",[""])[0]
        if re.fullmatch(r"[a-zA-Z0-9_-]{11}",vid):
            return "yt:"+vid
    if u.hostname in ("soundcloud.com","www.soundcloud.com","m.soundcloud.com") and direct("https://soundcloud.com"+u.path):
        return "sc:"+u.path.lower()
seen = {key(u) for u in urls}
def alternatives(url,hint):
    if not key(url) or re.search(r"secret_token|/s-|[?&](?:token|signature)=",url,re.I): return
    artist,title = hint
    duration = None
    settings = dict(quiet=True, noplaylist=True, socket_timeout=10, retries=1, extractor_retries=1, ignore_no_formats_error=True)
    if not (artist and title):
        with yt_dlp.YoutubeDL(settings) as ydl:
            info = ydl.extract_info(url,download=False) or {}
        if info.get("availability") in ("private","unlisted","needs_auth","subscriber_only","premium_only") or info.get("entries") or info.get("is_live"): return
        duration = info.get("duration")
        artist = info.get("artist") or ""
        title = info.get("track") or info.get("title") or ""
        parts = re.split(r"\s+[-–—]\s+",title,maxsplit=1)
        if len(parts)==2 and (not artist or norm(artist)==norm(parts[0])):
            artist,title = parts
        if not artist: artist = re.sub(r" - Topic$","",info.get("channel") or info.get("uploader") or "")
    a = norm(artist)
    t = re.sub(r"\s*[\[(]official (?:music )?(?:audio|video)[\])]$","",norm(title)).strip()
    if not a or not t or len(a+t)>240 or re.search(r"https?://|secret_token=|www\.",a+t): return
    print("Cans: searching for",a,"-",t)
    for provider in ("ytsearch5:", "scsearch5:"):
        if provider.startswith("sc") and "--merge-output-format" in args: continue
        try:
            with yt_dlp.YoutubeDL(dict(settings,extract_flat=provider.startswith("yt"),ignoreerrors=True,noplaylist=False,playlistend=5)) as ydl:
                results = ydl.extract_info(provider+a+" "+t,download=False)
                for entry in results.get("entries",[]):
                    candidate = match(entry,a,t,provider.startswith("yt"),alternate=True)
                    if not candidate or not key(candidate) or key(candidate) in seen: continue
                    if duration and entry.get("duration") and abs(duration-entry["duration"])>8: continue
                    seen.add(key(candidate))
                    yield candidate
                    break
        except Exception as err:
            print("Search unavailable:",err)
` : 'def alternatives(url,hint): return ()'}
with tempfile.TemporaryDirectory() as tmp:
    archive = str(Path(tmp) / "done.txt")
    ${player ? 'args += ["--ignore-config", "--windows-filenames", "-P", "temp:" + tmp]' : ''}
    for url,hint in zip(urls,hints):
        if download(url): continue
        replacement = None
        try:
            replacement = next((u for u in alternatives(url,hint) if download(u)),None)
        except Exception as err:
            print("Cans: could not identify match:",err)
        if replacement:
            recovered += 1
            print("Recovered:",url,"=>",replacement)
            with retry.with_name(retry.stem.replace("retry","recovered")+".log").open("a",encoding="utf-8") as out:
                print(url,replacement,sep="\t",file=out)
            continue
        failed.append(url)
        with retry.open("a", encoding="utf-8") as out:
            print(url, file=out)
        print("Retry list:", retry)
print("Cans:", len(urls)-len(failed), "completed,", len(failed), "failed,", recovered, "recovered")
if failed:
    print("Unresolved links:", retry)
    sys.exit(1)`;
    return 'python3 -c ' + quote('exec(' + JSON.stringify(runner) + ')') + ' ' + quote(payload) + ' ' + links.map(quote).join(' ');
  }
  function script(text, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local') {
    const command = build(text, format, playlist, auto, credits, destination);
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


