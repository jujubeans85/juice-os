# JUICE OS backup and recovery

## Start with a clean test

Keep the original installation. Launch the standalone HTML as a separate top-level app in a trusted offline host. Do not put the whole launcher inside JUICE OS's own app sandbox. It needs IndexedDB, localStorage, Web Crypto and a working file picker and download path. A file preview that displays HTML without executing scripts cannot run the app. Verify that the new host retains changes across restarts.

If you already use the published 1.1 app, export your JSON on the original device using the original icon. Keep that readable file private. Import it into an empty test installation with **Settings → Verify or restore**. Check the content before confirming replacement. Create and verify an encrypted baseline there. A separate installation sees a snapshot. Back it up again after further changes to the original, or update the original shell in place after testing.

## Recovery boundaries

- **Full .juice** covers the JUICE OS catalogue, active and previous imported files, app save dictionaries keyed by ID, clock and wallpapers, dock order and hidden entries, installed Perch, Message Desk notes and pin flags, named Shortcut tiles and icon history. It cannot obtain the content of external websites or the Apple Shortcuts themselves.
- **Single .juice** captures a complete item. A file stands on its own. A recurring practice of a full baseline plus individual changed items avoids a dependency chain. Restore the baseline first, then the newest individual copies. A later full restore replaces earlier imports. A single file carries no record of deletions elsewhere. Take a new full backup after reorganising, deleting, or changing wallpapers.
- **Legacy JSON** uses juice-os-v1. Full export only. The 500 MB decimal limit remains on both directions. Reading it still parses one complete object. Treat any unencrypted file as sensitive and unauthenticated. Only import trusted sources. Structural validation cannot detect every edit to plain JSON. The original 1.1 reader predates Pin's shortcut kind.
- **Live data** remains in the existing browser database and Desk's localStorage. A password does not lock JUICE OS or isolate same-origin scripts. Restoring writes readable data to that host. Protect the device, choose a trusted isolated origin, keep recovery files off-device and never commit them. Clearing site data, removing a host or storage pressure can remove the local copy. The app cannot recover a lost password.

## Implementation

The shell retains the juice.os.github database and store, cfg revision, file.* references, state.* keys and the Desk v2 and pilot keys. Restores allocate fresh internal file references. App IDs stay stable. The standalone release and web worker derive from the same scripts through build.mjs. No third-party cryptography, remote libraries, account or network service is required.

The JOSARCH v1 wire layout is documented in docs/archive.js. Web Crypto derives a non-exportable AES-256-GCM key from the exact password bytes using PBKDF2-HMAC-SHA-256, 600,000 iterations and a new 16-byte salt. A random eight-byte prefix plus a per-file counter gives distinct 96-bit IVs. Each 128-bit tag authenticates the header, index, kind, length and ciphertext. A required encrypted end marker and exact length check reject truncation and trailing bytes. The header and file size are visible. Catalogue contents are encrypted. Never reuse the demo password.

The encrypted inner format uses [name, last, text] records. Each text segment holds up to 192 Ki UTF-16 code units. JSON preserves surrogate pairs across boundaries. The header contains the catalogue without bodies, wallpaper data or artwork. Ordered photo and icon records follow, then file bodies in catalogue order with their previous versions, per-ID saves, and Desk where applicable. The reader checks the sequence, content and scope. Header text is limited to 8 Mi characters. Encrypted format guards stop at 2 GiB or 65,536 data frames. These are defensive bounds, not tested iPad capacities.

Only one app body or save is read at a time. Encryption batches output into Blob parts. The final download Blob, individual app bodies, catalogue, wallpapers and browser buffers still consume resources. Available storage, browser behaviour and the largest item determine peak use. The existing cfg record includes all wallpaper data. A one-item backup excludes other bodies and wallpaper payloads but still checks the catalogue revision. Free space is needed for both old and staged data during recovery.

## Verification and failure handling

A download request cannot establish that Files saved the copy. Re-selection compares the prepared fingerprint, reads the whole file, authenticates every encrypted frame and validates the model. A separate later check records a null prepared-file match. The receipt's fingerprint is SHA-256 over the concatenated raw SHA-256 digests of consecutive 1 MiB file slices, including any short final slice. It differs from a conventional whole-file checksum. The receipt is a readable, unsigned record of verification at one time. A matching receipt cannot establish who created the backup or whether an application will run correctly.

Preview does not modify live storage or launch imported code. After confirmation a second pass stages bodies and saves under a fresh random token, verifies the file again and checks for newer catalogue, save and Desk revisions. The final IndexedDB transaction updates references, relevant saves and catalogue together. Staging failures keep the previous catalogue. An interrupted restore is detected by a temporary journal and cleaned up on next launch. Web Locks serialise restores when available. A host without Web Locks waits for a 15-minute stale-job threshold before reclaiming interrupted work.

IndexedDB and localStorage do not share a transaction. A temporary journal records the two Desk values before the switch. On abort or restart recovery can undo the provisional value while leaving a different later edit intact. Close every other window first. Storage eviction, a host crash or concurrent use from an old version can defeat software recovery. Retain a verified independent copy.

## Verify the proposed source patch locally

Use Node 24 and zip on a clean checkout of jujubeans85/juice-os at d2874e2ead2fa3e6d29a30ee02b75f537789d8fb. Adjust the patch path for your local folder. The patch omits generated outputs for review. Rebuild them before considering a release.

```sh
git apply --check ../JUICE-OS-Backup.patch
git apply ../JUICE-OS-Backup.patch
node build.mjs
node --test tests/*.mjs
unzip -t docs/JUICE-OS-Folio.zip
unzip -p docs/JUICE-OS-Folio.zip JUICE-OS.html | cmp - docs/JUICE-OS.html
unzip -p docs/JUICE-OS-Folio.zip Start-here.txt | cmp - assets/Start-here.txt
```

Optional integration tests use Python 3.9+, Linux WebKitGTK 4.1 and an X11 display. They load the local HTML in a fresh ephemeral profile with fictional records and simulated file controls.

```sh
python3 tests/run-browser.py recovery
python3 tests/run-browser.py interruption
python3 tests/run-browser.py volume
```

Keep source and generated release files together if publishing later. Never include private exports. No publication is part of this proposal.

## Engineering references

- [Web Crypto AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams)
- [Web Crypto password key derivation](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey)
- [OWASP PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2)
- [WebKit storage policy and eviction](https://webkit.org/blog/14403/updates-to-storage-policy/)
