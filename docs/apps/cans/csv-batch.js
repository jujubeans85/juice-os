// The ordered CSV is the source of truth while matching. The URL box is its
// deduplicated preview. Preserve the original pasted batch until Clear import.
(function (root) {
  'use strict';
  const el = id => document.getElementById(id);
  const cmds = root.CansCommands, lookup = root.CansLookup;
  const input = el('source-url'), pair = el('pair-csv'), panel = el('csv-panel');
  const pasteHint = `https://…\nhttps://…\nPaste up to ${cmds.MAX_URLS} links here`;
  const auto = () => el('auto-find').checked && !el('playlist-mode').checked;
  const missing = row => !row.url && lookup.eligible(row);
  const linkRows = urls => urls.map(url => ({artist:'', title:'', url}));
  const links = rows => [...new Set(rows.map(r => r.url).filter(Boolean))];
  let original = '', prefix = [], groups = [], rows = [], job, status = '', progress;
  let update, isVideo;

  function ordered() {
    if (!groups.length) return null;
    return [...prefix, ...rows.filter(row => row.url || missing(row))];
  }
  function pending() {
    return auto() ? new Set(rows.filter(missing).map(row => cmds.queryKey(row.artist, row.title))).size : 0;
  }
  function allTracks() {
    return groups.flatMap(group => pair.checked ? group.joined : group.separate);
  }
  function stop() {
    job?.abort();
    job = null;
    progress = null;
  }
  function reset() {
    stop();
    input.value = original;
    input.readOnly = false;
    input.placeholder = pasteHint;
    el('url-label').textContent = 'Or paste full URLs, one per line';
    panel.hidden = true;
    el('csv-rows').replaceChildren();
    el('csv-review').open = false;
    pair.checked = true;
    groups = []; prefix = []; rows = []; original = '';
    el('import-error').hidden = true;
    update();
  }

  function list() {
    const items = rows.map(row => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const text = document.createElement('span');
      text.textContent = [row.artist, row.title].filter(Boolean).join(' — ') || row.url;
      button.append(text, document.createElement('small'));
      button.onclick = () => edit(row);
      item.append(button);
      return item;
    });
    el('csv-rows').replaceChildren(...items);
  }
  function render() {
    const found = rows.filter(r => r.url).length;
    const ready = rows.filter(missing).length;
    const review = rows.length - found - ready;
    const distinct = links(rows).length;
    el('csv-count').textContent = found + ' of ' + rows.length + ' linked';
    const summary = [];
    if (found > distinct) summary.push(distinct + ' unique links. Repeats are queued once.');
    if (job) summary.push('Searching ' + (progress?.done || 0) + ' of ' + (progress?.total || ready) + '…');
    if (status) summary.push(status);
    if (ready) summary.push(auto()
      ? 'Copy the batch anytime. a-Shell will run ' + pending() + ' remaining searches in order.'
      : ready + ' waiting. Enable Auto-find and turn off playlists to search.');
    if (review) summary.push(review + ' for review. Add missing details or a direct link for private tracks.');
    if (!ready && !review) summary.push('Batch ready.');
    el('csv-status').textContent = summary.join(' ');
    const meter = el('csv-progress');
    meter.hidden = !job;
    meter.max = progress?.total || 1;
    meter.value = progress?.done || 0;
    el('retry-lookup').hidden = !ready || !auto();
    el('retry-lookup').textContent = job ? 'Pause search' : 'Search again';
    el('add-track').disabled = rows.length + prefix.length >= cmds.MAX_URLS;
    el('csv-review').querySelector('summary').textContent = 'Review ' + rows.length + ' tracks · tap to edit';
    const items = el('csv-rows').children;
    rows.forEach((row, i) => {
      const tag = items[i].querySelector('small');
      const label = row.url ? row.via || 'Linked' : row.private ? 'Private · add a link' : missing(row) ? 'Unlinked' : 'Edit details';
      if (tag.textContent !== label) {
        tag.textContent = label;
        tag.classList.toggle('linked', !!row.url);
      }
    });
    input.value = links([...prefix, ...rows]).join('\n');
    update();
  }

  async function match() {
    stop();
    status = '';
    const youtubeOnly = isVideo();
    // A browser search started for audio must not supply SoundCloud to video mode.
    for (const row of rows) {
      if (youtubeOnly && row.via && cmds.isRecording(row.url, 'soundcloud')) {
        row.url = ''; delete row.via;
      }
    }
    if (!auto()) { render(); return; }
    lookup.local(rows.filter(r => !r.private), {youtubeOnly});
    if (!rows.some(missing)) { render(); return; }
    const controller = job = new AbortController();
    const signal = controller.signal;
    try {
      const result = await lookup.search(rows, {signal, youtubeOnly, onProgress:state => {
        if (signal.aborted) return;
        progress = state;
        render();
      }});
      if (signal.aborted) return;
      status = result.errors ? 'Some online checks were unavailable.' : 'Browser search finished.';
    } catch {
      if (signal.aborted) return;
      status = 'Browser search unavailable. Your tracks are still here.';
    }
    job = null;
    render();
  }

  function rebuild() {
    rows = allTracks();
    if (!rows.length) return reset();
    const possible = groups.flatMap(g => g.joined).filter(r => r.paired).length;
    el('pair-option').hidden = !possible;
    el('pair-label').textContent = 'Join split title and artist lines (' + possible + ' inferred pairs)';
    panel.hidden = false;
    input.readOnly = true;
    input.placeholder = 'Direct links appear here as tracks are matched.';
    el('url-label').textContent = 'Recording links in order · edit in Review tracks';
    list();
    match();
  }
  function append(text, txt = false) {
    const parsed = txt ? linkRows(cmds.urls(text)) : cmds.csvRows(text);
    if (!groups.length && parsed.every(r => r.url && !r.artist && !r.title && !r.private)) {
      input.value = cmds.urls([input.value.trim(), ...links(parsed)].filter(Boolean).join('\n')).join('\n');
      update();
      return;
    }
    const base = groups.length ? prefix : linkRows(input.value.trim() ? cmds.urls(input.value) : []);
    const separate = parsed.some(r => r.paired) ? cmds.csvRows(text, {pair:false}) : parsed;
    if (base.length + rows.length + (pair.checked ? parsed : separate).length > cmds.MAX_URLS)
      throw Error(`Up to ${cmds.MAX_URLS} tracks per batch. Clear the current import or split the list.`);
    if (!groups.length) { original = input.value; prefix = base; }
    groups.push({joined:parsed, separate});
    rebuild();
  }

  const dialog = el('csv-dialog');
  let editing;
  function edit(row) {
    editing = row;
    el('edit-heading').textContent = row ? 'Edit track ' + (rows.indexOf(row) + 1) : 'Add track';
    el('edit-artist').value = row?.artist || '';
    el('edit-title').value = row?.title || '';
    el('edit-url').value = row?.url || '';
    el('edit-error').textContent = '';
    el('remove-track').hidden = !row;
    dialog.showModal();
  }
  function commit(row) {
    stop();
    // A manual correction takes precedence over future changes in reading order.
    const changed = [...rows];
    if (!editing) changed.push(row);
    else if (row) changed[rows.indexOf(editing)] = row;
    else changed.splice(rows.indexOf(editing), 1);
    groups = [{joined:changed, separate:changed}];
    for (const item of changed) delete item.paired;
    pair.checked = true;
    dialog.close();
    rebuild();
  }
  function init(refresh, video) {
    input.placeholder = pasteHint;
    el('batch-intro').textContent = `Up to ${cmds.MAX_URLS} tracks. No links needed.`;
    update = refresh;
    isVideo = video;
    el('retry-lookup').onclick = () => {
      if (!job) return match();
      stop();
      status = 'Browser search paused.';
      render();
    };
    el('clear-csv').onclick = reset;
    pair.onchange = () => {
      if (allTracks().length + prefix.length > cmds.MAX_URLS) {
        pair.checked = !pair.checked;
        el('csv-status').textContent = `This layout would exceed ${cmds.MAX_URLS} tracks. Split the batch first.`;
        return;
      }
      rebuild();
    };
    el('add-track').onclick = () => edit(null);
    el('cancel-track').onclick = () => dialog.close();
    el('remove-track').onclick = () => commit(null);
    el('edit-track').onsubmit = e => {
      e.preventDefault();
      const artist = el('edit-artist').value.trim(), title = el('edit-title').value.trim();
      const url = el('edit-url').value.trim();
      if (url && url !== editing?.url && !cmds.isRecording(url)) {
        el('edit-error').textContent = 'Use a direct YouTube or SoundCloud recording link.';
        return;
      }
      if (!url && editing?.private) {
        el('edit-error').textContent = 'This row is private. Add a recording link to keep it out of search.';
        return;
      }
      if (!url && !lookup.eligible({artist,title})) {
        el('edit-error').textContent = 'Enter a valid artist and title or a recording link.';
        return;
      }
      commit({artist,title,url:url ? cmds.cleanUrl(url) : '',private:!!editing?.private});
    };
    root.addEventListener('pagehide', stop);
  }
  function settingsChanged() { if (groups.length) match(); else update(); }
  root.CansCSV = {init, append, ordered, pending, settingsChanged};
})(window);
