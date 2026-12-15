'use strict';

// The revision and SHA-256 digests are generated from the actual release files.
const revision = 'ae72fec193ba1ac2';
const assets = {
  "archive.js": "d7396c7d5a685b8ce15a85ba66dea5a64ac85383af6fe40cb9713adb498103e3",
  "backup.js": "f90e0347638ded699c73ce6aa3b6a8c5e2188983233bdf24d43ded92f2310218",
  "bundle.js": "851d603f5d9ab20d6acbe69501fc6cc3bdfd2a7ad17394f5766cd1511cd799ef",
  "desk.css": "3a5f151f98ba745b64d1f3a56035a201ccb2f0e30629b0531037338fbc64fbab",
  "desk.js": "29cdc56d711de41f92b8588f52a4c3061924c6d0747d5d16a1be64f74f55fa6c",
  "fonts/BarlowCondensed_700Bold_Italic.woff": "129a17e53da9bd2aeb22ac00c228128f41871d15f0698e2b6b4e3651cc93db96",
  "fonts/DMMono_400Regular.woff": "b8fea2f154d05926e926035c5754ca84418236e45e04661a3e6788b2327aca1c",
  "fonts/SpaceGrotesk_400Regular.woff": "5cd5b07030048b683ef324319973633a1d2db715f53214322d4e554b6eb1e1ac",
  "fonts/SpaceGrotesk_700Bold.woff": "04f2b2b2b0a9e625f5fd860e3d2710589277c1bc7fab23839e669e65af9123c9",
  "fonts/barlow-condensed-OFL.txt": "10b0e6bb43166a50fbe7cde2895bd7f703738a5da843acb5c97c95dc9ea26817",
  "fonts/dm-mono-OFL.txt": "f5898de81851415b71431c1a8ea527c88a4e79caeb23936483428d2e911af40c",
  "fonts/space-grotesk-OFL.txt": "18a4de52385f6b988782639d5d0cc1326e5a8c2de9a7f01d7b20d9aedcc60943",
  "home.css": "a7317ef15fa2048dafb4c21b27173b0374eb06fec451c2d7df2579521a234076",
  "home.js": "bc868f3d523f7f665ef65f47032f079ada6129a0b6119b76e217a94368989ab4",
  "icon-180.png": "886803196b7ac6ba663c33ce4829f46a48b97f5b1c7f6d4c227073cc03babd74",
  "icon-192.png": "9149e1f8031af98c4540c9fabd7f1f5243f9838a083477a03f9fb84e7e976ec6",
  "icon-512.png": "fbbc4407d6ec745c2cc3c399db312eba7cbfabed29f06e5b77ecc4e3e6949699",
  "icons.js": "b2ccf06584899b670fdf6e54bd22959f92ed34e1320dea6155dbed28e21c70bc",
  "index.html": "e6d040a14f10e82cd5fc8da241fd4340e45bee3b4bbb885df36849fc0cf089e6",
  "manifest.webmanifest": "df9047e20b152abb8bb6581c8ff327f5a285845bc3539d73f1613015fcfbcf5e",
  "pin-compat.js": "969493f65e392672319f32fc86c8321879d5bd4e46eed3508f20c7e0fcde87d8",
  "pulse.webp": "7b4a3b8ea87977ab385f4588e65d69d7843d776b407ce67f9af591711018dc42",
  "registry.js": "b5012b219fe1afced9306cf732200ef2a572acc89cc720f1de1177cb88acbf64",
  "runner.js": "837aa18ff67deff54dcd5d4fe75232bba8861828e0ccba8b0525c41916399c5c",
  "offline.js": "86856f1409f08149fb5bc926064772ac0a7bd7191d01ad96320724a7cf458553"
};
const scope = self.registration.scope;
const cachePrefix = 'juice-os-shell:' + encodeURIComponent(scope) + ':';
const cacheName = cachePrefix + revision;
const resolveAsset = file => new URL(file, scope).href;
const homeURL = resolveAsset('index.html');
const knownPaths = new Set(Object.keys(assets).map(resolveAsset));

async function verifyResponse(file, response) {
  if (!response.ok || response.redirected) throw new Error('Missing app file: ' + file);
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== assets[file]) throw new Error('App files are from different releases: ' + file);
}

async function readOfflineAsset(file) {
  const options = {cache: 'reload', credentials: 'same-origin', redirect: 'error'};
  // A static host may redirect /index.html or inject markup. Keep a byte-exact entry.
  const asset = file === 'index.html' ? new Response("<!doctype html>\n<html lang=\"en-AU\"><head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' blob: data:; media-src blob: data:; frame-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'\">\n<meta name=\"referrer\" content=\"no-referrer\">\n<meta name=\"theme-color\" content=\"#06060e\">\n<meta name=\"color-scheme\" content=\"only dark\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-title\" content=\"JUICE OS\">\n<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n<title>JUICE OS</title>\n<link rel=\"manifest\" href=\"manifest.webmanifest\">\n<link rel=\"apple-touch-icon\" href=\"icon-180.png\">\n<link rel=\"icon\" href=\"icon-192.png\">\n<link rel=\"stylesheet\" href=\"home.css\">\n<link rel=\"stylesheet\" href=\"desk.css\">\n</head><body>\n<main id=\"home\">\n<div id=\"canvas\" aria-hidden=\"true\"></div>\n<header id=\"top\">\n<h1><svg viewBox=\"0 0 48 38\" aria-hidden=\"true\"><path fill=\"currentColor\" d=\"M2 25 12 3h7L9 25zm11 0L23 3h7L20 25zm11 0L34 3h11l-9.4 21C31 34 24 36 14 36H1l3.3-7H17q5.2 0 7-4Z\"/></svg>JUICE<span>OS</span></h1>\n<div class=\"tools\">\n<button id=\"offline\" class=\"glass\" aria-label=\"Offline status and installation\"><i></i><span id=\"offlabel\">Checking offline</span></button>\n<button id=\"library\" class=\"glass round\" aria-label=\"Manage apps\" data-icon=\"grid\"></button>\n<button id=\"wall\" class=\"glass round\" aria-label=\"Wallpaper and type\" data-icon=\"photo\"></button>\n<button id=\"settings\" class=\"glass round\" aria-label=\"Settings\" data-icon=\"settings\"></button>\n</div></header>\n<div class=\"mid\"><div id=\"clock\"><div id=\"digits\"><span id=\"hours\"></span><span id=\"dots\"><i></i><i></i></span><span id=\"minutes\"></span><small id=\"period\"></small></div>\n<div id=\"date\"></div></div></div>\n<section id=\"dock\" class=\"glass\" aria-label=\"Apps\"></section>\n<noscript>Open JUICE OS in Safari with JavaScript enabled.</noscript>\n</main>\n<div id=\"work\" hidden><header id=\"chrome\"><button id=\"closeApp\" class=\"ctl\" aria-label=\"Return home\"><span data-icon=\"home\"></span>Home</button><strong id=\"appTitle\"></strong><button id=\"more\" aria-label=\"App details\" data-icon=\"more\" class=\"round ctl\"></button></header><div id=\"surface\"></div></div>\n<dialog id=\"modal\" aria-labelledby=\"title\"><header><button id=\"previous\" class=\"ctl round\" data-icon=\"back\" aria-label=\"Back\"></button><h2 id=\"title\"></h2><button id=\"dismiss\" class=\"ctl round\" data-icon=\"close\" aria-label=\"Close\"></button></header><div id=\"panel\"></div></dialog>\n<div role=\"status\" id=\"toast\" hidden></div>\n<script src=\"icons.js\"></script>\n<script src=\"runner.js\"></script>\n<script src=\"desk.js\"></script>\n<script src=\"registry.js\"></script>\n<script src=\"bundle.js\"></script>\n<script src=\"pin-compat.js\"></script>\n<script src=\"archive.js\"></script>\n<script src=\"backup.js\"></script>\n<script src=\"home.js\"></script>\n<script src=\"offline.js\"></script>\n</body></html>\n", {headers:{'Content-Type':'text/html;charset=utf-8'}}) : await fetch(resolveAsset(file), options);
  await verifyResponse(file, asset);
  return asset;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      const list = Object.keys(assets);
      const batches = await Promise.allSettled(Array.from({length:5},async()=>{
        while(list.length){
          const file = list.shift();
          try {
            const response = await readOfflineAsset(file);
            // A neutral Response avoids private host Vary headers on offline reopens.
            const headers = new Headers();
            headers.set('Content-Type',response.headers.get('Content-Type') || 'application/octet-stream');
            await cache.put(resolveAsset(file),new Response(await response.arrayBuffer(),{headers}));
          } catch { throw Error(file); }
        }
      }));
      const failure=batches.find(r=>r.status==='rejected');
      if(failure)throw failure.reason;
      // Use Perch Studio’s update policy. Activate after all old clients close.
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

self.addEventListener('message', event => {
  if (!['CJ_OFFLINE_CHECK', 'CJ_OFFLINE_REPAIR'].includes(event.data?.type) || !event.ports[0]) return;
  event.waitUntil((async () => {
    let complete = false;
    try {
      if (event.data.type === 'CJ_OFFLINE_REPAIR') {
        const cache = await caches.open(cacheName);
        for (const file of Object.keys(assets)) {
          const address = resolveAsset(file);
          const old = await cache.match(address);
          if(old) { try { await verifyResponse(file,old); continue; } catch {} }
          const response = await readOfflineAsset(file);
          await cache.put(address, response);
        }
      }
      if (await caches.has(cacheName)) {
        const cache = await caches.open(cacheName);
        const entries = new Set((await cache.keys()).map(request => request.url));
        complete = Array.from(knownPaths).every(url => entries.has(url));
        if (complete) for (const file of Object.keys(assets)) await verifyResponse(file,await cache.match(resolveAsset(file)));
      }
    } catch {
      complete = false;
    }
    event.ports[0].postMessage({type: 'CJ_OFFLINE_CHECK', revision, complete});
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const address = url.origin + url.pathname;
  const key = event.request.mode === 'navigate' && (address === scope || address === homeURL)
    ? homeURL : address;
  if (!knownPaths.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const stored = await cache.match(key);
    if (stored) return stored;
    // Repair an individually evicted asset while the site is reachable.
    const file = decodeURIComponent(new URL(key).pathname.slice(new URL(scope).pathname.length));
    const response = await readOfflineAsset(file);
    await cache.put(key, response.clone());
    return response;
  })());
});
