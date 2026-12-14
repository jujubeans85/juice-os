/* JUICE OS — trusted single-file tools. Never run an import during installation.
   The shell loads an opaque frame. Only the caller chooses where saves go.
   Apps needing native IndexedDB, other files or network access belong in Folio. */
(() => {
  'use strict';
  const limit = 1024 * 1024; // UTF-16 code units (2 MiB), keys included.

  function snapshot(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid app storage.');
    const pairs = Object.entries(value);
    let size = 0;
    for (const [k, v] of pairs) {
      if (typeof v !== 'string' || (size += k.length + v.length) > limit)
        throw Error('Expected up to 2 MiB of string storage.');
    }
    // fromEntries defines even "__proto__" as an ordinary data property.
    return Object.fromEntries(pairs);
  }

  // Runs in the child before any app markup. Keep dependencies inside this function.
  function bootstrap(token, initial, max) {
    'use strict';
    const send = parent.postMessage.bind(parent);
    const post = (type, state) => send({token, type, state}, '*');
    document.currentScript.remove();

    function storage(entries, persistent) {
      const values = new Map(entries);
      let used = entries.reduce((n, [k, v]) => n + k.length + v.length, 0);
      let queued = false;
      function changed() {
        if (!persistent || queued) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          post('save', Object.fromEntries(values));
        });
      }
      function setItem(key, value) {
        const k = String(key), v = String(value), previous = values.get(k);
        if (previous === v) return;
        const size = used + v.length + (previous === undefined ? k.length : -previous.length);
        if (size > max) {
          post('quota');
          throw new DOMException('App storage is full.', 'QuotaExceededError');
        }
        used = size;
        values.set(k, v);
        changed();
      }
      function removeItem(key) {
        const k = String(key);
        if (!values.has(k)) return;
        used -= k.length + values.get(k).length;
        values.delete(k);
        changed();
      }
      const api = Object.create(null);
      Object.assign(api, {
        getItem: key => values.get(String(key)) ?? null,
        setItem, removeItem,
        key: i => Array.from(values.keys())[Number(i) >>> 0] ?? null,
        clear() {
          if (!values.size) return;
          used = 0;
          values.clear();
          changed();
        }
      });
      Object.defineProperty(api, 'length', {configurable: true, get: () => values.size});
      // Support both Storage methods and property-style use, e.g. localStorage.draft.
      return new Proxy(api, {
        get(target, k) {
          if (k === Symbol.toStringTag) return 'Storage';
          return k in target ? target[k] : values.get(k);
        },
        set(_, k, v) { setItem(k, v); return true; },
        deleteProperty(_, k) { removeItem(k); return true; },
        has: (target, k) => k in target || values.has(k),
        ownKeys: () => Array.from(values.keys()),
        getOwnPropertyDescriptor(_, k) {
          if (values.has(k)) return {configurable: true, enumerable: true, writable: true, value: values.get(k)};
        }
      });
    }

    try {
      for (const [key, value] of [
        ['localStorage', storage(Object.entries(initial), true)],
        ['sessionStorage', storage([], false)]
      ]) {
        Object.defineProperty(window, key, {value, configurable: false});
      }
    } catch {
      post('unsupported');
      return;
    }

    // Prevent ordinary link and refresh navigation. The sandbox blocks top navigation.
    // A trusted tool is still required, since a frame may navigate itself with script.
    function guard(event) {
      const link = event.target?.closest?.('a[href],area[href]');
      if (!link) return;
      const href = link.getAttribute('href').trim();
      if (href.startsWith('#') || (link.hasAttribute('download') && /^(blob|data):/i.test(href))) return;
      event.preventDefault();
      post('blocked');
    }
    document.addEventListener('click', guard, true);
    document.addEventListener('auxclick', guard, true);
    new MutationObserver(changes => {
      for (const change of changes) for (const node of change.addedNodes) {
        if (node.nodeName === 'META' && node.httpEquiv.toLowerCase() === 'refresh') node.remove();
      }
    }).observe(document, {childList: true, subtree: true});
    document.addEventListener('securitypolicyviolation', () => post('blocked'), {once: true});
    window.addEventListener('error', () => post('error'), {once: true});
    window.addEventListener('unhandledrejection', () => post('error'), {once: true});
    post('ready');
  }

  const policy = [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "connect-src 'none'",
    "script-src 'unsafe-inline'", "style-src 'unsafe-inline'", "img-src data: blob:",
    "font-src data: blob:", "media-src data: blob:", "frame-src 'none'", "worker-src 'none'"
  ].join('; ');

  window.runTool = function runTool(container, app, state, onSave) {
    if (!app?.id || typeof app.html !== 'string' || !app.html.trim() || typeof onSave !== 'function')
      throw Error('Choose a single HTML file.');
    const initial = snapshot(state ?? {});
    const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
    // Parse the saved state as JSON so "__proto__" keys survive a restart.
    const input = JSON.stringify(JSON.stringify([token, initial, limit])).replaceAll('<', '\\u003c');
    const frame = document.createElement('iframe');
    frame.title = String(app.name || 'HTML app');
    frame.setAttribute('sandbox', 'allow-scripts allow-downloads');
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('allow', "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'");
    frame.style.cssText = 'display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#09090b;color-scheme:dark';
    // The policy and shim have to precede the first byte of imported code.
    frame.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
      '<meta http-equiv="x-dns-prefetch-control" content="off">' +
      '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' +
      '<meta name="color-scheme" content="dark"><script>(' + bootstrap.toString() + ')(...JSON.parse(' + input + '))<\/script>' +
      app.html;

    const note = document.createElement('div');
    note.setAttribute('role', 'alert');
    note.style.cssText = 'background:#342109;color:#ffdf98;padding:8px 12px;font:500 16px/1.4 var(--sans,system-ui);white-space:normal';
    const label = document.createElement('span');
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.style.cssText = 'margin-left:12px;padding:8px;min-height:44px;color:inherit;text-decoration:underline';
    dismiss.onclick = () => note.hidden = true;
    note.append(label, dismiss);
    note.hidden = true;
    let active = true, ready = false, saving = null, pending = null, failed = false;
    let child;
    function warn(text) {
      if (!active) return;
      label.textContent = text;
      note.hidden = false;
    }
    // Serialise asynchronous disk writes. A slow first write must never clobber a newer edit.
    async function flush() {
      while (pending) {
        const next = pending;
        pending = null;
        try {
          await onSave(next);
          failed = false;
        } catch {
          failed = true;
          warn('This change could not be saved. Export your work before closing.');
        }
      }
      saving = null;
      return !failed;
    }
    function receive(event) {
      const msg = event.data;
      if (!active || !child || event.source !== child || event.origin !== 'null' || msg?.token !== token) return;
      if (msg.type === 'ready') ready = true;
      if (msg.type === 'unsupported') {
        clearTimeout(timer);
        frame.remove();
        warn('This viewer does not support isolated app storage. Try Folio.');
      }
      if (!ready) return;
      if (msg.type === 'save') {
        try {
          pending = snapshot(msg.state);
          if (!saving) saving = Promise.resolve().then(flush);
        } catch {
          warn('Invalid app data. Your last saved copy is intact.');
        }
      }
      if (failed) return;
      if (msg.type === 'quota') warn('App storage is full (2 MiB). Export your work before closing.');
      if (msg.type === 'blocked') warn('This app requested a blocked resource. Use a self-contained HTML file.');
      if (msg.type === 'error') warn('This app hit an error. It may need a browser feature available in Folio.');
    }
    const timer = setTimeout(() => {
      if (!ready) warn('The app could not start with isolated storage. Try Folio.');
    }, 8000);
    window.addEventListener('message', receive);
    container.replaceChildren(note, frame);
    child = frame.contentWindow;
    return function close() {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      frame.remove();
      note.remove();
      child = null;
      return saving || Promise.resolve(!failed);
    };
  };
})();
