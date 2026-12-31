const toast = document.getElementById('toast');
const shellPanel = document.getElementById('shell-panel');
const sourceInput = document.getElementById('source-url');
const generatedCommand = document.getElementById('generated-command');
const copyCommand = document.getElementById('copy-command');
const cleanLinkButton = document.getElementById('clean-link');
const saveScriptButton = document.getElementById('save-script');
const saveLinksButton = document.getElementById('save-links');
const batchStatus = document.getElementById('batch-status');
const batchErrors = document.getElementById('batch-errors');
const destination = document.getElementById('mp3-destination');
const playerChoice = document.getElementById('dest-player');

const credits = new Map();
let selectedFormat = 'MP3';

function showToast(message) {
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add('show');

  clearTimeout(window.toastTimer);

  window.toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 1800);
}

function usePlayer() {
  return selectedFormat === 'MP3' && playerChoice.checked;
}

function batchOptions() {
  return [sourceInput.value, selectedFormat, document.getElementById('playlist-mode').checked,
    document.getElementById('auto-find').checked, credits, usePlayer() ? 'external' : 'local', CansCSV.ordered()];
}
function isVideo() { return selectedFormat === 'VIDEO' || selectedFormat === 'VIDAUD'; }

function showDestination() {
  const player = usePlayer();
  const folder = selectedFormat === 'VIDAUD' ? 'VIDEO' : selectedFormat;
  destination.hidden = selectedFormat !== 'MP3';
  document.getElementById('player-guide').hidden = !player;
  document.getElementById('player-script').hidden = !player;
  document.getElementById('local-guide').hidden = player;
  document.getElementById('local-copy-help').hidden = player;
  document.getElementById('file-path').textContent = player
    ? 'Files → Browse → Your player → Folder selected with pickFolder'
    : 'Files → On My iPhone / iPad → a-Shell → CRATE → ' + folder;
  document.getElementById('folder-label').textContent = player
    ? 'External player / Selected music folder'
    : 'On My iPad / A-Shell / CRATE / ' + folder;
  document.getElementById('shell-prompt').textContent = player ? 'After pickFolder, in the player folder' : '[~/Documents]$';
  document.getElementById('check-command').textContent = player ? 'pwd\nls -lh' : `ls -lh "$HOME/Documents/CRATE/${folder}"`;
  document.getElementById('script-run').textContent = player ? `sh "$HOME/Documents/${scriptFilename()}"` : 'sh ' + scriptFilename();
  copyCommand.textContent = player ? 'COPY PLAYER BATCH' : 'COPY BATCH DOWNLOAD';
}

function buildCommand() {
  const batch = CansCommands.inspect(sourceInput.value);
  const pending = CansCSV.pending();
  const ready = batch.count > 0 && batch.errors.length === 0;
  batchStatus.textContent = pending ? `${batch.urls.length} direct links · ${pending} to search · batch ready` :
    !batch.count && sourceInput.readOnly ? 'No direct links yet. Check your tracks and Auto-find settings.' :
    `${batch.count} / ${CansCommands.MAX_URLS} links · ${batch.urls.length} unique` +
    (batch.duplicates ? ` · ${batch.duplicates} duplicate${batch.duplicates === 1 ? '' : 's'}` : '') +
    (batch.errors.length ? ' · fix the entries below' : ready ? ' · ready' : ' · paste your batch');
  batchErrors.textContent = batch.errors.join('\n');
  batchErrors.hidden = !batch.errors.length;
  sourceInput.setAttribute('aria-invalid', String(batch.errors.length > 0));
  cleanLinkButton.disabled = !ready || sourceInput.readOnly;
  saveLinksButton.disabled = !ready;
  copyCommand.disabled = saveScriptButton.disabled = !(ready || pending);
  try {
    const command = CansCommands.build(...batchOptions());
    generatedCommand.textContent = command;
    return command;
  } catch (error) {
    generatedCommand.textContent = error.message;
    if (pending || ready) batchStatus.textContent = error.message;
    copyCommand.disabled = true;
    saveScriptButton.disabled = true;
    return '';
  }
}

function scriptFilename() { return `cans-batch-${selectedFormat.toLowerCase()}${usePlayer() ? '-player' : ''}.sh`; }

function saveTextFile(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Leave time for Safari to consume the object URL before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function handleAction(action) {
  switch (action) {
    case 'portal':
      showToast('command helper ready');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;

    case 'shell':
      shellPanel?.classList.toggle('show');
      showToast(shellPanel?.classList.contains('show') ? 'path shown' : 'path hidden');
      break;
  }
}

function bootCansHealth() {
  const panel = document.getElementById('health');
  if (!panel || !window.CansHealth) return;
  const status = document.getElementById('health-status');
  const badge = document.getElementById('health-due');
  const field = document.getElementById('health-command');
  const key = 'juice.cans.health.confirmed.v1';
  let sessionCheck = 0;
  function refresh() {
    let last = sessionCheck;
    try { last = localStorage.getItem(key) || last; } catch {}
    const {due, next} = CansHealth.reminder(last);
    badge.textContent = due ? 'Weekly check due' :
      'Next reminder ' + new Date(next).toLocaleDateString(undefined, {day:'numeric',month:'short'});
    badge.classList.toggle('due', due);
  }
  function openPanel() {
    if (location.hash !== '#health') return;
    panel.open = true;
    panel.scrollIntoView({block:'start'});
  }
  panel.querySelectorAll('[data-maintenance]').forEach(button => {
    button.addEventListener('click', async () => {
      const mode = button.dataset.maintenance;
      const text = CansHealth.command(mode);
      const instruction = mode === 'update' ? 'Paste in a-Shell, press Return, then type UPDATE to install.' :
        'Paste in a-Shell and press Return to see the result.';
      field.hidden = true;
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Copied. ' + instruction;
      } catch {
        field.hidden = false;
        field.value = text;
        field.focus();
        field.select();
        status.textContent = 'Copy the selected command. ' + instruction;
      }
    });
  });
  document.getElementById('health-done').addEventListener('click', () => {
    sessionCheck = Date.now();
    try {
      localStorage.setItem(key, String(sessionCheck));
      status.textContent = 'Reminder reset for seven days. Results stay in a-Shell.';
    } catch {
      status.textContent = 'Reminder reset for this session only. Device storage is unavailable.';
    }
    refresh();
  });
  window.addEventListener('hashchange', openPanel);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', event => { if (event.key === key) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  panel.addEventListener('toggle', refresh);
  refresh();
  openPanel();
}

function bootChlomimCommandHelper() {
  CansCSV.init(buildCommand, isVideo);
  document.querySelectorAll('.sign[data-action]').forEach(card => {
    card.addEventListener('click', () => {
      handleAction(card.dataset.action);
    });

    card.addEventListener('keypress', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleAction(card.dataset.action);
      }
    });
  });

  document.querySelectorAll('.format-btn').forEach(button => {
    button.addEventListener('click', () => {
      const video = isVideo();
      selectedFormat = button.dataset.format || 'MP3';

      document.querySelectorAll('.format-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.setAttribute('aria-pressed', 'false');
      });

      button.classList.add('active');
      button.setAttribute('aria-pressed', 'true');
      showDestination();
      if (video !== isVideo()) CansCSV.settingsChanged();
      else buildCommand();
      showToast(`${button.textContent.trim()} selected`);
    });
  });

  destination.addEventListener('change', () => {
    showDestination();
    buildCommand();
  });
  document.getElementById('copy-picker').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('pickFolder');
      showToast('Paste in a-Shell, then select the music folder');
    } catch {
      showToast('Type pickFolder in a-Shell');
    }
  });

  sourceInput?.addEventListener('input', () => {
    const value = sourceInput.value;
    const lines = CansCommands.normalizeBatch(value);
    if (lines !== value) {
      const caret = CansCommands.normalizeBatch(value.slice(0, sourceInput.selectionStart)).length;
      sourceInput.value = lines;
      sourceInput.setSelectionRange(caret, caret);
    }
    buildCommand();
  });

  cleanLinkButton?.addEventListener('click', () => {
    if (!sourceInput) return;

    let cleaned;
    const batch = CansCommands.inspect(sourceInput.value);
    try { cleaned = CansCommands.urls(sourceInput.value).join('\n'); }
    catch (error) { showToast(error.message); return; }

    if (!cleaned) {
      showToast('paste link first');
      return;
    }

    sourceInput.value = cleaned;
    buildCommand();
    showToast(`${batch.urls.length} links cleaned` + (batch.duplicates ? ` · ${batch.duplicates} duplicate${batch.duplicates === 1 ? '' : 's'} removed` : ''));
  });

  copyCommand?.addEventListener('click', async () => {
    const command = buildCommand();
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      showToast(usePlayer() ? 'Paste in the player folder, then confirm the path' : 'Batch copied — paste in a-Shell, then Return');
    } catch {
      showToast('copy failed — select command manually');
    }
  });

  saveScriptButton.addEventListener('click', () => {
    if (!buildCommand()) return;
    try {
      saveTextFile(scriptFilename(), CansCommands.script(...batchOptions()), 'text/plain;charset=utf-8');
      showToast('Script ready — save to a-Shell, then run it');
    } catch (error) { showToast('Could not save script: ' + error.message); }
  });

  saveLinksButton.addEventListener('click', () => {
    if (!buildCommand()) return;
    try {
      saveTextFile('cans-clean-links.txt', CansCommands.urls(sourceInput.value).join('\n') + '\n', 'text/plain;charset=utf-8');
      showToast('Clean link list ready to save');
    } catch (error) { showToast('Could not save links: ' + error.message); }
  });



  document.getElementById('auto-find').addEventListener('change', CansCSV.settingsChanged);
  document.getElementById('playlist-mode').addEventListener('change', CansCSV.settingsChanged);
  document.getElementById('csv-input').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    const problem = document.getElementById('import-error');
    problem.hidden = true;
    event.target.disabled = true;
    try {
      if (file.size > 2000000) throw new Error('Use a file smaller than 2 MB.');
      const raw = await file.text();
      CansCSV.append(raw, /[.]txt$/i.test(file.name));
      showToast(sourceInput.readOnly ? 'Tracklist imported' : 'Links added');
    } catch (error) {
      problem.textContent = error.message;
      problem.hidden = false;
    } finally { event.target.value = ''; event.target.disabled = false; }
  });
  showDestination();
  buildCommand();
  if(window.parent!==window)window.parent.postMessage({type:'juice:cans-ready'},location.origin);
  bootCansHealth();
}

window.addEventListener('load', bootChlomimCommandHelper);


function showScannerRows(rows) {
  for (const row of rows) {
    if (row?.url && [row.artist,row.title].every(v=>typeof v==='string' && v.trim() && v.length<=200)) {
      try { credits.set(CansCommands.cleanUrl(row.url),[row.artist,row.title]); } catch {}
    }
  }
  const el=id=>document.getElementById(id);
  el('batch-intro').hidden=true;
  el('scan-receipt').hidden=false;
  const gaps=rows.filter(row=>!row.url);
  el('scan-count').textContent='Juice Scanner · '+(rows.length-gaps.length)+' of '+rows.length+' tracks linked';
  if(!gaps.length)return;
  el('scan-gaps').hidden=false;
  el('scan-gaps').open=gaps.length===rows.length;
  el('scan-gap-count').textContent=gaps.length+' unmatched · review or search on device';
  rows.forEach((row,i)=>{
    if(row.url)return;
    const item=document.createElement('li');
    item.value=i+1;
    item.textContent=[row.artist||'Artist missing',row.title||'Title missing'].join(' — ');
    el('scan-gap-list').append(item);
  });
  el('copy-find').onclick=async()=>{
    let command;
    try{command=JuiceFind.command(rows);}
    catch(err){el('find-instructions').textContent=err.message;return;}
    try{
      await navigator.clipboard.writeText(command);
      showToast('Search copied. Paste in a-Shell.');
    }catch{
      const field=el('find-command');field.hidden=false;field.value=command;field.focus();field.select();
      showToast('Select and copy the search command.');
    }
  };
}

// No clipboard read or script execution. Review the links before copying a command.
window.addEventListener('message', event=>{
  if(parent===window || event.source!==parent || event.origin!==location.origin || event.data?.type!=='juice:batch')return;
  const links=event.data.links;
  if(!Array.isArray(links)||links.length>CansCommands.MAX_URLS||links.some(x=>typeof x!=='string'||/\s/.test(x)))return;
  const rows=event.data.rows;
  if(Array.isArray(rows)&&rows.length && rows.length<=CansCommands.MAX_URLS)showScannerRows(rows);
  if(!links.length)return;
  const next=[sourceInput.value.trim(),...links].filter(Boolean).join('\n');
  const batch=CansCommands.inspect(next);
  if(batch.errors.length){showToast('Check existing entries and the batch size.');return;}
  sourceInput.value=batch.urls.join('\n');
  buildCommand();
  showToast('Juice Scanner · '+batch.urls.length+' links ready to review');
});
