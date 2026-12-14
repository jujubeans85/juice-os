# JUICE OS

An always-dark iPad Home Screen for small, trusted HTML apps. Install once, then add files locally. The web app and the self-contained Folio edition come from the same source.

## Start on iPad

1. Open [JUICE OS](https://jujubeans85.github.io/juice-os/) in Safari. Use **Share → Add to Home Screen**, enable **Open as Web App**, then tap **Add**.
2. Launch that icon once online. Wait for **Offline ready**. Close it and relaunch in Airplane Mode.
3. Tap **Add app** to import HTML, a ZIP or a folder. If the folder picker is unavailable, use **Compress** in Files first. Text, Markdown, PDF and small reference ZIPs can also be saved. Imports are copies, so keep your originals.
4. Use the picture button to pick a wallpaper and clock type. Open **My apps → •••** to move, hide or update an app. The globe opens a separate website with its own data and network requirements.
5. For a single-file install, [download the Folio ZIP](https://github.com/jujubeans85/juice-os/raw/refs/heads/main/docs/JUICE-OS-Folio.zip). Extract in Files and import JUICE-OS.html into Folio. Reuse that entry when you update.

## Move an existing setup

- In the original installation use **Settings → Back up to Files**. Open the new installation from its intended Home Screen icon, then use **Settings → Restore**. Restore replaces the destination data. Use a trusted backup. Check your pins and saves before removing any older copy.
- **Message Desk** opens with four empty slots. Its own **Restore** also reads the original pilot JSON. Approval and pause are local review flags. Nothing sends messages or changes phone automations.
- **Perch Studio** accepts an existing portable Perch HTML, the portable ZIP or the earlier JUICE-OS.html containing Perch. Tap its tile to install once from Files. Restored collections retain the same app ID. To replace the code later, use the tile’s options.
- **JUICE J FM**, **JUICE Scanner** and **Card Press** link to their original locations.

## Privacy and updates

The code in this repository and the published site are public. Only generic examples are bundled. Personal drafts, files, photos and Perch exports belong on the device. Imports and backups never need to be committed. Backups are plain JSON, so store them privately.

A browser origin can be shared across different paths on the same domain, including other GitHub Pages projects. A separate database name does not isolate a site from other scripts on that origin. Use a dedicated private origin for sensitive work. An unlocked device can expose local data. Removing an installation, clearing site data or storage pressure can erase saves. Safari, Home Screen apps and Folio can have different local stores.

Check for shell updates under **Settings → Installation & updates**. Finish editing and close all windows when an update is ready. Use **Check & repair offline files** if the integrity check fails. To replace an imported app, choose **My apps → ••• → Install update**. Rollback switches code and keeps current saves. Back up first if the data format changes.

## Extend

For ChatGPT exports, request a single UTF-8 HTML file, dark styles, inline scripts, embedded media, stable versioned localStorage keys, a backup and validated restore. Keep the compiled app below 12 MiB. The sandbox provides a per-app string store with up to 1,048,576 key and value characters combined. Server requests, IndexedDB inside the tool, native alerts, popups and device permissions are unsupported. Import only trusted code. The sandbox is not a guarantee against hostile scripts.

ZIP32 packages support stored and deflated files, up to 512 entries and 32 MiB expanded. Prefer a single index.html with simple relative assets. Modules and runtime loading may require a separate host. Review warnings before installing.

Ordinary imports require no build. For a new permanent shortcut, add a stable ID, name, HTTPS URL, icon and tint to assets/apps.json with kind link. Keep registry IDs stable across versions. App source and saves use separate keys in IndexedDB. Message Desk uses juice.os.github.desk.v2. Never put local exports in the registry.

## Release

Use Node 24 and zip. Run these commands from the repo root.

```sh
node build.mjs
node --test tests/*.mjs
```

Commit source and generated docs together. The build writes the registry, scoped offline worker, asset hashes, standalone HTML and Folio ZIP. The worker rejects mixed releases. The generated wallpaper is included. Its optional source is in assets. Font licences are in docs/fonts.

The main branch is the source of truth. Publish the contents of docs as a static site, preserving the exact bytes. The gh-pages branch holds a release snapshot at its root. If Pages needs manual activation, select **Settings → Pages → Deploy from a branch → main → /docs → Save** for automatic publication on future main pushes. Keep the current site address so existing browser storage remains accessible.
