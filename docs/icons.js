(() => {
 const paths={
 studio:'<path d="M14 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7M9 15l1-4 8-8a2.15 2.15 0 0 1 3 3l-8 8Z"/>',
 shield:'<path d="M12 2 3.8 5v6.2c0 5 3.3 8.5 8.2 10.8 4.9-2.3 8.2-5.8 8.2-10.8V5L12 2Z"/><path d="m8 12 2.5 2.5 5.7-6"/>',
 folder:'<path d="M2 7V4h7l3 3h10v13H2ZM2 10h20"/>',page:'<path d="M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8m-8 4h6"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 settings:'<path d="M9.5 4.3 10.2 2h3.6l.7 2.3 2.3 1.3 2.4-.5 1.9 3.2-1.7 1.8v3.6l1.7 1.9-1.9 3.3-2.5-.6-2.2 1.3-.7 2.4h-3.6l-.7-2.4-2.3-1.3-2.5.6-1.9-3.3 1.8-1.9v-3.6L2.8 8.3l1.9-3.2 2.5.5Z"/><circle cx="12" cy="12" r="3.6"/>',
 photo:'<rect x="2.5" y="3.5" width="19" height="17" rx="3.5"/><circle cx="8.3" cy="9" r="1.65"/><path d="m4 19 4-4 3 2 6-7 4 5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', close:'<path d="M6 6l12 12M6 18 18 6"/>',
 check:'<path d="m4 12 5 5 11-11"/>', back:'<path d="m15 5-7 7 7 7"/>',
 more:'<path stroke-width="3.6" d="M5 12h.01M12 12h.01M19 12h.01"/>',
 home:'<path d="m2.5 10 9.5-8 9.5 8V20q0 1.3-1.3 1.3H15v-7H9v7H4q-1.5 0-1.5-1.3Z"/>',
 web:'<circle cx="12" cy="12" r="9.4"/><ellipse cx="12" cy="12" rx="4" ry="9.4"/><path d="M3 12h18"/>',
 code:'<path d="m6 7-5 5 5 5m12-10 5 5-5 5M14.5 3l-5 18"/>',
 download:'<path d="M4 16v4h16v-4M7 10l5 5 5-5M12 15V3"/>',
 update:'<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
 up:'<path d="m5 13 7-7 7 7M12 6v15"/>',
 down:'<path d="m5 11 7 7 7-7M12 18V3"/>',
 star:'<path d="m12 2 2.8 6.7 7.2.6-5.4 4.7 1.6 7-6.2-3.7L5.8 21l1.6-7L2 9.3l7.2-.6Z"/>',
 music:'<path d="M8 17V5l12-2v12M8 9l12-2"/><ellipse cx="5.1" cy="17.9" rx="2.9" ry="2.3"/><ellipse cx="17" cy="15.8" rx="3" ry="2.3"/>',
 bolt:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>'
 };
 window.glyph=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ (paths[name]||paths.code)+'</svg>';
 const art={
 brush:'<path fill="#271536" d="M19 79q7-4 8-14c3-19 26-16 24-1Q49 85 19 79Z"/><path fill="#fff5de" d="m40 45 29-30q6-6 12-1t0 12L56 59Z"/><path d="m40 45 16 14 5-7-15-13Z"/><path fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" d="M14 39v-7m10 12V21m10 15V24"/>',
 layers:'<g stroke="#21162e" stroke-width="4.5" stroke-linejoin="round"><path fill="#fa577a" d="m11 62 39-20 39 20-39 22Z"/><path fill="#75f2e1" d="m11 48 39-20 39 20-39 22Z"/><path fill="#21162e" d="m11 34 39-20 39 20-39 22Z"/></g><path d="M42 24v21l23-10Z" fill="#ffefbd"/>',
 beeps:'<circle cx="50" cy="50" r="37" fill="#10203c"/><circle cx="50" cy="50" r="29.5" fill="none" stroke="#438deb" stroke-width="2.8" stroke-dasharray="2 3.4"/><path d="M24 51h9l7-14 8 30 9-38 7 22h12" stroke="#8dfadf" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>',
 extract:'<circle cx="50" cy="50" r="38" fill="#102731"/><path d="M24 46v8m9-18v28m9-39v50m9-41v32m9-26v12m11-20v33m-9-8 9 9 9-9" fill="none" stroke="#95f9cf" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
 cans:'<path d="M19 60V47a31 31 0 0 1 62 0v13" stroke="#291622" stroke-width="8" stroke-linecap="round" fill="none"/><rect x="14" y="46" width="26" height="36" rx="10" transform="rotate(-10 27 64)"/><rect x="60" y="46" width="26" height="36" rx="10" transform="rotate(10 73 64)"/><path d="m32 54 3 18m33-18-3 18" stroke="#ffd699" stroke-width="4" stroke-linecap="round"/>',
 road:'<circle cx="67" cy="31" r="16" fill="#fffcdd"/><path d="M10 62q14-21 35-14L28 82H7zm48-13q23-5 35 12v21H72z" opacity=".42"/><path d="m51 42-24 41h47L53 42Z"/><path d="M51 52v4m-1 9-1 11" fill="none" stroke="#efffc5" stroke-width="4"/>',
 care:'<path fill="#fff5de" d="M50 84 17 51C-4 23 31 4 50 28 69 4 104 23 83 51Z"/><path d="M50 34v27M37 47.5h26" stroke="#b51b62" stroke-width="8" fill="none" stroke-linecap="round"/>',
 swap:'<g fill="none" stroke="#132236" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17 33h64L68 20m13 47H17l13 13"/></g><rect x="16" y="44" width="16" height="16" rx="5" fill="#fff"/><circle cx="74" cy="48" r="8" fill="#183145"/>',
 desk:'<path fill="#fff8df" d="M59 38c18 0 28 10 28 23q0 9-8 16l3 10-14-5Q38 85 34 62Z"/><path d="M42 13C24 13 12 24 12 39q0 11 10 19l-5 14 17-8c21 4 40-7 40-25 0-15-13-26-32-26Z" stroke="#ffcf37" stroke-width="2"/><g fill="#ffdc48"><circle cx="30" cy="39" r="4"/><circle cx="43" cy="39" r="4"/><circle cx="56" cy="39" r="4"/></g>',
 perch:'<g stroke="#201231" stroke-linejoin="round" stroke-width="3.8"><path d="M45 31Q24 21 23 6q14 15 31 13L44 6Q73 8 70 36" fill="#ffe743"/><path d="M23 84Q18 70 23 49C29 23 55 18 71 31q12 10 7 31L66 87Z" fill="#fff8e8"/><path d="M73 48q-5 8 3 16 2-7 10-5-1-11-13-11Z" fill="#ffb945"/></g><circle cx="42" cy="57" r="10" fill="#ff744b"/><ellipse cx="59" cy="45" rx="4.7" ry="6.3"/><circle cx="60" cy="42.5" r="1.6" fill="#fff"/><path d="M32 73q0 7 10 6" stroke="#251c35" stroke-width="3" fill="none" stroke-linecap="round"/>',
 crate:'<path fill="#283724" d="M15 32h70l5 45H10Z"/><circle cx="50" cy="43" r="31" fill="#151520"/><g stroke="#555364" fill="none" stroke-width="1.7"><circle cx="50" cy="43" r="26"/><circle cx="50" cy="43" r="21"/></g><circle cx="50" cy="43" r="13" fill="#fff075"/><circle cx="50" cy="43" r="3"/><path d="M10 47h80l-4 36a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5Z" fill="#1a1e20"/><path fill="none" stroke="#baf75d" stroke-width="5" stroke-linecap="round" d="M39 58h22M26 69v8m12-8v8m12-8v8m12-8v8m12-8v8"/>',
 record:'<circle cx="50" cy="50" r="38"/><g fill="none" stroke="#544057" stroke-width="1.1">'+[34,31,28,25,22,19].map(r=>'<circle cx="50" cy="50" r="'+r+'"/>').join('')+'</g><path d="M17 42a34 34 0 0 1 17-22M66 80a34 34 0 0 0 17-22M23 43a28 28 0 0 1 14-18M63 75a28 28 0 0 0 14-18" fill="none" stroke="#ffd8f7" stroke-width="2.8" stroke-linecap="round"/><circle cx="50" cy="50" r="15" fill="#ff5597"/><circle cx="50" cy="50" r="4"/>',
 scanner:'<g stroke="currentColor" fill="none" stroke-width="5.5" stroke-linecap="round"><path d="M19 35V21h14m34 0h14v14M19 65v14h14m34 0h14V65"/><path stroke-linecap="butt" stroke-width="4" d="M29 34v33m9-33v33m15-33v33m6-33v33m12-33v33"/><path stroke-width="2" d="M44 34v33m21-33v33"/></g><path stroke="#b4ffe3" stroke-width="4.5" d="M12 51h76"/><path stroke="#141320" stroke-width="2" d="M12 50h76"/>',
 card:'<g transform="rotate(-16 50 50)"><rect x="17" y="22" width="46" height="58" rx="6" fill="#26172b"/></g><g transform="rotate(11 56 51)"><rect x="32" y="19" width="45" height="61" rx="5" fill="#fffcde"/><path fill="#ff5243" d="M54 43c-8-10-21 2 0 16 22-14 8-26 0-16Z"/><circle cx="40" cy="28" r="2.5" fill="#ff5343"/><circle cx="69" cy="71" r="2.5" fill="#ff5343"/></g>'
 };
 window.appIcon=(a,image)=>{
 const p=document.createElement('span');p.className='tile t'+a.tint;
 if(image){
  const img=document.createElement('img');img.alt='';img.src=image;
  img.onerror=()=>p.replaceWith(window.appIcon(a));p.append(img);
 }else p.innerHTML=Object.hasOwn(art,a.icon)?'<svg aria-hidden="true" viewBox="0 0 100 100" fill="currentColor">'+art[a.icon]+'</svg>':glyph(a.icon);
 if(a.kind==='shortcut'){const mark=document.createElement('i');mark.innerHTML=glyph('bolt');p.append(mark)}
 if(a.kind==='link'){const badge=document.createElement('i');badge.innerHTML=glyph('web');p.append(badge)}
 return p;
 };
})();
