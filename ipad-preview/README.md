# Isolated iPad trial

This branch is based on the earlier 1.1 release. It is a test snapshot. Keep it separate from main and gh-pages. The newer 1.4 suite and Guard require their own integration and review.

From the repo root, run `node ipad-preview/build.mjs ../preview-output` using Node 24 and zip. The output directory must be empty. Serve that directory from a dedicated HTTPS origin. The test build uses its own IndexedDB name and Desk keys, distinct Home Screen name and a Backup test button. The underlying regular release remains reproducible with `node build.mjs`.

Tap **Backup test → Try sample**. Type `lime paper moon 42`, tap **Check file → Review restore → Add this item**, and open the fictional Moon receipt on the dock. If already added, cancel or replace the test item. A receipt issued for an embedded file has no prepared-file match. Use **Save sample** and **Save receipt** for the manual file comparison. Use only fictional records here. Never use this published demo password for your own files.

For an actual round trip, use the test note as the source. Choose **Back up to Files → Include → Moon receipt**, set a new test password, prepare and save the archive. Verify the file from Files and save the new receipt. Private hosting requires sign-in on first load. For offline tests, check the offline indicator and relaunch from the same icon.
