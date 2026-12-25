try{(window.PSX||{}).bump&&PSX.bump('v125',203,'Install & update: version-aware installers for Windows, macOS, Linux and Android that upgrade an installed older build in place (rollback copy kept, projects/settings preserved); versioned PWA service worker with an Update-now prompt; in-app Check for updates, update link and Update-from-file')}catch(e){console.error('step203',e)}
;
(function(){try{
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 window.psWhatsNew=function(since){
  const all=((window.PSX||{}).changelog||[]).filter(r=>r&&+r[0]>0);
  const rows=since?all.filter(r=>+r[0]>since):all.slice(0,40);
  const head=since?'Changes since build '+since:'Latest changes (newest first)';
  const html='<p><b>'+head+'</b> · you are on '+esc(window.PS_APP_VERSION||'2026.6.0')+'</p>'+(rows.length?'<ul style="margin:6px 0 0 18px;padding:0;line-height:1.45">'+rows.map(r=>'<li><b>step '+esc(r[0])+'</b> — '+esc(r[1])+'</li>').join('')+'</ul>':'<p>No change notes were recorded for those builds.</p>');
  if(typeof showStub==='function')showStub('What’s new in PlotStudio',html);
 };
 PSX.bump('v126',204,'What’s new: after an update, a toast opens the list of changes since your previous build; also under File → What’s new');
}catch(e){console.error('step204',e)}})();
;
/* step 205: Save-safety check — detects previews/viewers where nothing can be stored on the device (autosave silently fails),
   warns once, shows a status-bar badge with the time of the last file save, and offers one-tap "Save project now". */
(function(){try{
 if(window.__ps205)return; window.__ps205=true;
 const $=id=>document.getElementById(id);
 const canLS=()=>{try{localStorage.setItem('ps_probe','1');localStorage.removeItem('ps_probe');return true}catch(e){return false}};
 const canIDB=async()=>{try{if(typeof psIdb!=='function')return false;const r=await psIdb('readwrite',s=>s.put('1','__probe'));if(r&&r.ok)psIdb('readwrite',s=>s.delete('__probe'));return !!(r&&r.ok)}catch(e){return false}};
 const canOPFS=async()=>{try{return !!(navigator.storage&&navigator.storage.getDirectory&&await navigator.storage.getDirectory())}catch(e){return false}};
 let lastSave=0,badge=null,timer=null;
 const hhmm=t=>new Date(t).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  function paint(){
  if(!badge)return;
  badge.textContent='⚠ Not auto-saved · '+(lastSave?'last file save '+hhmm(lastSave):'never saved')+(" · Save now");
  badge.style.background=(!lastSave||Date.now()-lastSave>10*60*1000)?'#ffe3a3':'#fff3cd';
 }
 function doSave(){
  try{ const sb=$('mSaveProject'); if(!sb)throw new Error('Save Project command not found'); sb.click(); lastSave=Date.now(); paint(); }catch(e){ const m=$('statMsg'); if(m)m.textContent='Could not save the project file: '+e.message; }
 }
 function toast(msg){
  let n=$('psUpdToast'); if(!n){n=document.createElement('div');n.id='psUpdToast';document.body.appendChild(n);}
  n.innerHTML='<span></span>'; n.firstChild.textContent=msg;
  [['💾 Save project now',doSave],['✕',()=>{}]].forEach(a=>{const b=document.createElement('button');b.className='btn';b.type='button';b.textContent=a[0];b.onclick=()=>{n.classList.remove('on');a[1]();};n.appendChild(b);});
  n.classList.add('on'); setTimeout(()=>n.classList.remove('on'),12000);
 }
 async function check(){
  const [ls,idb,op]=[canLS(),await canIDB(),await canOPFS()];
  window.PSX=window.PSX||{}; PSX.storageOK={ls,idb,opfs:op};
  if(ls||idb||op)return;               // something persists: normal behaviour
  const bar=$('statMsg'); if(!bar||!bar.parentNode)return;
  badge=document.createElement('button'); badge.type='button'; badge.id='psNoSave'; badge.title='This viewer blocks device storage, so changes are NOT saved automatically. Tap to download your project file.';
  badge.style.cssText='margin-left:8px;padding:1px 8px;border:1px solid #d9a400;border-radius:10px;font:inherit;font-size:12px;cursor:pointer;color:#4a3800;';
  badge.onclick=doSave; bar.parentNode.insertBefore(badge,bar.nextSibling); paint();
  timer=setInterval(paint,30000);
  setTimeout(()=>toast('This preview can’t store data on your device, so your work is not auto-saved. Open the file in your browser for autosave, or save a project file as you go.'),1500);
 }
 if(document.readyState==='complete')setTimeout(check,600); else window.addEventListener('load',()=>setTimeout(check,600));
 try{(window.PSX||{}).bump&&PSX.bump('v126',205,'Save-safety check: in previews/viewers that block device storage, a warning, a status-bar “Not auto-saved” badge with last file-save time, and a one-tap Save project now');}catch(e){}
}catch(e){console.error('step205',e)}})();
;
/* step 206: Export Graph as PDF — vector-free but print-quality: the graph is embedded as a high-quality JPEG on an A4 page
   (landscape, or portrait for tall graphs) with the chart title and a footer. Pure JS PDF writer, works offline and in sandboxed viewers. */
(function(){try{
 if(window.__ps206)return; window.__ps206=true;
 const $=id=>document.getElementById(id);
 const say=t=>{try{const m=$('statMsg');if(m)m.textContent=t}catch(e){}};
 const enc=s=>{const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a};
 const pdfStr=s=>String(s==null?'':s).replace(/[\u2012-\u2015\u2212]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\u2026/g,'...').replace(/[^\x20-\x7e\xa0-\xff]/g,'?').replace(/[\\()]/g,'\\$&');
 const num=n=>(Math.round(n*100)/100).toString();
 function buildPdf(jpeg,w,h,title,footer,pw,ph){
  const parts=[],offs=[];let len=0;
  const push=u=>{parts.push(u);len+=u.length}, pushS=s=>push(enc(s));
  const M=36,titleH=title?30:0,footH=22;
  const aw=pw-2*M, ah=ph-2*M-titleH-footH, sc=Math.min(aw/w,ah/h), dw=w*sc, dh=h*sc;
  const x=(pw-dw)/2, y=M+footH+(ah-dh)/2;
  let cs='';
  if(title)cs+='BT /F1 16 Tf '+M+' '+num(ph-M-12)+' Td ('+pdfStr(title)+') Tj ET\n';
  cs+='q '+num(dw)+' 0 0 '+num(dh)+' '+num(x)+' '+num(y)+' cm /Im0 Do Q\n';
  cs+='BT /F1 8 Tf 0.4 g '+M+' '+(M-4)+' Td ('+pdfStr(footer)+') Tj ET\n';
  pushS('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const obj=(n,body)=>{offs[n]=len;pushS(n+' 0 obj\n'+body+'\nendobj\n')};
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+num(pw)+' '+num(ph)+'] /Resources << /Font << /F1 6 0 R >> /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
  obj(4,'<< /Length '+cs.length+' >>\nstream\n'+cs+'endstream');
  offs[5]=len;
  pushS('5 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');
  push(jpeg); pushS('\nendstream\nendobj\n');
  obj(6,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const xr=len; let t='xref\n0 7\n0000000000 65535 f \n';
  for(let i=1;i<=6;i++)t+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
  t+='trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF\n';
  pushS(t);
  const out=new Uint8Array(len);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});
  return out;
 }
 async function exportPdf(){
  try{
   const ti=$('chartTitle'),title=((ti&&ti.value)||'').trim();
   const name=((title||'graph').replace(/[\\/:*?"<>|]+/g,'_').trim()||'graph')+'.pdf';
   const d=new Date(),ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   if(window.PSExport && typeof window.PSExport.hasGraph==='function'){
    if(!window.PSExport.hasGraph()){say('Plot a graph first, then export it as PDF.');return;}
    const vec=window.psGraphPdf?await psGraphPdf({footer:'PlotStudio - exported '+ds}):null;
    if(vec){ psSave(vec,name); say('Exported graph as a vector PDF ('+name+') — sharp at any zoom'); return; }
    const c2=window.PSExport.renderToCanvas({preset:'0',scale:'3',bg:'#ffffff',title:false},true);
    const b64=c2.toDataURL('image/jpeg',0.95).split(',')[1];
    const bin=atob(b64),jpeg=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)jpeg[i]=bin.charCodeAt(i);
    const land=c2.width>=c2.height*0.9, pw=land?841.89:595.28, ph=land?595.28:841.89;
    const pdf=buildPdf(jpeg,c2.width,c2.height,title,'PlotStudio - exported '+ds,pw,ph);
    const blob=new Blob([pdf],{type:'application/pdf'});
    if(typeof psSave==='function') psSave(blob,name);
    else{ const u=URL.createObjectURL(blob); if(typeof triggerDownload==='function')triggerDownload(u,name); }
    say('Exported graph as PDF ('+name+')');
    return;
   }
   const cv=$('mainChart');
   let ch=null; try{ch=window.Chart&&Chart.getChart?Chart.getChart(cv):null}catch(e){}
   if(!cv||!cv.width||!cv.height||(window.Chart&&Chart.getChart&&!ch)){say('Plot a graph first, then export it as PDF.');return;}
   let oldDpr=null,hi=false;
   if(ch&&ch.options){try{oldDpr=ch.options.devicePixelRatio;const cur=ch.currentDevicePixelRatio||window.devicePixelRatio||1;if(cur<3){ch.options.devicePixelRatio=3;ch.resize();ch.update('none');hi=true;}}catch(e){hi=false}}
   const c2=document.createElement('canvas');
   try{
    c2.width=cv.width;c2.height=cv.height;
    const g=c2.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c2.width,c2.height);g.drawImage(cv,0,0);
   }finally{
    if(hi){try{if(oldDpr===undefined)delete ch.options.devicePixelRatio;else ch.options.devicePixelRatio=oldDpr;ch.resize();ch.update('none');}catch(e){}}
   }
   const b64=c2.toDataURL('image/jpeg',0.95).split(',')[1];
   const bin=atob(b64),jpeg=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)jpeg[i]=bin.charCodeAt(i);
   const land=c2.width>=c2.height*0.9, pw=land?841.89:595.28, ph=land?595.28:841.89;
   const pdf=buildPdf(jpeg,c2.width,c2.height,title,'PlotStudio - exported '+ds,pw,ph);
   const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
   if(typeof triggerDownload==='function')triggerDownload(url,name);
   else{const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();}
   say('Exported graph as PDF ('+name+')');
  }catch(e){say('Could not export PDF: '+e.message);console.error('step206',e)}
 }
 window.psExportPdf=exportPdf;
 const ref=$('mExportSvg');
 if(ref&&ref.parentElement&&!$('mExportPdf')){
  const b=document.createElement('button');b.id='mExportPdf';b.textContent='📕 Export Graph as PDF';b.onclick=exportPdf;
  if(ref.getAttribute('role'))b.setAttribute('role',ref.getAttribute('role'));
  ref.parentElement.insertBefore(b,ref.nextSibling);
 }
 const tb=$('tbExportPng');
 if(tb&&tb.parentElement&&!$('tbExportPdf')){const b=document.createElement('button');b.className=tb.className;b.id='tbExportPdf';b.textContent='📄 PDF';b.title='Export Graph as PDF';b.onclick=exportPdf;tb.parentElement.insertBefore(b,tb.nextSibling);}
 try{(window.PSX||{}).bump&&PSX.bump('v126',206,'Export Graph as PDF: A4 page (landscape or portrait to suit the graph) with the chart title and footer; File menu and graph toolbar; works offline');}catch(e){}
}catch(e){console.error('step206',e)}})();
;
/* step 208: Phone layout — on narrow screens the graph's Controls panel starts collapsed and folds away after Plot / Refresh,
   so the graph itself fills the screen (tap ▾ Controls to reopen). Desktop behaviour is unchanged. */
(function(){try{
 if(window.__ps208)return; window.__ps208=true;
 const narrow=()=>Math.min(window.innerWidth,screen.width||9999)<=600||window.innerWidth<=600;
 const tb=()=>document.getElementById('graphToolbar');
 const toggle=()=>document.getElementById('ps70Toggle');
 const isOpen=()=>{const t=tb();return !!t&&!t.classList.contains('ps70-collapsed')};
 const collapse=()=>{try{if(narrow()&&isOpen()&&toggle())toggle().click()}catch(e){}};
 /* 1) first time the Graph window appears on a phone with no saved choice: start collapsed */
 let stored=null;try{stored=localStorage.getItem('ps70.ctrlCollapsed')}catch(e){}
 let did=false;
 const once=()=>{if(did||stored!==null||!narrow()||!toggle())return;did=true;collapse();};
 new MutationObserver(once).observe(document.documentElement,{childList:true,subtree:true});setTimeout(once,1500);
 /* 2) after Plot / Refresh, fold the controls away so the graph is visible */
 document.addEventListener('click',e=>{
  const b=e.target&&e.target.closest&&e.target.closest('#plotBtn2');
  if(b)setTimeout(collapse,350);
 },true);
 try{(window.PSX||{}).bump&&PSX.bump('v126',208,'Phone layout: graph Controls start collapsed on small screens and fold away after Plot / Refresh so the graph fills the screen');}catch(e){}
}catch(e){console.error('step208',e)}})();
;
try{window.PSX=window.PSX||{};PSX.bump&&PSX.bump('v133',220,"CSV import reads decimal commas, thousands separators, NaN/n/a/- as blanks, files without a header row, comment lines, whitespace-delimited text, and UTF-16 / Windows-1252 encodings, and reports what it cleaned");PSX.bump&&PSX.bump('v133',219,"Phones and tablets: larger tap targets for toolbar icons, worksheet cells, bottom navigation, menus and checkboxes (desktop layout unchanged); removes tap delay on controls");PSX.bump&&PSX.bump('v133',218,"Graph now draws automatically after any import (CSV, .xlsx, folder, project load) instead of staying on \"No data to plot\" until Plot is clicked");PSX.bump&&PSX.bump('v133',217,"Statistics: skewness and excess kurtosis are now bias-corrected (G1/G2) everywhere, using standard bias-corrected G1/G2 convention; the three Statistics tools and the right panel now agree");PSX.bump&&PSX.bump('v126',210,'Website: the ad strip below the app now collapses to zero height unless an ad actually fills it, so the workspace uses the full browser height');PSX.bump&&PSX.bump('v126',209,'App icon is now the blue P logo (favicon, Android, Windows shortcut, macOS app, Linux)');PSX.bump&&PSX.bump('v126',207,'Install dialog simplified to just the Android / Windows / macOS / Linux download buttons; app version shown');PSX.version='2026.0.1';}catch(e){}
;
try{window.PSX=window.PSX||{};PSX.bump&&PSX.bump('v134',221,"Safe names: column, sheet, graph and template names containing < > & or quotes no longer break the worksheet header, tabs, column pickers or analysis dialogs");}catch(e){}
;
/* step 3 perf: main graph stays fast with big data.
   - Charts with many points draw each marker without an outline stroke (the stroke was ~70% of the draw time).
   - Mouse-move hover on those charts is throttled so the whole graph is not repainted on every pixel of movement. */
(function(){
  var BIG=6000, TINY=30000, GAP=90;
  function total(c){ var n=0; try{ c.data.datasets.forEach(function(d,i){ if(c.isDatasetVisible&&!c.isDatasetVisible(i)) return; if(d&&d.data) n+=d.data.length; }); }catch(e){} return n; }
  function install(){
    if(!window.Chart||Chart.__psFast3) return; Chart.__psFast3=true;
    Chart.register({
      id:'psFastBig',
      beforeUpdate:function(c){
        var big=total(c)>BIG; c._psBig=big;
        c.data.datasets.forEach(function(d){
          if(!d) return;
          var t=d.type||c.config.type, pointy=(t==='scatter'||t==='line'||t==='bubble');
          if(!pointy) return;
          if(big && !d._psFast){
            d._psFast={pbw:d.pointBorderWidth,ps:d.pointStyle,hbw:d.pointHoverBorderWidth};
            if(d.pointBorderWidth===undefined) d.pointBorderWidth=0;
            if(d.pointHoverBorderWidth===undefined) d.pointHoverBorderWidth=0;
            var r=d.pointRadius; if(total(c)>TINY && d.pointStyle===undefined && typeof r==='number' && r>0 && r<=3) d.pointStyle='rect';
            d._psFastSet=true;
          } else if(!big && d._psFast){
            if(d._psFast.pbw===undefined) delete d.pointBorderWidth; else d.pointBorderWidth=d._psFast.pbw;
            if(d._psFast.hbw===undefined) delete d.pointHoverBorderWidth; else d.pointHoverBorderWidth=d._psFast.hbw;
            if(d._psFast.ps===undefined) delete d.pointStyle; else d.pointStyle=d._psFast.ps;
            delete d._psFast;
          }
        });
      },
      beforeEvent:function(c,args){
        if(!c._psBig) return;
        var e=args.event; if(!e) return;
        if(e.type==='mouseout'){ clearTimeout(c._psT); return; }
        if(e.type!=='mousemove') return;
        var now=performance.now();
        if(now-(c._psLast||0)<GAP){
          clearTimeout(c._psT);
          c._psT=setTimeout(function(){ c._psLast=0; try{ if(c.canvas&&c.canvas.isConnected) c._eventHandler(e); }catch(_){} },GAP+20);
          return false;
        }
        c._psLast=now; clearTimeout(c._psT);
      }
    });
  }
  if(window.__libsReady&&window.__libsReady.then) window.__libsReady.then(install); else install();
  install();
})();
;
/* ===== step 7: Export Center + reliable delivery (works in sandboxed previews, Android, iOS, desktop) ===== */
(function(){
if(window.__psExp)return;window.__psExp=1;
const $=id=>document.getElementById(id),st=m=>{try{setStatus(m)}catch(e){}};
const el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const kb=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
const cs=document.createElement('style');cs.textContent=`
.psx-ov{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:2147482000;display:flex;align-items:flex-end;justify-content:center}
.psx-sh{background:var(--panel,#fff);color:var(--ink,#111);width:min(600px,100%);max-height:92vh;overflow:auto;border-radius:14px 14px 0 0;padding:14px;font:14px/1.4 system-ui,sans-serif}
.psx-sh h3{margin:0 0 8px;display:flex;justify-content:space-between;font-size:16px}
.psx-sh h4{margin:12px 0 6px;font-size:12px;opacity:.7;text-transform:uppercase;letter-spacing:.05em}
.psx-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.psx-t{border:2px solid var(--border,#bbb);border-radius:10px;padding:8px 4px;text-align:center;background:none;color:inherit;font:inherit;cursor:pointer;min-height:0}
.psx-t b{display:block;font-size:13px}.psx-t small{opacity:.65;font-size:11px}.psx-t span{font-size:20px;display:block}
.psx-t.on{border-color:#2a8bb5;background:rgba(42,139,181,.15)}
.psx-r{display:flex;gap:8px;align-items:center;margin:6px 0}.psx-r label{flex:0 0 96px;font-size:13px}
.psx-r select,.psx-r input[type=text]{flex:1;min-width:0;padding:7px;font:inherit}
.psx-a{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.psx-a button{flex:1 1 90px;padding:11px;border-radius:9px;border:1px solid var(--border,#999);font:inherit;font-weight:600;cursor:pointer;background:var(--panel,#fff);color:inherit}
.psx-a .go{background:#2a8bb5;color:#fff;border-color:#2a8bb5;flex:2 1 150px}
.psx-i{font-size:12px;opacity:.75;margin-top:8px}
.psx-bar{position:fixed;left:8px;right:8px;bottom:10px;z-index:2147483000;background:#1b2733;color:#fff;border-radius:12px;padding:10px;font:13px system-ui,sans-serif;display:flex;gap:8px;align-items:center;flex-wrap:wrap;box-shadow:0 4px 18px rgba(0,0,0,.45)}
.psx-bar img{width:44px;height:44px;object-fit:cover;border-radius:6px;background:#fff}.psx-bar .psx-d{flex:1 1 120px;min-width:0}.psx-bar .psx-d b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.psx-bar small{opacity:.8}
.psx-bar button{background:#3a9bbf;color:#fff;border:0;border-radius:8px;padding:9px 12px;font:inherit;font-weight:600;cursor:pointer;min-height:0}
.psx-v{position:fixed;inset:0;z-index:2147483200;background:#111c;display:flex;flex-direction:column;padding:10px;gap:8px;color:#fff;font:14px system-ui}
.psx-v .bd{flex:1;overflow:auto;background:#fff;border-radius:8px;color:#111;text-align:center}.psx-v img{max-width:100%}.psx-v textarea{width:100%;height:100%;box-sizing:border-box;border:0;font:12px monospace}
.psx-v button{padding:10px 14px;border-radius:8px;border:0;background:#3a9bbf;color:#fff;font:inherit;font-weight:600}`;
document.head.appendChild(cs);

/* ---------- delivery: one place every download goes through ---------- */
function view(blob,name,url){
 const v=el('div','psx-v');const bd=el('div','bd');
 const bt=el('div','',''); bt.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
 const mk=(l,f)=>{const b=el('button','',l);b.onclick=f;bt.appendChild(b)};
 if(/^image\//.test(blob.type)){bd.innerHTML='<img src="'+url+'"><p style="color:#444;padding:6px">Press and hold the image, then choose <b>Download image</b> / <b>Save image</b>.</p>'}
 else if(/^(text\/|application\/json)/.test(blob.type)){const t=el('textarea');t.readOnly=true;bd.appendChild(t);blob.text().then(x=>t.value=x);mk('Copy all',()=>{t.select();try{navigator.clipboard.writeText(t.value).catch(()=>document.execCommand('copy'))}catch(e){document.execCommand('copy')}st('Copied to clipboard.')})}
 else bd.innerHTML='<p style="padding:20px;color:#333">This file type cannot be previewed here. Use <b>Share / Save</b>, or open PlotStudio in Chrome / Firefox / Safari and export again.</p>';
 mk('Try download again',()=>{const a=el('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()});
 mk('Close',()=>v.remove());
 v.append(bd,bt);document.body.appendChild(v);
}
function bar(blob,name,url,full){
 const old=$('psxBar');if(old)old.remove();
 const b=el('div','psx-bar');b.id='psxBar';
 b.innerHTML=(/^image\//.test(blob.type)?'<img src="'+url+'">':'<span style="font-size:28px">📄</span>')+'<div class="psx-d"><b>'+esc(name)+'</b><small>'+kb(blob.size)+(full?' · not in Downloads? tap Share / Save':' · downloaded')+'</small></div>';
 const btn=(l,f)=>{const x=el('button','',l);x.onclick=f;b.appendChild(x)};
 if(navigator.canShare&&navigator.share)btn('Share / Save',async()=>{try{const f=new File([blob],name,{type:blob.type});if(navigator.canShare({files:[f]}))await navigator.share({files:[f],title:name});else view(blob,name,url)}catch(e){if(e&&e.name!=='AbortError')view(blob,name,url)}});
 btn('View',()=>view(blob,name,url));
 btn('✕',()=>b.remove());
 document.body.appendChild(b);
 if(!full)setTimeout(()=>{try{b.remove()}catch(e){}},6000);
}
window.psDeliver=function(blob,name){
 if(window.__psCap){const f=window.__psCap;window.__psCap=null;f(blob,name);return}
 const url=URL.createObjectURL(blob);let ok=false;
 try{const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),1500);ok=true}catch(e){}
 const restricted=!ok||window.top!==window.self||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'');
 bar(blob,name,url,restricted);
 st((ok?'Exported ':'Could not auto-download ')+name+' ('+kb(blob.size)+')');
 setTimeout(()=>URL.revokeObjectURL(url),900000);
};
const cap=id=>new Promise(res=>{let d=false;window.__psCap=b=>{d=true;res(b)};const n=$(id);if(!n){res(null);return}n.click();setTimeout(()=>{if(!d){window.__psCap=null;res(null)}},1500)});

/* ---------- builders ---------- */
const PRE=[['0','Native (as on screen)',0,0],['sq','Square 1080 × 1080',1080,1080],['sl','Slide 16:9, 1920 × 1080',1920,1080],['soc','Social 1200 × 675',1200,675],['a4l','A4 landscape, 300 dpi',3508,2480],['a4p','A4 portrait, 300 dpi',2480,3508],['jr','Journal column, 600 dpi',2100,1575]];
function render(o,solid){
 if(window.PSExport) return window.PSExport.renderToCanvas(o, solid);
 throw new Error('Export engine not loaded.');
}
function pdf(j,iw,ih){
 const A=iw>=ih?[841.89,595.28]:[595.28,841.89],m=24,k=Math.min((A[0]-2*m)/iw,(A[1]-2*m)/ih),dw=iw*k,dh=ih*k,dx=(A[0]-dw)/2,dy=(A[1]-dh)/2;
 const enc=new TextEncoder(),parts=[],off=[];let len=0;const push=u=>{parts.push(u);len+=u.length},str=s=>push(enc.encode(s));
 const obj=(n,b)=>{off[n]=len;str(n+' 0 obj\n'+b+'\nendobj\n')};
 str('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+A[0]+' '+A[1]+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
 off[4]=len;str('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+iw+' /Height '+ih+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+j.length+' >>\nstream\n');push(j);str('\nendstream\nendobj\n');
 const c='q '+dw.toFixed(2)+' 0 0 '+dh.toFixed(2)+' '+dx.toFixed(2)+' '+dy.toFixed(2)+' cm /Im0 Do Q';obj(5,'<< /Length '+c.length+' >>\nstream\n'+c+'\nendstream');
 const xr=len;let t='xref\n0 6\n0000000000 65535 f \n';for(let i=1;i<=5;i++)t+=String(off[i]).padStart(10,'0')+' 00000 n \n';str(t+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF');
 const out=new Uint8Array(len);let p=0;parts.forEach(u=>{out.set(u,p);p+=u.length});return out;
}
function csvRows(t){const r=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'){row.push(f);r.push(row);row=[];f=''}else if(c!=='\r')f+=c}if(f||row.length){row.push(f);r.push(row)}
 while(r.length>1&&r[r.length-1].every(v=>v===''))r.pop();return r}
const num=v=>v!==''&&isFinite(v)?+v:v;
function zip(files){
 const T=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[i]=c>>>0}
 const crc=d=>{let c=-1;for(let i=0;i<d.length;i++)c=T[(c^d[i])&255]^(c>>>8);return(c^-1)>>>0};
 const e=new TextEncoder(),parts=[],cd=[];let off=0;
 files.forEach(f=>{const n=e.encode(f.n),c=crc(f.d),h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint32(14,c,true);h.setUint32(18,f.d.length,true);h.setUint32(22,f.d.length,true);h.setUint16(26,n.length,true);parts.push(new Uint8Array(h.buffer),n,f.d);
  const g=new DataView(new ArrayBuffer(46));g.setUint32(0,0x02014b50,true);g.setUint16(4,20,true);g.setUint16(6,20,true);g.setUint16(8,0x800,true);g.setUint32(16,c,true);g.setUint32(20,f.d.length,true);g.setUint32(24,f.d.length,true);g.setUint16(28,n.length,true);g.setUint32(42,off,true);cd.push(new Uint8Array(g.buffer),n);off+=30+n.length+f.d.length});
 let s=0;cd.forEach(p=>s+=p.length);const z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,files.length,true);z.setUint16(10,files.length,true);z.setUint32(12,s,true);z.setUint32(16,off,true);
 return new Blob([...parts,...cd,new Uint8Array(z.buffer)],{type:'application/zip'});
}
async function make(fmt,o){
 const base=o.base;
 if(fmt==='png'||fmt==='jpeg'||fmt==='webp'){
  const c=render(o,fmt==='jpeg'),b=await new Promise(r=>c.toBlob(r,'image/'+fmt,+o.q));
  if(!b||b.type!=='image/'+fmt)throw new Error(fmt.toUpperCase()+' is not supported in this browser — try PNG.');
  return[b,base+'.'+(fmt==='jpeg'?'jpg':fmt)];}
 if(fmt==='pdf'){const v=window.psGraphPdf?await psGraphPdf(o):null;if(v)return[v,base+'.pdf'];const c=render(o,true),s=atob(c.toDataURL('image/jpeg',.95).split(',')[1]),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return[new Blob([pdf(u,c.width,c.height)],{type:'application/pdf'}),base+'.pdf']}
 if(fmt==='svg'){if(window.PSExport&&window.PSExport.hasGraph()){const b=window.PSExport.toSvgBlob(o);if(b)return[b,base+'.svg']}let b=await cap('mExportSvg');
  if(!b){const c=render(o,false);b=new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+c.width+'" height="'+c.height+'" viewBox="0 0 '+c.width+' '+c.height+'"><image width="'+c.width+'" height="'+c.height+'" xlink:href="'+c.toDataURL('image/png')+'"/></svg>'],{type:'image/svg+xml'})}
  return[b,base+'.svg']}
 if(fmt==='zip'){const files=[];for(const f of['png','svg','pdf','csv','json'])try{const[b,n]=await make(f,o);files.push({n,d:new Uint8Array(await b.arrayBuffer())})}catch(e){}
  if(!files.length)throw new Error('Nothing to bundle — plot a graph or add data first.');return[zip(files),base+'_bundle.zip']}
 const cb=await cap('tbExportCsv');if(!cb)throw new Error('No worksheet data to export.');
 const rows=csvRows(await cb.text());
 if(fmt==='csv')return[cb,base+'.csv'];
 if(fmt==='tsv')return[new Blob([rows.map(r=>r.map(v=>String(v).replace(/[\t\n]+/g,' ')).join('\t')).join('\n')],{type:'text/tab-separated-values'}),base+'.tsv'];
 if(fmt==='json'){const h=rows[0].map((v,i)=>v||'col'+(i+1));return[new Blob([JSON.stringify(rows.slice(1).map(r=>{const q={};h.forEach((k,i)=>q[k]=num(r[i]??''));return q}),null,2)],{type:'application/json'}),base+'.json']}
 if(fmt==='xlsx'){if(!window.XLSX)throw new Error('Spreadsheet writer did not load — use CSV.');const ws=XLSX.utils.aoa_to_sheet(rows.map((r,i)=>i?r.map(num):r)),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Data');
  return[new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),base+'.xlsx']}
 throw new Error('Unknown format');
}

/* ---------- Export Center UI ---------- */
const TL=[['png','🖼','PNG','lossless'],['jpeg','📷','JPEG','small'],['webp','🌐','WebP','modern'],['svg','✒️','SVG','vector'],['pdf','📕','PDF','vector, A4'],['csv','📊','CSV','data'],['tsv','📋','TSV','tab data'],['json','🧾','JSON','data'],['xlsx','📗','Spreadsheet','.xlsx'],['zip','🗜','ZIP bundle','everything']];
const GR=['png','jpeg','webp','svg','pdf'];
let S={fmt:'png',preset:'0',scale:'2',bg:'#ffffff',title:false,legend:'auto',q:'0.92'};
try{Object.assign(S,JSON.parse(localStorage.getItem('ps-export')||'{}'))}catch(e){}
function open(){
 const old=$('psxCenter');if(old)old.remove();
 const ov=el('div','psx-ov');ov.id='psxCenter';
 const tile=f=>{const t=TL.find(x=>x[0]===f);return'<button class="psx-t" data-f="'+f+'"><span>'+t[1]+'</span><b>'+t[2]+'</b><small>'+t[3]+'</small></button>'};
 const sel=(id,a,v)=>'<select id="'+id+'">'+a.map(x=>'<option value="'+x[0]+'"'+(x[0]===v?' selected':'')+'>'+x[1]+'</option>').join('')+'</select>';
 ov.innerHTML='<div class="psx-sh"><h3><span>Export</span><span id="pxX" style="cursor:pointer;padding:0 6px">✕</span></h3>'+
 '<h4>Graph</h4><div class="psx-g">'+GR.map(tile).join('')+'</div><h4>Worksheet data</h4><div class="psx-g">'+['csv','tsv','json','xlsx'].map(tile).join('')+'</div><h4>Bundle</h4><div class="psx-g">'+tile('zip')+'</div>'+
 '<div id="pxO"><h4>Options</h4>'+
 '<div class="psx-r" id="pxRp"><label>Size</label>'+sel('pxP',PRE.map(p=>[p[0],p[1]]),S.preset)+'</div>'+
 '<div class="psx-r" id="pxRs"><label>Resolution</label>'+sel('pxS',[['1','1× screen'],['2','2× sharp'],['3','3× (~300 dpi)'],['4','4× large'],['6','6× max']],S.scale)+'</div>'+
 '<div class="psx-r" id="pxRb"><label>Background</label>'+sel('pxB',[['#ffffff','White'],['transparent','Transparent (PNG/WebP)'],['#f4f4f4','Light grey'],['#111111','Dark'],['theme','As shown']],S.bg)+'</div>'+
 '<div class="psx-r" id="pxRq"><label>Quality</label>'+sel('pxQ',[['1','Best'],['0.92','High'],['0.8','Medium'],['0.6','Small file']],S.q)+'</div>'+
 '<div class="psx-r" id="pxRl"><label>Legend</label>'+sel('pxLeg',[['auto','As shown on graph'],['show','Include Legend'],['hide','Hide Legend (Clean plot)']],S.legend||'auto')+'</div>'+
 '<div class="psx-r" id="pxRt"><label>Title</label><label style="flex:1"><input type="checkbox" id="pxT"'+(S.title?' checked':'')+'> Add graph title above plot</label></div></div>'+
 '<div class="psx-r"><label>File name</label><input type="text" id="pxN" placeholder="(graph title)"></div>'+
 '<div class="psx-i" id="pxI"></div>'+
 '<div class="psx-a"><button class="go" id="pxGo">⬇ Download</button><button id="pxCp">📋 Copy</button><button id="pxSh">📤 Share</button></div></div>';
 document.body.appendChild(ov);
 const g=id=>$(id);
 const opts=()=>{const n=(g('pxN').value||(($('chartTitle')||{}).value)||'plotstudio').trim().replace(/[^\w\- ]+/g,'_').slice(0,60)||'plotstudio';
  return{preset:g('pxP').value,scale:g('pxS').value,bg:g('pxB').value,q:g('pxQ').value,title:g('pxT').checked,legend:g('pxLeg').value||'auto',base:n}};
 const upd=()=>{const f=S.fmt,gr=GR.includes(f)||f==='zip',img=['png','jpeg','webp'].includes(f)||f==='pdf'||f==='zip';
  ov.querySelectorAll('.psx-t').forEach(b=>b.classList.toggle('on',b.dataset.f===f));
  g('pxO').style.display=gr?'':'none';g('pxRl').style.display=gr?'':'none';g('pxRp').style.display=g('pxRb').style.display=g('pxRt').style.display=img?'':'none';
  g('pxRs').style.display=img&&g('pxP').value==='0'?'':'none';g('pxRq').style.display=f==='jpeg'||f==='webp'?'':'none';
  const p=PRE.find(x=>x[0]===g('pxP').value);
  g('pxI').textContent=f==='svg'?'Exports true vector SVG shapes & typography across all 39+ chart types (including radial, PlotKit, heatmap, contour, violin, Pareto, stacked panels & 3D).':f==='zip'?'Downloads one .zip with PNG + SVG + PDF + CSV + JSON.':img&&p[2]?'Output: '+p[2]+' × '+p[3]+' px':img?'Output size follows the on-screen graph × resolution.':'Exports the whole worksheet.';
  g('pxCp').style.display=(f==='zip'||f==='xlsx'||f==='pdf')?'none':'';};
 ov.querySelectorAll('.psx-t').forEach(b=>b.onclick=()=>{S.fmt=b.dataset.f;upd()});
 ['pxP','pxS','pxB','pxQ','pxT','pxLeg'].forEach(i=>g(i).onchange=upd);upd();
 const close=()=>{try{localStorage.setItem('ps-export',JSON.stringify(S=Object.assign(S,{preset:g('pxP').value,scale:g('pxS').value,bg:g('pxB').value,q:g('pxQ').value,title:g('pxT').checked,legend:g('pxLeg').value})))}catch(e){}ov.remove()};
 g('pxX').onclick=close;ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
 const run=async fn=>{try{st('Preparing '+S.fmt.toUpperCase()+'…');const r=await make(S.fmt,opts());close();await fn(r[0],r[1])}catch(e){st('Export failed: '+e.message);const i=g('pxI');if(i){i.textContent='⚠ '+e.message;i.style.color='#c0392b'}}};
 g('pxGo').onclick=()=>run((b,n)=>window.psDeliver(b,n));
 g('pxCp').onclick=()=>run(async(b,n)=>{try{if(/^image\//.test(b.type)){const p=b.type==='image/png'?b:await new Promise(r=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);c.toBlob(r,'image/png')};i.src=URL.createObjectURL(b)});await navigator.clipboard.write([new ClipboardItem({'image/png':p})]);st('Graph copied to clipboard as an image.')}
  else{await navigator.clipboard.writeText(await b.text());st('Copied '+n+' to clipboard as text.')}}catch(e){st('Clipboard blocked here — downloading instead.');window.psDeliver(b,n)}});
 g('pxSh').onclick=()=>run(async(b,n)=>{try{const f=new File([b],n,{type:b.type});if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:n});else window.psDeliver(b,n)}catch(e){if(e&&e.name!=='AbortError')window.psDeliver(b,n)}});
}
window.psExportCenter=open;window.psExportDialog=open;
const hook=()=>{const b=$('psExpBtn');if(b){b.textContent='⬇ Export';b.title='Export graph or data — PNG, JPEG, WebP, SVG, PDF, CSV, JSON, XLSX, ZIP';b.onclick=e=>{e.stopPropagation();open()};return true}return false};
if(!hook()){let n=0;const t=setInterval(()=>{if(hook()||++n>40)clearInterval(t)},250)}
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='e'){e.preventDefault();e.stopImmediatePropagation();open()}},true);
const pb=$('tbExportPdf');if(pb)pb.onclick=e=>{e.stopPropagation();S.fmt='pdf';open()};
const mb=$('mExportReport');
try{(window.PSX||{}).bump&&PSX.bump('v135',222,'Export Center: reliable save path (Share / View fallback in previews and Android), PNG / JPEG / WebP / SVG / PDF / CSV / TSV / JSON / XLSX / ZIP bundle, size presets, copy and share');PSX.bump('v135',223,'Print prints only the graph, not the whole page (hi-res, fitted to the paper)');PSX.bump('v135',224,'Print options: graph, graph + statistics, graph + data points, graph + data + statistics, data + statistics; paper size, orientation, graph size, decimals, row limit, title and footer, remembered')}catch(e){}
})();
