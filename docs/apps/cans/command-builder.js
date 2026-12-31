/* Cans batch command builder. Media downloads run in a-Shell, not the browser. */
(function (root) {
  'use strict';
  const MAX_URLS = 250;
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
  const queryKey = (artist, title) => JSON.stringify([artist, title].map(s => s.normalize('NFKC').trim().toLowerCase()));
  // An index references a link in the batch. -1 means a credit-only
  // search, so no missing URL ever becomes an empty shell argument.
  function batchJobs(links, orderedRows, credits, search) {
    const pending = new Map(links.map((url, index) => [url, index]));
    const jobs = [], queries = new Set();
    const rows = orderedRows || [];
    const privateLinks = new Set(rows.filter(r => r.url && (r.private || r.isPrivate)).map(r => cleanUrl(r.url)));
    function enqueue(url, hint) {
      if (!pending.has(url)) return;
      // An empty hint array forbids metadata lookup even after a direct link fails.
      const metadata = !search || privateLinks.has(url) ? [] : credits.get(url) || hint;
      jobs.push([pending.get(url), ...metadata]);
      pending.delete(url);
    }
    for (const row of rows) {
      const hint = [row.artist, row.title].map(value => String(value || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim());
      if (row.url) {
        enqueue(cleanUrl(row.url), hint);
      } else if (search && !row.private && !row.isPrivate && hint.every(s => s && s.length <= 200)) {
        const id = queryKey(...hint);
        if (!queries.has(id)) jobs.push([-1, ...hint]);
        queries.add(id);
      }
    }
    for (const url of pending.keys()) enqueue(url, ['', '']);
    if (jobs.length > MAX_URLS) throw new Error(`Use up to ${MAX_URLS} tracks including searches.`);
    if (!jobs.length) throw new Error(!search && orderedRows?.length
      ? 'Turn on Auto-find and turn off whole playlists to search by artist and title.'
      : 'Paste a link or import artist and title credits.');
    return jobs;
  }
  function build(text, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local', orderedRows = null) {
    const links = orderedRows?.length && !text.trim() ? [] : urls(text);
    return buildURLs(links, format, playlist, auto, credits, destination, orderedRows);
  }
  function buildURLs(links, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local', orderedRows = null) {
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
    const jobs = batchJobs(links, orderedRows, credits, auto && !playlist);
    const payload = btoa(Array.from(new TextEncoder().encode(JSON.stringify(jobs)), b => String.fromCharCode(b)).join(''));
    if (payload.length > 100000) throw new Error('Split these track details into smaller batches.');
    const health = root.CansHealth || (typeof require === 'function' ? require('./health.js') : null);
    const runner = String.raw`${player ? playerSetup : ''}${health?.preflight || ''}import sys, uuid, tempfile
try:
    import yt_dlp
except ImportError as err:
    sys.exit("Cans: yt-dlp could not start. Open a-Shell health in Cans. " + str(err))
from pathlib import Path
crate = Path.home() / "Documents" / "CRATE" / "${folder}"
crate.mkdir(parents=True, exist_ok=True)
${player ? '' : 'folder = crate'}
retry = crate / ("Cans-retry-${format}-" + uuid.uuid4().hex[:10] + ".txt")
args = ${JSON.stringify(args)} + ["-P", str(folder)]
import re, unicodedata, json, base64, csv
from urllib.parse import urlsplit, parse_qs
jobs = json.loads(base64.b64decode(sys.argv[1]))
urls = sys.argv[2:]
missing = retry.with_suffix(".csv")
failed = []
recovered = 0
unmatched = 0
results_by_id = {}
def download(url):
    # A search may confirm the same recording as another row or supplied URL.
    ident = (key(url) if len(jobs) > len(urls) else None) or url
    if ident in results_by_id:
        return results_by_id[ident]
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
                    results_by_id[ident] = True
                    return True
        except Exception as err:
            print("Cans:", err)
    results_by_id[ident] = False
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
    if not hint: return
    if url and (not key(url) or re.search(r"secret_token|/s-|[?&](?:token|signature)=",url,re.I)): return
    artist,title = hint
    duration = None
    settings = dict(quiet=True, noplaylist=True, socket_timeout=10, retries=1, extractor_retries=1, ignore_no_formats_error=True)
    if not (artist and title):
        if not url: return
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
    if not a or not t or max(len(a),len(t))>200: return
    if re.search(r"://|www\.|https?:|mailto:|secret[_ -]?token|bearer\s|api[_ -]?key|password|(?:token|signature)\s*[:=]|/s-",a+" "+t): return
    print("Cans: searching for",a,"-",t)
    for provider in ("ytsearch5:", "scsearch5:"):
        if provider.startswith("sc") and "--merge-output-format" in args: continue
        try:
            with yt_dlp.YoutubeDL(dict(settings,extract_flat=provider.startswith("yt"),ignoreerrors=True,noplaylist=False,playlistend=5)) as ydl:
                results = ydl.extract_info(provider+a+" "+t,download=False)
                if not url:
                    # Missing links require one exact credit match per service.
                    picks = {match(e,a,t,provider.startswith("yt")) for e in results.get("entries",[])
                             if e and e.get("availability") != "unlisted"}
                    picks.discard(None)
                    if len(picks) == 1:
                        candidate = picks.pop()
                        seen.add(key(candidate))
                        yield candidate
                    continue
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
    for index,*hint in jobs:
        url = urls[index] if index >= 0 else ""
        if url and download(url): continue
        replacement = None
        try:
            replacement = next((u for u in alternatives(url,hint) if download(u)),None)
        except Exception as err:
            print("Cans: could not identify match:",err)
        if not url:
            if replacement:
                print("Matched:", *hint, "=>", replacement)
            else:
                unmatched += 1
                with missing.open("a", encoding="utf-8", newline="") as out:
                    writer = csv.writer(out)
                    if unmatched == 1: writer.writerow(["artist","title"])
                    writer.writerow([chr(39)+s if s.startswith(("=","+","-","@")) else s for s in hint])
                print("Unresolved credits:", missing)
            continue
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
print("Cans:", len(jobs)-len(failed)-unmatched, "completed,", len(failed)+unmatched, "failed,", recovered, "recovered")
if failed:
    print("Unresolved links:", retry)
if failed or unmatched:
    sys.exit(1)`;
    return 'python3 -c ' + quote('exec(' + JSON.stringify(runner) + ')') + ' ' + quote(payload) + ' ' + links.map(quote).join(' ');
  }
  function script(text, format = 'MP3', playlist = false, auto = true, credits = new Map(), destination = 'local', orderedRows = null) {
    const command = build(text, format, playlist, auto, credits, destination, orderedRows);
    return `#!/bin/sh\n# Cans: ${format} batch. Run in a-Shell with yt-dlp and ffmpeg installed.\n# Downloads continue past unavailable items; review any errors in a-Shell.\n# Existing files are not overwritten.\n${command}\n`;
  }
  // Only actual recordings are eligible in Scanner's platform columns.
  function isRecording(value, platform) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value) || /[\s\\]|%(?:25)?0[ad]/i.test(value)) return false;
    let url;
    try { url = new URL(value); } catch { return false; }
    if (url.username || url.password || url.port) return false;
    const { hostname, pathname, searchParams } = url;
    if (!platform || platform === 'youtube' || platform === 'youtube_url') {
      if (hostname === 'youtu.be') return /^\/[\w-]{11}$/.test(pathname);
      if (/^(?:(?:www|m|music)\.)?youtube\.com$/.test(hostname))
        return pathname === '/watch' && /^[\w-]{11}$/.test(searchParams.get('v') || '');
    }
    if (platform && platform !== 'soundcloud' && platform !== 'soundcloud_url') return false;
    if (hostname === 'w.soundcloud.com') {
      return pathname === '/player/' &&
        /^https:\/\/api\.soundcloud\.com\/tracks\/\d+(?:\?secret_token=s-[\w-]+)?$/.test(searchParams.get('url') || '');
    }
    return /^(?:(?:www|m)\.)?soundcloud\.com$/.test(hostname) &&
      /^\/(?!search\/)[\w-]+\/[\w-]+(?:\/s-[\w-]+)?$/i.test(pathname);
  }

  function readCSV(text, visit) {
    if (text.length > 2000000) throw new Error('Use a CSV smaller than 2 MB.');
    const first = text.trimStart().split(/[\r\n]/, 1)[0];
    const tsv = first.includes('\t') && !first.includes(',');
    let row = [], field = '', quoted = false;
    function finishRow() {
      row.push(field.trim()); field = '';
      if (row.some(Boolean)) visit(row);
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && ((!tsv && c === ',') || c === '\t')) { row.push(field.trim()); field = ''; }
      else if (!quoted && (c === '\r' || c === '\n')) {
        finishRow();
        if (c === '\r' && text[i + 1] === '\n') i++;
      } else field += c;
    }
    if (quoted) throw new Error('CSV contains an unfinished quoted field.');
    finishRow();
  }

  // Remove Scanner's spreadsheet guard from literal text. Never use formulas,
  // web addresses, private tokens, OCR or source filenames as search terms.
  function credit(value = '') {
    const s = value.replace(/^'(?=\s*[=+@-])/, '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim();
    if (/https?:|www\.|secret_token|(?:token|signature|password|api_key)\s*=|^[-+=@]\s*\w+\s*\(/i.test(s)) return '';
    if (s.startsWith('=') && !value.startsWith("'=")) return '';
    return s;
  }

  function ordinaryLink(value) {
    if (!/^https?:\/\//i.test(value) || /[\s\\]|%(?:25)?0[ad]/i.test(value)) return '';
    try {
      const u = new URL(value);
      if (/^\/(?:results|search)(?:\/|$)/i.test(u.pathname) || u.searchParams.has('search_query')) return '';
      return cleanUrl(value);
    } catch { return ''; }
  }

  // Only infer alternating lines inside a single uninterrupted screenshot.
  // Known credits must consistently fall below the titles. A row with a
  // recording, a normal two-field credit or a missing line vetoes the group.
  function pairScreenshot(rows, artists) {
    if (rows.length < 6 || rows.length % 2 || rows.some(r => r.url || r.private)) return rows;
    const pairs = [];
    let evidence = 0;
    const clean = s => s.replace(/^[|~_—/]+\s*/, '').trim();
    for (let i = 0; i < rows.length; i += 2) {
      const top = rows[i], bottom = rows[i+1];
      if (bottom.artist || !bottom.title || !top.title) return rows;
      // Scanner sometimes treats the status badge as a title, or splits a
      // truncated version suffix at a dash. Keep the suffix for review.
      let title = clean(top.title);
      if (top.artist) {
        if (title === '@') title = top.artist;
        else if (/(?:\.\.\.|…)$/.test(title)) title = top.artist + ' - ' + title;
        else return rows;
      }
      const artist = clean(bottom.title).replace(/^@\s*/, '').replace(/^(?:\w{1,3}\s+)?Video\s*[•·.«:-]\s*/i, '').trim();
      if (!artist || !title || artists.has(title.toLowerCase())) return rows;
      if (artists.has(artist.toLowerCase())) evidence++;
      pairs.push({artist, title, url:'', paired:true});
    }
    return evidence >= 2 ? pairs : rows;
  }

  function importCSV(text, pair) {
    const rows = [], links = [], sources = [];
    let cols;
    const add = (artist, title, url, source, hidden = false) => {
      if (!title && !artist && !url) return;
      if (rows.length >= MAX_URLS) throw Error(`Use up to ${MAX_URLS} links or tracks per batch.`);
      const row = {artist, title, url};
      if (hidden) row.private = true;
      rows.push(row);
      sources.push(source);
    };
    readCSV(text, cells => {
      if (!cols) {
        const header = cells.map(s => s.toLowerCase().replace(/[\s-]+/g, '_'));
        const index = (...names) => header.findIndex(s => names.includes(s));
        cols = {
          artist:index('artist','artist_name','artists','artist(s)','artist_name(s)'),
          title:index('title','track_title','track_name','track','song'),
          youtube:index('youtube','youtube_url','youtube_source_url'),
          soundcloud:index('soundcloud','soundcloud_url','soundcloud_source_url'),
          url:index('url','link','direct_url','recording_url','source_url','selected_url'),
          ytOrigin:index('youtube_origin'), scOrigin:index('soundcloud_origin'),
          hidden:index('private','is_private','isprivate','privacy','visibility'),
          source:index('source'), position:index('position'), raw:index('raw'),
          search:index('youtube_search_url','soundcloud_search_url')
        };
        if (Object.values(cols).some(i => i >= 0)) return;
        cols.plain = true;
      }
      if (cols.plain) {
        for (const cell of cells) {
          const link = ordinaryLink(cell);
          if (link) { links.push(link); add('', '', link); }
        }
        return;
      }
      const yt = isRecording(cells[cols.youtube], 'youtube') ? cleanUrl(cells[cols.youtube]) : '';
      const sc = isRecording(cells[cols.soundcloud], 'soundcloud') ? cleanUrl(cells[cols.soundcloud]) : '';
      const direct = ordinaryLink(cells[cols.url]);
      const selected = i => /^(?:manual|image|confirmed_online|confirmed_catalogue)$/i.test(cells[i]);
      const url = direct || (sc && selected(cols.scOrigin) && !selected(cols.ytOrigin) ? sc : yt || sc);
      for (const link of [yt, sc, direct]) if (link) links.push(link);
      const hidden = /^(?:1|yes|true|private|unlisted|restricted)$/i.test(cells[cols.hidden]) ||
        [cols.youtube, cols.soundcloud, cols.url].some(i =>
          /secret_token|\/s-[\w-]+|[?&](?:token|signature)=|^https?:\/\/[^/]*@/i.test(cells[i]));
      const position = Number(cells[cols.position]);
      const source = Number.isInteger(position) && position === rows.length + 1 ? cells[cols.source] : '';
      add(credit(cells[cols.artist]), credit(cells[cols.title]), url, source, hidden);
    });
    if (!rows.length) throw Error('No recording links or track details found. Include artist and title columns or a URL.');
    if (!pair || cols.source < 0 || cols.raw < 0 || cols.position < 0) return {rows, links};
    const artists = new Set();
    function learn(row) {
      if (row.artist && row.title && row.title !== '@' && !/(?:\.\.\.|…)$/.test(row.title)) {
        for (const name of [row.artist, ...row.artist.split(/,\s*/)]) artists.add(name.toLowerCase());
      }
    }
    rows.forEach(learn);
    const output = [];
    for (let i = 0; i < rows.length;) {
      let end = i + 1;
      while (end < rows.length && sources[end] === sources[i]) end++;
      const group = rows.slice(i, end);
      const result = /\.(?:jpe?g|png|heic|webp)$/i.test(sources[i]) ? pairScreenshot(group, artists) : group;
      result.forEach(learn);
      output.push(...result);
      i = end;
    }
    return {rows:output, links};
  }

  function csvRows(text, {pair = true} = {}) { return importCSV(text, pair).rows; }
  // Older callers want every direct URL, including both services on one row.
  function csv(text) {
    const {links} = importCSV(text, false);
    return links.length ? urls(links.join('\n')) : [];
  }
  const api = { MAX_URLS, normalizeBatch, cleanUrl, quote, inspect, urls, build, buildURLs, script, csv, csvRows, isRecording, queryKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CansCommands = api;
})(globalThis);


