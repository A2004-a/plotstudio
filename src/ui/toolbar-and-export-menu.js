/* ===== step 143: column designation from the header menu (X / Y / Label), move column left/right, set all others as Y ===== */
(function(){
 const P=window.PS80; if(!P||!P.headerItems) return;
 const cur=()=>(P.targetCols&&P.targetCols().length?P.targetCols():[P.curCol]).filter(i=>i>=0&&columns[i]);
 const done=m=>{renderSheet(); try{refreshColumnSelectors();}catch(e){} try{scheduleAutosave();}catch(e){} try{setStatus(m);}catch(e){}};
 const setT=(t,lab)=>()=>{const c=cur(); if(!c.length)return; snapshotState(); c.forEach(i=>{columns[i].type=t;}); done((c.length)+' column(s) set as '+lab);};
 const move=d=>()=>{const c=cur(); if(c.length!==1)return; const i=c[0],j=i+d; if(j<0||j>=columns.length)return; snapshotState();
   const t=columns[i]; columns[i]=columns[j]; columns[j]=t; done('Moved column '+(d<0?'left':'right'));};
 P.headerItems.unshift(
  ['Set as X (independent)',setT('X','X')],
  ['Set as Y (dependent)',setT('Y','Y')],
  ['Set as Label / text',setT('none','Label')],
  ['Make this X, all others Y',()=>{const c=cur(); if(c.length!==1)return; snapshotState(); columns.forEach((k,i)=>{k.type=(i===c[0])?'X':'Y';}); done('Column set as X, others as Y');}],
  ['Move column left',move(-1)],
  ['Move column right',move(1)]
 );
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',143,'Column header menu: set X/Y/Label, make X (others Y), move column left/right')}catch(e){}})();
;
/* ===== step 144: Ctrl+D fill down, Ctrl+R fill right, Ctrl+Shift+D fill series (numbers & Text1, Text2…); also added to the cell right-click menu ===== */
(function(){
 const sel=()=>{const q=window.selRangeBounds&&selRangeBounds(); if(q)return {c0:q.ciMin,c1:q.ciMax,r0:q.riMin,r1:Math.min(q.riMax,numRows-1)}; const tds=[...document.querySelectorAll('#sheet td.cell-selected, #sheet td.cell-range')]; if(!tds.length)return null;
   let c0=1e9,c1=-1,r0=1e9,r1=-1; tds.forEach(td=>{const i=td.querySelector('input'); if(!i)return; const c=+i.dataset.ci,r=+i.dataset.ri; c0=Math.min(c0,c);c1=Math.max(c1,c);r0=Math.min(r0,r);r1=Math.max(r1,r);});
   return c1<0?null:{c0,c1,r0,r1};};
 const done=m=>{renderSheet(); try{scheduleAutosave();}catch(e){} try{setStatus(m);}catch(e){}};
 const keep=b=>{ /* re-select the same block after re-render */
   setTimeout(()=>{try{const a=document.querySelector(`#sheet input[data-ci="${b.c0}"][data-ri="${b.r0}"]`),z=document.querySelector(`#sheet input[data-ci="${b.c1}"][data-ri="${b.r1}"]`);
     if(a&&z){selAnchor={ci:b.c0,ri:b.r0};selFocus={ci:b.c1,ri:b.r1};updateSelectionVisual();}}catch(e){}},30);};
 function down(){const b=sel(); if(!b||b.r1<=b.r0){try{setStatus('Select two or more rows to fill down.');}catch(e){} return;}
   snapshotState(); for(let c=b.c0;c<=b.c1;c++)for(let r=b.r0+1;r<=b.r1;r++)columns[c].values[r]=columns[c].values[b.r0]; done('Filled down '+(b.r1-b.r0)+' row(s)'); keep(b);}
 function right(){const b=sel(); if(!b||b.c1<=b.c0){try{setStatus('Select two or more columns to fill right.');}catch(e){} return;}
   snapshotState(); for(let r=b.r0;r<=b.r1;r++)for(let c=b.c0+1;c<=b.c1;c++)columns[c].values[r]=columns[b.c0].values[r]; done('Filled right'); keep(b);}
 function series(){const b=sel(); if(!b||b.r1<=b.r0){try{setStatus('Select a column range with a start value (and optionally a second value for the step).');}catch(e){} return;}
   snapshotState(); let n=0;
   for(let c=b.c0;c<=b.c1;c++){const v=columns[c].values, a=v[b.r0], a2=v[b.r0+1];
     const num=t=>String(t??'').trim()===''?NaN:Number(t), x0=num(a), x1=num(a2);
     const D=t=>/^\d{4}-\d\d-\d\d$/.test(t)?Date.parse(t+'T00:00:00Z'):NaN, d0=D(a), d1=D(a2);
     if(isFinite(d0)){ const st=isFinite(d1)&&b.r1-b.r0>=2?d1-d0:864e5; for(let r=b.r0+1;r<=b.r1;r++)v[r]=new Date(d0+st*(r-b.r0)).toISOString().slice(0,10); n++; continue; }
     if(a!==''&&!isNaN(x0)&&/^[\s+\-]?[\d.]/.test(String(a))){
       const hasStep=b.r1-b.r0>=2&&a2!==''&&!isNaN(x1)&&/^[\s+\-]?[\d.]/.test(String(a2)); const st=hasStep?x1-x0:1;
       const dec=Math.max((String(a).split('.')[1]||'').length,hasStep?(String(a2).split('.')[1]||'').length:0);
       for(let r=b.r0+(hasStep?2:1);r<=b.r1;r++){v[r]=String(+(x0+st*(r-b.r0)).toFixed(Math.max(dec,6)));} n++;
     } else { const m=String(a).match(/^(.*?)(\d+)$/); if(m){ for(let r=b.r0+1;r<=b.r1;r++)v[r]=m[1]+String(+m[2]+(r-b.r0)).padStart(m[2].length,'0'); n++; } }
   }
   done(n?'Filled series':'Nothing to extend: start with a number or text ending in a number'); keep(b);}
 document.addEventListener('keydown',e=>{
   if(!(e.ctrlKey||e.metaKey)||e.altKey) return;
   const t=e.target; if(!(t&&t.closest&&t.closest('#sheet td input[data-ci]'))) return;
   const k=e.key.toLowerCase();
   if(k==='d'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();down();}
   else if(k==='d'&&e.shiftKey){e.preventDefault();e.stopImmediatePropagation();series();}
   else if(k==='r'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();right();}
 },true);
 /* add to the cell context menu */
 new MutationObserver(ms=>{ms.forEach(m=>m.addedNodes.forEach(n=>{
   if(n.id!=='ps80Menu'||n.dataset.p144) return; const items=[...n.children]; const fd=items.find(d=>/^Fill down/.test(d.textContent)); if(!fd) return; n.dataset.p144=1;
   const mk=(label,fn,kb)=>{const d=document.createElement('div'); d.innerHTML=label+'<small>'+kb+'</small>'; d.tabIndex=0; d.onclick=()=>{n.remove();fn();}; return d;};
   const nd=mk('Fill right',right,'Ctrl+R'), ns=mk('Fill series',series,'Ctrl+Shift+D');
   fd.after(nd); nd.after(ns);
   fd.onclick=()=>{n.remove();down();};   /* use the version that keeps the selection */
 }));}).observe(document.body,{childList:true});
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',144,'Ctrl+D fill down, Ctrl+R fill right, Ctrl+Shift+D fill series (numeric step or Text1, Text2…)')}catch(e){}})();
;
/* ===== step 145: axis titles automatically show units — "Signal 1" + units "V" -> "Signal 1 (V)" (only when the title is the automatic Long Name) ===== */
(function(){
 if(!window.Chart||!Chart.register) return;
 const withUnits=txt=>{
   if(typeof txt!=='string'||!txt) return txt;
   const c=columns.find(k=>(k.longName||k.name)===txt&&k.units&&String(k.units).trim());
   if(!c) return txt; const u=String(c.units).trim();
   if(txt.indexOf('('+u+')')>=0||txt.indexOf('['+u+']')>=0) return txt;
   return txt+' ('+u+')';
 };
 Chart.register({id:'psAxisUnits',
  beforeLayout(chart){
   try{ const sc=chart.options&&chart.options.scales; if(!sc) return;
     ['x','y','y1'].forEach(k=>{const t=sc[k]&&sc[k].title; if(t&&t.display&&typeof t.text==='string'){t.text=withUnits(t.text);}});
   }catch(e){}
  }});
 /* show it in the axis-name placeholders as well */
 const ph=()=>{try{ const xs=document.getElementById('xColSelect'); const x=columns[+xs.value];
   const xi=document.getElementById('xAxisLabelInput'); if(x&&xi&&xi.placeholder.indexOf('(auto')===0) xi.placeholder='(auto: '+withUnits(x.longName||x.name)+')';
   const ys=document.querySelector('#yColChecklist input:checked'); const y=ys&&columns[+ys.value]; const yi=document.getElementById('yAxisLabelInput');
   if(y&&yi&&yi.placeholder.indexOf('(auto')===0) yi.placeholder='(auto: '+withUnits(y.longName||y.name)+')'; }catch(e){} };
 if(window.PS_REACTIVE && typeof PS_REACTIVE.onDirty==='function'){
   PS_REACTIVE.onDirty(['cols','sheet','axis'], ph);
 }
 const xSelEl=document.getElementById('xColSelect'), yClkEl=document.getElementById('yColChecklist');
 if(xSelEl) xSelEl.addEventListener('change', ph);
 if(yClkEl) yClkEl.addEventListener('change', ph);
 ph();
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',145,'Axis titles auto-append Units from the worksheet header, e.g. Signal 1 (V)')}catch(e){}})();
;
/* ===== step 146: Publication graph frame — closed box around the plot with inward ticks on all four sides (toggle "Frame" in the toolbar, remembered) ===== */
(function(){
 if(!window.Chart||!Chart.register) return;
 const KEY='ps_frame'; const get=()=>{try{return localStorage.getItem(KEY)!=='0';}catch(e){return true;}};
 let on=get();
 const NOFRAME=['pie','doughnut','polarArea','radar'];
 window._psToolbarFrameOn = () => !!on;
 window._psSetToolbarFrame = v => { on = !!v; try{localStorage.setItem(KEY, on?'1':'0');}catch(e){} const el = document.getElementById('psFrameCb'); if(el) el.checked = on; };
 Chart.register({id:'psFrame',
  afterDraw(chart){
   try{
    if(window._psAxisMasterActive && chart && chart.canvas && chart.canvas.id==='mainChart') return;
    if(!on) return; if(NOFRAME.indexOf(chart.config.type)>=0) return;
    const a=chart.chartArea, X=chart.scales&&chart.scales.x, Y=chart.scales&&chart.scales.y; if(!a||!X||!Y) return;
    const ctx=chart.ctx, ink=getComputedStyle(document.body).getPropertyValue('--ink').trim()||'#000';
    ctx.save(); ctx.strokeStyle=ink; ctx.lineWidth=1.2; ctx.lineJoin='miter';
    const x0=Math.round(a.left)+.5,x1=Math.round(a.right)+.5,y0=Math.round(a.top)+.5,y1=Math.round(a.bottom)+.5;
    ctx.strokeRect(x0,y0,x1-x0,y1-y0);
    const T=5; ctx.beginPath();
    (X.ticks||[]).forEach((t,i)=>{const px=Math.round(X.getPixelForTick(i))+.5; if(px<x0||px>x1)return; ctx.moveTo(px,y1);ctx.lineTo(px,y1-T);ctx.moveTo(px,y0);ctx.lineTo(px,y0+T);});
    const Y1=chart.scales&&chart.scales.y1;
    (Y.ticks||[]).forEach((t,i)=>{const py=Math.round(Y.getPixelForTick(i))+.5; if(py<y0||py>y1)return; ctx.moveTo(x0,py);ctx.lineTo(x0+T,py); if(!Y1){ctx.moveTo(x1,py);ctx.lineTo(x1-T,py);} });
    ctx.stroke();
    if(Y1&&Y1.ticks){
      ctx.beginPath();
      const y1Col=(Y1.options&&Y1.options.ticks&&Y1.options.ticks.color)||ink;
      ctx.strokeStyle=y1Col;
      Y1.ticks.forEach((t,i)=>{const py=Math.round(Y1.getPixelForTick(i))+.5; if(py>=y0&&py<=y1){ctx.moveTo(x1,py);ctx.lineTo(x1-T,py);} });
      ctx.stroke();
    }
    ctx.restore();
   }catch(e){}
  }});
 /* toolbar toggle */
 const grp=document.getElementById('logY'); if(!grp) return; const host=grp.closest('label')||grp; 
 const lab=document.createElement('label'); lab.className='mini'; lab.title='Publication closed frame with inward ticks';
 const cb=document.createElement('input'); cb.type='checkbox'; cb.id='psFrameCb'; cb.checked=on; lab.appendChild(cb); lab.appendChild(document.createTextNode(' Frame'));
 host.after(lab);
 cb.onchange=()=>{
  on=cb.checked;
  try{localStorage.setItem(KEY,on?'1':'0');}catch(e){}
  window._psAxisFrame = window._psAxisFrame || { on:false };
  window._psAxisFrame.on = !!on;
  if(!on && window._psStyle && window._psStyle.frame) window._psStyle.frame = false;
  Object.values(Chart.instances||{}).forEach(c=>{try{c.update('none');}catch(e){try{c.draw();}catch(_){}}});
 };
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',146,'Publication closed graph frame with inward ticks (toggle in toolbar)')}catch(e){}})();
;
/* ===== step 147: "Export image…" dialog — PNG / JPEG / WebP, 1×–6× resolution (≈ DPI), background white / transparent / as shown ===== */
(function(){
 const $=id=>document.getElementById(id);
 function chartInst(){ try{return Chart.getChart('mainChart')||Object.values(Chart.instances||{})[0];}catch(e){return null;} }
 function open(){
  const has=window.PSExport?window.PSExport.hasGraph():!!chartInst();
  if(!has){try{setStatus('Plot a graph first, then export.');}catch(e){} return;}
  if($('psExpDlg')) $('psExpDlg').remove();
  const sz=window.PSExport?window.PSExport.graphSize():(function(){const c=chartInst().canvas;return{w:c.clientWidth||c.width,h:c.clientHeight||c.height};})();
  const w0=sz.w,h0=sz.h;
  const d=document.createElement('div'); d.id='psExpDlg';
  d.innerHTML=`<div class="box"><h3><span>Export Graph Image</span><span style="cursor:pointer" id="peX">✕</span></h3>
   <div class="row"><label>Format</label><select id="peFmt"><option value="png">PNG (lossless)</option><option value="jpeg">JPEG</option><option value="webp">WebP</option></select></div>
   <div class="row"><label>Resolution</label><select id="peScale"><option value="1">1× (screen, 96 dpi)</option><option value="2" selected>2× (192 dpi)</option><option value="3">3× (300 dpi)</option><option value="4">4× (384 dpi)</option><option value="6">6× (576 dpi)</option></select></div>
   <div class="row"><label>Background</label><select id="peBg"><option value="white">White</option><option value="transparent">Transparent (PNG/WebP)</option><option value="theme">As shown</option></select></div>
   <div class="row"><label>Legend</label><select id="peLeg"><option value="auto">As shown on graph</option><option value="show">Include Legend</option><option value="hide">Hide Legend (Clean plot)</option></select></div>
   <div class="info" id="peInfo"></div>
   <div class="btns"><button id="peCancel">Cancel</button><button class="go" id="peGo">Export</button></div></div>`;
  document.body.appendChild(d);
  const info=()=>{const s=+$('peScale').value; $('peInfo').textContent='Output size: '+Math.round(w0*s)+' × '+Math.round(h0*s)+' px'; };
  $('peScale').onchange=info; info();
  const close=()=>d.remove(); $('peX').onclick=$('peCancel').onclick=close; d.addEventListener('mousedown',e=>{if(e.target===d)close();});
  $('peGo').onclick=()=>{
   const s=+$('peScale').value, fmt=$('peFmt').value, bg=$('peBg').value;
   let url;
   try{
    const outBg=(bg==='transparent'&&fmt==='jpeg')?'#ffffff':(bg==='white'?'#ffffff':bg);
    const legMode=$('peLeg')?$('peLeg').value:'auto';
    const c=window.PSExport.renderToCanvas({preset:'0',scale:s,bg:outBg,title:false,legend:legMode}, fmt==='jpeg');
    url=c.toDataURL('image/'+fmt,0.95);
   }catch(e){ try{setStatus('Export failed: '+e.message);}catch(_){} }
   if(url){ const t=(($('chartTitle')&&$('chartTitle').value)||'graph').replace(/[^\w\- ]+/g,'_'); const fn=t+'_'+s+'x.'+(fmt==='jpeg'?'jpg':fmt);
     triggerDownload(url,fn); try{setStatus('Exported '+fn);}catch(e){} }
   close();
  };
 }
 window.psExportDialog=open;
 /* add to the Export ▾ menu from step 140 */
 new MutationObserver(ms=>{ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.id!=='psExpPop'||n.dataset.p147)return; n.dataset.p147=1;
   const b=document.createElement('button'); b.textContent='🖼 Image… (format / dpi / background)'; b.onclick=ev=>{ev.stopPropagation();n.remove();open();}; n.insertBefore(b,n.firstChild); }));}).observe(document.body,{childList:true});
 document.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='e'){e.preventDefault();open();} });
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',147,'Export image dialog: PNG/JPEG/WebP, up to 6x resolution, background choice (Ctrl+Shift+E)')}catch(e){}})();
;
/* ===== step 148: the menu-bar Search box now opens the command palette (it used to say "not implemented"); palette readable in dark mode ===== */
(function(){
 const s=document.getElementById('omSearch'); if(!s) return;
 const btn=[...document.querySelectorAll('#menubar .m-stub')].find(b=>b.dataset.en==='⌘ Commands'||/Commands/.test(b.textContent));
 s.placeholder='Search'; s.title='Search commands (Ctrl+K)'; s.setAttribute('aria-label','Search commands (Ctrl+K)');
 s.onkeydown=null;
 s.addEventListener('focus',()=>{ const q=s.value; s.blur(); if(btn) btn.click(); else document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));
   setTimeout(()=>{const i=document.getElementById('cpQ'); if(i){ if(q){i.value=q;i.dispatchEvent(new Event('input'));} i.focus(); }},40); });
 s.addEventListener('click',()=>{ if(document.activeElement!==s) s.dispatchEvent(new Event('focus')); });
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',148,'Menu-bar Search box opens the command palette; palette themed for dark mode')}catch(e){}})();
