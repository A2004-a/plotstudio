(function(){
 const r=document.documentElement; let t=0;
 function fit(){
  const v=window.visualViewport, h=Math.round(Math.max(window.innerHeight||0,(v&&v.height&&v.scale<=1.01?v.height+v.offsetTop:0),r.clientHeight||0));
  if(h>200)r.style.setProperty('--app-h',h+'px');
  window.dispatchEvent(new Event('ps-fit'));
 }
 const soon=()=>{clearTimeout(t);t=setTimeout(fit,60);};
 ['resize','orientationchange','fullscreenchange','pageshow','focus'].forEach(e=>window.addEventListener(e,soon));
 if(window.visualViewport)visualViewport.addEventListener('resize',soon);
 fit(); [200,800,2000].forEach(ms=>setTimeout(fit,ms)); window.addEventListener('load',fit);
 try{if(window.PSX&&PSX.bump)PSX.bump('v94',170,'Install: Android app package (PWA zip: manifest, service worker, icons)');PSX.bump('v94',169,'Screen fit: app always fills the full window/screen height (dvh + live viewport tracking), no empty band below the status bar')}catch(e){}
})();
;
(function(){
 const dlg=document.createElement('div'); dlg.id='psDevDlg'; dlg.setAttribute('role','dialog'); dlg.setAttribute('aria-modal','true'); document.body.appendChild(dlg);
 const say=m=>{try{setStatus(m);}catch(e){}};
 const mb=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':(n/1048576).toFixed(1)+' MB';
 async function render(msg){
  let est={},per=false,fs=false,ls=false;
  try{est=await navigator.storage.estimate();}catch(e){} try{per=await navigator.storage.persisted();}catch(e){}
  try{fs=!!(navigator.storage&&navigator.storage.getDirectory&&await navigator.storage.getDirectory());}catch(e){}
  try{localStorage.setItem('ps_t','1');localStorage.removeItem('ps_t');ls=true;}catch(e){}
  const keys=await storeList('',false); let t='';
  try{const m=JSON.parse(await storeGet('autosave:meta')||'null'); if(m&&m.t)t=new Date(m.t).toLocaleString();}catch(e){}
  const row=(a,b)=>'<div class="row"><span>'+a+'</span><b>'+b+'</b></div>';
  dlg.innerHTML='<div class="box"><h3>💾 Device storage &amp; backup</h3>'+
   '<p style="font-size:13px;margin:4px 0 8px">Your projects, graphs and settings are saved automatically on this device — nothing is sent to a server.</p>'+
   row('Permanent storage',per?'<span class="ok">✔ granted</span>':'<span class="warn">not yet</span>')+
   row('Used on device',est.usage!=null?mb(est.usage)+(est.quota?' of '+mb(est.quota):''):'—')+
   row('Saved items',keys.length+(t?' · last autosave '+t:''))+
   row('Copies kept','database ✔ · file store '+(fs?'✔':'—')+' · local '+(ls?'✔':'—'))+
   '<div class="btns"><button class="btn primary" id="pdKeep" type="button">🔒 Keep my data permanently</button><button class="btn" id="pdBk" type="button">⬇ Back up all data</button><button class="btn" id="pdRs" type="button">⬆ Restore backup…</button><button class="btn" id="pdX" type="button">Close</button></div>'+
   '<div class="note">'+(msg||'Tip: make a backup before clearing browser data or switching devices.')+'</div></div>';
  const q=id=>dlg.querySelector('#'+id);
  q('pdX').onclick=()=>dlg.classList.remove('on');
  q('pdKeep').onclick=async()=>{let ok=false;try{ok=await navigator.storage.persist();}catch(e){} render(ok?'✔ Permanent storage granted — the browser will not clear your data when space is low.':'The browser declined. Installing PlotStudio as an app (or bookmarking it) usually allows it — and backups always work.');};
  q('pdBk').onclick=async()=>{const o={app:'PlotStudio',v:1,t:Date.now(),items:{}};for(const k of await storeList('',false)){const v=await storeGet(k);if(v!=null)o.items[k]=v;}
   const u=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));triggerDownload(u,'PlotStudio-backup-'+new Date().toISOString().slice(0,10)+'.json');setTimeout(()=>URL.revokeObjectURL(u),4000);render('Backup saved to your Downloads ('+Object.keys(o.items).length+' items).');};
  q('pdRs').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{const f=i.files[0];if(!f)return;try{const o=JSON.parse(await f.text());if(o.app!=='PlotStudio'||!o.items)throw new Error('not a PlotStudio backup');const ks=Object.keys(o.items);
    const applyRestore=async()=>{for(const k of ks)await storeSet(k,o.items[k],false);render('Restored '+ks.length+' items — reloading…');say('Backup restored — reloading');setTimeout(()=>location.reload(),900);};
    if(typeof window.showConfirm==='function') window.showConfirm('Restore Backup','Restore '+ks.length+' items? Items with the same name on this device will be overwritten.',applyRestore);
    else if(window.PS80&&PS80.dialog) PS80.dialog('Restore Backup','<p>Restore '+ks.length+' items? Items with the same name on this device will be overwritten.</p>',[['Restore',()=>{applyRestore();}],['Cancel',null]]);
    else await applyRestore();}catch(e){render('Could not restore: '+e.message);}};i.click();};
 }
 const open=()=>{dlg.classList.add('on');render();};
 dlg.addEventListener('mousedown',e=>{if(e.target===dlg)dlg.classList.remove('on');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')dlg.classList.remove('on');});
 try{const f=document.getElementById('mSaveProject');if(f&&f.parentElement){const b=document.createElement('button');b.id='mDeviceData';b.textContent='💾 Device storage & backup…';b.onclick=open;f.parentElement.appendChild(b);}}catch(e){}
 try{PSX.deviceStore={open};}catch(e){}
 try{if(window.PSX&&PSX.bump)PSX.bump('v94',171,'Device storage: file-store (OPFS) copy of all saved data, permanent-storage request, storage panel, full backup/restore to a .json file')}catch(e){}
})();
;
(function(){

 const SEL='.modal-overlay,[role=dialog],#psSigProBack,#psStatProBack,#psDoeRsmBack,#psWfProBack,#psScriptProBack,[id$="ProBack"],#psLayerProBack,#psAxisMasterBack,#psLayoutProBack,#psThemeProBack,#psPlotDetBack';
 const FOC='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
 const isOpen=e=>{const c=getComputedStyle(e);return c.display!=='none'&&c.visibility!=='hidden'&&e.getClientRects().length>0;};
 const topDlg=()=>[...document.querySelectorAll(SEL)].filter(isOpen).pop();
 const open=new Map(); let last=null;
 const note=e=>{const t=e.target&&e.target.closest&&e.target.closest('button,a,input,select,textarea,[tabindex]'); if(t&&!t.closest(SEL))last=t;};
 document.addEventListener('pointerdown',note,true); document.addEventListener('focusin',note,true); document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')note(e);},true);
 function prep(e){ if(!e.getAttribute('role'))e.setAttribute('role','dialog'); e.setAttribute('aria-modal','true');
  if(!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')){const h=e.querySelector('h1,h2,h3,.modal-title,[id$=Title]'); if(h&&h.textContent.trim())e.setAttribute('aria-label',h.textContent.trim().slice(0,60));else if(e.id)e.setAttribute('aria-label',e.id.replace(/(Modal|Dlg)$/,'').replace(/([a-z])([A-Z])/g,'$1 $2'));} }
 const focusFirst=e=>{const f=[...e.querySelectorAll(FOC)].filter(x=>x.getClientRects().length); const t=e.querySelector('[autofocus]')||f.find(x=>/INPUT|TEXTAREA|SELECT/.test(x.tagName))||f[0]; if(t){try{t.focus();}catch(x){}}else{e.setAttribute('tabindex','-1');try{e.focus();}catch(x){}}};
 function sync(){ document.querySelectorAll(SEL).forEach(e=>{ const o=isOpen(e);
   if(o&&!open.has(e)){ prep(e); open.set(e,last||document.activeElement); setTimeout(()=>focusFirst(e),40); }
   else if(!o&&open.has(e)){ const r=open.get(e); open.delete(e); if(r&&document.contains(r)&&r.focus){try{r.focus();}catch(x){}} } }); }
 const mo=new MutationObserver(sync); const watch=e=>{prep(e);mo.observe(e,{attributes:true,attributeFilter:['class','style','hidden']});};
 document.querySelectorAll(SEL).forEach(watch);
 new MutationObserver(ms=>{let hit=false;ms.forEach(r=>r.addedNodes.forEach(n=>{if(n.nodeType!==1)return;(n.matches(SEL)?[n]:[...n.querySelectorAll(SEL)]).forEach(e=>{watch(e);hit=true;});}));if(hit)sync();}).observe(document.body,{childList:true,subtree:true});
 document.addEventListener('keydown',e=>{
  const t=topDlg(); if(!t)return;
  if(e.key==='Tab'){ const f=[...t.querySelectorAll(FOC)].filter(x=>x.getClientRects().length&&!x.closest('[hidden]'));
   if(!f.length){e.preventDefault();return;} const a=document.activeElement, i=f.indexOf(a);
   if(!t.contains(a)){e.preventDefault();f[0].focus();}
   else if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus();}
   else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();} }
 });
 document.addEventListener('keydown',e=>{ if(e.key!=='Escape')return; const t=topDlg(); if(!t)return;
  setTimeout(()=>{ if(!isOpen(t))return; const c=[...t.querySelectorAll('button,[role=button]')].find(b=>/^(×|✕|✖|close|cancel|ok|done)$/i.test(b.textContent.trim())||/close/i.test(b.id+b.className+(b.getAttribute('aria-label')||''))); if(c)c.click(); },0); });
 PSX.dialogs={sync,top:topDlg};
 sync();

try{PSX.bump("v95",172,"Accessibility: every dialog traps keyboard focus, gets role/aria labels, focuses its first control, closes on Esc and returns focus to the button that opened it")}catch(e){}
})();
;
(function(){

 const r=document.documentElement, KEY='ps_display';
 let P={size:100,hc:0,motion:'auto'}; try{Object.assign(P,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
 function apply(){
  const z=Math.max(.8,Math.min(1.6,P.size/100));
  r.style.zoom=z===1?'':String(z); r.dataset.zoom=String(z);
  if(P.hc)r.setAttribute('data-hc','1');else r.removeAttribute('data-hc');
  const rm=P.motion==='on'||(P.motion==='auto'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(rm)r.setAttribute('data-rm','1');else r.removeAttribute('data-rm');
  fixH(); window.dispatchEvent(new Event('resize'));
 }
 function fixH(){const z=parseFloat(r.dataset.zoom||'1'); const v=parseFloat(r.style.getPropertyValue('--app-h')); if(z!==1&&v)r.style.setProperty('--app-h',(v/z)+'px');}
 window.addEventListener('ps-fit',fixH);
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(P));}catch(e){} try{storeSet('prefs:display',JSON.stringify(P),false);}catch(e){}};
 const dlg=document.createElement('div'); dlg.id='psDispDlg'; dlg.setAttribute('role','dialog'); dlg.setAttribute('aria-modal','true'); dlg.setAttribute('aria-label','Display and accessibility'); document.body.appendChild(dlg);
 function render(){
  dlg.innerHTML='<div class="box"><h3>♿ Display &amp; accessibility</h3>'+
   '<label>Text &amp; interface size <span><input id="pdSz" type="range" min="80" max="160" step="5" value="'+P.size+'" aria-label="Interface size percent"> <b id="pdSzV">'+P.size+'%</b></span></label>'+
   '<label>Contrast <select id="pdHc" aria-label="Contrast"><option value="0">Normal</option><option value="1">High contrast</option></select></label>'+
   '<label>Animations <select id="pdRm" aria-label="Animations"><option value="auto">Follow system</option><option value="on">Reduce motion</option><option value="off">Allow</option></select></label>'+
   '<div class="btns"><button class="btn" id="pdReset" type="button">Reset</button><button class="btn primary" id="pdOk" type="button">Done</button></div>'+
   '<div class="note">Saved on this device. Shortcuts: Ctrl+Alt+= bigger · Ctrl+Alt+- smaller · Ctrl+Alt+H high contrast.</div></div>';
  const q=id=>dlg.querySelector('#'+id);
  q('pdHc').value=String(P.hc); q('pdRm').value=P.motion;
  q('pdSz').oninput=()=>{P.size=+q('pdSz').value;q('pdSzV').textContent=P.size+'%';apply();save();};
  q('pdHc').onchange=()=>{P.hc=+q('pdHc').value;apply();save();};
  q('pdRm').onchange=()=>{P.motion=q('pdRm').value;apply();save();};
  q('pdReset').onclick=()=>{P={size:100,hc:0,motion:'auto'};apply();save();render();};
  q('pdOk').onclick=()=>dlg.classList.remove('on');
 }
 const open=()=>{render();dlg.classList.add('on');};
 dlg.addEventListener('mousedown',e=>{if(e.target===dlg)dlg.classList.remove('on');});
 document.addEventListener('keydown',e=>{
  if(e.ctrlKey&&e.altKey){ if(e.key==='='||e.key==='+'){P.size=Math.min(160,P.size+10);}else if(e.key==='-'){P.size=Math.max(80,P.size-10);}else if(e.key.toLowerCase()==='h'){P.hc=P.hc?0:1;}else return; e.preventDefault();apply();save();if(dlg.classList.contains('on'))render(); }
 });
 try{const f=document.getElementById('mSaveProject');if(f&&f.parentElement){const b=document.createElement('button');b.id='mDisplay';b.textContent='♿ Display & accessibility…';b.onclick=open;f.parentElement.appendChild(b);}}catch(e){}
 try{matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',apply);}catch(e){}
 PSX.display={open,apply,get:()=>P};
 apply();

try{PSX.bump("v95",173,"Display & accessibility panel: interface size 80\u2013160%, high-contrast theme (light/dark), reduce-motion, keyboard shortcuts, saved on device")}catch(e){}
})();
