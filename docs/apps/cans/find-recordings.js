// Optional a-Shell fallback. Only a user paste starts this metadata search.
// The static Python code and the base64 JSON data are separate shell arguments.
(function (root) {
  'use strict';
  const matching = String.raw`def norm(s):
    return " ".join(unicodedata.normalize("NFKC",str(s or "")).casefold().replace("–","-").replace("—","-").replace("’",chr(39)).split())
def direct(url):
    if re.fullmatch(r"https://(?:(?:www\.)?youtube\.com/watch\?v=|youtu\.be/)[a-zA-Z0-9_-]{11}",url):
        return url
    if re.fullmatch(r"https://w\.soundcloud\.com/player/\?url=https%3A%2F%2Fapi\.soundcloud\.com%2Ftracks%2F[0-9]+(?:%3Fsecret_token%3Ds-[a-zA-Z0-9_-]+)?",url):
        return url
    m = re.fullmatch(r"https://soundcloud\.com/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_-]+)(?:/s-[a-zA-Z0-9_-]+)?(?:\?secret_token=s-[a-zA-Z0-9_-]+)?",url)
    if m and m[1].lower() not in "search discover tags stations charts stream playlists sets groups users tracks genres you oembed".split() and m[2].lower() not in "albums reposts sets tracks likes spotlight comments followers following popular-tracks stations groups playlists toptracks popular archive".split():
        return url
def match(e,a,t,yt,alternate=False):
    if not e or e.get("is_live") or e.get("live_status") in ("is_live","is_upcoming","post_live") or e.get("availability") in ("private","subscriber_only","premium_only","needs_auth"):
        return
    artists = e.get("artists")
    listed = ", ".join(artists) if isinstance(artists,list) else ""
    credit = norm(e.get("artist") or listed or e.get("channel") or e.get("uploader"))
    if yt: credit = re.sub(r" - topic$","",credit)
    title = re.sub(r"\s*[\[(]official (?:music )?(?:audio|video)[\])]$","",norm(e.get("title"))).strip()
    if credit != a and not (alternate and not e.get("artist") and not listed and title == a+" - "+t): return
    if title not in (t,a+" - "+t) or (e.get("track") and norm(e["track"]) not in (t,a+" - "+t)): return
    if yt:
        vid = str(e.get("id") or "")
        if re.fullmatch(r"[a-zA-Z0-9_-]{11}",vid): return "https://www.youtube.com/watch?v="+vid
    else:
        url = str(e.get("webpage_url") or e.get("url") or "")
        if url.startswith("https://soundcloud.com/") and "?" not in url and url.count("/")==4:
            return direct(url)
`;
  const program = String.raw`
import os, sys, re, json, tempfile, base64, unicodedata
from pathlib import Path
from yt_dlp import YoutubeDL
rows = json.loads(base64.b64decode(sys.argv[1]))
${matching}
def search(ydl,artist,title):
    a,t = norm(artist),norm(title)
    if not a or not t or re.search(r"https?://|secret_token=",a+t): return
    for provider in ("ytsearch5:", "scsearch5:"):
        try:
            result = ydl.extract_info(provider+artist+" "+title,download=False)
            picks = {match(e,a,t,provider.startswith("yt")) for e in result["entries"]}
            picks.discard(None)
            if len(picks)==1: return picks.pop()
        except Exception:
            continue
class Quiet:
    def debug(self,*args): pass
    warning = error = debug
links,missing,cache = [],[],{}
opts = dict(extract_flat=True,skip_download=True,simulate=True,quiet=True,no_warnings=True,logger=Quiet(),socket_timeout=8,retries=1,extractor_retries=1,cachedir=False)
with YoutubeDL(opts) as ydl:
    for n,(artist,title,url) in enumerate(rows,1):
        if not url:
            key = (norm(artist),norm(title))
            if key not in cache:
                print("Looking up",n,"of",len(rows),flush=True)
                cache[key] = search(ydl,artist,title)
            url = cache[key]
        if url and direct(url): links.append(url)
        else: missing.append(n)
if missing: print("Unresolved rows",*missing)
if not links: sys.exit("No confirmed links. Clipboard unchanged.")
docs = Path.home()/"Documents"
if docs.is_dir(): os.chdir(docs)
fd,name = tempfile.mkstemp(prefix="Juice-Cans-",suffix=".txt",dir=".")
with os.fdopen(fd,"w",encoding="utf-8") as f: f.write("\n".join(links)+"\n")
print(len(links),"links saved to",name,flush=True)
# a-Shell has a built-in pbcopy. Only the generated, checked basename enters the shell.
basename = os.path.basename(name)
if re.fullmatch(r"Juice-Cans-[a-z0-9_]+\.txt",basename) and os.system("pbcopy < "+basename)==0:
    print("Replace the URL list in Juice Cans with the clipboard.")
`.trim();

  function command(rows) {
    const {MAX_URLS} = root.CansCommands || require('./command-builder.js');
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX_URLS) throw Error(`Use 1 to ${MAX_URLS} tracks.`);
    const data = rows.map(row => ['artist','title','url'].map(field => {
      const s = row?.[field] ?? '';
      if (typeof s!=='string' || s.length>2048) throw Error('Check the track details first.');
      return field==='url' ? s : s.replace(/[\x00-\x1f\x7f]/g,' ').trim();
    }));
    const payload = btoa(Array.from(new TextEncoder().encode(JSON.stringify(data)), byte=>String.fromCharCode(byte)).join(''));
    const script = 'exec(' + JSON.stringify(program) + ')';
    if (payload.length>100000 || script.includes("'")) throw Error('Split this list into smaller groups.');
    return "python3 -c '" + script + "' '" + payload + "'";
  }
  root.JuiceFind = {command, matching};
})(globalThis);
