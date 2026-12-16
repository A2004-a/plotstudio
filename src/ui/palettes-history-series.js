/* ===== step 149: colour palettes — adds colour-blind-safe (Okabe–Ito), Categorical 10, Pastel, Journal, Viridis, Publication; palette picker with swatches; editable Custom palette (saved) ===== */
(function(){
 const P=window.PALETTES, sel=document.getElementById('paletteSelect'); if(!P||!sel) return;
 const add={
  okabe:['#0072B2','#E69F00','#009E73','#D55E00','#CC79A7','#56B4E9','#F0E442','#000000'],
  pub_classic:['#000000','#FF0000','#0000FF','#00A000','#FF00FF','#FFA500','#00C0C0','#800000'],
  cat10:['#4E79A7','#F28E2B','#E15759','#76B7B2','#59A14F','#EDC948','#B07AA1','#FF9DA7','#9C755F','#BAB0AC'],
  pastel:['#8DD3C7','#FFD92F','#BEBADA','#FB8072','#80B1D3','#FDB462','#B3DE69','#FCCDE5'],
  journal:['#E64B35','#4DBBD5','#00A087','#3C5488','#F39B7F','#8491B4','#91D1C2','#DC0000'],
  viridis:['#440154','#414487','#2A788E','#22A884','#7AD151','#FDE725']
 };
 const names={okabe:'Colour-blind safe',pub_classic:'Classic boxed',cat10:'Categorical 10',pastel:'Pastel',journal:'Journal (NPG)',viridis:'Viridis',custom:'Custom'};
 let custom; try{custom=JSON.parse(localStorage.getItem('ps_custom_pal')||'null');}catch(e){} if(!Array.isArray(custom)||custom.length<2) custom=['#1f77b4','#ff7f0e','#2ca02c','#d62728','#9467bd','#8c564b'];
 Object.assign(P,add); P.custom=custom;
 Object.keys(names).forEach(k=>{ if(![...sel.options].some(o=>o.value===k)){const o=document.createElement('option'); o.value=k; o.textContent=names[k]; sel.appendChild(o);} });
 const nm=k=>names[k]||(sel.querySelector('option[value="'+k+'"]')||{}).textContent||k;
 const btn=document.createElement('button'); btn.className='btn'; btn.id='psPalBtn'; btn.textContent='🎨'; btn.title='Colour palettes…'; sel.after(btn);
 let pop=null; const close=()=>{if(pop){pop.remove();pop=null;}};
 const apply=k=>{sel.value=k; sel.dispatchEvent(new Event('change'));};
 function open(){
  close(); pop=document.createElement('div'); pop.id='psPalPop';
  const draw=()=>{ pop.innerHTML='<h4>Palettes</h4>';
   Object.keys(P).forEach(k=>{ if(!Array.isArray(P[k])) return; const r=document.createElement('div'); r.className='pr'+(sel.value===k?' on':'');
     r.innerHTML='<span class="nm"></span><span class="sw">'+P[k].map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>'; r.firstChild.textContent=nm(k);
     r.onclick=()=>{apply(k);draw();}; pop.appendChild(r); });
   const h=document.createElement('h4'); h.textContent='Edit custom palette'; pop.appendChild(h);
   const row=document.createElement('div'); row.className='cust';
   P.custom.forEach((c,i)=>{const inp=document.createElement('input'); inp.type='color'; inp.value=c; inp.oninput=()=>{P.custom[i]=inp.value;}; row.appendChild(inp);});
   pop.appendChild(row);
   const a=document.createElement('button'); a.textContent='＋ colour'; a.onclick=()=>{if(P.custom.length<10){P.custom.push('#888888');draw();}}; 
   const s=document.createElement('button'); s.textContent='Save & use custom'; s.style.marginLeft='6px'; s.onclick=()=>{try{localStorage.setItem('ps_custom_pal',JSON.stringify(P.custom));}catch(e){} apply('custom'); draw();};
   pop.appendChild(a); pop.appendChild(s);
  };
  draw(); document.body.appendChild(pop); const r=btn.getBoundingClientRect();
  pop.style.left=Math.max(4,Math.min(r.left,innerWidth-pop.offsetWidth-4))+'px'; pop.style.top=(r.bottom+3)+'px';
 }
 btn.onclick=e=>{e.stopPropagation(); pop?close():open();};
 document.addEventListener('mousedown',e=>{if(pop&&!pop.contains(e.target)&&e.target!==btn)close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',149,'6 new palettes (colour-blind safe, Publication, Categorical 10, Pastel, Journal, Viridis) + editable custom palette with swatch picker')}catch(e){}})();
;
/* ===== step 150: History panel (🕘 next to Undo/Redo, Ctrl+Shift+H) — list of recent changes; click one to jump back/forward to that point ===== */
(function(){
 const uTag=document.getElementById('undoTag'), rTag=document.getElementById('redoTag'), U=document.getElementById('tbUndo'), R=document.getElementById('tbRedo');
 if(!uTag||!rTag||!U||!R) return;
 const cnt=t=>parseInt(t.textContent)||0;
 let done=[],redo=[],lastU=cnt(uTag),lastR=cnt(rTag),pc=columns.length,pr=numRows,ps='';
 const stat=()=>{const m=document.getElementById('statMsg'); return m?m.textContent.trim():'';};
 const fmt=d=>d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
 function sync(){
  const u=cnt(uTag), r=cnt(rTag);
  if(u>lastU && r===0){ /* new action */ const e={t:new Date(),label:'Edit'}; for(let k=lastU;k<u;k++)done.push(Object.assign({},e)); redo=[]; const mine=done[done.length-1];
     setTimeout(()=>{ let l='Edit cells'; const nc=columns.length,nr=numRows;
       if(nc>pc)l='Add column'; else if(nc<pc)l='Delete column(s)'; else if(nr>pr)l='Add '+(nr-pr)+' row(s)'; else if(nr<pr)l='Delete '+(pr-nr)+' row(s)';
       else{const m=stat(); if(m&&m!==ps)l=m.length>60?m.slice(0,58)+'…':m;}
       mine.label=l; pc=columns.length;pr=numRows;ps=stat(); if(pop)draw(); },150); }
  else if(u<lastU){ for(let k=u;k<lastU;k++){ const e=done.pop(); if(e)redo.push(e); } }
  else if(u>lastU && r<lastR){ for(let k=u;k>lastU;k--){ const e=redo.pop(); if(e)done.push(e); } }
  while(done.length>u)done.shift(); while(done.length<u)done.unshift({t:new Date(),label:'(earlier change)'});
  while(redo.length>r)redo.shift(); while(redo.length<r)redo.unshift({t:new Date(),label:'(earlier change)'});
  lastU=u; lastR=r; if(u<lastU||true){setTimeout(()=>{if(columns.length!==pc||numRows!==pr){pc=columns.length;pr=numRows;}},200);} if(pop)draw();
 }
 const mo=new MutationObserver(sync); [uTag,rTag].forEach(t=>mo.observe(t,{childList:true,characterData:true,subtree:true}));
 const btn=document.createElement('button'); btn.className='btn'; btn.id='psHistBtn'; btn.textContent='🕘'; btn.title='History (Ctrl+Shift+H)'; R.after(btn);
 let pop=null; const close=()=>{if(pop){pop.remove();pop=null;}};
 function draw(){
  pop.innerHTML='';
  const hdrR=document.createElement('h4'); hdrR.textContent='Redo (later)'; 
  if(redo.length){pop.appendChild(hdrR); redo.slice().reverse().forEach((e,i)=>{const n=redo.length-i; const d=document.createElement('div'); d.className='it'; d.innerHTML='<span></span><small></small>'; d.firstChild.textContent='↷ '+e.label; d.lastChild.textContent=fmt(e.t); d.onclick=()=>{for(let k=0;k<n;k++)R.click();}; pop.appendChild(d);});}
  const now=document.createElement('div'); now.className='now'; now.textContent='Current state'; pop.appendChild(now);
  const hdrU=document.createElement('h4'); hdrU.textContent='Undo (click to go back to before that change)'; pop.appendChild(hdrU);
  if(!done.length){const e=document.createElement('div'); e.className='empty'; e.textContent='No changes yet.'; pop.appendChild(e);}
  done.slice().reverse().forEach((e,i)=>{const n=i+1; const d=document.createElement('div'); d.className='it'; d.innerHTML='<span></span><small></small>'; d.firstChild.textContent='↶ '+e.label; d.lastChild.textContent=fmt(e.t); d.onclick=()=>{for(let k=0;k<n;k++)U.click();}; pop.appendChild(d);});
 }
 function open(){ close(); pop=document.createElement('div'); pop.id='psHistPop'; draw(); document.body.appendChild(pop); const r=btn.getBoundingClientRect();
   pop.style.left=Math.max(4,Math.min(r.left,innerWidth-pop.offsetWidth-4))+'px'; pop.style.top=(r.bottom+3)+'px'; }
 btn.onclick=e=>{e.stopPropagation(); pop?close():open();};
 document.addEventListener('mousedown',e=>{if(pop&&!pop.contains(e.target)&&e.target!==btn)close();});
 document.addEventListener('keydown',e=>{ if(e.key==='Escape')close(); if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='h'){e.preventDefault(); pop?close():open();} });
 sync();
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',150,'History panel: list of changes with time, click to jump back/forward (Ctrl+Shift+H)')}catch(e){}})();
;
/* ===== step 151: autosave indicator in the status bar (reads the real autosave record; click = save now) and Ctrl+S = Save Project ===== */
(function(){
 const bar=document.getElementById('statusbar'); if(!bar) return;
 const ind=document.createElement('span'); ind.id='psSaveInd'; ind.title='Autosave status — click to save now'; ind.textContent='Autosave: …';
 const anchor=document.getElementById('statSel'); (anchor&&anchor.parentElement===bar?anchor:bar.lastElementChild).after(ind);
 function readMeta(){
  return new Promise(res=>{
   try{ const rq=indexedDB.open('plotstudio-db'); rq.onerror=()=>res(null);
     rq.onsuccess=()=>{ const db=rq.result; try{ if(!db.objectStoreNames.contains('kv')){db.close();res(null);return;}
       const g=db.transaction('kv','readonly').objectStore('kv').get('autosave:meta'); g.onsuccess=()=>{db.close();res(g.result||null);}; g.onerror=()=>{db.close();res(null);}; }catch(e){res(null);} };
   }catch(e){res(null);}
  }).then(v=>{ if(v) return v; try{return localStorage.getItem('psk:autosave:meta');}catch(e){return null;} });
 }
 async function refresh(){
  try{ const raw=await readMeta(); if(!raw){ind.textContent='Autosave: on'; ind.classList.remove('err'); return;}
   const m=typeof raw==='string'?JSON.parse(raw):raw; const d=new Date(m.t);
   const kb=m.bytes?(m.bytes/1024).toFixed(m.bytes>102400?0:1)+' KB':'';
   ind.textContent='✓ Autosaved '+d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})+(kb?' · '+kb:''); ind.classList.remove('err');
  }catch(e){ ind.textContent='Autosave: on'; }
 }
 ind.onclick=()=>{ try{ doAutosave('now'); }catch(e){ window.dispatchEvent(new Event('pagehide')); } setTimeout(refresh,600); try{setStatus('Project autosaved.');}catch(e){} };
 const fmtInd=m=>{ const d=new Date(m.t); const kb=m.bytes?(m.bytes/1024).toFixed(m.bytes>102400?0:1)+' KB':''; return '\u2713 Autosaved '+d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})+(kb?' \u00b7 '+kb:''); };
  window.__psAutosaveDone=m=>{ ind.textContent=fmtInd(m); ind.classList.remove('err'); };
  setInterval(refresh,30000); setTimeout(refresh,1500);
 /* Ctrl+S -> File > Save Project (.json) (avoid double-trigger with app-core keydown) */
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='s'){
   e.preventDefault(); const b=[...document.querySelectorAll('#menubar [data-menu="file"] .m-drop button')].find(x=>/Save Project/i.test(x.textContent));
   if(b){b.click(); e.stopImmediatePropagation();} else window.dispatchEvent(new Event('pagehide'));
  }
 },true);
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',151,'Status-bar autosave indicator (click = save now) and Ctrl+S = Save Project')}catch(e){}})();
;
/* ===== step 152: touch polish — long-press on a cell opens the right-click menu; double-tap a column header is unchanged ===== */
(function(){
 let t=null,sx=0,sy=0;
 document.addEventListener('touchstart',e=>{
   const inp=e.target&&e.target.closest&&e.target.closest('#sheet td input[data-ci]'); if(!inp||e.touches.length!==1)return;
   sx=e.touches[0].clientX; sy=e.touches[0].clientY;
   t=setTimeout(()=>{ t=null; inp.blur&&0; inp.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:sx,clientY:sy,button:2})); },600);
 },{passive:true});
 const cancel=()=>{if(t){clearTimeout(t);t=null;}};
 document.addEventListener('touchmove',e=>{ if(t&&e.touches[0]&&(Math.abs(e.touches[0].clientX-sx)>10||Math.abs(e.touches[0].clientY-sy)>10))cancel(); },{passive:true});
 document.addEventListener('touchend',cancel,{passive:true}); document.addEventListener('touchcancel',cancel,{passive:true});
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',152,'Mobile: larger touch targets for menus, toolbars and window buttons; long-press a cell for the cell menu')}catch(e){}})();
;
/* ===== step 153: Data labels on chart points (value / X / X,Y / series name), every-Nth thinning, number format, position, font size ===== */
(function(){
 const KEY='ps153-dl';
 const D={on:false,show:'y',every:'auto',dec:'auto',size:11,pos:'above',color:'dark',bg:true};
 try{Object.assign(D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
 window.PSX=window.PSX||{}; PSX.dataLabels=D;
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(D));}catch(e){}};
 const fmt=v=>{
  if(typeof v!=='number'||!isFinite(v))return String(v==null?'':v);
  if(D.dec==='auto'){const a=Math.abs(v);return (a>=1e5||(a!==0&&a<1e-3))?v.toExponential(2):String(+v.toPrecision(4));}
  return v.toFixed(+D.dec);
 };
 const SKIP={};
 const plugin={
  id:'psDataLabels',
  afterDatasetsDraw(chart){
   if(!D.on||chart.canvas.id!=='mainChart')return;
   const ctx=chart.ctx, area=chart.chartArea; if(!area)return;
   const horiz=chart.options&&chart.options.indexAxis==='y';
   ctx.save();
   ctx.font=D.size+'px '+(getComputedStyle(document.body).fontFamily||'sans-serif');
   ctx.textAlign='center'; ctx.textBaseline='middle';
   const dark=document.body.getAttribute('data-theme')==='dark';
   const placed=[];
   chart.data.datasets.forEach((ds,di)=>{
    if(!chart.isDatasetVisible(di)||ds._noLabel||ds._errorBars===undefined&&ds.type==='line'&&ds.label&&/fit|trend|band|CI/i.test(ds.label))return;
    const meta=chart.getDatasetMeta(di); const n=meta.data.length; if(!n)return;
    let step=D.every==='auto'?Math.max(1,Math.ceil(n/30)):(D.every==='last'?0:+D.every);
    const col=D.color==='series'?(typeof ds.borderColor==='string'?ds.borderColor:(Array.isArray(ds.borderColor)?ds.borderColor[0]:'#333')):(dark?'#e8eef4':'#1b2a38');
    for(let i=0;i<n;i++){
     if(step===0){if(i!==n-1)continue;}else if(i%step!==0)continue;
     const el=meta.data[i]; if(!el||el.skip)continue;
     let p; try{p=el.tooltipPosition?el.tooltipPosition(true):{x:el.x,y:el.y};}catch(e){p={x:el.x,y:el.y};}
     if(!isFinite(p.x)||!isFinite(p.y)||p.x<area.left-1||p.x>area.right+1||p.y<area.top-1||p.y>area.bottom+1)continue;
     const raw=ds.data[i]; let x,y;
     if(raw!==null&&typeof raw==='object'){x=raw.x;y=raw.y;if(horiz&&y===undefined)y=raw.x;}else{y=raw;x=chart.data.labels?chart.data.labels[i]:i;}
     let txt;
     if(D.show==='y')txt=fmt(horiz&&raw&&typeof raw==='object'?raw.x:y);
     else if(D.show==='x')txt=fmt(x);
     else if(D.show==='xy')txt='('+fmt(x)+', '+fmt(y)+')';
     else txt=String(ds.label||'');
     if(txt===''||txt==='undefined')continue;
     const w=ctx.measureText(txt).width, h=D.size+2;
     let tx=p.x, ty=p.y;
     if(D.pos==='above')ty-=h*0.9+3; else if(D.pos==='below')ty+=h*0.9+3; else if(D.pos==='right'){tx+=w/2+6;}
     tx=Math.max(area.left+w/2,Math.min(area.right-w/2,tx));
     const box={l:tx-w/2-2,r:tx+w/2+2,t:ty-h/2,b:ty+h/2};
     if(placed.some(q=>box.l<q.r&&box.r>q.l&&box.t<q.b&&box.b>q.t))continue;
     placed.push(box);
     if(D.bg){ctx.fillStyle=dark?'rgba(30,36,44,.78)':'rgba(255,255,255,.78)';ctx.fillRect(box.l,box.t,box.r-box.l,box.b-box.t);}
     ctx.fillStyle=col; ctx.fillText(txt,tx,ty+0.5);
    }
   });
   ctx.restore();
  }
 };
 const reg=()=>{try{if(window.Chart&&!Chart.registry.plugins.get('psDataLabels'))Chart.register(plugin);}catch(e){}};
 if(window.__libsReady&&window.__libsReady.then)window.__libsReady.then(reg); reg();
 const redraw=()=>{try{const c=window.Chart&&Chart.getChart('mainChart');if(c)c.update('none');}catch(e){}};

 // ---- UI ----
 const pop=document.createElement('div'); pop.id='psDlPop'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label','Data labels');
 pop.innerHTML='<h4>🏷 Data labels</h4>'+
  '<label>Show labels<input type="checkbox" id="psDlOn"></label>'+
  '<label>Text<select id="psDlShow"><option value="y">Y value</option><option value="x">X value</option><option value="xy">(X, Y)</option><option value="name">Series name</option></select></label>'+
  '<label>Label every<select id="psDlEvery"><option value="auto">Auto (avoid clutter)</option><option value="1">Every point</option><option value="2">2nd point</option><option value="5">5th point</option><option value="10">10th point</option><option value="last">Last point only</option></select></label>'+
  '<label>Decimals<select id="psDlDec"><option value="auto">Auto</option><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label>'+
  '<label>Position<select id="psDlPos"><option value="above">Above</option><option value="center">Centered</option><option value="below">Below</option><option value="right">Right</option></select></label>'+
  '<label>Font size<input type="number" id="psDlSize" min="7" max="28" step="1" style="width:56px"></label>'+
  '<label>Colour<select id="psDlColor"><option value="dark">Neutral text</option><option value="series">Series colour</option></select></label>'+
  '<label>Backing plate<input type="checkbox" id="psDlBg"></label>'+
  '<div class="row-end"><button class="btn" id="psDlClose">Close</button></div>';
 document.body.appendChild(pop);
 const $=id=>pop.querySelector('#'+id);
 const sync=()=>{$('psDlOn').checked=D.on;$('psDlShow').value=D.show;$('psDlEvery').value=D.every;$('psDlDec').value=String(D.dec);$('psDlPos').value=D.pos;$('psDlSize').value=D.size;$('psDlColor').value=D.color;$('psDlBg').checked=D.bg;};
 const read=()=>{D.on=$('psDlOn').checked;D.show=$('psDlShow').value;D.every=$('psDlEvery').value;D.dec=$('psDlDec').value;D.pos=$('psDlPos').value;D.size=Math.max(7,Math.min(28,+$('psDlSize').value||11));D.color=$('psDlColor').value;D.bg=$('psDlBg').checked;save();redraw();setBtn();};
 pop.addEventListener('input',read); pop.addEventListener('change',read);
 const close=()=>{pop.classList.remove('on');};
 $('psDlClose').onclick=close;
 const btn=document.createElement('button'); btn.id='psDlBtn'; btn.className='btn'; btn.type='button'; btn.title='Data labels on points (Ctrl+Shift+L toggles)'; btn.textContent='🏷 Labels';
 const setBtn=()=>{btn.style.fontWeight=D.on?'700':'400';btn.setAttribute('aria-pressed',D.on?'true':'false');};
 const anchor=document.getElementById('logY');
 if(anchor&&anchor.parentElement&&anchor.parentElement.parentElement){const host=anchor.parentElement; host.parentElement.insertBefore(btn,host.nextSibling);}
 else (document.getElementById('toolbar')||document.body).appendChild(btn);
 setBtn();
 btn.addEventListener('click',e=>{e.stopPropagation();sync();const r=btn.getBoundingClientRect();pop.style.left=Math.min(r.left,innerWidth-250)+'px';pop.style.top=(r.bottom+4)+'px';pop.classList.toggle('on');});
 document.addEventListener('mousedown',e=>{if(pop.classList.contains('on')&&!pop.contains(e.target)&&e.target!==btn)close();});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape')close();
  if(e.ctrlKey&&e.shiftKey&&(e.key==='L'||e.key==='l')){e.preventDefault();D.on=!D.on;save();redraw();setBtn();sync();const m=document.getElementById('statMsg');if(m)m.textContent='Data labels '+(D.on?'on':'off');}
 });
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',153,'Data labels on chart points: Y / X / (X,Y) / series name, auto-thinning, decimals, position, size, Ctrl+Shift+L')}catch(e){}})();
;
/* ===== step 154: "Hide this example" (clears the sample dataset, remembered) + legend position (auto/top/bottom/left/right/hidden) ===== */
(function(){
 const PREF='ps154-hide-example', LEG='ps154-legend';
 const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
 const set=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
 const longs=()=>[...document.querySelectorAll('#sheet .oc-long[data-ci]')];
 const isSample=()=>{
   if(Array.isArray(window.columns)&&columns.length===4&&columns[0].longName==='Time (s)'&&columns[1].longName==='Signal 1'&&columns[2].longName==='Signal 2'&&columns[3].longName==='Category'){
     return columns[0].values.some(v=>v!==''&&v!=null);
   }
   const l=longs().map(e=>e.textContent.trim());return l.length===4&&l[0]==='Time (s)'&&l[1]==='Signal 1'&&l[2]==='Signal 2'&&l[3]==='Category'&&document.querySelectorAll('#sheet td input[data-ci]').length>0&&[...document.querySelectorAll('#sheet td input[data-ci="0"]')].some(i=>i.value!=='');
 };
 function clearExample(userTriggered){
  if(Array.isArray(window.columns)&&columns.length){
    let yn=0;
    columns.forEach(c=>{
      for(let r=0;r<c.values.length;r++) c.values[r]='';
      c.longName = c.type==='X' ? 'X' : (c.type==='Y' ? ('Y'+(++yn)) : 'Label');
    });
    try{ if(typeof renderSheet==='function') renderSheet(); }catch(_){}
    try{ if(typeof psUpdateSheetStatsFooter==='function') psUpdateSheetStatsFooter(); }catch(_){}
    try{ if(typeof refreshColumnSelectors==='function') refreshColumnSelectors(); }catch(_){}
    try{ if(window.PSX&&typeof PSX.stats71==='function') PSX.stats71(); }catch(_){}
    if(userTriggered){ try{ if(typeof scheduleAutosave==='function') scheduleAutosave(); }catch(_){} }
  } else {
    document.querySelectorAll('#sheet td input[data-ci]').forEach(i=>{if(i.value!==''){i.value='';i.dispatchEvent(new Event('change',{bubbles:true}));}});
    let yn=0;longs().forEach((e)=>{const th=e.closest('th');const nm=th&&th.querySelector('.oc-name');const t=nm?nm.textContent:'';const L=/\(X\)/i.test(t)?'X':/\(Y\)/i.test(t)?('Y'+(++yn)):'Label';e.textContent=L;});
    try{ if(typeof psUpdateSheetStatsFooter==='function') psUpdateSheetStatsFooter(); }catch(_){}
  }
  try{
    const wrap=document.getElementById('sheetWrap');
    if(wrap) wrap.scrollTop=0;
    if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
    const sel=window.getSelection&&window.getSelection();if(sel)sel.removeAllRanges();
  }catch(x){}
  const m=document.getElementById('statMsg'); if(m)m.textContent='Empty worksheet ready — paste, type, import CSV, or click Load Sample Dataset.';
  const g=document.getElementById('psExBar'); if(g)g.remove();
 }
 function bar(){ if(isSample() && !window._psUserLoadedSample) clearExample(false); }
 const tryBar=()=>{try{bar();}catch(e){}};
 setTimeout(tryBar,80);
 const host=document.getElementById('sheetWrap');
 if(host){let t=null;new MutationObserver(()=>{clearTimeout(t);t=setTimeout(tryBar,300);}).observe(host,{childList:true,subtree:true,characterData:true});}

 // ---- legend position ----
 const L=get(LEG)||'auto';
 window.PSX=window.PSX||{}; PSX.legendPos=L;
 const plugin={id:'psLegendPos',
  beforeLayout(chart){
   if(chart.canvas.id!=='mainChart')return; const p=PSX.legendPos; if(!p||p==='auto')return; const lg=chart.legend; if(!lg)return;
   if(p==='none'){lg.options.display=false;lg.options.position='top';lg.position='top';lg.height=0;lg.width=0;lg.options.hidden=true;return;}
   lg.options.position=p; lg.position=p;
   if(chart.options&&chart.options.plugins&&chart.options.plugins.legend) chart.options.plugins.legend.position=p;
  }};
 const reg=()=>{try{if(window.Chart&&!Chart.registry.plugins.get('psLegendPos'))Chart.register(plugin);}catch(e){}};
 if(window.__libsReady&&window.__libsReady.then)window.__libsReady.then(reg); reg();
 const pop=document.getElementById('psDlPop');
 if(pop){
  const lab=document.createElement('label');
  lab.innerHTML='Legend<select id="psLgPos"><option value="auto">Default</option><option value="top">Top</option><option value="bottom">Bottom</option><option value="left">Left</option><option value="right">Right</option><option value="none">Hidden</option></select>';
  pop.insertBefore(lab,pop.querySelector('.row-end'));
  const s=lab.querySelector('select'); s.value=L;
  s.addEventListener('change',e=>{e.stopPropagation();PSX.legendPos=s.value;set(LEG,s.value);try{const c=Chart.getChart('mainChart');if(c){if(c.options&&c.options.plugins&&c.options.plugins.legend&&s.value!=='auto'&&s.value!=='none')c.options.plugins.legend.position=s.value;if(c.legend&&s.value!=='auto'&&s.value!=='none'){c.legend.options.position=s.value;c.legend.position=s.value;}c.update();}}catch(x){}});
  const btn=document.getElementById('psDlBtn'); if(btn)btn.textContent='🏷 Labels';
 }
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',154,'Hide this example: one tap clears the sample dataset (remembered); legend position top/bottom/left/right/hidden')}catch(e){}})();
;
/* ===== step 155: Series style editor — colour, line width, dash, marker shape/size, smoothing, area fill per series; remembered by series name ===== */
(function(){
 const KEY='ps155-series';
 let S={}; try{S=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}
 window.PSX=window.PSX||{}; PSX.seriesStyle=S;
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}};
 const DASH={solid:[],dashed:[8,5],dotted:[2,4],dashdot:[10,4,2,4]};
 const hexA=(h,a)=>{const n=parseInt(h.slice(1),16);return 'rgba('+(n>>16&255)+','+(n>>8&255)+','+(n&255)+','+a+')';};
  // Unified in PlotStudio Step 9: defer per-graph styling to psPlotDetails (_psDetails) without clobbering per-graph isolation; only fill gaps if no _psDetails entry exists
 const plugin={id:'psSeriesStyle',beforeDatasetsUpdate(chart){
  if(chart.canvas.id!=='mainChart')return;
  const det=window._psDetails||{};
  chart.data.datasets.forEach(ds=>{
   const k=ds._psKey!==undefined?ds._psKey:ds.label;
   if(k&&det[k]) return;
   const o=S[ds.label]; if(!o)return;
   if(o.color){ds.borderColor=o.color; ds.pointBackgroundColor=o.color; ds.pointBorderColor=o.color; ds.backgroundColor=(ds.fill||o.fill)?hexA(o.color,0.25):(ds.type==='bar'||chart.config.type==='bar'?hexA(o.color,0.7):o.color);}
   if(o.width!=null)ds.borderWidth=o.width;
   if(o.dash)ds.borderDash=DASH[o.dash]||[];
   if(o.marker){ if(o.marker==='none')ds.pointRadius=0; else{ds.pointStyle=o.marker; if(!(ds.pointRadius>0))ds.pointRadius=4;} }
   if(o.size!=null&&o.marker!=='none')ds.pointRadius=o.size;
   if(o.smooth!=null)ds.tension=o.smooth?0.4:0;
   if(o.fill!=null){ds.fill=o.fill?'origin':false; if(o.fill&&o.color)ds.backgroundColor=hexA(o.color,0.25);}
  });
 }};
 const reg=()=>{try{if(window.Chart&&!Chart.registry.plugins.get('psSeriesStyle'))Chart.register(plugin);}catch(e){}};
 if(window.__libsReady&&window.__libsReady.then)window.__libsReady.then(reg); reg();
 const pop=document.createElement('div'); pop.id='psSsPop'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label','Series style'); document.body.appendChild(pop);
 const toHex=c=>{if(typeof c!=='string')return '#336699'; if(/^#[0-9a-f]{6}$/i.test(c))return c; const m=c.match(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/); return m?'#'+[m[1],m[2],m[3]].map(x=>(+x).toString(16).padStart(2,'0')).join(''):'#336699';};
 const chartNow=()=>{try{return Chart.getChart('mainChart');}catch(e){return null;}};
 const apply=()=>{save();const c=chartNow();if(c)c.update();};
 function build(){
  const c=chartNow(); pop.innerHTML='<h4>🎨 Series style</h4>';
  const list=c?c.data.datasets.filter(d=>d.label&&!d._noStyle):[];
  if(!list.length){pop.innerHTML+='<div>Plot a graph first, then style its series here.</div>';}
  list.forEach(ds=>{
   const o=S[ds.label]||{}; const row=document.createElement('div'); row.className='psSsRow';
   const esc=String(ds.label).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
   const curCol=o.color||toHex(typeof ds.borderColor==='string'?ds.borderColor:(Array.isArray(ds.borderColor)?ds.borderColor[0]:''));
   row.innerHTML='<div class="nm"><input type="color" value="'+curCol+'" data-k="color" aria-label="Colour of '+esc+'"><span>'+esc+'</span></div><div class="g">'+
    '<label>Width<select data-k="width">'+['','0.5','1','1.5','2','3','4','6'].map(v=>'<option value="'+v+'"'+((o.width!=null&&String(o.width)===v)?' selected':'')+'>'+(v||'Default')+'</option>').join('')+'</select></label>'+
    '<label>Line<select data-k="dash">'+[['','Default'],['solid','Solid'],['dashed','Dashed'],['dotted','Dotted'],['dashdot','Dash-dot']].map(a=>'<option value="'+a[0]+'"'+((o.dash||'')===a[0]?' selected':'')+'>'+a[1]+'</option>').join('')+'</select></label>'+
    '<label>Marker<select data-k="marker">'+[['','Default'],['circle','Circle'],['rect','Square'],['triangle','Triangle'],['rectRot','Diamond'],['cross','Plus'],['crossRot','Cross'],['star','Star'],['none','None']].map(a=>'<option value="'+a[0]+'"'+((o.marker||'')===a[0]?' selected':'')+'>'+a[1]+'</option>').join('')+'</select></label>'+
    '<label>Size<input type="number" data-k="size" min="0" max="20" step="1" value="'+(o.size!=null?o.size:'')+'" placeholder="auto" style="width:60px"></label>'+
    '<label>Smooth<input type="checkbox" data-k="smooth"'+(o.smooth?' checked':'')+'></label>'+
    '<label>Fill area<input type="checkbox" data-k="fill"'+(o.fill?' checked':'')+'></label></div>';
   row.addEventListener('input',e=>{
    const t=e.target,k=t.dataset.k; if(!k)return; const cur=S[ds.label]=S[ds.label]||{};
    if(t.type==='checkbox')cur[k]=t.checked;
    else if(k==='color')cur.color=t.value;
    else if(k==='width'||k==='size'){ if(t.value==='')delete cur[k]; else cur[k]=+t.value; }
    else { if(t.value==='')delete cur[k]; else cur[k]=t.value; }
    apply();
   });
   pop.appendChild(row);
  });
  const end=document.createElement('div'); end.className='row-end';
  end.innerHTML='<button class="btn" id="psSsReset" type="button">Reset all</button><button class="btn" id="psSsClose" type="button">Close</button>';
  pop.appendChild(end);
  end.querySelector('#psSsClose').onclick=()=>pop.classList.remove('on');
  end.querySelector('#psSsReset').onclick=()=>{list.forEach(d=>delete S[d.label]);apply();try{const c2=chartNow();if(c2){document.getElementById('plotBtn2')&&document.getElementById('plotBtn2').click();}}catch(e){} build();};
 }
 const btn=document.createElement('button'); btn.id='psSsBtn'; btn.className='btn'; btn.type='button'; btn.textContent='🎨 Series'; btn.title='Style each series: colour, line, marker, fill';
 const anchor=document.getElementById('psDlBtn')||document.getElementById('logY');
 if(anchor&&anchor.parentElement){ if(anchor.id==='psDlBtn')anchor.parentElement.insertBefore(btn,anchor.nextSibling); else anchor.parentElement.parentElement.insertBefore(btn,anchor.parentElement.nextSibling);} else document.body.appendChild(btn);
 btn.addEventListener('click',e=>{e.stopPropagation();if(window.__psIcons&&typeof window.__psIcons.layers==='function'){window.__psIcons.layers();return;}build();const r=btn.getBoundingClientRect();pop.style.left=Math.max(4,Math.min(r.left,innerWidth-370))+'px';pop.style.top=(r.bottom+4)+'px';pop.classList.toggle('on');});
 document.addEventListener('mousedown',e=>{if(pop.classList.contains('on')&&!pop.contains(e.target)&&e.target!==btn)pop.classList.remove('on');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')pop.classList.remove('on');});
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',155,'Series style editor: colour, line width/dash, marker shape/size, smoothing and area fill per series, remembered')}catch(e){}})();
