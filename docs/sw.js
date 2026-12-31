'use strict';

// The revision and SHA-256 digests are generated from the actual release files.
const revision = 'c3c304d11719366c';
const assets = {
  "acorn.js": "b0a219e5345e4172cbee60f370ff882dfd3fe6b77f1df82e91bde78b119f7a9c",
  "apps/beeps/index.html": "74fe447227850d4b21922af3c24103f320ab5a44b77b6b366d15679eb03f8d87",
  "apps/brush/backgrounds.js": "a9ed5cc299519761a39b67256aa95b31f6e44fb24d20a5842e3d787e282812ce",
  "apps/brush/brush/app.js": "2200be4780f44aced283a08f5f02043544b2114a8517bbc0830fff6aa0f995df",
  "apps/brush/brush/captions.js": "47544d20f0d14ce2ceb7ed02c8c3d3ab127d307541dc229f6f21f4a4bc40b366",
  "apps/brush/brush/clip.js": "50ea624a58d0b76751d03011a4503d605f818d42a04fe0a5a7f508602fa5a1bc",
  "apps/brush/brush/example.svg": "b4eb324cc9228d7a40acc2fe022922a809fcc8aca42b5f59df8a773de94c00a6",
  "apps/brush/brush/hand.js": "ba029571d077985b212b46349eba09ff7b65e1bdd90a5a8e34d9a8551f4d96f6",
  "apps/brush/brush/ink.js": "d3d323c0f8ec1edb5125fbc266af8dc962e023ac2e160d578cda9f715ac5dcfc",
  "apps/brush/brush/lyrics.css": "9f0df9ab0c9e0587ac9108a83ca1eb57b88334e9e5847e54a33b5a83ead31389",
  "apps/brush/brush/motion.js": "3d1bc026608f8fca9add09ee6f6723c900ca542e2ede127b4f93821f45cf9347",
  "apps/brush/brush/music-analysis.js": "b12d9e6fba6ba77e98e164340f47a179b1f71288067cff1d1085ea0f0c31d7f1",
  "apps/brush/brush/music-art.js": "1f12c362340a1d300bf3704275ca07ece94d822a192e3d7a8018272103734725",
  "apps/brush/brush/music-demo.js": "0de2d9288cf095c95853a8c6ecb51ee0b3fe2dc5537aeaff9036300ec1045767",
  "apps/brush/brush/music.css": "65a4b1e6f63c2ef4e55d5b155135ded569eeab01819d629d624bd3332a004890",
  "apps/brush/brush/music.js": "0798dd243ada0f119d47f77435bbf6c02e40b473cbfc14b286557a71ef5caa6a",
  "apps/brush/brush/phrases.js": "c569c0897ec9d629cda2263deeb55eda40c117facd7c5f0bc438c94f97e64fe4",
  "apps/brush/brush/playback.js": "3874c3445b56d8028e648076c19eac04c94bf5519c45f37c573f039c81a3f366",
  "apps/brush/brush/portable.js": "3426929723ed8f0be47d08c67c3c2182a7511e4e39bc34627a8edb489ecc1d73",
  "apps/brush/brush/recorder.js": "1fc2f7412ef202407417b5d0962a3247b8f8133ca87f6c4bcd27dfb1d6708372",
  "apps/brush/brush/sample.js": "a5f06b58af6b93cb8096055fa730e07d8e277fcd4099b2214db5dfac65e4aead",
  "apps/brush/brush/send.css": "3689962260b9d39042f0f17a08973651674a8c4109b9ed015fba55d6b161efd8",
  "apps/brush/brush/send.js": "808135dbf704f3a100211cbbd7e39ea7b37a798778b69af663df7b6b885b47c2",
  "apps/brush/brush/silver.js": "d5693739143662d264cb90d71b33093194f98148bd4409064c3c1b82ba51a656",
  "apps/brush/brush/sketch.css": "6d2ba00cfb71d22ab78aac43363a9fcef014b5321ce440cc4a25b8f60ab06711",
  "apps/brush/brush/sketch.js": "812e667896d8b2c8eaa92462a6f6c83a363f34099931898491331fc0c67d84c6",
  "apps/brush/brush/sound.js": "8fd3216318bea46e6977fdfe38b1526bce4fca7cae1e26b6e7bdec5ef9a63891",
  "apps/brush/brush/studio.css": "df1ffd4128e29397bc1f4630611e9eec0738862f611d2ab22e43c03dbb9d8e64",
  "apps/brush/brush/wall.css": "92a9f6983ad8ed5357f5c0d6442bf26492f3ef0ac1abcb58af51d2cc51eb220b",
  "apps/brush/brush/wall.js": "fdce4549af8a77f34410c4bfefd6b41dc5d976ecb6fbbb034444fbd27d6f47f5",
  "apps/brush/classic.html": "7407656834f930c2219c0ce2081f0b61728e2734ea8895fc5b08b3c63f1c0cb9",
  "apps/brush/composition.js": "efc09d46fd414d6b6e40d3a6d8c0f4b8c8ece4ac959d5f40fccecc28033422bb",
  "apps/brush/data/adam-hand-capture03.b28f4d48280e.js": "b28f4d48280ecb17044af3e76ae211d0ea3dcf64b2e6d9eadfaa4f2b263ba45f",
  "apps/brush/data/adam-hand-v1.b9cc17b0a0b3.js": "b9cc17b0a0b325fc055abfb3e932bb5eb593321ef349a285ef40f41dbd1db286",
  "apps/brush/identity/icon-180.png": "48852d12a62485e0f8d9432dcc54917cb120da4d354b6da7e58f0b6dba367472",
  "apps/brush/identity/icon.svg": "41fa02a165d5cec9bfa02aa18a70a8134e8e791260c078a8184e495da2899e92",
  "apps/brush/identity/identity.css": "bb2bf949b87ad9cbb35460b499a395f069587a3f438cc52e26707e36594fa617",
  "apps/brush/index.html": "9e7cd38832c913da14aad61c6719aea50a9e5e705bbc71004dca86f2f636212a",
  "apps/brush/speech.js": "2b2d0e7165bcc281b7877170d8452f054ea283928220d22e084f28350b3e7fb5",
  "apps/brush/templates/FONT_JUICE_Handwriting_Template.pdf": "8ea44e8402b861603f542457072b60864d573771a2855a8ec25ec7c95d0b2fbf",
  "apps/brush/working.css": "7dfe9ffc071e0d886a6d7fea223a29a88269e8b9f3a3630aa91c98813a8120e5",
  "apps/brush/working.js": "df3658bf43c15ae4a3bbc6b79bdd678f0aac812b540dad91ef49959afdd27e8f",
  "apps/cans/assets/IMG_0511.jpeg": "796b165e7591726de41b8a29e6938c037fa9540894c94bf6aeefff6360b190be",
  "apps/cans/command-builder.js": "24e161aa31a755f16cd4aa32fdb03fb10afcad08689dd0d09ab32e8130af6d2d",
  "apps/cans/csv-batch.js": "68861a38acc8f1efe0af2d80b866f4d61be3f7c6700bd98bfb9e8724a948dda1",
  "apps/cans/find-recordings.js": "2e76e5cafc1fe15242771d90951bfc05a5982a85814eb181b89690174517f3da",
  "apps/cans/health.js": "16df4eb856dceccb10dab2d84bcb68332ca207f2e348080aa8355835ca98db33",
  "apps/cans/identity/icon-180.png": "69ea6d32f1a6aa1b3ea6f388a168c3f55f850d91bd52701cb37c933edda7970b",
  "apps/cans/identity/icon.svg": "62b4ae899d230f1f2b190d27205a587c9a2a7d87e252baab68c2e54df780fea4",
  "apps/cans/identity/identity.css": "1be7c1a537045e47886919e36c4dfee5f2666e07ba0aa8b78a0279bd75498f43",
  "apps/cans/index.html": "063bb9cff397f1e47845cd4294e9a0058e5f140219178c81d6177095f8f90cc9",
  "apps/cans/lookup.js": "8d02a7bb831c53b0d44de4b3cb2f243ff0c91d1de0fa31f1660bc93b2c67718f",
  "apps/cans/main.js": "840f3facb5e272b15110d1612cdecf5ced42d7f5336896130a918c2898259c86",
  "apps/cans/prompt-v3.1.js": "7ff81e5932799c1f3db46601fef287c3f867ded2eee3f7880e9f4082896781a6",
  "apps/cans/prompt-v3.css": "1d7a5dbcef56f956044a050d0f2f0336b6917269533a3051537fbb56918de51e",
  "apps/cans/prompt.html": "f379aa22dd332e96bc2d1c014dbaa6a5a5c8242911647d285cd626074d826afd",
  "apps/cans/recipe-v3.mjs": "a4b50e08b7dca57abc993a7534219a41437f7e7650d59b69b8a516c15af53b34",
  "apps/cans/styles.css": "98dcf63017b36f85770b147cb34921cecb4d83e217a724348c3a9d53ebee0d4e",
  "apps/care/index.html": "9d249e3f02c2b8e6fa2955e757d5d47756f0d4cc4235988a6612d9d82840949c",
  "apps/crate-map/core.js": "24072bfb01068fd73712444651bfe20f121d01e6c092abd8cf3e31507c643e1f",
  "apps/crate-map/index.html": "b2ba6889b3ea8192b3e9b3a0991492458bff4e0cd623323d955f043eaad7ac88",
  "apps/crate-map/map.css": "1d2ca4e62a3a7790975223bc17638ee1d29d6a670afefc22ea244b4315908467",
  "apps/crate-map/map.js": "a327c7d38e59600abaa5f7b736fe9c59096576f1e57975d4a0f739e4a9dfe91c",
  "apps/crate-map/starter.json": "66bca1867fe373b09d24895233bec3e0fcc49d8290c30074756aacd740362185",
  "apps/extract/index.html": "935444dcd1b2629a197f95ca48524eb2d0825f0d9773d34b498cabd1887bcd14",
  "apps/play-art/index.html": "7b282dccb33101eea910c0db7de4367a4420ffedf5aa50cd768d2ca30b770dfa",
  "apps/road/app.js": "d98de0b31786f5863a5779e427da21f61a1ebd0664089da2727aa0315509266a",
  "apps/road/cover.jpg": "6e7c76aef7cf11e6fd594575e3b78105e73aa6fb1b99b0a82965fe74d35155ce",
  "apps/road/icon-180.png": "32dec8f39e0866bb7aba3b6bebc98c0a5c9058d28d681718c12293c8294548e8",
  "apps/road/index.html": "30bd5480f4e5fba22773cf99959c7ab0ed4dde9abfc2d827d55dae71c381a525",
  "apps/road/offline.js": "c1d4ab2a1e5d642bf0a00d2e6b3a52b52628e23d148f0acbaa1c6a165731ad7d",
  "apps/road/routes.js": "b998c5aee73ef02499fd016b1596e040b8bf371cec8dba182d33090b5c4a3e13",
  "apps/road/style.css": "19b7ef7efc911d7543757a2eb9c0ede124a85823d9aeb5e1f90581082a2a1729",
  "apps/scan/OCR-NOTICES.txt": "596a822ec69a72897dcdfe4d7c79f6197f21b9b0e164c58847a8d45ecf1b9c4d",
  "apps/scan/apple-touch-icon.png": "899541cf9e900c43080e57022a48a173812a81c02b11d9b583e54f68831b452f",
  "apps/scan/catalogue.js": "5296fc3682a0c5cfef6485873ade9577717849a14c6a68b1637cc69ca1476288",
  "apps/scan/icon-192.png": "cb98355c3916cadfcef99960ae317f45f31a26bfa472706cf96a1c473d6a77b5",
  "apps/scan/index.html": "9847a52bb7ec7a039789e3cd252ca137de7ef0691e7d215e25b240f4e6a72325",
  "apps/scan/pairing.js": "b2f15aea8af5e24b50cf699fbfa5184b8c4cefd69f1af40f766488479664d0b7",
  "apps/scan/recordings.js": "83d16554c803e3369c1373c641413358810f71a4f327f0071db4945e5d0fb9cd",
  "bundle.js": "1eb7e78ef3b7fa8ecb2fa1852710f4ec3b87080aa2185f99b95416026b4623d9",
  "desk.css": "3a5f151f98ba745b64d1f3a56035a201ccb2f0e30629b0531037338fbc64fbab",
  "desk.js": "b11f41aacebec17d65013204b626cce05f6893861ba049e4f40c077abb12b03e",
  "fonts/BarlowCondensed_700Bold_Italic.woff": "129a17e53da9bd2aeb22ac00c228128f41871d15f0698e2b6b4e3651cc93db96",
  "fonts/DMMono_400Regular.woff": "b8fea2f154d05926e926035c5754ca84418236e45e04661a3e6788b2327aca1c",
  "fonts/SpaceGrotesk_400Regular.woff": "5cd5b07030048b683ef324319973633a1d2db715f53214322d4e554b6eb1e1ac",
  "fonts/SpaceGrotesk_700Bold.woff": "04f2b2b2b0a9e625f5fd860e3d2710589277c1bc7fab23839e669e65af9123c9",
  "fonts/barlow-condensed-OFL.txt": "10b0e6bb43166a50fbe7cde2895bd7f703738a5da843acb5c97c95dc9ea26817",
  "fonts/dm-mono-OFL.txt": "f5898de81851415b71431c1a8ea527c88a4e79caeb23936483428d2e911af40c",
  "fonts/space-grotesk-OFL.txt": "18a4de52385f6b988782639d5d0cc1326e5a8c2de9a7f01d7b20d9aedcc60943",
  "guard.css": "a551e71e614a53859e32d4f0ca7c7d71b2e0a5279f34a3cb3f3e32a255528248",
  "guard.js": "f988d31a8030624d86ef4c83c1bd1b32ecfddced7897efead5993a872976aebd",
  "health.js": "2f9126fd5275a700380e43b1efcdd8b13b3e190134e04687f36774a8cc602f5b",
  "home.css": "23c4e763fc563be186573b8a6d9aa78ed9b765ac20085631c9d42c6f3a25f2b0",
  "home.js": "b0b27ac38e3dfe9ff705287168df6efce754591eeb4b8562b54f6563cee7999b",
  "icon-180.png": "886803196b7ac6ba663c33ce4829f46a48b97f5b1c7f6d4c227073cc03babd74",
  "icon-192.png": "9149e1f8031af98c4540c9fabd7f1f5243f9838a083477a03f9fb84e7e976ec6",
  "icon-512.png": "fbbc4407d6ec745c2cc3c399db312eba7cbfabed29f06e5b77ecc4e3e6949699",
  "icon-store.js": "c5f8e7e96c84353f17b7ca7ee19b3cd01aaeb6809d15e50dd6b397f47760e04f",
  "icons.js": "030e504ec1d4d44ec2e472edfb175353e7a4ad2aae1151199905d29dd019a759",
  "index.html": "4c6232e8b0af2ca240eb7cddd237ff34402f5830ce9b3029bb0ca02d98b340c7",
  "manifest.webmanifest": "df9047e20b152abb8bb6581c8ff327f5a285845bc3539d73f1613015fcfbcf5e",
  "penguins.js": "498679aae4b0ceb205139f11fbbadedcaa934b4d8471d2d48f18f17c1da496dd",
  "pins.js": "8986420a42b14ff924836820df89a4326c90ca2242c02027263d606159609e36",
  "pulse.webp": "7b4a3b8ea87977ab385f4588e65d69d7843d776b407ce67f9af591711018dc42",
  "registry.js": "b9e910c9c4eaea421d9442f9d489fa5bfd2920ffc5d3a685427e95d7ebfed0a9",
  "runner.js": "837aa18ff67deff54dcd5d4fe75232bba8861828e0ccba8b0525c41916399c5c",
  "studio.css": "84764f782e2dde2445419195d9ffd32ecee2c98e0b36f793b3ef4ad5889a9c50",
  "studio.js": "4fc8aaeb4b57056845f268ba073ca8f2146711b235137f50130345393d3e91a8",
  "suite.js": "1551439f843780617b3b1c19d9bb1b4e1cfecd80a5b71f861f591ea998284866",
  "offline.js": "48fef39228777402dc5e5eee10bfff5ebe21ca896ebdf950ce4efd9c05d47566"
};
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
  const asset = file === 'index.html' ? new Response("<!doctype html>\n<html lang=\"en-AU\"><head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' blob: data:; media-src blob: data:; frame-src 'self' blob:; connect-src 'self' https://raw.githubusercontent.com/jujubeans85/; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'\">\n<meta name=\"referrer\" content=\"no-referrer\">\n<meta name=\"theme-color\" content=\"#06060e\">\n<meta name=\"color-scheme\" content=\"only dark\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-title\" content=\"JUICE OS\">\n<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n<title>JUICE OS</title>\n<link rel=\"manifest\" href=\"manifest.webmanifest\">\n<link rel=\"apple-touch-icon\" href=\"icon-180.png\">\n<link rel=\"icon\" href=\"icon-192.png\">\n<link rel=\"stylesheet\" href=\"home.css\">\n<link rel=\"stylesheet\" href=\"desk.css\">\n<link rel=\"stylesheet\" href=\"studio.css\">\n<link rel=\"stylesheet\" href=\"guard.css\">\n</head><body>\n<main id=\"home\">\n<div id=\"canvas\" aria-hidden=\"true\"></div>\n<header id=\"top\">\n<h1><svg viewBox=\"0 0 48 38\" aria-hidden=\"true\"><path fill=\"currentColor\" d=\"M2 25 12 3h7L9 25zm11 0L23 3h7L20 25zm11 0L34 3h11l-9.4 21C31 34 24 36 14 36H1l3.3-7H17q5.2 0 7-4Z\"/></svg>JUICE<span>OS</span></h1>\n<div class=\"tools\">\n<button id=\"offline\" class=\"glass\" aria-label=\"Offline status and installation\"><i></i><span id=\"offlabel\">Checking offline</span></button>\n<button id=\"iconStudio\" class=\"glass\" aria-label=\"Juice Swapper\"><span data-icon=\"studio\"></span><b>Juice Swapper</b></button>\n<button id=\"library\" class=\"glass round\" aria-label=\"Manage apps\" data-icon=\"grid\"></button>\n<button id=\"wall\" class=\"glass round\" aria-label=\"Wallpaper and type\" data-icon=\"photo\"></button>\n<button id=\"settings\" class=\"glass round\" aria-label=\"Settings\" data-icon=\"settings\"></button>\n</div></header>\n<div class=\"mid\"><div id=\"clock\"><div id=\"digits\"><span id=\"hours\"></span><span id=\"dots\"><i></i><i></i></span><span id=\"minutes\"></span><small id=\"period\"></small></div>\n<div id=\"date\"></div></div></div>\n<section id=\"dock\" class=\"glass\" aria-label=\"Apps\"></section>\n<noscript>Open JUICE OS in Safari with JavaScript enabled.</noscript>\n</main>\n<div id=\"work\" hidden><header id=\"chrome\">\n<button id=\"closeApp\" class=\"ctl\" aria-label=\"Return home\"><span data-icon=\"home\"></span><span>Home</span></button>\n<strong id=\"appTitle\"></strong>\n<button id=\"appUpdate\" class=\"ctl\" aria-label=\"Update JUICE OS\" aria-haspopup=\"dialog\"><span data-icon=\"update\"></span>Update</button>\n<button id=\"more\" aria-label=\"App details\" data-icon=\"more\" class=\"round ctl\"></button>\n</header><div id=\"surface\"></div></div>\n<dialog id=\"modal\" aria-labelledby=\"title\"><header><button id=\"previous\" class=\"ctl round\" data-icon=\"back\" aria-label=\"Back\"></button><h2 id=\"title\"></h2><button id=\"dismiss\" class=\"ctl round\" data-icon=\"close\" aria-label=\"Close\"></button></header><div id=\"panel\"></div></dialog>\n<div role=\"status\" id=\"toast\" hidden></div>\n<script src=\"icons.js\"></script>\n<script src=\"runner.js\"></script>\n<script src=\"desk.js\"></script>\n<script src=\"registry.js\"></script>\n<script src=\"acorn.js\"></script>\n<script src=\"guard.js\"></script>\n<script src=\"bundle.js\"></script>\n<script src=\"icon-store.js\"></script>\n<script src=\"penguins.js\"></script>\n<script src=\"pins.js\"></script>\n<script src=\"studio.js\"></script>\n<script src=\"suite.js\"></script>\n<script src=\"health.js\"></script>\n<script src=\"home.js\"></script>\n<script src=\"offline.js\"></script>\n</body></html>\n", {headers:{'Content-Type':'text/html;charset=utf-8'}}) : await fetch(resolveAsset(file), options);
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
