// Health & updates uses the launcher's native dialog and live worker report.
(() => {
 'use strict';
 const date=stamp=>stamp ? new Date(stamp).toLocaleString('en-AU',
  {day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}) : 'Pending';
 function open({$el,show,group,action,help,heading,library,notify,built,cans,app,close,githubUpdate}){
  const service=window.JuiceHealth;
  if(!service)return notify('Health check unavailable. Reopen JUICE OS.');
  const state=service.state;
  const box=$el('section','jhealth'), label=$el('div','jh-kicker','JUICE OS   /   '+state.rev.slice(0,8));
  const title=$el('strong','jh-title'),note=help(''),connection=help('');
  const stats=$el('div','jh-stats'),timing=$el('div','jh-timing');
  title.setAttribute('role','status');title.setAttribute('aria-live','polite');
  box.append(label,title,note,stats,timing,connection);
  const check=action('Check now',()=>service.run(true),'strong','update');
  check.id='health-check';
  const period=$el('select','jh-period');
  for(const [value,text] of [[6,'Every 6 hours'],[24,'Daily'],[168,'Weekly']])period.add(new Option(text,String(value)));
  period.setAttribute('aria-label','Automatic health checks');
  period.onchange=()=>service.frequency(Number(period.value));
  const actions=group(check,period);actions.classList.add('jh-controls');
  const list=$el('details','jh-list'),summary=$el('summary'), rows=$el('div');
  list.append(summary,rows);
  const local=$el('div','jh-local');
  const items=[box,actions,list];
  const releaseApps=built.filter(a=>a.kind==='suite'||a.kind==='desk'||a.kind==='swapper');
  function line(name,value,kind=''){
   const row=$el('div','jh-line');row.append($el('span','',name),$el('strong',kind,value));return row;
  }
  function paint(s){
   if(!box.isConnected){if(window.renderJuiceHealth===paint)window.renderJuiceHealth=null;return}
   const r=s.report?.revision===s.rev?s.report:null;
   const localCheck=s.imports, healthy=r?.complete;
   title.textContent=s.working?'Checking files…':app && !s.waiting && !s.installing && !s.file && s.network
    ? (s.offline?'Offline':'Update check unavailable') : s.title;
   note.textContent=s.note;
   box.dataset.tone=s.waiting?'update':s.working?'working':s.error||s.network||localCheck?.unavailable||
    localCheck?.issues.length||(!s.file&&!healthy)?'attention':'good';
   const statsText=[];
   if(!s.file&&r?.total)statsText.push(r.checked+' / '+r.total+' files verified');
   if(r?.repaired)statsText.push(r.repaired+' repaired');
   if(localCheck?.total)statsText.push(localCheck.verified+' / '+localCheck.total+' imports verified');
   stats.textContent=statsText.join('   ·   ');stats.hidden=!statsText.length;
   const clocks=[line('Last file check',date(s.checkedAt))];
   if(!s.file)clocks.push(line('Last online update check',date(s.releaseAt)));
   clocks.push(line('Next check',s.working?'In progress':s.offline&&!s.file?'On reconnect':
     (s.retry||s.next)>Date.now()?date(s.retry||s.next):'When active'));
   timing.replaceChildren(...clocks);
   connection.textContent=[s.network||(s.offline&&!s.file?'Offline. The next release check needs a connection.':''),
    s.temporary?'Settings last for this session only.':''].filter(Boolean).join(' ');
   connection.hidden=!connection.textContent;
   period.value=String(s.hours);check.disabled=s.working;
   check.textContent=s.working?'Checking…':s.file?'Check local files':s.offline?'Check offline':'Check & repair';
   const problems=r?.problems||[], known=healthy||Array.isArray(r?.problems);
   const tools=s.file?releaseApps.filter(a=>a.kind!=='suite'):releaseApps;
   const appRows=tools.map(app=>{
    const bad=problems.some(path=>app.kind==='suite'?path.startsWith('apps/'+app.id+'/')||
     (app.id==='cans'&&['apps/scan/catalogue.js','apps/scan/recordings.js'].includes(path)):
     (app.kind==='desk'?/^desk\./:/^(?:studio\.|icon-store\.|penguins\.|pins\.)/).test(path));
    const status=s.file?'In Folio':bad?'Needs repair':known?'Verified':'Pending';
    return line(app.name,status,bad?'warn':known?'pass':'');
   });
   const shellIssue=problems.some(path=>!path.startsWith('apps/'));
   if(!s.file)appRows.unshift(line('Launcher & shared files',shellIssue?'Needs repair':known?'Verified':'Pending',shellIssue?'warn':known?'pass':''));
   rows.replaceChildren(...appRows);
   if(problems.length)rows.append(help('Affected files · '+problems.slice(0,6).join(', ')+(problems.length>6?' and '+(problems.length-6)+' more':'')));
   summary.textContent=s.file?'Included in Folio':'Built-in apps · '+tools.length+' tools';
   local.replaceChildren();
   if(localCheck?.unavailable)local.append(help('Could not verify the local catalogue. Check storage and try again.'));
   else if(localCheck){
    local.append(help(localCheck.total?localCheck.verified+' of '+localCheck.total+' local copies verified.':'No private imports to check.'));
    for(const issue of localCheck.issues)local.append(line(issue.name,issue.why,'warn'));
   }
  }
  const folio=$el('a','ctl','Download Folio ZIP');
  folio.href=state.file?'https://jujubeans85.github.io/juice-os/JUICE-OS-Folio.zip':'./JUICE-OS-Folio.zip';
  folio.download='JUICE-OS-Folio.zip';folio.rel='noopener noreferrer';folio.target='_blank';
  if(app){
   // Never leave the active tool or change a private import to check a release.
   const update=[box,group(action('Return to app',close),check)];
   if(state.file)update.push(help('When online, download the latest GitHub Pages release. Back up, extract the ZIP and replace JUICE-OS.html in the same Folio entry.'),folio);
   else update.push(help('Built-in apps update together from GitHub Pages. You can keep working while JUICE OS verifies the release.'));
   if(app.file)update.push(heading('Local copy'),help(app.name+' stays on this device. To replace it, save your work and open Home → My apps → ••• → '+(app.kind==='local'?'Update from Files':'Install update')+'.'),local);
   if(app.file && (app.kind==='html' || app.kind==='local'))update.push(...githubUpdate(app));
   update.push(list);
   show('Update JUICE OS',null,...update);
   window.renderJuiceHealth=paint;paint(state);
   return service.run(true);
  }
  items.push(action('Cans · a-Shell health',cans,'','shield'),
   help('Cans checks its packages before each batch. Open Cans to run the weekly check or confirm an update in a-Shell.'),
   heading('Local imports'),local,action('Manage apps & updates',library,'','grid'));
  const guide=$el('details','jh-list');
  guide.append($el('summary','','How updates work'),
    help('Checks run while this window is active and catch up when you return. Private imports are checked against saved fingerprints on this device. Choose updates for them in My apps. Links and Apple Shortcuts stay external.'));
  if(!state.file){
   guide.append(help('Verified releases download when connected. To activate one, save your edits, then close every JUICE OS tab and window. Reopen from your usual icon. Repair only replaces damaged or missing release files.'));
   if(!navigator.standalone&&!window.matchMedia?.('(display-mode: standalone)').matches)
    guide.append(help('On iPad, open in Safari and tap Share → Add to Home Screen. Turn on Open as Web App, then open the icon online and wait for Offline ready.'));
  }else guide.append(help('The suite tiles open the web edition. To update Folio, back up and replace the file in the same entry.'));
  if(navigator.storage?.persist)guide.append(action('Request persistent storage',async()=>notify(await navigator.storage.persist()?'Storage protection granted.':'Storage protection unavailable. Keep a backup.')));
  guide.append(folio);
  items.push(guide);
  show('Health & updates',null,...items);
  window.renderJuiceHealth=paint;paint(state);
 }
 window.openJuiceHealth=open;
})();
