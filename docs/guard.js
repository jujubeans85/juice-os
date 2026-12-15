/* JUICE GUARD. Local source inspection only. Never mount, execute or resolve a package.
   The runner still owns execution. The catalogue owns all trust decisions. */
(() => {
  'use strict';
  const version = 1;
  // 1 = information, 2 = review, 3 = strong warning. An unfinished scan throws.
  const rules = {
    link:[1,'External link','A tap could leave the app. Check the destination.'],
    address:[1,'Address in code','A web address appears in a string. It might just be a reference.'],
    write:[1,'Copy to clipboard','Can replace what you copied, often for a Copy button.'],
    asset:[2,'Remote resource','An image, font, stylesheet or other asset points outside the app.'],
    remote:[3,'Remote code or page','External code or a page could change after your review.'],
    insecure:[3,'Unencrypted connection','The address uses HTTP or an unencrypted socket.'],
    credentials:[3,'Disguised address','The URL includes a username or password. Check the real host shown here.'],
    numeric:[3,'IP or local address','Points to a numeric host, this device or a local network.'],
    unusual:[3,'Unusual host','Internationalised names, short links or unusual ports deserve a second look.'],
    unknown:[2,'Unclear destination','The destination is malformed or uses an unexpected scheme.'],
    base:[2,'Custom base URL','Can change where otherwise local links point.'],
    frame:[2,'Embedded document','The app includes a frame, object or another document.'],
    redirect:[3,'Page redirect','Can replace the current page. Script can still navigate its own frame.'],
    navigate:[2,'Opens a window','May open another page or send you to another app.'],
    shortcuts:[2,'Apple Shortcuts link','A tap could open Shortcuts. Review the action before you use it.'],
    form:[2,'Form submission','A form or script could send entered information elsewhere.'],
    localForm:[1,'Form with no destination','The form may just edit local data. No target address is specified.'],
    fetch:[2,'Network request','May contact a server. Check why an offline app needs a connection.'],
    transmit:[3,'Sends data','The request specifies a body or a method that can change remote data.'],
    beacon:[3,'Background sending','Can send information without a visible page change.'],
    socket:[3,'Live connection','Uses a socket, stream or peer connection.'],
    loader:[2,'Loads more code','Another script, module or worker might run later.'],
    sw:[3,'Service worker','Tries to install background code in the browser.'],
    dynamic:[3,'Code built at runtime','Uses eval, Function, a script URL or a text timer. The code may change at runtime.'],
    encoded:[2,'Encoded text','Decodes text or constructs characters. Embedded data can also do this.'],
    hidden:[3,'Hard-to-read code','Contains dense escapes, packed names or hidden text direction changes.'],
    activeData:[3,'Embedded executable data','A data or blob URL could contain code. Its contents were not unfolded.'],
    inline:[2,'Embedded script','A data URL contains JavaScript. GUARD read its source locally. The runner may block it.'],
    media:[2,'Camera or microphone','Can request live audio or video.'],
    camera:[2,'Camera','Can ask for live video or a photo.'],
    microphone:[2,'Microphone','Can ask to record audio.'],
    display:[3,'Screen capture','Can request a recording of the screen.'],
    geo:[2,'Location','Can request your position.'],
    clipboard:[3,'Reads clipboard','May read text or files you copied in another app.'],
    files:[2,'File access','Can ask you to choose files or folders, or save to disk.'],
    devices:[2,'Connected devices','Can request hardware, MIDI, USB, Bluetooth or serial access.'],
    identity:[3,'Contacts or credentials','Can request contact details, sign-in credentials or payment.'],
    permission:[2,'Device permissions','Queries permissions or requests notifications, motion or sensor access.'],
    cookie:[2,'Browser cookies','Reads or writes document cookies. The isolated runner may block it.'],
    opaque:[2,'Additional package content','A nested archive, executable or compiled module was not inspected.'],
    invalid:[3,'Script could not be parsed','Check the original. Only a partial text check was possible.']
  };
  const MAX_FINDINGS = 120;
  function limit(ok) {
    if (!ok) throw Error('JUICE GUARD stopped. This app is too complex to review. Choose a smaller, self-contained copy.');
  }
  function label(s) {
    return String(s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'�');
  }
  function summary(list) {
    const byKey = new Map();
    for (const item of list) {
      if (!byKey.has(item.key)) byKey.set(item.key,item);
      limit(byKey.size <= MAX_FINDINGS);
    }
    const items = [...byKey.values()].sort((a,b) => b.level-a.level);
    return {items, level:items[0]?.level || 0};
  }
  function compare(current, prior) {
    const a = new Set(current.items.map(i=>i.key)), b = new Set(prior.items.map(i=>i.key));
    return {added:current.items.filter(i=>!b.has(i.key)), removed:prior.items.filter(i=>!a.has(i.key))};
  }
  function unescapeHTML(s) {
    return s.replace(/&(?:#(x[\da-f]{1,6}|\d{1,7});?|(amp|lt|gt|colon|sol|tab|newline|period|quot|apos);)/gi,
      (_,n,key) => {
        if (!n) return {amp:'&',lt:'<',gt:'>',colon:':',sol:'/',tab:'\t',newline:'\n',period:'.',quot:'"',apos:"'"}[key.toLowerCase()];
        const value=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);
        return value<=0x10ffff?String.fromCodePoint(value):'�';
      });
  }
  function inspect(source, filename='App', type='html') {
    if (typeof source !== 'string' || !window.acorn?.parse) throw Error('JUICE GUARD unavailable. Reopen the complete edition.');
    limit(source.length <= 32*1024*1024);
    const found=new Map(), file=label(filename);
    let tokens=0, tags=0, scripts=0, visits=0, urls=0, pin=null, nested=0;
    const mark=(id,at,origin='')=>{
      const key=id+'|'+origin;
      if(found.has(key)) return;
      limit(found.size < MAX_FINDINGS);
      const [level,title,why]=rules[id];
      at=pin??at;
      let line=1;
      for(let i=0; i<at && (i=source.indexOf('\n',i))!==-1 && i<at; i++) line++;
      found.set(key,{key,id,level,title,why,file,line,origin});
    };
    // Only a canonical origin ever leaves this function. Never keep a query, path or userinfo.
    function dest(raw, kind, at, always=false) {
      if (!raw || typeof raw!=='string') { if(always)mark(kind,at);return; }
      limit(++urls<=60000);
      let v=raw.slice(0,8192).trim().replace(/[\t\n\r]/g,'').replaceAll('\\','/');
      if (!v || v[0]==='#') {if(always && kind!=='redirect')mark(kind,at);return;}
      if (/^(?:data|blob):/i.test(v)) {
        if(['remote','loader','redirect','navigate','frame','dynamic'].includes(kind))mark('activeData',at);
        if(always)mark(kind,at);
        return;
      }
      if(/^javascript:/i.test(v)){mark('dynamic',at);return;}
      if(/^shortcuts:/i.test(v)){mark('shortcuts',at);if(always)mark(kind,at);return;}
      if(/^\/\//.test(v))v='https:'+v;
      if(!/^[a-z][\w+.-]*:/i.test(v)) {if(always)mark(kind,at);return;}
      if(/^(?:mailto|tel|sms|facetime):/i.test(v)){mark(kind==='link'?'link':kind,at);return;}
      if(!/^(?:https?|wss?|ftps?):/i.test(v)) {
        if (!/^about:blank$/i.test(v)) mark('unknown',at);
        if(always)mark(kind,at);
        return;
      }
      let u;
      try{u=new URL(v);}catch{mark('unknown',at);if(always)mark(kind,at);return;}
      if(u.hostname.length>255 || (raw.length>8192 && !/[/?#]/.test(v.split('://')[1]||''))) {
        mark('unknown',at);if(always)mark(kind,at);return;
      }
      const host=u.hostname.replace(/\.$/,'');
      const origin=u.protocol+'//'+u.host;
      mark(kind,at,origin);
      if(/^(http|ws|ftp):$/.test(u.protocol))mark('insecure',at,origin);
      if(u.username||u.password)mark('credentials',at,origin);
      if(!host.includes('.')||/^\[|^(?:\d+\.){3}\d+$|(?:^|\.)(?:localhost|local|internal|lan|home|localdomain)$/i.test(host))mark('numeric',at,origin);
      if(u.port||/(?:^|\.)xn--|^(?:bit\.ly|tinyurl\.com|t\.co|is\.gd|cutt\.ly|rebrand\.ly|shorturl\.at)$/i.test(host))mark('unusual',at,origin);
    }
    function css(text,offset) {
      text=text.replace(/\\([\da-f]{1,6})\s?/gi,(_,n)=>String.fromCodePoint(Math.min(parseInt(n,16),0x10ffff)));
      for(const m of text.matchAll(/(?:url\s*\(\s*|@import\s*(?=['"]))(?:"([^"]*)"|'([^']*)'|([^'"\s)]+))/gi))
        dest(m[1]??m[2]??m[3],'asset',offset+m.index);
    }
    function fallback(text,offset) {
      const checks=[
        ['fetch',/\b(?:fetch|XMLHttpRequest)\b/],['socket',/WebSocket|EventSource|RTCPeerConnection/],
        ['beacon',/sendBeacon/],['redirect',/\blocation\b/],['dynamic',/\b(?:eval|Function)\s*\(/],
        ['encoded',/atob|fromCharCode/],['media',/getUserMedia/],['geo',/geolocation/],
        ['clipboard',/clipboard/],['display',/getDisplayMedia/],['files',/FilePicker/]
      ];
      for(const [id,re] of checks){const i=text.search(re);if(i>=0)mark(id,offset+i);}
      for(const m of text.matchAll(/(?:https?|wss?):\/\/[^\s'"<>\x60]+/gi))dest(m[0],'address',offset+m.index);
    }
    function embedded(v,at) {
      const i=v.indexOf(',');
      if(i<0 || !/^data:(?:text|application)\/(?:java|ecma)script(?:;|,)/i.test(v))return mark('activeData',at);
      let text;
      try {
        const encoded=decodeURIComponent(v.slice(i+1));
        text=/;base64$/i.test(v.slice(0,i))?
          new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))):encoded;
      }catch{return mark('activeData',at);}
      mark('inline',at);
      const before=pin;pin??=at;
      try{js(text,at);}finally{pin=before;}
    }
    function js(code,offset,module=false) {
      if(!code.trim())return;
      limit(++scripts<=5000);
      if(/(?:\\(?:x[\da-f]{2}|u[\da-f]{4})){5,}|\b_0x[\da-f]{4,}\b|[\u202a-\u202e\u2066-\u2069]/i.test(code))mark('hidden',offset);
      // Parse source as data, without generating or evaluating code. Bound the AST and walk iteratively.
      let tree,exhausted=false;
      try {
        tree=window.acorn.parse(code,{ecmaVersion:'latest',sourceType:module?'module':'script',
          allowAwaitOutsideFunction:true,allowReturnOutsideFunction:true,allowImportExportEverywhere:true,
          onToken(){if(++tokens>240000){exhausted=true;limit(false);}}});
      } catch(e) {
        limit(!exhausted);
        if(!(e instanceof SyntaxError))throw Error('JUICE GUARD could not finish reading this script. Import stopped.');
        mark('invalid',offset+(e.pos||0));fallback(code,offset);return;
      }
      const constants=new Map();
      function str(n,d=0) {
        if(!n||d>8)return '';
        if(n.type==='Literal'&&typeof n.value==='string')return n.value.slice(0,4096);
        if(n.type==='Identifier')return constants.get(n.name)||'';
        if(n.type==='TemplateLiteral')return n.quasis[0].value.cooked?.slice(0,4096)||'';
        if(n.type==='BinaryExpression'&&n.operator==='+') {
          const left=str(n.left,d+1);
          return left?(left+str(n.right,d+1)).slice(0,4096):'';
        }
        return '';
      }
      function path(n,depth=0) {
        if(!n||depth>8)return '';
        if(n.type==='ChainExpression')return path(n.expression,depth+1);
        if(n.type==='SequenceExpression')return path(n.expressions.at(-1),depth+1);
        if(n.type==='Identifier')return n.name;
        if(n.type!=='MemberExpression')return '';
        const key=n.computed?str(n.property):n.property.name;
        return path(n.object,depth+1)+'.'+(key||'').slice(0,100);
      }
      function option(obj,key){
        return obj?.type==='ObjectExpression'?obj.properties.find(p=>
          p.type==='Property'&&(p.computed?str(p.key):p.key.name??p.key.value)===key)?.value:null;
      }
      const stack=[tree];
      while(stack.length) {
        const n=stack.pop(),at=offset+n.start, t=n.type;
        limit(++visits<=320000);
        for(const k of Object.keys(n)){
          const value=n[k];
          if(Array.isArray(value)){for(let i=value.length-1;i>=0;i--)if(value[i]?.type)stack.push(value[i]);}
          else if(value?.type)stack.push(value);
        }
        if(t==='VariableDeclarator'&&n.id.name&&constants.size<1024){
          const val=str(n.init);
          if(val)constants.set(n.id.name,val);
        }
        if(t==='Literal'||t==='TemplateLiteral'||(t==='BinaryExpression'&&n.operator==='+')){
          const v=str(n).trim();
          if((t==='TemplateLiteral'||(t==='Literal'&&typeof n.value==='string'))&&nested===0){
            const markup=t==='Literal'?n.value:n.quasis.map(q=>q.value.cooked??q.value.raw).join('JUICE_expression');
            if(/<(?:input|img|script|iframe|form|link|meta|style|video|audio|object|embed|source|a)\b/i.test(markup)){
              nested++;try{html(markup,at+1,1);}finally{nested--;}
            }
          }
          if(/^(?:(?:https?|wss?):)?\/\/[^\s/]/i.test(v)&&!/^https?:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|1999\/xhtml)$/.test(v))
            dest(v,'address',at);
          if(/^javascript:/i.test(v))mark('dynamic',at);
          continue;
        }
        if(t==='ImportExpression'||((t==='ImportDeclaration'||t==='ExportAllDeclaration'||t==='ExportNamedDeclaration')&&n.source)){
          dest(str(n.source),'loader',at,true);continue;
        }
        if(t==='AssignmentExpression'){
          const p=path(n.left),v=str(n.right);
          if(/(?:^|\.)location(?:\.(?:href|host|hostname|pathname|search|protocol|port))?$/.test(p))dest(v,'redirect',at,true);
          else if(/\.(?:src|href|poster|srcset)$/.test(p))dest(v,'asset',at);
          else if(/\.action$/.test(p))dest(v,'form',at,true);
          else if(/\.srcdoc$/.test(p))mark('frame',at);
        }
        if(t==='MemberExpression'){
          const p=path(n);
          if(/\.geolocation$/.test(p))mark('geo',at);
          if(/\.clipboard\.read(?:Text)?$/.test(p))mark('clipboard',at);
          if(/\.clipboard\.write(?:Text)?$/.test(p))mark('write',at);
          if(/\.(?:usb|bluetooth|hid|serial|requestMIDIAccess)$/.test(p))mark('devices',at);
          if(/\.(?:contacts|credentials)$/.test(p))mark('identity',at);
          if(/\b(?:document|cookieStore)\.cookie$/.test(p))mark('cookie',at);
        }
        if(!['CallExpression','NewExpression','TaggedTemplateExpression'].includes(t))continue;
        const p=path(n.callee||n.tag),name=p.split('.').at(-1),args=n.arguments||[n.quasi];
        const v=str(args[0]);
        if(['fetch','fetchLater','Request','XMLHttpRequest'].includes(name))dest(v,'fetch',at,true);
        if(['fetch','fetchLater','Request'].includes(name)&&
          (option(args[1],'body')||/^(?:POST|PUT|PATCH|DELETE)$/i.test(str(option(args[1],'method')))))dest(v,'transmit',at,true);
        if(name==='open'){
          if(/^(?:GET|POST|PUT|DELETE|HEAD|PATCH|OPTIONS)$/i.test(v)){
            dest(str(args[1]),'fetch',at,true);
            if(/^(?:POST|PUT|PATCH|DELETE)$/i.test(v))dest(str(args[1]),'transmit',at,true);
          }
          else if(/^(?:(?:window|self|globalThis)\.)?open$/.test(p))dest(v,'navigate',at,true);
        }
        if(name==='sendBeacon')dest(v,'beacon',at,true);
        if(['WebSocket','WebTransport','EventSource','RTCPeerConnection','webkitRTCPeerConnection'].includes(name))dest(v,'socket',at,true);
        if(/(?:^|\.)location\.(?:assign|replace|reload)$|(?:^|\.)navigation\.navigate$/.test(p))dest(v,'redirect',at,true);
        if(['submit','requestSubmit'].includes(name))mark('form',at);
        if(/\.serviceWorker\.register$/.test(p))dest(v,'sw',at,true);
        if(['Worker','SharedWorker','importScripts','addModule'].includes(name))dest(v,'loader',at,true);
        if(name==='createElement'&&v.toLowerCase()==='script')mark('loader',at);
        if(name==='setAttribute'&&/^(src|href|action|poster)$/i.test(v))dest(str(args[1]),'asset',at);
        if(['eval','Function','AsyncFunction','GeneratorFunction','execScript'].includes(name)||
           (['setTimeout','setInterval'].includes(name)&&v)||/\.constructor\.constructor$/.test(p))mark('dynamic',at);
        if(['atob','fromCharCode','fromCodePoint','unescape','fromBase64'].includes(name))mark('encoded',at);
        if(/getUserMedia$|enumerateDevices$/.test(name)){
          const audio=option(args[0],'audio'),video=option(args[0],'video');
          const mic=audio&&audio.value!==false,cam=video&&video.value!==false;
          if(mic)mark('microphone',at);
          if(cam)mark('camera',at);
          if(!cam&&!mic)mark('media',at);
        }
        if(name==='getDisplayMedia')mark('display',at);
        if(['getCurrentPosition','watchPosition'].includes(name))mark('geo',at);
        if(/^show(?:OpenFile|SaveFile|Directory)Picker$|^requestFileSystem$/.test(name))mark('files',at);
        if(['requestPermission','Notification','Gyroscope','Accelerometer'].includes(name)||/\.permissions\.query$/.test(p))mark('permission',at);
        if(name==='PaymentRequest')mark('identity',at);
        if(/^WebAssembly\./.test(p))mark('opaque',at);
      }
    }
    // A text-only tag reader. DOMParser can initiate subresource loads even on detached input.
    function html(text,start=0,depth=0) {
      limit(depth<=3);
      const opening=/<([a-zA-Z][\w:-]*)|<!--/g;
      let m;
      while((m=opening.exec(text))) {
        limit(++tags<=70000);
        if(!m[1]) {
          const end=text.indexOf('-->',opening.lastIndex);
          if(end===-1){mark('invalid',start+m.index);break;}
          opening.lastIndex=end+3;continue;
        }
        const tag=m[1].toLowerCase(), at=start+m.index;
        const attrs=Object.create(null), attr=/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;
        let pos=opening.lastIndex, count=0;
        while(pos<text.length&&text[pos]!=='>') {
          if(text[pos]==='<' )break;
          if(/[\s/]/.test(text[pos])){pos++;continue;}
          attr.lastIndex=pos;
          const a=attr.exec(text);
          if(!a){pos++;continue;}
          limit(++count<=1024);
          const name=a[1].toLowerCase(), value=unescapeHTML(a[2]??a[3]??a[4]??'').trim();
          attrs[name]??=value;
          pos=attr.lastIndex;
          if(/^on[a-z]/i.test(name))js(value,start+a.index);
          if(name==='style')css(value,start+a.index);
          if(name==='srcdoc'){mark('frame',at);html(value,at,depth+1);}
          if(name==='ping')for(const v of value.split(/\s+/))dest(v,'beacon',at,true);
          if(name==='srcset'||name==='imagesrcset'){
            for(const hit of value.matchAll(/(?:^|[\s,])((?:(?:https?|ftp):)?\/\/[^\s,]+)/gi))dest(hit[1],'asset',at);
          }
          if(name==='action'||name==='formaction')dest(value,'form',at,true);
          if(name==='src'||name==='href'||name==='xlink:href'||name==='background'||name==='poster'||(tag==='object'&&name==='data')){
            const kind=tag==='a'||tag==='area'?'link':tag==='base'?'base':['script','frame','object','iframe','embed'].includes(tag)?'remote':'asset';
            if(tag==='script'&&/^data:/i.test(value))embedded(value,at);
            else dest(value,kind,at);
            if(/^javascript:/i.test(value))js(value.slice(11),at);
          }
        }
        pos+=text[pos]==='>'?1:0;
        opening.lastIndex=pos;
        if(tag==='meta'&&attrs['http-equiv']?.toLowerCase()==='refresh'){
          const url=(attrs.content||'').replace(/^\s*[\d.]*\s*[;,]?\s*(?:url\s*=\s*)?/i,'').replace(/^['"]|['"]$/g,'');
          dest(url,'redirect',at,true);
        }
        if(tag==='base')mark('base',at);
        if(['iframe','object','frame','embed'].includes(tag))mark('frame',at);
        if(tag==='input'&&attrs.type?.toLowerCase()==='file')mark('files',at);
        if(tag==='input'&&attrs.capture!==undefined)mark(/^image\//i.test(attrs.accept)?'camera':
          /^audio\//i.test(attrs.accept)?'microphone':'media',at);
        if(tag==='form'&&attrs.action===undefined&&attrs.method?.toLowerCase()!=='dialog')mark('localForm',at);
        if(tag==='link'&&/\b(?:preconnect|dns-prefetch|prefetch|prerender)\b/i.test(attrs.rel||''))dest(attrs.href,'fetch',at,true);
        if(tag!=='script'&&tag!=='style')continue;
        const closing=tag==='script'?/<\/script(?=[\s/>])[^>]*>/ig:/<\/style(?=[\s/>])[^>]*>/ig;
        closing.lastIndex=pos;
        const end=closing.exec(text);
        const code=text.slice(pos,end?.index??text.length);
        if(tag==='style')css(code,start+pos);
        else {
          const mime=attrs.type?.toLowerCase().split(';')[0].trim()||'';
          if(nested&&code.includes('JUICE_expression'))mark('loader',at);
          if(!mime||mime==='module'||/(?:java|ecma)script|^text\/(?:jscript|livescript)/i.test(mime))js(code,start+pos,mime==='module');
          if(['importmap','speculationrules'].includes(mime))fallback(code,start+pos);
        }
        opening.lastIndex=end?closing.lastIndex:text.length;
      }
    }
    if(type==='opaque')mark('opaque',0);
    else if(type==='css')css(source,0);
    else if(type==='js')js(source,0,/\.mjs$/i.test(file));
    else if(type==='data')fallback(source,0);
    else html(source);
    const items=[...found.values()];
    const active=new Set(items.filter(i=>i.id!=='address').map(i=>i.origin));
    return summary(items.filter(i=>i.id!=='address'||!active.has(i.origin)));
  }
  // Inspect source files as well as the compiled page. No archive contents are persisted.
  async function inventory(map,decode) {
    const items=[];
    let files=0,total=0,other=0;
    for(const [name,f] of map) {
      const ext=name.split('.').at(-1).toLowerCase();
      const type=/^(?:html?|xhtml|svg|xml)$/.test(ext)?'html':/^(?:[mc]?js|jsx|ts|tsx)$/.test(ext)?'js':
        ext==='css'?'css':/^(?:json|webmanifest|map)$/.test(ext)?'data':
        /^(?:zip|gz|rar|tar|7z|wasm|exe|app|dmg|pkg|apk|ipa|mobileconfig|bin|sh|command)$/.test(ext)?'opaque':'';
      if(!type){other++;continue;}
      limit((total+=f.size)<=32*1024*1024);
      if(type==='opaque')other++;else files++;
      const text=type==='opaque'?'':decode(await f.read());
      items.push(...inspect(text,name,type).items);
      limit(items.length<=4000);
      if((files+other)%8===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    return {...summary(items),files,other};
  }
  function review(html,pack) {
    const app=inspect(html);
    const extra=pack?compare(pack,app).added:[];
    const all=summary([...app.items,...extra]);
    return {app,extra,level:all.level,files:pack?.files,other:pack?.other,
      origins:[...new Set(all.items.map(i=>i.origin).filter(Boolean))]};
  }
  // A receipt is local metadata, never accepted from app contents or from a backup.
  function approved(a,hash) {
    return !!hash&&a.hash===hash&&a.guard?.version===version&&a.guard.hash===hash;
  }
  function stamp(hash) {
    if(!/^[a-f0-9]{64}$/.test(hash))throw Error('SHA-256 unavailable. Use a secure browser or Folio.');
    return {version,hash,at:Date.now()};
  }
  window.JuiceGuard=Object.freeze({version,label,inspect,inventory,compare,review,approved,stamp});
})();
