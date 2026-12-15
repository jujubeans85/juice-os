/* Review only. Calendar days are ISO dates in Sydney, never phone delivery records. */
(() => {
'use strict';
const key = 'juice.os.github.desk.v2', legacy = 'juice.os.github.desk.sample.v1', pilotMonday = '2026-12-14';
const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const colour = ['#ffcd39','#ff78ba','#65d8ff','#b497ff'];
const marks = ['sun','star','music','flower'];
const at = date => new Date(date+'T12:00:00Z');
const shift = (date, days) => new Date(+at(date)+days*86400000).toISOString().slice(0,10);
const monday = date => shift(date,-((at(date).getUTCDay()+6)%7));
const dayText = date => at(date).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const today = (now=new Date()) => {
  const f = new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Sydney',day:'2-digit',month:'2-digit',year:'numeric'});
  const p = Object.fromEntries(f.formatToParts(now).map(({type,value})=>[type,value]));
  return p.year+'-'+p.month+'-'+p.day;
};
const timeText = t => (Number(t.slice(0,2))%12||12)+t.slice(2)+(Number(t.slice(0,2))<12?' am':' pm');
const goodDate = d => typeof d==='string' && /^20\d\d-\d\d-\d\d$/.test(d) && Number.isFinite(+at(d)) && shift(d,0)===d;
const goodTime = t => typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const blank = () => ({version:2,people:[null,null,null,null],who:0,date:today(),sample:false});

// Public fixtures are neutral. Backups map the original sample week by day index.
function build(){
 const people=[{name:'Example A',paused:false,notes:[]},{name:'Example B',paused:false,notes:[]},null,null];
 for(let day=0;day<7;day++){
  for(const time of ['10:00','16:30'])people[0].notes.push({day,time,text:days[day]+' · '+time+' sample',pin:false,approved:false});
  if(day%2===0)people[1].notes.push({day,time:'12:00',text:day===6?'Pinned Sunday example':days[day]+' · Midday sample',pin:day===6,approved:false});
 }
 return {version:1,people,who:0,day:0}
}
function unpack(data) {
  const check = ok => {if(!ok) throw Error('Invalid Message Desk file')};
  const range = (v,n) => Number.isInteger(v) && v>=0 && v<n;
  const string = (v,n) => typeof v==='string' && v.trim() && v.length<=n;
  const v1 = data?.version===1;
  check(v1 || data?.version===2);
  check(Array.isArray(data.people) && data.people.length===4 && range(data.who,4));
  check(data.people[data.who] || data.people.every(v=>v===null));
  check(v1 ? range(data.day,7) : goodDate(data.date) && typeof data.sample==='boolean');
  const people = data.people.map(p => {
    if(p===null) return null;
    check(string(p.name,24) && typeof p.paused==='boolean' && Array.isArray(p.notes) && p.notes.length<=500);
    const slots = new Set();
    const notes = p.notes.map(n=>{
      check(v1 ? range(n.day,7) : goodDate(n.date));
      const date = v1 ? shift(pilotMonday,n.day) : n.date;
      check(goodTime(n.time) && !slots.has(date+'@'+n.time));
      check(string(n.text,800) && typeof n.pin==='boolean' && typeof n.approved==='boolean');
      slots.add(date+'@'+n.time);
      return {date,time:n.time,text:n.text,pin:n.pin,approved:n.approved};
    });
    return {name:p.name,paused:p.paused,notes};
  });
  return {version:2,people,who:data.who,date:v1 ? shift(pilotMonday,data.day) : data.date,sample:v1 || data.sample};
}
function setNote(person,index,note) {
  const old = person.notes[index];
  if (!goodDate(note.date) || !goodTime(note.time) || !note.text.trim() || note.text.length>800) return 'Choose a valid date, time and message.';
  if (old?.pin && (note.date!==old.date || note.time!==old.time)) return 'Unpin first to move this message.';
  if (person.notes.some(n=>n!==old && n.date===note.date && n.time===note.time)) return 'That time already has a message. Choose another.';
  if(old) Object.assign(old,note,{approved:false});
  else if(person.notes.length<500) person.notes.push({...note,pin:true,approved:false});
  else return 'This person already has 500 notes. Back up and clear old notes first.';
  return '';
}
const paths={
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  star:'M9 3Q9 12 1 13Q9 13 9 22Q10 13 18 13Q10 12 9 3ZM18 2v7m-3.5-3.5h7',
  music:'M10 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0V5l11-3v12a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M10 9l11-3',
  flower:'M12 8C3-1-1 4 8 12-1 20 4 25 12 16 20 25 25 20 16 12 25 4 20-1 12 8ZM12 12h.01',
  plus:'M12 5v14M5 12h14',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
  pin:'M4 14l10 6 1-6 5-5 2-1-10-6-1 2-2 7-5 3ZM9 17l-3 5',
  edit:'M4 16l13-13 4 4L8 20l-5 1 1-5ZM14 6l4 4',
  trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  check:'M4 12l5 5L20 6',pause:'M8 4v16M16 4v16',play:'M6 3l14 9-14 9Z',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',load:'M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5',
  lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3'
};
const icon = name => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="'+paths[name]+'"/></svg>';
const esc = s => String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const control = (a,label,symbol='',cls='',extra='') =>
  '<button type="button" data-act="'+a+'" class="'+cls+'" '+extra+'>'+(symbol?icon(symbol):'')+label+'</button>';
const bare = (a,symbol,label) => control(a,'',symbol,'md-round','aria-label="'+label+'" title="'+label+'"');

window.checkDeskBackup = unpack;
window.mountDesk = function mountDesk(root) {
  let state, last=null, problem='', mounted=true;
  try {
    last=localStorage.getItem(key);
    const source=last ?? localStorage.getItem(legacy);
    state=unpack(source===null ? blank() : JSON.parse(source));
  } catch {
    state=blank();
    problem='Could not read your desk. Existing data untouched. Use Restore or back up before closing.';
  }
  const wrap=document.createElement('section');
  wrap.className='md';
  wrap.innerHTML=`<div class="md-main"></div>
    <div class="md-files"><span role="status" aria-live="polite"></span>
      <div class="md-buttons">${control('backup','Back up','save')}${control('restore','Restore','load')}${control('blank','Start blank')}</div>
    </div>
    <input type="file" accept="application/json,.json" hidden>
    <dialog aria-labelledby="md-heading"><form></form></dialog>`;
  root.replaceChildren(wrap);
  const q = selector=>wrap.querySelector(selector);
  const main=q('.md-main'),status=q('[role=status]'),file=q('input'),dialog=q('dialog'),form=q('form');
  const selected = ()=>state.people[state.who];
  const notesThisWeek = () => selected()?.notes.filter(n=>monday(n.date)===monday(state.date)) ?? [];
  const say = text=>{status.textContent=problem || text;status.classList.toggle('md-error',!!problem)};
  function save(force=false) {
    if(force) problem='';
    if(!problem) try {
      const json=JSON.stringify(unpack(state));
      if(!force && localStorage.getItem(key)!==last) problem='Another window changed this desk. Back up this copy before reopening.';
      else if(json!==last) {localStorage.setItem(key,json);last=json}
    } catch {problem='Session only. Back up before closing. Check storage space and permissions.'}
    say('Saved on this device');
    render();
  }
  function render() {
    const p=selected(), week=notesThisWeek(), start=monday(state.date), end=shift(start,6);
    const approved=week.filter(n=>n.approved).length, pinned=week.filter(n=>n.pin).sort((a,b)=>a.date.localeCompare(b.date));
    const chosen=state.date, current=today();
    const heading=(start.slice(0,7)===end.slice(0,7)?Number(start.slice(-2)):dayText(start).slice(0,-5))+' – '+dayText(end);
    const active=document.activeElement?.dataset?.act;
    const people=state.people.map((person,i)=> control('person:'+i,
      `<span class="md-avatar">${icon(person?marks[i]:'plus')}</span>
       <span><strong>${person?esc(person.name):'Add person'}</strong><small>${person ? person.paused?'Paused':person.notes.filter(n=>monday(n.date)===start).length+' this week':'Space '+(i+1)}</small></span>`,
      '',person?'md-person':'md-person md-empty',`style="--tone:${colour[i]}" aria-pressed="${!!person && i===state.who}"`)).join('');
    const dayButtons=days.map((d,i)=>{
      const date=shift(start,i), list=week.filter(n=>n.date===date);
      const marker=list.some(n=>n.pin)?'pin':list.length?'filled':'';
      return control('choose:'+date,d+'<b>'+Number(date.slice(-2))+'</b><i class="'+marker+'"></i>','','md-day',
        `aria-pressed="${date===chosen}" ${date===current?'aria-current="date"':''} ${goodDate(date)?'':'disabled'} aria-label="${d} ${dayText(date)}, ${list.length} messages${marker==='pin'?', pinned':''}"`);
    }).join('');
    const items=week.filter(n=>n.date===chosen).sort((a,b)=>a.time.localeCompare(b.time)).map(n=>{
      const id=':'+p.notes.indexOf(n);
      return `<article class="md-post">
         <div class="md-row"><strong>${timeText(n.time)}</strong><span class="md-kicker ${n.approved?'md-approved':''}">${p.paused?'Paused':n.approved?'Approved':'Draft'}</span></div>
         <p>${esc(n.text)}</p>
         <div class="md-buttons">
           ${control('pin'+id,n.pin?'Unpin':'Pin','pin',n.pin?'md-pinned':'','aria-pressed="'+n.pin+'"')}
           ${control('edit'+id,'Edit','edit')}
           ${n.pin?'':bare('remove'+id,'trash','Remove message')}
           ${control('approve'+id,n.approved?'Undo approval':'Approve',n.approved?'':'check',n.approved?'md-end':'md-end md-primary','aria-pressed="'+n.approved+'"'+(p.paused?' disabled':''))}
         </div>
      </article>`;
    }).join('');
    main.innerHTML=`
      <div class="md-row md-intro">
        <span class="md-kicker">${state.sample?'Pilot week · Sample data':'Weekly review'} · Sydney time</span>
        <span>${icon('lock')} Local only · No sending</span>
      </div>
      <div class="md-people">${people}</div>
      ${!p?`<div class="md-start"><h2>Who’s first?</h2><p>Tap a space above to add a nickname.</p>${control('samples','Load sample week')}</div>`:`
      <div class="md-board">
        <section class="md-planner">
          <div class="md-row"><h2>${heading}</h2><div class="md-buttons">
            ${control('today','Today')}${bare('prev','prev','Previous week')}${bare('next','next','Next week')}
          </div></div>
          <div class="md-week">${dayButtons}</div>
          ${items || '<p class="md-gap">No messages for '+dayText(chosen)+'.</p>'}
          ${control('add','Add one-off','plus','md-add')}
        </section>
        <aside>
          <section class="md-summary">
            <div class="md-row"><h3>${esc(p.name)}</h3>${bare('rename','edit','Rename person')}</div>
            <div class="md-kicker">${p.paused?'Paused · ':''}Approved this week</div>
            <output>${approved}<small> / ${week.length}</small></output>
            <progress aria-label="Weekly approvals" max="${week.length||1}" value="${approved}"></progress>
            ${!p.paused && approved<week.length?control('batch','Approve remaining','check','md-wide'):''}
            ${control('pause',p.paused?'Resume review':'Pause person',p.paused?'play':'pause','md-wide')}
            <p>${p.paused?'Resume to approve drafts. Your phone is unchanged.':'Approvals stay here. Your phone is unchanged.'}</p>
          </section>
          ${pinned.length?`<section class="md-pins"><h3>${icon('pin')} Pinned this week</h3>
             ${pinned.map(n=>control('choose:'+n.date,'<span>'+days[(at(n.date).getUTCDay()+6)%7]+' '+Number(n.date.slice(-2))+'</span><span>'+timeText(n.time)+'</span>','','md-jump')).join('')}
           </section>`:''}
        </aside>
      </div>`}`;
    if(active) Array.from(main.querySelectorAll('button')).find(b=>b.dataset.act===active)?.focus({preventScroll:true});
  }
  function modal(title,fields,tip,label,apply) {
    form.innerHTML=`<h2 id="md-heading">${esc(title)}</h2>${fields}<p role="alert">${esc(tip)}</p>
      <div class="md-row">${control('cancel','Cancel')}<button class="md-primary" type="submit">${label}</button></div>`;
    form.onsubmit=e=>{
      e.preventDefault();
      const warning=apply();
      if(warning){form.querySelector('p').textContent=warning;return}
      dialog.close();
    };
    dialog.showModal();
  }
  function personEdit(i) {
    const p=state.people[i];
    modal(p?'Rename person':'Add person',`<label>Nickname<input name="nick" autofocus maxlength="24" required autocomplete="off" value="${p?esc(p.name):''}"></label>`,
      'Only a nickname is needed.','Save',()=>{
        const name=form.elements.nick.value.trim();
        if(!name) return 'Enter a nickname.';
        if(state.people.some(v=>v && v!==p && v.name.toLowerCase()===name.toLowerCase())) return 'Choose another nickname.';
        if(p) p.name=name;
        else state.people[i]={name,paused:false,notes:[]};
        state.who=i;
        save();
      });
  }
  function noteEdit(i) {
    const p=selected(),n=p.notes[i], locked=n?.pin?'disabled':'';
    let time=n?.time || '10:00';
    if(!n) for(let t=10;t<=23;t++) {
      time=t+':00';
      if(!p.notes.some(s=>s.date===state.date && s.time===time)) break;
    }
    modal(n?'Edit message':'Add one-off',`<div class="md-fields">
      <label>Date<input type="date" name="date" min="2000-01-01" max="2099-12-31" value="${n?.date||state.date}" ${locked} required></label>
      <label>Sydney time<input type="time" name="time" value="${time}" ${locked} required></label></div>
      <label>Message for ${esc(p.name)}<textarea autofocus required maxlength="800" name="body" rows="4">${esc(n?.text||'')}</textarea></label>`,
      n?(n.pin?'Unpin to change date or time. ':'')+'Saving resets approval.':'One-offs are pinned. Unpin to move or remove them.',
      'Save locally',()=>{
        const f=form.elements;
        const note={date:f.date.value,time:f.time.value,text:f.body.value.trim()};
        const warning=setNote(p,i,note);
        if(warning) return warning;
        state.date=note.date;
        save();
      });
  }
  function backUp() {
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
    link.href=url; link.download='Message-Desk-'+today()+'.json';wrap.append(link);
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    say('Check Files for your private backup.');
  }
  file.onchange=async()=>{
    const f=file.files[0];file.value='';
    if(!f)return;
    try {
      if(f.size>12*1024*1024) throw Error();
      const next=unpack(JSON.parse(await f.text()));
      if(!mounted)return;
      modal('Restore desk?','',next.people.filter(Boolean).length+' people and '+next.people.reduce((sum,p)=>sum+(p?.notes.length||0),0)+' messages will replace this desk, including pinned messages.','Restore',()=>{state=next;save(true)});
    } catch {if(mounted) status.textContent='Invalid Message Desk backup. No data changed.'}
  };
  wrap.onclick=e=>{
    const action=e.target.closest('button')?.dataset.act;
    if(!action)return;
    const [a,id]=action.split(':'),p=selected(),n=p?.notes[id];
    switch(a) {
      case 'person': if(!state.people[id])return personEdit(+id);state.who=+id;break;
      case 'rename': return personEdit(state.who);
      case 'choose': state.date=id;break;
      case 'today': state.date=today();break;
      case 'prev': case 'next': {
        const date=shift(state.date,a==='prev'?-7:7);
        if(!goodDate(date))return;
        state.date=date; break;
      }
      case 'pause': p.paused=!p.paused;break;
      case 'add': return noteEdit(-1);
      case 'edit': return noteEdit(+id);
      case 'remove': if(n.pin)return;return modal('Remove message?','',dayText(n.date)+' at '+timeText(n.time),'Remove',()=>{p.notes.splice(+id,1);save()});
      case 'pin': n.pin=!n.pin;break;
      case 'approve': if(!p.paused)n.approved=!n.approved;break;
      case 'batch': {
        if(p.paused)return;
        const list=notesThisWeek().filter(v=>!v.approved);
        return modal('Approve '+list.length+' drafts?','','This marks all remaining drafts for '+p.name+' in the selected week as approved. No messages are sent.','Approve',()=>{list.forEach(v=>v.approved=true);save()});
      }
      case 'backup': return modal('Back up desk?','','This JSON file is readable by anyone with a copy. For encryption, use Home → Settings → Back up to Files and select Message Desk.','Download',backUp);
      case 'restore': return file.click();
      case 'cancel': return dialog.close();
      case 'blank': return modal('Start blank?','','This removes all four profiles and their notes, including pins. Back up first to keep a copy.','Start blank',()=>{state=blank();save(true)});
      case 'samples': state=unpack(build());break;
      default:return;
    }
    save();
  };
  save();
  return ()=>{mounted=false;dialog.close();wrap.remove()};
};
})();
