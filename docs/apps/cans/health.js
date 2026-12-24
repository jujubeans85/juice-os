// The browser can prepare a command, but only a-Shell can inspect its packages.
(function (root) {
  'use strict';
  // Never interpolate links, credits, file names or browser state into maintenance.
  // Only the local report is included in a batch. No network, writes or prompts.
  const report = String.raw`def cans_requirement(rows):
    try:
        from packaging.requirements import Requirement
    except ImportError:
        from pip._vendor.packaging.requirements import Requirement
    specs = []
    for row in rows or ():
        if "yt-dlp-ejs" not in row.lower().replace("_", "-"):
            continue
        req = Requirement(row)
        if req.name.lower().replace("_", "-") != "yt-dlp-ejs":
            continue
        if req.marker and not req.marker.evaluate({"extra":"default"}):
            continue
        if req.url or req.extras or not req.specifier:
            raise ValueError("Unexpected EJS requirement")
        specs.append(req.specifier)
    if len(specs) != 1:
        raise ValueError("No unique default EJS version range")
    return specs[0]
def cans_health():
    import shutil, sys
    from importlib import metadata
    def version(name):
        try:
            return metadata.version(name)
        except metadata.PackageNotFoundError:
            return None
    yt = version("yt-dlp")
    ejs = version("yt-dlp-ejs")
    apple = version("yt-dlp-apple-webkit-jsi")
    match = False
    try:
        spec = cans_requirement(metadata.requires("yt-dlp"))
        match = bool(ejs and spec.contains(ejs))
        status = ("matches " if match else "needs ") + str(spec)
    except Exception:
        status = "compatibility unknown"
    ff = "found on PATH" if shutil.which("ffmpeg") else "check built-in with ffmpeg -version"
    print("Cans local check | Python", sys.version.split()[0], "| yt-dlp", yt or "unverified",
          "| EJS", ejs or "missing", status, "| Apple WebKit plugin", apple or "unverified", "| FFmpeg", ff)
    if not (match and apple and yt):
        print("Cans: review package versions under a-Shell health in Cans.")
    return bool(match and apple and yt)
`;
  const preflight = report + String.raw`try:
    cans_health()
except Exception:
    print("Cans: local package check unavailable. Continuing batch.")
`;
  // Stay out of any external player's Python search path, even after pickFolder.
  const manual = String.raw`import os, sys
sys.path[:] = [p for p in sys.path if p and os.path.realpath(p) != os.getcwd()]
` + report + String.raw`try:
    cans_health()
except Exception as error:
    print("Cans: package check unavailable.", error)
print("Versions only. A manual plugin may have no package record.")
`;
  // Resolve the release and matching EJS first. One wheel-only pip invocation
  // avoids a partially planned two-stage upgrade and needs no child process.
  const updater = manual + String.raw`try:
    answer = input("Update yt-dlp, matched EJS and Apple WebKit plugin from PyPI? Type UPDATE or press Return to cancel: ")
except (EOFError, KeyboardInterrupt):
    answer = ""
if answer.strip() != "UPDATE":
    print("Cans: cancelled. No changes.")
    sys.exit(0)
import importlib, json, runpy
from urllib.request import urlopen
try:
    try:
        from packaging.version import Version
        from packaging.specifiers import SpecifierSet
    except ImportError:
        from pip._vendor.packaging.version import Version
        from pip._vendor.packaging.specifiers import SpecifierSet
    url = "https://pypi.org/pypi/yt-dlp/json"
    with urlopen(url, timeout=15) as response:
        if response.geturl() != url:
            raise ValueError("Unexpected package metadata redirect")
        info = json.load(response)["info"]
    target = Version(info["version"])
    if target.is_prerelease or target.is_devrelease or info.get("yanked"):
        raise ValueError("No stable target")
    if not SpecifierSet(info.get("requires_python") or "").contains(sys.version.split()[0]):
        raise ValueError("Update a-Shell for a newer Python first")
    from importlib import metadata
    try:
        if Version(metadata.version("yt-dlp")) > target:
            raise ValueError("Installed yt-dlp is newer than the stable release")
    except metadata.PackageNotFoundError:
        pass
    needs = cans_requirement(info["requires_dist"])
except Exception as error:
    sys.exit("Cans: stopped before installation. " + str(error))
print("Cans: installing yt-dlp", target, "with EJS", needs, "and the Apple plugin")
sys.argv = ["pip", "--isolated", "--disable-pip-version-check", "--no-input", "install",
            "--index-url", "https://pypi.org/simple", "--only-binary=:all:", "--upgrade",
            "--no-deps", "yt-dlp==" + str(target), "yt-dlp-ejs" + str(needs), "yt-dlp-apple-webkit-jsi"]
try:
    runpy.run_module("pip", run_name="__main__", alter_sys=True)
except SystemExit as result:
    if result.code:
        sys.exit("Cans: installation failed. Run the local check again before retrying.")
except Exception as error:
    sys.exit("Cans: installation interrupted. Run the local check again. " + str(error))
importlib.invalidate_caches()
if not cans_health() or Version(metadata.version("yt-dlp")) != target:
    sys.exit("Cans: could not verify the installed set. Restart a-Shell and run the check again.")
print("Cans: installed package versions verified. Start a fresh batch when ready.")
`;
  function command(mode) {
    if (mode === 'ffmpeg') return 'ffmpeg -version';
    if (mode !== 'check' && mode !== 'update') throw Error('Unknown maintenance action');
    const body = mode === 'check' ? manual : updater;
    // Neither script uses single quotes. One pasted line works with a-Shell.
    return "python3 -c 'exec(" + JSON.stringify(body) + ")'";
  }
  const week = 7 * 86400000;
  function reminder(last, now = Date.now()) {
    const stamp = Number(last);
    const due = !Number.isFinite(stamp) || stamp <= 0 || stamp > now || now - stamp >= week;
    return {due, next: due ? null : stamp + week};
  }
  const api = {preflight, command, reminder};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CansHealth = api;
})(globalThis);
