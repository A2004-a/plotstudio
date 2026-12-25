
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',133,'Large data: decimation now works when columns have different lengths (100k-pt plot 5.1s -> 0.6s)')}catch(e){}})();
;
/* ===== step 134 (plan D 2/20): Grid accessibility — role=grid, meaningful cell labels ("Signal 1, row 5"), column/row headers, live sync with virtualization ===== */
(function(){
 if(window.__ps134) return; window.__ps134=true;
 const sheet=()=>document.getElementById('sheet');
 let raf=0, busy=false;
 function label(){
  const t=sheet(); if(!t||busy) return; busy=true;
  try{
   const cols=window.columns||[];
   t.setAttribute('role','grid');
   t.setAttribute('aria-colcount',String(cols.length));
   const total=__psMax([0,...cols.map(c=>(c.values||[]).length)]);
   t.setAttribute('aria-rowcount',String(total));
   t.querySelectorAll('thead th.colhead').forEach(th=>{th.setAttribute('role','columnheader');th.setAttribute('scope','col');const c=cols[+th.dataset.ci];if(c)th.setAttribute('aria-label',(c.name||'')+(c.longName?' — '+c.longName:'')+' ('+(c.type||'Y')+')')});
   t.querySelectorAll('input[data-ci][data-ri]').forEach(inp=>{
    const c=cols[+inp.dataset.ci], r=+inp.dataset.ri+1; if(!c) return;
    const want=(c.longName||c.name||'Column')+', row '+r;
    if(inp.getAttribute('aria-label')!==want){inp.setAttribute('aria-label',want);}
    const td=inp.parentElement; if(td&&td.tagName==='TD'&&td.getAttribute('aria-rowindex')!==String(r)){td.setAttribute('role','gridcell');td.setAttribute('aria-colindex',String(+inp.dataset.ci+1));td.setAttribute('aria-rowindex',String(r));}
   });
   t.querySelectorAll('tbody tr:not([role=row])').forEach(tr=>{tr.setAttribute('role','row');});
  }catch(e){console.warn('ps134',e)}
  busy=false;
 }
 let st134=0;function sched(){if(st134)return;st134=setTimeout(()=>{st134=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(label)},160)}
 function boot(){
  const t=sheet(); if(!t) return setTimeout(boot,300);
  new MutationObserver(sched).observe(t,{childList:true,subtree:true});
  sched();
 }
 boot();
 window.PSX=window.PSX||{}; window.PSX.labelGrid=label;
})();

(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',134,'Grid accessibility: role=grid, meaningful cell/column labels, kept in sync with virtualized rows')}catch(e){}})();
;

(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',135,'Grid keyboard: Shift+Arrow range select, Home/End, Ctrl+Home/End, Ctrl+Arrow data-edge jump, PageUp/Down, Shift+Enter')}catch(e){}})();
;

(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',136,'Dark mode repair: menus, toolbars, status bar, panes, dialogs and worksheet data now readable (were light-on-light / black-on-dark)')}catch(e){}})();
;
/* ===== step 138: menu bar never overflows the window; overflowing menus collapse into "More ▾"; second "Analysis" renamed "Advanced" ===== */
(function(){
 const mb=document.getElementById('menubar'); if(!mb) return;
 let more=null,pop=null,busy=false;
 function ensure(){
  if(more) return;
  more=document.createElement('button'); more.id='psMoreBtn'; more.textContent='More ▾'; more.style.display='none';
  const s=document.getElementById('omSearch'); mb.insertBefore(more,s||null);
  more.onclick=e=>{e.stopPropagation(); if(pop){closePop();return;} openPop();};
  document.addEventListener('click',e=>{if(pop&&!pop.contains(e.target)&&e.target!==more)closePop();});
 }
 function closePop(){ if(pop){pop.remove();pop=null;} if(more)more.classList.remove('on'); }
 function openPop(){
  const hidden=[...mb.querySelectorAll('.ps-ovf')]; if(!hidden.length)return;
  pop=document.createElement('div'); pop.id='psMorePop';
  const r=more.getBoundingClientRect();
  hidden.forEach(b=>{
   const it=document.createElement('button'); it.textContent=b.textContent;
   it.onclick=ev=>{ev.stopPropagation(); const lft=r.left, top=r.bottom;
     b.style.left=(lft-mb.getBoundingClientRect().left)+'px'; closePop(); b.click();};
   pop.appendChild(it);
  });
  document.body.appendChild(pop); more.classList.add('on');
  pop.style.left=Math.min(r.left,innerWidth-pop.offsetWidth-4)+'px'; pop.style.top=r.bottom+'px';
 }
 function layout(){
  if(busy)return; busy=true;
  try{
   ensure(); closePop();
   const all=[...mb.querySelectorAll('.m-stub')];
   all.forEach(b=>b.classList.remove('ps-ovf'));
   more.style.display='none';
   if(window.PS_MENU_OPT || document.getElementById('psUniMoreBtn')){ return; }
   if(innerWidth<=860){return;}
   const search=document.getElementById('omSearch');
   const limit=()=>mb.scrollWidth>mb.clientWidth+1;
   if(limit()){
     more.style.display='';
     const cand=all.filter(b=>!b.classList.contains('ps-ovf')&&b.id!=='psAnalysisBtn').reverse();
     for(const b of cand){ if(!limit())break; b.classList.add('ps-ovf'); }
     if(limit()&&search) search.style.display='none';
   } else if(search) search.style.display='';
  } finally {busy=false;}
 }
 function rename(){ const b=document.getElementById('psAnalysisBtn'); if(b&&b.textContent==='Analysis'){b.textContent='Advanced';b.title='Advanced analysis tools';} }
 let t; const run=()=>{clearTimeout(t);t=setTimeout(()=>{rename();layout();},80);};
 window.addEventListener('resize',run); window.addEventListener('load',run);
 [300,1200,3000].forEach(ms=>setTimeout(run,ms)); run();
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',138,'Menu bar: no more sideways overflow, extra menus collapse into More ▾, duplicate Analysis renamed Advanced')}catch(e){}})();
;
/* ===== step 139: Book window fills the workspace by default (desktop); choice remembered; floating window clamped on resize ===== */
(function(){
 const v=document.getElementById('view-sheet'), wa=document.getElementById('workarea'); if(!v||!wa) return;
 const KEY='ps_wb_max';
 const get=()=>{try{return localStorage.getItem(KEY);}catch(e){return null;}};
 const set=x=>{try{localStorage.setItem(KEY,x);}catch(e){}};
 if(get()!=='0') v.classList.add('wb-max');            /* default: maximised */
 new MutationObserver(()=>{ if(v.classList.contains('wb-max')) set('1'); else if(!v.classList.contains('wb-min')) set('0'); })
   .observe(v,{attributes:true,attributeFilter:['class']});
 function clamp(){
  if(v.classList.contains('wb-max')||v.classList.contains('wb-min')) return;
  const W=wa.clientWidth,H=wa.clientHeight;
  v.style.left=Math.max(0,Math.min(parseInt(v.style.left||24),Math.max(0,W-120)))+'px';
  v.style.top=Math.max(0,Math.min(parseInt(v.style.top||24),Math.max(0,H-60)))+'px';
  if(v.offsetWidth>W) v.style.width=Math.max(260,W-8)+'px';
  if(v.offsetHeight>H) v.style.height=Math.max(120,H-8)+'px';
 }
 window.addEventListener('resize',clamp);
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',139,'Worksheet window opens maximised (remembered), floating window stays inside workspace')}catch(e){}})();
;
/* ===== step 140: toolbar declutter — four Export buttons -> one "Export ▾" menu; zoom hint moved into Reset Zoom tooltip ===== */
(function(){
 const grp=document.getElementById('tbExportPng'); if(!grp||!grp.parentElement) return;
 const g=grp.parentElement;
 const b=document.createElement('button'); b.className='btn'; b.id='psExpBtn'; b.textContent='⬇ Export ▾'; b.title='Export graph / data';
 g.appendChild(b);
 const items=[
   ['📷 PNG (screen size)','tbExportPng'],
   ['🟩 PNG (square 1080)','tbExportSquare'],
   ['📄 PNG (A4 High-Res)','tbExportA4'],
   ['✒ Vector SVG (Publication / Editor)', ()=>window.PSExport&&PSExport.exportSvg&&PSExport.exportSvg()],
   ['🖨 Print / Save PDF…', ()=>window.print()],
   ['📊 Worksheet as CSV','tbExportCsv']
 ];
 let pop=null; const close=()=>{if(pop){pop.remove();pop=null;}};
 b.onclick=e=>{e.stopPropagation(); if(pop){close();return;}
  pop=document.createElement('div'); pop.id='psExpPop';
  items.forEach(([t,act])=>{
    const it=document.createElement('button'); it.textContent=t;
    it.onclick=ev=>{
      ev.stopPropagation(); close();
      if(typeof act==='function') act();
      else { const o=document.getElementById(act); if(o)o.click(); }
    };
    pop.appendChild(it);
  });
  document.body.appendChild(pop); const r=b.getBoundingClientRect();
  pop.style.left=Math.max(4,Math.min(r.left,innerWidth-pop.offsetWidth-4))+'px'; pop.style.top=(r.bottom+2)+'px';};
 document.addEventListener('click',e=>{if(pop&&!pop.contains(e.target))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 const rz=document.getElementById('resetZoomBtn'); if(rz) rz.title='Reset zoom  (scroll = zoom, drag = pan)';
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',140,'Toolbar declutter: single Export menu, zoom hint in tooltip')}catch(e){}})();
;
/* ===== step 141: live statistics of the selected cells in the status bar (Count, Sum, Mean, Min, Max); click to copy ===== */
(function(){
 const sel=document.getElementById('statSel'); if(!sel) return;
 const out=document.createElement('span'); out.id='psSelStats'; out.title='Click to copy'; sel.after(out);
 const fmt=v=>{const a=Math.abs(v); return (a!==0&&(a>=1e7||a<1e-4))?v.toExponential(4):String(+v.toPrecision(7));};
 let last='';
 function update(){
  try{
   const sb=selRangeBounds(), tds=[]; if(sb&&(sb.ciMax-sb.ciMin+1)*(sb.riMax-sb.riMin+1)<=2e6)for(let c=sb.ciMin;c<=sb.ciMax;c++)for(let r=sb.riMin;r<=sb.riMax;r++)tds.push((columns[c]&&columns[c].values[r])??'');
   if(!tds.length){out.textContent='';last='';return;}
   let n=0,sum=0,mn=Infinity,mx=-Infinity,cnt=0;
   tds.forEach(raw=>{if(raw==='')return; cnt++;
     const x=parseFloat(String(raw).replace(/,/g,'')); if(isNaN(x)||!isFinite(x)||!/^[\s+\-]?[\d.]/.test(String(raw)))return;
     n++;sum+=x;if(x<mn)mn=x;if(x>mx)mx=x;});
   if(!n){out.textContent=cnt?('Count: '+cnt+' (text)'):'';last=out.textContent;return;}
   last='Count: '+n+'   Sum: '+fmt(sum)+'   Mean: '+fmt(sum/n)+'   Min: '+fmt(mn)+'   Max: '+fmt(mx);
   out.textContent=n>1?last:'';
  }catch(e){out.textContent='';}
 }
 new MutationObserver(()=>{requestAnimationFrame(update);}).observe(sel,{childList:true,characterData:true,subtree:true});
 out.onclick=()=>{if(!last)return; try{navigator.clipboard.writeText(last.replace(/ {3}/g,'\t'));const m=document.getElementById('statMsg'); if(m)m.textContent='Selection stats copied to clipboard';}catch(e){}};
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',141,'Status bar: live Count/Sum/Mean/Min/Max for selected cells (click to copy)')}catch(e){}})();
;
/* ===== step 142: worksheet right-click menus — cells (copy/cut/paste/clear, insert/delete rows & columns, sort, fill down) and extra column-header items ===== */
(function(){
 const $=id=>document.getElementById(id);
 const note=t=>{try{setStatus(t);}catch(e){}};
 const newCol=(name)=>({name,longName:'Column '+name,type:'Y',values:new Array(numRows).fill('')});
 const letter=i=>{let s='',n=i;do{s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)-1;}while(n>=0);return s;};
 const done=()=>{renderSheet();try{scheduleAutosave();}catch(e){}};
 function bounds(inp){
  /* the whole selection, including rows scrolled out of view */
  const sb=selRangeBounds(), ic=+inp.dataset.ci, ir=+inp.dataset.ri; if(sb&&ic>=sb.ciMin&&ic<=sb.ciMax&&ir>=sb.riMin&&ir<=sb.riMax)return {c0:sb.ciMin,c1:sb.ciMax,r0:sb.riMin,r1:Math.min(sb.riMax,numRows-1)};
  const tds=[...document.querySelectorAll('#sheet td.cell-selected, #sheet td.cell-range')];
  const t=inp&&inp.closest('td');
  if(t&&tds.includes(t)){let a=1e9,A=-1,r=1e9,R=-1;
    tds.forEach(td=>{const i=td.querySelector('input'); if(!i)return; const c=+i.dataset.ci,rr=+i.dataset.ri; a=Math.min(a,c);A=Math.max(A,c);r=Math.min(r,rr);R=Math.max(R,rr);});
    if(A>=0)return {c0:a,c1:A,r0:r,r1:R};}
  const c=+inp.dataset.ci,r=+inp.dataset.ri; return {c0:c,c1:c,r0:r,r1:r};
 }
 const rangeText=b=>{const rows=[];for(let r=b.r0;r<=b.r1;r++){const row=[];for(let c=b.c0;c<=b.c1;c++)row.push(columns[c]&&columns[c].values[r]!==undefined?columns[c].values[r]:'');rows.push(row.join('\t'));}return rows.join('\n');};
 function sortCol(ci,dir){
  snapshotState(); const col=columns[ci];
  const num=col.values.every(v=>v===''||!isNaN(parseFloat(v)));
  const ord=[...Array(numRows).keys()].sort((a,b)=>{const x=col.values[a],y=col.values[b];
    if(x===''&&y!=='')return 1; if(y===''&&x!=='')return -1;
    const r=num?parseFloat(x)-parseFloat(y):String(x).localeCompare(String(y),undefined,{numeric:true}); return dir==='desc'?-r:r;});
  columns.forEach(c=>{c.values=ord.map(i=>c.values[i]);}); done(); note('Sorted all columns by '+(col.longName||col.name)+' ('+(dir==='desc'?'descending':'ascending')+')');
 }
 function insCols(at,n){snapshotState(); for(let k=0;k<n;k++){columns.splice(at,0,newCol(letter(columns.length)));} done();}
 function delCols(a,b){ if(b-a+1>=columns.length){note('Cannot delete every column.');return;} snapshotState(); columns.splice(a,b-a+1); done(); }
 function insRows(at,n){snapshotState(); columns.forEach(c=>{while(c.values.length<numRows)c.values.push(''); c.values.splice(at,0,...new Array(n).fill(''));}); numRows+=n; done();}
 function delRows(a,b){ snapshotState(); const n=b-a+1; columns.forEach(c=>c.values.splice(a,n)); numRows=Math.max(0,numRows-n); done(); }
 function clearR(b){snapshotState();for(let c=b.c0;c<=b.c1;c++)for(let r=b.r0;r<=b.r1;r++)if(columns[c])columns[c].values[r]='';done();}
 function fillDown(b){ if(b.r1<=b.r0){note('Select two or more rows to fill down.');return;} snapshotState();
   for(let c=b.c0;c<=b.c1;c++)for(let r=b.r0+1;r<=b.r1;r++)columns[c].values[r]=columns[c].values[b.r0]; done(); }
 async function paste(inp,b){
  try{const t=await navigator.clipboard.readText(); if(!t){return;}
   snapshotState(); const rows=t.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(l=>l.split('\t'));
   rows.forEach((row,i)=>row.forEach((v,j)=>{const c=columns[b.c0+j]; if(!c)return; const r=b.r0+i; if(r>=numRows){numRows=r+1;columns.forEach(x=>{while(x.values.length<numRows)x.values.push('');});} c.values[r]=v;}));
   done();
  }catch(e){note('Browser blocked clipboard access — click a cell and press Ctrl+V instead.');}
 }
 const ctxMenu=(x,y,items)=>{
  const old=$('ps80Menu'); if(old)old.remove();
  const m=document.createElement('div'); m.id='ps80Menu'; m.setAttribute('role','menu');
  items.forEach(it=>{const d=document.createElement('div'); if(it==='-'){d.className='sep';m.appendChild(d);return;}
    d.innerHTML=it[0]+(it[2]?'<small>'+it[2]+'</small>':''); d.tabIndex=0; d.setAttribute('role','menuitem'); if(it[3]===false)d.classList.add('dim');
    const go=()=>{m.remove(); try{it[1]();}catch(err){note('Error: '+err.message);}}; d.onclick=go; d.onkeydown=e=>{if(e.key==='Enter')go();}; m.appendChild(d);});
  document.body.appendChild(m); m.style.left=Math.max(2,Math.min(x,innerWidth-m.offsetWidth-4))+'px'; m.style.top=Math.max(2,Math.min(y,innerHeight-m.offsetHeight-4))+'px';
 };
 document.addEventListener('contextmenu',e=>{
  const inp=e.target&&e.target.closest&&e.target.closest('#sheet td input[data-ci]'); if(!inp)return;
  e.preventDefault(); e.stopPropagation();
  const b=bounds(inp), nr=b.r1-b.r0+1, nc=b.c1-b.c0+1;
  ctxMenu(e.clientX,e.clientY,[
   ['Copy',()=>{navigator.clipboard.writeText(rangeText(b)).then(()=>note('Copied '+nr+'×'+nc+' cell(s)')).catch(()=>document.execCommand('copy'));},'Ctrl+C'],
   ['Cut',()=>{navigator.clipboard.writeText(rangeText(b)).then(()=>clearR(b)).catch(()=>note('Cut was blocked here; press Ctrl+X (Cmd+X on a Mac) instead. Nothing was removed.'));},'Ctrl+X'],
   ['Paste',()=>paste(inp,b),'Ctrl+V'],
   ['Clear contents',()=>clearR(b),'Del'],
   '-',
   ['Fill down',()=>fillDown(b),'Ctrl+D',nr>1],
   ['Sort all columns by this column ↑',()=>sortCol(b.c0,'asc')],
   ['Sort all columns by this column ↓',()=>sortCol(b.c0,'desc')],
   '-',
   ['Insert '+nr+' row(s) above',()=>insRows(b.r0,nr)],
   ['Insert '+nr+' row(s) below',()=>insRows(b.r1+1,nr)],
   ['Delete '+nr+' row(s)',()=>delRows(b.r0,b.r1)],
   '-',
   ['Insert '+nc+' column(s) left',()=>insCols(b.c0,nc)],
   ['Insert '+nc+' column(s) right',()=>insCols(b.c1+1,nc)],
   ['Delete '+nc+' column(s)',()=>delCols(b.c0,b.c1)]
  ]);
 },true);
 /* extra column-header items (shown below the existing ones) */
 const P=window.PS80;
 if(P&&P.headerItems){
  const cur=()=>(P.targetCols&&P.targetCols().length?P.targetCols():[P.curCol]).filter(i=>i>=0&&columns[i]);
  P.headerItems.unshift(
   ['Sort worksheet ↑ by this column',()=>{const c=cur()[0]; if(c!==undefined)sortCol(c,'asc');}],
   ['Sort worksheet ↓ by this column',()=>{const c=cur()[0]; if(c!==undefined)sortCol(c,'desc');}],
   ['Insert column left',()=>{const c=cur(); if(c.length)insCols(c[0],1);}],
   ['Insert column right',()=>{const c=cur(); if(c.length)insCols(c[c.length-1]+1,1);}],
   ['Duplicate column',()=>{const c=cur(); if(!c.length)return; snapshotState(); const s=columns[c[0]]; columns.splice(c[0]+1,0,Object.assign({},s,{name:letter(columns.length),longName:(s.longName||s.name)+' (copy)',values:s.values.slice()})); done();}],
   ['Delete column(s)',()=>{const c=cur(); if(c.length)delCols(__psMin([...c]),__psMax([...c]));}]
  );
 }
})();
(function(){try{if(window.PSX&&PSX.bump)PSX.bump('v94',142,'Worksheet right-click menus: cell menu (copy/cut/paste/clear/fill/sort/insert/delete) + extra column-header items')}catch(e){}})();
