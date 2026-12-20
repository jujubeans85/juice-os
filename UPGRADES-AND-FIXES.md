# JUICE OS — Upgrades & Fixes

**20 December 2026 · iPad**  
**First test** — With deletion disabled, share one disposable screen recording, then reopen the M4A in `On My iPad/DROP/` and play it to the end. Verify the exact source before testing deletion.

| Work | Confirmed | Still open |
| --- | --- | --- |
| Extract Juice · Share Sheet | [Web extractor](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/docs/apps/extract/index.html#L116-L143) processes a file after selection. | Finish and test the iPad Shortcut with one shared video. |
| Automatic audio into DROP | AAC copy passed MP4 and MOV tests. The web app offers manual Save. | Save a unique M4A automatically, reopen it and check it. |
| Source deletion | The web app leaves the original alone. | Block deletion unless the exact shared recording and output both pass checks. |
| Juice Cans retries | [Retry logic](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/docs/apps/cans/command-builder.js#L61-L162) passed four simulated modes. | Confirm a real replacement in a-Shell without importing a TXT again. |
| ACTIVE / DROP | JUICE Tidy 1.0 passed sample filing, deduplication and Undo tests. | Verify bookmarks, exclusive moves and recovery on iPad. |

## Confirmed working in tests

- [x] **Extract Juice** — At [7184459](https://github.com/jujubeans85/juice-os/commit/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9), two-second AAC samples in MP4 and MOV produced audio-only M4As. Decoded audio matched each source. The extractor rejected video without an audio track.

- [x] **Juice Cans** — [Stream checks, alternate formats and failed-link TXT](https://github.com/jujubeans85/juice-os/commit/abb3add6d209b4ae6b63bb931bd5183dc5de0360) and [automatic replacements](https://github.com/jujubeans85/juice-os/commit/fa7ec059368e4087c6bbd7bf256d1afa7cc1dfcd) are on main. The [offline test](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/tests/cans-retry.cjs) passed MP3, WAV, VIDEO and VID + AUD with a simulated downloader. It continued past a 403 and rejected wrong-artist and remix candidates.

- [x] **JUICE Tidy** — In temporary folders, preview left originals in place. Duplicate-only mode moved and restored 2 of 2 files. Full filing moved and restored 4 of 4. The test used Linux exclusive moves. The native iPad move operation still needs testing.

## Pending implementation and iPad checks

### 1. Extract Juice from the Share Sheet

1. In Apple Shortcuts, enable [Show in Share Sheet](https://support.apple.com/en-lamr/guide/shortcuts/apd163eb9f95/10.0/ios/27) for **Extract Juice**. Limit input to media and choose [Stop and Respond](https://support.apple.com/en-euro/guide/shortcuts/apd8195f96d6/ios) for missing input.
2. Require one video. Keep the original **Shortcut Input** as `Source` before encoding. Remove any latest-photo lookup. Use the [web app](https://jujubeans85.github.io/juice-os/?app=extract) for manual selection and saving.

- [ ] Share one screen recording from Photos and one video from Files separately. Confirm the selected clip enters each run.
- [ ] Try no input, a still photo and two videos. Each must stop before writing or deleting anything.

### 2. Save the audio in DROP

1. Run **Encode Media → Audio Only** on `Source`. Give the M4A a unique name and set **Save File** to `On My iPad/DROP/`. Disable overwriting and the destination prompt after selecting the folder.
2. Reopen the saved file from DROP. Check nonzero size, a readable audio track and duration against the recording. Compare SHA-256 of the encoded audio with the reopened file. Report the saved name or the failure.

- [ ] Check the first and last sounds of a short and a long recording. Repeat the same filename and confirm both outputs survive.
- [ ] Test a video with no audio track, denied folder access and a cancelled save. Each must keep the source and skip deletion.

### 3. Protect the original

1. Keep deletion disabled during setup. Only offer it after the saved audio passes every check and `Source` still identifies the exact original screen recording in Photos.
2. Require confirmation during the pilot. A recording flag alone cannot identify an item. If the input is a copy, a Files item or ambiguous, keep it. Report “Audio saved, original kept” when appropriate.

- [ ] Make two throwaway recordings. Share the older one. Confirm the newer one stays untouched when deletion of the older one is approved.
- [ ] Decline deletion, interrupt verification and test a mismatched file. In every case both recordings must survive.

### 4. Verify Cans replacement uploads

1. In [Juice Cans](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/docs/apps/cans/index.html#L53-L75), enable **Auto-find replacement uploads** and turn off **Include whole playlists**. Use **Copy Batch Download** to generate a fresh command. Run it in a-Shell with `yt-dlp` and FFmpeg.
2. For an eligible public track, both formats must fail before lookup. Cans uses artist and title to try one matching YouTube upload, then one SoundCloud upload for audio. Video uses YouTube only. Missing credits can leave a track unresolved.

- [ ] Run a mixed batch with a good link, a recoverable failure and an unresolved link. Verify the right recording plays and later tracks finish without a TXT reimport.
- [ ] In `~/Documents/CRATE/`, check the format folder. `Cans-recovered-*.log` must pair old and new links. `Cans-retry-*.txt` must contain only unresolved links.
- [ ] Check playlist mode and auto-find off both skip lookup. Verify a different artist or remix never replaces the intended recording.

### 5. Organise ACTIVE / DROP only

1. Use the exact top-level folder names `On My iPad/Active/` and `On My iPad/DROP/`. The script checks capitalisation. Put the standalone `JUICE-Tidy.py` (v1.0, Python 3.11+) in `Active`. In a-Shell mini use `pickFolder` twice, once for each folder. Never select their parent.
2. In Shortcuts use **a-Shell mini → Execute Command → In App**. Run in the foreground with edits paused.

```sh
jump DROP
jump Active
python3 -B -P -s ~Active/JUICE-Tidy.py ~DROP
```

**Return** keeps the preview only. **2** sets aside verified duplicate copies. **1** also files eligible loose items by type. Review `Active/JUICE Tidy/` under `Runs`, `Duplicates` and `Filed`. Use **U → UNDO** on a later run to restore eligible unchanged files. Nothing is automatically deleted.

- [ ] Start with `preview` appended to the command. Verify the report covers only Active and DROP. A wrong bookmark must stop the run.
- [ ] Try an exact copy, a same-size different file and a nested project. Remove `preview` and run **2** first. Only the eligible duplicate should move.
- [ ] Test **1** and Undo with disposable files. Confirm changed files and occupied paths are skipped. Stop if exclusive moves are unavailable.
- [ ] Confirm any app using a fresh DROP recording has finished before filing it. Mode **1** can move that M4A into `Filed/03 Audio/`.

## Release checks

[GitHub verification for 7184459](https://github.com/jujubeans85/juice-os/actions/runs/50537633944/job/155938011593) passed **88 of 90** checks. The app list and launcher layout failed. Folio and published-file checks were skipped.

- [ ] Reconcile the eight entries with [suite expectations](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/tests/suite.mjs#L10-L12). Check the dock and clock at the [tested screen sizes](https://github.com/jujubeans85/juice-os/blob/71844598cfdb2c4dbe4651937dad6ef0a6c5c4c9/tests/browser.mjs#L222-L260).
- [ ] Run `node tests/cans-retry.cjs` and `node --test tests/*.mjs`. Verify the rebuilt Folio and published files, then confirm the Extract Juice tile and Cans switch on the installed iPad.

**Closing a check** — Record the date, build or commit, iPadOS version and observed result. Keep filenames, recordings and raw logs private.
