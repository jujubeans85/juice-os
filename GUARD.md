# JUICE GUARD for JUICE OS

## What you approve

Open **Add app → Choose from Files**. Select HTML or a ZIP, or drop a folder. GUARD examines the compiled page without displaying it. The default for a batch or an app matched by title is **Skip**. A clean single import still needs an explicit trust action. A warning requires an extra unchecked acknowledgement. No selection runs the app. Launch it separately from the dock.

For an update, choose **My apps → ••• → Install update** on the existing tile. The comparison follows that tile even when the file has a different name. It lists new, removed and continuing findings, changes in size and the two SHA-256 values. A new comparison can appear with an unchanged list of findings if different code performs similar operations. Cancelling preserves the old copy. Confirming gives the replacement code access to that app’s saved data. The previous code remains available from the same menu. A rollback keeps the current data format, so keep a backup before replacing code.

**Review installed code** reruns the check. An older import, a restored copy, a changed fingerprint or a different rule version needs fresh approval before opening. A backup still replaces the destination catalogue and saves when confirmed. It carries no valid approval. The review takes place before each restored app’s first launch. After approval tap the icon again to run it.

## Reading the findings

| Report | What to do |
| --- | --- |
| No patterns flagged | Verify the source. This result does not prove safety. |
| For your information | Check links and ordinary features such as Copy. A URL in text may be a reference. |
| Check before trusting | Verify that the app needs the capability or connection. A sound recorder might request a microphone. A calculator rarely needs one. |
| High concern | Leave it out until you can explain the behaviour. Check redirects, code built from strings, disguised addresses, clipboard reads and background sending. |
| Elsewhere in the package | Check the named original file. This pattern did not appear in the compiled findings. Files can be unused or belong to another entry. |
| Import stopped | The scan, fingerprint or package check failed. Get a smaller, intact copy. |

The detector sees references, including code paths that never run. It cannot establish intent, execution, permission grants, domain reputation or authorship. An origin includes the scheme, host and port. A different path or query at the same origin is not a new origin. The SHA-256 changes when the reviewed HTML bytes change. Line numbers refer to the compiled app or the indicated source and can be approximate for decoded or generated text.

## Implementation and limits

- `docs/bundle.js` keeps the existing ZIP32 validation, CRC checks for read entries, relative asset compilation and warnings. Up to 512 entries, 32 MiB per expanded ZIP, 12 MiB per compiled app. Sources with known HTML, SVG, CSS, JS, module or configuration extensions are inventoried before compilation. Unused script findings are shown separately. Other files are counted. Known nested archives and compiled formats are flagged as opaque. Empty reference ZIPs without an HTML entry follow the ordinary document route.
- `docs/guard.js` uses a text reader, a CSS check and a local JavaScript syntax parser. It never builds a page from an import, follows an address, submits source, performs a reputation lookup or executes an imported script. This avoids the resource loads possible with [detached HTML parsing](https://developer.mozilla.org/en-US/docs/Web/API/DOMParser/parseFromString). The local parser is Acorn 8.19.0 from [Node v24.24.0](https://github.com/nodejs/node/blob/v24.24.0/deps/acorn/acorn/dist/acorn.js), upstream blob `f2e9c2288173973efc6d39a11b5f8cf0e25f8b22`. The MIT notice is prepended in `docs/acorn.js` and carried into the portable build. No package install or CDN is needed.
- Checks include external assets and links, credential-bearing URLs, unusual hosts or ports, cleartext connections, forms, redirect instructions, scripts loaded at runtime, requests, sockets, beacons, suspicious code construction and sensitive browser APIs. It reads simple literal expressions, handlers, template markup and common JavaScript data URLs. A JS syntax error gives a high-concern partial text check. Missing scanner, missing secure SHA-256, excessive complexity or unreadable required content stops the affected import. Limits per source include 120 distinct findings, 240,000 JS tokens, 70,000 tags and three levels of nested markup. Large inputs can pause the interface.
- `docs/home.js` uses the existing SHA-256 function on the exact compiled HTML. The local approval holds the digest, rule version and time. Update review rereads and rechecks the saved code. An unmatched copy is clearly labelled unverified. Launch checks the digest again. The previous code and its approval move together on rollback. Only the compiled page is installed. Findings about discarded package files are available at import time only. The receipt proves no publisher identity and cannot defend against a compromised browser, host or other same-origin code. Raise the GUARD rule version when changing which prior approvals should remain valid.
- `docs/runner.js` is unchanged. Its opaque sandbox, content security policy, storage bridge and permission limits still apply on launch. A script can navigate its own frame. These checks cannot guarantee containment, absence of network activity at runtime or file safety. Dynamic or hidden destinations, unusual syntax, deeply encoded content, files with misleading extensions, arbitrary binary formats and runtime behaviour can evade static checks. External website shortcuts, built-in apps, PDFs, non-app archives and the rest of iOS are outside this review.

## Local reproduction

Use Node 24 and the zip utility in a clean local checkout. Apply the proposed patch there only. No deployment step is needed.

```sh
git apply --check /path/to/JUICE-OS-Guard.patch
git apply /path/to/JUICE-OS-Guard.patch
node build.mjs --guard-preview
node --test tests/*.mjs
```

The regular web and Folio builds keep the original database. The optional `JUICE-OS-Guard.html` preview at the repository root uses separate catalogue and Message Desk keys, carries its own assets and skips worker registration. Different storage names prevent accidental overwrites. They do not establish a security boundary on a shared browser origin.

The tests run offline. They exercise the scanner, archive parser, cache, runner bridge, storage and generated app handlers using simulated controls and transactions. Physical iPad layout, file picking, sandbox behaviour and storage persistence still need device validation. Use a fresh Folio entry for a preview. Try a harmless offline counter, cancel an update with an unexpected connection and verify the counter survives reopening. Avoid using personal backups as test fixtures.
