/* ===== step 156: Install as an app (PWA) — Install button, native prompt, iOS/Firefox instructions, generated manifest + icons, offline file download ===== */
(function(){
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
 const NAME='PlotStudio', SHORT='PlotStudio', THEME='#3a9bbf';
 // ---- icon (drawn on canvas, no external files) ----
 function icon(sz){
  const c=document.createElement('canvas'); c.width=c.height=sz; const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,sz); g.addColorStop(0,'#3a9bbf'); g.addColorStop(1,'#1f6fb5');
  x.fillStyle=g; const r=sz*0.22; x.beginPath(); x.moveTo(r,0);x.arcTo(sz,0,sz,sz,r);x.arcTo(sz,sz,0,sz,r);x.arcTo(0,sz,0,0,r);x.arcTo(0,0,sz,0,r);x.closePath();x.fill();
  x.fillStyle='#fff'; x.textAlign='center'; x.textBaseline='alphabetic'; x.font='700 '+Math.round(sz*0.62)+'px "Segoe UI",Arial,Helvetica,sans-serif';
  x.fillText('P',sz/2,sz*0.72);
  return c.toDataURL('image/png');
 }
 let i192='',i512='';
 try{i192=icon(192);i512=icon(512);}catch(e){}
 const head=document.head;
 const meta=(n,c)=>{let m=head.querySelector('meta[name="'+n+'"]');if(!m){m=document.createElement('meta');m.name=n;head.appendChild(m);}m.content=c;};
 meta('theme-color',THEME); meta('mobile-web-app-capable','yes'); meta('apple-mobile-web-app-title',SHORT);
 if(i192){const a=document.createElement('link');a.rel='apple-touch-icon';a.href=i192;head.appendChild(a);const f=document.createElement('link');f.rel='icon';f.type='image/png';f.href=i192;head.appendChild(f);}
 // ---- manifest generated at runtime ----
 const startUrl=location.href.split('#')[0];
 const manifest={name:NAME+' — Scientific Graphing Workbench',short_name:SHORT,description:'Scientific graphing and data analysis workbench',start_url:startUrl,scope:startUrl.replace(/[^\/]*$/,''),display:'standalone',background_color:'#ffffff',theme_color:THEME,orientation:'any',categories:['education','productivity','utilities'],
  icons:i192?[{src:i192,sizes:'192x192',type:'image/png',purpose:'any'},{src:i512,sizes:'512x512',type:'image/png',purpose:'any'},{src:i512,sizes:'512x512',type:'image/png',purpose:'maskable'}]:[]};
 if(!document.querySelector('link[rel="manifest"]')){
  try{const l=document.createElement('link');l.rel='manifest';l.href=URL.createObjectURL(new Blob([JSON.stringify(manifest)],{type:'application/manifest+json'}));head.appendChild(l);}catch(e){}
 }
 const swOk=true; // no separate service-worker file: everything lives in this single HTML file
 // ---- UI ----
 let deferred=null;
 const btn=document.createElement('button'); btn.id='psInstBtn'; btn.className='icon'; btn.type='button'; btn.textContent='⬇'; btn.title='Install or update PlotStudio (Windows .exe/.bat, macOS .app/.command, Linux .deb/.sh, Android)'; btn.setAttribute('aria-label','Install or update PlotStudio');
 const tb=document.getElementById('titlebar'), dark=document.getElementById('darkBtn');
 if(tb){ if(dark)tb.insertBefore(btn,dark); else tb.appendChild(btn); }
 const dlg=document.createElement('div'); dlg.id='psInstDlg'; dlg.setAttribute('role','dialog'); dlg.setAttribute('aria-modal','true'); dlg.setAttribute('aria-label','Install PlotStudio');
 document.body.appendChild(dlg);
 const ua=navigator.userAgent||''; const isIOS=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const isFF=/firefox/i.test(ua)&&!/seamonkey/i.test(ua);
 const os=isIOS?'ios':/android/i.test(ua)?'and':/win/i.test(navigator.platform||ua)?'win':/mac/i.test(navigator.platform||ua)?'mac':'lin';
 const WIN32=/windows/i.test(ua)&&!/win64|x64|wow64|arm64|amd64/i.test(ua);
 const PRI={win:WIN32?'winexe32':'winexe',lin:'deb',mac:'mac',and:'and'}[os]||'';
 function steps(){
  if(isIOS)return '<ol><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>';
  if(isFF)return '<ol><li>Firefox desktop cannot install web apps. Use Chrome, Edge or Brave to install.</li><li>On Firefox for Android: menu ⋮ → <b>Install</b>.</li></ol>';
  return '<ol><li>Open the browser menu (⋮ or the address-bar install icon).</li><li>Choose <b>Install app</b> / <b>Add to Home screen</b>.</li></ol>';
 }

 /* ===== step 203: version-aware install + update (old build -> new build) ===== */
 const BM=document.querySelector('meta[name="ps-build"]');
 const APP_VERSION='2026.6.0'; window.PS_APP_VERSION='2026.6.0';
 const BUILD=(()=>{const p=(BM&&BM.content||'').split(';');return{v:p[0]||'0',s:+p[1]||0,d:p[2]||''};})();
 const parseBuild=h=>{const m=/<meta name="ps-build" content="(\d+);(\d+);([\d-]*)"/.exec(h||'');return m?{v:m[1],s:+m[2],d:m[3]}:null;};
 const APP=new URLSearchParams(location.search).get('psapp')||'';
 const OSN={win:'Windows',mac:'macOS',lin:'Linux',and:'Android',pwa:'browser app'};
 const hosted=/^https?:$/.test(location.protocol);
 const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
 const E=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const setMsg=h=>{const e=dlg.querySelector('#psUpdMsg');if(e)e.innerHTML=h;};
 let found=null;
 function note(msg,acts){
  let n=document.getElementById('psUpdToast'); if(!n){n=document.createElement('div');n.id='psUpdToast';document.body.appendChild(n);}
  n.innerHTML='<span></span>'; n.firstChild.textContent=msg;
  (acts||[]).concat([['✕',()=>{}]]).forEach(a=>{const b=document.createElement('button');b.className='btn';b.type='button';b.textContent=a[0];b.onclick=()=>{n.classList.remove('on');a[1]();};n.appendChild(b);});
  n.classList.add('on');
 }
 /* remember which kind of install this is, and show "updated from build X" after an upgrade */
 const instOS=APP||(standalone()?(os==='and'?'and':'pwa'):'');
 if(instOS)LS.set('ps_inst',JSON.stringify({os:instOS,v:BUILD.v,s:BUILD.s}));
 const lastRun=+LS.get('ps_lastrun')||0;
 if(BUILD.s){ if(lastRun&&BUILD.s>lastRun)setTimeout(()=>note('✅ PlotStudio updated: build '+lastRun+' → v'+BUILD.v+' (build '+BUILD.s+').',[['What’s new',()=>window.psWhatsNew&&psWhatsNew(lastRun)]]),1200); if(BUILD.s>lastRun)LS.set('ps_lastrun',String(BUILD.s)); }
 const srcUrl=()=>(LS.get('ps_upd_url')||'').trim()||(hosted?location.href.split('#')[0].split('?')[0]:'');
 async function fetchBuild(u){
  const r=await fetch(u+(u.indexOf('?')<0?'?':'&')+'_='+Date.now(),{cache:'no-store'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const html=await r.text(), info=parseBuild(html);
  if(!info)throw new Error('that page has no PlotStudio version tag');
  return{info,html};
 }
 async function check(silent){
  const u=srcUrl();
  if(!u){if(!silent)setMsg('Save an update link below, or use “Update from a file…”.');return null;}
  try{const f=await fetchBuild(u);LS.set('ps_upd_chk',String(Date.now()));
   if(f.info.s>BUILD.s){found=f;return f;}
   found=null;if(!silent)setMsg('✅ You have the latest build (v'+BUILD.v+', build '+BUILD.s+').');return null;
  }catch(e){if(!silent)setMsg('Could not check: '+E(e.message)+(hosted?'':' — the host must allow cross-origin reads, otherwise use “Update from a file…”.'));return null;}
 }
 function offer(f,src){
  found=f; btn.textContent='⬆'; btn.title='Update PlotStudio to v'+E(f.info.v)+' (build '+f.info.s+')'; btn.setAttribute('aria-label','Update PlotStudio'); btn.classList.add('on');
  setMsg('🆕 <b>v'+E(f.info.v)+'</b> (build '+f.info.s+', '+E(f.info.d)+') is available — you have v'+E(BUILD.v)+' (build '+BUILD.s+').'+(src||'')+
   '<div class="btns">'+(hosted?'<button class="btn primary" data-upd="reload" type="button">⟳ Update this app now</button>':'')+
   [['winexe','Windows setup .zip (64-bit)'],['winexe32','Windows setup .zip (32-bit)'],['win','Windows .bat'],['mac','macOS'],['deb','Linux .deb'],['sh','Linux .sh'],['lin','Linux .zip'],['and','Android']].map(a=>'<button class="btn'+(a[0]===PRI&&!hosted?' primary':'')+'" data-upd="'+a[0]+'" type="button">⬇ Update '+a[1]+'</button>').join('')+'</div>');
 }
 async function applyWeb(){
  try{const reg=window.__sw()&&await window.__sw().getRegistration();
   if(reg){await reg.update();const w=reg.waiting||reg.installing;
    if(w){window.__sw().addEventListener('controllerchange',()=>location.reload());
     if(w.state==='installing')w.addEventListener('statechange',()=>{if(w.state==='installed')w.postMessage('skip');});else w.postMessage('skip');
     setTimeout(()=>location.reload(),5000);return;}}
  }catch(e){}
  location.reload();
 }
 dlg.addEventListener('click',async e=>{
  const b=e.target.closest('[data-upd]'); if(!b)return; const a=b.dataset.upd;
  if(a==='check'){setMsg('Checking…');const f=await check(false);if(f)offer(f);}
  else if(a==='file'){try{const h=await (await pick()).text(),i=parseBuild(h);
    if(!i){setMsg('That file has no version tag — it is older than build 203 (or is not PlotStudio).');return;}
    if(i.s<=BUILD.s){setMsg('That file (v'+E(i.v)+', build '+i.s+') is not newer than this one (v'+E(BUILD.v)+', build '+BUILD.s+').');return;}
    offer({info:i,html:h},' (from file)');}catch(err){setMsg(E(err.message));}}
  else if(a==='save'){LS.set('ps_upd_url',dlg.querySelector('#psUpdUrl').value.trim());setMsg('Update link saved.');}
  else if(a==='reload')applyWeb();
  else if(found){setMsg('Building…');try{setMsg(E(await buildApp(a,found.html)));}catch(err){setMsg('Could not build: '+E(err.message));}}
 });
 /* ===== install fix 1/5: "Why does it open in a browser?" diagnostic ===== */
 function modeInfo(){
  const sa=standalone(); let appWin=!!APP;
  try{ if(!appWin&&window.toolbar&&window.locationbar&&window.toolbar.visible===false&&window.locationbar.visible===false)appWin=true; }catch(e){}
  const mode=sa?'Installed app window':(appWin?'App window (launcher)':'Normal browser tab');
  const man=document.querySelector('link[rel="manifest"]'); const mh=man?(man.getAttribute('href')||''):''; const blobMan=/^blob:/i.test(mh);
  const swApi=!!(window.__sw&&window.__sw());
  const chromium=!isFF&&/Chrome\//.test(ua);
  const proto=location.protocol==='file:'?'a local file (file://)':(location.protocol==='https:'?'an https website':location.protocol);
  const checks=[
   ['Window mode',mode,sa||appWin],
   ['Opened from',proto,location.protocol!=='file:'],
   ['Browser engine',chromium?'Chromium (Chrome, Edge, Brave): can open app windows':(isFF?'Firefox: no desktop app windows':'Safari or other'),chromium],
   ['Install manifest',man?(blobMan?'temporary in-page manifest (browsers refuse to install from it)':'real manifest file'):'none',!!man&&!blobMan],
   ['Service worker',swApi?(hosted?'available':'available, but not usable from file://'):'not available here',swApi&&hosted]
  ];
  let why,fix;
  if(sa||appWin){why='PlotStudio is already running in its own app window.';fix='Nothing to fix.';}
  else if(isFF&&!isIOS&&os!=='and'){why='Firefox on desktop cannot show web apps in their own window.';fix='Open PlotStudio in Chrome, Edge or Brave, then press a Download button for your system.';}
  else if(location.protocol==='file:'){why='PlotStudio.html was opened straight from a folder. Browsers always open local files in a normal tab, and a local file cannot be installed as an app.';fix='Press Windows, macOS or Linux above and run what it downloads. Afterwards start PlotStudio from its shortcut (Desktop, Start menu or Applications), not from the .html file.';}
  else if(blobMan){why='This site only has a temporary in-page manifest, so Chrome and Edge do not offer a real install.';fix='Host PlotStudio with a real manifest.webmanifest and service worker (step 2 of this install fix).';}
  else{why='The page is open in a normal browser tab.';fix='Use the install icon in the address bar, or the browser menu, then Install app.';}
  const text='PlotStudio install report (build '+BUILD.v+'/'+BUILD.s+')\n'+checks.map(c=>(c[2]?'OK   ':'WARN ')+c[0]+': '+c[1]).join('\n')+'\nCause: '+why+'\nFix: '+fix;
  return{checks,why,fix,text};
 }
 function diagHtml(){
  const d=modeInfo();
  return '<details class="note" id="psDiag" style="text-align:left;margin:8px 0"><summary><b>Why does PlotStudio open in a browser?</b></summary><div style="margin-top:6px">'+
   d.checks.map(c=>'<div>'+(c[2]?'✅ ':'⚠️ ')+'<b>'+E(c[0])+':</b> '+E(c[1])+'</div>').join('')+
   '<p><b>Cause:</b> '+E(d.why)+'</p><p><b>Fix:</b> '+E(d.fix)+'</p><button class="btn" id="psDiagCopy" type="button">Copy report</button></div></details>';
 }

 function render(){
  const inst=standalone()||!!APP, can=!!deferred; let rec=null; try{rec=JSON.parse(LS.get('ps_inst')||'null');}catch(e){}
  const old=rec&&rec.s&&rec.s<BUILD.s?rec:null;
  dlg.innerHTML='<div class="box"><h3>'+(i192?'<img alt="" src="'+i192+'">':'')+'Download PlotStudio</h3>'+
   '<p><b>Version '+APP_VERSION+'</b></p>'+
   (os==='ios'?steps():'<div class="btns">'+[['and','🤖 Android'],['winexe','🪟 Windows setup .zip (64-bit)'],['winexe32','🪟 Windows setup .zip (32-bit)'],['win','🪟 Windows .bat'],['mac','🍎 macOS .app + .command'],['deb','🐧 Linux .deb'],['sh','🐧 Linux .sh'],['lin','🐧 Linux .zip']].map(a=>'<button class="btn'+(a[0]===PRI?' primary':'')+'" data-os="'+a[0]+'" type="button">'+a[1]+'</button>').join('')+'</div><div class="note" id="psInstHint"></div>')+
   diagHtml()+'<div class="btns"><button class="btn" id="psInstX" type="button">Close</button></div></div>';
  const q=id=>dlg.querySelector('#'+id);
  q('psInstX').onclick=()=>dlg.classList.remove('on');
  const dc=q('psDiagCopy'); if(dc)dc.onclick=()=>{try{navigator.clipboard.writeText(modeInfo().text);dc.textContent='Copied';}catch(e){dc.textContent='Copy failed';}};
  if(q('psInstGo'))q('psInstGo').onclick=async()=>{try{deferred.prompt();await deferred.userChoice;deferred=null;btn.classList.remove('on');}catch(e){}dlg.classList.remove('on');};
  dlg.querySelectorAll('[data-os]').forEach(b=>b.onclick=async()=>{ if(window.__psInstBusy)return; /* one build at a time: repeated clicks used to download the same file again and again ("(1)", "(2)") */ window.__psInstBusy=true; const all=dlg.querySelectorAll('[data-os]'); all.forEach(x=>x.disabled=true); const o=b.dataset.os,h=q('psInstHint');h.textContent='Building app…';try{h.textContent=await buildApp(o);}catch(e){h.textContent='Could not build the app: '+e.message;}finally{setTimeout(()=>{window.__psInstBusy=false;all.forEach(x=>x.disabled=false);},3000);}});
 }
 /* ---- real desktop app builder: Windows .bat installer, macOS .app, Linux installer (all open PlotStudio in its own app window) ---- */
 /* ---- real desktop app builder (v2): Windows .bat / .zip, macOS .app, Linux installer. Works when the page is opened from disk (file://) with NO file picker: installers locate PlotStudio.html themselves ---- */
 let srcCache='';
 const sniff=t=>!!t&&t.indexOf('id="ps-step156"')>=0;
 function pick(){return new Promise((res,rej)=>{const i=document.createElement('input');i.type='file';i.accept='.html,.htm';i.style.display='none';document.body.appendChild(i);i.onchange=()=>{i.files[0]?res(i.files[0]):rej(new Error('no file chosen'));i.remove();};i.oncancel=()=>{rej(new Error('cancelled'));i.remove();};i.click();});}
 /* absolute OS path of this page when opened from disk (used so the installer can find the file by itself) */
 function localPath(){
  if(location.protocol!=='file:')return '';
  try{const p=decodeURIComponent(location.pathname);
   if(/^\/[A-Za-z]:/.test(p))return p.slice(1).replace(/\//g,'\\');
   if(location.hostname)return '\\\\'+location.hostname+p.replace(/\//g,'\\');
   return p;}catch(e){return '';}
 }
 /* returns the page's own HTML, or '' if the browser does not allow reading it (file:// in most browsers) */
 async function getHtml(){
  if(srcCache)return srcCache;
  const u=location.href.split('#')[0].split('?')[0]; let t='';
  try{const r=await fetch(u,{cache:'no-store'});if(r.ok)t=await r.text();}catch(e){}
  if(!sniff(t)){try{t=await new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('GET',u);x.onload=()=>res(x.responseText);x.onerror=()=>rej(new Error('blocked'));x.send();});}catch(e){t='';}}
  return sniff(t)?(srcCache=t):'';
 }
 const U8=s=>new TextEncoder().encode(s);
 function le(){const b=[],a=arguments;for(let i=0;i<a.length;i+=2)for(let k=0;k<a[i];k++)b.push((a[i+1]>>>(8*k))&255);return new Uint8Array(b);}
 function zip(fs){
  const T=new Uint32Array(256).map((_,i)=>{for(let k=0;k<8;k++)i=i&1?0xEDB88320^(i>>>1):i>>>1;return i>>>0;});
  const crc=d=>{let c=-1;for(let i=0;i<d.length;i++)c=T[(c^d[i])&255]^(c>>>8);return (c^-1)>>>0;};
  const out=[],cen=[];let off=0;
  fs.forEach(f=>{const n=U8(f.n),c=crc(f.d),L=f.d.length,h=le(4,0x04034b50,2,20,2,0x800,2,0,2,0,2,33,4,c,4,L,4,L,2,n.length,2,0);
   out.push(h,n,f.d);
   cen.push(le(4,0x02014b50,2,0x314,2,20,2,0x800,2,0,2,0,2,33,4,c,4,L,4,L,2,n.length,2,0,2,0,2,0,2,0,4,(0x8000|f.m)*65536,4,off),n);
   off+=h.length+n.length+L;});
  const cs=cen.reduce((a,b)=>a+b.length,0);
  return new Blob([...out,...cen,le(4,0x06054b50,2,0,2,0,2,fs.length,2,fs.length,4,cs,4,off,2,0)],{type:'application/zip'});
 }
 /* ---------- shell launchers (no JS template substitutions inside the bash text) ---------- */
 const SH_FUNCS=`ok(){ [ -f "$1" ] && grep -a -q 'id="ps-step156"' "$1" 2>/dev/null; }
ver(){ grep -a -o -m1 'name="ps-build" content="[0-9]*;[0-9]*' "$1" 2>/dev/null | head -1 | sed 's/.*;//'; }
num(){ case "$1" in ''|*[!0-9]*) echo 0;; *) echo "$1";; esac; }
enc(){ printf '%s' "$1" | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g' -e 's/?/%3F/g'; }
`;
 const SH_RUN=`#!/bin/bash
D="$(cd "$(dirname "$0")" && pwd)"; H="$D/PlotStudio.html"
`+SH_FUNCS+`URL="file://$(enc "$H")?psapp=lin"
if ! ok "$H"; then echo "PlotStudio.html is missing in $D - run install.sh again."; exit 1; fi
PATH="$PATH:/snap/bin:/var/lib/flatpak/exports/bin:$HOME/.local/share/flatpak/exports/bin:/opt/google/chrome:/opt/brave.com/brave:/opt/microsoft/msedge:/opt/vivaldi"
for b in google-chrome google-chrome-stable google-chrome-beta chrome chromium chromium-browser microsoft-edge microsoft-edge-stable microsoft-edge-beta brave-browser brave-browser-stable brave vivaldi vivaldi-stable opera thorium-browser; do
  if command -v $b >/dev/null 2>&1; then exec $b --app="$URL" --class=PlotStudio --name=PlotStudio --no-first-run --no-default-browser-check; fi
done
if command -v flatpak >/dev/null 2>&1; then
  for f in com.google.Chrome org.chromium.Chromium com.brave.Browser com.microsoft.Edge; do
    if flatpak info "$f" >/dev/null 2>&1; then exec flatpak run "$f" --app="$URL"; fi
  done
fi
MSG="Chrome, Edge, Brave or Chromium was not found, so PlotStudio cannot open in its own app window. Install one of them (recommended), then start PlotStudio again."
OPEN=0
if command -v zenity >/dev/null 2>&1; then
  if zenity --question --title="PlotStudio" --text="$MSG  Open PlotStudio in your default browser instead?" 2>/dev/null; then OPEN=1; fi
elif command -v kdialog >/dev/null 2>&1; then
  if kdialog --title "PlotStudio" --warningyesno "$MSG  Open PlotStudio in your default browser instead?" 2>/dev/null; then OPEN=1; fi
else
  echo "$MSG"
fi
if [ "$OPEN" = "1" ]; then
  if command -v xdg-open >/dev/null 2>&1; then exec xdg-open "$H"; fi
  if command -v gio >/dev/null 2>&1; then exec gio open "$H"; fi
fi
exit 1
`;
 const SH_MAC=`#!/bin/bash
R="$(cd "$(dirname "$0")/../Resources" && pwd)"; D="$HOME/Library/Application Support/PlotStudio"; mkdir -p "$D"
`+SH_FUNCS+`SRC=""
if ok "$R/PlotStudio.html"; then SRC="$R/PlotStudio.html"; else
  K="$(cat "$R/source_path.txt" 2>/dev/null)"
  BV=-1
  for c in "$K" "$HOME"/Downloads/PlotStudio*.html "$HOME"/Desktop/PlotStudio*.html "$HOME"/Documents/PlotStudio*.html; do
    if ok "$c"; then CV=$(num "$(ver "$c")"); if [ "$CV" -gt "$BV" ]; then SRC="$c"; BV=$CV; fi; fi
  done
fi
if [ -z "$SRC" ] && [ ! -f "$D/PlotStudio.html" ]; then
  SRC="$(osascript -e 'POSIX path of (choose file with prompt "Select the PlotStudio .html file")' 2>/dev/null)"
  if ! ok "$SRC"; then osascript -e 'display alert "PlotStudio" message "PlotStudio.html was not found. Put it in your Downloads folder and open the app again."' >/dev/null 2>&1; exit 1; fi
fi
NV=0; OV=0
[ -n "$SRC" ] && NV=$(num "$(ver "$SRC")")
[ -f "$D/PlotStudio.html" ] && OV=$(num "$(ver "$D/PlotStudio.html")")
if [ -n "$SRC" ] && { [ ! -f "$D/PlotStudio.html" ] || [ "$NV" -gt "$OV" ]; }; then
  [ -f "$D/PlotStudio.html" ] && cp "$D/PlotStudio.html" "$D/PlotStudio.previous.html"
  cp "$SRC" "$D/PlotStudio.html"
  if [ "$OV" -gt 0 ]; then osascript -e 'display notification "PlotStudio was updated to the new version" with title "PlotStudio"' >/dev/null 2>&1; fi
fi
H="$D/PlotStudio.html"; URL="file://$(enc "$H")?psapp=mac"
for id in com.google.Chrome com.microsoft.edgemac com.brave.Browser org.chromium.Chromium com.vivaldi.Vivaldi company.thebrowser.Browser com.operasoftware.Opera; do
  if [ -n "$(mdfind "kMDItemCFBundleIdentifier == '$id'" 2>/dev/null | head -1)" ]; then exec open -n -b "$id" --args --app="$URL"; fi
done
for a in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium" "Vivaldi" "Arc" "Opera"; do
  if [ -d "/Applications/$a.app" ] || [ -d "$HOME/Applications/$a.app" ] || [ -d "/Applications/Utilities/$a.app" ]; then exec open -na "$a" --args --app="$URL"; fi
done
ANS="$(osascript -e 'button returned of (display dialog "Chrome, Edge or Brave was not found, so PlotStudio cannot open in its own app window. Install one of them, then open PlotStudio again. Or open it in your default browser now." with title "PlotStudio" buttons {"Cancel","Open in browser"} default button "Cancel")' 2>/dev/null)"
if [ "$ANS" = "Open in browser" ]; then exec open "$H"; fi
exit 1
`;
 const SH_LIN=`#!/bin/bash
S="$(cd "$(dirname "$0")" && pwd)"
D="$HOME/PlotStudio"   # NOT a hidden folder: Snap/Flatpak browsers cannot read hidden folders such as ~/.local/share
`+SH_FUNCS+`SRC=""
if [ -n "$1" ] && ok "$1"; then SRC="$1"
elif ok "$S/PlotStudio.html"; then SRC="$S/PlotStudio.html"
else
  K="$(cat "$S/source_path.txt" 2>/dev/null)"
  for c in "$K" "$S"/../PlotStudio*.html "$HOME"/Downloads/PlotStudio*.html "$HOME"/Desktop/PlotStudio*.html "$HOME"/Documents/PlotStudio*.html; do
    if ok "$c"; then SRC="$c"; break; fi
  done
fi
if [ -z "$SRC" ]; then
  if command -v zenity >/dev/null 2>&1; then SRC="$(zenity --file-selection --title='Select the PlotStudio .html file' 2>/dev/null)"
  elif command -v kdialog >/dev/null 2>&1; then SRC="$(kdialog --getopenfilename "$HOME" '*.html' 2>/dev/null)"; fi
fi
if ! ok "$SRC"; then
  echo "PlotStudio.html was not found."
  echo "Put PlotStudio.html next to install.sh, or run:  bash install.sh /path/to/PlotStudio.html"
  exit 1
fi
NV=$(num "$(ver "$SRC")"); OV=0
mkdir -p "$D" "$HOME/.local/share/applications" "$HOME/.local/share/icons"
[ -f "$D/PlotStudio.html" ] && OV=$(num "$(ver "$D/PlotStudio.html")")
if [ "$OV" -gt "$NV" ]; then echo "A newer PlotStudio (build $OV) is already installed - nothing changed."; exit 0; fi
MSG="PlotStudio installed (build $NV)."; [ "$OV" = "$NV" ] && MSG="PlotStudio reinstalled (build $NV)."
if [ -f "$D/PlotStudio.html" ] && [ "$OV" != "$NV" ]; then cp "$D/PlotStudio.html" "$D/PlotStudio.previous.html"; MSG="PlotStudio updated to build $NV (previous build: $OV; backup kept as PlotStudio.previous.html)."; fi
cp "$SRC" "$D/PlotStudio.html"
cp "$S/PlotStudio.sh" "$S/uninstall.sh" "$D/"; cp "$S/icon.png" "$D/icon.png"; cp "$S/icon.png" "$HOME/.local/share/icons/plotstudio.png"
chmod +x "$D/PlotStudio.sh" "$D/uninstall.sh"
rm -rf "$HOME/.local/share/PlotStudio"   # old hidden location used by earlier builds
{ echo "[Desktop Entry]"; echo "Type=Application"; echo "Name=PlotStudio"; echo "Comment=Scientific graphing workbench"; echo "Exec=\\"$D/PlotStudio.sh\\""; echo "Icon=$HOME/.local/share/icons/plotstudio.png"; echo "Categories=Education;Science;Graphics;"; echo "Terminal=false"; echo "StartupWMClass=PlotStudio"; echo "X-PlotStudio-Build=$NV"; } > "$HOME/.local/share/applications/plotstudio.desktop"
chmod +x "$HOME/.local/share/applications/plotstudio.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$HOME/.local/share/applications" 2>/dev/null
echo "$MSG Find it in your applications menu (or run $D/PlotStudio.sh). Your projects and settings are kept."
`;
 const SH_UN=`#!/bin/bash
rm -f "$HOME/.local/share/applications/plotstudio.desktop" "$HOME/.local/share/icons/plotstudio.png"; rm -rf "$HOME/PlotStudio" "$HOME/.local/share/PlotStudio"; echo "PlotStudio removed."
`;
 /* Windows: PowerShell body. The .bat carries it (plus, when available, the whole page) after two \x01 separators. */
 const psWin=(i,known)=>[
  `$ErrorActionPreference='Stop'`,
  `$nv=${i.s}; $nl='v${i.v}'; $nd='${i.d}'`,
  `$parts=$s.Split([char[]]@(1),3); $html=$null; if($parts.Length -gt 2 -and $parts[2].Length -gt 1000){ $html=$parts[2] }`,
  `if(-not $html){`,
  ` Write-Host 'Looking for PlotStudio.html ...'`,
  ` $cand=New-Object System.Collections.ArrayList; $known='${String(known||'').replace(/'/g,"''")}'`,
  ` if($known -and (Test-Path -LiteralPath $known)){ [void]$cand.Add($known) }`,
  ` $dirs=@((Split-Path -Parent $env:PSBAT),(Join-Path $env:USERPROFILE 'Downloads'),[Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('MyDocuments'))`,
  ` foreach($dd in $dirs){ if($dd -and (Test-Path -LiteralPath $dd)){ Get-ChildItem -LiteralPath $dd -Filter '*.htm*' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 20 | ForEach-Object { [void]$cand.Add($_.FullName) } } }`,
  ` foreach($c in $cand){ try{ $t=[IO.File]::ReadAllText($c,[Text.Encoding]::UTF8); if($t.Contains('id="ps-step156"')){ $html=$t; break } }catch{} }`,
  ` if(-not $html){ Add-Type -AssemblyName System.Windows.Forms; $fd=New-Object System.Windows.Forms.OpenFileDialog; $fd.Title='Select the PlotStudio .html file'; $fd.Filter='PlotStudio (*.html)|*.html;*.htm'; if($fd.ShowDialog() -eq 'OK'){ $html=[IO.File]::ReadAllText($fd.FileName,[Text.Encoding]::UTF8) } }`,
  `}`,
  `if(-not $html -or -not $html.Contains('id="ps-step156"')){ throw 'PlotStudio.html was not found. Put this file in the same folder as PlotStudio.html (e.g. Downloads) and run it again.' }`,
  `if($html -match '<meta name="ps-build" content="(\\d+);(\\d+);([\\d-]*)"'){ $nl='v'+$Matches[1]; $nv=[int]$Matches[2]; $nd=$Matches[3] }`,
  `$d=Join-Path $env:LOCALAPPDATA 'PlotStudio'; New-Item -ItemType Directory -Force $d | Out-Null`,
  `$f=Join-Path $d 'PlotStudio.html'; $vf=Join-Path $d 'version.txt'`,
  `$ov=0; if(Test-Path $vf){ try{ $ov=[int]((Get-Content $vf -Raw).Split('|')[0].Trim()) }catch{ $ov=0 } }`,
  `if($ov -gt $nv){ Write-Host ('A newer PlotStudio (build '+$ov+') is already installed - nothing changed.'); exit 0 }`,
  `$act='Installed PlotStudio '+$nl`,
  `if($ov -eq $nv){ $act='Reinstalled PlotStudio '+$nl }elseif(Test-Path $f){ Copy-Item $f (Join-Path $d 'PlotStudio.previous.html') -Force; $from=$(if($ov){'build '+$ov}else{'an earlier install'}); $act='Updated PlotStudio from '+$from+' to '+$nl+' (build '+$nv+')' }`,
  `[IO.File]::WriteAllText($f,$html,(New-Object Text.UTF8Encoding $false))`,
  `[IO.File]::WriteAllText($vf,$nv.ToString()+'|'+$nl+'|'+$nd)`,
  `$u=([Uri]$f).AbsoluteUri+'?psapp=win'`,
  `$pf=$env:ProgramFiles; $x=[Environment]::GetEnvironmentVariable('ProgramFiles(x86)')`,
  `$b=@($pf+'\\Microsoft\\Edge\\Application\\msedge.exe',$x+'\\Microsoft\\Edge\\Application\\msedge.exe',$pf+'\\Google\\Chrome\\Application\\chrome.exe',$x+'\\Google\\Chrome\\Application\\chrome.exe',$env:LOCALAPPDATA+'\\Google\\Chrome\\Application\\chrome.exe',$pf+'\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',$env:LOCALAPPDATA+'\\BraveSoftware\\Brave-Browser\\Application\\brave.exe') | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1`,
  `if(-not $b){ foreach($n in @('msedge.exe','chrome.exe','brave.exe')){ foreach($r in @('HKLM:\\SOFTWARE','HKCU:\\SOFTWARE','HKLM:\\SOFTWARE\\WOW6432Node')){ $k=$null; try{ $k=(Get-ItemProperty -LiteralPath ($r+'\\Microsoft\\Windows\\CurrentVersion\\App Paths\\'+$n) -ErrorAction Stop).'(default)' }catch{}; if($k){ $k=$k.Trim([char]34) }; if($k -and (Test-Path -LiteralPath $k)){ $b=$k; break } }; if($b){ break } } }`,
  `if(-not $b){ Add-Type -AssemblyName System.Windows.Forms; $ans=[System.Windows.Forms.MessageBox]::Show('Microsoft Edge or Google Chrome was not found, so PlotStudio cannot open in its own app window. Install Edge or Chrome and run this setup again.'+[char]10+[char]10+'Click Yes to create a shortcut that opens PlotStudio in your default browser instead.','PlotStudio','YesNo','Warning'); if($ans -ne 'Yes'){ throw 'Setup stopped: install Microsoft Edge or Google Chrome, then run this setup again.' } }`,
  `$ico=Join-Path $d 'PlotStudio.ico'; $pb=[Convert]::FromBase64String('${icon(256).split(',')[1]}'); $ms=New-Object IO.MemoryStream; $bw=New-Object IO.BinaryWriter $ms; $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]1); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$pb.Length); $bw.Write([uint32]22); $bw.Write($pb); $bw.Flush(); [IO.File]::WriteAllBytes($ico,$ms.ToArray())`,
  `$w=New-Object -ComObject WScript.Shell`,
  `foreach($p in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ try{ $l=$w.CreateShortcut((Join-Path $p 'PlotStudio.lnk')); if($b){$l.TargetPath=$b; $l.Arguments='--app="'+$u+'"'}else{$l.TargetPath=$f}; $l.IconLocation=$ico; $l.Save() }catch{ Write-Host ('Could not create a shortcut in '+$p) } }`,
  `$un=Join-Path $d 'Uninstall.ps1'`,
  `$ut=@'`,
  `foreach($p in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ Remove-Item (Join-Path $p 'PlotStudio.lnk') -ErrorAction SilentlyContinue }`,
  `Remove-Item 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PlotStudio' -Recurse -ErrorAction SilentlyContinue`,
  `Remove-Item (Split-Path -Parent $MyInvocation.MyCommand.Path) -Recurse -Force -ErrorAction SilentlyContinue`,
  `'@`,
  `Set-Content -Path $un -Value $ut -Encoding UTF8`,
  `$k='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PlotStudio'; New-Item -Path $k -Force | Out-Null`,
  `Set-ItemProperty -Path $k -Name DisplayName -Value 'PlotStudio'; Set-ItemProperty -Path $k -Name DisplayVersion -Value ($nl+' (build '+$nv+')'); Set-ItemProperty -Path $k -Name Publisher -Value 'PlotStudio'; Set-ItemProperty -Path $k -Name InstallLocation -Value $d`,
  `Set-ItemProperty -Path $k -Name UninstallString -Value ('powershell -NoProfile -ExecutionPolicy Bypass -File "'+$un+'"')`,
  `Write-Host $act; Write-Host 'Shortcuts are on your Desktop and Start menu. Your projects and settings are kept.'`,
  `try{ Start-Process (Join-Path ([Environment]::GetFolderPath('Desktop')) 'PlotStudio.lnk') }catch{ try{ Start-Process $f }catch{} }`
 ].join('\r\n');
 const winBat=(ps,html)=>'@echo off\r\ntitle PlotStudio Setup\r\nset "PSBAT=%~f0"\r\npowershell -NoProfile -ExecutionPolicy Bypass -Command "try{$s=[IO.File]::ReadAllText($env:PSBAT,[Text.Encoding]::UTF8); iex ($s.Split([char[]]@(1),3)[1])}catch{Write-Host (\'ERROR: \'+$_.Exception.Message) -ForegroundColor Red; exit 1}"\r\nif errorlevel 1 (\r\n echo.\r\n echo Setup did not finish - see the message above.\r\n echo If PowerShell is blocked on this PC, just open PlotStudio.html in Chrome or Edge.\r\n pause\r\n exit /b 1\r\n)\r\ntimeout /t 5 >nul\r\nexit /b 0\r\n'+'\x01'+ps+'\x01'+(html||'');
 /* ---- Android install (installable desktop & web app): real manifest.json + sw.js beside the page ---- */
 const PWA_FILES=!!document.querySelector('meta[name="ps-pwa-files"]'); async function probeFile(n){if(!PWA_FILES)return false;try{const r=await fetch(n,{cache:'no-store'});if(!r.ok)return false;return !/\x3C!doctype|\x3Chtml/i.test((await r.text()).slice(0,300));}catch(e){return false;}}
 const PWA_SW=["const C='plotstudio-pwa-v1';",
  "self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./']).catch(()=>{})));});",
  "self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.indexOf('plotstudio-')===0&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});",
  "self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting();});",
  "self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;",
  "e.respondWith(fetch(r,{cache:'no-cache'}).then(x=>{if(x&&x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y));}return x;}).catch(()=>caches.match(r,{ignoreSearch:true}).then(x=>x||caches.match('./'))));});"].join('\n');
 function pwaFiles(){
  const b64=u=>Uint8Array.from(atob(u.split(',')[1]),c=>c.charCodeAt(0));
  const man={name:NAME+' — Scientific Graphing Workbench',short_name:SHORT,description:'Scientific graphing and data analysis workbench',id:'./',start_url:'./',scope:'./',display:'standalone',background_color:'#ffffff',theme_color:THEME,
   icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};
  const rd='PlotStudio — installable app (installable desktop & web app)\n\n1. Put manifest.json, sw.js, icon-192.png and icon-512.png in the SAME folder as your PlotStudio index.html (rename the html to index.html).\n2. Serve that folder over https (Netlify, GitHub Pages, Cloudflare Pages) — e.g. your plotstudio site.\n3. Open the site in Android Chrome, reload once, then press Download > Android (or the Install button): the install prompt opens in one tap.\n4. Updating later: just upload the new index.html. The installed app shows \"Update now\".\n';
  const f=[{n:'manifest.json',d:U8(JSON.stringify(man,null,2)),m:0o644},{n:'sw.js',d:U8(PWA_SW),m:0o644},{n:'README.txt',d:U8(rd),m:0o644}];
  try{f.splice(2,0,{n:'icon-192.png',d:b64(i192),m:0o644},{n:'icon-512.png',d:b64(i512),m:0o644});}catch(e){}
  dl(zip(f),'plotstudio-pwa-files.zip');
 }
 if(hosted&&'serviceWorker' in navigator){(async()=>{ /* page next to manifest.json + sw.js -> use them (this is what makes Chrome offer Install) */
  try{
   const mn=(await probeFile('manifest.json'))?'manifest.json':((await probeFile('manifest.webmanifest'))?'manifest.webmanifest':'');
   if(mn){head.querySelectorAll('link[rel="manifest"]').forEach(l=>l.remove());const l=document.createElement('link');l.rel='manifest';l.href=mn;head.appendChild(l);}
   if(await probeFile('sw.js'))await navigator.serviceWorker.register('sw.js');
  }catch(e){}
 })();}
 /* ===== step 245: more installers — Windows .exe (self-extracting setup), Linux .deb package and single-file .sh; macOS .app + .command and Windows .bat kept ===== */
 const STUB_B64=(window.__PS_WIN_STUBS&&window.__PS_WIN_STUBS.x64)||'';
 const STUB32_B64=(window.__PS_WIN_STUBS&&window.__PS_WIN_STUBS.x32)||''; /* 32-bit (x86) setup stub - runs on 32-bit and 64-bit Windows 7/8/10/11 */
 const b64u8=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const hint=m=>{const h=dlg.querySelector('#psInstHint'); if(h)h.textContent=m;};
 const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
 const crc32=d=>{let c=-1;for(let i=0;i<d.length;i++)c=CRCT[(c^d[i])&255]^(c>>>8);return (c^-1)>>>0;};
 /* the installers carry a copy of PlotStudio itself, so when the page is opened from disk (browsers cannot read their own file) ask for it once */
 async function needFile(){
  hint('Choose the PlotStudio .html file you opened (the installer carries its own copy of it)…');
  let t=''; try{const f=await Promise.race([pick(),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),120000))]); t=await f.text();}catch(e){}
  if(!sniff(t))throw new Error('this installer must contain PlotStudio, so choose the PlotStudio .html file when the file window opens (a page opened from a folder cannot read itself). Or open PlotStudio from a web address and press the button again.');
  srcCache=t; return t;
 }
 const mkIco=png=>{const h=new Uint8Array(22+png.length),v=new DataView(h.buffer);v.setUint16(2,1,true);v.setUint16(4,1,true);v.setUint16(10,1,true);v.setUint16(12,32,true);v.setUint32(14,png.length,true);v.setUint32(18,22,true);h.set(png,22);return h;};
 /* ---- minimal tar + gzip + ar writers (a .deb is an ar archive of two gzipped tars) ---- */
 function tar(entries){
  const mt=Math.floor(Date.now()/1000), out=[];
  const oct=(v,len)=>v.toString(8).padStart(len-1,'0')+'\0';
  entries.forEach(e=>{
   const d=e.d||new Uint8Array(0), h=new Uint8Array(512), put=(s,o,l)=>{h.set(U8(s).subarray(0,l),o);};
   put(e.n,0,100); put(oct(e.m,8),100,8); put(oct(0,8),108,8); put(oct(0,8),116,8); put(oct(d.length,12),124,12); put(oct(mt,12),136,12);
   h.fill(32,148,156); h[156]=(e.t||'0').charCodeAt(0); if(e.l)put(e.l,157,100);
   put('ustar\0',257,6); put('00',263,2); put('root',265,32); put('root',297,32); put(oct(0,8),329,8); put(oct(0,8),337,8);
   let s=0; for(let i=0;i<512;i++)s+=h[i]; put(oct(s,7),148,7); h[155]=32;
   out.push(h); if(d.length){out.push(d); const p=(512-d.length%512)%512; if(p)out.push(new Uint8Array(p));}
  });
  out.push(new Uint8Array(1024));
  return new Blob(out);
 }
 function gzStore(u8){
  const n=u8.length, nb=Math.max(1,Math.ceil(n/65535)), out=new Uint8Array(10+n+nb*5+8); out.set([0x1f,0x8b,8,0,0,0,0,0,0,255]);
  let p=10,o=0; for(let b=0;b<nb;b++){const len=Math.min(65535,n-o); out[p++]=b===nb-1?1:0; out[p++]=len&255; out[p++]=len>>8; out[p++]=(~len)&255; out[p++]=((~len)>>8)&255; out.set(u8.subarray(o,o+len),p); p+=len; o+=len;}
  const v=new DataView(out.buffer); v.setUint32(p,crc32(u8),true); v.setUint32(p+4,n>>>0,true); return out;
 }
 async function gz(blob){
  try{ if(typeof CompressionStream==='function'&&blob.stream)return new Uint8Array(await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }catch(e){}
  return gzStore(new Uint8Array(await blob.arrayBuffer()));
 }
 function ar(files){
  const parts=[U8('!<arch>\n')], mt=String(Math.floor(Date.now()/1000));
  files.forEach(f=>{ parts.push(U8(f.n.padEnd(16)+mt.padEnd(12)+'0'.padEnd(6)+'0'.padEnd(6)+'100644'.padEnd(8)+String(f.d.length).padEnd(10)+'`\n')); parts.push(f.d); if(f.d.length%2)parts.push(U8('\n')); });
  return new Blob(parts);
 }
 const SH_DEB='#!/bin/bash\nSRC=/opt/plotstudio/PlotStudio.html\nD="$HOME/PlotStudio"; H="$D/PlotStudio.html"\n'+SH_FUNCS+
`NV=$(num "$(ver "$SRC")"); OV=0
[ -f "$H" ] && OV=$(num "$(ver "$H")")
mkdir -p "$D" 2>/dev/null
# copy to ~/PlotStudio (a normal folder, so Snap/Flatpak browsers can read it); never replace a newer copy
if ok "$SRC" && { [ ! -f "$H" ] || [ "$NV" -gt "$OV" ] || { [ "$NV" -eq "$OV" ] && ! cmp -s "$SRC" "$H"; }; }; then
  [ -f "$H" ] && [ "$NV" -gt "$OV" ] && cp "$H" "$D/PlotStudio.previous.html"
  cp "$SRC" "$H"
fi
URL="file://$(enc "$H")?psapp=lin"
if ! ok "$H"; then echo "PlotStudio.html is missing - reinstall the plotstudio package."; exit 1; fi
`+SH_RUN.slice(SH_RUN.indexOf('PATH="$PATH:/snap/bin'));
 async function buildDeb(html,i,tag){
  const png=b64u8((icon(256)).split(',')[1]), h=U8(html), ver=APP_VERSION+'+build'+i.s;
  const desk='[Desktop Entry]\nType=Application\nName=PlotStudio\nGenericName=Graphing workbench\nComment=Scientific graphing and data analysis workbench\nExec=/opt/plotstudio/plotstudio-launch\nIcon=plotstudio\nTerminal=false\nCategories=Education;Science;Graphics;\nStartupWMClass=PlotStudio\n';
  const dirs=['./','./opt/','./opt/plotstudio/','./usr/','./usr/bin/','./usr/share/','./usr/share/applications/','./usr/share/icons/','./usr/share/icons/hicolor/','./usr/share/icons/hicolor/256x256/','./usr/share/icons/hicolor/256x256/apps/'];
  const data=tar(dirs.map(n=>({n,m:0o755,t:'5'})).concat([
   {n:'./opt/plotstudio/PlotStudio.html',d:h,m:0o644},{n:'./opt/plotstudio/plotstudio-launch',d:U8(SH_DEB),m:0o755},
   {n:'./usr/bin/plotstudio',m:0o777,t:'2',l:'/opt/plotstudio/plotstudio-launch'},
   {n:'./usr/share/applications/plotstudio.desktop',d:U8(desk),m:0o644},{n:'./usr/share/icons/hicolor/256x256/apps/plotstudio.png',d:png,m:0o644}]));
  const kb=Math.ceil((h.length+SH_DEB.length+png.length+desk.length)/1024);
  const control='Package: plotstudio\nVersion: '+ver+'\nSection: science\nPriority: optional\nArchitecture: all\nInstalled-Size: '+kb+'\nMaintainer: PlotStudio <plotstudio@localhost>\nRecommends: chromium | chromium-browser | google-chrome-stable | microsoft-edge-stable | brave-browser\nSuggests: xdg-utils\nDescription: PlotStudio scientific graphing workbench\n Offline graphing and data analysis workbench that runs from a single\n HTML file. It opens in its own application window using Chrome,\n Chromium, Edge or Brave (or your default browser).\n';
  const refresh='command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications || true\ncommand -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true\n';
  const ctl=tar([{n:'./',m:0o755,t:'5'},{n:'./control',d:U8(control),m:0o644},{n:'./postinst',d:U8('#!/bin/sh\nset -e\nchmod 755 /opt/plotstudio/plotstudio-launch\n'+refresh+'exit 0\n'),m:0o755},{n:'./postrm',d:U8('#!/bin/sh\nset -e\n'+refresh+'exit 0\n'),m:0o755}]);
  const deb=ar([{n:'debian-binary',d:U8('2.0\n')},{n:'control.tar.gz',d:await gz(ctl)},{n:'data.tar.gz',d:await gz(data)}]);
  const fn='plotstudio_'+ver+'_all.deb'; dl(new Blob([deb],{type:'application/vnd.debian.binary-package'}),fn);
  return 'Downloaded '+fn+'. Install it: double-click it (Software / Discover / GDebi) or run  sudo apt install ./'+fn+'  — then start PlotStudio from your applications menu or with the command  plotstudio. Remove with  sudo apt remove plotstudio. Your projects and settings are kept.';
 }
 function buildSh(html,i,tag){
  const b=(icon(256)).split(',')[1], fn='PlotStudio-Setup'+tag+'.sh';
  const hd='#!/bin/bash\n# PlotStudio installer (self-extracting: PlotStudio itself is attached below). Run it with:  bash '+fn+'\nT="$(mktemp -d)" || exit 1\ntrap \'rm -rf "$T"\' EXIT\n'+
   'cat > "$T/PlotStudio.sh" <<\'PS_EOF_RUN\'\n'+SH_RUN+'PS_EOF_RUN\n'+
   'cat > "$T/uninstall.sh" <<\'PS_EOF_UN\'\n'+SH_UN+'PS_EOF_UN\n'+
   'cat > "$T/install.sh" <<\'PS_EOF_INST\'\n'+SH_LIN+'PS_EOF_INST\n'+
   'base64 -d > "$T/icon.png" <<\'PS_EOF_ICON\'\n'+b+'\nPS_EOF_ICON\n'+
   'N=$(grep -a -n -m1 \'^__PLOTSTUDIO_HTML__$\' "$0" | cut -d: -f1)\nif [ -z "$N" ]; then echo "Installer data not found - download it again."; exit 1; fi\n'+
   'tail -n +$((N+1)) "$0" > "$T/PlotStudio.html"\nchmod +x "$T/PlotStudio.sh" "$T/uninstall.sh" "$T/install.sh"\nbash "$T/install.sh" "$T/PlotStudio.html"\nexit $?\n__PLOTSTUDIO_HTML__\n';
  dl(new Blob([hd,html],{type:'application/x-sh'}),fn);
  return 'Downloaded '+fn+'. Open a terminal in your Downloads folder and run:  bash '+fn+'  — it installs to ~/PlotStudio, adds an applications-menu entry, upgrades an older build in place and keeps your projects. Remove later with ~/PlotStudio/uninstall.sh';
 }
 async function buildExe(html,i,tag,x32){
  const ico=mkIco(b64u8((icon(256)).split(',')[1])), meta=U8(i.s+'|v'+i.v+'|'+i.d), h=U8(html), stub=b64u8(x32?STUB32_B64:STUB_B64);
  const tr=new Uint8Array(24); tr.set(U8('PSEXE001'),0); const v=new DataView(tr.buffer); v.setUint32(8,meta.length,true); v.setUint32(12,ico.length,true); v.setUint32(16,h.length,true);
  const fn='PlotStudio-Setup'+(x32?'-32bit':'')+tag+'.exe'; const exe=new Uint8Array(stub.length+meta.length+ico.length+h.length+tr.length); let q=0; [stub,meta,ico,h,tr].forEach(a=>{exe.set(a,q);q+=a.length;}); let cmp=null; try{ if(typeof CompressionStream==='function')cmp=new Uint8Array(await new Response(new Blob([exe]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }catch(e){cmp=null;}
  if(cmp&&cmp.length<exe.length){ /* single-file zip, deflate-compressed (~4x smaller than the stored zip) */
   const nm=U8(fn), c32=crc32(exe), now=new Date(), dt=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(), tm=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
   const lh=new DataView(new ArrayBuffer(30)); lh.setUint32(0,0x04034b50,true); lh.setUint16(4,20,true); lh.setUint16(6,0x800,true); lh.setUint16(8,8,true); lh.setUint16(10,tm,true); lh.setUint16(12,dt,true); lh.setUint32(14,c32,true); lh.setUint32(18,cmp.length,true); lh.setUint32(22,exe.length,true); lh.setUint16(26,nm.length,true);
   const ch=new DataView(new ArrayBuffer(46)); ch.setUint32(0,0x02014b50,true); ch.setUint16(4,0x031E,true); ch.setUint16(6,20,true); ch.setUint16(8,0x800,true); ch.setUint16(10,8,true); ch.setUint16(12,tm,true); ch.setUint16(14,dt,true); ch.setUint32(16,c32,true); ch.setUint32(20,cmp.length,true); ch.setUint32(24,exe.length,true); ch.setUint16(28,nm.length,true); ch.setUint32(38,(0o100755<<16)>>>0,true); ch.setUint32(42,0,true);
   const off=30+nm.length+cmp.length, en=new DataView(new ArrayBuffer(22)); en.setUint32(0,0x06054b50,true); en.setUint16(8,1,true); en.setUint16(10,1,true); en.setUint32(12,46+nm.length,true); en.setUint32(16,off,true);
   dl(new Blob([lh.buffer,nm,cmp,ch.buffer,nm,en.buffer],{type:'application/zip'}),fn.replace(/\.exe$/,'.zip'));
  } else dl(zip([{n:fn,d:exe,m:0o755}]),fn.replace(/\.exe$/,'.zip'));
  return 'Downloaded '+fn.replace(/\.exe$/,'.zip')+' — Chrome blocks bare .exe downloads, so the setup is inside this zip. Right-click → Extract All, then double-click '+fn+(x32?' (32-bit build: works on 32-bit and 64-bit Windows)':'')+'. It installs PlotStudio v'+i.v+' (or upgrades an older build in place) into your user folder, adds Desktop + Start-menu shortcuts and an entry in Windows “Installed apps”, then opens it. No admin rights needed. SmartScreen: More info → Run anyway (the file is not code-signed). If Chrome says “Suspicious download blocked”: that is Chrome’s reputation check for any unsigned program made by a web page (this one was built from your own PlotStudio file just now). Press Ctrl+J, open the ⋮ menu or arrow next to the file and choose Keep. Only do that for a file you just made yourself. If you would rather not, use the Windows .bat button, or simply open PlotStudio.html in Chrome/Edge — it works fully without installing. Click the button only once; each click makes another copy.';
 }
 async function buildApp(o,over){
  let html=over||await getHtml(); if(!html&&location.protocol!=='file:'&&!(o==='and'&&!over)){html=(await (await pick()).text()); if(!sniff(html))throw new Error('that is not the PlotStudio file'); srcCache=html;} if(!html&&(o==='winexe'||o==='winexe32'||o==='deb'||o==='sh'))html=await needFile(); const i=parseBuild(html)||BUILD, tag='-'+(i.s>=BUILD.s?APP_VERSION:'v'+i.v), verTxt=i.s+'|v'+i.v+'|'+i.d;
  if(o==='winexe')return buildExe(html,i,tag);
  if(o==='winexe32')return buildExe(html,i,tag,true);
  if(o==='deb')return await buildDeb(html,i,tag);
  if(o==='sh')return buildSh(html,i,tag);
  if(o==='win'||o==='winzip'){
   const known=localPath(), ps=psWin(i,known);
   if(o==='win'){
    dl(new Blob([winBat(ps,html)],{type:'application/octet-stream'}),'PlotStudio-Setup'+tag+'.bat');
    return 'Downloaded PlotStudio-Setup'+tag+'.bat — double-click it'+(html?'':' (keep it in your Downloads folder next to PlotStudio.html; it finds the file by itself)')+'. It installs PlotStudio v'+i.v+', or upgrades an older build in place, and adds Desktop + Start-menu shortcuts. If the browser blocks the .bat choose Keep, or use the Windows .zip button. SmartScreen: More info → Run anyway.';
   }
   const rd='PlotStudio for Windows\r\n\r\n1. Extract this whole zip (right-click -> Extract All).\r\n2. Double-click Install-PlotStudio.bat. If SmartScreen appears: More info -> Run anyway.\r\n3. PlotStudio opens in its own window; shortcuts are on your Desktop and Start menu.\r\n\r\nNo admin rights needed. Needs Windows 10/11 with Edge or Chrome (Edge is built in).\r\nIf PowerShell is blocked on your PC, simply open PlotStudio.html in Chrome or Edge.\r\n';
   const fz=[{n:'PlotStudio-Windows/Install-PlotStudio.bat',d:U8(winBat(ps,'')),m:0o644},{n:'PlotStudio-Windows/README.txt',d:U8(rd),m:0o644}];
   if(html)fz.push({n:'PlotStudio-Windows/PlotStudio.html',d:U8(html),m:0o644});
   dl(zip(fz),'PlotStudio-Windows'+tag+'.zip');
   return 'Downloaded PlotStudio-Windows'+tag+'.zip — extract it, then double-click Install-PlotStudio.bat. (Zip avoids the browser “dangerous file” block on .bat downloads.)'+(html?'':' Keep PlotStudio.html in Downloads or next to the .bat.');
  }
  if(o==='mac'){
   const known=localPath();
   if(!html){ /* page cannot read itself (file://): ask once for the file so the app carries its own copy and never has to search folders */
    try{ hint('Choose the PlotStudio .html file you opened (or Cancel to let the app find it itself)…');
     const f=await Promise.race([pick(),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),90000))]); const t=await f.text();
     if(sniff(t)){html=t;srcCache=t;}
    }catch(e){}
   }
   const bi=parseBuild(html)||i, vtx=bi.s+'|v'+bi.v+'|'+bi.d;
   const cmd=`#!/bin/bash
cd "$(dirname "$0")" || exit 1
APP="PlotStudio.app"
if [ ! -d "$APP" ]; then echo "PlotStudio.app was not found next to this file. Unzip the download first."; read -n 1 -s -r -p "Press any key to close"; exit 1; fi
DEST="/Applications"
if [ ! -w "$DEST" ]; then DEST="$HOME/Applications"; mkdir -p "$DEST"; fi
echo "Installing PlotStudio into $DEST ..."
pkill -f "PlotStudio.app/Contents/MacOS" 2>/dev/null
rm -rf "$DEST/$APP"
cp -R "$APP" "$DEST/" || { echo "Copy failed."; read -n 1 -s -r -p "Press any key to close"; exit 1; }
chmod +x "$DEST/$APP/Contents/MacOS/PlotStudio"
xattr -dr com.apple.quarantine "$DEST/$APP" 2>/dev/null
echo "Done. Opening PlotStudio ..."
open "$DEST/$APP"
sleep 2
`;
   const plist='<?xml version="1.0" encoding="UTF-8"?>\n\x3C!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleExecutable</key><string>PlotStudio</string><key>CFBundleName</key><string>PlotStudio</string><key>CFBundleDisplayName</key><string>PlotStudio</string><key>CFBundleIdentifier</key><string>app.plotstudio.local</string><key>CFBundleIconFile</key><string>PlotStudio</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleInfoDictionaryVersion</key><string>6.0</string><key>CFBundleShortVersionString</key><string>'+bi.v+'</string><key>CFBundleVersion</key><string>'+bi.s+'</string><key>NSHighResolutionCapable</key><true/><key>LSApplicationCategoryType</key><string>public.app-category.education</string><key>NSDownloadsFolderUsageDescription</key><string>PlotStudio looks for its PlotStudio.html file in Downloads.</string><key>NSDesktopFolderUsageDescription</key><string>PlotStudio looks for its PlotStudio.html file on the Desktop.</string><key>NSDocumentsFolderUsageDescription</key><string>PlotStudio looks for its PlotStudio.html file in Documents.</string><key>LSMinimumSystemVersion</key><string>10.13</string></dict></plist>\n';
   const icns=(()=>{const p=Uint8Array.from(atob(i512.split(',')[1]),c=>c.charCodeAt(0)),L=p.length+8,T=L+8,o2=new Uint8Array(T),v=new DataView(o2.buffer);o2.set([105,99,110,115]);v.setUint32(4,T);o2.set([105,99,48,57],8);v.setUint32(12,L);o2.set(p,16);return o2;})();
   const rd='PlotStudio for macOS\n\nEASIEST (never blocked by macOS): open Terminal, type  bash  then a space, drag Install-PlotStudio.command into the Terminal window, press Return.\nIt copies PlotStudio.app to Applications, removes the download block and opens it.\n\nMANUAL:\n1. Drag PlotStudio.app into Applications.\n2. First launch: right-click the app -> Open -> Open.\n   macOS 15 (Sequoia) or newer: if it is refused, open System Settings -> Privacy & Security, scroll down and click "Open Anyway".\n   Or in Terminal:  xattr -dr com.apple.quarantine /Applications/PlotStudio.app\n3. PlotStudio opens in its own window (Chrome, Edge, Brave or Chromium) or in your default browser.\n\nIf the app asks you to choose a file, select PlotStudio.html (keep it in Downloads and it is found automatically).\nUpdates: download the new build, open the app once; it upgrades the installed copy and keeps your projects.\n';
   const fm=[{n:'PlotStudio.app/Contents/Info.plist',d:U8(plist),m:0o644},{n:'PlotStudio.app/Contents/MacOS/PlotStudio',d:U8(SH_MAC),m:0o755},{n:'PlotStudio.app/Contents/Resources/PlotStudio.icns',d:icns,m:0o644},{n:'PlotStudio.app/Contents/Resources/version.txt',d:U8(vtx),m:0o644},{n:'Install-PlotStudio.command',d:U8(cmd),m:0o755},{n:'README-macOS.txt',d:U8(rd),m:0o644}];
   if(html)fm.push({n:'PlotStudio.app/Contents/Resources/PlotStudio.html',d:U8(html),m:0o644});
   if(known)fm.push({n:'PlotStudio.app/Contents/Resources/source_path.txt',d:U8(known),m:0o644});
   dl(zip(fm),'PlotStudio-macOS'+tag+'.zip');
   try{ navigator.clipboard.writeText('bash ~/Downloads/PlotStudio-macOS*/Install-PlotStudio.command').catch(function(){}); }catch(e){}
   return 'Downloaded PlotStudio-macOS'+tag+'.zip. 1) Open the zip (double-click) so it unzips in Downloads. 2) Open Terminal (Spotlight: Terminal), paste (Cmd+V) and press Return: bash ~/Downloads/PlotStudio-macOS*/Install-PlotStudio.command (already copied for you). It installs PlotStudio into Applications, clears the macOS download block and opens it. Without Terminal: drag PlotStudio.app to Applications, then right-click → Open (macOS 15+: System Settings → Privacy & Security → Open Anyway).'+(html?'':' Keep PlotStudio.html in Downloads — the app finds it, or asks you to choose it once.');
  }
  if(o==='and'&&!over){ /* Android: install desktop/web PWA — native prompt, else small PWA install-files zip */
   if(standalone()||APP)return 'PlotStudio is already installed on this device — open it from your home screen or app drawer.';
   if(deferred){
    const ev=deferred; deferred=null;
    try{ev.prompt();const c=await ev.userChoice;btn.classList.remove('on');
     if(c&&c.outcome==='accepted'){setTimeout(()=>dlg.classList.remove('on'),600);return 'Installing PlotStudio… it will appear on your home screen / app drawer.';}
     deferred=ev; return 'Install cancelled. Tap Android again whenever you want to install.';
    }catch(e){deferred=ev;}
   }
   if(hosted&&await probeFile('sw.js')&&((await probeFile('manifest.json'))||(await probeFile('manifest.webmanifest')))){
    return 'The install files are on this site, but Chrome has not shown its prompt yet. Reload this page once, then tap Android again — or use Chrome ⋮ → Install app.';
   }
   pwaFiles();
   return 'Downloaded plotstudio-pwa-files.zip. Unzip it and put manifest.json, sw.js and the two icons in the SAME folder as your PlotStudio index.html on your https site. Then open the site in Android Chrome, reload once, and tap Android again — the install prompt opens in one tap.';
  }
  if(o==='and'){ /* PWA package (used when opened from a file): versioned service worker -> installed phones show "Update now" after you re-upload */
   const b64=u=>Uint8Array.from(atob(u.split(',')[1]),c=>c.charCodeAt(0));
   let page=html.replace(/<head[^>]*>/,m=>m+'<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#3a9bbf">');
   const k=page.lastIndexOf('</body>');
   page=page.slice(0,k)+'\x3Cscript>try{if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(function(){});}catch(e){}\x3C/script>'+page.slice(k);
   const man={name:'PlotStudio — Scientific Graphing Workbench',short_name:'PlotStudio',id:'./index.html',start_url:'./index.html',scope:'./',display:'standalone',background_color:'#ffffff',theme_color:'#3a9bbf',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};
   const sw=`const V='${i.v}-${i.s}',C='plotstudio-'+V,F=['./','index.html','manifest.webmanifest','version.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.indexOf('plotstudio-')===0&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 e.respondWith(fetch(r,{cache:'no-cache'}).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y));}return x;}).catch(()=>caches.match(r).then(x=>x||caches.match('index.html'))));});
`;
   const rd='PlotStudio for Android (v'+i.v+', build '+i.s+')\nFIRST INSTALL\n1. Upload this whole folder to any free https host (Netlify Drop, GitHub Pages, Cloudflare Pages).\n2. Open the https link in Chrome on your Android phone -> menu (3 dots) -> Install app.\nUPDATING\n1. Upload the new folder over the old one on the same host (same address).\n2. Open PlotStudio on the phone. It detects the new build, shows "Update now", and reloads into it. Offline copy and your data are kept.\nWant an .apk? Paste the https link into pwabuilder.com -> Package for stores -> Android.\n';
   dl(zip([{n:'PlotStudio-Android/index.html',d:U8(page),m:0o644},{n:'PlotStudio-Android/manifest.webmanifest',d:U8(JSON.stringify(man)),m:0o644},{n:'PlotStudio-Android/sw.js',d:U8(sw),m:0o644},{n:'PlotStudio-Android/version.json',d:U8(JSON.stringify({v:i.v,s:i.s,d:i.d})),m:0o644},{n:'PlotStudio-Android/icon-192.png',d:b64(i192),m:0o644},{n:'PlotStudio-Android/icon-512.png',d:b64(i512),m:0o644},{n:'PlotStudio-Android/README.txt',d:U8(rd),m:0o644}]),'PlotStudio-Android'+tag+'.zip');
   return 'Downloaded PlotStudio-Android'+tag+'.zip. ONE-TIME SETUP: unzip it and upload everything inside the PlotStudio-Android folder to your site (replace index.html). After that, open the site in Android Chrome and tap Android here — the install prompt opens in one tap and PlotStudio is added to your home screen. Updates: upload the new folder over the old one; the app shows “Update now”.';
  }
  const png=Uint8Array.from(atob((i192||'data:image/png;base64,').split(',')[1]),c=>c.charCodeAt(0)), knownL=localPath();
  const rdL='PlotStudio for Linux\n\n1. Extract this zip.\n2. In a terminal inside the folder run:  bash install.sh\n   (or right-click install.sh -> Run as program, if your file manager offers it)\n3. Start PlotStudio from your applications menu, or run ~/PlotStudio/PlotStudio.sh\n\nIt installs to ~/PlotStudio (a normal folder, so Snap/Flatpak browsers can read it).\nIt opens in a Chrome/Chromium/Edge/Brave app window, otherwise in your default browser.\nIf PlotStudio.html is not in this folder, install.sh looks in Downloads/Desktop/Documents or opens a file chooser.\nRemove later with ~/PlotStudio/uninstall.sh\n';
  const fl=[{n:'PlotStudio-Linux/PlotStudio.sh',d:U8(SH_RUN),m:0o755},{n:'PlotStudio-Linux/install.sh',d:U8(SH_LIN),m:0o755},{n:'PlotStudio-Linux/uninstall.sh',d:U8(SH_UN),m:0o755},{n:'PlotStudio-Linux/version.txt',d:U8(verTxt),m:0o644},{n:'PlotStudio-Linux/icon.png',d:png,m:0o644},{n:'PlotStudio-Linux/README.txt',d:U8(rdL),m:0o644}];
  if(html)fl.push({n:'PlotStudio-Linux/PlotStudio.html',d:U8(html),m:0o644});
  if(knownL)fl.push({n:'PlotStudio-Linux/source_path.txt',d:U8(knownL),m:0o644});
  dl(zip(fl),'PlotStudio-Linux'+tag+'.zip');
  return 'Downloaded PlotStudio-Linux'+tag+'.zip — unzip and run: bash install.sh (installs to ~/PlotStudio and adds an applications-menu entry; upgrades in place and keeps your projects).'+(html?'':' Keep PlotStudio.html in Downloads, or the installer opens a file chooser.');
 }

 function dl(blob,name){ if(window.psSave) return window.psSave(blob,name); const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},60000);}
 const open=()=>{dlg.classList.remove('on');};
 btn.hidden=true;
 dlg.hidden=true;
 dlg.addEventListener('mousedown',e=>{if(e.target===dlg)dlg.classList.remove('on');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')dlg.classList.remove('on');});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;});
 window.addEventListener('appinstalled',()=>{deferred=null;btn.classList.remove('on');});
 /* step 203: installed web app (PWA) update prompt + silent update-link check */
 if(hosted&&window.__sw()){
  window.__sw().getRegistration().then(reg=>{ if(!reg)return;
   const ready=w=>note('A new version of PlotStudio is ready.',[['⟳ Update now',()=>{window.__sw().addEventListener('controllerchange',()=>location.reload());w.postMessage('skip');}]]);
   if(reg.waiting&&window.__sw().controller)ready(reg.waiting);
   reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&window.__sw().controller)ready(w);});});
   const poll=()=>reg.update().catch(()=>{}); setInterval(poll,30*60*1000); document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();}); poll();
  }).catch(()=>{});
 }
 PSX.install={open,check:()=>check(false)};
 // Keep What's new in File menu while hiding Download / Install entry
 try{const f=document.getElementById('mSaveProject');if(f&&f.parentElement){const w=document.createElement('button');w.id='mWhatsNew';w.textContent='🆕 What’s new…';w.onclick=()=>window.psWhatsNew&&psWhatsNew(0);f.parentElement.appendChild(w);}}catch(e){}
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',156,'Install as an app (PWA): Install button, native install prompt, iOS/Firefox instructions, generated manifest + icons, and offline copy — all inside the single HTML file');try{PSX.bump('v94',168,'Install dialog now downloads a real desktop app (Windows installer .bat with shortcuts, macOS .app, Linux installer) instead of the raw HTML code')}catch(e){}}catch(e){}})();

/* ===== v94 step 157: Colour schemes (30+ built-in, build-your-own, per-series) + Statistics table on the graph ===== */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
 const say=m=>{ try{ setStatus(m); }catch(e){} };

 /* ---------- colour helpers ---------- */
 function normHex(h){ h=String(h||'').trim().replace(/^#/,''); if(/^[0-9a-f]{3}$/i.test(h)) h=h.split('').map(c=>c+c).join(''); return /^[0-9a-f]{6}$/i.test(h)?('#'+h.toLowerCase()):null; }
 function hex2hsl(hex){ const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b); let h=0,s=0,l=(mx+mn)/2; const d=mx-mn;
   if(d){ s=l>.5?d/(2-mx-mn):d/(mx+mn); h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?((b-r)/d+2):((r-g)/d+4); h*=60; } return [h,s*100,l*100]; }
 function hsl2hex(h,s,l){ h=((h%360)+360)%360; s=Math.max(0,Math.min(100,s))/100; l=Math.max(0,Math.min(100,l))/100; const k=n=>(n+h/30)%12, a=s*Math.min(l,1-l), f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1)));
   return '#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''); }
 function mix(a,b,t){ const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16); const c=i=>Math.round(((A>>i)&255)*(1-t)+((B>>i)&255)*t); return '#'+[16,8,0].map(i=>c(i).toString(16).padStart(2,'0')).join(''); }
 function gradient(cols,n){ if(n<=1) return [cols[0]]; const out=[]; for(let i=0;i<n;i++){ const p=i/(n-1)*(cols.length-1), k=Math.min(cols.length-2,Math.floor(p)); out.push(cols.length===1?cols[0]:mix(cols[k],cols[k+1],p-k)); } return out; }
 function harmony(kind,base,n){ const [h,s,l]=hex2hsl(base); let out=[];
   const hues={analogous:[-60,-30,0,30,60,90,120,150],complementary:[0,180],triadic:[0,120,240],tetradic:[0,90,180,270],split:[0,150,210]}[kind];
   if(kind==='mono'){ for(let i=0;i<n;i++) out.push(hsl2hex(h,s,n===1?l:22+i*(58/(n-1)))); return out; }
   if(kind==='rainbow'){ for(let i=0;i<n;i++) out.push(hsl2hex(h+i*360/n,Math.max(s,65),52)); return out; }
   if(kind==='random'){ for(let i=0;i<n;i++) out.push(hsl2hex(Math.random()*360,55+Math.random()*35,40+Math.random()*25)); return out; }
   if(!hues) return [base];
   for(let i=0;i<n;i++){ const hh=hues[i%hues.length], round=Math.floor(i/hues.length); out.push(hsl2hex(h+hh,s,Math.max(18,Math.min(80,l+(round%2?18:-14)*(1+Math.floor(round/2)*.5))))); }
   return out; }

 /* ---------- palette library ---------- */
 const LIB={
  cat10:       ['#4E79A7','#F28E2B','#E15759','#76B7B2','#59A14F','#EDC948','#B07AA1','#FF9DA7','#9C755F','#BAB0AC'],
  okabeito:    ['#E69F00','#56B4E9','#009E73','#F0E442','#0072B2','#D55E00','#CC79A7','#000000'],
  tol_bright:  ['#4477AA','#EE6677','#228833','#CCBB44','#66CCEE','#AA3377','#BBBBBB'],
  tol_muted:   ['#CC6677','#332288','#DDCC77','#117733','#88CCEE','#882255','#44AA99','#999933','#AA4499'],
  set1:        ['#E41A1C','#377EB8','#4DAF4A','#984EA3','#FF7F00','#FFFF33','#A65628','#F781BF','#999999'],
  set2:        ['#66C2A5','#FC8D62','#8DA0CB','#E78AC3','#A6D854','#FFD92F','#E5C494','#B3B3B3'],
  dark2:       ['#1B9E77','#D95F02','#7570B3','#E7298A','#66A61E','#E6AB02','#A6761D','#666666'],
  paired:      ['#A6CEE3','#1F78B4','#B2DF8A','#33A02C','#FB9A99','#E31A1C','#FDBF6F','#FF7F00','#CAB2D6','#6A3D9A'],
  pastel:      ['#FBB4AE','#B3CDE3','#CCEBC5','#DECBE4','#FED9A6','#FFFFCC','#E5D8BD','#FDDAEC'],
  matplotlib:  ['#1F77B4','#FF7F0E','#2CA02C','#D62728','#9467BD','#8C564B','#E377C2','#7F7F7F','#BCBD22','#17BECF'],
  npg:         ['#E64B35','#4DBBD5','#00A087','#3C5488','#F39B7F','#8491B4','#91D1C2','#DC0000','#7E6148','#B09C85'],
  lancet:      ['#00468B','#ED0000','#42B540','#0099B4','#925E9F','#FDAF91','#AD002A','#ADB6B6','#1B1919'],
  jco:         ['#0073C2','#EFC000','#868686','#CD534C','#7AA6DC','#003C67','#8F7700','#3B3B3B','#A73030','#4A6990'],
  nature:      ['#E64B35','#4DBBD5','#00A087','#3C5488','#F39B7F','#8491B4','#91D1C2','#DC0000'],
  science:     ['#3B4992','#EE0000','#008B45','#631879','#008280','#BB0021','#5F559B','#A20056','#808180'],
  viridis:     ['#440154','#482878','#3E4A89','#31688E','#26828E','#1F9E89','#35B779','#6DCD59','#B4DE2C','#FDE725'],
  plasma:      ['#0D0887','#47039F','#7301A8','#9C179E','#BD3786','#D8576B','#ED7953','#FA9E3B','#FDC926','#F0F921'],
  inferno:     ['#000004','#1B0C41','#4A0C6B','#781C6D','#A52C60','#CF4446','#ED6925','#FB9A06','#F7D03C','#FCFFA4'],
  turbo:       ['#30123B','#4662D7','#36AAF9','#1AE4B6','#72FE5E','#C7EF34','#FABA39','#F66B19','#CB2A04','#7A0403'],
  spectral:    ['#9E0142','#D53E4F','#F46D43','#FDAE61','#FEE08B','#E6F598','#ABDDA4','#66C2A5','#3288BD','#5E4FA2'],
  coolwarm:    ['#3B4CC0','#6788EE','#9ABBFF','#C9D7F0','#EDD1C2','#F7A889','#E26952','#B40426'],
  sunset:      ['#2D1E4F','#6B2D7B','#B33A7F','#E8575F','#F58B4C','#FBC15E','#FFEBA1'],
  ocean:       ['#03045E','#0077B6','#00B4D8','#48CAE4','#90E0EF','#ADE8F4','#CAF0F8'],
  forest:      ['#1B4332','#2D6A4F','#40916C','#52B788','#74C69D','#95D5B2','#B7E4C7'],
  autumn:      ['#7F1D1D','#B91C1C','#EA580C','#F59E0B','#FACC15','#A16207','#78350F'],
  spring:      ['#FF6F91','#FF9671','#FFC75F','#F9F871','#9BDEAC','#00C9A7','#4D8076'],
  neon:        ['#FF00E5','#00F0FF','#39FF14','#FFEE00','#FF3131','#9D00FF','#FF8A00'],
  retro:       ['#264653','#2A9D8F','#E9C46A','#F4A261','#E76F51','#6D597A','#B56576'],
  earth:       ['#5F4B32','#8B6F47','#B08D57','#C9A66B','#7A8450','#4F6F52','#3A4D39'],
  candy:       ['#FF6B6B','#FFA94D','#FFD43B','#69DB7C','#4DABF7','#9775FA','#F783AC'],
  grayscale:   ['#000000','#2B2B2B','#555555','#808080','#AAAAAA','#D0D0D0'],
  bw_pattern:  ['#000000','#666666','#BBBBBB','#333333','#999999','#DDDDDD'],
  redblue:     ['#67001F','#B2182B','#D6604D','#F4A582','#92C5DE','#4393C3','#2166AC','#053061'],
  greens:      ['#00441B','#006D2C','#238B45','#41AB5D','#74C476','#A1D99B','#C7E9C0'],
  purples:     ['#3F007D','#54278F','#6A51A3','#807DBA','#9E9AC8','#BCBDDC','#DADAEB']
 };
 const LABEL={cat10:'Categorical 10',okabeito:'Okabe–Ito (colour-blind safe)',tol_bright:'Tol Bright (colour-blind safe)',tol_muted:'Tol Muted (colour-blind safe)',set1:'ColorBrewer Set1',set2:'ColorBrewer Set2',dark2:'ColorBrewer Dark2',paired:'ColorBrewer Paired',pastel:'Pastel',matplotlib:'Matplotlib default',npg:'Nature (NPG)',lancet:'Lancet',jco:'JCO',nature:'Nature journal',science:'Science',viridis:'Viridis',plasma:'Plasma',inferno:'Inferno',turbo:'Turbo',spectral:'Spectral',coolwarm:'Cool–Warm',sunset:'Sunset',ocean:'Ocean',forest:'Forest',autumn:'Autumn',spring:'Spring',neon:'Neon',retro:'Retro',earth:'Earth tones',candy:'Candy',grayscale:'Grayscale',bw_pattern:'B&W print',redblue:'Red–Blue',greens:'Greens',purples:'Purples'};
 Object.keys(LIB).forEach(k=>{ PALETTES['lib:'+k]=LIB[k].map(c=>c.toLowerCase()); });

 /* never crash if a palette name is missing (e.g. a custom palette from another device) */
 try{ currentColors=function(){ return PALETTES[currentPalette]||PALETTES.classic; }; }catch(e){}

 /* ---------- palette <select> : add groups + live swatch strip ---------- */
 const sel=$('paletteSelect');
 const strip=document.createElement('span'); strip.id='psPalStrip'; strip.style.cssText='display:inline-flex;gap:1px;margin-left:4px;vertical-align:middle;padding:1px;border:1px solid #9994;border-radius:3px';
 function drawStrip(){ const cols=(PALETTES[sel.value]||PALETTES.classic).slice(0,8); strip.innerHTML=cols.map(c=>'<i style="display:inline-block;width:6px;height:12px;background:'+c+'"></i>').join(''); }
 let gLib=null,gMine=null;
 function buildOptions(){
   if(gLib) gLib.remove(); if(gMine) gMine.remove();
   gLib=document.createElement('optgroup'); gLib.label='More palettes';
   Object.keys(LIB).forEach(k=>{ const o=document.createElement('option'); o.value='lib:'+k; o.textContent=LABEL[k]||k; gLib.appendChild(o); });
   sel.appendChild(gLib);
   const mine=Object.keys(PALETTES).filter(k=>k.indexOf('my:')===0&&k!=='my:__preview');
   if(mine.length){ gMine=document.createElement('optgroup'); gMine.label='My palettes';
     mine.forEach(k=>{ const o=document.createElement('option'); o.value=k; o.textContent='★ '+k.slice(3); gMine.appendChild(o); }); sel.insertBefore(gMine,gLib); }
 }
 buildOptions();
 sel.addEventListener('change',drawStrip);
 sel.parentElement.appendChild(strip);
 const btnCol=document.createElement('button'); btnCol.className='btn'; btnCol.id='psColourBtn'; btnCol.textContent='🎨 Colors'; btnCol.title='Build your own colour combination'; btnCol.style.marginLeft='4px';
 sel.parentElement.appendChild(btnCol);
 const btnStat=document.createElement('button'); btnStat.className='btn'; btnStat.id='psStatTblBtn'; btnStat.textContent='Σ Stats'; btnStat.title='Add a statistics table to the graph';
 sel.parentElement.parentElement.insertBefore((()=>{ const g=document.createElement('div'); g.className='grp'; g.appendChild(btnStat); return g; })(), sel.parentElement.nextSibling);
 drawStrip();

 function applyPalette(key){
   if(!PALETTES[key]) return;
   currentPalette=key;
   if(![...sel.options].some(o=>o.value===key)) buildOptions();
   sel.value=key; drawStrip();
   try{ const g=window.graphs[window.activeGraphIdx]; if(g) g.palette=key; }catch(e){}
   plotGraph();
 }
 /* persist user palettes */
 const KEY='ps:customPalettes';
 function loadMine(){ try{ Promise.resolve(storeGet(KEY)).then(v=>{ if(!v) return; try{ const o=JSON.parse(v); Object.keys(o).forEach(n=>{ PALETTES['my:'+n]=o[n]; }); buildOptions(); drawStrip(); }catch(e){} }).catch(()=>{}); }catch(e){} }
 function saveMine(){ const o={}; Object.keys(PALETTES).filter(k=>k.indexOf('my:')===0&&k!=='my:__preview').forEach(k=>o[k.slice(3)]=PALETTES[k]); try{ storeSet(KEY,JSON.stringify(o)); }catch(e){} }
 loadMine();

 /* ---------- colour builder dialog ---------- */
 function seriesNames(){ try{ return getSelectedYCols().map(ci=>columns[ci].name||columns[ci].longName||('Col '+(ci+1))); }catch(e){ return []; } }
 function openBuilder(){
   const names=seriesNames();
   const cur=(PALETTES[currentPalette]||PALETTES.classic).slice();
   const S={name:currentPalette.indexOf('my:')===0?currentPalette.slice(3):'My palette',cols:cur.map(c=>normHex(c)||'#888888')};
   while(S.cols.length<Math.max(names.length,2)) S.cols.push(hsl2hex(Math.random()*360,60,50));
   const libOpts='<option value="">— start from —</option>'+['classic','cool','warm','mono','vivid','black'].map(k=>'<option value="'+k+'">'+k+'</option>').join('')+Object.keys(LIB).map(k=>'<option value="lib:'+k+'">'+esc(LABEL[k])+'</option>').join('')+Object.keys(PALETTES).filter(k=>k.indexOf('my:')===0).map(k=>'<option value="'+esc(k)+'">★ '+esc(k.slice(3))+'</option>').join('');
   const html='<div id="pcWrap" style="min-width:260px;max-width:100%">'+
    '<label>Name<br><input class="num" id="pcName" style="width:100%" value="'+esc(S.name)+'"></label>'+
    '<div class="small" style="margin:6px 0 2px">Colour order = series order. Tap a swatch to pick, or type a hex code.</div>'+
    '<div id="pcSlots" style="max-height:200px;overflow:auto;border:1px solid #9995;border-radius:5px;padding:4px"></div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0"><button class="btn" id="pcAdd">＋ Add colour</button><button class="btn" id="pcRev">⇄ Reverse</button><button class="btn" id="pcShuf">🔀 Shuffle</button><select id="pcFrom" style="max-width:150px">'+libOpts+'</select></div>'+
    '<div style="border:1px solid #9995;border-radius:5px;padding:6px;margin-bottom:6px"><b class="small">Generate from a base colour</b><div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-top:4px">'+
    '<input type="color" id="pcBase" value="'+S.cols[0]+'" style="width:36px;height:26px;padding:0">'+
    '<select id="pcKind"><option value="analogous">Analogous</option><option value="complementary">Complementary</option><option value="triadic">Triadic</option><option value="tetradic">Tetradic</option><option value="split">Split-complementary</option><option value="mono">Monochrome shades</option><option value="rainbow">Rainbow</option><option value="gradient">Gradient (first → last colour)</option><option value="random">Random</option></select>'+
    '<input class="num" id="pcN" type="number" min="2" max="20" value="'+Math.max(S.cols.length,6)+'" style="width:52px" title="How many colours"><button class="btn" id="pcGen">Generate</button></div></div>'+
    '<div id="pcPrev" style="height:22px;display:flex;border:1px solid #9995;border-radius:4px;overflow:hidden"></div>'+
    '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="pcTry">👁 Preview on graph</button><button class="btn" id="pcDel" style="display:'+(currentPalette.indexOf('my:')===0?'inline-block':'none')+'">🗑 Delete this palette</button></div>'+
    '<div class="small" style="margin-top:6px">OK saves it under “My palettes” and applies it.</div></div>';
   showPrompt('Colour combination',html,()=>{
     const name=($('pcName').value||'').trim()||'My palette'; const key='my:'+name.replace(/[:]/g,'-');
     delete PALETTES['my:__preview']; PALETTES[key]=S.cols.slice(); saveMine(); applyPalette(key); say('Colour scheme “'+name+'” applied ('+S.cols.length+' colours).');
   });
   const slots=$('pcSlots'), prev=$('pcPrev');
   function render(){
     slots.innerHTML=S.cols.map((c,i)=>'<div style="display:flex;align-items:center;gap:4px;margin:2px 0">'+
       '<span style="width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px" title="'+esc(names[i]||'')+'">'+(i+1)+'. '+esc(names[i]||'Series '+(i+1))+'</span>'+
       '<input type="color" data-i="'+i+'" data-k="c" value="'+c+'" style="width:34px;height:26px;padding:0">'+
       '<input class="num" data-i="'+i+'" data-k="t" value="'+c+'" style="width:76px" maxlength="7">'+
       '<button class="btn" data-i="'+i+'" data-k="u" style="padding:0 5px">↑</button><button class="btn" data-i="'+i+'" data-k="d" style="padding:0 5px">↓</button>'+
       '<button class="btn" data-i="'+i+'" data-k="x" style="padding:0 5px"'+(S.cols.length<=1?' disabled':'')+'>✕</button></div>').join('');
     prev.innerHTML=S.cols.map(c=>'<i style="flex:1;background:'+c+'"></i>').join('');
   }
   function swap(i,j){ if(j<0||j>=S.cols.length) return; const t=S.cols[i]; S.cols[i]=S.cols[j]; S.cols[j]=t; }
   slots.addEventListener('input',e=>{ const t=e.target,i=+t.dataset.i; if(t.dataset.k==='c'){ S.cols[i]=t.value; const tx=slots.querySelector('input[data-k="t"][data-i="'+i+'"]'); if(tx) tx.value=t.value; prev.innerHTML=S.cols.map(c=>'<i style="flex:1;background:'+c+'"></i>').join(''); }
     else if(t.dataset.k==='t'){ const h=normHex(t.value); if(h){ S.cols[i]=h; const cp=slots.querySelector('input[data-k="c"][data-i="'+i+'"]'); if(cp) cp.value=h; prev.innerHTML=S.cols.map(c=>'<i style="flex:1;background:'+c+'"></i>').join(''); } } });
   slots.addEventListener('click',e=>{ const t=e.target.closest('button'); if(!t) return; const i=+t.dataset.i,k=t.dataset.k;
     if(k==='u') swap(i,i-1); else if(k==='d') swap(i,i+1); else if(k==='x'&&S.cols.length>1) S.cols.splice(i,1); else return; render(); });
   $('pcAdd').onclick=()=>{ const last=S.cols[S.cols.length-1]; const [h,s,l]=hex2hsl(last); S.cols.push(hsl2hex(h+47,Math.max(s,50),Math.min(60,Math.max(40,l)))); render(); slots.scrollTop=slots.scrollHeight; };
   $('pcRev').onclick=()=>{ S.cols.reverse(); render(); };
   $('pcShuf').onclick=()=>{ for(let i=S.cols.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [S.cols[i],S.cols[j]]=[S.cols[j],S.cols[i]]; } render(); };
   $('pcFrom').onchange=e=>{ const p=PALETTES[e.target.value]; if(p){ S.cols=p.map(c=>normHex(c)||'#888888'); $('pcN').value=S.cols.length; render(); } };
   $('pcGen').onclick=()=>{ const kind=$('pcKind').value, n=Math.max(2,Math.min(20,+$('pcN').value||6)), base=$('pcBase').value;
     if(kind==='gradient'){ const a=S.cols[0],b=S.cols[S.cols.length-1]; S.cols=gradient([a,b],n); } else S.cols=harmony(kind,base,n); render(); };
   $('pcTry').onclick=()=>{ PALETTES['my:__preview']=S.cols.slice(); currentPalette='my:__preview'; plotGraph(); };
   $('pcDel').onclick=()=>{ const k='my:'+($('pcName').value||'').trim(); if(PALETTES[k]){ delete PALETTES[k]; saveMine(); currentPalette='classic'; sel.value='classic'; buildOptions(); drawStrip(); plotGraph(); $('promptModal').classList.remove('show'); say('Palette deleted.'); } };
   render();
 }
 btnCol.onclick=openBuilder;
 /* if the user cancels after “Preview”, drop the temporary palette */
 $('promptCancel').addEventListener('click',()=>{ if(currentPalette==='my:__preview'){ currentPalette=sel.value&&sel.value!=='my:__preview'?sel.value:'classic'; delete PALETTES['my:__preview']; plotGraph(); } });
 $('closePrompt').addEventListener('click',()=>$('promptCancel').click());

 /* ---------- statistics table ---------- */
 const STAT_DEFS=[['n','N'],['mean','Mean'],['sd','SD'],['sem','SEM'],['min','Min'],['q1','Q1'],['median','Median'],['q3','Q3'],['max','Max'],['sum','Sum'],['range','Range'],['var','Variance'],['cv','CV %'],['skew','Skewness'],['kurt','Kurtosis'],['ci95','95% CI (±)']];
 const T975=[0,12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.160,2.145,2.131,2.120,2.110,2.101,2.093,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.048,2.045,2.042];
 function quant(s,p){ const n=s.length; if(n===1) return s[0]; const h=(n-1)*p, lo=Math.floor(h), hi=Math.ceil(h); return s[lo]+(s[hi]-s[lo])*(h-lo); }
 function computeStats(v){
   const n=v.length; if(!n) return null; const s=v.slice().sort((a,b)=>a-b), sum=v.reduce((a,b)=>a+b,0), mean=sum/n;
   let m2=0,m3=0,m4=0; v.forEach(x=>{ const d=x-mean; m2+=d*d; m3+=d*d*d; m4+=d*d*d*d; });
   const variance=n>1?m2/(n-1):NaN, sd=Math.sqrt(variance), sem=sd/Math.sqrt(n), pm2=m2/n;
   const skew=(n>2&&pm2>0)?(m3/n)/Math.pow(pm2,1.5)*Math.sqrt(n*(n-1))/(n-2):NaN;
   const kurt=(n>3&&pm2>0)?((n-1)/((n-2)*(n-3)))*((n+1)*((m4/n)/(pm2*pm2)-3)+6):NaN;
   const t=n>1?(n-1<=30?T975[n-1]:1.96):NaN;
   return {n,mean,sd,sem,min:s[0],q1:quant(s,.25),median:quant(s,.5),q3:quant(s,.75),max:s[n-1],sum,range:s[n-1]-s[0],var:variance,cv:mean?sd/Math.abs(mean)*100:NaN,skew,kurt,ci95:t*sem};
 }
 function yValues(ds){ const out=[]; (ds.data||[]).forEach(d=>{ let y=(d&&typeof d==='object'&&!Array.isArray(d))?d.y:(Array.isArray(d)?NaN:d); y=typeof y==='string'?parseFloat(y):y; if(typeof y==='number'&&isFinite(y)) out.push(y); }); return out; }
 const HELPER=/^(fit|best fit|regression|trend|baseline|peak|residual|smooth|min.?max|median|mean|std|error)/i;
 function eligible(c){ const res=[]; (c.data.datasets||[]).forEach((ds,i)=>{ if(!c.isDatasetVisible(i)) return; const v=yValues(ds); if(!v.length) return; res.push({i,label:String(ds.label||('Series '+(i+1))),v,color:(typeof ds.borderColor==='string'?ds.borderColor:typeof ds.backgroundColor==='string'?ds.backgroundColor:'#888'),ds}); }); return res; }
 function defCfg(){ return {on:false,stats:['n','mean','sd','sem','min','median','max'],pos:'tr',free:false,fx:0.7,fy:0.08,layout:'cols',dec:3,font:11,bg:0.92,border:true,swatch:true,title:'Statistics',dx:0,dy:0,exclude:{}}; }
 function getCfg(){ try{ const g=window.graphs[window.activeGraphIdx]; return g&&g.statTable||null; }catch(e){ return null; } }
 function setCfg(cfg){ try{ window.graphs[window.activeGraphIdx].statTable=cfg; }catch(e){} }
 function fmtNum(v,dec,isInt){ if(typeof v!=='number'||!isFinite(v)) return '—'; if(isInt) return String(v); const a=Math.abs(v); if(a!==0&&(a>=1e7||a<Math.pow(10,-Math.min(dec,6)-1))) return v.toExponential(Math.max(1,dec-1)); return v.toFixed(dec); }
 function build(c,cfg){
   const list=eligible(c).filter(r=>!cfg.exclude[r.label]); if(!list.length) return null;
   const defs=STAT_DEFS.filter(d=>cfg.stats.indexOf(d[0])>=0); if(!defs.length) return null;
   const rows=list.map(r=>({label:r.label,color:r.color,st:computeStats(r.v)}));
   let head,body;
   if(cfg.layout==='rows'){ head=['Series'].concat(defs.map(d=>d[1])); body=rows.map(r=>[{t:r.label,color:r.color}].concat(defs.map(d=>({t:fmtNum(r.st[d[0]],cfg.dec,d[0]==='n')})))); }
   else { head=['Statistic'].concat(rows.map(r=>({t:r.label,color:r.color}))); body=defs.map(d=>[{t:d[1]}].concat(rows.map(r=>({t:fmtNum(r.st[d[0]],cfg.dec,d[0]==='n')})))); }
   return {head,body,rows,defs};
 }
 function trunc(s,n){ s=String(s); return s.length>n?s.slice(0,n-1)+'…':s; }
 function measure(c,cfg){
   const T=build(c,cfg); if(!T) return null; const ctx=c.ctx, fs=cfg.font, pad=5, rh=Math.round(fs*1.45), sw=cfg.swatch?fs+3:0;
   const all=[T.head.map(h=>typeof h==='string'?{t:h}:h)].concat(T.body); const nc=all[0].length, cw=new Array(nc).fill(0);
   ctx.save(); all.forEach((r,ri)=>{ ctx.font=(ri===0?'bold ':'')+fs+'px sans-serif'; r.forEach((cell,ci)=>{ const txt=trunc(cell.t,18); const w=ctx.measureText(txt).width+(cell.color&&cfg.swatch?sw:0); if(w>cw[ci]) cw[ci]=w; }); });
   ctx.font='bold '+fs+'px sans-serif'; const tw=cfg.title?ctx.measureText(cfg.title).width:0; ctx.restore();
   const gap=12; let w=cw.reduce((a,b)=>a+b,0)+gap*(nc-1)+pad*2; w=Math.max(w,tw+pad*2);
   const th=cfg.title?rh:0; const h=th+rh*all.length+pad*2-2;
   return {T,all,cw,w,h,th,rh,pad,gap,fs,sw};
 }
 const plugin={id:'psStatTable',
   beforeLayout(c){ if(c.canvas.id!=='mainChart') return; try{
       const cfg=getCfg(), cfgOpts=c.config&&c.config.options; if(!cfgOpts) return;
       const lay=(cfgOpts.layout && typeof cfgOpts.layout==='object' && cfgOpts.layout.top===undefined && !(cfgOpts.layout._scopes)) ? cfgOpts.layout : (cfgOpts.layout={});
       const cur=lay.padding;
       let p=(typeof cur==='number') ? {top:cur,left:cur,right:cur,bottom:cur}
         : { top:(cur&&Number.isFinite(+cur.top))?+cur.top:0, left:(cur&&Number.isFinite(+cur.left))?+cur.left:0, right:(cur&&Number.isFinite(+cur.right))?+cur.right:0, bottom:(cur&&Number.isFinite(+cur.bottom))?+cur.bottom:0 };
       if(c.$psPadBase===undefined) c.$psPadBase=p.bottom||0;
       let extra=0; if(cfg&&cfg.on&&cfg.pos==='below'&&!cfg.free){ const m=measure(c,cfg); if(m) extra=m.h+16; }
       p.bottom=c.$psPadBase+extra; lay.padding=p; }catch(e){} },
   afterDraw(c){ if(c.canvas.id!=='mainChart'||!c.chartArea) return; const cfg=getCfg(); if(!cfg||!cfg.on) return;
     let m; try{ m=measure(c,cfg); }catch(e){ return; } if(!m) return; const a=c.chartArea, ctx=c.ctx, M=6; let x,y;
     const W=c.width,H=c.height;
     if(cfg.free){ x=Math.max(0,Math.min(1,cfg.fx))*(W-m.w); y=Math.max(0,Math.min(1,cfg.fy))*(H-m.h); }
     else{ switch(cfg.pos){ case 'tl': x=a.left+M; y=a.top+M; break; case 'tc': x=(a.left+a.right-m.w)/2; y=a.top+M; break; case 'ml': x=a.left+M; y=(a.top+a.bottom-m.h)/2; break; case 'mc': x=(a.left+a.right-m.w)/2; y=(a.top+a.bottom-m.h)/2; break; case 'mr': x=a.right-m.w-M; y=(a.top+a.bottom-m.h)/2; break; case 'bl': x=a.left+M; y=a.bottom-m.h-M; break; case 'bc': x=(a.left+a.right-m.w)/2; y=a.bottom-m.h-M; break; case 'br': x=a.right-m.w-M; y=a.bottom-m.h-M; break; case 'below': x=(W-m.w)/2; y=H-m.h-6; break; default: x=a.right-m.w-M; y=a.top+M; }
       x+=cfg.dx||0; y+=cfg.dy||0; if(cfg.pos!=='below'){ x=Math.max(2,Math.min(W-m.w-2,x)); y=Math.max(2,Math.min(H-m.h-2,y)); } }
     c._psStatBox={x,y,w:m.w,h:m.h};
     const _stDk=(document.documentElement.dataset.theme==='dark')&&!(c&&c._psExportBg&&/^#f|^white/i.test(c._psExportBg));
     const _stBg=_stDk?('rgba(24,30,39,'+cfg.bg+')'):('rgba(255,255,255,'+cfg.bg+')');
     const _stBd=_stDk?'#475569':'#333';
     const _stInk=_stDk?'#e2e8f0':'#111';
     ctx.save(); ctx.fillStyle=_stBg; ctx.fillRect(x,y,m.w,m.h); if(cfg.border){ ctx.strokeStyle=_stBd; ctx.lineWidth=1; ctx.strokeRect(x+.5,y+.5,m.w-1,m.h-1); }
     ctx.textBaseline='middle'; ctx.fillStyle=_stInk; let cy=y+m.pad;
     if(cfg.title){ ctx.font='bold '+m.fs+'px sans-serif'; ctx.textAlign='left'; ctx.fillText(cfg.title,x+m.pad,cy+m.rh/2); cy+=m.rh; }
     m.all.forEach((r,ri)=>{ let cx=x+m.pad; r.forEach((cell,ci)=>{ ctx.font=(ri===0?'bold ':'')+m.fs+'px sans-serif'; ctx.textAlign=ci===0?'left':'right'; let tx=ci===0?cx:cx+m.cw[ci]; const txt=trunc(cell.t,18);
         if(cell.color&&cfg.swatch){ ctx.fillStyle=cell.color; const sx=ci===0?cx:cx+m.cw[ci]-ctx.measureText(txt).width-m.sw; ctx.fillRect(sx,cy+m.rh/2-m.fs/2+1,m.fs-1,m.fs-1); ctx.fillStyle=_stInk; ctx.textAlign=ci===0?'left':'right'; if(ci===0) tx=cx+m.sw; }
         ctx.fillStyle=_stInk; ctx.fillText(txt,tx,cy+m.rh/2); cx+=m.cw[ci]+m.gap; });
       if(ri===0){ ctx.strokeStyle=_stBd; ctx.beginPath(); ctx.moveTo(x+m.pad,cy+m.rh-.5); ctx.lineTo(x+m.w-m.pad,cy+m.rh-.5); ctx.stroke(); } cy+=m.rh; });
     ctx.restore(); }};
 try{ if(window.Chart) Chart.register(plugin); else if(window.__libsReady) window.__libsReady.then(r=>{ if(r&&window.Chart) Chart.register(plugin); }); }catch(e){}

 function tsv(c,cfg){ const T=build(c,cfg); if(!T) return ''; const r=[T.head.map(h=>typeof h==='string'?h:h.t)].concat(T.body.map(b=>b.map(x=>x.t))); return r.map(x=>x.join('\t')).join('\n'); }
 function copyText(t){ try{ if(navigator.clipboard&&navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(()=>fb()); }catch(e){} fb(); function fb(){ const ta=document.createElement('textarea'); ta.value=t; ta.style.cssText='position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); }catch(e){} ta.remove(); } }

 function openStatDialog(){
   const c=window.chart||chart; if(!c||!c.data||!c.data.datasets||!c.data.datasets.length||(c.canvas&&c.canvas.id!=='mainChart')){ showNotice('Statistics table','Plot a standard graph first (▶ Plot), then add the statistics table.'); return; }
   const cfg=Object.assign(defCfg(),getCfg()||{}); cfg.exclude=Object.assign({},cfg.exclude||{}); cfg.stats=(cfg.stats||[]).slice();
   const list=eligible(c); list.forEach(r=>{ if(cfg.exclude[r.label]===undefined&&HELPER.test(r.label)) cfg.exclude[r.label]=true; });
   const chk=(id,lab,on)=>'<label style="display:inline-block;margin:2px 8px 2px 0"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'> '+lab+'</label>';
   const opt=(v,l,cur)=>'<option value="'+v+'"'+(cur===v?' selected':'')+'>'+l+'</option>';
   const html='<div style="min-width:260px;max-width:100%">'+
     chk('stOn','<b>Show statistics table on graph</b>',cfg.on||!getCfg())+
     '<div class="small" style="margin-top:8px"><b>Quick position</b> — or just drag the table on the graph</div><div id="stPad" style="display:grid;grid-template-columns:repeat(3,38px);gap:3px;margin:4px 0">'+['tl','tc','tr','ml','mc','mr','bl','bc','br'].map(k=>'<button class="btn" type="button" data-p="'+k+'" style="height:26px;padding:0">'+({tl:'↖',tc:'↑',tr:'↗',ml:'←',mc:'●',mr:'→',bl:'↙',bc:'↓',br:'↘'})[k]+'</button>').join('')+'</div>'+
     '<div class="small" style="margin-top:6px"><b>Statistics</b> <a href="#" id="stAll">all</a> · <a href="#" id="stNone">none</a> · <a href="#" id="stBasic">basic</a></div><div id="stList">'+STAT_DEFS.map(d=>chk('st_'+d[0],d[1],cfg.stats.indexOf(d[0])>=0)).join('')+'</div>'+
     '<div class="small" style="margin-top:6px"><b>Series</b></div><div id="stSer" style="max-height:90px;overflow:auto">'+list.map((r,i)=>'<label style="display:block"><input type="checkbox" data-lab="'+esc(r.label)+'"'+(cfg.exclude[r.label]?'':' checked')+'> <i style="display:inline-block;width:10px;height:10px;background:'+esc(r.color)+'"></i> '+esc(r.label)+' <span class="small">(n='+r.v.length+')</span></label>').join('')+'</div>'+
     '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px">'+
     '<label>Position<br><select id="stPos" style="width:100%">'+(()=>{ const cur=cfg.free?'free':cfg.pos; return opt('free','Free (dragged)',cur)+opt('tl','Top left',cur)+opt('tc','Top centre',cur)+opt('tr','Top right',cur)+opt('ml','Middle left',cur)+opt('mc','Centre',cur)+opt('mr','Middle right',cur)+opt('bl','Bottom left',cur)+opt('bc','Bottom centre',cur)+opt('br','Bottom right',cur)+opt('below','Below the plot',cur); })()+'</select></label>'+
     '<label>Layout<br><select id="stLay" style="width:100%">'+opt('cols','Series as columns',cfg.layout)+opt('rows','Series as rows',cfg.layout)+'</select></label>'+
     '<label>Decimals<br><input class="num" id="stDec" type="number" min="0" max="8" value="'+cfg.dec+'" style="width:100%"></label>'+
     '<label>Font size<br><input class="num" id="stFont" type="number" min="7" max="28" value="'+cfg.font+'" style="width:100%"></label>'+
     '<label>Background opacity<br><input id="stBg" type="range" min="0" max="1" step="0.05" value="'+cfg.bg+'" style="width:100%"></label>'+
     '<label>Title<br><input class="num" id="stTitle" value="'+esc(cfg.title)+'" style="width:100%"></label>'+
     '<label>Shift X (px)<br><input class="num" id="stDx" type="number" value="'+(cfg.dx||0)+'" style="width:100%"></label>'+
     '<label>Shift Y (px)<br><input class="num" id="stDy" type="number" value="'+(cfg.dy||0)+'" style="width:100%"></label></div>'+
     '<div style="margin-top:6px">'+chk('stBorder','Border',cfg.border)+chk('stSw','Colour swatches',cfg.swatch)+'</div>'+
     '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="stCopy">📋 Copy as table (TSV)</button></div></div>';
   showPrompt('Statistics table',html,()=>{
     const n={on:$('stOn').checked,stats:STAT_DEFS.map(d=>d[0]).filter(k=>$('st_'+k).checked),pos:$('stPos').value==='free'?(cfg.pos||'tr'):$('stPos').value,free:$('stPos').value==='free',fx:cfg.fx,fy:cfg.fy,layout:$('stLay').value,dec:Math.max(0,Math.min(8,+$('stDec').value||0)),font:Math.max(7,Math.min(28,+$('stFont').value||11)),bg:+$('stBg').value,border:$('stBorder').checked,swatch:$('stSw').checked,title:$('stTitle').value.trim(),dx:+$('stDx').value||0,dy:+$('stDy').value||0,exclude:{}};
     document.querySelectorAll('#stSer input[data-lab]').forEach(i=>{ if(!i.checked) n.exclude[i.dataset.lab]=true; });
     if(n.on&&!n.stats.length){ showNotice('Statistics table','Pick at least one statistic.'); return; }
     setCfg(n); plotGraph(); say(n.on?'Statistics table added to the graph.':'Statistics table hidden.');
   });
   $('stPad').onclick=e=>{ const b=e.target.closest('button[data-p]'); if(b){ $('stPos').value=b.dataset.p; $('stDx').value=0; $('stDy').value=0; } };
   const setAll=ks=>STAT_DEFS.forEach(d=>{ $('st_'+d[0]).checked=ks.indexOf(d[0])>=0; });
   $('stAll').onclick=e=>{ e.preventDefault(); setAll(STAT_DEFS.map(d=>d[0])); };
   $('stNone').onclick=e=>{ e.preventDefault(); setAll([]); };
   $('stBasic').onclick=e=>{ e.preventDefault(); setAll(['n','mean','sd','sem','min','median','max']); };
   $('stCopy').onclick=()=>{ const t=tsv(c,Object.assign({},cfg,{stats:STAT_DEFS.map(d=>d[0]).filter(k=>$('st_'+k).checked),dec:+$('stDec').value||0,exclude:(()=>{ const x={}; document.querySelectorAll('#stSer input[data-lab]').forEach(i=>{ if(!i.checked) x[i.dataset.lab]=true; }); return x; })()})); if(t){ copyText(t); say('Statistics table copied — paste it into the worksheet, documents or spreadsheets.'); } else say('Nothing to copy.'); };
 }
 btnStat.onclick=openStatDialog;

 /* ---- drag the table on the graph (mouse or touch); snaps to corners/edges when dropped near them; double-click opens the options ---- */
 (function(){
   const cv=()=>$('mainChart');
   function hit(e){ const c=window.chart||chart, cfg=getCfg(); if(!c||!cfg||!cfg.on||!c._psStatBox||!c.canvas||c.canvas.id!=='mainChart') return null; const r=c.canvas.getBoundingClientRect(); if(e.target!==c.canvas) return null;
     const px=(e.clientX-r.left)*(c.width/r.width), py=(e.clientY-r.top)*(c.height/r.height), b=c._psStatBox; return (px>=b.x&&px<=b.x+b.w&&py>=b.y&&py<=b.y+b.h)?{c,cfg,px,py,b,k:c.width/r.width}:null; }
   let D=null;
   document.addEventListener('pointerdown',e=>{ const h=hit(e); if(!h) return; e.preventDefault(); e.stopImmediatePropagation(); D={c:h.c,cfg:h.cfg,ox:h.px-h.b.x,oy:h.py-h.b.y,id:e.pointerId,moved:false};
     try{ h.c.canvas.setPointerCapture(e.pointerId); }catch(_){} h.c.canvas.style.cursor='grabbing'; },true);
   document.addEventListener('touchstart',e=>{ const t=e.touches[0]; if(t&&hit({target:e.target,clientX:t.clientX,clientY:t.clientY})) e.preventDefault(); },{capture:true,passive:false});
   document.addEventListener('pointermove',e=>{
     if(!D){ const h=hit(e); const k=cv(); if(k) k.style.cursor=h?'grab':''; if(h) e.stopImmediatePropagation(); return; }
     e.stopImmediatePropagation(); const c=D.c, r=c.canvas.getBoundingClientRect(), k=c.width/r.width, b=c._psStatBox; D.moved=true;
     const x=(e.clientX-r.left)*k-D.ox, y=(e.clientY-r.top)*k-D.oy, sw=c.width-b.w, sh=c.height-b.h;
     D.cfg.free=true; D.cfg.fx=sw>0?Math.max(0,Math.min(1,x/sw)):0; D.cfg.fy=sh>0?Math.max(0,Math.min(1,y/sh)):0; D.cfg.dx=0; D.cfg.dy=0; c.draw(); },true);
   const up=e=>{ if(!D) return; const c=D.c,cfg=D.cfg,b=c._psStatBox; c.canvas.style.cursor='';
     if(D.moved&&b&&c.chartArea){ const a=c.chartArea,M=6,S=22, W=c.width,H=c.height;
       const xs={l:a.left+M,c:(a.left+a.right-b.w)/2,r:a.right-b.w-M}, ys={t:a.top+M,m:(a.top+a.bottom-b.h)/2,b:a.bottom-b.h-M};
       let best=null,bd=1e9; [['t','l','tl'],['t','c','tc'],['t','r','tr'],['m','l','ml'],['m','c','mc'],['m','r','mr'],['b','l','bl'],['b','c','bc'],['b','r','br']].forEach(p=>{ const d=Math.hypot(b.x-xs[p[1]],b.y-ys[p[0]]); if(d<bd){ bd=d; best=p[2]; } });
       if(bd<S){ cfg.free=false; cfg.pos=best; cfg.dx=0; cfg.dy=0; try{ setStatus('Statistics table snapped to '+({tl:'top left',tc:'top centre',tr:'top right',ml:'middle left',mc:'centre',mr:'middle right',bl:'bottom left',bc:'bottom centre',br:'bottom right'})[best]+'.'); }catch(_){} }
       else { try{ setStatus('Statistics table moved — drag it anywhere; double-click for options.'); }catch(_){} }
       c.update('none'); }
     D=null; };
   document.addEventListener('pointerup',up,true); document.addEventListener('pointercancel',up,true);
   document.addEventListener('dblclick',e=>{ if(hit(e)){ e.preventDefault(); openStatDialog(); } },true);
 })();

 window.PSX=window.PSX||{}; PSX.statTable={open:openStatDialog,compute:computeStats}; PSX.colours={open:openBuilder,apply:applyPalette,library:LIB};
 try{ if(PSX.bump) PSX.bump('v94',157,'Colour schemes: 34 extra palettes (colour-blind safe, journal, sequential), build-your-own colour combination with per-series slots, harmonies, gradients and saved “My palettes”; Statistics table on the graph (16 statistics, position/layout/format options, copy as TSV)'); }catch(e){}
 try{ if(PSX.bump) PSX.bump('v94',159,'Statistics table: drag it anywhere on the graph (mouse or touch), snap to 9 positions, quick-position pad, free position remembered'); }catch(e){}
})();


/* ===== v94 step 158: Side-by-side layout — worksheet and graph visible together (draggable divider), no more full-screen table ===== */
(function(){
 'use strict';
 const wa=document.getElementById('workarea'), vs=document.getElementById('view-sheet'), vg=document.getElementById('view-graph'), tb=document.getElementById('tabbar');
 if(!wa||!vs||!vg||!tb) return;
 const st=document.createElement('style'); st.id='ps-split-css';
 st.textContent=`
 #workarea.ps-split{display:flex !important;flex-direction:row;gap:0;padding:6px !important;box-sizing:border-box;overflow:hidden;}
 #workarea.ps-split #view-sheet,#workarea.ps-split #view-graph{position:relative !important;inset:auto !important;left:auto !important;top:auto !important;
   width:auto !important;height:auto !important;min-width:0 !important;min-height:0 !important;resize:none !important;display:flex !important;flex-direction:column;
   box-shadow:0 2px 8px rgba(0,0,0,.3) !important;overflow:hidden !important;align-self:stretch;margin:0 !important;}
 #workarea.ps-split #view-sheet{flex:0 0 calc(var(--psr,50%) - 4px) !important;}
 #workarea.ps-split #view-graph{flex:1 1 0 !important;overflow:auto !important;}
 #workarea.ps-split #view-sheet.wb-min #sheetWrap{display:block !important;}
 #workarea.ps-split #graphStage{min-height:200px;}
 #psSplitBar{display:none;flex:0 0 8px;background:transparent;cursor:col-resize;touch-action:none;position:relative;z-index:6;}
 #psSplitBar::after{content:"";position:absolute;left:3px;top:calc(50% - 18px);width:2px;height:36px;background:#fff;opacity:.7;border-radius:1px;}
 #workarea.ps-split #psSplitBar{display:block;}
 #psSplitBtn{margin-left:auto;align-self:center;padding:1px 10px;font-size:11.5px;border:1px solid var(--o-line,#9aa);background:linear-gradient(#f3f5f8,#dfe4ea);cursor:pointer;color:inherit;border-radius:2px;white-space:nowrap;}
 #psSplitBtn.on{background:#3a9bbd;color:#fff;border-color:#2b7d99;}
 #tabbar{display:flex;align-items:stretch;}
 @media (max-width:860px){
   #workarea.ps-split{flex-direction:column;}
   #workarea.ps-split #view-sheet{flex:0 0 calc(var(--psr,50%) - 4px) !important;}
   #psSplitBar{cursor:row-resize;flex:0 0 8px;}
   #psSplitBar::after{left:calc(50% - 18px);top:3px;width:36px;height:2px;}
   #workarea.ps-split #view-graph{overflow:auto !important;}
   #workarea.ps-split #graphStage{min-height:220px !important;}
 }`;
 document.head.appendChild(st);

 const bar=document.createElement('div'); bar.id='psSplitBar'; bar.title='Drag to resize';
 wa.insertBefore(bar,vg);
 const btn=document.createElement('button'); btn.id='psSplitBtn'; btn.type='button'; btn.title='Show the worksheet and the graph side by side'; tb.appendChild(btn);

 const LS=(k,v)=>{ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){ return null; } };
 let ratio=parseFloat(LS('ps_split_ratio'))||50; ratio=Math.max(20,Math.min(80,ratio));
 wa.style.setProperty('--psr',ratio+'%');
 const pref=LS('ps_split');                 /* '1' | '0' | null (null = default: on for wide screens) */
 let on = pref===null ? innerWidth>860 : pref==='1';

 const refresh=()=>{ try{ if(window.chart) chart.resize(); }catch(e){} };
 function apply(){
   wa.classList.toggle('ps-split',on);
   btn.classList.toggle('on',on);
   btn.textContent=on?'⫼ Side by side: ON':'⫼ Side by side';
   if(on){ vs.classList.add('active'); vg.classList.add('active'); }
   else { const g=document.querySelector('.tab.active'); const cur=g&&g.dataset.view==='graph'?'graph':'sheet'; vs.classList.toggle('active',cur==='sheet'); vg.classList.toggle('active',cur==='graph'); }
   setTimeout(refresh,60); setTimeout(refresh,300);
 }
 /* keep both panes shown whenever something switches view */
 const orig=switchView;
 switchView=function(name){
   orig(name);
   if(on){
     const vr=document.getElementById('view-report');
     if(name==='report' && vr){ vr.classList.add('active'); vs.classList.remove('active'); vg.classList.remove('active'); }
     else { if(vr) vr.classList.remove('active'); vs.classList.add('active'); vg.classList.add('active'); setTimeout(refresh,30); }
   }
 };
 window.switchView=switchView;
 btn.onclick=()=>{ on=!on; LS('ps_split',on?'1':'0'); apply(); try{ setStatus(on?'Side-by-side layout: worksheet and graph shown together.':'Single-window layout.'); }catch(e){} };

 /* draggable divider */
 let drag=null;
 bar.addEventListener('pointerdown',e=>{ drag=true; bar.setPointerCapture(e.pointerId); e.preventDefault(); });
 bar.addEventListener('pointermove',e=>{ if(!drag) return; const r=wa.getBoundingClientRect(), vert=getComputedStyle(wa).flexDirection==='column';
   const p=vert?(e.clientY-r.top)/r.height*100:(e.clientX-r.left)/r.width*100; ratio=Math.max(20,Math.min(80,p)); wa.style.setProperty('--psr',ratio+'%'); });
 const end=()=>{ if(!drag) return; drag=null; LS('ps_split_ratio',String(Math.round(ratio*10)/10)); refresh(); };
 bar.addEventListener('pointerup',end); bar.addEventListener('pointercancel',end);
 bar.addEventListener('dblclick',()=>{ ratio=50; wa.style.setProperty('--psr','50%'); LS('ps_split_ratio','50'); refresh(); });
 window.addEventListener('resize',refresh);
 apply();
 try{ if(window.PSX&&PSX.bump) PSX.bump('v94',158,'Side-by-side layout: worksheet and graph shown together with a draggable divider (stacked on phones); toggle in the tab bar, choice remembered'); }catch(e){}
})();


/* ===== v94 step 160: Graph follows the worksheet — no stale sample curves after the worksheet is emptied; friendly "No data" state; auto-redraw when data appears/disappears ===== */
(function(){
 'use strict';
 const card=document.getElementById('chartCard')||document.getElementById('graphStage');
 if(!card) return;
 if(getComputedStyle(card).position==='static') card.style.position='relative';
 const ov=document.createElement('div'); ov.id='psNoData';
 ov.style.cssText='position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:var(--panel,#fff);color:var(--ink,#222);z-index:30;text-align:center;font:14px var(--sans,sans-serif);padding:16px';
 ov.innerHTML='<div style="font-size:34px;opacity:.55">📈</div><b>No data to plot</b><div style="font-size:12px;opacity:.8;max-width:290px">The worksheet is empty. Type, paste, import data, or load the built-in sample dataset.</div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px"><button type="button" class="btn primary" id="psNoDataSampleBtn">📊 Load Sample Dataset</button><button type="button" class="btn" id="psNoDataImportBtn">📄 Import CSV / .xlsx</button></div>';
 card.appendChild(ov);
 const smpBtn=document.getElementById('psNoDataSampleBtn'), impBtn=document.getElementById('psNoDataImportBtn');
 if(smpBtn) smpBtn.onclick=()=>{ if(typeof window.psLoadSampleDataset==='function') window.psLoadSampleDataset(); };
 if(impBtn) impBtn.onclick=()=>{ const tb=document.getElementById('tbImport'); if(tb) tb.click(); };
 const hasData=()=>{ try{ return columns.some(c=>(c.values||[]).some(v=>v!==''&&v!=null&&String(v).trim()!=='')); }catch(e){ return true; } };
 let empty=null;
 function sync(){
   const e=!hasData(); ov.style.display=e?'flex':'none';
   if(e){ try{ if(typeof destroyChart==='function') destroyChart(); }catch(_){} }
   empty=e;
 }
 const orig=plotGraph;
 plotGraph=function(){ if(!hasData()){ try{ destroyChart(); }catch(_){} sync(); try{ setStatus('Worksheet is empty — nothing to plot yet.'); }catch(_){} return; }
   ov.style.display='none'; empty=false; return orig.apply(this,arguments); };
 window.plotGraph=plotGraph;
 try{ window.PSX = window.PSX || {}; window.PSX.syncNoData = sync; }catch(_){}
 /* redraw when the worksheet switches between empty and non-empty (cell edits, clear, paste) */
 let t=null; const host=document.getElementById('sheetWrap')||document.getElementById('sheet');
 const check=()=>{ clearTimeout(t); t=setTimeout(()=>{ const e=!hasData(); if(e!==empty){ try{ const ch=window.Chart&&Chart.getChart&&Chart.getChart('mainChart'); if(!e && ch && ch.data && ch.data.datasets && ch.data.datasets.some(d=>Array.isArray(d.data)&&d.data.length)){ ov.style.display='none'; empty=false; } else { plotGraph(); } }catch(_){} } },250); };
 if(host){ host.addEventListener('change',check,true); host.addEventListener('paste',check,true); host.addEventListener('input',check,true);
    /* step 218: any import path (CSV, .xlsx, folder, URL, project load, matrix) re-renders the sheet without firing events, so also watch the sheet DOM */
    try{ new MutationObserver(check).observe(host,{childList:true,subtree:true}); }catch(_){} }
 /* initial state, and again after the sample example is auto-cleared */
 setTimeout(check,50); setTimeout(check,900); setTimeout(check,1800);
 try{ if(window.PSX&&PSX.bump) PSX.bump('v94',160,'Graph no longer shows leftover sample data when the worksheet is empty; "No data to plot" state; auto-redraw when data appears'); }catch(e){}
})();


/* ===== v94 step 161: 32 more built-in curve-fit models (polynomials, rational, exponential/growth, peaks, sigmoid/dose–response, oscillation, kinetics) with automatic starting values ===== */
(function(){
 'use strict';
 const erf=x=>{ const s=x<0?-1:1; x=Math.abs(x); const t=1/(1+0.3275911*x); return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x)); };
 function installExtraModels(){
 const sel=document.getElementById('fitType'); if(!sel||typeof window.psExtraModels!=='function'||sel.dataset.psExtra32Mounted) return false;
 sel.dataset.psExtra32Mounted='1';
 /* linear least squares: columns = array of functions of (x,y) → coefficients (normal equations, partial pivoting) */
 function lsq(rows,y){ const n=rows.length,m=rows[0].length,A=Array.from({length:m},()=>new Array(m+1).fill(0));
   for(let i=0;i<n;i++) for(let a=0;a<m;a++){ A[a][m]+=rows[i][a]*y[i]; for(let b=0;b<m;b++) A[a][b]+=rows[i][a]*rows[i][b]; }
   for(let c=0;c<m;c++){ let p=c; for(let r=c+1;r<m;r++) if(Math.abs(A[r][c])>Math.abs(A[p][c])) p=r; if(Math.abs(A[p][c])<1e-300) return null; [A[c],A[p]]=[A[p],A[c]];
     for(let r=0;r<m;r++){ if(r===c) continue; const f=A[r][c]/A[c][c]; for(let k=c;k<=m;k++) A[r][k]-=f*A[c][k]; } }
   const out=A.map((r,i)=>r[m]/r[i]); return out.every(isFinite)?out:null; }
 const G=(x,c,w)=>Math.exp(-((x-c)*(x-c))/(2*w*w));
 const pw=(x,b)=>Math.pow(Math.abs(x),b);
 /* [id, group, dropdown text, equation label, parameter names, f(p,x), guesses(ctx) -> array of start vectors] */
 const M=[];
 const add=(id,grp,txt,label,params,f,g)=>M.push({id,grp,txt,label,params,f,g});
 /* ---- Polynomials ---- */
 [3,4,5,6].forEach(d=>add('poly'+d,'Polynomials','Polynomial deg '+d,'a0 + a1·x + … + a'+d+'·x^'+d,Array.from({length:d+1},(_,i)=>'a'+i),
   (p,x)=>{ let s=0; for(let i=p.length-1;i>=0;i--) s=s*x+p[i]; return s; },
   c=>{ const r=lsq(c.xs.map(x=>Array.from({length:d+1},(_,i)=>Math.pow(x,i))),c.ys); return [r||new Array(d+1).fill(0)]; }));
 add('linorigin','Polynomials','Linear through origin (a·x)','a·x',['a'],(p,x)=>p[0]*x,c=>{ let sxy=0,sxx=0; c.xs.forEach((x,i)=>{ sxy+=x*c.ys[i]; sxx+=x*x; }); return [[sxx?sxy/sxx:1]]; });
 add('sqrtfit','Rational, power & log','Square root (a·√x + b)','a·√x + b',['a','b'],(p,x)=>p[0]*Math.sqrt(Math.max(x,0))+p[1],
   c=>{ const r=lsq(c.xs.map(x=>[Math.sqrt(Math.max(x,0)),1]),c.ys); return [r||[1,0]]; });
 add('recip','Rational, power & log','Reciprocal (a/x + b)','a/x + b',['a','b'],(p,x)=>p[0]/x+p[1],
   c=>{ const ok=c.xs.map(x=>x!==0&&isFinite(1/x)); const r=lsq(c.xs.filter((_,i)=>ok[i]).map(x=>[1/x,1]),c.ys.filter((_,i)=>ok[i])); return [r||[1,c.mn]]; });
 add('hyper','Rational, power & log','Hyperbola (a·x/(b+x) + c)','a·x/(b+x) + c',['a','b','c'],(p,x)=>p[0]*x/(p[1]+x)+p[2],c=>[[c.mx-c.mn,c.mid,c.mn],[c.mx-c.mn,c.rg/10,c.mn],[-(c.mx-c.mn),c.mid,c.mx]]);
 add('rational','Rational, power & log','Rational ((a + b·x)/(1 + c·x))','(a + b·x)/(1 + c·x)',['a','b','c'],(p,x)=>(p[0]+p[1]*x)/(1+p[2]*x),
   c=>{ const r=lsq(c.xs.map((x,i)=>[1,x,-x*c.ys[i]]),c.ys); return [r||[c.first,1,0.1],[c.first,1,0.1]]; });
 add('invlin','Rational, power & log','Inverse linear (1/(a·x + b))','1/(a·x + b)',['a','b'],(p,x)=>1/(p[0]*x+p[1]),
   c=>{ const ok=c.ys.map(y=>y!==0); const r=lsq(c.xs.filter((_,i)=>ok[i]).map(x=>[x,1]),c.ys.filter((_,i)=>ok[i]).map(y=>1/y)); return [r||[1,1]]; });
 add('power3','Rational, power & log','Power + offset (a·x^b + c)','a·|x|^b + c',['a','b','c'],(p,x)=>p[0]*pw(x,p[1])+p[2],c=>[0.5,1,2,3].map(b=>[(c.last-c.first)/(pw(c.xhi,b)-pw(c.xlo,b)||1),b,c.first-((c.last-c.first)/(pw(c.xhi,b)-pw(c.xlo,b)||1))*pw(c.xlo,b)]));
 add('lnx','Rational, power & log','Logarithmic shifted (a·ln(x + b) + c)','a·ln(x + b) + c',['a','b','c'],(p,x)=>p[0]*Math.log(x+p[1])+p[2],
   c=>{ const b=1-c.xlo, a=(c.last-c.first)/(Math.log((c.xhi+b)/(c.xlo+b))||1); return [[a,b,c.first-a*Math.log(c.xlo+b)]]; });
 add('powercut','Rational, power & log','Power law with cutoff (a·x^b·e^(−x/c))','a·|x|^b·e^(−x/c)',['a','b','c'],(p,x)=>p[0]*pw(x,p[1])*Math.exp(-x/p[2]),c=>[0.5,1,2].map(b=>[c.mx/(pw(c.xm||1,b)*Math.exp(-1)||1),b,c.rg/2]));
 /* ---- Exponential & growth ---- */
 add('expoffset','Exponential & growth','Exponential + offset (a·e^(bx) + c)','a·e^(b·x) + c',['a','b','c'],(p,x)=>p[0]*Math.exp(p[1]*x)+p[2],
   c=>[-3,-1,1,3].map(k=>{ const b=k/c.rg, d=Math.exp(b*c.xhi)-Math.exp(b*c.xlo), a=(c.last-c.first)/(d||1); return [a,b,c.first-a*Math.exp(b*c.xlo)]; }));
 add('exprise','Exponential & growth','Exponential rise to max (a·(1−e^(−x/b)) + c)','a·(1 − e^(−x/b)) + c',['a','b','c'],(p,x)=>p[0]*(1-Math.exp(-x/p[1]))+p[2],c=>[1,3,10].map(k=>[(c.last-c.first)*1.1,c.rg/k,c.first]));
 add('biexpdecay','Exponential & growth','Double exponential decay','a1·e^(−x/t1) + a2·e^(−x/t2) + y0',['a1','t1','a2','t2','y0'],(p,x)=>p[0]*Math.exp(-x/p[1])+p[2]*Math.exp(-x/p[3])+p[4],
   c=>{ const d=c.first-c.last; return [[d*0.6,c.rg/10,d*0.4,c.rg/2,c.last],[d*0.3,c.rg/20,d*0.7,c.rg,c.last],[d*0.8,c.rg/5,d*0.2,c.rg*2,c.last]]; });
 add('stretched','Exponential & growth','Stretched exponential (Kohlrausch)','a·e^(−(x/b)^c) + d',['a','b','c','d'],(p,x)=>p[0]*Math.exp(-Math.pow(Math.abs(x/p[1]),p[2]))+p[3],c=>[0.5,1,1.5].map(k=>[c.first-c.last,c.rg/3,k,c.last]));
 add('gompertz','Exponential & growth','Gompertz growth (a·e^(−b·e^(−c·x)))','a·e^(−b·e^(−c·x))',['a','b','c'],(p,x)=>p[0]*Math.exp(-p[1]*Math.exp(-p[2]*x)),c=>[2,5,10].map(k=>[c.mx*1.05,3,k/c.rg]));
 add('vonbert','Exponential & growth','Von Bertalanffy growth (a·(1−e^(−k(x−t0))))','a·(1 − e^(−k·(x−t0)))',['a','k','t0'],(p,x)=>p[0]*(1-Math.exp(-p[1]*(x-p[2]))),c=>[2,4,8].map(k=>[c.mx*1.1,k/c.rg,c.xlo-c.rg*0.05]));
 add('weibullcdf','Exponential & growth','Weibull growth (a·(1−e^(−(x/b)^c)))','a·(1 − e^(−(x/b)^c))',['a','b','c'],(p,x)=>p[0]*(1-Math.exp(-Math.pow(Math.abs(x/p[1]),p[2]))),c=>[1,2,3].map(k=>[c.mx*1.05,c.mid||1,k]));
 /* ---- Sigmoid & dose-response ---- */
 add('logistic4','Sigmoid & dose–response','Logistic with offset (y0 + A/(1+e^(−k(x−x0))))','y0 + A/(1 + e^(−k·(x−x0)))',['y0','A','x0','k'],(p,x)=>p[0]+p[1]/(1+Math.exp(-p[3]*(x-p[2]))),c=>[8,-8,3,-3].map(k=>[c.mn,c.mx-c.mn,c.mid,k/c.rg]));
 add('fourpl','Sigmoid & dose–response','4-parameter logistic (dose–response)','d + (a − d)/(1 + (x/c)^b)',['a','d','c','b'],(p,x)=>p[1]+(p[0]-p[1])/(1+Math.pow(Math.abs(x/p[2]),p[3])),c=>[1,2,-1,-2].map(b=>[c.first,c.last,c.mid||1,b]));
 add('erfsig','Sigmoid & dose–response','Error-function sigmoid (cumulative Gaussian)','y0 + (A/2)·(1 + erf((x−xc)/(w·√2)))',['y0','A','xc','w'],(p,x)=>p[0]+p[1]/2*(1+erf((x-p[2])/(p[3]*Math.SQRT2))),c=>[[c.first,c.last-c.first,c.mid,c.rg/8],[c.first,c.last-c.first,c.mid,c.rg/20]]);
 add('substinhib','Sigmoid & dose–response','Substrate inhibition (Vmax·x/(Km + x(1+x/Ki)))','Vmax·x/(Km + x·(1 + x/Ki))',['Vmax','Km','Ki'],(p,x)=>p[0]*x/(p[1]+x*(1+x/p[2])),c=>[[c.mx*2,c.rg/5,c.rg*2],[c.mx*3,c.rg/10,c.rg]]);
 /* ---- Peaks ---- */
 add('gaussoff','Peaks','Gaussian + offset','y0 + a·e^(−(x−xc)²/(2w²))',['y0','a','xc','w'],(p,x)=>p[0]+p[1]*G(x,p[2],p[3]),c=>[8,4,16].map(k=>[c.mn,c.mx-c.mn,c.xm,c.rg/k]));
 add('dgauss','Peaks','Double Gaussian (two peaks)','y0 + a1·G(x1,w1) + a2·G(x2,w2)',['y0','a1','x1','w1','a2','x2','w2'],(p,x)=>p[0]+p[1]*G(x,p[2],p[3])+p[4]*G(x,p[5],p[6]),
   c=>{ const a=(c.mx-c.mn); return [[c.mn,a,c.xlo+c.rg*0.3,c.rg/12,a*0.7,c.xlo+c.rg*0.7,c.rg/12],[c.mn,a,c.xm,c.rg/15,a*0.4,c.xm+c.rg*0.2,c.rg/10],[c.mn,a,c.xm,c.rg/15,a*0.4,c.xm-c.rg*0.2,c.rg/10]]; });
 add('lorentzoff','Peaks','Lorentzian + offset','y0 + a·w²/((x−xc)² + w²)',['y0','a','xc','w'],(p,x)=>p[0]+p[1]*p[3]*p[3]/((x-p[2])**2+p[3]*p[3]),c=>[10,20].map(k=>[c.mn,c.mx-c.mn,c.xm,c.rg/k]));
 add('dlorentz','Peaks','Double Lorentzian (two peaks)','y0 + two Lorentzians',['y0','a1','x1','w1','a2','x2','w2'],(p,x)=>p[0]+p[1]*p[3]*p[3]/((x-p[2])**2+p[3]*p[3])+p[4]*p[6]*p[6]/((x-p[5])**2+p[6]*p[6]),
   c=>{ const a=(c.mx-c.mn); return [[c.mn,a,c.xlo+c.rg*0.3,c.rg/20,a*0.7,c.xlo+c.rg*0.7,c.rg/20],[c.mn,a,c.xm,c.rg/25,a*0.4,c.xm+c.rg*0.2,c.rg/15]]; });
 add('lognormal','Peaks','Log-normal peak','a·e^(−(ln(x/b))²/(2c²))',['a','b','c'],(p,x)=>x>0&&p[1]>0?p[0]*Math.exp(-Math.pow(Math.log(x/p[1]),2)/(2*p[2]*p[2])):0,c=>[0.3,0.6,1].map(k=>[c.mx,c.xm>0?c.xm:(c.mid||1),k]));
 add('sech2','Peaks','Sech² peak (soliton)','y0 + a/cosh²((x−xc)/w)',['y0','a','xc','w'],(p,x)=>{ const u=(x-p[2])/p[3], e=Math.exp(-Math.abs(u)); return p[0]+p[1]*Math.pow(2*e/(1+e*e),2); },c=>[10,20].map(k=>[c.mn,c.mx-c.mn,c.xm,c.rg/k]));
 /* ---- Oscillation & physics ---- */
 add('dampedsine','Oscillation & physics','Damped sine (y0 + A·e^(−x/τ)·sin(2πx/T+φ))','y0 + A·e^(−x/τ)·sin(2πx/T + φ)',['y0','A','τ','T','φ'],(p,x)=>p[0]+p[1]*Math.exp(-x/p[2])*Math.sin(2*Math.PI*x/p[3]+p[4]),
   c=>{ const g=[]; [2,4,8,12].forEach(k=>[0,1.6,3.1,4.7].forEach(ph=>g.push([(c.mx+c.mn)/2,(c.mx-c.mn)/2,c.rg,c.rg/k,ph]))); return g; });
 add('arrhenius','Oscillation & physics','Arrhenius (a·e^(−b/x))','a·e^(−b/x)',['a','b'],(p,x)=>p[0]*Math.exp(-p[1]/x),
   c=>{ const ok=c.xs.map((x,i)=>x!==0&&c.ys[i]>0); const r=lsq(c.xs.filter((_,i)=>ok[i]).map(x=>[1,1/x]),c.ys.filter((_,i)=>ok[i]).map(Math.log)); return [r?[Math.exp(r[0]),-r[1]]:[c.mx,c.mid]]; });
 /* ---- plug into the existing fit engine ---- */
 const orig=window.psExtraModels;
 window.psExtraModels=function(xs,ys){
   const base=orig(xs,ys);
   try{
     const idx=xs.map((_,i)=>i).sort((a,b)=>xs[a]-xs[b]), sx=idx.map(i=>xs[i]), sy=idx.map(i=>ys[i]);
     const mn=__psMin([...ys]), mx=__psMax([...ys]), xlo=sx[0], xhi=sx[sx.length-1], rg=(xhi-xlo)||1;
     let im=0; ys.forEach((y,i)=>{ if(y>ys[im]) im=i; });
     const c={xs,ys,sx,sy,mn,mx,xlo,xhi,rg,mid:(xlo+xhi)/2,xm:xs[im],first:sy[0],last:sy[sy.length-1]};
     M.forEach(m=>{ if(base[m.id]) return;
       base[m.id]={label:m.label,params:m.params,f:m.f,
         guesses:()=>{ let g=[]; try{ g=m.g(c).filter(v=>v&&v.length===m.params.length&&v.every(isFinite)); }catch(e){} return g.length?g:[m.params.map(()=>1)]; },
         guess:()=>{ let g=[]; try{ g=m.g(c).filter(v=>v&&v.every(isFinite)); }catch(e){} return g[0]||m.params.map(()=>1); }}; });
   }catch(e){}
   return base;
 };
 /* ---- dropdown: grouped, above "Custom equation…" ---- */
 const custom=[...sel.options].find(o=>o.value==='custom');
 const groups={}; M.forEach(m=>{ (groups[m.grp]=groups[m.grp]||[]).push(m); });
 Object.keys(groups).forEach(g=>{ const og=document.createElement('optgroup'); og.label='— '+g+' —';
   groups[g].forEach(m=>{ const o=document.createElement('option'); o.value=m.id; o.textContent=m.txt; og.appendChild(o); });
   sel.insertBefore(og,custom||null); });
 try{ if(window.PSX&&PSX.bump) PSX.bump('v94',161,M.length+' more curve-fit models in the Curve Fit panel: polynomials 3–6, rational/power/log, exponential & growth, sigmoid & dose–response, peaks, oscillation & kinetics'); }catch(e){}
 return true;
 }
 if(!installExtraModels()) window.addEventListener('ps-core-ready', installExtraModels, {once:true});
})();


/* ===== v94 step 162: Real-time graph — redraws as you type/paste/delete/fill/undo/import; empty rows are skipped; points across blank rows are joined ===== */
(function(){
 'use strict';
 const blank=v=>v===undefined||v===null||String(v).trim()==='';
 function patchBuild(){
  if(typeof window.buildDatasetsForStandard!=='function' || window.buildDatasetsForStandard.__psGapPatched) return false;
  /* 1) category-axis charts: ignore rows with no data (blank rows no longer create empty slots) and connect across gaps */
  const origBuild=window.buildDatasetsForStandard;
  window.buildDatasetsForStandard=function(gtype){
   const r=origBuild(gtype);
   try{
     const ds=r.datasets, X=r.xVals; if(!ds||!X) return r;
     ds.forEach(d=>{ if(d.type==='line') d.spanGaps=true; });
     if(gtype==='scatter'||gtype==='bubble') return r;
     const n=X.length, keep=[];
     for(let i=0;i<n;i++){
       const has=!blank(X[i])||ds.some(d=>{ const v=d.data[i], y=(v&&typeof v==='object')?v.y:v; return typeof y==='number'&&isFinite(y); });
       if(has) keep.push(i);
     }
     if(keep.length&&keep.length<n){ r.xVals=keep.map(i=>X[i]); ds.forEach(d=>{ d.data=keep.map(i=>d.data[i]); }); }
   }catch(e){}
   return r;
  };
  window.buildDatasetsForStandard.__psGapPatched=true;
  return true;
 }
 if(!patchBuild()) window.addEventListener('ps-core-ready', patchBuild, {once:true});

 /* 2) live plotting */
 const tb=document.getElementById('tabbar'), host=document.getElementById('sheetWrap')||document.getElementById('sheet');
 const LS=(k,v)=>{ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){ return null; } };
 let live=LS('ps_live')!=='0';
 const btn=document.createElement('button'); btn.id='psLiveBtn'; btn.type='button'; btn.title='Redraw the graph automatically whenever the worksheet changes';
 btn.style.cssText='margin-left:auto;align-self:center;padding:1px 10px;font-size:11.5px;border:1px solid var(--o-line,#9aa);background:linear-gradient(#f3f5f8,#dfe4ea);cursor:pointer;color:inherit;border-radius:2px;white-space:nowrap;';
 const paint=()=>{ btn.textContent='⚡ Live plot: '+(live?'ON':'OFF'); btn.style.background=live?'#3a9bbd':'linear-gradient(#f3f5f8,#dfe4ea)'; btn.style.color=live?'#fff':'inherit'; };
 if(tb){ const split=document.getElementById('psSplitBtn'); if(split){ split.style.marginLeft='6px'; tb.insertBefore(btn,split); } else tb.appendChild(btn); }
 paint();

  let timer=null, lastSig=null;
  const sig=()=>{ try{ let tot=0; columns.forEach(c=>tot+=(c.values||[]).length); if(tot>150000) return null;
    let h=2166136261>>>0; const mix=x=>{x=String(x);for(let i=0;i<x.length;i++){h^=x.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}h^=31;h=Math.imul(h,16777619)>>>0;};
    columns.forEach(c=>{mix(c.name||'');mix(c.type);const v=c.values||[];h^=v.length;for(let i=0;i<v.length;i++)mix(v[i]);h^=7;});
    return h+':'+tot; }catch(e){ return null; } };

  const CUSTOM_MC_FLAGS=['_isContour','_isHeat','_isViolin','_isWater','_isPanels','_isPareto','_psk'];
  const ANALYSIS_PLUGIN_RE=/^ps(Pca|FitBands|Marginal|Peak|NL)/;
  function shouldGuardLivePlot(){
    try{
      if(window._psPauseLiveUntil && Date.now() < window._psPauseLiveUntil) return 'paused';
      if(window._psMarqueeBox || (window._psDrag && window._psDrag.active)) return 'drag';
      if(window._psTool && window._psTool !== 'pointer') return 'tool:' + window._psTool;
      if(typeof sheets!=='undefined' && typeof activeSheetIdx!=='undefined' && sheets[activeSheetIdx] && (sheets[activeSheetIdx].isMatrix || (sheets[activeSheetIdx].meta && sheets[activeSheetIdx].meta.kind==='matrix'))) return 'matrix-sheet';
      const w3=document.getElementById('canvas3dWrap');
      if(w3 && w3.classList && w3.classList.contains('active')) return '3d-view';
      const mc=document.getElementById('mainChart');
      if(mc){
        for(let i=0;i<CUSTOM_MC_FLAGS.length;i++){
          if(mc[CUSTOM_MC_FLAGS[i]]) return 'custom-canvas:' + CUSTOM_MC_FLAGS[i];
        }
      }
      const ch=(typeof chart!=='undefined' && chart) || (window.Chart && Chart.getChart && Chart.getChart('mainChart'));
      if(ch){
        if(ch._psProtected) return 'protected-chart';
        if(ch.config && Array.isArray(ch.config.plugins) && ch.config.plugins.some(p=>p && ANALYSIS_PLUGIN_RE.test(p.id||''))) return 'analysis-plugin';
        if(ch.data && Array.isArray(ch.data.datasets) && ch.data.datasets.some(d=>d && (d._isDynamicFit || d._psBand))) return 'fit-overlay';
      }
      if(window._psZoomStack && window._psZoomStack.length > 0) return 'zoomed';
    }catch(_){}
    return false;
  }

  window.psShouldGuardLivePlot = shouldGuardLivePlot;
  window._psSyncLiveSig = function(){ lastSig = sig(); return lastSig; };
  window.psPauseLivePlot = function(ms){
    window._psPauseLiveUntil = Date.now() + (ms || 1200);
    lastSig = sig();
  };

  function schedule(ms, forceUser){
    if(!live) return;
    if(!forceUser && shouldGuardLivePlot()){
      lastSig = sig();
      window._psLiveDirtyWhileGuarded = true;
      return;
    }
    clearTimeout(timer);
    timer=setTimeout(()=>{
      try{
        if(!forceUser && shouldGuardLivePlot()){
          lastSig = sig();
          window._psLiveDirtyWhileGuarded = true;
          return;
        }
        lastSig = sig();
        plotGraph();
        window._psLiveDirtyWhileGuarded = false;
        try{ if(!(performance.now() - (window._psStatusAt||-1e9) < 8000)){ setStatus('Graph updated live.'); window._psStatusAt = -1e9; } }catch(_){} /* never cover a tool's result */
      }catch(e){}
    }, ms||300);
  }
  btn.onclick=()=>{
    live=!live; LS('ps_live',live?'1':'0'); paint();
    if(live){
      lastSig=sig();
      if(!shouldGuardLivePlot()) schedule(10, true);
    }
    try{ setStatus('Live plot '+(live?'ON — the graph follows the worksheet.':'OFF — press ▶ Plot to redraw.')); }catch(e){}
  };

  /* typing: push the value into the data model straight away so the graph can follow keystroke by keystroke */
  if(host){
    host.addEventListener('input',e=>{ const t=e.target; if(!t||!t.matches||!t.matches('td input[data-ci][data-ri]')) return;
      schedule(350); },true); /* the grid's own handler stores the value (after taking the undo step) */
    host.addEventListener('change',()=>schedule(150),true);
  }
  /* Reactive dirty-flag listener (replaces 500ms interval poller; preserves all custom/3D/analysis/zoomed guards) */
  lastSig=sig();
  const runLiveOnDirty = ()=>{
    if(!live) return;
    const s=sig();
    if(s===null) return;
    if(s!==lastSig){
      if(shouldGuardLivePlot()){ lastSig=s; window._psLiveDirtyWhileGuarded=true; return; }
      lastSig=s;
      schedule(180);
    }
  };
  window._psCheckLivePlotOnDirty = runLiveOnDirty;
  if(window.PS_REACTIVE && typeof PS_REACTIVE.onDirty==='function'){
    PS_REACTIVE.onDirty(['sheet','cols','mask'], runLiveOnDirty);
  }
 try{ if(window.PSX&&PSX.bump) PSX.bump('v94',162,'Real-time graph: redraws while typing, pasting, deleting, filling, undoing or importing; blank rows are skipped; points join across gaps; Live plot ON/OFF switch'); }catch(e){}
})();
