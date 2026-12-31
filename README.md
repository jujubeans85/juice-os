# JUICE OS

An always-dark iPad Home Screen for small, trusted HTML apps. Install once, then add files locally. The web app and the self-contained Folio edition come from the same source.

## Start on iPad

1. Open [JUICE OS](https://jujubeans85.github.io/juice-os/) in Safari. Use **Share → Add to Home Screen**, enable **Open as Web App**, then tap **Add**.
2. Launch that icon once online. Wait for **Offline ready**. Close it and relaunch in Airplane Mode.
3. Tap **Add app** to import HTML, a ZIP or a folder. If the folder picker is unavailable, use **Compress** in Files first. Text, Markdown, PDF and small reference ZIPs can also be saved. Imports are copies, so keep your originals.
4. Use the picture button to pick a wallpaper and clock type. Open **My apps → •••** to move, hide or update an app. The globe opens a separate website with its own data and network requirements.
5. For a single-file install, [download the Folio ZIP](https://github.com/jujubeans85/juice-os/raw/refs/heads/main/docs/JUICE-OS-Folio.zip). Extract in Files and import JUICE-OS.html into Folio. Reuse that entry when you update.

## Health & updates

Tap **Update** next to the app title to check the latest built-in release published from GitHub. The running app stays open. When you see **Update ready**, save, close every JUICE OS window and reopen. Offline checks use the installed files. Folio users can download the new launcher ZIP from the same panel and replace their original entry after backing up.

For a local HTML app, **Update → Check GitHub file** accepts a public HTML or ZIP link on the main branch of jujubeans85. Use a self-contained HTML file or include the assets in a ZIP. The link stays on this device. GitHub receives the requested public file path only when you tap the button. JUICE OS checks the download and shows a review before installation. The current code stays available for rollback. Save and reopen the app to switch versions. Use Files for private sources.

Open [Health & updates](https://jujubeans85.github.io/juice-os/?health=1) or tap the status light at the top of Home. **Check & repair** runs immediately. **Daily** is the default. Choose **Every 6 hours** or **Weekly** for this installation.

- JUICE OS verifies the release files on launch. It checks for a new release when due, on reconnect, or when requested. While open, it checks the schedule every five minutes. A check missed while the app was closed runs when you return. The browser may also check for new service workers during navigation.
- The dashboard lists the launcher, nine built-in apps, Juice Swapper and Message Desk. A verified result covers file integrity. It cannot confirm a live service, device permission, or every feature. Damage is repaired from matching release files when online. A failed or partial update leaves the active version in place.
- **Update ready** means the browser has staged a new release. Save edits and close every JUICE OS tab and window. Reopen the usual icon. There is no forced reload. Website links, Apple Shortcuts and third-party servers remain external.
- Private imports and installed Perch Studio are checked locally against their saved fingerprints. No imported code runs during a check. Health checks do not open your app saves. Use **Manage apps & updates** for a reviewed replacement. The local Folio edition checks imports on the same schedule. Back up and replace its file manually to update the launcher.

### Crate Map

[Open Crate Map](https://jujubeans85.github.io/juice-os/?app=crate-map) from the dock. The public edition includes local covers and searchable tracklists. Tap the star to pin a crate, tap a cover to browse the list or export JSON or CSV. Playback and the music history globe require a connection. Choose Updates to open the owner-only edition.

The map checks for public catalogue changes on launch, return, reconnect and every 30 minutes while visible. Checks only request fixed source paths. Search text and pins stay local. Changed public data must match the revision produced by CRATE_MAP/music_lists.py. Updates go to IndexedDB separately from the shell release. The last verified copy survives unsuccessful updates. Clearing site data can remove pins and updates.

To regenerate the public starter run `node build-crate-map.mjs /path/to/public/JUICE/CRATE_MAP` before the normal build. Only use the canonical public checkout. Never place an owner overlay, a private starter or a private offline export in this repository. The public host cannot request owner data through the private sync channel. The single-file Folio launcher opens the hosted edition.

### Cans on iPad

Open [Cans → a-Shell health](https://jujubeans85.github.io/juice-os/?app=cans#health). Each newly generated batch runs an offline version check before starting. Old copied commands and exported scripts keep their old behaviour. Once a week Cans reminds you to review the tools.

1. Tap **Copy local check** and paste into a-Shell. Check the yt-dlp version, its declared EJS requirement and the Apple WebKit package. A plugin installed manually may have no package record. If FFmpeg is built into a-Shell, use **Copy FFmpeg check** for its version.
2. To update between batches, tap **Copy updater**, paste in a-Shell and type `UPDATE` when prompted. A blank answer cancels. The updater checks stable release metadata on PyPI, requests only wheels for yt-dlp, compatible EJS and Apple WebKit in a single pip operation, then verifies package versions. It leaves pip and FFmpeg alone. If interrupted, check the installed set again.
3. Tap **I ran the check** to reset the seven-day reminder. This records a date, never a successful result. The browser cannot read a-Shell's packages or run an unattended installation.

## Included in JUICE OS 1.4

The web edition serves Juice Brush, Play Art Layers, Between Beeps, Juice Scanner, Juice Cans, Crate Map, Extract Juice, Hit the Road Juice and Care Desk from `docs/apps/`. Juice Swapper uses the same editor as the toolbar. The shell caches their static files as one release. Each tool opens only when tapped. Use Home to exit. Save edits before returning home.

- [Play Art Layers](https://jujubeans85.github.io/juice-os/?app=play-art) opens local Play Art 1.5 files offline or a shared piece online. Keep invitation links out of the repository.
- [Extract Juice](https://jujubeans85.github.io/juice-os/?app=extract) copies the first compatible AAC track from a standard MP4 or MOV to M4A. For other browser-decodable files, select 24-bit WAV. Preview and save before leaving. No video is uploaded or deleted.
- In **Juice Scanner**, choose the screenshots together. **Auto to Cans** is on by default in JUICE OS. It waits for the last image, joins stacked artist and title lines where there is supporting evidence, and checks saved and bundled links first. Paste or scan one line per track (Artist – Title) or two lines per track, in either order. Mixed blocks are supported. If the preview has ambiguous pairs, choose the explicit line order. Previous editable scans keep their raw text. To correct a layout tap the image and choose the reading order. **Stop lookup** pauses the run. **Resume & send** or **Match & send** picks it up again.
- Scanner and Cans look for a YouTube video credited to the exact artist and track in TheAudioDB. A music video can differ from the album recording. Ambiguous links stay available for review. A missing result or an outage sends the audio search to SoundCloud. If the primary provider fails, both apps skip it for the rest of the batch. Scanner can also find YouTube recording links through Wikidata and MusicBrainz. One slow catalogue cannot discard another catalogue’s result. A completed search with no match stays in the batch for review. Interruptions and simultaneous provider failures keep the scan available for retry.
- Photos stay on the device. Online searches use the artist and title with TheAudioDB, SoundCloud, MusicBrainz and Wikidata. SoundCloud uses the bundled public CRATE MAP catalogue, recording references and matching public track widgets. It has no authenticated keyword search in this web edition. A catalogue entry can later go offline.
- [**Juice Cans**](https://jujubeans85.github.io/juice-os/?app=cans) accepts a CSV with just `artist,title`, including a full Scanner export with zero recording links. Paste up to **250 URLs** per batch, one per line, or use **Import CSV or retry TXT**. Scanner transfers and imports share the same 250-row limit, including tracks still to search. Keep **Auto-find** on to fill gaps. Existing recording links keep their order. Cans honours a selected service and otherwise favours YouTube. It queues duplicate links once. Search pages and raw screenshot text never enter the download list.
- Cans checks the bundled catalogue first. Browser lookup sends artist and title to TheAudioDB and checks SoundCloud track widgets. You can pause it, retry, or tap **Review tracks** to correct details. For screenshot exports with strong evidence of a split layout, the pairing switch lets you compare inferred tracks with the original rows before editing. Turn off Auto-find before importing to use only supplied links.
- Copy or save the usual batch at any point. When run in a-Shell, it searches YouTube and then SoundCloud via yt-dlp for still-missing public recordings and downloads unique matches in order. Video searches use YouTube only. Whole playlists disable search. Check the format folder in CRATE for unmatched credits in a retry CSV and failed links in a retry TXT. Missing artists, missing titles and private rows need review in Cans. **Save clean links** exports direct URLs only.
- [**Cans → MP3 → External player**](https://jujubeans85.github.io/juice-os/?app=cans) saves MP3s to a writable folder on a connected player or drive. Run [`pickFolder`](https://github.com/holzschu/a-shell#sandbox-and-bookmarks) in a-Shell, select the device’s music folder, then paste **Copy Player Batch** in the same window. Check the printed path and enter `y` to confirm. For a saved script, leave it in a-Shell’s Documents and run `sh "$HOME/Documents/cans-batch-mp3-player.sh"` from the selected folder. The player needs to appear in Files. Cans uses a-Shell’s working folder and cannot identify the physical device. Keep it connected until the batch finishes. Retry lists and recovery logs stay in `CRATE/MP3`. **This device** is the default when opening Cans. Other formats keep their usual folders.
- Turn off **Auto to Cans** to stay in Scanner and check both platforms. Use **Save CSV** or **Copy TXT** even when there are zero links. **Copy links** and **More exports → Recording URLs only · CSV** export direct links. Cans ignores search and raw text columns in full CSVs.
- In **Between Beeps**, tap **Juice Brush** to load the bundled recording in Music. A separate tap starts playback.
- A fresh install provides the apps. It never copies another device’s data. Use Care Desk’s own **Save encrypted backup** and **Restore backup** for the log. Brush sheets, Scanner catalogues, Cans recipes and route preferences have independent storage. Keep original files for any items you imported yourself.
- The lightweight Folio edition includes Message Desk, Juice Swapper, Pin and GUARD. Its suite tiles open the web edition. Use the Home Screen edition for the complete offline set.

## JUICE Pin and Juice Swapper

**Add app → Apple Shortcut** accepts an exact name from your Apple Shortcuts collection, or a plain run or editor link. **Yes, pin** adds a bolt tile. Tap the tile to run the original. **No** closes without saving. JUICE OS cannot check what exists on your device. Test with a harmless shortcut first. Each shortcut may require its own permissions or network connection.

For custom art choose **Juice Swapper → Shortcut**, enter the name, then **Create shortcut → Yes**. The artwork and pin save together. The same target reuses the same tile. A hidden pin reappears if you pin it again. In **My apps → •••**, change the label without changing the destination, use **Change linked shortcut** after a rename in Apple Shortcuts, or copy the run link for use elsewhere. Removing a tile leaves the original in Shortcuts.

**JUICE Pin** is an optional native picker. Use **Set up the picker once** in the Apple Shortcut panel. Then choose **JUICE Pin → select shortcut → Copy link**, return to the panel and tap **Paste**. Paste is user-initiated. Use the system paste menu if the viewer blocks the clipboard. If app links are blocked by your viewer, use Apple Shortcuts directly.

Names and icons live in your local catalogue and appear in readable backups. Only plain names are stored. The launcher builds Apple's run and edit links itself. It rejects extra URL parameters and callbacks. Imported HTML never receives permission to create tiles. Existing website validation stays HTTPS-only. A backup containing shortcut tiles requires this version or a newer compatible build. Keep an older backup for older releases.

### Juice Swapper

Open **Juice Swapper** on the top bar (pen icon on small screens) or **My apps → ••• → Juice Swapper**. Pick a penguin, camera image, screenshot or photo. You can also drop or paste an image when the viewer supports it. **Sketch** opens the drawing pad. Tap **Done** before moving a sketch. **Fill** crops a square, **Fit** shows the full picture. Drag or use arrow keys to position it. Pinch or use Zoom, then set an inset, shape and background. Camera and HEIC decoding depend on the viewer. Try a JPEG or PNG under 35 MB if needed.

- **JUICE OS** → select an app → **Swap icon** → **Yes**. **No** leaves the draft open. Closing discards the draft. Only the selected tile changes. Hidden apps stay hidden. Websites retain their badge. Reopen the studio and choose the same app for **Undo swap**. One previous state per app survives a restart and backup. **Forget artwork** or **Clear history** removes the saved images for that app on this device, including the undo copy.
- **iOS Home** → **Save PNG** to Files → enter an existing shortcut name → **Open in Shortcuts**. For a new app launcher, use **Starting with an app? → New shortcut** and add **Open App**. Go to **Details** → **Add to Home Screen** → tap the icon → **Choose File** → select the PNG → name it → **Add**. This adds a separate shortcut. A web page cannot change another app’s original icon. See [Apple’s shortcut editor link](https://support.apple.com/guide/shortcuts/apda283236d7/ios) and [Home Screen instructions](https://support.apple.com/guide/shortcuts/apd735880972/ios).
- **Offline files** are generated from the same editor. `docs/JUICE-OS.html` contains the whole launcher and local swaps. `docs/JUICE-Icon-Studio.html` is the export-only edition, with no catalogue or access to app saves. Open either in a viewer that runs JavaScript. The integrated launcher needs IndexedDB to save. Test in an isolated copy before replacing a working installation.

### Data contract

The existing database, store, app IDs, registry, symbols, document keys, Message Desk and manifest scope stay in place. A successful change writes through the same revision-checked transaction as the rest of the catalogue. Only confirmed, flattened 256 × 256 PNG tiles are saved in the optional `config.iconArt` list. An entry holds `id`, `current` and `previous`. A null slot uses the app's underlying symbol and tint. An image change never edits that symbol. Removing an app removes its history. An undo exchanges the two states. Replacing again drops the older history. The 1024 × 1024 export is rendered from the live draft, so save it before closing the editor. Source photos and sketch strokes stay in memory during editing.

The existing `juice-os-v1` backup accepts 1.1 files without artwork. The new reader checks ownership, duplicates, PNG type, dimensions, lengths, checksums and decoding of both slots before it offers to replace any data. Restoring replaces the destination, including its icon history. Keep a pre-upgrade backup privately. A 1.1 client displays its original symbols and cannot manage the new images. Same-origin pages may share storage. Backups are unencrypted. The editor makes no image uploads. Exporting a file to a synced location or sharing it is up to you.

## JUICE GUARD

**Add app** and **My apps → ••• → Install update** check imported code on this device before installation. Folders, drops and Perch use the same approval step. GUARD never fetches a flagged address. The report shows the site without credentials, path or query. A listed capability means code refers to it, even when it is inside a branch that never runs.

Choose **Cancel** if a destination or capability is a surprise. An unflagged result cannot prove safety. When you approve an update, the replacement code can access that app’s existing saves. **Review installed code** lets you inspect a saved version. Older apps and restored backups require a new local approval before opening.

This is an app-level preflight check. It cannot scan iOS, identify all malicious code or guarantee containment. The runner still allows scripts and downloads in an isolated frame. Script may navigate that frame. See [scope, testing and the preview build](GUARD.md).

## Move an existing setup

- In the original installation use **Settings → Back up to Files**. Open the new installation from its intended Home Screen icon, then use **Settings → Restore**. Restore replaces the destination data. Use a trusted backup. Check your pins and saves before removing any older copy.
- **Message Desk** opens with four empty slots. Its own **Restore** also reads the original pilot JSON. Approval and pause are local review flags. Nothing sends messages or changes phone automations.
- **Perch Studio** accepts an existing portable Perch HTML, the portable ZIP or the earlier JUICE-OS.html containing Perch. Tap its tile to install once from Files. Restored collections retain the same app ID. To replace the code later, use the tile’s options.
- **JUICE J FM** and **Card Press** link to their original locations.

## Privacy and updates

The code in this repository and the published site are public. The original Between Beeps recording, artwork and shared type assets are public. No personal care log is included. Personal drafts, files, photos and Perch exports belong on the device. Imports and backups never need to be committed. Backups are plain JSON, so store them privately.

A browser origin can be shared across different paths on the same domain, including other GitHub Pages projects. A separate database name does not isolate a site from other scripts on that origin. Use a dedicated private origin for sensitive work. An unlocked device can expose local data. Removing an installation, clearing site data or storage pressure can erase saves. Safari, Home Screen apps and Folio can have different local stores.

Use **Settings → Health & updates** to review the latest verification and update status. To replace an imported app, choose **My apps → ••• → Install update**. Rollback switches code and keeps current saves. Back up first if the data format changes.

## Extend

For ChatGPT exports, request a single UTF-8 HTML file, dark styles, inline scripts, embedded media, stable versioned localStorage keys, a backup and validated restore. Keep the compiled app below 12 MiB. The sandbox provides a per-app string store with up to 1,048,576 key and value characters combined. Server requests, IndexedDB inside the tool, native alerts, popups and device permissions are unsupported. Import only trusted code. The sandbox is not a guarantee against hostile scripts.

ZIP32 packages support stored and deflated files, up to 512 entries and 32 MiB expanded. Prefer a single index.html with simple relative assets. Modules and runtime loading may require a separate host. Review warnings before installing.

Ordinary imports require no build. For additional bundled apps use a unique ID and kind suite, put the static entry under docs/apps/ID/index.html and run the release tests. Bundled apps are trusted same-origin code. Never promote imported HTML to this list automatically. For a new permanent shortcut, add a stable ID, name, HTTPS URL, icon and tint to assets/apps.json with kind link. Keep registry IDs stable across versions. App source and saves use separate keys in IndexedDB. Message Desk uses juice.os.github.desk.v2. Never put local exports in the registry.

## Release

Use Node 24 and zip. Run these commands from the repo root.

```sh
node build.mjs
node --test tests/*.mjs
```

Commit source and generated docs together. The build writes the registry, scoped offline worker, asset hashes, standalone HTML and Folio ZIP. The worker rejects mixed releases. The generated wallpaper is included. Its optional source is in assets. Font licences are in docs/fonts.

The main branch is the source of truth. Publish the contents of docs as a static site, preserving the exact bytes. The gh-pages branch holds a release snapshot at its root. If Pages needs manual activation, select **Settings → Pages → Deploy from a branch → main → /docs → Save** for automatic publication on future main pushes. Keep the current site address so existing browser storage remains accessible.
