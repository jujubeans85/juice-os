'use strict';

// The revision and SHA-256 digests are generated from the actual release files.
const revision = '__APP_REVISION__';
const assets = __ASSET_DIGESTS__;
const files = Object.keys(assets);
const scope = self.registration.scope;
const cachePrefix = 'juice-os-shell:' + encodeURIComponent(scope) + ':';
const cacheName = cachePrefix + revision;
const resolveAsset = file => new URL(file, scope).href;
const homeURL = resolveAsset('index.html');
const knownPaths = new Map(files.map(file => [resolveAsset(file), file]));

// Consume each response once. A neutral copy avoids private host Vary headers
// on offline reopens and lets us hash the exact bytes we store or return.
async function checkedResponse(file, response) {
  if (!response?.ok || response.redirected) throw new Error('Missing app file: ' + file);
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== assets[file]) throw new Error('App files are from different releases: ' + file);
  const headers = {'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream'};
  return new Response(bytes, {headers});
}

async function readOfflineAsset(file) {
  const options = {cache: 'reload', credentials: 'same-origin', redirect: 'error'};
  // A static host may redirect /index.html or inject markup. Keep a byte-exact entry.
  const asset = file === 'index.html' ? new Response(__HOME__, {headers:{'Content-Type':'text/html;charset=utf-8'}}) : await fetch(resolveAsset(file), options);
  return checkedResponse(file, asset);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      const list = files.slice();
      const batches = await Promise.allSettled(Array.from({length:5},async()=>{
        while(list.length){
          const file = list.shift();
          try {
            const response = await readOfflineAsset(file);
            await cache.put(resolveAsset(file), response);
          } catch { throw Error(file); }
        }
      }));
      const failure=batches.find(r=>r.status==='rejected');
      if(failure)throw failure.reason;
      // Keep the current release active until all its windows have closed.
    } catch (error) {
      await caches.delete(cacheName);
      const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      for(const win of windows)win.postMessage({type:'juice-error',file:error.message});
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
  })());
});

// CHECK never downloads files or creates a cache. A failed read is a storage
// issue, not proof that replacing an otherwise healthy entry is necessary.
async function inspect(repair) {
  const report = {type: 'CJ_OFFLINE_CHECK', revision, complete: false, total: files.length,
    checked: 0, repaired: 0, problems: [], storageError: ''};
  let cache;
  try {
    if (repair || await caches.has(cacheName)) cache = await caches.open(cacheName);
  } catch (error) {
    report.storageError = error?.name || 'CacheError';
  }
  if (!cache) {
    report.problems = files.slice();
    return report;
  }
  for (const file of files) {
    const address = resolveAsset(file);
    try {
      const stored = await cache.match(address);
      if (stored && await checkedResponse(file, stored).catch(() => null)) {
        report.checked++;
        continue;
      }
      if (repair) {
        // Reject redirected, missing or wrong-release bytes before any write.
        const replacement = await readOfflineAsset(file).catch(() => null);
        if (replacement) {
          await cache.put(address, replacement);
          const saved = await cache.match(address);
          if (saved && await checkedResponse(file, saved).catch(() => null)) {
            report.repaired++;
            report.checked++;
            continue;
          }
        }
      }
    } catch (error) {
      report.storageError ||= error?.name || 'CacheError';
    }
    report.problems.push(file);
  }
  report.complete = report.checked === report.total;
  return report;
}

// Multiple open windows can all wake on reconnect. Share a pass and allow
// at most one follow-up repair if a read-only check is already under way.
let checking, repairing;
function health(repair) {
  if (repairing) return repairing;
  if (repair) {
    repairing = Promise.resolve(checking).then(() => inspect(true)).finally(() => {repairing = null});
    return repairing;
  }
  checking ||= inspect(false).finally(() => {checking = null});
  return checking;
}

self.addEventListener('message', event => {
  if (!['CJ_OFFLINE_CHECK', 'CJ_OFFLINE_REPAIR'].includes(event.data?.type) || !event.ports[0]) return;
  event.waitUntil(health(event.data.type === 'CJ_OFFLINE_REPAIR').then(report => event.ports[0].postMessage(report)));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const address = url.origin + url.pathname;
  const key = event.request.mode === 'navigate' && (address === scope || address === homeURL)
    ? homeURL : address;
  const file = knownPaths.get(key);
  if (!file) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const stored = await cache.match(key);
    if (stored) {
      const verified = await checkedResponse(file, stored).catch(() => null);
      if (verified) return verified;
    }
    // Never serve known-bad cached code, even before the next scheduled check.
    const response = await readOfflineAsset(file);
    try { await cache.put(key, response.clone()); } catch { /* Online copy is still verified. */ }
    return response;
  })());
});
