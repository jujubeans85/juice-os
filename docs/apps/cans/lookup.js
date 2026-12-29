// Cans reuses Scanner's public catalogue and recording checks. No storage or upload of files.
(function (root) {
  'use strict';
  const recordings = root.TrackRecordings;
  const catalogue = root.TrackPublic || [];
  const fold = s => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const credits = s => s.split(/,\s+|\s+(?:&|x|feat(?:uring)?\.?|ft\.?)\s+/i).map(fold).filter(Boolean);
  const sorted = names => [...new Set(names)].sort().join('|');

  // Same credit set, not merely a similar artist. Preserve version and mix names.
  function keys({artist, title}, catalogueEntry = false) {
    const names = credits(artist.trim());
    let text = title.trim();
    const prefix = /^(.+?)\s+[-–—]\s+(.+)$/u.exec(text);
    let lead;
    if (prefix) {
      const given = sorted(credits(prefix[1]));
      if (given === sorted(names) || given === names[0]) {
        text = prefix[2];
        if (given === names[0]) lead = given;
      }
    }
    const guests = /\s+[(\[]?(?:feat(?:uring)?|ft)\.?\s+([^()[\]]+)[)\]]?$/i.exec(text);
    if (guests && !/\b(?:mix|remix|edit|version|live)\b/i.test(guests[1])) {
      names.push(...credits(guests[1]));
      text = text.slice(0, guests.index);
      lead = null;
    }
    const remix = /(?:\s+[-–—]\s+|\s+[(\[])([^()[\]]+) remix[)\]]?$/i.exec(text);
    if (remix) names.push(...credits(remix[1]));
    const titles = [fold(text)];
    // Accept the artist explicitly credited on the upload and the plain title of an
    // Original Mix. Index collisions below always leave the choice unresolved.
    if (catalogueEntry && /\(original mix\)$/i.test(text)) titles.push(fold(text.replace(/\(original mix\)$/i,'')));
    const artists = [sorted(names)];
    if (catalogueEntry && lead && !remix) artists.push(lead);
    return artists.flatMap(a => titles.map(t => a && t ? a + ':' + t : '')).filter(Boolean);
  }

  function cleanUrl(value, platform) {
    const pattern = platform === 'youtube' ? /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/
      : /^https:\/\/soundcloud\.com\/[\w-]+\/[\w-]+$/;
    if (platform === 'soundcloud' && /\/(?:sets|tracks|likes|playlists|followers|reposts|albums|popular-tracks)$/.test(value)) return '';
    return value && pattern.test(value) && root.CansCommands.isRecording(value, platform + '_url') ? value : '';
  }
  // Scanner supplies the same URL validator interface in its own window.
  if (!root.TrackCore) root.TrackCore = {cleanUrl};
  recordings.indexArtists(catalogue);
  const indexes = {youtube:new Map(), soundcloud:new Map()};
  for (const row of catalogue) {
    for (const platform of Object.keys(indexes)) {
      const url = cleanUrl(row[platform], platform);
      if (!url) continue;
      const index = indexes[platform];
      for (const key of keys(row, true)) index.set(key, index.has(key) && index.get(key) !== url ? null : url);
    }
  }
  function local(rows, {youtubeOnly = false} = {}) {
    for (const row of rows) {
      if (row.url || !row.artist || !row.title || recordings.clipped(row)) continue;
      const [key] = keys(row);
      const url = indexes.youtube.get(key) || (!youtubeOnly && indexes.soundcloud.get(key));
      if (url) Object.assign(row, {url, via:'CRATE MAP'});
    }
    return rows;
  }

  // Keep potentially private text, filenames, credentials and unpaired OCR out of queries.
  const privateText = /[\x00-\x1f\x7f@\\/=]|%[a-f0-9]{2}|\b(?:www\.|https?:|file:|data:|mailto:|bearer\s|secret[_ -]?token|api[_ -]?key|password|token\s*:|s-[\w-]{6,})|\.(?:[a-z]{2,6}|m4a|mp[34])\b|[\w-]{32,}|(?:\d[ .-]?){9}/i;
  function eligible(row) {
    if (!row || row.url || row.private || row.isPrivate) return false;
    return [row.artist, row.title].every(s => typeof s === 'string' && s.length <= 200 &&
      !privateText.test(s.normalize('NFKC')) &&
      !/^(?:unknown(?: artist| title)?|artist unknown|various artists|n a|untitled)$/i.test(fold(s))) &&
      recordings.valid(row) && !!keys(row).length;
  }
  function check(signal) {
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  }
  async function read(url, signal) {
    check(signal);
    const request = new AbortController();
    // A stalled transport or JSON reader may ignore abort. Bound both stages.
    const stopped = new Promise((_, reject) => request.signal.addEventListener('abort',
      () => reject(new DOMException('Lookup stopped', 'AbortError')), {once:true}));
    const cancel = () => request.abort();
    const timer = setTimeout(cancel, 6500);
    signal?.addEventListener('abort', cancel, {once:true});
    try {
      const response = await Promise.race([stopped, fetch(url, {
        signal:request.signal, credentials:'omit', referrerPolicy:'no-referrer',
        redirect:'error', cache:'no-store', headers:{Accept:'application/json'}
      })]);
      if (!response.ok) {
        const retry = response.headers?.get('Retry-After') || '';
        const seconds = /^\d+$/.test(retry) ? Number(retry) : (Date.parse(retry) - Date.now()) / 1000;
        throw Object.assign(Error('Unavailable'), {status:response.status,
          retryAfter:Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0});
      }
      return await Promise.race([stopped, response.json()]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }
  const confirmed = new Map();
  async function search(rows, {signal, onProgress, youtubeOnly = false} = {}) {
    check(signal);
    const pending = rows.filter(eligible);
    const state = {done:0, total:pending.length, errors:0};
    const progress = () => onProgress?.({...state});
    const missed = new Set();
    const failures = {youtube:0, soundcloud:0};
    progress();
    for (const row of pending) {
      check(signal);
      if (!eligible(row)) { state.done++; progress(); continue; }
      const pair = {artist:row.artist.trim(), title:row.title.trim()};
      const unchanged = () => eligible(row) && row.artist.trim() === pair.artist && row.title.trim() === pair.title;
      const key = (youtubeOnly ? 'video:' : 'audio:') + keys(pair)[0];
      let result = confirmed.get(key);
      if (!result && !missed.has(key)) {
        for (const platform of youtubeOnly ? ['youtube'] : ['youtube','soundcloud']) {
          if (!unchanged()) break;
          if (failures[platform] >= 2) continue;
          const query = platform === 'youtube' ? recordings.songs : recordings.sound;
          try {
            const hits = await query(pair, url => read(url, signal), signal);
            check(signal);
            failures[platform] = 0;
            const exact = hits.filter(hit => hit.confidence === 'exact' && cleanUrl(hit.url, platform));
            if (exact.length === 1) {
              result = {url:exact[0].url, via:exact[0].provider};
              if (confirmed.size >= 400) confirmed.delete(confirmed.keys().next().value);
              confirmed.set(key, result);
              break;
            }
          } catch (error) {
            check(signal);
            state.errors++;
            // One unavailable video catalogue must not cost one timeout per song.
            const unavailable = !error.status || error.status >= 500 || error.status === 408;
            failures[platform] += [401,403,429].includes(error.status) || (platform==='youtube' && unavailable) ? 2 : 1;
          }
        }
        if (!result) missed.add(key);
      }
      check(signal);
      if (result && unchanged()) Object.assign(row, result);
      state.done++;
      progress();
    }
    return state;
  }
  root.CansLookup = {local, eligible, search};
})(globalThis);
