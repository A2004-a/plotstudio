function initPlotStudio(){
'use strict';

let columns = [];
let numRows = 0;
let chart = null;
let currentPalette = 'classic';
/* Share palette state with the late-loaded modules (Violin, Stacked panels, Colour builder) that live outside this function. */
try{ Object.defineProperty(window,'currentPalette',{get:()=>currentPalette,set:v=>{currentPalette=v;},configurable:true}); }catch(e){}

// ---------- Persistent storage helpers (window.storage; falls back to in-memory if unavailable) ----------
const memoryStore = {};
/* v21 step 28: real persistence — IndexedDB first, localStorage fallback, memory last (window.storage still used when present) */
const PS_DB='plotstudio-db', PS_KV='kv', PS_LS='psk:';
let _psDbP=null;
function psDb(){
  if(_psDbP) return _psDbP;
  _psDbP=new Promise(res=>{
    try{
      if(!window.indexedDB){ res(null); return; }
      const rq=indexedDB.open(PS_DB,1);
      rq.onupgradeneeded=()=>{ try{ rq.result.createObjectStore(PS_KV); }catch(e){} };
      rq.onsuccess=()=>res(rq.result);
      rq.onerror=()=>res(null);
      rq.onblocked=()=>res(null);
    }catch(e){ res(null); }
  });
  return _psDbP;
}
function psIdb(mode, fn){
  return psDb().then(db=>new Promise(res=>{
    if(!db){ res({ok:false}); return; }
    try{
      const tx=db.transaction(PS_KV,mode); let rq=fn(tx.objectStore(PS_KV));
      tx.oncomplete=()=>res({ok:true,v:rq?rq.result:undefined});
      tx.onerror=tx.onabort=()=>res({ok:false});
    }catch(e){ res({ok:false}); }
  }));
}

/* v94 step 171: on-device file mirror (OPFS) as a 2nd copy of every saved item + request permanent storage */
let _opfsP=null,_opq=Promise.resolve();
function opfs(){ return _opfsP||(_opfsP=(async()=>{ try{ if(!navigator.storage||!navigator.storage.getDirectory) return null; const r=await navigator.storage.getDirectory(); return await r.getDirectoryHandle('plotstudio-data',{create:true}); }catch(e){ return null; } })()); }
async function opfsSet(k,v){ try{ const d=await opfs(); if(!d) return false; const h=await d.getFileHandle(encodeURIComponent(k),{create:true}); const w=await h.createWritable(); await w.write(String(v)); await w.close(); return true; }catch(e){ return false; } }
async function opfsGet(k){ try{ const d=await opfs(); if(!d) return null; const h=await d.getFileHandle(encodeURIComponent(k)); return await (await h.getFile()).text(); }catch(e){ return null; } }
async function opfsDel(k){ try{ const d=await opfs(); if(d) await d.removeEntry(encodeURIComponent(k)); }catch(e){} }
async function opfsKeys(){ const o=[]; try{ const d=await opfs(); if(d) for await(const e of d.entries()) o.push(decodeURIComponent(e[0])); }catch(e){} return o; }
const mirrorQ=fn=>{ _opq=_opq.then(fn).catch(()=>{}); };
const _mirrorVal={}, _mirrorT={};
function mirrorLatest(k,v){ _mirrorVal[k]=v; if(_mirrorT[k]) return; _mirrorT[k]=setTimeout(()=>{ _mirrorT[k]=0; if(!(k in _mirrorVal)) return; const x=_mirrorVal[k]; delete _mirrorVal[k]; mirrorQ(()=>opfsSet(k,x)); },12000); }
function flushMirror(){ Object.keys(_mirrorVal).forEach(k=>{ clearTimeout(_mirrorT[k]); _mirrorT[k]=0; const x=_mirrorVal[k]; delete _mirrorVal[k]; mirrorQ(()=>opfsSet(k,x)); }); }
try{ if(navigator.storage&&navigator.storage.persist){ const _pp=navigator.storage.persist(); if(_pp&&_pp.catch)_pp.catch(function(){}); } }catch(e){}
async function storeGet(key, shared){
  try{
    if(window.storage && window.storage.get){ const r = await window.storage.get(key, !!shared); if(r && r.value!=null) return r.value; }
  }catch(e){ /* key not found or storage unavailable */ }
  const r=await psIdb('readonly',s=>s.get(key));
  if(r.ok && r.v!==undefined) return r.v;
  try{ const v=localStorage.getItem(PS_LS+key); if(v!==null) return v; }catch(e){}
  const m=await opfsGet(key); if(m!==null){ psIdb('readwrite',s=>s.put(m,key)); return m; } /* IndexedDB was cleared: restore from the file copy */
  return memoryStore[key] !== undefined ? memoryStore[key] : null;
}
async function storeSet(key, value, shared){
  memoryStore[key] = value;
  try{
    if(window.storage && window.storage.set){ await window.storage.set(key, value, !!shared); }
  }catch(e){ /* best-effort only */ }
  const r=await psIdb('readwrite',s=>s.put(value,key));
  if(!r.ok){ try{ localStorage.setItem(PS_LS+key,value); }catch(e){ /* quota */ } }
  if(!/^history:/.test(key)) mirrorLatest(key,value);
  return r.ok;
}
async function storeList(prefix, shared){
  const out=new Set();
  try{
    if(window.storage && window.storage.list){ const r = await window.storage.list(prefix, !!shared); if(r&&r.keys) r.keys.forEach(k=>out.add(k)); }
  }catch(e){}
  const r=await psIdb('readonly',s=>s.getAllKeys());
  if(r.ok&&r.v) r.v.forEach(k=>out.add(String(k)));
  (await opfsKeys()).forEach(k=>out.add(k));
  try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k&&k.startsWith(PS_LS)) out.add(k.slice(PS_LS.length)); } }catch(e){}
  Object.keys(memoryStore).forEach(k=>out.add(k));
  return [...out].filter(k=>!prefix || k.startsWith(prefix));
}
async function storeDelete(key, shared){
  delete memoryStore[key];
  try{ if(window.storage && window.storage.delete){ await window.storage.delete(key, !!shared); } }catch(e){}
  await psIdb('readwrite',s=>s.delete(key));
  delete _mirrorVal[key]; clearTimeout(_mirrorT[key]); _mirrorT[key]=0;
  mirrorQ(()=>opfsDel(key));
  try{ localStorage.removeItem(PS_LS+key); }catch(e){}
}

// ---------- Undo/Redo ----------
let undoStack = [];
let redoStack = [];
const UNDO_LIMIT = 50;
let suppressSnapshot = false;
let _snapLastAt = 0, _snapLastCost = 0, _snapBytes = 0;
/* Structural-sharing history: cell arrays are copied only when they differ from the previous snapshot, everything
   else is kept as small JSON. (Was: JSON.stringify of the whole project for every step.) */
let _snapLastVals = [];
function _psSameVals(a, b){
  if(a === b) return true;
  if(!a || !b || a.length !== b.length) return false;
  for(let i = 0; i < a.length; i++) if(a[i] !== b[i]) return false;
  return true;
}
function psCaptureState(){
  const vals = [], prev = _snapLastVals;
  const skel = sheets.map(sh=>Object.assign({}, sh, {columns:(sh.columns||[]).map(c=>{
    const v = c.values || [], k = vals.length;
    let hit = _psSameVals(prev[k], v) ? prev[k] : null;
    if(!hit) for(let q = Math.max(0, k-2); q <= k+2 && !hit; q++) if(q !== k && _psSameVals(prev[q], v)) hit = prev[q];
    if(!hit) _snapBytes += v.length * 8;
    vals.push(hit || v.slice());
    return Object.assign({}, c, {values:k});
  })}));
  _snapLastVals = vals;
  return {__ps:1, json:JSON.stringify({activeSheetIdx, sheets:skel, graphs, activeGraphIdx, reports, activeReportIdx}), vals};
}
function psExpandState(snap){
  if(typeof snap === 'string') return JSON.parse(snap);
  const st = JSON.parse(snap.json);
  st.sheets.forEach(sh=>sh.columns.forEach(c=>{ c.values = snap.vals[c.values].slice(); }));
  return st;
}
window.psExpandState = psExpandState;
function _psTrimHistory(){
  while(undoStack.length > UNDO_LIMIT) undoStack.shift();
  if(_snapBytes > 200e6){ /* recount what is really retained; drop the oldest steps only when over the cap */
    const count = ()=>{ const seen = new Set(); let b = 0; undoStack.forEach(x=>x.vals.forEach(v=>{ if(!seen.has(v)){ seen.add(v); b += v.length*8; } })); return b; };
    _snapBytes = count();
    while(_snapBytes > 200e6 && undoStack.length > 3){ undoStack.splice(0, Math.max(1, undoStack.length>>2)); _snapBytes = count(); }
  }
}
function snapshotState(){
  if(suppressSnapshot) return;
  const now = performance.now();
  if(_snapLastCost > 40 && undoStack.length && now - _snapLastAt < 400){ _snapLastAt = now; redoStack = []; return; }
  const t0 = performance.now();
  syncActiveSheetFromState();
  syncActiveGraphFromUI();
  undoStack.push(psCaptureState());
  _psTrimHistory();
  redoStack = [];
  updateUndoRedoUI();
  _snapLastCost = performance.now() - t0; _snapLastAt = performance.now();
}
function restoreSnapshot(snap){
  const state = psExpandState(snap);
  sheets = state.sheets;
  activeSheetIdx = state.activeSheetIdx;
  columns = sheets[activeSheetIdx].columns;
  numRows = sheets[activeSheetIdx].numRows;
  _psApplySheetMeta(sheets[activeSheetIdx]);
  if(state.graphs){ graphs = state.graphs; activeGraphIdx = Math.min(state.activeGraphIdx||0, graphs.length-1); }
  if(Array.isArray(state.reports)){ reports = state.reports; activeReportIdx = reports.length ? Math.min(Math.max(state.activeReportIdx||0, -1), reports.length-1) : -1; }
  renderSheet();
  renderSheetTabs();
  if(typeof renderReportTabs==='function') renderReportTabs();
  if(typeof renderActiveReportSheet==='function') renderActiveReportSheet();
  if(state.graphs) applyGraphToUI(activeGraphIdx);
}
function doUndo(){
  if(!undoStack.length){ setStatus('Nothing to undo.'); return; }
  syncActiveSheetFromState();
  syncActiveGraphFromUI();
  redoStack.push(psCaptureState());
  const snap = undoStack.pop(), inGrid = psInGrid();
  suppressSnapshot = true;
  restoreSnapshot(snap);
  suppressSnapshot = false;
  if(inGrid) psRefocusCell();
  updateUndoRedoUI();
  setStatus('Undid last change.');
}
function doRedo(){
  if(!redoStack.length){ setStatus('Nothing to redo.'); return; }
  syncActiveSheetFromState();
  syncActiveGraphFromUI();
  undoStack.push(psCaptureState());
  const snap = redoStack.pop(), inGrid = psInGrid();
  suppressSnapshot = true;
  restoreSnapshot(snap);
  suppressSnapshot = false;
  if(inGrid) psRefocusCell();
  updateUndoRedoUI();
  setStatus('Redid change.');
}
function updateUndoRedoUI(){
  const uTag = document.getElementById('undoTag'), rTag = document.getElementById('redoTag');
  if(uTag) uTag.textContent = undoStack.length ? undoStack.length : '';
  if(rTag) rTag.textContent = redoStack.length ? redoStack.length : '';
  const tbU = document.getElementById('tbUndo'), tbR = document.getElementById('tbRedo');
  if(tbU) tbU.disabled = !undoStack.length;
  if(tbR) tbR.disabled = !redoStack.length;
}

// ---------- Autosave (window.storage, personal scope) ----------
let autosaveTimer = null;
let _lastAutosaveStr = '', _lastHistoryAt = 0;
const HISTORY_EVERY_MS = 2*60*1000, HISTORY_KEEP = 10;
window.__psRestorePending = true; // stays true until the startup 'Restore autosaved session?' prompt is answered, so the sample data can't overwrite the saved project
/* step 5 perf: autosave is lighter.
   - waits longer on big projects (1.5 s base, up to 8 s, scaled by how long the last save took to serialize) and runs when the browser is idle
   - never runs two saves at once (tab hide + page hide used to serialize the whole project twice)
   - the slow on-device file copy (OPFS) keeps only the latest value and is written at most every 12 s, and right away when the tab is hidden
   - the status-bar indicator is updated by the save itself instead of re-opening the database every 2.5 s */
let _asBusy=false, _asAgain=false, _asCost=0, _asLastEnd=0, _asDirty=0;
async function doAutosave(force){
  if(window.__psRestorePending) return;
  if(_asBusy){ _asAgain=true; return; }
  if(!force && !_asDirty && performance.now()-_asLastEnd<1000) return; /* just saved, nothing scheduled since */
  _asBusy=true;
  try{
    _asDirty=0;
    const t0=performance.now();
    const proj = serializeProject();
    const str = JSON.stringify(proj);
    _asCost=performance.now()-t0;
    if(!force && str===_lastAutosaveStr) return;
    _lastAutosaveStr = str;
    const now = Date.now();
    const ok = await storeSet('autosave:project', str, false);
    const meta = {t:now, bytes:str.length, sheets:proj.sheets.length, graphs:(proj.graphs||[]).length};
    await storeSet('autosave:meta', JSON.stringify(meta), false);
    if(now-_lastHistoryAt > HISTORY_EVERY_MS || force==='history'){
      _lastHistoryAt = now;
      await storeSet('history:'+now, str, false);
      const keys=(await storeList('history:', false)).sort();
      for(const k of keys.slice(0, Math.max(0, keys.length-HISTORY_KEEP))) await storeDelete(k, false);
    }
    const dot = document.querySelector('#statusbar .dot');
    if(dot){ dot.style.background = '#7CFC9A'; }
    if(!ok) setStatus('Autosaved (limited storage)'); /* normal saves show in the status bar indicator, so they no longer replace results */
    try{ if(window.__psAutosaveDone) window.__psAutosaveDone(meta); }catch(e){}
  }catch(e){ /* ignore autosave failures */ }
  finally{ _asBusy=false; _asLastEnd=performance.now(); if(_asAgain){ _asAgain=false; scheduleAutosave(); } }
}
function scheduleAutosave(){
  _asDirty=1;
  if(autosaveTimer) clearTimeout(autosaveTimer);
  const wait=Math.min(8000, Math.max(1500, _asCost*25));
  autosaveTimer = setTimeout(()=>{ autosaveTimer=null; const run=()=>doAutosave(false); if(window.requestIdleCallback) requestIdleCallback(run,{timeout:3000}); else run(); }, wait);
}
/* used by the Mac app before it quits */
window.psFlushAutosave = async ()=>{ clearTimeout(autosaveTimer); autosaveTimer = null; for(let i = 0; _asBusy && i < 40; i++) await new Promise(r=>setTimeout(r, 50)); if(_asDirty) await doAutosave(false); };
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='hidden'){ doAutosave(false); try{ flushMirror(); }catch(e){} } });
window.addEventListener('pagehide', ()=>{ doAutosave(false); try{ flushMirror(); }catch(e){} });

// Custom Chart.js plugin: draws real per-point vertical error whiskers for
// datasets flagged with _errorBars = true (each data point carries an `err` field).
const errorBarsPlugin = {
  id: 'errorBarsPlugin',
  afterDatasetsDraw(c){
    const {ctx} = c;
    c.data.datasets.forEach((ds, dsIndex)=>{
      if(!ds._errorBars) return;
      const meta = c.getDatasetMeta(dsIndex);
      if(!meta || meta.hidden) return;
      meta.data.forEach((point, i)=>{
        const raw = ds.data[i];
        const err = raw && raw.err;
        if(err===undefined || err===null || isNaN(err) || err===0) return;
        const yScale = c.scales[meta.yAxisID || 'y'];
        const xPix = point.x;
        const yTop = yScale.getPixelForValue(raw.y + err);
        const yBot = yScale.getPixelForValue(raw.y - err);
        ctx.save();
        ctx.strokeStyle = ds.borderColor || '#333';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(xPix, yTop); ctx.lineTo(xPix, yBot);
        ctx.moveTo(xPix-5, yTop); ctx.lineTo(xPix+5, yTop);
        ctx.moveTo(xPix-5, yBot); ctx.lineTo(xPix+5, yBot);
        ctx.stroke();
        ctx.restore();
      });
    });
  }
};
const whiteBackgroundPlugin = {
  id: 'whiteBackground',
  beforeDraw: (chart) => {
    if(window._psSkipBg) return;
    const ctx = chart.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = (document.body.getAttribute('data-theme')==='dark') ? (getComputedStyle(document.body).getPropertyValue('--panel').trim()||'#1e242c') : '#ffffff';
    ctx.fillRect(0, 0, chart.width, chart.height);
    ctx.restore();
  }
};
window.__libsReady.then(ready=>{ if(ready && window.Chart) { Chart.register(errorBarsPlugin); Chart.register(psErrorBarsPlugin); Chart.register(whiteBackgroundPlugin); } });

// ---------- Annotations: horizontal/vertical reference lines and free text labels ----------
let graphAnnotations = []; // {id, type:'hline'|'vline'|'text'|..., value, text, color, box, bg, fontSize, bold}
function psMeasureAnnText(ctx, ann){
  const lines = String(ann.text !== undefined ? ann.text : '').split(/\r?\n/);
  const sz = Math.max(8, Math.min(40, Number(ann.fontSize) || Number(window._psAnnSize) || 12));
  const weight = (ann.bold !== false) ? 'bold ' : '';
  ctx.font = weight + sz + 'px sans-serif';
  let maxW = 0;
  lines.forEach(ln=>{
    const w = ctx.measureText ? ctx.measureText(ln).width : ln.length * sz * 0.6;
    if(w > maxW) maxW = w;
  });
  const padX = ann.box ? 7 : 2, padY = ann.box ? 5 : 2, lh = Math.round(sz * 1.28);
  const h = lines.length * lh + (ann.box ? padY * 2 - 2 : 0);
  const w = maxW + padX * 2;
  return { lines, sz, weight, lh, padX, padY, w, h };
}
function psAnnDashArr(dash){
  return dash === 'dot' ? [2,3] : (dash === 'solid' || dash === 'none') ? [] : [6,4];
}
function psAnnXPixel(xScale, c, val){
  let xPix = xScale.getPixelForValue(val);
  if(!isFinite(xPix) && xScale.type==='category' && c.data && Array.isArray(c.data.labels)){
    const lbs = c.data.labels.map(v=>parseFloat(v)), vNum = parseFloat(val);
    if(lbs.length>1 && lbs.every(isFinite) && isFinite(vNum)){
      let idx = (vNum - lbs[0]) / ((lbs[lbs.length-1]-lbs[0])/(lbs.length-1) || 1);
      for(let k=0;k<lbs.length-1;k++){ if((vNum>=lbs[k]&&vNum<=lbs[k+1])||(vNum<=lbs[k]&&vNum>=lbs[k+1])){ idx=k+(vNum-lbs[k])/((lbs[k+1]-lbs[k])||1); break; } }
      xPix = xScale.getPixelForValue(idx);
    }
  }
  return xPix;
}
function psAnnPixelRect(ann, c){
  if(!c || !c.scales || !c.scales.x || !c.scales.y || !c.chartArea) return null;
  const xs = c.scales.x, ys = c.scales.y, ca = c.chartArea;
  const X = v => psAnnXPixel(xs, c, +v), Y = v => ys.getPixelForValue(+v);
  if(ann.type === 'hline'){ const y = Y(ann.value); return {x0:ca.left, y0:y-6, x1:ca.right, y1:y+6}; }
  if(ann.type === 'vline'){ const x = X(ann.value); return {x0:x-6, y0:ca.top, x1:x+6, y1:ca.bottom}; }
  if(ann.type === 'hband'){
    const yA = Y(ann.y1), yB = Y(ann.y2);
    return {x0:ca.left, y0:Math.max(ca.top, Math.min(yA,yB)), x1:ca.right, y1:Math.min(ca.bottom, Math.max(yA,yB))};
  }
  if(ann.type === 'vband'){
    const xA = X(ann.x1), xB = X(ann.x2);
    return {x0:Math.max(ca.left, Math.min(xA,xB)), y0:ca.top, x1:Math.min(ca.right, Math.max(xA,xB)), y1:ca.bottom};
  }
  if(ann.type === 'text'){
    const xp = X(ann.x), yp = Y(ann.y);
    const m = psMeasureAnnText(c.ctx, ann);
    const topY = ann.box ? yp - m.sz - m.padY + 2 : yp - m.sz;
    return { x0: xp - (ann.box ? m.padX : 2), y0: topY, x1: xp - (ann.box ? m.padX : 2) + m.w, y1: topY + m.h, m, xp, yp };
  }
  if(ann.type === 'shape'){
    const x1=X(ann.x1), y1=Y(ann.y1), x2=X(ann.x2), y2=Y(ann.y2);
    return {x0:Math.min(x1,x2), y0:Math.min(y1,y2), x1:Math.max(x1,x2), y1:Math.max(y1,y2)};
  }
  if(ann.type === 'curve'){
    const pts=[ann.a, ann.b, ann.p].map(p=>({x:X(p.x), y:Y(p.y)}));
    return {x0:Math.min(...pts.map(p=>p.x))-4, y0:Math.min(...pts.map(p=>p.y))-4, x1:Math.max(...pts.map(p=>p.x))+4, y1:Math.max(...pts.map(p=>p.y))+4};
  }
  if(ann.type === 'poly' && ann.pts && ann.pts.length){
    const px = ann.pts.map(p=>X(p.x)), py = ann.pts.map(p=>Y(p.y));
    return {x0:Math.min(...px)-4, y0:Math.min(...py)-4, x1:Math.max(...px)+4, y1:Math.max(...py)+4};
  }
  return null;
}
function psTitleStyleSpec(){
  const t = document.getElementById('chartTitle');
  const df = (window.Chart && Chart.defaults && Chart.defaults.font) || {};
  const text = t ? String(t.value || '') : '';
  const bold = t ? (t.style.fontWeight ? parseInt(t.style.fontWeight,10)>=600 || t.style.fontWeight==='bold' : (df.weight==='bold' || true)) : true;
  const italic = !!(t && (t.style.fontStyle==='italic' || df.style==='italic'));
  const underline = !!(t && (t.style.textDecoration||'').indexOf('underline')>=0);
  const align = (t && t.style.textAlign) ? t.style.textAlign : 'center';
  const family = df.family || 'Segoe UI, Arial, sans-serif';
  const size = Math.max(11, Math.min(28, (Number(df.size)||13) + 3));
  return { text, bold, italic, underline, align, family, size };
}
function psDrawCanvasTitle(c, ctx, st, xPos, yPos){
  if(!st || !st.text) return null;
  const weight = st.bold ? 'bold ' : '';
  const style = st.italic ? 'italic ' : '';
  ctx.save();
  ctx.font = `${style}${weight}${st.size}px ${st.family}`;
  const dark = document.body.getAttribute('data-theme')==='dark';
  ctx.fillStyle = dark ? '#eef3f8' : '#111111';
  ctx.textBaseline = 'middle';
  ctx.textAlign = st.align === 'left' ? 'left' : (st.align === 'right' ? 'right' : 'center');
  const tw = ctx.measureText ? ctx.measureText(st.text).width : st.text.length * st.size * 0.58;
  const th = st.size + 6;
  const drawX = Math.max(8, Math.min(c.width - 8, xPos));
  const drawY = Math.max(th/2 + 2, Math.min(c.height - th/2 - 2, yPos));
  ctx.fillText(st.text, drawX, drawY);
  let bx0 = drawX - tw/2;
  if(ctx.textAlign === 'left') bx0 = drawX;
  else if(ctx.textAlign === 'right') bx0 = drawX - tw;
  if(st.underline){
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1, st.size/12);
    ctx.beginPath(); ctx.moveTo(bx0, drawY + st.size*0.46); ctx.lineTo(bx0 + tw, drawY + st.size*0.46); ctx.stroke();
  }
  ctx.restore();
  return { x0: bx0 - 6, y0: drawY - th/2 - 2, x1: bx0 + tw + 6, y1: drawY + th/2 + 2 };
}
const annotationsPlugin = {
  id: 'annotationsPlugin',
  afterDatasetsDraw(c){
    const {ctx, chartArea} = c;
    if(!chartArea || window._psHideAllAnnotations) return;
    const dark = window._psEffectiveDark ? window._psEffectiveDark() : (document.body.getAttribute('data-theme')==='dark');
    // Pass 1: shaded bands (hband/vband) sit subtly below line/text callouts
    graphAnnotations.forEach(ann=>{
      if(ann.visible === false || (ann.type!=='hband' && ann.type!=='vband')) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(chartArea.left, chartArea.top, chartArea.right-chartArea.left, chartArea.bottom-chartArea.top); ctx.clip();
      const col = ann.color || '#2b7de9';
      const op = (typeof ann.opacity === 'number' && isFinite(ann.opacity)) ? Math.max(0.03, Math.min(0.6, ann.opacity)) : 0.14;
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = ann.lineWidth || 1.1;
      ctx.font = (window._psAnnSize||11)+'px sans-serif';
      if(ann.type==='hband' && c.scales.y){
        const yA = c.scales.y.getPixelForValue(+ann.y1), yB = c.scales.y.getPixelForValue(+ann.y2);
        const top = Math.min(yA,yB), h = Math.abs(yB-yA);
        ctx.globalAlpha = op;
        ctx.fillRect(chartArea.left, top, chartArea.right-chartArea.left, h);
        ctx.globalAlpha = 0.85;
        ctx.setLineDash(psAnnDashArr(ann.dash || 'dot'));
        ctx.beginPath();
        ctx.moveTo(chartArea.left, yA); ctx.lineTo(chartArea.right, yA);
        ctx.moveTo(chartArea.left, yB); ctx.lineTo(chartArea.right, yB);
        ctx.stroke();
        if(ann.text){ ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.textAlign = 'right'; ctx.fillText(ann.text, chartArea.right-6, top+12); }
      } else if(ann.type==='vband' && c.scales.x){
        const xA = psAnnXPixel(c.scales.x, c, +ann.x1), xB = psAnnXPixel(c.scales.x, c, +ann.x2);
        if(isFinite(xA) && isFinite(xB)){
          const left = Math.min(xA,xB), w = Math.abs(xB-xA);
          ctx.globalAlpha = op;
          ctx.fillRect(left, chartArea.top, w, chartArea.bottom-chartArea.top);
          ctx.globalAlpha = 0.85;
          ctx.setLineDash(psAnnDashArr(ann.dash || 'dot'));
          ctx.beginPath();
          ctx.moveTo(xA, chartArea.top); ctx.lineTo(xA, chartArea.bottom);
          ctx.moveTo(xB, chartArea.top); ctx.lineTo(xB, chartArea.bottom);
          ctx.stroke();
          if(ann.text){ ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.fillText(ann.text, left+5, chartArea.top+13); }
        }
      }
      ctx.restore();
    });

    // Pass 2: reference lines and text notes
    graphAnnotations.forEach(ann=>{
      if(ann.visible === false || ann.type==='hband' || ann.type==='vband') return;
      ctx.save();
      ctx.strokeStyle = ann.color || '#a4372f';
      ctx.fillStyle = ann.color || '#a4372f';
      ctx.lineWidth = ann.lineWidth || 1.5;
      ctx.setLineDash(psAnnDashArr(ann.dash || 'dash'));
      ctx.font = (window._psAnnSize||11)+'px sans-serif';
      if(ann.type==='hline'){
        const yScale = c.scales.y; if(!yScale) { ctx.restore(); return; }
        const yPix = yScale.getPixelForValue(ann.value);
        ctx.beginPath(); ctx.moveTo(chartArea.left, yPix); ctx.lineTo(chartArea.right, yPix); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText(ann.text || ('y='+ann.value), chartArea.left+4, yPix-4);
      } else if(ann.type==='vline'){
        const xScale = c.scales.x; if(!xScale) { ctx.restore(); return; }
        const xPix = psAnnXPixel(xScale, c, ann.value);
        if(!isFinite(xPix)){ ctx.restore(); return; }
        ctx.beginPath(); ctx.moveTo(xPix, chartArea.top); ctx.lineTo(xPix, chartArea.bottom); ctx.stroke();
        ctx.setLineDash([]);
        ctx.save(); ctx.translate(xPix+4, chartArea.top+12); ctx.fillText(ann.text || ('x='+ann.value), 0, 0); ctx.restore();
      } else if(ann.type==='text'){
        const xScale = c.scales.x, yScale = c.scales.y;
        if(!xScale || !yScale) { ctx.restore(); return; }
        const rect = psAnnPixelRect(ann, c);
        if(!rect){ ctx.restore(); return; }
        const {m, xp, yp} = rect;
        ctx.setLineDash([]);
        if(ann.box){
          ctx.fillStyle = ann.bg || (dark ? 'rgba(30,36,44,0.92)' : 'rgba(255,255,255,0.92)');
          ctx.strokeStyle = ann.borderColor || ann.color || (dark ? '#7a8a9e' : '#334155');
          ctx.lineWidth = 1.2;
          ctx.fillRect(rect.x0, rect.y0, m.w, m.h);
          ctx.strokeRect(rect.x0 + 0.5, rect.y0 + 0.5, m.w, m.h);
        }
        ctx.font = m.weight + m.sz + 'px sans-serif';
        let txtCol = ann.color;
        if(!txtCol || (dark && txtCol==='#1c2530') || (!dark && txtCol==='#e6edf3')) txtCol = dark ? '#e6edf3' : '#1c2530';
        ctx.fillStyle = txtCol;
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        m.lines.forEach((ln, idx)=>{
          ctx.fillText(ln, xp, yp + idx * m.lh);
        });
      }
      ctx.restore();
    });
  },
  afterDraw(c){
    if(!c || !c.canvas || c.canvas.id!=='mainChart') return;
    const {ctx} = c;
    // 1. Selected annotation dashed selection box + corner handles (hidden during export!)
    if(!window._psSkipSelectionHandles && !window._psHideAllAnnotations && window._psSelectedAnnId){
      const sel = graphAnnotations.find(a=>a.id === window._psSelectedAnnId && a.visible !== false);
      if(sel){
        const r = psAnnPixelRect(sel, c);
        if(r){
          ctx.save();
          ctx.strokeStyle = '#1f6fb5'; ctx.lineWidth = 1.25; ctx.setLineDash([4,3]);
          ctx.strokeRect(r.x0 - 3, r.y0 - 3, (r.x1 - r.x0) + 6, (r.y1 - r.y0) + 6);
          ctx.setLineDash([]); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1f6fb5';
          [[r.x0-3,r.y0-3],[r.x1+3,r.y0-3],[r.x0-3,r.y1+3],[r.x1+3,r.y1+3]].forEach(([hx,hy])=>{
            ctx.fillRect(hx-2.5, hy-2.5, 5, 5); ctx.strokeRect(hx-2.5, hy-2.5, 5, 5);
          });
          ctx.restore();
        }
      }
    }
    // 2. On-canvas draggable Graph Title (Publication)
    const g = (typeof graphs!=='undefined') && graphs[activeGraphIdx];
    if(g && g.titleOnCanvas){
      const xy = g.titleXY || {x:0.5, y:0.045};
      const st = psTitleStyleSpec();
      const box = psDrawCanvasTitle(c, ctx, st, xy.x * c.width, xy.y * c.height);
      c._psTitleBox = box;
      if(box && !window._psSkipSelectionHandles && window._psTitleHover){
        ctx.save(); ctx.strokeStyle='#1f6fb5'; ctx.setLineDash([3,3]); ctx.lineWidth=1;
        ctx.strokeRect(box.x0, box.y0, box.x1-box.x0, box.y1-box.y0);
        ctx.restore();
      }
    } else {
      c._psTitleBox = null;
    }
    // 3. Live Marquee Rubber-Band (Box Zoom / Mask Points / Data Selector)
    const mq = window._psMarqueeBox || window._psSelBox;
    if(!window._psSkipSelectionHandles && mq && c.chartArea){
      const rx = Math.min(mq.x0, mq.x1), ry = Math.min(mq.y0, mq.y1);
      const rw = Math.abs(mq.x1 - mq.x0), rh = Math.abs(mq.y1 - mq.y0);
      if(rw >= 2 || rh >= 2){
        const isMask = mq.mode === 'maskpts', isSel = mq.mode === 'selector';
        const strokeCol = isMask ? '#dc2626' : (isSel ? '#d97706' : '#1f6fb5');
        const fillCol = isMask ? 'rgba(220, 38, 38, 0.13)' : (isSel ? 'rgba(217, 119, 6, 0.13)' : 'rgba(31, 111, 181, 0.14)');
        ctx.save();
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.6; ctx.setLineDash([5,3]);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw, rh);
        ctx.setLineDash([]);
        if(c.scales.x && c.scales.y && c.scales.x.getValueForPixel && rw >= 8 && rh >= 8){
          let tag;
          if((isMask || isSel) && typeof window._psFindEnclosedPoints === 'function'){
            const enc = window._psFindEnclosedPoints(c, rx, ry, rx + rw, ry + rh);
            // Highlight enclosed visible points live
            ctx.strokeStyle = isMask ? '#dc2626' : '#d97706';
            ctx.lineWidth = 1.6;
            enc.visible.slice(0, 400).forEach(pt => {
              ctx.beginPath(); ctx.arc(pt.px, pt.py, 5.5, 0, Math.PI * 2); ctx.stroke();
            });
            tag = (isMask ? '⊘ Mask ' : 'Selected ') + enc.rows.size + ' row(s)' + (enc.ghostRows.size ? ' · ' + enc.ghostRows.size + ' masked' : '');
          } else {
            const xA = c.scales.x.getValueForPixel(rx), xB = c.scales.x.getValueForPixel(rx + rw);
            const yA = c.scales.y.getValueForPixel(ry + rh), yB = c.scales.y.getValueForPixel(ry);
            tag = (isFinite(xA)&&isFinite(xB)&&isFinite(yA)&&isFinite(yB))
              ? `X:[${fmtNum(Math.min(xA,xB))}..${fmtNum(Math.max(xA,xB))}] Y:[${fmtNum(Math.min(yA,yB))}..${fmtNum(Math.max(yA,yB))}]`
              : `${Math.round(rw)}×${Math.round(rh)} px`;
          }
          ctx.font = '11px sans-serif';
          const tw = (ctx.measureText ? ctx.measureText(tag).width : tag.length*6.2) + 10;
          const bx = Math.min(c.width - tw - 4, rx + 4), by = Math.max(4, ry - 20);
          ctx.fillStyle = isMask ? 'rgba(153,27,27,0.92)' : (isSel ? 'rgba(146,64,14,0.92)' : 'rgba(20,28,38,0.88)');
          ctx.fillRect(bx, by, tw, 17);
          ctx.fillStyle = '#fff'; ctx.textBaseline='middle'; ctx.textAlign='left';
          ctx.fillText(tag, bx + 5, by + 9);
        }
        ctx.restore();
      }
    }
  }
};
window.__libsReady.then(ready=>{ if(ready && window.Chart) Chart.register(annotationsPlugin); });
function psSyncSelectedAnnInspector(){
  const bar = document.getElementById('annSelBar');
  if(!bar) return;
  const sel = window._psSelectedAnnId ? graphAnnotations.find(a=>a.id===window._psSelectedAnnId) : null;
  if(!sel){ bar.classList.remove('on'); return; }
  bar.classList.add('on');
  const lbl = document.getElementById('annSelLabel');
  if(lbl) lbl.textContent = sel.type==='hband' ? 'Y-Band' : sel.type==='vband' ? 'X-Band' : sel.type==='hline' ? 'H-Line' : sel.type==='vline' ? 'V-Line' : sel.type==='shape' ? (sel.kind||'Shape') : (sel.box?'Box':'Text');
  const colIn = document.getElementById('annSelColor');
  if(colIn && /^#[0-9a-f]{6}$/i.test(sel.color||'')) colIn.value = sel.color;
  const dashIn = document.getElementById('annSelDash');
  if(dashIn){
    const dDefault = (sel.type==='hline'||sel.type==='vline') ? 'dash' : (sel.type==='hband'||sel.type==='vband') ? 'dot' : 'solid';
    dashIn.value = sel.dash || dDefault;
    dashIn.disabled = (sel.type === 'text' || sel.type === 'curve' || sel.type === 'poly');
  }
}
function renderAnnotationList(){
  const wrap = document.getElementById('annListBody');
  const badge = document.getElementById('annCountBadge');
  if(badge) badge.textContent = String(graphAnnotations.length);
  const visBtn = document.getElementById('annPanVisBtn');
  if(visBtn) visBtn.textContent = window._psHideAllAnnotations ? '👁 Show' : '👁 Hide';
  if(!wrap){ psSyncSelectedAnnInspector(); return; }
  const fN = v => (typeof v==='number' && isFinite(v)) ? String(+v.toPrecision(4)) : String(v==null?'':v);
  if(!graphAnnotations.length){
    wrap.innerHTML = '<span class="small">— none on this graph —</span>';
    psSyncSelectedAnnInspector();
    return;
  }
  wrap.innerHTML = graphAnnotations.map(ann=>{
    let label = '';
    if(ann.type==='curve' && ann.a && ann.b){
      label = `Curve (${fN(ann.a.x)}, ${fN(ann.a.y)}) → (${fN(ann.b.x)}, ${fN(ann.b.y)})`;
    } else if(ann.type==='poly'){
      label = `Polyline (${Array.isArray(ann.pts)?ann.pts.length:0} pts)`;
    } else if(ann.type==='hband'){
      label = `Y-Band [${fN(ann.y1)}..${fN(ann.y2)}]${ann.text?' · '+String(ann.text).slice(0,16):''}`;
    } else if(ann.type==='vband'){
      label = `X-Band [${fN(ann.x1)}..${fN(ann.x2)}]${ann.text?' · '+String(ann.text).slice(0,16):''}`;
    } else if(ann.type==='shape'){
      const k = String(ann.kind||'Shape');
      label = `${k.charAt(0).toUpperCase()+k.slice(1)} (${fN(ann.x1)}, ${fN(ann.y1)}) → (${fN(ann.x2)}, ${fN(ann.y2)})`;
    } else if(ann.type==='hline'){
      label = `H-line @ y=${fN(ann.value)}${ann.text?' · '+String(ann.text).slice(0,18):''}`;
    } else if(ann.type==='vline'){
      label = `V-line @ x=${fN(ann.value)}${ann.text?' · '+String(ann.text).slice(0,18):''}`;
    } else {
      const t1 = String(ann.text||'').split(/\r?\n/)[0].slice(0,26);
      label = `${ann.box?'Box':'Text'} "${t1}" @ (${fN(ann.x)}, ${fN(ann.y)})`;
    }
    const selCls = (window._psSelectedAnnId && window._psSelectedAnnId===ann.id) ? ' active' : '';
    const hidCls = (ann.visible === false) ? ' ps-ann-hidden' : '';
    const dotCol = /^#[0-9a-f]{3,8}$/i.test(ann.color||'') ? ann.color : '#a4372f';
    return `<div class="annRow${selCls}${hidCls}" data-ann-id="${psEsc(ann.id)}" title="Click to select, double-click to edit">`+
      `<span class="ps-ann-dot" style="background:${psEsc(dotCol)};"></span>`+
      `<span class="annLbl" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;">${psEsc(label)}</span>`+
      `<span class="ps-ann-row-btn vis" data-id="${psEsc(ann.id)}" title="Show/hide annotation">${ann.visible===false?'🚫':'👁'}</span>`+
      `<span class="ps-ann-row-btn edit" data-id="${psEsc(ann.id)}" title="Edit annotation">✎</span>`+
      `<span class="del" data-id="${psEsc(ann.id)}" title="Delete annotation">✕</span></div>`;
  }).join('');
  wrap.querySelectorAll('.annRow').forEach(row=>{
    const aid = row.dataset.annId;
    row.addEventListener('click', e=>{
      if(e.target.closest('.del') || e.target.closest('.edit') || e.target.closest('.vis')) return;
      window._psSelectedAnnId = aid;
      renderAnnotationList();
      if(chart) chart.draw();
    });
    row.addEventListener('dblclick', ()=>{
      const a = graphAnnotations.find(x=>x.id===aid);
      if(a && typeof psEditAnnotationDialog==='function') psEditAnnotationDialog(a);
    });
  });
  wrap.querySelectorAll('.vis').forEach(vb=>vb.addEventListener('click', e=>{
    e.stopPropagation();
    const a = graphAnnotations.find(x=>x.id===vb.dataset.id);
    if(!a) return;
    snapshotState();
    a.visible = (a.visible === false) ? true : false;
    renderAnnotationList();
    if(chart) chart.update();
    scheduleAutosave();
  }));
  wrap.querySelectorAll('.edit').forEach(ed=>ed.addEventListener('click', e=>{
    e.stopPropagation();
    const a = graphAnnotations.find(x=>x.id===ed.dataset.id);
    if(a && typeof psEditAnnotationDialog==='function') psEditAnnotationDialog(a);
  }));
  wrap.querySelectorAll('.del').forEach(d=>d.addEventListener('click', e=>{
    e.stopPropagation();
    snapshotState();
    graphAnnotations = graphAnnotations.filter(a=>a.id!==d.dataset.id);
    if(window._psSelectedAnnId===d.dataset.id) window._psSelectedAnnId = null;
    renderAnnotationList();
    if(chart) chart.update();
    scheduleAutosave();
  }));
  psSyncSelectedAnnInspector();
}

const PALETTES = {
  classic: ['#2C6E9E','#C1440E','#2E8B57','#7B5EA7','#B8860B','#4A7A8C'],
  cool:    ['#0F5C8C','#12809C','#3FC6D8','#7FD6E8','#1D3557','#457B9D'],
  warm:    ['#B8442A','#D97757','#E3A857','#8C5E3C','#6E4B3A','#C1440E'],
  mono:    ['#1c2530','#3d4a5c','#5b6b7c','#7d8b99','#a4afb9','#c9d2dc'],
  vivid:   ['#E63946','#F1A208','#2A9D8F','#457B9D','#8E44AD','#F4845F'],
  black:   ['#000000','#333333','#666666','#999999','#CCCCCC','#111111'],
  'journal:nature':  ['#E64B35','#4DBBD5','#00A087','#3C5488','#F39B7F','#8491B4','#91D1C2','#DC0000'],
  'journal:science': ['#3B4992','#EE0000','#008B45','#631879','#008280','#BB0021','#5F559B','#A20056'],
  'journal:ieee':    ['#000000','#005CAB','#D55E00','#009E73','#CC79A7','#56B4E9','#444444'],
  'journal:acs':     ['#003B71','#C8102E','#007A33','#D97706','#6D28D9','#0E7490'],
  'journal:cell':    ['#1F4E78','#D9534F','#2CA02C','#FF7F0E','#9467BD','#17BECF'],
  'journal:classic':  ['#000000','#FF0000','#0000FF','#008000','#FF00FF','#804000','#000080','#FF8000']
};

const GRAPH_TYPES = [
  {id:'line', label:'Line', chartjs:'line'},
  {id:'scatter', label:'Scatter (XY Points)', chartjs:'scatter'},
  {id:'lineMarkers', label:'Line + Symbol', chartjs:'line'},
  {id:'bar', label:'Column / Bar', chartjs:'bar'},
  {id:'barh', label:'Bar (Horizontal)', chartjs:'bar'},
  {id:'stackedBar', label:'Stacked Bar', chartjs:'bar'},
  {id:'area', label:'Area', chartjs:'line'},
  {id:'pie', label:'Pie', chartjs:'pie'},
  {id:'doughnut', label:'Doughnut', chartjs:'doughnut'},
  {id:'polar', label:'Polar Area', chartjs:'polarArea'},
  {id:'radar', label:'Radar', chartjs:'radar'},
  {id:'bubble', label:'Bubble', chartjs:'bubble'},
  {id:'box', label:'Box Chart (Q1/median/Q3)', chartjs:'boxcustom'},
  {id:'histogram', label:'Histogram', chartjs:'bar'},
  {id:'qq', label:'Q-Q Plot (Normal)', chartjs:'scatter'},
  {id:'step', label:'Step Line', chartjs:'line'},
  {id:'errorbar', label:'Scatter w/ Error Bars (±SD band)', chartjs:'scattererr'},
  {id:'errorbarPerPoint', label:'Scatter w/ Error Bars (±col, per-point)', chartjs:'scattererrpp'},
  {id:'ternary-ish', label:'Ternary-style (3-axis Radar)', chartjs:'radar'},
  {id:'scatter3d', label:'3D Scatter (X, Y, Z columns)', chartjs:'custom3d'},
  {id:'surface3d', label:'3D Surface (Z = f(X,Y), from Custom Fit)', chartjs:'custom3d'},
  {id:'contour', label:'Contour Plot (2D, from Custom Fit)', chartjs:'contourcustom'},
  {id:'heatmap', label:'Heatmap (worksheet matrix)', chartjs:'heatmapcustom'},
  {id:'violin', label:'Violin Plot (distribution per column)', chartjs:'violincustom'},
  {id:'waterfall', label:'Waterfall (running total of changes)', chartjs:'waterfallcustom'},
  {id:'panels', label:'Stacked Panels (shared X axis)', chartjs:'panelscustom'},
  {id:'pareto', label:'Pareto (sorted bars + cumulative %)', chartjs:'paretocustom'},
];

function sampleData(){
  const n = 20;
  const x = [], y1 = [], y2 = [], cat = [];
  for(let i=0;i<n;i++){
    x.push((i*0.5).toFixed(2));
    y1.push((Math.sin(i/3)*10 + 20 + (Math.random()*2-1)).toFixed(3));
    y2.push((i*1.3 + 5 + (Math.random()*3-1.5)).toFixed(3));
    cat.push('Grp'+((i%4)+1));
  }
  columns = [
    {name:'A', longName:'Time (s)', type:'X', values:x},
    {name:'B', longName:'Signal 1', type:'Y', values:y1},
    {name:'C', longName:'Signal 2', type:'Y', values:y2},
    {name:'D', longName:'Category', type:'none', values:cat},
  ];
  numRows = n;
}
sampleData();

/* ===== PlotStudio Pro Upgrade Step 10/10: Reactive Dirty-Flag Bus (replaces continuous background pollers) ===== */
const PS_REACTIVE = window.PS_REACTIVE = (function(){
  const listeners = new Map();
  const dirty = new Set();
  let timer = null;
  let _inLiveFx = false;
  const st = { marks: 0, flushes: 0 };
  function onDirty(scope, fn){
    const arr = Array.isArray(scope) ? scope : [scope];
    arr.forEach(s=>{
      if(!listeners.has(s)) listeners.set(s, new Set());
      listeners.get(s).add(fn);
    });
    return ()=>arr.forEach(s=>listeners.get(s)&&listeners.get(s).delete(fn));
  }
  function flushNow(onlyScope){
    if(timer){ clearTimeout(timer); timer = null; }
    const batch = onlyScope ? new Set([onlyScope]) : new Set(dirty);
    if(!onlyScope) dirty.clear();
    else dirty.delete(onlyScope);
    if(!batch.size) return;
    st.flushes++;
    const called = new Set();
    batch.forEach(sc=>{
      const s = listeners.get(sc);
      if(s) s.forEach(fn=>{
        if(called.has(fn)) return;
        called.add(fn);
        try{ fn(batch, sc); }catch(_){}
      });
    });
  }
  function markDirty(scope, immediate){
    const arr = Array.isArray(scope) ? scope : [scope];
    arr.forEach(s=>dirty.add(s));
    st.marks++;
    if(immediate){ flushNow(); return; }
    if(timer) return;
    timer = setTimeout(()=>flushNow(), 60);
  }
  return {
    onDirty,
    markDirty,
    flushNow,
    get inLiveFx(){ return _inLiveFx; },
    set inLiveFx(v){ _inLiveFx = !!v; },
    isDirty: s => s ? dirty.has(s) : dirty.size > 0,
    stats: () => Object.assign({}, st, { pending: Array.from(dirty) })
  };
})();

let sheets = [{name:'Sheet1', columns, numRows}];
let activeSheetIdx = 0;
let reports = [];
let activeReportIdx = -1;

// ---------- Cell selection / keyboard nav / copy / drag-fill ----------
let selAnchor = null;  // {ci, ri}
let selFocus = null;   // {ci, ri}
let fillDragging = false;
let fillSourceRange = null;

// ---------- Step 3/10 (Publication): Per-sheet & Per-graph state isolation + full persistence ----------
const _psBaseFont = {
  family: (window.Chart && Chart.defaults && Chart.defaults.font && Chart.defaults.font.family) || "'Helvetica Neue', 'Helvetica', 'Arial', sans-serif",
  size: (window.Chart && Chart.defaults && Chart.defaults.font && Chart.defaults.font.size) || 12
};
function _psCloneSafe(v){
  if(v === null || v === undefined) return v;
  if(typeof v !== 'object'){
    if(typeof v === 'function') return undefined;
    if(typeof v === 'number' && !Number.isFinite(v)) return null;
    return v;
  }
  if(Array.isArray(v)) return v.map(x=>{ const c = _psCloneSafe(x); return c === undefined ? null : c; });
  if(ArrayBuffer.isView(v)) return Array.from(v, x=> Number.isFinite(x) ? x : null);
  if(v instanceof Set) return Array.from(v);
  if(v.nodeType || v === window || v === document) return undefined;
  const out = {};
  for(const k of Object.keys(v)){
    const c = _psCloneSafe(v[k]);
    if(c !== undefined) out[k] = c;
  }
  return out;
}
function _psInPlaceObj(target, src){
  if(!target || typeof target !== 'object') return target;
  for(const k of Object.keys(target)) delete target[k];
  if(src && typeof src === 'object'){
    const cl = _psCloneSafe(src);
    if(cl && typeof cl === 'object') Object.assign(target, cl);
  }
  return target;
}
function _psDefaultGraphExt(){
  return {
    axis: {},
    axisFrame: {on: (typeof window._psToolbarFrameOn==='function'?window._psToolbarFrameOn():(()=>{try{return localStorage.getItem('ps_frame')!=='0';}catch(_){return true;}})())},
    axisPro: {},
    style: {},
    details: {},
    plotGroup: {stackYMode:'none', stackYVal:''},
    legend: {names:{}, hidden:[], items:{}},
    layer: {matchL:false, matchR:false},
    inset: {on:false, x0:0, x1:1, y0:null, y1:null, fx:0.06, fy:0.06, w:0.38, h:0.34},
    tick: {x:{}, y:{}, y1:{}},
    top: {on:false, preset:'c2k', a:1, b:0, k:1, title:'', dec:null},
    cursor: {on:false, snap:true, lines:true, box:true, tipMode:'', dec:null},
    pins: [],
    errBars: [],
    barErr: null,
    boxPro: null,
    boxStats: null,
    fbOpt: {cf:true, pr:true, st:true},
    heat: null,
    surfaceOpt: {colormap:'Viridis', reverse:false, wireframe:true, lighting:true, levels:9, contourLabels:true, contourFill:true, smoothFill:true, gridN:32, idwPower:2, source:'auto'},
    fitCurves: null,
    fitCurve: null,
    inv: null,
    peakMarks: null,
    peakBase: null,
    fitUI: {fitType:'linear', customEq:'', customDim:'2d', useWeights:false, fitWeightMode:'none'},
    typo: {bold:false, italic:false, underline:false, align:'', fontFamily:null, fontSize:null, psFont:null, dash:null, lw:null, annSize:null}
  };
}
function _psCaptureGraphExt(){
  const titleEl = document.getElementById('chartTitle');
  const fitTypeEl = document.getElementById('fitType') || document.getElementById('fitTypeSelect');
  const customEqEl = document.getElementById('customEqInput');
  const customDimEl = document.getElementById('customDim');
  const useWEl = document.getElementById('useWeightsCheck');
  const wModeEl = document.getElementById('psFitWeightMode');
  const ins = window._psInset ? {
    on: !!window._psInset.on,
    x0: Number.isFinite(+window._psInset.x0) ? +window._psInset.x0 : 0,
    x1: Number.isFinite(+window._psInset.x1) ? +window._psInset.x1 : 1,
    y0: (window._psInset.y0 !== null && window._psInset.y0 !== undefined && Number.isFinite(+window._psInset.y0)) ? +window._psInset.y0 : null,
    y1: (window._psInset.y1 !== null && window._psInset.y1 !== undefined && Number.isFinite(+window._psInset.y1)) ? +window._psInset.y1 : null,
    fx: Number.isFinite(+window._psInset.fx) ? +window._psInset.fx : 0.06,
    fy: Number.isFinite(+window._psInset.fy) ? +window._psInset.fy : 0.06,
    w: Number.isFinite(+window._psInset.w) ? +window._psInset.w : 0.38,
    h: Number.isFinite(+window._psInset.h) ? +window._psInset.h : 0.34
  } : {on:false, x0:0, x1:1, y0:null, y1:null, fx:0.06, fy:0.06, w:0.38, h:0.34};
  const top = window._psTop ? {
    on: !!window._psTop.on,
    preset: window._psTop.preset || 'c2k',
    a: Number.isFinite(+window._psTop.a) ? +window._psTop.a : 1,
    b: Number.isFinite(+window._psTop.b) ? +window._psTop.b : 0,
    k: Number.isFinite(+window._psTop.k) ? +window._psTop.k : 1,
    title: window._psTop.title || '',
    dec: (window._psTop.dec !== null && window._psTop.dec !== undefined && Number.isFinite(+window._psTop.dec)) ? +window._psTop.dec : null
  } : {on:false, preset:'c2k', a:1, b:0, k:1, title:'', dec:null};
  const cur = window._psCursor ? {
    on: !!window._psCursor.on,
    snap: window._psCursor.snap !== false,
    lines: window._psCursor.lines !== false,
    box: window._psCursor.box !== false,
    tipMode: window._psCursor.tipMode || '',
    dec: (window._psCursor.dec !== null && window._psCursor.dec !== undefined && Number.isFinite(+window._psCursor.dec)) ? +window._psCursor.dec : null
  } : {on:false, snap:true, lines:true, box:true, tipMode:'', dec:null};
  const df = (window.Chart && Chart.defaults && Chart.defaults.font) || {};
  return {
    axis: _psCloneSafe(window._psAxis || {}),
    axisFrame: {on: !!(window._psAxisFrame && window._psAxisFrame.on)},
    axisPro: _psCloneSafe(window._psAxisPro || {}),
    style: _psCloneSafe(window._psStyle || {}),
    details: _psCloneSafe(window._psDetails || {}),
    plotGroup: _psCloneSafe(window._psPlotGroup || {stackYMode:'none', stackYVal:''}),
    legend: _psCloneSafe(window._psLegend || {names:{}, hidden:[]}),
    layer: window._psLayer ? {matchL:!!window._psLayer.matchL, matchR:!!window._psLayer.matchR} : {matchL:false, matchR:false},
    inset: ins,
    tick: _psCloneSafe(window._psTick || {x:{}, y:{}, y1:{}}),
    top: top,
    cursor: cur,
    pins: _psCloneSafe(Array.isArray(window._psPins) ? window._psPins : []),
    errBars: Array.isArray(window._psErrBars) ? _psCloneSafe(window._psErrBars) : (window._psErrBars ? [_psCloneSafe(window._psErrBars)] : []),
    barErr: window._psBarErr ? _psCloneSafe(window._psBarErr) : null,
    boxPro: window._psBoxPro ? _psCloneSafe(window._psBoxPro) : null,
    boxStats: window._psBoxStats ? _psCloneSafe(window._psBoxStats) : null,
    fbOpt: window._psFbOpt ? _psCloneSafe(window._psFbOpt) : {cf:true, pr:true, st:true},
    heat: window._psHeat ? _psCloneSafe(window._psHeat) : null,
    surfaceOpt: window._psSurfaceOpt ? _psCloneSafe(window._psSurfaceOpt) : null,
    fitCurves: window._psFitCurves ? _psCloneSafe(window._psFitCurves) : null,
    fitCurve: window._psFitCurve ? _psCloneSafe(window._psFitCurve) : null,
    inv: window._psInv ? _psCloneSafe(window._psInv) : null,
    peakMarks: window._psPeakMarks ? _psCloneSafe(window._psPeakMarks) : null,
    peakBase: (window._psPeakBase && typeof window._psPeakBase.exportState === 'function') ? _psCloneSafe(window._psPeakBase.exportState()) : null,
    fitUI: {
      fitType: fitTypeEl ? fitTypeEl.value : '',
      customEq: customEqEl ? customEqEl.value : '',
      customDim: customDimEl ? customDimEl.value : '',
      useWeights: !!(useWEl && useWEl.checked),
      fitWeightMode: wModeEl ? wModeEl.value : ((useWEl && useWEl.checked) ? 'yerr2' : 'none')
    },
    typo: {
      bold: df.weight === 'bold',
      italic: df.style === 'italic',
      underline: !!(titleEl && (titleEl.style.textDecoration || '').indexOf('underline') >= 0),
      align: titleEl ? (titleEl.style.textAlign || '') : '',
      fontFamily: (df.family && df.family !== _psBaseFont.family) ? df.family : null,
      fontSize: (df.size && df.size !== _psBaseFont.size) ? df.size : null,
      psFont: window._psFont ? _psCloneSafe(window._psFont) : null,
      dash: window._psDash ? _psCloneSafe(window._psDash) : null,
      lw: Number.isFinite(+window._psLW) ? +window._psLW : null,
      annSize: Number.isFinite(+window._psAnnSize) ? +window._psAnnSize : null
    }
  };
}
function _psSyncToolbarControlsFromExt(tp){
  try{
    const titleEl = document.getElementById('chartTitle');
    if(titleEl){
      titleEl.style.textDecoration = tp.underline ? 'underline' : '';
      titleEl.style.textAlign = tp.align || '';
    }
    const bot = document.getElementById('oBot');
    if(!bot) return;
    const sels = [...bot.querySelectorAll('.oi-sel')];
    const dashSel = sels.find(x=>[...x.options].some(o=>o.value==='Solid'));
    if(dashSel){
      let name = 'Solid';
      if(Array.isArray(tp.dash)){
        if(tp.dash.length === 4) name = 'Dash Dot';
        else if(tp.dash[0] === 2) name = 'Dot';
        else name = 'Dash';
      }
      if([...dashSel.options].some(o=>o.value===name)) dashSel.value = name;
    }
    const lwSel = sels.find(x=>[...x.options].some(o=>o.value==='Custom\u2026' || o.value==='Custom…' || o.textContent==='0.5'));
    if(lwSel){
      const lEl = document.getElementById('lineSizeSelect');
      const lwVal = tp.lw != null ? String(tp.lw) : (lEl ? lEl.value : '1');
      if([...lwSel.options].some(o=>o.value===lwVal)){ lwSel.value = lwVal; lwSel.dataset.cur = lwVal; }
    }
    const fontSel = sels.find(x=>[...x.options].some(o=>o.value==='Arial'));
    if(fontSel){
      const famRaw = (tp.psFont && tp.psFont.family) || tp.fontFamily || '';
      const famBase = famRaw.split(',')[0].replace(/['"]/g,'').trim() || 'Arial';
      if([...fontSel.options].some(o=>o.value===famBase)) fontSel.value = famBase;
    }
    const sizeSel = sels.find(x=>[...x.options].some(o=>o.value==='9') && !(x.options[0] && x.options[0].textContent==='10'));
    if(sizeSel){
      const szVal = String((tp.psFont && tp.psFont.size) || tp.fontSize || 12);
      if([...sizeSel.options].some(o=>o.value===szVal)) sizeSel.value = szVal;
    }
    const annSel = sels.find(x=>x.options[0] && x.options[0].textContent==='10');
    if(annSel){
      const aVal = tp.annSize != null ? String(tp.annSize) : '10';
      if([...annSel.options].some(o=>o.value===aVal)) annSel.value = aVal;
    }
  }catch(e){}
}
function _psApplyGraphExt(g){
  const def = _psDefaultGraphExt();
  const ext = (g && g.ext && typeof g.ext === 'object') ? g.ext : def;
  // 1. Axis & Frame
  if(window._psAxis) _psInPlaceObj(window._psAxis, ext.axis || {});
  else window._psAxis = _psCloneSafe(ext.axis || {});
  if(window._psAxisFrame) window._psAxisFrame.on = !!(ext.axisFrame && ext.axisFrame.on);
  else window._psAxisFrame = {on: !!(ext.axisFrame && ext.axisFrame.on)};
  if(typeof window._psSetToolbarFrame === 'function') window._psSetToolbarFrame(window._psAxisFrame.on);
  if(window._psAxisPro) _psInPlaceObj(window._psAxisPro, ext.axisPro || {});
  else window._psAxisPro = _psCloneSafe(ext.axisPro || {});
  // 2. Graph Setup Style & Plot Details
  window._psStyle = _psCloneSafe(ext.style || {});
  if(window._psDetails) _psInPlaceObj(window._psDetails, ext.details || {});
  else window._psDetails = _psCloneSafe(ext.details || {});
  if(window._psPlotGroup) _psInPlaceObj(window._psPlotGroup, ext.plotGroup || {stackYMode:'none', stackYVal:''});
  else window._psPlotGroup = _psCloneSafe(ext.plotGroup || {stackYMode:'none', stackYVal:''});
  // 3. Closure-held Legend, Layer, Inset (preserve NaN for auto-Y!), Tick, Top, Cursor, Pins, Heat
  const lgSrc = ext.legend ? _psCloneSafe(ext.legend) : {names:{}, hidden:[]};
  if(!lgSrc.names) lgSrc.names = {};
  if(!Array.isArray(lgSrc.hidden)) lgSrc.hidden = [];
  if(window._psLegend) _psInPlaceObj(window._psLegend, lgSrc);
  else window._psLegend = lgSrc;
  if(window._psLayer){
    window._psLayer.matchL = !!(ext.layer && ext.layer.matchL);
    window._psLayer.matchR = !!(ext.layer && ext.layer.matchR);
  }
  if(window._psInset){
    const ins = Object.assign({}, def.inset, ext.inset || {});
    window._psInset.on = !!ins.on;
    window._psInset.x0 = Number.isFinite(+ins.x0) ? +ins.x0 : 0;
    window._psInset.x1 = Number.isFinite(+ins.x1) ? +ins.x1 : 1;
    window._psInset.y0 = (ins.y0 !== null && ins.y0 !== undefined && Number.isFinite(+ins.y0)) ? +ins.y0 : NaN;
    window._psInset.y1 = (ins.y1 !== null && ins.y1 !== undefined && Number.isFinite(+ins.y1)) ? +ins.y1 : NaN;
    window._psInset.fx = Number.isFinite(+ins.fx) ? +ins.fx : 0.06;
    window._psInset.fy = Number.isFinite(+ins.fy) ? +ins.fy : 0.06;
    window._psInset.w = Number.isFinite(+ins.w) ? +ins.w : 0.38;
    window._psInset.h = Number.isFinite(+ins.h) ? +ins.h : 0.34;
    window._psInset.drag = null;
  }
  const tkSrc = Object.assign({x:{}, y:{}, y1:{}}, _psCloneSafe(ext.tick || {}));
  if(window._psTick) _psInPlaceObj(window._psTick, tkSrc);
  else window._psTick = tkSrc;
  if(window._psTop){
    const tp0 = Object.assign({}, def.top, ext.top || {});
    window._psTop.on = !!tp0.on;
    window._psTop.preset = tp0.preset || 'c2k';
    window._psTop.a = Number.isFinite(+tp0.a) ? +tp0.a : 1;
    window._psTop.b = Number.isFinite(+tp0.b) ? +tp0.b : 0;
    window._psTop.k = Number.isFinite(+tp0.k) ? +tp0.k : 1;
    window._psTop.title = tp0.title || '';
    window._psTop.dec = (tp0.dec !== null && tp0.dec !== undefined && Number.isFinite(+tp0.dec)) ? +tp0.dec : undefined;
  }
  if(window._psCursor){
    const cur = Object.assign({}, def.cursor, ext.cursor || {});
    window._psCursor.on = !!cur.on;
    window._psCursor.snap = cur.snap !== false;
    window._psCursor.lines = cur.lines !== false;
    window._psCursor.box = cur.box !== false;
    window._psCursor.tipMode = cur.tipMode || '';
    window._psCursor.dec = (cur.dec !== null && cur.dec !== undefined && Number.isFinite(+cur.dec)) ? +cur.dec : undefined;
  }
  if(Array.isArray(window._psPins)){
    window._psPins.length = 0;
    if(Array.isArray(ext.pins) && ext.pins.length){
      _psCloneSafe(ext.pins).forEach(p=>window._psPins.push(p));
    }
  }
  if(window._psHeat && ext.heat && typeof ext.heat === 'object'){
    _psInPlaceObj(window._psHeat, ext.heat);
  }
  window._psSurfaceOpt = Object.assign({}, def.surfaceOpt, (ext.surfaceOpt && typeof ext.surfaceOpt === 'object') ? _psCloneSafe(ext.surfaceOpt) : {});
  // 4. Error bars, Box Pro, Fit Bands, Fit Curves, Peak Marks
  window._psErrBars = Array.isArray(ext.errBars) ? _psCloneSafe(ext.errBars) : [];
  window._psBarErr = ext.barErr ? _psCloneSafe(ext.barErr) : null;
  window._psBoxPro = ext.boxPro ? _psCloneSafe(ext.boxPro) : null;
  window._psBoxStats = ext.boxStats ? _psCloneSafe(ext.boxStats) : null;
  window._psFbOpt = Object.assign({}, def.fbOpt, ext.fbOpt ? _psCloneSafe(ext.fbOpt) : {});
  window._psFitCurves = ext.fitCurves ? _psCloneSafe(ext.fitCurves) : null;
  window._psFitCurve = ext.fitCurve ? _psCloneSafe(ext.fitCurve) : null;
  window._psInv = ext.inv ? _psCloneSafe(ext.inv) : null;
  window._psPeakMarks = ext.peakMarks ? _psCloneSafe(ext.peakMarks) : null;
  if(window._psPeakBase && typeof window._psPeakBase.importState === 'function') window._psPeakBase.importState(ext.peakBase || null);
  // 5. Fit UI inputs
  const fui = (ext.fitUI && typeof ext.fitUI === 'object') ? ext.fitUI : def.fitUI;
  {
    const ft = document.getElementById('fitType') || document.getElementById('fitTypeSelect');
    const ce = document.getElementById('customEqInput');
    const cd = document.getElementById('customDim');
    const uw = document.getElementById('useWeightsCheck');
    const wm = document.getElementById('psFitWeightMode');
    if(ft) ft.value = fui.fitType || 'linear';
    if(ce) ce.value = fui.customEq !== undefined ? fui.customEq : '';
    if(cd) cd.value = fui.customDim || '2d';
    const wMode = fui.fitWeightMode || (fui.useWeights ? 'yerr2' : 'none');
    if(uw) uw.checked = wMode !== 'none';
    if(wm) wm.value = wMode;
  }
  // 6. Per-graph Typography & Dash / Line width
  const tp = Object.assign({}, def.typo, ext.typo || {});
  if(window.Chart && Chart.defaults && Chart.defaults.font){
    Chart.defaults.font.weight = tp.bold ? 'bold' : 'normal';
    Chart.defaults.font.style = tp.italic ? 'italic' : 'normal';
    Chart.defaults.font.family = tp.fontFamily || _psBaseFont.family;
    Chart.defaults.font.size = tp.fontSize || _psBaseFont.size;
  }
  window._psFont = tp.psFont ? _psCloneSafe(tp.psFont) : null;
  window._psDash = tp.dash ? _psCloneSafe(tp.dash) : null;
  window._psLW = (tp.lw !== null && tp.lw !== undefined && Number.isFinite(+tp.lw)) ? +tp.lw : null;
  window._psAnnSize = (tp.annSize !== null && tp.annSize !== undefined && Number.isFinite(+tp.annSize)) ? +tp.annSize : null;
  _psSyncToolbarControlsFromExt(tp);
}
function psGetFrozenCols(){
  const sh = sheets[activeSheetIdx];
  const maxFreeze = Math.max(0, (columns ? columns.length : 0) - 1);
  const raw = sh && Number.isFinite(+sh.frozenCols) ? Math.floor(+sh.frozenCols) : 0;
  return Math.max(0, Math.min(maxFreeze, raw));
}
function psSetFrozenCols(count, opts){
  const sh = sheets[activeSheetIdx];
  if(!sh) return 0;
  const maxFreeze = Math.max(0, columns.length - 1);
  const next = Math.max(0, Math.min(maxFreeze, Math.floor(+count || 0)));
  if(!(opts && opts.noSnapshot) && (sh.frozenCols || 0) !== next) snapshotState();
  sh.frozenCols = next;
  if(!(opts && opts.noRender)){
    renderSheet();
    scheduleAutosave();
    if(typeof setStatus === 'function'){
      setStatus(next > 0
        ? ('Froze first ' + next + ' column' + (next > 1 ? 's' : '') + ' (' + columns.slice(0, next).map(c=>c.name).join(', ') + ') for horizontal scrolling.')
        : 'Unfroze all worksheet columns.');
    }
  }
  return next;
}
function psApplyFrozenColumns(){
  const table = document.getElementById('sheet');
  if(!table) return;
  const ths = [...table.querySelectorAll('thead th.colhead')];
  const frozen = Math.min(psGetFrozenCols(), ths.length);
  const corner = table.querySelector('thead th.corner');
  const prevFrozen = table.querySelectorAll('.ps-frozen-col, .ps-frozen-edge');
  prevFrozen.forEach(el=>{
    el.classList.remove('ps-frozen-col', 'ps-frozen-edge');
    el.style.left = '';
  });
  const btn = document.getElementById('psFreezeBtn');
  if(btn){
    btn.classList.toggle('on', frozen > 0);
    btn.textContent = frozen > 0 ? ('❄ ' + frozen + ' col' + (frozen > 1 ? 's' : '')) : '❄ Freeze';
    btn.title = frozen > 0
      ? ('First ' + frozen + ' column(s) frozen — click to change or unfreeze')
      : 'Freeze left columns so they stay pinned while scrolling horizontally';
  }
  if(frozen <= 0) return;
  let leftAcc = corner ? Math.round(corner.getBoundingClientRect().width * 10) / 10 : 58;
  const lefts = [];
  for(let ci = 0; ci < frozen; ci++){
    lefts[ci] = leftAcc;
    const th = ths[ci];
    const w = th ? th.getBoundingClientRect().width : 110;
    leftAcc = Math.round((leftAcc + (w > 0 ? w : 110)) * 10) / 10;
    if(th){
      th.classList.add('ps-frozen-col');
      if(ci === frozen - 1) th.classList.add('ps-frozen-edge');
      th.style.left = lefts[ci] + 'px';
    }
  }
  table.querySelectorAll('tbody tr:not(.spacerRow), tfoot#sheetStatsFoot tr').forEach(tr=>{
    const cells = tr.children;
    for(let ci = 0; ci < frozen; ci++){
      const td = cells[ci + 1];
      if(!td) continue;
      td.classList.add('ps-frozen-col');
      if(ci === frozen - 1) td.classList.add('ps-frozen-edge');
      td.style.left = lefts[ci] + 'px';
    }
  });
}
function _psSyncSheetMeta(sh){
  if(!sh) return;
  sh.excludedRows = Array.from(window._excludedRowIndices || []).filter(n=>Number.isInteger(n) && n >= 0);
  const sw = document.getElementById('sheetWrap');
  if(sw) sh.locked = sw.classList.contains('psLocked');
  const maxFreeze = Math.max(0, ((sh.columns && sh.columns.length) || columns.length) - 1);
  sh.frozenCols = Math.max(0, Math.min(maxFreeze, Math.floor(+sh.frozenCols || 0)));
}
function _psApplySheetMeta(sh){
  const rows = (sh && Array.isArray(sh.excludedRows)) ? sh.excludedRows.map(Number).filter(n=>Number.isInteger(n) && n >= 0) : [];
  window._excludedRowIndices = new Set(rows);
  if(sh){
    const maxFreeze = Math.max(0, ((sh.columns && sh.columns.length) || columns.length) - 1);
    sh.frozenCols = Math.max(0, Math.min(maxFreeze, Math.floor(+sh.frozenCols || 0)));
  }
  const sw = document.getElementById('sheetWrap');
  const wantLock = !!(sh && sh.locked);
  if(window.__psIcons && typeof window.__psIcons.setLock === 'function'){
    try{ window.__psIcons.setLock(wantLock); }catch(_){ if(sw) sw.classList.toggle('psLocked', wantLock); }
  }else if(sw){
    sw.classList.toggle('psLocked', wantLock);
  }
  try{ if(typeof psUpdateMaskHud === 'function') psUpdateMaskHud(); }catch(_){}
}
function syncActiveSheetFromState(){
  if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; _psSyncSheetMeta(sheets[activeSheetIdx]); }
}
function _psPromptRenameSheet(idx){
  if(!sheets[idx]) return;
  showPrompt('Rename sheet', `<label>New name<br><input class="num" style="width:100%" id="pSheetName" value="${sheets[idx].name.replace(/"/g,'&quot;')}"></label>`, ()=>{
    const newName = document.getElementById('pSheetName').value;
    if(newName && newName.trim()){
      snapshotState();
      const oldN = sheets[idx].name;
      const trimmed = newName.trim();
      sheets[idx].name = trimmed;
      graphs.forEach(g=>{ if(g.sheetRef===oldN) g.sheetRef = trimmed; });
      reports.forEach(r=>{ if(r.sheetRef===oldN) r.sheetRef = trimmed; });
      renderSheetTabs();
      renderReportTabs();
      renderActiveReportSheet();
      scheduleAutosave();
    }
  });
}
function _psPromptDeleteSheet(idx){
  if(sheets.length<=1 || !sheets[idx]) return;
  showConfirm('Delete sheet', `Delete "${sheets[idx].name}"? (You can undo this with Ctrl+Z.)`, ()=>{
    snapshotState();
    sheets.splice(idx,1);
    if(activeSheetIdx>=sheets.length) activeSheetIdx = sheets.length-1;
    else if(activeSheetIdx>idx) activeSheetIdx--;
    columns = sheets[activeSheetIdx].columns;
    numRows = sheets[activeSheetIdx].numRows;
    _psApplySheetMeta(sheets[activeSheetIdx]);
    renderSheet();
    renderSheetTabs();
    applyGraphToUI(activeGraphIdx);
    scheduleAutosave();
    setStatus('Sheet deleted.');
  });
}
function loadSheet(idx){
  if(!sheets[idx]) return;
  try{ syncActiveGraphFromUI(); }catch(e){}
  syncActiveSheetFromState();
  activeSheetIdx = idx;
  columns = sheets[idx].columns;
  numRows = sheets[idx].numRows;
  _psApplySheetMeta(sheets[idx]);
  try{ if(columns.some(c=>c && c.fxLive && c.fx)) psfRecalcLive(); }catch(_){}
  { const nm=sheets[idx].name, gi=graphs.findIndex(g=>g.sheetRef===nm), cg=graphs[activeGraphIdx];
    if(gi>=0){ activeGraphIdx=gi; }
    else if(cg && cg.sheetRef && cg.sheetRef!==nm){ let ui=graphs.findIndex(g=>!g.sheetRef); if(ui<0){ graphs.push(Object.assign(defaultGraphConfig('Graph'+(graphs.length+1)),{folder:sheets[idx].folder||''})); ui=graphs.length-1; } activeGraphIdx=ui; } }
  renderSheet();
  renderSheetTabs();
  applyGraphToUI(activeGraphIdx); // keep the chart in sync with the now-active sheet's columns, rather than leaving stale content from the previous sheet
  setStatus('Switched to '+(sheets[idx].isMatrix?'matrix':'worksheet')+': '+sheets[idx].name);
}
function addSheet(){
  snapshotState();
  syncActiveSheetFromState();
  const idx = sheets.length;
  let name = 'Sheet'+(idx+1), n = idx+1;
  while(sheets.some(s=>s.name===name)){ n++; name = 'Sheet'+n; } // avoid a duplicate tab label after a prior delete+add
  const newCols = [
    {name:'A', longName:'X', type:'X', values:new Array(10).fill('')},
    {name:'B', longName:'Y', type:'Y', values:new Array(10).fill('')}
  ];
  sheets.push({name, columns:newCols, numRows:10, folder:(window.PSX&&PSX.newItemFolder?PSX.newItemFolder():'')});
  loadSheet(idx);
  switchView('sheet');
  setStatus('New worksheet added: '+name);
}
function psAddMatrixSheet(rows, cols){
  const nr = Math.max(2, Math.min(200, parseInt(rows, 10) || 12));
  const nc = Math.max(2, Math.min(200, parseInt(cols, 10) || 12));
  snapshotState();
  syncActiveSheetFromState();
  let n = sheets.filter(s=>s.isMatrix).length + 1;
  let name = 'Matrix' + n;
  while(sheets.some(s=>s.name===name)){ n++; name = 'Matrix' + n; }
  const mCols = [];
  for(let j=0;j<nc;j++){
    const xv = +((j/(nc-1))*10).toPrecision(4);
    const vals = [];
    for(let i=0;i<nr;i++){
      const yv = (i/(nr-1))*10;
      const zv = Math.sin(xv*0.6)*Math.cos(yv*0.6);
      vals.push(String(+zv.toPrecision(5)));
    }
    mCols.push({ name: colLetter(j), longName: 'x=' + xv, type:'Y', values: vals });
  }
  sheets.push({
    name, isMatrix: true, columns: mCols, numRows: nr,
    folder: (window.PSX && PSX.newItemFolder ? PSX.newItemFolder() : ''),
    matrix: { xMin:0, xMax:10, yMin:0, yMax:10, nx:nc, ny:nr, xLabel:'X', yLabel:'Y', zLabel:'Z' }
  });
  loadSheet(sheets.length - 1);
  switchView('sheet');
  scheduleAutosave();
  setStatus(`New Matrix sheet "${name}" (${nr}×${nc}) added.`);
}
function psDuplicateActiveSheet(){
  const src = sheets[activeSheetIdx];
  if(!src) return;
  syncActiveSheetFromState();
  snapshotState();
  let base = src.name.replace(/\s*\(\d+\)$/,'');
  let copyIdx = 2, name = `${base} (${copyIdx})`;
  while(sheets.some(s=>s.name===name)){ copyIdx++; name = `${base} (${copyIdx})`; }
  const cloneCols = (src.columns || columns).map(c=>({
    name: c.name, longName: c.longName, type: c.type,
    values: Array.isArray(c.values) ? c.values.slice() : []
  }));
  const sh = {
    name, columns: cloneCols, numRows: src.numRows || numRows,
    folder: src.folder || '',
    excludedRows: Array.isArray(src.excludedRows) ? src.excludedRows.slice() : [],
    frozenCols: Number.isFinite(+src.frozenCols) ? Math.floor(+src.frozenCols) : 0,
    locked: !!src.locked
  };
  if(src.isMatrix){ sh.isMatrix = true; if(src.matrix) sh.matrix = _psCloneSafe(src.matrix); }
  sheets.push(sh);
  loadSheet(sheets.length - 1);
  switchView('sheet');
  scheduleAutosave();
  setStatus(`Duplicated sheet as "${name}".`);
}
function renderWorkbookBottomBar(){
  const host = document.getElementById('psWbTabs');
  const badge = document.getElementById('psWbCountBadge');
  const tabEl = document.getElementById('sheetViewTab');
  const actSh = sheets[activeSheetIdx];
  if(tabEl && actSh){
    tabEl.textContent = (actSh.isMatrix ? '⊞ ' : '📋 ') + actSh.name;
  }
  if(!host) return;
  const visible = [];
  sheets.forEach((s, idx)=>{
    if(!(window.PSX && PSX.hideItem && PSX.hideItem(s))) visible.push({ s, idx });
  });
  const list = visible.length ? visible : sheets.map((s, idx)=>({ s, idx }));
  host.innerHTML = list.map(({ s, idx })=>{
    const isAct = idx === activeSheetIdx;
    const isMx = !!s.isMatrix;
    const dims = `${s.numRows||0}×${(s.columns||[]).length}`;
    return `<div class="ps-wb-tab${isAct?' active':''}${isMx?' matrix':''}" data-wb-idx="${idx}" title="${psEsc(s.name)} (${dims}${isMx?', Matrix':''}) — click to switch, double-click to rename">`+
      `<span class="ps-wb-ic">${isMx?'⊞':'🗂'}</span><span class="ps-wb-lbl">${psEsc(s.name)}</span>`+
      (isMx ? '<span class="ps-wb-mxtag">M</span>' : '')+
      (sheets.length>1 ? '<span class="ps-wb-del" title="Delete sheet">×</span>' : '')+
      `</div>`;
  }).join('');
  host.querySelectorAll('.ps-wb-tab').forEach(el=>{
    const idx = +el.dataset.wbIdx;
    el.addEventListener('click', e=>{
      if(e.target.classList.contains('ps-wb-del')){ e.stopPropagation(); _psPromptDeleteSheet(idx); return; }
      loadSheet(idx);
      switchView('sheet');
    });
    el.addEventListener('dblclick', ()=>_psPromptRenameSheet(idx));
  });
  const visPos = list.findIndex(it=>it.idx === activeSheetIdx);
  if(badge){
    const posStr = (visPos >= 0 ? (visPos + 1) : (activeSheetIdx + 1)) + ' / ' + list.length;
    badge.textContent = posStr + (actSh && actSh.isMatrix ? ' · M' : '');
  }
  const activeTabEl = host.querySelector('.ps-wb-tab.active');
  if(activeTabEl && activeTabEl.scrollIntoView){
    try{ activeTabEl.scrollIntoView({ block:'nearest', inline:'nearest' }); }catch(_){}
  }
}
function renderSheetTabs(){
  const wrap = document.getElementById('sheetTabList');
  if(!wrap) return;
  try{ window.PSX&&PSX.renderFolders&&PSX.renderFolders(); }catch(e){}
  const visCount = sheets.filter(s=>!(window.PSX&&PSX.hideItem&&PSX.hideItem(s))).length;
  const scBadge = document.getElementById('psSheetCountBadge');
  if(scBadge) scBadge.textContent = `(${visCount})`;
  wrap.innerHTML = sheets.map((s,idx)=>{
    if(window.PSX&&PSX.hideItem&&PSX.hideItem(s)) return '';
    const isMx = !!s.isMatrix;
    const dims = `${s.numRows||0}×${(s.columns||[]).length}${isMx?' M':''}`;
    return `<div class="tree-node ${idx===activeSheetIdx?'active':''}" data-sheet-idx="${idx}" title="Click to open, double-click to rename (${dims})">
      <span class="ic">${isMx?'⊞':'🗂'}</span><span class="sheetNameLabel" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${psEsc(s.name)}</span>
      <span class="small" style="opacity:.6;font-size:10px;margin-right:3px;">${dims}</span>
      ${sheets.length>1 ? `<span class="delSheetBtn" title="Delete worksheet" style="opacity:.6; padding:0 4px;">🗑</span>` : ''}
    </div>`;
  }).join('');
  wrap.querySelectorAll('.tree-node').forEach(node=>{
    const idx = +node.dataset.sheetIdx;
    node.addEventListener('click', e=>{
      if(e.target.classList.contains('delSheetBtn')) return;
      loadSheet(idx);
      switchView('sheet');
    });
    node.addEventListener('dblclick', ()=>_psPromptRenameSheet(idx));
    const delBtn = node.querySelector('.delSheetBtn');
    if(delBtn) delBtn.addEventListener('click', e=>{ e.stopPropagation(); _psPromptDeleteSheet(idx); });
  });
  renderWorkbookBottomBar();
}

/* ===== PlotStudio Pro Upgrade Step 8/10: Persistent Report Sheets & Project Explorer Archive ===== */
function _psReportIcon(cat){
  return cat==='fit' ? '📉' : cat==='stats' ? '📊' : cat==='anova' ? '📐' : cat==='signal' ? '〰' : cat==='note' ? '📝' : '📄';
}
function _psUniqueReportName(base){
  const root = String(base || 'Report').replace(/\s+/g, '') || 'Report';
  let n = 1;
  while(reports.some(r=>r.name === root + n)) n++;
  return root + n;
}
function psCreateReportSheet(spec, opts){
  spec = spec || {}; opts = opts || {};
  if(!opts.noSnapshot) snapshotState();
  const cat = spec.category || 'analysis';
  const defBase = cat==='fit' ? 'NLFitReport' : cat==='stats' ? 'DescStats' : cat==='note' ? 'ReportNote' : 'Report';
  const name = spec.name && !reports.some(r=>r.name===spec.name) ? spec.name : _psUniqueReportName(spec.name || defBase);
  const nowIso = new Date().toISOString();
  const tablesIn = Array.isArray(spec.tables) ? _psCloneSafe(spec.tables) : [];
  const extracted = (!tablesIn.length && spec.html && /<table[\s>]/i.test(spec.html)) ? _psExtractReportTables(spec.html) : null;
  const rep = {
    id: spec.id || ('rep_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
    name,
    category: cat,
    title: spec.title || name,
    subtitle: spec.subtitle || '',
    createdAt: spec.createdAt || nowIso,
    updatedAt: nowIso,
    folder: (spec.folder !== undefined) ? spec.folder : (window.PSX && PSX.newItemFolder ? PSX.newItemFolder() : ''),
    sheetRef: (spec.sheetRef !== undefined) ? spec.sheetRef : (sheets[activeSheetIdx] ? sheets[activeSheetIdx].name : ''),
    graphRef: (spec.graphRef !== undefined) ? spec.graphRef : (graphs[activeGraphIdx] ? graphs[activeGraphIdx].name : ''),
    kpis: Array.isArray(spec.kpis) ? _psCloneSafe(spec.kpis) : [],
    meta: Array.isArray(spec.meta) ? _psCloneSafe(spec.meta) : [],
    tables: tablesIn.length ? tablesIn : (extracted ? extracted.tables : []),
    html: spec.html ? String(spec.html) : '',
    notes: spec.notes ? String(spec.notes) : (extracted ? extracted.plainNotes : ''),
    collapsed: spec.collapsed ? Object.assign({}, spec.collapsed) : {}
  };
  reports.push(rep);
  activeReportIdx = reports.length - 1;
  renderReportTabs();
  renderActiveReportSheet();
  scheduleAutosave();
  if(opts.open !== false){ switchView('report'); }
  setStatus(`Saved persistent Report Sheet "${rep.name}".`);
  return rep;
}

function _psExtractReportTables(bodyHtml){
  const tables = [];
  let plainNotes = '';
  let visualHtml = '';
  try{
    const host = document.createElement('div');
    host.innerHTML = String(bodyHtml || '');
    const tblEls = host.querySelectorAll ? Array.from(host.querySelectorAll('table')) : [];
    tblEls.forEach((tbl, ti)=>{
      const trs = Array.from(tbl.querySelectorAll('tr'));
      if(!trs.length) return;
      let headers = [];
      const rows = [];
      trs.forEach((tr, ri)=>{
        const ths = Array.from(tr.querySelectorAll('th'));
        const tds = Array.from(tr.querySelectorAll('td'));
        if(ri === 0 && ths.length && !tds.length){
          headers = ths.map(c=>String(c.textContent||'').trim());
        } else {
          const cells = Array.from(tr.children).map(c=>String(c.textContent||'').trim());
          if(cells.length) rows.push(cells);
        }
      });
      if(!headers.length && rows.length){
        const maxC = Math.max(...rows.map(r=>r.length));
        headers = Array.from({length:maxC}, (_, i)=>'Col '+(i+1));
      }
      if(rows.length || headers.length){
        tables.push({ title: 'Table ' + (ti + 1), headers, rows, collapsed: false });
      }
      tbl.remove();
    });
    const txt = String(host.textContent || '').trim();
    if(txt) plainNotes = txt;
    if(host.querySelector && host.querySelector('svg,canvas,img,pre,p,ul,ol')) visualHtml = host.innerHTML.trim();
  }catch(_){}
  return { tables, plainNotes: tables.length ? '' : plainNotes, visualHtml };
}

function psExtractReportFromHtml(title, bodyHtml, extra){
  extra = extra || {};
  const ext = _psExtractReportTables(bodyHtml);
  const tables = ext.tables, meta = [], kpis = [];
  const plainNotes = tables.length ? '' : ext.plainNotes;
  const tLow = String(title || '').toLowerCase();
  const cat = extra.category || (/fit|regress|peak/.test(tLow) ? 'fit' : /anova|ks|chi|test|stat|survival|roc|normality|corr/.test(tLow) ? 'stats' : /fft|smooth|signal|wavelet|filter/.test(tLow) ? 'signal' : 'analysis');
  return psCreateReportSheet({
    name: extra.name || (cat==='fit' ? 'FitReport' : cat==='stats' ? 'StatsReport' : 'AnalysisReport'),
    category: cat,
    title: title || 'Analysis Result',
    subtitle: extra.subtitle || ('Captured from ' + (sheets[activeSheetIdx]?.name || 'Sheet')),
    kpis, meta, tables,
    html: bodyHtml || '',
    notes: extra.notes || plainNotes
  }, { open: extra.open !== false });
}

function psCreateFitReportSheet(fitObj, opts){
  const f = fitObj || window._lastFit;
  if(!f){ setStatus('Run a curve fit first, then create a Fit Report Sheet.'); return null; }
  const st = f.stats || {};
  const tq = (typeof psTInv==='function' && st.dof >= 1) ? psTInv(0.975, st.dof) : 1.96;
  const paramRows = (f.paramNames || []).map((nm, i)=>{
    const v = f.params ? f.params[i] : NaN;
    const se = f.se ? f.se[i] : NaN;
    const isFixed = !!(f.fixed && f.fixed[i]);
    const ciLo = (isFinite(v) && isFinite(se)) ? (v - tq * se) : NaN;
    const ciHi = (isFinite(v) && isFinite(se)) ? (v + tq * se) : NaN;
    return [
      nm,
      isFinite(v) ? (+Number(v).toPrecision(6)).toString() : 'NaN',
      isFinite(se) ? (+Number(se).toPrecision(4)).toString() : (isFixed ? '0 (fixed)' : 'n/a'),
      isFinite(ciLo) ? (+Number(ciLo).toPrecision(5)).toString() : '—',
      isFinite(ciHi) ? (+Number(ciHi).toPrecision(5)).toString() : '—',
      isFixed ? 'Fixed' : 'Free'
    ];
  });
  const statsRows = [
    ['Points (n)', String(f.xs ? f.xs.length : 0)],
    ['Free Parameters / dof', `${f.kFree ?? 0} / ${st.dof ?? '—'}`],
    ['R² (COD)', isFinite(f.r2) ? f.r2.toFixed(6) : '—'],
    ['Adj. R²', isFinite(st.adjR2) ? st.adjR2.toFixed(6) : '—'],
    ['Residual Sum of Squares (SS_res)', isFinite(st.ssRes) ? (+Number(st.ssRes).toPrecision(6)).toString() : '—'],
    ['Reduced Chi-Sqr (χ²_red)', isFinite(st.chi2Red) ? (+Number(st.chi2Red).toPrecision(5)).toString() : '—'],
    ['RMSE', isFinite(st.rmse) ? (+Number(st.rmse).toPrecision(5)).toString() : '—'],
    ['AIC / AICc', `${isFinite(st.aic)?st.aic.toFixed(3):'—'} / ${isFinite(st.aicc)?st.aicc.toFixed(3):'—'}`],
    ['Mean Residual', isFinite(f.meanResidual) ? (+Number(f.meanResidual).toPrecision(4)).toString() : '—'],
    ['Runs z-score (residuals)', isFinite(f.runsZ) ? f.runsZ.toFixed(3) : '—']
  ];
  const resRows = (f.xs || []).slice(0, 200).map((x, i)=>{
    let yHat = NaN; try{ yHat = f.predictFn(x); }catch(_){}
    const res = isFinite(yHat) ? (f.ys[i] - yHat) : NaN;
    return [
      String(+Number(x).toPrecision(6)),
      String(+Number(f.ys[i]).toPrecision(6)),
      isFinite(yHat) ? String(+Number(yHat).toPrecision(6)) : '—',
      isFinite(res) ? String(+Number(res).toPrecision(5)) : '—'
    ];
  });
  const kpis = [
    { label:'Model', value: String(f.modelLabel || f.type || 'Fit') },
    { label:'R²', value: isFinite(f.r2) ? f.r2.toFixed(5) : '—' },
    { label:'Adj. R²', value: isFinite(st.adjR2) ? st.adjR2.toFixed(5) : '—' },
    { label:'χ²_red', value: isFinite(st.chi2Red) ? (+Number(st.chi2Red).toPrecision(4)).toString() : '—' },
    { label:'RMSE', value: isFinite(st.rmse) ? (+Number(st.rmse).toPrecision(4)).toString() : '—' },
    { label:'AICc', value: isFinite(st.aicc) ? st.aicc.toFixed(2) : (isFinite(st.aic) ? st.aic.toFixed(2) : '—') }
  ];
  const meta = [
    { label:'Solver', value:'Levenberg–Marquardt (bounded, weighted)' },
    { label:'Weighting', value: f.ws ? 'Weighted by 1/err²' : 'Unweighted (ordinary least squares)' },
    { label:'Masked Rows Excluded', value: String((window._excludedRowIndices && window._excludedRowIndices.size) || 0) },
    { label:'Equation', value: String(f.modelLabel || f.type || 'Custom') }
  ];
  const tables = [];
  if(paramRows.length){
    tables.push({ title:'Parameters (± SE & 95% CI)', headers:['Parameter','Value','Std. Error','95% CI Low','95% CI High','Status'], rows:paramRows, collapsed:false });
  }
  tables.push({ title:'Goodness-of-Fit Statistics', headers:['Metric','Value'], rows:statsRows, collapsed:false });
  if(resRows.length){
    tables.push({ title:`Residuals Data (showing ${resRows.length} of ${f.xs.length})`, headers:['X','Y Actual','Y Fitted','Residual (Y−Ŷ)'], rows:resRows, collapsed:true });
  }
  return psCreateReportSheet({
    name: opts && opts.name ? opts.name : undefined,
    category: 'fit',
    title: `Nonlinear Curve Fit — ${f.modelLabel || f.type || 'Fit'}`,
    subtitle: `Workbook: ${sheets[activeSheetIdx]?.name||'Sheet1'} · Graph: ${graphs[activeGraphIdx]?.name||'Graph1'}`,
    kpis, meta, tables, notes: (document.getElementById('fitEq')||{}).textContent || ''
  }, opts || { open: true });
}

function psCreateStatsReportSheet(opts){
  const numCols = [];
  columns.forEach((c, ci)=>{
    const vals = numericUnmasked(c.values);
    if(vals.length) numCols.push({ c, ci, vals });
  });
  if(!numCols.length){ setStatus('No numeric data in active sheet for a Statistics Report.'); return null; }
  const rows = numCols.map(({ c, vals })=>{
    const m = mean(vals), sd = stdev(vals), sem = sd / Math.sqrt(vals.length);
    const q1 = quantile(vals, 0.25), med = median(vals), q3 = quantile(vals, 0.75);
    return [
      `${c.name} — ${c.longName||c.name}`,
      c.type || 'Y',
      String(vals.length),
      m.toPrecision(6),
      sd.toPrecision(5),
      sem.toPrecision(4),
      __psMin([...vals]).toPrecision(5),
      q1.toPrecision(5),
      med.toPrecision(5),
      q3.toPrecision(5),
      __psMax([...vals]).toPrecision(5),
      vals.reduce((s,v)=>s+v,0).toPrecision(6)
    ];
  });
  const masked = (window._excludedRowIndices && window._excludedRowIndices.size) || 0;
  return psCreateReportSheet({
    category: 'stats',
    title: `Descriptive Statistics — ${sheets[activeSheetIdx]?.name || 'Sheet1'}`,
    subtitle: `${numCols.length} numeric column(s)${masked ? ` · ${masked} masked row(s) excluded` : ''}`,
    kpis: [
      { label:'Columns', value: String(numCols.length) },
      { label:'Masked Rows', value: String(masked) },
      { label:'Active Sheet', value: sheets[activeSheetIdx]?.name || 'Sheet1' }
    ],
    meta: [
      { label:'Source Sheet', value: sheets[activeSheetIdx]?.name || 'Sheet1' },
      { label:'Excluded Rows (Masked)', value: String(masked) }
    ],
    tables: [{
      title: 'Column Descriptive Statistics',
      headers: ['Column','Role','N','Mean','SD','SEM','Min','Q1','Median','Q3','Max','Sum'],
      rows, collapsed: false
    }]
  }, opts || { open: true });
}

function loadReport(idx){
  if(idx < 0 || idx >= reports.length) return;
  activeReportIdx = idx;
  renderReportTabs();
  renderActiveReportSheet();
}
function addReport(title){
  return psCreateReportSheet({
    category: 'note',
    title: title || 'Custom Analysis Report',
    subtitle: `Workbook: ${sheets[activeSheetIdx]?.name || 'Sheet1'}`,
    meta: [{ label:'Type', value:'User Analysis / Notes Sheet' }],
    tables: [],
    notes: ''
  }, { open: true });
}
function deleteReport(idx){
  if(idx < 0 || idx >= reports.length) return;
  snapshotState();
  reports.splice(idx, 1);
  if(activeReportIdx >= reports.length) activeReportIdx = reports.length - 1;
  renderReportTabs();
  renderActiveReportSheet();
  scheduleAutosave();
  setStatus('Report sheet deleted.');
}
function renderReportTabs(){
  const listEl = document.getElementById('reportTabList');
  const selEl = document.getElementById('psReportSelect');
  const cntBadge = document.getElementById('psReportCountBadge');
  const tabCnt = document.getElementById('psTabRepCount');
  const visCount = reports.filter(r=>!(window.PSX&&PSX.hideItem&&PSX.hideItem(r))).length;
  if(cntBadge) cntBadge.textContent = `(${visCount})`;
  if(tabCnt) tabCnt.textContent = `(${reports.length})`;
  try{ window.PSX&&PSX.renderFolders&&PSX.renderFolders(); }catch(_){}

  if(listEl){
    if(!visCount){
      listEl.innerHTML = `<div class="small" style="padding:3px 8px;opacity:.65;">— no saved reports —</div>`;
    } else {
      listEl.innerHTML = reports.map((r, idx)=>{
        if(window.PSX&&PSX.hideItem&&PSX.hideItem(r)) return '';
        const act = idx === activeReportIdx;
        return `<div class="tree-node${act?' active':''}" data-rep-idx="${idx}" title="${psEsc(r.title)} (${psEsc(r.sheetRef||'')}) — click to open, double-click to rename">
          <span class="ic">${_psReportIcon(r.category)}</span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${psEsc(r.name)}</span>
          <span class="delRepBtn" title="Delete report sheet" style="opacity:.6;padding:0 4px;">🗑</span>
        </div>`;
      }).join('');
      listEl.querySelectorAll('.tree-node[data-rep-idx]').forEach(node=>{
        const idx = +node.dataset.repIdx;
        node.addEventListener('click', e=>{
          if(e.target.classList.contains('delRepBtn')){
            e.stopPropagation();
            showConfirm('Delete Report Sheet', `Delete report "${reports[idx].name}"? (Ctrl+Z undoes this.)`, ()=>deleteReport(idx));
            return;
          }
          loadReport(idx);
          switchView('report');
        });
        node.addEventListener('dblclick', ()=>{
          const cur = reports[idx]; if(!cur) return;
          showPrompt('Rename Report Sheet', `<label>Report name<br><input class="num" style="width:100%" id="pRepName" value="${psEsc(cur.name)}"></label>`, ()=>{
            const nv = document.getElementById('pRepName').value.trim();
            if(nv){ snapshotState(); cur.name = nv; cur.updatedAt = new Date().toISOString(); renderReportTabs(); renderActiveReportSheet(); scheduleAutosave(); }
          });
        });
      });
    }
  }
  if(selEl){
    if(!reports.length){
      selEl.innerHTML = '<option value="-1">(no report sheets)</option>';
    } else {
      selEl.innerHTML = reports.map((r, i)=>`<option value="${i}"${i===activeReportIdx?' selected':''}>${_psReportIcon(r.category)} ${psEsc(r.name)} — ${psEsc(r.title)}</option>`).join('');
    }
  }
}

function psReportToMarkdown(rep){
  if(!rep) return '';
  const out = [];
  out.push(`# ${rep.title || rep.name}`);
  if(rep.subtitle) out.push(`*${rep.subtitle}*`);
  out.push(`- Created: ${rep.createdAt ? rep.createdAt.slice(0,19).replace('T',' ') : ''}`);
  if(rep.sheetRef) out.push(`- Source Sheet: ${rep.sheetRef}`);
  if(rep.graphRef) out.push(`- Source Graph: ${rep.graphRef}`);
  if(rep.kpis && rep.kpis.length){
    out.push('\n## Summary Metrics');
    rep.kpis.forEach(k=>out.push(`- **${k.label}**: ${k.value}`));
  }
  if(rep.meta && rep.meta.length){
    out.push('\n## Parameters & Provenance');
    rep.meta.forEach(m=>out.push(`- **${m.label}**: ${m.value}`));
  }
  (rep.tables || []).forEach(tbl=>{
    out.push(`\n## ${tbl.title || 'Table'}`);
    if(tbl.headers && tbl.headers.length){
      out.push('| ' + tbl.headers.join(' | ') + ' |');
      out.push('| ' + tbl.headers.map(()=>'---').join(' | ') + ' |');
    }
    (tbl.rows || []).forEach(r=>out.push('| ' + r.join(' | ') + ' |'));
  });
  if(rep.notes && rep.notes.trim()){
    out.push('\n## Notes\n```\n' + rep.notes.trim() + '\n```');
  }
  return out.join('\n');
}

function psSendReportToSheet(rep){
  if(!rep) return null;
  const tbls = (rep.tables || []).filter(t=>t && t.headers && t.headers.length && t.rows && t.rows.length);
  if(!tbls.length){ setStatus('This report does not contain structured data tables to export.'); return null; }
  snapshotState();
  syncActiveSheetFromState();
  const baseName = `${rep.name}_Data`;
  let name = baseName, k = 2;
  while(sheets.some(s=>s.name===name)){ name = `${baseName}_${k++}`; }
  const outCols = [];
  let maxRows = 1;
  tbls.forEach(tbl=>{
    maxRows = Math.max(maxRows, tbl.rows.length);
    tbl.headers.forEach((hd, hj)=>{
      const idx = outCols.length;
      const vals = tbl.rows.map(r=>r[hj] !== undefined ? String(r[hj]) : '');
      const numRatio = vals.filter(v=>v!==''&&isFinite(+v)).length / Math.max(1, vals.filter(v=>v!=='').length);
      outCols.push({
        name: colLetter(idx),
        longName: `${tbl.title ? tbl.title + ' · ' : ''}${hd}`,
        type: (idx === 0 && numRatio > 0.7) ? 'X' : (numRatio > 0.7 ? 'Y' : 'none'),
        values: vals
      });
    });
  });
  outCols.forEach(c=>{ while(c.values.length < maxRows) c.values.push(''); });
  sheets.push({ name, columns: outCols, numRows: maxRows, folder: rep.folder || '' });
  loadSheet(sheets.length - 1);
  switchView('sheet');
  scheduleAutosave();
  setStatus(`Exported report tables to new worksheet "${name}".`);
  return sheets[sheets.length - 1];
}

function renderActiveReportSheet(){
  const body = document.getElementById('psReportBody');
  const catBadge = document.getElementById('psRepCatBadge');
  const sBtn = document.getElementById('psRepSrcSheetBtn');
  const gBtn = document.getElementById('psRepSrcGraphBtn');
  const bckBtn = document.getElementById('psRepBackSplitBtn');
  if(!body) return;

  const wa = document.getElementById('workarea');
  if(bckBtn) bckBtn.style.display = (wa && wa.classList.contains('ps-split')) ? 'inline-flex' : 'none';

  const rep = reports[activeReportIdx];
  if(!rep){
    if(catBadge) catBadge.textContent = 'REPORT';
    if(sBtn) sBtn.style.display = 'none';
    if(gBtn) gBtn.style.display = 'none';
    body.innerHTML = `<div class="ps-rep-empty">
      <div style="font-size:34px;opacity:.5;">📄</div>
      <b>No Report Sheet Selected</b>
      <p class="small" style="max-width:440px;margin:6px auto 12px;">Create persistent Publication analysis report sheets from <b>Curve Fit → 📄 Report Sheet</b>, <b>Descriptive Statistics → 📄 Stats Report Sheet</b>, or the <b>📄 Save as Report Sheet</b> button on any statistical/ANOVA/Peak/PCA result dialog.</p>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn primary" id="psRepEmptyStatsBtn">📊 Stats Report (Active Sheet)</button>
        <button type="button" class="btn" id="psRepEmptyNewBtn">＋ New Blank Report</button>
      </div>
    </div>`;
    const es = document.getElementById('psRepEmptyStatsBtn');
    const en = document.getElementById('psRepEmptyNewBtn');
    if(es) es.onclick = ()=>psCreateStatsReportSheet();
    if(en) en.onclick = ()=>addReport();
    return;
  }

  if(catBadge) catBadge.textContent = String(rep.category || 'REPORT').toUpperCase();
  if(sBtn){
    const si = sheets.findIndex(s=>s.name===rep.sheetRef);
    sBtn.style.display = si >= 0 ? 'inline-flex' : 'none';
    sBtn.textContent = `🗂 ${rep.sheetRef}`;
    sBtn.onclick = ()=>{ if(si >= 0){ loadSheet(si); switchView('sheet'); } };
  }
  if(gBtn){
    const gi = graphs.findIndex(g=>g.name===rep.graphRef);
    gBtn.style.display = gi >= 0 ? 'inline-flex' : 'none';
    gBtn.textContent = `📈 ${rep.graphRef}`;
    gBtn.onclick = ()=>{ if(gi >= 0){ loadGraph(gi); switchView('graph'); } };
  }

  const secOpen = key => !(rep.collapsed && rep.collapsed[key]);
  let html = `<div class="ps-rep-header-card">
    <div style="display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;">
      <h2 style="margin:0;font-size:16px;">${_psReportIcon(rep.category)} ${psEsc(rep.title)}</h2>
      <span class="small" style="opacity:.7;">${rep.createdAt ? psEsc(rep.createdAt.slice(0,19).replace('T',' ')) : ''}</span>
    </div>
    ${rep.subtitle ? `<div class="small" style="margin-top:3px;opacity:.85;">${psEsc(rep.subtitle)}</div>` : ''}
  </div>`;

  if(rep.kpis && rep.kpis.length){
    html += `<div class="ps-rep-kpi-grid">` + rep.kpis.map(k=>`
      <div class="ps-rep-kpi"><div class="ps-rep-kpi-lbl">${psEsc(k.label)}</div><div class="ps-rep-kpi-val">${psEsc(k.value)}</div></div>
    `).join('') + `</div>`;
  }

  if(rep.meta && rep.meta.length){
    const openM = secOpen('meta');
    html += `<div class="ps-rep-sec" data-sec="meta">
      <div class="ps-rep-sec-head"><span class="ps-rep-chev">${openM?'▾':'▸'}</span> Parameters &amp; Provenance</div>
      <div class="ps-rep-sec-body" style="${openM?'':'display:none;'}">
        <table class="ps-rep-tbl"><tbody>` +
        rep.meta.map(m=>`<tr><th style="width:210px;text-align:left;">${psEsc(m.label)}</th><td>${psEsc(m.value)}</td></tr>`).join('') +
        `</tbody></table></div></div>`;
  }

  (rep.tables || []).forEach((tbl, ti)=>{
    const key = 't' + ti;
    const openT = !tbl.collapsed && secOpen(key);
    html += `<div class="ps-rep-sec" data-sec="${key}" data-tidx="${ti}">
      <div class="ps-rep-sec-head"><span class="ps-rep-chev">${openT?'▾':'▸'}</span> ${psEsc(tbl.title || ('Table ' + (ti+1)))} <span class="small" style="margin-left:auto;opacity:.65;">${(tbl.rows||[]).length} row(s)</span></div>
      <div class="ps-rep-sec-body" style="${openT?'':'display:none;'}overflow:auto;">
        <table class="ps-rep-tbl">
          <thead><tr>${(tbl.headers||[]).map(h=>`<th>${psEsc(h)}</th>`).join('')}</tr></thead>
          <tbody>${(tbl.rows||[]).map(r=>`<tr>${r.map(c=>`<td>${psEsc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    </div>`;
  });

  const rawVisual = (rep.html && rep.tables && rep.tables.length) ? _psExtractReportTables(rep.html).visualHtml : rep.html;
  if(rawVisual){
    const openH = secOpen('raw');
    html += `<div class="ps-rep-sec" data-sec="raw">
      <div class="ps-rep-sec-head"><span class="ps-rep-chev">${openH?'▾':'▸'}</span> ${rep.tables && rep.tables.length ? 'Visuals &amp; Summary' : 'Captured Analysis Output'}</div>
      <div class="ps-rep-sec-body" style="${openH?'':'display:none;'}overflow:auto;">${rawVisual}</div>
    </div>`;
  }

  const openN = secOpen('notes');
  html += `<div class="ps-rep-sec" data-sec="notes">
    <div class="ps-rep-sec-head"><span class="ps-rep-chev">${openN?'▾':'▸'}</span> Report Notes / Equations</div>
    <div class="ps-rep-sec-body" style="${openN?'':'display:none;'}">
      <textarea id="psReportNotesInput" rows="5" style="width:100%;font:12px Consolas,monospace;padding:6px;box-sizing:border-box;" placeholder="Add conclusions, experimental conditions, or equation notes…">${psEsc(rep.notes||'')}</textarea>
    </div>
  </div>`;

  body.innerHTML = html;

  body.querySelectorAll('.ps-rep-sec-head').forEach(hd=>{
    hd.addEventListener('click', ()=>{
      const sec = hd.closest('.ps-rep-sec');
      const key = sec.dataset.sec;
      const tidx = sec.dataset.tidx;
      const bEl = sec.querySelector('.ps-rep-sec-body');
      const hidden = bEl.style.display === 'none';
      bEl.style.display = hidden ? '' : 'none';
      hd.querySelector('.ps-rep-chev').textContent = hidden ? '▾' : '▸';
      rep.collapsed = rep.collapsed || {};
      rep.collapsed[key] = !hidden;
      if(tidx !== undefined && rep.tables[+tidx]) rep.tables[+tidx].collapsed = !hidden;
      scheduleAutosave();
    });
  });

  const notesTa = document.getElementById('psReportNotesInput');
  if(notesTa){
    notesTa.addEventListener('input', ()=>{
      rep.notes = notesTa.value;
      rep.updatedAt = new Date().toISOString();
      scheduleAutosave();
    });
  }
}

function colLetter(i){ let s=''; i=Math.floor(i); do{ s=String.fromCharCode(65+i%26)+s; i=Math.floor(i/26)-1; }while(i>=0); return s; }   /* A…Z, AA, AB… (was single letters only) */
// Generates `count` new column name(s) guaranteed not to collide with any EXISTING column name, or
// with each other. Column names are used as object keys in the Script/Python consoles' `data` object
// and as parameter names in the formula engine — a collision would silently make one column's data
// completely inaccessible (the other simply overwrites it), so this must never produce a duplicate.
function generateUniqueColNames(count){
  const result = [];
  let idx = columns.length;
  while(result.length < count){
    const name = colLetter(idx % 26) + (idx>=26 ? Math.floor(idx/26) : '');
    idx++;
    if(!columns.some(c=>c.name===name) && !result.includes(name)) result.push(name);
  }
  return result;
}
function generateUniqueColName(){ return generateUniqueColNames(1)[0]; }
function _psRowMasked(ri){
  return !!(window._excludedRowIndices && window._excludedRowIndices.has(ri));
}
function numericUnmasked(arr){
  const ex = window._excludedRowIndices;
  const out = [];
  for(let r=0; r<arr.length; r++){
    if(ex && ex.has(r)) continue;
    const v = parseFloat(arr[r]);
    if(!isNaN(v)) out.push(v);
  }
  return out;
}
function psColumnPairing(cols){
  const list = cols || columns || [];
  let xCount = 0;
  for(let i=0;i<list.length;i++) if(list[i] && list[i].type==='X') xCount++;
  const multiX = xCount > 1;
  const firstX = list.findIndex(c=>c && c.type==='X');
  let xGroup = 0, lastX = -1, lastY = -1;
  return list.map((c, ci)=>{
    const t = (c && c.type) || 'none';
    if(t==='X'){
      xGroup++; lastX = ci; lastY = -1;
      return {
        ci, type:t, xGroup, xIdx:ci, errTarget:-1, multiX,
        desig: multiX ? `(X${xGroup})` : '(X)',
        cssClass:'xcol',
        roleLabel: (multiX ? `X${xGroup}` : 'X') + ' (independent)'
      };
    }
    if(t==='Y'){
      lastY = ci;
      const xIdx = lastX >= 0 ? lastX : (firstX >= 0 ? firstX : 0);
      const grp = lastX >= 0 ? xGroup : (firstX >= 0 ? 1 : 0);
      return {
        ci, type:t, xGroup:grp, xIdx, errTarget:-1, multiX,
        desig: (multiX && grp>0) ? `(Y${grp})` : '(Y)',
        cssClass:'ycol',
        roleLabel: ((multiX && grp>0) ? `Y${grp}` : 'Y') + (list[xIdx] && xIdx!==ci ? ` paired with ${list[xIdx].name}` : '')
      };
    }
    if(t==='yEr'){
      const grp = lastX >= 0 ? xGroup : 0;
      return {
        ci, type:t, xGroup:grp, xIdx: lastX>=0?lastX:firstX, errTarget:lastY, multiX,
        desig: (multiX && grp>0) ? `(yEr±${grp})` : '(yEr±)',
        cssClass:'yercol',
        roleLabel: lastY>=0 && list[lastY] ? `Y error (±) for ${list[lastY].name}` : 'Y error (±)'
      };
    }
    if(t==='xEr'){
      const grp = lastX >= 0 ? xGroup : 0;
      const tx = lastX >= 0 ? lastX : firstX;
      return {
        ci, type:t, xGroup:grp, xIdx:tx, errTarget:tx, multiX,
        desig: (multiX && grp>0) ? `(xEr±${grp})` : '(xEr±)',
        cssClass:'xercol',
        roleLabel: tx>=0 && list[tx] ? `X error (±) for ${list[tx].name}` : 'X error (±)'
      };
    }
    if(t==='disregard'){
      return {
        ci, type:t, xGroup:0, xIdx:-1, errTarget:-1, multiX,
        desig:'(Disregard)', cssClass:'discol', roleLabel:'Disregard (excluded from auto-plot & default selections)'
      };
    }
    return {
      ci, type:'none', xGroup:0, xIdx:-1, errTarget:-1, multiX,
      desig:'(L)', cssClass:'lcol', roleLabel:'Text / Label'
    };
  });
}
function psPairedXForY(yCi){
  const list = columns || [];
  for(let i=yCi-1; i>=0; i--){
    if(list[i] && list[i].type==='X') return i;
  }
  const fx = list.findIndex((c, idx)=>c && c.type==='X' && idx!==yCi);
  if(fx >= 0) return fx;
  const anyX = list.findIndex(c=>c && c.type==='X');
  return anyX >= 0 ? anyX : 0;
}
function psPairedErrForCol(targetCi, errRole){
  const list = columns || [];
  if(targetCi < 0 || targetCi >= list.length) return -1;
  for(let i=targetCi+1; i<list.length; i++){
    const t = list[i] && list[i].type;
    if(t === errRole) return i;
    if(t === 'X') break;
    if(errRole === 'yEr' && t === 'Y') break;
  }
  return -1;
}
function psIsMultiXActive(){
  const chk = document.getElementById('multiXPairCheck');
  if(chk) return !!chk.checked;
  return columns.filter(c=>c && c.type==='X').length >= 2;
}
function getXColForY(yCi){
  const xSel = document.getElementById('xColSelect');
  const raw = xSel ? +xSel.value : 0;
  if(yCi !== undefined && yCi !== null && psIsMultiXActive()){
    return psPairedXForY(+yCi);
  }
  return columns[raw] ? raw : 0;
}
function psSetColRole(ci, role){
  if(!columns[ci]) return;
  if(!['X','Y','yEr','xEr','none','disregard'].includes(role)) return;
  snapshotState();
  columns[ci].type = role;
  if((role==='yEr' || role==='xEr')){
    const ebSel = document.getElementById('ebModeSelect');
    if(ebSel && ebSel.value==='none'){ ebSel.value = 'auto'; psEbVis(); }
  }
  if(graphs[activeGraphIdx] && graphs[activeGraphIdx].multiXPair === undefined){
    const chk = document.getElementById('multiXPairCheck');
    if(chk) chk.checked = columns.filter(c=>c && c.type==='X').length >= 2;
  }
  renderSheet();
  scheduleAutosave();
  if(document.getElementById('view-graph').classList.contains('active') || chart) plotGraph();
  const names = {X:'X', Y:'Y', yEr:'yEr±', xEr:'xEr±', none:'Label (L)', disregard:'Disregard'};
  setStatus(`Column ${columns[ci].name} set to ${names[role]||role}.`);
}
function psToggleRowMaskRange(riMin, riMax, forceState){
  const ex = window._excludedRowIndices || (window._excludedRowIndices = new Set());
  let allMasked = true;
  for(let r=riMin; r<=riMax; r++) if(!ex.has(r)){ allMasked = false; break; }
  const target = (typeof forceState === 'boolean') ? forceState : !allMasked;
  snapshotState();
  for(let r=riMin; r<=riMax; r++){
    if(target) ex.add(r); else ex.delete(r);
  }
  if(sheets[activeSheetIdx]) _psSyncSheetMeta(sheets[activeSheetIdx]);
  renderSheet();
  try{ if(typeof computeStats==='function') computeStats(); }catch(_){}
  try{ if(window.PSX && typeof PSX.stats71==='function') PSX.stats71(); }catch(_){}
  if(chart || document.getElementById('view-graph').classList.contains('active')) plotGraph();
  scheduleAutosave();
  psUpdateMaskHud();
  setStatus((target?'Masked':'Unmasked')+' row'+(riMax>riMin?`s ${riMin+1}–${riMax+1}`:` ${riMin+1}`)+` (${ex.size} masked row(s) excluded from plots, stats & fits).`);
}
window._psShowMaskedGhost = true;
function _psRowIdxOfPoint(c, dsIdx, ptIdx){
  if(!c || !c.data || !c.data.datasets) return -1;
  const ds = c.data.datasets[dsIdx];
  if(!ds || ds._isDynamicFit || ds._psBand || /^(Trend|Fit|Custom fit|95% )/.test(ds.label||'')) return -1;
  const d = ds.data && ds.data[ptIdx];
  if(d && typeof d === 'object' && Number.isInteger(d._r) && d._r >= 0) return d._r;
  if(Array.isArray(ds._rows) && Number.isInteger(ds._rows[ptIdx]) && ds._rows[ptIdx] >= 0) return ds._rows[ptIdx];
  return (ptIdx >= 0 && ptIdx < numRows) ? ptIdx : -1;
}
function _psApplyRowMaskSet(rowIndices, mode, note){
  const list = [...new Set([...(rowIndices||[])].filter(r=>Number.isInteger(r) && r>=0 && r<numRows))];
  if(!list.length) return 0;
  const ex = window._excludedRowIndices || (window._excludedRowIndices = new Set());
  snapshotState();
  let changed = 0;
  list.forEach(r => {
    const had = ex.has(r);
    const want = mode === 'mask' ? true : (mode === 'unmask' ? false : !had);
    if(want && !had){ ex.add(r); changed++; }
    else if(!want && had){ ex.delete(r); changed++; }
  });
  if(sheets[activeSheetIdx]) _psSyncSheetMeta(sheets[activeSheetIdx]);
  renderSheet();
  try{ if(typeof computeStats==='function') computeStats(); }catch(_){}
  try{ if(window.PSX && typeof PSX.stats71==='function') PSX.stats71(); }catch(_){}
  if(chart || document.getElementById('view-graph').classList.contains('active')){
    const savedScales = {};
    if(chart && chart.options && chart.options.scales){
      ['x','y','y1'].forEach(k=>{ const ax=chart.options.scales[k]; if(ax && (ax.min!==undefined || ax.max!==undefined)) savedScales[k]={min:ax.min,max:ax.max}; });
    }
    plotGraph();
    if(chart && chart.options && chart.options.scales && Object.keys(savedScales).length){
      Object.keys(savedScales).forEach(k=>{ if(chart.options.scales[k]){ if(savedScales[k].min!==undefined) chart.options.scales[k].min=savedScales[k].min; if(savedScales[k].max!==undefined) chart.options.scales[k].max=savedScales[k].max; } });
      chart.update('none');
    }
  }
  scheduleAutosave();
  psUpdateMaskHud();
  const verb = mode === 'unmask' ? 'Unmasked' : (mode === 'mask' ? 'Masked' : 'Toggled mask on');
  setStatus(`${verb} ${list.length} point(s)${note ? ' ('+note+')' : ''} — ${ex.size} masked row(s) total.`);
  return list.length;
}
function _psFwdAxisVal(k, v, c){
  c = c || window.chart;
  if(window._psAxisMasterFwd) return window._psAxisMasterFwd(k, v, c);
  const br = c && c._psBrk && c._psBrk[k];
  if(br && typeof br.T === 'function'){ const t = br.T(v); return t === null ? br.lo + br.g * 0.5 : t; }
  return v;
}
window._psFwdAxisVal = _psFwdAxisVal;
function _psComputeGhostPoints(c){
  const ex = window._excludedRowIndices;
  if(!ex || !ex.size || !c || !c.chartArea || !c.scales || !c.scales.x || !c.scales.y) return [];
  const xs = c.scales.x, ca = c.chartArea;
  if(xs.type === 'category' || !xs.getPixelForValue) return [];
  const seen = new Set(), out = [];
  const dss = (c.data && c.data.datasets) || [];
  for(let di=0; di<dss.length; di++){
    const ds = dss[di];
    if(!ds || !c.isDatasetVisible(di) || ds._isDynamicFit || ds._psBand || /^(Trend|Fit|Custom fit|95% )/.test(ds.label||'')) continue;
    const ci = Number.isInteger(ds._ci) ? ds._ci : -1;
    if(ci < 0 || !columns[ci]) continue;
    const xCi = Number.isInteger(ds._xci) ? ds._xci : getXColForY(ci);
    const yId = ds.yAxisID || 'y', ys = c.scales[yId] || c.scales.y;
    if(!ys || !ys.getPixelForValue) continue;
    for(const r of ex){
      const key = r + ':' + ci + ':' + yId;
      if(seen.has(key)) continue;
      seen.add(key);
      const yv = parseFloat(columns[ci].values[r]);
      if(!isFinite(yv)) continue;
      let xv = r + 1;
      if(columns[xCi] && columns[xCi].type !== 'none' && columns[xCi].type !== 'disregard'){
        xv = parseFloat(columns[xCi].values[r]);
        if(!isFinite(xv)) continue;
      }
      const tx = _psFwdAxisVal('x', xv, c);
      const ty = _psFwdAxisVal(yId, yv, c);
      const px = xs.getPixelForValue(tx), py = ys.getPixelForValue(ty);
      if(!isFinite(px) || !isFinite(py)) continue;
      if(px < ca.left - 2 || px > ca.right + 2 || py < ca.top - 2 || py > ca.bottom + 2) continue;
      out.push({ r, ci, x: xv, y: yv, px, py, colName: columns[ci].longName || columns[ci].name });
    }
  }
  return out;
}
function _psFindGhostAtPixel(c, px, py, maxDist){
  const ghosts = _psComputeGhostPoints(c), lim = maxDist || 14;
  let best = null;
  for(const g of ghosts){
    const d = Math.hypot(g.px - px, g.py - py);
    if(d <= lim && (!best || d < best.d)) best = Object.assign({d}, g);
  }
  return best;
}
function _psFindEnclosedPoints(c, x0Px, y0Px, x1Px, y1Px){
  const L = Math.min(x0Px, x1Px), R = Math.max(x0Px, x1Px);
  const T = Math.min(y0Px, y1Px), B = Math.max(y0Px, y1Px);
  const visible = [], rows = new Set(), ghosts = [], ghostRows = new Set();
  if(!c || !c.data || !c.data.datasets) return { visible, rows, ghosts, ghostRows };
  c.data.datasets.forEach((ds, dsIdx) => {
    if(!ds || !c.isDatasetVisible(dsIdx) || ds._isDynamicFit || ds._psBand || /^(Trend|Fit|Custom fit|95% )/.test(ds.label||'')) return;
    const meta = c.getDatasetMeta(dsIdx);
    (meta && meta.data || []).forEach((el, ptIdx) => {
      if(!el || el.skip || !isFinite(el.x) || !isFinite(el.y)) return;
      if(el.x >= L && el.x <= R && el.y >= T && el.y <= B){
        const r = _psRowIdxOfPoint(c, dsIdx, ptIdx);
        let parsed = null; try{ parsed = meta.controller.getParsed(ptIdx); }catch(_){}
        const xv = parsed ? parsed.x : el.x, yv = parsed ? parsed.y : el.y;
        visible.push({ dsIdx, ptIdx, rowIdx: r, x: xv, y: yv, px: el.x, py: el.y, label: ds.label || ('Y'+(dsIdx+1)) });
        if(r >= 0) rows.add(r);
      }
    });
  });
  _psComputeGhostPoints(c).forEach(g => {
    if(g.px >= L && g.px <= R && g.py >= T && g.py <= B){
      ghosts.push(g);
      ghostRows.add(g.r);
    }
  });
  return { visible, rows, ghosts, ghostRows };
}
function psHideSelBar(){
  window._psSelBox = null;
  const sb = document.getElementById('psSelBar');
  if(sb) sb.style.display = 'none';
  if(chart) try{ chart.draw(); }catch(_){}
}
function psShowSelBar(enc, rectPx){
  const card = document.getElementById('chartCard'); if(!card) return;
  let sb = document.getElementById('psSelBar');
  if(!sb){
    sb = document.createElement('div'); sb.id = 'psSelBar';
    sb.className = 'ps-sel-bar';
    card.appendChild(sb);
  }
  const nVis = enc.rows.size, nGh = enc.ghostRows.size;
  sb.innerHTML = `<span class="ps-sb-cnt"><b>${nVis}</b> active${nGh ? ` · <b>${nGh}</b> masked` : ''}</span>`
    + (nVis ? `<button type="button" class="btn ps-sb-mask" data-sba="mask">⊘ Mask (${nVis})</button>` : '')
    + (nGh ? `<button type="button" class="btn" data-sba="unmask">○ Unmask (${nGh})</button>` : '')
    + `<button type="button" class="btn" data-sba="zoom">Zoom</button>`
    + `<button type="button" class="btn" data-sba="copy">Copy XY</button>`
    + `<button type="button" class="btn" data-sba="clear" title="Clear selection">✕</button>`;
  sb.style.display = 'flex';
  sb.onclick = ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('button[data-sba]');
    if(!b) return;
    const act = b.dataset.sba;
    if(act === 'mask'){ _psApplyRowMaskSet(enc.rows, 'mask', 'box selection'); psHideSelBar(); }
    else if(act === 'unmask'){ _psApplyRowMaskSet(enc.ghostRows, 'unmask', 'box selection'); psHideSelBar(); }
    else if(act === 'zoom' && rectPx){ psApplyBoxZoomRect(rectPx.x0, rectPx.y0, rectPx.x1, rectPx.y1); psHideSelBar(); }
    else if(act === 'copy'){
      const txt = enc.visible.map(p => (columns[p.rowIdx>=0?0:0]?p.x:p.x)+'\t'+p.y).join('\n');
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(()=>setStatus(`Copied ${enc.visible.length} point(s) to clipboard.`),()=>setStatus('Copy blocked.'));
      else setStatus(`Prepared ${enc.visible.length} point(s).`);
    } else if(act === 'clear'){ psHideSelBar(); }
  };
}
function psUpdateMaskHud(){
  const n = (window._excludedRowIndices && window._excludedRowIndices.size) || 0;
  const qbBtn = document.getElementById('psQuickMaskBtn');
  if(qbBtn){
    const on = window._psTool === 'maskpts';
    qbBtn.classList.toggle('on', on);
    qbBtn.textContent = n > 0 ? `⊘ Mask (${n})` : '⊘ Mask';
  }
  const card = document.getElementById('chartCard'); if(!card) return;
  let pill = document.getElementById('psMaskStatusPill');
  if(n === 0){ if(pill) pill.style.display = 'none'; return; }
  if(!pill){
    pill = document.createElement('div'); pill.id = 'psMaskStatusPill';
    pill.className = 'ps-mask-pill';
    card.appendChild(pill);
  }
  const gh = window._psShowMaskedGhost !== false;
  pill.innerHTML = `<span>⊘ <b>${n}</b> masked</span><button type="button" class="btn" data-mp="ghost" title="Toggle faded × markers on masked points">${gh ? 'Hide ×' : 'Show ×'}</button><button type="button" class="btn" data-mp="unmask" title="Restore all masked rows">Unmask All</button>`;
  pill.style.display = 'flex';
  pill.onclick = ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('button[data-mp]');
    if(!b) return;
    if(b.dataset.mp === 'ghost'){
      window._psShowMaskedGhost = !(window._psShowMaskedGhost !== false);
      psUpdateMaskHud();
      if(chart) try{ chart.draw(); }catch(_){}
    } else if(b.dataset.mp === 'unmask'){
      if(window.__psIcons && window.__psIcons.unmaskAll) window.__psIcons.unmaskAll();
    }
  };
}
window._psRowIdxOfPoint = _psRowIdxOfPoint;
window._psApplyRowMaskSet = _psApplyRowMaskSet;
window._psFindEnclosedPoints = _psFindEnclosedPoints;
window._psFindGhostAtPixel = _psFindGhostAtPixel;
window._psComputeGhostPoints = _psComputeGhostPoints;
window._psUpdateMaskHud = psUpdateMaskHud;
window._psHideSelBar = psHideSelBar;
window.__libsReady && window.__libsReady.then(ok => {
  if(!ok || !window.Chart) return;
  Chart.register({
    id: 'psMaskOverlay',
    afterDatasetsDraw(c){
      if(!c || !c.canvas || c.canvas.id !== 'mainChart' || window._psSkipSelectionHandles) return;
      if(window._psShowMaskedGhost === false) return;
      const ghosts = _psComputeGhostPoints(c);
      if(!ghosts.length) return;
      const ctx = c.ctx, ca = c.chartArea;
      ctx.save();
      ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top); ctx.clip();
      const dark = window._psEffectiveDark ? window._psEffectiveDark() : (document.body.getAttribute('data-theme') === 'dark');
      ctx.strokeStyle = dark ? 'rgba(248,113,113,0.88)' : 'rgba(185,28,28,0.78)';
      ctx.fillStyle = dark ? 'rgba(248,113,113,0.16)' : 'rgba(220,38,38,0.12)';
      ctx.lineWidth = 1.6;
      for(const g of ghosts){
        ctx.beginPath(); ctx.arc(g.px, g.py, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(g.px - 3.6, g.py - 3.6); ctx.lineTo(g.px + 3.6, g.py + 3.6);
        ctx.moveTo(g.px + 3.6, g.py - 3.6); ctx.lineTo(g.px - 3.6, g.py + 3.6); ctx.stroke();
      }
      ctx.restore();
    }
  });
});
function numeric(arr){ return arr.map(v=>parseFloat(v)).filter(v=>!isNaN(v)); }
function mean(a){ return a.reduce((s,v)=>s+v,0)/a.length; }
function stdev(a){ const m=mean(a); return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1||1)); }
/* ---- Error bars on X, Y or both (any line/scatter/bar chart): source = a worksheet column, a fixed ± value, or a % of the value ---- */
function psEbVal(eb, axis, row, v, ds){
  const src = (eb.mode==='auto') ? 'auto' : (axis==='y' ? eb.ySrc : eb.xSrc);
  const num = parseFloat(axis==='y' ? eb.yVal : eb.xVal);
  if(src==='auto'){
    if(!ds || ds._ci===undefined) return 0;
    const targetCi = axis==='y' ? ds._ci : (ds._xci!==undefined ? ds._xci : getXColForY(ds._ci));
    const errCi = psPairedErrForCol(targetCi, axis==='y' ? 'yEr' : 'xEr');
    const col = errCi>=0 ? columns[errCi] : null; if(!col) return 0;
    const e = parseFloat(col.values[row]); return isNaN(e) ? 0 : Math.abs(e);
  }
  if(src==='fixed') return isFinite(num) ? Math.abs(num) : 0;
  if(src==='pct') return isFinite(num) && isFinite(v) ? Math.abs(v)*num/100 : 0;
  const col = columns[+src]; if(!col) return 0;
  const e = parseFloat(col.values[row]); return isNaN(e) ? 0 : Math.abs(e);
}
function psEbPoint(ds, i){
  const raw = ds.data[i]; if(raw===null || raw===undefined) return null;
  if(typeof raw==='object') return {x:raw.x, y:raw.y, row: raw._r!==undefined ? raw._r : i};
  return {x:undefined, y:+raw, row: ds._rows ? ds._rows[i] : i};
}
function psEbExtent(datasets, eb, axis, axisId){
  let lo=Infinity, hi=-Infinity;
  datasets.forEach(ds=>{
    if(ds._ci===undefined || ds.hidden) return;
    if(axis==='y' && (ds.yAxisID||'y')!==axisId) return;
    for(let i=0;i<ds.data.length;i++){
      const pt = psEbPoint(ds,i); if(!pt) continue;
      const v = axis==='y' ? pt.y : pt.x; if(!isFinite(v)) continue;
      const e = psEbVal(eb, axis, pt.row, v, ds);
      if(e<=0) continue;
      if(v-e<lo) lo=v-e; if(v+e>hi) hi=v+e;
    }
  });
  return lo<=hi ? {min:lo,max:hi} : null;
}
const psErrorBarsPlugin = {
  id: 'psErrorBarsPlugin',
  afterDatasetsDraw(c){
    const eb = c._psEb; if(!eb || eb.mode==='none') return;
    const {ctx} = c;
    c.data.datasets.forEach((ds, di)=>{
      if(ds._ci===undefined || !c.isDatasetVisible(di)) return;
      const meta = c.getDatasetMeta(di); if(!meta) return;
      const doY = eb.mode==='y'||eb.mode==='xy'||(eb.mode==='auto'&&psPairedErrForCol(ds._ci,'yEr')>=0);
      const doX = eb.mode==='x'||eb.mode==='xy'||(eb.mode==='auto'&&psPairedErrForCol(ds._xci!==undefined?ds._xci:getXColForY(ds._ci),'xEr')>=0);
      if(!doY && !doX) return;
      const yS = c.scales[ds.yAxisID||'y'], xS = c.scales.x;
      ctx.save(); ctx.strokeStyle = ds.borderColor || '#333'; ctx.lineWidth = 1.5; ctx.beginPath();
      meta.data.forEach((el, i)=>{
        const pt = psEbPoint(ds,i); if(!pt || !isFinite(pt.y) || !el) return;
        const cap = 5;
        if(doY && yS){
          const e = psEbVal(eb,'y',pt.row,pt.y,ds);
          if(e>0){
            let lo = pt.y-e; if(yS.type==='logarithmic' && lo<=0) lo = pt.y/1000;
            const a = yS.getPixelForValue(pt.y+e), b = yS.getPixelForValue(lo);
            if(isFinite(a)&&isFinite(b)){ ctx.moveTo(el.x,a); ctx.lineTo(el.x,b); ctx.moveTo(el.x-cap,a); ctx.lineTo(el.x+cap,a); ctx.moveTo(el.x-cap,b); ctx.lineTo(el.x+cap,b); }
          }
        }
        if(doX && xS && pt.x!==undefined && isFinite(pt.x) && (xS.type==='linear'||xS.type==='logarithmic')){
          const e = psEbVal(eb,'x',pt.row,pt.x,ds);
          if(e>0){
            let lo = pt.x-e; if(xS.type==='logarithmic' && lo<=0) lo = pt.x/1000;
            const a = xS.getPixelForValue(lo), b = xS.getPixelForValue(pt.x+e);
            if(isFinite(a)&&isFinite(b)){ ctx.moveTo(a,el.y); ctx.lineTo(b,el.y); ctx.moveTo(a,el.y-cap); ctx.lineTo(a,el.y+cap); ctx.moveTo(b,el.y-cap); ctx.lineTo(b,el.y+cap); }
          }
        }
      });
      ctx.stroke(); ctx.restore();
    });
  }
};
function psEbConfig(){
  const m = document.getElementById('ebModeSelect');
  return { mode: m ? m.value : 'none',
    ySrc: document.getElementById('ebYSrc').value, yVal: document.getElementById('ebYVal').value,
    xSrc: document.getElementById('ebXSrc').value, xVal: document.getElementById('ebXVal').value };
}
function psEbFill(){
  [['ebYSrc',/err|sd|std|sem|±/i,'yEr'],['ebXSrc',/x.?err|x.?sd|x.?unc|xerr/i,'xEr']].forEach(([id,rx,role])=>{
    const sel = document.getElementById(id); if(!sel) return;
    const prev = sel.value;
    let h = '<option value="auto">Auto (linked '+(role==='yEr'?'yEr±':'xEr±')+' column)</option><option value="fixed">Fixed value (±)</option><option value="pct">Percent of value (%)</option>';
    let guess = '';
    const hasRole = columns.some(c=>c && c.type===role);
    columns.forEach((c,ci)=>{
      h += `<option value="${ci}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`;
      if(guess==='' && (c.type===role || (rx.test((c.name||'')+' '+(c.longName||'')) && (role==='xEr' || !/x.?err/i.test((c.name||'')+' '+(c.longName||'')))))) guess = String(ci);
    });
    sel.innerHTML = h;
    if(prev && sel.querySelector('option[value="'+prev+'"]')) sel.value = prev;
    else sel.value = hasRole ? 'auto' : (guess!=='' ? guess : 'fixed');
  });
  psEbVis();
}
function psEbVis(){
  const m = document.getElementById('ebModeSelect').value;
  const row = (id,on)=>{ const e=document.getElementById(id); if(e) e.style.display = on ? 'flex' : 'none'; };
  row('ebYRow', m==='y'||m==='xy'); row('ebXRow', m==='x'||m==='xy');
  [['ebYSrc','ebYVal'],['ebXSrc','ebXVal']].forEach(([a,b])=>{ const v=document.getElementById(a).value; document.getElementById(b).style.display = (v==='fixed'||v==='pct') ? '' : 'none'; });
}
function median(a){ const s=[...a].sort((x,y)=>x-y); const m=Math.floor(s.length/2); return s.length%2? s[m] : (s[m-1]+s[m])/2; }
function quantile(a,q){ const s=[...a].sort((x,y)=>x-y); const pos=(s.length-1)*q; const b=Math.floor(pos); const r=pos-b; return s[b+1]!==undefined? s[b]+r*(s[b+1]-s[b]) : s[b]; }

// ---------- Multiple graphs per project (like worksheets, but for charts) ----------
function defaultGraphConfig(name){
  return {
    name, type:'line', xCol:0, yCols:[], axis2Cols:[], errCol:'', zCol:'', colorByCol:'', ebMode:'none', ebYSrc:'', ebYVal:'5', ebXSrc:'', ebXVal:'5',
    palette:'classic', legend:true, grid:true, logY:false,
    xAxisLabel:'', yAxisLabel:'', zAxisLabel:'',
    title: name + ' — Untitled Plot', titleOnCanvas:false, titleXY:{x:0.5, y:0.045}, annotations:[],
    ext: _psDefaultGraphExt()
  };
}
let graphs = [defaultGraphConfig('Graph1')];
let activeGraphIdx = 0;
window._axis2Cols = new Set();
window._excludedRowIndices = new Set();
function syncActiveGraphFromUI(){
  const g = graphs[activeGraphIdx];
  if(!g) return;
  g.type = document.getElementById('chartTypeSelect').value;
  g.xCol = document.getElementById('xColSelect').value;
  g.yCols = getSelectedYCols();
  g.axis2Cols = [...(window._axis2Cols || [])];
  g.errCol = document.getElementById('errColSelect').value;
  { const eb = psEbConfig(); g.ebMode=eb.mode; g.ebYSrc=eb.ySrc; g.ebYVal=eb.yVal; g.ebXSrc=eb.xSrc; g.ebXVal=eb.xVal; }
  g.zCol = document.getElementById('zColSelect').value;
  g.colorByCol = document.getElementById('colorByColSelect').value;
  g.palette = currentPalette;
  g.legend = document.getElementById('showLegend').checked;
  g.grid = document.getElementById('showGrid').value;
  g.lineSize = document.getElementById('lineSizeSelect').value;
  g.pointSize = (document.getElementById('pointSizeSelect')||{}).value||'';
  g.logY = document.getElementById('logY').checked;
  { const mx = document.getElementById('multiXPairCheck'); if(mx) g.multiXPair = !!mx.checked; }
  g.xAxisLabel = document.getElementById('xAxisLabelInput').value;
  g.yAxisLabel = document.getElementById('yAxisLabelInput').value;
  g.zAxisLabel = document.getElementById('zAxisLabelInput').value;
  g.title = document.getElementById('chartTitle').value;
  g.annotations = graphAnnotations;
  g.ext = _psCaptureGraphExt();
}
// Pure "apply this graph's config to the UI" — does NOT sync current UI state out first.
// Used directly by undo/redo restore, where the current UI is stale (pre-undo) and must be
// fully overwritten, not merged. loadGraph() below is the normal user-facing switch, which
// does sync first (to save whatever the user was just looking at).
// The error-column selector should be visible whenever it's actually being read from — either
// because the chart type displays per-point error bars, OR because "Weight by 1/err²" is checked
// on the Curve Fit panel (which reads the same dropdown). Previously it only considered the chart
// type, so checking the weighting box on any other chart type silently used whatever column the
// (hidden, unreachable) dropdown happened to be sitting on, with no way to see or change it.
function updateErrColRowVisibility(){
  const chartType = document.getElementById('chartTypeSelect').value;
  const uw = document.getElementById('useWeightsCheck');
  const wm = document.getElementById('psFitWeightMode');
  const weightedYErr = !!(uw && uw.checked) && (!wm || wm.value === 'yerr2' || wm.value === 'none');
  document.getElementById('errColRow').style.display = (chartType==='errorbarPerPoint' || weightedYErr) ? 'flex' : 'none';
  if(typeof psUpdateWeightHint === 'function') psUpdateWeightHint();
}
// Same problem as the error-column row: zColRow/zAxisLabelRow were only shown for the scatter3d/surface3d
// CHART type, but the Custom Equation Fit panel has its OWN independent "3D — z=f(x,y)" dimension picker
// (customDim) that also reads zColSelect regardless of the main chart type — so running a 3D custom fit
// while viewing e.g. a Line chart would silently read whatever column the hidden Z dropdown was sitting on.
function updateZColRowVisibility(){
  const chartType = document.getElementById('chartTypeSelect').value;
  const customDimEl = document.getElementById('customDim');
  const wants3dFit = customDimEl && customDimEl.value==='3d' && document.getElementById('customFitControls').style.display!=='none';
  document.getElementById('zColRow').style.display = (chartType==='scatter3d' || chartType==='surface3d' || chartType==='contour' || wants3dFit) ? 'flex' : 'none';
  document.getElementById('zAxisLabelRow').style.display = (chartType==='scatter3d' || chartType==='surface3d' || chartType==='contour' || wants3dFit) ? 'flex' : 'none';
}
function applyGraphToUI(idx){
  if(!graphs[idx]) return;
  activeGraphIdx = idx;
  const g = graphs[idx];
  _psApplyGraphExt(g);
  { const mx = document.getElementById('multiXPairCheck');
    if(mx){
      mx.checked = (g.multiXPair !== undefined) ? !!g.multiXPair : (columns.filter(c=>c && c.type==='X').length >= 2);
      if(!mx._psWired){ mx._psWired = true; mx.addEventListener('change', ()=>{ if(graphs[activeGraphIdx]) graphs[activeGraphIdx].multiXPair = !!mx.checked; updateAxisPlaceholders(); if(chart) plotGraph(); }); }
    }
  }
  refreshColumnSelectors();
  document.getElementById('chartTypeSelect').value = g.type;
  updateErrColRowVisibility();
  updateZColRowVisibility();
  if(columns[+g.xCol]) document.getElementById('xColSelect').value = g.xCol;
  document.querySelectorAll('.ycheck').forEach(cb=>{ cb.checked = g.yCols.includes(+cb.value); });
  window._axis2Cols = new Set(g.axis2Cols);
  document.querySelectorAll('.axisToggle').forEach(chip=>chip.classList.toggle('on', window._axis2Cols.has(+chip.dataset.ci)));
  if(columns[+g.errCol]) document.getElementById('errColSelect').value = g.errCol;
  { const set=(id,v)=>{ const e=document.getElementById(id); if(e && v!==undefined && v!=='' && (e.tagName!=='SELECT' || e.querySelector('option[value="'+v+'"]'))) e.value=v; };
    set('ebModeSelect', g.ebMode||'none'); set('ebYSrc', g.ebYSrc); set('ebXSrc', g.ebXSrc); set('ebYVal', g.ebYVal); set('ebXVal', g.ebXVal); psEbVis(); }
  if(columns[+g.zCol]) document.getElementById('zColSelect').value = g.zCol;
  document.getElementById('colorByColSelect').value = columns[+g.colorByCol] ? g.colorByCol : '';
  currentPalette = g.palette; document.getElementById('paletteSelect').value = g.palette;
  document.getElementById('showLegend').checked = g.legend;
  document.getElementById('showGrid').value = (g.grid === true ? 'solid' : (g.grid === false ? 'none' : (g.grid || 'solid')));
  document.getElementById('lineSizeSelect').value = g.lineSize || '2';
  { const ps=document.getElementById('pointSizeSelect'); if(ps) ps.value = g.pointSize || ''; }
  document.getElementById('logY').checked = g.logY;
  document.getElementById('xAxisLabelInput').value = g.xAxisLabel;
  document.getElementById('yAxisLabelInput').value = g.yAxisLabel;
  document.getElementById('zAxisLabelInput').value = g.zAxisLabel;
  document.getElementById('chartTitle').value = g.title;
  if(typeof psSyncTitleModeUI === 'function') psSyncTitleModeUI(g);
  window._psZoomStack = []; window._psSelectedAnnId = null; window._psMarqueeBox = null;
  if(typeof psUpdateZoomBackBtn === 'function') psUpdateZoomBackBtn();
  graphAnnotations = g.annotations || [];
  renderAnnotationList();
  renderGraphTabs();
  const tabLabel = document.getElementById('graphViewTab');
  if(tabLabel) tabLabel.textContent = '📈 ' + g.name;
  window._lastCustomFit3D = null; window._lastEquationOnly3D = null; window._lastFit = null;
  try{ if(window._psResidDock && window._psResidDock.update) window._psResidDock.update(null, { keepOpenState: true }); }catch(_){}
  plotGraph();
}
function loadGraph(idx){
  if(!graphs[idx]) return;
  syncActiveGraphFromUI();
  { const gr=graphs[idx]; if(gr && gr.sheetRef){ const si=sheets.findIndex(s=>s.name===gr.sheetRef); if(si>=0 && si!==activeSheetIdx){ syncActiveSheetFromState(); activeSheetIdx=si; columns=sheets[si].columns; numRows=sheets[si].numRows; _psApplySheetMeta(sheets[si]); renderSheet(); renderSheetTabs(); } } }
  applyGraphToUI(idx);
  setStatus('Switched to graph: '+graphs[idx].name);
}
function addGraph(){
  snapshotState();
  const idx = graphs.length;
  let name = 'Graph'+(idx+1), n = idx+1;
  while(graphs.some(g=>g.name===name)){ n++; name = 'Graph'+n; } // avoid a duplicate tab label after a prior delete+add
  graphs.push(Object.assign(defaultGraphConfig(name),{folder:(window.PSX&&PSX.newItemFolder?PSX.newItemFolder():'')}));
  loadGraph(idx);
  switchView('graph');
  setStatus('New graph added: '+name);
}
function renderGraphTabs(){
  const wrap = document.getElementById('graphTabList');
  if(!wrap) return;
  try{ window.PSX&&PSX.renderFolders&&PSX.renderFolders(); }catch(e){}
  wrap.innerHTML = graphs.map((g,idx)=>(window.PSX&&PSX.hideItem&&PSX.hideItem(g))?'':`
    <div class="tree-node ${idx===activeGraphIdx?'active':''}" data-graph-idx="${idx}" title="Click to open, double-click to rename">
      <span class="ic">📈</span><span class="graphNameLabel" style="flex:1;">${psEsc(g.name)}</span>
      ${graphs.length>1 ? `<span class="delGraphBtn" title="Delete graph" style="opacity:.6; padding:0 4px;">🗑</span>` : ''}
    </div>`).join('');
  wrap.querySelectorAll('.tree-node').forEach(node=>{
    const idx = +node.dataset.graphIdx;
    node.addEventListener('click', e=>{
      if(e.target.classList.contains('delGraphBtn')) return;
      loadGraph(idx);
      switchView('graph');
    });
    node.addEventListener('dblclick', ()=>{
      showPrompt('Rename graph', `<label>New name<br><input class="num" style="width:100%" id="pGraphName" value="${graphs[idx].name.replace(/"/g,'&quot;')}" inputmode="decimal"></label>`, ()=>{
        const newName = document.getElementById('pGraphName').value;
        if(newName && newName.trim()){
          graphs[idx].name = newName.trim();
          renderGraphTabs();
          if(idx===activeGraphIdx){ const t=document.getElementById('graphViewTab'); if(t) t.textContent='📈 '+graphs[idx].name; }
        }
      });
    });
    const delBtn = node.querySelector('.delGraphBtn');
    if(delBtn) delBtn.addEventListener('click', e=>{
      e.stopPropagation();
      if(graphs.length<=1) return;
      showConfirm('Delete graph', `Delete graph "${graphs[idx].name}"? (You can undo this with Ctrl+Z.)`, ()=>{
        snapshotState();
        graphs.splice(idx,1);
        if(activeGraphIdx>=graphs.length) activeGraphIdx = graphs.length-1;
        else if(activeGraphIdx>idx) activeGraphIdx--;
        applyGraphToUI(activeGraphIdx);
        setStatus('Graph deleted.');
      });
    });
  });
}

function setStatus(msg){ document.getElementById('statMsg').textContent = msg; window._psStatusAt = performance.now(); }
function refreshCounts(){
  document.getElementById('statRows').textContent = 'Rows: '+numRows + (numRows>VIRTUALIZE_THRESHOLD ? ' (virtualized)' : '');
  document.getElementById('statCols').textContent = 'Columns: '+columns.length;
}

// ---------- Row virtualization for large worksheets ----------
// Only kicks in above VIRTUALIZE_THRESHOLD rows, so small/typical datasets (the common case)
// render exactly as before — this only exists to keep the grid responsive with thousands of rows.
const VIRTUALIZE_THRESHOLD = 300;
const ROW_BUFFER = 60; // rows rendered above/below the visible viewport, so scrolling/keyboard-nav rarely hits the window edge
let sheetRowHeight = 27; // re-measured after each virtualized render
const PS_COL_VIRT = 30; // above this many columns only the ones near the viewport get cell inputs
let _psColLeft = null;  // measured left edge of each column (n+1 entries)
function computeColWindow(){
  const n = columns.length;
  if(n <= PS_COL_VIRT) return {cs:0, ce:n};
  const wrap = document.getElementById('sheetWrap');
  const x0 = (wrap ? wrap.scrollLeft : 0) - 500, x1 = (wrap ? wrap.scrollLeft + wrap.clientWidth : 1200) + 500;
  const L = _psColLeft && _psColLeft.length === n + 1 ? _psColLeft : null;
  if(!L) return {cs:Math.max(0, Math.floor(x0/110)), ce:Math.min(n, Math.ceil(x1/80))};
  const at = x=>{ let lo = 0, hi = n; while(lo < hi){ const m = (lo+hi)>>1; if(L[m+1] <= x) lo = m+1; else hi = m; } return lo; };
  return {cs:Math.min(n-1, at(x0)), ce:Math.min(n, at(x1) + 1)};
}
/* Browsers cap how tall an element can be (about 33 million px). Past PS_MAX_H the scrollbar is scaled, so every row stays reachable. */
const PS_MAX_H = /firefox/i.test(navigator.userAgent) ? 15e6 : 30e6;
function psScrollScale(viewH){ const full = numRows * sheetRowHeight; return full <= PS_MAX_H ? 1 : (PS_MAX_H - viewH) / (full - viewH); }
function psTopRow(wrap){ return wrap ? Math.floor(wrap.scrollTop / psScrollScale(wrap.clientHeight) / sheetRowHeight + 1e-6) : 0; }
function psScrollToRow(wrap, r){ wrap.scrollTop = Math.max(0, (r * sheetRowHeight - wrap.clientHeight / 2) * psScrollScale(wrap.clientHeight)); }
function computeRowWindow(){
  if(numRows <= VIRTUALIZE_THRESHOLD) return {start:0, end:numRows};
  const wrap = document.getElementById('sheetWrap');
  const viewH = wrap ? wrap.clientHeight : 600;
  const firstVisible = psTopRow(wrap);
  const visibleCount = Math.ceil(viewH / sheetRowHeight);
  const buf = columns.length > PS_COL_VIRT ? 24 : ROW_BUFFER;
  const start = Math.max(0, Math.min(numRows - visibleCount, firstVisible) - buf);
  const end = Math.min(numRows, firstVisible + visibleCount + buf);
  return {start, end};
}
let sheetScrollListenerAttached = false;
let sheetScrollRAF = null;
function attachSheetVirtualizationScrollListener(){
  if(sheetScrollListenerAttached) return;
  sheetScrollListenerAttached = true;
  document.getElementById('sheetWrap').addEventListener('scroll', ()=>{
    if(numRows <= VIRTUALIZE_THRESHOLD && columns.length <= PS_COL_VIRT) return;
    if(sheetScrollRAF) return;
    sheetScrollRAF = requestAnimationFrame(()=>{
      sheetScrollRAF = null;
      /* only the body rows are refreshed, and only when the viewport nears the edge of what is rendered */
      const rg = window.__psRowRange;
      if(rg && rg.n === numRows && rg.nc === columns.length){
        const wrap = document.getElementById('sheetWrap');
        const first = psTopRow(wrap);
        const last = first + Math.ceil(wrap.clientHeight / sheetRowHeight);
        const M = columns.length > PS_COL_VIRT ? 6 : 20;
        let ok = psScrollScale(wrap.clientHeight) === 1 && (rg.start === 0 || first - M >= rg.start) && (rg.end >= numRows || last + M <= rg.end);
        if(ok && columns.length > PS_COL_VIRT){
          const L = _psColLeft, a = wrap.scrollLeft, b = a + wrap.clientWidth;
          ok = !!L && (rg.cs === 0 || L[rg.cs] <= a - 60) && (rg.ce >= columns.length || L[rg.ce] >= b + 60);
        }
        if(ok) return;
        if(document.querySelector('#sheet tbody')){ renderSheetBody(); return; }
      }
      renderSheet();
    });
  }, {passive:true});
}

function escHdr(v){ return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function psBuildSheetStatsRowHtml(){
  const fmtS = v => {
    if(!isFinite(v)) return '—';
    const ax = Math.abs(v);
    return (ax >= 1e5 || (ax > 0 && ax < 1e-3)) ? v.toExponential(2) : String(Number(v.toPrecision(4)));
  };
  let fCells = '';
  const ex = window._excludedRowIndices;
  columns.forEach((c)=>{
    if(c.type === 'none' || c.type === 'disregard'){
      let filled = 0;
      for(let r=0; r<c.values.length; r++){ const x = c.values[r]; if(x !== undefined && x !== '' && String(x).trim() !== '') filled++; }
      fCells += `<td class="ps-sum-cell"><span class="ps-sum-main">n=${filled}</span><span class="ps-sum-sub">${psEsc(c.type==='disregard'?'disregard':'text')}</span></td>`;
      return;
    }
    /* date parsing stops at the first non-date cell, so numeric columns cost one test instead of one per row */
    const dtParsed = [];
    let isDateSummary = true;
    for(let r=0; r<c.values.length; r++){
      if(ex && ex.has && ex.has(r)) continue;
      const sv = c.values[r] === undefined ? '' : String(c.values[r]).trim();
      if(sv === '') continue;
      const d = psParseDateTime(sv);
      if(!d){ isDateSummary = false; break; }
      dtParsed.push(d);
    }
    if(!dtParsed.length) isDateSummary = false;
    if(isDateSummary){
      let dLo = Infinity, dHi = -Infinity, kLo = dtParsed[0].kind, kHi = dtParsed[0].kind;
      dtParsed.forEach(d=>{ if(d.ms < dLo){ dLo = d.ms; kLo = d.kind; } if(d.ms > dHi){ dHi = d.ms; kHi = d.kind; } });
      const sLo = psFormatDateTime(dLo, null, kLo), sHi = psFormatDateTime(dHi, null, kHi);
      fCells += `<td class="ps-sum-cell" title="Date/Time N=${dtParsed.length}, Start=${psEsc(sLo)}, End=${psEsc(sHi)}"><span class="ps-sum-main">📅 ${psEsc(sLo)}</span><span class="ps-sum-sub">n=${dtParsed.length} → ${psEsc(sHi)}</span></td>`;
      return;
    }
    const nums = typeof numericUnmasked === 'function' ? numericUnmasked(c.values) : numeric(c.values);
    if(!nums.length){
      fCells += `<td class="ps-sum-cell"><span class="ps-sum-main">n=0</span><span class="ps-sum-sub">empty</span></td>`;
    } else {
      const m = mean(nums);
      const sd = nums.length > 1 ? stdev(nums) : NaN;
      const lo = __psMin(nums), hi = __psMax(nums);
      fCells += `<td class="ps-sum-cell" title="N=${nums.length}, Mean=${fmtS(m)}, SD=${isFinite(sd)?fmtS(sd):'—'}, Min=${fmtS(lo)}, Max=${fmtS(hi)}"><span class="ps-sum-main">${fmtS(m)}${isFinite(sd)?' ± '+fmtS(sd):''}</span><span class="ps-sum-sub">n=${nums.length} · [${fmtS(lo)}, ${fmtS(hi)}]</span></td>`;
    }
  });
  return `<tr><th class="rownum ps-sum-head" title="Live column summary (Mean ± SD, N, Min–Max; masked rows excluded)">Σ Stats</th>${fCells}</tr>`;
}
function psUpdateSheetStatsFooter(){
  const table = document.getElementById('sheet');
  if(!table) return;
  const activeSh = sheets[activeSheetIdx];
  const isMatrixSh = !!(activeSh && activeSh.isMatrix);
  let foot = document.getElementById('sheetStatsFoot');
  if(isMatrixSh || window._psShowSheetStats === false){
    if(foot) foot.remove();
    return;
  }
  if(!foot){
    foot = document.createElement('tfoot');
    foot.id = 'sheetStatsFoot';
    table.appendChild(foot);
  }
  foot.innerHTML = psBuildSheetStatsRowHtml();
  psMarkOffscreenCols();
}
window.psUpdateSheetStatsFooter = psUpdateSheetStatsFooter;

/* ---- keyboard focus and ranges in the grid ---- */
function psInGrid(){ const a = document.activeElement; return !!(a && a.closest && a.closest('#sheet td') && a.dataset.ri !== undefined); }
/* put the keyboard in a cell without disturbing the selected range */
function psRefocusCell(at){
  const f = at || selFocus; if(!f) return null;
  const el = document.getElementById('cell_'+f.ri+'_'+f.ci); if(!el) return null;
  const a = selAnchor, b = selFocus; window.__psShiftNav = true;
  try{ el.focus({preventScroll:true}); el.select(); }finally{ window.__psShiftNav = false; }
  selAnchor = a; selFocus = b; updateSelectionVisual(true); return el;
}
function psRangeIsMulti(){ const b = selRangeBounds(); return !!b && (b.ciMax > b.ciMin || b.riMax > b.riMin); }
function psClearRange(b, verb){
  snapshotState();
  for(let ci=b.ciMin; ci<=b.ciMax; ci++) for(let ri=b.riMin; ri<=b.riMax; ri++) if(columns[ci] && ri < numRows) columns[ci].values[ri] = '';
  renderSheet(); psRefocusCell(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  setStatus((verb||'Cleared')+' '+(b.ciMax-b.ciMin+1)*(b.riMax-b.riMin+1)+' cell(s).');
}
function psRangeText(b){
  const rows = [];
  for(let ri=b.riMin; ri<=b.riMax; ri++){ const row = []; for(let ci=b.ciMin; ci<=b.ciMax; ci++){ const v = columns[ci] && columns[ci].values[ri]; row.push(v === undefined || v === null ? '' : v); } rows.push(row.join('\t')); }
  return rows.join('\n');
}
/* only part of one cell's text is highlighted: leave copy and cut to the text field */
function psPartialText(t){ const n = t.selectionEnd - t.selectionStart; return n > 0 && n < t.value.length && !psRangeIsMulti(); }
['copy','cut'].forEach(kind=>document.addEventListener(kind, e=>{
  if(!psInGrid() || !e.clipboardData) return;
  const t = document.activeElement, b = selRangeBounds(); if(!b || psPartialText(t)) return;
  e.preventDefault(); e.clipboardData.setData('text/plain', psRangeText(b));
  const n = (b.ciMax-b.ciMin+1)*(b.riMax-b.riMin+1);
  if(kind === 'cut') psClearRange(b, 'Cut'); else setStatus('Copied '+n+' cell(s).');
}));
/* click selects a cell (typing replaces it), a second click edits, dragging selects a block */
function psWireCellMouse(table){
  let drag = null, timer = 0, px = 0, py = 0;
  const wrap = document.getElementById('sheetWrap');
  const isCell = t=>t && t.tagName === 'INPUT' && t.dataset.ri !== undefined && t.dataset.ci !== undefined;
  const extend = ()=>{
    const r = wrap.getBoundingClientRect(), x = Math.min(r.right-24, Math.max(r.left+4, px)), y = Math.min(r.bottom-24, Math.max(r.top+4, py));
    const td = (document.elementFromPoint(x, y)||{closest(){}}).closest('#sheet tbody td'), inp = td && (td.querySelector('input[data-ri]') || td.classList.contains('rownum') && td.parentElement.querySelector('input[data-ri]'));
    if(!inp) return;
    const f = {ci:drag.row ? columns.length-1 : +inp.dataset.ci, ri:+inp.dataset.ri};
    if(selFocus && f.ci === selFocus.ci && f.ri === selFocus.ri) return;
    drag.moved = true; selAnchor = drag.from; selFocus = f; updateSelectionVisual(true);
  };
  table.addEventListener('mousedown', e=>{
    const rn = e.button === 0 && e.target.closest && e.target.closest('td.rownum');
    if(rn && Number.isInteger(+rn.dataset.ri)){
      const ri = +rn.dataset.ri, from = {ci:0, ri:e.shiftKey && selAnchor ? selAnchor.ri : ri};
      e.preventDefault(); selAnchor = from; selFocus = {ci:Math.max(0, columns.length-1), ri};
      psRefocusCell({ci:(window.__psRowRange||{}).cs||0, ri}); updateSelectionVisual(); drag = {from, row:true}; return;
    }
    if(e.button !== 0 || !isCell(e.target) || matchMedia('(pointer:coarse)').matches) return;
    const t = e.target, at = {ci:+t.dataset.ci, ri:+t.dataset.ri};
    if(e.shiftKey && selAnchor){ e.preventDefault(); selFocus = at; updateSelectionVisual(); return; }
    if(document.activeElement === t && !psRangeIsMulti()) { drag = {from:at, edit:t}; return; }
    e.preventDefault();
    if(document.activeElement && document.activeElement !== t) document.activeElement.blur();
    const live = document.getElementById(t.id) || t; /* leaving the previous cell can re-draw the grid */
    live.focus({preventScroll:true}); live.select(); selAnchor = at; selFocus = at; updateSelectionVisual(); drag = {from:at};
  });
  /* right-click inside the selection keeps it */
  table.addEventListener('mousedown', e=>{
    if(!(e.button === 2 || e.button === 0 && e.ctrlKey) || !isCell(e.target)) return;
    const b = selRangeBounds(), ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    if(b && psRangeIsMulti() && ci >= b.ciMin && ci <= b.ciMax && ri >= b.riMin && ri <= b.riMax){ e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  /* click a column letter to select the column, Shift-click for several */
  table.addEventListener('click', e=>{
    const top = e.target.closest && e.target.closest('th.colhead .oc-top'); if(!top || e.target.closest('.oc-desig,.oc-mx,.sortArrow,button,canvas')) return;
    const ci = +top.closest('th').dataset.ci; if(!Number.isInteger(ci) || !numRows) return;
    selAnchor = {ci:e.shiftKey && selAnchor ? selAnchor.ci : ci, ri:0}; selFocus = {ci, ri:numRows-1};
    psRefocusCell({ci, ri:(window.__psRowRange||{}).start||0}); updateSelectionVisual();
  });
  table.addEventListener('dblclick', e=>{ const rn = e.target.closest && e.target.closest('td.rownum'); if(rn && Number.isInteger(+rn.dataset.ri)){ psToggleRowMaskRange(+rn.dataset.ri, +rn.dataset.ri); return; } if(isCell(e.target)){ const n = e.target.value.length; e.target.setSelectionRange(n, n); } });
  document.addEventListener('mousemove', e=>{
    if(!drag) return;
    if(!(e.buttons & 1)){ drag = null; clearInterval(timer); timer = 0; return; }
    px = e.clientX; py = e.clientY;
    if(drag.edit){ if(document.elementFromPoint(px, py) === drag.edit) return; drag.edit.select(); drag.edit = null; }
    e.preventDefault(); extend();
    const r = wrap.getBoundingClientRect(), dx = px > r.right-20 ? 1 : px < r.left+4 ? -1 : 0, dy = py > r.bottom-20 ? 1 : py < r.top+4 ? -1 : 0;
    clearInterval(timer); timer = 0;
    if(dx || dy) timer = setInterval(()=>{ if(!drag) return clearInterval(timer); wrap.scrollLeft += dx*30; wrap.scrollTop += dy*44; extend(); }, 50);
  });
  document.addEventListener('mouseup', ()=>{
    clearInterval(timer); timer = 0; const d = drag; drag = null;
    if(d && d.moved){ updateSelectionVisual(); if(!psInGrid()) psRefocusCell(); }
  });
}

/* One set of listeners for the whole grid (was five per cell, re-attached on every render). */
function psWireCellEvents(table){
  if(table.__psCellsWired) return;
  table.__psCellsWired = true;
  psWireCellMouse(table);
  const isCell = t=>t && t.tagName === 'INPUT' && t.dataset.ri !== undefined && t.dataset.ci !== undefined;
  /* the undo step is taken when a cell is really changed, not every time one is clicked */
  const preEdit = (t, ci, ri)=>{
    if(t._preEditSnapshotted) return;
    const cur = columns[ci] && columns[ci].values[ri];
    if(String(cur === undefined || cur === null ? '' : cur) === t.value) return;
    snapshotState(); t._preEditSnapshotted = true;
  };
  table.addEventListener('focusin', e=>{
    if(!isCell(e.target)) return;
    const ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    if(!window.__psShiftNav){ selAnchor = {ci,ri}; }
    e.target._orig = e.target.value;
    selFocus = {ci,ri};
    updateSelectionVisual();
  });
  table.addEventListener('click', e=>{
    if(!isCell(e.target)) return;
    const ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    if(e.shiftKey && selAnchor){ selFocus = {ci,ri}; } else { selAnchor = {ci,ri}; selFocus = {ci,ri}; }
    updateSelectionVisual();
  });
  table.addEventListener('input', e=>{
    if(!isCell(e.target)) return;
    const ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    preEdit(e.target, ci, ri);
    if(columns[ci]){ columns[ci].values[ri] = e.target.value; }
    clearTimeout(window.__psFootLiveT);
    window.__psFootLiveT = setTimeout(()=>{ try{ psUpdateSheetStatsFooter(); }catch(_){} }, numRows > 20000 ? 400 : 80);
    scheduleAutosave();
  });
  table.addEventListener('change', e=>{
    if(!isCell(e.target)) return;
    const ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    if(!columns[ci]) return;
    preEdit(e.target, ci, ri);
    columns[ci].values[ri] = e.target.value;
    e.target._preEditSnapshotted = false;
    clearTimeout(window.__psFootLiveT);
    window.__psFootLiveT = setTimeout(()=>{ try{ psUpdateSheetStatsFooter(); }catch(_){} }, numRows > 20000 ? 200 : 0);
    scheduleAutosave();
  });
  table.addEventListener('keydown', e=>{
    if(!isCell(e.target)) return;
    const ci = +e.target.dataset.ci, ri = +e.target.dataset.ri;
    if((e.ctrlKey||e.metaKey) && 'cxv'.includes(e.key.toLowerCase())){ return; /* the copy, cut and paste events do the work */ }
    if((e.ctrlKey||e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='z'){ e.preventDefault(); doUndo(); return; }
    if((e.ctrlKey||e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='a'){ e.preventDefault(); selAnchor = {ci:0, ri:0}; selFocus = {ci:columns.length-1, ri:numRows-1}; e.target.select(); updateSelectionVisual(); return; }
    if((e.key==='Delete' || e.key==='Backspace') && psRangeIsMulti()){ e.preventDefault(); psClearRange(selRangeBounds()); return; }
    if(e.key==='F2'){ e.preventDefault(); const n = e.target.value.length; e.target.setSelectionRange(n, n); return; }
    if(e.key==='Escape'){
      const t = e.target;
      if(t._orig !== undefined && t.value !== t._orig){ t.value = t._orig; if(columns[ci]) columns[ci].values[ri] = t._orig; if(t._preEditSnapshotted){ undoStack.pop(); t._preEditSnapshotted = false; updateUndoRedoUI(); } scheduleAutosave(); try{ psUpdateSheetStatsFooter(); }catch(_){} }
      t.select(); selAnchor = selFocus = {ci,ri}; updateSelectionVisual(); return;
    }
    if((e.ctrlKey||e.metaKey) && (e.key.toLowerCase()==='y' || (e.shiftKey && e.key.toLowerCase()==='z'))){ e.preventDefault(); doRedo(); return; }
    let nci=ci, nri=ri, move=false;
    if(e.shiftKey && e.key.startsWith('Arrow') && psRangeIsMulti()){ nci = selFocus.ci; nri = selFocus.ri; }
    if(e.key==='ArrowDown'){ nri=Math.min(numRows-1,ri+1); move=true; }
    else if(e.key==='ArrowUp'){ nri=Math.max(0,ri-1); move=true; }
    else if(e.key==='ArrowLeft' && e.target.selectionStart===0){ nci=Math.max(0,ci-1); move=true; }
    else if(e.key==='ArrowRight' && e.target.selectionEnd===e.target.value.length){ nci=Math.min(columns.length-1,ci+1); move=true; }
    else if(e.key==='Enter'){ nri=e.shiftKey?Math.max(0,ri-1):Math.min(numRows-1,ri+1); move=true; }
    else if(e.key==='PageDown'){ nri=Math.min(numRows-1,ri+20); move=true; }
    else if(e.key==='PageUp'){ nri=Math.max(0,ri-20); move=true; }
    else if(e.key==='Home' && e.target.selectionStart===0){ nci=0; if(e.ctrlKey||e.metaKey) nri=0; move=true; }
    else if(e.key==='End' && e.target.selectionEnd===e.target.value.length){ nci=columns.length-1; if(e.ctrlKey||e.metaKey) nri=numRows-1; move=true; }
    if((e.ctrlKey||e.metaKey) && (e.key==='ArrowDown'||e.key==='ArrowUp')){
      /* Spreadsheet-style jump to the edge of the current data block */
      const vals=columns[ci].values, dir=e.key==='ArrowDown'?1:-1, has=i=>vals[i]!==undefined&&String(vals[i]).trim()!=='';
      let i=ri+dir; if(i>=0&&i<numRows){ if(has(ri)&&has(i)){ while(i+dir>=0&&i+dir<numRows&&has(i+dir)) i+=dir; } else { while(i>=0&&i<numRows&&!has(i)) i+=dir; i=Math.max(0,Math.min(numRows-1,i)); } nri=i; }
      move=true;
    }
    else if((e.ctrlKey||e.metaKey) && (e.key==='ArrowLeft'||e.key==='ArrowRight')){ nci=e.key==='ArrowLeft'?0:columns.length-1; move=true; }
    if(move){
      e.preventDefault();
      let next = table.querySelector(`input[data-ci="${nci}"][data-ri="${nri}"]`);
      if(!next && (numRows > VIRTUALIZE_THRESHOLD || columns.length > PS_COL_VIRT)){
        // Target row is outside the currently-rendered virtualization window — scroll to it and re-render.
        const wrap = document.getElementById('sheetWrap');
        if(nri < window.__psRowRange.start || nri >= window.__psRowRange.end) psScrollToRow(wrap, nri);
        if(_psColLeft) wrap.scrollLeft = Math.max(0, _psColLeft[nci] - wrap.clientWidth/2);
        renderSheetBody();
        next = table.querySelector(`input[data-ci="${nci}"][data-ri="${nri}"]`);
      }
      if(next){ const ext=e.shiftKey&&e.key!=='Enter'; window.__psShiftNav=ext; try{ next.focus(); next.select(); }finally{ window.__psShiftNav=false; } if(!ext){ selAnchor={ci:nci,ri:nri}; } selFocus={ci:nci,ri:nri}; updateSelectionVisual(); next.scrollIntoView({block:'nearest',inline:'nearest'}); }
    }
  });
}
function psSheetRowsHtml(){
  const {start, end} = computeRowWindow(), {cs, ce} = computeColWindow();
  const nc = columns.length, frozenN = Math.min(psGetFrozenCols(), cs);
  window.__psRowRange = {start, end, n:numRows, cs, ce, nc};
  const colspan = nc + 1;
  let html = '';
  /* scaled scrollbar: place the rendered rows where the viewport is instead of at their true offset */
  let above = start*sheetRowHeight, below = (numRows-end)*sheetRowHeight;
  const wrapS = document.getElementById('sheetWrap');
  if(wrapS && psScrollScale(wrapS.clientHeight) < 1){ above = Math.min(PS_MAX_H - (end-start)*sheetRowHeight, Math.max(0, wrapS.scrollTop - (psTopRow(wrapS)-start)*sheetRowHeight)); below = Math.max(0, PS_MAX_H - above - (end-start)*sheetRowHeight); }
  if(start > 0){
    html += `<tr class="spacerRow" style="height:${Math.round(above)}px;"><td colspan="${colspan}" style="padding:0; border:none;"></td></tr>`;
  }
  const cell = (ci, r)=>{
    const c = columns[ci], v = c.values[r] !== undefined && c.values[r] !== null ? c.values[r] : '';
    return `<td><input id="cell_${r}_${ci}" name="cell_${r}_${ci}" data-ci="${ci}" data-ri="${r}" value="${String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"></td>`;
  };
  for(let r=start;r<end;r++){
    const masked = _psRowMasked(r);
    html += `<tr class="${masked?'ps-masked-row':''}"><td class="rownum${masked?' ps-row-masked':''}" data-ri="${r}" title="${masked?'Masked row (excluded from plots, stats & curve fits). Click to select, double-click to unmask.':'Row '+(r+1)+' — click to select row, double-click to mask/unmask.'}">${r+1}${masked?'<span class="ps-mask-dot">⊘</span>':''}</td>`;
    for(let ci=0; ci<frozenN; ci++) html += cell(ci, r);
    if(cs > frozenN) html += `<td class="ps-colgap" colspan="${cs-frozenN}"></td>`;
    for(let ci=cs; ci<ce; ci++) html += cell(ci, r);
    if(ce < nc) html += `<td class="ps-colgap" colspan="${nc-ce}"></td>`;
    html += '</tr>';
  }
  if(end < numRows){
    html += `<tr class="spacerRow" style="height:${Math.round(below)}px;"><td colspan="${colspan}" style="padding:0; border:none;"></td></tr>`;
  }
  return html;
}
/* Scroll path: swap only the rows. Header, sparklines, statistics, column lists and undo are untouched. */
/* Wide sheets: header/footer cells outside the column window keep their box but drop sticky positioning and content,
   so the browser paints ~20 of them instead of every column. */
function psMarkOffscreenCols(){
  const table = document.getElementById('sheet'), rg = window.__psRowRange;
  if(!table || !rg || !_psColLeft) return;
  const fz = psGetFrozenCols(), rows = [table.tHead && table.tHead.rows[0], table.tFoot && table.tFoot.rows[0]];
  rows.forEach(tr=>{
    if(!tr) return;
    for(let k = 0; k < rg.nc; k++){ const c = tr.cells[k+1]; if(c) c.classList.toggle('ps-th-off', k >= fz && (k < rg.cs || k >= rg.ce)); }
  });
}
function renderSheetBody(){
  const table = document.getElementById('sheet'), tb = table && table.tBodies[0];
  if(!tb) return;
  const ae = document.activeElement;
  const keep = ae && ae.id && tb.contains(ae) ? {id:ae.id, a:ae.selectionStart, b:ae.selectionEnd, edited:ae._preEditSnapshotted} : null;
  tb.innerHTML = psSheetRowsHtml();
  psMarkOffscreenCols();
  if(psGetFrozenCols() > 0) psApplyFrozenColumns();
  if(keep){
    const el = document.getElementById(keep.id);
    if(el){
      const sa = selAnchor, sf = selFocus;
      window.__psShiftNav = true;
      try{ el.focus({preventScroll:true}); el.setSelectionRange(keep.a, keep.b); }catch(_){} finally{ window.__psShiftNav = false; }
      el._preEditSnapshotted = keep.edited; selAnchor = sa; selFocus = sf;
    }
  }
  updateSelectionVisual(true);
  if(typeof window.psPaintCellFormats === 'function') window.psPaintCellFormats();
}
window.psRenderSheetBody = renderSheetBody;
window.selRangeBounds = selRangeBounds; window.updateSelectionVisual = updateSelectionVisual; window.renderAnnotationList = renderAnnotationList; window.psRefocusCell = psRefocusCell; window.generateUniqueColName = generateUniqueColName; window.generateUniqueColNames = generateUniqueColNames;

function renderSheet(){
  attachSheetVirtualizationScrollListener();
  const table = document.getElementById('sheet');
  const activeSh = sheets[activeSheetIdx];
  const isMatrixSh = !!(activeSh && activeSh.isMatrix);
  if(typeof psUpdateMatrixBanner === 'function') psUpdateMatrixBanner(activeSh);
  const pairing = psColumnPairing(columns);
  const frozenN = psGetFrozenCols();
  let html = '<thead><tr><th class="corner" title="Row numbers (click to select row, double-click to mask/unmask)"></th>';
  columns.forEach((c,ci)=>{
    const pr = pairing[ci];
    const isFrozen = ci < frozenN;
    const isFreezeEdge = isFrozen && ci === frozenN - 1;
    const thCls = (isMatrixSh ? 'mxcol' : pr.cssClass) + (isFrozen ? ' ps-frozen-col' : '') + (isFreezeEdge ? ' ps-frozen-edge' : '');
    const thDesig = isMatrixSh ? `(M${ci+1})` : pr.desig;
    const thTitle = isMatrixSh ? `Matrix Column ${ci+1}` : `${escHdr(pr.roleLabel)} — click badge to change role, double-click header for settings`;
    html += `<th class="colhead ${thCls}" data-ci="${ci}" title="${thTitle}">
      <div class="oc-top"><span class="oc-name">${psEsc(c.name)}<span class="${isMatrixSh?'oc-mx':'oc-desig'}" data-ci="${ci}" role="button" tabindex="0" title="${isMatrixSh?'Matrix column':'Click to set column role (X, Y, yEr±, xEr±, L, Disregard)'}">${psEsc(thDesig)}</span>${isFrozen?'<span class="ps-freeze-pin" title="Frozen column (stays visible while scrolling horizontally)">❄</span>':''}${c.fx?` <span class="psFxBadge${c.fxLive?' live':''}" title="Formula column: ${psEsc(c.name)} = ${escHdr(c.fx)}${c.fxLive?' (live — updates with the data)':''}">ƒ</span>`:''}</span>
      <span class="sortArrow" data-ci="${ci}" data-dir="${c._sortDir==='asc'?'desc':'asc'}" title="Sort by this column">${c._sortDir==='asc'?'▲':c._sortDir==='desc'?'▼':'⇅'}</span></div>
      <div class="oc-long oc-meta" data-f="longName" data-ci="${ci}" contenteditable="true" spellcheck="false" enterkeyhint="done" title="Long Name - tap to edit (Enter = save, Esc = cancel, Tab = next column)">${escHdr(c.longName)}</div>
      <div class="oc-meta" data-f="units" data-ci="${ci}" contenteditable="true" spellcheck="false" enterkeyhint="done" title="Units">${escHdr(c.units)}</div>
      <div class="oc-meta" data-f="comments" data-ci="${ci}" contenteditable="true" spellcheck="false" enterkeyhint="done" title="Comments">${escHdr(c.comments)}</div>
      <div class="oc-meta oc-fx" data-f="fx" data-ci="${ci}" contenteditable="true" spellcheck="false" title="F(x)= expression, e.g. sin(A)*2 + B. Variables: column names (A, B, …) and i (row number). Press Enter to apply.">${escHdr(c.fx)}</div>
      <span class="coltype">${escHdr(pr.roleLabel)}</span>
    </th>`;
  });
  html += '</tr></thead><tbody>';
  html += psSheetRowsHtml();
  html += '</tbody>';
  if(!isMatrixSh && window._psShowSheetStats !== false){
    html += `<tfoot id="sheetStatsFoot">${psBuildSheetStatsRowHtml()}</tfoot>`;
  }
  table.style.tableLayout = ''; table.style.width = '';
  /* re-drawing must not take the keyboard away from the cell in use */
  const keepEl = psInGrid() ? document.activeElement : null, keep = keepEl && {id:keepEl.id, a:keepEl.selectionStart, b:keepEl.selectionEnd, snap:keepEl._preEditSnapshotted, orig:keepEl._orig, sa:selAnchor, sf:selFocus};
  table.innerHTML = html;
  if(keep){
    const el = document.getElementById(keep.id);
    if(el){ window.__psShiftNav = true; try{ el.focus({preventScroll:true}); el.setSelectionRange(keep.a, keep.b); }catch(_){} finally{ window.__psShiftNav = false; } el._preEditSnapshotted = keep.snap; el._orig = keep.orig; selAnchor = keep.sa; selFocus = keep.sf; }
  }
  // Re-measure actual row height from a real rendered row (font/padding-accurate) for next window calc
  { /* moving to a cell must not leave it behind the fixed row numbers, header or totals; the header grows when sparklines load */
    const wr = document.getElementById('sheetWrap');
    const pad = () => {
      const th0 = table.tHead && table.tHead.rows[0] && table.tHead.rows[0].cells[0];
      if(wr && th0) wr.style.scrollPadding = Math.round(table.tHead.offsetHeight)+'px 6px '+(table.tFoot ? Math.round(table.tFoot.offsetHeight) : 0)+'px '+Math.round(th0.offsetWidth)+'px';
    };
    pad();
    if(window.ResizeObserver && table.tHead){
      if(window._psPadRO) window._psPadRO.disconnect();
      window._psPadRO = new ResizeObserver(pad);
      window._psPadRO.observe(table.tHead);
      if(table.tFoot) window._psPadRO.observe(table.tFoot);
    }
  }
  const sampleRow = table.querySelector('tbody tr:not(.spacerRow)');
  if(sampleRow){ const h = sampleRow.getBoundingClientRect().height; if(h>4) sheetRowHeight = h; }
  if(columns.length > PS_COL_VIRT){
    const ths = table.tHead.rows[0].cells, wx = document.getElementById('sheetWrap'), base = wx.getBoundingClientRect().left - wx.scrollLeft;
    _psColLeft = new Array(columns.length + 1);
    for(let k = 0; k < columns.length; k++) _psColLeft[k] = ths[k+1].getBoundingClientRect().left - base;
    _psColLeft[columns.length] = ths[columns.length].getBoundingClientRect().right - base;
    for(let k = 0; k < columns.length; k++) ths[k+1].style.width = (_psColLeft[k+1] - _psColLeft[k]) + 'px';
    ths[0].style.width = _psColLeft[0] + 'px';
    table.style.tableLayout = 'fixed'; table.style.width = _psColLeft[columns.length] + 'px';
    psMarkOffscreenCols();
  } else { _psColLeft = null; table.style.tableLayout = ''; table.style.width = ''; }

  psWireCellEvents(table);
  table.querySelectorAll('.oc-desig').forEach(bg=>{
    const openMenu = (e)=>{
      e.stopPropagation(); e.preventDefault();
      const ci = +bg.dataset.ci, prev = document.getElementById('psRolePop');
      if(prev) prev.remove();
      const pop = document.createElement('div'); pop.id = 'psRolePop'; pop.setAttribute('role','menu');
      const cur = columns[ci] ? columns[ci].type : 'none';
      const roles = [
        ['X','X — Independent axis','X'],
        ['Y','Y — Dependent data','Y'],
        ['yEr','yEr± — Y Error bar','yEr±'],
        ['xEr','xEr± — X Error bar','xEr±'],
        ['none','L — Text / Label','L'],
        ['disregard','Disregard — Ignore in auto-plot','N']
      ];
      roles.forEach(([val,label,badge])=>{
        const it = document.createElement('div');
        it.className = 'rp-it' + (cur===val?' cur':'');
        it.setAttribute('role','menuitem');
        it.innerHTML = `<span>${psEsc(label)}</span><span style="opacity:.65;font-size:11px;">(${psEsc(badge)})</span>`;
        it.onclick = ()=>{ pop.remove(); psSetColRole(ci, val); };
        pop.appendChild(it);
      });
      const sep = document.createElement('div'); sep.className='rp-sep'; pop.appendChild(sep);
      const setItem = document.createElement('div'); setItem.className='rp-it'; setItem.textContent='⚙ Column Settings…';
      setItem.onclick = ()=>{ pop.remove(); openColumnSettings(ci); };
      pop.appendChild(setItem);
      document.body.appendChild(pop);
      const rect = bg.getBoundingClientRect ? bg.getBoundingClientRect() : {left:40,bottom:60};
      pop.style.left = Math.min((window.innerWidth||1024) - 220, Math.max(4, rect.left)) + 'px';
      pop.style.top = Math.min((window.innerHeight||768) - 220, Math.max(4, rect.bottom + 2)) + 'px';
      const dismiss = (ev)=>{ if(!ev.target || !ev.target.closest || !ev.target.closest('#psRolePop')){ pop.remove(); document.removeEventListener('mousedown', dismiss, true); } };
      setTimeout(()=>document.addEventListener('mousedown', dismiss, true), 0);
    };
    bg.addEventListener('click', openMenu);
    bg.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ openMenu(e); } });
  });
  table.querySelectorAll('th.colhead').forEach(th=>{
    th.addEventListener('dblclick', e=>{
      if(e.target && e.target.closest && e.target.closest('.oc-desig')) return;
      const ci = +th.dataset.ci;
      openColumnSettings(ci);
    });
  });
  table.querySelectorAll('.sortArrow').forEach(arrow=>{
    arrow.addEventListener('click', e=>{
      e.stopPropagation();
      const ci = +arrow.dataset.ci, dir = arrow.dataset.dir;
      columns.forEach((c,i)=>{ if(i!==ci) c._sortDir = undefined; });
      columns[ci]._sortDir = dir;
      sortByColumn(ci, dir);
    });
  });
  table.querySelectorAll('th.colhead').forEach(th=>{
    th.addEventListener('contextmenu', ()=>{
      const ci = +th.dataset.ci;
      setTimeout(()=>{
        const pop = document.getElementById('psColCtxPop');
        if(!pop || pop.dataset.psFreezeWired === '1') return;
        pop.dataset.psFreezeWired = '1';
        const curFreeze = psGetFrozenCols();
        const sep = document.createElement('div');
        sep.className = 'rp-sep';
        pop.appendChild(sep);
        const canFreezeHere = ci < columns.length - 1;
        if(canFreezeHere){
          const frBtn = document.createElement('div');
          frBtn.className = 'rp-it';
          frBtn.textContent = (curFreeze === ci + 1) ? ('✓ Frozen through Col ' + columns[ci].name) : ('❄ Freeze through Col ' + columns[ci].name + ' (' + (ci + 1) + ' col' + (ci > 0 ? 's' : '') + ')');
          frBtn.onclick = ()=>{ pop.remove(); psSetFrozenCols(ci + 1); };
          pop.appendChild(frBtn);
        }
        if(curFreeze > 0){
          const unBtn = document.createElement('div');
          unBtn.className = 'rp-it';
          unBtn.textContent = '☀ Unfreeze Columns';
          unBtn.onclick = ()=>{ pop.remove(); psSetFrozenCols(0); };
          pop.appendChild(unBtn);
        }
      }, 0);
    });
  });
  psApplyFrozenColumns();
  requestAnimationFrame(()=>{ try{ psApplyFrozenColumns(); }catch(_){} });
  refreshCounts();
  refreshColumnSelectors();
  updateSelectionVisual();
  const sheetTab = document.querySelector('.tab[data-view="sheet"]');
  if(sheetTab && sheets[activeSheetIdx]) sheetTab.textContent = (sheets[activeSheetIdx].isMatrix ? '⊞ ' : '📋 ') + sheets[activeSheetIdx].name;
  try{
    if(window.PS_REACTIVE){
      PS_REACTIVE.markDirty(PS_REACTIVE.inLiveFx ? ['cols','fx','stats','axis'] : ['sheet','cols','fx','stats','axis']);
    }
  }catch(_){}
  try{ if(window.PSX && PSX.sparklines && typeof PSX.sparklines.paint === 'function' && numRows*columns.length <= 20000) PSX.sparklines.paint(false); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
}

function selRangeBounds(){
  if(!selAnchor || !selFocus) return null;
  return {
    ciMin: Math.min(selAnchor.ci, selFocus.ci), ciMax: Math.max(selAnchor.ci, selFocus.ci),
    riMin: Math.min(selAnchor.ri, selFocus.ri), riMax: Math.max(selAnchor.ri, selFocus.ri)
  };
}
function updateSelectionVisual(quiet){
  const table = document.getElementById('sheet');
  if(!table) return;
  table.querySelectorAll('td.cell-selected, td.cell-range').forEach(td=>td.classList.remove('cell-selected','cell-range'));
  const b = selRangeBounds();
  const handle = document.getElementById('fillHandle');
  if(!b){ if(handle) handle.style.display='none'; document.getElementById('statSel').textContent='Selection: —'; return; }
  let lastTd = null;
  const rg = window.__psRowRange || {start:0, end:numRows}; /* only rendered rows can be highlighted */
  for(let ri=Math.max(b.riMin, rg.start), rEnd=Math.min(b.riMax, rg.end-1); ri<=rEnd; ri++){
    for(let ci=b.ciMin; ci<=b.ciMax; ci++){
      const inp = document.getElementById('cell_'+ri+'_'+ci);
      if(inp){ const td = inp.closest('td'); td.classList.add(ci===selFocus.ci&&ri===selFocus.ri ? 'cell-selected' : 'cell-range'); if(ci===b.ciMax && ri===b.riMax) lastTd = td; }
    }
  }
  document.getElementById('statSel').textContent = `Selection: ${b.ciMax-b.ciMin+1}×${b.riMax-b.riMin+1} cell(s)`;
  if(handle && lastTd){
    const wrapRect = document.getElementById('sheetWrap').getBoundingClientRect();
    const tdRect = lastTd.getBoundingClientRect();
    handle.style.display = 'block';
    handle.style.left = (tdRect.right - wrapRect.left + document.getElementById('sheetWrap').scrollLeft - 4) + 'px';
    handle.style.top = (tdRect.bottom - wrapRect.top + document.getElementById('sheetWrap').scrollTop - 4) + 'px';
  } else if(handle){
    handle.style.display = 'none'; // target cell isn't currently rendered (e.g. scrolled out of the virtualized window)
  }
  if(!quiet) try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty('sel', true); }catch(_){}
}
function copySelection(){
  const b = selRangeBounds();
  if(!b) return;
  const text = psRangeText(b);
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(()=>setStatus('Copied selection to clipboard.')).catch(()=>setStatus('Copy failed — clipboard access blocked.'));
  }
}
function initFillHandle(){
  const handle = document.getElementById('fillHandle');
  if(!handle) return;
  function startFill(clientX, clientY){
    fillDragging = true;
    fillSourceRange = selRangeBounds();
  }
  function moveFill(clientX, clientY){
    if(!fillDragging) return;
    const target = document.elementFromPoint(clientX, clientY);
    const inp = target && target.closest ? target.closest('td')?.querySelector('input') : null;
    if(inp){
      const ci = +inp.dataset.ci, ri = +inp.dataset.ri;
      selFocus = {ci: Math.max(ci, fillSourceRange.ciMax), ri: Math.max(ri, fillSourceRange.riMax)};
      selAnchor = {ci: fillSourceRange.ciMin, ri: fillSourceRange.riMin};
      updateSelectionVisual();
    }
  }
  function endFill(){
    if(!fillDragging) return;
    fillDragging = false;
    const target = selRangeBounds();
    if(target && fillSourceRange) performFill(fillSourceRange, target);
    fillSourceRange = null;
  }
  handle.addEventListener('mousedown', e=>{ e.preventDefault(); startFill(e.clientX, e.clientY); });
  document.addEventListener('mousemove', e=>{ moveFill(e.clientX, e.clientY); });
  document.addEventListener('mouseup', endFill);
  handle.addEventListener('touchstart', e=>{ e.preventDefault(); const t=e.touches[0]; startFill(t.clientX, t.clientY); }, {passive:false});
  document.addEventListener('touchmove', e=>{ if(!fillDragging) return; e.preventDefault(); const t=e.touches[0]; moveFill(t.clientX, t.clientY); }, {passive:false});
  document.addEventListener('touchend', endFill);
}
function performFill(src, target){
  if(target.riMax<=src.riMax) return; // only downward extension is supported
  snapshotState();
  for(let ci=src.ciMin; ci<=src.ciMax; ci++){
    const col = columns[ci]; if(!col) continue;
    const srcRawVals = [];
    for(let ri=src.riMin; ri<=src.riMax; ri++) srcRawVals.push(col.values[ri]);
    const srcNums = srcRawVals.map(v=>String(v ?? '').trim()==='' ? NaN : Number(v)); /* dates such as 2024-01-01 are not numbers */
    const isArithmeticSeq = srcNums.length>=2 && srcNums.every(v=>!isNaN(v));
    const step = isArithmeticSeq ? (srcNums[srcNums.length-1]-srcNums[0])/(srcNums.length-1) : 0;
    let offset = 1;
    for(let ri=src.riMax+1; ri<=target.riMax; ri++){
      if(isArithmeticSeq){
        col.values[ri] = String(Number((srcNums[srcNums.length-1] + step*offset).toFixed(6)));
      } else {
        col.values[ri] = srcRawVals[(offset-1) % srcRawVals.length];
      }
      offset++;
    }
  }
  if(target.riMax+1 > numRows){ numRows = target.riMax+1; columns.forEach(c=>{ while(c.values.length<numRows) c.values.push(''); }); }
  renderSheet();
  scheduleAutosave();
  setStatus('Filled cells — arithmetic sequences continue automatically, other values repeat.');
}

function openColumnSettings(ci){
  const c = columns[ci];
  showPrompt('Column settings — '+c.name, `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <label>Long name<br><input class="num" style="width:100%" id="pLongName" value="${psEsc(c.longName)}"></label>
      <label>Role<br>
        <select class="num" style="width:100%" id="pRole">
          <option value="X" ${c.type==='X'?'selected':''}>X (independent — starts Xₙ group)</option>
          <option value="Y" ${c.type==='Y'?'selected':''}>Y (dependent — pairs with preceding X)</option>
          <option value="yEr" ${c.type==='yEr'?'selected':''}>yEr± (Y Error — pairs with preceding Y)</option>
          <option value="xEr" ${c.type==='xEr'?'selected':''}>xEr± (X Error — pairs with preceding X)</option>
          <option value="none" ${c.type==='none'?'selected':''}>L (Text / Label)</option>
          <option value="disregard" ${c.type==='disregard'?'selected':''}>Disregard (exclude from auto-plot)</option>
        </select>
      </label>
    </div>
  `, ()=>{
    const prevType = c.type;
    c.longName = document.getElementById('pLongName').value || c.longName;
    c.type = document.getElementById('pRole').value;
    if((c.type==='yEr' || c.type==='xEr') && prevType!==c.type){
      const ebSel = document.getElementById('ebModeSelect');
      if(ebSel && ebSel.value==='none'){ ebSel.value='auto'; psEbVis(); }
    }
    renderSheet();
    if(chart || document.getElementById('view-graph').classList.contains('active')) plotGraph();
  });
}

// ---------- Sort worksheet by a column (rows move together across all columns) ----------
function sortByColumn(ci, dir){
  snapshotState();
  const col = columns[ci];
  const sample = col.values.slice(0, Math.min(30, numRows)).filter(v => v !== undefined && String(v).trim() !== '');
  const isDateCol = sample.length > 0 && sample.every(v => !!psParseDateTime(v));
  const isNumericCol = !isDateCol && col.values.slice(0,Math.min(20,numRows)).every(v=>v===''||/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(v).trim())||!isNaN(parseFloat(v)));
  const order = [...Array(numRows).keys()].sort((a,b)=>{
    const va = col.values[a], vb = col.values[b];
    if(isDateCol){
      const da = psParseDateTime(va), db = psParseDateTime(vb);
      if(!da && !db) return 0; if(!da) return 1; if(!db) return -1;
      return dir==='asc' ? (da.ms - db.ms) : (db.ms - da.ms);
    } else if(isNumericCol){
      const na = parseFloat(va), nb = parseFloat(vb);
      const aEmpty = va==='' || isNaN(na), bEmpty = vb==='' || isNaN(nb);
      if(aEmpty && bEmpty) return 0; if(aEmpty) return 1; if(bEmpty) return -1;
      return dir==='asc' ? na-nb : nb-na;
    } else {
      return dir==='asc' ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
    }
  });
  columns.forEach(c=>{ c.values = order.map(i=>c.values[i]); });
  if(window._excludedRowIndices && window._excludedRowIndices.size){
    const inverseOrder = new Array(numRows);
    order.forEach((oldIdx, newIdx)=>{ inverseOrder[oldIdx] = newIdx; });
    window._excludedRowIndices = new Set([...window._excludedRowIndices].map(oldRi=>inverseOrder[oldRi]).filter(v=>v!==undefined));
  }
  renderSheet();
  scheduleAutosave();
  setStatus(`Sorted worksheet by column ${col.name} (${dir==='asc'?'ascending':'descending'}).`);
}
document.getElementById('mSortCol').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Sort by Column', `
    <label>Column<br><select class="num" style="width:100%" id="pSortCol">${opts}</select></label><br><br>
    <label>Direction<br><select class="num" style="width:100%" id="pSortDir"><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
    <p class="small">All columns' rows move together, keeping each row intact.</p>
  `, ()=>{
    sortByColumn(+document.getElementById('pSortCol').value, document.getElementById('pSortDir').value);
  });
};

// ---------- Find & Replace across the worksheet ----------
document.getElementById('mFindReplace').onclick = ()=>{
  showPrompt('Find &amp; Replace', `
    <label>Find<br><input class="num" style="width:100%" id="pFindText" inputmode="decimal"></label><br><br>
    <label>Replace with<br><input class="num" style="width:100%" id="pReplaceText" inputmode="decimal"></label><br><br>
    <label class="mini"><input type="checkbox" id="pMatchCase"> Match case</label>
    <label class="mini" style="margin-left:14px;"><input type="checkbox" id="pWholeCell"> Match whole cell only</label>
  `, ()=>{
    const find = document.getElementById('pFindText').value;
    const replace = document.getElementById('pReplaceText').value;
    if(!find){ setStatus('Enter text to find.'); return; }
    const matchCase = document.getElementById('pMatchCase').checked;
    const wholeCell = document.getElementById('pWholeCell').checked;
    const findCmp = matchCase ? find : find.toLowerCase();
    let count = 0;
    snapshotState();
    columns.forEach(col=>{
      col.values = col.values.map(v=>{
        const sv = String(v);
        const cmp = matchCase ? sv : sv.toLowerCase();
        if(wholeCell){
          if(cmp===findCmp){ count++; return replace; }
          return v;
        } else {
          if(cmp.includes(findCmp)){
            count++;
            const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), matchCase?'g':'gi');
            return sv.replace(re, replace);
          }
          return v;
        }
      });
    });
    renderSheet();
    scheduleAutosave();
    setStatus(count ? `Replaced ${count} occurrence(s).` : 'No matches found.');
  });
};

// ---------- Insert a new column at a specific position (not just appended at the end) ----------
// Inserting a column at position `pos` shifts the array index of every existing column at or
// after `pos` by +1. Several pieces of state reference columns by INDEX rather than by identity
// (each graph's xCol/yCols/errCol/zCol/colorByCol/axis2Cols, the live axis2 toggle set, and named
// ranges) — left unadjusted, they'd silently point at the wrong column after any non-end insert.
// Shared by Insert/Delete/Duplicate Column: keeps every column-index reference (each graph's
// xCol/yCols/errCol/zCol/colorByCol/axis2Cols, the live axis2 toggle set, and named ranges)
// pointing at the same LOGICAL column after the underlying array shifts. mode='insert' shifts
// indices >= pos up by 1; mode='delete' shifts indices > pos down by 1 and invalidates (clears)
// any reference that pointed exactly at the deleted column.
function remapColumnIndices(pos, mode){
  const shift = idx => {
    if(idx===undefined || idx==='' || idx===null) return idx;
    const n = +idx;
    if(mode==='insert') return n>=pos ? n+1 : n;
    if(mode==='delete'){ if(n===pos) return ''; return n>pos ? n-1 : n; }
    return n;
  };
  const shiftArr = arr => (arr||[]).map(shift).filter(v=>v!=='');
  graphs.forEach(g=>{
    g.xCol = shift(g.xCol);
    g.errCol = g.errCol==='' ? '' : shift(g.errCol);
    ['ebYSrc','ebXSrc'].forEach(k=>{ if(g[k]!==undefined && g[k]!=='' && g[k]!=='fixed' && g[k]!=='pct'){ const r=shift(g[k]); g[k]= r==='' ? 'fixed' : String(r); } });
    g.zCol = g.zCol==='' ? '' : shift(g.zCol);
    g.colorByCol = g.colorByCol==='' ? '' : shift(g.colorByCol);
    g.yCols = shiftArr(g.yCols);
    g.axis2Cols = shiftArr(g.axis2Cols);
  });
  if(window._axis2Cols){ window._axis2Cols = new Set(shiftArr([...window._axis2Cols])); }
  if(window._namedRanges){
    const remapped = {};
    Object.entries(window._namedRanges).forEach(([name,ci])=>{ const s = shift(ci); if(s!=='') remapped[name] = s; });
    window._namedRanges = remapped;
  }
  const activeSh = sheets[activeSheetIdx];
  if(activeSh && activeSh.frozenCols > 0){
    if(mode === 'insert' && pos < activeSh.frozenCols) activeSh.frozenCols++;
    else if(mode === 'delete' && pos < activeSh.frozenCols) activeSh.frozenCols = Math.max(0, activeSh.frozenCols - 1);
    activeSh.frozenCols = Math.min(Math.max(0, columns.length - 1), activeSh.frozenCols);
  }
}
document.getElementById('mInsertCol').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">Before ${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('') + `<option value="${columns.length}">At the end</option>`;
  showPrompt('Insert Column at Position', `
    <label>Position<br><select class="num" style="width:100%" id="pInsertPos">${opts}</select></label>
  `, ()=>{
    const pos = +document.getElementById('pInsertPos').value;
    snapshotState();
    const name = generateUniqueColName();
    columns.splice(pos, 0, {name, longName:'New Column', type:'Y', values:new Array(numRows).fill('')});
    if(pos < columns.length-1) remapColumnIndices(pos, 'insert');
    renderSheet();
    applyGraphToUI(activeGraphIdx);
    renderNamedRangeList();
    scheduleAutosave();
    setStatus('Inserted new column at position '+(pos+1)+'.');
  });
};
document.getElementById('mDelColPos').onclick = ()=>{
  if(columns.length<=1){ showNotice('Delete Column', 'A worksheet needs at least one column.'); return; }
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Delete Column at Position', `
    <label>Column to delete<br><select class="num" style="width:100%" id="pDelColPos">${opts}</select></label>
    <p class="small">Any graph, secondary-axis toggle, or named range pointing at this column will be cleared. (You can undo with Ctrl+Z.)</p>
  `, ()=>{
    const pos = +document.getElementById('pDelColPos').value;
    snapshotState();
    columns.splice(pos, 1);
    remapColumnIndices(pos, 'delete');
    renderSheet();
    applyGraphToUI(activeGraphIdx);
    renderNamedRangeList();
    scheduleAutosave();
    setStatus('Deleted column at position '+(pos+1)+'.');
  });
};
document.getElementById('mDupCol').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Duplicate Column', `
    <label>Column to duplicate<br><select class="num" style="width:100%" id="pDupCol">${opts}</select></label>
  `, ()=>{
    const srcCi = +document.getElementById('pDupCol').value;
    const src = columns[srcCi];
    snapshotState();
    const insertPos = srcCi+1;
    remapColumnIndices(insertPos, 'insert');
    columns.splice(insertPos, 0, {
      name: generateUniqueColName(),
      longName: src.longName+' (copy)', type: src.type, values: src.values.slice()
    });
    renderSheet();
    applyGraphToUI(activeGraphIdx);
    renderNamedRangeList();
    scheduleAutosave();
    setStatus('Duplicated column '+src.name+'.');
  });
};
// Shifts row-based excluded-outlier indices the same way sortByColumn already does, so Insert/Delete
// Row at Position doesn't leave outlier exclusions silently pointing at the wrong (shifted) row.
function remapExcludedRows(pos, mode){
  if(!window._excludedRowIndices || !window._excludedRowIndices.size) return;
  const shift = ri => mode==='insert' ? (ri>=pos ? ri+1 : ri) : (ri===pos ? null : (ri>pos ? ri-1 : ri));
  window._excludedRowIndices = new Set([...window._excludedRowIndices].map(shift).filter(v=>v!==null));
}
document.getElementById('mInsertRow').onclick = ()=>{
  showPrompt('Insert Row at Position', `
    <label>Insert before row # (1 to ${numRows+1})<br><input class="num" type="number" style="width:100%" id="pInsertRowPos" min="1" max="${numRows+1}" value="${numRows+1}" inputmode="decimal"></label>
    <p class="small">Use ${numRows+1} to insert at the end.</p>
  `, ()=>{
    let pos1based = +document.getElementById('pInsertRowPos').value;
    if(!Number.isFinite(pos1based) || pos1based<1 || pos1based>numRows+1){ setStatus(`Enter a row number between 1 and ${numRows+1}.`); return; }
    const pos = Math.floor(pos1based)-1;
    snapshotState();
    columns.forEach(c=>{ c.values.splice(pos, 0, ''); });
    numRows++;
    remapExcludedRows(pos, 'insert');
    renderSheet();
    scheduleAutosave();
    setStatus('Inserted row at position '+(pos+1)+'.');
  });
};
document.getElementById('mDelRowPos').onclick = ()=>{
  if(numRows<=1){ showNotice('Delete Row', 'A worksheet needs at least one row.'); return; }
  showPrompt('Delete Row at Position', `
    <label>Delete row # (1 to ${numRows})<br><input class="num" type="number" style="width:100%" id="pDelRowPos" min="1" max="${numRows}" value="1" inputmode="decimal"></label>
    <p class="small">(You can undo with Ctrl+Z.)</p>
  `, ()=>{
    let pos1based = +document.getElementById('pDelRowPos').value;
    if(!Number.isFinite(pos1based) || pos1based<1 || pos1based>numRows){ setStatus(`Enter a row number between 1 and ${numRows}.`); return; }
    const pos = Math.floor(pos1based)-1;
    snapshotState();
    columns.forEach(c=>{ c.values.splice(pos, 1); });
    numRows--;
    remapExcludedRows(pos, 'delete');
    renderSheet();
    scheduleAutosave();
    setStatus('Deleted row at position '+(pos+1)+'.');
  });
};

function addColumn(){
  snapshotState();
  const idx = columns.length;
  const name = colLetter(idx % 26) + (idx>=26 ? Math.floor(idx/26) : '');
  columns.push({name, longName:'Column '+name, type: idx===0?'X':'Y', values: new Array(numRows).fill('')});
  renderSheet();
  scheduleAutosave();
}
function addRows(n){
  snapshotState();
  numRows += n;
  columns.forEach(c=>{ while(c.values.length < numRows) c.values.push(''); });
  renderSheet();
  scheduleAutosave();
}
function delLastColumn(){
  if(columns.length>1){ snapshotState(); columns.pop(); renderSheet(); scheduleAutosave(); }
}
function delLastRow(){
  if(numRows>1){
    snapshotState();
    numRows--;
    columns.forEach(c=>c.values.length = numRows);
    renderSheet();
    scheduleAutosave();
  }
}

function refreshColumnSelectors(){
  const xSel = document.getElementById('xColSelect');
  const statSel = document.getElementById('statColSelect');
  const yList = document.getElementById('yColChecklist');
  const errSel = document.getElementById('errColSelect');
  const zSel = document.getElementById('zColSelect');
  const colorBySel = document.getElementById('colorByColSelect');
  const prevX = xSel.value, prevStat = statSel.value, prevErr = errSel.value, prevZ = zSel.value, prevColorBy = colorBySel.value;
  const hadCheckboxesBefore = yList.querySelectorAll('.ycheck').length > 0;
  const prevYChecked = new Set([...yList.querySelectorAll('.ycheck:checked')].map(cb=>cb.value));
  const prevAxis2 = window._axis2Cols || new Set();
  xSel.innerHTML = ''; statSel.innerHTML = ''; yList.innerHTML=''; errSel.innerHTML=''; zSel.innerHTML='';
  colorBySel.innerHTML = '<option value="">(none — one color per series)</option>';

  const pairing = psColumnPairing(columns);
  const mxCheck = document.getElementById('multiXPairCheck');
  const multiXExists = columns.filter(c=>c && c.type==='X').length >= 2;
  if(mxCheck && graphs[activeGraphIdx] && graphs[activeGraphIdx].multiXPair === undefined){
    mxCheck.checked = multiXExists;
  }
  let optHtml = '', yHtml = '';
  columns.forEach((c,ci)=>{
    const pr = pairing[ci];
    const label = `${psEsc(c.name)} — ${psEsc(c.longName)}`;
    optHtml += `<option value="${ci}">${label}</option>`;
    const checked = hadCheckboxesBefore ? prevYChecked.has(String(ci)) : c.type==='Y';
    const onAxis2 = prevAxis2.has(ci);
    const pairHint = (c.type==='Y' && pr.xIdx>=0 && columns[pr.xIdx] && multiXExists) ? `<span class="ps-pair-tag" title="Paired with ${psEsc(columns[pr.xIdx].name)}">←${psEsc(columns[pr.xIdx].name)}</span>` : '';
    const yErrCi = c.type==='Y' ? psPairedErrForCol(ci,'yEr') : -1;
    const errHint = yErrCi>=0 ? `<span class="ps-pair-tag" title="Linked yEr±: ${psEsc(columns[yErrCi].name)}">±${psEsc(columns[yErrCi].name)}</span>` : '';
    yHtml += `<label><input type="checkbox" class="ycheck" value="${ci}" ${checked?'checked':''}> ${label}${pairHint}${errHint}
      <span class="axisToggle ${onAxis2?'on':''}" data-ci="${ci}" title="Plot this series on a secondary Y axis">2nd axis</span></label>`;
  });
  [xSel, statSel, errSel, zSel].forEach(el=>{ el.innerHTML = optHtml; });
  colorBySel.insertAdjacentHTML('beforeend', optHtml);
  yList.innerHTML = yHtml;
  const xDefault = columns.findIndex(c=>c.type==='X');
  xSel.value = (prevX!=='' && columns[+prevX]) ? prevX : (xDefault>=0 ? xDefault : 0);
  if(prevStat && columns[+prevStat] && statSel._psPicked) statSel.value = prevStat;
  else if(columns.length) statSel.value = String(psDefaultCol()); /* a Y column, not time */
  if(prevErr && columns[+prevErr]) errSel.value = prevErr;
  if(prevColorBy && columns[+prevColorBy]) colorBySel.value = prevColorBy;
  if(prevZ && columns[+prevZ]) zSel.value = prevZ;
  else{
    const zDefault = columns.findIndex(c=>c.type==='Y');
    if(zDefault>=0) zSel.value = zDefault;
  }
  yList.querySelectorAll('.axisToggle').forEach(chip=>{
    chip.addEventListener('click', e=>{
      e.preventDefault(); e.stopPropagation();
      const ci = +chip.dataset.ci;
      if(!window._axis2Cols) window._axis2Cols = new Set();
      if(window._axis2Cols.has(ci)) window._axis2Cols.delete(ci); else window._axis2Cols.add(ci);
      chip.classList.toggle('on');
      if(chart) plotGraph();
    });
  });
}

function getSelectedYCols(){
  return [...document.querySelectorAll('.ycheck:checked')].map(cb=>+cb.value);
}
function axisLabel(inputId, fallback){
  const v = document.getElementById(inputId).value.trim();
  return v || fallback;
}
/* several series on one axis: name them all, or fall back to their shared unit, instead of using just the first name */
function psAutoYLabel(cis){
  const cs = cis.map(ci=>columns[ci]).filter(Boolean), names = cs.map(c=>c.longName||c.name);
  if(cs.length < 2) return names[0] || '';
  const units = [...new Set(cs.map(c=>(c.units||'').trim()))];
  if(units.length === 1 && units[0]) return units[0];
  return cs.length <= 3 && names.join(', ').length <= 48 ? names.join(', ') : 'Value';
}
function updateAxisPlaceholders(){
  const yCi = getSelectedYCols()[0];
  const xCi = getXColForY(yCi);
  const zCi = +document.getElementById('zColSelect').value;
  const xIn = document.getElementById('xAxisLabelInput'), yIn = document.getElementById('yAxisLabelInput'), zIn = document.getElementById('zAxisLabelInput');
  if(xIn) xIn.placeholder = columns[xCi] ? '(auto: '+columns[xCi].longName+')' : '(auto)';
  if(yIn) yIn.placeholder = (yCi!==undefined && columns[yCi]) ? '(auto: '+columns[yCi].longName+')' : '(auto)';
  if(zIn) zIn.placeholder = columns[zCi] ? '(auto: '+columns[zCi].longName+')' : '(auto)';
}

/* ===== Step 8 Date-Time Parsing, Cross-Sheet, Vector & Formula Engine ===== */
const _PS_MONTH_MAP = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
function psParseDateTime(v){
  if(v === null || v === undefined || v === '') return null;
  if(v instanceof Date){
    const ms = v.getTime();
    return isFinite(ms) ? { ms, kind: (ms % 86400000 === 0 ? 'date' : 'datetime'), raw: v.toISOString() } : null;
  }
  const s = String(v).trim();
  if(!s || /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return null;
  // 1. ISO date/datetime: YYYY-MM-DD[T hh:mm[:ss[.sss]] [AM|PM] [Z|+-hh:mm]]
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?\s*(AM|PM)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i);
  if(m){
    const y = +m[1], mo = +m[2], d = +m[3];
    if(mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let hh = m[4] !== undefined ? +m[4] : 0, mm = m[5] !== undefined ? +m[5] : 0, ss = m[6] !== undefined ? +m[6] : 0;
    const msPart = m[7] ? Math.round(('0.' + m[7]) * 1000) : 0;
    const ap = m[8] ? m[8].toUpperCase() : '', tz = m[9] || '';
    if(ap === 'PM' && hh < 12) hh += 12;
    else if(ap === 'AM' && hh === 12) hh = 0;
    if(hh > 23 || mm > 59 || ss > 59) return null;
    const chk = new Date(Date.UTC(y, mo - 1, d, hh, mm, ss, msPart));
    if(chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
    let ms = chk.getTime();
    if(tz && tz.toUpperCase() !== 'Z'){
      const tzm = tz.match(/^([+-])(\d{2}):?(\d{2})$/);
      if(tzm){ const off = ((+tzm[2]) * 60 + (+tzm[3])) * 60000; ms += (tzm[1] === '+' ? -off : off); }
    }
    return { ms, kind: m[4] !== undefined ? 'datetime' : 'date', raw: s };
  }
  // 2. Slash US/calendar: MM/DD/YYYY [HH:MM[:SS] [AM|PM]]
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?\s*(AM|PM)?)?$/i);
  if(m){
    const mo = +m[1], d = +m[2], y = +m[3];
    if(mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let hh = m[4] !== undefined ? +m[4] : 0, mm = m[5] !== undefined ? +m[5] : 0, ss = m[6] !== undefined ? +m[6] : 0;
    const msPart = m[7] ? Math.round(('0.' + m[7]) * 1000) : 0;
    const ap = m[8] ? m[8].toUpperCase() : '';
    if(ap === 'PM' && hh < 12) hh += 12;
    else if(ap === 'AM' && hh === 12) hh = 0;
    if(hh > 23 || mm > 59 || ss > 59) return null;
    const chk = new Date(Date.UTC(y, mo - 1, d, hh, mm, ss, msPart));
    if(chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
    return { ms: chk.getTime(), kind: m[4] !== undefined ? 'datetime' : 'date', raw: s };
  }
  // 3. Named month: "28-Nov-2026" or "Nov 28, 2026 [HH:MM[:SS]]"
  m = s.match(/^(\d{1,2})[-\s]+([A-Za-z]{3})[A-Za-z]*[-\s]+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/i)
   || s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/i);
  if(m){
    const isDayFirst = /^\d+$/.test(m[1]);
    const d = +(isDayFirst ? m[1] : m[2]), moStr = (isDayFirst ? m[2] : m[1]).toLowerCase(), y = +m[3];
    const moIdx = _PS_MONTH_MAP[moStr];
    if(moIdx === undefined || d < 1 || d > 31) return null;
    const hh = m[4] !== undefined ? +m[4] : 0, mm = m[5] !== undefined ? +m[5] : 0, ss = m[6] !== undefined ? +m[6] : 0;
    if(hh > 23 || mm > 59 || ss > 59) return null;
    const chk = new Date(Date.UTC(y, moIdx, d, hh, mm, ss));
    if(chk.getUTCFullYear() !== y || chk.getUTCMonth() !== moIdx || chk.getUTCDate() !== d) return null;
    return { ms: chk.getTime(), kind: m[4] !== undefined ? 'datetime' : 'date', raw: s };
  }
  // 4. Time / duration: HH:MM[:SS[.sss]] [AM|PM]
  m = s.match(/^(\d{1,3}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?\s*(AM|PM)?$/i);
  if(m){
    let hh = +m[1]; const mm = +m[2], ss = m[3] !== undefined ? +m[3] : 0;
    const msPart = m[4] ? Math.round(('0.' + m[4]) * 1000) : 0;
    const ap = m[5] ? m[5].toUpperCase() : '';
    if(ap && (hh < 1 || hh > 12)) return null;
    if(ap === 'PM' && hh < 12) hh += 12;
    else if(ap === 'AM' && hh === 12) hh = 0;
    if(mm > 59 || ss > 59) return null;
    return { ms: ((hh * 3600 + mm * 60 + ss) * 1000) + msPart, kind: 'time', raw: s };
  }
  return null;
}
function psFormatDateTime(ms, fmt, kindHint){
  if(!isFinite(ms)) return '';
  const pad = (n, w) => String(Math.floor(Math.abs(n))).padStart(w || 2, '0');
  const d = new Date(ms);
  const Y = d.getUTCFullYear(), M = d.getUTCMonth() + 1, D = d.getUTCDate();
  const h = d.getUTCHours(), mi = d.getUTCMinutes(), sc = d.getUTCSeconds(), mms = d.getUTCMilliseconds();
  const monNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  if(!fmt){
    if(kindHint === 'time' || (ms >= 0 && ms < 86400000 && ms !== 0)){
      const totH = Math.floor(ms / 3600000);
      return pad(totH) + ':' + pad(mi) + ':' + pad(sc);
    }
    const base = Y + '-' + pad(M) + '-' + pad(D);
    return (h === 0 && mi === 0 && sc === 0 && mms === 0 && kindHint !== 'datetime') ? base : (base + ' ' + pad(h) + ':' + pad(mi) + ':' + pad(sc));
  }
  return String(fmt).replace(/(YYYY|YY|MMM|DD|HH|ss|SSS|:MM|mm|MM)/g, tok => {
    switch(tok){
      case 'YYYY': return String(Y);
      case 'YY': return pad(Y % 100);
      case 'MMM': return monNames[M - 1];
      case 'MM': return pad(M);
      case ':MM': return ':' + pad(mi);
      case 'mm': return pad(mi);
      case 'DD': return pad(D);
      case 'HH': return pad(h);
      case 'ss': return pad(sc);
      case 'SSS': return pad(mms, 3);
      default: return tok;
    }
  });
}
function psParseCellNumeric(v){
  if(v === '' || v === undefined || v === null) return NaN;
  const s = String(v).trim();
  if(!s) return NaN;
  if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return Number(s);
  const dt = psParseDateTime(s);
  if(dt) return dt.ms / 1000;
  const x = parseFloat(s);
  return isNaN(x) ? NaN : x;
}
function psParseCellForSpark(v){
  if(v === '' || v === undefined || v === null) return null;
  const s = String(v).trim();
  if(!s) return null;
  if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)){
    const n = Number(s);
    return isFinite(n) ? { val: n, isDate: false, raw: s } : null;
  }
  const dt = psParseDateTime(s);
  if(dt) return { val: dt.ms / 1000, isDate: true, kind: dt.kind, ms: dt.ms, raw: s };
  const x = parseFloat(s);
  return isFinite(x) ? { val: x, isDate: false, raw: s } : null;
}
function _psToDateObj(x){
  if(x === null || x === undefined || x === '') return null;
  if(typeof x === 'string'){
    const s = x.trim();
    const dt = psParseDateTime(s);
    if(dt) return dt;
    if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)){
      const ms = Number(s) * 1000;
      return isFinite(ms) ? { ms, kind: (ms % 86400000 === 0 ? 'date' : 'datetime'), raw: s } : null;
    }
    return null;
  }
  if(typeof x === 'number' && isFinite(x)){
    const ms = x * 1000;
    const kind = (ms >= 0 && ms < 86400000 && ms !== 0) ? 'time' : (ms % 86400000 === 0 ? 'date' : 'datetime');
    return { ms, kind, raw: String(x) };
  }
  if(x instanceof Date){
    const ms = x.getTime();
    return isFinite(ms) ? { ms, kind: 'datetime', raw: x.toISOString() } : null;
  }
  return null;
}
function _psUnitFactorMs(unit){
  const u = String(unit || 'd').toLowerCase().trim();
  if(u === 'ms' || u === 'millisecond' || u === 'milliseconds') return 1;
  if(u === 's' || u === 'sec' || u === 'secs' || u === 'second' || u === 'seconds') return 1000;
  if(u === 'm' || u === 'min' || u === 'mins' || u === 'minute' || u === 'minutes') return 60000;
  if(u === 'h' || u === 'hr' || u === 'hrs' || u === 'hour' || u === 'hours') return 3600000;
  if(u === 'w' || u === 'wk' || u === 'wks' || u === 'week' || u === 'weeks') return 7 * 86400000;
  return 86400000; // default: days
}
window.psParseDateTime = psParseDateTime;
window.psFormatDateTime = psFormatDateTime;
window.psParseCellNumeric = psParseCellNumeric;
window.psParseCellForSpark = psParseCellForSpark;

const PSF_FUNCS = {
  sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan, atan2:Math.atan2,
  sinh:Math.sinh, cosh:Math.cosh, tanh:Math.tanh, exp:Math.exp, ln:Math.log, log:Math.log10, log10:Math.log10, log2:Math.log2,
  sqrt:Math.sqrt, cbrt:Math.cbrt, abs:Math.abs, pow:Math.pow, floor:Math.floor, ceil:Math.ceil, trunc:Math.trunc,
  sign:Math.sign, min:Math.min, max:Math.max, hypot:Math.hypot,
  round:(x,d)=>{ if(d===undefined) return Math.round(x); const f=Math.pow(10,d); return Math.round(x*f)/f; },
  rand:()=>Math.random(), randn:()=>{ let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); },
  fact:x=>{ if(x<0||x!==Math.floor(x)||x>170) return NaN; let r=1; for(let k=2;k<=x;k++) r*=k; return r; },
  erf:x=>{ const ax=Math.abs(x); let y; if(ax<3){ let term=ax, sum=ax; for(let k=1;k<80;k++){ term*=-ax*ax/k; sum+=term/(2*k+1); } y=2/Math.sqrt(Math.PI)*sum; } else { y=1-Math.exp(-ax*ax)/(ax*Math.sqrt(Math.PI))*(1-1/(2*ax*ax)); } return x<0?-y:y; },
  clamp:(x,a,b)=>Math.min(Math.max(x,a),b),
  _lin:(i,n,a,b)=> (n<=1 ? a : a + (b-a)*(i-1)/(n-1)),
  _seq:(i,start,step)=> (start + (i-1)*(step===undefined?1:step)),
  mod:(a,b)=>((a%b)+b)%b, sind:x=>Math.sin(x*Math.PI/180), cosd:x=>Math.cos(x*Math.PI/180), tand:x=>Math.tan(x*Math.PI/180),
  deg:x=>x*180/Math.PI, rad:x=>x*Math.PI/180, sq:x=>x*x, inv:x=>1/x, 'if':(c,a,b)=>c?a:b,
  coalesce:function(){
    for(let i=0;i<arguments.length;i++){
      const x=arguments[i];
      if(x===null || x===undefined || x==='' || (typeof x==='number' && isNaN(x))) continue;
      if(typeof x==='string'){
        const t=x.trim(); if(!t) continue;
        const n=psParseCellNumeric(t);
        if(isFinite(n) && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(t)) return n;
        return x;
      }
      return x;
    }
    return NaN;
  },
  ifnull:function(a,b){ return PSF_FUNCS.coalesce(a,b); },
  isnan:x=> (x===null || x===undefined || x==='' || (typeof x==='number' && isNaN(x))) ? 1 : 0,
  isempty:x=> (x===null || x===undefined || String(x).trim()==='' || (typeof x==='number' && isNaN(x))) ? 1 : 0,
  _streq:(a,b)=> String(a==null?'':a).trim() === String(b==null?'':b).trim(),
  streq:(a,b)=> PSF_FUNCS._streq(a,b) ? 1 : 0,
  contains:(a,b)=> String(a==null?'':a).toLowerCase().includes(String(b==null?'':b).toLowerCase()) ? 1 : 0,
  upper:s=> String(s==null?'':s).toUpperCase(),
  lower:s=> String(s==null?'':s).toLowerCase(),
  trim:s=> String(s==null?'':s).trim(),
  len:s=> (s===null||s===undefined) ? 0 : String(s).length,
  concat:function(){ let out=''; for(let i=0;i<arguments.length;i++){ const v=arguments[i]; out += (v===null||v===undefined||(typeof v==='number'&&isNaN(v))) ? '' : String(v); } return out; },
  date:(y,m,d)=>{ const chk=new Date(Date.UTC(Math.floor(y), Math.floor(m)-1, Math.floor(d))); return isNaN(chk.getTime()) ? '' : psFormatDateTime(chk.getTime(), null, 'date'); },
  datetime:function(){
    if(arguments.length === 1){
      const dt = _psToDateObj(arguments[0]);
      return dt ? psFormatDateTime(dt.ms, null, dt.kind) : '';
    }
    const [y,m=1,d=1,hh=0,mi=0,ss=0] = arguments;
    const chk = new Date(Date.UTC(Math.floor(y), Math.floor(m)-1, Math.floor(d), Math.floor(hh), Math.floor(mi), Math.floor(ss)));
    return isNaN(chk.getTime()) ? '' : psFormatDateTime(chk.getTime(), null, 'datetime');
  },
  today:()=>{ const now=new Date(); return psFormatDateTime(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()), null, 'date'); },
  now:()=> psFormatDateTime(Date.now(), null, 'datetime'),
  epoch:x=>{ const dt=_psToDateObj(x); return dt ? dt.ms / 1000 : NaN; },
  epochms:x=>{ const dt=_psToDateObj(x); return dt ? dt.ms : NaN; },
  datevalue:x=>{ const dt=_psToDateObj(x); return dt ? dt.ms / 86400000 : NaN; },
  datediff:(a,b,unit)=>{ const da=_psToDateObj(a), db=_psToDateObj(b); if(!da||!db) return NaN; return (da.ms - db.ms) / _psUnitFactorMs(unit); },
  dateadd:(x,amt,unit)=>{
    const dt = _psToDateObj(x); if(!dt || !isFinite(+amt)) return '';
    const u = String(unit||'d').toLowerCase().trim();
    if(u === 'mo' || u === 'mon' || u === 'month' || u === 'months'){
      const d = new Date(dt.ms); d.setUTCMonth(d.getUTCMonth() + Math.round(+amt));
      return psFormatDateTime(d.getTime(), null, dt.kind);
    }
    if(u === 'y' || u === 'yr' || u === 'yrs' || u === 'year' || u === 'years'){
      const d = new Date(dt.ms); d.setUTCFullYear(d.getUTCFullYear() + Math.round(+amt));
      return psFormatDateTime(d.getTime(), null, dt.kind);
    }
    return psFormatDateTime(dt.ms + (+amt) * _psUnitFactorMs(u), null, dt.kind);
  },
  datefmt:(x,fmt)=>{ const dt=_psToDateObj(x); return dt ? psFormatDateTime(dt.ms, fmt || null, dt.kind) : ''; },
  year:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCFullYear() : NaN; },
  month:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCMonth() + 1 : NaN; },
  day:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCDate() : NaN; },
  hour:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCHours() : NaN; },
  minute:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCMinutes() : NaN; },
  second:x=>{ const dt=_psToDateObj(x); return dt ? new Date(dt.ms).getUTCSeconds() : NaN; },
  weekday:x=>{ const dt=_psToDateObj(x); if(!dt) return NaN; const w=new Date(dt.ms).getUTCDay(); return w===0?7:w; },
  dayofyear:x=>{ const dt=_psToDateObj(x); if(!dt) return NaN; const d=new Date(dt.ms); const s0=Date.UTC(d.getUTCFullYear(),0,1); return Math.floor((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-s0)/86400000)+1; }
};

function _psSheetCols(si){
  if(si === activeSheetIdx || !sheets[si]) return columns;
  return sheets[si].columns || [];
}
function _psResolveSheet(shName){
  const clean = String(shName || '').trim().replace(/^(['"])(.*)\1$/, '$2');
  if(!Array.isArray(sheets)) return -1;
  let si = sheets.findIndex(s => s && s.name === clean);
  if(si < 0) si = sheets.findIndex(s => s && String(s.name || '').toLowerCase() === clean.toLowerCase());
  return si;
}
function _psResolveColIn(colList, rawRef){
  const clean = String(rawRef || '').trim().replace(/^(['"])(.*)\1$/, '$2');
  let k = colList.findIndex(c => c && c.name === clean);
  if(k < 0) k = colList.findIndex(c => c && String(c.name || '').toLowerCase() === clean.toLowerCase());
  if(k < 0) k = colList.findIndex(c => c && c.longName && c.longName === clean);
  if(k < 0) k = colList.findIndex(c => c && c.longName && c.longName.toLowerCase() === clean.toLowerCase());
  if(k < 0 && /^\d+$/.test(clean)){ const n1 = Number(clean) - 1; if(n1 >= 0 && n1 < colList.length) k = n1; }
  return k;
}

function psfCompile(text, defaultCi){
  let t = String(text==null?'':text).trim();
  if(!t) throw new Error('Type an equation, e.g.  C = A + B   or   D = Sheet1!B * 2');
  const names = columns.map(c=>c.name);
  const resolveColRef = ref => _psResolveColIn(columns, ref);
  let newName = null;
  let ci = (defaultCi!==undefined && defaultCi>=0 && columns[defaultCi]) ? defaultCi : -1;
  const badCrossLhs = t.match(/^(['"][^'"]+['"]|[A-Za-z_][A-Za-z0-9_.-]*)\s*!\s*([^=]+?)\s*=(?!=)/);
  if(badCrossLhs && !/^=/.test(t)){
    throw new Error("Switch to sheet '" + badCrossLhs[1].replace(/^['"]|['"]$/g,'') + "' to write into it (cross-sheet refs work on the right side of '=').");
  }
  const lhsColM = t.match(/^col\s*\(\s*([^)]+)\s*\)\s*=(?!=)\s*([\s\S]*)$/i);
  if(lhsColM){
    const rawTarget = lhsColM[1].trim().replace(/^(['"])(.*)\1$/, '$2');
    const k = resolveColRef(rawTarget);
    if(k < 0){
      if(/^[A-Za-z][A-Za-z0-9]{0,5}$/.test(rawTarget) && !Object.prototype.hasOwnProperty.call(PSF_FUNCS, rawTarget.toLowerCase()) && !['pi','e','i','n','row'].includes(rawTarget)){ newName = rawTarget; ci = -2; }
      else throw new Error("Unknown target column in Col(" + rawTarget + "). Existing: " + names.join(', '));
    } else ci = k;
    t = lhsColM[2].trim();
  } else {
    const m = t.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*([\s\S]*)$/);
    if(m){
      let k = names.indexOf(m[1]); if(k<0) k = names.findIndex(x=>x.toLowerCase()===m[1].toLowerCase());
      if(k<0){ if(/^[A-Za-z][A-Za-z0-9]{0,5}$/.test(m[1]) && !Object.prototype.hasOwnProperty.call(PSF_FUNCS, m[1].toLowerCase()) && !['pi','e','i','n','row'].includes(m[1])){ newName = m[1]; ci = -2; }
              else throw new Error("'"+m[1]+"' can't be used as a column name. Existing: "+names.join(', ')); }
      else ci = k;
      t = m[2].trim();
    } else if(t[0]==='='){ t = t.slice(1).trim(); }
  }
  if(ci===-1) throw new Error('Select a column first, or start with the target:  C = A + B');
  if(!t) throw new Error('Nothing after "=" — write the equation, e.g.  C = A + B');
  const exprOrig = t;

  const XREFS = [];
  const pushXRef = (si, colIdxFound) => {
    const existing = XREFS.findIndex(x => x.si === si && x.k === colIdxFound);
    if(existing >= 0) return '$X' + existing + '$';
    XREFS.push({ si, k: colIdxFound });
    return '$X' + (XREFS.length - 1) + '$';
  };

  // Resolve quoted & unquoted cross-sheet refs BEFORE string protection so 'Sheet 2'!Col("Long") works seamlessly
  t = t.replace(/'([^']+)'\s*!\s*col\s*\(\s*([^)]+?)\s*\)/gi, (_, shN, colSpec)=>{
    const si = _psResolveSheet(shN);
    if(si < 0) throw new Error("Unknown worksheet '" + shN + "'. Available: " + sheets.map(s=>s.name).join(', '));
    const colsS = _psSheetCols(si);
    const k = _psResolveColIn(colsS, colSpec);
    if(k < 0) throw new Error("Unknown column '" + colSpec.trim() + "' on sheet '" + sheets[si].name + "'.");
    return pushXRef(si, k);
  });
  t = t.replace(/'([^']+)'\s*!\s*([A-Za-z_][A-Za-z0-9_]*)/g, (_, shN, colSpec)=>{
    const si = _psResolveSheet(shN);
    if(si < 0) throw new Error("Unknown worksheet '" + shN + "'. Available: " + sheets.map(s=>s.name).join(', '));
    const colsS = _psSheetCols(si);
    const k = _psResolveColIn(colsS, colSpec);
    if(k < 0) throw new Error("Unknown column '" + colSpec + "' on sheet '" + sheets[si].name + "'.");
    return pushXRef(si, k);
  });
  t = t.replace(/\b([A-Za-z_][A-Za-z0-9_.-]*)\s*!\s*col\s*\(\s*([^)]+?)\s*\)/gi, (_, shN, colSpec)=>{
    const si = _psResolveSheet(shN);
    if(si < 0) throw new Error("Unknown worksheet '" + shN + "'. Available: " + sheets.map(s=>s.name).join(', '));
    const colsS = _psSheetCols(si);
    const k = _psResolveColIn(colsS, colSpec);
    if(k < 0) throw new Error("Unknown column '" + colSpec.trim() + "' on sheet '" + sheets[si].name + "'.");
    return pushXRef(si, k);
  });
  t = t.replace(/\b([A-Za-z_][A-Za-z0-9_.-]*)\s*!\s*(?!=)([A-Za-z_][A-Za-z0-9_]*)/g, (_, shN, colSpec)=>{
    const si = _psResolveSheet(shN);
    if(si < 0) throw new Error("Unknown worksheet '" + shN + "'. Available: " + sheets.map(s=>s.name).join(', '));
    const colsS = _psSheetCols(si);
    const k = _psResolveColIn(colsS, colSpec);
    if(k < 0) throw new Error("Unknown column '" + colSpec + "' on sheet '" + sheets[si].name + "'.");
    return pushXRef(si, k);
  });

  // Normalize local Col(...) references to $X...$ tokens on active sheet (handles spaces/special chars in Long Names)
  t = t.replace(/\bcol\s*\(\s*([^)]+?)\s*\)/gi, (_, inner)=>{
    const k = resolveColRef(inner);
    if(k < 0) throw new Error("Unknown column in Col(" + inner.trim() + "). Existing: " + names.join(', '));
    return pushXRef(activeSheetIdx, k);
  });

  // Protect remaining double-quoted or single-quoted string literals ("days", "YYYY-MM-DD", 'High')
  const STRS = [];
  t = t.replace(/"((?:\\.|[^"\\])*)"/g, (_, body)=>{
    STRS.push(body.replace(/\\(.)/g, '$1'));
    return '$S' + (STRS.length - 1) + '$';
  });
  t = t.replace(/'((?:\\.|[^'\\])*)'/g, (_, body)=>{
    STRS.push(body.replace(/\\(.)/g, '$1'));
    return '$S' + (STRS.length - 1) + '$';
  });

  // Support linspace(a,b) and seq(start, step) generators
  t = t.replace(/\blinspace\s*\(/gi, '_lin(i,n,').replace(/\bseq\s*\(/gi, '_seq(i,');

  const used = new Set();       // dependencies on active sheet (for live recalc cycle avoidance + row extent)
  const strictUsed = new Set(); // active-sheet columns that require finite value on current row r
  const crossUsed = [];         // { si, k, strict }
  const addCross = (si, k, strict) => {
    let f = crossUsed.find(x => x.si === si && x.k === k);
    if(!f){ f = { si, k, strict: !!strict }; crossUsed.push(f); }
    else if(strict) f.strict = true;
    if(si === activeSheetIdx){
      used.add(k);
      if(strict) strictUsed.add(k);
    }
  };

  const G = [];
  const ROWWISE = ['cumsum','cumprod','cummin','cummax','diff','diff2','pctchange','pctchg','rank','zscore','normalize','movavg','sma','rollmean','rollsum','rollstd','rollmin','rollmax','rollmedian','lag','lead','ema','interp'];
  const colIdx = id => { let k = names.indexOf(id); if(k>=0) return k; return names.findIndex(x=>x.toLowerCase()===id.toLowerCase()); };
  const resolveTokenToSiK = tok => {
    if(/^\$X\d+\$$/.test(tok)) return XREFS[+tok.slice(2,-1)];
    const k = colIdx(tok);
    return k >= 0 ? { si: activeSheetIdx, k } : null;
  };

  // Two-column vector summaries: corr(A, B), cov(A, B), dot(A, B)
  t = t.replace(/\b(corr|cov|dot)\s*\(\s*(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)\s*,\s*(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)\s*\)/gi, (all, fn, id1, id2)=>{
    const r1 = resolveTokenToSiK(id1), r2 = resolveTokenToSiK(id2);
    if(!r1 || !r2) return all;
    G.push({ fn: fn.toLowerCase(), si: r1.si, k: r1.k, si2: r2.si, k2: r2.k });
    if(r1.si === activeSheetIdx) used.add(r1.k);
    if(r2.si === activeSheetIdx) used.add(r2.k);
    if(r1.si !== activeSheetIdx) addCross(r1.si, r1.k, false);
    if(r2.si !== activeSheetIdx) addCross(r2.si, r2.k, false);
    return '$G' + (G.length - 1) + '$';
  });

  // Single-column scalar / rowwise vector functions (with optional 1 or 2 trailing numeric args)
  t = t.replace(/\b(sum|mean|avg|average|median|std|stdev|var|count|min|max|first|last|iqr|mad|geomean|rms|cumsum|cumprod|cummin|cummax|diff|diff2|pctchange|pctchg|rank|zscore|normalize|movavg|sma|rollmean|rollsum|rollstd|rollmin|rollmax|rollmedian|lag|lead|ema|interp|percentile|quantile)\s*\(\s*(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)(?:\s*,\s*([-+]?\d*\.?\d+)(?:\s*,\s*([-+]?\d*\.?\d+))?)?\s*\)/gi, (all, fn, id, a1, a2)=>{
    const low = fn.toLowerCase();
    // Do NOT intercept scalar min(A, B) or min(A, 5) — only 1-arg min(A)/max(A) is whole-column
    if((low === 'min' || low === 'max') && a1 !== undefined) return all;
    const r = resolveTokenToSiK(id);
    if(!r) return all;
    G.push({ fn: low, si: r.si, k: r.k, arg: a1 !== undefined ? +a1 : undefined, arg2: a2 !== undefined ? +a2 : undefined });
    if(r.si === activeSheetIdx) used.add(r.k);
    else addCross(r.si, r.k, false);
    return '$G' + (G.length - 1) + '$';
  });

  // Soft-used sugar for raw equality col == "text" / col != "text" / isnan(col) / isempty(col) / coalesce(col, 0)
  const RREFS = [];
  const pushRRef = (si, k) => { RREFS.push({ si, k }); return '$R' + (RREFS.length - 1) + '$'; };

  t = t.replace(/(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)\s*(===?|!==?)\s*(\$S\d+\$)/g, (all, colTok, op, strTok)=>{
    const r = resolveTokenToSiK(colTok);
    if(!r) return all;
    addCross(r.si, r.k, false);
    const eqExpr = '_streq(' + pushRRef(r.si, r.k) + ',' + strTok + ')';
    return op[0] === '!' ? '(!' + eqExpr + ')' : eqExpr;
  });
  t = t.replace(/(\$S\d+\$)\s*(===?|!==?)\s*(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)/g, (all, strTok, op, colTok)=>{
    const r = resolveTokenToSiK(colTok);
    if(!r) return all;
    addCross(r.si, r.k, false);
    const eqExpr = '_streq(' + pushRRef(r.si, r.k) + ',' + strTok + ')';
    return op[0] === '!' ? '(!' + eqExpr + ')' : eqExpr;
  });
  // Keep raw strings available inside missing-checks & string helpers when passing column tokens
  t = t.replace(/\b(coalesce|ifnull|isnan|isempty)\s*\(\s*(\$X\d+\$|[A-Za-z_][A-Za-z0-9_]*)(?=[,\)])/gi, (all, fn, colTok)=>{
    const r = resolveTokenToSiK(colTok);
    if(!r) return all;
    addCross(r.si, r.k, false);
    return fn.toLowerCase() + '(' + pushRRef(r.si, r.k);
  });
  t = t.replace(/\b(streq|contains|upper|lower|trim|len|concat)\s*\(([^()]+)\)/gi, (all, fn, innerArgs)=>{
    const rewritten = innerArgs.replace(/(\$[SGR]\d+\$|\$X\d+\$|\b[A-Za-z_][A-Za-z0-9_]*\b)/g, tok=>{
      if(/^\$[SGR]\d+\$$/.test(tok)) return tok;
      if(tok === 'i' || tok === 'n' || tok === 'pi' || tok === 'e') return tok;
      const r = resolveTokenToSiK(tok);
      if(!r) return tok;
      addCross(r.si, r.k, false);
      return pushRRef(r.si, r.k);
    });
    return fn.toLowerCase() + '(' + rewritten + ')';
  });

  const re = /(\$G\d+\$)|(\$X\d+\$)|(\$S\d+\$)|(\$R\d+\$)|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(\[)|(\])|(\^)|(\s+)|([+\-*\/%(),<>=!&|?:.])|([\s\S])/g;
  let out = '', mm;
  const stack = [];
  const nextNonSpace = pos => { while(pos<t.length && /\s/.test(t[pos])) pos++; return t[pos]; };
  while((mm = re.exec(t))){
    if(mm[1] !== undefined){
      const gi = +mm[1].slice(2, -1), g = G[gi];
      out += ROWWISE.includes(g.fn) ? ('GV[' + gi + '][i-1]') : ('GV[' + gi + ']');
    } else if(mm[2] !== undefined){
      const xi = +mm[2].slice(2, -1), xr = XREFS[xi], nx = nextNonSpace(re.lastIndex);
      if(nx === '['){
        addCross(xr.si, xr.k, false);
        out += '$xc(' + xr.si + ',' + xr.k + ',(';
        stack.push('c');
        re.lastIndex = t.indexOf('[', mm.index) + 1;
        continue;
      }
      addCross(xr.si, xr.k, true);
      out += (xr.si === activeSheetIdx ? ('V[' + xr.k + ']') : ('$xv(' + xr.si + ',' + xr.k + ')'));
    } else if(mm[3] !== undefined){
      const siStr = +mm[3].slice(2, -1);
      out += JSON.stringify(STRS[siStr]);
    } else if(mm[4] !== undefined){
      const rr = RREFS[+mm[4].slice(2, -1)];
      out += '$R(' + rr.si + ',' + rr.k + ')';
    } else if(mm[5] !== undefined){
      out += mm[5];
    } else if(mm[6] !== undefined){
      const id = mm[6], low = id.toLowerCase(), nx = nextNonSpace(re.lastIndex);
      const exact = names.indexOf(id);
      if(nx === '['){
        const k = colIdx(id);
        if(k < 0) throw new Error("Unknown column '" + id + "' before [ ].");
        used.add(k);
        out += '$c(' + k + ',(';
        stack.push('c');
        re.lastIndex = t.indexOf('[', mm.index) + 1;
        continue;
      }
      if(exact >= 0){ addCross(activeSheetIdx, exact, true); out += 'V[' + exact + ']'; }
      else if(nx === '(' && Object.prototype.hasOwnProperty.call(PSF_FUNCS, id)){ out += 'F.' + id; }
      else if(nx === '(' && Object.prototype.hasOwnProperty.call(PSF_FUNCS, low)){ out += 'F.' + low; }
      else if(low === 'pi'){ out += Math.PI; }
      else if(low === 'e'){ out += Math.E; }
      else if(id === 'i' || low === 'row'){ out += 'i'; }
      else if(id === 'n'){ out += 'n'; }
      else if(colIdx(id) >= 0){ const k = colIdx(id); addCross(activeSheetIdx, k, true); out += 'V[' + k + ']'; }
      else throw new Error("Unknown name '" + id + "'. Columns: " + names.join(', ') + ". Functions: sin exp ln sqrt lag diff movavg datediff year Sheet2!Col …");
    } else if(mm[7] !== undefined){
      throw new Error("[ ] can only follow a column name, e.g.  A[i-1] or Sheet2!B[i-1]");
    } else if(mm[8] !== undefined){
      if(!stack.length) throw new Error('Unmatched ]');
      stack.pop(); out += '))';
    } else if(mm[9] !== undefined){
      out += '**';
    } else if(mm[10] !== undefined){
      out += ' ';
    } else if(mm[11] !== undefined){
      out += mm[11];
    } else {
      throw new Error("Character '" + mm[12] + "' isn't allowed in an equation.");
    }
  }
  if(stack.length) throw new Error('Missing ] in equation');
  let fn;
  try{
    fn = new Function('V','i','n','F','$c','GV','$xv','$xc','$R','return (' + out + ');');
  } catch(e){
    let bal = 0; for(const ch of exprOrig){ if(ch === '(') bal++; else if(ch === ')') bal--; }
    if(bal > 0) throw new Error('Missing ")" — ' + bal + ' bracket' + (bal > 1 ? 's are' : ' is') + ' still open.');
    if(bal < 0) throw new Error('Extra ")" — brackets don\'t match.');
    if(/(^|[^\w)\]])\s*-\s*[\w.(]+\s*\^/.test(exprOrig)) throw new Error('Write (-A)^2 instead of -A^2.');
    throw new Error('The equation looks incomplete or has a typo near the end (' + e.message + ').');
  }
  return { ci, newName, expr: exprOrig, used: [...used], strictUsed: [...strictUsed], crossUsed, fn, G };
}

function psfEvaluate(comp, limit, range){
  const colLengths = [numRows, ...columns.map(c=>c.values.length)];
  (comp.G || []).forEach(g=>{
    const sc = _psSheetCols(g.si);
    if(sc[g.k]) colLengths.push(sc[g.k].values.length);
    if(g.si2 !== undefined && _psSheetCols(g.si2)[g.k2]) colLengths.push(_psSheetCols(g.si2)[g.k2].values.length);
  });
  (comp.crossUsed || []).forEach(cr=>{
    const sc = _psSheetCols(cr.si);
    if(sc[cr.k]) colLengths.push(sc[cr.k].values.length);
  });
  const rows = __psMax(colLengths);
  const total = limit ? Math.min(limit, rows) : rows;
  const num = psParseCellNumeric;
  const $R = (si, k, rIdx) => {
    const sc = _psSheetCols(si), c = sc && sc[k];
    if(!c || rIdx < 0 || rIdx >= c.values.length) return '';
    return c.values[rIdx] === undefined ? '' : c.values[rIdx];
  };
  const $c = (k, r) => { const c = columns[k]; return (c && r >= 1) ? num(c.values[r - 1]) : NaN; };
  const $xc = (si, k, r) => { const sc = _psSheetCols(si), c = sc && sc[k]; return (c && r >= 1) ? num(c.values[r - 1]) : NaN; };
  const $xv = (si, k, rIdx) => { const sc = _psSheetCols(si), c = sc && sc[k]; return (c && rIdx >= 0) ? num(c.values[rIdx]) : NaN; };

  const medOf = a => { const q = a.slice().sort((x,y)=>x-y), m = q.length; return m ? (m % 2 ? q[(m-1)/2] : (q[m/2-1]+q[m/2])/2) : NaN; };
  const pctOf = (sorted, p) => { const m = sorted.length; if(!m) return NaN; const pos = Math.min(Math.max(p,0),100)/100*(m-1), lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi]-sorted[lo])*(pos-lo); };
  const padVec = (si, k) => {
    const sc = _psSheetCols(si), raw = (sc && sc[k]) ? sc[k].values : [];
    const arr = new Array(rows);
    for(let r = 0; r < rows; r++) arr[r] = num(raw[r]);
    return arr;
  };

  const GV = (comp.G || []).map(g=>{
    const arr = padVec(g.si, g.k);
    const fin = arr.filter(x=>!isNaN(x)), n = fin.length;
    const sum = fin.reduce((a,b)=>a+b, 0), mn = n ? sum / n : NaN;
    const varr = n > 1 ? fin.reduce((a,b)=>a+(b-mn)*(b-mn), 0) / (n - 1) : NaN;
    if(g.fn === 'corr' || g.fn === 'cov' || g.fn === 'dot'){
      const arr2 = padVec(g.si2, g.k2);
      const px = [], py = [];
      for(let r = 0; r < rows; r++){ if(!isNaN(arr[r]) && !isNaN(arr2[r])){ px.push(arr[r]); py.push(arr2[r]); } }
      const m = px.length; if(!m) return NaN;
      if(g.fn === 'dot') return px.reduce((s,v,i)=>s + v * py[i], 0);
      if(m < 2) return NaN;
      const mx = px.reduce((a,b)=>a+b,0)/m, my = py.reduce((a,b)=>a+b,0)/m;
      let sxy = 0, sxx = 0, syy = 0;
      for(let i = 0; i < m; i++){ const dx = px[i]-mx, dy = py[i]-my; sxy += dx*dy; sxx += dx*dx; syy += dy*dy; }
      return g.fn === 'cov' ? sxy / (m - 1) : (sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN);
    }
    switch(g.fn){
      case 'sum': return sum;
      case 'mean': case 'avg': case 'average': return mn;
      case 'median': return medOf(fin);
      case 'std': case 'stdev': return Math.sqrt(varr);
      case 'var': return varr;
      case 'count': return n;
      case 'min': return n ? __psMin([...fin]) : NaN;
      case 'max': return n ? __psMax([...fin]) : NaN;
      case 'first': return n ? fin[0] : NaN;
      case 'last': return n ? fin[n-1] : NaN;
      case 'iqr': { if(n < 2) return NaN; const q = fin.slice().sort((a,b)=>a-b); return pctOf(q,75) - pctOf(q,25); }
      case 'mad': { if(!n) return NaN; const md = medOf(fin); return medOf(fin.map(x=>Math.abs(x-md))); }
      case 'geomean': { if(!n || fin.some(x=>x<=0)) return NaN; return Math.exp(fin.reduce((s,x)=>s+Math.log(x),0)/n); }
      case 'rms': return n ? Math.sqrt(fin.reduce((s,x)=>s+x*x,0)/n) : NaN;
      case 'percentile': case 'quantile': { const p = g.arg === undefined ? 50 : (g.fn === 'quantile' && g.arg <= 1 && g.arg >= 0 ? g.arg * 100 : g.arg); const q = fin.slice().sort((a,b)=>a-b); return pctOf(q, p); }
      case 'cumsum': { let a = 0; return arr.map(x=>isNaN(x)?NaN:(a+=x)); }
      case 'cumprod': { let a = 1; return arr.map(x=>isNaN(x)?NaN:(a*=x)); }
      case 'cummin': { let a = Infinity; return arr.map(x=>{ if(isNaN(x)) return NaN; if(x<a) a=x; return a; }); }
      case 'cummax': { let a = -Infinity; return arr.map(x=>{ if(isNaN(x)) return NaN; if(x>a) a=x; return a; }); }
      case 'diff': {
        const k = Math.max(1, Math.round(g.arg === undefined ? 1 : g.arg));
        return arr.map((x,r)=> (r - k < 0 || isNaN(x) || isNaN(arr[r-k])) ? NaN : (x - arr[r-k]));
      }
      case 'diff2': {
        return arr.map((x,r)=> (r < 2 || isNaN(x) || isNaN(arr[r-1]) || isNaN(arr[r-2])) ? NaN : (x - 2*arr[r-1] + arr[r-2]));
      }
      case 'pctchange': case 'pctchg': {
        const k = Math.max(1, Math.round(g.arg === undefined ? 1 : g.arg));
        return arr.map((x,r)=> (r - k < 0 || isNaN(x) || isNaN(arr[r-k]) || arr[r-k] === 0) ? NaN : ((x - arr[r-k]) / arr[r-k]) * 100);
      }
      case 'rank': {
        const desc = g.arg ? true : false;
        const q = fin.slice().sort((a,b)=>desc ? b-a : a-b);
        return arr.map(x=>isNaN(x)?NaN:q.indexOf(x)+1);
      }
      case 'zscore': { const sd = Math.sqrt(varr); return arr.map(x=>isNaN(x)?NaN:(x-mn)/sd); }
      case 'normalize': {
        if(!n) return arr.map(()=>NaN);
        const lo = __psMin([...fin]), hi = __psMax([...fin]), sp = hi - lo;
        const a0 = g.arg === undefined ? 0 : g.arg, b0 = g.arg2 === undefined ? 1 : g.arg2;
        return arr.map(x=>isNaN(x)?NaN:(sp===0 ? a0 : a0 + ((x-lo)/sp)*(b0-a0)));
      }
      case 'movavg': case 'sma': case 'rollmean': {
        const w = Math.max(1, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); return win.length ? win.reduce((a,b)=>a+b,0)/win.length : NaN; });
      }
      case 'rollsum': {
        const w = Math.max(1, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); return win.length ? win.reduce((a,b)=>a+b,0) : NaN; });
      }
      case 'rollstd': {
        const w = Math.max(2, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); if(win.length < 2) return NaN; const m=win.reduce((a,b)=>a+b,0)/win.length; return Math.sqrt(win.reduce((s,v)=>s+(v-m)*(v-m),0)/(win.length-1)); });
      }
      case 'rollmin': {
        const w = Math.max(1, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); return win.length ? __psMin(win) : NaN; });
      }
      case 'rollmax': {
        const w = Math.max(1, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); return win.length ? __psMax(win) : NaN; });
      }
      case 'rollmedian': {
        const w = Math.max(1, Math.round(g.arg === undefined ? 3 : g.arg));
        return arr.map((x,r)=>{ const win=arr.slice(Math.max(0,r-w+1),r+1).filter(v=>!isNaN(v)); return win.length ? medOf(win) : NaN; });
      }
      case 'ema': {
        const aRaw = g.arg === undefined ? 0.25 : g.arg;
        const alpha = aRaw > 1 ? 2 / (aRaw + 1) : Math.max(1e-6, Math.min(1, aRaw));
        let prev = NaN;
        return arr.map(x=>{
          if(isNaN(x)) return NaN;
          prev = isNaN(prev) ? x : (alpha * x + (1 - alpha) * prev);
          return prev;
        });
      }
      case 'interp': {
        const res = arr.slice();
        let prevIdx = -1;
        for(let r = 0; r < res.length; r++){
          if(!isNaN(res[r])){
            if(prevIdx >= 0 && r - prevIdx > 1){
              const y0 = res[prevIdx], y1 = res[r], gap = r - prevIdx;
              for(let j = 1; j < gap; j++) res[prevIdx + j] = y0 + (y1 - y0) * (j / gap);
            }
            prevIdx = r;
          }
        }
        return res;
      }
      case 'lag': {
        const k = Math.max(1, Math.round(g.arg === undefined ? 1 : g.arg));
        const fill = g.arg2 !== undefined ? g.arg2 : NaN;
        return arr.map((x,r)=> (r - k >= 0 && arr[r-k] !== undefined && !isNaN(arr[r-k])) ? arr[r-k] : fill);
      }
      case 'lead': {
        const k = Math.max(1, Math.round(g.arg === undefined ? 1 : g.arg));
        const fill = g.arg2 !== undefined ? g.arg2 : NaN;
        return arr.map((x,r)=> (r + k < arr.length && arr[r+k] !== undefined && !isNaN(arr[r+k])) ? arr[r+k] : fill);
      }
    }
    return NaN;
  });

  let lastData = rows;
  const allRefs = (comp.crossUsed || []);
  if(allRefs.length || comp.used.length){
    lastData = 0;
    for(let r = 0; r < rows; r++){
      const hasLocal = comp.used.some(k=> $R(activeSheetIdx, k, r) !== '' && String($R(activeSheetIdx, k, r)).trim() !== '');
      const hasCross = allRefs.some(cr=> $R(cr.si, cr.k, r) !== '' && String($R(cr.si, cr.k, r)).trim() !== '');
      if(hasLocal || hasCross) lastData = r + 1;
    }
  }
  const out = []; let errs = 0, blanks = 0, firstErr = -1;
  for(let r = 0; r < total; r++){
    if(range && (r + 1 < range[0] || r + 1 > range[1])){ out.push(undefined); continue; }
    const V = columns.map(c=>num(c.values[r]));
    const strictLocalFail = comp.strictUsed && comp.strictUsed.length && comp.strictUsed.some(k=>isNaN(V[k]));
    const strictCrossFail = (comp.crossUsed || []).some(cr => cr.strict && cr.si !== activeSheetIdx && isNaN($xv(cr.si, cr.k, r)));
    if(strictLocalFail || strictCrossFail){ out.push(''); if(r < lastData) blanks++; continue; }
    if((allRefs.length || comp.used.length) && r >= lastData){ out.push(''); continue; }
    let y;
    const rawLookup = (si, k) => $R(si, k, r);
    const xvLookup = (si, k) => $xv(si, k, r);
    try{ y = comp.fn(V, r + 1, rows, PSF_FUNCS, $c, GV, xvLookup, $xc, rawLookup); }catch(e){ y = NaN; }
    if(typeof y === 'boolean') y = y ? 1 : 0;
    if(typeof y === 'string'){ out.push(y); }
    else if(typeof y === 'number' && isFinite(y)){ out.push(Number(y.toPrecision(12))); }
    else { out.push(''); errs++; if(firstErr < 0) firstErr = r + 1; }
  }
  return { out, errs, blanks, firstErr, rows };
}

function psfMerge(c, out){ const old=c.values.slice(); const n=Math.max(old.length,out.length); const nv=[]; for(let r=0;r<n;r++){ nv.push(out[r]!==undefined ? out[r] : (old[r]===undefined?'':old[r])); } return nv; }
function psfHistory(add){
  try{
    let h = JSON.parse(localStorage.getItem('ps_fx_hist')||'[]'); if(!Array.isArray(h)) h=[];
    if(add){ h = [add].concat(h.filter(x=>x!==add)).slice(0,15); localStorage.setItem('ps_fx_hist', JSON.stringify(h)); }
    return h;
  }catch(e){ return []; }
}
function psfApply(text, defaultCi, live, range){
  const comp = psfCompile(text, defaultCi);
  if(range && !(range[0]>=1 && range[1]>=range[0])) throw new Error('Row range must be like 1 to 20.');
  const res = psfEvaluate(comp, 0, range||null);
  snapshotState();
  let created = false;
  if(comp.ci===-2){
    columns.push({name:comp.newName, longName:'Column '+comp.newName, type:'Y', values:new Array(numRows).fill('')});
    comp.ci = columns.length-1; created = true;
  }
  if(res.out.length > numRows){
    numRows = res.out.length;
    columns.forEach(col=>{ while(col.values.length < numRows) col.values.push(''); });
  }
  const c = columns[comp.ci];
  c.values = psfMerge(c, res.out);
  c.fx = comp.expr;
  c.fxRange = range||null;
  const random = /\brandn?\s*\(/i.test(comp.expr);
  c.fxLive = (live!==false) && !comp.used.includes(comp.ci) && !random;
  lastInputSig = null;
  psfHistory((created||comp.ci>=0 ? c.name : '')+' = '+comp.expr);
  renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
  return (created?'New column ':'Column ')+c.name+' = '+comp.expr+(range?'  (rows '+range[0]+'–'+range[1]+')':'')+'  →  '+res.out.filter(v=>v!==''&&v!==undefined).length+' values filled'
    + (res.errs?(', '+res.errs+' undefined (missing input or boundary; first at row '+res.firstErr+')'):'')
    + (res.blanks?(', '+res.blanks+' blank row(s) skipped'):'')
    + (c.fxLive?'  · live: updates when the data changes':(random?'  · random values: re-run to regenerate':''));
}

/* ---- live formulas: supports same-sheet AND cross-sheet reactive recalculation ---- */
let lastInputSig = null;
function psfRecalcSheetIdx(si){
  const targetCols = (si === activeSheetIdx) ? columns : (sheets[si] && sheets[si].columns);
  if(!targetCols || !targetCols.length) return false;
  const live = []; targetCols.forEach((c,i)=>{ if(c && c.fxLive && c.fx) live.push(i); });
  if(!live.length) return false;
  const origCols = columns, origNumRows = numRows, origActive = activeSheetIdx;
  let changed = false;
  if(si !== origActive){
    columns = targetCols;
    numRows = sheets[si].numRows || __psMax([0, ...targetCols.map(c=>c.values.length)]);
    activeSheetIdx = si;
  }
  try{
    for(let pass = 0; pass < Math.min(live.length, 6); pass++){
      let ch = false;
      for(const i of live){
        let comp; try{ comp = psfCompile(columns[i].name + ' = ' + columns[i].fx, i); }catch(e){ continue; }
        const res = psfEvaluate(comp, 0, columns[i].fxRange || null), c = columns[i];
        if(res.out.length > numRows){
          numRows = res.out.length;
          if(sheets[si]) sheets[si].numRows = numRows;
          columns.forEach(col=>{ while(col.values.length < numRows) col.values.push(''); });
        }
        const nv = psfMerge(c, res.out);
        if(nv.length !== c.values.length || nv.some((v,k)=>v !== c.values[k])){ c.values = nv; ch = true; }
      }
      if(!ch) break; changed = true;
    }
  } finally {
    if(si !== origActive){
      columns = origCols;
      numRows = origNumRows;
      activeSheetIdx = origActive;
    }
  }
  return changed;
}
function psfRecalcLive(){
  let anyChanged = false;
  for(let si = 0; si < sheets.length; si++){
    if(si === activeSheetIdx) continue;
    const sc = sheets[si] && sheets[si].columns;
    if(sc && sc.some(c => c && c.fxLive && c.fx && c.fx.indexOf('!') >= 0)){
      if(psfRecalcSheetIdx(si)) anyChanged = true;
    }
  }
  if(psfRecalcSheetIdx(activeSheetIdx)) anyChanged = true;
  return anyChanged;
}
let _fxRecalcT = null;
function psTriggerLiveFxRecalc(immediate){
  const run = ()=>{
    try{
      if(PS_REACTIVE.inLiveFx) return;
      const hasAnyLive = sheets.some((s, si)=>{
        const cs = (si === activeSheetIdx) ? columns : (s && s.columns);
        return cs && cs.some(c => c && c.fxLive && c.fx);
      });
      if(!hasAnyLive) return;
      const ae = document.activeElement;
      if(ae && ae.matches && ae.matches('#psFxIn, #promptModal input, #promptModal select')) return;
      let tot = 0;
      sheets.forEach((s, si)=>{
        const cs = (si === activeSheetIdx) ? columns : (s && s.columns);
        if(cs) cs.forEach(c=>{ tot += c.values.length; });
      });
      if(tot > 250000) return;
      const sig = sheets.map((s, si)=>{
        const cs = (si === activeSheetIdx) ? columns : (s && s.columns);
        return (s ? s.name : '') + ':' + (cs || []).map(c=>c.fxLive ? ('~'+c.name) : (c.name + '|' + c.values.join('\u0001'))).join('\u0002');
      }).join('\u0003');
      if(sig === lastInputSig) return;
      lastInputSig = sig;
      PS_REACTIVE.inLiveFx = true;
      try{
        if(psfRecalcLive()){ renderSheet(); scheduleAutosave(); }
      } finally {
        PS_REACTIVE.inLiveFx = false;
      }
    }catch(_){}
  };
  if(immediate){ run(); return; }
  clearTimeout(_fxRecalcT);
  _fxRecalcT = setTimeout(run, 110);
}
PS_REACTIVE.onDirty(['sheet','cols'], ()=>{ if(!PS_REACTIVE.inLiveFx) psTriggerLiveFxRecalc(false); });
{
  const swFx = document.getElementById('sheetWrap');
  if(swFx){
    swFx.addEventListener('input', ()=>{ PS_REACTIVE.markDirty(['sheet','stats','fx']); }, true);
    swFx.addEventListener('change', ()=>{ PS_REACTIVE.markDirty(['sheet','stats','fx']); }, true);
    swFx.addEventListener('focusout', e=>{ if(e.target && e.target.matches && e.target.matches('td input')) psTriggerLiveFxRecalc(false); }, true);
  }
}

/* ===== Spreadsheet-style formula bar above the worksheet (Reactive — zero polling) ===== */
(function psFormulaBar(){
  const wrap = document.getElementById('sheetWrap'); if(!wrap || document.getElementById('psFxBar')) return;
  const bar = document.createElement('div'); bar.id='psFxBar';
  bar.innerHTML = '<span class="nm" id="psFxName" title="Selected column">A</span><span class="fxl">ƒx</span>'+
    '<input class="fxin" id="psFxIn" autocomplete="off" spellcheck="false" placeholder="e.g. C = A + B,  B = lag(A, 1),  C = Sheet1!B * 2,  D = datediff(A, A[1], \'days\')">'+
    '<button class="btn" id="psFxGo" title="Calculate and fill the column (Enter)">Fill</button>'+
    '<label title="Recalculate automatically when the other columns change"><input type="checkbox" id="psFxLiveCk" checked> live</label>'+
    '<button class="btn" id="psFreezeBtn" title="Freeze left columns so they stay pinned while scrolling horizontally">❄ Freeze</button>'+
    '<button class="btn" id="psFxStatsBtn" title="Toggle pinned column summary row (Mean ± SD, N, Min–Max)">Σ Stats</button>'+
    '<button class="btn" id="psFxMore" title="Open Set Column Values dialog with function catalog, Cross-sheet syntax &amp; history (Ctrl+Q)">…</button>';
  wrap.parentNode.insertBefore(bar, wrap);
  const inp = document.getElementById('psFxIn'), nm = document.getElementById('psFxName'), ck = document.getElementById('psFxLiveCk');
  let lastKey = null;
  const curCi = ()=>{ const f=selFocus||selAnchor; const ci=f?f.ci:psDefaultCol(); return columns[ci]?ci:-1; };
  const sync = (force)=>{
    const ci = curCi(); if(ci<0) return; const c = columns[ci];
    const key = ci+'|'+c.name+'|'+(c.fx||'')+'|'+c.fxLive+'|'+columns.length+'|'+psGetFrozenCols();
    if(!force && key===lastKey) return; lastKey = key;
    nm.textContent = c.name;
    inp.value = c.fx ? (c.name+' = '+c.fx) : '';
    ck.checked = c.fx ? !!c.fxLive : true;
    inp.classList.remove('bad'); inp.title='';
    psApplyFrozenColumns();
  };
  const validate = ()=>{
    const t = inp.value.trim(); if(!t){ inp.classList.remove('bad'); inp.title=''; return; }
    try{ psfCompile(t, curCi()); inp.classList.remove('bad'); inp.title=''; }
    catch(e){ inp.classList.add('bad'); inp.title=e.message; }
  };
  const go = ()=>{
    const ci = curCi(); if(ci<0) return setStatus('Select a column first.');
    const t = inp.value.trim();
    if(!t){
      const c = columns[ci];
      if(c.fx){ snapshotState(); c.fx=''; c.fxLive=false; c.fxRange=null; renderSheet(); scheduleAutosave(); setStatus('Formula removed from column '+c.name+' (values kept).'); }
      return;
    }
    try{ setStatus(psfApply(t, ci, ck.checked, columns[ci].fxRange||null)); lastKey=null; sync(true); inp.classList.remove('bad'); }
    catch(e){ inp.classList.add('bad'); inp.title=e.message; setStatus('Formula: '+e.message); }
  };
  inp.addEventListener('input', validate);
  inp.addEventListener('keydown', e=>{
    if(e.key==='Enter'){ e.preventDefault(); go(); }
    else if(e.key==='Escape'){ e.preventDefault(); sync(true); inp.blur(); }
  });
  document.getElementById('psFxGo').onclick = go;
  document.getElementById('psFxMore').onclick = ()=>{ if(window.__psIcons&&window.__psIcons.fx) window.__psIcons.fx(inp.value.trim()||undefined); };

  const fBtn = document.getElementById('psFreezeBtn');
  if(fBtn){
    fBtn.onclick = (e)=>{
      e.stopPropagation();
      const prev = document.getElementById('psFreezeMenuPop');
      if(prev){ prev.remove(); return; }
      const pop = document.createElement('div');
      pop.id = 'psFreezeMenuPop';
      pop.setAttribute('role', 'menu');
      const curF = psGetFrozenCols();
      const addOpt = (label, val, cur) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        if(cur) b.className = 'cur';
        b.innerHTML = '<span>' + psEsc(label) + '</span><span>' + (cur ? '✓' : '') + '</span>';
        b.onclick = ()=>{ pop.remove(); psSetFrozenCols(val); };
        pop.appendChild(b);
      };
      addOpt('Unfreeze all columns (0)', 0, curF === 0);
      const maxPick = Math.min(Math.max(0, columns.length - 1), 6);
      for(let k = 1; k <= maxPick; k++){
        addOpt('Freeze A–' + columns[k - 1].name + ' (' + k + ' col' + (k > 1 ? 's' : '') + ')', k, curF === k);
      }
      const selC = curCi();
      if(selC >= maxPick && selC < columns.length - 1){
        addOpt('Freeze through ' + columns[selC].name + ' (' + (selC + 1) + ' cols)', selC + 1, curF === selC + 1);
      }
      document.body.appendChild(pop);
      const rect = fBtn.getBoundingClientRect();
      pop.style.left = Math.min(window.innerWidth - 210, Math.max(4, rect.left)) + 'px';
      pop.style.top = Math.min(window.innerHeight - 240, Math.max(4, rect.bottom + 3)) + 'px';
      const dismiss = (ev)=>{ if(!ev.target || !ev.target.closest || (!ev.target.closest('#psFreezeMenuPop') && !ev.target.closest('#psFreezeBtn'))){ pop.remove(); document.removeEventListener('mousedown', dismiss, true); } };
      setTimeout(()=>document.addEventListener('mousedown', dismiss, true), 0);
    };
  }
  const mFreeze = document.getElementById('mFreezeCols');
  if(mFreeze){
    mFreeze.onclick = ()=>{
      const maxF = Math.max(0, columns.length - 1);
      const curF = psGetFrozenCols();
      const opts = ['<option value="0"' + (curF===0?' selected':'') + '>None (0 frozen columns)</option>']
        .concat(columns.slice(0, maxF).map((c, i)=>'<option value="' + (i+1) + '"' + (curF===i+1?' selected':'') + '>Through ' + psEsc(c.name) + ' (' + (i+1) + ' column' + (i>0?'s':'') + ')</option>')).join('');
      showPrompt('Freeze Left Columns', '<label>Keep columns pinned during horizontal scroll:<br><select class="num" style="width:100%" id="pFreezeCount">' + opts + '</select></label><p class="small">Frozen columns stay visible on the left alongside row numbers.</p>', ()=>{
        psSetFrozenCols(+document.getElementById('pFreezeCount').value);
      });
    };
  }
  window.addEventListener('resize', ()=>{ clearTimeout(window.__psFreezeResT); window.__psFreezeResT = setTimeout(()=>{ try{ psApplyFrozenColumns(); }catch(_){} }, 80); });

  const sBtn = document.getElementById('psFxStatsBtn');
  if(sBtn){
    const syncSBtn = ()=>{
      const on = window._psShowSheetStats !== false;
      sBtn.style.opacity = on ? '1' : '0.6';
      sBtn.textContent = (on ? '☑ ' : '☐ ') + 'Stats';
    };
    sBtn.onclick = ()=>{
      window._psShowSheetStats = !(window._psShowSheetStats !== false);
      try{ localStorage.setItem('ps_sheet_stats', window._psShowSheetStats ? '1' : '0'); }catch(_){}
      syncSBtn();
      renderSheet();
    };
    syncSBtn();
  }
  PS_REACTIVE.onDirty(['sel','sheet','cols','fx'], ()=>{ if(document.activeElement!==inp) sync(false); });
  sync(true);
})();
window.psfCompile = psfCompile; window.psfEvaluate = psfEvaluate; window.psfApply = psfApply; window.psGetFrozenCols = psGetFrozenCols; window.psSetFrozenCols = psSetFrozenCols; window.psApplyFrozenColumns = psApplyFrozenColumns; window.psTriggerLiveFxRecalc = psTriggerLiveFxRecalc; window.psfRecalcLive = psfRecalcLive;

function buildGraphTypeUI(){
  const menu = document.getElementById('graphTypeMenu');
  const sel = document.getElementById('chartTypeSelect');
  menu.innerHTML = ''; sel.innerHTML='';
  GRAPH_TYPES.concat(window._psExtraGT||[]).forEach(g=>{
    menu.innerHTML += `<button data-gtype="${g.id}">${g.label}</button>`;
    sel.innerHTML += `<option value="${g.id}">${g.label}</option>`;
  });
  menu.querySelectorAll('button').forEach(b=>{
    b.addEventListener('click', ()=>{
      sel.value = b.dataset.gtype;
      closeAllMenus();
      switchView('graph');
      plotGraph();
    });
  });
}

window.__psBuildGT=buildGraphTypeUI;
/* the default palette is too dark to read on the dark canvas, so it has a lighter twin (same hue order) */
const PALETTE_CLASSIC_DARK = ['#5AA7E0','#F0814B','#56BE84','#B08FE0','#DDB243','#7FB6CB'];
function currentColors(){ return currentPalette==='classic' && document.body.getAttribute('data-theme')==='dark' ? PALETTE_CLASSIC_DARK : PALETTES[currentPalette]; }

(function(){ const _rcs = refreshColumnSelectors; refreshColumnSelectors = function(){ const r = _rcs.apply(this, arguments); try{ psEbFill(); }catch(e){} return r; }; })();
/* Point (circle) size chosen in the toolbar. Returns the size in px, or `def` when the box is empty (= Auto). */
function psPointSize(def){
  try{ const el=document.getElementById('pointSizeSelect'); const v=el?parseFloat(el.value):NaN; if(isFinite(v)&&v>0) return Math.min(v,40); }catch(e){}
  return def;
}

function buildDatasetsForStandard(gtype){
  const yCis = getSelectedYCols();
  const baseXCi = getXColForY(yCis[0]);
  const colors = currentColors();
  const baseXVals = columns[baseXCi] ? columns[baseXCi].values : [];
  const isCategory = columns[baseXCi] && columns[baseXCi].type === 'none';

  const lineSize = parseFloat(document.getElementById('lineSizeSelect').value) || 2;
  const ptSize = psPointSize(null); /* user-chosen circle size, or null = automatic */

  const lineFamily = ['line','lineMarkers','area','step'].includes(gtype);
  const fin = v => v!==undefined && v!=='' && v!==null && isFinite(parseFloat(v));
  const rowCount = __psMax([baseXVals.length, ...yCis.map(ci=>{
    const px = getXColForY(ci);
    return Math.max(columns[ci].values.length, columns[px]?columns[px].values.length:0);
  }), 0]);
  const keep = [];
  for(let r=0;r<rowCount;r++){
    if(_psRowMasked(r)) continue;
    if(yCis.some(ci=>fin(columns[ci].values[r]))) keep.push(r);
  }
  const filterRows = !(gtype==='scatter'||gtype==='bubble');
  const isDateColCheck = col => {
    if(!col || !Array.isArray(col.values)) return false;
    const sample = col.values.filter(v => v !== undefined && String(v).trim() !== '').slice(0, 20);
    return sample.length > 0 && sample.every(v => !!psParseDateTime(v));
  };
  let xy = false;
  if(lineFamily && yCis.length > 0){
    let anyPoint = false, allPairedFinite = true;
    for(const ci of yCis){
      const px = getXColForY(ci);
      const xvArr = columns[px] ? columns[px].values : [];
      if(columns[px] && (columns[px].type==='none' || columns[px].type==='disregard' || isDateColCheck(columns[px]))){ allPairedFinite = false; break; }
      for(let r=0; r<columns[ci].values.length; r++){
        if(_psRowMasked(r)) continue;
        if(fin(columns[ci].values[r])){
          anyPoint = true;
          if(!fin(xvArr[r])){ allPairedFinite = false; break; }
        }
      }
      if(!allPairedFinite) break;
    }
    xy = anyPoint && allPairedFinite;
  }
  const xLabels = filterRows ? keep.map(r=>baseXVals[r]===undefined?'':baseXVals[r]) : baseXVals;

  /* bubble area is proportional to |Y|, largest bubble 22 px, whatever the units */
  const bubbleMax = gtype==='bubble' ? (yCis.reduce((m,ci)=>columns[ci].values.reduce((q,v)=>{ const a=Math.abs(parseFloat(v)); return a>q ? a : q; }, m), 0) || 1) : 1;
  const datasets = yCis.map((ci,i)=>{
    const col = columns[ci];
    const xCi = getXColForY(ci);
    const xVals = columns[xCi] ? columns[xCi].values : [];
    const yv = col.values.map(v=>parseFloat(v));
    const color = colors[i % colors.length];
    let type = 'line';
    let extra = {};
    switch(gtype){
      case 'line': type='line'; extra={fill:false, tension:0, pointRadius:0, pointHoverRadius:5, pointHitRadius:8, spanGaps:true}; break;
      case 'lineMarkers': type='line'; extra={fill:false, tension:0, pointRadius:(ptSize!==null?ptSize:Math.max(3, lineSize*2+1)), pointHoverRadius:(ptSize!==null?ptSize+2:Math.max(5, lineSize*2+3)), pointStyle:'circle', spanGaps:true}; break;
      case 'area': type='line'; extra={fill:'origin', tension:0, backgroundColor:color+'55', pointRadius:0, pointHoverRadius:5, pointHitRadius:8, spanGaps:true}; break;
      case 'step': type='line'; extra={fill:false, stepped:true, pointRadius:0, pointHoverRadius:5, pointHitRadius:8, spanGaps:true}; break;
      case 'bar': case 'stackedBar': case 'barh': type='bar'; extra={}; break;
      case 'scatter': type='scatter'; extra=Object.assign({showLine:false, pointRadius:(ptSize!==null?ptSize:lineSize*2)}, ptSize!==null?{pointHoverRadius:ptSize+2, pointHitRadius:Math.max(ptSize,6)}:{}); break;
      case 'bubble': type='bubble'; extra={}; break;
      default: type='line'; extra={fill:false, tension:.2};
    }
    let ptData;
    if(gtype==='scatter'||gtype==='bubble'){
      ptData = [];
      const nR = Math.min(xVals.length, yv.length);
      for(let ri=0; ri<nR; ri++){
        if(_psRowMasked(ri)) continue;
        const xv = parseFloat(xVals[ri]), yVal = yv[ri];
        if(isNaN(xv) || isNaN(yVal)) continue;
        ptData.push(gtype==='bubble' ? {x:xv, y:yVal, _r:ri, r:4+18*Math.sqrt(Math.abs(yVal)/bubbleMax)} : {x:xv, y:yVal, _r:ri});
      }
    } else if(xy){
      ptData = [];
      const nR = col.values.length;
      for(let r=0; r<nR; r++){
        if(_psRowMasked(r)) continue;
        if(fin(col.values[r]) && fin(xVals[r])) ptData.push({x:parseFloat(xVals[r]), y:yv[r], _r:r});
      }
      ptData.sort((a,b)=>a.x-b.x);
    } else {
      ptData = keep.map(r=>fin(col.values[r]) ? yv[r] : null);
    }
    return Object.assign({
      label: col.name+' — '+col.longName,
      _psOrigLabel: col.name+' — '+col.longName,
      _psColName: col.name,
      _psColLongName: col.longName,
      _ci: ci, _xci: xCi, _rows: (gtype==='scatter'||gtype==='bubble'||xy) ? undefined : keep,
      data: ptData,
      borderColor: color, backgroundColor: color+ (['bar','barh','stackedBar'].includes(gtype)||gtype==='pie'||gtype==='doughnut'||gtype==='polar' ? 'CC' : '33'),
      borderWidth:lineSize,
      yAxisID: (window._axis2Cols && window._axis2Cols.has(ci)) ? 'y1' : 'y'
    }, extra, {type});
  });
  return {datasets, xVals:xLabels, isCategory, xy};
}

function pickSingleYIndex(){
  const sel = getSelectedYCols();
  if(sel.length) return sel[0];
  const firstY = columns.findIndex(c=>c.type==='Y');
  return firstY>=0 ? firstY : null;
}

function buildPieLikeData(gtype){
  const ci = pickSingleYIndex();
  if(ci===null) return null;
  const col = columns[ci];
  const xCi = +document.getElementById('xColSelect').value;
  const xColPi = columns[getXColForY(ci)] || columns[xCi];
  const rowsKept = col.values.map((v,i)=>i).filter(i=>!_psRowMasked(i) && col.values[i]!=='' && col.values[i]!==undefined && isFinite(parseFloat(col.values[i])));
  const labels = rowsKept.map(i=>{ const l=xColPi ? xColPi.values[i] : ''; return (l===undefined||l==='') ? ('#'+(i+1)) : l; });
  const colors = currentColors();
  return {
    labels,
    datasets:[{
      label: col.longName,
      data: rowsKept.map(i=>parseFloat(col.values[i])),
      backgroundColor: labels.map((_,i)=>colors[i%colors.length]),
    }]
  };
}

function buildHistogram(){
  const ci = pickSingleYIndex();
  if(ci===null) return null;
  const vals = numericUnmasked(columns[ci].values);
  if(vals.length<1) return null; // no numeric data in the selected column
  /* Freedman–Diaconis bin width (Sturges when the IQR is 0), rounded to 1, 2, 2.5 or 5 × 10^n so the edges are readable */
  const min = __psMin([...vals]), max = __psMax([...vals]), n = vals.length, span = max-min;
  const iqr = quantile(vals,.75)-quantile(vals,.25);
  let raw = iqr > 0 ? 2*iqr/Math.cbrt(n) : span/(Math.log2(n)+1);
  raw = Math.max(raw, span/80); if(!(raw > 0)) raw = Math.abs(min)*0.1 || 1;
  if(n >= 10) raw = Math.min(raw, span/5 || raw);
  const mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw/mag, width = (f<1.5?1:f<2.25?2:f<3.5?2.5:f<7.5?5:10)*mag;
  const k0 = Math.floor(min/width + 1e-9), bins = Math.max(1, Math.floor(max/width + 1e-9) - k0 + 1), start = k0*width;
  const counts = new Array(bins).fill(0);
  vals.forEach(v=>{ counts[Math.max(0, Math.min(bins-1, Math.floor((v-start)/width + 1e-9)))]++; });
  const edge = i => +(start+i*width).toPrecision(10);
  const labels = counts.map((_,i)=> edge(i)+'–'+edge(i+1));
  return {
    labels, _edges: counts.map((_,i)=>edge(i)).concat(edge(bins)),
    datasets:[{label:columns[ci].longName+' (n = '+n+')', data:counts, backgroundColor: currentColors()[0]+'B3', borderColor: currentColors()[0], borderWidth:1, barPercentage:1, categoryPercentage:1}]
  };
}

function buildQQ(){
  const ci = pickSingleYIndex();
  if(ci===null) return null;
  const vals = numericUnmasked(columns[ci].values).sort((a,b)=>a-b);
  if(vals.length<2) return null; // need at least 2 numeric points for a meaningful Q-Q plot
  const n = vals.length;
  const m = mean(vals), sd = stdev(vals);
  function invNorm(p){
    const a=[-3.969683028665376e+01,2.209460984245205e+02,-2.759285104469687e+02,1.383577518672690e+02,-3.066479806614716e+01,2.506628277459239e+00];
    const b=[-5.447609879822406e+01,1.615858368580409e+02,-1.556989798598866e+02,6.680131188771972e+01,-1.328068155288572e+01];
    const c=[-7.784894002430293e-03,-3.223964580411365e-01,-2.400758277161838e+00,-2.549732539343734e+00,4.374664141464968e+00,2.938163982698783e+00];
    const d=[7.784695709041462e-03,3.224671290700398e-01,2.445134137142996e+00,3.754408661907416e+00];
    const plow=0.02425;
    if(p<plow){ const q=Math.sqrt(-2*Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    if(p>1-plow){ const q=Math.sqrt(-2*Math.log(1-p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    const q=p-0.5, r=q*q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  const points = vals.map((v,i)=>({x: m+sd*invNorm((i+0.5)/n), y:v}));
  return {
    datasets:[{label:'Sample vs Theoretical Normal', data:points, showLine:false, pointRadius:4, backgroundColor:currentColors()[0]},
      {label:'Normal reference line', type:'line', data:[points[0], points[n-1]].map(p=>({x:p.x, y:p.x})), pointRadius:0, pointHitRadius:0, borderColor:currentColors()[1], borderWidth:1.5, borderDash:[6,4]}]
  };
}

function buildBox(){
  let yCis = getSelectedYCols();
  if(!yCis.length){
    const firstY = columns.findIndex(c=>c.type==='Y');
    yCis = firstY>=0 ? [firstY] : [];
  }
  if(!yCis.length) return null;
  const stats = [];
  for(const ci of yCis){
    const vals = numericUnmasked(columns[ci].values);
    if(vals.length<1) continue; // skip columns with no numeric data rather than emitting Infinity/NaN stats
    const q1 = quantile(vals,.25), q3 = quantile(vals,.75), lo = q1-1.5*(q3-q1), hi = q3+1.5*(q3-q1);
    let wLo = Infinity, wHi = -Infinity; const out = [];
    vals.forEach(v=>{ if(v<lo||v>hi) out.push(v); else { if(v<wLo) wLo=v; if(v>wHi) wHi=v; } });
    stats.push({ name: columns[ci].longName||columns[ci].name, n: vals.length, min: __psMin([...vals]), max: __psMax([...vals]), mean: mean(vals), q1, median: median(vals), q3, wLo, wHi, out });
  }
  return stats.length ? stats : null;
}

function destroyChart(){
  try{ if(chart){ chart.destroy(); } }catch(_){}
  chart = null;
  try{
    const ex = window.Chart && Chart.getChart && Chart.getChart('mainChart');
    if(ex) ex.destroy();
  }catch(_){}
}
function psMountMainChart(config, opts){
  opts = opts || {};
  try{ show3D(false); }catch(_){}
  try{ destroyContourIfAny(); }catch(_){}
  destroyChart();
  const mc = document.getElementById('mainChart');
  if(!mc) return null;
  ['_isContour','_isHeat','_isViolin','_isWater','_isPanels','_isPareto','_psk','_isSvgDock'].forEach(k=>{ try{ delete mc[k]; }catch(_){ mc[k] = false; } });
  if(!opts.keepResid && window._psResidDock && typeof window._psResidDock.hide === 'function'){
    try{ window._psResidDock.hide(false); }catch(_){}
  }
  const cfg = config || {};
  cfg.options = cfg.options || {};
  cfg.options.plugins = cfg.options.plugins || {};
  const explicitHide = !!(cfg.options.plugins.legend && cfg.options.plugins.legend.display === false);
  if(explicitHide && !opts.proLegend){
    cfg._psDisableProLegend = true;
    cfg.options._psDisableProLegend = true;
  }
  if(!opts.keepChartLegend){
    cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend, { display: false });
  }
  chart = new Chart(mc.getContext('2d'), cfg);
  if(explicitHide && !opts.proLegend) chart._psDisableProLegend = true;
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
  return chart;
}

// ---------- 2D chart zoom (scroll) and pan (drag) ----------
// Hand-rolled against Chart.js's stable public scale API (getValueForPixel, .min/.max) rather than
// a third-party zoom plugin, since a plugin's exact UMD global name can't be verified without a live
// browser. Only applies to cartesian chart types (line/bar/scatter) — pie/radar/polar/3D are skipped.
const ZOOMABLE_TYPES = ['line','bar','scatter','bubble'];
function chartIsZoomable(){ return chart && chart.chartArea && ZOOMABLE_TYPES.includes(chart.config.type); }
function psUpdateZoomBackBtn(){
  const b = document.getElementById('zoomBackBtn');
  if(b) b.disabled = !(window._psZoomStack && window._psZoomStack.length);
}
function psPushZoomState(){
  if(!chart || !chart.scales || !chart.scales.x || !chart.scales.y) return;
  const sc = chart.options.scales || {};
  const stack = window._psZoomStack || (window._psZoomStack = []);
  stack.push({
    xMin: sc.x ? sc.x.min : undefined, xMax: sc.x ? sc.x.max : undefined,
    yMin: sc.y ? sc.y.min : undefined, yMax: sc.y ? sc.y.max : undefined,
    y1Min: sc.y1 ? sc.y1.min : undefined, y1Max: sc.y1 ? sc.y1.max : undefined
  });
  if(stack.length > 30) stack.shift();
  psUpdateZoomBackBtn();
}
function psZoomBack(){
  const stack = window._psZoomStack;
  if(!chart || !stack || !stack.length) return setStatus('No previous zoom state.');
  const prev = stack.pop();
  psUpdateZoomBackBtn();
  const apply = (id, lo, hi)=>{
    const ax = chart.options.scales && chart.options.scales[id];
    if(!ax) return;
    if(lo===undefined) delete ax.min; else ax.min = lo;
    if(hi===undefined) delete ax.max; else ax.max = hi;
  };
  apply('x', prev.xMin, prev.xMax);
  apply('y', prev.yMin, prev.yMax);
  apply('y1', prev.y1Min, prev.y1Max);
  chart.update('none');
  resampleDynamicFitCurves();
  setStatus('Restored previous zoom window.');
}
function psApplyBoxZoomRect(x0Px, y0Px, x1Px, y1Px){
  if(!chartIsZoomable()) return false;
  const xs = chart.scales.x, ys = chart.scales.y, y1s = chart.scales.y1;
  if(!xs || !ys || !xs.getValueForPixel || !ys.getValueForPixel) return false;
  const left = Math.min(x0Px, x1Px), right = Math.max(x0Px, x1Px);
  const top = Math.min(y0Px, y1Px), bottom = Math.max(y0Px, y1Px);
  if(right - left < 8 || bottom - top < 8) return false;
  let vx0 = xs.getValueForPixel(left), vx1 = xs.getValueForPixel(right);
  let vy0 = ys.getValueForPixel(bottom), vy1 = ys.getValueForPixel(top);
  if(![vx0, vx1, vy0, vy1].every(isFinite)) return false;
  if(xs.type === 'category'){
    const maxIdx = Math.max(0, (chart.data.labels ? chart.data.labels.length - 1 : 0));
    vx0 = Math.max(0, Math.round(Math.min(vx0, vx1)));
    vx1 = Math.min(maxIdx, Math.max(vx0 + 1, Math.round(Math.max(vx0, vx1))));
  }
  const xMin = Math.min(vx0, vx1), xMax = Math.max(vx0, vx1);
  const yMin = Math.min(vy0, vy1), yMax = Math.max(vy0, vy1);
  if(xMax - xMin < 1e-12 || yMax - yMin < 1e-12) return false;
  psPushZoomState();
  chart.options.scales.x.min = xMin; chart.options.scales.x.max = xMax;
  chart.options.scales.y.min = yMin; chart.options.scales.y.max = yMax;
  if(y1s && y1s.getValueForPixel && chart.options.scales.y1){
    const vy1a = y1s.getValueForPixel(bottom), vy1b = y1s.getValueForPixel(top);
    if(isFinite(vy1a) && isFinite(vy1b)){
      chart.options.scales.y1.min = Math.min(vy1a, vy1b);
      chart.options.scales.y1.max = Math.max(vy1a, vy1b);
    }
  }
  resampleDynamicFitCurves([xMin, xMax]);
  chart.update('none');
  setStatus(`Box-zoomed X:[${fmtNum(xMin)} .. ${fmtNum(xMax)}], Y:[${fmtNum(yMin)} .. ${fmtNum(yMax)}] (↶ Zoom Back or Reset Zoom).`);
  return true;
}
function resetChartZoom(){
  if(!chart) return;
  window._psZoomStack = [];
  window._psMarqueeBox = null;
  psUpdateZoomBackBtn();
  Object.keys(chart.options.scales || {}).forEach(axisId=>{
    if(axisId === 'x' || /^y\d*$/.test(axisId)){
      delete chart.options.scales[axisId].min; delete chart.options.scales[axisId].max;
    }
  });
  chart.update(); // let Chart.js auto-recompute the full-extent scale range from the raw data first...
  if(resampleDynamicFitCurves()) chart.update(); // ...then resample any fit curves against that now-restored full range
  setStatus('Zoom reset.');
}
document.getElementById('resetZoomBtn').onclick = resetChartZoom;
{ const zb = document.getElementById('zoomBackBtn'); if(zb) zb.onclick = psZoomBack; }
(function initChartZoomPan(){
  const canvas = document.getElementById('mainChart');
  let panState = null;
  let marqueeState = null;
  let pinchState = null;

  function computeZoomedBounds(sc, pixVal, zoomFactor){
    if(!sc || !sc.getValueForPixel) return null;
    const anchor = sc.getValueForPixel(pixVal);
    if(anchor === null || !isFinite(anchor) || !isFinite(sc.min) || !isFinite(sc.max)) return null;
    if(sc.type === 'logarithmic'){
      if(!(anchor > 0) || !(sc.min > 0) || !(sc.max > 0)) return null;
      const lMin = Math.log10(sc.min), lMax = Math.log10(sc.max), lA = Math.log10(anchor);
      const nMin = Math.pow(10, lA - (lA - lMin) * zoomFactor);
      const nMax = Math.pow(10, lA + (lMax - lA) * zoomFactor);
      if(!(nMin > 0) || !isFinite(nMax) || nMax <= nMin) return null;
      return [nMin, nMax];
    }
    const nMin = anchor - (anchor - sc.min) * zoomFactor;
    const nMax = anchor + (sc.max - anchor) * zoomFactor;
    if(!isFinite(nMin) || !isFinite(nMax) || (nMax - nMin) < 1e-12) return null;
    return [nMin, nMax];
  }
  function zoomAtPoint(mx, my, zoomFactor, pushHistory){
    const xScale = chart.scales.x, yScale = chart.scales.y;
    const xb = computeZoomedBounds(xScale, mx, zoomFactor);
    const yb = computeZoomedBounds(yScale, my, zoomFactor);
    if(!xb || !yb) return false;
    if(pushHistory) psPushZoomState();
    chart.options.scales.x.min = xb[0]; chart.options.scales.x.max = xb[1];
    chart.options.scales.y.min = yb[0]; chart.options.scales.y.max = yb[1];
    Object.keys(chart.scales || {}).forEach(k=>{
      if(k !== 'y' && /^y\d+$/.test(k) && chart.options.scales[k]){
        const b = computeZoomedBounds(chart.scales[k], my, zoomFactor);
        if(b){ chart.options.scales[k].min = b[0]; chart.options.scales[k].max = b[1]; }
      }
    });
    resampleDynamicFitCurves([xb[0], xb[1]]);
    return true;
  }
  function beginPan(clientX, clientY){
    const xScale = chart.scales.x, yScale = chart.scales.y;
    if(!xScale || !yScale) return null;
    const yScales = {};
    Object.keys(chart.scales || {}).forEach(k=>{
      if(k === 'y' || /^y\d+$/.test(k)){
        const sc = chart.scales[k];
        if(sc && isFinite(sc.min) && isFinite(sc.max)){
          yScales[k] = { min:sc.min, max:sc.max, type:sc.type, top:sc.top, bottom:sc.bottom };
        }
      }
    });
    return {
      startX:clientX, startY:clientY,
      xMin:xScale.min, xMax:xScale.max, xType:xScale.type, pixLeft:xScale.left, pixRight:xScale.right,
      yMin:yScale.min, yMax:yScale.max, pixTop:yScale.top, pixBottom:yScale.bottom,
      yScales
    };
  }
  function applyPan(state, clientX, clientY){
    const dxPix = clientX - state.startX, dyPix = clientY - state.startY;
    const pixW = Math.max(1, state.pixRight - state.pixLeft);
    let nxMin, nxMax;
    if(state.xType === 'logarithmic' && state.xMin > 0 && state.xMax > 0){
      const xf = Math.pow(state.xMax / state.xMin, -dxPix / pixW);
      nxMin = state.xMin * xf; nxMax = state.xMax * xf;
    } else {
      const dxData = dxPix * ((state.xMax - state.xMin) / pixW);
      nxMin = state.xMin - dxData; nxMax = state.xMax - dxData;
    }
    chart.options.scales.x.min = nxMin;
    chart.options.scales.x.max = nxMax;
    Object.keys(state.yScales || {}).forEach(k=>{
      const ys = state.yScales[k], opt = chart.options.scales && chart.options.scales[k];
      if(!ys || !opt) return;
      const pixH = Math.max(1, ys.bottom - ys.top);
      if(ys.type === 'logarithmic' && ys.min > 0 && ys.max > 0){
        const yf = Math.pow(ys.max / ys.min, dyPix / pixH);
        opt.min = ys.min * yf; opt.max = ys.max * yf;
      } else {
        const dyData = dyPix * ((ys.max - ys.min) / pixH);
        opt.min = ys.min + dyData; opt.max = ys.max + dyData;
      }
    });
    resampleDynamicFitCurves([nxMin, nxMax]);
  }
  const relPos = (e)=>{
    const rect = canvas.getBoundingClientRect();
    const kx = rect.width ? canvas.width / rect.width : 1, ky = rect.height ? canvas.height / rect.height : 1;
    const dpr = (chart && chart.currentDevicePixelRatio) || 1;
    return { x: (e.clientX - rect.left) * (kx / dpr), y: (e.clientY - rect.top) * (ky / dpr), rawX: e.clientX - rect.left, rawY: e.clientY - rect.top };
  };

  canvas.addEventListener('wheel', e=>{
    if(!chartIsZoomable()) return;
    e.preventDefault();
    const p = relPos(e);
    if(zoomAtPoint(p.x, p.y, e.deltaY < 0 ? 0.85 : (1/0.85), false)) chart.update('none');
  }, {passive:false});

  canvas.addEventListener('mousedown', e=>{
    if(window._psGadgetDrag) return; /* a gadget region is being dragged */
    if(!chartIsZoomable()) return;
    if(e.button && e.button !== 0) return;
    const p = relPos(e);
    const area = chart.chartArea;
    if(p.x<area.left || p.x>area.right || p.y<area.top || p.y>area.bottom) return;
    if(window._psCursors && window._psCursors.hitTestHandle && window._psCursors.hitTestHandle(p.x, p.y)){
      return; // Cursor handle drag takes priority over pan/zoom
    }
    if(window._psPeakBase && window._psPeakBase.hitTestHandle && window._psPeakBase.hitTestHandle(p.x, p.y)){
      return; // Peak / Baseline handle drag takes priority over pan/zoom
    }
    if(window._psTool === 'maskpts' || window._psTool === 'selector'){
      e.preventDefault(); e.stopPropagation();
      marqueeState = { x0:p.x, y0:p.y, x1:p.x, y1:p.y, mode: window._psTool };
      window._psMarqueeBox = marqueeState;
      canvas.style.cursor = 'crosshair';
      return;
    }
    if(window._psTool === 'boxzoom' || e.shiftKey || e.altKey){
      e.preventDefault(); e.stopPropagation();
      marqueeState = { x0:p.x, y0:p.y, x1:p.x, y1:p.y, mode:'boxzoom' };
      window._psMarqueeBox = marqueeState;
      canvas.style.cursor = 'crosshair';
      return;
    }
    if(window._psTool) return;
    panState = beginPan(e.clientX, e.clientY);
    if(!panState) return;
    e.preventDefault();
    canvas.style.cursor = 'grabbing';
  });
  document.addEventListener('mousemove', e=>{
    if(marqueeState && chart){
      const p = relPos(e), ca = chart.chartArea;
      marqueeState.x1 = Math.max(ca.left, Math.min(ca.right, p.x));
      marqueeState.y1 = Math.max(ca.top, Math.min(ca.bottom, p.y));
      chart.draw();
      return;
    }
    if(!panState || !chart) return;
    applyPan(panState, e.clientX, e.clientY);
    chart.update('none');
  });
  document.addEventListener('mouseup', ()=>{
    if(marqueeState && chart){
      const m = marqueeState; marqueeState = null; window._psMarqueeBox = null;
      const dx = Math.abs(m.x1 - m.x0), dy = Math.abs(m.y1 - m.y0);
      if(m.mode === 'maskpts'){
        if(dx < 6 && dy < 6){
          // Single-click toggle on nearest active point or ghost × marker
          let bestVis = null;
          chart.data.datasets.forEach((ds, dsIdx)=>{
            if(!ds || !chart.isDatasetVisible(dsIdx) || ds._isDynamicFit || ds._psBand) return;
            const meta = chart.getDatasetMeta(dsIdx);
            (meta && meta.data || []).forEach((el, ptIdx)=>{
              if(!el || el.skip || !isFinite(el.x) || !isFinite(el.y)) return;
              const d = Math.hypot(el.x - m.x0, el.y - m.y0);
              if(d <= 14 && (!bestVis || d < bestVis.d)) bestVis = { d, rowIdx: _psRowIdxOfPoint(chart, dsIdx, ptIdx) };
            });
          });
          const bestGh = _psFindGhostAtPixel(chart, m.x0, m.y0, 14);
          if(bestGh && (!bestVis || bestGh.d <= bestVis.d)){
            _psApplyRowMaskSet([bestGh.r], 'unmask', 'row #' + (bestGh.r + 1));
          } else if(bestVis && bestVis.rowIdx >= 0){
            _psApplyRowMaskSet([bestVis.rowIdx], 'mask', 'row #' + (bestVis.rowIdx + 1));
          } else {
            setStatus('Click a point or drag a box around points to mask/unmask them.');
            chart.draw();
          }
        } else {
          const enc = _psFindEnclosedPoints(chart, m.x0, m.y0, m.x1, m.y1);
          if(enc.rows.size) _psApplyRowMaskSet(enc.rows, 'mask', 'dragged region');
          else if(enc.ghostRows.size) _psApplyRowMaskSet(enc.ghostRows, 'unmask', 'masked ghosts in box');
          else { setStatus('No points inside dragged mask box.'); chart.draw(); }
        }
        canvas.style.cursor = 'crosshair';
        return;
      }
      if(m.mode === 'selector' && (dx >= 6 || dy >= 6)){
        window._psSelBox = { x0:m.x0, y0:m.y0, x1:m.x1, y1:m.y1, mode:'selector' };
        const enc = _psFindEnclosedPoints(chart, m.x0, m.y0, m.x1, m.y1);
        psShowSelBar(enc, m);
        chart.draw();
        setStatus(`Selected ${enc.rows.size} active row(s)${enc.ghostRows.size ? `, ${enc.ghostRows.size} masked` : ''} — use the bar on the graph to Mask, Unmask, Zoom or Copy.`);
        canvas.style.cursor = 'crosshair';
        return;
      } else if(m.mode === 'selector'){
        window._psSelBox = null; psHideSelBar(); chart.draw();
        canvas.style.cursor = 'crosshair';
        return;
      }
      if(!psApplyBoxZoomRect(m.x0, m.y0, m.x1, m.y1) && window._psTool === 'boxzoom' && dx < 6 && dy < 6){
        if(zoomAtPoint(m.x0, m.y0, 0.7, true)) chart.update('none');
      } else {
        chart.draw();
      }
      canvas.style.cursor = (window._psTool === 'boxzoom' || window._psTool === 'maskpts' || window._psTool === 'selector') ? 'crosshair' : '';
      return;
    }
    if(panState){ panState=null; canvas.style.cursor=''; }
  });

  // Touch: one finger pans (mirrors mouse drag), two fingers pinch-to-zoom around their midpoint.
  // Mouse events don't fire for touch interactions, so without this, zoom/pan simply doesn't work
  // on phones/tablets — only the desktop mouse path would ever run.
  canvas.addEventListener('touchstart', e=>{
    if(!chartIsZoomable()) return;
    const rect = canvas.getBoundingClientRect();
    if(e.touches.length===1){
      const t = e.touches[0];
      const mx = t.clientX-rect.left, my = t.clientY-rect.top;
      const area = chart.chartArea;
      if(mx<area.left || mx>area.right || my<area.top || my>area.bottom) return;
      panState = beginPan(t.clientX, t.clientY);
      if(panState) e.preventDefault();
    } else if(e.touches.length===2){
      panState = null;
      const [t1,t2] = e.touches;
      pinchState = {
        dist: Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY),
        midX: (t1.clientX+t2.clientX)/2 - rect.left, midY: (t1.clientY+t2.clientY)/2 - rect.top
      };
      e.preventDefault();
    }
  }, {passive:false});
  canvas.addEventListener('touchmove', e=>{
    if(!chart) return;
    if(e.touches.length===1 && panState){
      e.preventDefault();
      applyPan(panState, e.touches[0].clientX, e.touches[0].clientY);
      chart.update('none');
    } else if(e.touches.length===2 && pinchState){
      e.preventDefault();
      const [t1,t2] = e.touches;
      const dist = Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY);
      const zoomFactor = pinchState.dist / dist; // fingers spreading apart (dist grows) -> zoom in -> shrink range
      if(zoomAtPoint(pinchState.midX, pinchState.midY, zoomFactor)){ chart.update('none'); pinchState.dist = dist; }
    }
  }, {passive:false});
  canvas.addEventListener('touchend', e=>{
    if(e.touches.length<1) panState = null;
    if(e.touches.length<2) pinchState = null;
  });
})();

// ---------- Dependency-free 3D canvas engine (no external library needed) ----------
// Renders normalized (-1..1) point clouds and surface grids with mouse-drag
// rotation and scroll-to-zoom, using a simple rotate+orthographic projection
// with painter's-algorithm depth sorting. No WebGL/three.js required.
function normRange(v,min,max){ return max>min ? ((v-min)/(max-min))*2-1 : 0; }
/* round tick values (1, 2, 5 × 10^n) inside [lo, hi] */
function psDefaultCol(){ /* nothing selected: use the plotted Y column, not the X column */
  const y = getSelectedYCols()[0]; if(y !== undefined && columns[y]) return y;
  const i = columns.findIndex(c=>c.type==='Y'); return i >= 0 ? i : 0;
}
window.psDefaultCol = psDefaultCol;
function psNiceTicks(lo, hi, n){
  if(!(hi > lo)) return [lo];
  const raw = (hi-lo)/Math.max(1,n), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw/mag, st = (f<1.5?1:f<3?2:f<7?5:10)*mag, out = [];
  for(let v = Math.ceil(lo/st - 1e-9)*st; v <= hi + st*1e-9; v += st) out.push(Math.abs(v) < st*1e-9 ? 0 : +v.toPrecision(12));
  return out;
}
window.psNiceTicks = psNiceTicks;
/* fit parameters keep 6 significant digits (a slope of 1.2e-7 is not "0.00000") and join with a proper sign */
function psSig(v){ if(!isFinite(v)) return String(v); const a = Math.abs(v); return a !== 0 && (a < 1e-4 || a >= 1e7) ? v.toExponential(4) : String(+v.toPrecision(6)); }
function psTerm(v, unit){ return (v < 0 ? ' − ' : ' + ') + psSig(Math.abs(v)) + (unit || ''); }
function fmtNum(v){ if(!isFinite(v)) return String(v); return (Math.abs(v)<0.001 && v!==0) || Math.abs(v)>=100000 ? v.toExponential(2) : Number(v.toFixed(3)).toString(); }
function lerpColor(c1,c2,t){
  function hex2rgb(h){ h=h.replace('#',''); return [parseInt(h.substr(0,2),16),parseInt(h.substr(2,2),16),parseInt(h.substr(4,2),16)]; }
  const a=hex2rgb(c1), b=hex2rgb(c2||c1);
  const r=Math.round(a[0]+(b[0]-a[0])*t), g=Math.round(a[1]+(b[1]-a[1])*t), bl=Math.round(a[2]+(b[2]-a[2])*t);
  return `rgb(${r},${g},${bl})`;
}
// ---------- Step 5/10 (Publication): Unified Matrix, IDW XYZ Gridding, Scientific 3D Surface & Marching-Squares Labeled Contour ----------
const PS_CMAPS = {
  Viridis:   ['#440154','#482878','#3e4989','#31688e','#26828e','#1f9e89','#35b779','#6ece58','#b5de2b','#fde725'],
  Plasma:    ['#0d0887','#46039f','#7201a8','#9c179e','#bd3786','#d8576b','#ed7953','#fb9f3a','#fdca26','#f0f921'],
  Inferno:   ['#000004','#1b0c41','#4a0c6b','#781c6d','#a52c60','#cf4446','#ed6925','#fb9b06','#f7d13d','#fcffa4'],
  Magma:     ['#000004','#180f3d','#440f76','#721f81','#9e2f7f','#cd4071','#f1605d','#fd9567','#fec98d','#fcfdbf'],
  Turbo:     ['#30123b','#4662d7','#36aaf9','#1ae4b6','#72fe5e','#c7ef34','#fabb20','#f66b19','#ca2a04','#7a0403'],
  'Blue–Red':['#2c4fa3','#7b9ff9','#c0d4f5','#f4f4f4','#f4c5ad','#ee8468','#b3202a'],
  Terrain:   ['#1e5cb3','#2e8b57','#9cd05b','#e6d07a','#a67c52','#ffffff'],
  Grayscale: ['#111111','#808080','#ffffff']
};
function psGetSurfaceOpt(){
  if(!window._psSurfaceOpt){
    window._psSurfaceOpt = {colormap:'Viridis', reverse:false, wireframe:true, lighting:true, levels:9, contourLabels:true, contourFill:true, smoothFill:true, gridN:32, idwPower:2, source:'auto'};
  }
  return window._psSurfaceOpt;
}
function psSampleColormap(name, t, reverse, shade){
  const stops = (name === 'Theme Palette') ? currentColors() : (PS_CMAPS[name] || PS_CMAPS.Viridis);
  let u = Math.max(0, Math.min(1, isFinite(t) ? t : 0));
  if(reverse) u = 1 - u;
  const pos = u * Math.max(1, stops.length - 1);
  const i = Math.min(Math.max(0, Math.floor(pos)), Math.max(0, stops.length - 2));
  const f = pos - i;
  const parseHex = h => {
    let s = String(h||'#440154').replace('#','');
    if(s.length === 3) s = s[0]+s[0]+s[1]+s[1]+s[2]+s[2];
    if(s.length < 6) return [68,1,84];
    return [parseInt(s.slice(0,2),16)||0, parseInt(s.slice(2,4),16)||0, parseInt(s.slice(4,6),16)||0];
  };
  const a = parseHex(stops[i]), b = parseHex(stops[Math.min(i+1, stops.length-1)]);
  const k = (shade !== undefined && isFinite(shade)) ? shade : 1;
  const ch = (v0, v1) => Math.max(0, Math.min(255, Math.round((v0 + (v1 - v0) * f) * k)));
  return [ch(a[0],b[0]), ch(a[1],b[1]), ch(a[2],b[2])];
}
function psColorCss(name, t, reverse, shade){
  const [r,g,b] = psSampleColormap(name, t, reverse, shade);
  return `rgb(${r},${g},${b})`;
}
function psGridXYZ(xs, ys, zs, opts){
  const o = opts || {};
  const nPts = Math.min(xs.length, ys.length, zs.length);
  const pts = [];
  let xLo = Infinity, xHi = -Infinity, yLo = Infinity, yHi = -Infinity;
  for(let i=0; i<nPts; i++){
    const x = +xs[i], y = +ys[i], z = +zs[i];
    if(!isFinite(x) || !isFinite(y) || !isFinite(z)) continue;
    pts.push({x, y, z});
    if(x<xLo) xLo=x; if(x>xHi) xHi=x;
    if(y<yLo) yLo=y; if(y>yHi) yHi=y;
  }
  if(pts.length < 3) return null;
  const xMin = isFinite(o.xMin) ? +o.xMin : xLo;
  const xMax = isFinite(o.xMax) ? +o.xMax : (xHi===xLo ? xLo+1 : xHi);
  const yMin = isFinite(o.yMin) ? +o.yMin : yLo;
  const yMax = isFinite(o.yMax) ? +o.yMax : (yHi===yLo ? yLo+1 : yHi);
  const nx = Math.max(4, Math.min(120, Math.round(o.nx || 32)));
  const ny = Math.max(4, Math.min(120, Math.round(o.ny || 32)));
  const power = Math.max(0.5, Math.min(8, Number.isFinite(+o.power) ? +o.power : 2));
  const halfP = power / 2;
  const dx = (xMax - xMin) / (nx - 1 || 1), dy = (yMax - yMin) / (ny - 1 || 1);
  const xVals = [], yVals = [], grid = [];
  for(let j=0; j<nx; j++) xVals.push(xMin + j * dx);
  for(let i=0; i<ny; i++) yVals.push(yMin + i * dy);
  const spanX = (xMax - xMin) || 1, spanY = (yMax - yMin) || 1;
  const eps2 = 1e-24;
  let zMin = Infinity, zMax = -Infinity;
  for(let i=0; i<ny; i++){
    const row = new Array(nx), y = yVals[i];
    for(let j=0; j<nx; j++){
      const x = xVals[j];
      let exactSum = 0, exactCnt = 0, wSum = 0, zSum = 0;
      for(let k=0; k<pts.length; k++){
        const p = pts[k];
        const ux = (x - p.x) / spanX, uy = (y - p.y) / spanY;
        const d2 = ux*ux + uy*uy;
        if(d2 < eps2){ exactSum += p.z; exactCnt++; continue; }
        const w = (halfP === 1) ? (1 / d2) : Math.pow(d2, -halfP);
        wSum += w; zSum += w * p.z;
      }
      const zv = exactCnt ? (exactSum / exactCnt) : (zSum / wSum);
      row[j] = zv;
      if(isFinite(zv)){ if(zv < zMin) zMin = zv; if(zv > zMax) zMax = zv; }
    }
    grid.push(row);
  }
  if(!isFinite(zMin) || !isFinite(zMax)) return null;
  if(zMin === zMax) zMax = zMin + 1;
  return { grid, nx, ny, xRange:[xMin, xMax], yRange:[yMin, yMax], zRange:[zMin, zMax], xVals, yVals, dataPoints: pts };
}
function psMatrixFromSheet(sh, cols){
  const sheet = sh || (sheets && sheets[activeSheetIdx]);
  const cList = cols || columns || [];
  if(!cList.length) return null;
  const rTotal = sheet && Number.isInteger(sheet.numRows) ? sheet.numRows : numRows;
  const rawRows = [];
  for(let i=0; i<rTotal; i++){
    if(_psRowMasked(i)) continue;
    const row = cList.map(c=>{ const v = parseFloat(c.values[i]); return isFinite(v) ? v : NaN; });
    if(row.some(isFinite)) rawRows.push(row);
  }
  if(rawRows.length < 2 || cList.length < 2) return null;
  const ny = rawRows.length, nx = cList.length;
  let zMin = Infinity, zMax = -Infinity;
  for(let i=0; i<ny; i++) for(let j=0; j<nx; j++){
    const v = rawRows[i][j];
    if(isFinite(v)){ if(v<zMin) zMin=v; if(v>zMax) zMax=v; }
  }
  if(!isFinite(zMin) || !isFinite(zMax)) return null;
  if(zMin === zMax) zMax = zMin + 1;
  const m = (sheet && sheet.matrix) || {};
  let x0 = isFinite(+m.x0) ? +m.x0 : NaN, x1 = isFinite(+m.x1) ? +m.x1 : NaN;
  if(!isFinite(x0) || !isFinite(x1)){
    const hdrNums = cList.map(c=>{ const mt = String(c.longName||'').match(/x\s*=\s*([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/i); return mt ? parseFloat(mt[1]) : NaN; });
    if(hdrNums.every(isFinite)){ x0 = hdrNums[0]; x1 = hdrNums[hdrNums.length-1]; }
    else { x0 = 1; x1 = nx; }
  }
  if(x0 === x1) x1 = x0 + 1;
  let y0 = isFinite(+m.y0) ? +m.y0 : 1, y1 = isFinite(+m.y1) ? +m.y1 : ny;
  if(y0 === y1) y1 = y0 + 1;
  return {
    source:'matrix', grid: rawRows, nx, ny,
    xRange:[x0, x1], yRange:[y0, y1], zRange:[zMin, zMax],
    xLabel: m.xLabel || 'X', yLabel: m.yLabel || 'Y', zLabel: m.zLabel || 'Z',
    sourceName: (sheet && sheet.name) || 'Matrix'
  };
}
function psResolveSurfaceData(){
  const opt = psGetSurfaceOpt();
  const sh = sheets && sheets[activeSheetIdx];
  const eqSrc = window._lastCustomFit3D || window._lastEquationOnly3D;
  const resolveEq = () => {
    if(!eqSrc) return null;
    const N = Math.max(8, Math.min(90, Math.round(opt.gridN || 32)));
    const {fn, params, xRange, yRange, xLabel, yLabel, zLabel, dataPoints} = eqSrc;
    const grid = [];
    let zMin = Infinity, zMax = -Infinity;
    for(let i=0; i<=N; i++){
      const row = [], yv = yRange[0] + (yRange[1] - yRange[0]) * i / N;
      for(let j=0; j<=N; j++){
        const xv = xRange[0] + (xRange[1] - xRange[0]) * j / N;
        let zv; try{ zv = (params && params.length) ? fn(...params, xv, yv) : fn(xv, yv); }catch(_){ zv = NaN; }
        if(isFinite(zv)){ if(zv<zMin) zMin=zv; if(zv>zMax) zMax=zv; }
        row.push(zv);
      }
      grid.push(row);
    }
    if(!isFinite(zMin) || !isFinite(zMax)) return null;
    if(zMin === zMax) zMax = zMin + 1;
    return {
      source: window._lastCustomFit3D ? 'fit3d' : 'eq3d',
      fitted: !!(window._lastCustomFit3D && params && params.length),
      grid, nx: N+1, ny: N+1, xRange, yRange, zRange:[zMin, zMax],
      xLabel: xLabel || 'X', yLabel: yLabel || 'Y', zLabel: zLabel || 'Z',
      dataPoints: dataPoints || null
    };
  };
  const resolveXYZ = () => {
    const yCis = getSelectedYCols();
    const yCi = yCis[0] !== undefined ? yCis[0] : columns.findIndex(c=>c && c.type==='Y');
    const xCi = getXColForY(yCi >= 0 ? yCi : 0);
    const zEl = document.getElementById('zColSelect');
    let zCi = zEl && zEl.value !== '' ? +zEl.value : -1;
    if(!(columns[zCi]) || zCi === xCi || zCi === yCi){
      const cand = columns.findIndex((c,i)=>i!==xCi && i!==yCi && c && c.type!=='none' && c.type!=='disregard');
      if(cand >= 0) zCi = cand;
    }
    if(!columns[xCi] || yCi < 0 || !columns[yCi] || zCi < 0 || !columns[zCi] || xCi===yCi || yCi===zCi || xCi===zCi) return null;
    const xs=[], ys=[], zs=[];
    const nR = Math.min(numRows, columns[xCi].values.length, columns[yCi].values.length, columns[zCi].values.length);
    for(let r=0; r<nR; r++){
      if(_psRowMasked(r)) continue;
      const xv = parseFloat(columns[xCi].values[r]), yv = parseFloat(columns[yCi].values[r]), zv = parseFloat(columns[zCi].values[r]);
      if(isNaN(xv) || isNaN(yv) || isNaN(zv)) continue;
      xs.push(xv); ys.push(yv); zs.push(zv);
    }
    const g = psGridXYZ(xs, ys, zs, { nx: opt.gridN || 32, ny: opt.gridN || 32, power: opt.idwPower || 2 });
    if(!g) return null;
    return Object.assign(g, {
      source: 'xyz',
      xLabel: columns[xCi].longName || columns[xCi].name,
      yLabel: columns[yCi].longName || columns[yCi].name,
      zLabel: columns[zCi].longName || columns[zCi].name
    });
  };
  if(opt.source === 'matrix' || (opt.source === 'auto' && sh && sh.isMatrix)){
    const mRes = psMatrixFromSheet(sh, columns);
    if(mRes) return mRes;
  }
  if(opt.source === 'xyz') return resolveXYZ() || resolveEq();
  if(opt.source === 'eq') return resolveEq() || resolveXYZ();
  if(eqSrc && !window._psSurfacePreferXYZ) return resolveEq() || resolveXYZ();
  return resolveXYZ() || resolveEq();
}
function psMarchingSquares(grid, level){
  const ny = grid.length, nx = ny ? grid[0].length : 0;
  const segs = [];
  if(ny < 2 || nx < 2) return segs;
  const nudge = Math.max(1e-12, Math.abs(level) * 1e-12);
  const val = z => (z === level ? z - nudge : z);
  const interp = (v0, v1) => {
    const d = v1 - v0;
    return Math.abs(d) < 1e-18 ? 0.5 : (level - v0) / d;
  };
  for(let i=0; i<ny-1; i++){
    for(let j=0; j<nx-1; j++){
      const z0 = val(grid[i][j]), z1 = val(grid[i][j+1]), z2 = val(grid[i+1][j+1]), z3 = val(grid[i+1][j]);
      if(!isFinite(z0) || !isFinite(z1) || !isFinite(z2) || !isFinite(z3)) continue;
      const mask = (z0>level?1:0) | (z1>level?2:0) | (z2>level?4:0) | (z3>level?8:0);
      if(mask === 0 || mask === 15) continue;
      const eBottom = () => [j + interp(z0, z1), i];
      const eRight  = () => [j + 1, i + interp(z1, z2)];
      const eTop    = () => [j + interp(z3, z2), i + 1];
      const eLeft   = () => [j, i + interp(z0, z3)];
      if(mask === 5){
        const zc = 0.25 * (z0 + z1 + z2 + z3);
        if(zc >= level){ segs.push([eLeft(), eTop()]); segs.push([eBottom(), eRight()]); }
        else { segs.push([eLeft(), eBottom()]); segs.push([eTop(), eRight()]); }
      } else if(mask === 10){
        const zc = 0.25 * (z0 + z1 + z2 + z3);
        if(zc >= level){ segs.push([eLeft(), eBottom()]); segs.push([eTop(), eRight()]); }
        else { segs.push([eLeft(), eTop()]); segs.push([eBottom(), eRight()]); }
      } else {
        const edgePts = [];
        if((mask & 1) !== ((mask >> 1) & 1)) edgePts.push(eBottom());
        if(((mask >> 1) & 1) !== ((mask >> 2) & 1)) edgePts.push(eRight());
        if(((mask >> 2) & 1) !== ((mask >> 3) & 1)) edgePts.push(eTop());
        if(((mask >> 3) & 1) !== (mask & 1)) edgePts.push(eLeft());
        if(edgePts.length >= 2) segs.push([edgePts[0], edgePts[1]]);
      }
    }
  }
  return segs;
}
function psStitchContourPolylines(rawSegs){
  if(!rawSegs || !rawSegs.length) return [];
  const segs = rawSegs.filter(s=>s && Math.hypot(s[1][0]-s[0][0], s[1][1]-s[0][1]) > 1e-8);
  if(!segs.length) return [];
  const keyOf = p => Math.round(p[0]*1e4) + ',' + Math.round(p[1]*1e4);
  const adj = new Map(), used = new Uint8Array(segs.length);
  segs.forEach((s, idx)=>{
    const k0 = keyOf(s[0]), k1 = keyOf(s[1]);
    if(!adj.has(k0)) adj.set(k0, []);
    if(!adj.has(k1)) adj.set(k1, []);
    adj.get(k0).push(idx);
    adj.get(k1).push(idx);
  });
  const walkFrom = (startSeg, startAtEnd) => {
    used[startSeg] = 1;
    const poly = startAtEnd ? [segs[startSeg][1], segs[startSeg][0]] : [segs[startSeg][0], segs[startSeg][1]];
    let extending = true;
    while(extending){
      extending = false;
      const tailKey = keyOf(poly[poly.length - 1]);
      const list = adj.get(tailKey) || [];
      for(const si of list){
        if(used[si]) continue;
        used[si] = 1;
        const s = segs[si];
        poly.push(keyOf(s[0]) === tailKey ? s[1] : s[0]);
        extending = true;
        break;
      }
    }
    return poly;
  };
  const polys = [];
  for(const [k, list] of adj.entries()){
    if(list.length === 1 && !used[list[0]]){
      const si = list[0];
      polys.push(walkFrom(si, keyOf(segs[si][1]) === k));
    }
  }
  for(let i=0; i<segs.length; i++){
    if(!used[i]) polys.push(walkFrom(i, false));
  }
  return polys;
}
function psUpdateMatrixBanner(sh){
  const el = document.getElementById('psMatrixBanner'); if(!el) return;
  if(!sh || !sh.isMatrix){ el.style.display = 'none'; el.innerHTML = ''; return; }
  const m = sh.matrix || {};
  const C = (sh.columns || columns || []).length, R = sh.numRows || numRows || 0;
  const x0 = isFinite(+m.x0) ? +m.x0 : 1, x1 = isFinite(+m.x1) ? +m.x1 : Math.max(2, C);
  const y0 = isFinite(+m.y0) ? +m.y0 : 1, y1 = isFinite(+m.y1) ? +m.y1 : Math.max(2, R);
  el.style.display = 'flex';
  el.innerHTML = `<span class="mx-meta">▦ Matrix Sheet (${R} × ${C}) · X: [${fmtNum(x0)} .. ${fmtNum(x1)}] · Y: [${fmtNum(y0)} .. ${fmtNum(y1)}]</span>`+
    `<button class="btn" id="mxBtnSurf" type="button">⛰ 3D Surface</button>`+
    `<button class="btn" id="mxBtnCont" type="button">🗺 Contour Plot</button>`+
    `<button class="btn" id="mxBtnHeat" type="button">🌡 Heatmap</button>`+
    `<button class="btn" id="mxBtnBounds" type="button">⚙ Matrix Range…</button>`;
  document.getElementById('mxBtnSurf').onclick = ()=>{ psGetSurfaceOpt().source='auto'; document.getElementById('chartTypeSelect').value='surface3d'; updateZColRowVisibility(); switchView('graph'); plotGraph(); };
  document.getElementById('mxBtnCont').onclick = ()=>{ psGetSurfaceOpt().source='auto'; document.getElementById('chartTypeSelect').value='contour'; updateZColRowVisibility(); switchView('graph'); plotGraph(); };
  document.getElementById('mxBtnHeat').onclick = ()=>{ const hb = document.getElementById('mMatrixHeat'); if(hb) hb.click(); };
  document.getElementById('mxBtnBounds').onclick = ()=>psOpenMatrixBoundsDialog();
}
function psOpenMatrixBoundsDialog(){
  const sh = sheets[activeSheetIdx];
  if(!sh || !sh.isMatrix) return setStatus('Switch to a Matrix sheet first.');
  const m = sh.matrix || (sh.matrix = {x0:1, x1:Math.max(2,columns.length), y0:1, y1:Math.max(2,numRows)});
  showPrompt('Matrix X / Y Coordinates', `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">`+
    `<label>X from<br><input class="num" id="mbX0" style="width:100%" value="${isFinite(+m.x0)?m.x0:1}"></label>`+
    `<label>X to<br><input class="num" id="mbX1" style="width:100%" value="${isFinite(+m.x1)?m.x1:columns.length}"></label>`+
    `<label>Y from<br><input class="num" id="mbY0" style="width:100%" value="${isFinite(+m.y0)?m.y0:1}"></label>`+
    `<label>Y to<br><input class="num" id="mbY1" style="width:100%" value="${isFinite(+m.y1)?m.y1:numRows}"></label>`+
    `<label>X label<br><input class="num" id="mbXL" style="width:100%" value="${psEsc(m.xLabel||'X')}"></label>`+
    `<label>Y label<br><input class="num" id="mbYL" style="width:100%" value="${psEsc(m.yLabel||'Y')}"></label>`+
    `<label style="grid-column:1/-1">Z label<br><input class="num" id="mbZL" style="width:100%" value="${psEsc(m.zLabel||'Z')}"></label></div>`, ()=>{
    const x0=parseFloat(document.getElementById('mbX0').value), x1=parseFloat(document.getElementById('mbX1').value);
    const y0=parseFloat(document.getElementById('mbY0').value), y1=parseFloat(document.getElementById('mbY1').value);
    if(![x0,x1,y0,y1].every(isFinite) || x0===x1 || y0===y1) return setStatus('Enter valid non-degenerate X and Y bounds.');
    snapshotState();
    sh.matrix = { x0, x1, y0, y1, xLabel:document.getElementById('mbXL').value.trim()||'X', yLabel:document.getElementById('mbYL').value.trim()||'Y', zLabel:document.getElementById('mbZL').value.trim()||'Z' };
    const C = columns.length;
    columns.forEach((c, j)=>{ const xv = x0 + (x1 - x0) * j / (C - 1 || 1); c.longName = 'x=' + (+xv.toPrecision(4)); });
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    if(chart || document.getElementById('canvas3dWrap').classList.contains('active') || document.getElementById('mainChart')._isContour) plotGraph();
    setStatus('Matrix coordinate bounds updated.');
  });
}
function psOpenXYZMatrixDialog(){
  if(columns.length < 3) return setStatus('XYZ Gridding requires at least 3 columns (X, Y, Z).');
  const opts = (defIdx) => columns.map((c,i)=>`<option value="${i}"${i===defIdx?' selected':''}>${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  const yDef = Math.max(0, getSelectedYCols()[0] !== undefined ? getSelectedYCols()[0] : columns.findIndex(c=>c.type==='Y'));
  const xDef = getXColForY(yDef);
  const zEl = document.getElementById('zColSelect');
  let zDef = zEl && zEl.value!=='' ? +zEl.value : columns.findIndex((c,i)=>i!==xDef && i!==yDef);
  if(zDef < 0 || zDef===xDef || zDef===yDef){ const free = columns.map((c,i)=>i).filter(i=>i!==xDef && i!==yDef); zDef = free.find(i=>columns[i].values.slice(0,50).some(v=>String(v??'').trim()!=='' && isFinite(+v))) ?? free[0]; }
  showPrompt('XYZ Gridding → Matrix Sheet (IDW)', `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">`+
    `<label>X column<br><select class="num" id="xgX" style="width:100%">${opts(xDef)}</select></label>`+
    `<label>Y column<br><select class="num" id="xgY" style="width:100%">${opts(yDef)}</select></label>`+
    `<label>Z column<br><select class="num" id="xgZ" style="width:100%">${opts(zDef)}</select></label></div>`+
    `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:8px">`+
    `<label>Grid Rows (Y)<br><input class="num" type="number" id="xgNY" min="4" max="100" value="30" style="width:100%"></label>`+
    `<label>Grid Cols (X)<br><input class="num" type="number" id="xgNX" min="4" max="100" value="30" style="width:100%"></label>`+
    `<label>IDW Power (p)<br><input class="num" type="number" id="xgPow" min="0.5" max="8" step="0.5" value="2" style="width:100%"></label></div>`+
    `<p class="small" style="margin-top:8px">Interpolates scattered (X, Y, Z) observations onto a uniform rectangular Matrix using Inverse Distance Weighting (masked rows excluded).</p>`, ()=>{
    const xi=+document.getElementById('xgX').value, yi=+document.getElementById('xgY').value, zi=+document.getElementById('xgZ').value;
    if(xi===yi || yi===zi || xi===zi) return setStatus('Choose three distinct columns for X, Y and Z.');
    const xs=[], ys=[], zs=[];
    for(let r=0; r<numRows; r++){
      if(_psRowMasked(r)) continue;
      const xv=parseFloat(columns[xi].values[r]), yv=parseFloat(columns[yi].values[r]), zv=parseFloat(columns[zi].values[r]);
      if(isNaN(xv)||isNaN(yv)||isNaN(zv)) continue;
      xs.push(xv); ys.push(yv); zs.push(zv);
    }
    const g = psGridXYZ(xs, ys, zs, {
      nx: parseInt(document.getElementById('xgNX').value,10) || 30,
      ny: parseInt(document.getElementById('xgNY').value,10) || 30,
      power: parseFloat(document.getElementById('xgPow').value) || 2
    });
    if(!g) return setStatus('Need at least 3 valid numeric (X, Y, Z) rows.');
    const meta = {
      x0:g.xRange[0], x1:g.xRange[1], y0:g.yRange[0], y1:g.yRange[1],
      xLabel: columns[xi].longName||columns[xi].name,
      yLabel: columns[yi].longName||columns[yi].name,
      zLabel: columns[zi].longName||columns[zi].name
    };
    addSheet();
    const sh = sheets[activeSheetIdx];
    sh.name = 'Matrix' + (sheets.filter(s=>s.isMatrix).length + 1);
    sh.isMatrix = true;
    sh.matrix = meta;
    columns.length = 0;
    for(let j=0; j<g.nx; j++){
      const vals = [];
      for(let i=0; i<g.ny; i++) vals.push(String(+g.grid[i][j].toPrecision(8)));
      columns.push({name: colLetter(j), longName: 'x=' + (+g.xVals[j].toPrecision(4)), type:'Y', values: vals});
    }
    numRows = g.ny;
    sh.columns = columns; sh.numRows = numRows;
    renderSheet(); renderSheetTabs(); scheduleAutosave();
    setStatus(`Gridded ${g.dataPoints.length} XYZ points into Matrix ${g.ny} × ${g.nx} (IDW). Click "3D Surface" or "Contour Plot" in the Matrix banner.`);
  });
}
function psOpenSurfaceOptDialog(){
  const o = psGetSurfaceOpt();
  const cmapOpts = Object.keys(PS_CMAPS).concat(['Theme Palette']).map(k=>`<option value="${k}"${o.colormap===k?' selected':''}>${k}</option>`).join('');
  showPrompt('Surface & Contour Settings', `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">`+
    `<label>Colormap<br><select class="num" id="soMap" style="width:100%">${cmapOpts}</select></label>`+
    `<label>Contour levels<br><input class="num" type="number" id="soLv" min="2" max="25" value="${o.levels}" style="width:100%"></label>`+
    `<label>XYZ / Eq Grid N<br><input class="num" type="number" id="soGN" min="8" max="80" value="${o.gridN}" style="width:100%"></label>`+
    `<label>IDW Power (p)<br><input class="num" type="number" id="soPow" min="0.5" max="8" step="0.5" value="${o.idwPower}" style="width:100%"></label></div>`+
    `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px">`+
    `<label><input type="checkbox" id="soRev"${o.reverse?' checked':''}> Reverse colors</label>`+
    `<label><input type="checkbox" id="soWire"${o.wireframe?' checked':''}> 3D wireframe</label>`+
    `<label><input type="checkbox" id="soLight"${o.lighting?' checked':''}> 3D lighting</label>`+
    `<label><input type="checkbox" id="soFill"${o.contourFill?' checked':''}> Contour color fill</label>`+
    `<label><input type="checkbox" id="soSmooth"${o.smoothFill?' checked':''}> Smooth fill</label>`+
    `<label><input type="checkbox" id="soLab"${o.contourLabels?' checked':''}> Inline level labels</label></div>`, ()=>{
    o.colormap = document.getElementById('soMap').value;
    o.levels = Math.max(2, Math.min(25, parseInt(document.getElementById('soLv').value,10)||9));
    o.gridN = Math.max(8, Math.min(80, parseInt(document.getElementById('soGN').value,10)||32));
    o.idwPower = Math.max(0.5, Math.min(8, parseFloat(document.getElementById('soPow').value)||2));
    o.reverse = document.getElementById('soRev').checked;
    o.wireframe = document.getElementById('soWire').checked;
    o.lighting = document.getElementById('soLight').checked;
    o.contourFill = document.getElementById('soFill').checked;
    o.smoothFill = document.getElementById('soSmooth').checked;
    o.contourLabels = document.getElementById('soLab').checked;
    const t = document.getElementById('chartTypeSelect').value;
    if(t!=='surface3d' && t!=='contour') document.getElementById('chartTypeSelect').value = 'contour';
    plotGraph();
    setStatus('Surface & Contour settings updated.');
  });
}

class Mini3D{
  constructor(canvas){
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rotX = -0.45; this.rotY = 0.65; this.zoom = 1;
    this.dragging = false; this.lastX = 0; this.lastY = 0;
    this.scene = null;
    this._bindEvents();
  }
  resetView(){ this.rotX = -0.45; this.rotY = 0.65; this.zoom = 1; this.render(); }
  _bindEvents(){
    const c = this.canvas;
    c.addEventListener('pointerdown', e=>{
      this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY;
      c.classList.add('dragging');
      try{ c.setPointerCapture(e.pointerId); }catch(err){}
    });
    c.addEventListener('pointermove', e=>{
      if(!this.dragging) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.rotY += dx*0.010;
      this.rotX = Math.max(-1.5, Math.min(1.5, this.rotX + dy*0.010));
      this.render();
    });
    c.addEventListener('pointerup', ()=>{ this.dragging = false; c.classList.remove('dragging'); });
    c.addEventListener('pointerleave', ()=>{ this.dragging = false; c.classList.remove('dragging'); });
    c.addEventListener('wheel', e=>{
      e.preventDefault();
      this.zoom = Math.max(0.3, Math.min(4, this.zoom * (e.deltaY < 0 ? 1.08 : 0.93)));
      this.render();
    }, {passive:false});
    // Pointer events already unify mouse/touch/pen for single-finger rotate above;
    // pinch-to-zoom needs its own two-finger touch handling since there's no pointer-event equivalent.
    let pinchStartDist = null, pinchStartZoom = 1;
    c.addEventListener('touchstart', e=>{
      if(e.touches.length===2){
        e.preventDefault();
        this.dragging = false;
        const [t1,t2] = e.touches;
        pinchStartDist = Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY);
        pinchStartZoom = this.zoom;
      }
    }, {passive:false});
    c.addEventListener('touchmove', e=>{
      if(e.touches.length===2 && pinchStartDist){
        e.preventDefault();
        const [t1,t2] = e.touches;
        const dist = Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY);
        this.zoom = Math.max(0.3, Math.min(4, pinchStartZoom * (dist/pinchStartDist)));
        this.render();
      }
    }, {passive:false});
    c.addEventListener('touchend', e=>{ if(e.touches.length<2) pinchStartDist = null; });
  }
  resize(){
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = Math.max(200, Math.floor(rect.width));
    this.canvas.height = Math.max(200, Math.floor(rect.height));
  }
  project(x,y,z){
    const cy=Math.cos(this.rotY), sy=Math.sin(this.rotY);
    const cx=Math.cos(this.rotX), sx=Math.sin(this.rotX);
    const x1 = x*cy - z*sy;
    const z1 = x*sy + z*cy;
    const y1 = y*cx - z1*sx;
    const z2 = y*sx + z1*cx;
    const W = this.canvas.width, H = this.canvas.height, scale = Math.max(Math.min(W, H) * 0.18, Math.min(W * 0.30, H * 0.30, (W - 110) / 2.84)) * this.zoom; /* leaves room for axis labels */
    return { x: this.canvas.width/2 + x1*scale, y: this.canvas.height/2 - y1*scale, depth: z2 };
  }
  render(){
    const {ctx, canvas} = this;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!this.scene) return;
    const _th = window._psInkSet ? window._psInkSet() : null;
    const inkDim = _th ? _th.dim : (getComputedStyle(document.body).getPropertyValue('--ink-dim') || '#888').trim();
    const ink = _th ? _th.ink : (getComputedStyle(document.body).getPropertyValue('--ink') || '#222').trim();
    this._drawBox(inkDim);
    if(this.scene.mode==='scatter') this._drawScatter();
    if(this.scene.mode==='surface') this._drawSurface();
    this._drawAxisLabels(ink);
  }
  _corners(){
    const c=[];
    [-1,1].forEach(x=>[-1,1].forEach(y=>[-1,1].forEach(z=>c.push([x,y,z]))));
    return c;
  }
  _drawBox(color){
    const {ctx} = this;
    const corners = this._corners();
    const pts = {};
    corners.forEach(p=>{ pts[p.join(',')] = this.project(p[0],p[1],p[2]); });
    const edges = [];
    corners.forEach(p=>{
      for(let dim=0; dim<3; dim++){
        if(p[dim]===-1){
          const q = p.slice(); q[dim] = 1;
          edges.push([p,q]);
        }
      }
    });
    ctx.strokeStyle = color; ctx.globalAlpha = 0.22; ctx.lineWidth = 0.75;
    [-0.5, 0, 0.5].forEach(t=>{
      const p0=this.project(t,-1,-1), p1=this.project(t,-1,1);
      ctx.beginPath(); ctx.moveTo(p0.x,p0.y); ctx.lineTo(p1.x,p1.y); ctx.stroke();
      const q0=this.project(-1,-1,t), q1=this.project(1,-1,t);
      ctx.beginPath(); ctx.moveTo(q0.x,q0.y); ctx.lineTo(q1.x,q1.y); ctx.stroke();
      const h0=this.project(-1,t,-1), h1=this.project(1,t,-1);
      ctx.beginPath(); ctx.moveTo(h0.x,h0.y); ctx.lineTo(h1.x,h1.y); ctx.stroke();
    });
    ctx.globalAlpha = 0.42; ctx.lineWidth = 1;
    edges.forEach(([a,b])=>{
      const pa = pts[a.join(',')], pb = pts[b.join(',')];
      ctx.beginPath(); ctx.moveTo(pa.x,pa.y); ctx.lineTo(pb.x,pb.y); ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
  /* ticks at round values on the three visible box edges, labels pushed away from the box centre */
  _drawAxisLabels(color){
    const {ctx, canvas, scene} = this;
    if(!scene || !scene.ranges) return;
    const r = scene.ranges, c0 = this.project(0,0,0), W = canvas.width, H = canvas.height;
    const edges = [ /* candidate edges per axis: the one furthest from the centre on screen is labelled */
      {k:'x', name: scene.axisLabels.x||'X', at:(t,s)=>[t,-1,s], sides:[-1,1]},
      {k:'z', name: scene.axisLabels.z||'Y', at:(t,s)=>[s,-1,t], sides:[-1,1]},
      {k:'y', name: scene.axisLabels.y||'Z', at:(t,s)=>[s[0],t,s[1]], sides:[[-1,-1],[-1,1],[1,-1],[1,1]]}
    ];
    ctx.save();
    edges.forEach(e=>{
      const score = s=>{ const m = this.project(...e.at(0,s)); return e.k==='y' ? -m.x : m.y; };
      const side = e.sides.slice().sort((a,b)=>score(b)-score(a))[0], range = r[e.k];
      const p0 = this.project(...e.at(-1,side)), p1 = this.project(...e.at(1,side)), m = this.project(...e.at(0,side));
      let nx = -(p1.y-p0.y), ny = p1.x-p0.x; const L = Math.hypot(nx,ny); if(L < 12) return;
      nx /= L; ny /= L; if((m.x-c0.x)*nx + (m.y-c0.y)*ny < 0){ nx=-nx; ny=-ny; }
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p0.x,p0.y); ctx.lineTo(p1.x,p1.y); ctx.stroke();
      ctx.font = '11px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = nx < -0.35 ? 'right' : (nx > 0.35 ? 'left' : 'center');
      let widest = 0;
      psNiceTicks(range[0], range[1], Math.max(2, Math.min(6, Math.floor(L/34)))).forEach(v=>{
        const q = this.project(...e.at(normRange(v, range[0], range[1]), side)), txt = fmtNum(v);
        ctx.beginPath(); ctx.moveTo(q.x,q.y); ctx.lineTo(q.x+nx*5,q.y+ny*5); ctx.stroke();
        ctx.fillText(txt, q.x+nx*10, q.y+ny*11); widest = Math.max(widest, ctx.measureText(txt).width);
      });
      ctx.font = '600 12px sans-serif';
      let ang = Math.atan2(p1.y-p0.y, p1.x-p0.x); if(ang > Math.PI/2) ang -= Math.PI; else if(ang <= -Math.PI/2) ang += Math.PI;
      const off = 20 + widest*Math.abs(nx) + 9, half = ctx.measureText(e.name).width/2;
      const ex = Math.abs(Math.cos(ang))*half + 8, ey = Math.abs(Math.sin(ang))*half + 8;
      ctx.translate(Math.max(ex, Math.min(W-ex, m.x+nx*off)), Math.max(ey, Math.min(H-ey, m.y+ny*off))); ctx.rotate(ang);
      ctx.textAlign = 'center'; ctx.fillText(e.name, 0, 0);
      ctx.rotate(-ang); ctx.translate(-Math.max(ex, Math.min(W-ex, m.x+nx*off)), -Math.max(ey, Math.min(H-ey, m.y+ny*off)));
    });
    ctx.restore();
    if(scene.mode === 'surface' && scene.ranges.y && canvas.width > 260){
      const o = psGetSurfaceOpt();
      const bx = canvas.width - 74, bw = 13, by = 34, bh = Math.max(80, Math.min(220, canvas.height - 84));
      if(typeof window.psDrawColorbar === 'function'){
        window.psDrawColorbar(ctx, {
          x: bx, y: by, w: bw, h: bh, lo: r.y[0], hi: r.y[1],
          sampleFn: t => psColorCss(o.colormap, t, o.reverse),
          ink: color, dim: color, title: scene.axisLabels.y || 'Z', fmtFn: fmtNum
        });
      } else {
        for(let k=0; k<bh; k++){
          const t = 1 - k / Math.max(1, bh - 1);
          ctx.fillStyle = psColorCss(o.colormap, t, o.reverse);
          ctx.fillRect(bx, by + k, bw, 1.5);
        }
        ctx.strokeStyle = color; ctx.globalAlpha = 0.6; ctx.lineWidth = 1;
        ctx.strokeRect(bx+0.5, by+0.5, bw, bh);
        ctx.globalAlpha = 1; ctx.fillStyle = color; ctx.font = '10.5px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(fmtNum(r.y[1]), bx + bw + 4, by + 8);
        ctx.fillText(fmtNum((r.y[0]+r.y[1])/2), bx + bw + 4, by + bh/2 + 3);
        ctx.fillText(fmtNum(r.y[0]), bx + bw + 4, by + bh);
      }
    }
  }
  _drawScatter(){
    const {ctx, scene} = this;
    const projected = scene.points.map(p=>Object.assign({}, p, this.project(p.nx,p.ny,p.nz)));
    projected.sort((a,b)=>a.depth-b.depth);
    projected.forEach(p=>{
      ctx.beginPath();
      ctx.fillStyle = p.color || '#2C6E9E'; ctx.globalAlpha = 0.72 + 0.28*Math.max(0, Math.min(1, (p.depth+1.7)/3.4));
      ctx.arc(p.x, p.y, Math.max(2.5, 4.4 + p.depth*0.7), 0, Math.PI*2);
      ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.8; ctx.stroke();
    });
  }
  _drawSurface(){
    const {ctx, scene} = this;
    const grid = scene.grid;
    const rows = grid.length, cols = grid[0] ? grid[0].length : 0;
    if(rows < 2 || cols < 2) return;
    const opt = psGetSurfaceOpt();
    const cy=Math.cos(this.rotY), sy=Math.sin(this.rotY), cx=Math.cos(this.rotX), sx=Math.sin(this.rotX);
    const toCam = p => {
      const x1=p.nx*cy-p.nz*sy, z1=p.nx*sy+p.nz*cy;
      return [x1, p.ny*cx-z1*sx, p.ny*sx+z1*cx];
    };
    const quads = [];
    for(let i=0;i<rows-1;i++){
      for(let j=0;j<cols-1;j++){
        const p1=grid[i][j], p2=grid[i][j+1], p3=grid[i+1][j+1], p4=grid[i+1][j];
        if(!p1||!p2||!p3||!p4||!isFinite(p1.ny)||!isFinite(p2.ny)||!isFinite(p3.ny)||!isFinite(p4.ny)) continue;
        const pr1=this.project(p1.nx,p1.ny,p1.nz), pr2=this.project(p2.nx,p2.ny,p2.nz);
        const pr3=this.project(p3.nx,p3.ny,p3.nz), pr4=this.project(p4.nx,p4.ny,p4.nz);
        const depth = (pr1.depth+pr2.depth+pr3.depth+pr4.depth)/4;
        const yAvg = (p1.ny+p2.ny+p3.ny+p4.ny)/4;
        let shade = 1;
        if(opt.lighting){
          const c1=toCam(p1), c2=toCam(p2), c4=toCam(p4);
          const ax=c2[0]-c1[0], ay=c2[1]-c1[1], az=c2[2]-c1[2];
          const bx=c4[0]-c1[0], by=c4[1]-c1[1], bz=c4[2]-c1[2];
          const nx=ay*bz-az*by, ny=az*bx-ax*bz, nz=ax*by-ay*bx;
          const nm=Math.hypot(nx,ny,nz)||1;
          const dot = Math.abs((0.3*nx + 0.5*ny + 0.8*nz) / nm);
          shade = 0.74 + 0.34 * dot;
        }
        quads.push({pr1,pr2,pr3,pr4, depth, yAvg, shade});
      }
    }
    quads.sort((a,b)=>a.depth-b.depth);
    quads.forEach(q=>{
      const t = (q.yAvg+1)/2;
      const color = psColorCss(opt.colormap, t, opt.reverse, q.shade);
      ctx.beginPath();
      ctx.moveTo(q.pr1.x,q.pr1.y); ctx.lineTo(q.pr2.x,q.pr2.y); ctx.lineTo(q.pr3.x,q.pr3.y); ctx.lineTo(q.pr4.x,q.pr4.y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if(opt.wireframe){ ctx.strokeStyle='rgba(0,0,0,0.22)'; ctx.lineWidth=0.55; ctx.stroke(); }
      else { ctx.strokeStyle=color; ctx.lineWidth=0.6; ctx.stroke(); }
    });
    if(scene.overlayPoints){
      const projected = scene.overlayPoints.map(p=>Object.assign({}, p, this.project(p.nx,p.ny,p.nz)));
      projected.forEach(p=>{
        ctx.beginPath(); ctx.fillStyle = '#111'; ctx.strokeStyle='#fff'; ctx.lineWidth=1; ctx.arc(p.x,p.y,3,0,Math.PI*2); ctx.fill(); ctx.stroke();
      });
    }
  }
}
let mini3d = null;
function getMini3D(){
  if(!mini3d) mini3d = new Mini3D(document.getElementById('canvas3d'));
  return mini3d;
}
function show3D(active){
  document.getElementById('canvas3dWrap').classList.toggle('active', active);
  document.getElementById('mainChart').style.display = active ? 'none' : 'block';
}
window.addEventListener('resize', ()=>{
  if(mini3d && document.getElementById('canvas3dWrap').classList.contains('active')){
    mini3d.resize(); mini3d.render();
  }
  const mc = document.getElementById('mainChart');
  if(mc && mc._isContour) renderContour();
});

function renderScatter3D(){
  const yCis = getSelectedYCols();
  const yCi = yCis[0];
  const xCi = getXColForY(yCi);
  const zCi = +document.getElementById('zColSelect').value;
  if(yCi===undefined || !columns[xCi] || !columns[zCi]){ setStatus('Select an X column, a Y column, and a Z column to plot a 3D scatter.'); return; }
  const xs=[], ys=[], zs=[];
  for(let r=0;r<numRows;r++){
    if(_psRowMasked(r)) continue;
    const xv=parseFloat(columns[xCi].values[r]), yv=parseFloat(columns[yCi].values[r]), zv=parseFloat(columns[zCi].values[r]);
    if(isNaN(xv)||isNaN(yv)||isNaN(zv)) continue;
    xs.push(xv); ys.push(yv); zs.push(zv);
  }
  if(!xs.length){ setStatus('No numeric X/Y/Z rows to plot in 3D.'); return; }
  const xr=[__psMin([...xs]),__psMax([...xs])], yr=[__psMin([...ys]),__psMax([...ys])], zr=[__psMin([...zs]),__psMax([...zs])];
  const colors = currentColors();
  const points = xs.map((xv,i)=>({
    nx: normRange(xv, xr[0], xr[1]),
    nz: normRange(ys[i], yr[0], yr[1]),
    ny: normRange(zs[i], zr[0], zr[1]),
    color: colors[0]
  }));
  const m3 = getMini3D(); m3.resize();
  m3.scene = { mode:'scatter', points, ranges:{x:xr, y:zr, z:yr}, axisLabels:{
    x: axisLabel('xAxisLabelInput', columns[xCi].longName),
    y: axisLabel('zAxisLabelInput', columns[zCi].longName),
    z: axisLabel('yAxisLabelInput', columns[yCi].longName)
  } };
  m3.render();
  setStatus(`3D scatter: ${xs.length} point(s) plotted — drag to rotate, scroll (or the ＋/－ buttons) to zoom.`);
}

function renderSurface3D(){
  const s = psResolveSurfaceData();
  if(!s){
    const m3 = getMini3D(); m3.resize(); m3.scene = null; m3.render();
    setStatus('No surface source ready — pick X/Y/Z columns (≥3 rows), use a Matrix sheet, or run a 3D equation/fit.');
    return;
  }
  const {grid: zGrid, nx, ny, xRange, yRange, zRange, xLabel, yLabel, zLabel, dataPoints, source} = s;
  const [zmin, zmax] = zRange;
  const normGrid = [];
  for(let i=0; i<ny; i++){
    const row = [], yv = yRange[0] + (yRange[1] - yRange[0]) * i / (ny - 1 || 1);
    for(let j=0; j<nx; j++){
      const xv = xRange[0] + (xRange[1] - xRange[0]) * j / (nx - 1 || 1);
      const zv = zGrid[i][j];
      row.push({
        nx: normRange(xv, xRange[0], xRange[1]),
        nz: normRange(yv, yRange[0], yRange[1]),
        ny: isFinite(zv) ? normRange(zv, zmin, zmax) : NaN
      });
    }
    normGrid.push(row);
  }
  let overlayPoints = null;
  if(dataPoints && dataPoints.length <= 800){
    overlayPoints = dataPoints.map(p=>({
      nx: normRange(p.x, xRange[0], xRange[1]),
      nz: normRange(p.y, yRange[0], yRange[1]),
      ny: normRange(p.z, zmin, zmax)
    }));
  }
  const m3 = getMini3D(); m3.resize();
  m3.scene = {
    mode:'surface', grid: normGrid, overlayPoints, colors: currentColors(),
    ranges:{x:xRange, y:[zmin,zmax], z:yRange},
    axisLabels:{
      x: axisLabel('xAxisLabelInput', xLabel || 'X'),
      y: axisLabel('zAxisLabelInput', zLabel || 'Z'),
      z: axisLabel('yAxisLabelInput', yLabel || 'Y')
    }
  };
  m3.render();
  const tag = source==='matrix' ? `Matrix (${ny}×${nx})` : (source==='xyz' ? `XYZ IDW grid (${ny}×${nx})` : (s.fitted ? 'fitted 3D equation' : '3D equation'));
  setStatus(`3D surface plotted from ${tag} (${psGetSurfaceOpt().colormap}) — drag to rotate, scroll to zoom.`);
}

// ---------- Contour plot: flat 2D projection of the last custom-fit surface, drawn directly to canvas ----------
function lerpColorRGB(t, colors){
  // multi-stop gradient across the provided hex color array
  const n = colors.length;
  const pos = Math.max(0, Math.min(1, t)) * (n-1);
  const i = Math.floor(pos), frac = pos - i;
  const c1 = colors[i], c2 = colors[Math.min(i+1, n-1)];
  return lerpColor(c1, c2, frac);
}
function destroyContourIfAny(){
  const canvas = document.getElementById('mainChart');
  if(canvas && canvas._isContour){ canvas._isContour = false; }
  if(canvas && canvas._isPareto){ canvas._isPareto = false; const t5=document.getElementById('psParTip'); if(t5) t5.style.display='none'; }
  if(canvas && canvas._isPanels){ canvas._isPanels = false; const t4=document.getElementById('psPanTip'); if(t4) t4.style.display='none'; }
  if(canvas && canvas._isWater){ canvas._isWater = false; const t3=document.getElementById('psWfTip'); if(t3) t3.style.display='none'; }
  if(canvas && canvas._isViolin){ canvas._isViolin = false; const t2=document.getElementById('psVioTip'); if(t2) t2.style.display='none'; }
  if(canvas && canvas._isHeat){ canvas._isHeat = false; const t=document.getElementById('psHeatTip'); if(t) t.style.display='none'; }
  if(canvas && canvas._isSvgDock){ canvas._isSvgDock = false; canvas._psSvgDock = null; }
  if(canvas && canvas._psk){ canvas._psk = null; canvas._hits = null; }
}
function renderContour(){
  const canvas = document.getElementById('mainChart');
  canvas.style.display = 'block';
  const ctx = canvas.getContext('2d');
  if(!(ctx && ctx._isSvgCtx)){
    const wrap = canvas.parentElement;
    const rect = wrap.getBoundingClientRect();
    canvas.width = Math.max(240, Math.floor(rect.width));
    canvas.height = Math.max(220, Math.floor(rect.height));
  }
  canvas._isContour = true;
  canvas._isSvgDock = false; canvas._psSvgDock = null; canvas._psk = null;
  ctx.clearRect(0,0,canvas.width,canvas.height);

  const s = psResolveSurfaceData();
  const _thC = window._psInkSet ? window._psInkSet() : null;
  const ink = _thC ? _thC.ink : (getComputedStyle(document.body).getPropertyValue('--ink')||'#222').trim();
  const inkDim = _thC ? _thC.dim : (getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#666').trim();
  if(!s){
    ctx.fillStyle = inkDim;
    ctx.font = '13px sans-serif'; ctx.textAlign='center';
    ctx.fillText('No surface to contour yet — use a Matrix sheet, select X/Y/Z columns, or run a 3D equation/fit.', canvas.width/2, canvas.height/2);
    setStatus('Contour plot needs a Matrix sheet, XYZ columns (≥3 rows), or 3D equation.');
    return;
  }
  const opt = psGetSurfaceOpt();
  const {grid, nx, ny, xRange, yRange, zRange, xLabel, yLabel, zLabel, source} = s;
  const [zmin, zmax] = zRange;

  const margin = {left:62, right:92, top:20, bottom:44};
  const plotW = Math.max(40, canvas.width - margin.left - margin.right);
  const plotH = Math.max(40, canvas.height - margin.top - margin.bottom);

  if(opt.contourFill !== false){
    let drawnSmooth = false;
    if(opt.smoothFill !== false && ctx.drawImage){
      try{
        const off = document.createElement('canvas');
        off.width = nx; off.height = ny;
        const octx = off.getContext('2d');
        if(octx && octx.createImageData){
          const img = octx.createImageData(nx, ny);
          for(let i=0; i<ny; i++){
            const rowIdx = ny - 1 - i;
            for(let j=0; j<nx; j++){
              const zv = grid[rowIdx][j], k = (i*nx + j)*4;
              if(isFinite(zv)){
                const [r,g,b] = psSampleColormap(opt.colormap, (zv-zmin)/(zmax-zmin), opt.reverse);
                img.data[k]=r; img.data[k+1]=g; img.data[k+2]=b; img.data[k+3]=255;
              } else img.data[k+3]=0;
            }
          }
          octx.putImageData(img, 0, 0);
          ctx.save();
          ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(off, margin.left, margin.top, plotW, plotH);
          ctx.restore();
          drawnSmooth = true;
        }
      }catch(_){}
    }
    if(!drawnSmooth){
      const cw = plotW / Math.max(1, nx-1), ch = plotH / Math.max(1, ny-1);
      for(let i=0; i<ny-1; i++){
        for(let j=0; j<nx-1; j++){
          const vals = [grid[i][j], grid[i][j+1], grid[i+1][j+1], grid[i+1][j]].filter(isFinite);
          if(!vals.length) continue;
          const zAvg = vals.reduce((a,b)=>a+b,0)/vals.length;
          ctx.fillStyle = psColorCss(opt.colormap, (zAvg-zmin)/(zmax-zmin), opt.reverse);
          ctx.fillRect(margin.left + j*cw, margin.top + plotH - (i+1)*ch, cw+0.8, ch+0.8);
        }
      }
    }
  }

  // True Marching-Squares contour polylines + Publication rotated inline labels
  const gxToPx = gx => margin.left + (gx / (nx - 1 || 1)) * plotW;
  const gyToPx = gy => margin.top + plotH - (gy / (ny - 1 || 1)) * plotH;
  const levels = Math.max(2, Math.min(25, Math.round(opt.levels || 9)));
  const placedLabels = [];
  const canPlaceLabel = (lx, ly, w, h) => {
    if(lx < margin.left + 22 || lx > margin.left + plotW - 22 || ly < margin.top + 14 || ly > margin.top + plotH - 14) return false;
    for(const r of placedLabels){
      if(Math.abs(lx - r.x) < (w + r.w)*0.58 && Math.abs(ly - r.y) < (h + r.h)*0.75) return false;
    }
    return true;
  };
  let totalSegs = 0;
  /* contour lines at round values, about as many as asked for */
  let lvls = psNiceTicks(zmin, zmax, levels + 1).filter(v=>v > zmin && v < zmax);
  if(lvls.length < 2) lvls = Array.from({length:levels}, (_,q)=>zmin + (zmax - zmin)*(q+1)/(levels+1));
  for(const target of lvls){
    const segs = psMarchingSquares(grid, target);
    if(!segs.length) continue;
    totalSegs += segs.length;
    const polys = psStitchContourPolylines(segs);
    ctx.save();
    ctx.beginPath(); ctx.rect(margin.left, margin.top, plotW, plotH); ctx.clip();
    ctx.strokeStyle = opt.contourFill === false ? psColorCss(opt.colormap, (target-zmin)/(zmax-zmin), opt.reverse) : 'rgba(20,24,28,0.62)';
    ctx.lineWidth = 1.15;
    polys.forEach(poly=>{
      if(poly.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(gxToPx(poly[0][0]), gyToPx(poly[0][1]));
      for(let k=1; k<poly.length; k++) ctx.lineTo(gxToPx(poly[k][0]), gyToPx(poly[k][1]));
      ctx.stroke();
    });
    if(opt.contourLabels !== false){
      const txt = fmtNum(target);
      ctx.font = 'bold 10.5px sans-serif';
      const tw = (ctx.measureText ? ctx.measureText(txt).width : txt.length*6.2) + 6, th = 13;
      polys.forEach(poly=>{
        const pts = poly.map(p=>[gxToPx(p[0]), gyToPx(p[1])]);
        let cum = [0];
        for(let k=1; k<pts.length; k++) cum.push(cum[k-1] + Math.hypot(pts[k][0]-pts[k-1][0], pts[k][1]-pts[k-1][1]));
        const totalLen = cum[cum.length - 1];
        if(totalLen < 68) return;
        const targets = totalLen > 280 ? [totalLen*0.3, totalLen*0.72] : [totalLen*0.5];
        for(const dTarget of targets){
          let k = 1; while(k < cum.length - 1 && cum[k] < dTarget) k++;
          const ax=pts[k-1][0], ay=pts[k-1][1], bx=pts[k][0], by=pts[k][1];
          const lx = 0.5*(ax+bx), ly = 0.5*(ay+by);
          if(!canPlaceLabel(lx, ly, tw, th)) continue;
          let ang = Math.atan2(by-ay, bx-ax);
          if(ang > Math.PI/2) ang -= Math.PI; else if(ang < -Math.PI/2) ang += Math.PI;
          placedLabels.push({x:lx, y:ly, w:tw, h:th});
          ctx.save();
          ctx.translate(lx, ly); ctx.rotate(ang);
          const _dkC = _thC ? _thC.dark : (document.body.getAttribute('data-theme')==='dark');
          ctx.fillStyle = _dkC ? 'rgba(22,28,36,0.86)' : 'rgba(255,255,255,0.84)';
          ctx.fillRect(-tw/2, -th/2, tw, th);
          ctx.fillStyle = _dkC ? '#e2e8f0' : '#111'; ctx.textAlign='center'; ctx.textBaseline='middle';
          ctx.fillText(txt, 0, 0.5);
          ctx.restore();
        }
      });
    }
    ctx.restore();
  }

  // Axes & ticks
  ctx.strokeStyle = inkDim; ctx.fillStyle = ink; ctx.font='11px sans-serif'; ctx.lineWidth=1;
  ctx.strokeRect(margin.left+0.5, margin.top+0.5, plotW, plotH);
  ctx.textAlign='center'; ctx.textBaseline='alphabetic';
  psNiceTicks(xRange[0], xRange[1], Math.max(2, Math.min(8, Math.floor(plotW/60)))).forEach(xv=>{
    const px = margin.left + plotW*(xv-xRange[0])/((xRange[1]-xRange[0])||1);
    ctx.beginPath(); ctx.moveTo(px, margin.top+plotH); ctx.lineTo(px, margin.top+plotH+4); ctx.stroke();
    ctx.fillText(fmtNum(xv), px, margin.top+plotH+16);
  });
  ctx.textAlign='right';
  psNiceTicks(yRange[0], yRange[1], Math.max(2, Math.min(9, Math.floor(plotH/45)))).forEach(yv=>{
    const py = margin.top + plotH - plotH*(yv-yRange[0])/((yRange[1]-yRange[0])||1);
    ctx.beginPath(); ctx.moveTo(margin.left-4, py); ctx.lineTo(margin.left, py); ctx.stroke();
    ctx.fillText(fmtNum(yv), margin.left-7, py+4);
  });
  ctx.textAlign='center';
  ctx.fillText(axisLabel('xAxisLabelInput', xLabel || 'X'), margin.left+plotW/2, canvas.height-6);
  ctx.save(); ctx.translate(14, margin.top+plotH/2); ctx.rotate(-Math.PI/2); ctx.fillText(axisLabel('yAxisLabelInput', yLabel || 'Y'), 0, 0); ctx.restore();

  // Scientific Colorbar
  const legX = margin.left+plotW+16, legY = margin.top, legW=14, legH=plotH;
  const zTit = axisLabel('zAxisLabelInput', zLabel || 'Z');
  if(typeof window.psDrawColorbar === 'function'){
    window.psDrawColorbar(ctx, {
      x: legX, y: legY, w: legW, h: legH, lo: zmin, hi: zmax,
      sampleFn: t => psColorCss(opt.colormap, t, opt.reverse),
      ink, dim: inkDim, title: zTit, fmtFn: fmtNum
    });
  }

  canvas._contourMeta = {source, levels, segs: totalSegs, labels: placedLabels.length, colormap: opt.colormap};
  const srcName = source==='matrix' ? `Matrix (${ny}×${nx})` : (source==='xyz' ? `XYZ IDW (${ny}×${nx})` : (s.fitted ? 'fitted 3D equation' : '3D equation'));
  setStatus(`Marching-Squares Contour from ${srcName} — ${levels} levels (${placedLabels.length} labeled isolines, ${opt.colormap}).`);
}

function plotGraph(){
  const gtype = document.getElementById('chartTypeSelect').value;
  updateAxisPlaceholders();
  if(window._psExtra && window._psExtra[gtype]){ destroyChart(); show3D(false); destroyContourIfAny(); window._psExtra[gtype](); return; }

  if(gtype==='scatter3d' || gtype==='surface3d'){
    destroyChart();
    destroyContourIfAny();
    show3D(true);
    if(gtype==='scatter3d') renderScatter3D(); else renderSurface3D();
    return;
  }
  show3D(false);
  if(gtype==='contour'){
    destroyChart();
    renderContour();
    return;
  }
  if(gtype==='heatmap'){
    destroyChart();
    if(window._psHeatmap) window._psHeatmap.render(); else setStatus('Heatmap module is not loaded.');
    return;
  }
  if(gtype==='violin'){
    destroyChart();
    if(window._psViolin) window._psViolin.render(); else setStatus('Violin module is not loaded.');
    return;
  }
  if(gtype==='waterfall'){
    destroyChart();
    if(window._psWaterfall) window._psWaterfall.render(); else setStatus('Waterfall module is not loaded.');
    return;
  }
  if(gtype==='pareto'){
    destroyChart();
    if(window._psPareto) window._psPareto.render(); else setStatus('Pareto module is not loaded.');
    return;
  }
  if(gtype==='panels'){
    destroyChart();
    if(window._psPanels) window._psPanels.render(); else setStatus('Stacked-panels module is not loaded.');
    return;
  }
  destroyContourIfAny();

  const ctx = document.getElementById('mainChart').getContext('2d');
  destroyChart();
  const showLegend = document.getElementById('showLegend').checked;
  const gridVal = document.getElementById('showGrid').value;
  const showGrid = gridVal !== 'none';
  const gridDash = gridVal === 'dashed' ? [5,5] : [];
  const logY = document.getElementById('logY').checked;

  const yFirstCi = getSelectedYCols()[0];
  const xColForLabel = columns[getXColForY(yFirstCi)];
  const yColForLabel = columns[yFirstCi] ? {longName: psAutoYLabel(getSelectedYCols())} : undefined;
  const xIsYear = !!xColForLabel && /\b(year|yr)\b/i.test(xColForLabel.longName||''); /* 1999, not 1,999 */
  Chart.defaults.animation = false; /* graphs appear at once; animating every live update made points and error bars drift apart */
  const commonOptions = {
    responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{display:showLegend, labels:{color: getComputedStyle(document.body).getPropertyValue('--ink')}},
              tooltip:{enabled:true} },
    scales:{
      x:{ grid:{display:showGrid, color:'#88888833', borderDash: gridDash}, border:{dash: gridDash}, ticks:Object.assign({color:getComputedStyle(document.body).getPropertyValue('--ink-dim'), autoSkip:true, autoSkipPadding:8, maxRotation:45}, xIsYear?{format:{useGrouping:false}}:{}),
          title:{display:true, text: axisLabel('xAxisLabelInput', xColForLabel ? xColForLabel.longName : 'X'), color:getComputedStyle(document.body).getPropertyValue('--ink-dim')} },
      y:{ type: logY?'logarithmic':'linear', grid:{display:showGrid, color:'#88888833', borderDash: gridDash}, border:{dash: gridDash}, ticks:{color:getComputedStyle(document.body).getPropertyValue('--ink-dim'), autoSkip:true, autoSkipPadding:6},
          title:{display:true, text: axisLabel('yAxisLabelInput', yColForLabel ? yColForLabel.longName : 'Y'), color:getComputedStyle(document.body).getPropertyValue('--ink-dim')} }
    }
  };

  if(gtype==='box'){
    const stats = buildBox();
    if(!stats){ setStatus('Select at least one Y column (or add data) to plot a box chart.'); return; }
    const cols = currentColors(), o = JSON.parse(JSON.stringify(commonOptions));
    o.scales.x.title.display = false; o.scales.x.grid.display = false; o.plugins.legend.display = false;
    o.scales.y.beginAtZero = false; o.scales.y.grace = '4%'; o.layout = {padding:{top:6}};
    o.scales.y.afterDataLimits = s=>{ const pos = stats.map(q=>q.min).filter(v=>s.type!=='logarithmic'||v>0); if(pos.length) s.min = Math.min(...pos); s.max = Math.max(...stats.map(q=>q.max)); const p = s.type==='logarithmic' ? 0 : (s.max-s.min)*0.05||1; s.min -= p; s.max += p; };
    o.plugins.tooltip = {callbacks:{label:c=>{ const s=stats[c.dataIndex]; return ['n = '+s.n, 'median '+psSig(s.median)+'   mean '+psSig(s.mean), 'Q1 '+psSig(s.q1)+'   Q3 '+psSig(s.q3), 'whiskers '+psSig(s.wLo)+' to '+psSig(s.wHi), 'outliers '+s.out.length]; }}};
    chart = new Chart(ctx, { type:'bar',
      data:{ labels:stats.map(s=>s.name), datasets:[{label:'Q1–Q3, median, mean ◇, 1.5 × IQR whiskers', _psBox:stats, data:stats.map(s=>[s.q1,s.q3]), backgroundColor:stats.map((_,k)=>cols[k%cols.length]+'59'), borderColor:stats.map((_,k)=>cols[k%cols.length]), borderWidth:1.6, borderSkipped:false, barPercentage:.55, maxBarThickness:110}] },
      options:o });
    return;
  }

  if(gtype==='histogram'){
    const data = buildHistogram();
    if(!data){ setStatus('Select at least one Y column (or add data) to plot a histogram.'); return; }
    { const o=JSON.parse(JSON.stringify(commonOptions)); o.scales.x.title.text=axisLabel('xAxisLabelInput', yColForLabel?yColForLabel.longName:'Value'); o.scales.y.title.text=axisLabel('yAxisLabelInput','Frequency'); o.plugins.legend.display=showLegend; o.scales.x.grid.display=false; o.scales.y.ticks.precision=0; o.scales.y.grace='6%'; if(!(document.getElementById('xAxisLabelInput')||{}).value){ const _d=data.datasets[0].label; o.scales.x.title.text=_d.replace(/ \(n = \d+\)$/,''); } o.scales.x.offset=true; chart = new Chart(ctx, {type:'bar', data, options:o}); }
    return;
  }

  if(gtype==='qq'){
    const data = buildQQ();
    if(!data){ setStatus('Select at least one Y column (or add data) to plot a Q-Q chart.'); return; }
    { const o=JSON.parse(JSON.stringify(commonOptions)); o.scales.x.title.text=axisLabel('xAxisLabelInput','Theoretical quantiles (normal)'); o.scales.y.title.text=axisLabel('yAxisLabelInput','Sample quantiles'); o.plugins.legend.display=showLegend; chart = new Chart(ctx, {type:'scatter', data, options:o}); }
    return;
  }

  if(['pie','doughnut','polar'].includes(gtype)){
    const data = buildPieLikeData(gtype);
    if(!data){ setStatus('Select at least one Y column (or add data) to plot this chart.'); return; }
    const map = {pie:'pie', doughnut:'doughnut', polar:'polarArea'};
    const ink = getComputedStyle(document.body).getPropertyValue('--ink').trim(), tot = data.datasets[0].data.reduce((q,v)=>q+Math.abs(v),0)||1, many = data.labels.length > 12;
    Object.assign(data.datasets[0], {borderColor: getComputedStyle(document.body).getPropertyValue('--panel').trim()||'#fff', borderWidth:1.5, _psPct: gtype!=='polar'});
    chart = new Chart(ctx, {type: map[gtype], data, options:{responsive:true, maintainAspectRatio:false, layout:{padding:10}, cutout: gtype==='doughnut'?'58%':undefined,
      plugins:{ legend:{display:showLegend, position: many?'right':'bottom', labels:{color:ink, boxWidth:11, boxHeight:11, padding:many?5:10, font:many?{size:10}:undefined}},
        tooltip:{callbacks:{label:c=>' '+c.label+': '+psSig(+c.raw)+(gtype==='polar'?'':'  ('+(100*Math.abs(c.raw)/tot).toFixed(1)+'%)')}} },
      scales: gtype==='polar' ? {r:{grid:{color:'#88888840'}, ticks:{color:ink, backdropColor:'transparent'}}} : undefined }});
    return;
  }

  if(gtype==='radar' || gtype==='ternary-ish'){
    const yCis = getSelectedYCols();
    const xCi = getXColForY(yCis[0]);
    const nR = __psMax([...yCis.map(ci=>columns[ci].values.length)]);
    const rowsKept = []; for(let r=0;r<nR;r++){ if(_psRowMasked(r)) continue; if(yCis.some(ci=>{const v=columns[ci].values[r]; return v!=='' && v!==undefined && isFinite(parseFloat(v));})) rowsKept.push(r); }
    const labels = rowsKept.map(r=>{ const l=columns[xCi] && columns[xCi].values[r]; return (l===undefined||l==='') ? ('#'+(r+1)) : l; });
    const colors = currentColors();
    const datasets = yCis.map((ci,i)=>({
      label: columns[ci].name+' — '+columns[ci].longName,
      data: rowsKept.map(r=>{ const v=parseFloat(columns[ci].values[r]); return isNaN(v)?null:v; }),
      borderColor: colors[i%colors.length], backgroundColor: colors[i%colors.length]+'33'
    }));
    const ink = getComputedStyle(document.body).getPropertyValue('--ink').trim();
    chart = new Chart(ctx, {type:'radar', data:{labels, datasets}, options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{display:showLegend, labels:{color:ink}}}, scales:{r:{beginAtZero:true, grid:{color:'#88888840'}, angleLines:{color:'#88888840'}, pointLabels:{color:ink}, ticks:{color:ink, backdropColor:'transparent', maxTicksLimit:6}}}}});
    return;
  }

  if(gtype==='errorbar'){
    const yCis = getSelectedYCols();
    const colors = currentColors();
    const datasets = [];
    yCis.forEach((ci,i)=>{
      const px = getXColForY(ci);
      const xvRaw = columns[px] ? columns[px].values : [];
      const yv = numericUnmasked(columns[ci].values);
      if(!yv.length) return;
      const m = mean(yv), sd = stdev(yv);
      const scatterPts = []; let x0 = Infinity, x1 = -Infinity;
      for(let ri=0; ri<numRows; ri++){
        if(_psRowMasked(ri)) continue;
        const x = parseFloat(xvRaw[ri]), y = parseFloat(columns[ci].values[ri]);
        if(isNaN(x) || isNaN(y)) continue;
        scatterPts.push({x, y, _r:ri}); if(x<x0) x0=x; if(x>x1) x1=x;
      }
      if(!scatterPts.length) return;
      const col = colors[i%colors.length], nm = columns[ci].longName||columns[ci].name, flat = v=>[{x:x0,y:v},{x:x1,y:v}];
      datasets.push({ label: nm, _ci: ci, _xci: px, data: scatterPts, backgroundColor: col, borderColor: col, type:'scatter', showLine:false, pointRadius:psPointSize(4) });
      datasets.push({ label: nm+' mean ± SD: '+(+m.toPrecision(4))+' ± '+(+sd.toPrecision(3)), data: flat(m), borderColor: col, backgroundColor: col, borderWidth:1.6, borderDash:[6,4], pointRadius:0, pointHitRadius:0, fill:false, type:'line' });
      datasets.push({ label: '−SD', _psHide:true, data: flat(m-sd), borderColor:'transparent', pointRadius:0, pointHitRadius:0, fill:false, type:'line' });
      datasets.push({ label: '± SD', _psHide:true, data: flat(m+sd), borderColor:'transparent', backgroundColor: col+'26', pointRadius:0, pointHitRadius:0, fill:'-1', type:'line' });
    });
    chart = new Chart(ctx, {type:'scatter', data:{datasets}, options: commonOptions});
    return;
  }

  if(gtype==='errorbarPerPoint'){
    const yCis = getSelectedYCols();
    const ci = yCis[0];
    const xCi = getXColForY(ci);
    const errSel = document.getElementById('errColSelect');
    const linked = ci!==undefined ? psPairedErrForCol(ci,'yEr') : -1;
    const errCi = (errSel && errSel.value!=='' && columns[+errSel.value]) ? +errSel.value : (linked>=0 ? linked : NaN);
    if(ci===undefined || isNaN(errCi) || !columns[errCi]){ setStatus('Select a Y column and an error (±) column to plot per-point error bars.'); return; }
    const colors = currentColors();
    const pts = [];
    for(let r=0;r<numRows;r++){
      if(_psRowMasked(r)) continue;
      const xv = parseFloat(columns[xCi].values[r]);
      const yv = parseFloat(columns[ci].values[r]);
      const ev = parseFloat(columns[errCi].values[r]);
      if(isNaN(xv) || isNaN(yv)) continue;
      pts.push({x:xv, y:yv, _r:r, err: isNaN(ev) ? 0 : Math.abs(ev)});
    }
    if(!pts.length){ setStatus('No numeric X/Y data to plot.'); return; }
    chart = new Chart(ctx, {
      type:'scatter',
      data:{ datasets:[{
        label: columns[ci].name+' ± '+columns[errCi].name, _ci: ci, _xci: xCi,
        data: pts, backgroundColor: colors[0], borderColor: colors[0],
        pointRadius:psPointSize(4), showLine:false, _errorBars:true
      }] },
      options: Object.assign({}, commonOptions, {scales: Object.assign({}, commonOptions.scales, {y: Object.assign({}, commonOptions.scales.y, {afterDataLimits: s=>{ /* whiskers stay inside the axes */
        const u = s.getUserBounds(); pts.forEach(p=>{ if(!u.maxDefined && p.y+p.err > s.max) s.max = p.y+p.err; if(!u.minDefined && p.y-p.err < s.min && (s.type!=='logarithmic' || p.y-p.err > 0)) s.min = p.y-p.err; }); }})})})
    });
    return;
  }

  if(window._psResidDock && typeof window._psResidDock.hide === 'function' && !window._lastFit){
    try{ window._psResidDock.hide(false); }catch(_){}
  }
  let {datasets, xVals, isCategory, xy} = (window.buildDatasetsForStandard || buildDatasetsForStandard)(gtype);
  const colorByCi = document.getElementById('colorByColSelect').value;
  if(gtype==='scatter' && colorByCi!=='' && columns[+colorByCi]){
    const yCi = getSelectedYCols()[0];
    const xCi = getXColForY(yCi);
    if(yCi!==undefined && columns[xCi]){
      const catCol = columns[+colorByCi];
      const groups = {};
      for(let r=0;r<numRows;r++){
        if(_psRowMasked(r)) continue;
        const xv = parseFloat(columns[xCi].values[r]), yv = parseFloat(columns[yCi].values[r]);
        if(isNaN(xv)||isNaN(yv)) continue;
        const cat = catCol.values[r]===undefined || catCol.values[r]==='' ? '(blank)' : String(catCol.values[r]);
        if(!groups[cat]) groups[cat] = [];
        groups[cat].push({x:xv, y:yv, _r:r});
      }
      const colors = currentColors();
      const catNames = Object.keys(groups);
      datasets = catNames.map((cat,i)=>({
        type:'scatter', label: cat, _ci: yCi, _xci: xCi, data: groups[cat],
        backgroundColor: colors[i%colors.length], borderColor: colors[i%colors.length],
        showLine:false, pointRadius:psPointSize(4)
      }));
    }
  }
  const isXY = ['scatter','bubble'].includes(gtype) || !!xy;
  const baseType = gtype==='bubble' ? 'bubble' : (gtype==='scatter' ? 'scatter' : (['bar','stackedBar','barh'].includes(gtype) ? 'bar' : 'line'));
  const usesAxis2 = getSelectedYCols().some(ci=>window._axis2Cols && window._axis2Cols.has(ci));
  const axis2Ci = getSelectedYCols().find(ci=>window._axis2Cols && window._axis2Cols.has(ci));

  const config = {
    type: baseType,
    data: isXY ? {datasets} : {labels:xVals, datasets},
    options: Object.assign({}, commonOptions, {
      indexAxis: gtype==='barh' ? 'y' : 'x',
      scales: Object.assign({}, commonOptions.scales, {
        x: Object.assign({}, commonOptions.scales.x, isXY?{type:'linear', title:{display:true, text: axisLabel('xAxisLabelInput', (xColForLabel ? xColForLabel.longName : 'X')), color:getComputedStyle(document.body).getPropertyValue('--ink-dim')}}:{title:{display:true, text: axisLabel('xAxisLabelInput', (xColForLabel ? xColForLabel.longName : 'X'))}}),
        y: Object.assign({}, commonOptions.scales.y, {title:{display:true, text: axisLabel('yAxisLabelInput', (getSelectedYCols()[0]!==undefined ? psAutoYLabel(getSelectedYCols().filter(ci=>!(usesAxis2 && window._axis2Cols && window._axis2Cols.has(ci)))) || columns[getSelectedYCols()[0]].longName : 'Y')), color:getComputedStyle(document.body).getPropertyValue('--ink-dim')}}),
        y1: usesAxis2 ? { type: logY?'logarithmic':'linear', position:'right', grid:{display:false}, ticks:{color:getComputedStyle(document.body).getPropertyValue('--ink-dim')},
              title:{display:true, text: (axis2Ci!==undefined ? columns[axis2Ci].longName : '2nd axis'), color:getComputedStyle(document.body).getPropertyValue('--ink-dim')} } : undefined
      }),
      plugins: Object.assign({}, commonOptions.plugins, gtype==='stackedBar'?{}:{})
    })
  };
  if(!usesAxis2) delete config.options.scales.y1;
  /* keep points on the plot edge fully visible */
  if(isXY){ /* 2% breathing room instead of a whole empty tick interval */
    config.options.scales.x.bounds = 'data';
    config.options.scales.x.afterDataLimits = s=>{ if(s.type==='logarithmic' || !(s.max > s.min)) return; const u = s.getUserBounds ? s.getUserBounds() : {}, p = (s.max-s.min)*(gtype==='bubble'?0.07:0.02); if(!u.minDefined) s.min -= p; if(!u.maxDefined) s.max += p; };
    const niceX = config.options.scales.x.afterBuildTicks;
    config.options.scales.x.afterBuildTicks = s=>{ if(niceX) niceX(s); const o = s.options.ticks||{};
      if(s.type!=='linear' || o.stepSize || !s.ticks.length) return; /* padding, zooming and panning must not shift the ticks off round values */
      const v = psNiceTicks(s.min, s.max, Math.max(3, Math.min(11, Math.floor(s.width/60)))); if(v.length > 1) s.ticks = v.map(value=>({value})); };
  }
  if(gtype==='area') config.options.scales.y.beginAtZero = true;
  if(gtype==='bar' || gtype==='stackedBar') config.options.scales.y.grace = '4%';
  if(gtype==='barh') config.options.scales.x.grace = '4%';
  if(!['bar','stackedBar','barh'].includes(gtype)) config.options.scales.y.grace='4%';
  if(gtype==='barh'){
    const xt=config.options.scales.x.title, yt=config.options.scales.y.title;
    const t=xt.text; xt.text=yt.text; yt.text=t;
  }
  if(gtype==='stackedBar'){
    config.options.scales.x.stacked = true;
    config.options.scales.y.stacked = true;
  }
  { const eb = psEbConfig();
    const autoY = eb.mode==='auto' && getSelectedYCols().some(ci=>psPairedErrForCol(ci,'yEr')>=0);
    const autoX = eb.mode==='auto' && getSelectedYCols().some(ci=>psPairedErrForCol(getXColForY(ci),'xEr')>=0);
    const ebOn = (eb.mode!=='none' && (eb.mode!=='auto' || autoY || autoX)) && gtype!=='barh' && gtype!=='bubble' && !(gtype==='scatter' && colorByCi!=='' && columns[+colorByCi]);
    if(ebOn){
      const dsList = config.data.datasets;
      if(eb.mode==='y'||eb.mode==='xy'||autoY){
        const prevY = config.options.scales.y.afterDataLimits;
        config.options.scales.y.afterDataLimits = s=>{ if(prevY) prevY(s); const r = psEbExtent(dsList, eb, 'y', 'y'); if(r){ s.max = Math.max(s.max, r.max); if(s.type!=='logarithmic' || r.min>0) s.min = Math.min(s.min, r.min); } };
        if(config.options.scales.y1){
          const prevY1 = config.options.scales.y1.afterDataLimits;
          config.options.scales.y1.afterDataLimits = s=>{ if(prevY1) prevY1(s); const r = psEbExtent(dsList, eb, 'y', 'y1'); if(r){ s.max = Math.max(s.max, r.max); if(s.type!=='logarithmic' || r.min>0) s.min = Math.min(s.min, r.min); } };
        }
      }
      if((eb.mode==='x'||eb.mode==='xy'||autoX) && isXY){
        const prevX = config.options.scales.x.afterDataLimits;
        config.options.scales.x.afterDataLimits = s=>{ if(prevX) prevX(s); const r = psEbExtent(dsList, eb, 'x'); if(r){ s.max = Math.max(s.max, r.max); if(s.type!=='logarithmic' || r.min>0) s.min = Math.min(s.min, r.min); } };
      }
    }
    chart = new Chart(ctx, config);
    chart._psEb = ebOn ? eb : null;
    try{ if(typeof psUpdateMaskHud === 'function') psUpdateMaskHud(); }catch(_){}
    try{ if(window._psResidDock && window._psResidDock.syncAxis) window._psResidDock.syncAxis(); }catch(_){}
    try{ if(window._psPeakBase && window._psPeakBase.onPlot) window._psPeakBase.onPlot(); }catch(_){}
    if(eb.mode!=='none' && !ebOn) setStatus('Error bars are not available for this chart type / colour-by grouping.');
  }
}

function switchView(name){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  const targetView = document.getElementById('view-'+name);
  if(targetView) targetView.classList.add('active');
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active', t.dataset.view===name));
  document.querySelectorAll('.tree-node[data-view]').forEach(t=>t.classList.toggle('active', t.dataset.view===name));
  document.querySelectorAll('.bn-item[data-bn]').forEach(b=>b.classList.toggle('active', b.dataset.bn===name));
  if(name==='graph' && chart && chart.canvas) chart.resize();
  if(name==='report'){
    try{ renderActiveReportSheet(); }catch(_){}
  }
  renderSheetTabs();
  renderGraphTabs();
  try{ if(typeof renderReportTabs==='function') renderReportTabs(); }catch(_){}
}
document.querySelectorAll('.tab, .tree-node[data-view]').forEach(el=>{
  el.addEventListener('click', ()=>switchView(el.dataset.view));
});

function closeAllMenus(){ document.querySelectorAll('.m-item').forEach(m=>m.classList.remove('open')); }
document.querySelectorAll('.m-item > .m-btn').forEach(btn=>{
  btn.addEventListener('click', e=>{
    const item = btn.parentElement;
    const wasOpen = item.classList.contains('open');
    closeAllMenus();
    if(!wasOpen){
      item.classList.add('open');
      // On narrow screens the menubar scrolls horizontally (overflow-x:auto), which per the CSS spec
      // forces overflow-y to clip too — so a dropdown positioned absolute/relative-to-parent gets
      // invisibly cut off by its own scroll container instead of appearing on screen. Fixed positioning
      // with JS-computed coordinates escapes that clipping ancestor entirely.
      if(window.innerWidth <= 860){
        const drop = item.querySelector('.m-drop');
        const rect = btn.getBoundingClientRect();
        drop.classList.add('mobile-fixed-drop');
        drop.style.left = Math.min(rect.left, window.innerWidth - drop.offsetWidth - 8) + 'px';
        drop.style.top = (rect.bottom + 2) + 'px';
      }
    }
    e.stopPropagation();
  });
});
document.addEventListener('click', closeAllMenus);
document.getElementById('menubar').addEventListener('scroll', closeAllMenus, {passive:true});

function showStub(title, bodyHtml){
  document.getElementById('stubTitle').textContent = title;
  document.getElementById('stubBody').innerHTML = bodyHtml;
  document.getElementById('stubModal').classList.add('show');
}
document.getElementById('closeStub').onclick = ()=>document.getElementById('stubModal').classList.remove('show');
document.getElementById('closeStub2').onclick = ()=>document.getElementById('stubModal').classList.remove('show');
if(document.getElementById('psStubSaveReportBtn')){
  document.getElementById('psStubSaveReportBtn').onclick = ()=>{
    const t = document.getElementById('stubTitle').textContent || 'Analysis Result';
    const b = document.getElementById('stubBody').innerHTML || '';
    document.getElementById('stubModal').classList.remove('show');
    psExtractReportFromHtml(t, b, { open: true });
  };
}

document.getElementById('helpBtn').onclick = ()=>document.getElementById('helpModal').classList.add('show');
// ---------- Mobile: slide-in drawers for the left (explorer) and right (stats/tools) panes ----------
function closeAllDrawers(){
  document.getElementById('leftpane').classList.remove('drawer-open');
  document.getElementById('rightpane').classList.remove('drawer-open');
  document.getElementById('mobileBackdrop').classList.remove('show');
  document.getElementById('bnExplorer').classList.remove('active');
  document.getElementById('bnTools').classList.remove('active');
}
function openDrawer(paneId){
  closeAllDrawers();
  document.getElementById(paneId).classList.add('drawer-open');
  document.getElementById('mobileBackdrop').classList.add('show');
}
document.getElementById('leftDrawerBtn').addEventListener('click', ()=>openDrawer('leftpane'));
document.getElementById('rightDrawerBtn').addEventListener('click', ()=>openDrawer('rightpane'));
document.getElementById('mobileBackdrop').addEventListener('click', closeAllDrawers);
// Bottom nav: Sheet/Graph switch the main view (and are kept in sync from within switchView() itself,
// since that's already the single place every other view-switch trigger in the app funnels through);
// Explorer/Tools open the corresponding drawer and highlight themselves directly.
document.getElementById('bnSheet').addEventListener('click', ()=>{ closeAllDrawers(); switchView('sheet'); });
document.getElementById('bnGraph').addEventListener('click', ()=>{ closeAllDrawers(); switchView('graph'); });
document.getElementById('bnExplorer').addEventListener('click', ()=>{
  const isOpen = document.getElementById('leftpane').classList.contains('drawer-open');
  if(isOpen){ closeAllDrawers(); } else { openDrawer('leftpane'); document.getElementById('bnExplorer').classList.add('active'); }
});
document.getElementById('bnTools').addEventListener('click', ()=>{
  const isOpen = document.getElementById('rightpane').classList.contains('drawer-open');
  if(isOpen){ closeAllDrawers(); } else { openDrawer('rightpane'); document.getElementById('bnTools').classList.add('active'); }
});
// On narrow screens Help/About move behind a compact "⋯" button instead of cluttering the titlebar
document.getElementById('mobileMoreBtn').addEventListener('click', ()=>{
  showStub('More', `
    <div style="display:flex; flex-direction:column; gap:8px;">
      <button class="btn" id="mobileHelpBtn">⌨ Shortcuts &amp; Help</button>
      <button class="btn" id="mobileAboutBtn">ℹ Scope &amp; Limits</button>
    </div>
  `);
  document.getElementById('mobileHelpBtn').onclick = ()=>{ document.getElementById('stubModal').classList.remove('show'); document.getElementById('helpModal').classList.add('show'); };
  document.getElementById('mobileAboutBtn').onclick = ()=>{ document.getElementById('stubModal').classList.remove('show'); document.getElementById('aboutModal').classList.add('show'); };
});
// Selecting a worksheet or graph tab, or a menu action, closes any open drawer so the result is visible
document.getElementById('sheetTabList').addEventListener('click', closeAllDrawers);
document.getElementById('graphTabList').addEventListener('click', closeAllDrawers);
document.getElementById('menubar').addEventListener('click', e=>{ if(e.target.closest('.m-drop button')) closeAllDrawers(); });
document.getElementById('closeHelp').onclick = ()=>document.getElementById('helpModal').classList.remove('show');
document.getElementById('closeHelp2').onclick = ()=>document.getElementById('helpModal').classList.remove('show');
document.getElementById('aboutBtn').onclick = ()=>document.getElementById('aboutModal').classList.add('show');
document.getElementById('closeAbout').onclick = ()=>document.getElementById('aboutModal').classList.remove('show');
document.getElementById('closeAbout2').onclick = ()=>document.getElementById('aboutModal').classList.remove('show');

let promptResolve = null;
function showPrompt(title, bodyHtml, onOk){
  document.getElementById('promptTitle').textContent = title;
  document.getElementById('promptBody').innerHTML = bodyHtml;
  try{ if(window.psSmartPickers) psSmartPickers(document.getElementById('promptBody')); }catch(_){}
  document.getElementById('promptModal').classList.add('show');
  promptResolve = onOk;
  const firstField = document.getElementById('promptBody').querySelector('input, select, textarea');
  if(firstField) setTimeout(()=>{ firstField.focus(); if(firstField.tagName!=='SELECT' && firstField.select) firstField.select(); }, 30);
}
document.getElementById('closePrompt').onclick = ()=>document.getElementById('promptModal').classList.remove('show');
document.getElementById('promptCancel').onclick = ()=>document.getElementById('promptModal').classList.remove('show');
document.getElementById('promptOk').onclick = ()=>{
  const m = document.getElementById('promptModal'), body = document.getElementById('promptBody'), fn = promptResolve, msg = ()=>(document.getElementById('statMsg')||{}).textContent||'', was = msg();
  const old = body.querySelector('.ps-refuse'); if(old) old.remove();
  /* close before running: many tools show their result in this same dialog */
  m.classList.remove('show');
  let why = '';
  if(fn){
    setStatus('');
    try{ fn(); }catch(e){ console.warn(e); why = 'This could not be finished: '+(e && e.message || e); setStatus(why); }
    const now = msg(); if(!now) setStatus(was);
    if(!why && /^(\W|[\w \/–-]{2,40}:\s)*(needs?|choose|pick|tick|enter|select|no peaks|type a|nothing|not enough|could ?n.t|cannot|can.t|invalid|error)\b|\bneeds? (at least|\d)|\bmust (be|have|contain)\b/i.test(now)) why = now;
  }
  /* the tool refused: keep the dialog and its settings, and say why */
  if(why && promptResolve === fn && !m.classList.contains('show')){
    const p = document.createElement('p'); p.className = 'ps-refuse'; p.setAttribute('role','alert'); p.textContent = why; body.appendChild(p); m.classList.add('show'); try{ p.scrollIntoView({block:'nearest'}); }catch(_){}
  }
};

// Native confirm()/alert()/prompt() are frequently blocked (or silently no-op) inside a
// sandboxed artifact iframe, which made "Delete worksheet", "Rename worksheet", and
// "New Project" appear broken. Everything now routes through these in-app modals instead.
let confirmResolve = null, confirmReject = null;
function showConfirm(title, message, onYes, onNo){
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmBody').innerHTML = message;
  document.getElementById('confirmModal').classList.add('show');
  confirmResolve = onYes; confirmReject = onNo || null;
}
// Close the dialog FIRST (synchronously, so it vanishes on the very next paint), then run the
// callback on a later task so heavy work (restoring a project, re-plotting) can't make the
// buttons feel dead. Capture-phase + pointerup so no other handler/overlay can swallow the tap.
(function(){
  const cm = document.getElementById('confirmModal');
  const hide = ()=>{ cm.classList.remove('show'); cm.style.display='none'; setTimeout(()=>{ cm.style.display=''; },0); };
  const answer = yes=>{
    const fn = yes ? confirmResolve : confirmReject;
    confirmResolve = null; confirmReject = null;
    hide();
    if(fn) setTimeout(()=>{ try{ fn(); }catch(e){ console.error(e); } }, 0);
  };
  [['confirmYes',true],['confirmNo',false],['closeConfirm',false]].forEach(([id,yes])=>{
    const b = document.getElementById(id); let t = 0;
    const go = e=>{ e.preventDefault(); e.stopImmediatePropagation(); const n=performance.now(); if(n-t<400) return; t=n; answer(yes); };
    b.onclick = null;
    b.addEventListener('pointerup', go, true);
    b.addEventListener('click', go, true);
  });
})();
function showNotice(title, message){ showStub(title, `<p>${message}</p>`); }

function psGraphShown(){ return !!chart || !!(window.PSExport && PSExport.hasGraph && PSExport.hasGraph()); }
function stubMsg(featureName, why){
  showStub(featureName, `<p><b>${featureName}</b> needs capabilities a single browser-side HTML file can't provide: ${why}</p>
  <p>In a production build this would call a backend service or a licensed SDK. See <i>ℹ Scope & Limits</i> in the title bar for the full list.</p>`);
}

document.getElementById('mNewProject').onclick = ()=>{
  showConfirm('New project', 'Start a new project? Unsaved worksheet changes will be lost.', ()=>{
    sampleData();
    sheets = [{name:'Sheet1', columns, numRows}];
    activeSheetIdx = 0;
    window._namedRanges = {};
    window._excludedRowIndices = new Set();
    graphs = [defaultGraphConfig('Graph1')];
    activeGraphIdx = 0;
    undoStack = []; redoStack = []; updateUndoRedoUI();
    renderNamedRangeList();
    document.getElementById('folderNotes').value = '';
    renderSheet();
    renderSheetTabs();
    applyGraphToUI(0);
    setStatus('New project started');
  });
};
document.getElementById('mNewSheet').onclick = addSheet;
document.getElementById('addSheetBtn').addEventListener('click', addSheet);
document.getElementById('addGraphBtn').addEventListener('click', addGraph);

// Paste tab/newline-delimited data (e.g. copied from spreadsheets) directly into the grid,
// starting at the focused cell, growing rows/columns as needed.
document.getElementById('sheetWrap').addEventListener('paste', e=>{
  const target = e.target;
  if(!(target && target.tagName==='INPUT' && target.dataset.ci!==undefined)) return;
  const text = (e.clipboardData || window.clipboardData).getData('text');
  if(!text) return;
  if(!text.includes('\t') && !text.includes('\n')){
    if(!psRangeIsMulti()) return; // let single-cell paste behave natively
    const b = selRangeBounds(); e.preventDefault(); snapshotState(); // one value pasted over a block fills the block
    for(let ci=b.ciMin; ci<=b.ciMax; ci++) for(let ri=b.riMin; ri<=b.riMax; ri++) if(columns[ci]) columns[ci].values[ri] = text;
    renderSheet(); psRefocusCell(); scheduleAutosave(); return setStatus('Pasted into the selected cells.');
  }
  e.preventDefault();
  snapshotState();
  const rows = text.replace(/\r/g,'').split('\n');
  while(rows.length && rows[rows.length-1]==='') rows.pop();
  const grid = rows.map(r=>r.split('\t'));
  const selB = psRangeIsMulti() ? selRangeBounds() : null, startCi = selB ? selB.ciMin : +target.dataset.ci, startRi = selB ? selB.riMin : +target.dataset.ri;
  let neededCols = startCi, neededRows = startRi;
  grid.forEach((cells,rOff)=>{
    neededRows = Math.max(neededRows, startRi+rOff);
    cells.forEach((_,cOff)=>{ neededCols = Math.max(neededCols, startCi+cOff); });
  });
  while(columns.length <= neededCols){
    const idx = columns.length;
    const name = colLetter(idx % 26) + (idx>=26 ? Math.floor(idx/26) : '');
    columns.push({name, longName:'Column '+name, type:'Y', values:new Array(numRows).fill('')});
  }
  if(neededRows+1 > numRows){
    numRows = neededRows+1;
    columns.forEach(c=>{ while(c.values.length<numRows) c.values.push(''); });
  }
  grid.forEach((cells,rOff)=>{
    cells.forEach((val,cOff)=>{ columns[startCi+cOff].values[startRi+rOff] = val; });
  });
  renderSheet();
  selAnchor = {ci:startCi, ri:startRi}; selFocus = {ci:startCi+Math.max(...grid.map(g=>g.length))-1, ri:startRi+grid.length-1}; psRefocusCell(selAnchor);
  setStatus(`Pasted ${grid.length} row(s) into worksheet`);
  scheduleAutosave();
});
function checkLib(name, isFailed){
  if(isFailed || typeof window[name]==='undefined'){
    stubMsg((name==='Papa'?'CSV/Text Import':'Spreadsheet Import'), `the <code>${name}</code> library failed to load from cdnjs, jsDelivr, and unpkg (likely blocked by an ad-blocker, firewall, or you're offline). Check your connection/extensions, then reload the page.`);
    return false;
  }
  return true;
}
document.getElementById('mImportCsv').onclick = ()=>{ if(checkLib('Papa', window.__papaFailed)) document.getElementById('fileInputCsv').click(); };
document.getElementById('tbImport').onclick = ()=>{ if(checkLib('Papa', window.__papaFailed)) document.getElementById('fileInputCsv').click(); };
document.getElementById('mImportXlsx').onclick = ()=>{ if(checkLib('XLSX', window.__xlsxFailed)) document.getElementById('fileInputXlsx').click(); };
document.getElementById('mImportCloud').onclick = ()=>stubMsg('Cloud Drive OAuth connection', 'OAuth login + server-side file proxying (a static HTML page cannot securely hold API secrets or handle the redirect).');
document.getElementById('mImportOdbc').onclick = ()=>stubMsg('ODBC/ADO database connection', 'a native database driver and a server process — browsers cannot open raw DB socket connections.');
document.getElementById('mImportSci').onclick = ()=>stubMsg('Proprietary binary DAQ / .mat v7.3 import', 'binary format parsing libraries (e.g. a MAT-file reader) that go beyond what\'s reasonable to hand-roll in one HTML file.');
document.getElementById('mExportPng').onclick = exportPng;
document.getElementById('mExportSquare').onclick = exportSquarePng;
document.getElementById('mExportA4').onclick = exportA4Png;
document.getElementById('tbExportPng').onclick = exportPng;
document.getElementById('tbExportSquare').onclick = exportSquarePng;
document.getElementById('tbExportA4').onclick = exportA4Png;
document.getElementById('mExportSvg').onclick = exportSvg;

function svgEsc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function exportSvg(opts){
  if(window.PSExport && typeof window.PSExport.exportSvg === 'function') return window.PSExport.exportSvg(opts);
  if(!chart){ setStatus('Plot a graph first.'); return; }
  const supportedTypes = ['line','bar','scatter'];
  if(!supportedTypes.includes(chart.config.type)){
    stubMsg('SVG export for this chart type', `true vector export is implemented for Line, Bar, Area, Step, and Scatter charts (reusing Chart.js\\'s own computed layout). Pie/Doughnut/Radar/Box/3D/Contour don\\'t have an SVG path built yet — PNG export works for all chart types.`);
    return;
  }
  const canvas = document.getElementById('mainChart');
  const W = canvas.width, H = canvas.height;
  const bg = getComputedStyle(document.getElementById('chartCard')).getPropertyValue('background-color') || '#ffffff';
  const inkColor = getComputedStyle(document.body).getPropertyValue('--ink').trim() || '#1c2530';
  const inkDim = getComputedStyle(document.body).getPropertyValue('--ink-dim').trim() || '#5b6b7c';

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif">`;
  svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="${bg}"/>`;

  // Title
  const title = document.getElementById('chartTitle').value || '';
  if(title) svg += `<text x="${W/2}" y="20" text-anchor="middle" font-size="15" font-weight="700" fill="${inkColor}">${svgEsc(title)}</text>`;

  // Axes: gridlines + tick labels, reusing Chart.js's own computed scale layout
  ['x','y','y1'].forEach(axisId=>{
    const scale = chart.scales[axisId];
    if(!scale) return;
    (scale.ticks||[]).forEach(tick=>{
      const px = scale.getPixelForTick ? scale.getPixelForTick(scale.ticks.indexOf(tick)) : null;
      if(axisId==='x'){
        const x = scale.getPixelForValue(tick.value);
        svg += `<line x1="${x}" y1="${chart.chartArea.top}" x2="${x}" y2="${chart.chartArea.bottom}" stroke="#88888833" stroke-width="1"/>`;
        svg += `<text x="${x}" y="${chart.chartArea.bottom+16}" text-anchor="middle" font-size="10" fill="${inkDim}">${svgEsc(tick.label!==undefined?tick.label:tick.value)}</text>`;
      } else {
        const y = scale.getPixelForValue(tick.value);
        const xPos = axisId==='y' ? chart.chartArea.left-6 : chart.chartArea.right+6;
        const anchor = axisId==='y' ? 'end' : 'start';
        if(axisId==='y') svg += `<line x1="${chart.chartArea.left}" y1="${y}" x2="${chart.chartArea.right}" y2="${y}" stroke="#88888833" stroke-width="1"/>`;
        svg += `<text x="${xPos}" y="${y+3}" text-anchor="${anchor}" font-size="10" fill="${inkDim}">${svgEsc(tick.label!==undefined?tick.label:tick.value)}</text>`;
      }
    });
    if(scale.options.title && scale.options.title.text){
      if(axisId==='x'){
        svg += `<text x="${(chart.chartArea.left+chart.chartArea.right)/2}" y="${H-6}" text-anchor="middle" font-size="11" fill="${inkDim}">${svgEsc(scale.options.title.text)}</text>`;
      }
    }
  });
  svg += `<rect x="${chart.chartArea.left}" y="${chart.chartArea.top}" width="${chart.chartArea.right-chart.chartArea.left}" height="${chart.chartArea.bottom-chart.chartArea.top}" fill="none" stroke="${inkDim}" stroke-width="1"/>`;

  // Datasets — reuse Chart.js's own computed pixel positions for exact visual parity
  chart.data.datasets.forEach((ds, dsIndex)=>{
    const meta = chart.getDatasetMeta(dsIndex);
    if(!meta || meta.hidden || !meta.data.length) return;
    const color = ds.borderColor || '#333';
    const fillColor = ds.backgroundColor || color;
    if(meta.type==='bar'){
      meta.data.forEach(el=>{
        const x = el.x - el.width/2, y = Math.min(el.y, el.base), h = Math.abs(el.base-el.y), w = el.width;
        svg += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${fillColor}" stroke="${color}" stroke-width="1"/>`;
      });
    } else {
      // line/scatter: polyline (if the series is drawn as a line) plus point markers
      const showLine = ds.showLine !== false && meta.type !== 'scatter' || (meta.type==='scatter' && ds.showLine);
      if(showLine){
        const pts = meta.data.map(el=>`${el.x.toFixed(2)},${el.y.toFixed(2)}`).join(' ');
        const fillAttr = ds.fill ? fillColor : 'none';
        if(ds.fill){
          const basePts = `${meta.data[meta.data.length-1].x.toFixed(2)},${chart.chartArea.bottom} ${meta.data[0].x.toFixed(2)},${chart.chartArea.bottom}`;
          svg += `<polygon points="${pts} ${basePts}" fill="${fillAttr}" opacity="0.4"/>`;
        }
        svg += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${ds.borderWidth||2}"/>`;
      }
      const pointR = ds.pointRadius!==undefined ? ds.pointRadius : 3;
      if(pointR>0){
        meta.data.forEach(el=>{
          svg += `<circle cx="${el.x.toFixed(2)}" cy="${el.y.toFixed(2)}" r="${pointR}" fill="${color}"/>`;
        });
      }
    }
  });

  // Legend
  if(document.getElementById('showLegend').checked){
    let lx = chart.chartArea.left, ly = 16;
    chart.data.datasets.forEach(ds=>{
      const label = ds.label || '';
      svg += `<rect x="${lx}" y="${ly-8}" width="10" height="10" fill="${ds.borderColor||'#333'}"/>`;
      svg += `<text x="${lx+14}" y="${ly}" font-size="10" fill="${inkColor}">${svgEsc(label)}</text>`;
      lx += 14 + label.length*6 + 16;
    });
  }

  svg += psSvgAnnotations();
  svg += '</svg>';
  const blob = new Blob([svg], {type:'image/svg+xml'});
  triggerDownload(URL.createObjectURL(blob), (document.getElementById('chartTitle').value || 'graph') + '.svg');
  setStatus('Exported graph as vector SVG.');
}

function psIsAndroid(){ return /Android/i.test(navigator.userAgent||''); }
function psSaveHelper(getBlob, filename, url){
  /* Android fallback bar: some Android browsers / in-app viewers ignore the download attribute, so offer Share/Save and Open buttons (real taps = allowed by the OS) */
  try{
    const old=document.getElementById('psDlHelp'); if(old) old.remove();
    const bar=document.createElement('div'); bar.id='psDlHelp';
    bar.style.cssText='position:fixed;left:8px;right:8px;bottom:10px;z-index:2147483000;background:#1b2733;color:#fff;border-radius:10px;padding:10px 12px;font:13px/1.35 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.4);display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    const t=document.createElement('span'); t.style.flex='1 1 140px'; t.textContent='Saving '+filename+'… Nothing in Downloads?'; bar.appendChild(t);
    const mk=(label,fn)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=label; b.style.cssText='background:#3a9bbf;color:#fff;border:0;border-radius:7px;padding:8px 12px;font:inherit;font-weight:600'; b.onclick=fn; bar.appendChild(b); return b; };
    mk('Share / Save', async ()=>{
      try{
        const blob=await getBlob(); const f=new File([blob],filename,{type:blob.type||'application/octet-stream'});
        if(navigator.canShare&&navigator.canShare({files:[f]})){ await navigator.share({files:[f],title:filename}); bar.remove(); return; }
      }catch(e){ if(e&&e.name==='AbortError') return; }
      try{ const blob=await getBlob(); const r=new FileReader(); r.onload=()=>{ const w=window.open(r.result,'_blank'); if(!w) location.href=url||r.result; }; r.readAsDataURL(blob); }catch(e){ t.textContent='Could not save here. Open this page in Chrome and try again.'; }
    });
    mk('Open', ()=>{ try{ const w=window.open(url,'_blank'); if(!w) location.href=url; }catch(e){ location.href=url; } });
    mk('✕', ()=>bar.remove()).style.background='#44525f';
    document.body.appendChild(bar);
    setTimeout(()=>{ try{bar.remove();}catch(e){} },15000);
  }catch(e){}
}
/* psSave: the one place that saves a Blob to the device. Works on desktop and Android (Chrome, WebView, content:// / file:// pages). */
function psSave(blob, filename){
  if(window.psDeliver) return window.psDeliver(blob, filename);
  let url=''; try{ url=URL.createObjectURL(blob); }catch(e){}
  try{
    const a=document.createElement('a'); a.href=url; a.download=filename; a.rel='noopener'; a.style.display='none';
    document.body.appendChild(a); a.click(); setTimeout(()=>{ try{a.remove();}catch(e){} },1500);
  }catch(e){ console.error('download failed',e); }
  if(psIsAndroid()) psSaveHelper(()=>Promise.resolve(blob), filename, url);
  setTimeout(()=>{ try{URL.revokeObjectURL(url);}catch(e){} }, 300000);
}
window.psSave=psSave;
function triggerDownload(url, filename) {
  try{
    if(url && url.startsWith('data:')){
      const parts=url.split(','), mime=(parts[0].match(/:(.*?)(;|$)/)||[])[1]||'application/octet-stream';
      let blob;
      if(/;base64/i.test(parts[0])){
        const bstr=atob(parts[1]); let k=bstr.length; const u8=new Uint8Array(k); while(k--) u8[k]=bstr.charCodeAt(k);
        blob=new Blob([u8],{type:mime});
      } else blob=new Blob([decodeURIComponent(parts.slice(1).join(','))],{type:mime});
      return psSave(blob, filename);
    }
  }catch(e){ console.error('Data URI conversion failed', e); }
  if(window.psDeliver && url && String(url).startsWith('blob:')){ fetch(url).then(r=>r.blob()).then(bl=>window.psDeliver(bl, filename)).catch(e=>console.error('export fetch failed',e)); return; }
  /* blob: or normal URL */
  const link=document.createElement('a'); link.href=url; link.download=filename; link.rel='noopener'; link.style.display='none';
  document.body.appendChild(link); link.click(); setTimeout(()=>{ try{link.remove();}catch(e){} },1500);
  if(psIsAndroid()){
    const bp=fetch(url).then(r=>r.blob());   /* start now, before callers revoke the URL */
    bp.catch(()=>{});
    psSaveHelper(()=>bp, filename, url);
  }
}
document.getElementById('mExportCsv').onclick = exportCsv;
document.getElementById('tbExportCsv').onclick = exportCsv;
document.getElementById('mExportReport').onclick = ()=>stubMsg('Office document (.docx / .pptx) report generation', 'server-side document libraries (e.g. OpenXML SDK). You can Export PNG and paste it into a report manually today.');

// ---------- Graph style templates (persisted via window.storage, personal scope) ----------
function currentGraphStyle(){
  return {
    type: document.getElementById('chartTypeSelect').value,
    palette: currentPalette,
    legend: document.getElementById('showLegend').checked,
    grid: document.getElementById('showGrid').value,
    lineSize: document.getElementById('lineSizeSelect').value,
    pointSize: (document.getElementById('pointSizeSelect')||{}).value||'',
    logY: document.getElementById('logY').checked,
    xAxisLabel: document.getElementById('xAxisLabelInput').value,
    yAxisLabel: document.getElementById('yAxisLabelInput').value,
    zAxisLabel: document.getElementById('zAxisLabelInput').value
  };
}
function applyGraphStyle(style){
  if(!style) return;
  snapshotState();
  if(style.type) document.getElementById('chartTypeSelect').value = style.type;
  if(style.palette){ currentPalette = style.palette; document.getElementById('paletteSelect').value = style.palette; }
  document.getElementById('showLegend').checked = !!style.legend;
  document.getElementById('showGrid').value = (style.grid === true ? 'solid' : (style.grid === false ? 'none' : (style.grid || 'solid')));
  document.getElementById('lineSizeSelect').value = style.lineSize || '2';
  { const ps=document.getElementById('pointSizeSelect'); if(ps) ps.value = style.pointSize || ''; }
  document.getElementById('logY').checked = !!style.logY;
  document.getElementById('xAxisLabelInput').value = style.xAxisLabel || '';
  document.getElementById('yAxisLabelInput').value = style.yAxisLabel || '';
  document.getElementById('zAxisLabelInput').value = style.zAxisLabel || '';
  updateErrColRowVisibility();
  updateZColRowVisibility();
  switchView('graph');
  plotGraph();
}

/* ===== PlotStudio Pro Upgrade Step 9/10: Publication Journal Presets ===== */
const PS_JOURNAL_PRESETS = {
  nature: {
    id:'nature', name:'Nature / NPG', badge:'Nature',
    desc:'Crisp 11pt Arial, closed 1.3pt box frame, inward major & minor ticks, no gridlines, NPG colorblind-aware palette, open & solid paired markers.',
    palette:'journal:nature', grid:'none', legend:true, lineSize:'1.8', pointSize:'4', frame:true,
    style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.3,axisColor:'#111111',axisWidth:1.3,tickFont:'Arial',tickSize:11,titleSize:12,titleBold:true,tickColor:'#111111'},
    legendCfg:{position:'in-tr',frame:true,size:10.5},
    font:{family:'Arial, Helvetica, sans-serif', size:11, bold:false},
    markers:['circle','rect','triangle','rectRot','circle','rect'],
    fills:['solid','open','solid','open','tint','solid'],
    dashes:['solid','solid','solid','solid','dash','dot']
  },
  science: {
    id:'science', name:'Science / AAAS', badge:'Science',
    desc:'High-contrast AAAS crimson/cobalt palette, 1.2pt closed black frame, inward ticks, clean serif-free labels, paired open/solid markers.',
    palette:'journal:science', grid:'none', legend:true, lineSize:'1.8', pointSize:'4', frame:true,
    style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.2,axisColor:'#000000',axisWidth:1.2,tickFont:'Helvetica',tickSize:11.5,titleSize:12.5,titleBold:true,tickColor:'#000000'},
    legendCfg:{position:'in-tr',frame:true,size:11},
    font:{family:"'Helvetica Neue', Arial, sans-serif", size:11.5, bold:false},
    markers:['circle','triangle','rect','rectRot','crossRot'],
    fills:['solid','open','solid','open','solid'],
    dashes:['solid','solid','dash','solid','dot']
  },
  ieee: {
    id:'ieee', name:'IEEE / APS Print', badge:'IEEE/APS',
    desc:'Grayscale & print safe: Times New Roman typography, distinct dash patterns + distinct marker shapes, closed box with inward ticks.',
    palette:'journal:ieee', grid:'none', legend:true, lineSize:'1.6', pointSize:'4.5', frame:true,
    style:{tickDir:'in',tickLen:5,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.3,axisColor:'#000000',axisWidth:1.3,tickFont:'Times New Roman',tickSize:11,titleSize:12,titleBold:true,tickColor:'#000000'},
    legendCfg:{position:'in-tr',frame:true,size:10.5},
    font:{family:"'Times New Roman', Georgia, serif", size:11, bold:false},
    markers:['circle','rect','triangle','rectRot','star','cross'],
    fills:['solid','open','solid','open','solid','open'],
    dashes:['solid','dash','dot','dashdot','solid','dash']
  },
  acs: {
    id:'acs', name:'ACS Chemistry', badge:'ACS',
    desc:'Bold 1.8pt axis box, 12.5pt bold titles, deep navy/crimson ACS palette, prominent markers suited for spectroscopy & kinetics.',
    palette:'journal:acs', grid:'none', legend:true, lineSize:'2.2', pointSize:'4.5', frame:true,
    style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.8,axisColor:'#000000',axisWidth:1.8,tickFont:'Arial',tickSize:12,titleSize:13,titleBold:true,tickColor:'#000000'},
    legendCfg:{position:'in-tr',frame:true,size:11},
    font:{family:'Arial, sans-serif', size:12, bold:false},
    markers:['circle','rect','rectRot','triangle','circle'],
    fills:['open','solid','open','solid','tint'],
    dashes:['solid','solid','dash','dot','solid']
  },
  cell: {
    id:'cell', name:'Cell Press', badge:'Cell',
    desc:'Clean biomedical style with subtle dashed reference grid, open top-right frame option, modern sans-serif typography.',
    palette:'journal:cell', grid:'dashed', legend:true, lineSize:'2', pointSize:'4', frame:false,
    style:{tickDir:'out',tickLen:5,minor:false,mirror:false,frame:false,frameWidth:1.2,axisColor:'#1e293b',axisWidth:1.4,tickFont:'Arial',tickSize:11.5,titleSize:12.5,titleBold:true,tickColor:'#1e293b'},
    legendCfg:{position:'top',frame:false,size:11},
    font:{family:"'Segoe UI', Arial, sans-serif", size:11.5, bold:false},
    markers:['circle','rect','triangle','rectRot'],
    fills:['solid','solid','open','open'],
    dashes:['solid','solid','solid','dash']
  },
  classic: {
    id:'classic', name:'Scientific Classic', badge:'Classic',
    desc:'Signature publication 2D aesthetic: 1.4pt closed black box, inward major/minor ticks, black/red/blue/green cycle, boxed legend.',
    palette:'journal:classic', grid:'none', legend:true, lineSize:'2', pointSize:'4', frame:true,
    style:{tickDir:'in',tickLen:6,minor:true,minorN:4,mirror:true,frame:true,frameWidth:1.4,axisColor:'#000000',axisWidth:1.4,tickFont:'Arial',tickSize:12,titleSize:13,titleBold:true,tickColor:'#000000'},
    legendCfg:{position:'in-tr',frame:true,size:11},
    font:{family:'Arial, sans-serif', size:12, bold:false},
    markers:['rect','circle','triangle','rectRot','cross'],
    fills:['solid','solid','solid','solid','solid'],
    dashes:['solid','solid','solid','solid','solid']
  },
  presentation: {
    id:'presentation', name:'Presentation (Wide)', badge:'Slide',
    desc:'High-legibility projector theme: 15pt fonts, 3.5pt strokes, 6px symbols, soft dashed grid, bottom legend.',
    palette:'vivid', grid:'dashed', legend:true, lineSize:'3.5', pointSize:'6', frame:false,
    style:{tickDir:'out',tickLen:7,minor:false,mirror:false,frame:false,axisColor:'#111827',axisWidth:2.2,tickFont:'Arial',tickSize:15,titleSize:17,titleBold:true,tickColor:'#111827'},
    legendCfg:{position:'bottom',frame:false,size:14},
    font:{family:"'Segoe UI', Arial, sans-serif", size:15, bold:true},
    markers:['circle','rect','triangle','rectRot'],
    fills:['solid','solid','solid','solid'],
    dashes:['solid','solid','solid','solid']
  }
};

function psApplyJournalPreset(id, opts){
  const p = PS_JOURNAL_PRESETS[id];
  if(!p) return null;
  opts = opts || {};
  snapshotState();
  const palKey = (PALETTES[p.palette]) ? p.palette : 'classic';
  currentPalette = palKey;
  const palSel = document.getElementById('paletteSelect');
  if(palSel){
    if(!palSel.querySelector(`option[value="${palKey}"]`)){
      const o = document.createElement('option'); o.value = palKey; o.textContent = p.name; palSel.appendChild(o);
    }
    palSel.value = palKey;
  }
  const jSel = document.getElementById('psJournalSelect');
  if(jSel) jSel.value = id;

  document.getElementById('showLegend').checked = !!p.legend;
  document.getElementById('showGrid').value = p.grid || 'none';
  document.getElementById('lineSizeSelect').value = p.lineSize || '2';
  const ptEl = document.getElementById('pointSizeSelect');
  if(ptEl) ptEl.value = p.pointSize || '';

  // Frame & ticks & Graph Setup style
  window._psStyle = Object.assign({}, p.style || {});
  window._psAxisFrame = window._psAxisFrame || { on: false };
  window._psAxisFrame.on = !!p.frame;
  const fcb = document.getElementById('psFrameCb');
  if(fcb){
    fcb.checked = !!p.frame;
    if(typeof fcb.onchange === 'function') try{ fcb.onchange(); }catch(_){}
  }

  // Legend config in-place
  window._psLegend = window._psLegend || { names:{}, hidden:[] };
  Object.assign(window._psLegend, { frame: !!(p.legendCfg && p.legendCfg.frame), position: (p.legendCfg && p.legendCfg.position) || 'top', size: (p.legendCfg && p.legendCfg.size) || 11 });

  // Font config
  if(p.font && window.Chart && Chart.defaults && Chart.defaults.font){
    Chart.defaults.font.family = p.font.family;
    Chart.defaults.font.size = p.font.size;
    Chart.defaults.font.weight = p.font.bold ? 'bold' : 'normal';
    window._psFont = { family: p.font.family, size: p.font.size };
  }
  window._psLW = parseFloat(p.lineSize) || 2;

  // Optionally cycle per-series markers, open/solid fills & dashes cleanly in per-graph _psDetails
  if(opts.cycleSeries !== false){
    window._psDetails = window._psDetails || {};
    const cols = PALETTES[palKey] || currentColors();
    const targets = (chart && chart.data && chart.data.datasets && chart.data.datasets.length)
      ? chart.data.datasets.filter(d=>d && !d._isDynamicFit && !d._psBand)
      : getSelectedYCols().map((ci, i)=>({ _psKey: (columns[ci] && (columns[ci].longName || columns[ci].name)) || ('Y'+(i+1)) }));
    targets.forEach((d, idx)=>{
      const key = (d._psKey !== undefined) ? d._psKey : d.label;
      if(!key) return;
      const prev = window._psDetails[key] || {};
      const next = Object.assign({}, prev);
      next.color = cols[idx % cols.length];
      if(p.markers && p.markers.length) next.marker = p.markers[idx % p.markers.length];
      if(p.fills && p.fills.length) next.symbolFill = p.fills[idx % p.fills.length];
      if(p.dashes && p.dashes.length) next.dash = p.dashes[idx % p.dashes.length];
      if(p.pointSize) next.radius = parseFloat(p.pointSize);
      if(p.lineSize) next.width = parseFloat(p.lineSize);
      window._psDetails[key] = next;
    });
  }

  try{ storeSet('style:graphsetup', JSON.stringify(window._psStyle), false); }catch(_){}
  switchView('graph');
  plotGraph();
  syncActiveGraphFromUI();
  scheduleAutosave();
  setStatus(`Applied Journal Preset: ${p.name}`);
  return p;
}

function psOpenJournalPresetsDialog(){
  const curCols = currentColors();
  const cards = Object.keys(PS_JOURNAL_PRESETS).map(id=>{
    const p = PS_JOURNAL_PRESETS[id];
    const pal = PALETTES[p.palette] || curCols;
    const swatches = pal.slice(0, 6).map(c=>`<span style="display:inline-block;width:13px;height:13px;border-radius:2px;background:${c};border:1px solid #0002;"></span>`).join('');
    return `<div class="ps-jp-card" data-jp="${id}" style="border:1px solid var(--o-line,#cbd5e1);border-radius:4px;padding:8px;display:flex;flex-direction:column;gap:5px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
        <b>${psEsc(p.name)}</b>
        <span class="small" style="font-size:10px;padding:1px 5px;border-radius:8px;background:#2c6e9e22;color:#2c6e9e;">${psEsc(p.badge)}</span>
      </div>
      <div style="display:flex;gap:3px;align-items:center;">${swatches}</div>
      <div class="small" style="opacity:.82;line-height:1.35;min-height:40px;">${psEsc(p.desc)}</div>
      <button type="button" class="btn primary ps-jp-apply" data-jp="${id}" style="margin-top:auto;">Apply Preset</button>
    </div>`;
  }).join('');
  showStub('Publication Journal Presets (PlotStudio Styles)',
    `<div style="margin-bottom:8px;"><label class="mini"><input type="checkbox" id="psJpCycleSeries" checked> Also apply preset markers (solid / open hollow), dash styles &amp; palette colors to series</label></div>` +
    `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:9px;max-height:58vh;overflow:auto;">${cards}</div>`
  );
  const body = document.getElementById('stubBody');
  if(body){
    body.querySelectorAll('.ps-jp-apply').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const cyc = !document.getElementById('psJpCycleSeries') || document.getElementById('psJpCycleSeries').checked;
        document.getElementById('stubModal').classList.remove('show');
        psApplyJournalPreset(btn.dataset.jp, { cycleSeries: cyc });
      });
    });
  }
}
document.getElementById('mSaveTemplate').onclick = ()=>{
  showPrompt('Save Graph Style as Template', `
    <label>Template name<br><input class="num" style="width:100%" id="pTplName" placeholder="e.g. Publication Line Chart" inputmode="decimal"></label>
    <p class="small">Saves graph type, palette, legend/grid/log-Y toggles, and axis label text — not the data itself.</p>
  `, async ()=>{
    const name = document.getElementById('pTplName').value.trim();
    if(!name) return;
    await storeSet('template:'+name, JSON.stringify(currentGraphStyle()), false);
    setStatus('Template "'+name+'" saved.');
  });
};
document.getElementById('mApplyTemplate').onclick = async ()=>{
  const keys = await storeList('template:', false);
  if(!keys || !keys.length){ showNotice('Apply Template', 'No templates saved yet. Use File ▸ Save Graph Style as Template first.'); return; }
  const rows = await Promise.all(keys.map(async k=>({key:k, name:k.replace('template:',''), value: await storeGet(k, false)})));
  const bodyHtml = rows.map(r=>`<div class="templateRow"><span>🎨 ${psEsc(r.name)}</span><button class="btn applyTplBtn" data-key="${r.key}">Apply</button><button class="btn delTplBtn" data-key="${r.key}">🗑</button></div>`).join('');
  showStub('Apply Template', `<div>${bodyHtml}</div>`);
  document.querySelectorAll('.applyTplBtn').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      const row = rows.find(r=>r.key===btn.dataset.key);
      if(row) applyGraphStyle(JSON.parse(row.value));
      document.getElementById('stubModal').classList.remove('show');
    });
  });
  document.querySelectorAll('.delTplBtn').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      await storeDelete(btn.dataset.key, false);
      btn.closest('.templateRow').remove();
      setStatus('Template deleted.');
    });
  });
};

function exportPng(){
  if(window.PSExport) return window.PSExport.exportPng();
  if(!chart){ setStatus('Plot a graph first'); return; }
  triggerDownload(document.getElementById('mainChart').toDataURL('image/png',1.0), (document.getElementById('chartTitle').value || 'graph') + '.png');
  setStatus('Exported graph as PNG');
}
function exportSquarePng(){
  if(window.PSExport) return window.PSExport.exportPresetPng(1080, 1080, '_Square.png', 'Exported graph as Square PNG');
}
function exportA4Png(){
  if(window.PSExport) return window.PSExport.exportPresetPng(1754, 1240, '_A4.png', 'Exported graph as A4 PNG');
}
function serializeProject(){
  syncActiveSheetFromState();
  syncActiveGraphFromUI();
  return {
    plotstudioProject: true,
    version: 3,
    activeSheetIdx,
    sheets: sheets.map(s=>{
      const out = {name:s.name, numRows:s.numRows, columns:s.columns, folder:s.folder||'', src:s.src||'', excludedRows:Array.isArray(s.excludedRows)?s.excludedRows:[], locked:!!s.locked, frozenCols:Math.max(0, Math.floor(+s.frozenCols||0))};
      if(s.isMatrix){ out.isMatrix = true; if(s.matrix) out.matrix = _psCloneSafe(s.matrix); }
      return out;
    }),
    folders: window._psFolders || {},
    psCur: (window.PSX && PSX.cur) || '',
    notes: document.getElementById('folderNotes').value,
    namedRanges: window._namedRanges || {},
    activeGraphIdx,
    graphs: _psCloneSafe(graphs),
    activeReportIdx,
    reports: _psCloneSafe(reports),
    layoutComposer: (window.PS_LAYOUT_COMPOSE_PRO && typeof window.PS_LAYOUT_COMPOSE_PRO.serializeState === 'function') ? window.PS_LAYOUT_COMPOSE_PRO.serializeState() : null
  };
}
function saveProject(){
  const proj = serializeProject();
  const blob = new Blob([JSON.stringify(proj, null, 2)], {type:'application/json'});
  triggerDownload(URL.createObjectURL(blob), 'plotstudio-project.json');
  setStatus('Project saved as plotstudio-project.json');
}
function restoreProjectFromObject(proj){
  if(!proj || !Array.isArray(proj.sheets) || !proj.sheets.length) throw new Error('Not a valid PlotStudio project file.');
  window._psExplicitProjectLoaded = true;
  sheets = proj.sheets.map(s=>{
    const out = {name:s.name||'Sheet', numRows:s.numRows||0, columns:s.columns||[], folder:s.folder||'', src:s.src||'', excludedRows:Array.isArray(s.excludedRows)?s.excludedRows:[], locked:!!s.locked, frozenCols:Math.max(0, Math.floor(+s.frozenCols||0))};
    if(s.isMatrix){ out.isMatrix = true; if(s.matrix) out.matrix = _psCloneSafe(s.matrix); }
    return out;
  });
  window._psFolders = proj.folders || {}; if(window.PSX) PSX.cur = proj.psCur || '';
  activeSheetIdx = Math.min(Math.max(proj.activeSheetIdx||0, 0), sheets.length-1);
  columns = sheets[activeSheetIdx].columns;
  numRows = sheets[activeSheetIdx].numRows;
  window._namedRanges = proj.namedRanges || {};
  _psApplySheetMeta(sheets[activeSheetIdx]);
  document.getElementById('folderNotes').value = proj.notes || '';
  renderSheet();
  renderSheetTabs();
  if(Array.isArray(proj.graphs) && proj.graphs.length){
    graphs = proj.graphs.map(g=>Object.assign(defaultGraphConfig(g.name||'Graph'), g));
    activeGraphIdx = Math.min(Math.max(proj.activeGraphIdx||0, 0), graphs.length-1);
  } else if(proj.chart){
    const g = defaultGraphConfig('Graph1');
    Object.assign(g, {
      type: proj.chart.type || g.type, palette: proj.chart.palette || g.palette,
      legend: !!proj.chart.legend, grid: !!proj.chart.grid, logY: !!proj.chart.logY,
      xCol: proj.chart.xCol!==undefined ? proj.chart.xCol : g.xCol,
      yCols: Array.isArray(proj.chart.yCols) ? proj.chart.yCols : [],
      errCol: proj.chart.errCol!==undefined ? proj.chart.errCol : '',
      title: proj.chart.title || g.title,
      annotations: proj.annotations || [], axis2Cols: proj.axis2Cols || []
    });
    graphs = [g];
    activeGraphIdx = 0;
  } else {
    graphs = [defaultGraphConfig('Graph1')];
    activeGraphIdx = 0;
  }
  if(Array.isArray(proj.reports)){
    reports = _psCloneSafe(proj.reports);
    activeReportIdx = reports.length ? Math.min(Math.max(proj.activeReportIdx||0, -1), reports.length-1) : -1;
  } else {
    reports = [];
    activeReportIdx = -1;
  }
  applyGraphToUI(activeGraphIdx);
  if(window.PS_LAYOUT_COMPOSE_PRO && typeof window.PS_LAYOUT_COMPOSE_PRO.restoreState === 'function'){
    try{ window.PS_LAYOUT_COMPOSE_PRO.restoreState(proj.layoutComposer || null); }catch(_){}
  }
  renderNamedRangeList();
  renderReportTabs();
  renderActiveReportSheet();
}
function loadProjectFile(file){
  const reader = new FileReader();
  reader.onload = ev=>{
    try{
      const proj = JSON.parse(ev.target.result);
      restoreProjectFromObject(proj);
      switchView('sheet');
      undoStack = []; redoStack = []; updateUndoRedoUI();
      setStatus('Project loaded from '+(file.name||'file'));
    }catch(err){
      showNotice('Failed to load project', 'Could not load this file: '+err.message);
    }
  };
  reader.readAsText(file);
}
document.getElementById('mSaveProject').onclick = saveProject;
document.getElementById('mLoadProject').onclick = ()=>document.getElementById('fileInputProject').click();
document.getElementById('fileInputProject').addEventListener('change', e=>{
  const file = e.target.files[0]; if(!file) return;
  loadProjectFile(file);
  e.target.value = '';
});

function exportCsv(){
  const rows = [columns.map(c=>c.longName)];
  for(let r=0;r<numRows;r++) rows.push(columns.map(c=>c.values[r] ?? ''));
  const csv = rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv'});
  triggerDownload(URL.createObjectURL(blob), 'worksheet.csv');
  setStatus('Exported worksheet as CSV');
}
function exportWorkbookXlsx(){
  if(!window.XLSX){ setStatus('Spreadsheet writer (.xlsx) is not loaded — use Export CSV instead.'); return; }
  syncActiveSheetFromState();
  const wb = XLSX.utils.book_new();
  const usedNames = new Set();
  const safeSheetName = (raw, idx)=>{
    let base = String(raw || ('Sheet' + (idx + 1))).replace(/[\\\/?*\[\]:]/g, '_').trim() || ('Sheet' + (idx + 1));
    base = base.slice(0, 31);
    let cand = base, n = 2;
    while(usedNames.has(cand.toLowerCase())){
      const suf = ' (' + (n++) + ')';
      cand = base.slice(0, 31 - suf.length) + suf;
    }
    usedNames.add(cand.toLowerCase());
    return cand;
  };
  const parseCellOut = v => {
    if(v === null || v === undefined) return '';
    const s = String(v).trim();
    if(s === '') return '';
    if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)){
      const numVal = Number(s);
      if(Number.isFinite(numVal)) return numVal;
    }
    return String(v);
  };
  sheets.forEach((sh, si)=>{
    const cols = (si === activeSheetIdx) ? columns : (sh.columns || []);
    const nR = (si === activeSheetIdx) ? numRows : (sh.numRows || __psMax([0, ...cols.map(c=>(c.values||[]).length)]));
    const aoa = [cols.map(c=>c.longName || c.name || '')];
    for(let r=0;r<nR;r++) aoa.push(cols.map(c=>parseCellOut((c.values||[])[r])));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(sh.name, si));
  });
  const arr = XLSX.write(wb, {bookType:'xlsx', type:'array'});
  const blob = new Blob([arr], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  if(typeof psSave === 'function') psSave(blob, 'plotstudio-workbook.xlsx');
  else triggerDownload(URL.createObjectURL(blob), 'plotstudio-workbook.xlsx');
  setStatus('Exported ' + sheets.length + ' worksheet(s) as multi-sheet .xlsx workbook.');
}
const _mExpXlsx = document.getElementById('mExportXlsx');
if(_mExpXlsx) _mExpXlsx.onclick = exportWorkbookXlsx;

// Guess whether a column's values are predominantly numeric (X/Y) or text (label/category),
// so imported columns don't all default to Y and silently produce NaN everywhere downstream.
function guessColumnType(vals, isFirst){
  const nonEmpty = vals.filter(v=>v!==null && v!==undefined && String(v).trim()!=='');
  if(!nonEmpty.length) return isFirst ? 'X' : 'Y';
  const numericCount = nonEmpty.filter(v=>!isNaN(parseFloat(v)) && isFinite(v)).length;
  const isNumeric = numericCount / nonEmpty.length >= 0.6;
  if(!isNumeric) return 'none';
  return isFirst ? 'X' : 'Y';
}
function confirmOverwriteIfNeeded(onProceed){
  const hasData = columns.some(c=>c.values.some(v=>v!==''&&v!==null&&v!==undefined));
  if(hasData){
    showConfirm('Replace worksheet data?', 'This worksheet already has data — importing will replace it. (You can undo with Ctrl+Z afterward.) Continue?', onProceed);
  } else {
    onProceed();
  }
}

/* step 220: robust CSV/TXT reader — encoding detection, comment lines, whitespace delimiters, header detection, decimal commas, thousands separators, NaN/n/a tokens */
function psCsvPrepare(buf){
  const notes=[]; const u8=new Uint8Array(buf); let enc='utf-8';
  if(u8[0]===0xFF&&u8[1]===0xFE) enc='utf-16le'; else if(u8[0]===0xFE&&u8[1]===0xFF) enc='utf-16be';
  let text=new TextDecoder(enc).decode(u8);
  if(enc==='utf-8'&&text.indexOf('\uFFFD')>=0){ try{ text=new TextDecoder('windows-1252').decode(u8); notes.push('decoded as Windows-1252'); }catch(_){} }
  else if(enc!=='utf-8') notes.push('decoded as '+enc.toUpperCase());
  text=text.replace(/^\uFEFF/,'');
  let removed=0; text=text.split(/\r\n|\n|\r/).filter(l=>{ if(/^\s*(#|%|\/\/)/.test(l)){removed++;return false;} return true; }).join('\n');
  if(removed) notes.push(removed+' comment line'+(removed>1?'s':'')+' skipped');
  const pr=Papa.parse(text,{skipEmptyLines:true}); let rows=pr.data, delim=(pr.meta&&pr.meta.delimiter)||',';
  if(rows.length&&rows.every(r=>r.length===1)&&/[ \t]\S/.test(text)){ rows=text.split('\n').filter(l=>l.trim()!=='').map(l=>l.trim().split(/\s+/)); delim=' '; notes.push('whitespace-separated'); }
  rows=rows.map(r=>r.map(c=>String(c==null?'':c)));
  rows=rows.filter(r=>r.some(c=>c.trim()!==''));
  if(!rows.length) return {fields:[],rows:[],notes,badRows:0};
  const cnt={}; rows.forEach(r=>cnt[r.length]=(cnt[r.length]||0)+1);
  const M=+Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||b-a)[0];
  let badRows=0; rows=rows.map(r=>{ if(r.length!==M) badRows++; r=r.slice(0,M); while(r.length<M) r.push(''); return r; });
  const numish=c=>/^[+-]?(\d+([.,]\d+)?|[.,]\d+)([eE][+-]?\d+)?$/.test(c.trim());
  const r0=rows[0], nn=r0.filter(c=>c.trim()!=='').length, hasHeader=!(nn>0&&r0.filter(c=>c.trim()!==''&&numish(c)).length===nn&&rows.length>1);
  let fields; if(hasHeader){ fields=r0.map((h,j)=>h.trim()||('Col'+(j+1))); rows=rows.slice(1); } else { fields=r0.map((_,j)=>'Col'+(j+1)); notes.push('no header row detected'); }
  const NA=/^(nan|n\/a|na|#n\/a|#div\/0!|#value!|#ref!|null|none|-|--|—|\.)$/i;
  const RE={plain:/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/,com:/^[+-]?\d+,\d+([eE][+-]?\d+)?$/,eu:/^[+-]?\d{1,3}(\.\d{3})+,\d+$/,us:/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/};
  let decCols=0,thoCols=0,naCount=0;
  for(let j=0;j<M;j++){
    const raw=rows.map(r=>r[j].trim()); const val=raw.filter(v=>v!==''&&!NA.test(v)); if(!val.length) continue;
    let unamb=false,eu=false,usU=false,dotdec=false,amb=false;
    val.forEach(v=>{ if(RE.eu.test(v)) eu=true; else if(RE.com.test(v)){ const a=v.split(',')[1].replace(/[eE].*/,''); if(a.length!==3||/^[+-]?0/.test(v)||v.split(',')[0].replace(/^[+-]/,'').length>3) unamb=true; else amb=true; } else if(RE.us.test(v)){ if(v.indexOf('.')>=0||(v.match(/,/g)||[]).length>1) usU=true; else amb=true; } else if(/\.\d/.test(v)) dotdec=true; });
    let mode=null; if((unamb||eu||(amb&&delim!==','))&&!usU&&!dotdec) mode='eu'; else if((usU||amb)&&!unamb&&!eu) mode='us';
    const conv=v=>{ if(mode==='eu'&&(RE.com.test(v)||RE.eu.test(v))) return v.replace(/\./g,'').replace(',','.'); if(mode==='us'&&RE.us.test(v)) return v.replace(/,/g,''); return v; };
    const conv2=val.map(conv); const numCnt=conv2.filter(v=>v!==''&&isFinite(+v)).length;
    if(numCnt/val.length<0.6) continue;
    let changed=false,nas=0;
    rows.forEach(r=>{ const t=r[j].trim(); if(t!==''&&NA.test(t)){ r[j]=''; nas++; return; } const c=conv(t); if(c!==t){ r[j]=c; changed=true; } else r[j]=t; });
    if(changed){ if(mode==='eu') decCols++; else thoCols++; } naCount+=nas;
  }
  if(decCols) notes.push('decimal commas converted in '+decCols+' column'+(decCols>1?'s':''));
  if(thoCols) notes.push('thousands separators removed in '+thoCols+' column'+(thoCols>1?'s':''));
  if(naCount) notes.push(naCount+' NaN/n/a value'+(naCount>1?'s':'')+' set blank');
  return {fields,rows,notes,badRows};
}
window.psCsvPrepare=psCsvPrepare;
/* data imported into an empty graph is plotted right away; a graph that already has Y columns chosen is left alone */
function psPlotFreshImport(){
  syncActiveSheetFromState(); renderSheetTabs();
  const boxes = [...document.querySelectorAll('.ycheck')];
  if(boxes.some(b=>b.checked)) return;
  boxes.filter(b=>columns[+b.value] && columns[+b.value].type==='Y').slice(0, 8).forEach(b=>{ b.checked = true; });
  if(boxes.some(b=>b.checked)) plotGraph();
}
document.getElementById('fileInputCsv').addEventListener('change', e=>{
  const file = e.target.files[0]; if(!file) return;
  confirmOverwriteIfNeeded(()=>{
    try{
      file.arrayBuffer().then(buf=>{
        try{
          const P = psCsvPrepare(buf), fields = P.fields;
          if(!fields.length || !P.rows.length){
            showNotice('Import failed', `${file.name} was read, but no columns or rows could be detected. Check that the file is a valid CSV with a header row.`);
            return;
          }
          const badRows = P.badRows;
          snapshotState();
          columns = fields.map((f,i)=>{
            const vals = P.rows.map(row=> row[i]===undefined||row[i]===null ? '' : String(row[i]));
            return {name:colLetter(i), longName:f||('Col'+(i+1)), type: guessColumnType(vals, i===0), values: vals};
          });
          numRows = P.rows.length;
          window._excludedRowIndices = new Set(); // old exclusions don't apply to freshly-imported data
          if(sheets[activeSheetIdx]) sheets[activeSheetIdx].excludedRows = [];
          renderSheet();
          applyGraphToUI(activeGraphIdx); // refresh chart/dropdowns against the new columns, not stale ones
          scheduleAutosave();
          setStatus(`Imported ${numRows} rows × ${columns.length} columns from ${file.name}` + (P.notes.length ? ' ('+P.notes.join('; ')+')' : '') + (badRows ? ` — ${badRows} row(s) had a different number of fields and were padded/trimmed.` : ''));
          switchView('sheet');
          psPlotFreshImport();
        }catch(err){
          showNotice('Import failed', `Could not process ${file.name}: ${err.message}`);
        }
      }).catch(err=>{ showNotice('Import failed', `Could not read ${file.name}: ${err.message}`); });
    }catch(err){
      showNotice('Import failed', `Could not read ${file.name}: ${err.message}`);
    }
  });
  e.target.value = '';
});

document.getElementById('fileInputXlsx').addEventListener('change', e=>{
  const file = e.target.files[0]; if(!file) return;
  confirmOverwriteIfNeeded(()=>{
    const reader = new FileReader();
    reader.onload = ev=>{
      try{
        const wb = XLSX.read(ev.target.result, {type:'array'});
        if(!wb.SheetNames.length) throw new Error('The workbook has no sheets.');
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sheet, {header:1});
        if(json.length<1){
          showNotice('Import failed', `${file.name} was read, but the first sheet ("${wb.SheetNames[0]}") appears to be empty.`);
          return;
        }
        const headerRow = json[0];
        const dataRows = json.slice(1);
        if(!dataRows.length){
          showNotice('Import failed', `${file.name} has a header row but no data rows underneath it.`);
          return;
        }
        snapshotState();
        columns = headerRow.map((h,i)=>{
          const vals = dataRows.map(r=> r[i]===undefined||r[i]===null ? '' : String(r[i]));
          return { name: colLetter(i), longName: String(h||('Col'+i)), type: guessColumnType(vals, i===0), values: vals };
        });
        numRows = dataRows.length;
        window._excludedRowIndices = new Set(); // old exclusions don't apply to freshly-imported data
        if(sheets[activeSheetIdx]) sheets[activeSheetIdx].excludedRows = [];
        renderSheet();
        applyGraphToUI(activeGraphIdx); // refresh chart/dropdowns against the new columns, not stale ones
        scheduleAutosave();
        setStatus(`Imported ${numRows} rows × ${columns.length} columns from ${file.name} (sheet: ${wb.SheetNames[0]})`);
        switchView('sheet');
          psPlotFreshImport();
      }catch(err){
        showNotice('Import failed', `Could not read ${file.name} as a spreadsheet file: ${err.message}`);
      }
    };
    reader.onerror = ()=>{ showNotice('Import failed', `Could not read ${file.name} from disk.`); };
    reader.readAsArrayBuffer(file);
  });
  e.target.value = '';
});

document.getElementById('mUndo').onclick = doUndo;
document.getElementById('mRedo').onclick = doRedo;
document.getElementById('tbUndo').onclick = doUndo;
document.getElementById('tbRedo').onclick = doRedo;
document.addEventListener('keydown', e=>{
  const openModal = document.querySelector('.modal-overlay.show');
  if(!openModal) return;
  if(e.key==='Escape'){ e.preventDefault(); openModal.classList.remove('show'); return; }
  if(e.key==='Enter'){
    if(document.activeElement && document.activeElement.tagName==='TEXTAREA') return; // let Enter insert a newline in multi-line fields instead of submitting
    const primaryBtn = openModal.querySelector('.mfoot .btn.primary');
    if(primaryBtn){ e.preventDefault(); primaryBtn.click(); }
  }
});
document.addEventListener('keydown', e=>{
  const ae = document.activeElement;
  const isTextField = ae && (ae.tagName==='INPUT' || ae.tagName==='TEXTAREA');
  const ctrlOrMeta = e.ctrlKey || e.metaKey;
  // Preserve native browser text-undo/redo inside ANY input or textarea — the Script/Python/Custom
  // Equation consoles, Folder Notes, and every prompt-dialog field all live outside #sheet, so without
  // this check Ctrl+Z while typing in them would silently hijack the WORKSHEET undo instead of undoing
  // the user's last keystroke. Worksheet cells are also inputs and are correctly included here too —
  // they already have their own dedicated keydown listener that handles Ctrl+Z/Y itself.
  if(ctrlOrMeta && e.key.toLowerCase()==='z' && ae && ae.id==='psFxIn' && !ae.value){ e.preventDefault(); if(e.shiftKey) doRedo(); else doUndo(); return; } /* formula just applied, box empty */
  if(e.defaultPrevented) return; /* the worksheet cell already handled it; its undo re-draws the grid, so focus has left the cell by now */
  if(isTextField && ctrlOrMeta && (e.key.toLowerCase()==='z' || e.key.toLowerCase()==='y')) return;
  if(ctrlOrMeta && e.key.toLowerCase()==='z' && !e.shiftKey){ e.preventDefault(); doUndo(); }
  else if(ctrlOrMeta && (e.key.toLowerCase()==='y' || (e.shiftKey && e.key.toLowerCase()==='z'))){ e.preventDefault(); doRedo(); }
  else if(ctrlOrMeta && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='s'){ e.preventDefault(); saveProject(); }
});
initFillHandle();
updateUndoRedoUI();
document.getElementById('mAddCol').onclick = addColumn;
document.getElementById('tbAddCol').onclick = addColumn;
document.getElementById('mAddRow').onclick = ()=>addRows(10);
document.getElementById('tbAddRow').onclick = ()=>addRows(10);
document.getElementById('mDelCol').onclick = delLastColumn;
document.getElementById('mDelRow').onclick = delLastRow;

document.getElementById('mSetFormula').onclick = ()=>{ if(window.__psIcons && window.__psIcons.fx) return window.__psIcons.fx();
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Set Column Formula', `
    <p class="small">Formula runs across rows. Reference other columns by letter, e.g. <code>B*2+1</code> or <code>sin(A)</code>. Uses JS Math functions, plus <code>mod(a,b)</code> for a true (always non-negative) modulus.</p>
    <label>Target column<br><select class="num" style="width:100%" id="pTargetCol">${opts}</select></label><br><br>
    <label>Formula (in terms of column letters or Col(A))<br><input class="num" style="width:100%" id="pFormula" placeholder="e.g. Col(B)*2 + 1 or B*2 + 1"></label>
  `, ()=>{
    const ci = +document.getElementById('pTargetCol').value;
    const formula = document.getElementById('pFormula').value;
    const colNames = columns.map(c=>c.name);
    let fn;
    try{
      fn = new Function(...colNames, 'function mod(a,b){ return ((a % b) + b) % b; } with(Math){ return '+formula+'; }');
    }catch(err){
      showNotice('Formula error', `Couldn't parse the formula: ${err.message}. Check for typos, unmatched brackets, or a column letter that doesn't exist (available: ${colNames.join(', ')}).`);
      return;
    }
    snapshotState();
    const newValues = new Array(numRows);
    let failCount = 0, firstFailRow = -1;
    for(let r=0;r<numRows;r++){
      const args = columns.map(c=>parseFloat(c.values[r]));
      try{
        newValues[r] = fn(...args);
      }catch(err){
        newValues[r] = columns[ci].values[r]; // leave the original value on a per-row failure, don't abort the whole column
        failCount++;
        if(firstFailRow<0) firstFailRow = r;
      }
    }
    columns[ci].values = newValues;
    renderSheet();
    scheduleAutosave();
    if(failCount){
      setStatus(`Applied formula to column ${psEsc(columns[ci].name)} — ${failCount} row(s) failed (first at row ${firstFailRow+1}) and were left unchanged.`);
    } else {
      setStatus('Applied formula to column '+columns[ci].name);
    }
  });
};

document.getElementById('mMatrixSheet').onclick = ()=>{ if(window.PSX && PSX.newMatrix) PSX.newMatrix(); else setStatus('Matrix creator unavailable.'); };
{ const mxyz = document.getElementById('mXYZToMatrix'); if(mxyz) mxyz.onclick = psOpenXYZMatrixDialog; }

// ---------- Function Library: 20+ built-in transforms, applied to a column to produce a new column ----------
const FUNCTION_LIBRARY = [
  {id:'ln', label:'Natural Log — ln(x)', f:v=>Math.log(v)},
  {id:'log10', label:'Log base 10 — log₁₀(x)', f:v=>Math.log10(v)},
  {id:'log2', label:'Log base 2 — log₂(x)', f:v=>Math.log2(v)},
  {id:'logn', label:'Log base N — logₙ(x)', param:'Base N', f:(v,p)=>Math.log(v)/Math.log(p)},
  {id:'exp', label:'Exponential — eˣ', f:v=>Math.exp(v)},
  {id:'sqrt', label:'Square Root — √x', f:v=>Math.sqrt(v)},
  {id:'cbrt', label:'Cube Root — ∛x', f:v=>Math.cbrt(v)},
  {id:'square', label:'Square — x²', f:v=>v*v},
  {id:'cube', label:'Cube — x³', f:v=>v*v*v},
  {id:'reciprocal', label:'Reciprocal — 1/x', f:v=>1/v},
  {id:'abs', label:'Absolute Value / Modulus — |x|', f:v=>Math.abs(v)},
  {id:'modn', label:'Modulus — x mod N', param:'Divisor N', f:(v,p)=>((v % p)+p)%p},
  {id:'sin', label:'Sine — sin(x)', f:v=>Math.sin(v)},
  {id:'cos', label:'Cosine — cos(x)', f:v=>Math.cos(v)},
  {id:'tan', label:'Tangent — tan(x)', f:v=>Math.tan(v)},
  {id:'asin', label:'Arcsine — asin(x)', f:v=>Math.asin(v)},
  {id:'acos', label:'Arccosine — acos(x)', f:v=>Math.acos(v)},
  {id:'atan', label:'Arctangent — atan(x)', f:v=>Math.atan(v)},
  {id:'sinh', label:'Hyperbolic Sine — sinh(x)', f:v=>Math.sinh(v)},
  {id:'cosh', label:'Hyperbolic Cosine — cosh(x)', f:v=>Math.cosh(v)},
  {id:'tanh', label:'Hyperbolic Tangent — tanh(x)', f:v=>Math.tanh(v)},
  {id:'round', label:'Round', f:v=>Math.round(v)},
  {id:'floor', label:'Floor', f:v=>Math.floor(v)},
  {id:'ceil', label:'Ceiling', f:v=>Math.ceil(v)},
  {id:'sign', label:'Sign', f:v=>Math.sign(v)},
  {id:'zscore', label:'Normalize — Z-score (x−mean)/SD', wholeArray:true, f:arr=>{ const m=mean(arr), s=stdev(arr)||1; return arr.map(v=>(v-m)/s); }},
  {id:'minmax', label:'Normalize — Min-Max (0 to 1)', wholeArray:true, f:arr=>{ const mn=__psMin([...arr]), mx=__psMax([...arr]); const rng=(mx-mn)||1; return arr.map(v=>(v-mn)/rng); }},
  {id:'derivative', label:'Derivative — d(Y)/d(X)', needsX:true, f:(ys,xs)=>{
    const n=ys.length, out=new Array(n);
    for(let i=0;i<n;i++){
      if(n<2){ out[i]=NaN; }
      else if(i===0) out[i] = (ys[1]-ys[0])/(xs[1]-xs[0]);
      else if(i===n-1) out[i] = (ys[n-1]-ys[n-2])/(xs[n-1]-xs[n-2]);
      else out[i] = (ys[i+1]-ys[i-1])/(xs[i+1]-xs[i-1]);
    }
    return out;
  }},
  {id:'integral', label:'Integral — cumulative ∫Y d(X), trapezoidal', needsX:true, f:(ys,xs)=>{
    const n=ys.length, out=new Array(n); out[0]=0;
    for(let i=1;i<n;i++) out[i] = out[i-1] + (ys[i]+ys[i-1])/2*(xs[i]-xs[i-1]);
    return out;
  }},
];

document.getElementById('mApplyFunction').onclick = ()=>{
  const colOpts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  const fnOpts = FUNCTION_LIBRARY.map(fn=>`<option value="${fn.id}">${fn.label}</option>`).join('');
  showPrompt('Apply Function to Column', `
    <label>Source column (Y)<br><select class="num" style="width:100%" id="pFnSrcCol">${colOpts}</select></label><br><br>
    <label>X column <span class="small">(only used by Derivative / Integral)</span><br><select class="num" style="width:100%" id="pFnXCol">${colOpts}</select></label><br><br>
    <label>Function<br><select class="num" style="width:100%" id="pFnSelect">${fnOpts}</select></label><br><br>
    <div id="pFnParamRow" style="display:none;"><label id="pFnParamLabel">Parameter<br><input class="num" style="width:100%" id="pFnParam" value="2" inputmode="decimal"></label></div>
    <p class="small">Result is written to a new column. Derivative and Integral use the selected X column as the independent variable; Normalize (Z-score / Min-Max) transforms the whole column at once; everything else runs row by row.</p>
  `, ()=>{
    const srcCi = +document.getElementById('pFnSrcCol').value;
    const xCi = +document.getElementById('pFnXCol').value;
    const fnDef = FUNCTION_LIBRARY.find(f=>f.id===document.getElementById('pFnSelect').value);
    const param = parseFloat(document.getElementById('pFnParam').value);
    const srcColVals = columns[srcCi].values.map(v=>parseFloat(v));
    const hasAnyNumeric = srcColVals.some(v=>!isNaN(v));
    if(!hasAnyNumeric){ showNotice('Apply Function', 'The selected column has no numeric data.'); return; }
    // Results are placed back at their ORIGINAL row index (blank for rows that were non-numeric),
    // rather than compacting past gaps — otherwise a column with any blank/text rows would silently
    // shift out of row-alignment with the rest of the worksheet from that point on.
    let resultByRow = new Array(numRows).fill('');
    if(fnDef.needsX){
      const xColVals = columns[xCi].values.map(v=>parseFloat(v));
      const validRows = []; const ys = []; const xs = [];
      for(let r=0;r<numRows;r++){ if(!isNaN(srcColVals[r]) && !isNaN(xColVals[r])){ validRows.push(r); ys.push(srcColVals[r]); xs.push(xColVals[r]); } }
      if(xs.length<2){ showNotice('Apply Function', 'The X column and the source column need at least 2 rows that are both numeric on the same row, for Derivative/Integral.'); return; }
      const computed = fnDef.f(ys, xs);
      validRows.forEach((r,i)=>{ resultByRow[r] = computed[i]; });
    } else if(fnDef.wholeArray){
      const validRows = []; const vals = [];
      for(let r=0;r<numRows;r++){ if(!isNaN(srcColVals[r])){ validRows.push(r); vals.push(srcColVals[r]); } }
      const computed = fnDef.f(vals);
      validRows.forEach((r,i)=>{ resultByRow[r] = computed[i]; });
    } else if(fnDef.param){
      for(let r=0;r<numRows;r++){ if(!isNaN(srcColVals[r])) resultByRow[r] = fnDef.f(srcColVals[r], param); }
    } else {
      for(let r=0;r<numRows;r++){ if(!isNaN(srcColVals[r])) resultByRow[r] = fnDef.f(srcColVals[r]); }
    }
    const shortLabel = fnDef.label.split(' — ')[0];
    const newCol = {name: generateUniqueColName(), longName: `${shortLabel}(${psEsc(columns[srcCi].name)})`, type:'Y', values: resultByRow.map(v=> (v!=='' && isFinite(v)) ? Number(v.toFixed(6)) : '')};
    snapshotState();
    columns.push(newCol);
    renderSheet();
    scheduleAutosave();
    setStatus(`Applied "${fnDef.label}" to column ${psEsc(columns[srcCi].name)} → new column ${newCol.name} (row-aligned; blank rows stay blank)`);
  });
  const sel = document.getElementById('pFnSelect');
  const updateParamVisibility = ()=>{
    const fnDef = FUNCTION_LIBRARY.find(f=>f.id===sel.value);
    const row = document.getElementById('pFnParamRow');
    if(fnDef && fnDef.param){ row.style.display='block'; document.getElementById('pFnParamLabel').innerHTML = fnDef.param+'<br><input class="num" style="width:100%" id="pFnParam" value="2" inputmode="decimal">'; }
    else row.style.display = 'none';
  };
  sel.addEventListener('change', updateParamVisibility);
  updateParamVisibility();
};

document.getElementById('mNamedRange').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Define Named Range', `
    <label>Range name<br><input class="num" style="width:100%" id="pRangeName" placeholder="e.g. MainSignal" inputmode="decimal"></label><br><br>
    <label>Column<br><select class="num" style="width:100%" id="pRangeCol">${opts}</select></label>
  `, ()=>{
    const name = document.getElementById('pRangeName').value.trim();
    const ci = +document.getElementById('pRangeCol').value;
    if(!name) return setStatus('Enter a name for the range.');
    if(!window._namedRanges) window._namedRanges = {};
    window._namedRanges[name] = ci;
    renderNamedRangeList();
    setStatus('Named range "'+name+'" defined — click it on the Worksheet panel to quick-set X, Ctrl+click to toggle as Y.');
  });
};
function renderNamedRangeList(){
  const wrap = document.getElementById('namedRangeList');
  const ranges = window._namedRanges || {};
  const entries = Object.entries(ranges);
  if(!entries.length){ wrap.innerHTML = '— none defined —'; return; }
  wrap.innerHTML = entries.map(([n,c])=>
    columns[c] ? `<div class="namedRangeChip" data-ci="${c}" title="Click: set as X on Graph tab · Ctrl+click: toggle as Y">🏷 ${n} → ${psEsc(columns[c].name)}</div>` : ''
  ).join('');
  wrap.querySelectorAll('.namedRangeChip').forEach(chip=>{
    chip.addEventListener('click', e=>{
      const ci = +chip.dataset.ci;
      if(e.ctrlKey || e.metaKey){
        const cb = document.querySelector(`.ycheck[value="${ci}"]`);
        if(cb){ cb.checked = !cb.checked; }
        setStatus(`Toggled ${psEsc(columns[ci].name)} as a Y column.`);
      } else {
        document.getElementById('xColSelect').value = ci;
        setStatus(`Set ${psEsc(columns[ci].name)} as the X column.`);
      }
      if(chart){ switchView('graph'); plotGraph(); }
    });
  });
}

document.getElementById('tbPlot').onclick = ()=>{ switchView('graph'); plotGraph(); };
document.getElementById('plotBtn2').onclick = plotGraph;
['ebModeSelect','ebYSrc','ebXSrc','ebYVal','ebXVal'].forEach(id=>{ const e=document.getElementById(id); if(e) e.addEventListener('change', ()=>{ psEbVis(); try{ snapshotState(); }catch(x){} plotGraph(); scheduleAutosave(); }); });
psEbFill();
document.getElementById('paletteSelect').onchange = e=>{ currentPalette = e.target.value; plotGraph(); };
if(document.getElementById('psJournalSelect')){
  document.getElementById('psJournalSelect').onchange = e=>{
    if(e.target.value) psApplyJournalPreset(e.target.value, { cycleSeries: true });
  };
}
if(document.getElementById('psPlotDetailsQuickBtn')){
  document.getElementById('psPlotDetailsQuickBtn').onclick = ()=>{
    if(window.__psIcons && typeof window.__psIcons.layers === 'function') window.__psIcons.layers();
    else setStatus('Plot Details ready once a graph is drawn.');
  };
}
document.getElementById('showLegend').onchange = plotGraph;
document.getElementById('showGrid').onchange = plotGraph;
['multiXPairCheck','errColSelect'].forEach(id=>{ const e=document.getElementById(id); if(e) e.addEventListener('change', ()=>{ syncActiveGraphFromUI(); if(psGraphShown()) plotGraph(); }); });
document.getElementById('lineSizeSelect').onchange = plotGraph;
document.getElementById('btnLineDec').onclick = () => { let el = document.getElementById('lineSizeSelect'); if(el.value > 1) { el.value--; plotGraph(); } };
document.getElementById('btnLineInc').onclick = () => { let el = document.getElementById('lineSizeSelect'); if(el.value < 20) { el.value++; plotGraph(); } };
/* Point Size: independent size of the circles (scatter / line + symbol). Empty = Auto. */
(function(){
  const el=document.getElementById('pointSizeSelect'); if(!el) return;
  function apply(clearSeries){
    /* a size picked here applies to every series: drop old per-series Symbol-size overrides from Plot Details so they cannot hide the change */
    if(clearSeries && window._psDetails){ Object.keys(window._psDetails).forEach(k=>{ if(window._psDetails[k]) delete window._psDetails[k].radius; }); }
    try{ plotGraph(); }catch(e){ console.error(e); }
    try{ const v=parseFloat(el.value); setStatus(isFinite(v)&&v>0?('Point size: '+v+' px (all series).'):'Point size: automatic (follows Line Size).'); }catch(e){}
  }
  const cur=()=>{ const v=parseFloat(el.value); if(isFinite(v)&&v>0) return v; const ls=parseFloat(document.getElementById('lineSizeSelect').value)||2; return Math.round(ls*2); };
  const clamp=v=>Math.max(0.5,Math.min(40,Math.round(v*2)/2));
  el.addEventListener('change',()=>{ if(el.value!==''){ el.value=String(clamp(parseFloat(el.value)||0.5)); } apply(true); });
  document.getElementById('btnPtDec').onclick=()=>{ el.value=String(clamp(cur()-1)); apply(true); };
  document.getElementById('btnPtInc').onclick=()=>{ el.value=String(clamp(cur()+1)); apply(true); };
  document.getElementById('btnPtAuto').onclick=()=>{ el.value=''; apply(true); };
})();
document.getElementById('logY').onchange = plotGraph;
document.getElementById('xAxisLabelInput').addEventListener('change', plotGraph);
document.getElementById('yAxisLabelInput').addEventListener('change', plotGraph);
document.getElementById('zAxisLabelInput').addEventListener('change', plotGraph);
document.getElementById('xColSelect').onchange = plotGraph;
document.getElementById('zColSelect').addEventListener('change', ()=>{ window._psSurfacePreferXYZ = true; const v=document.getElementById('chartTypeSelect').value; if(v==='scatter3d'||v==='surface3d'||v==='contour') plotGraph(); });
document.getElementById('colorByColSelect').onchange = plotGraph;
document.getElementById('yColChecklist').addEventListener('change', plotGraph);
document.getElementById('chartTypeSelect').addEventListener('change', ()=>{
  const v = document.getElementById('chartTypeSelect').value;
  updateErrColRowVisibility();
  updateZColRowVisibility();
});

document.getElementById('zoom3dIn').onclick = ()=>{ const m=getMini3D(); m.zoom=Math.min(4,m.zoom*1.15); m.render(); };
document.getElementById('zoom3dOut').onclick = ()=>{ const m=getMini3D(); m.zoom=Math.max(.3,m.zoom*0.87); m.render(); };
document.getElementById('reset3dView').onclick = ()=>{ getMini3D().resetView(); };

document.getElementById('addTrendBtn').onclick = ()=>{
  if(!chart){ setStatus('Plot a graph first'); return; }
  const yCis = getSelectedYCols();
  const ci = yCis[0]; if(ci===undefined) return;
  const xCi = getXColForY(ci);
  if(xCi < 0 || !columns[xCi]){ setStatus('Select an X column for the trendline.'); return; }
  const pair = pairedXY(xCi, ci);
  const xs = pair.xs, ys = pair.ys;
  if(xs.length<2){ setStatus('Need at least 2 unmasked numeric points for trendline.'); return; }
  const wRes = psComputeFitWeights(xCi, ci, xs, ys, pair);
  const wsActive = wRes.ws;
  const fit = wsActive ? linregWeighted(xs, ys, wsActive) : linreg(xs, ys);
  const predictFn = x => fit.a * x + fit.b;
  const trendData = xs.map(x=>({x, y: predictFn(x)}));
  const wSuffix = wsActive ? ' [' + wRes.shortTag + ']' : '';
  chart.data.datasets.push({type:'line', label:`Trend: y=${fit.a.toFixed(3)}x+${fit.b.toFixed(3)}${wSuffix}`, data:trendData, borderColor:'#888', borderDash:[6,4], pointRadius:0, fill:false, _isTrend:true, _isDynamicFit:true, _fitFn:predictFn, _fitN:2});
  if(chart.stop) chart.stop();
  chart.update('none');
  const rep = psComputeFitStats((p,x)=>p[0]*x+p[1], [fit.a, fit.b], ['a','b'], xs, ys, { weights: wsActive, r2: fit.r2 });
  const eq = `y = ${psSig(fit.a)}·x${psTerm(fit.b)}    (R² = ${fit.r2.toFixed(4)})${wRes.label}${rep.text}`;
  const eqEl = document.getElementById('fitEq');
  if(eqEl){ eqEl.style.whiteSpace = 'pre-wrap'; eqEl.textContent = eq; }
  window._lastFit = {
    xs, ys, ws: wsActive, weightMode: wRes.modeUsed, weightLabel: wRes.shortTag,
    rowIndices: pair.rowIndices, predictFn, type:'linear', modelLabel:'a·x + b',
    r2: fit.r2, paramNames:['a','b'], params:[fit.a, fit.b], se: rep.se, fixed:[false,false],
    kFree: 2, stats: rep.stats
  };
  window._lastFitModel = { f:(p,x)=>p[0]*x+p[1], p:[fit.a, fit.b] };
  const cw = document.getElementById('chartCanvasWrap');
  const allowQuickDock = !!(cw && cw.getBoundingClientRect().height >= 340);
  psRenderInlineResiduals(window._lastFit, { keepOpenState: !allowQuickDock });
};

document.getElementById('addHLineBtn').onclick = ()=>{
  showPrompt('Add Horizontal Reference Line', `
    <label>Y value<br><input class="num" style="width:100%" id="pAnnVal" placeholder="e.g. 25" inputmode="decimal"></label><br><br>
    <label>Label (optional)<br><input class="num" style="width:100%" id="pAnnText" placeholder="e.g. Threshold"></label>
  `, ()=>{
    const value = parseFloat(document.getElementById('pAnnVal').value);
    if(isNaN(value)){ setStatus('Enter a numeric Y value.'); return; }
    snapshotState();
    const id = 'a'+Date.now();
    graphAnnotations.push({id, type:'hline', value, text: document.getElementById('pAnnText').value, color:'#a4372f'});
    window._psSelectedAnnId = id;
    renderAnnotationList();
    psOpenRightPanelSec('annotationsPanelSec');
    if(chart) chart.update(); else { switchView('graph'); plotGraph(); }
    scheduleAutosave();
  });
};
function psOpenRightPanelSec(secId, focusId){
  const sec = document.getElementById(secId);
  if(!sec) return;
  if(document.body.classList.contains('ps-nr') && window.psTogglePane) psTogglePane('right');
  sec.classList.remove('collapsed');
  const hd = sec.querySelector(':scope > .head');
  if(hd) hd.setAttribute('aria-expanded', 'true');
  if(window.innerWidth <= 860 && typeof openDrawer==='function') openDrawer('rightpane');
  try{ sec.scrollIntoView({ block:'start' }); }catch(_){}
  if(focusId){
    const f = document.getElementById(focusId);
    if(f) setTimeout(()=>{ try{ f.focus(); }catch(_){} }, 40);
  }
}
window.psOpenRightPanelSec = psOpenRightPanelSec;

(function psWireRightPanelAccordions(){
  document.querySelectorAll('#rightpane .panel-sec > .head').forEach(hd=>{
    if(hd.dataset.psAccWired) return;
    hd.dataset.psAccWired = '1';
    const sec = hd.closest('.panel-sec');
    if(!sec) return;
    hd.setAttribute('aria-expanded', sec.classList.contains('collapsed') ? 'false' : 'true');
    const toggle = ()=>{
      const collapsed = sec.classList.toggle('collapsed');
      hd.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    };
    hd.addEventListener('click', toggle);
    hd.addEventListener('keydown', e=>{
      if(e.key==='Enter' || e.key===' '){ e.preventDefault(); toggle(); }
    });
  });
})();

if(document.getElementById('annPanHLine')) document.getElementById('annPanHLine').onclick = ()=>document.getElementById('addHLineBtn').click();
if(document.getElementById('annPanVLine')) document.getElementById('annPanVLine').onclick = ()=>document.getElementById('addVLineBtn').click();
if(document.getElementById('annPanText')) document.getElementById('annPanText').onclick = ()=>document.getElementById('addTextBtn').click();
if(document.getElementById('annPanBox')) document.getElementById('annPanBox').onclick = ()=>{
  if(!chart || !chart.scales || !chart.scales.x || !chart.scales.y){ switchView('graph'); plotGraph(); }
  const ann = psAddStatBox('Stat Note\nEditable box', { fontSize: 11.5 });
  if(ann) psOpenRightPanelSec('annotationsPanelSec');
};
function _psEnsureGraphReady(){
  if(!chart || !chart.scales || !chart.scales.x || !chart.scales.y){ switchView('graph'); plotGraph(); }
  return !!(chart && chart.scales && chart.scales.x && chart.scales.y);
}
if(document.getElementById('annPanArrow')) document.getElementById('annPanArrow').onclick = ()=>{
  if(!_psEnsureGraphReady()) return;
  const xs = chart.scales.x, ys = chart.scales.y;
  const xSpan = (xs.max - xs.min) || 1, ySpan = (ys.max - ys.min) || 1;
  let tipX = +(xs.min + 0.58 * xSpan).toPrecision(4), tipY = +(ys.min + 0.72 * ySpan).toPrecision(4);
  const ds = chart.data && chart.data.datasets && chart.data.datasets[0];
  if(ds && Array.isArray(ds.data) && ds.data.length){
    let bestY = -Infinity, bestX = tipX;
    ds.data.forEach((pt, idx)=>{
      const yv = (pt && typeof pt==='object') ? +pt.y : +pt;
      const xv = (pt && typeof pt==='object' && pt.x!=null) ? +pt.x : idx;
      if(isFinite(yv) && isFinite(xv) && yv > bestY){ bestY = yv; bestX = xv; }
    });
    if(isFinite(bestY)){ tipX = +bestX.toPrecision(4); tipY = +bestY.toPrecision(4); }
  }
  const tailX = +(tipX - 0.16 * xSpan).toPrecision(4), tailY = +(tipY + 0.14 * ySpan).toPrecision(4);
  showPrompt('Add Callout Arrow',
    `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">`+
    `<label>Tail X<input class="num" id="pArrX1" value="${tailX}"></label><label>Tail Y<input class="num" id="pArrY1" value="${tailY}"></label>`+
    `<label>Tip X<input class="num" id="pArrX2" value="${tipX}"></label><label>Tip Y<input class="num" id="pArrY2" value="${tipY}"></label></div>`+
    `<br><label>Optional label at tail<br><input class="num" id="pArrLbl" style="width:100%" placeholder="e.g. Peak feature"></label>`,
    ()=>{
      const x1=parseFloat(document.getElementById('pArrX1').value), y1=parseFloat(document.getElementById('pArrY1').value);
      const x2=parseFloat(document.getElementById('pArrX2').value), y2=parseFloat(document.getElementById('pArrY2').value);
      if(!isFinite(x1)||!isFinite(y1)||!isFinite(x2)||!isFinite(y2)) return setStatus('Enter numeric coordinates for arrow.');
      const lbl = (document.getElementById('pArrLbl').value||'').trim();
      snapshotState();
      const id = 'arr_' + Date.now();
      const grp = lbl ? 'g_' + Date.now() : undefined;
      graphAnnotations.push({ id, type:'shape', kind:'arrow', x1, y1, x2, y2, color:'#a4372f', lineWidth:2, group:grp });
      if(lbl) graphAnnotations.push({ id:'arrt_'+Date.now(), type:'text', x:x1, y:y1, text:lbl, color:'#a4372f', box:true, bold:true, fontSize:11, group:grp });
      window._psSelectedAnnId = id;
      renderAnnotationList(); chart.update(); scheduleAutosave();
      psOpenRightPanelSec('annotationsPanelSec');
      setStatus('Arrow callout added.');
    });
};
if(document.getElementById('annPanBand')) document.getElementById('annPanBand').onclick = ()=>{
  if(!_psEnsureGraphReady()) return;
  const xs = chart.scales.x, ys = chart.scales.y;
  const yDef1 = +(ys.min + (ys.max-ys.min)*0.3).toPrecision(4), yDef2 = +(ys.min + (ys.max-ys.min)*0.65).toPrecision(4);
  showPrompt('Add Shaded Reference Band',
    `<label>Orientation<br><select class="num" id="pBandType" style="width:100%"><option value="hband">Horizontal (Y range)</option><option value="vband">Vertical (X range)</option></select></label><br><br>`+
    `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><label>Min<input class="num" id="pBandMin" value="${yDef1}"></label><label>Max<input class="num" id="pBandMax" value="${yDef2}"></label></div>`+
    `<br><label>Label<br><input class="num" id="pBandLbl" style="width:100%" placeholder="e.g. Target zone"></label><br><br>`+
    `<label>Color <input type="color" id="pBandCol" value="#2b7de9"></label>`,
    ()=>{
      const tp = document.getElementById('pBandType').value;
      const v1 = parseFloat(document.getElementById('pBandMin').value), v2 = parseFloat(document.getElementById('pBandMax').value);
      if(!isFinite(v1) || !isFinite(v2)) return setStatus('Enter valid band bounds.');
      const col = document.getElementById('pBandCol').value || '#2b7de9';
      const lbl = (document.getElementById('pBandLbl').value||'').trim();
      snapshotState();
      const id = 'bnd_' + Date.now();
      const ann = tp==='vband'
        ? { id, type:'vband', x1:Math.min(v1,v2), x2:Math.max(v1,v2), color:col, opacity:0.14, dash:'dot', text:lbl }
        : { id, type:'hband', y1:Math.min(v1,v2), y2:Math.max(v1,v2), color:col, opacity:0.14, dash:'dot', text:lbl };
      graphAnnotations.push(ann);
      window._psSelectedAnnId = id;
      renderAnnotationList(); chart.update(); scheduleAutosave();
      psOpenRightPanelSec('annotationsPanelSec');
      setStatus('Reference band added.');
    });
  setTimeout(()=>{
    const sel = document.getElementById('pBandType');
    if(sel) sel.onchange = ()=>{
      const isV = sel.value === 'vband';
      const sc = isV ? xs : ys;
      document.getElementById('pBandMin').value = +(sc.min + (sc.max-sc.min)*0.3).toPrecision(4);
      document.getElementById('pBandMax').value = +(sc.min + (sc.max-sc.min)*0.65).toPrecision(4);
    };
  }, 15);
};
if(document.getElementById('annPanMeanSd')) document.getElementById('annPanMeanSd').onclick = ()=>{
  if(!_psEnsureGraphReady()) return;
  let ys = [];
  const yCis = getSelectedYCols();
  if(yCis.length && columns[yCis[0]]) ys = numericUnmasked(columns[yCis[0]].values);
  if(ys.length < 2 && chart.data && chart.data.datasets && chart.data.datasets[0]){
    ys = (chart.data.datasets[0].data||[]).map(pt=>(pt&&typeof pt==='object')?+pt.y:+pt).filter(isFinite);
  }
  if(ys.length < 2){ setStatus('Need at least 2 numeric Y values for Mean±SD band.'); return; }
  const mu = mean(ys), sd = stdev(ys);
  snapshotState();
  graphAnnotations = graphAnnotations.filter(a=>!a.psAutoMeanSd);
  const stamp = Date.now();
  const bandId = 'msd_b_' + stamp;
  graphAnnotations.push({ id:bandId, type:'hband', psAutoMeanSd:true, y1:+(mu-sd).toPrecision(4), y2:+(mu+sd).toPrecision(4), color:'#2b7de9', opacity:0.13, dash:'dot', text:`Mean ± 1 SD (${mu.toPrecision(3)} ± ${sd.toPrecision(3)})` });
  graphAnnotations.push({ id:'msd_l_' + stamp, type:'hline', psAutoMeanSd:true, value:+mu.toPrecision(4), color:'#2b7de9', dash:'dash', lineWidth:1.6, text:`Mean = ${mu.toPrecision(4)}` });
  window._psSelectedAnnId = bandId;
  window._psHideAllAnnotations = false;
  renderAnnotationList(); chart.update(); scheduleAutosave();
  psOpenRightPanelSec('annotationsPanelSec');
  setStatus(`Added Mean (${mu.toPrecision(4)}) ± 1 SD (${sd.toPrecision(3)}) band.`);
};
if(document.getElementById('annPanVisBtn')) document.getElementById('annPanVisBtn').onclick = ()=>{
  window._psHideAllAnnotations = !window._psHideAllAnnotations;
  renderAnnotationList();
  if(chart) chart.draw();
  setStatus(window._psHideAllAnnotations ? 'Annotations hidden on canvas.' : 'Annotations visible on canvas.');
};
if(document.getElementById('annSelColor')) document.getElementById('annSelColor').onchange = e=>{
  const a = window._psSelectedAnnId && graphAnnotations.find(x=>x.id===window._psSelectedAnnId);
  if(!a) return;
  snapshotState();
  a.color = e.target.value;
  renderAnnotationList(); if(chart) chart.update(); scheduleAutosave();
};
if(document.getElementById('annSelDash')) document.getElementById('annSelDash').onchange = e=>{
  const a = window._psSelectedAnnId && graphAnnotations.find(x=>x.id===window._psSelectedAnnId);
  if(!a) return;
  snapshotState();
  a.dash = e.target.value;
  renderAnnotationList(); if(chart) chart.update(); scheduleAutosave();
};
if(document.getElementById('annSelDupBtn')) document.getElementById('annSelDupBtn').onclick = ()=>{
  const a = window._psSelectedAnnId && graphAnnotations.find(x=>x.id===window._psSelectedAnnId);
  if(!a) return;
  snapshotState();
  const copy = JSON.parse(JSON.stringify(a));
  copy.id = 'dup_' + Date.now();
  delete copy.psAutoPeak; delete copy.psAutoMeanSd; delete copy.group;
  const xs = chart && chart.scales && chart.scales.x, ys = chart && chart.scales && chart.scales.y;
  const dx = xs ? ((xs.max - xs.min) || 1) * 0.04 : 0.5, dy = ys ? ((ys.max - ys.min) || 1) * 0.04 : 0.5;
  if(copy.type==='hline') copy.value = +((+copy.value + dy).toPrecision(4));
  else if(copy.type==='vline') copy.value = +((+copy.value + dx).toPrecision(4));
  else if(copy.type==='hband'){ copy.y1 = +((+copy.y1+dy).toPrecision(4)); copy.y2 = +((+copy.y2+dy).toPrecision(4)); }
  else if(copy.type==='vband'){ copy.x1 = +((+copy.x1+dx).toPrecision(4)); copy.x2 = +((+copy.x2+dx).toPrecision(4)); }
  else if(copy.type==='text'){ copy.x = +((+copy.x+dx).toPrecision(4)); copy.y = +((+copy.y+dy).toPrecision(4)); }
  else if(copy.type==='shape'){ copy.x1+=dx; copy.x2+=dx; copy.y1+=dy; copy.y2+=dy; }
  graphAnnotations.push(copy);
  window._psSelectedAnnId = copy.id;
  renderAnnotationList(); if(chart) chart.update(); scheduleAutosave();
  setStatus('Duplicated selected annotation.');
};
if(document.getElementById('annSelEditBtn')) document.getElementById('annSelEditBtn').onclick = ()=>{
  const a = window._psSelectedAnnId && graphAnnotations.find(x=>x.id===window._psSelectedAnnId);
  if(a && typeof psEditAnnotationDialog==='function') psEditAnnotationDialog(a);
};
if(document.getElementById('annSelDelBtn')) document.getElementById('annSelDelBtn').onclick = ()=>{
  const id = window._psSelectedAnnId; if(!id) return;
  snapshotState();
  graphAnnotations = graphAnnotations.filter(a=>a.id!==id);
  window._psSelectedAnnId = null;
  renderAnnotationList(); if(chart) chart.update(); scheduleAutosave();
  setStatus('Deleted selected annotation.');
};
if(document.getElementById('annPanClear')) document.getElementById('annPanClear').onclick = ()=>{
  if(!graphAnnotations.length) return setStatus('No annotations to clear.');
  showConfirm('Clear Annotations', `Remove all ${graphAnnotations.length} annotation(s) from this graph? (Ctrl+Z undoes.)`, ()=>{
    snapshotState();
    graphAnnotations.length = 0;
    window._psSelectedAnnId = null;
    renderAnnotationList();
    if(chart) chart.update();
    scheduleAutosave();
    setStatus('All annotations cleared from active graph.');
  });
};

document.getElementById('addVLineBtn').onclick = ()=>{
  showPrompt('Add Vertical Reference Line', `
    <label>X value (or category label)<br><input class="num" style="width:100%" id="pAnnVal" placeholder="e.g. 5 or Group A"></label><br><br>
    <label>Label (optional)<br><input class="num" style="width:100%" id="pAnnText" placeholder="e.g. Event start"></label>
  `, ()=>{
    const raw = (document.getElementById('pAnnVal').value || '').trim();
    let value = parseFloat(raw);
    if(isNaN(value) && chart && chart.scales && chart.scales.x && chart.scales.x.type==='category'){
      const lbls = (chart.data && Array.isArray(chart.data.labels)) ? chart.data.labels : [];
      const idx = lbls.findIndex(l=>String(l).trim().toLowerCase() === raw.toLowerCase());
      if(idx >= 0) value = idx;
    }
    if(isNaN(value)){ setStatus('Enter a numeric X value or exact category label.'); return; }
    snapshotState();
    const id = 'a'+Date.now();
    graphAnnotations.push({id, type:'vline', value, text: document.getElementById('pAnnText').value, color:'#0f5c8c'});
    window._psSelectedAnnId = id;
    renderAnnotationList();
    psOpenRightPanelSec('annotationsPanelSec');
    if(chart) chart.update(); else { switchView('graph'); plotGraph(); }
    scheduleAutosave();
  });
};
document.getElementById('addTextBtn').onclick = ()=>{
  showPrompt('Add Text Label', `
    <label>X position<br><input class="num" style="width:100%" id="pAnnX" placeholder="e.g. 3" inputmode="decimal"></label><br><br>
    <label>Y position<br><input class="num" style="width:100%" id="pAnnY" placeholder="e.g. 20" inputmode="decimal"></label><br><br>
    <label>Text<br><input class="num" style="width:100%" id="pAnnText" placeholder="e.g. Peak response"></label>
  `, ()=>{
    const x = parseFloat(document.getElementById('pAnnX').value), y = parseFloat(document.getElementById('pAnnY').value);
    const text = document.getElementById('pAnnText').value;
    if(isNaN(x) || isNaN(y) || !text){ setStatus('Enter X, Y, and text.'); return; }
    snapshotState();
    const id = 'a'+Date.now();
    graphAnnotations.push({id, type:'text', x, y, text, color:'#1c2530'});
    window._psSelectedAnnId = id;
    renderAnnotationList();
    psOpenRightPanelSec('annotationsPanelSec');
    if(chart) chart.update(); else { switchView('graph'); plotGraph(); }
    scheduleAutosave();
  });
};

function computeStats(){
  const ci = +document.getElementById('statColSelect').value;
  if(isNaN(ci) || !columns[ci]) return;
  const vals = numericUnmasked(columns[ci].values);
  const maskedCnt = (window._excludedRowIndices && window._excludedRowIndices.size) ? window._excludedRowIndices.size : 0;
  const out = document.getElementById('statOutput');
  if(vals.length===0){ out.innerHTML = '<div class="k">No numeric data</div>'; return; }
  const m = mean(vals), sd = stdev(vals);
  out.innerHTML = `
    <div class="k">N</div><div class="v">${vals.length}</div>
    <div class="k">Mean</div><div class="v">${m.toFixed(4)}</div>
    <div class="k">Std Dev</div><div class="v">${sd.toFixed(4)}</div>
    <div class="k">Min</div><div class="v">${__psMin(vals).toFixed(4)}</div>
    <div class="k">Max</div><div class="v">${__psMax(vals).toFixed(4)}</div>
    <div class="k">Median</div><div class="v">${median(vals).toFixed(4)}</div>
    <div class="k">Q1</div><div class="v">${quantile(vals,.25).toFixed(4)}</div>
    <div class="k">Q3</div><div class="v">${quantile(vals,.75).toFixed(4)}</div>
    <div class="k">Sum</div><div class="v">${vals.reduce((s,v)=>s+v,0).toFixed(4)}</div>
    <div class="k">SEM</div><div class="v">${(sd/Math.sqrt(vals.length)).toFixed(4)}</div>
    ${maskedCnt ? `<div class="k">Masked rows</div><div class="v">${maskedCnt} excluded</div>` : ''}
  `;
}
document.getElementById('statColSelect').onchange = function(){ this._psPicked = true; computeStats(); };
document.getElementById('aStats').onclick = ()=>{ const sec = document.querySelector('#rightpane .panel-sec'); if(!sec.id) sec.id = 'statsPanelSec'; psOpenRightPanelSec(sec.id); computeStats(); setStatus('Descriptive statistics are in the panel on the right.'); };
if(document.getElementById('psSaveStatsReportBtn')) document.getElementById('psSaveStatsReportBtn').onclick = ()=>psCreateStatsReportSheet();
if(document.getElementById('psCreateFitReportBtn')) document.getElementById('psCreateFitReportBtn').onclick = ()=>psCreateFitReportSheet(window._lastFit);
if(document.getElementById('psAddNoteReportBtn')) document.getElementById('psAddNoteReportBtn').onclick = ()=>addReport();
if(document.getElementById('addMatrixLeftBtn')) document.getElementById('addMatrixLeftBtn').onclick = ()=>psAddMatrixSheet(12, 12);
if(document.getElementById('psWbPrevBtn')) document.getElementById('psWbPrevBtn').onclick = ()=>{ if(sheets.length>1){ const p=(activeSheetIdx-1+sheets.length)%sheets.length; loadSheet(p); switchView('sheet'); } };
if(document.getElementById('psWbNextBtn')) document.getElementById('psWbNextBtn').onclick = ()=>{ if(sheets.length>1){ const n=(activeSheetIdx+1)%sheets.length; loadSheet(n); switchView('sheet'); } };
if(document.getElementById('psWbAddSheetBtn')) document.getElementById('psWbAddSheetBtn').onclick = ()=>addSheet();
if(document.getElementById('psWbAddMatrixBtn')) document.getElementById('psWbAddMatrixBtn').onclick = ()=>psAddMatrixSheet(12, 12);
if(document.getElementById('psWbDupSheetBtn')) document.getElementById('psWbDupSheetBtn').onclick = ()=>psDuplicateActiveSheet();
if(document.getElementById('psReportSelect')) document.getElementById('psReportSelect').onchange = e=>{ const idx=parseInt(e.target.value,10); if(idx>=0) loadReport(idx); };
if(document.getElementById('psRepNewBtn')) document.getElementById('psRepNewBtn').onclick = ()=>addReport();
if(document.getElementById('psRepRenameBtn')) document.getElementById('psRepRenameBtn').onclick = ()=>{
  const cur=reports[activeReportIdx]; if(!cur) return;
  showPrompt('Rename Report Sheet', `<label>Report name<br><input class="num" style="width:100%" id="pRepNameTop" value="${psEsc(cur.name)}"></label>`, ()=>{
    const nv=document.getElementById('pRepNameTop').value.trim();
    if(nv){ snapshotState(); cur.name=nv; cur.updatedAt=new Date().toISOString(); renderReportTabs(); renderActiveReportSheet(); scheduleAutosave(); }
  });
};
if(document.getElementById('psRepDupBtn')) document.getElementById('psRepDupBtn').onclick = ()=>{
  const cur=reports[activeReportIdx]; if(!cur) return;
  const copy=_psCloneSafe(cur); delete copy.id; copy.name=cur.name+'_Copy'; copy.title=cur.title+' (Copy)';
  psCreateReportSheet(copy, { open:true });
};
if(document.getElementById('psRepToSheetBtn')) document.getElementById('psRepToSheetBtn').onclick = ()=>psSendReportToSheet(reports[activeReportIdx]);
if(document.getElementById('psRepCopyMdBtn')) document.getElementById('psRepCopyMdBtn').onclick = ()=>{
  const rep=reports[activeReportIdx]; if(!rep) return;
  const md=psReportToMarkdown(rep);
  try{ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(()=>setStatus('Copied Report Sheet Markdown to clipboard.')).catch(()=>setStatus('Markdown generated ('+md.length+' chars).')); else setStatus('Markdown ready ('+md.length+' chars).'); }catch(_){ setStatus('Markdown ready ('+md.length+' chars).'); }
};
if(document.getElementById('psRepExportHtmlBtn')) document.getElementById('psRepExportHtmlBtn').onclick = ()=>{
  const rep=reports[activeReportIdx]; if(!rep) return;
  const sec=(document.getElementById('psReportBody')||{}).innerHTML||'';
  const htmlDoc=`\x3C!DOCTYPE html>\x3Chtml><head><meta charset="utf-8"><title>${psEsc(rep.title||rep.name)}</title><style>body{font-family:Segoe UI,Arial,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#1e293b}table{border-collapse:collapse;width:100%;margin:10px 0}th,td{border:1px solid #cbd5e1;padding:6px 8px;font-size:12.5px}th{background:#f1f5f9;text-align:left}.ps-rep-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0}.ps-rep-kpi{border:1px solid #cbd5e1;padding:8px;border-radius:4px;background:#f8fafc}.ps-rep-kpi-lbl{font-size:11px;color:#64748b}.ps-rep-kpi-val{font-size:14px;font-weight:700}</style></head><body>${sec}</body></html>`;
  const blob=new Blob([htmlDoc],{type:'text/html'});
  triggerDownload(URL.createObjectURL(blob),(rep.name||'report')+'.html');
  setStatus('Exported report sheet HTML.');
};
if(document.getElementById('psRepBackSplitBtn')) document.getElementById('psRepBackSplitBtn').onclick = ()=>switchView('sheet');
if(document.getElementById('psRepDelBtn')) document.getElementById('psRepDelBtn').onclick = ()=>{
  const cur=reports[activeReportIdx]; if(!cur) return;
  showConfirm('Delete Report Sheet', `Delete report "${cur.name}"? (Ctrl+Z undoes this.)`, ()=>deleteReport(activeReportIdx));
};
setTimeout(()=>{ try{ renderReportTabs(); renderWorkbookBottomBar(); }catch(_){} }, 80);

// Numerical-Recipes-style regularized incomplete beta function, used to get a
// real F-distribution p-value for ANOVA (and could back other tests too).
function gammln(x){
  const cof=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x, tmp=x+5.5;
  tmp -= (x+0.5)*Math.log(tmp);
  let ser=1.000000000190015;
  for(let j=0;j<6;j++){ y+=1; ser+=cof[j]/y; }
  return -tmp+Math.log(2.5066282746310005*ser/x);
}
function betacf(a,b,x){
  const MAXIT=100, EPS=3e-7, FPMIN=1e-30;
  const qab=a+b, qap=a+1, qam=a-1;
  let c=1, d=1-qab*x/qap;
  if(Math.abs(d)<FPMIN) d=FPMIN;
  d=1/d; let h=d;
  for(let m=1;m<=MAXIT;m++){
    const m2=2*m;
    let aa = m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d; if(Math.abs(d)<FPMIN) d=FPMIN;
    c=1+aa/c; if(Math.abs(c)<FPMIN) c=FPMIN;
    d=1/d; h*=d*c;
    aa = -(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d; if(Math.abs(d)<FPMIN) d=FPMIN;
    c=1+aa/c; if(Math.abs(c)<FPMIN) c=FPMIN;
    d=1/d; const del=d*c; h*=del;
    if(Math.abs(del-1)<EPS) break;
  }
  return h;
}
function betai(a,b,x){
  if(x<=0) return 0; if(x>=1) return 1;
  const bt = Math.exp(gammln(a+b)-gammln(a)-gammln(b)+a*Math.log(x)+b*Math.log(1-x));
  if(x < (a+1)/(a+b+2)) return bt*betacf(a,b,x)/a;
  return 1-bt*betacf(b,a,1-x)/b;
}
function fDistPValue(F,d1,d2){
  if(F<=0) return 1;
  const x = d1*F/(d1*F+d2);
  return 1-betai(d1/2,d2/2,x);
}
function anovaOneWay(groups){
  const k = groups.length;
  const allVals = [].concat(...groups);
  const N = allVals.length;
  const grandMean = mean(allVals);
  let ssBetween=0, ssWithin=0;
  groups.forEach(g=>{
    const gm = mean(g);
    ssBetween += g.length*(gm-grandMean)**2;
    g.forEach(v=>{ ssWithin += (v-gm)**2; });
  });
  const dfBetween = k-1, dfWithin = N-k;
  const msBetween = ssBetween/dfBetween, msWithin = ssWithin/(dfWithin||1);
  const F = msWithin>0 ? msBetween/msWithin : Infinity;
  return {k,N,ssBetween,ssWithin,dfBetween,dfWithin,msBetween,msWithin,F};
}

function linreg(xs,ys){
  const fx=[], fy=[];
  const m = Math.min(xs.length, ys.length);
  for(let i=0;i<m;i++) if(Number.isFinite(xs[i]) && Number.isFinite(ys[i])){ fx.push(xs[i]); fy.push(ys[i]); }
  const n = fx.length;
  if(!n) return {a:0,b:0,r2:NaN};
  const mx = mean(fx), my = mean(fy);
  if(n === 1) return {a:0,b:my,r2:1};
  let num=0, den=0;
  for(let i=0;i<n;i++){ num += (fx[i]-mx)*(fy[i]-my); den += (fx[i]-mx)**2; }
  if(Math.abs(den) < 1e-30) return {a:0, b:my, r2:0};
  const a = num/den, b = my - a*mx;
  const ssRes = fy.reduce((s,y,i)=>s+(y-(a*fx[i]+b))**2,0);
  const ssTot = fy.reduce((s,y)=>s+(y-my)**2,0);
  const r2 = ssTot > 0 ? (1 - ssRes/ssTot) : (ssRes < 1e-24 ? 1 : 0);
  return {a,b,r2};
}
// Weighted least squares linear fit — weights typically 1/err^2 from an error column.
function linregWeighted(xs, ys, ws){
  const n = Math.min(xs.length, ys.length);
  let sw=0, swx=0, swy=0, swxx=0, swxy=0, valid=0;
  for(let i=0;i<n;i++){
    if(!Number.isFinite(xs[i]) || !Number.isFinite(ys[i]) || !(ws[i] > 0) || !Number.isFinite(ws[i])) continue;
    const w=ws[i]; sw+=w; swx+=w*xs[i]; swy+=w*ys[i]; swxx+=w*xs[i]*xs[i]; swxy+=w*xs[i]*ys[i]; valid++;
  }
  if(!valid || !(sw > 0)) return {a:0,b:0,r2:NaN};
  const rawDen = sw*swxx - swx*swx;
  const wMeanY = swy/sw;
  if(Math.abs(rawDen) < 1e-30) return {a:0, b:wMeanY, r2:0};
  const a = (sw*swxy - swx*swy) / rawDen;
  const b = (swxx*swy - swx*swxy) / rawDen;
  let ssRes=0, ssTot=0;
  for(let i=0;i<n;i++){
    if(!Number.isFinite(xs[i]) || !Number.isFinite(ys[i]) || !(ws[i] > 0) || !Number.isFinite(ws[i])) continue;
    ssRes += ws[i]*(ys[i]-(a*xs[i]+b))**2;
    ssTot += ws[i]*(ys[i]-wMeanY)**2;
  }
  const r2 = ssTot > 0 ? (1 - ssRes/ssTot) : (ssRes < 1e-24 ? 1 : 0);
  return {a,b,r2};
}
// Two-way ANOVA (balanced design required — equal replicate count per A×B cell).
function anovaTwoWay(valueCol, factorACol, factorBCol){
  const levelsA = [...new Set(factorACol)];
  const levelsB = [...new Set(factorBCol)];
  const cells = {};
  for(let i=0;i<valueCol.length;i++){
    const a = factorACol[i], b = factorBCol[i], v = valueCol[i];
    if(isNaN(v)) continue;
    const key = a+'|||'+b;
    if(!cells[key]) cells[key] = [];
    cells[key].push(v);
  }
  const repCounts = Object.values(cells).map(c=>c.length);
  const n = repCounts.length ? repCounts[0] : 0;
  const expectedCellCount = levelsA.length * levelsB.length;
  if(!n || !repCounts.every(c=>c===n) || Object.keys(cells).length !== expectedCellCount){
    return {error: `Two-way ANOVA needs a balanced design: every combination of the two factors needs a cell (${expectedCellCount} expected for ${levelsA.length}×${levelsB.length} levels, found ${Object.keys(cells).length}), each with the same number of replicate rows.`};
  }
  const allVals = Object.values(cells).flat();
  const N = allVals.length;
  const grandMean = mean(allVals);
  const a_ = levelsA.length, b_ = levelsB.length;

  let ssA=0, ssB=0, ssCells=0, ssTotal=0;
  levelsA.forEach(la=>{
    const groupVals = valueCol.filter((v,i)=>factorACol[i]===la && !isNaN(v));
    ssA += groupVals.length*(mean(groupVals)-grandMean)**2;
  });
  levelsB.forEach(lb=>{
    const groupVals = valueCol.filter((v,i)=>factorBCol[i]===lb && !isNaN(v));
    ssB += groupVals.length*(mean(groupVals)-grandMean)**2;
  });
  Object.values(cells).forEach(c=>{ ssCells += c.length*(mean(c)-grandMean)**2; });
  allVals.forEach(v=>{ ssTotal += (v-grandMean)**2; });
  const ssAB = ssCells - ssA - ssB;
  const ssError = ssTotal - ssCells;

  const dfA = a_-1, dfB = b_-1, dfAB = dfA*dfB, dfError = N - a_*b_;
  const msA = ssA/dfA, msB = ssB/dfB, msAB = dfAB>0 ? ssAB/dfAB : 0, msError = ssError/(dfError||1);
  const fA = msError>0 ? msA/msError : Infinity;
  const fB = msError>0 ? msB/msError : Infinity;
  const fAB = (dfAB>0 && msError>0) ? msAB/msError : NaN;
  return {
    a_, b_, N, dfA, dfB, dfAB, dfError,
    ssA, ssB, ssAB, ssError,
    msA, msB, msAB, msError,
    fA, fB, fAB,
    pA: fDistPValue(fA, dfA, dfError),
    pB: fDistPValue(fB, dfB, dfError),
    pAB: isNaN(fAB) ? NaN : fDistPValue(fAB, dfAB, dfError)
  };
}
// Pearson correlation coefficient between two numeric arrays of equal length.
function pearsonR(xs, ys){
  const fx=[], fy=[];
  const m = Math.min(xs.length, ys.length);
  for(let i=0;i<m;i++) if(Number.isFinite(xs[i]) && Number.isFinite(ys[i])){ fx.push(xs[i]); fy.push(ys[i]); }
  const n = fx.length;
  if(n < 2) return 0;
  const mx = mean(fx), my = mean(fy);
  let num=0, dx=0, dy=0;
  for(let i=0;i<n;i++){ num += (fx[i]-mx)*(fy[i]-my); dx += (fx[i]-mx)**2; dy += (fy[i]-my)**2; }
  const denom = Math.sqrt(dx*dy);
  return denom>0 ? num/denom : 0;
}
function polyfit2(xs,ys){
  const fx=[], fy=[];
  const m = Math.min(xs.length, ys.length);
  for(let i=0;i<m;i++) if(Number.isFinite(xs[i]) && Number.isFinite(ys[i])){ fx.push(xs[i]); fy.push(ys[i]); }
  const n = fx.length;
  if(n < 3){ const lr = linreg(fx, fy); return {c:lr.b, b:lr.a, a:0}; }
  let Sx=0,Sx2=0,Sx3=0,Sx4=0,Sy=0,Sxy=0,Sx2y=0;
  for(let i=0;i<n;i++){
    const x=fx[i], y=fy[i];
    Sx+=x; Sx2+=x*x; Sx3+=x*x*x; Sx4+=x*x*x*x; Sy+=y; Sxy+=x*y; Sx2y+=x*x*y;
  }
  const A=[[n,Sx,Sx2],[Sx,Sx2,Sx3],[Sx2,Sx3,Sx4]];
  const B=[Sy,Sxy,Sx2y];
  const sol = solve3(A,B);
  if(!sol || sol.some(v=>!Number.isFinite(v))){ const lr = linreg(fx, fy); return {c:lr.b, b:lr.a, a:0}; }
  return {c:sol[0], b:sol[1], a:sol[2]};
}
function solve3(A,B){
  function det3(m){
    return m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])
         - m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])
         + m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  }
  const D = det3(A);
  if(!Number.isFinite(D) || Math.abs(D) < 1e-24) return null;
  const res=[];
  for(let col=0; col<3; col++){
    const M = A.map(row=>row.slice());
    for(let row=0; row<3; row++) M[row][col] = B[row];
    res.push(det3(M)/D);
  }
  return res;
}
function expfit(xs,ys){
  const lys = ys.map(y=>Math.log(Math.max(y,1e-9)));
  const fit = linreg(xs, lys);
  return {a: Math.exp(fit.b===undefined?0:fit.b) , b: fit.a, r2: fit.r2, aRaw: Math.exp(fit.b), bRaw: fit.a};
}

// ---------- Custom equation fitting (arbitrary y=f(x) or z=f(x,y)) ----------
// Uses a dependency-free Nelder-Mead simplex search to minimize sum-of-squared
// error, so it works for ANY user-typed equation (not just ones with a closed-form
// least-squares solution like linear/poly/exp above).
function stripAssignment(eq){
  const idx = eq.indexOf('=');
  if(idx>=0 && /^[a-zA-Z_]\w*$/.test(eq.slice(0,idx).trim())) return eq.slice(idx+1).trim();
  return eq;
}
function detectParams(eqStr){
  const reserved = new Set(['x','y','z','e']);
  const tokens = eqStr.match(/[a-zA-Z_]\w*/g) || [];
  const params = [];
  tokens.forEach(t=>{
    if(t.length===1 && /[a-z]/i.test(t) && !reserved.has(t.toLowerCase()) && !params.includes(t)) params.push(t);
  });
  return params.sort();
}
function compileEquation(eqStr, params, dim){
  // `mod(a,b)` is injected because JS's native % operator returns a NEGATIVE result for a negative
  // numerator (e.g. -1 % 3 === -1), which isn't true mathematical modulo — this matters especially
  // when plotting/fitting over a negative X range, where mod(x, n) should still wrap to [0, n).
  const body = 'function mod(a,b){ return ((a % b) + b) % b; } with(Math){ return (' + eqStr + '); }';
  try{
    return dim==='3d' ? new Function(...params, 'x', 'y', body) : new Function(...params, 'x', body);
  }catch(err){ throw new Error('Equation syntax error — '+err.message); }
}
/* step 71: parse "c=0, n=2" (also "c:0", ";" separators) into {paramIndex:value}; unknown names / non-numbers are ignored */
function psParseFixed(txt, names){
  const out={}; if(!txt) return out;
  String(txt).split(/[,;\n]+/).forEach(t=>{
    const m=t.match(/^\s*([^=:\s]+)\s*[=:]\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*$/); if(!m) return;
    const i=names.findIndex(n=>String(n).toLowerCase()===m[1].toLowerCase()); if(i>=0) out[i]=parseFloat(m[2]);
  });
  return out;
}
function nelderMead(f, x0, opts){
  opts = opts || {};
  const maxIter = opts.maxIter || 3000, tol = opts.tol || 1e-12;
  const n = x0.length;
  if(n===0) return {x:[], fx:f([])};
  const alpha=1, gamma=2, rho=0.5, sigma=0.5;
  let simplex = [x0.slice()];
  for(let i=0;i<n;i++){ const p=x0.slice(); p[i]+= (p[i]!==0? Math.abs(p[i])*0.15 : 0.15); simplex.push(p); }
  let fvals = simplex.map(f);
  for(let iter=0; iter<maxIter; iter++){
    const order = fvals.map((v,i)=>i).sort((a,b)=>fvals[a]-fvals[b]);
    simplex = order.map(i=>simplex[i]); fvals = order.map(i=>fvals[i]);
    if(Math.abs(fvals[n]-fvals[0]) < tol) break;
    const centroid = new Array(n).fill(0);
    for(let i=0;i<n;i++) for(let d=0;d<n;d++) centroid[d]+=simplex[i][d];
    for(let d=0;d<n;d++) centroid[d]/=n;
    const worst = simplex[n];
    const xr = centroid.map((c,d)=>c + alpha*(c-worst[d]));
    const fr = f(xr);
    if(fr < fvals[0]){
      const xe = centroid.map((c,d)=>c + gamma*(xr[d]-c));
      const fe = f(xe);
      if(fe < fr){ simplex[n]=xe; fvals[n]=fe; } else { simplex[n]=xr; fvals[n]=fr; }
    } else if(fr < fvals[n-1]){
      simplex[n]=xr; fvals[n]=fr;
    } else {
      const xc = centroid.map((c,d)=>c + rho*(worst[d]-c));
      const fc = f(xc);
      if(fc < fvals[n]){ simplex[n]=xc; fvals[n]=fc; }
      else{
        for(let i=1;i<=n;i++){ simplex[i]=simplex[i].map((v,d)=>simplex[0][d]+sigma*(v-simplex[0][d])); fvals[i]=f(simplex[i]); }
      }
    }
  }
  const order = fvals.map((v,i)=>i).sort((a,b)=>fvals[a]-fvals[b]);
  return {x: simplex[order[0]], fx: fvals[order[0]]};
}

/* ===== step 76: one-call cleanup so old fit lines never stack ===== */
function psClearFitLines(){
  let n=0;
  try{
    if(typeof chart!=='undefined' && chart && chart.data && chart.data.datasets){
      const keep=chart.data.datasets.filter(d=>!(d&&(d._isDynamicFit||d._psFitLine)));
      n=chart.data.datasets.length-keep.length;
      if(n){ chart.data.datasets=keep; }
    }
  }catch(e){}
  window._psFitCurve=null; window._psFitCurves=null; window._psInv=null;
  try{ if(typeof chart!=='undefined' && chart) chart.update('none'); }catch(e){}
  return n;
}
window.psClearFitLines=psClearFitLines;

/* ===== PlotStudio Pro Step 7/10: Bounded Weighted Levenberg-Marquardt Solver, Covariance/AICc/Chi2_red, Smart Auto-Guess, Anchored Table Box & Inline Residuals ===== */
function psSolveLinearSys(A, b){
  const n = b.length;
  if(n === 0) return [];
  const M = A.map((r, i)=>r.slice().concat([b[i]]));
  for(let i=0;i<n;i++){
    let pv = i;
    for(let r=i+1;r<n;r++) if(Math.abs(M[r][i]) > Math.abs(M[pv][i])) pv = r;
    if(Math.abs(M[pv][i]) < 1e-300) return null;
    [M[i], M[pv]] = [M[pv], M[i]];
    const diag = M[i][i];
    for(let c=i;c<=n;c++) M[i][c] /= diag;
    for(let r=0;r<n;r++){
      if(r === i) continue;
      const f = M[r][i];
      if(f === 0) continue;
      for(let c=i;c<=n;c++) M[r][c] -= f * M[i][c];
    }
  }
  const x = M.map(r=>r[n]);
  return x.every(isFinite) ? x : null;
}

function psInvertSymMatrix(A){
  const k = A.length;
  if(k === 0) return [];
  const M = A.map((r, i)=>r.concat(Array.from({length:k}, (_, j)=>i===j ? 1 : 0)));
  for(let c=0;c<k;c++){
    let pv = c;
    for(let r=c+1;r<k;r++) if(Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r;
    if(Math.abs(M[pv][c]) < 1e-300) return null;
    [M[c], M[pv]] = [M[pv], M[c]];
    const d = M[c][c];
    for(let j=0;j<2*k;j++) M[c][j] /= d;
    for(let r=0;r<k;r++){
      if(r === c) continue;
      const m = M[r][c];
      for(let j=0;j<2*k;j++) M[r][j] -= m * M[c][j];
    }
  }
  return M.map(r=>r.slice(k));
}

function psClampParam(v, lo, hi){
  if(isFinite(lo) && v < lo) v = lo;
  if(isFinite(hi) && v > hi) v = hi;
  return v;
}

function psLevenbergMarquardt(f, p0, xs, ys, opts){
  opts = opts || {};
  const n = ys.length;
  const kAll = p0.length;
  const maxIter = Math.max(10, Math.min(5000, parseInt(opts.maxIter, 10) || 400));
  const tol = opts.tol || 1e-11;
  const rawW = (opts.weights && opts.weights.length === n) ? opts.weights : null;
  const w = Array.from({length:n}, (_, i)=>(rawW && isFinite(rawW[i]) && rawW[i] > 0) ? rawW[i] : 1);
  const lo = Array.from({length:kAll}, (_, j)=>(opts.lower && opts.lower[j] != null && isFinite(opts.lower[j])) ? +opts.lower[j] : -Infinity);
  const hi = Array.from({length:kAll}, (_, j)=>(opts.upper && opts.upper[j] != null && isFinite(opts.upper[j])) ? +opts.upper[j] : Infinity);
  for(let j=0;j<kAll;j++){
    if(lo[j] > hi[j]){ const t=lo[j]; lo[j]=hi[j]; hi[j]=t; }
  }
  const fixedMask = Array.from({length:kAll}, (_, j)=>!!(opts.fixed && opts.fixed[j]));
  const freeIdx = [];
  for(let j=0;j<kAll;j++) if(!fixedMask[j]) freeIdx.push(j);

  const evalPoint = typeof opts.evalAt === 'function'
    ? (q, i)=>opts.evalAt(q, i)
    : (q, i)=>f(q, xs[i]);

  let p = p0.map((v, j)=>fixedMask[j] ? v : psClampParam(isFinite(v) ? v : 0, lo[j], hi[j]));

  const evalSSE = q=>{
    let s = 0;
    for(let i=0;i<n;i++){
      let pred;
      try{ pred = evalPoint(q, i); }catch(_){ return Infinity; }
      if(!isFinite(pred)) return Infinity;
      const d = ys[i] - pred;
      s += w[i] * d * d;
    }
    return isFinite(s) ? s : Infinity;
  };

  let curSSE = evalSSE(p);
  if(freeIdx.length === 0){
    return { p, x:p.slice(), sse:curSSE, fx:curSSE, iterations:0, converged:true, jacFree:null, normalFree:null, freeIdx, atBound:[] };
  }

  // If starting guess yields non-finite values, nudge slightly within bounds
  if(!isFinite(curSSE)){
    const nudged = p.map((v, j)=>{
      if(fixedMask[j]) return v;
      if(isFinite(lo[j]) && isFinite(hi[j])) return 0.5*(lo[j]+hi[j]);
      if(isFinite(lo[j]) && lo[j] >= 0) return Math.max(lo[j]+1e-3, 1);
      if(isFinite(hi[j]) && hi[j] <= 0) return Math.min(hi[j]-1e-3, -1);
      return v === 0 ? 1 : v;
    });
    const sN = evalSSE(nudged);
    if(isFinite(sN)){ p = nudged; curSSE = sN; }
  }

  const computeFreeJacobian = q=>{
    const kf = freeIdx.length;
    const base = new Array(n);
    for(let i=0;i<n;i++){
      try{ base[i] = evalPoint(q, i); }catch(_){ base[i] = NaN; }
    }
    const J = Array.from({length:n}, ()=>new Array(kf).fill(0));
    for(let c=0;c<kf;c++){
      const j = freeIdx[c];
      const v = q[j];
      const h = Math.max(1e-7, Math.abs(v) * 1e-6);
      const canUp = !isFinite(hi[j]) || (v + h <= hi[j]);
      const canDn = !isFinite(lo[j]) || (v - h >= lo[j]);
      const qa = q.slice(), qb = q.slice();
      if(canUp && canDn){
        qa[j] = v + h; qb[j] = v - h;
        for(let i=0;i<n;i++){
          let fa=NaN, fb=NaN;
          try{ fa = evalPoint(qa, i); fb = evalPoint(qb, i); }catch(_){}
          const d = (fa - fb) / (2 * h);
          J[i][c] = isFinite(d) ? d : 0;
        }
      } else if(canUp){
        const step = isFinite(hi[j]) ? Math.min(h, Math.max(1e-9, hi[j] - v)) : h;
        qa[j] = v + step;
        for(let i=0;i<n;i++){
          let fa=NaN;
          try{ fa = evalPoint(qa, i); }catch(_){}
          const d = (fa - base[i]) / step;
          J[i][c] = isFinite(d) ? d : 0;
        }
      } else if(canDn){
        const step = isFinite(lo[j]) ? Math.min(h, Math.max(1e-9, v - lo[j])) : h;
        qb[j] = v - step;
        for(let i=0;i<n;i++){
          let fb=NaN;
          try{ fb = evalPoint(qb, i); }catch(_){}
          const d = (base[i] - fb) / step;
          J[i][c] = isFinite(d) ? d : 0;
        }
      }
    }
    return { J, base };
  };

  let lam = 1e-3;
  let converged = false;
  let it = 0;

  for(; it < maxIter; it++){
    const { J, base } = computeFreeJacobian(p);
    const kf = freeIdx.length;
    const A = Array.from({length:kf}, ()=>new Array(kf).fill(0));
    const g = new Array(kf).fill(0);
    for(let i=0;i<n;i++){
      if(!isFinite(base[i])) continue;
      const r = ys[i] - base[i];
      const wi = w[i];
      const Ji = J[i];
      for(let a=0;a<kf;a++){
        const wja = wi * Ji[a];
        g[a] += wja * r;
        for(let b=a;b<kf;b++) A[a][b] += wja * Ji[b];
      }
    }
    for(let a=0;a<kf;a++) for(let b=0;b<a;b++) A[a][b] = A[b][a];

    // Zero gradient components pushing past active bounds
    const gEff = g.slice();
    for(let c=0;c<kf;c++){
      const j = freeIdx[c], v = p[j];
      if(isFinite(lo[j]) && v <= lo[j] + 1e-12 && gEff[c] < 0) gEff[c] = 0;
      if(isFinite(hi[j]) && v >= hi[j] - 1e-12 && gEff[c] > 0) gEff[c] = 0;
    }

    let accepted = false;
    for(let trial=0; trial<25; trial++){
      const B = A.map((row, a)=>row.map((val, b)=>{
        if(a !== b) return val;
        const scale = Math.max(1e-6, Math.abs(val));
        return val + lam * scale + 1e-15;
      }));
      const d = psSolveLinearSys(B, gEff);
      if(!d){ lam *= 8; continue; }
      const q = p.slice();
      for(let c=0;c<kf;c++){
        const j = freeIdx[c];
        q[j] = psClampParam(p[j] + d[c], lo[j], hi[j]);
      }
      let newSSE = evalSSE(q);
      // Projected gradient safeguard when box bounds clip a Newton/LM step
      if(!(newSSE < curSSE)){
        const gn = Math.hypot(...gEff) || 1;
        for(let stepScale of [1, 0.25, 0.05]){
          const qg = p.slice();
          for(let c=0;c<kf;c++){
            const j = freeIdx[c];
            qg[j] = psClampParam(p[j] + (stepScale / (1 + lam)) * (gEff[c] / gn) * Math.max(1e-3, Math.abs(p[j])), lo[j], hi[j]);
          }
          const sg = evalSSE(qg);
          if(sg < newSSE){
            newSSE = sg;
            for(let j=0;j<kAll;j++) q[j] = qg[j];
          }
        }
      }
      if(newSSE < curSSE){
        const relImpr = (curSSE - newSSE) / Math.max(1, curSSE);
        let maxStep = 0;
        for(let c=0;c<kf;c++){
          const j = freeIdx[c];
          maxStep = Math.max(maxStep, Math.abs(q[j] - p[j]) / Math.max(1, Math.abs(p[j])));
        }
        p = q;
        curSSE = newSSE;
        lam = Math.max(1e-12, lam / 5);
        accepted = true;
        if(relImpr < tol && maxStep < Math.sqrt(tol)){
          converged = true;
          it++;
        }
        break;
      }
      lam *= 5;
      if(lam > 1e14) break;
    }
    if(converged || !accepted) break;
  }

  // Final normal matrix on free parameters
  const finalJac = computeFreeJacobian(p);
  const kf = freeIdx.length;
  const Afin = Array.from({length:kf}, ()=>new Array(kf).fill(0));
  for(let i=0;i<n;i++){
    const wi = w[i], Ji = finalJac.J[i];
    for(let a=0;a<kf;a++) for(let b=0;b<kf;b++) Afin[a][b] += wi * Ji[a] * Ji[b];
  }
  const atBound = [];
  for(let j=0;j<kAll;j++){
    if(fixedMask[j]) continue;
    if((isFinite(lo[j]) && Math.abs(p[j] - lo[j]) <= 1e-9 * Math.max(1, Math.abs(lo[j]))) ||
       (isFinite(hi[j]) && Math.abs(p[j] - hi[j]) <= 1e-9 * Math.max(1, Math.abs(hi[j])))){
      atBound.push(j);
    }
  }
  return { p, x:p.slice(), sse:curSSE, fx:curSSE, iterations:it, converged, jacFree:finalJac.J, normalFree:Afin, freeIdx, atBound };
}

function psFitMultiStart(f, guesses, xs, ys, opts){
  opts = opts || {};
  const kAll = (guesses && guesses[0]) ? guesses[0].length : 0;
  const lo = opts.lower || [];
  const hi = opts.upper || [];
  const fixed = opts.fixed || [];
  const fixedVals = opts.fixedVals || [];
  const n = ys.length;
  const weights = opts.weights;
  const evalAt = typeof opts.evalAt === 'function' ? opts.evalAt : (q, i)=>f(q, xs[i]);

  if(kAll === 0){
    const r0 = psLevenbergMarquardt(f, [], xs, ys, opts);
    return r0;
  }

  const normalized = (guesses && guesses.length ? guesses : [new Array(kAll).fill(1)]).map(g=>{
    return Array.from({length:kAll}, (_, j)=>{
      if(fixed[j]) return isFinite(fixedVals[j]) ? fixedVals[j] : g[j];
      return psClampParam(isFinite(g[j]) ? g[j] : 1, lo[j] != null ? lo[j] : -Infinity, hi[j] != null ? hi[j] : Infinity);
    });
  });

  // Evaluate initial SSE of each candidate start so we focus LM on best + diverse seeds
  const scored = normalized.map(g=>{
    let s = 0;
    for(let i=0;i<n;i++){
      let pred = NaN;
      try{ pred = evalAt(g, i); }catch(_){}
      if(!isFinite(pred)){ s = Infinity; break; }
      const d = ys[i] - pred;
      const wi = (weights && weights[i] > 0) ? weights[i] : 1;
      s += wi * d * d;
    }
    return { g, s: isFinite(s) ? s : Infinity };
  });
  // Keep finite starts prioritized, at most top 10 + any distinct grid seed up to 14
  scored.sort((a, b)=>a.s - b.s);
  const candidates = scored.slice(0, 14).map(o=>o.g);

  let best = null;
  for(const g of candidates){
    const r = psLevenbergMarquardt(f, g, xs, ys, opts);
    if(r && isFinite(r.sse) && (!best || r.sse < best.sse)){
      best = r;
    }
  }

  // Fallback: constrained Nelder-Mead rescue + LM polish if LM failed or stalled at poor SSE
  if(!best || !isFinite(best.sse)){
    const gFallback = candidates[0] || new Array(kAll).fill(1);
    const freeIdx = [];
    for(let j=0;j<kAll;j++) if(!fixed[j]) freeIdx.push(j);
    const costNM = qFree=>{
      const full = gFallback.slice();
      freeIdx.forEach((gi, idx)=>{
        full[gi] = psClampParam(qFree[idx], lo[gi] != null ? lo[gi] : -Infinity, hi[gi] != null ? hi[gi] : Infinity);
      });
      let s = 0;
      for(let i=0;i<n;i++){
        let pred = NaN;
        try{ pred = evalAt(full, i); }catch(_){}
        if(!isFinite(pred)) return 1e18;
        const d = ys[i] - pred;
        const wi = (weights && weights[i] > 0) ? weights[i] : 1;
        s += wi * d * d;
      }
      return isFinite(s) ? s : 1e18;
    };
    const nm = nelderMead(costNM, freeIdx.map(j=>gFallback[j]), { maxIter: Math.max(1500, (opts.maxIter||400)*4) });
    const fullNM = gFallback.slice();
    freeIdx.forEach((gi, idx)=>{
      fullNM[gi] = psClampParam(nm.x[idx], lo[gi] != null ? lo[gi] : -Infinity, hi[gi] != null ? hi[gi] : Infinity);
    });
    best = psLevenbergMarquardt(f, fullNM, xs, ys, opts);
  }
  return best;
}

function psSmartCustomGuesses(fn, params, xs, ys, userLo, userHi){
  const k = params.length;
  if(k === 0) return [[]];
  const n = ys.length;
  const mnY = __psMin([...ys]), mxY = __psMax([...ys]), rgY = (mxY - mnY) || Math.abs(mxY) || 1;
  const mnX = __psMin([...xs]), mxX = __psMax([...xs]), midX = 0.5*(mnX+mxX), rgX = (mxX - mnX) || 1;
  const yAbsMean = ys.reduce((s,v)=>s+Math.abs(v),0) / Math.max(1, n);
  let iMax = 0;
  for(let i=1;i<n;i++) if(ys[i] > ys[iMax]) iMax = i;
  const xAtMax = xs[iMax] !== undefined ? xs[iMax] : midX;

  const heuristicVal = (nm, scaleIdx)=>{
    const low = String(nm).toLowerCase();
    const s = [1, 0.5, 2, -1][scaleIdx % 4];
    if(low === 'y0' || low === 'd' || low === 'c' && k >= 3) return scaleIdx % 2 === 0 ? mnY : 0;
    if(low === 'a' || low === 'a1' || low === 'a2') return rgY * (s >= 0 ? s : -s);
    if(low === 'x0' || low === 'xc') return xAtMax;
    if(low === 'w' || low === 'dx' || low === 't' || low === 't1' || low === 'tau') return Math.max(1e-3, rgX / (scaleIdx + 3));
    if(low === 'b' || low === 'k' || low === 'r') return s / Math.max(1e-3, rgX / 3);
    if(low === 'm' && k >= 4) return 0.5;
    if(low === 'n') return 1.5;
    return [1, yAbsMean || 1, -1, 0.1 * rgY][scaleIdx % 4];
  };

  const seeds = [
    params.map(()=>1),
    params.map(nm=>heuristicVal(nm, 0)),
    params.map(nm=>heuristicVal(nm, 1)),
    params.map(nm=>heuristicVal(nm, 2)),
    params.map(()=>Math.max(1e-3, yAbsMean * 0.5)),
    params.map(nm=>/x0|xc/i.test(nm) ? midX : (/w|dx|t/i.test(nm) ? rgX/6 : 1))
  ];
  return seeds.map(seed=>seed.map((v, j)=>{
    const lo = (userLo && isFinite(userLo[j])) ? userLo[j] : -Infinity;
    const hi = (userHi && isFinite(userHi[j])) ? userHi[j] : Infinity;
    return psClampParam(v, lo, hi);
  }));
}

function psGetCurrentModelMeta(xs, ys){
  const sel = document.getElementById('fitType');
  const type = sel ? sel.value : 'linear';
  if(type === 'custom'){
    const eqRaw = (document.getElementById('customEqInput')||{}).value || '';
    const eqStr = stripAssignment(eqRaw.trim()).replace(/\^/g, '**');
    const params = eqStr ? detectParams(eqStr) : [];
    return { type:'custom', label:eqRaw.trim()||'Custom', params, defaultLower:[], defaultUpper:[] };
  }
  if(type === 'linear') return { type, label:'a·x + b', params:['a','b'], defaultLower:[], defaultUpper:[] };
  if(type === 'poly2') return { type, label:'a·x² + b·x + c', params:['a','b','c'], defaultLower:[], defaultUpper:[] };
  if(type === 'exp') return { type, label:'a·e^(b·x)', params:['a','b'], defaultLower:[], defaultUpper:[] };
  const built = {
    power:    { label:'a·x^b', params:['a','b'], defaultLower:[], defaultUpper:[] },
    logistic: { label:'L/(1+e^(-k(x-x0)))', params:['L','k','x0'], defaultLower:[], defaultUpper:[] },
    gaussian: { label:'a·e^(-(x-b)²/(2c²))', params:['a','b','c'], defaultLower:[undefined, undefined, 1e-9], defaultUpper:[] }
  };
  const ex = (typeof psExtraModels === 'function') ? psExtraModels(xs || [0,1,2], ys || [0,1,2]) : {};
  Object.assign(built, ex);
  const pr = built[type];
  if(!pr) return { type, label:type, params:['a','b'], defaultLower:[], defaultUpper:[] };
  const defLo = [], defHi = [];
  const params = pr.params || (type==='power'?['a','b']:type==='logistic'?['L','k','x0']:['a','b','c']);
  if(type === 'pvoigt'){ defLo[2] = 1e-9; defLo[3] = 0; defHi[3] = 1; }
  if(type === 'pv'){ defLo[3] = 1e-9; defLo[4] = 0; defHi[4] = 1; }
  if(type === 'mm' || type === 'hill'){ defLo[1] = 1e-12; }
  if(type === 'lognormal'){ defLo[1] = 1e-12; defLo[2] = 1e-9; }
  return { type, label:pr.label||type, params, preset:pr, defaultLower:defLo, defaultUpper:defHi };
}

function psSyncParamTableUI(forceAutoFill){
  const tbl = document.getElementById('psParamTable');
  if(!tbl) return;
  const tbody = tbl.querySelector('tbody');
  if(!tbody) return;

  // Try pulling active data silently for smart placeholders
  let xs = null, ys = null;
  try{
    const yCis = getSelectedYCols();
    const ci = yCis[0];
    const xCi = getXColForY(ci);
    if(ci !== undefined && columns[xCi]){
      const pr = pairedXY(xCi, ci);
      if(pr.xs.length >= 2){ xs = pr.xs; ys = pr.ys; }
    }
  }catch(_){}

  const meta = psGetCurrentModelMeta(xs, ys);
  const fixTxt = (document.getElementById('fitFixed')||{}).value || '';
  const fixMap = psParseFixed(fixTxt, meta.params);

  // Estimate default guesses cleanly
  let guesses = meta.params.map(()=>1);
  if(xs && ys && xs.length >= 2){
    try{
      if(meta.type === 'linear'){
        const lr = linreg(xs, ys); guesses = [lr.a, lr.b];
      } else if(meta.type === 'poly2' && xs.length >= 3){
        const pf2 = polyfit2(xs, ys); guesses = [pf2.a, pf2.b, pf2.c];
      } else if(meta.type === 'exp'){
        const ef = expfit(xs, ys); guesses = [ef.aRaw, ef.bRaw];
      } else if(meta.preset && meta.preset.guess){
        const g = meta.preset.guess();
        if(Array.isArray(g) && g.length === meta.params.length) guesses = g;
      } else if(meta.type === 'custom'){
        const eqRaw = (document.getElementById('customEqInput')||{}).value || '';
        const dim = (document.getElementById('customDim')||{}).value || '2d';
        const eqStr = stripAssignment(eqRaw.trim()).replace(/\^/g, '**');
        if(eqStr){
          const fn = compileEquation(eqStr, meta.params, dim);
          guesses = psSmartCustomGuesses(fn, meta.params, xs, ys)[1] || meta.params.map(()=>1);
        }
      }
    }catch(_){}
  }

  // Remember any edits if same model signature unless resetting
  const prevState = {};
  if(!forceAutoFill && tbl.dataset.psModelSig === (meta.type + ':' + meta.params.join(','))){
    tbody.querySelectorAll('tr[data-param]').forEach(tr=>{
      prevState[tr.dataset.param] = {
        start: tr.querySelector('.ps-p-start').value,
        min: tr.querySelector('.ps-p-min').value,
        max: tr.querySelector('.ps-p-max').value
      };
    });
  }
  tbl.dataset.psModelSig = meta.type + ':' + meta.params.join(',');

  if(!meta.params.length){
    tbody.innerHTML = '<tr><td colspan="5" class="small" style="padding:4px;opacity:.75;">No free parameters detected.</td></tr>';
    return;
  }

  const escH = s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  tbody.innerHTML = meta.params.map((nm, i)=>{
    const pr = prevState[nm] || {};
    const defLo = (meta.defaultLower && isFinite(meta.defaultLower[i])) ? String(meta.defaultLower[i]) : '';
    const defHi = (meta.defaultUpper && isFinite(meta.defaultUpper[i])) ? String(meta.defaultUpper[i]) : '';
    const gTxt = isFinite(guesses[i]) ? String(+Number(guesses[i]).toPrecision(4)) : '1';
    const startVal = (forceAutoFill === true) ? gTxt : (pr.start !== undefined ? pr.start : '');
    const minVal = (forceAutoFill === 'reset') ? defLo : (pr.min !== undefined ? pr.min : defLo);
    const maxVal = (forceAutoFill === 'reset') ? defHi : (pr.max !== undefined ? pr.max : defHi);
    const isFix = (i in fixMap);
    const fixStart = isFix ? String(fixMap[i]) : startVal;
    return `<tr data-param="${escH(nm)}" data-idx="${i}">
      <td style="padding:2px 3px;font-weight:600;white-space:nowrap;">${escH(nm)}</td>
      <td style="padding:1px 2px;"><input type="text" class="num ps-p-start" value="${escH(fixStart)}" placeholder="${escH(gTxt)}" style="width:52px;padding:1px 3px;font-size:10.5px;"></td>
      <td style="padding:1px 2px;"><input type="text" class="num ps-p-min" value="${escH(minVal)}" placeholder="-∞" style="width:44px;padding:1px 3px;font-size:10.5px;"></td>
      <td style="padding:1px 2px;"><input type="text" class="num ps-p-max" value="${escH(maxVal)}" placeholder="+∞" style="width:44px;padding:1px 3px;font-size:10.5px;"></td>
      <td style="text-align:center;"><input type="checkbox" class="ps-p-fix"${isFix?' checked':''}></td>
    </tr>`;
  }).join('');

  // Wire bidirectional sync between table Fix checkboxes/Start and #fitFixed
  const syncTableToFixInput = ()=>{
    const fi = document.getElementById('fitFixed');
    if(!fi) return;
    const parts = [];
    tbody.querySelectorAll('tr[data-param]').forEach(tr=>{
      const cb = tr.querySelector('.ps-p-fix');
      if(cb && cb.checked){
        const stEl = tr.querySelector('.ps-p-start');
        let v = parseFloat(stEl.value);
        if(!isFinite(v)) v = parseFloat(stEl.placeholder);
        if(!isFinite(v)) v = 0;
        stEl.value = String(v);
        parts.push(tr.dataset.param + '=' + v);
      }
    });
    fi.value = parts.join(', ');
  };
  tbody.querySelectorAll('.ps-p-fix').forEach(cb=>cb.addEventListener('change', syncTableToFixInput));
  tbody.querySelectorAll('.ps-p-start').forEach(inp=>inp.addEventListener('change', ()=>{
    const tr = inp.closest('tr');
    if(tr && tr.querySelector('.ps-p-fix')?.checked) syncTableToFixInput();
  }));
}

function psReadParamTableOpts(paramNames){
  const lower = new Array(paramNames.length).fill(-Infinity);
  const upper = new Array(paramNames.length).fill(Infinity);
  const starts = new Array(paramNames.length).fill(NaN);
  const fixed = new Array(paramNames.length).fill(false);
  const fixedVals = new Array(paramNames.length).fill(NaN);
  const maxIter = Math.max(10, Math.min(5000, parseInt((document.getElementById('fitMaxIter')||{}).value, 10) || 400));

  const fixMap = psParseFixed((document.getElementById('fitFixed')||{}).value, paramNames);
  Object.keys(fixMap).forEach(k=>{ const i=+k; fixed[i]=true; fixedVals[i]=fixMap[k]; starts[i]=fixMap[k]; });

  const tbl = document.getElementById('psParamTable');
  if(tbl && tbl.dataset.psModelSig && tbl.dataset.psModelSig.endsWith(':' + paramNames.join(','))){
    tbl.querySelectorAll('tbody tr[data-param]').forEach(tr=>{
      const i = parseInt(tr.dataset.idx, 10);
      if(!(i >= 0 && i < paramNames.length)) return;
      const sv = parseFloat(tr.querySelector('.ps-p-start')?.value);
      const loV = parseFloat(tr.querySelector('.ps-p-min')?.value);
      const hiV = parseFloat(tr.querySelector('.ps-p-max')?.value);
      const isFix = !!tr.querySelector('.ps-p-fix')?.checked;
      if(isFinite(sv)) starts[i] = sv;
      if(isFinite(loV)) lower[i] = loV;
      if(isFinite(hiV)) upper[i] = hiV;
      if(isFix && !fixed[i]){
        fixed[i] = true;
        fixedVals[i] = isFinite(starts[i]) ? starts[i] : (parseFloat(tr.querySelector('.ps-p-start')?.placeholder) || 0);
        starts[i] = fixedVals[i];
      }
    });
  }
  return { lower, upper, starts, fixed, fixedVals, maxIter };
}

function psRenderInlineResiduals(fitObj, opts){
  const wrap = document.getElementById('psFitResidWrap');
  const cv = document.getElementById('fitResidualsCanvas');
  const metaEl = document.getElementById('psFitResidMeta');
  if(!wrap || !cv) return;
  if(!fitObj || !fitObj.xs || !fitObj.ys || !fitObj.xs.length || !fitObj.predictFn){
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'block';
  const xs = fitObj.xs, ys = fitObj.ys, n = xs.length;
  const res = xs.map((x, i)=>{
    let yHat = NaN;
    try{ yHat = fitObj.predictFn(x); }catch(_){}
    return isFinite(yHat) ? ys[i] - yHat : 0;
  });
  const sse = res.reduce((s, r)=>s + r*r, 0);
  const kEff = (fitObj.kFree !== undefined) ? fitObj.kFree : ((fitObj.params && fitObj.params.length) || 2);
  const dof = Math.max(1, n - kEff);
  const rmse = Math.sqrt(sse / dof);
  const meanR = res.reduce((s, r)=>s + r, 0) / n;

  // Wald-Wolfowitz runs statistic on sorted-X residuals
  const order = xs.map((_, i)=>i).sort((a, b)=>xs[a] - xs[b]);
  let nPos = 0, nNeg = 0, runs = 0, prevSign = 0;
  order.forEach(i=>{
    const s = res[i] >= 0 ? 1 : -1;
    if(s > 0) nPos++; else nNeg++;
    if(s !== prevSign){ runs++; prevSign = s; }
  });
  let runsZ = NaN;
  if(nPos > 1 && nNeg > 1){
    const denom = 2 * nPos * nNeg;
    const muR = denom / n + 1;
    const varR = (denom * (denom - n)) / (n * n * (n - 1));
    if(varR > 0) runsZ = (runs - muR) / Math.sqrt(varR);
  }
  if(metaEl){
    metaEl.textContent = `RMSE=${rmse.toPrecision(3)}` + (isFinite(runsZ) ? ` · Runs z=${runsZ.toFixed(2)}` : '');
  }

  const ctx = cv.getContext('2d');
  if(!ctx) return;
  const dark = document.body.getAttribute('data-theme') === 'dark';
  const W = cv.width || 260, H = cv.height || 122;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#1d242e' : '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  const padL = 36, padR = 10, padT = 10, padB = 18;
  const pw = Math.max(20, W - padL - padR), ph = Math.max(20, H - padT - padB);
  const xMin = __psMin([...xs]), xMax = __psMax([...xs]), xSpan = (xMax - xMin) || 1;
  const maxAbsR = Math.max(rmse * 2.2, __psMax(res.map(Math.abs)), 1e-12);
  const yMin = -maxAbsR * 1.15, yMax = maxAbsR * 1.15, ySpan = (yMax - yMin) || 1;
  const toX = v => padL + ((v - xMin) / xSpan) * pw;
  const toY = v => padT + ((yMax - v) / ySpan) * ph;

  // Frame
  ctx.strokeStyle = dark ? '#475569' : '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(padL + 0.5, padT + 0.5, pw - 1, ph - 1);

  // ±2σ bands
  if(rmse > 0){
    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(248,113,113,0.45)' : 'rgba(185,28,28,0.35)';
    ctx.setLineDash([3, 3]);
    [2 * rmse, -2 * rmse].forEach(lvl=>{
      const yy = toY(lvl);
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pw, yy); ctx.stroke();
    });
    ctx.restore();
  }

  // Zero line
  const yZero = toY(0);
  ctx.save();
  ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(padL + pw, yZero); ctx.stroke();
  ctx.restore();

  // Points
  ctx.fillStyle = dark ? '#38bdf8' : '#1f6feb';
  for(let i=0;i<n;i++){
    const px = toX(xs[i]), py = toY(res[i]);
    ctx.beginPath();
    ctx.arc(px, py, n > 80 ? 2.1 : 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Axis labels
  ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
  ctx.font = '9.5px Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(maxAbsR.toPrecision(2), padL - 3, toY(maxAbsR));
  ctx.fillText('0', padL - 3, yZero);
  ctx.fillText((-maxAbsR).toPrecision(2), padL - 3, toY(-maxAbsR));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(Number(xMin).toPrecision(3), padL, padT + ph + 3);
  ctx.textAlign = 'right';
  ctx.fillText(Number(xMax).toPrecision(3), padL + pw, padT + ph + 3);
  fitObj.residuals = res;
  fitObj.rmse = rmse;
  fitObj.meanResidual = meanR;
  fitObj.runsZ = runsZ;
  if(window._psResidDock && typeof window._psResidDock.update === 'function'){
    window._psResidDock.update(fitObj, opts);
  }
}

function psFormatAnchorBoxText(fitObj){
  if(!fitObj) return '';
  const st = fitObj.stats || {};
  const lines = [];
  lines.push('[' + (fitObj.modelLabel || fitObj.type || 'Fit') + ']');
  if(fitObj.paramNames && fitObj.params){
    fitObj.paramNames.forEach((nm, i)=>{
      const val = fitObj.params[i];
      const se = fitObj.se ? fitObj.se[i] : NaN;
      const vTxt = isFinite(val) ? (+Number(val).toPrecision(5)) : 'NaN';
      const seTxt = (isFinite(se) && se > 0) ? (' ± ' + (+Number(se).toPrecision(3))) : (fitObj.fixed && fitObj.fixed[i] ? ' (fixed)' : '');
      lines.push(`${nm} = ${vTxt}${seTxt}`);
    });
  }
  lines.push('─────────────────────');
  const r2Txt = isFinite(fitObj.r2) ? fitObj.r2.toFixed(4) : '—';
  const adjTxt = isFinite(st.adjR2) ? st.adjR2.toFixed(4) : '—';
  lines.push(`R² = ${r2Txt}  Adj.R² = ${adjTxt}`);
  const chiTxt = isFinite(st.chi2Red) ? (+Number(st.chi2Red).toPrecision(4)) : '—';
  const aiccTxt = isFinite(st.aicc) ? st.aicc.toFixed(2) : (isFinite(st.aic) ? st.aic.toFixed(2) : '—');
  lines.push(`χ²_red = ${chiTxt}  AICc = ${aiccTxt}`);
  if(isFinite(st.rmse)) lines.push(`RMSE = ${(+Number(st.rmse).toPrecision(4))}  n = ${fitObj.xs ? fitObj.xs.length : ''}`);
  return lines.join('\n');
}

function runCustomFit(){
  psClearFitLines();
  const dim = document.getElementById('customDim').value;
  const eqRaw = document.getElementById('customEqInput').value.trim();
  if(!eqRaw){ document.getElementById('fitEq').textContent = 'Enter an equation first (use x, y as variables; a, b, c… as fit parameters).'; return; }
  const eqStr = stripAssignment(eqRaw).replace(/\^/g, '**');
  const params = detectParams(eqStr);
  document.getElementById('customEqParams').textContent = params.length ? ('Parameters detected: '+params.join(', ')) : 'Parameters detected: none (equation is fixed — no fitting needed, "Plot equation only" will work directly)';
  document.getElementById('fit3dPlotRow').style.display = 'none';
  window._lastCustomFit3D = null;
  let fn;
  try{ fn = compileEquation(eqStr, params, dim); } catch(err){ document.getElementById('fitEq').textContent = err.message; return; }

  const yCi = getSelectedYCols()[0];
  const xCi = getXColForY(yCi);
  const pOpts = psReadParamTableOpts(params);

  if(dim==='2d'){
    if(!columns[xCi] || yCi===undefined){ document.getElementById('fitEq').textContent = 'Select an X column and a Y column on the Graph tab first.'; return; }
    const pair = pairedXY(xCi, yCi);
    const xs = pair.xs, ys = pair.ys;
    const excluded = window._excludedRowIndices || new Set();
    const freeCount = pOpts.fixed.filter(Boolean).length;
    const kFree = Math.max(0, params.length - freeCount);
    if(xs.length < Math.max(2, kFree + 1)){ document.getElementById('fitEq').textContent = 'Not enough numeric (and non-excluded) (X,Y) rows for this many free parameters.'; return; }
    const wRes = psComputeFitWeights(xCi, yCi, xs, ys, pair);
    const ws = wRes.ws;
    const f2d = (p, x)=>fn(...p, x);
    let fitted = [], lmRes = null;
    if(params.length > 0){
      const smart = psSmartCustomGuesses(fn, params, xs, ys, pOpts.lower, pOpts.upper);
      const userStart = pOpts.starts.some(isFinite) ? [pOpts.starts.map((v, j)=>isFinite(v)?v:smart[0][j])] : [];
      const guesses = userStart.concat(smart);
      lmRes = psFitMultiStart(f2d, guesses, xs, ys, {
        weights: ws, lower: pOpts.lower, upper: pOpts.upper, fixed: pOpts.fixed, fixedVals: pOpts.fixedVals, maxIter: pOpts.maxIter
      });
      fitted = lmRes ? lmRes.p.slice() : params.map(()=>1);
    }
    const customPredictFn = xv => fitted.length ? fn(...fitted, xv) : fn(xv);
    const ssRes = xs.reduce((s, xv, i)=>{ const d = customPredictFn(xv) - ys[i]; return s + (isFinite(d) ? d*d : 1e12); }, 0);
    const ssResW = ws ? xs.reduce((s, xv, i)=>{ const d = customPredictFn(xv) - ys[i]; return s + ws[i] * d * d; }, 0) : ssRes;
    const my = mean(ys);
    const ssTot = ys.reduce((s, yv)=>s + (yv - my)**2, 0);
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : (ssRes < 1e-9 ? 1 : 0);
    const eqDisplay = params.length ? '  [' + params.map((p, i)=>`${p}=${fitted[i].toPrecision(6)}${pOpts.fixed[i]?' (fixed)':''}`).join(', ') + ']' : '';
    const excludedNote2d = excluded.size ? ` [${excluded.size} outlier row(s) excluded]` : '';
    const wNote = ws ? wRes.label : '';
    let eqText = `y = ${eqRaw}${eqDisplay}    (R² = ${r2.toFixed(4)})${wNote}${excludedNote2d}`;

    const freeIdx = params.map((_, i)=>i).filter(i=>!pOpts.fixed[i]);
    const expandFree = q=>{ const full = fitted.slice(); freeIdx.forEach((gi, idx)=>{ full[gi] = q[idx]; }); return full; };
    const rep = freeIdx.length
      ? psComputeFitStats((q, x)=>f2d(expandFree(q), x), freeIdx.map(i=>fitted[i]), freeIdx.map(i=>params[i]), xs, ys, { weights: ws, r2 })
      : psComputeFitStats(()=>customPredictFn(0), [], [], xs, ys, { weights: ws, r2, overridePred: customPredictFn });

    eqText += rep.text;
    const seFull = params.map(()=>NaN);
    if(rep.se) freeIdx.forEach((gi, idx)=>{ seFull[gi] = rep.se[idx]; });

    document.getElementById('fitEq').style.whiteSpace = 'pre-wrap';
    document.getElementById('fitEq').textContent = eqText;
    window._lastFit = {
      xs, ys, ws, weightMode: wRes.modeUsed, weightLabel: wRes.shortTag,
      rowIndices: pair.rowIndices, predictFn: customPredictFn, type:'custom', modelLabel:eqRaw,
      r2, paramNames:params, params:fitted, se:seFull, fixed:pOpts.fixed,
      kFree: freeIdx.length, stats: rep.stats
    };
    window._lastFitModel = freeIdx.length ? { f:(q, x)=>f2d(expandFree(q), x), p:freeIdx.map(i=>fitted[i]) } : null;
    psRenderInlineResiduals(window._lastFit);
    if(chart){
      if(window.psPauseLivePlot) window.psPauseLivePlot(1200);
      const denseGrid = denseXGrid(xs);
      const lineSize = parseFloat(document.getElementById('lineSizeSelect').value) || window._psLW || 2;
      chart.data.datasets.push({type:'line', label:'Custom fit' + wNote, _psOrigLabel:'Custom fit' + wNote, _psKey:'Custom fit', data: denseGrid.map(xv=>({x:xv, y: customPredictFn(xv)})).filter(pt=>isFinite(pt.y)), borderColor:'#a4372f', pointRadius:0, borderWidth:lineSize, borderDash:[5,3], fill:false, _isDynamicFit:true, _fitFn:customPredictFn, _fitN:300});
      chart.update();
      if(window._psSyncLiveSig) window._psSyncLiveSig();
    }
    const showBand = document.getElementById('showConfBandCheck') && document.getElementById('showConfBandCheck').checked;
    const showPred = document.getElementById('showPredBandCheck') && document.getElementById('showPredBandCheck').checked;
    if((showBand || showPred) && chart && window._lastFitModel) drawConfidenceBand(xs, ys, customPredictFn);
    setStatus('Custom 2D LM fit complete (R² = ' + r2.toFixed(4) + ').');
  } else {
    const zCi = +document.getElementById('zColSelect').value;
    if(!columns[xCi] || yCi===undefined || !columns[zCi]){ document.getElementById('fitEq').textContent = 'Select X, a Y column, and a Z column on the Graph tab first (Z is the data being fit).'; return; }
    const excluded3 = window._excludedRowIndices || new Set();
    const xs=[], ys=[], zs=[], rows3=[];
    for(let r=0;r<numRows;r++){
      if(excluded3.has(r)) continue;
      const xv=parseFloat(columns[xCi].values[r]), yv=parseFloat(columns[yCi].values[r]), zv=parseFloat(columns[zCi].values[r]);
      if(!isNaN(xv)&&!isNaN(yv)&&!isNaN(zv)){
        xs.push(xv); ys.push(yv); zs.push(zv); rows3.push(r);
      }
    }
    const freeCount3 = pOpts.fixed.filter(Boolean).length;
    if(xs.length < Math.max(3, params.length - freeCount3 + 1)){ document.getElementById('fitEq').textContent = 'Not enough numeric (and non-excluded) (X,Y,Z) rows for this many free parameters.'; return; }
    const wRes3 = psComputeFitWeights(xCi, yCi, xs, zs, { rowIndices: rows3 });
    const wsActive3 = wRes3.ws;
    let fitted = [];
    if(params.length > 0){
      const smart3 = psSmartCustomGuesses((p, x)=>fn(...p, x, ys[0]), params, xs, zs, pOpts.lower, pOpts.upper);
      const userStart3 = pOpts.starts.some(isFinite) ? [pOpts.starts.map((v, j)=>isFinite(v)?v:smart3[0][j])] : [];
      const lm3 = psFitMultiStart(null, userStart3.concat(smart3), xs, zs, {
        weights: wsActive3, lower: pOpts.lower, upper: pOpts.upper, fixed: pOpts.fixed, fixedVals: pOpts.fixedVals, maxIter: pOpts.maxIter,
        evalAt: (p, i)=>fn(...p, xs[i], ys[i])
      });
      fitted = lm3 ? lm3.p.slice() : params.map(()=>1);
    }
    const ssRes = xs.reduce((s, xv, i)=>{ const d = (fitted.length ? fn(...fitted, xv, ys[i]) : fn(xv, ys[i])) - zs[i]; return s + (isFinite(d) ? d*d : 1e12); }, 0);
    const mz = mean(zs);
    const ssTot = zs.reduce((s, zv)=>s + (zv - mz)**2, 0);
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : (ssRes < 1e-9 ? 1 : 0);
    const eqDisplay = params.length ? '  ['+params.map((p, i)=>`${p}=${fitted[i].toPrecision(6)}${pOpts.fixed[i]?' (fixed)':''}`).join(', ')+']' : '';
    const excludedNote3d = excluded3.size ? ` [${excluded3.size} outlier row(s) excluded]` : '';
    document.getElementById('fitEq').textContent = `z = ${eqRaw}${eqDisplay}    (R² = ${r2.toFixed(4)})${excludedNote3d}`;
    window._lastCustomFit3D = {
      fn, params: fitted,
      xRange:[__psMin([...xs]),__psMax([...xs])], yRange:[__psMin([...ys]),__psMax([...ys])],
      dataPoints: xs.map((xv, i)=>({x:xv, y:ys[i], z:zs[i]})),
      xLabel: columns[xCi].name, yLabel: columns[yCi].name, zLabel: columns[zCi].name
    };
    window._lastEquationOnly3D = null;
    window._psSurfacePreferXYZ = false;
    const rw = document.getElementById('psFitResidWrap'); if(rw) rw.style.display = 'none';
    document.getElementById('fit3dPlotRow').style.display = 'flex';
    setStatus('Custom 3D LM fit complete — click "Show fitted surface in 3D".');
  }
}

// Pull aligned (X,Y) pairs by row index, skipping non-numeric rows and any rows flagged
// by Outlier Detection (window._excludedRowIndices). Optionally also pulls weights
// (1/err^2) from an error column for weighted least squares.
function pairedXY(xCi, yCi, errCi){
  const xs=[], ys=[], ws=[], rowIndices=[];
  const excluded = window._excludedRowIndices || new Set();
  if(!columns[xCi] || !columns[yCi]) return {xs, ys, ws, rowIndices};
  for(let r=0;r<numRows;r++){
    if(excluded.has(r)) continue;
    const xv = parseFloat(columns[xCi].values[r]), yv = parseFloat(columns[yCi].values[r]);
    if(isNaN(xv) || isNaN(yv)) continue;
    xs.push(xv); ys.push(yv); rowIndices.push(r);
    if(errCi!==undefined && columns[errCi]){
      const ev = parseFloat(columns[errCi].values[r]);
      ws.push(isNaN(ev) || ev===0 ? 1 : 1/(ev*ev));
    }
  }
  return {xs, ys, ws, rowIndices};
}

function psGetActiveWeightMode(){
  const chk = document.getElementById('useWeightsCheck');
  const sel = document.getElementById('psFitWeightMode');
  if(chk && !chk.checked) return 'none';
  if(sel && sel.value && sel.value !== 'none') return sel.value;
  return (chk && chk.checked) ? 'yerr2' : 'none';
}

function psUpdateWeightHint(overrideMsg, isWarn){
  const hint = document.getElementById('psFitWeightHint');
  if(!hint) return;
  const mode = psGetActiveWeightMode();
  if(overrideMsg){
    hint.textContent = overrideMsg;
    hint.style.display = 'block';
    hint.style.color = isWarn ? '#b45309' : '';
    return;
  }
  if(mode === 'none'){ hint.style.display = 'none'; hint.textContent = ''; return; }
  hint.style.display = 'block';
  hint.style.color = '';
  if(mode === 'poisson'){ hint.textContent = 'Weights: 1 / |y| (Poisson statistical variance)'; return; }
  if(mode === 'direct'){ hint.textContent = 'Weights: 1 / y² (relative / constant % error)'; return; }
  const yCis = typeof getSelectedYCols === 'function' ? getSelectedYCols() : [];
  const ci = yCis[0];
  const errSelVal = document.getElementById('errColSelect') ? document.getElementById('errColSelect').value : '';
  const linkedErr = (ci !== undefined && typeof psPairedErrForCol === 'function') ? psPairedErrForCol(ci, 'yEr') : -1;
  const errCi = errSelVal !== '' ? +errSelVal : (linkedErr >= 0 ? linkedErr : -1);
  if(errCi >= 0 && columns[errCi]){
    hint.textContent = 'Weights: 1/yEr² from Col ' + (columns[errCi].longName || columns[errCi].name);
  } else if(window._psErrBars && [].concat(window._psErrBars).some(o => o && !o.hidden && o.pts && o.pts.some(q => q.ey1 != null || q.e != null))){
    hint.textContent = 'Weights: 1/yEr² from active Error Bars';
  } else {
    hint.textContent = '⚠ Pick a yEr± column (Graph tab) or switch mode to 1/|y| or 1/y²';
    hint.style.color = '#b45309';
  }
}

function psComputeFitWeights(xCi, ci, xs, ys, pair){
  const mode = psGetActiveWeightMode();
  if(mode === 'none') return { ws: null, modeUsed: 'none', shortTag: 'OLS', label: '' };
  const n = ys.length;
  if(mode === 'poisson' || mode === 'direct'){
    const posY = ys.map(Math.abs).filter(v => isFinite(v) && v > 0).sort((a,b)=>a-b);
    const medY = posY.length ? posY[Math.floor(posY.length / 2)] : 1;
    const floor = Math.max(1e-12, medY * 1e-4);
    const ws = ys.map(y => {
      const u = Math.max(Math.abs(y), floor);
      return mode === 'poisson' ? (1 / u) : (1 / (u * u));
    });
    const tag = mode === 'poisson' ? '1/|y|' : '1/y²';
    const lbl = mode === 'poisson' ? ' [weighted 1/|y|]' : ' [weighted 1/y²]';
    psUpdateWeightHint('Weights active: ' + tag + ' (n=' + n + ')');
    return { ws, modeUsed: mode, shortTag: tag, label: lbl };
  }
  const errSelVal = document.getElementById('errColSelect') ? document.getElementById('errColSelect').value : '';
  const linkedErr = (ci !== undefined && typeof psPairedErrForCol === 'function') ? psPairedErrForCol(ci, 'yEr') : -1;
  const errCi = errSelVal !== '' ? +errSelVal : (linkedErr >= 0 ? linkedErr : undefined);
  let errs = null, srcName = '';
  if(errCi !== undefined && columns[errCi]){
    const rows = (pair && pair.rowIndices) ? pair.rowIndices : xs.map((_, i) => i);
    errs = rows.map(r => Math.abs(parseFloat(columns[errCi].values[r])));
    srcName = columns[errCi].longName || columns[errCi].name;
  } else if(window._psErrBars){
    const sets = [].concat(window._psErrBars).filter(o => o && !o.hidden && o.pts && o.pts.some(q => (q.ey1 != null) || (q.e != null)));
    if(sets.length){
      const mp = new Map();
      sets[sets.length - 1].pts.forEach(q => {
        const a = q.ey1 != null ? q.ey1 : q.e, b = q.ey2 != null ? q.ey2 : q.e;
        if(isFinite(a) && isFinite(b)) mp.set(q.x + '|' + q.y, Math.abs(a + b) / 2);
      });
      errs = xs.map((x, i) => mp.get(x + '|' + ys[i]));
      srcName = 'Error Bars';
    }
  }
  const posE = errs ? errs.filter(e => isFinite(e) && e > 0).sort((a,b)=>a-b) : [];
  if(!errs || !posE.length){
    psUpdateWeightHint('⚠ No positive yEr± values found — falling back to OLS', true);
    return { ws: null, modeUsed: 'none', shortTag: 'OLS', label: '' };
  }
  const medE = posE[Math.floor(posE.length / 2)];
  const floorE = Math.max(1e-12, medE * 1e-3);
  let fallbackCnt = 0;
  const ws = errs.map(e => {
    const safeE = (isFinite(e) && e > 0) ? Math.max(e, floorE) : (fallbackCnt++, medE);
    return 1 / (safeE * safeE);
  });
  psUpdateWeightHint('Weights: 1/yEr² (' + srcName + (fallbackCnt ? '; ' + fallbackCnt + ' zero/NaN→med' : '') + ')');
  return {
    ws, modeUsed: 'yerr2', shortTag: '1/err²',
    label: srcName === 'Error Bars' ? ' [weighted by 1/err², from error bars]' : ' [weighted by 1/err²]'
  };
}

// ---- Step 13: extra built-in fit models (multi-start) + fit statistics report ----
function psExtraModels(xs,ys){
  const mn=__psMin([...ys]), mx=__psMax([...ys]), xlo=__psMin([...xs]), xhi=__psMax([...xs]), rg=(xhi-xlo)||1;
  let im=0; ys.forEach((y,i)=>{ if(y>ys[im]) im=i; }); const xm=xs[im];
  const first=ys[0], last=ys[ys.length-1], mid=(xlo+xhi)/2, amp=(mx-mn)/2||1;
  const sine=[]; [1,2,3,5,8,12].forEach(k=>[0,1.6,3.1,4.7].forEach(ph=>sine.push([amp,rg/k,ph,(mx+mn)/2])));
  return {
    lorentz:{label:'a/(1+((x-b)/c)²)',params:['a','b','c'],f:(p,x)=>p[0]/(1+((x-p[1])/p[2])**2),guess:()=>[mx,xm,rg/10]},
    pvoigt:{label:'a·[m·L + (1-m)·G]',params:['a','x0','w','m'],f:(p,x)=>{const m=Math.min(1,Math.max(0,p[3])),u=(x-p[1])/p[2];return p[0]*(m/(1+u*u)+(1-m)*Math.exp(-Math.LN2*u*u));},guess:()=>[mx,xm,rg/10,0.5]},
    expdecay:{label:'a·e^(-x/b)+c',params:['a','b','c'],f:(p,x)=>p[0]*Math.exp(-x/p[1])+p[2],guess:()=>[first-last,rg/3,last]},
    boltzmann:{label:'A2+(A1-A2)/(1+e^((x-x0)/dx))',params:['A1','A2','x0','dx'],f:(p,x)=>p[1]+(p[0]-p[1])/(1+Math.exp((x-p[2])/p[3])),guess:()=>[first,last,mid,rg/10]},
    hill:{label:'a·xⁿ/(kⁿ+xⁿ)',params:['a','k','n'],f:(p,x)=>{const xp=Math.pow(Math.abs(x),p[2]);return p[0]*xp/(Math.pow(Math.abs(p[1]),p[2])+xp);},guess:()=>[mx,mid,1.5]},
    mm:{label:'Vmax·x/(Km+x)',params:['Vmax','Km'],f:(p,x)=>p[0]*x/(p[1]+x),guess:()=>[mx*1.2,mid]},
    sine:{label:'a·sin(2πx/T+φ)+d',params:['a','T','φ','d'],f:(p,x)=>p[0]*Math.sin(2*Math.PI*x/p[1]+p[2])+p[3],guess:()=>sine[0],guesses:()=>sine},
    logfit:{label:'a·ln(x)+b',params:['a','b'],f:(p,x)=>p[0]*Math.log(x)+p[1],guess:()=>[1,0]}
  };
}
/* step 72: exact Student-t quantile (two-sided 95% -> p=0.975) via regularised incomplete beta + bisection */
function psLogGamma(z){const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];let y=z,x=z,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(let j=0;j<6;j++)s+=c[j]/++y;return -t+Math.log(2.5066282746310005*s/x);}
function psBetaCF(a,b,x){const T=1e-14,F=1e-300;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<F)d=F;d=1/d;let h=d;for(let m=1;m<=300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<F)d=F;c=1+aa/c;if(Math.abs(c)<F)c=F;d=1/d;h*=d*c;aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<F)d=F;c=1+aa/c;if(Math.abs(c)<F)c=F;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<T)break;}return h;}
function psIncBeta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(psLogGamma(a+b)-psLogGamma(a)-psLogGamma(b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*psBetaCF(a,b,x)/a:1-bt*psBetaCF(b,a,1-x)/b;}
function psTCdf(t,df){const x=df/(df+t*t),p=0.5*psIncBeta(x,df/2,0.5);return t>0?1-p:p;}
function psTInv(p,df){let lo=0,hi=1e3;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(psTCdf(m,df)<p)lo=m;else hi=m;}return (lo+hi)/2;}

function psComputeFitStats(f, p, names, xs, ys, opts){
  opts = opts || {};
  const n = xs.length, k = p.length, dof = n - k;
  const ws = (opts.weights && opts.weights.length === n) ? opts.weights : null;
  const predAt = typeof opts.overridePred === 'function' ? opts.overridePred : x=>f(p, x);
  let ssRes = 0, ssResW = 0;
  for(let i=0;i<n;i++){
    const d = ys[i] - predAt(xs[i]);
    const sq = isFinite(d) ? d * d : 1e12;
    ssRes += sq;
    ssResW += (ws ? ws[i] : 1) * sq;
  }
  const my = mean(ys);
  const ssTot = ys.reduce((s, y)=>s + (y - my)**2, 0);
  const r2 = (opts.r2 !== undefined && isFinite(opts.r2)) ? opts.r2 : (ssTot > 0 ? 1 - ssRes / ssTot : (ssRes < 1e-9 ? 1 : 0));

  if(dof < 1){
    return {
      text: '\n(too few points for fit statistics: n=' + n + ', k=' + k + ')',
      se: k ? p.map(()=>NaN) : [],
      stats: { n, k, dof, ssRes, ssResW, r2, adjR2: NaN, rmse: NaN, chi2Red: NaN, aic: NaN, aicc: NaN }
    };
  }
  const adjR2 = 1 - (1 - r2) * (n - 1) / dof;
  const rmse = Math.sqrt(ssRes / dof);
  const chi2Red = ssResW / dof;
  const aic = n * Math.log(ssResW / n + 1e-300) + 2 * k;
  const aicc = (n - k - 1 > 0) ? (aic + (2 * k * (k + 1)) / (n - k - 1)) : NaN;

  if(k === 0){
    const txt = `\nAdj. R² = ${adjR2.toFixed(4)} | RMSE = ${rmse.toPrecision(4)} | χ²_red = ${chi2Red.toPrecision(4)} | AICc = ${isFinite(aicc)?aicc.toFixed(2):'n/a'} | n = ${n}, dof = ${dof}`;
    return { text: txt, se: [], stats: { n, k, dof, ssRes, ssResW, r2, adjR2, rmse, chi2Red, aic, aicc } };
  }

  const J = xs.map(x=>p.map((v, j)=>{
    const h = Math.max(Math.abs(v), 1e-3) * 1e-6, a = p.slice(), b = p.slice();
    a[j] = v + h; b[j] = v - h;
    const d = (f(a, x) - f(b, x)) / (2 * h);
    return isFinite(d) ? d : 0;
  }));
  const A = Array.from({length:k}, (_, i)=>Array.from({length:k}, (_, j)=>J.reduce((s, r, m)=>s + (ws ? ws[m] : 1) * r[i] * r[j], 0)));
  const invA = psInvertSymMatrix(A);
  const s2W = chi2Red;
  const se = invA ? p.map((_, i)=>Math.sqrt(Math.max(0, invA[i][i] * s2W))) : null;
  const tq = psTInv(0.975, dof);
  const pl = p.map((v, i)=>{
    const bndNote = (opts.atBound && opts.atBound.includes(i)) ? ' [at bound]' : '';
    return '  ' + names[i] + ' = ' + v.toPrecision(6) +
      (se && isFinite(se[i]) ? '  ± ' + se[i].toPrecision(3) + '   95% CI [' + (v - tq * se[i]).toPrecision(5) + ', ' + (v + tq * se[i]).toPrecision(5) + ']' : '  ± n/a') + bndNote;
  }).join('\n');

  let corr = '';
  if(invA && k > 1){
    const cv = (i, j)=>invA[i][j] * s2W;
    const rows = [], hi = [];
    for(let i=0;i<k;i++){
      const r = [];
      for(let j=0;j<k;j++){
        const d = Math.sqrt(Math.max(0, cv(i, i) * cv(j, j)));
        const c = d > 0 ? cv(i, j) / d : NaN;
        r.push(i === j ? '1' : (isFinite(c) ? c.toFixed(3) : 'n/a'));
        if(j > i && isFinite(c) && Math.abs(c) > 0.95) hi.push(names[i] + '/' + names[j]);
      }
      rows.push('  ' + String(names[i]).padEnd(6) + r.map(x=>x.padStart(8)).join(''));
    }
    corr = '\nParameter correlations:\n        ' + names.map(nm=>String(nm).padStart(8)).join('') + '\n' + rows.join('\n') +
      (hi.length ? '\n  ⚠ strongly correlated (|r|>0.95): ' + hi.join(', ') + ' — consider fixing one' : '');
  }
  const text = '\nParameters (±SE, 95% CI):\n' + pl + corr +
    '\nAdj. R² = ' + adjR2.toFixed(4) + ' | RMSE = ' + rmse.toPrecision(4) +
    ' | χ²_red = ' + chi2Red.toPrecision(4) +
    ' | AICc = ' + (isFinite(aicc) ? aicc.toFixed(2) : aic.toFixed(2)) +
    ' | n = ' + n + ', dof = ' + dof;
  return { text, se: se || p.map(()=>NaN), stats: { n, k, dof, ssRes, ssResW, r2, adjR2, rmse, chi2Red, aic, aicc } };
}

// Backward-compatible wrapper signature
function psFitReport(f, p, names, xs, ys, ssRes, r2, opts){
  return psComputeFitStats(f, p, names, xs, ys, Object.assign({ r2 }, opts || {})).text;
}

function runFit(){
  window._lastFitModel = null;
  psClearFitLines();
  const type = document.getElementById('fitType').value;
  if(type === 'custom'){ runCustomFit(); return; }
  const yCis = getSelectedYCols();
  const ci = yCis[0];
  const xCi = getXColForY(ci);
  if(ci === undefined || !columns[xCi]){ document.getElementById('fitEq').textContent = 'Select an X column and at least one Y column on the Graph tab first.'; return; }
  const pair = pairedXY(xCi, ci);
  const xs = pair.xs, ys = pair.ys;
  if(xs.length < 2){ document.getElementById('fitEq').textContent = 'Not enough numeric (and non-excluded) data.'; return; }
  const wRes = psComputeFitWeights(xCi, ci, xs, ys, pair);
  const wsActive = wRes.ws;
  const wLabel = wRes.label;
  const excludedNote = (window._excludedRowIndices && window._excludedRowIndices.size) ? ` [${window._excludedRowIndices.size} outlier row(s) excluded]` : '';

  const builtPresets = {
    linear:   { label:'a·x + b', params:['a','b'], f:(p,x)=>p[0]*x+p[1], guess:()=>{ const f=wsActive?linregWeighted(xs,ys,wsActive):linreg(xs,ys); return [f.a,f.b]; } },
    poly2:    { label:'a·x² + b·x + c', params:['a','b','c'], f:(p,x)=>p[0]*x*x+p[1]*x+p[2], guess:()=>{ const f=xs.length>=3?polyfit2(xs,ys):{a:0,b:1,c:0}; return [f.a,f.b,f.c]; } },
    exp:      { label:'a·e^(b·x)', params:['a','b'], f:(p,x)=>p[0]*Math.exp(p[1]*x), guess:()=>{ const f=expfit(xs,ys); return [f.aRaw,f.bRaw]; } },
    power:    { label:'a·x^b', params:['a','b'], f:(p,x)=>p[0]*Math.pow(x,p[1]), guess:()=>[1,1] },
    logistic: { label:'L/(1+e^(-k(x-x0)))', params:['L','k','x0'], f:(p,x)=>p[0]/(1+Math.exp(-p[1]*(x-p[2]))), guess:()=>[__psMax([...ys]), 1, mean(xs)] },
    gaussian: { label:'a·e^(-(x-b)²/(2c²))', params:['a','b','c'], f:(p,x)=>p[0]*Math.exp(-((x-p[1])**2)/(2*p[2]*p[2])), guess:()=>[__psMax([...ys]), mean(xs), stdev(xs)||1] }
  };
  Object.assign(builtPresets, (window.psExtraModels || psExtraModels)(xs, ys));

  const preset = builtPresets[type];
  if(!preset){ document.getElementById('fitEq').textContent = 'Unknown fit model: ' + type; return; }
  const paramLabels = preset.params || ['a','b'];
  const pOpts = psReadParamTableOpts(paramLabels);
  const hasCustomConstraints = pOpts.fixed.some(Boolean) || pOpts.lower.some(isFinite) || pOpts.upper.some(isFinite) || pOpts.starts.some(isFinite);

  let eq = '', predictFn = null, r2 = null, fittedParams = [], seOut = [], fitStats = null, kFreeOut = paramLabels.length;

  if(type === 'linear' && !hasCustomConstraints){
    const f = wsActive ? linregWeighted(xs, ys, wsActive) : linreg(xs, ys);
    fittedParams = [f.a, f.b];
    predictFn = x=>f.a * x + f.b;
    r2 = f.r2;
    const rep = psComputeFitStats(preset.f, fittedParams, paramLabels, xs, ys, { weights: wsActive, r2 });
    seOut = rep.se; fitStats = rep.stats;
    eq = `y = ${psSig(f.a)}·x${psTerm(f.b)}    (R² = ${f.r2.toFixed(4)})${wLabel}${excludedNote}${rep.text}`;
    window._lastFitModel = { f: preset.f, p: fittedParams.slice() };
    if(chart){
      if(window.psPauseLivePlot) window.psPauseLivePlot(1200);
      chart.data.datasets.push({type:'line', label:'Linear fit'+wLabel, data:xs.map(x=>({x, y:f.a*x+f.b})), borderColor:'#a4372f', pointRadius:0, borderDash:[5,3], fill:false, _isDynamicFit:true, _fitFn:predictFn, _fitN:2});
      chart.update();
      if(window._psSyncLiveSig) window._psSyncLiveSig();
    }
  } else if((type === 'poly2' || type === 'exp') && !hasCustomConstraints && !wsActive){
    const f = (type === 'poly2') ? polyfit2(xs, ys) : expfit(xs, ys);
    fittedParams = (type === 'poly2') ? [f.a, f.b, f.c] : [f.aRaw, f.bRaw];
    // For exp, refine log-linearized start gently via LM for exact nonlinear least squares!
    if(type === 'exp'){
      const lmExp = psFitMultiStart(preset.f, [fittedParams, [fittedParams[0], fittedParams[1]*0.5]], xs, ys, { maxIter: pOpts.maxIter });
      if(lmExp && isFinite(lmExp.sse)) fittedParams = lmExp.p.slice();
    }
    predictFn = x=>preset.f(fittedParams, x);
    const my = mean(ys), ssTot = ys.reduce((s, y)=>s + (y - my)**2, 0);
    const ssRes = xs.reduce((s, x, i)=>s + (predictFn(x) - ys[i])**2, 0);
    r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
    const rep = psComputeFitStats(preset.f, fittedParams, paramLabels, xs, ys, { r2 });
    seOut = rep.se; fitStats = rep.stats;
    if(type === 'poly2') eq = `y = ${psSig(fittedParams[0])}·x²${psTerm(fittedParams[1], '·x')}${psTerm(fittedParams[2])}    (R² = ${r2.toFixed(4)})${excludedNote}${rep.text}`;
    else eq = `y = ${psSig(fittedParams[0])}·e^(${psSig(fittedParams[1])}·x)    (R² = ${r2.toFixed(4)})${excludedNote}${rep.text}`;
    window._lastFitModel = { f: preset.f, p: fittedParams.slice() };
    if(chart){
      if(window.psPauseLivePlot) window.psPauseLivePlot(1200);
      const denseGrid = denseXGrid(xs);
      const lineSize = parseFloat(document.getElementById('lineSizeSelect').value) || window._psLW || 2;
      chart.data.datasets.push({type:'line', label:(type==='poly2'?'Poly2 fit':'Exp fit'), data:denseGrid.map(x=>({x, y:predictFn(x)})).filter(pt=>isFinite(pt.y)), borderColor:'#a4372f', pointRadius:0, borderWidth:lineSize, borderDash:[5,3], fill:false, _isDynamicFit:true, _fitFn:predictFn, _fitN:300});
      chart.update();
      if(window._psSyncLiveSig) window._psSyncLiveSig();
    }
  } else {
    // Unified Bounded Weighted Levenberg-Marquardt across all built-in + 32 extra models
    const rawGuesses = (preset.guesses ? preset.guesses() : [preset.guess()]);
    const userStart = pOpts.starts.some(isFinite) ? [pOpts.starts.map((v, j)=>isFinite(v) ? v : (rawGuesses[0][j] !== undefined ? rawGuesses[0][j] : 1))] : [];
    const allGuesses = userStart.concat(rawGuesses);
    const lmRes = psFitMultiStart(preset.f, allGuesses, xs, ys, {
      weights: wsActive,
      lower: pOpts.lower,
      upper: pOpts.upper,
      fixed: pOpts.fixed,
      fixedVals: pOpts.fixedVals,
      maxIter: pOpts.maxIter
    });
    fittedParams = lmRes.p.slice();
    predictFn = x=>preset.f(fittedParams, x);
    const freeIdx = paramLabels.map((_, i)=>i).filter(i=>!pOpts.fixed[i]);
    kFreeOut = freeIdx.length;
    const expandFree = q=>{ const full = fittedParams.slice(); freeIdx.forEach((gi, idx)=>{ full[gi] = q[idx]; }); return full; };
    window._lastFitModel = freeIdx.length ? { f:(q, x)=>preset.f(expandFree(q), x), p:freeIdx.map(i=>fittedParams[i]) } : null;

    const my = mean(ys), ssTot = ys.reduce((s, y)=>s + (y - my)**2, 0);
    const ssRes = xs.reduce((s, x, i)=>s + (predictFn(x) - ys[i])**2, 0);
    r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;

    eq = `y = ${preset.label}    [${paramLabels.map((pl, i)=>pl + '=' + psSig(fittedParams[i]) + (pOpts.fixed[i] ? ' (fixed)' : '')).join(', ')}]   (R² = ${r2.toFixed(4)})${wLabel}${excludedNote}`;
    if(freeIdx.length && freeIdx.length < paramLabels.length){
      const atBndFree = (lmRes.atBound || []).map(gi=>freeIdx.indexOf(gi)).filter(idx=>idx >= 0);
      const rep = psComputeFitStats((q, x)=>preset.f(expandFree(q), x), freeIdx.map(i=>fittedParams[i]), freeIdx.map(i=>paramLabels[i]), xs, ys, { weights: wsActive, r2, atBound: atBndFree });
      eq += rep.text + '\n(' + (paramLabels.length - freeIdx.length) + ' parameter(s) fixed — statistics use the free parameters only)';
      seOut = paramLabels.map(()=>NaN);
      freeIdx.forEach((gi, idx)=>{ seOut[gi] = rep.se[idx]; });
      fitStats = rep.stats;
    } else if(!freeIdx.length){
      const rep = psComputeFitStats(()=>0, [], [], xs, ys, { weights: wsActive, r2, overridePred: predictFn });
      eq += '\n(all parameters fixed — no optimisation, no free parameter statistics)' + rep.text;
      seOut = paramLabels.map(()=>NaN);
      fitStats = rep.stats;
    } else {
      const rep = psComputeFitStats(preset.f, fittedParams, paramLabels, xs, ys, { weights: wsActive, r2, atBound: lmRes.atBound });
      eq += rep.text;
      seOut = rep.se;
      fitStats = rep.stats;
    }

    if(chart){
      if(window.psPauseLivePlot) window.psPauseLivePlot(1200);
      const denseGrid = denseXGrid(xs);
      const lineSize = parseFloat(document.getElementById('lineSizeSelect').value) || window._psLW || 2;
      chart.data.datasets.push({type:'line', label:type.charAt(0).toUpperCase() + type.slice(1) + ' fit' + wLabel, data:denseGrid.map(x=>({x, y:predictFn(x)})).filter(pt=>isFinite(pt.y)), borderColor:'#a4372f', pointRadius:0, borderWidth:lineSize, borderDash:[5,3], fill:false, _isDynamicFit:true, _fitFn:predictFn, _fitN:300});
      chart.update();
      if(window._psSyncLiveSig) window._psSyncLiveSig();
    }
  }

  document.getElementById('fitEq').style.whiteSpace = 'pre-wrap';
  document.getElementById('fitEq').textContent = eq;
  setStatus('LM fit complete: ' + eq.split('\n')[0]);
  if(predictFn){
    window._lastFit = {
      xs, ys, ws: wsActive, weightMode: wRes.modeUsed, weightLabel: wRes.shortTag,
      rowIndices: pair.rowIndices, predictFn, type, modelLabel: preset.label || type,
      r2, paramNames: paramLabels, params: fittedParams, se: seOut, fixed: pOpts.fixed,
      kFree: kFreeOut, stats: fitStats
    };
    psRenderInlineResiduals(window._lastFit);
    const showBand = document.getElementById('showConfBandCheck') && document.getElementById('showConfBandCheck').checked;
    const showPred = document.getElementById('showPredBandCheck') && document.getElementById('showPredBandCheck').checked;
    if((showBand || showPred) && chart) drawConfidenceBand(xs, ys, predictFn);
  }
}
// Approximate 95% confidence band around a fitted curve, using the residual standard error
// and a normal (Z=1.96) approximation — a reasonable approximation for n not-too-small;
// exact Student-t critical values would need an inverse-t solver, which isn't included.
// Generates a dense, evenly-spaced grid of x-values spanning the data's range — used to draw fit
// curves smoothly. Previously curves were drawn only at the sparse actual data-point x-positions,
// so Chart.js just linearly connected those few points; zooming into a small window revealed the
// straight-line segments between them rather than genuine curve detail (the fit line never got any
// smoother no matter how far in you zoomed, since it was never sampled more finely than the data).
function _psIsLogXScale(){
  try{
    if(chart && chart.scales && chart.scales.x && chart.scales.x.type === 'logarithmic') return true;
    const xs = window._psAxis && window._psAxis.x && window._psAxis.x.scale;
    return xs === 'log' || xs === 'log10' || xs === 'ln' || xs === 'log2';
  }catch(_){ return false; }
}
function denseXGrid(xs, n){
  n = n || 200;
  const lo = __psMin([...xs]), hi = __psMax([...xs]);
  return denseXGridRange(lo, hi, n);
}
function denseXGridRange(lo, hi, n){
  n = n || 300;
  if(!isFinite(lo) || !isFinite(hi) || lo===hi) return [lo];
  const grid = [];
  if(_psIsLogXScale() && lo > 0 && hi > 0){
    const ratio = hi / lo;
    for(let i=0;i<=n;i++) grid.push(lo * Math.pow(ratio, i/n));
    return grid;
  }
  for(let i=0;i<=n;i++) grid.push(lo + (hi-lo)*i/n);
  return grid;
}
function resampleDynamicFitCurves(explicitRange){
  if(!chart || !chart.data) return false;
  let changed = false;
  chart.data.datasets.forEach(ds=>{
    if(!ds._isDynamicFit || typeof ds._fitFn!=='function') return;
    let lo, hi;
    if(explicitRange){ [lo, hi] = explicitRange; }
    else if(chart.scales.x){
      const tr = chart._psTransforms && chart._psTransforms.x;
      if(tr && tr.needsCustomTransform){ lo = tr.inv(chart.scales.x.min); hi = tr.inv(chart.scales.x.max); }
      else { lo = chart.scales.x.min; hi = chart.scales.x.max; }
    }
    else return;
    const grid = denseXGridRange(lo, hi, ds._fitN || 300);
    ds.data = grid.map(x=>{ let y; try{ y = ds._fitFn(x); }catch(e){ y = NaN; } return {x, y}; }).filter(p=>isFinite(p.y));
    changed = true;
  });
  try{ if(window._psResidDock && window._psResidDock.syncAxis) window._psResidDock.syncAxis(); }catch(_){}
  return changed;
}
function drawConfidenceBand(xs, ys, predictFn){
  if(window.PSX && window.PSX.drawBands){ return window.PSX.drawBands(); } // step 74: exact CI/PI engine
  const residuals = xs.map((x,i)=>ys[i]-predictFn(x));
  const n = residuals.length;
  const rmse = Math.sqrt(residuals.reduce((s,r)=>s+r*r,0)/Math.max(1,n-2));
  const z = 1.96;
  const denseGrid = denseXGrid(xs);
  const upper = denseGrid.map(x=>({x, y: predictFn(x)+z*rmse}));
  const lower = denseGrid.map(x=>({x, y: predictFn(x)-z*rmse}));
  chart.data.datasets.push({type:'line', label:'95% CI (upper)', data:upper, borderColor:'transparent', pointRadius:0, fill:'+1', backgroundColor:'#a4372f22', _isDynamicFit:true, _fitFn:(x=>predictFn(x)+z*rmse), _fitN:300});
  chart.data.datasets.push({type:'line', label:'95% CI (lower)', data:lower, borderColor:'transparent', pointRadius:0, fill:false, _isDynamicFit:true, _fitFn:(x=>predictFn(x)-z*rmse), _fitN:300});
  chart.update();
}
document.getElementById('useWeightsCheck').addEventListener('change', () => {
  const uw = document.getElementById('useWeightsCheck');
  const wm = document.getElementById('psFitWeightMode');
  if(uw && wm){
    if(uw.checked && wm.value === 'none') wm.value = 'yerr2';
    if(!uw.checked) wm.value = 'none';
  }
  updateErrColRowVisibility();
});
if(document.getElementById('psFitWeightMode')){
  document.getElementById('psFitWeightMode').addEventListener('change', () => {
    const wm = document.getElementById('psFitWeightMode');
    const uw = document.getElementById('useWeightsCheck');
    if(uw && wm) uw.checked = wm.value !== 'none';
    updateErrColRowVisibility();
  });
}

(function initDockedResidualsPanel(){
  let viewMode = 'raw'; // raw | std | qq
  let userDismissed = false;
  let lastPts = [];

  function normInvQuantile(p){
    const q = p - 0.5;
    if(Math.abs(q) <= 0.425){
      const r = 0.180625 - q * q;
      return q * (((((((2509.0809287301227*r + 33430.575583588128)*r + 67265.7709270087)*r + 45921.95393154987)*r + 13731.69376550946)*r + 1971.590950302551)*r + 133.14166789178437)*r + 3.3871328727963666) /
        (((((((5226.495278852854*r + 28729.085735721943)*r + 39307.89580009271)*r + 21213.794301586596)*r + 5394.196021424751)*r + 687.1870074920579)*r + 42.31333070160091)*r + 1);
    }
    const r0 = Math.sqrt(-Math.log(q < 0 ? p : 1 - p));
    const num = ((((((7.745450142783414e-4*r0 + 0.022723844989269184)*r0 + 0.2417807251774506)*r0 + 1.2704582524523683)*r0 + 3.6478483247632046)*r0 + 5.769497221460691)*r0 + 4.630337846156547)*r0 + 1.4234371107496835;
    const den = ((((((1.0507500716444169e-9*r0 + 5.475938084995345e-4)*r0 + 0.015198666563616457)*r0 + 0.14810397642748008)*r0 + 0.6897673349851)*r0 + 1.6763848301838038)*r0 + 2.053191626637759)*r0 + 1;
    return (q < 0 ? -1 : 1) * num / den;
  }

  function calcStats(fitObj){
    const xs = fitObj.xs || [], ys = fitObj.ys || [], n = xs.length;
    const raw = (Array.isArray(fitObj.residuals) && fitObj.residuals.length === n)
      ? fitObj.residuals
      : xs.map((x, i) => { let y = NaN; try{ y = fitObj.predictFn(x); }catch(_){} return isFinite(y) ? ys[i] - y : 0; });
    const ws = (Array.isArray(fitObj.ws) && fitObj.ws.length === n) ? fitObj.ws : null;
    const kEff = (fitObj.kFree !== undefined) ? fitObj.kFree : ((fitObj.params && fitObj.params.length) || 2);
    const dof = Math.max(1, n - kEff);
    const sse = raw.reduce((s, r) => s + r * r, 0);
    const rmse = Math.sqrt(sse / dof) || 1e-12;
    const std = raw.map((r, i) => ws ? (r * Math.sqrt(Math.max(0, ws[i]))) : (r / rmse));
    const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
    let dwNum = 0, dwDen = 0, runs = 0, nPos = 0, nNeg = 0, prevS = 0;
    for(let k = 0; k < n; k++){
      const idx = order[k], r = raw[idx];
      dwDen += r * r;
      if(k > 0){ const d = r - raw[order[k - 1]]; dwNum += d * d; }
      const sgn = r >= 0 ? 1 : -1;
      if(sgn > 0) nPos++; else nNeg++;
      if(sgn !== prevS){ runs++; prevS = sgn; }
    }
    const dw = dwDen > 0 ? dwNum / dwDen : NaN;
    let runsZ = NaN;
    if(nPos > 1 && nNeg > 1){
      const d = 2 * nPos * nNeg, mu = d / n + 1, v = (d * (d - n)) / (n * n * (n - 1));
      if(v > 0) runsZ = (runs - mu) / Math.sqrt(v);
    }
    return { xs, raw, std, ws, rmse, dw, runsZ, n };
  }

  function render(fitObj){
    fitObj = fitObj || window._lastFit;
    const dock = document.getElementById('psResidDock');
    const cv = document.getElementById('psResidDockCv');
    const btnTog = document.getElementById('psToggleResidDockBtn');
    if(!dock || !cv) return;
    if(btnTog) btnTog.classList.toggle('on', dock.style.display !== 'none');
    if(dock.style.display === 'none' || !fitObj || !fitObj.xs || !fitObj.xs.length || !fitObj.predictFn) return;

    const st = calcStats(fitObj);
    const badge = document.getElementById('psResidDockModel');
    const meta = document.getElementById('psResidDockMeta');
    if(badge) badge.textContent = fitObj.weightLabel || (fitObj.ws ? 'Weighted' : 'OLS');
    if(meta){
      const chi = fitObj.stats && isFinite(fitObj.stats.chi2Red) ? ' · χ²=' + Number(fitObj.stats.chi2Red).toPrecision(3) : '';
      const dw = isFinite(st.dw) ? ' · DW=' + st.dw.toFixed(2) : '';
      const rz = isFinite(st.runsZ) ? ' · z=' + st.runsZ.toFixed(2) : '';
      meta.textContent = 'RMSE=' + Number(st.rmse).toPrecision(3) + chi + dw + rz;
      meta.title = (fitObj.modelLabel || fitObj.type || 'Fit') + ' · ' + meta.textContent;
    }

    const body = document.getElementById('psResidDockBody');
    const rect = (body || dock).getBoundingClientRect();
    const W = Math.max(220, Math.floor(rect.width));
    const H = Math.max(60, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if(cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)){
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d');
    if(!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = document.body.getAttribute('data-theme') === 'dark';
    ctx.clearRect(0, 0, W, H);

    // Align horizontal plot box with active Chart.js plot area when available
    let padL = 44, padR = 14;
    if(chart && chart.chartArea && chart.scales && chart.scales.x && chart.scales.x.type !== 'category'){
      padL = Math.max(36, Math.min(W * 0.35, Math.round(chart.chartArea.left)));
      const rightGap = Math.max(10, Math.round(chart.width - chart.chartArea.right));
      padR = Math.min(W * 0.25, rightGap);
    }
    const padT = 8, padB = 16;
    const pw = Math.max(40, W - padL - padR), ph = Math.max(24, H - padT - padB);

    ctx.strokeStyle = dark ? '#334155' : '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL + 0.5, padT + 0.5, pw - 1, ph - 1);

    lastPts = [];
    if(viewMode === 'qq'){
      const stdArr = st.std.filter(isFinite);
      const meanS = stdArr.reduce((a,b)=>a+b, 0) / Math.max(1, stdArr.length);
      const sdS = Math.sqrt(stdArr.reduce((a,b)=>a+(b-meanS)**2, 0) / Math.max(1, stdArr.length)) || 1;
      const sorted = stdArr.map(v => (v - meanS) / sdS).sort((a,b)=>a-b);
      const qPts = sorted.map((v, i) => ({ x: normInvQuantile((i + 0.5) / sorted.length), y: v }));
      const lim = Math.max(2.2, ...qPts.map(p => Math.max(Math.abs(p.x), Math.abs(p.y)))) * 1.1;
      const toX = v => padL + ((v + lim) / (2 * lim)) * pw;
      const toY = v => padT + ((lim - v) / (2 * lim)) * ph;
      ctx.strokeStyle = dark ? '#64748b' : '#94a3b8'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(toX(-lim), toY(-lim)); ctx.lineTo(toX(lim), toY(lim)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = dark ? '#38bdf8' : '#0284c7';
      qPts.forEach(p => {
        const px = toX(p.x), py = toY(p.y);
        lastPts.push({ px, py, x: p.x, y: p.y, std: p.y, qq: true });
        ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = dark ? '#94a3b8' : '#475569';
      ctx.font = '9.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText('+' + lim.toFixed(1), padL - 4, padT + 4);
      ctx.fillText('0', padL - 4, toY(0));
      ctx.fillText('-' + lim.toFixed(1), padL - 4, padT + ph - 4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('Theoretical N(0,1) Quantiles', padL + pw / 2, padT + ph + 2);
      return;
    }

    const vals = viewMode === 'std' ? st.std : st.raw;
    const hasNumScale = chart && chart.scales && chart.scales.x && chart.scales.x.type !== 'category' && isFinite(chart.scales.x.min) && isFinite(chart.scales.x.max);
    const xMin = hasNumScale ? chart.scales.x.min : __psMin([...st.xs]);
    const xMax = hasNumScale ? chart.scales.x.max : __psMax([...st.xs]);
    const xSpan = (xMax - xMin) || 1;
    const bandRef = viewMode === 'std' ? 2 : 2 * st.rmse;
    const maxAbs = Math.max(bandRef * 1.1, ...vals.map(v => isFinite(v) ? Math.abs(v) : 0), 1e-12);
    const yLim = maxAbs * 1.15;
    const toX = v => padL + ((v - xMin) / xSpan) * pw;
    const toY = v => padT + ((yLim - v) / (2 * yLim)) * ph;

    // ±2σ band + zero line
    ctx.save();
    ctx.beginPath(); ctx.rect(padL, padT, pw, ph); ctx.clip();
    if(isFinite(bandRef) && bandRef > 0){
      ctx.strokeStyle = dark ? 'rgba(248,113,113,0.45)' : 'rgba(185,28,28,0.34)';
      ctx.setLineDash([3, 3]);
      [bandRef, -bandRef].forEach(lvl => { const yy = toY(lvl); ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pw, yy); ctx.stroke(); });
    }
    const yZero = toY(0);
    ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(padL + pw, yZero); ctx.stroke();
    ctx.setLineDash([]);

    // Stem drops + points
    ctx.strokeStyle = dark ? 'rgba(56,189,248,0.42)' : 'rgba(2,132,199,0.35)';
    ctx.fillStyle = dark ? '#38bdf8' : '#0284c7';
    for(let i = 0; i < st.xs.length; i++){
      const x = st.xs[i], v = vals[i];
      if(!isFinite(x) || !isFinite(v)) continue;
      const px = toX(x), py = toY(v);
      lastPts.push({ px, py, x, y: st.raw[i], std: st.std[i] });
      ctx.beginPath(); ctx.moveTo(px, yZero); ctx.lineTo(px, py); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, st.n > 90 ? 2.2 : 3.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
    ctx.font = '9.5px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(yLim.toPrecision(2), padL - 4, padT + 5);
    ctx.fillText('0', padL - 4, yZero);
    ctx.fillText((-yLim).toPrecision(2), padL - 4, padT + ph - 4);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(Number(xMin).toPrecision(3), padL, padT + ph + 2);
    ctx.textAlign = 'right';
    ctx.fillText(Number(xMax).toPrecision(3), padL + pw, padT + ph + 2);
  }

  function show(fitObj){
    const dock = document.getElementById('psResidDock');
    if(!dock) return;
    userDismissed = false;
    const wasHidden = dock.style.display === 'none';
    dock.style.display = 'flex';
    if(wasHidden && window.chart && typeof window.chart.resize === 'function'){
      try{ chart.resize(); if(chart.stop) chart.stop(); }catch(_){}
    }
    render(fitObj || window._lastFit);
  }

  function hide(byUser){
    const dock = document.getElementById('psResidDock');
    if(!dock) return;
    if(byUser) userDismissed = true;
    const wasShown = dock.style.display !== 'none';
    dock.style.display = 'none';
    const btnTog = document.getElementById('psToggleResidDockBtn');
    if(btnTog) btnTog.classList.remove('on');
    if(wasShown && window.chart && typeof window.chart.resize === 'function'){
      try{ chart.resize(); }catch(_){}
    }
  }

  function update(fitObj, opts){
    opts = opts || {};
    const dock = document.getElementById('psResidDock');
    if(!dock) return;
    if(!fitObj){ hide(false); return; }
    if(!userDismissed && !opts.keepOpenState){
      const wasHidden = dock.style.display === 'none';
      dock.style.display = 'flex';
      if(wasHidden && window.chart && typeof window.chart.resize === 'function'){
        try{ chart.resize(); }catch(_){}
      }
    }
    render(fitObj);
  }

  function syncAxis(){ render(window._lastFit); }

  function writeToSheet(){
    const f = window._lastFit;
    if(!f || !f.xs || !f.predictFn){ setStatus('No fit residuals available yet.'); return; }
    snapshotState();
    const st = calcStats(f);
    const nR = numRows;
    const fitCol = new Array(nR).fill('');
    const resCol = new Array(nR).fill('');
    const stdCol = new Array(nR).fill('');
    const rowIdx = f.rowIndices;
    if(Array.isArray(rowIdx) && rowIdx.length === st.xs.length){
      rowIdx.forEach((r, i) => {
        if(r >= 0 && r < nR){
          fitCol[r] = String(+Number(f.predictFn(st.xs[i])).toPrecision(8));
          resCol[r] = String(+Number(st.raw[i]).toPrecision(8));
          stdCol[r] = String(+Number(st.std[i]).toPrecision(8));
        }
      });
    } else {
      while(numRows < st.xs.length){ columns.forEach(c => c.values.push('')); numRows++; }
      st.xs.forEach((x, i) => {
        fitCol[i] = String(+Number(f.predictFn(x)).toPrecision(8));
        resCol[i] = String(+Number(st.raw[i]).toPrecision(8));
        stdCol[i] = String(+Number(st.std[i]).toPrecision(8));
      });
    }
    [['FitYhat(' + (f.type || 'fit') + ')', fitCol], ['Resid(' + (f.type || 'fit') + ')', resCol], ['StdResid(' + (f.type || 'fit') + ')', stdCol]].forEach(d => {
      const idx = columns.length;
      columns.push({ name: colLetter(idx % 26) + (idx >= 26 ? Math.floor(idx / 26) : ''), longName: d[0], type: 'Y', values: d[1] });
    });
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Wrote Fitted Y, Residuals, and Standardized Residuals to worksheet.');
  }

  function wire(){
    const dock = document.getElementById('psResidDock');
    if(!dock || dock._psWired) return;
    dock._psWired = true;
    dock.querySelectorAll('.ps-rd-mode').forEach(b => {
      b.onclick = () => {
        viewMode = b.dataset.mode || 'raw';
        dock.querySelectorAll('.ps-rd-mode').forEach(x => x.classList.toggle('active', x === b));
        render(window._lastFit);
      };
    });
    const bs = document.getElementById('psResidToSheetBtn'); if(bs) bs.onclick = writeToSheet;
    const bp = document.getElementById('psResidPopBtn'); if(bp) bp.onclick = () => { const b = document.getElementById('showResidualsBtn'); if(b) b.click(); };
    const bc = document.getElementById('psResidCloseBtn'); if(bc) bc.onclick = () => hide(true);
    const bt = document.getElementById('psToggleResidDockBtn');
    if(bt) bt.onclick = () => {
      if(dock.style.display !== 'none') hide(true);
      else if(window._lastFit) show(window._lastFit);
      else setStatus('Run a Curve Fit, Trendline, NLFit Pro, or Multi-Peak Fit first.');
    };
    const cv = document.getElementById('psResidDockCv'), tip = document.getElementById('psResidTip');
    if(cv && tip){
      cv.addEventListener('mousemove', e => {
        const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        let best = null, bd = 14;
        lastPts.forEach(p => { const d = Math.hypot(p.px - mx, p.py - my); if(d < bd){ bd = d; best = p; } });
        if(!best){ tip.style.display = 'none'; return; }
        tip.style.display = 'block';
        tip.textContent = best.qq
          ? ('Q=' + best.x.toFixed(2) + ', z=' + best.y.toFixed(2))
          : ('X=' + Number(best.x).toPrecision(4) + '  r=' + Number(best.y).toPrecision(4) + '  r/σ=' + best.std.toFixed(2));
      });
      cv.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    }
    if(typeof ResizeObserver === 'function'){
      new ResizeObserver(() => render(window._lastFit)).observe(dock);
    }
    window.addEventListener('resize', () => render(window._lastFit));
    document.addEventListener('ps-theme-change', () => render(window._lastFit));
    if(typeof MutationObserver === 'function' && document.body){
      new MutationObserver(() => render(window._lastFit)).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
    }
  }
  setTimeout(wire, 40);
  window._psResidDock = {
    update, show, hide, render, syncAxis, writeToSheet,
    isOpen: () => { const d = document.getElementById('psResidDock'); return !!(d && d.style.display !== 'none'); },
    setMode: m => { viewMode = m || 'raw'; const d = document.getElementById('psResidDock'); if(d) d.querySelectorAll('.ps-rd-mode').forEach(x=>x.classList.toggle('active', x.dataset.mode===viewMode)); render(window._lastFit); }
  };
})();
document.getElementById('doFitBtn').onclick = runFit;
document.getElementById('aLinFit').onclick = ()=>{ document.getElementById('fitType').value='linear'; switchView('graph'); runFit(); };
document.getElementById('aPolyFit').onclick = ()=>{ document.getElementById('fitType').value='poly2'; switchView('graph'); runFit(); };

let residChart = null;
document.getElementById('showResidualsBtn').onclick = ()=>{
  const f = window._lastFit;
  if(!f){ setStatus('Run a fit first, then Show Residuals Plot.'); return; }
  const residuals = f.xs.map((x,i)=>f.ys[i]-f.predictFn(x));
  if(residChart){ residChart.destroy(); residChart = null; } // the modal body's innerHTML is about to be replaced, which would otherwise orphan this instance
  showStub('Residuals Plot', `<canvas id="residCanvas" width="440" height="280"></canvas>
    <p class="small" style="margin-top:8px;">Residual = actual − predicted. Points scattered randomly around zero (no pattern) indicate a good fit; a curve or funnel shape suggests the model doesn't fit well or variance isn't constant.</p>`);
  setTimeout(()=>{
    const canvas = document.getElementById('residCanvas');
    if(!canvas || !window.Chart) return;
    residChart = new Chart(canvas.getContext('2d'), {
      type:'scatter',
      data:{ datasets:[{ label:'Residuals', data: f.xs.map((x,i)=>({x, y:residuals[i]})), backgroundColor: currentColors()[0], pointRadius:4 }] },
      options:{ responsive:false, plugins:{legend:{display:false}},
        scales:{ x:{title:{display:true,text:'X'}}, y:{title:{display:true,text:'Residual'}} } },
      plugins:[{ id:'zeroLine', afterDraw(c){ const y0=c.scales.y.getPixelForValue(0); const {left,right}=c.chartArea;
        c.ctx.save(); c.ctx.strokeStyle='#88888888'; c.ctx.setLineDash([4,4]); c.ctx.beginPath(); c.ctx.moveTo(left,y0); c.ctx.lineTo(right,y0); c.ctx.stroke(); c.ctx.restore(); } }]
    });
  }, 50);
};

document.getElementById('fitType').addEventListener('change', ()=>{
  const v = document.getElementById('fitType').value;
  document.getElementById('customFitControls').style.display = v==='custom' ? 'flex' : 'none';
  if(v!=='custom') document.getElementById('fit3dPlotRow').style.display = 'none';
  updateZColRowVisibility();
  psSyncParamTableUI();
});
document.getElementById('customEqInput').addEventListener('input', ()=>{
  const eqStr = stripAssignment(document.getElementById('customEqInput').value).replace(/\^/g,'**');
  const params = detectParams(eqStr);
  document.getElementById('customEqParams').textContent = params.length ? ('Parameters detected: '+params.join(', ')) : 'Parameters detected: none';
  psSyncParamTableUI();
});
if(document.getElementById('fitFixed')){
  document.getElementById('fitFixed').addEventListener('input', ()=>psSyncParamTableUI());
}
if(document.getElementById('psAutoGuessBtn')){
  document.getElementById('psAutoGuessBtn').onclick = ()=>{
    psSyncParamTableUI(true);
    setStatus('Parameter initial guesses estimated from active X/Y data.');
  };
}
if(document.getElementById('psClearParamEditsBtn')){
  document.getElementById('psClearParamEditsBtn').onclick = ()=>{
    const fi = document.getElementById('fitFixed'); if(fi) fi.value = '';
    psSyncParamTableUI('reset');
    setStatus('Reset parameter start values, bounds, and fixed locks.');
  };
}
if(document.getElementById('psAnchorFitBoxBtn')){
  document.getElementById('psAnchorFitBoxBtn').onclick = ()=>{
    const f = window._lastFit;
    if(!f){ setStatus('Run a curve fit first, then anchor the result table onto the graph.'); return; }
    if(!chart || !chart.scales || !chart.scales.x || !chart.scales.y){ setStatus('Plot the graph first before anchoring a parameter box.'); return; }
    const txt = psFormatAnchorBoxText(f);
    const ann = psAddStatBox(txt, { fontSize: 10.5 });
    if(ann) setStatus('Anchored fit parameter table onto graph (drag to position, double-click to edit).');
  };
}
setTimeout(()=>{ try{ psSyncParamTableUI(); }catch(_){} }, 120);
document.getElementById('customDim').addEventListener('change', ()=>{
  document.getElementById('fit3dPlotRow').style.display = 'none';
  updateZColRowVisibility();
});

document.getElementById('stdEquationSelect').addEventListener('change', ()=>{
  const eq = document.getElementById('stdEquationSelect').value;
  if(!eq) return;
  document.getElementById('fitType').value = 'custom';
  document.getElementById('customFitControls').style.display = 'flex';
  document.getElementById('customDim').value = '2d';
  updateZColRowVisibility();
  document.getElementById('customEqInput').value = eq;
  document.getElementById('customEqInput').dispatchEvent(new Event('input'));
  document.getElementById('plotEqOnlyBtn').click();
  document.getElementById('stdEquationSelect').value = '';
});
document.getElementById('plotEqOnlyBtn').onclick = ()=>{
  const dim = document.getElementById('customDim').value;
  const eqRaw = document.getElementById('customEqInput').value.trim();
  if(!eqRaw){ setStatus('Enter an equation first.'); return; }
  const eqStr = stripAssignment(eqRaw).replace(/\^/g,'**');
  const params = detectParams(eqStr);
  let fn;
  try{ fn = compileEquation(eqStr, params, dim); } catch(err){ setStatus(err.message); return; }
  const paramVals = params.map(()=>1);
  if(dim==='2d'){
    const xCi = +document.getElementById('xColSelect').value;
    const xs = columns[xCi] ? numeric(columns[xCi].values) : [];
    const xr = xs.length ? [__psMin([...xs]), __psMax([...xs])] : [-10,10];
    const previewFn = xv => paramVals.length ? fn(...paramVals,xv) : fn(xv);
    const N = 300, pts = [];
    for(let i=0;i<=N;i++){ const xv = xr[0] + (xr[1]-xr[0])*i/N; let yv; try{ yv = previewFn(xv); }catch(e){ yv = NaN; } if(isFinite(yv)) pts.push({x:xv,y:yv}); }
    switchView('graph');
    document.getElementById('chartTypeSelect').value = 'line';
    show3D(false); destroyChart();
    const ctx = document.getElementById('mainChart').getContext('2d');
    chart = new Chart(ctx, {type:'line', data:{datasets:[{type:'line', label:'y = '+eqRaw, data:pts, borderColor:'#a4372f', pointRadius:0, fill:false, _isDynamicFit:true, _fitFn:previewFn, _fitN:300}]}, options:{responsive:true, maintainAspectRatio:false, scales:{x:{type:'linear'}}}});
    setStatus('Plotted equation preview'+(params.length?' with all parameters set to 1 — run Fit to estimate real values from data.':'.'));
  } else {
    const xCi = +document.getElementById('xColSelect').value;
    const yCiSel = getSelectedYCols()[0];
    const xs = columns[xCi] ? numeric(columns[xCi].values) : [];
    const ys = yCiSel!==undefined ? numeric(columns[yCiSel].values) : [];
    const xr = xs.length ? [__psMin([...xs]), __psMax([...xs])] : [-5,5];
    const yr = ys.length ? [__psMin([...ys]), __psMax([...ys])] : [-5,5];
    window._lastEquationOnly3D = { fn, params: paramVals, xRange:xr, yRange:yr,
      xLabel: columns[xCi]?columns[xCi].name:'X', yLabel: yCiSel!==undefined?columns[yCiSel].name:'Y', zLabel:'Z' };
    window._lastCustomFit3D = null;
    window._psSurfacePreferXYZ = false;
    document.getElementById('chartTypeSelect').value = 'surface3d';
    switchView('graph');
    plotGraph();
    setStatus('Plotted surface preview'+(params.length?' with all parameters set to 1 — run Fit for real parameter values.':'.'));
  }
};
document.getElementById('plotFit3dBtn').onclick = ()=>{
  if(!window._lastCustomFit3D){ setStatus('Run a 3D custom fit first.'); return; }
  window._psSurfacePreferXYZ = false;
  document.getElementById('chartTypeSelect').value = 'surface3d';
  switchView('graph');
  plotGraph();
};

function runSmooth(){
  const yCis = getSelectedYCols();
  const ci = yCis[0]; if(ci===undefined){ document.getElementById('sigOut').textContent='Select a Y column on the Graph tab.'; return; }
  const methodEl = document.getElementById('sigSmoothMethod');
  const method = methodEl ? methodEl.value : 'savgol';
  const w = Math.max(2, Math.min(99, parseInt(document.getElementById('smoothWindow').value, 10) || 5));
  const colVals = columns[ci].values.map(v=>parseFloat(v));
  const smByRow = new Array(colVals.length).fill('');
  const validRows = [], validY = [], validX = [];
  for(let i=0;i<colVals.length;i++){
    if(isFinite(colVals[i])){ validRows.push(i); validY.push(colVals[i]); validX.push(i); }
  }
  if(!validY.length){ document.getElementById('sigOut').textContent='No numeric values in selected Y column.'; return; }

  let usedLabel = method;
  let noiseRms = null;
  if(method === 'median'){
    const half = Math.floor(w/2);
    for(let i=0;i<colVals.length;i++){
      if(!isFinite(colVals[i])) continue;
      const winVals = [];
      for(let j=i-half;j<=i+half;j++){ if(j>=0 && j<colVals.length && isFinite(colVals[j])) winVals.push(colVals[j]); }
      winVals.sort((a,b)=>a-b);
      const mid = winVals.length >> 1;
      const mv = winVals.length % 2 ? winVals[mid] : 0.5*(winVals[mid-1]+winVals[mid]);
      smByRow[i] = mv.toFixed(4);
    }
    usedLabel = 'median';
  } else if(window.PS_SIGNAL_PRO && typeof PS_SIGNAL_PRO.smoothPro === 'function' && validY.length >= 4 && method !== 'movavg'){
    const res = PS_SIGNAL_PRO.smoothPro(validX, validY, { method, window: w });
    validRows.forEach((r, idx)=>{ smByRow[r] = Number(res.ySmoothed[idx]).toFixed(4); });
    noiseRms = res.noiseRms;
    usedLabel = res.method || method;
  } else {
    const half = Math.floor(w/2);
    for(let i=0;i<colVals.length;i++){
      if(!isFinite(colVals[i])) continue;
      let s=0, c=0;
      for(let j=i-half;j<=i+half;j++){ if(j>=0 && j<colVals.length && isFinite(colVals[j])){ s+=colVals[j]; c++; } }
      smByRow[i] = c ? (s/c).toFixed(4) : '';
    }
    usedLabel = 'movavg';
  }
  const shortTag = usedLabel==='savgol'?'SG':usedLabel==='gaussian'?'Gauss':usedLabel==='hampel'?'Hampel':usedLabel==='median'?'Med':'MA';
  const newCol = {name: generateUniqueColName(), longName: `${columns[ci].longName} (${shortTag}-${w})`, type:'Y', values: smByRow};
  snapshotState();
  columns.push(newCol);
  renderSheet();
  scheduleAutosave();
  const rmsNote = (noiseRms !== null && isFinite(noiseRms)) ? ` · Resid RMS=${noiseRms.toPrecision(3)}` : '';
  document.getElementById('sigOut').innerHTML = `<div class="ps-sig-kv"><span>Added <b>${psEsc(newCol.name)}</b>: ${psEsc(newCol.longName)}${rmsNote}</span></div>`;
  setStatus(`Smoothing (${shortTag}, w=${w}) complete — added column ${newCol.name}`);
}
document.getElementById('doSmoothBtn').onclick = runSmooth;
document.getElementById('aSmooth').onclick = ()=>{ switchView('sheet'); runSmooth(); };

function _psRadix2FFT(re, im){
  if(window.PS_SIGNAL_PRO && typeof PS_SIGNAL_PRO.fft === 'function'){
    PS_SIGNAL_PRO.fft(re, im, false);
    return;
  }
  const n = re.length;
  for(let i=1,j=0;i<n;i++){
    let b=n>>1; for(;j&b;b>>=1)j^=b; j^=b;
    if(i<j){ let t=re[i];re[i]=re[j];re[j]=t; t=im[i];im[i]=im[j];im[j]=t; }
  }
  for(let len=2;len<=n;len<<=1){
    const half=len>>1, ang=-2*Math.PI/len, wStepRe=Math.cos(ang), wStepIm=Math.sin(ang);
    for(let i=0;i<n;i+=len){
      let wRe=1, wIm=0;
      for(let j=0;j<half;j++){
        const i1=i+j, i2=i1+half;
        const tRe=re[i2]*wRe-im[i2]*wIm, tIm=re[i2]*wIm+im[i2]*wRe;
        re[i2]=re[i1]-tRe; im[i2]=im[i1]-tIm; re[i1]+=tRe; im[i1]+=tIm;
        const nw=wRe*wStepRe-wIm*wStepIm; wIm=wRe*wStepIm+wIm*wStepRe; wRe=nw;
      }
    }
  }
}
function dft(vals){
  const N = vals.length; if(!N) return [];
  let M = 1; while(M < N) M <<= 1;
  const re = new Float64Array(M), im = new Float64Array(M);
  for(let i=0;i<N;i++) re[i] = vals[i];
  _psRadix2FFT(re, im);
  const half = Math.max(1, M >> 1), mags = [];
  for(let k=0;k<half;k++) mags.push(Math.hypot(re[k], im[k]) / N);
  return mags;
}
function runFFT(){
  const yCis = getSelectedYCols();
  const ci = yCis[0]; if(ci===undefined){ document.getElementById('sigOut').textContent='Select a Y column on the Graph tab.'; return; }
  const xCi = (typeof getXColForY === 'function') ? getXColForY(ci) : +document.getElementById('xColSelect').value;
  const ysRaw = columns[ci].values, xsRaw = columns[xCi] ? columns[xCi].values : [];
  const xs = [], ys = [];
  for(let i=0;i<ysRaw.length;i++){
    const y = parseFloat(ysRaw[i]);
    if(!isFinite(y)) continue;
    const x = parseFloat(xsRaw[i]);
    ys.push(y);
    if(isFinite(x)) xs.push(x);
  }
  const N = Math.min(ys.length, 65536);
  if(N < 4){ document.getElementById('sigOut').textContent='Need at least 4 numeric samples for FFT.'; return; }
  const ySlice = ys.slice(0, N);

  let dt = 1, xUnitOk = false;
  if(xs.length === ys.length && xs.length >= 2){
    const diffs = [];
    for(let i=1;i<Math.min(xs.length, 4096);i++){ const d = xs[i]-xs[i-1]; if(isFinite(d) && d > 0) diffs.push(d); }
    if(diffs.length){
      diffs.sort((a,b)=>a-b);
      dt = diffs[diffs.length >> 1];
      xUnitOk = true;
    }
  }

  const dcRemEl = document.getElementById('sigFftDc');
  const winEl = document.getElementById('sigFftWin');
  const rmDc = dcRemEl ? dcRemEl.checked : true;
  const winType = winEl ? winEl.value : 'hann';
  const yMean = rmDc ? (ySlice.reduce((s,v)=>s+v,0)/N) : 0;

  let M = 1; while(M < N) M <<= 1;
  const re = new Float64Array(M), im = new Float64Array(M);
  let wSum = 0;
  for(let i=0;i<N;i++){
    let w = 1;
    const f = N > 1 ? i / (N - 1) : 0;
    if(winType === 'hann') w = 0.5 * (1 - Math.cos(2 * Math.PI * f));
    else if(winType === 'hamming') w = 0.54 - 0.46 * Math.cos(2 * Math.PI * f);
    else if(winType === 'blackman') w = 0.42 - 0.5 * Math.cos(2 * Math.PI * f) + 0.08 * Math.cos(4 * Math.PI * f);
    wSum += w;
    re[i] = (ySlice[i] - yMean) * w;
  }
  const scaleNorm = wSum > 0 ? wSum : N;
  _psRadix2FFT(re, im);

  const half = (M >> 1) + 1;
  const df = 1 / (M * dt);
  const freqs = [], mags = [];
  let peakK = 1, peakMag = -1;
  for(let k=0;k<half;k++){
    const rawMag = Math.hypot(re[k], im[k]) / scaleNorm;
    const amp = (k === 0 || k === M >> 1) ? rawMag : 2 * rawMag;
    const fq = k * df;
    freqs.push(fq);
    mags.push(amp);
    if(k > 0 && amp > peakMag){ peakMag = amp; peakK = k; }
  }

  const [fftNameX, fftNameY] = generateUniqueColNames(2);
  const newColX = {name: fftNameX, longName: xUnitOk ? 'Frequency' : 'Norm Freq (cyc/pt)', type:'X', values: freqs.map(v=>String(+v.toPrecision(8)))};
  const newColY = {name: fftNameY, longName: columns[ci].longName+' |FFT|', type:'Y', values: mags.map(v=>String(+v.toPrecision(8)))};
  snapshotState();
  columns.push(newColX, newColY);
  const xIdx = columns.length - 2, yIdx = columns.length - 1;
  window._psLastFftCols = { xIdx, yIdx, peakFreq: freqs[peakK] || 0, peakMag: Math.max(0, peakMag), df };
  const plotBtn = document.getElementById('doPlotFFTBtn');
  if(plotBtn) plotBtn.disabled = false;
  renderSheet();
  scheduleAutosave();
  const fPk = (freqs[peakK] || 0).toPrecision(4), mPk = Math.max(0, peakMag).toPrecision(4), dfStr = df.toPrecision(3);
  document.getElementById('sigOut').innerHTML =
    `<div class="ps-sig-kv"><span>Cols <b>${psEsc(newColX.name)}/${psEsc(newColY.name)}</b> (N=${N}→${M})</span><span>Δf=${dfStr}</span></div>`+
    `<div class="ps-sig-peaks">Peak f=<b>${fPk}</b>, |FFT|=<b>${mPk}</b> (${psEsc(winType)}${rmDc?', DC0':''})</div>`;
  setStatus(`FFT computed (${M}-pt ${winType}, f_peak=${fPk}) — click 📈 Plot to view spectrum.`);
}
document.getElementById('doFFTBtn').onclick = runFFT;
if(document.getElementById('doPlotFFTBtn')){
  document.getElementById('doPlotFFTBtn').onclick = ()=>{
    const info = window._psLastFftCols;
    if(!info || !columns[info.xIdx] || !columns[info.yIdx]) return runFFT();
    const xSel = document.getElementById('xColSelect');
    if(xSel) xSel.value = info.xIdx;
    document.querySelectorAll('.ycheck').forEach(cb=>{ cb.checked = (+cb.value === info.yIdx); });
    const ct = document.getElementById('chartTypeSelect');
    if(ct) ct.value = 'line';
    switchView('graph');
    plotGraph();
    setStatus(`Plotted FFT spectrum (${columns[info.yIdx].name} vs ${columns[info.xIdx].name}).`);
  };
}
if(document.getElementById('sigBaselineBtn')) document.getElementById('sigBaselineBtn').onclick = psBaselineDialog;
if(document.getElementById('sigPeakTableBtn')) document.getElementById('sigPeakTableBtn').onclick = psPeakTableDialog;
if(document.getElementById('psSigProBtn')) document.getElementById('psSigProBtn').onclick = ()=>{
  if(window.PS_SIGNAL_PRO && typeof PS_SIGNAL_PRO.open === 'function') PS_SIGNAL_PRO.open({ tab: 'filter' });
};
document.getElementById('aFFT').onclick = ()=>{ switchView('sheet'); runFFT(); };

// ---- Step 14: baseline subtraction + peak table (position, height, prominence, FWHM, area) ----
function psPoly(xs,ys,deg){
  const lo=__psMin([...xs]),sc=(__psMax([...xs])-lo)||1,m=deg+1,A=Array.from({length:m},()=>new Array(m+1).fill(0));
  xs.forEach((x,i)=>{const u=2*(x-lo)/sc-1,pw=[1];for(let k=1;k<2*m;k++)pw.push(pw[k-1]*u);
    for(let r=0;r<m;r++){for(let c=0;c<m;c++)A[r][c]+=pw[r+c];A[r][m]+=pw[r]*ys[i];}});
  for(let c=0;c<m;c++){let pv=c;for(let r=c+1;r<m;r++)if(Math.abs(A[r][c])>Math.abs(A[pv][c]))pv=r;[A[c],A[pv]]=[A[pv],A[c]];
    const d=A[c][c]||1e-12;for(let r=c+1;r<m;r++){const f=A[r][c]/d;for(let j=c;j<=m;j++)A[r][j]-=f*A[c][j];}}
  const co=new Array(m).fill(0);for(let r=m-1;r>=0;r--){let t=A[r][m];for(let c=r+1;c<m;c++)t-=A[r][c]*co[c];co[r]=t/(A[r][r]||1e-12);}
  return x=>{const u=2*(x-lo)/sc-1;let t=0,q=1;for(let k=0;k<m;k++){t+=co[k]*q;q*=u;}return t;};
}
function psBaseline(xs,ys,method,deg){
  const n=xs.length;
  if(method==='linear'){const k=Math.max(1,Math.round(n*0.05)),av=a=>a.reduce((s,v)=>s+v,0)/a.length;
    const x0=av(xs.slice(0,k)),y0=av(ys.slice(0,k)),x1=av(xs.slice(n-k)),y1=av(ys.slice(n-k)),sl=(y1-y0)/((x1-x0)||1);
    return xs.map(x=>y0+sl*(x-x0));}
  if(method==='rollmin'){const w=Math.max(3,Math.round(n/10));
    const mn=ys.map((_,i)=>{let m=Infinity;for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++)m=Math.min(m,ys[j]);return m;});
    return mn.map((_,i)=>{let t=0,c=0;for(let j=Math.max(0,i-w);j<=Math.min(n-1,i+w);j++){t+=mn[j];c++;}return t/c;});}
  let cur=ys.slice(),f=psPoly(xs,cur,deg);
  for(let it=0;it<100;it++){f=psPoly(xs,cur,deg);cur=cur.map((y,i)=>Math.min(y,f(xs[i])));}
  return xs.map(x=>f(x));
}
function psGetXY(){
  const xCi=+document.getElementById('xColSelect').value,ci=getSelectedYCols()[0];
  if(ci===undefined||!columns[xCi]) return null;
  const rows=[],xs=[],ys=[];
  for(let r=0;r<numRows;r++){const x=parseFloat(columns[xCi].values[r]),y=parseFloat(columns[ci].values[r]);if(isFinite(x)&&isFinite(y)){rows.push(r);xs.push(x);ys.push(y);}}
  return {xCi,ci,rows,xs,ys};
}
function psBaselineDialog(){
  showPrompt('Baseline Subtraction', `
    <label>Method<br><select class="num" style="width:100%" id="pBlMethod">
      <option value="modpoly">Iterative polynomial (best for peaks)</option>
      <option value="linear">Linear (through both ends)</option>
      <option value="rollmin">Rolling minimum</option></select></label><br><br>
    <label>Polynomial degree (iterative method)<br><input class="num" style="width:100%" id="pBlDeg" type="number" min="1" max="8" value="3"></label>
    <p class="mini">Uses the X column and first Y column chosen on the Graph tab. Adds two new columns: baseline and corrected (original is untouched).</p>`,
  ()=>{
    const d=psGetXY(); if(!d||d.xs.length<5){ showNotice('Baseline','Select an X column and a Y column with at least 5 numeric rows on the Graph tab.'); return; }
    const deg=Math.min(8,Math.max(1,+document.getElementById('pBlDeg').value||3));
    const bl=psBaseline(d.xs,d.ys,document.getElementById('pBlMethod').value,deg);
    const [nb,nc]=generateUniqueColNames(2),b=new Array(numRows).fill(''),c=new Array(numRows).fill('');
    d.rows.forEach((r,i)=>{b[r]=bl[i].toFixed(5);c[r]=(d.ys[i]-bl[i]).toFixed(5);});
    snapshotState();
    columns.push({name:nb,longName:columns[d.ci].longName+' (baseline)',type:'Y',values:b});
    columns.push({name:nc,longName:columns[d.ci].longName+' (baseline-corrected)',type:'Y',values:c});
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Baseline subtracted — added columns '+nb+' (baseline) and '+nc+' (corrected)');
  });
}
function psPeakTableDialog(){
  showPrompt('Peak Table',`<label>Minimum prominence (% of data range)<br><input class="num" style="width:100%" id="pPkProm" type="number" min="0.1" max="100" step="0.5" value="5"></label>`,()=>{
    const d=psGetXY(); if(!d||d.xs.length<5){ showNotice('Peak Table','Select an X column and a Y column with at least 5 numeric rows on the Graph tab.'); return; }
    const idx=d.xs.map((_,i)=>i).sort((a,b)=>d.xs[a]-d.xs[b]),x=idx.map(i=>d.xs[i]),y=idx.map(i=>d.ys[i]),n=x.length;
    const rng=(__psMax([...y])-__psMin([...y]))||1,thr=(+document.getElementById('pPkProm').value||5)/100*rng,out=[];
    for(let i=1;i<n-1;i++){ if(!(y[i]>y[i-1]&&y[i]>=y[i+1])) continue;
      let l=i,li=i,lm=y[i];while(l>0&&y[l-1]<=y[i]){l--;if(y[l]<lm){lm=y[l];li=l;}}
      let r=i,ri=i,rm=y[i];while(r<n-1&&y[r+1]<=y[i]){r++;if(y[r]<rm){rm=y[r];ri=r;}}
      const prom=y[i]-Math.max(lm,rm); if(prom<thr) continue;
      const half=y[i]-prom/2; let j=i;while(j>0&&y[j]>half)j--; let k=i;while(k<n-1&&y[k]>half)k++;
      const xl=(y[j]<=half&&j<i)?x[j]+(half-y[j])*(x[j+1]-x[j])/((y[j+1]-y[j])||1):x[0];
      const xr=(y[k]<=half&&k>i)?x[k-1]+(half-y[k-1])*(x[k]-x[k-1])/((y[k]-y[k-1])||1):x[n-1];
      let area=0;for(let q=li;q<ri;q++){const b0=y[li]+(y[ri]-y[li])*(x[q]-x[li])/((x[ri]-x[li])||1),b1=y[li]+(y[ri]-y[li])*(x[q+1]-x[li])/((x[ri]-x[li])||1);
        area+=0.5*((y[q]-b0)+(y[q+1]-b1))*(x[q+1]-x[q]);}
      out.push({x:x[i],h:y[i],prom,fw:xr-xl,area});}
    if(!out.length){ showNotice('Peak Table','No peaks found above the prominence threshold. Try a smaller value.'); return; }
    const f=v=>(+v).toPrecision(5);
    showNotice('Peak Table ('+out.length+' peaks)','<table style="border-collapse:collapse;font-size:12px"><tr><th>#</th><th>x</th><th>Height</th><th>Prom.</th><th>FWHM</th><th>Area</th></tr>'+
      out.slice(0,40).map((p,i)=>`<tr><td>${i+1}</td><td>${f(p.x)}</td><td>${f(p.h)}</td><td>${f(p.prom)}</td><td>${f(p.fw)}</td><td>${f(p.area)}</td></tr>`).join('')+'</table>');
    setStatus('Peak table: '+out.length+' peaks');
  });
}
function findPeaks(){
  const yCis = getSelectedYCols();
  const ci = yCis[0]; if(ci===undefined){ document.getElementById('sigOut').textContent='Select a Y column on the Graph tab.'; return; }
  const xCi = (typeof getXColForY === 'function') ? getXColForY(ci) : +document.getElementById('xColSelect').value;
  const colX = columns[xCi] ? columns[xCi].values : [];
  const colVals = columns[ci].values.map(v=>parseFloat(v));
  const finiteY = colVals.filter(isFinite);
  if(finiteY.length < 3){ document.getElementById('sigOut').textContent='Need at least 3 numeric values to detect peaks.'; return; }
  const span = (__psMax(finiteY) - __psMin(finiteY)) || 1;
  const promEl = document.getElementById('peakPromPct');
  const promPct = promEl ? Math.max(0, Math.min(95, parseFloat(promEl.value) || 0)) : 5;
  const minProm = (promPct / 100) * span;

  const rawPeaks = [];
  for(let r=1;r<colVals.length-1;r++){
    if(!isFinite(colVals[r-1]) || !isFinite(colVals[r]) || !isFinite(colVals[r+1])) continue;
    if(colVals[r]>colVals[r-1] && colVals[r]>=colVals[r+1] && (colVals[r]>colVals[r+1] || (r+2<colVals.length && colVals[r]>colVals[r+2]))){
      let minL = colVals[r];
      for(let l=r-1; l>=0 && isFinite(colVals[l]); l--){ minL = Math.min(minL, colVals[l]); if(colVals[l] > colVals[r]) break; }
      let minR = colVals[r];
      for(let k=r+1; k<colVals.length && isFinite(colVals[k]); k++){ minR = Math.min(minR, colVals[k]); if(colVals[k] > colVals[r]) break; }
      const prom = colVals[r] - Math.max(minL, minR);
      if(prom >= minProm){
        const xNum = parseFloat(colX[r]);
        rawPeaks.push({ row: r+1, x: isFinite(xNum) ? xNum : r+1, xRaw: colX[r], value: colVals[r], prom });
      }
    }
  }
  rawPeaks.sort((a,b)=>b.prom - a.prom || b.value - a.value);
  const fS = v => typeof v==='number'&&isFinite(v) ? String(+v.toPrecision(4)) : String(v);
  document.getElementById('sigOut').innerHTML = rawPeaks.length
    ? `<div class="ps-sig-kv"><span><b>${rawPeaks.length}</b> peak(s) (prom ≥ ${promPct}%)</span></div>`+
      `<div class="ps-sig-peaks">${rawPeaks.slice(0,6).map(p=>`x=${fS(p.x)}: ${fS(p.value)} (Δ${fS(p.prom)})`).join('<br>')}${rawPeaks.length>6?'<br>…':''}</div>`
    : `No peaks ≥ ${promPct}% prominence found (try lowering Prom%).`;

  const markEl = document.getElementById('sigMarkPeaks');
  if(markEl && markEl.checked && rawPeaks.length){
    snapshotState();
    graphAnnotations = graphAnnotations.filter(a => !a.psAutoPeak);
    const stamp = Date.now();
    rawPeaks.slice(0, 8).forEach((p, idx)=>{
      graphAnnotations.push({
        id: 'pk_' + stamp + '_' + idx,
        type: 'text',
        psAutoPeak: true,
        x: p.x,
        y: p.value,
        text: `▼ ${fS(p.x)}, ${fS(p.value)}`,
        color: '#b42318',
        box: true,
        bold: true,
        fontSize: 10.5
      });
    });
    renderAnnotationList();
    if(chart) chart.update();
    scheduleAutosave();
  }
  setStatus(`Peak analysis: ${rawPeaks.length} peak(s) ≥ ${promPct}% prominence`);
}
document.getElementById('doPeaksBtn').onclick = findPeaks;
document.getElementById('aPeakTable').onclick = psPeakTableDialog;
document.getElementById('aBaseline').onclick = psBaselineDialog;
document.getElementById('aPeaks').onclick = ()=>{ switchView('graph'); findPeaks(); };

document.getElementById('aTtest').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Two-sample t-Test', `
    <label>Column A<br><select class="num" style="width:100%" id="pColA">${opts}</select></label><br><br>
    <label>Column B<br><select class="num" style="width:100%" id="pColB">${opts}</select></label>
  `, ()=>{
    const a = numeric(columns[+document.getElementById('pColA').value].values);
    const b = numeric(columns[+document.getElementById('pColB').value].values);
    if(a.length<2 || b.length<2){ showNotice('t-Test', 'Both columns need at least 2 numeric values.'); return; }
    const ma=mean(a), mb=mean(b), sa=stdev(a), sb=stdev(b);
    const va=sa*sa/a.length, vb=sb*sb/b.length;
    const se = Math.sqrt(va+vb);
    const t = (ma-mb)/se;
    // Welch–Satterthwaite degrees of freedom (valid for unequal variances/sample sizes)
    const df = (va+vb)**2 / ( (va**2)/(a.length-1) + (vb**2)/(b.length-1) );
    const pTwoTailed = betai(df/2, 0.5, df/(df+t*t)); // two-tailed p-value via Student-t regularized incomplete beta
    showStub('t-Test result (Welch)', `<div class="statgrid">
      <div class="k">Mean A</div><div class="v">${ma.toFixed(4)}</div>
      <div class="k">Mean B</div><div class="v">${mb.toFixed(4)}</div>
      <div class="k">t-statistic</div><div class="v">${t.toFixed(4)}</div>
      <div class="k">df (Welch–Satterthwaite)</div><div class="v">${df.toFixed(2)}</div>
      <div class="k">p-value (two-tailed)</div><div class="v">${pTwoTailed.toFixed(5)}</div>
    </div><p class="small">Welch's t-test (does not assume equal variances). p-value computed from the regularized incomplete beta function, same engine as the ANOVA F-test below.</p>`);
  });
};
document.getElementById('aAnova').onclick = ()=>{
  const opts = columns.map((c,i)=>`<label style="display:block; padding:2px 0;"><input type="checkbox" class="anovaCol" value="${i}" ${c.type==='Y'?'checked':''}> ${psEsc(c.name)} — ${psEsc(c.longName)}</label>`).join('');
  showPrompt('One-Way ANOVA', `
    <p class="small">Select 2 or more numeric columns; each is treated as an independent group/sample.</p>
    <div style="max-height:200px; overflow:auto; border:1px solid var(--border); border-radius:5px; padding:6px;">${opts}</div>
  `, ()=>{
    const cis = [...document.querySelectorAll('.anovaCol:checked')].map(cb=>+cb.value);
    if(cis.length<2){ showNotice('One-Way ANOVA', 'Select at least 2 columns to compare.'); return; }
    const groups = cis.map(ci=>numeric(columns[ci].values));
    if(groups.some(g=>g.length<2)){ showNotice('One-Way ANOVA', 'Each selected column needs at least 2 numeric values.'); return; }
    const r = anovaOneWay(groups);
    const p = fDistPValue(r.F, r.dfBetween, r.dfWithin);
    showStub('One-Way ANOVA result', `<div class="statgrid">
      <div class="k">Groups (k)</div><div class="v">${r.k}</div>
      <div class="k">Total N</div><div class="v">${r.N}</div>
      <div class="k">SS between</div><div class="v">${r.ssBetween.toFixed(4)}</div>
      <div class="k">SS within</div><div class="v">${r.ssWithin.toFixed(4)}</div>
      <div class="k">df between</div><div class="v">${r.dfBetween}</div>
      <div class="k">df within</div><div class="v">${r.dfWithin}</div>
      <div class="k">MS between</div><div class="v">${r.msBetween.toFixed(4)}</div>
      <div class="k">MS within</div><div class="v">${r.msWithin.toFixed(4)}</div>
      <div class="k">F-statistic</div><div class="v">${r.F.toFixed(4)}</div>
      <div class="k">p-value</div><div class="v">${p.toFixed(5)}</div>
    </div>
    <p class="small">Groups compared: ${cis.map(ci=>psEsc(columns[ci].name)).join(', ')} (classic between/within sum-of-squares one-way ANOVA; p computed from the regularized incomplete beta function, no lookup table needed).</p>`);
  });
};
document.getElementById('aCorr').onclick = ()=>{
  const opts = columns.map((c,i)=>`<label style="display:block; padding:2px 0;"><input type="checkbox" class="corrCol" value="${i}" ${c.type==='Y'?'checked':''}> ${psEsc(c.name)} — ${psEsc(c.longName)}</label>`).join('');
  showPrompt('Correlation Matrix', `
    <p class="small">Select 2 or more numeric columns to compute pairwise Pearson correlation coefficients.</p>
    <div style="max-height:200px; overflow:auto; border:1px solid var(--border); border-radius:5px; padding:6px;">${opts}</div>
  `, ()=>{
    const cis = [...document.querySelectorAll('.corrCol:checked')].map(cb=>+cb.value);
    if(cis.length<2){ showNotice('Correlation Matrix', 'Select at least 2 columns.'); return; }
    // Pair values by actual row index for each column-pair (only rows where BOTH columns are numeric),
    // rather than independently filtering each column and truncating — which would silently pair up
    // values from different rows whenever the columns have gaps in different places.
    let html = '<table class="corrTable"><thead><tr><th></th>' + cis.map(ci=>`<th>${psEsc(columns[ci].name)}</th>`).join('') + '</tr></thead><tbody>';
    let anyPairTooShort = false;
    cis.forEach((ciRow,i)=>{
      html += `<tr><th>${psEsc(columns[ciRow].name)}</th>`;
      cis.forEach((ciCol,j)=>{
        let r;
        if(i===j){ r = 1; }
        else{
          const xs=[], ys=[];
          for(let row=0; row<numRows; row++){
            const xv = parseFloat(columns[ciRow].values[row]), yv = parseFloat(columns[ciCol].values[row]);
            if(!isNaN(xv) && !isNaN(yv)){ xs.push(xv); ys.push(yv); }
          }
          if(xs.length<2){ r = NaN; anyPairTooShort = true; }
          else r = pearsonR(xs, ys);
        }
        html += `<td class="${i===j?'diag':''}">${isNaN(r) ? '—' : r.toFixed(3)}</td>`;
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    showStub('Correlation Matrix (Pearson r)', html + `<p class="small" style="margin-top:8px;">Columns compared: ${cis.map(ci=>psEsc(columns[ci].name)).join(', ')}. Each pair uses only the rows where both columns have numeric data (counts can differ per pair if columns have gaps).${anyPairTooShort ? ' Pairs marked "—" had fewer than 2 shared numeric rows.' : ''}</p>`);
  });
};

document.getElementById('aOutliers').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Outlier Detection (IQR rule)', `
    <label>Column<br><select class="num" style="width:100%" id="pOutlierCol">${opts}</select></label>
    <p class="small">Flags values below Q1 − 1.5×IQR or above Q3 + 1.5×IQR.</p>
  `, ()=>{
    const ci = +document.getElementById('pOutlierCol').value;
    const vals = columns[ci].values.map(v=>parseFloat(v));
    const numOnly = vals.filter(v=>!isNaN(v));
    if(numOnly.length<4){ showNotice('Outlier Detection', `Column ${psEsc(columns[ci].name)} needs at least 4 numeric values to compute quartiles.`); return; }
    const q1 = quantile(numOnly,.25), q3 = quantile(numOnly,.75), iqr = q3-q1;
    const lo = q1-1.5*iqr, hi = q3+1.5*iqr;
    const flagged = [];
    vals.forEach((v,ri)=>{ if(!isNaN(v) && (v<lo || v>hi)) flagged.push({ri, v}); });
    snapshotState();
    window._excludedRowIndices = new Set(flagged.map(f=>f.ri));
    if(sheets[activeSheetIdx]) _psSyncSheetMeta(sheets[activeSheetIdx]);
    renderSheet();
    try{ computeStats(); }catch(_){}
    try{ if(window.PSX && PSX.stats71) PSX.stats71(); }catch(_){}
    if(chart) plotGraph();
    scheduleAutosave();
    const list = flagged.length
      ? flagged.slice(0,25).map(f=>`Row ${f.ri+1}: ${f.v}`).join('<br>') + (flagged.length>25?'<br>…':'')
      : 'No outliers found by the 1.5×IQR rule.';
    showStub('Outlier Detection result', `<div class="statgrid">
      <div class="k">Q1</div><div class="v">${q1.toFixed(4)}</div>
      <div class="k">Q3</div><div class="v">${q3.toFixed(4)}</div>
      <div class="k">IQR</div><div class="v">${iqr.toFixed(4)}</div>
      <div class="k">Lower bound</div><div class="v">${lo.toFixed(4)}</div>
      <div class="k">Upper bound</div><div class="v">${hi.toFixed(4)}</div>
      <div class="k">Flagged</div><div class="v">${flagged.length} of ${numOnly.length}</div>
    </div><p class="small" style="margin-top:8px;">${list}</p>
    <p class="small">${flagged.length ? 'Flagged rows are visually masked in red on the worksheet and excluded from plots, statistics, and curve fits. Use Data › Unmask All Rows or double-click a row number to unmask.' : ''}</p>`);
  });
};

document.getElementById('aAnova2').onclick = ()=>{
  const opts = columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName)}</option>`).join('');
  showPrompt('Two-Way ANOVA', `
    <p class="small">Requires a balanced design: equal replicate rows for every combination of Factor A × Factor B.</p>
    <label>Value column (numeric)<br><select class="num" style="width:100%" id="pAnv2Value">${opts}</select></label><br><br>
    <label>Factor A column (categorical)<br><select class="num" style="width:100%" id="pAnv2A">${opts}</select></label><br><br>
    <label>Factor B column (categorical)<br><select class="num" style="width:100%" id="pAnv2B">${opts}</select></label>
  `, ()=>{
    const valCi = +document.getElementById('pAnv2Value').value;
    const aCi = +document.getElementById('pAnv2A').value;
    const bCi = +document.getElementById('pAnv2B').value;
    const valueCol = columns[valCi].values.map(v=>parseFloat(v));
    const factorACol = columns[aCi].values;
    const factorBCol = columns[bCi].values;
    const r = anovaTwoWay(valueCol, factorACol, factorBCol);
    if(r.error){ showNotice('Two-Way ANOVA', r.error); return; }
    showStub('Two-Way ANOVA result', `<div class="statgrid">
      <div class="k">Levels A / B</div><div class="v">${r.a_} / ${r.b_}</div>
      <div class="k">Total N</div><div class="v">${r.N}</div>
      <div class="k">SS Factor A</div><div class="v">${r.ssA.toFixed(4)}</div>
      <div class="k">SS Factor B</div><div class="v">${r.ssB.toFixed(4)}</div>
      <div class="k">SS Interaction A×B</div><div class="v">${r.ssAB.toFixed(4)}</div>
      <div class="k">SS Error</div><div class="v">${r.ssError.toFixed(4)}</div>
      <div class="k">F (Factor A)</div><div class="v">${r.fA.toFixed(4)}</div>
      <div class="k">p (Factor A)</div><div class="v">${r.pA.toFixed(5)}</div>
      <div class="k">F (Factor B)</div><div class="v">${r.fB.toFixed(4)}</div>
      <div class="k">p (Factor B)</div><div class="v">${r.pB.toFixed(5)}</div>
      <div class="k">F (Interaction)</div><div class="v">${isNaN(r.fAB)?'—':r.fAB.toFixed(4)}</div>
      <div class="k">p (Interaction)</div><div class="v">${isNaN(r.pAB)?'—':r.pAB.toFixed(5)}</div>
    </div><p class="small">Value=${psEsc(columns[valCi].name)}, Factor A=${psEsc(columns[aCi].name)}, Factor B=${psEsc(columns[bCi].name)}.</p>`);
  });
};

document.getElementById('aSurvival').onclick = ()=>stubMsg('Survival Analysis (Kaplan–Meier, Cox regression)', 'a dedicated biostatistics engine.');
document.getElementById('aImage').onclick = ()=>stubMsg('Image Processing Suite', 'pixel-level buffer operations and filters best suited to a dedicated canvas/WebGL image module.');

document.getElementById('mScriptConsole').onclick = ()=>{
  psOpenRightPanelSec('scriptPanelSec', 'scriptIn');
};
document.getElementById('mMacroConsole').onclick = ()=>stubMsg('Legacy Macro Console', 'a proprietary vendor-specific macro/scripting runtime tied to a particular desktop application. Use the built-in <b>Script Console</b> (sandboxed JS) or the <b>Python Console</b> instead — both can read/write worksheet columns directly.');
document.getElementById('mUserFunctions').onclick = ()=>stubMsg('Native Compiler Integration', 'a C compiler toolchain embedded in the app.');
document.getElementById('mBatch').onclick = ()=>{
  const xCi = +document.getElementById('xColSelect').value || 0;
  document.querySelectorAll('.ycheck').forEach(cb=>cb.checked = columns[+cb.value].type==='Y');
  switchView('graph');
  document.getElementById('chartTypeSelect').value = 'line';
  plotGraph();
  setStatus('Batch plot: all Y columns vs X plotted together');
};

let batchGridCharts = [];
document.getElementById('mBatchGrid').onclick = ()=>{
  const xCi = +document.getElementById('xColSelect').value || 0;
  const yCis = columns.map((c,i)=>i).filter(i=>columns[i].type==='Y');
  if(!yCis.length || !columns[xCi]){ setStatus('Need an X column and at least one Y column for a small-multiples grid.'); return; }
  const cols = Math.min(3, yCis.length);
  const gridHtml = `<div id="batchGridWrap" style="display:grid; grid-template-columns:repeat(${cols}, 1fr); gap:10px; max-height:60vh; overflow:auto;">
    ${yCis.map((ci,i)=>`<div style="border:1px solid var(--border); border-radius:6px; padding:6px;">
      <div class="small" style="text-align:center; font-weight:600; margin-bottom:4px;">${psEsc(columns[ci].name)} — ${psEsc(columns[ci].longName)}</div>
      <canvas id="batchCanvas${i}" width="220" height="160"></canvas>
    </div>`).join('')}
  </div>`;
  batchGridCharts.forEach(c=>c.destroy()); // the modal body's innerHTML is about to be replaced, which would otherwise orphan all of these
  batchGridCharts = [];
  showStub('Batch Plot Grid — Small Multiples', gridHtml);
  setTimeout(()=>{
    const colors = currentColors();
    const xVals = columns[xCi].values.map(v=>parseFloat(v));
    yCis.forEach((ci,i)=>{
      const canvas = document.getElementById('batchCanvas'+i);
      if(!canvas || !window.Chart) return;
      const yVals = columns[ci].values.map(v=>parseFloat(v));
      const pts = xVals.map((x,ri)=>({x, y:yVals[ri]})).filter(p=>!isNaN(p.x)&&!isNaN(p.y));
      batchGridCharts.push(new Chart(canvas.getContext('2d'), {
        type:'line',
        data:{ datasets:[{ data: pts.sort((a,b)=>a.x-b.x), borderColor: colors[i%colors.length], backgroundColor:'transparent', pointRadius:0, borderWidth: parseFloat(document.getElementById('lineSizeSelect').value)||2 }] },
        options:{ responsive:false, plugins:{legend:{display:false}}, scales:{x:{type:'linear', ticks:{font:{size:8}}}, y:{ticks:{font:{size:8}}}} }
      }));
    });
  }, 50);
  setStatus(`Batch grid: ${yCis.length} small-multiple chart(s) plotted against ${psEsc(columns[xCi].name)}.`);
};

function _psFormatCellVal(v){
  if(v === null || v === undefined || v === '') return '';
  if(typeof v === 'number') return isFinite(v) ? String(v) : '';
  return String(v);
}
function _psWriteBackCols(entries, isFirstSnapshot){
  const changed = [];
  let snapped = !!isFirstSnapshot;
  const ensureSnap = ()=>{ if(!snapped){ snapshotState(); snapped = true; } };
  entries.forEach(([key, rawVals])=>{
    if(rawVals === null || rawVals === undefined) return;
    const vals = Array.isArray(rawVals) ? rawVals : (typeof rawVals[Symbol.iterator]==='function' ? Array.from(rawVals) : null);
    if(!vals) return;
    const cleanVals = vals.map(_psFormatCellVal);
    // Match by exact short name OR longName so repeated runs update in place rather than duplicating columns
    const existing = columns.find(c=>c.name===key) || columns.find(c=>c.longName===key);
    ensureSnap();
    if(existing){
      existing.values = cleanVals;
      if(cleanVals.length > numRows){
        numRows = cleanVals.length;
        columns.forEach(c=>{ while(c.values.length < numRows) c.values.push(''); });
      } else {
        while(existing.values.length < numRows) existing.values.push('');
      }
      changed.push(existing.name === key ? key : `${existing.name} (${key})`);
    } else {
      const colName = /^[A-Za-z_]\w{0,5}$/.test(key) && !columns.some(c=>c.name===key) ? key : generateUniqueColName();
      if(cleanVals.length > numRows){
        numRows = cleanVals.length;
        columns.forEach(c=>{ while(c.values.length < numRows) c.values.push(''); });
      } else {
        while(cleanVals.length < numRows) cleanVals.push('');
      }
      columns.push({ name: colName, longName: key, type: 'Y', values: cleanVals });
      changed.push(`${colName} (${key})`);
    }
  });
  if(changed.length){
    if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; }
    renderSheet();
    scheduleAutosave();
  }
  return changed;
}

function psRunUserScript(srcText){
  const src = String(srcText || '');
  const dataObj = {};
  const baselineJson = {};
  columns.forEach(c=>{
    const arr = c.type==='none' ? c.values.slice() : c.values.map(v=>{
      const s = String(v==null?'':v).trim();
      if(s==='') return NaN;
      const n = Number(s);
      return isFinite(n) ? n : s;
    });
    dataObj[c.name] = arr;
    baselineJson[c.name] = JSON.stringify(arr.map(x=>(typeof x==='number'&&isNaN(x))?null:x));
    // Also expose non-enumerable alias by longName so scripts can read data.Signal seamlessly
    if(c.longName && c.longName !== c.name && !(c.longName in dataObj)){
      Object.defineProperty(dataObj, c.longName, {
        configurable:true, enumerable:false,
        get: ()=>dataObj[c.name],
        set: v=>{ dataObj[c.name] = v; }
      });
    }
  });
  const logs = [];
  const consoleShim = { log:(...a)=>logs.push(a.map(v=>(typeof v==='object'&&v!==null)?JSON.stringify(v):String(v)).join(' ')), warn:(...a)=>logs.push('WARN: '+a.join(' ')), error:(...a)=>logs.push('ERR: '+a.join(' ')) };
  const findCol = nm => columns.find(c=>c.name===nm || c.longName===nm);
  const colStats = name=>{
    const c = findCol(name); if(!c) return null;
    const nums = numericUnmasked(c.values);
    return nums.length ? { n:nums.length, mean:mean(nums), sd:stdev(nums), min:__psMin(nums), max:__psMax(nums), median:median(nums) } : { n:0, mean:NaN, sd:NaN };
  };
  const sumFn = a => Array.isArray(a) ? a.filter(v=>typeof v==='number'&&isFinite(v)).reduce((s,v)=>s+v,0) : 0;
  const minFn = a => { const f=Array.isArray(a)?a.filter(v=>typeof v==='number'&&isFinite(v)):[]; return f.length?__psMin(f):NaN; };
  const maxFn = a => { const f=Array.isArray(a)?a.filter(v=>typeof v==='number'&&isFinite(v)):[]; return f.length?__psMax(f):NaN; };
  const meanFn = a => { const f=Array.isArray(a)?a.filter(v=>typeof v==='number'&&isFinite(v)):[]; return f.length?mean(f):NaN; };
  const sdFn = a => { const f=Array.isArray(a)?a.filter(v=>typeof v==='number'&&isFinite(v)):[]; return f.length?stdev(f):NaN; };
  const medFn = a => { const f=Array.isArray(a)?a.filter(v=>typeof v==='number'&&isFinite(v)):[]; return f.length?median(f):NaN; };
  const linspace = (a, b, n)=>{ const k=Math.max(2,parseInt(n,10)||10), out=[]; for(let i=0;i<k;i++) out.push(a+(b-a)*i/(k-1)); return out; };
  let apiPlotCalled = false;
  const _nums = a => Array.isArray(a) ? a.filter(v=>typeof v==='number'&&isFinite(v)) : [];
  const cumsumFn = a => { let s=0; return Array.isArray(a) ? a.map(v=>(typeof v==='number'&&isFinite(v))?(s+=v):NaN) : []; };
  const diffFn = a => { if(!Array.isArray(a)||a.length<2) return []; const o=[NaN]; for(let i=1;i<a.length;i++) o.push((typeof a[i]==='number'&&typeof a[i-1]==='number'&&isFinite(a[i])&&isFinite(a[i-1]))?(a[i]-a[i-1]):NaN); return o; };
  const zscoreFn = a => { const m=meanFn(a), s=sdFn(a)||1; return Array.isArray(a) ? a.map(v=>(typeof v==='number'&&isFinite(v))?(v-m)/s:NaN) : []; };
  const normalizeFn = a => { const lo=minFn(a), hi=maxFn(a), sp=(hi-lo)||1; return Array.isArray(a) ? a.map(v=>(typeof v==='number'&&isFinite(v))?(v-lo)/sp:NaN) : []; };
  const smoothFn = (a, w=5) => {
    if(!Array.isArray(a)) return [];
    const k=Math.max(1, parseInt(w,10)||5), half=k>>1;
    return a.map((v,i)=>{ if(typeof v!=='number'||!isFinite(v)) return NaN; let s=0,c=0; for(let j=i-half;j<=i+half;j++){ if(j>=0&&j<a.length&&typeof a[j]==='number'&&isFinite(a[j])){s+=a[j];c++;} } return c?s/c:NaN; });
  };
  const corrFn = (x, y) => {
    const xs=[], ys=[], n=Math.min((x||[]).length, (y||[]).length);
    for(let i=0;i<n;i++) if(typeof x[i]==='number'&&isFinite(x[i])&&typeof y[i]==='number'&&isFinite(y[i])){ xs.push(x[i]); ys.push(y[i]); }
    if(xs.length<2) return NaN;
    const mx=meanFn(xs), my=meanFn(ys);
    let num=0, sx=0, sy=0;
    for(let i=0;i<xs.length;i++){ const dx=xs[i]-mx, dy=ys[i]-my; num+=dx*dy; sx+=dx*dx; sy+=dy*dy; }
    return (sx>0&&sy>0) ? num/Math.sqrt(sx*sy) : NaN;
  };
  const polyfitFn = (x, y, deg=1) => {
    const xs=[], ys=[], n=Math.min((x||[]).length, (y||[]).length);
    for(let i=0;i<n;i++) if(typeof x[i]==='number'&&isFinite(x[i])&&typeof y[i]==='number'&&isFinite(y[i])){ xs.push(x[i]); ys.push(y[i]); }
    const d = Math.max(0, Math.min(8, parseInt(deg,10)||1)), m = d + 1;
    if(xs.length < m) return [];
    const lo = __psMin(xs), sc = (__psMax(xs) - lo) || 1;
    const u = xs.map(v => 2*(v - lo)/sc - 1);
    const A = Array.from({length:m}, () => new Array(m+1).fill(0));
    u.forEach((ui, idx)=>{
      const pw = [1]; for(let k=1;k<2*m;k++) pw.push(pw[k-1]*ui);
      for(let r=0;r<m;r++){ for(let c=0;c<m;c++) A[r][c]+=pw[r+c]; A[r][m]+=pw[r]*ys[idx]; }
    });
    for(let c=0;c<m;c++){
      let pv=c; for(let r=c+1;r<m;r++) if(Math.abs(A[r][c])>Math.abs(A[pv][c])) pv=r;
      [A[c],A[pv]]=[A[pv],A[c]];
      const diag=A[c][c]||1e-18;
      for(let k=c;k<=m;k++) A[c][k]/=diag;
      for(let r=0;r<m;r++) if(r!==c){ const f=A[r][c]; for(let k=c;k<=m;k++) A[r][k]-=f*A[c][k]; }
    }
    const cu = A.map(row=>row[m]);
    // Convert Chebyshev-like scaled u = (2/sc)*x + (-2*lo/sc - 1) back to descending power coeffs in original x
    const aScale = 2/sc, bShift = -2*lo/sc - 1;
    const out = new Array(m).fill(0);
    for(let k=0;k<m;k++){
      let poly = [cu[k]];
      for(let p=0;p<k;p++){
        const nxt = new Array(poly.length+1).fill(0);
        for(let t=0;t<poly.length;t++){ nxt[t] += poly[t]*bShift; nxt[t+1] += poly[t]*aScale; }
        poly = nxt;
      }
      for(let t=0;t<poly.length;t++) out[m-1-t] += poly[t];
    }
    return out;
  };
  const polyvalFn = (c, x) => {
    const evalOne = v => c.reduce((acc, coef)=>acc*v+coef, 0);
    return Array.isArray(x) ? x.map(v=>(typeof v==='number'&&isFinite(v))?evalOne(v):NaN) : evalOne(x);
  };
  const trapzFn = (y, x) => {
    if(!Array.isArray(y)) return 0;
    let area = 0;
    for(let i=1;i<y.length;i++){
      if(typeof y[i]!=='number'||typeof y[i-1]!=='number'||!isFinite(y[i])||!isFinite(y[i-1])) continue;
      const dx = (Array.isArray(x)&&typeof x[i]==='number'&&typeof x[i-1]==='number'&&isFinite(x[i])&&isFinite(x[i-1])) ? (x[i]-x[i-1]) : 1;
      area += 0.5 * (y[i] + y[i-1]) * dx;
    }
    return area;
  };
  const argmaxFn = a => { let bi=-1, bv=-Infinity; if(Array.isArray(a)) a.forEach((v,i)=>{ if(typeof v==='number'&&isFinite(v)&&v>bv){bv=v;bi=i;} }); return bi; };
  const argminFn = a => { let bi=-1, bv=Infinity; if(Array.isArray(a)) a.forEach((v,i)=>{ if(typeof v==='number'&&isFinite(v)&&v<bv){bv=v;bi=i;} }); return bi; };
  const clampFn = (v, lo, hi) => Array.isArray(v) ? v.map(x=>Math.min(hi,Math.max(lo,x))) : Math.min(hi,Math.max(lo,v));
  const arangeFn = (start, stop, step=1) => { if(stop===undefined){stop=start;start=0;} const o=[]; for(let x=start;step>0?x<stop-1e-12:x>stop+1e-12;x+=step) o.push(+x.toPrecision(12)); return o; };

  const api = {
    plot: ()=>{ apiPlotCalled=true; plotGraph(); },
    addColumn: (name, vals)=>{ _psWriteBackCols([[name, vals]], false); },
    getColumn: name=>{ const c=findCol(name); return c?c.values.slice():null; },
    cols: ()=>columns.map(c=>({ name:c.name, longName:c.longName, type:c.type, len:c.values.length })),
    cumsum:cumsumFn, diff:diffFn, zscore:zscoreFn, normalize:normalizeFn, smooth:smoothFn,
    corr:corrFn, polyfit:polyfitFn, polyval:polyvalFn, trapz:trapzFn, argmax:argmaxFn, argmin:argminFn, clamp:clampFn, arange:arangeFn
  };
  try{
    const wrappedSrc = `'use strict';\n${src}`;
    const fn = new Function(
      'data','stats','api','console','mod','sum','min','max','mean','sd','median','linspace',
      'cumsum','diff','zscore','normalize','smooth','corr','polyfit','polyval','trapz','argmax','argmin','clamp','arange',
      'window','document','globalThis','fetch','XMLHttpRequest','localStorage','sessionStorage',
      wrappedSrc
    );
    const result = fn(
      dataObj, colStats, api, consoleShim, (a,b)=>((a%b)+b)%b,
      sumFn, minFn, maxFn, meanFn, sdFn, medFn, linspace,
      cumsumFn, diffFn, zscoreFn, normalizeFn, smoothFn, corrFn, polyfitFn, polyvalFn, trapzFn, argmaxFn, argminFn, clampFn, arangeFn,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined
    );
    const toWrite = [];
    Object.keys(dataObj).forEach(key=>{
      const vals = dataObj[key];
      if(!Array.isArray(vals)) return;
      const serialized = JSON.stringify(vals.map(x=>(typeof x==='number'&&isNaN(x))?null:x));
      if(baselineJson[key] !== undefined && serialized === baselineJson[key]) return;
      toWrite.push([key, vals]);
    });
    const changedCols = toWrite.length ? _psWriteBackCols(toWrite, false) : [];
    if(changedCols.length && chart && !apiPlotCalled){ try{ plotGraph(); }catch(_){} }
    let outText = '';
    if(logs.length) outText += logs.join('\n');
    if(result !== undefined) outText += (outText?'\n':'') + 'Return value: ' + (typeof result==='object' && result!==null ? JSON.stringify(result) : result);
    if(changedCols.length) outText += (outText?'\n':'') + 'Updated worksheet column(s): ' + changedCols.join(', ');
    return { ok:true, output: outText || '(Ran cleanly — use console.log(...), return a value, or assign data.C = ...)', changedCols, result, logs };
  }catch(err){
    return { ok:false, error: err.message, output: 'Error: ' + err.message, changedCols: [] };
  }
}
window.psRunUserScript = psRunUserScript;

function _psInsertAtCursor(ta, text){
  if(!ta) return;
  const st = ta.selectionStart ?? ta.value.length, en = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0, st) + text + ta.value.slice(en);
  ta.selectionStart = ta.selectionEnd = st + text.length;
  ta.focus();
  ta.dispatchEvent(new Event('input'));
}
function _psRefreshScriptQuickBar(){
  const bar = document.getElementById('scriptQuickBar');
  if(!bar) return;
  const colChips = columns.slice(0, 4).map(c =>
    `<button type="button" class="ps-chip col" data-ins="data.${/^[A-Za-z_]\w*$/.test(c.name)?c.name:('['+JSON.stringify(c.name)+']')}" title="Column ${psEsc(c.longName||c.name)}">data.${psEsc(c.name)}</button>`
  ).join('');
  const fnChips = [
    ['polyfit()', 'polyfit(data.A, data.B, 2)'],
    ['trapz()', 'trapz(data.B, data.A)'],
    ['zscore()', 'zscore(data.B)'],
    ['diff()', 'diff(data.B)']
  ].map(([lbl, ins]) => `<button type="button" class="ps-chip" data-ins="${psEsc(ins)}">${psEsc(lbl)}</button>`).join('');
  bar.innerHTML = colChips + fnChips;
  bar.querySelectorAll('.ps-chip').forEach(btn=>{
    btn.onclick = ()=> _psInsertAtCursor(document.getElementById('scriptIn'), btn.dataset.ins || '');
  });
}
const _psScriptHist = (()=>{ try{ return JSON.parse(localStorage.getItem('ps_script_hist')||'[]'); }catch(_){ return []; } })();
function _psPushScriptHist(code){
  const t = String(code||'').trim(); if(!t) return;
  const idx = _psScriptHist.indexOf(t);
  if(idx >= 0) _psScriptHist.splice(idx, 1);
  _psScriptHist.unshift(t);
  if(_psScriptHist.length > 8) _psScriptHist.length = 8;
  try{ localStorage.setItem('ps_script_hist', JSON.stringify(_psScriptHist)); }catch(_){}
  const sel = document.getElementById('scriptHistSel');
  if(sel){
    sel.innerHTML = '<option value="">History…</option>' + _psScriptHist.map((s,i)=>`<option value="${i}">${psEsc(s.split(/\r?\n/)[0].slice(0,28))}</option>`).join('');
  }
}
document.getElementById('runScriptBtn').onclick = ()=>{
  const code = document.getElementById('scriptIn').value;
  const t0 = performance.now();
  const res = psRunUserScript(code);
  const ms = (performance.now() - t0).toFixed(1);
  document.getElementById('scriptOut').textContent = res.output;
  const meta = document.getElementById('scriptMeta');
  if(meta) meta.textContent = res.ok
    ? `✓ ${ms} ms${res.changedCols && res.changedCols.length ? ' · '+res.changedCols.length+' col(s)' : ''}`
    : `✕ Error (${ms} ms)`;
  if(res.ok){ _psPushScriptHist(code); _psRefreshScriptQuickBar(); }
};
if(document.getElementById('scriptIn')){
  const sIn = document.getElementById('scriptIn');
  try{ const saved = localStorage.getItem('ps_script_draft'); if(saved && !sIn.value) sIn.value = saved; }catch(_){}
  let _sdTimer = null;
  sIn.addEventListener('input', ()=>{ clearTimeout(_sdTimer); _sdTimer = setTimeout(()=>{ try{ localStorage.setItem('ps_script_draft', sIn.value); }catch(_){} }, 250); });
  sIn.addEventListener('keydown', e=>{
    if((e.ctrlKey||e.metaKey) && e.key==='Enter'){ e.preventDefault(); document.getElementById('runScriptBtn').click(); }
    else if(e.key==='Tab'){ e.preventDefault(); _psInsertAtCursor(sIn, '  '); }
  });
}
if(document.getElementById('clearScriptBtn')){
  document.getElementById('clearScriptBtn').onclick = ()=>{
    document.getElementById('scriptIn').value = '';
    document.getElementById('scriptOut').textContent = '';
    const m = document.getElementById('scriptMeta'); if(m) m.textContent = 'Cleared';
    try{ localStorage.removeItem('ps_script_draft'); }catch(_){}
  };
}
if(document.getElementById('scriptUndoBtn')) document.getElementById('scriptUndoBtn').onclick = ()=>{ doUndo(); _psRefreshScriptQuickBar(); };
if(document.getElementById('copyScriptOutBtn')) document.getElementById('copyScriptOutBtn').onclick = ()=>{
  const txt = document.getElementById('scriptOut').textContent || '';
  if(!txt) return setStatus('No script output to copy.');
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(()=>setStatus('Copied script output.')).catch(()=>{});
};
if(document.getElementById('openScriptProBtn')) document.getElementById('openScriptProBtn').onclick = ()=>{
  if(window.PS_SCRIPT_FORMULA_PRO && typeof PS_SCRIPT_FORMULA_PRO.open==='function') PS_SCRIPT_FORMULA_PRO.open({ tab:'console' });
};
if(document.getElementById('scriptHistSel')){
  const hSel = document.getElementById('scriptHistSel');
  if(_psScriptHist.length) hSel.innerHTML = '<option value="">History…</option>' + _psScriptHist.map((s,i)=>`<option value="${i}">${psEsc(s.split(/\r?\n/)[0].slice(0,28))}</option>`).join('');
  hSel.onchange = e=>{
    const idx = parseInt(e.target.value, 10);
    if(!isNaN(idx) && _psScriptHist[idx] !== undefined){
      document.getElementById('scriptIn').value = _psScriptHist[idx];
      document.getElementById('scriptIn').focus();
    }
    e.target.value = '';
  };
}
if(document.getElementById('scriptPresetSel')){
  document.getElementById('scriptPresetSel').onchange = e=>{
    const v = e.target.value; if(!v) return;
    const SNIP = {
      scale: "data.C = data.B.map(v => isNaN(v) ? '' : +(v * 2).toFixed(4));\nreturn stats('C');",
      stats: "const s = stats('B');\nconsole.log('B stats:', s);\nreturn s;",
      sin: "const x = linspace(0, 6.2832, 25);\ndata.A = x.map(v => +v.toFixed(4));\ndata.B = x.map(v => +Math.sin(v).toFixed(5));\napi.plot();",
      norm: "data.ZScore = zscore(data.B).map(v => isNaN(v) ? '' : +v.toFixed(4));\nreturn stats('ZScore');",
      polyfit: "const c = polyfit(data.A, data.B, 2);\nconst fit = polyval(c, data.A);\ndata.PolyFit = fit.map(v => isNaN(v) ? '' : +v.toFixed(4));\ndata.Resid = data.B.map((v,i) => isNaN(v) ? '' : +(v - fit[i]).toFixed(4));\nconsole.log('Coeffs (high→low):', c.map(x=>+x.toPrecision(4)));\nreturn { deg: 2, coeffs: c };",
      trapz: "const area = trapz(data.B, data.A);\ndata.CumSum = cumsum(data.B).map(v => isNaN(v) ? '' : +v.toFixed(4));\nconsole.log('Trapezoidal area:', area.toFixed(4));\nreturn area;",
      smoothDiff: "data.Smoothed = smooth(data.B, 5).map(v => isNaN(v) ? '' : +v.toFixed(4));\ndata.Diff = diff(data.B).map(v => isNaN(v) ? '' : +v.toFixed(4));\nreturn 'Added Smoothed & Diff';"
    };
    const sIn = document.getElementById('scriptIn');
    sIn.value = SNIP[v] || '';
    sIn.dispatchEvent(new Event('input'));
    e.target.value = '';
  };
}
_psRefreshScriptQuickBar();

// ---------- Python Console (Pyodide WASM when available + Built-in Offline Python-Lite Engine) ----------
let pyodideInstance = null;
let pyodideLoading = false;
let pyodideFailed = false;
const PYODIDE_ESM_SOURCES = [
  'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs',
  'https://unpkg.com/pyodide@0.26.4/pyodide.mjs'
];
function friendlyPyodideError(err){
  const msg = (err && (err.message || String(err))) || 'unknown error';
  if(/DataCloneError|could not be cloned/i.test(msg)){
    return 'Pyodide WASM blocked by iframe sandbox (using built-in Offline Python-Lite engine; open in browser tab for full Pyodide/pandas).';
  }
  if(/wasm|WebAssembly/i.test(msg)){
    return 'WebAssembly unavailable (' + msg + ') — using built-in Offline Python-Lite engine.';
  }
  return 'Pyodide CDN unreachable (' + msg + ') — using built-in Offline Python-Lite engine.';
}
function offerStandaloneOpen(){
  const statusEl = document.getElementById('pyStatus');
  if(!statusEl || document.getElementById('pyStandaloneBtn')) return;
  const btn = document.createElement('button');
  btn.className = 'btn'; btn.id = 'pyStandaloneBtn'; btn.textContent = '↗ Open Standalone (new tab)';
  btn.style.marginTop = '4px';
  btn.onclick = ()=>{
    const blob = new Blob([document.documentElement.outerHTML], {type:'text/html'});
    const url = URL.createObjectURL(blob);
    let w=null; try{ w=window.open(url, '_blank'); }catch(e){}
    if(!w) statusEl.textContent='Pop-up blocked — save and open this HTML file in your browser for external Pyodide WASM.';
  };
  statusEl.parentElement.insertBefore(btn, statusEl.nextSibling);
}
async function ensurePyodide(opts){
  opts = opts || {};
  if(pyodideInstance) return pyodideInstance;
  if(pyodideLoading) return null;
  if(opts.skipIfFailed && pyodideFailed) return null;
  if(typeof navigator!=='undefined' && navigator.onLine===false){
    pyodideFailed = true;
    const sEl = document.getElementById('pyStatus');
    if(sEl) sEl.textContent = 'Offline mode detected — running via built-in Offline Python-Lite engine.';
    return null;
  }
  pyodideLoading = true;
  const statusEl = document.getElementById('pyStatus');
  if(statusEl) statusEl.textContent = 'Loading Python runtime (Pyodide WASM)…';
  const existingBtn = document.getElementById('pyStandaloneBtn');
  if(existingBtn) existingBtn.remove();
  let lastErr = null;
  const timeoutMs = opts.timeoutMs || 15000;
  for(const src of PYODIDE_ESM_SOURCES){
    try{
      const loadP = (async()=>{
        const mod = await import(/* webpackIgnore: true */ src);
        const indexURL = src.slice(0, src.lastIndexOf('/')+1);
        return await mod.loadPyodide({ indexURL });
      })();
      const timerP = new Promise((_, rej)=>setTimeout(()=>rej(new Error('Pyodide CDN timed out')), timeoutMs));
      pyodideInstance = await Promise.race([loadP, timerP]);
      if(statusEl) statusEl.textContent = 'Pyodide WASM ready (`data` & optional `df` synced automatically).';
      const pb = document.getElementById('pyLoadPandasBtn'); if(pb) pb.disabled = false;
      pyodideLoading = false; pyodideFailed = false;
      return pyodideInstance;
    }catch(err){ lastErr = err; }
  }
  pyodideLoading = false;
  pyodideFailed = true;
  if(statusEl) statusEl.textContent = friendlyPyodideError(lastErr);
  offerStandaloneOpen();
  return null;
}
window.addEventListener('unhandledrejection', e=>{
  const msg = e && e.reason && (e.reason.message || String(e.reason));
  if(msg && /DataCloneError|could not be cloned/i.test(msg) && pyodideLoading){
    e.preventDefault();
    pyodideLoading = false; pyodideFailed = true;
    const statusEl = document.getElementById('pyStatus');
    if(statusEl){ statusEl.textContent = friendlyPyodideError(e.reason); offerStandaloneOpen(); }
  }
});

// Pure-JS Offline Python-Lite Engine (clean execution of data analytics Python snippets when Pyodide/CDN is unavailable)
function psRunPythonLite(srcText, dataSnapshot){
  const prints = [];
  const data = {};
  Object.keys(dataSnapshot).forEach(k=>{ data[k] = Array.isArray(dataSnapshot[k]) ? dataSnapshot[k].slice() : dataSnapshot[k]; });
  const _toNums = a => Array.from(a||[]).filter(x=>typeof x==='number'&&isFinite(x));
  const _mapU = (v, fn) => Array.isArray(v) ? v.map(x=>(typeof x==='number'&&isFinite(x))?fn(x):null) : fn(v);
  const _mapB = (a, b, fn) => {
    if(Array.isArray(a) && Array.isArray(b)) return a.map((v,i)=>(typeof v==='number'&&typeof b[i]==='number'&&isFinite(v)&&isFinite(b[i]))?fn(v,b[i]):null);
    if(Array.isArray(a)) return a.map(v=>(typeof v==='number'&&isFinite(v))?fn(v,b):null);
    if(Array.isArray(b)) return b.map(v=>(typeof v==='number'&&isFinite(v))?fn(a,v):null);
    return fn(a, b);
  };
  const numpyShim = {
    pi: Math.PI, e: Math.E, nan: NaN, inf: Infinity,
    array: a => Array.isArray(a) ? a.slice() : Array.from(a||[]),
    asarray: a => Array.isArray(a) ? a.slice() : Array.from(a||[]),
    zeros: n => new Array(Math.max(0, parseInt(n,10)||0)).fill(0),
    ones: n => new Array(Math.max(0, parseInt(n,10)||0)).fill(1),
    full: (n, v) => new Array(Math.max(0, parseInt(n,10)||0)).fill(v),
    linspace: (a, b, num=50) => { const k=Math.max(1,parseInt(num,10)||50); if(k===1) return [a]; const o=[]; for(let i=0;i<k;i++) o.push(a+(b-a)*i/(k-1)); return o; },
    arange: (start, stop, step=1) => { if(stop===undefined){stop=start;start=0;} const o=[]; for(let x=start;step>0?x<stop-1e-12:x>stop+1e-12;x+=step) o.push(+x.toPrecision(12)); return o; },
    mean: a => { const n=_toNums(a); return n.length ? n.reduce((s,v)=>s+v,0)/n.length : NaN; },
    median: a => { const s=_toNums(a).sort((p,q)=>p-q); if(!s.length) return NaN; const m=s.length>>1; return s.length%2?s[m]:0.5*(s[m-1]+s[m]); },
    std: (a, ddof=0) => { const n=_toNums(a); if(n.length<=ddof) return NaN; const m=n.reduce((s,v)=>s+v,0)/n.length; return Math.sqrt(n.reduce((s,v)=>s+(v-m)**2,0)/(n.length-ddof)); },
    var: (a, ddof=0) => { const n=_toNums(a); if(n.length<=ddof) return NaN; const m=n.reduce((s,v)=>s+v,0)/n.length; return n.reduce((s,v)=>s+(v-m)**2,0)/(n.length-ddof); },
    min: a => { const n=_toNums(a); return n.length?__psMin(n):NaN; },
    max: a => { const n=_toNums(a); return n.length?__psMax(n):NaN; },
    sum: a => _toNums(a).reduce((s,v)=>s+v,0),
    prod: a => _toNums(a).reduce((s,v)=>s*v,1),
    argmax: a => { let bi=-1,bv=-Infinity; Array.from(a||[]).forEach((v,i)=>{ if(typeof v==='number'&&isFinite(v)&&v>bv){bv=v;bi=i;} }); return bi; },
    argmin: a => { let bi=-1,bv=Infinity; Array.from(a||[]).forEach((v,i)=>{ if(typeof v==='number'&&isFinite(v)&&v<bv){bv=v;bi=i;} }); return bi; },
    diff: a => { const arr=Array.from(a||[]), o=[]; for(let i=1;i<arr.length;i++) o.push((typeof arr[i]==='number'&&typeof arr[i-1]==='number'&&isFinite(arr[i])&&isFinite(arr[i-1]))?(arr[i]-arr[i-1]):NaN); return o; },
    cumsum: a => { let s=0; return Array.from(a||[]).map(v=>(typeof v==='number'&&isFinite(v))?(s+=v):NaN); },
    gradient: (y, x) => {
      const ya=Array.from(y||[]), n=ya.length; if(n<2) return ya.slice();
      const xa=Array.isArray(x)?x:null, o=new Array(n);
      for(let i=0;i<n;i++){
        if(i===0) o[i]=(ya[1]-ya[0])/((xa?xa[1]-xa[0]:1)||1);
        else if(i===n-1) o[i]=(ya[n-1]-ya[n-2])/((xa?xa[n-1]-xa[n-2]:1)||1);
        else o[i]=(ya[i+1]-ya[i-1])/((xa?xa[i+1]-xa[i-1]:2)||1);
      }
      return o;
    },
    trapz: (y, x) => {
      const ya=Array.from(y||[]), xa=Array.isArray(x)?x:null;
      let s=0;
      for(let i=1;i<ya.length;i++){
        if(typeof ya[i]!=='number'||typeof ya[i-1]!=='number'||!isFinite(ya[i])||!isFinite(ya[i-1])) continue;
        const dx = xa ? (xa[i]-xa[i-1]) : 1;
        s += 0.5*(ya[i]+ya[i-1])*dx;
      }
      return s;
    },
    corrcoef: (x, y) => {
      const xs=[], ys=[], a=Array.from(x||[]), b=Array.from(y||[]), n=Math.min(a.length,b.length);
      for(let i=0;i<n;i++) if(typeof a[i]==='number'&&isFinite(a[i])&&typeof b[i]==='number'&&isFinite(b[i])){ xs.push(a[i]); ys.push(b[i]); }
      if(xs.length<2) return [[1,NaN],[NaN,1]];
      const mx=numpyShim.mean(xs), my=numpyShim.mean(ys);
      let num=0, sx=0, sy=0;
      for(let i=0;i<xs.length;i++){ const dx=xs[i]-mx, dy=ys[i]-my; num+=dx*dy; sx+=dx*dx; sy+=dy*dy; }
      const r = (sx>0&&sy>0) ? num/Math.sqrt(sx*sy) : NaN;
      return [[1, r], [r, 1]];
    },
    polyfit: (x, y, deg=1) => {
      const a=Array.from(x||[]), b=Array.from(y||[]), xs=[], ys=[];
      for(let i=0;i<Math.min(a.length,b.length);i++) if(typeof a[i]==='number'&&isFinite(a[i])&&typeof b[i]==='number'&&isFinite(b[i])){ xs.push(a[i]); ys.push(b[i]); }
      const d=Math.max(0,Math.min(8,parseInt(deg,10)||1)), m=d+1;
      if(xs.length<m) return [];
      const lo=__psMin(xs), sc=(__psMax(xs)-lo)||1, u=xs.map(v=>2*(v-lo)/sc-1);
      const A=Array.from({length:m},()=>new Array(m+1).fill(0));
      u.forEach((ui,idx)=>{ const pw=[1]; for(let k=1;k<2*m;k++) pw.push(pw[k-1]*ui); for(let r=0;r<m;r++){ for(let c=0;c<m;c++) A[r][c]+=pw[r+c]; A[r][m]+=pw[r]*ys[idx]; } });
      for(let c=0;c<m;c++){ let pv=c; for(let r=c+1;r<m;r++) if(Math.abs(A[r][c])>Math.abs(A[pv][c])) pv=r; [A[c],A[pv]]=[A[pv],A[c]]; const dg=A[c][c]||1e-18; for(let k=c;k<=m;k++) A[c][k]/=dg; for(let r=0;r<m;r++) if(r!==c){ const f=A[r][c]; for(let k=c;k<=m;k++) A[r][k]-=f*A[c][k]; } }
      const cu=A.map(r=>r[m]), aS=2/sc, bS=-2*lo/sc-1, out=new Array(m).fill(0);
      for(let k=0;k<m;k++){ let p=[cu[k]]; for(let t=0;t<k;t++){ const nx=new Array(p.length+1).fill(0); for(let j=0;j<p.length;j++){ nx[j]+=p[j]*bS; nx[j+1]+=p[j]*aS; } p=nx; } for(let j=0;j<p.length;j++) out[m-1-j]+=p[j]; }
      return out;
    },
    polyval: (p, x) => {
      const fn = v => Array.from(p||[]).reduce((acc,c)=>acc*v+c, 0);
      return Array.isArray(x) ? x.map(v=>(typeof v==='number'&&isFinite(v))?fn(v):null) : fn(x);
    },
    clip: (a, lo, hi) => _mapU(a, v => Math.min(hi, Math.max(lo, v))),
    sort: a => Array.from(a||[]).slice().sort((p,q)=>p-q),
    unique: a => Array.from(new Set(Array.from(a||[]))),
    concatenate: arrs => [].concat(...(arrs||[]).map(x=>Array.from(x||[]))),
    isnan: v => Array.isArray(v) ? v.map(x=>x==null||Number.isNaN(x)) : (v==null||Number.isNaN(v)),
    abs: v => _mapU(v, Math.abs),
    sqrt: v => _mapU(v, Math.sqrt),
    log: v => _mapU(v, Math.log),
    log10: v => _mapU(v, Math.log10),
    exp: v => _mapU(v, Math.exp),
    sin: v => _mapU(v, Math.sin),
    cos: v => _mapU(v, Math.cos),
    tan: v => _mapU(v, Math.tan),
    round: (v, d=0) => { const f=Math.pow(10,d); return _mapU(v, x=>Math.round(x*f)/f); },
    add: (a,b) => _mapB(a,b,(x,y)=>x+y),
    subtract: (a,b) => _mapB(a,b,(x,y)=>x-y),
    multiply: (a,b) => _mapB(a,b,(x,y)=>x*y),
    divide: (a,b) => _mapB(a,b,(x,y)=>x/y),
    power: (a,b) => _mapB(a,b,(x,y)=>Math.pow(x,y))
  };
  const __pyFmt = (val, spec) => {
    if(!spec) return (typeof val==='object'&&val!==null) ? JSON.stringify(val) : String(val);
    const comma = spec.includes(',');
    const m = spec.match(/([0-9]+)?(?:.([0-9]+))?([fFeEgGd%s])?$/);
    if(!m) return String(val);
    const width = m[1] ? parseInt(m[1], 10) : 0;
    const prec = m[2] !== undefined ? parseInt(m[2], 10) : null;
    const ty = m[3] || '';
    let out = '';
    const num = Number(val);
    if(ty==='f'||ty==='F') out = isFinite(num) ? num.toFixed(prec!==null?prec:6) : String(val);
    else if(ty==='e'||ty==='E') out = isFinite(num) ? num.toExponential(prec!==null?prec:6) : String(val);
    else if(ty==='g'||ty==='G') out = isFinite(num) ? num.toPrecision(prec!==null?prec:6) : String(val);
    else if(ty==='d') out = isFinite(num) ? String(Math.trunc(num)) : String(val);
    else if(ty==='%') out = isFinite(num) ? (num*100).toFixed(prec!==null?prec:2)+'%' : String(val);
    else out = String(val);
    if(comma && /^-?\d+(?:\.\d+)?$/.test(out)){
      const parts = out.split('.'); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); out = parts.join('.');
    }
    if(ty==='E'||ty==='G') out = out.toUpperCase();
    return width && out.length < width ? out.padStart(width, ' ') : out;
  };
  const env = {
    data,
    new_columns: {},
    True: true, False: false, None: null,
    math: Object.assign({}, Math, { pi: Math.PI, e: Math.E, inf: Infinity, nan: NaN, fabs: Math.abs }),
    numpy: numpyShim, np: numpyShim,
    __pyFmt,
    statistics: {
      mean: a=>{ const nums=a.filter(x=>typeof x==='number'&&isFinite(x)); return nums.reduce((s,v)=>s+v,0)/nums.length; },
      median: a=>{ const s=a.filter(x=>typeof x==='number'&&isFinite(x)).sort((p,q)=>p-q); const m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; },
      stdev: a=>{ const nums=a.filter(x=>typeof x==='number'&&isFinite(x)); const m=nums.reduce((s,v)=>s+v,0)/nums.length; return Math.sqrt(nums.reduce((s,v)=>s+(v-m)**2,0)/(nums.length-1)); },
      pstdev: a=>{ const nums=a.filter(x=>typeof x==='number'&&isFinite(x)); const m=nums.reduce((s,v)=>s+v,0)/nums.length; return Math.sqrt(nums.reduce((s,v)=>s+(v-m)**2,0)/nums.length); },
      variance: a=>{ const nums=a.filter(x=>typeof x==='number'&&isFinite(x)); const m=nums.reduce((s,v)=>s+v,0)/nums.length; return nums.reduce((s,v)=>s+(v-m)**2,0)/(nums.length-1); }
    },
    len: x=>Array.isArray(x)||typeof x==='string' ? x.length : (x&&typeof x==='object'?Object.keys(x).length:0),
    sum: a=>Array.from(a).filter(x=>typeof x==='number'&&isFinite(x)).reduce((s,v)=>s+v,0),
    min: a=>{ const f=Array.from(a).filter(x=>typeof x==='number'&&isFinite(x)); return f.length?__psMin(f):NaN; },
    max: a=>{ const f=Array.from(a).filter(x=>typeof x==='number'&&isFinite(x)); return f.length?__psMax(f):NaN; },
    any: a=>Array.from(a||[]).some(Boolean),
    all: a=>Array.from(a||[]).every(Boolean),
    pow: Math.pow,
    reversed: a=>Array.from(a||[]).slice().reverse(),
    abs: Math.abs, round: (x, d=0)=>{ const f=Math.pow(10,d); return Math.round(x*f)/f; },
    int: x=>parseInt(x, 10), float: x=>parseFloat(x), str: x=>String(x), bool: x=>Boolean(x),
    list: x=>Array.from(x),
    range: (...args)=>{ let a=0,b=0,st=1; if(args.length===1){b=args[0];} else if(args.length>=2){a=args[0];b=args[1];st=args[2]||1;} const o=[]; for(let i=a;st>0?i<b:i>b;i+=st) o.push(i); return o; },
    enumerate: a=>Array.from(a).map((v,i)=>[i,v]),
    zip: (a,b)=>{ const n=Math.min(a.length,b.length),o=[]; for(let i=0;i<n;i++) o.push([a[i],b[i]]); return o; },
    sorted: (a, rev)=>Array.from(a).slice().sort((p,q)=>rev?(q-p):(p-q)),
    isinstance: (v, t)=>{ if(Array.isArray(t)) return t.some(fn=>env.isinstance(v,fn)); if(t===env.int||t===env.float) return typeof v==='number'&&isFinite(v); if(t===env.str) return typeof v==='string'; if(t===env.bool) return typeof v==='boolean'; return false; },
    print: (...a)=>prints.push(a.map(v=>typeof v==='object'&&v!==null?JSON.stringify(v):String(v)).join(' '))
  };

  function stripComment(ln){
    let q=null;
    for(let i=0;i<ln.length;i++){
      const ch=ln[i];
      if(q){ if(ch==='\\'&&i+1<ln.length){i++;continue;} if(ch===q) q=null; }
      else{ if(ch==='"'||ch==="'") q=ch; else if(ch==='#') return ln.slice(0,i); }
    }
    return ln;
  }

  function _compileFString(content){
    const parts = [];
    let buf = '', k = 0;
    while(k < content.length){
      if(content[k] === '{' && content[k+1] === '{'){ buf += '{'; k += 2; continue; }
      if(content[k] === '}' && content[k+1] === '}'){ buf += '}'; k += 2; continue; }
      if(content[k] === '{'){
        if(buf){ parts.push(JSON.stringify(buf)); buf = ''; }
        let d = 1, p = k + 1, q = null;
        while(p < content.length && d > 0){
          const ch = content[p];
          if(q){ if(ch==='\\'&&p+1<content.length){p+=2;continue;} if(ch===q) q=null; }
          else { if(ch==='"'||ch==="'") q=ch; else if(ch==='{') d++; else if(ch==='}') d--; }
          if(d > 0) p++;
        }
        const inside = content.slice(k + 1, p);
        // Split expression and optional :fmt at top bracket/quote depth
        let cPos = -1, pd = 0, sd = 0, cd = 0, fq = null;
        for(let t=0;t<inside.length;t++){
          const c = inside[t];
          if(fq){ if(c==='\\'&&t+1<inside.length){t++;continue;} if(c===fq) fq=null; continue; }
          if(c==='"'||c==="'") fq=c;
          else if(c==='(') pd++; else if(c===')') pd--;
          else if(c==='[') sd++; else if(c===']') sd--;
          else if(c==='{') cd++; else if(c==='}') cd--;
          else if(c===':' && pd===0 && sd===0 && cd===0){ cPos=t; break; }
        }
        const eRaw = cPos >= 0 ? inside.slice(0, cPos) : inside;
        const fmt = cPos >= 0 ? inside.slice(cPos + 1).trim() : '';
        const eJs = translateExpr(eRaw);
        parts.push(`__pyFmt((${eJs}), ${JSON.stringify(fmt)})`);
        k = p + 1;
        continue;
      }
      buf += content[k++];
    }
    if(buf) parts.push(JSON.stringify(buf));
    return parts.length ? '(' + parts.join(' + ') + ')' : '""';
  }

  function translateExpr(expr){
    // Mask all Python string literals & f-strings cleanly
    const strs = [];
    let masked = '', si = 0, raw = String(expr).trim();
    while(si < raw.length){
      const ch = raw[si];
      if((ch==='f' || ch==='F') && (raw[si+1]==='"' || raw[si+1]==="'") && (si===0 || !/[A-Za-z0-9_]/.test(raw[si-1]))){
        const qc = raw[si+1], q3 = raw.slice(si+1, si+4), triple = (q3==='"""' || q3==="'''");
        let sj = si + 1 + (triple ? 3 : 1), braceDepth = 0, iq = null;
        while(sj < raw.length){
          const c = raw[sj];
          if(braceDepth > 0){
            if(iq){ if(c==='\\'&&sj+1<raw.length){sj+=2;continue;} if(c===iq) iq=null; sj++; continue; }
            if(c==='"'||c==="'"){ iq=c; sj++; continue; }
            if(c==='{'){ braceDepth++; sj++; continue; }
            if(c==='}'){ braceDepth--; sj++; continue; }
            sj++; continue;
          }
          if(!triple && c==='\\' && sj+1<raw.length){ sj+=2; continue; }
          if(c==='{' && raw[sj+1]==='{'){ sj+=2; continue; }
          if(c==='{'){ braceDepth++; sj++; continue; }
          if(triple){ if(raw.slice(sj,sj+3)===q3){ sj+=3; break; } sj++; }
          else { if(c===qc){ sj++; break; } sj++; }
        }
        const innerF = raw.slice(si + 1 + (triple ? 3 : 1), sj - (triple ? 3 : 1));
        const tok = `\uE000S${strs.length}\uE000`;
        strs.push(_compileFString(innerF));
        masked += tok;
        si = sj;
      } else if(ch==='"' || ch==="'"){
        const q3 = raw.slice(si, si+3);
        const triple = (q3==='"""' || q3==="'''");
        let sj = si + (triple ? 3 : 1);
        while(sj < raw.length){
          if(!triple && raw[sj]==='\\' && sj+1<raw.length){ sj+=2; continue; }
          if(triple){ if(raw.slice(sj,sj+3)===q3){ sj+=3; break; } sj++; }
          else { if(raw[sj]===ch){ sj++; break; } sj++; }
        }
        let lit = raw.slice(si, sj);
        if(triple) lit = JSON.stringify(lit.slice(3, -3));
        const tok = `\uE000S${strs.length}\uE000`;
        strs.push(lit);
        masked += tok;
        si = sj;
      } else { masked += ch; si++; }
    }

    function findMatch(s, openIdx, closeCh){
      let pr=0, sq=0, cu=0;
      for(let k=openIdx; k<s.length; k++){
        const c=s[k];
        if(c==='(') pr++; else if(c===')') pr--;
        else if(c==='[') sq++; else if(c===']') sq--;
        else if(c==='{') cu++; else if(c==='}') cu--;
        if(k>openIdx && pr===0 && sq===0 && cu===0 && c===closeCh) return k;
      }
      return -1;
    }
    function findDepth0Kw(s, kw, fromIdx){
      let pr=0, sq=0, cu=0;
      for(let k=fromIdx||0; k<s.length; k++){
        const c=s[k];
        if(pr===0 && sq===0 && cu===0){
          const prev = k>0 ? s[k-1] : '';
          if(!/[A-Za-z0-9_\uE000]/.test(prev) && s.slice(k, k+kw.length)===kw){
            const next = s[k+kw.length] || '';
            if(!/[A-Za-z0-9_]/.test(next)) return k;
          }
        }
        if(c==='(') pr++; else if(c===')') pr--;
        else if(c==='[') sq++; else if(c===']') sq--;
        else if(c==='{') cu++; else if(c==='}') cu--;
      }
      return -1;
    }
    function hasDepth0Comma(s){
      let pr=0, sq=0, cu=0;
      for(let k=0; k<s.length; k++){
        const c=s[k];
        if(pr===0 && sq===0 && cu===0 && c===',') return true;
        if(c==='(') pr++; else if(c===')') pr--;
        else if(c==='[') sq++; else if(c===']') sq--;
        else if(c==='{') cu++; else if(c==='}') cu--;
      }
      return false;
    }

    function convNonCallGroups(s){
      let out='', p=0;
      while(p<s.length){
        if(s[p]==='('){
          const q = findMatch(s, p, ')');
          if(q>p){
            const inner = convNonCallGroups(s.slice(p+1, q));
            const prevCh = p>0 ? s[p-1] : '';
            const isCall = /[A-Za-z0-9_\]\)]/.test(prevCh);
            if(findDepth0Kw(inner,'for',0)>=0 && findDepth0Kw(inner,'in',0)>=0 && !isCall){
              out += '[' + inner + ']';
            } else if(findDepth0Kw(inner,'for',0)>=0 && findDepth0Kw(inner,'in',0)>=0 && isCall && !hasDepth0Comma(inner)){
              // Single generator argument like sum(x*x for x in xs)
              out += '([' + inner + '])';
            } else if(!isCall && hasDepth0Comma(inner)){
              out += '[' + inner + ']';
            } else {
              out += '(' + inner + ')';
            }
            p = q+1; continue;
          }
        }
        out += s[p++];
      }
      return out;
    }

    function expandTernary(s){
      const ifPos = findDepth0Kw(s, 'if', 0);
      if(ifPos >= 0){
        const elsePos = findDepth0Kw(s, 'else', ifPos + 2);
        if(elsePos > ifPos){
          const thenJs = rewriteChunk(s.slice(0, ifPos));
          const condJs = rewriteChunk(s.slice(ifPos + 2, elsePos));
          const elseJs = rewriteChunk(s.slice(elsePos + 4));
          return `((${condJs})?(${thenJs}):(${elseJs}))`;
        }
      }
      return null;
    }

    function rewriteChunk(s){
      const t = s.trim();
      const tern = expandTernary(t);
      if(tern !== null) return tern;
      let out='', p=0;
      while(p<t.length){
        if(t[p]==='['){
          const q = findMatch(t, p, ']');
          if(q>p){
            const inner = t.slice(p+1, q);
            const forPos = findDepth0Kw(inner, 'for', 0);
            if(forPos >= 0){
              const bodyRaw = inner.slice(0, forPos);
              const rest = inner.slice(forPos + 3);
              const inPos = findDepth0Kw(rest, 'in', 0);
              if(inPos >= 0){
                const varRaw = rest.slice(0, inPos).trim().replace(/^\(|\)$/g, '').trim();
                const param = varRaw.includes(',') ? '[' + varRaw + ']' : varRaw;
                const afterIn = rest.slice(inPos + 2);
                let filterPos = -1, scan = 0;
                while(scan < afterIn.length){
                  const ip = findDepth0Kw(afterIn, 'if', scan);
                  if(ip < 0) break;
                  if(findDepth0Kw(afterIn, 'else', ip + 2) < 0){ filterPos = ip; break; }
                  scan = ip + 2;
                }
                const iterRaw = filterPos >= 0 ? afterIn.slice(0, filterPos) : afterIn;
                const condRaw = filterPos >= 0 ? afterIn.slice(filterPos + 2) : null;
                const bodyJs = rewriteChunk(bodyRaw);
                const iterJs = rewriteChunk(iterRaw);
                const condJs = condRaw ? rewriteChunk(condRaw) : null;
                out += `(Array.from(${iterJs})${condJs ? `.filter((${param})=>(${condJs}))` : ''}.map((${param})=>(${bodyJs})))`;
                p = q+1; continue;
              }
            }
            out += '[' + rewriteChunk(inner) + ']';
            p = q+1; continue;
          }
        }
        out += t[p++];
      }
      return out;
    }

    const step1 = convNonCallGroups(masked);
    const step2 = rewriteChunk(step1);
    const step3 = step2
      .replace(/\/\//g, '/')
      .replace(/\band\b/g, '&&')
      .replace(/\bor\b/g, '||')
      .replace(/\bnot(?![A-Za-z0-9_])/g, '!')
      .replace(/\bis\s+not(?![A-Za-z0-9_])/g, '!==')
      .replace(/\bis(?![A-Za-z0-9_])/g, '===');
    return step3.replace(/\uE000S(\d+)\uE000/g, (_, idx)=>strs[+idx]);
  }

  function evalExpr(expr, scope){
    const js = translateExpr(expr);
    const keys = Object.keys(scope), vals = keys.map(k=>scope[k]);
    return new Function(...keys, `'use strict'; return (${js});`)(...vals);
  }

  // Group multi-line expressions with unclosed (), [], {} into logical lines
  const physLines = String(srcText||'').replace(/\r\n/g,'\n').split('\n');
  const lines = [];
  for(let pi=0; pi<physLines.length; pi++){
    let cur = stripComment(physLines[pi]);
    if(!cur.trim()){ lines.push(''); continue; }
    const baseIndent = cur.match(/^\s*/)[0];
    let combined = cur.trimRight();
    const bracketBalance = s=>{
      let d=0, q=null;
      for(let k=0;k<s.length;k++){
        const c=s[k];
        if(q){ if(c==='\\'&&k+1<s.length){k++;continue;} if(c===q) q=null; }
        else{
          if(c==='"'||c==="'") q=c;
          else if(c==='('||c==='['||c==='{') d++;
          else if(c===')'||c===']'||c==='}') d--;
        }
      }
      return d;
    };
    while(bracketBalance(combined) > 0 && pi+1 < physLines.length){
      pi++;
      const nxt = stripComment(physLines[pi]).trim();
      if(nxt) combined += ' ' + nxt;
    }
    lines.push(baseIndent + combined.trimStart());
  }

  let i = 0, lastVal = undefined;
  const runBlock = (minIndent)=>{
    let prevIfTaken = false;
    while(i < lines.length){
      const raw = lines[i];
      if(!raw.trim()){ i++; continue; }
      const indent = raw.match(/^\s*/)[0].length;
      if(indent < minIndent) break;
      const line = raw.trim();
      if(/^(?:import|from)\s+(pandas|scipy|sklearn)\b/.test(line)){
        throw new Error('Offline Python+np does not bundle ' + line.split(/\s+/)[1] + ' — click ⬇ Pyodide when online.');
      }
      const mImp = line.match(/^import\s+(.+)$/);
      if(mImp){
        mImp[1].split(',').forEach(part=>{
          const m = part.trim().match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?$/);
          if(m && env[m[1]] !== undefined && m[2]) env[m[2]] = env[m[1]];
        });
        i++; continue;
      }
      const mFrom = line.match(/^from\s+([A-Za-z_]\w*)\s+import\s+(.+)$/);
      if(mFrom){
        const mod = env[mFrom[1]];
        if(mod && typeof mod === 'object'){
          const what = mFrom[2].trim();
          if(what === '*'){ Object.keys(mod).forEach(k=>{ env[k] = mod[k]; }); }
          else what.split(',').forEach(part=>{
            const m = part.trim().match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?$/);
            if(m && mod[m[1]] !== undefined) env[m[2] || m[1]] = mod[m[1]];
          });
        }
        i++; continue;
      }
      const mFor = line.match(/^for\s+(.+?)\s+in\s+(.+):$/);
      if(mFor){
        const iter = Array.from(evalExpr(mFor[2], env) || []);
        const targetNames = mFor[1].replace(/^\(|\)$/g,'').split(',').map(s=>s.trim()).filter(Boolean);
        i++;
        const startI = i;
        if(iter.length === 0){
          while(i < lines.length){ const r2=lines[i]; if(!r2.trim()){i++;continue;} if(r2.match(/^\s*/)[0].length<=indent) break; i++; }
        } else {
          let endI = startI;
          for(const item of iter){
            if(targetNames.length > 1 && Array.isArray(item)){
              targetNames.forEach((nm, ti)=>{ env[nm] = item[ti]; });
            } else {
              env[targetNames[0]] = item;
            }
            i = startI; runBlock(indent + 1); endI = i;
          }
          i = endI;
        }
        continue;
      }
      const mIf = line.match(/^if\s+(.+):$/);
      if(mIf){
        const cond = !!evalExpr(mIf[1], env);
        prevIfTaken = cond;
        i++;
        if(cond) runBlock(indent + 1);
        else { while(i<lines.length){ const r2=lines[i]; if(!r2.trim()){i++;continue;} if(r2.match(/^\s*/)[0].length<=indent) break; i++; } }
        continue;
      }
      const mElif = line.match(/^elif\s+(.+):$/);
      if(mElif){
        const cond = !prevIfTaken && !!evalExpr(mElif[1], env);
        if(cond) prevIfTaken = true;
        i++;
        if(cond) runBlock(indent + 1);
        else { while(i<lines.length){ const r2=lines[i]; if(!r2.trim()){i++;continue;} if(r2.match(/^\s*/)[0].length<=indent) break; i++; } }
        continue;
      }
      if(/^else\s*:$/.test(line)){
        const take = !prevIfTaken;
        prevIfTaken = false;
        i++;
        if(take) runBlock(indent + 1);
        else { while(i<lines.length){ const r2=lines[i]; if(!r2.trim()){i++;continue;} if(r2.match(/^\s*/)[0].length<=indent) break; i++; } }
        continue;
      }
      const mAssignSub = line.match(/^([A-Za-z_]\w*)\[([^\]]+)\]\s*(\+|-|\*|\/)?=\s*(.+)$/);
      if(mAssignSub){
        const target = env[mAssignSub[1]], key = evalExpr(mAssignSub[2], env), rhs = evalExpr(mAssignSub[4], env), op = mAssignSub[3];
        if(op==='+') target[key] += rhs; else if(op==='-') target[key] -= rhs;
        else if(op==='*') target[key] *= rhs; else if(op==='/') target[key] /= rhs;
        else target[key] = rhs;
        lastVal = undefined; i++; continue;
      }
      const mAssign = line.match(/^([A-Za-z_]\w*)\s*(\+|-|\*|\/)?=\s*(.+)$/);
      if(mAssign && !/^(==|!=|<=|>=)/.test(mAssign[3])){
        const nm = mAssign[1], op = mAssign[2], rhs = evalExpr(mAssign[3], env);
        if(op==='+') env[nm] += rhs; else if(op==='-') env[nm] -= rhs;
        else if(op==='*') env[nm] *= rhs; else if(op==='/') env[nm] /= rhs;
        else env[nm] = rhs;
        lastVal = undefined; i++; continue;
      }
      lastVal = evalExpr(line, env);
      i++;
    }
  };
  runBlock(0);
  return {
    prints: prints.join('\n'),
    result: env.result !== undefined ? env.result : lastVal,
    data,
    newColumns: env.new_columns || {}
  };
}
window.psRunPythonLite = psRunPythonLite;

async function psExecutePython(srcText){
  const src = String(srcText || '');
  const dataObj = {};
  const baseline = {};
  columns.forEach(c=>{
    const arr = c.type==='none' ? c.values.slice() : c.values.map(v=>{ const s=String(v==null?'':v).trim(); if(s==='') return null; const n=Number(s); return isFinite(n)?n:s; });
    dataObj[c.name] = arr;
    baseline[c.name] = JSON.stringify(arr);
  });

  const needsHeavyLib = /^\s*(?:import|from)\s+(?:pandas|scipy|sklearn)\b/m.test(src);
  const tStart = performance.now();
  let py = pyodideInstance;
  if(!py && !pyodideFailed && needsHeavyLib){
    py = await ensurePyodide({ skipIfFailed: true, timeoutMs: 18000 });
  }

  if(!py){
    try{
      const lite = psRunPythonLite(src, dataObj);
      const updates = [];
      Object.keys(lite.data).forEach(k=>{
        if(Array.isArray(lite.data[k]) && JSON.stringify(lite.data[k]) !== baseline[k]) updates.push([k, lite.data[k]]);
      });
      Object.entries(lite.newColumns || {}).forEach(([k, v])=>updates.push([k, v]));
      const changedCols = updates.length ? _psWriteBackCols(updates, false) : [];
      if(changedCols.length && chart){ try{ plotGraph(); }catch(_){} }
      let outText = '';
      if(lite.prints) outText += lite.prints;
      if(lite.result !== undefined) outText += (outText?'\n':'') + '>>> ' + (typeof lite.result==='object'&&lite.result!==null?JSON.stringify(lite.result):String(lite.result));
      if(changedCols.length) outText += (outText?'\n':'') + `Updated column(s): ${changedCols.join(', ')}`;
      return { ok:true, engine:'python-lite', elapsedMs: +(performance.now()-tStart).toFixed(1), changedCols, output: outText || '(Ran cleanly in Offline Python+np — use print(), result = ..., data["B"] = ..., or new_columns = {...})' };
    }catch(err){
      return { ok:false, engine:'python-lite', elapsedMs: +(performance.now()-tStart).toFixed(1), changedCols:[], output:'Error: ' + err.message };
    }
  }

  let newColsProxy = null, dataProxy = null;
  try{
    py.globals.set('__data_json__', JSON.stringify(dataObj));
    py.globals.set('__user_src__', src);
    const runner = `
import ast, json, sys, io
data = json.loads(__data_json__)
new_columns = {}
${pandasLoaded ? "import pandas\ndf = pandas.DataFrame(dict((k, pandas.Series(v)) for k, v in data.items()))" : ""}
_stdout = io.StringIO()
_old_stdout = sys.stdout
sys.stdout = _stdout
_last_val = None
try:
    _tree = ast.parse(__user_src__, mode='exec')
    if _tree.body and isinstance(_tree.body[-1], ast.Expr):
        _last_expr = ast.Expression(_tree.body.pop().value)
        exec(compile(_tree, '<python-console>', 'exec'), globals())
        _last_val = eval(compile(_last_expr, '<python-console>', 'eval'), globals())
    else:
        exec(compile(_tree, '<python-console>', 'exec'), globals())
finally:
    sys.stdout = _old_stdout
_captured = _stdout.getvalue()
if 'result' in globals() and result is not None:
    _result_repr = repr(result)
elif _last_val is not None:
    _result_repr = repr(_last_val)
else:
    _result_repr = None
`;
    await py.runPythonAsync(runner);
    const captured = py.globals.get('_captured');
    const resultRepr = py.globals.get('_result_repr');
    newColsProxy = py.globals.get('new_columns');
    dataProxy = py.globals.get('data');
    const newCols = newColsProxy && newColsProxy.toJs ? newColsProxy.toJs({ dict_converter: Object.fromEntries }) : (newColsProxy || {});
    const pyData = dataProxy && dataProxy.toJs ? dataProxy.toJs({ dict_converter: Object.fromEntries }) : (dataProxy || {});
    const updates = [];
    Object.entries(pyData).forEach(([k, v])=>{
      const arr = Array.isArray(v) ? v : (v && typeof v[Symbol.iterator]==='function' ? Array.from(v) : null);
      if(arr && JSON.stringify(arr.map(x=>typeof x==='number'&&!isFinite(x)?null:x)) !== baseline[k]){
        updates.push([k, arr]);
      }
    });
    Object.entries(newCols || {}).forEach(([k, v])=>updates.push([k, v]));
    const changedCols = updates.length ? _psWriteBackCols(updates, false) : [];
    if(changedCols.length && chart){ try{ plotGraph(); }catch(_){} }
    let outText = '';
    if(captured) outText += captured;
    if(resultRepr !== undefined && resultRepr !== null) outText += (outText?'\n':'') + '>>> ' + resultRepr;
    if(changedCols.length) outText += (outText?'\n':'') + `Updated column(s): ${changedCols.join(', ')}`;
    return { ok:true, engine:'pyodide', elapsedMs: +(performance.now()-tStart).toFixed(1), changedCols, output: outText || '(Ran cleanly — use print(), a trailing expression, data[col] = ..., or new_columns = {...})' };
  }catch(err){
    return { ok:false, engine:'pyodide', elapsedMs: +(performance.now()-tStart).toFixed(1), changedCols:[], output:'Error: ' + err.message };
  } finally {
    try{ if(newColsProxy && newColsProxy.destroy) newColsProxy.destroy(); }catch(_){}
    try{ if(dataProxy && dataProxy.destroy) dataProxy.destroy(); }catch(_){}
  }
}
window.psExecutePython = psExecutePython;

document.getElementById('pyLoadBtn').onclick = async ()=>{ pyodideFailed = false; await ensurePyodide({ timeoutMs: 25000 }); };
let pandasLoaded = false;
document.getElementById('pyLoadPandasBtn').onclick = async ()=>{
  pyodideFailed = false;
  const py = await ensurePyodide({ timeoutMs: 25000 });
  if(!py) return;
  const statusEl = document.getElementById('pyStatus');
  const btn = document.getElementById('pyLoadPandasBtn');
  btn.disabled = true;
  statusEl.textContent = 'Loading pandas (this can take a moment)…';
  try{
    await py.loadPackage('pandas');
    pandasLoaded = true;
    statusEl.textContent = 'Pyodide WASM ready with pandas — `df` built from worksheet columns.';
  }catch(err){
    statusEl.textContent = 'Failed to load pandas: ' + (err.message||err);
    btn.disabled = false;
  }
};
document.getElementById('mPythonConsole').onclick = ()=>{
  psOpenRightPanelSec('pythonPanelSec', 'pyIn');
};
function _psRefreshPyQuickBar(){
  const bar = document.getElementById('pyQuickBar');
  if(!bar) return;
  const colChips = columns.slice(0, 5).map(c =>
    `<button type="button" class="ps-chip col" data-ins="data[${JSON.stringify(c.name)}]" title="Column ${psEsc(c.longName||c.name)}">data['${psEsc(c.name)}']</button>`
  ).join('');
  const pyChips = [
    ['import np', 'import numpy as np\n'],
    ['np.polyfit', 'np.polyfit(data[\'A\'], data[\'B\'], 2)'],
    ['np.mean', 'np.mean(data[\'B\'])'],
    ['new_columns', 'new_columns = {\'Out\': }']
  ].map(([lbl, ins]) => `<button type="button" class="ps-chip" data-ins="${psEsc(ins)}">${psEsc(lbl)}</button>`).join('');
  bar.innerHTML = colChips + pyChips;
  bar.querySelectorAll('.ps-chip').forEach(btn=>{
    btn.onclick = ()=> _psInsertAtCursor(document.getElementById('pyIn'), btn.dataset.ins || '');
  });
}
const _psPyHist = (()=>{ try{ return JSON.parse(localStorage.getItem('ps_py_hist')||'[]'); }catch(_){ return []; } })();
function _psPushPyHist(code){
  const t = String(code||'').trim(); if(!t) return;
  const idx = _psPyHist.indexOf(t);
  if(idx >= 0) _psPyHist.splice(idx, 1);
  _psPyHist.unshift(t);
  if(_psPyHist.length > 8) _psPyHist.length = 8;
  try{ localStorage.setItem('ps_py_hist', JSON.stringify(_psPyHist)); }catch(_){}
  const sel = document.getElementById('pyHistSel');
  if(sel){
    sel.innerHTML = '<option value="">History…</option>' + _psPyHist.map((s,i)=>`<option value="${i}">${psEsc(s.split(/\r?\n/)[0].slice(0,26))}</option>`).join('');
  }
}
document.getElementById('pyRunBtn').onclick = async ()=>{
  const outEl = document.getElementById('pyOut');
  const code = document.getElementById('pyIn').value;
  outEl.textContent = 'Running Python…';
  const res = await psExecutePython(code);
  outEl.textContent = res.output;
  const badge = document.getElementById('pyEngineBadge');
  if(badge){
    badge.className = 'ps-eng-pill' + (res.engine === 'pyodide' ? ' wasm' : '');
    badge.textContent = res.engine === 'pyodide' ? '🐍 Pyodide WASM' : '⚡ Offline + np';
  }
  const meta = document.getElementById('pyMeta');
  if(meta){
    const msStr = res.elapsedMs !== undefined ? `${res.elapsedMs} ms` : '';
    meta.textContent = res.ok
      ? `✓ ${res.engine==='pyodide'?'Pyodide':'Offline+np'} · ${msStr}${res.changedCols&&res.changedCols.length?' · '+res.changedCols.length+' col(s)':''}`
      : `✕ Error (${msStr})`;
  }
  if(res.ok){ _psPushPyHist(code); _psRefreshPyQuickBar(); }
};
if(document.getElementById('pyIn')){
  const pIn = document.getElementById('pyIn');
  try{ const saved = localStorage.getItem('ps_py_draft'); if(saved && !pIn.value) pIn.value = saved; }catch(_){}
  let _pdTimer = null;
  pIn.addEventListener('input', ()=>{ clearTimeout(_pdTimer); _pdTimer = setTimeout(()=>{ try{ localStorage.setItem('ps_py_draft', pIn.value); }catch(_){} }, 250); });
  pIn.addEventListener('keydown', e=>{
    if((e.ctrlKey||e.metaKey) && e.key==='Enter'){ e.preventDefault(); document.getElementById('pyRunBtn').click(); }
    else if(e.key==='Tab'){ e.preventDefault(); _psInsertAtCursor(pIn, '    '); }
  });
}
if(document.getElementById('pyClearBtn')){
  document.getElementById('pyClearBtn').onclick = ()=>{
    document.getElementById('pyIn').value = '';
    document.getElementById('pyOut').textContent = '';
    const m = document.getElementById('pyMeta'); if(m) m.textContent = 'Cleared';
    try{ localStorage.removeItem('ps_py_draft'); }catch(_){}
  };
}
if(document.getElementById('pyUndoBtn')) document.getElementById('pyUndoBtn').onclick = ()=>{ doUndo(); _psRefreshPyQuickBar(); };
if(document.getElementById('pyCopyOutBtn')) document.getElementById('pyCopyOutBtn').onclick = ()=>{
  const txt = document.getElementById('pyOut').textContent || '';
  if(!txt) return setStatus('No Python output to copy.');
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(()=>setStatus('Copied Python output.')).catch(()=>{});
};
if(document.getElementById('pyHistSel')){
  const hSel = document.getElementById('pyHistSel');
  if(_psPyHist.length) hSel.innerHTML = '<option value="">History…</option>' + _psPyHist.map((s,i)=>`<option value="${i}">${psEsc(s.split(/\r?\n/)[0].slice(0,26))}</option>`).join('');
  hSel.onchange = e=>{
    const idx = parseInt(e.target.value, 10);
    if(!isNaN(idx) && _psPyHist[idx] !== undefined){
      document.getElementById('pyIn').value = _psPyHist[idx];
      document.getElementById('pyIn').focus();
    }
    e.target.value = '';
  };
}
if(document.getElementById('pyPresetSel')){
  document.getElementById('pyPresetSel').onchange = e=>{
    const v = e.target.value; if(!v) return;
    const SNIP = {
      npfit: "import numpy as np\nx = data['A']\ny = data['B']\nc = np.polyfit(x, y, 2)\nyhat = np.polyval(c, x)\nprint(f'Coeffs: {c}')\nnew_columns = {'NP_Fit': yhat}",
      npzscore: "import numpy as np\ny = data['B']\nmu = np.mean(y)\nsd = np.std(y, 1)\nprint(f'Mean={mu:.4f}, SD={sd:.4f}')\nnew_columns = {'Z_Score': [(v - mu) / sd for v in y if isinstance(v, (int, float))]}",
      npdiff: "import numpy as np\narea = np.trapz(data['B'], data['A'])\ngrad = np.gradient(data['B'], data['A'])\nprint(f'Integral={area:.4f}')\nnew_columns = {'dY_dX': grad}",
      mean: "import statistics\nvals = [x for x in data['B'] if isinstance(x, (int, float))]\nresult = {'mean': statistics.mean(vals), 'sd': statistics.stdev(vals)}",
      scale: "new_columns = {'Scaled_B': [round(x * 2, 4) for x in data['B'] if isinstance(x, (int, float))]}",
      mutate: "data['B'] = [round(x + 1.0, 4) if isinstance(x, (int, float)) else '' for x in data['B']]\nprint('Shifted column B by +1.0')",
      corr: "xs = data['A']\nys = data['B']\nmx = sum(xs)/len(xs)\nmy = sum(ys)/len(ys)\nprint('Mean A:', mx, 'Mean B:', my)\nsum([(x-mx)*(y-my) for x,y in zip(xs,ys)]) / ((sum([(x-mx)**2 for x in xs])*sum([(y-my)**2 for y in ys]))**0.5)"
    };
    const pIn = document.getElementById('pyIn');
    pIn.value = SNIP[v] || '';
    pIn.dispatchEvent(new Event('input'));
    e.target.value = '';
  };
}
_psRefreshPyQuickBar();
// Keep column chips synced whenever accordion opens or renderSheet rebuilds worksheet columns
const _psSecHeadS = document.querySelector('#scriptPanelSec > .head');
if(_psSecHeadS) _psSecHeadS.addEventListener('click', ()=> setTimeout(_psRefreshScriptQuickBar, 20));
const _psSecHeadP = document.querySelector('#pythonPanelSec > .head');
if(_psSecHeadP) _psSecHeadP.addEventListener('click', ()=> setTimeout(_psRefreshPyQuickBar, 20));
if(typeof renderSheet === 'function' && !window._psFourRenderWrapped){
  window._psFourRenderWrapped = true;
  const _origRS = renderSheet;
  renderSheet = function(...args){
    const ret = _origRS.apply(this, args);
    _psRefreshScriptQuickBar();
    _psRefreshPyQuickBar();
    return ret;
  };
}

document.getElementById('appBootstrap').onclick = ()=>{
  const yCis = getSelectedYCols(); const ci = yCis[0];
  if(ci===undefined){ stubMsg('Bootstrap Sampling', 'Select a Y column on the Graph tab first, then re-run this app.'); return; }
  const vals = numeric(columns[ci].values);
  if(vals.length===0){ stubMsg('Bootstrap Sampling', `Column ${psEsc(columns[ci].name)} has no numeric data to resample.`); return; }
  const B=1000; const means=[];
  for(let i=0;i<B;i++){
    let s=0;
    for(let j=0;j<vals.length;j++){ s += vals[Math.floor(Math.random()*vals.length)]; }
    means.push(s/vals.length);
  }
  const m = mean(means), sd = stdev(means);
  showStub('Bootstrap Sampling result', `<p>${B} resamples of column ${psEsc(columns[ci].name)} (n=${vals.length}):</p>
  <div class="statgrid"><div class="k">Bootstrap mean</div><div class="v">${m.toFixed(4)}</div>
  <div class="k">Bootstrap SE</div><div class="v">${sd.toFixed(4)}</div>
  <div class="k">95% CI</div><div class="v">[${quantile(means,.025).toFixed(3)}, ${quantile(means,.975).toFixed(3)}]</div></div>`);
};
document.getElementById('appGardner').onclick = ()=>stubMsg('Gardner–Altman Plot', 'a paired-axis estimation-statistics chart type — a nice roadmap addition, layered on top of the existing scatter/box engine.');
document.getElementById('appSteel').onclick = ()=>stubMsg('Steel–Dwass Test', 'a nonparametric multi-group statistics engine.');
document.getElementById('appPulse').onclick = ()=>stubMsg('Pulse Fit', 'specialized peak-shape fitting models for pulse/spectroscopy data.');

document.getElementById('darkBtn').onclick = ()=>{
  if(window.PSX && PSX.theme && typeof PSX.theme.cycle==='function'){ PSX.theme.cycle(); return; }
  const body = document.body;
  const isDark = body.getAttribute('data-theme')==='dark';
  body.setAttribute('data-theme', isDark?'light':'dark');
  document.getElementById('darkBtn').textContent = isDark ? '☀' : '🌙';
  if(chart) plotGraph();
  if(mini3d && mini3d.scene) mini3d.render();
  const mc = document.getElementById('mainChart');
  if(mc && mc._isContour) renderContour();
};

const LANGS = {
  EN:{file:'File'},
};
let langIdx = 0;
const langCycle = ['EN','ES','FR','DE'];
document.getElementById('langBtn').onclick = ()=>{
  langIdx = (langIdx+1)%langCycle.length;
  document.getElementById('langBtn').textContent = langCycle[langIdx];
  setStatus(langCycle[langIdx]==='EN' ? 'Language: English' : 'Full translation not wired up in this demo — UI stays in English, label reflects selection.');
};

buildGraphTypeUI();
renderSheet();
renderSheetTabs();
renderAnnotationList();
renderNamedRangeList();
renderGraphTabs();
updateUndoRedoUI();
document.getElementById('chartTypeSelect').value = 'line';
plotGraph();
setStatus('Loaded sample dataset. Tip: paste tab-separated data straight into the grid, add worksheets with the ＋ next to Book1, and save your project via File ▸ Save Project.');

// Offer to restore a prior autosaved session, if one exists.
// Autosave is held back (window.__psRestorePending) until the person answers, so the freshly
// loaded sample dataset can never overwrite the saved project while the dialog is open.
function psHasProjectContent(obj){
  if(!obj || typeof obj !== 'object') return false;
  if(obj.notes && String(obj.notes).trim()) return true;
  if(Array.isArray(obj.reports) && obj.reports.length > 0) return true;
  if(obj.namedRanges && typeof obj.namedRanges === 'object' && Object.keys(obj.namedRanges).length > 0) return true;
  if(Array.isArray(obj.graphs) && (obj.graphs.length > 1 || (obj.graphs[0] && Array.isArray(obj.graphs[0].annotations) && obj.graphs[0].annotations.length > 0))) return true;
  const shs = Array.isArray(obj.sheets) ? obj.sheets : [];
  if(shs.length > 1) return true;
  for(const sh of shs){
    if(!sh) continue;
    if(sh.isMatrix) return true;
    const cols = Array.isArray(sh.columns) ? sh.columns : [];
    for(const c of cols){
      if(!c) continue;
      if(c.fx && String(c.fx).trim()) return true;
      if(c.units && String(c.units).trim()) return true;
      if(c.comments && String(c.comments).trim()) return true;
      if(Array.isArray(c.values) && c.values.some(v => v !== '' && v !== null && v !== undefined && String(v).trim() !== '')) return true;
    }
  }
  return false;
}
function psLoadSampleDataset(){
  snapshotState();
  window._psUserLoadedSample = true;
  sampleData();
  if(sheets[activeSheetIdx]){
    sheets[activeSheetIdx].columns = columns;
    sheets[activeSheetIdx].numRows = numRows;
    delete sheets[activeSheetIdx].isMatrix;
  }
  const g = graphs[activeGraphIdx];
  if(g){
    g.title = 'Gaussian Peak & Time Series Sample';
    const ct = document.getElementById('chartTitle');
    if(ct) ct.value = g.title;
  }
  try{ if(typeof renderSheet==='function') renderSheet(); }catch(_){}
  try{ if(typeof refreshColumnSelectors==='function') refreshColumnSelectors(); }catch(_){}
  try{ if(window.PSX && typeof PSX.stats71==='function') PSX.stats71(); }catch(_){}
  try{ if(typeof plotGraph==='function') plotGraph(); }catch(_){}
  try{ if(typeof scheduleAutosave==='function') scheduleAutosave(); }catch(_){}
  setStatus('Loaded built-in sample dataset (Time, Signal 1, Signal 2, Category).');
}
window.psHasProjectContent = psHasProjectContent;
window.psLoadSampleDataset = psLoadSampleDataset;

(async ()=>{
  const release = ()=>{ window.__psRestorePending = false; };
  try{
    const saved = await storeGet('autosave:project', false);
    if(!saved){ release(); return; }
    // Nothing worth restoring if the saved project has no real user content or matches current state.
    try{
      const parsedSaved = JSON.parse(saved);
      if(!psHasProjectContent(parsedSaved) || saved === JSON.stringify(serializeProject())){ release(); return; }
    }catch(e){ release(); return; }
    let when='a previous session', metaT=Date.now();
    try{ const m=JSON.parse(await storeGet('autosave:meta', false)); if(m&&m.t){ metaT=m.t; when=new Date(m.t).toLocaleString()+' ('+m.sheets+' sheet'+(m.sheets===1?'':'s')+', '+(m.bytes/1024).toFixed(0)+' KB)'; } }catch(e){}
    /* The Mac app reopens the last project by itself. If the previous automatic restore never finished, ask instead, so a bad project can't lock the app. */
    if(/[?&]psapp=mac/.test(location.search)){
      let unfinished = true;
      try{ unfinished = localStorage.getItem('ps_restoring') === '1'; localStorage.setItem('ps_restoring', '1'); }catch(e){}
      if(!unfinished){
        try{
          restoreProjectFromObject(JSON.parse(saved));
          undoStack = []; redoStack = []; updateUndoRedoUI();
          setStatus('Reopened your last project ('+when+').');
        }catch(e){ await storeSet('history:'+metaT, saved, false); setStatus('Could not reopen the last project. It is kept under File ▸ Recover / Version History.'); }
        try{ localStorage.removeItem('ps_restoring'); }catch(e){}
        release();
        return;
      }
      try{ localStorage.removeItem('ps_restoring'); }catch(e){}
    }
    const cm = document.getElementById('confirmModal');
    let decided = false, restored = false;
    const finish = ()=>{
      if(decided) return; decided = true; obs.disconnect();
      if(!restored){ // Cancel / Esc / ✕: keep the old project recoverable before autosave starts again
        storeSet('history:'+metaT, saved, false).catch(()=>{});
        setStatus('Kept current sample dataset. Your previous autosave is under File ▸ Recover / Version History.');
      }
      release();
    };
    // Any way of closing the dialog (Cancel, ✕, Esc, backdrop) counts as "don't restore".
    const obs = new MutationObserver(()=>{ if(!cm.classList.contains('show')) finish(); });
    obs.observe(cm, {attributes:true, attributeFilter:['class']});
    showConfirm('Restore autosaved session?', 'PlotStudio found an autosaved project from '+when+'. Restore it? (Choosing Cancel keeps the current sample dataset. Older versions are under File ▸ Recover / Version History.)', ()=>{
      restored = true; decided = true; try{ obs.disconnect(); }catch(e){}
      release();
      setStatus('Restoring autosaved session…');
      // Let the dialog disappear instantly; do the heavy sheet/graph rebuild on the next frame.
      requestAnimationFrame(()=>setTimeout(()=>{
        try{
          restoreProjectFromObject(JSON.parse(saved));
          undoStack = []; redoStack = []; updateUndoRedoUI();
          setStatus('Restored autosaved session.');
        }catch(e){ setStatus('Could not parse the autosaved session.'); }
      }, 0));
    }, ()=>finish());
  }catch(e){ release(); /* no autosave available */ }
})();

window.addEventListener('beforeunload', (e) => {
  if (undoStack.length > 0) {
    e.preventDefault();
    e.returnValue = '';
  }
});

/* ---- F(x) rows + bottom toolbar (moved inside init so it can see columns/renderSheet) ---- */
(function(){
  const msg=t=>{const m=document.getElementById('statMsg'); if(m) m.textContent=t;};
  /* editable Units / Comments / F(x)= header rows */
  function applyFx(ci,expr){
    try{ msg(psfApply(expr,ci)); }catch(e){ msg('F(x)= error: '+e.message); }
  }
  /* ---- Unit auto-detect v2: Long Name -> suggested units (live while typing, 500+ units, ~110 quantity types) ---- */
  const UDB=[
  'time,duration,period,elapsed,lifetime,delay,interval,lag,latency,uptime,half life,residence time,response time,rise time,exposure time,incubation,runtime,t|s ms µs ns ps min h day wk month yr fs',
  'frequency,freq,sampling rate,clock,oscillation|Hz kHz MHz GHz THz mHz rpm bpm cpm /s /min /h cycles/s',
  'temperature,temp,boiling point,melting point,dew point,glass transition|°C K °F °R mK µK',
  'length,distance,position,displacement,width,height,depth,thickness,radius,diameter,altitude,elevation,gap,span,stroke,offset,range,size|m cm mm µm nm pm km Å in ft yd mi nmi fm mil ly AU pc',
  'wavelength|nm µm Å m mm cm pm',
  'wavenumber,raman shift,ir shift|cm⁻¹ m⁻¹ nm⁻¹ mm⁻¹',
  'area,cross section,surface area,footprint|m² cm² mm² km² µm² nm² ha acre ft² in² yd² mi² barn',
  'volume,capacity,displacement volume|L mL µL nL m³ cm³ mm³ dm³ km³ gal qt pt floz ft³ in³ cc bbl cup tbsp tsp',
  'mass,weight|kg g mg µg ng pg t lb oz st ct u Da kDa amu slug',
  'density|kg/m³ g/cm³ g/mL g/L mg/mL mg/L kg/L lb/ft³ lb/in³ µg/mL',
  'specific gravity,relative density|SG g/cm³ kg/L °API °Bé',
  'velocity,speed|m/s km/h mm/s cm/s µm/s mph kn ft/s in/s m/min Mach',
  'acceleration,deceleration|m/s² g cm/s² mm/s² ft/s² Gal mg',
  'force,thrust,load,tension,compression|N kN mN µN MN lbf kgf dyn kip pdl',
  'pressure,vacuum,stress,strength,burst|Pa kPa MPa GPa hPa mbar bar atm psi torr mmHg inHg mTorr cmH2O ksi psf Ba dyn/cm²',
  'energy,work,heat,enthalpy,calorie|J kJ MJ GJ mJ µJ eV keV MeV GeV meV cal kcal Wh kWh MWh BTU erg ft·lbf therm',
  'power,wattage,heat flow,radiant flux|W mW µW kW MW GW dBm dBW hp BTU/h kcal/h erg/s VA var',
  'voltage,volt,potential,emf,bias|V mV kV µV nV MV dBV',
  'current,amperage|A mA µA nA pA kA',
  'resistance,impedance,reactance|Ω kΩ MΩ mΩ GΩ µΩ',
  'conductance,admittance|S mS µS nS kS mho',
  'capacitance|F µF nF pF mF fF',
  'inductance|H mH µH nH pH',
  'charge,coulomb|C mC µC nC pC kC Ah mAh e Fr',
  'electric field,field strength e field|V/m kV/m V/cm kV/cm MV/m mV/m',
  'magnetic field,flux density,b field|T mT µT nT G kG Oe A/m γ',
  'magnetic flux|Wb mWb µWb Mx nWb',
  'magnetization,remanence,coercivity|A/m emu/g emu/cm³ kA/m T Oe emu A·m²/kg µB/f.u.',
  'susceptibility|emu/mol cm³/mol m³/kg SI cgs emu/g·Oe',
  'resistivity|Ω·m Ω·cm µΩ·cm mΩ·cm Ω·mm²/m',
  'conductivity|S/m mS/cm µS/cm S/cm mS/m dS/m',
  'permittivity|F/m pF/m ε₀ ε_r',
  'mobility|cm²/(V·s) m²/(V·s) cm²/Vs',
  'carrier concentration,doping,carrier density|cm⁻³ m⁻³ cm⁻² m⁻² /cm³ /cm²',
  'current density|A/m² mA/cm² A/cm² µA/cm² kA/m² mA/mm² A/mm²',
  'electrode potential,overpotential|V mV V(RHE) V(SHE) V(Ag/AgCl) V(SCE) V(Li/Li⁺)',
  'battery capacity,specific capacity,charge capacity|Ah mAh mAh/g Ah/kg Wh/kg Ah/L kWh',
  'thermal conductivity|W/(m·K) W/m/K mW/(m·K) cal/(s·cm·K) BTU/(h·ft·°F)',
  'specific heat,heat capacity|J/(kg·K) J/(g·K) kJ/(kg·K) J/K kJ/K cal/(g·K) J/(mol·K)',
  'heat transfer coefficient|W/(m²·K) W/(m²·°C) BTU/(h·ft²·°F) kcal/(h·m²·°C)',
  'thermal resistance|K/W °C/W K·m²/W m²·K/W',
  'thermal diffusivity,diffusivity,diffusion coefficient|m²/s cm²/s mm²/s µm²/s',
  'entropy|J/K J/(mol·K) kJ/K cal/K eV/K',
  'molar enthalpy,activation energy,gibbs,binding energy|J/mol kJ/mol kcal/mol cal/mol eV/atom eV',
  'calorific value,energy density,specific energy|J/kg kJ/kg MJ/kg kWh/kg Wh/kg J/m³ MJ/m³ Wh/L kcal/g kJ/g J/g',
  'angle,phase,rotation,inclination,tilt,azimuth,latitude,longitude,bearing,pitch,roll,yaw|° rad mrad µrad arcmin arcsec grad rev turn',
  'angular velocity,rotation speed,rpm,spin|rad/s °/s rpm rps °/min',
  'angular acceleration|rad/s² °/s² rpm/s',
  'torque,moment|N·m mN·m kN·m µN·m lbf·ft lbf·in kgf·m oz·in dyn·cm',
  'moment of inertia|kg·m² g·cm² lb·ft² kg·mm²',
  'momentum,impulse|kg·m/s N·s g·cm/s lb·ft/s',
  'concentration,molarity,solute|mol/L mM µM nM pM M mol/m³ mg/L µg/L ng/L g/L ppm ppb ppt mg/mL µg/mL ng/mL g/mL %w/v %v/v mol/kg mmol/L µmol/L mg/dL g/dL',
  'amount of substance,moles,mole|mol mmol µmol nmol pmol kmol',
  'molar mass,molecular weight|g/mol kg/mol Da kDa mg/mol',
  'percent,percentage,ratio,efficiency,yield,conversion,fraction,purity,porosity,recovery,selectivity,strain,coverage,share,proportion|% ‰ ppm ppb fraction (-)',
  'humidity|%RH % g/m³ kg/kg g/kg ppmv',
  'absorbance,intensity,signal,amplitude,counts,response,reading,luminescence,fluorescence,count rate,peak|a.u. cps counts cpm V mV AU OD RFU RLU arb.u.',
  'transmittance,reflectance,transmission,absorptance,emissivity|% fraction dB a.u. OD',
  'absorption coefficient,attenuation coefficient|cm⁻¹ m⁻¹ mm⁻¹ nm⁻¹',
  'ph,acidity|pH pKa pOH',
  'viscosity|Pa·s mPa·s cP P µPa·s kg/(m·s) lb/(ft·s)',
  'kinematic viscosity|m²/s mm²/s cSt St cm²/s ft²/s',
  'surface tension|N/m mN/m dyn/cm J/m²',
  'flow rate,flow,discharge,throughput,airflow|L/min mL/min L/s mL/s m³/s m³/h L/h µL/min nL/min gpm cfm cfs mL/h SLM sccm',
  'mass flow|kg/s g/s kg/h g/min mg/s lb/h t/h',
  'flux,mass flux,molar flux|mol/(m²·s) kg/(m²·s) W/m² 1/(m²·s) photons/(cm²·s)',
  'irradiance,heat flux,solar radiation,insolation,radiation flux|W/m² mW/cm² W/cm² µW/cm² kW/m² cal/(cm²·min)',
  'illuminance,light level,brightness,luminance|lx klx lm/m² fc cd/m² nit',
  'luminous intensity,luminous flux|cd mcd lm klm',
  'radioactivity,activity,decay,disintegration|Bq kBq MBq GBq Ci mCi µCi dpm dps cpm',
  'dose,radiation dose,exposure dose,absorbed dose|Gy mGy µGy Sv mSv µSv rad rem R Gy/h µSv/h',
  'sound level,noise,loudness,sound pressure,spl|dB dB(A) dB(C) dB SPL dBV Pa phon sone',
  'gain,attenuation,loss,insertion loss,return loss,snr|dB dBm dBi dBc dB/m dB/km dB/cm Np',
  'spectral density,psd,noise density|V²/Hz V/√Hz W/Hz dBm/Hz A/√Hz g²/Hz',
  'data,memory,storage,file size,disk|B kB MB GB TB PB bit kbit Mbit Gbit KiB MiB GiB TiB',
  'data rate,bitrate,bandwidth,network speed,download,upload|bps kbps Mbps Gbps Tbps B/s kB/s MB/s GB/s',
  'price,cost,revenue,sales,income,salary,profit,budget,expense,gdp,wage,earnings,fee|$ € £ ¥ ₹ USD EUR GBP JPY INR CNY CHF CAD AUD k$ M$ B$ $/kg $/h $/kWh ¢',
  'population,number,count,quantity,individuals,cells,sample size,n|# n count per capita /1000 cells/mL cells/µL CFU/mL CFU/g PFU/mL /km² people/km² ind/m²',
  'rate,growth rate,decay rate,speed of,turnover|/s /min /h /day /yr %/yr %/h s⁻¹ min⁻¹ h⁻¹ mol/(L·s) M/s mM/min µM/s',
  'rate constant,reaction rate,kinetic|s⁻¹ min⁻¹ M⁻¹s⁻¹ L/(mol·s) cm³/(mol·s) mol/(L·s)',
  'modulus,young,stiffness,elastic|Pa kPa MPa GPa TPa psi ksi Msi N/mm²',
  'spring constant,spring rate|N/m N/mm kN/m lbf/in N/µm',
  'hardness|HV HRC HRB HB Shore_A Shore_D GPa MPa',
  'fracture toughness,stress intensity|MPa·√m MPa·m^½ ksi·√in',
  'fatigue,cycles,cycle count|cycles Mcycles rev cycles/s',
  'roughness|µm nm Ra Rz mm µin',
  'particle size,grain size,pore size,droplet size,crystallite|µm nm mm Å mesh',
  'permeability,hydraulic conductivity|m² D mD m/s cm/s m/day ft/day µm²',
  'fuel consumption,mileage,fuel economy|L/100km mpg km/L mi/gal L/h gal/h g/kWh kg/h',
  'emission,co2,carbon,ghg|g/km kg tCO2 gCO2e/kWh ppm ppmv mg/m³ µg/m³ kg/MWh',
  'pm2.5,pm10,air quality,aerosol,dust,particulate|µg/m³ mg/m³ ppb ppm AQI #/cm³ ng/m³',
  'rainfall,precipitation,rain,snowfall|mm mm/h mm/day in in/h cm mm/yr L/m²',
  'wind speed,wind|m/s km/h mph kn Bft ft/s',
  'salinity,tds|PSU ‰ g/kg ppt mg/L g/L mS/cm dS/m',
  'turbidity|NTU FNU FTU JTU mg/L',
  'sensitivity,responsivity|V/V mV/V A/W V/W mV/g mV/Pa µV/K %/ppm',
  'pace,heart rate,pulse|bpm min/km min/mi s/100m beats/min W/kg mL/kg/min',
  'body mass index,bmi|kg/m²',
  'blood pressure|mmHg kPa',
  'glucose,blood sugar|mg/dL mmol/L g/L',
  'drug dose,dosage,dose rate|mg mg/kg µg/kg mg/day g/day mL/kg IU mg/m²',
  'enzyme activity|U U/mL U/mg µmol/min nkat kat mU/mL',
  'reads,expression,sequencing,genome|reads RPKM FPKM TPM CPM bp kb Mb Gb cM',
  'probability,likelihood,p value|prob fraction % 0–1',
  'coordinate,easting,northing,gps|° °N °E rad m km UTM',
  'date,timestamp,clock time|yyyy-mm-dd s ms h:mm:ss Unix_s Julian_d',
  'vibration,peak to peak,oscillation amplitude|mm/s g m/s² µm mm in/s mm_pp',
  'tension,string,cable load|N kN lbf kgf',
  'luminosity,star,stellar,astronomical,solar mass|L☉ M☉ R☉ kpc Mpc Jy mag arcsec² Gyr Myr',
  'recipe,ingredient,cooking,baking|pinch dash drop stick clove slice serving can pack',
  'resolution,screen,display,pixel,image size|px dpi ppi pt em rem Mpx lp/mm dpcm',
  'fabric,yarn,textile,fiber,thread|denier tex dtex gsm oz/yd² thread/in ply Nm Ne',
  'gold,gemstone,jewelry,precious metal|karat ozt dwt gr ct fineness',
  'cargo,shipping,tonnage,vessel|TEU DWT GT short_ton long_ton lastage',
  'oil,natural gas,fuel production,reserves|boe Mcf MMBtu toe Nm³ scf bbl/d Bcf Mboe',
  'titer,viral load,antibody,copies|IU/mL copies/mL copies/µL TCID50/mL U/L mIU/L µIU/mL',
  'hemoglobin,blood count,platelet,wbc,rbc,white cell|g/dL ×10⁹/L ×10¹²/L cells/µL fL pg/cell',
  'osmolality,osmolarity|mOsm/kg mOsm/L Osm/kg mmol/kg',
  'centrifuge,g force,rcf|×g rcf rpm',
  'optical density,od600|OD600 OD OD/mL',
  'ct number,hounsfield,radiodensity|HU',
  'spatial resolution,mtf|lp/mm lp/cm cycles/mm cycles/mrad',
  'acoustic impedance|rayl MRayl Pa·s/m kg/(m²·s)',
  'sound intensity|W/m² pW/m² dB µW/cm²',
  'chemical shift,nmr|ppm δ ppb Hz',
  'mass spectrum,m/z,mass to charge|m/z Th Da amu',
  'retention time,chromatography,elution|min s CV mL RT',
  'optical rotation,specific rotation|° deg·mL/(g·dm) [α]',
  'real impedance,zreal,area specific resistance|Ω·cm² kΩ·cm² mΩ·cm² Ω·m²',
  'specific capacitance,areal capacitance|F/g F/cm² mF/cm² µF/cm² F/m² mF/g F/L',
  'scan rate|mV/s V/s µV/s mV/min',
  'solar cell,photovoltaic,quantum efficiency,eqe,fill factor|% suns mA/cm² V W/m² mW/cm²',
  'photon flux,ppfd,par,photosynthetic|µmol/(m²·s) µE/(m²·s) mol/(m²·day) photons/s photons/cm²',
  'crop yield,harvest,fertilizer,grain yield|t/ha kg/ha bu/ac lb/ac q/ha kg/acre g/m² bu/acre',
  'soil moisture,water content|m³/m³ vol% g/g cbar kPa %VWC',
  'evapotranspiration,evaporation|mm/day mm/h in/day kg/(m²·s)',
  'earthquake,seismic,magnitude,ground motion|Mw ML Richter MMI PGA cm/s² g',
  'ore grade,grade|g/t oz/t ppm % lb/t',
  'visibility|km m mi nmi',
  'cloud cover|oktas % tenths',
  'uv index|UVI W/m² mJ/cm² J/m²',
  'vo2,oxygen uptake,aerobic|mL/(kg·min) L/min METs',
  'cadence,stride,steps|rpm spm steps/min strides/min',
  'training load,tss|TSS kJ kcal W',
  'nutrition,food,diet,intake,calories|kcal kJ g mg µg IU %DV mg/100g g/100g serving',
  'interest,bond yield,return,apr,inflation|% bp bps %APR %APY pp',
  'share price,stock price,stock|$/share ¢/share pts',
  'exchange rate,forex|USD/EUR ¥/$ €/$ £/$ ₹/$',
  'flops,compute performance,cpu|FLOPS GFLOPS TFLOPS PFLOPS MIPS IPS ops/s',
  'requests,qps,traffic,transactions|req/s QPS RPS TPS msg/s pkts/s',
  'frame rate,fps,video|fps frames/s Hz',
  'jitter,phase noise|ps fs UI dBc/Hz rad rms',
  'slew rate|V/µs V/ns V/ms A/µs',
  'bit error rate,ber,error rate|BER ppm errors/s FIT',
  'flow coefficient,cv|Cv Kv',
  'compressibility|Pa⁻¹ GPa⁻¹ bar⁻¹ MPa⁻¹ psi⁻¹',
  'thermal expansion,expansion coefficient|1/K ppm/K µm/(m·K) /°C ppm/°C µε/K',
  'strain rate|s⁻¹ %/s mm/mm/s %/min',
  'wear rate,wear|mm³/(N·m) mm³/N·m µm/h mg/km',
  'solubility|g/100mL g/L mol/L mg/L g/100g mol/kg',
  'vapor pressure,vapour pressure|Pa kPa mmHg torr mbar',
  'specific surface area,bet|m²/g cm²/g m²/kg',
  'pore volume|cm³/g mL/g cm³/(g·nm)',
  'adsorption capacity,uptake|mg/g mmol/g mol/kg cm³/g µmol/g',
  'catalyst activity,turnover frequency,tof|TOF s⁻¹ h⁻¹ mol/(g·h) mmol/(g·h) µmol/(g·s)',
  'molality|mol/kg m mmol/kg',
  'normality,equivalent|N eq/L meq/L',
  'ionic strength|mol/L M mM',
  'biomass,dry weight,cell dry weight|g/L g/m² mg/g gDW/L g/g mg/L',
  'dissolved oxygen,oxygen consumption,respiration|mg/L %sat ppm mL/L µmol/L mgO2/L/h',
  'chlorophyll|µg/L mg/m³ µg/cm² SPAD',
  'colony,bacterial count,microbial|CFU CFU/mL logCFU/mL MPN/100mL CFU/100mL',
  'tumor volume|mm³ cm³ mL',
  'cell density,cell concentration|cells/mL cells/cm² ×10⁶/mL cells/L',
  'fluorescence intensity|RFU MFI a.u. counts',
  'oxygen saturation,spo2|% SpO2 mmHg',
  'respiratory rate,breathing rate|breaths/min bpm',
  'cardiac output|L/min mL/min',
  'creatinine,urea,bilirubin,cholesterol,triglyceride|mg/dL µmol/L mmol/L',
  'hormone,insulin,cortisol,testosterone|pg/mL ng/mL ng/dL µIU/mL pmol/L nmol/L IU/L',
  'infusion rate|mL/h mg/h µg/kg/min µg/min',
  'lens power,refractive power,diopter|D dpt m⁻¹',
  'hearing threshold|dB_HL dB',
  'slope,gradient,grade angle|% ° m/m mm/m 1:n',
  'line load,load per length,distributed load|kN/m N/mm lbf/ft kip/ft plf klf',
  'bearing capacity|kPa kN/m² psf tsf ksf',
  'traffic volume,vehicles|veh/h veh/km pcu/h AADT',
  'settlement,deflection|mm in µm cm',
  'gas fraction,gas composition,mole fraction|ppmv %vol vol% mol% mol/mol',
  'gas flow,standard flow|Nm³/h SLPM scfh sccm slm Nl/min',
  'sediment,suspended solids,tss|mg/L g/L NTU kg/m³',
  'noise exposure,dose noise|dBA Pa²·s %dose',
  'angular size,apparent size|arcsec arcmin mas µas °',
  'brightness temperature|K mK Jy/beam',
  'specific power,power density|W/kg kW/kg W/L W/cm³ W/cm² kW/m³ mW/cm²',
  'efficiency,coefficient of performance,cop|% COP W/W kWh/kWh',
  'mass loss,weight loss,mass change|% mg g wt%',
  'weight percent,composition,mass fraction|wt% mass% at% mol% vol% g/g ppmw',
  'dielectric strength|kV/mm MV/m V/mil kV/cm',
  'loss tangent,dissipation factor,tan delta|tanδ % dB',
  'seebeck,thermopower|µV/K mV/K V/K',
  'figure of merit,zt|ZT W/(m·K²)',
  'power factor|PF cosφ %',
  'lumen output,luminous efficacy|lm lm/W lm/m² klm',
  'color temperature|K mired CCT',
  'stopping power,let|keV/µm MeV/cm MeV·cm²/g eV/Å',
  'cross section nuclear,scattering|barn mb µb fb cm²',
  'neutron flux,particle flux|n/(cm²·s) /cm²/s n/cm² neutrons/s',
  'loudness,lufs,audio level,mix level|LUFS LU dBFS dBTP dBu dBV cents semitones',
  'tempo,beat,bpm|BPM bpm beats/min',
  'alcohol,abv,beer,wine,beverage,brew|ABV %vol proof IBU °Plato SRM EBC °Oechsle',
  'sugar,sweetness,brix|°Brix g/L °Bx %w/w g/100mL',
  'airspeed,aircraft,flight speed,climb rate|kn KIAS KTAS Mach ft/min fpm',
  'flight level,cruise altitude|FL ft m',
  'sea depth,bathymetry,draft,fathom|m fathom ft cable nmi',
  'delta v,orbital velocity,spacecraft|km/s m/s Isp N·s/kg',
  'specific impulse|s m/s N·s/kg',
  'orbital period|min h s',
  'cycling power,bike|W W/kg rpm km/h',
  'print,printer,paper weight,ink|dpi lpi gsm lb mm pt µm cpi',
  'exposure value,camera,iso,aperture,shutter|EV ISO f-stop stops s ms lux·s',
  'focal length|mm cm in',
  'power consumption,electricity use,energy consumption,electricity|kWh kW Wh MWh kWh/day kWh/yr kWh/m² kWh/100km',
  'insulation,r value,u value,thermal insulation|R-value U-value m²·K/W W/(m²·K) ft²·°F·h/BTU clo tog',
  'air changes,ventilation|ACH L/s/person m³/h/person cfm/ft² ppm',
  'cooling capacity,refrigeration|kW ton_ref BTU/h TR kcal/h',
  'water hardness|ppm mg/L_CaCO3 °dH °fH gpg mmol/L',
  'water consumption,water use|L/day m³/day gal/day L/person/day m³/yr',
  'apparent power,reactive power,grid load,demand|VA kVA MVA var kvar MVAr MW GW',
  'wire gauge,cable size|AWG mm² kcmil SWG',
  'c rate,charge rate|C 1C A/g mA/g',
  'state of charge,soc,state of health,soh|% SoC SoH',
  'sea level,tide|m cm mm ft',
  'ocean current,transport ocean|m/s kn Sv',
  'streamflow,river discharge,runoff|m³/s cfs L/s ML/day acre-ft/day mm',
  'reservoir volume,storage volume|km³ m³ acre-ft hm³ Mm³ MCM',
  'ice thickness,snow depth,snow water|m cm mm mm_w.e. w.e.',
  'soil carbon,organic matter,humus|% g/kg t/ha Mg/ha',
  'infiltration rate,percolation|mm/h cm/h in/h',
  'timber,wood volume,lumber|m³ board_ft cord Mg/ha m³/ha',
  'basal area|m²/ha ft²/ac',
  'mill throughput,ore throughput,production rate|t/h t/d tpd ktpa Mtpa',
  'octane,cetane,fuel rating|RON MON CN',
  'acid number,tan,saponification|mg_KOH/g mgKOH/g',
  'iodine value|g_I2/100g gI2/100g',
  'cod,bod,toc,organic load|mg/L mgO2/L mgC/L',
  'melt flow index,mfi,melt flow|g/10min dg/min g/10_min',
  'impact strength,charpy,izod|J/m kJ/m² ft·lbf/in J/cm²',
  'specific strength|kN·m/kg MPa·m³/kg N·m/kg',
  'numerical aperture|NA',
  'beam divergence|mrad µrad °',
  'pulse energy,laser energy|mJ µJ nJ J pJ',
  'fluence,energy fluence|J/cm² mJ/cm² µJ/cm² J/m²',
  'pulse width,pulse duration|fs ps ns µs ms as',
  'repetition rate,prf|Hz kHz MHz GHz',
  'beam diameter,spot size,beam waist|µm mm nm cm',
  'peak power|W kW MW GW TW',
  'magnification|× x',
  'pixel size,pixel pitch|µm/px nm/px µm mm',
  'accelerating voltage,beam energy|kV keV MeV V',
  'beam current,probe current|nA pA µA mA',
  '2theta,diffraction angle,bragg|° 2θ rad',
  'd spacing,lattice parameter,lattice constant|Å nm pm',
  'contact angle|° rad',
  'work function,band gap,bandgap,ionization energy|eV meV J kJ/mol',
  'compression ratio|:1 ratio',
  'step count,steps walked|steps steps/day steps/min',
  'sleep,sleep duration|h min h/night',
  'body fat|% kg lb',
  'score,marks,test score|pts % points GPA',
  'typing speed,reading speed|wpm cpm WPM',
  'birth rate,death rate,mortality|per_1000 per_100k ‰ deaths/100k deaths/1000',
  'incidence,prevalence,case rate|cases/100k cases/1000 per_100k % ‰',
  'life expectancy,lifespan|yr years months',
  'unemployment,gdp growth,inflation rate|% pp bp',
  'consumer price index,cpi,index|index pts %',
  'lap time,split time|s min:s min',
  'jump height,vertical jump|cm in m',
  'ball speed,pitch speed,serve speed|km/h mph m/s',
  'goals,points scored,runs|goals pts runs',
  'propagation delay,gate delay|ns ps µs',
  'total harmonic distortion,thd|% dB dBc',
  'crosstalk,isolation,rejection|dB dBc',
  'radar cross section,rcs|m² dBsm',
  'antenna gain,directivity|dBi dBd dB',
  'eirp,transmit power|dBm dBW W mW',
  'rf field strength|dBµV/m V/m µV/m',
  'noise figure|dB',
  'vswr,standing wave|VSWR :1',
  'sar,specific absorption rate|W/kg mW/g',
  'measurement uncertainty,tolerance,accuracy|% ppm µm/m ±',
  'refractive index|RIU n',
  'thermal runaway,heating rate,cooling rate,ramp rate|K/min °C/min °C/s K/s °C/h K/h',
  'magnetic moment|µB A·m² emu J/T',
  'spin,quantum number,angular momentum|ħ J·s',
  'lattice energy,cohesive energy|kJ/mol eV/atom kcal/mol',
  'electron density,charge density|e/Å³ C/m³ C/cm³ e/ų',
  'pitch,tone,musical note|Hz cents semitones',
  'dilution,dilution factor|× 1:n 1/n fold',
  'speed of sound|m/s ft/s km/h',
  'rainfall intensity,storm intensity|mm/h in/h mm/min',
  'heat index,wind chill,feels like|°C °F K',
  'sample rate,sampling rate adc,digitizer|S/s kS/s MS/s GS/s Hz kHz',
  'bit depth,adc resolution,quantization|bit bits LSB ENOB',
  'adc counts,digital number,raw counts|ADU DN LSB counts',
  'photon counting,quantum yield,detector,photoelectrons|photons e⁻ e⁻/s photons/s QE',
  'dark current,leakage current,dark noise|e⁻/s/pixel pA/cm² nA/cm² A/cm²',
  'read noise|e⁻_rms e⁻/pixel',
  'redshift,doppler,radial velocity|km/s z',
  'flux density,spectral flux,spectral irradiance|Jy mJy W/(m²·Hz) erg/(s·cm²·Å) W/(m²·nm)',
  'column density,total column|cm⁻² m⁻² atoms/cm² molecules/cm² DU',
  'ozone|DU ppb ppmv µg/m³ ppm',
  'optical depth,aod,opacity|AOD τ dimensionless',
  'albedo,reflectivity|fraction %',
  'emission rate,source strength,release rate|Bq/s g/s mol/s kg/yr t/yr Mt/yr Gt/yr',
  'carbon stock,biomass carbon,carbon storage|Mg/ha t/ha GtC PgC MtC TgC',
  'population density|people/km² per_km² ind/ha people/ha',
  'train,rail,axle load|km/h t/axle kN/axle',
  'tire pressure,tyre pressure|psi bar kPa',
  'engine displacement|cc L cu_in ci',
  'engine power,horsepower|hp kW PS bhp',
  'specific fuel consumption,bsfc|g/kWh lb/(hp·h) kg/kWh',
  'ev consumption,electric vehicle efficiency|Wh/km kWh/100km Wh/mi mi/kWh km/kWh',
  'charging power,charger|kW MW A V',
  'drag,downforce,lift force|N kgf lbf kN',
  'tip speed,blade speed|m/s kn mph',
  'pump head,head loss,hydraulic head|m ft mH2O kPa psi bar',
  'pipe diameter,pipe size|mm in DN NPS',
  'bolt,screw,thread,fastener|M mm TPI UNC UNF',
  'machining tolerance,fit|µm mm thou mil',
  'cutting speed,feed rate,spindle|m/min mm/rev mm/min ipm sfm rpm',
  'material removal rate|mm³/min cm³/min in³/min',
  'weld heat input,welding|kJ/mm kJ/cm J/mm',
  'travel speed,weld speed|mm/min cm/min ipm mm/s',
  'laser power density,irradiance laser|W/cm² MW/cm² GW/cm² kW/cm²',
  'layer height,print speed,3d print|mm µm mm/s mm³/s',
  'filament|mm g m kg',
  'partition coefficient,logp,logd|logP logD',
  'ld50,toxicity,lethal dose|mg/kg g/kg mg/L ppm µg/kg',
  'exposure limit,twa,pel,occupational|ppm mg/m³ ppmv',
  'explosive limit,lel,flammability|%LEL %vol ppm %',
  'bone density,bmd,t-score|g/cm² T-score Z-score',
  'tumor marker,psa|ng/mL U/mL µg/L',
  'blood flow,perfusion|mL/(100g·min) mL/min L/min',
  'gfr,egfr,kidney function|mL/min/1.73m² mL/min',
  'qt interval,pr interval,qrs|ms s',
  'pain score,vas|VAS NRS /10 mm',
  'blood alcohol,bac|% g/dL mg/dL ‰ g/L',
  'soil ph,soil salinity,electrical conductivity soil|dS/m mS/cm µS/cm pH',
  'chlorine residual,fluoride,nitrate,phosphate,ammonia|mg/L ppm µg/L mmol/L',
  'radon|Bq/m³ pCi/L kBq/m³',
  'lead,heavy metal,arsenic,mercury,cadmium|µg/L mg/kg ppm µg/g ppb ng/g',
  'pesticide residue|mg/kg ppb µg/kg ppm',
  'stroke rate,swim|strokes/min spm s/100m',
  'elevation gain,climb,ascent|m ft m/km m/h VAM',
  'running distance,hiking distance,trail|km mi m ft',
  'noise temperature,system temperature|K mK',
  'phase margin,gain margin,stability|° dB rad',
  'bandwidth hz,cutoff frequency,corner frequency|Hz kHz MHz GHz rad/s',
  'time constant,decay time,relaxation time|s ms µs ns ps min',
  'quality factor,q factor|Q dimensionless',
  'damping ratio,damping|ζ % Ns/m N·s/m kg/s Np/s',
  'natural frequency,resonant frequency,resonance|Hz kHz MHz rad/s rpm',
  'stiffness per length,flexural rigidity|N·m² kN·m² lbf·in² N·mm²',
  'section modulus,second moment of area|mm³ cm³ in³ mm⁴ cm⁴ in⁴ m⁴',
  'thermal load,heat load,heat gain|W kW BTU/h W/m² kcal/h',
  'heat of reaction,heat of combustion,latent heat|kJ/mol kJ/kg J/g cal/g BTU/lb MJ/kg',
  'dew,wet bulb,frost|°C °F K',
  'refrigerant,cooling water|°C K kPa bar psi',
  'steam,boiler,steam flow|t/h kg/s lb/h kg/h bar MPa psi',
  'combustion,flue gas,stack|ppm mg/Nm³ %O2 %vol vol%',
  'turnaround,cycle time,takt|s min h',
  'defect rate,defects,ppm defects|ppm DPMO % defects/unit',
  'sigma level,process capability|σ Cp Cpk',
  'inventory,stock level,units sold|units pcs pieces pallets cases kg',
  'orders,deliveries,shipments|orders/day orders/h shipments/day units/h',
  'conversion rate,click rate,ctr,bounce rate|% bp',
  'revenue per user,arpu,ltv|$/user $/month $/yr',
  'page views,visits,sessions,users|views visits sessions users/day',
  'latency p99,response time web|ms s µs',
  'bandwidth utilization,cpu usage,memory usage,utilization|% MB GB cores',
  'temperature gradient,thermal gradient|K/m °C/m K/mm °C/km K/cm',
  'concentration gradient|mol/m⁴ mM/mm mol/(L·m)',
  'pressure gradient|Pa/m kPa/m bar/m psi/ft',
  'electric potential gradient,voltage gradient|V/m V/mm kV/mm V/cm',
  'heat generation rate,volumetric heat|W/m³ W/cm³ kW/m³',
  'reaction enthalpy rate,power per mass|W/g W/kg mW/g',
  'hartree,atomic units,rydberg,atomic energy|Eh Ha Ry a.u.',
  'bohr radius,atomic length|a₀ bohr Å pm',
  'particle momentum,momentum of particle,mass of particle,particle mass,invariant mass,missing mass|MeV/c GeV/c TeV/c MeV/c² GeV/c² keV/c² eV/c² TeV/c²',
  'differential cross section,cross section particle|b/sr mb/sr pb nb µb barn/GeV',
  'collider luminosity,integrated luminosity|cm⁻²s⁻¹ fb⁻¹ pb⁻¹ nb⁻¹ ab⁻¹ cm⁻²',
  'binding energy per nucleon,mass defect,q value,nuclear energy|MeV MeV/nucleon keV u',
  'half life nuclear,decay constant,mean life|s yr Gyr kyr Myr s⁻¹',
  'specific activity|Bq/g Ci/g Bq/kg MBq/mg kBq/g',
  'dose rate,equivalent dose rate,air kerma|Sv/h mSv/h µSv/h Gy/s rad/h mrem/h R/h mR/h nSv/h',
  'kerma|Gy mGy J/kg',
  'neutron energy,thermal neutron|eV meV keV MeV',
  'plasma temperature,electron temperature,ion temperature|eV keV K MK',
  'plasma density,electron density plasma|cm⁻³ m⁻³ 10¹⁹_m⁻³',
  'cyclotron frequency,larmor frequency,plasma frequency|Hz GHz MHz rad/s',
  'debye length,skin depth|µm nm m cm mm',
  'phonon energy,terahertz,thz,phonon frequency|THz meV cm⁻¹ ps',
  'scattering vector,wavevector,reciprocal space,q vector|Å⁻¹ nm⁻¹ m⁻¹ rlu',
  'magnon,spin wave|meV GHz THz T',
  'g factor,lande|g',
  'superconducting gap,critical temperature,tc|K mK meV',
  'upper critical field,critical field,hc2|T mT Oe A/m kOe',
  'critical current,critical current density,jc|A A/cm² A/mm² MA/cm² A/m²',
  'penetration depth,coherence length,london|nm µm Å',
  'hall coefficient|m³/C cm³/C',
  'hall resistance,quantum hall,von klitzing|Ω kΩ h/e²',
  'magnetoresistance|% Ω T⁻¹ %/T',
  'thermal conductance|W/K mW/K nW/K pW/K',
  'quantum conductance,conductance quantum|G₀ e²/h S µS',
  'optical conductivity|S/cm Ω⁻¹cm⁻¹ 10⁵_S/m',
  'electric polarization,polarization,ferroelectric|C/m² µC/cm² µC/m² nC/cm²',
  'dipole moment,electric dipole|D C·m debye e·Å',
  'polarizability|Å³ C·m²/V cm³',
  'magnetic permeability,permeability vacuum|H/m µH/m N/A²',
  'magnetic energy product,bh max|MGOe kJ/m³ T·A/m',
  'lorentz factor,rapidity,relativistic|γ β c',
  'light time,light travel|light-s light-min light-yr ly',
  'gravity,gravitational acceleration,g force,gravimeter|m/s² g Gal mGal µGal E ft/s²',
  'gravitational constant|N·m²/kg² m³/(kg·s²) cm³/(g·s²)',
  'hubble constant|km/s/Mpc km/(s·Mpc)',
  'solar flux,radio flux|W/m² sfu Jy',
  'cosmic ray flux,particle fluence rate|m⁻²s⁻¹sr⁻¹ cm⁻²s⁻¹sr⁻¹ particles/(m²·s·sr)',
  'solid angle|sr msr µsr deg² sq_deg',
  'radiance,radiant radiance|W/(m²·sr) W/(cm²·sr) W/(m²·sr·nm)',
  'radiant intensity|W/sr mW/sr',
  'photon energy|eV keV J meV',
  'coherence length,coherence time|µm mm m ps fs ns',
  'linewidth,line width,fwhm|Hz kHz MHz GHz nm pm cm⁻¹',
  'finesse,free spectral range|FSR GHz MHz nm',
  'group delay,dispersion,gdd|ps/nm fs² ps² ps/(nm·km) fs/mm',
  'nonlinear index,kerr,n2|m²/W cm²/W W⁻¹m⁻¹',
  'two photon absorption,tpa cross section|GM cm⁴·s/photon cm/GW',
  'dimensionless number,reynolds,mach number,prandtl,nusselt|Re Ma Pr Nu',
  'vorticity,shear rate|s⁻¹ 1/s rad/s',
  'wall shear stress|Pa dyn/cm² mPa',
  'circulation|m²/s cm²/s',
  'debye temperature|K mK',
  'ultrasound attenuation|dB/cm/MHz dB/cm Np/m',
  'angular frequency,omega|rad/s rad/ps rad/µs krad/s',
  'planck constant,action|J·s eV·s ħ',
  'storage modulus,loss modulus,complex modulus|Pa kPa MPa GPa',
  'muzzle velocity,projectile|m/s ft/s J ft·lbf',
  'jerk|m/s³ g/s',
  'specific volume|m³/kg cm³/g L/kg ft³/lb',
  'mean free path|nm µm mm m cm',
  'collision frequency|Hz s⁻¹ kHz',
  'pumping speed|L/s m³/h cfm l/s',
  'leak rate,leak|mbar·L/s Pa·m³/s torr·L/s atm·cc/s',
  'vacuum throughput,gas load|Pa·m³/s mbar·L/s sccm',
  'outgassing rate|mbar·L/(s·cm²) Pa·m/s torr·L/(s·cm²)',
  'base pressure,chamber pressure,ultra high vacuum|mbar Pa torr mTorr µTorr nTorr',
  'magnetic reynolds,alfven speed|m/s km/s',
  'spectral radiance,planck|W/(m²·sr·µm) W/(m²·sr·Hz)',
  'blackbody,radiant exitance,emissive power|W/m² W/cm² kW/m²',
  'moment arm,lever,couple|N·m m mm',
  'work function electron,electron affinity|eV meV kJ/mol',
  'ionic radius,atomic radius,covalent radius|pm Å nm',
  'electronegativity|Pauling dimensionless',
  'transition energy,excitation energy,emission energy|eV nm cm⁻¹ meV',
  'oscillator strength,line strength|f dimensionless',
  'lifetime fluorescence,radiative lifetime|ns ps µs ms fs',
  'quantum efficiency,photoluminescence quantum yield|% fraction',
  'spin polarization|% fraction',
  'magnetic anisotropy,anisotropy energy|J/m³ erg/cm³ kJ/m³ MJ/m³ µeV/atom',
  'exchange stiffness,damping constant gilbert|pJ/m α',
  'domain wall width|nm µm Å',
  'electron mean free path,diffusion length|nm µm mm',
  'effective mass|m₀ me kg',
  'carrier lifetime,recombination lifetime|ns µs ms ps s',
  'trap density,defect density,dislocation density|cm⁻² cm⁻³ m⁻² eV⁻¹cm⁻²',
  'photocurrent,photo response|A mA µA nA A/W',
  'lattice mismatch,misfit strain|% ppm',
  'thermal emittance,pressure broadening|MHz/torr Hz/Pa cm⁻¹/atm',
  'molar absorptivity,extinction coefficient,molar extinction|M⁻¹cm⁻¹ L/(mol·cm) cm²/mol mL/(mg·cm)',
  'partial pressure|Pa kPa mbar atm bar mmHg ppmv',
  'henry constant,henry law,gas solubility constant|mol/(L·atm) M/atm mol/(m³·Pa) atm·m³/mol',
  'equilibrium constant,dissociation constant,solubility product|Keq Kc Kp Ka Kb Ksp Kd pK',
  'activation volume|cm³/mol mL/mol',
  'heat of vaporization,enthalpy of vaporization,latent heat vaporization|kJ/mol kJ/kg J/g kcal/mol',
  'heat of fusion,enthalpy of fusion|kJ/mol J/g kJ/kg cal/g',
  'electrochemical equivalent,faraday|C/mol g/C mg/C',
  'tafel slope,subthreshold swing|mV/dec V/dec mV/decade',
  'ionic mobility|m²/(V·s) cm²/(V·s)',
  'molar conductivity,equivalent conductance|S·cm²/mol S·m²/mol mS·m²/mol S·cm²/eq',
  'osmotic pressure|kPa atm bar mmHg Pa',
  'boiling point elevation,cryoscopic,ebullioscopic|K °C K·kg/mol',
  'zeta potential|mV V',
  'electrophoretic mobility|µm·cm/(V·s) µm/s/(V/cm)',
  'hydrodynamic radius,hydrodynamic diameter|nm µm Å',
  'polydispersity,pdi,dispersity|PDI Đ',
  'degree of polymerization|DP',
  'crystallinity,degree of crystallinity|% fraction',
  'swelling ratio,swelling degree|g/g % q',
  'water uptake,moisture absorption,moisture content|% wt% g/g mg/g',
  'gas permeance,permeance|GPU mol/(m²·s·Pa) cm³(STP)/(cm²·s·cmHg)',
  'gas permeability,membrane permeability|Barrer cm³(STP)·cm/(cm²·s·cmHg) mol·m/(m²·s·Pa)',
  'membrane flux,filtration flux,permeate flux|LMH L/(m²·h) kg/(m²·h) GFD',
  'salt rejection,rejection rate|% mg/L',
  'hydrogen storage,gravimetric density|wt% g/L kg/m³ mol/kg',
  'tensile strength,yield strength,ultimate strength,flexural strength|MPa GPa ksi psi N/mm² kgf/mm²',
  'elongation,strain at break,ductility|% mm/mm in/in ε',
  'poisson ratio|ν',
  'shear modulus,bulk modulus|GPa MPa Msi psi',
  'fatigue limit,endurance limit|MPa ksi psi',
  'creep compliance|1/Pa 1/GPa MPa⁻¹',
  'toughness,work of fracture,fracture energy|J/m² kJ/m² MJ/m³ J/m³ N/m',
  'vickers,knoop,brinell,rockwell,microhardness|HV HK HB HRC HRA HRB HRN HLD',
  'shore hardness|Shore_A Shore_D Shore_OO',
  'friction coefficient,coefficient of friction|µ μk μs',
  'sheet resistance,sheet resistivity|Ω/sq Ω/□ kΩ/sq mΩ/sq',
  'contact resistance|Ω·mm Ω·cm² mΩ·cm²',
  'film thickness,coating thickness,layer thickness|nm µm mil Å',
  'deposition rate,etch rate,film growth rate|nm/min Å/s µm/h nm/s Å/min nm/cycle Å/cycle',
  'sheet carrier density,sheet density|cm⁻² m⁻²',
  'implant dose,ion dose,ion fluence|ions/cm² cm⁻² keV',
  'wafer throughput|wph wafers/h',
  'die yield,wafer yield|% dies/wafer',
  's parameter,scattering parameter|dB S21 S11',
  'capacitance per area|F/cm² pF/mm² nF/mm² fF/µm²',
  'transconductance|S mS A/V µA/V mS/mm',
  'on resistance,rds on|Ω mΩ mΩ·cm²',
  'threshold voltage|V mV',
  'energy per bit,chip efficiency,energy per operation|pJ/bit J/bit nJ/bit fJ/bit pJ/op TOPS/W GOPS/W',
  'bandwidth density|Gbps/mm Tbps/mm² GB/s/mm',
  'memory bandwidth|GB/s TB/s GT/s MT/s',
  'baud rate,symbol rate|baud kBd MBd GBd Bd',
  'eye height,eye width,eye diagram|mV ps UI %UI',
  'radiation hardness,total ionizing dose|krad(Si) Mrad(Si) rad(Si) Gy(Si)',
  'internal resistance,esr|mΩ Ω µΩ',
  'self discharge|%/month %/day mAh/day',
  'solar panel power,pv power,peak power pv|Wp kWp MWp W/m²',
  'led current,forward current|mA A µA',
  'ripple,noise voltage,rms voltage,peak to peak voltage|mVpp mVrms µVrms Vrms Vpk Vpp V_pp',
  'rms current,peak current|Arms Apk mArms',
  'oven temperature,cooking temperature|°C °F gas_mark',
  'shoe size,clothing size|EU US UK cm in',
  'screen size,monitor size,tv size|in cm inches',
  'paper size|mm in A4 Letter',
  'fuel price,gas price,petrol price|$/L $/gal €/L ¢/L ₹/L',
  'electricity price,energy price,tariff|$/kWh ¢/kWh €/kWh ₹/kWh $/MWh',
  'rent,mortgage,subscription,monthly cost|$/month $/yr €/month ₹/month',
  'hourly wage,hourly rate,pay rate|$/h €/h £/h ₹/h',
  'crypto,bitcoin,token|BTC ETH sats USDT',
  'age,years old,age group|yr months weeks days',
  'race distance,marathon|km mi m',
  'heat flux density,heat flux sensor|W/m² kW/m² W/cm² BTU/(h·ft²)',
  'thermal effusivity|W·s^½/(m²·K) J/(m²·K·s^½)',
  'thermal inertia|J/(m²·K·s^½) tiu',
  'specific gas constant,gas constant|J/(mol·K) J/(kg·K) L·atm/(mol·K) cal/(mol·K)',
  'boltzmann constant|J/K eV/K',
  'avogadro,number density,particle density|mol⁻¹ cm⁻³ m⁻³ /cm³ atoms/cm³ molecules/cm³',
  'mass attenuation,mass absorption coefficient|cm²/g m²/kg barn/atom',
  'linear attenuation coefficient|cm⁻¹ m⁻¹ mm⁻¹',
  'half value layer,hvl|mm cm mmPb mmAl',
  'tenth value layer|mm cm',
  'x ray tube,tube voltage,kvp|kV kVp mA mAs',
  'x ray exposure,mas,tube current time|mAs mA·s C/kg',
  'detector efficiency,counting efficiency|% cps/Bq counts/decay',
  'background count,background rate|cps cpm counts/min counts/s',
  'energy resolution,fwhm energy|eV keV % meV',
  'channel,bin,mca channel|channel bin ch',
  'wavelength shift,peak shift|nm Å cm⁻¹ pm',
  'raman intensity,peak area|a.u. counts cps',
  'drift,baseline drift|%/h mV/h a.u./h ppm/h',
  'resolution analytical,detection limit,lod,loq|µg/L ng/mL ppb ppm mol/L pM',
  'calibration slope,sensitivity slope|mV/pH mV/dec a.u./µM µA/mM µA/(mM·cm²)',
  'electrode area,active area,geometric area|cm² mm² m²'];
  const UCAT=UDB.map(s=>{const p=s.split('|'); return {k:p[0].split(','),u:p[1].split(' ').map(x=>x.replace(/_/g,' ')).filter(Boolean)};});
  const escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  UCAT.forEach(c=>{ c.re=c.k.map(w=>({w,re:new RegExp('(^|[^a-z0-9])'+escRe(w)+'(s|es)?($|[^a-z0-9])')})); });
  const UNIT_ALL=(()=>{ const seen=new Set(), out=[]; UCAT.forEach(c=>c.u.forEach(u=>{ if(!seen.has(u)){ seen.add(u); out.push({u,c}); } })); return out; })();
  window.__psUnitCount=UNIT_ALL.length;
  /* split "Time (s)" / "Pressure [kPa]" into {name, unit} */
  function splitParen(v){
    const m=/^(.*?)\s*[(\[]\s*([^()\[\]]{1,14}?)\s*[)\]]\s*$/.exec(v||'');
    return m&&m[1].trim()?{name:m[1].trim(),unit:m[2].trim()}:null;
  }
  /* generic words score low so "Frame rate" or "Crop yield" are not flooded with unrelated units */
  const GEN=new Set('rate yield size range gap peak response signal count number n load tension return grade stock data date clock string span offset bias share pack can fee wage roll pitch yaw dust oil gas stress strength work heat loss gain activity dose equivalent composition index score pulse'.split(' '));
  const PK='ps_unit_picks';
  const normName=v=>String(v||'').toLowerCase().replace(/\s*[(\[][^()\[\]]*[)\]]\s*$/,'').replace(/[_\-\/]+/g,' ').replace(/\s+/g,' ').trim();
  function picks(){ try{ return JSON.parse(localStorage.getItem(PK)||'{}'); }catch(_){ return {}; } }
  /* remember the unit you chose for a Long Name: it is offered first next time */
  function rememberUnit(name,u){
    const k=normName(name); if(!k||!u) return;
    try{ const m=picks(); delete m[k]; m[k]=u; const ks=Object.keys(m); if(ks.length>500) delete m[ks[0]]; localStorage.setItem(PK,JSON.stringify(m)); }catch(_){}
  }
  function lev(a,b){
    if(Math.abs(a.length-b.length)>1) return 2;
    let p=[];for(let j=0;j<=b.length;j++)p[j]=j;
    for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; }
    return p[b.length];
  }
  function detectUnits(longName){
    const raw=String(longName||'').trim(); if(!raw) return [];
    const sp=splitParen(raw), base=normName(raw);
    const out=[]; if(sp&&sp.unit) out.push(sp.unit);
    const mem=picks()[base]; if(mem&&!out.includes(mem)) out.push(mem);
    const sc=[], words=base.split(' '), last=words[words.length-1]||'';
    UCAT.forEach(c=>{
      let best=0;
      c.re.forEach(r=>{ if(r.re.test(base)){ const s=GEN.has(r.w)?3:r.w.length+(r.w===base?20:0)+(base.indexOf(r.w)===0?2:0); if(s>best) best=s; } });
      if(!best&&last.length>=3) c.k.forEach(w=>{ if(w.length>last.length&&w.indexOf(last)===0&&best<1) best=1; });   /* still typing: "temp" -> temperature */
      if(best) sc.push([best,c]);
    });
    if(!sc.length) UCAT.forEach(c=>{   /* typo tolerance: "temprature" -> temperature */
      if(words.some(w=>w.length>=5&&c.k.some(k=>k.indexOf(' ')<0&&k.length>=5&&lev(w,k)<=1))) sc.push([2,c]);
    });
    sc.sort((a,b)=>b[0]-a[0]);
    const thr=sc.length&&sc[0][0]>3?sc[0][0]*0.4:0;
    sc.filter(x=>x[0]>=thr).slice(0,3).forEach(x=>x[1].u.forEach(u=>{ if(!out.includes(u)) out.push(u); }));
    return out;
  }
  window.__psDetectUnits=detectUnits;
  /* typed text in the Units cell -> matching units from the whole library */
  /* full unit names so "kilopascal" or "joule" finds kPa / J in the Units cell */
  const UNAME={}; 'Pa=pascal kPa=kilopascal MPa=megapascal GPa=gigapascal hPa=hectopascal bar=bar mbar=millibar atm=atmosphere psi=pound_per_square_inch torr=torr mmHg=millimetre_of_mercury inHg=inch_of_mercury N=newton kN=kilonewton lbf=pound_force kgf=kilogram_force dyn=dyne J=joule kJ=kilojoule MJ=megajoule eV=electronvolt cal=calorie kcal=kilocalorie Wh=watt_hour kWh=kilowatt_hour BTU=british_thermal_unit erg=erg W=watt kW=kilowatt MW=megawatt hp=horsepower V=volt mV=millivolt kV=kilovolt A=ampere mA=milliampere µA=microampere Ω=ohm kΩ=kiloohm MΩ=megaohm S=siemens F=farad µF=microfarad nF=nanofarad pF=picofarad H=henry mH=millihenry C=coulomb T=tesla mT=millitesla G=gauss Oe=oersted Wb=weber Mx=maxwell Hz=hertz kHz=kilohertz MHz=megahertz GHz=gigahertz s=second ms=millisecond µs=microsecond ns=nanosecond min=minute h=hour day=day wk=week yr=year m=metre cm=centimetre mm=millimetre µm=micrometre nm=nanometre km=kilometre Å=angstrom in=inch ft=foot yd=yard mi=mile nmi=nautical_mile ly=light_year AU=astronomical_unit pc=parsec kg=kilogram g=gram mg=milligram µg=microgram lb=pound oz=ounce t=tonne Da=dalton L=litre mL=millilitre µL=microlitre gal=gallon qt=quart pt=pint floz=fluid_ounce K=kelvin °C=celsius °F=fahrenheit °R=rankine mol=mole mmol=millimole M=molar mM=millimolar µM=micromolar nM=nanomolar ppm=parts_per_million ppb=parts_per_billion cd=candela lx=lux lm=lumen Bq=becquerel Ci=curie Gy=gray Sv=sievert rem=rem dB=decibel rad=radian mrad=milliradian ° =degree P=poise cP=centipoise St=stokes cSt=centistokes Pa·s=pascal_second kn=knot mph=miles_per_hour Mach=mach Gal=galileo ha=hectare acre=acre bbl=barrel TEU=twenty_foot_equivalent_unit Jy=jansky DU=dobson_unit LUFS=loudness_units_full_scale AWG=american_wire_gauge dpi=dots_per_inch ppi=pixels_per_inch bps=bits_per_second B=byte kB=kilobyte MB=megabyte GB=gigabyte TB=terabyte KiB=kibibyte MiB=mebibyte GiB=gibibyte ozt=troy_ounce dwt=pennyweight ct=carat karat=karat denier=denier tex=tex NTU=nephelometric_turbidity_unit PSU=practical_salinity_unit Np=neper D=diopter dpt=dioptre HU=hounsfield_unit SPL=sound_pressure_level phon=phon sone=sone Eh=hartree Ry=rydberg a₀=bohr_radius MeV=megaelectronvolt keV=kiloelectronvolt GeV=gigaelectronvolt TeV=teraelectronvolt meV=millielectronvolt THz=terahertz sr=steradian fm=femtometre pb=picobarn nb=nanobarn fb=femtobarn mb=millibarn u=atomic_mass_unit Oe=oersted kOe=kilo_oersted mGal=milligal µGal=microgal D=debye ħ=reduced_planck_constant Pauling=pauling_scale Re=reynolds_number Ma=mach_number Pr=prandtl_number Nu=nusselt_number sfu=solar_flux_unit GM=goeppert_mayer rlu=reciprocal_lattice_units G₀=conductance_quantum MK=megakelvin Barrer=barrer GPU=gas_permeation_unit LMH=litres_per_square_metre_hour HV=vickers_hardness HRC=rockwell_c_hardness HB=brinell_hardness Wp=watt_peak kWp=kilowatt_peak Bd=baud baud=baud mAs=milliampere_second Ksp=solubility_product Kd=dissociation_constant PDI=polydispersity_index sats=satoshi BTC=bitcoin'.split(' ').forEach(p=>{ const i=p.indexOf('='); if(i>0) UNAME[p.slice(0,i)]=p.slice(i+1).replace(/_/g,' '); });
  window.__psUnitNames=UNAME;
  function filterUnits(q,name){
    q=String(q||'').trim().toLowerCase(); const pre=detectUnits(name), out=[];
    const add=u=>{ if(!out.includes(u)) out.push(u); };
    if(!q){ pre.forEach(add); return out; }
    pre.filter(u=>u.toLowerCase().indexOf(q)===0).forEach(add);
    UNIT_ALL.filter(x=>x.u.toLowerCase().indexOf(q)===0).forEach(x=>add(x.u));
    UNIT_ALL.filter(x=>x.c.k.some(w=>w.indexOf(q)===0)).forEach(x=>add(x.u));
    if(q.length>=3) UNIT_ALL.filter(x=>UNAME[x.u]&&UNAME[x.u].indexOf(q)>=0).forEach(x=>add(x.u));
    UNIT_ALL.filter(x=>x.u.toLowerCase().indexOf(q)>0).forEach(x=>add(x.u));
    return out;
  }
  window.__psFilterUnits=filterUnits;
  /* measurement system of a unit: SI/metric, CGS, FPS (foot-pound-second / US customary) or Other */
  const CGS=new Set('M⁻¹cm⁻¹ S·cm²/mol S·cm²/eq cm²/mol cm³(STP)/(cm²·s·cmHg) cm³(STP)·cm/(cm²·s·cmHg) mL/(mg·cm) cm²/g cm⁻¹ mGal µGal cm³/(g·s²) cm²/W cm³/C D Å³ W/(cm²·sr) cm⁻²s⁻¹sr⁻¹ erg/cm³ torr·L/(s·cm²) cm⁻³ cm⁴·s/photon cm²/g cm³/g rayl stilb dyn/cm dyn·cm Bi cm cm² cm³ g g/cm³ cm/s cm/s² Gal G Oe Mx dyn erg erg/s P cP St cSt cm²/s dyn/cm dyn·cm g·cm² g·cm/s emu emu/g emu/cm³ emu/mol cm³/mol cm⁻¹ cm⁻² cm⁻³ cm²/(V·s) cm²/Vs g/cm²·s Ba dyn/cm² Fr Bi dyn/cm² cm³/(mol·s) g·cm²/s'.split(' '));
  const FPS=new Set('GFD gas_mark BTU/(h·ft²) cu_in ci ipm sfm TPI UNC UNF pCi/L Wh/mi mi/kWh fpm ft/min lb/(hp·h) BTU/lb thou psi/ft in⁴ in³ in/s hp bhp ozt dwt gr bu/ac bu/acre lb/ac lbf/ft kip/ft plf klf tsf ksf scf scfh Mcf MMBtu fathom oz/yd² thread/in oz/t lb/t V/mil short_ton long_ton psi⁻¹ ft yd ft yd mi in mil µin lb oz st slug lbf kip pdl ft² in² yd² mi² acre ft³ in³ gal qt pt floz bbl cup tbsp tsp ft/s ft/s² in/s mph psi ksi Msi psf inHg °F °R BTU BTU/h hp ft·lbf lbf·ft lbf·in oz·in lb/ft³ lb/in³ lb/(ft·s) lb/h lb·ft² lb·ft/s lbf/in gpm cfm cfs mpg mi/gal gal/h ft²/s fc therm lbf·in BTU/(h·ft·°F) BTU/(h·ft²·°F) ksi·√in min/mi'.split(' '));
  const SIACC=new Set('m g s A K mol cd Hz N Pa J W C V F Ω S Wb T H lx lm Bq Gy Sv L M °C rad'.split(' '));
  const NOTSI=new Set(['ML','pH','pKa','pOH','ppm','ppb','ppt','PSU','NTU','FNU','FTU','JTU','cc']);
  const SIPRE='k M G T P m µ n p f d c h'.split(' ');
  const tokOK=t=>SIACC.has(t)||SIPRE.some(p=>t.indexOf(p)===0&&SIACC.has(t.slice(p.length)));
  function unitSystem(u){
    if(FPS.has(u)) return 'FPS';
    if(CGS.has(u)) return 'CGS';
    if(NOTSI.has(u)) return 'Other';
    const toks=u.match(/[A-Za-zµΩ°]+/g);
    return toks&&toks.every(tokOK)?'SI':'Other';
  }
  window.__psUnitSystem=unitSystem;
  /* order chips as SI -> CGS -> FPS/US -> Other, with a small label before each group */
  function unitGroups(list){
    const g={SI:[],CGS:[],FPS:[],Other:[]}, nm={SI:'SI',CGS:'CGS',FPS:'FPS / US',Other:'Other'}, out=[];
    list.forEach(u=>g[unitSystem(u)].push(u));
    ['SI','CGS','FPS','Other'].forEach(k=>{ if(g[k].length){ out.push({sys:nm[k],k}); g[k].slice(0,7).forEach(u=>out.push(u)); } });
    return out;
  }

  /* ---------- spelling suggestions (Long Name, Comments, chart title, axis labels) ---------- */
  const SPELL_WORDS="time temperature pressure volume mass length width height depth area density velocity speed acceleration force energy power voltage current resistance capacitance inductance frequency wavelength amplitude phase angle distance displacement position concentration absorbance intensity signal response sample measurement value values data count counts rate flow flux weight load stress strain torque momentum pressure humidity viscosity conductivity conductance resistivity permeability magnetic electric thermal optical acoustic mechanical chemical biological radiation radiance irradiance luminance brightness average mean median minimum maximum standard deviation error uncertainty variance total sum difference ratio percent percentage fraction normalized relative absolute initial final start end peak baseline background noise offset gain delay lag distribution probability population growth decay half life cycle period duration interval elapsed day days hour hours minute minutes second seconds month year date week morning evening night spectrum spectral wave waves pulse sound light heat cold hot warm cool water air gas liquid solid oil fuel steam vapor ice snow rain wind sea ocean river lake soil rock ground surface sodium potassium calcium magnesium chloride sulfate nitrate nitrogen oxygen hydrogen carbon dioxide monoxide methane ethanol glucose protein enzyme cell cells bacteria growth culture reaction yield conversion selectivity catalyst experiment test trial run control treatment group condition sensor probe detector channel input output reference calibration before after during between above below left right top bottom center centre upper lower inner outer front back first second third fourth high low medium large small long short fast slow positive negative linear logarithmic exponential horizontal vertical radial axial angular linear lateral longitudinal transverse x y z height elevation altitude depth latitude longitude temperature pH salinity turbidity conductivity oxygen dissolved sample name label title comment comments note notes units unit column row table graph chart plot axis legend daily weekly monthly yearly annual hourly measured calculated predicted observed expected estimated corrected raw filtered smoothed fitted flowrate rainfall precipitation evaporation radiation pressure discharge level stage storage runoff infiltration cooling heating melting boiling freezing mixing stirring pumping drying burning resolution accuracy precision sensitivity threshold range limit scale factor coefficient constant parameter variable function kinetic potential gravitational friction drag lift thrust pitch roll yaw rotation frequency harmonic resonance damping temp conc vol freq amp mag avg std dev err ref num min max the and for with from per over under into onto of in on at by to or not no yes".split(' ');
  const SPELL_MORE='planck boltzmann avogadro faraday coulomb ohm ampere kelvin celsius fahrenheit rankine newton joule watt pascal hertz tesla weber henry siemens becquerel gray sievert lumen lux candela mole einstein maxwell schrodinger heisenberg bohr rydberg stefan hubble hooke young poisson reynolds prandtl nusselt grashof froude mach strouhal knudsen gravity gravitational universal gas ideal specific latent enthalpy entropy internal free gibbs helmholtz heat capacity calorimetry conduction convection thermal expansion adiabatic isothermal isobaric isochoric isentropic equilibrium steady transient dynamic static kinetic potential work efficiency charge electron proton neutron photon atom atomic molecule molecular ion ionic isotope nuclear nucleus quantum particle plasma permittivity permeability dielectric impedance reactance admittance susceptance conductor insulator semiconductor diode transistor capacitor inductor resistor magnetization magnetism inductance flux polarization refraction reflection diffraction interference absorption emission scattering transmission transmittance reflectance absorbance fluorescence spin orbit orbital angular velocity momentum inertia moment centroid pendulum oscillation oscillator vibration molar molality molarity normality solubility dissociation titration buffer acidity alkalinity elastic plastic modulus shear tensile compressive compression tension bending buckling fatigue fracture hardness toughness ductility hydraulic pneumatic turbulent laminar turbulence vortex boundary layer pipe pump valve nozzle turbine compressor engine motor generator battery regression correlation covariance skewness kurtosis percentile quartile outlier residual histogram frequency sampling altitude pressure barometric dewpoint insolation albedo emissivity epsilon lambda sigma omega theta alpha beta gamma delta mu tau rho phi psi pi';
  const SPELL_SET=new Set(), SPELL_RANK=new Map(), spellIgnore=new Set();
  (function(){
    let i=0; const add=w=>{ w=String(w).toLowerCase(); if(w.length<2||!/^[a-z]+$/.test(w)||SPELL_SET.has(w)) return; SPELL_SET.add(w); SPELL_RANK.set(w,i++); };
    SPELL_WORDS.forEach(add);
    SPELL_MORE.split(' ').forEach(add);
    UCAT.forEach(c=>c.k.forEach(k=>String(k).split(/[^A-Za-z]+/).forEach(add)));
    Object.keys(UNAME).forEach(k=>String(UNAME[k]).split('_').forEach(add));
  })();
  const SPELL_ARR=Array.from(SPELL_SET);
  function osa(a,b){
    const n=a.length,m=b.length,d=[];
    for(let i=0;i<=n;i++) d[i]=[i]; for(let j=1;j<=m;j++) d[0][j]=j;
    for(let i=1;i<=n;i++) for(let j=1;j<=m;j++){
      d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);   /* swapped letters: "tiem" */
    }
    return d[n][m];
  }
  function spellKnown(w){
    if(SPELL_SET.has(w)) return true;
    const sf=['s','es','d','ed','ing','ly','er','ers','al','ion','ions','ity','ness','ment','ments'];
    for(const x of sf){
      if(w.length>x.length+2&&w.slice(-x.length)===x){
        const st=w.slice(0,-x.length);
        if(SPELL_SET.has(st)||SPELL_SET.has(st+'e')||(st.length>3&&st[st.length-1]===st[st.length-2]&&SPELL_SET.has(st.slice(0,-1)))) return true;
      }
    }
    return w.length>3&&w.slice(-3)==='ies'&&SPELL_SET.has(w.slice(0,-3)+'y');
  }
  function suggestWord(lw){
    const max=lw.length<=4?1:2, out=[];
    for(const v of SPELL_ARR){
      if(Math.abs(v.length-lw.length)>max||v.length<3) continue;
      const dd=osa(lw,v); if(dd===0||dd>max) continue;
      if(dd===2&&v[0]!==lw[0]) continue;
      out.push([dd*10+(v[0]!==lw[0]?6:0)-(dd===1&&v.length>lw.length?3:0)+SPELL_RANK.get(v)/10000,v]);   /* dropped letter ("tme") ranks first */
    }
    out.sort((a,b)=>a[0]-b[0]);
    return out.slice(0,3).map(x=>x[1]);
  }
  /* returns [{w,s,e,sg:[...]}] for misspelled words in txt; typing=true skips the word still being typed if it could be a prefix */
  function spellFix(txt,typing){
    const out=[], re=/[A-Za-z]+('[A-Za-z]+)?/g; let m;
    while((m=re.exec(txt))&&out.length<3){
      const w=m[0], s0=m.index, e0=s0+w.length;
      if(w.length<3||w.indexOf("'")>=0) continue;
      if(/[A-Z]/.test(w.slice(1))) continue;                       /* acronyms, kPa, camelCase */
      if(/[0-9_\/\^]/.test(txt[s0-1]||'')||/[0-9_\/\^]/.test(txt[e0]||'')) continue;   /* part of a unit/formula */
      const lw=w.toLowerCase();
      if(spellKnown(lw)||spellIgnore.has(lw)) continue;
      if(typing&&e0===txt.length&&SPELL_ARR.some(v=>v.length>lw.length&&v.indexOf(lw)===0)) continue;
      let sg=[];
      if(lw.length>4&&lw.slice(-1)==='s') sg=suggestWord(lw.slice(0,-1)).map(x=>x+'s');   /* plural typo: measurments -> measurements */
      if(!sg.length) sg=suggestWord(lw);
      if(!sg.length) continue;
      if(w[0]!==lw[0]) sg=sg.map(x=>x[0].toUpperCase()+x.slice(1));
      out.push({w:w,s:s0,e:e0,sg:sg});
    }
    return out;
  }
  window.__psSpellFix=spellFix;
  (function(){ const st=document.createElement('style'); st.textContent=
    '#unitChips .uc-sp{flex:0 0 100%;display:flex;flex-wrap:wrap;gap:4px;align-items:center}'+
    '#unitChips .uc-w{color:#b3261e;font-weight:700;text-decoration:underline wavy #b3261e}'+
    '#unitChips button.uc-fix{background:#fff3cd;border-color:#e0b64a;color:#6b4a00}'+
    '#unitChips button.uc-fix:hover,#unitChips button.uc-fix:active{background:#e0a100;color:#fff}'+
    '#unitChips button.uc-keep{min-width:0;height:24px;padding:0 7px;background:#f3f3f3;border-color:#ccc;color:#666;font:400 11px Arial,sans-serif}'+
    '#unitChips button.uc-keep:hover{background:#ddd;color:#000}';
    document.head.appendChild(st); })();

  /* suggestion chips: under Long Name while typing, and under Units */
  let chipBox=null;
  function hideChips(){ if(chipBox) chipBox.style.display='none'; }
  function showChips(d){
    const ci=+d.dataset.ci, c=columns[ci]; if(!c) return hideChips();
    const isLong=d.dataset.f==='longName', isCom=d.dataset.f==='comments', txt=d.textContent.replace(/\s+/g,' ').trim();
    const list=isCom?[]:(isLong?detectUnits(txt):filterUnits(d._typed?txt:'',c.longName));
    const sp=(isLong||isCom)?spellFix(d.textContent.replace(/\s+/g,' '),!!d._typed):[];
    if(!list.length&&!sp.length) return hideChips();
    if(!chipBox){
      chipBox=document.createElement('div'); chipBox.id='unitChips';
      document.body.appendChild(chipBox);
      const sw=document.getElementById('sheetWrap'); if(sw) sw.addEventListener('scroll',hideChips,{passive:true});
    }
    chipBox.innerHTML='';
    sp.forEach(it=>{
      const row=document.createElement('div'); row.className='uc-sp';
      const lb=document.createElement('span'); lb.innerHTML='Spelling: <span class="uc-w">'+escHdr(it.w)+'</span> \u2192'; row.appendChild(lb);
      const apply=(e,rep)=>{
        e.preventDefault(); e.stopPropagation();
        const t=d.textContent.replace(/\s+/g,' ');
        d.textContent=t.slice(0,it.s)+rep+t.slice(it.e); d._typed=true;
        try{ const r=document.createRange(); r.selectNodeContents(d); r.collapse(false); const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }catch(_){}
        msg('Spelling fixed: \u201c'+it.w+'\u201d \u2192 \u201c'+rep+'\u201d.'); showChips(d);
      };
      it.sg.forEach(x=>{ const b=document.createElement('button'); b.type='button'; b.className='uc-fix'; b.textContent=x;
        b.addEventListener('mousedown',e=>apply(e,x)); b.addEventListener('touchstart',e=>apply(e,x),{passive:false}); row.appendChild(b); });
      const k=document.createElement('button'); k.type='button'; k.className='uc-keep'; k.textContent='keep'; k.title='Not a mistake - stop flagging this word';
      const keep=e=>{ e.preventDefault(); e.stopPropagation(); spellIgnore.add(it.w.toLowerCase()); showChips(d); };
      k.addEventListener('mousedown',keep); k.addEventListener('touchstart',keep,{passive:false}); row.appendChild(k);
      chipBox.appendChild(row);
    });
    if(list.length) chipBox.insertAdjacentHTML('beforeend','<span class="uc-lbl">'+(isLong?'Suggested units for “'+escHdr(txt)+'”:':'Units'+(d._typed&&txt?' matching “'+escHdr(txt)+'”:':' for “'+escHdr(c.longName)+'”:'))+'</span>');
    unitGroups(list).forEach(u=>{
      if(typeof u==='object'){ const l=document.createElement('span'); l.className='uc-sys s-'+u.k; l.textContent=u.sys; chipBox.appendChild(l); return; }
      const b=document.createElement('button'); b.type='button'; b.textContent=u; if(UNAME[u]) b.title=UNAME[u];
      const pick=e=>{
        e.preventDefault(); e.stopPropagation();
        rememberUnit(c.longName&&!isLong?c.longName:txt,u);
        if(isLong){ snapshotState(); c.units=u; const ue=document.querySelector('#sheet .oc-meta[data-f="units"][data-ci="'+ci+'"]'); if(ue) ue.textContent=u; scheduleAutosave(); msg('Units of column '+c.name+' set to "'+u+'".'); hideChips(); }
        else { d.textContent=u; d.blur(); }
      };
      b.addEventListener('mousedown',pick); b.addEventListener('touchstart',pick,{passive:false});
      chipBox.appendChild(b);
    });
    chipBox.style.display='flex';
    const r=d.getBoundingClientRect(), w=chipBox.offsetWidth;
    chipBox.style.left=Math.max(4,Math.min(r.left,window.innerWidth-w-4))+'px';
    chipBox.style.top=(r.bottom+3)+'px';
  }
  function wire(){
    document.querySelectorAll('#sheet .oc-meta').forEach(d=>{
      ['mousedown','click','dblclick','keyup','touchstart'].forEach(ev=>d.addEventListener(ev,e=>e.stopPropagation()));
      /* select all text on focus so typing replaces it (works with touch keyboards too) */
      d.addEventListener('focus',()=>{
        d._orig=d.textContent;
        d._typed=false; if(d.dataset.f==='units'||d.dataset.f==='longName'||d.dataset.f==='comments') showChips(d); else hideChips();
        setTimeout(()=>{ try{ const r=document.createRange(); r.selectNodeContents(d); const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }catch(_){} },0);
      });
      d.addEventListener('input',()=>{ d._typed=true; if(d.dataset.f==='units'||d.dataset.f==='longName'||d.dataset.f==='comments') showChips(d); });
      /* paste as single-line plain text */
      d.addEventListener('paste',e=>{
        e.preventDefault();
        const t=((e.clipboardData||window.clipboardData).getData('text')||'').replace(/\s+/g,' ');
        document.execCommand('insertText',false,t);
      });
      d.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.key==='Enter'){ e.preventDefault(); d.blur(); }
        else if(e.key==='Escape'){ e.preventDefault(); d.textContent=d._orig!=null?d._orig:d.textContent; d.blur(); }
        else if(e.key==='Tab'){
          e.preventDefault();
          const f=d.dataset.f, nci=+d.dataset.ci+(e.shiftKey?-1:1);
          d.blur();
          setTimeout(()=>{ const n=document.querySelector('#sheet .oc-meta[data-f="'+f+'"][data-ci="'+nci+'"]'); if(n) n.focus(); },0);
        }
      });
      d.addEventListener('blur',()=>{
        hideChips();
        let ci=+d.dataset.ci, f=d.dataset.f, v=d.textContent.replace(/\s+/g,' ').trim(); const c=columns[ci];
        if(!c) return;
        if(f==='longName'){
          v=v.replace(/[<>]/g,'');   /* dropdowns build HTML from names, so no angle brackets */
          if(!v){ d.textContent=c.longName; return; }   /* a column must keep a name */
          if(c.longName===v) return;
          snapshotState();
          let note='';
          if(!c.units){                                   /* only fill units when they are still empty */
            const sp=splitParen(v);
            if(sp&&sp.unit){ v=sp.name; c.units=sp.unit; note='  Units set to "'+sp.unit+'" (taken from the brackets).'; }
            else { const g=detectUnits(v); if(g.length){ c.units=g[0]; note='  Units auto-set to "'+g[0]+'" - tap Units to pick another.'; } }
            if(c.units){ const u=document.querySelector('#sheet .oc-meta[data-f="units"][data-ci="'+ci+'"]'); if(u) u.textContent=c.units; }
          }
          c.longName=v; d.textContent=v;
          try{ refreshColumnSelectors(); }catch(_){}
          scheduleAutosave(); msg('Long Name of column '+c.name+' set to "'+v+'".'+note);
          return;
        }
        if((c[f]||'')===v) return;
        snapshotState(); c[f]=v; if(f==='units'&&v) rememberUnit(c.longName,v);
        if(f==='fx'&&v){ applyFx(ci,v); renderSheet(); }
        scheduleAutosave();
      });
    });
  }
  /* spelling suggestions for the chart title and axis label boxes */
  function showInputSpell(inp){
    const sp=spellFix(inp.value,document.activeElement===inp);
    if(!sp.length) return hideChips();
    if(!chipBox){
      chipBox=document.createElement('div'); chipBox.id='unitChips';
      document.body.appendChild(chipBox);
      const sw=document.getElementById('sheetWrap'); if(sw) sw.addEventListener('scroll',hideChips,{passive:true});
    }
    chipBox.innerHTML='';
    sp.forEach(it=>{
      const row=document.createElement('div'); row.className='uc-sp';
      const lb=document.createElement('span'); lb.innerHTML='Spelling: <span class="uc-w">'+escHdr(it.w)+'</span> \u2192'; row.appendChild(lb);
      const apply=(e,rep)=>{
        e.preventDefault(); e.stopPropagation();
        inp.value=inp.value.slice(0,it.s)+rep+inp.value.slice(it.e);
        try{ inp.setSelectionRange(inp.value.length,inp.value.length); }catch(_){}
        inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true}));
        msg('Spelling fixed: \u201c'+it.w+'\u201d \u2192 \u201c'+rep+'\u201d.'); showInputSpell(inp);
      };
      it.sg.forEach(x=>{ const b=document.createElement('button'); b.type='button'; b.className='uc-fix'; b.textContent=x;
        b.addEventListener('mousedown',e=>apply(e,x)); b.addEventListener('touchstart',e=>apply(e,x),{passive:false}); row.appendChild(b); });
      const k=document.createElement('button'); k.type='button'; k.className='uc-keep'; k.textContent='keep'; k.title='Not a mistake - stop flagging this word';
      const keep=e=>{ e.preventDefault(); e.stopPropagation(); spellIgnore.add(it.w.toLowerCase()); showInputSpell(inp); };
      k.addEventListener('mousedown',keep); k.addEventListener('touchstart',keep,{passive:false}); row.appendChild(k);
      chipBox.appendChild(row);
    });
    chipBox.style.display='flex';
    const r=inp.getBoundingClientRect(), w=chipBox.offsetWidth;
    chipBox.style.left=Math.max(4,Math.min(r.left,window.innerWidth-w-4))+'px';
    chipBox.style.top=(r.bottom+3)+'px';
  }
  ['chartTitle','xAxisLabelInput','yAxisLabelInput','zAxisLabelInput'].forEach(id=>{
    const el=document.getElementById(id); if(!el||el._spellWired) return; el._spellWired=true;
    el.addEventListener('focus',()=>showInputSpell(el));
    el.addEventListener('input',()=>showInputSpell(el));
    el.addEventListener('blur',hideChips);
  });
  const _rs=renderSheet;
  renderSheet=function(){ const r=_rs.apply(this,arguments); wire(); return r; };
  renderSheet();
  /* bottom toolbar wired to existing actions */
  const click=id=>()=>{const b=document.getElementById(id); if(b) b.click(); else msg('Action unavailable');};
  const items=[['⬉','Pointer',()=>msg('Pointer tool')],['🔍','Reset zoom',click('resetZoomBtn')],'|',
    ['┄','Add horizontal line',click('addHLineBtn')],['┆','Add vertical line',click('addVLineBtn')],['T','Add text',click('addTextBtn')],'|',
    ['📈','Plot',click('tbPlot')],['📄','Import data',click('tbImport')],['＋','Add column',click('tbAddCol')],['≡','Add 10 rows',click('tbAddRow')],'|',
    ['↶','Undo',click('tbUndo')],['↷','Redo',click('tbRedo')],['🖼','Export PNG',click('tbExportPng')],['⇩','Export CSV',click('tbExportCsv')]];
  const bar=document.createElement('div'); bar.id='obar';
  items.forEach(it=>{
    if(it==='|'){const s=document.createElement('span'); s.className='sep'; bar.appendChild(s); return;}
    const b=document.createElement('button'); b.textContent=it[0]; b.title=it[1]; b.onclick=it[2]; bar.appendChild(b);
  });
  /* old duplicate bottom bar removed in v20 */
})();

/* ---- Real actions for 5 toolbar icons: Sort Asc/Desc, Normalize, Smooth, Column Stats ---- */
window.__psIcons=(function(){
  const curCol=()=>{ const f=selFocus||selAnchor; const ci=f?f.ci:psDefaultCol(); return columns[ci]?ci:-1; };
  const nums=c=>c.values.map(v=>parseFloat(v));
  const fmt=v=>+v.toPrecision(6);
  return {
    sortasc(){ const ci=(selFocus||selAnchor)?curCol():0; if(ci<0) return setStatus('No column to sort.'); sortByColumn(ci,'asc'); },
    sortdesc(){ const ci=(selFocus||selAnchor)?curCol():0; if(ci<0) return setStatus('No column to sort.'); sortByColumn(ci,'desc'); },
    normalize(){
      const ci=curCol(); if(ci<0) return setStatus('Select a column first.');
      const c=columns[ci], a=nums(c).filter(v=>!isNaN(v));
      if(a.length<2) return setStatus('Column '+c.name+': need at least 2 numbers to normalize.');
      const mn=__psMin([...a]), mx=__psMax([...a]);
      if(mx===mn) return setStatus('Column '+c.name+': all values equal, cannot normalize.');
      snapshotState();
      c.values=c.values.map(v=>{ const n=parseFloat(v); return isNaN(n)?v:fmt((n-mn)/(mx-mn)); });
      renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){} setStatus('Normalized column '+c.name+' to 0–1.');
    },
    smooth(){
      const ci=curCol(); if(ci<0) return setStatus('Select a column first.');
      const c=columns[ci], n=nums(c);
      if(n.filter(v=>!isNaN(v)).length<3) return setStatus('Column '+c.name+': need at least 3 numbers to smooth.');
      snapshotState();
      c.values=c.values.map((v,i)=>{
        if(isNaN(n[i])) return v;
        let sum=0,k=0; for(let j=i-1;j<=i+1;j++){ if(j>=0&&j<n.length&&!isNaN(n[j])){ sum+=n[j]; k++; } }
        return fmt(sum/k);
      });
      renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){} setStatus('Smoothed column '+c.name+' (3-point moving average).');
    },
    stats(){
      const ci=curCol(); if(ci<0) return setStatus('Select a column first.');
      const c=columns[ci], a=numeric(c.values);
      if(!a.length) return setStatus('Column '+c.name+' has no numeric values.');
      setStatus('Column '+c.name+': N='+a.length+', mean='+fmt(mean(a))+', SD='+fmt(stdev(a))+', min='+fmt(__psMin([...a]))+', max='+fmt(__psMax([...a]))+', median='+fmt(median(a)));
    }
  };
})();


/* ---- Real actions for 10 more toolbar icons: Transpose, Baseline, FFT, Peaks, Find, Grid, Legend, Histogram, Pie, Delete ---- */
(function(){
  const H = window.__psIcons;
  const fmt = v=>+v.toPrecision(6);
  const curCol = ()=>{ const f=selFocus||selAnchor; const ci=f?f.ci:psDefaultCol(); return columns[ci]?ci:-1; };
  const nums = c=>c.values.map(v=>parseFloat(v));
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

  /* select a cell and scroll it into view (re-renders the virtualized window if needed) */
  function goTo(ci, ri){
    switchView('sheet');
    const table = document.getElementById('sheet');
    let inp = table.querySelector(`input[data-ci="${ci}"][data-ri="${ri}"]`);
    if(!inp && numRows > VIRTUALIZE_THRESHOLD){
      const wrap = document.getElementById('sheetWrap');
      psScrollToRow(wrap, ri);
      renderSheet();
      inp = table.querySelector(`input[data-ci="${ci}"][data-ri="${ri}"]`);
    }
    selAnchor = {ci, ri}; selFocus = {ci, ri};
    updateSelectionVisual();
    if(inp) inp.scrollIntoView({block:'center', inline:'center'});
  }

  /* 1. Transpose: rows become columns and columns become rows (undoable) */
  H.transpose = function(){
    const R = numRows, C = columns.length;
    if(R > 200) return setStatus('Transpose: '+R+' rows would become '+R+' columns (limit 200).');
    snapshotState();
    const nc = [];
    for(let r=0;r<R;r++){
      nc.push({ name: colLetter(r%26)+(r>=26?Math.floor(r/26):''), longName:'Row '+(r+1), type: r===0?'X':'Y',
                values: columns.map(c=>c.values[r]!==undefined?c.values[r]:'') });
    }
    columns = nc; numRows = C;
    window._excludedRowIndices = new Set();
    selAnchor = selFocus = null;
    syncActiveSheetFromState();
    renderSheet(); applyGraphToUI(activeGraphIdx); scheduleAutosave();
    setStatus('Transposed worksheet: now '+numRows+' rows × '+columns.length+' columns (Undo to revert).');
  };

  /* 2. Baseline: subtract a straight line drawn between the first and last point of the column */
  H.baseline = function(){
    const ci = curCol(); if(ci<0) return setStatus('Select a column first.');
    const c = columns[ci], y = nums(c);
    const idx = y.map((v,i)=>isNaN(v)?-1:i).filter(i=>i>=0);
    if(idx.length<3) return setStatus('Column '+c.name+': need at least 3 numbers for baseline correction.');
    const i0 = idx[0], i1 = idx[idx.length-1];
    let xs = y.map((_,i)=>i);                       // fall back to row number
    const xci = columns.findIndex((k,j)=>j!==ci && k.type==='X');
    if(xci>=0){
      const xv = nums(columns[xci]);
      if(!isNaN(xv[i0]) && !isNaN(xv[i1]) && xv[i1]!==xv[i0]) xs = xv;
    }
    const slope = (y[i1]-y[i0])/(xs[i1]-xs[i0]);
    const out = y.map((v,i)=> (isNaN(v)||isNaN(xs[i])) ? '' : fmt(v-(y[i0]+slope*(xs[i]-xs[i0]))));
    snapshotState();
    const nc = {name: generateUniqueColName(), longName: c.longName+' (baseline-corrected)', type:'Y', values: out};
    columns.push(nc);
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Baseline removed from '+c.name+' → new column '+nc.name+' (line through first and last point).');
  };

  /* 3. FFT: magnitude spectrum of the current column, added as two new columns */
  H.fft = function(){
    const ci = curCol(); if(ci<0) return setStatus('Select a column first.');
    const c = columns[ci], v = numeric(c.values);
    if(v.length<4) return setStatus('Column '+c.name+': need at least 4 numbers for FFT.');
    const used = v.slice(0,512);
    const mags = dft(used);
    const [nx, ny] = generateUniqueColNames(2);
    snapshotState();
    columns.push({name:nx, longName:'Freq bin', type:'X', values: mags.map((_,i)=>i)});
    columns.push({name:ny, longName:c.longName+' |FFT|', type:'Y', values: mags.map(m=>String(+m.toPrecision(8)))});
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('FFT of '+c.name+' ('+used.length+' samples'+(v.length>512?', first 512 only':'')+') → columns '+nx+' / '+ny+'.');
  };

  /* 4. Peaks: list every local maximum of the current column and jump to the first one */
  H.peaks = function(){
    const ci = curCol(); if(ci<0) return setStatus('Select a column first.');
    const c = columns[ci], y = nums(c), peaks = [];
    for(let r=1;r<y.length-1;r++){
      if(isNaN(y[r-1])||isNaN(y[r])||isNaN(y[r+1])) continue;
      if(y[r]>y[r-1] && y[r]>y[r+1]) peaks.push({row:r+1, v:y[r]});
    }
    if(!peaks.length) return setStatus('Column '+c.name+': no local maxima found.');
    const top = [...peaks].sort((a,b)=>b.v-a.v);
    showStub('Peaks in column '+c.name+' — '+c.longName,
      '<p class="small">'+peaks.length+' local maxima. Highest first (row numbers match the worksheet).</p><div class="statgrid">'+
      top.slice(0,30).map(p=>'<div class="k">Row '+p.row+'</div><div class="v">'+fmt(p.v)+'</div>').join('')+'</div>'+
      (peaks.length>30?'<p class="small">…and '+(peaks.length-30)+' more.</p>':''));
    goTo(ci, top[0].row-1);
    setStatus('Peaks in '+c.name+': '+peaks.length+' found, highest at row '+top[0].row+' ('+fmt(top[0].v)+').');
  };

  /* 5. Find: search every cell; pressing OK again with the same text jumps to the next match */
  let lastFind = '';
  H.find = function(){
    showPrompt('Find in worksheet',
      '<label>Find what<br><input class="num" style="width:100%" id="pFindTxt" value="'+esc(lastFind).replace(/"/g,'&quot;')+'"></label><br><br>'+
      '<label><input type="checkbox" id="pFindCase"> Match case</label>', ()=>{
      const q = document.getElementById('pFindTxt').value;
      const cs = document.getElementById('pFindCase').checked;
      if(!q) return;
      lastFind = q;
      const needle = cs ? q : q.toLowerCase();
      const hits = [];
      for(let r=0;r<numRows;r++) for(let ci=0;ci<columns.length;ci++){
        let s = String(columns[ci].values[r]===undefined?'':columns[ci].values[r]); if(!cs) s = s.toLowerCase();
        if(s.includes(needle)) hits.push({ci, ri:r});
      }
      if(!hits.length) return setStatus('Find: "'+q+'" not found.');
      const f = selFocus||{ci:-1,ri:-1};
      let k = hits.findIndex(h=> h.ri>f.ri || (h.ri===f.ri && h.ci>f.ci));
      if(k<0) k = 0;
      goTo(hits[k].ci, hits[k].ri);
      setStatus('Find: match '+(k+1)+' of '+hits.length+' — cell '+columns[hits[k].ci].name+(hits[k].ri+1)+'. Click Find again for the next one.');
    });
  };

  /* 6. Grid: cycle gridlines None → Solid → Dashed */
  H.grid = function(){
    const s = document.getElementById('showGrid');
    const order = ['none','solid','dashed'];
    s.value = order[(order.indexOf(s.value)+1)%order.length];
    syncActiveGraphFromUI();
    if(psGraphShown()) plotGraph();
    setStatus('Gridlines: '+s.value+(psGraphShown()?'.':' (applies on next Plot).'));
  };

  /* 7. Legend: show / hide */
  H.legend = function(){
    const cb = document.getElementById('showLegend');
    cb.checked = !cb.checked;
    syncActiveGraphFromUI();
    if(psGraphShown()) plotGraph();
    setStatus('Legend '+(cb.checked?'shown':'hidden')+(psGraphShown()?'.':' (applies on next Plot).'));
  };

  /* 8 & 9. Histogram and Pie: switch graph type and plot the current X/Y selection */
  function plotAs(type, label){
    const sel = document.getElementById('chartTypeSelect');
    sel.value = type;
    sel.dispatchEvent(new Event('change'));
    switchView('graph');
    plotGraph();
    setStatus('Plotted as '+label+' (uses the Y column(s) ticked on the Graph tab).');
  }
  H.hist = ()=>plotAs('histogram','Histogram');
  H.pie  = ()=>plotAs('pie','Pie');

  /* 10. Delete: clear the selected cells (undoable) */
  H.del = function(){
    const b = selRangeBounds(); if(!b) return setStatus('Select cells first, then click Delete.');
    snapshotState();
    let n = 0;
    for(let ci=b.ciMin; ci<=b.ciMax; ci++) for(let ri=b.riMin; ri<=b.riMax; ri++){
      if(columns[ci] && columns[ci].values[ri]!=='' && columns[ci].values[ri]!==undefined){ columns[ci].values[ri]=''; n++; }
    }
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Cleared '+n+' cell(s) (Undo to restore).');
  };
})();


/* ---- Real actions for 10 more toolbar icons: Save, Open, Print, Copy, Cut, Curve Fit, Set Column Values, Zoom In/Out, Mask ---- */
(function(){
  const H = window.__psIcons;
  const curCol = ()=>{ const f=selFocus||selAnchor; const ci=f?f.ci:psDefaultCol(); return columns[ci]?ci:-1; };

  /* 1. Save Project: download the whole project (sheets, graphs, styles) as JSON */
  H.save = function(){ saveProject(); };

  /* 2. Open: pick a saved PlotStudio project (.json) and load it */
  H.open = function(){ document.getElementById('fileInputProject').click(); };

  /* 3. Print: send the current view to the printer / "Save as PDF" */
  const PKEY='ps-print-opts', PD={mode:'g',paper:'A4',orient:'auto',gsize:'fit',dec:'auto',rows:'all',scols:'all',title:true,foot:true,grid:true};
  const loadP=()=>{ let o={}; try{ o=JSON.parse(localStorage.getItem(PKEY)||'{}'); }catch(e){} return Object.assign({},PD,o); };
  H.print = function(){
    const O=loadP();
    const old=document.getElementById('psPrintOpt'); if(old) old.remove();
    const ov=document.createElement('div'); ov.id='psPrintOpt';
    ov.style.cssText='position:fixed;inset:0;z-index:2147482500;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:10px';
    const MODES=[['g','Graph only'],['gs','Graph + statistics values'],['gd','Graph + data points'],['gds','Graph + data points + statistics values'],['ds','Data points + statistics values']];
    const sel=(id,l,a,v)=>'<div style="display:flex;gap:8px;align-items:center;margin:5px 0"><label style="flex:0 0 108px;font-size:13px">'+l+'</label><select id="'+id+'" style="flex:1;padding:6px;font:inherit">'+a.map(x=>'<option value="'+x[0]+'"'+(String(x[0])===String(v)?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></div>';
    const chk=(id,l,v)=>'<label style="display:flex;gap:8px;align-items:center;margin:4px 0;font-size:13px"><input type="checkbox" id="'+id+'"'+(v?' checked':'')+'> '+l+'</label>';
    ov.innerHTML='<div style="background:var(--panel,#fff);color:var(--ink,#111);border-radius:12px;padding:14px;width:min(440px,100%);max-height:94vh;overflow:auto;font:14px system-ui,sans-serif"><h3 style="margin:0 0 6px">Print</h3>'+
     '<div style="font-size:12px;opacity:.7;text-transform:uppercase;margin:6px 0 2px">What to print</div>'+
     MODES.map(m=>'<label style="display:flex;gap:10px;align-items:center;padding:7px 2px;cursor:pointer"><input type="radio" name="psPm" value="'+m[0]+'"'+(O.mode===m[0]?' checked':'')+'> '+m[1]+'</label>').join('')+
     '<div style="font-size:12px;opacity:.7;text-transform:uppercase;margin:10px 0 2px">Page</div>'+
     sel('ppPaper','Paper',[['A4','A4'],['Letter','US Letter'],['A3','A3'],['Legal','Legal']],O.paper)+
     sel('ppOri','Orientation',[['auto','Automatic'],['portrait','Portrait'],['landscape','Landscape']],O.orient)+
     sel('ppG','Graph size',[['fit','Fit to page'],['l','Large (70%)'],['m','Medium (50%)'],['s','Small (35%)']],O.gsize)+
     '<div style="font-size:12px;opacity:.7;text-transform:uppercase;margin:10px 0 2px">Tables</div>'+
     sel('ppDec','Decimals',[['auto','Automatic'],['2','2'],['3','3'],['4','4'],['6','6']],O.dec)+
     sel('ppRows','Data rows',[['all','All rows'],['50','First 50'],['100','First 100'],['500','First 500']],O.rows)+
     sel('ppSc','Statistics for',[['all','All numeric columns'],['xy','Plotted X / Y columns only']],O.scols)+
     chk('ppT','Show title at top',O.title)+chk('ppF','Show date & PlotStudio footer',O.foot)+chk('ppGr','Table grid lines',O.grid)+
     '<div style="display:flex;gap:8px;margin-top:12px"><button id="psPmC" style="flex:1;padding:10px">Cancel</button><button id="psPmGo" style="flex:2;padding:10px;background:#2a8bb5;color:#fff;border:0;border-radius:8px;font-weight:600">Print</button></div></div>';
    document.body.appendChild(ov);
    const g=id=>ov.querySelector('#'+id);
    g('psPmC').onclick=()=>ov.remove();
    ov.addEventListener('mousedown',e=>{ if(e.target===ov) ov.remove(); });
    g('psPmGo').onclick=()=>{
      const o={mode:ov.querySelector('input[name=psPm]:checked').value,paper:g('ppPaper').value,orient:g('ppOri').value,gsize:g('ppG').value,dec:g('ppDec').value,rows:g('ppRows').value,scols:g('ppSc').value,title:g('ppT').checked,foot:g('ppF').checked,grid:g('ppGr').checked};
      try{ localStorage.setItem(PKEY,JSON.stringify(o)); }catch(e){}
      ov.remove(); doPrint(o);
    };
  };

  function doPrint(o){
    const mode=o.mode;
    const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const hasG=mode!=='ds', showData=(mode==='gd'||mode==='gds'||mode==='ds'), showStats=(mode==='gs'||mode==='gds'||mode==='ds');
    let img='';
    if(hasG){
      if(window.PSExport){
        if(!window.PSExport.hasGraph()){ setStatus('Plot a graph first, or choose "Data points + statistics values".'); return; }
        try{ img = window.PSExport.capturePngUrl({scale:3, bg:'#ffffff', title:false}); }catch(e){ setStatus('Could not prepare the graph for printing: '+e.message); }
      } else {
        const ch=(window.Chart&&Chart.getChart)?Chart.getChart('mainChart'):null;
        if(!ch){ setStatus('Plot a graph first, or choose "Data points + statistics values".'); return; }
        img=ch.canvas.toDataURL('image/png');
      }
      if(!img) return;
    }
    const tEl=document.getElementById('chartTitle'), title=(tEl&&tEl.value)||'PlotStudio';
    const isNum=v=>v!==''&&v!=null&&isFinite(v);
    const D=o.dec==='auto'?null:+o.dec;
    const f=v=>{ if(!isFinite(v)) return '—'; const a=Math.abs(v); if(a!==0&&(a>=1e9||a<1e-6)) return v.toExponential(D==null?4:D); return D==null?String(+v.toPrecision(7)):v.toFixed(D); };
    const colsAll=columns.map((c,ci)=>({c,ci,vals:(c.values||[])}));
    let html='';
    if(o.title) html+='<div class="pg-h">'+esc(title)+'</div>';
    if(img) html+='<div class="pg-g"><img src="'+img+'"></div>';
    if(showStats){
      let sc=colsAll.filter(x=>x.vals.some(isNum));
      if(o.scols==='xy') sc=sc.filter(x=>x.c.type==='X'||x.c.type==='Y');
      let rows='';
      sc.forEach(x=>{
        const v=x.vals.filter(isNum).map(Number), n=v.length; if(!n) return;
        const sum=v.reduce((a,b)=>a+b,0), mean=sum/n, sd=n>1?Math.sqrt(v.reduce((a,b)=>a+(b-mean)*(b-mean),0)/(n-1)):NaN;
        const so=v.slice().sort((a,b)=>a-b), med=n%2?so[(n-1)/2]:(so[n/2-1]+so[n/2])/2;
        rows+='<tr><td>'+esc(x.c.name)+' — '+esc(x.c.longName)+'</td><td>'+n+'</td><td>'+f(mean)+'</td><td>'+f(sd)+'</td><td>'+f(sd/Math.sqrt(n))+'</td><td>'+f(so[0])+'</td><td>'+f(med)+'</td><td>'+f(so[n-1])+'</td><td>'+f(sum)+'</td></tr>';
      });
      html+='<h3>Statistics values</h3>'+(rows?'<table class="pg-t"><thead><tr><th>Column</th><th>N</th><th>Mean</th><th>SD</th><th>SE</th><th>Min</th><th>Median</th><th>Max</th><th>Sum</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p>No numeric data to summarise.</p>');
    }
    if(showData){
      const used=colsAll.filter(x=>x.vals.some(v=>v!==''&&v!=null));
      let last=-1; used.forEach(x=>x.vals.forEach((v,r)=>{ if(v!==''&&v!=null&&r>last) last=r; }));
      if(!used.length||last<0) html+='<h3>Data points</h3><p>The worksheet is empty.</p>';
      else{
        const total=last+1, lim=o.rows==='all'?total:Math.min(total,+o.rows);
        let t='<thead><tr><th>#</th>'+used.map(x=>'<th>'+esc(x.c.longName||x.c.name)+'<br><small>'+esc(x.c.name)+'</small></th>').join('')+'</tr></thead><tbody>';
        for(let r=0;r<lim;r++) t+='<tr><td>'+(r+1)+'</td>'+used.map(x=>{const v=x.vals[r];return '<td>'+(isNum(v)?esc(f(+v)):esc(v))+'</td>';}).join('')+'</tr>';
        html+='<h3>Data points ('+(lim<total?'first '+lim+' of '+total:total)+' rows)</h3><table class="pg-t pg-d">'+t+'</tbody></table>';
      }
    }
    if(o.foot) html+='<div class="pg-f">Printed from PlotStudio · '+esc(new Date().toLocaleString())+'</div>';
    const land=o.orient==='landscape'||(o.orient==='auto'&&mode==='g');
    const gs={fit:'100%',l:'70%',m:'50%',s:'35%'}[o.gsize]||'100%';
    const alone=mode==='g';
    let st=document.getElementById('psPgCss');
    if(!st){ st=document.createElement('style'); st.id='psPgCss'; document.head.appendChild(st); }
    st.textContent='#psPrintGraph{display:none}@media print{@page{size:'+o.paper+' '+(land?'landscape':'portrait')+';margin:10mm}html,body{background:#fff!important;height:auto!important;overflow:visible!important}body.ps-pg>*:not(#psPrintGraph){display:none!important}#psPrintGraph{display:block!important;color:#000;font:12px system-ui,sans-serif}#psPrintGraph .pg-h{font-size:18px;font-weight:700;text-align:center;margin-bottom:8px}#psPrintGraph h3{font-size:14px;margin:14px 0 6px;break-after:avoid}#psPrintGraph .pg-g{text-align:center;'+(alone?'height:86vh;display:flex;align-items:center;justify-content:center':'break-inside:avoid')+'}#psPrintGraph .pg-g img{width:'+(o.gsize==='fit'?'auto':gs)+';max-width:100%;max-height:'+(alone&&o.gsize==='fit'?'100%':(o.gsize==='fit'?(land?'110mm':'125mm'):'none'))+';object-fit:contain}#psPrintGraph table{border-collapse:collapse;width:100%}#psPrintGraph th,#psPrintGraph td{border:'+(o.grid?'1px solid #888':'0;border-bottom:1px solid #ddd')+';padding:2px 5px;text-align:right}#psPrintGraph td:first-child,#psPrintGraph th:first-child{text-align:left}#psPrintGraph thead{display:table-header-group}#psPrintGraph tr{break-inside:avoid}#psPrintGraph .pg-d{font-size:10px}#psPrintGraph .pg-f{margin-top:12px;font-size:10px;color:#555;text-align:center}}';
    let box=document.getElementById('psPrintGraph');
    if(!box){ box=document.createElement('div'); box.id='psPrintGraph'; document.body.appendChild(box); }
    box.innerHTML=html;
    const done=()=>{ document.body.classList.remove('ps-pg'); box.innerHTML=''; window.removeEventListener('afterprint',done); };
    window.addEventListener('afterprint',done);
    document.body.classList.add('ps-pg');
    setStatus('Opening print dialog…');
    const im=box.querySelector('img');
    const go=()=>{ try{ window.print(); }catch(e){ done(); setStatus('Print is blocked here — use Export (PDF) instead.'); } };
    if(im&&im.decode) im.decode().then(go,go); else go();
  }

  /* 4. Copy: copy the selected cells to the clipboard as tab-separated text (pastes cleanly into spreadsheets) */
  H.copy = function(){
    if(!selRangeBounds()) return setStatus('Select cells first, then click Copy.');
    copySelection();
  };

  /* 5. Cut: copy the selection, then clear it (undoable) */
  H.cut = function(){
    const b = selRangeBounds(); if(!b) return setStatus('Select cells first, then click Cut.');
    copySelection();
    snapshotState();
    for(let ci=b.ciMin; ci<=b.ciMax; ci++) for(let ri=b.riMin; ri<=b.riMax; ri++){
      if(columns[ci]) columns[ci].values[ri] = '';
    }
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Cut '+(b.ciMax-b.ciMin+1)*(b.riMax-b.riMin+1)+' cell(s) to the clipboard (Undo to restore).');
  };

  /* 6. Nonlinear Curve Fit: run the fit using the X / Y columns and model chosen on the Graph tab */
  H.fit = function(){
    switchView('graph');
    runFit();
  };

  /* 7. Set Column Values: fill the current column from a formula, e.g.  sin(A)*2 + B  (i = row number) */
  H.fx = function(prefill){
    const ci0 = curCol(); if(ci0<0) return setStatus('Select a column first.');
    const c0 = columns[ci0];
    const esc = t=>String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
    const start = typeof prefill==='string' ? prefill : (c0.fx ? c0.name+' = '+c0.fx : '');
    const colOpts = columns.map((k,i)=>'<option value="'+i+'"'+(i===ci0?' selected':'')+'>'+psEsc(k.name)+(k.longName?' — '+esc(k.longName):'')+'</option>').join('');
    const chips = ['C = A + B','B = lag(A, 1)','B = movavg(A, 3)','B = pctchange(A)','B = Sheet1!B * 2','B = datediff(A, A[1], "days")','A = linspace(0, 10)','B = zscore(A)','B = rollstd(A, 3)','B = if(A>5, 1, 0)']
      .map(x=>'<button type="button" class="btn pfx-chip" style="padding:1px 6px;margin:2px 3px 0 0;font-size:11px">'+esc(x)+'</button>').join('');
    const FN = [
      ['Sequences & Refs',['linspace(0,10)','seq(1,0.5)','Col(A)','Sheet1!B',"'Sheet 2'!Col(A)"]],
      ['Date / Time',['datediff(A, A[1], "days")','dateadd(A, 7, "days")','datefmt(A, "YYYY-MM-DD")','year(A)','month(A)','day(A)','hour(A)','minute(A)','second(A)','weekday(A)','dayofyear(A)','epoch(A)','date(2026,11,28)','today()','now()']],
      ['Vector / Rolling / Signal',['lag(A,1)','lead(A,1)','diff(A)','diff2(A)','pctchange(A)','cumsum(A)','cumprod(A)','cummin(A)','cummax(A)','movavg(A,3)','rollsum(A,3)','rollstd(A,3)','rollmin(A,3)','rollmax(A,3)','rollmedian(A,3)','ema(A,0.25)','interp(A)','rank(A)','zscore(A)','normalize(A,0,1)']],
      ['Whole column / Pairwise',['sum(A)','mean(A)','median(A)','std(A)','var(A)','iqr(A)','mad(A)','geomean(A)','rms(A)','count(A)','min(A)','max(A)','first(A)','last(A)','percentile(A,90)','corr(A,B)','cov(A,B)','dot(A,B)']],
      ['Math',['sin(','cos(','tan(','asin(','acos(','atan(','atan2(y,x)','sinh(','cosh(','tanh(','exp(','ln(','log(','log2(','sqrt(','cbrt(','abs(','pow(a,b)','mod(a,b)','sq(','inv(','fact(','erf(','hypot(a,b)']],
      ['Rounding & Missing',['round(x,2)','floor(','ceil(','trunc(','sign(','clamp(x,lo,hi)','coalesce(A,0)','isnan(A)','isempty(A)']],
      ['Angles',['sind(','cosd(','tand(','rad(','deg(']],
      ['Logic & Strings',['if(cond,a,b)','min(a,b)','max(a,b)','streq(A,"txt")','contains(A,"txt")','concat(A,"_",B)','upper(A)','lower(A)']],
      ['Random & Constants',['rand()','randn()','pi','e','i','n']]
    ];
    const fnOpts = '<option value="">Insert function…</option>'+FN.map(g=>'<optgroup label="'+g[0]+'">'+g[1].map(f=>'<option>'+esc(f)+'</option>').join('')+'</optgroup>').join('');
    const otherSheetOpts = sheets.filter((s,idx)=>idx!==activeSheetIdx && s && s.columns).map(s=>{
      const q = /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(s.name) ? s.name : ("'"+s.name+"'");
      return '<optgroup label="Sheet: '+esc(s.name)+'">'+s.columns.map(k=>'<option value="'+esc(q+'!'+k.name)+'">'+esc(q+'!'+k.name)+' — '+esc(k.longName||k.name)+'</option>').join('')+'</optgroup>';
    }).join('');
    const colInsOpts = '<option value="">Insert column…</option><optgroup label="Active sheet">'+columns.map(k=>'<option>'+esc(k.name)+'</option>').join('')+'</optgroup>'+otherSheetOpts;
    const hist = psfHistory();
    const histOpts = '<option value="">Recent equations…</option>'+hist.map(h=>'<option>'+esc(h)+'</option>').join('');
    showPrompt('Set Column Values (equation)',
      '<label>Fill column<br><select class="num" style="width:100%" id="pFxCol">'+colOpts+'</select></label><br><br>'+
      '<label>Equation<br><input class="num" style="width:100%;font-family:monospace" id="pFxExpr" value="'+esc(start)+'" placeholder="C = A + B     or     D = sin(A*B)/C" autocomplete="off" spellcheck="false"></label>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><select class="num" id="pFxFn" style="flex:1;min-width:120px">'+fnOpts+'</select><select class="num" id="pFxColIns" style="flex:1;min-width:110px">'+colInsOpts+'</select>'+(hist.length?'<select class="num" id="pFxHist" style="flex:2;min-width:150px">'+histOpts+'</select>':'')+'</div>'+
      '<div id="pFxPrev" class="small" style="margin-top:8px;min-height:3.2em;white-space:pre-wrap"></div>'+
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:4px 0">'+
        '<label>Rows <input class="num" id="pFxR1" style="width:54px" placeholder="all"> to <input class="num" id="pFxR2" style="width:54px" placeholder="all"></label>'+
        '<label><input type="checkbox" id="pFxLive" checked> Keep updated when data changes</label></div>'+
      '<p class="small" style="margin:6px 0 2px">Type the target first (<b>C = …</b>) or just the formula to fill the selected column. A new letter (<b>E = …</b>) creates a column. '+
      'Use column letters, <b>i</b> (row no.), <b>A[i-1]</b> (previous row), <b>^</b> for powers. Blank cells give blank results.</p>'+
      '<div>'+chips+'</div>', ()=>{
      const expr = document.getElementById('pFxExpr').value.trim();
      if(!expr) return setStatus('Enter an equation, for example C = A + B.');
      const sel = +document.getElementById('pFxCol').value;
      const r1 = parseInt(document.getElementById('pFxR1').value), r2 = parseInt(document.getElementById('pFxR2').value);
      const range = (isNaN(r1)&&isNaN(r2)) ? null : [isNaN(r1)?1:r1, isNaN(r2)?1e9:r2];
      try{ setStatus(psfApply(expr, sel, document.getElementById('pFxLive').checked, range)); }
      catch(e){ setStatus('Set Column Values: '+e.message); setTimeout(()=>H.fx(expr),0); }
    });
    const inp = document.getElementById('pFxExpr'), prev = document.getElementById('pFxPrev'), selEl = document.getElementById('pFxCol');
    const getRange = ()=>{ const r1=parseInt(document.getElementById('pFxR1').value), r2=parseInt(document.getElementById('pFxR2').value); return (isNaN(r1)&&isNaN(r2))?null:[isNaN(r1)?1:r1, isNaN(r2)?1e9:r2]; };
    const update = ()=>{
      const t = inp.value.trim();
      if(!t){ prev.style.color=''; prev.textContent='Preview appears here.'; return; }
      try{
        const comp = psfCompile(t, +selEl.value), res = psfEvaluate(comp, 0, getRange());
        const first = res.out.map((v,i)=>[i,v]).filter(x=>x[1]!==undefined).slice(0,6).map(x=>x[1]===''?'(blank)':x[1]).join(',   ');
        prev.style.color=''; prev.textContent = (comp.ci===-2?'Will create new column '+comp.newName:'Will fill column '+columns[comp.ci].name)+'  ('+res.rows+' rows).  First rows:  '+first+'  …';
      }catch(e){ prev.style.color='#c0392b'; prev.textContent = '⚠ '+e.message; }
    };
    const insertAtCaret = txt=>{
      const a = inp.selectionStart==null?inp.value.length:inp.selectionStart, b = inp.selectionEnd==null?a:inp.selectionEnd;
      inp.value = inp.value.slice(0,a)+txt+inp.value.slice(b);
      const pos = a+txt.length; inp.focus(); try{ inp.setSelectionRange(pos,pos); }catch(_){}
      update();
    };
    inp.addEventListener('input', update); selEl.addEventListener('change', update);
    ['pFxR1','pFxR2'].forEach(id=>document.getElementById(id).addEventListener('input', update));
    document.getElementById('pFxFn').addEventListener('change', e=>{ if(e.target.value) insertAtCaret(e.target.value); e.target.value=''; });
    document.getElementById('pFxColIns').addEventListener('change', e=>{ if(e.target.value) insertAtCaret(e.target.value); e.target.value=''; });
    const hs = document.getElementById('pFxHist'); if(hs) hs.addEventListener('change', e=>{ if(e.target.value){ inp.value=e.target.value; update(); inp.focus(); } e.target.value=''; });
    inp.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); document.getElementById('promptOk').click(); } });
    document.querySelectorAll('.pfx-chip').forEach(b=>b.addEventListener('click', ()=>{ inp.value=b.textContent; update(); inp.focus(); }));
    update();
  };

  /* 8 & 9. Zoom In / Zoom Out: scale the graph axes around the centre (use Reset Zoom to undo) */
  function zoomBy(f){
    if(!chartIsZoomable()) return setStatus('Plot a Line, Bar, Scatter or Bubble graph first, then zoom.');
    const xs = chart.scales.x, ys = chart.scales.y;
    if(!xs || !ys) return;
    const cx = (xs.min+xs.max)/2, cy = (ys.min+ys.max)/2;
    const nxMin = cx-(cx-xs.min)*f, nxMax = cx+(xs.max-cx)*f;
    const nyMin = cy-(cy-ys.min)*f, nyMax = cy+(ys.max-cy)*f;
    if(!(nxMax-nxMin>1e-12*Math.max(1e-290,Math.abs(cx))) || !(nyMax-nyMin>1e-12*Math.max(1e-290,Math.abs(cy)))) return setStatus(f<1 ? 'Cannot zoom in any further.' : 'Cannot zoom out any further.');
    chart.options.scales.x.min = nxMin; chart.options.scales.x.max = nxMax;
    chart.options.scales.y.min = nyMin; chart.options.scales.y.max = nyMax;
    resampleDynamicFitCurves([nxMin, nxMax]);
    chart.update('none');
    setStatus(f<1 ? 'Zoomed in.' : 'Zoomed out.');
  }
  function zoomByPush(f){
    if(chartIsZoomable() && typeof psPushZoomState==='function') psPushZoomState();
    zoomBy(f);
  }
  H.zoomin  = ()=>{ switchView('graph'); zoomByPush(0.7); };
  H.zoomout = ()=>{ switchView('graph'); zoomByPush(1/0.7); };
  H.zoomback = ()=>{ if(typeof psZoomBack==='function') psZoomBack(); };

  /* 10. Mask: toggle selected rows as visually masked — excluded from plots, stats & curve fits */
  H.mask = function(){
    const b = selRangeBounds(); if(!b) return setStatus('Select cells or row numbers to mask first.');
    psToggleRowMaskRange(b.riMin, b.riMax);
  };
  H.unmaskAll = function(){
    const ex = window._excludedRowIndices;
    if(!ex || !ex.size) return setStatus('No masked rows on this worksheet.');
    snapshotState();
    window._excludedRowIndices = new Set();
    if(sheets[activeSheetIdx]) _psSyncSheetMeta(sheets[activeSheetIdx]);
    renderSheet();
    try{ if(typeof computeStats==='function') computeStats(); }catch(_){}
    try{ if(window.PSX && PSX.stats71) PSX.stats71(); }catch(_){}
    if(chart || document.getElementById('view-graph').classList.contains('active')) plotGraph();
    scheduleAutosave();
    setStatus('Unmasked all rows on this worksheet.');
  };
})();


/* ---- Real actions for 10 more toolbar icons: Line, Scatter, Column, Area, Box, New Worksheet, New Graph, Filter, Plot Colors, Axis (Log Y) ---- */
(function(){
  const H = window.__psIcons;
  const curCol = ()=>{ const f=selFocus||selAnchor; const ci=f?f.ci:psDefaultCol(); return columns[ci]?ci:-1; };

  /* 1-5. Chart-type icons: switch the graph type and plot with the current X / Y selection */
  function plotAs(type, label){
    const sel = document.getElementById('chartTypeSelect');
    sel.value = type;
    sel.dispatchEvent(new Event('change'));
    switchView('graph');
    plotGraph();
    setStatus('Plotted as '+label+' (uses the X and Y columns chosen on the Graph tab).');
  }
  H.line    = ()=>plotAs('line','Line');
  H.scatter = ()=>plotAs('scatter','Scatter');
  H.column  = ()=>plotAs('bar','Column');
  H.area    = ()=>plotAs('area','Area');
  H.box     = ()=>plotAs('box','Box Chart');

  /* 6. New Worksheet: add an empty sheet tab and switch to it */
  H.sheet = function(){ addSheet(); };

  /* 7. New Graph: add a fresh graph tab with default settings */
  H.graph = function(){ addGraph(); };

  /* 8. Filter: keep only the rows where the current column matches a condition (undoable) */
  H.filter = function(){
    const ci = curCol(); if(ci<0) return setStatus('Select a column first.');
    const c = columns[ci];
    showPrompt('Filter rows — column '+c.name,
      '<p class="small">Keep only rows where <b>'+c.name+'</b> (' + c.longName.replace(/</g,'&lt;') + ') …</p>'+
      '<select class="num" style="width:100%" id="pFltOp"><option value="gt">is greater than</option><option value="ge">is at least</option><option value="lt">is less than</option><option value="le">is at most</option><option value="eq">equals</option><option value="ne">does not equal</option><option value="has">contains text</option><option value="blank">is not blank</option></select><br><br>'+
      '<input class="num" style="width:100%" id="pFltVal" placeholder="value">'+
      '<p class="small">Other rows are removed from every column. Undo restores them.</p>', ()=>{
      const op = document.getElementById('pFltOp').value;
      const raw = document.getElementById('pFltVal').value.trim();
      const num = parseFloat(raw);
      const test = v=>{
        const s = String(v===undefined?'':v), n = parseFloat(s);
        switch(op){
          case 'gt': return !isNaN(n) && n>num;
          case 'ge': return !isNaN(n) && n>=num;
          case 'lt': return !isNaN(n) && n<num;
          case 'le': return !isNaN(n) && n<=num;
          case 'eq': return (!isNaN(n) && !isNaN(num)) ? n===num : s.toLowerCase()===raw.toLowerCase();
          case 'ne': return (!isNaN(n) && !isNaN(num)) ? n!==num : s.toLowerCase()!==raw.toLowerCase();
          case 'has': return s.toLowerCase().includes(raw.toLowerCase());
          case 'blank': return s!=='';
        }
        return false;
      };
      if(op!=='blank' && raw==='') return setStatus('Filter: enter a value first.');
      if(['gt','ge','lt','le'].includes(op) && isNaN(num)) return setStatus('Filter: that comparison needs a number.');
      const keep = [];
      for(let r=0;r<numRows;r++) if(test(c.values[r])) keep.push(r);
      if(!keep.length) return setStatus('Filter: no rows match, nothing changed.');
      const removed = numRows-keep.length;
      if(!removed) return setStatus('Filter: all '+numRows+' rows already match.');
      snapshotState();
      columns.forEach(k=>{ k.values = keep.map(r=>k.values[r]!==undefined?k.values[r]:''); });
      numRows = keep.length;
      window._excludedRowIndices = new Set();
      selAnchor = selFocus = null;
      renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
      setStatus('Filter kept '+keep.length+' row(s) and removed '+removed+' (Undo to restore).');
    });
  };

  /* 9. Plot Colors: cycle through the colour themes */
  H.colors = function(){
    const s = document.getElementById('paletteSelect');
    const opts = [...s.options].map(o=>o.value);
    s.value = opts[(opts.indexOf(s.value)+1)%opts.length];
    s.dispatchEvent(new Event('change'));
    setStatus('Plot colors: '+s.options[s.selectedIndex].text);
  };

  /* 10. Axis: toggle logarithmic Y axis */
  H.axis = function(){
    const cb = document.getElementById('logY');
    cb.checked = !cb.checked;
    syncActiveGraphFromUI();
    if(psGraphShown()) plotGraph();
    setStatus('Y axis: '+(cb.checked?'logarithmic':'linear')+(psGraphShown()?'.':' (applies on next Plot).'));
  };
})();

/* ---- Real actions for 10 more icons: Line + Symbol, Bar, Paste, Copy Page, Print Preview, Line tool, Text tool, Data Reader, Dashed Line, Dotted Line ---- */
(function(){
  const H = window.__psIcons;
  const fmt4 = v=>+Number(v).toPrecision(4);
  const esc  = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const cv   = document.getElementById('mainChart');
  const TOOL_TITLE = {reader:'Data Reader', hline:'Line', text:'Text', pan:'Pan', ruler:'Ruler', stamp:'Mark', boxzoom:'Box Zoom', maskpts:'Mask Points on Graph', selector:'Data Selector', screen:'Screen Reader', peakpick:'Peak Picker & Baseline'};
  window._psTool = null;

  /* highlight the armed tool in the left column (falls back to the Pointer) */
  function setTool(name){
    window._psTool = name || null;
    if(name !== 'selector') psHideSelBar();
    const bzb = document.getElementById('boxZoomBtn');
    if(bzb) bzb.classList.toggle('on', name === 'boxzoom');
    const qmb = document.getElementById('psQuickMaskBtn');
    if(qmb) qmb.classList.toggle('on', name === 'maskpts');
    const qpb = document.getElementById('psQuickPeakBtn');
    if(qpb) qpb.classList.toggle('on', name === 'peakpick');
    const col = document.getElementById('oTools'); if(!col) return;
    col.querySelectorAll('.oi-b.on').forEach(x=>x.classList.remove('on'));
    const t = name && col.querySelector('.oi-b[title="'+TOOL_TITLE[name]+'"]');
    const fb = t || col.querySelector('.oi-b'); if(fb) fb.classList.add('on');
    if(cv) cv.style.cursor = (name === 'pan') ? 'grab' : (name ? 'crosshair' : '');
  }
  H.maskpts = function(){
    if(window._psTool==='maskpts'){ setTool(null); psUpdateMaskHud(); return setStatus('On-graph Mask tool off.'); }
    switchView('graph'); if(!chart) plotGraph();
    setTool('maskpts'); psUpdateMaskHud();
    setStatus('Mask Points: click a point (or ghost ×) to mask/unmask, or drag a rectangle over points.');
  };
  H.boxzoom = function(){
    if(window._psTool==='boxzoom'){ setTool(null); if(cv) cv.style.cursor=''; return setStatus('Box Zoom tool off.'); }
    switchView('graph'); if(!chart) plotGraph();
    setTool('boxzoom'); if(cv) cv.style.cursor='crosshair';
    setStatus('Box Zoom tool active: drag a box on the graph to zoom in (Esc or click again to turn off).');
  };
  window._psSetTool = setTool;
  H.pointer = function(){ readerPt=null; if(chart) chart.draw(); setTool(null); setStatus('Pointer tool.'); };

  /* ---------- 1-2. Line + Symbol, Bar (horizontal) ---------- */
  function plotAs(type,label){
    const sel = document.getElementById('chartTypeSelect');
    sel.value = type; sel.dispatchEvent(new Event('change'));
    switchView('graph'); plotGraph();
    setStatus('Plotted as '+label+' (uses the X and Y columns chosen on the Graph tab).');
  }
  H.linesym = ()=>plotAs('lineMarkers','Line + Symbol');
  H.bar     = ()=>plotAs('barh','Bar (horizontal)');

  /* ---------- 3. Paste: drop clipboard cells into the worksheet at the selected cell ---------- */
  function pasteText(text){
    if(!text) return setStatus('Clipboard is empty.');
    const rows = text.replace(/\r/g,'').split('\n');
    while(rows.length && rows[rows.length-1]==='') rows.pop();
    if(!rows.length) return setStatus('Clipboard is empty.');
    switchView('sheet');
    snapshotState();
    const grid = rows.map(r=>r.split('\t'));
    const f = selFocus || selAnchor || {ci:0, ri:0};
    let needCols = f.ci, needRows = f.ri;
    grid.forEach((cells,ro)=>{ needRows = Math.max(needRows, f.ri+ro); needCols = Math.max(needCols, f.ci+cells.length-1); });
    while(columns.length <= needCols){
      const idx = columns.length, name = colLetter(idx%26) + (idx>=26 ? Math.floor(idx/26) : '');
      columns.push({name, longName:'Column '+name, type:'Y', values:new Array(numRows).fill('')});
    }
    if(needRows+1 > numRows){ numRows = needRows+1; columns.forEach(c=>{ while(c.values.length<numRows) c.values.push(''); }); }
    grid.forEach((cells,ro)=>cells.forEach((v,co)=>{ columns[f.ci+co].values[f.ri+ro] = v; }));
    renderSheet(); scheduleAutosave();
  try{ if(window.PS_REACTIVE) PS_REACTIVE.markDirty(['sheet','cols','fx','stats','axis']); }catch(_){}
  try{ if(window.PSX && typeof PSX.syncNoData === 'function') PSX.syncNoData(); }catch(_){}
    setStatus('Pasted '+grid.length+' row(s) × '+__psMax([...grid.map(g=>g.length)])+' column(s) at '+colLetter(f.ci%26)+(f.ri+1)+' (Undo to revert).');
  }
  function manualPaste(){
    showPrompt('Paste into worksheet',
      '<p class="small">Your browser blocked direct clipboard access. Paste the copied cells here:</p>'+
      '<textarea class="notes" id="pPasteTxt" style="width:100%;height:120px"></textarea>'+
      '<p class="small">They land at the selected cell and grow the sheet if needed.</p>',
      ()=>pasteText(document.getElementById('pPasteTxt').value));
  }
  H.paste = function(){
    if(navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(pasteText).catch(manualPaste);
    else manualPaste();
  };

  /* ---------- 4. Copy Page: copy the graph to the clipboard as a PNG image ---------- */
  H.copypage = function(){
    if(window.PSExport) return window.PSExport.copyPage();
    if(!chart) return setStatus('Plot a graph first, then click Copy Page.');
    cv.toBlob(async blob=>{
      try{
        await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
        setStatus('Graph copied as an image — paste it into Word, Slides or an email.');
      }catch(e){
        triggerDownload(cv.toDataURL('image/png',1.0), (document.getElementById('chartTitle').value||'graph')+'.png');
        setStatus('Clipboard blocked in this browser — downloaded the PNG instead.');
      }
    },'image/png');
  };

  /* ---------- 5. Print Preview: page-style preview with Print / Save PNG ---------- */
  const st = document.createElement('style');
  st.textContent =
    '#psPreview{position:fixed;inset:0;z-index:9000;background:#6b7280;overflow:auto;font:13px Arial,sans-serif;}'+
    '#psPreview .psp-bar{position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:6px 10px;background:#1c2530;color:#fff;}'+
    '#psPreview .psp-bar span{flex:1;}'+
    '#psPreview .psp-bar button{padding:5px 12px;border:1px solid #7fb3e3;background:#2d3e50;color:#fff;border-radius:3px;cursor:pointer;}'+
    '#psPreview .psp-page{background:#fff;max-width:900px;margin:14px auto;padding:24px;box-shadow:0 2px 12px rgba(0,0,0,.5);}'+
    '#psPreview .psp-page img{width:100%;display:block;}'+
    '#psPreview .psp-cap{margin-top:8px;color:#555;font-size:11px;text-align:right;}'+
    '@media print{body.ps-previewing>*:not(#psPreview){display:none!important;}#psPreview{position:static;background:#fff;overflow:visible;}'+
    '#psPreview .psp-bar{display:none;}#psPreview .psp-page{box-shadow:none;margin:0;max-width:none;padding:0;}}';
  document.head.appendChild(st);
  function closePreview(){ const o=document.getElementById('psPreview'); if(o) o.remove(); document.body.classList.remove('ps-previewing'); document.removeEventListener('keydown',escClose); }
  function escClose(e){ if(e.key==='Escape') closePreview(); }
  H.preview = function(){
    const has = window.PSExport ? window.PSExport.hasGraph() : !!chart;
    if(!has) return setStatus('Plot a graph first, then open Print Preview.');
    closePreview();
    const title = document.getElementById('chartTitle').value || 'graph';
    const url = window.PSExport ? window.PSExport.capturePngUrl({scale:2, bg:'#ffffff', title:false}) : cv.toDataURL('image/png',1.0);
    const o = document.createElement('div'); o.id='psPreview';
    o.innerHTML = '<div class="psp-bar"><b>Print Preview</b><span></span><button id="pspPrint">Print</button><button id="pspSave">Save PNG</button><button id="pspClose">Close</button></div>'+
      '<div class="psp-page"><img alt="" src="'+url+'"><div class="psp-cap">'+esc(title)+' · '+new Date().toLocaleDateString()+'</div></div>';
    document.body.appendChild(o); document.body.classList.add('ps-previewing');
    document.getElementById('pspClose').onclick = closePreview;
    document.getElementById('pspSave').onclick  = ()=>triggerDownload(url, title+'.png');
    document.getElementById('pspPrint').onclick = ()=>{ try{ window.print(); }catch(e){ setStatus('Print is blocked here — use Save PNG.'); } };
    document.addEventListener('keydown',escClose);
    setStatus('Print Preview open (Esc to close).');
  };

  /* ---------- 6-7. Line tool / Text tool: click on the graph to place a reference line or label ---------- */
  H.hline = function(fromTool){
    if(!fromTool){ switchView('graph'); document.getElementById('addHLineBtn').click(); return; }
    switchView('graph'); if(!chart) plotGraph();
    setTool('hline'); setStatus('Line tool: click the graph where the horizontal reference line should go.');
  };
  H.text = function(fromTool){
    if(!fromTool){ switchView('graph'); document.getElementById('addTextBtn').click(); return; }
    switchView('graph'); if(!chart) plotGraph();
    setTool('text'); setStatus('Text tool: click the graph where the label should go.');
  };

  /* ---------- 8. Data Reader: click near a point to read its exact X / Y with a crosshair ---------- */
  let readerPt = null;
  const readerPlugin = {
    id:'psReader',
    afterDatasetsDraw(c){
      if(c.canvas.id!=='mainChart' || !readerPt || window._psSkipSelectionHandles || (window._psCursors && window._psCursors.isOpen && window._psCursors.isOpen()) || !c.scales.x || !c.scales.y || !c.chartArea) return;
      const meta=c.getDatasetMeta(readerPt.ds), el=meta && meta.data && meta.data[readerPt.i]; if(!el) return;
      const {left,right,top,bottom}=c.chartArea, ctx=c.ctx, x=el.x, y=el.y;
      ctx.save();
      ctx.strokeStyle='#d33'; ctx.lineWidth=1; ctx.setLineDash([4,3]);
      ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(right,y); ctx.moveTo(x,top); ctx.lineTo(x,bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x,y,5,0,Math.PI*2); ctx.stroke();
      ctx.font='12px sans-serif';
      const w=ctx.measureText(readerPt.text).width+10, bx=Math.min(Math.max(x+8,left),right-w), by=Math.max(y-26,top);
      ctx.fillStyle='rgba(255,255,255,.93)'; ctx.fillRect(bx,by,w,18); ctx.strokeRect(bx,by,w,18);
      ctx.fillStyle='#222'; ctx.fillText(readerPt.text,bx+5,by+13);
      ctx.restore();
    }
  };
  if(window.Chart) Chart.register(readerPlugin);
  H.reader = function(){
    if(window._psCursors && typeof window._psCursors.toggle === 'function'){
      window._psCursors.open({ mode:'snap', toggleIfOpen:true });
      return;
    }
    if(window._psTool==='reader'){ readerPt=null; if(chart) chart.draw(); setTool(null); return setStatus('Data Reader off.'); }
    switchView('graph'); if(!chart) plotGraph();
    setTool('reader'); setStatus('Data Reader: click or tap near a point on the graph to read its X and Y.');
  };

  /* shared click handler for the three graph tools */
  cv.addEventListener('click', e=>{
    const tool = window._psTool; if(!tool || !chart) return;
    const pos = Chart.helpers.getRelativePosition(e, chart), ca = chart.chartArea;
    if(!ca || pos.x<ca.left || pos.x>ca.right || pos.y<ca.top || pos.y>ca.bottom) return;
    if(tool==='reader' && !(window._psCursors && window._psCursors.isOpen && window._psCursors.isOpen())){
      const els = chart.getElementsAtEventForMode(e,'nearest',{intersect:false},true);
      if(!els.length) return setStatus('Data Reader: no data point near there.');
      const ds=els[0].datasetIndex, i=els[0].index, d=chart.data.datasets[ds];
      let text;
      if(chart.scales.x && chart.scales.y){
        const p=chart.getDatasetMeta(ds).controller.getParsed(i);
        const lab=(sc,v)=>(sc.type==='linear'||sc.type==='logarithmic') ? fmt4(v) : sc.getLabelForValue(v);
        text='X='+lab(chart.scales.x,p.x)+'  Y='+lab(chart.scales.y,p.y);
      }else{
        text=(chart.data.labels?chart.data.labels[i]:'#'+(i+1))+' = '+fmt4(d.data[i]);
      }
      readerPt={ds,i,text}; chart.draw();
      setStatus('Data Reader — '+(d.label||('Series '+(ds+1)))+': '+text);
    }else if(tool==='hline'){
      const ys=chart.scales.y;
      if(!ys || ys.type==='category'){ setTool(null); return setStatus('Reference lines need a numeric Y axis.'); }
      const value=fmt4(ys.getValueForPixel(pos.y));
      snapshotState(); graphAnnotations.push({id:'a'+Date.now(), type:'hline', value, text:'y='+value, color:'#a4372f'});
      renderAnnotationList(); chart.update(); setTool(null);
      setStatus('Added horizontal line at y='+value+' (edit or delete it in the Annotations panel).');
    }else if(tool==='text'){
      const xs=chart.scales.x, ys=chart.scales.y;
      if(!xs || !ys){ setTool(null); return setStatus('Text labels need an X/Y graph.'); }
      const x=fmt4(xs.getValueForPixel(pos.x)), y=fmt4(ys.getValueForPixel(pos.y));
      showPrompt('Add Text / Boxed Note',
        '<label>Text (multi-line supported)<br><textarea class="num" id="pAnnText" rows="3" style="width:100%;font:12.5px sans-serif" placeholder="e.g. R² = 0.994&#10;Slope = 2.15"></textarea></label>'+
        '<div style="display:flex;gap:10px;align-items:center;margin-top:8px;flex-wrap:wrap">'+
        '<label>Color <input type="color" id="pAnnCol" value="#1c2530"></label>'+
        '<label>Size <input class="num" type="number" id="pAnnSz" min="8" max="32" value="'+(window._psAnnSize||12)+'" style="width:58px"></label>'+
        '<label><input type="checkbox" id="pAnnBox"> Boxed stat/note border</label></div>',
        ()=>{
          const text=document.getElementById('pAnnText').value.trim();
          if(!text) return setStatus('Enter some text for the label.');
          const color=document.getElementById('pAnnCol').value||'#1c2530';
          const fontSize=Math.max(8,Math.min(32,parseInt(document.getElementById('pAnnSz').value,10)||12));
          const box=!!document.getElementById('pAnnBox').checked;
          snapshotState();
          const id='a'+Date.now();
          graphAnnotations.push({id, type:'text', x, y, text, color, fontSize, box, bold:!box});
          window._psSelectedAnnId=id;
          renderAnnotationList(); chart.update(); setTool(null);
          setStatus((box?'Added boxed note':'Added text label')+' at ('+x+', '+y+') — drag to move, double-click to edit.');
        });
    }
  });

  /* ---------- 9-10. Dashed / Dotted Line: restyle every line series (kept across re-plots) ---------- */
  window._psDash = null;
  Chart.register({
    id:'psLineStyle',
    beforeUpdate(c){
      if(c.canvas.id!=='mainChart') return;
      const dash=window._psDash;
      c.data.datasets.forEach(d=>{
        if(d.type!=='line' || /^(Trend|Fit)/.test(d.label||'')) return;
        if(dash){ d.borderDash=dash; d._psDashed=true; }
        else if(d._psDashed){ d.borderDash=[]; d._psDashed=false; }
      });
    }
  });
  function setDash(arr,name){
    window._psDash = (window._psDash && window._psDash.join()===arr.join()) ? null : arr;
    if(chart) chart.update();
    setStatus(window._psDash ? name+' lines on for every line series'+(chart?'.':' (applies on next Plot).') : 'Lines back to solid.');
  }
  H.dashline = ()=>setDash([8,5],'Dashed');
  H.dotline  = ()=>setDash([2,4],'Dotted');
})();

/* ---- Real actions for 10 more icons: Polar, Contour, 3D Surface, New Project, Save All, Pan, Ruler, Mark, Layers, Line Color ---- */
(function(){
  const H = window.__psIcons;
  const fmt4 = v=>+Number(v).toPrecision(4);
  const esc  = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const cv   = document.getElementById('mainChart');
  const setTool = window._psSetTool;

  /* ---------- 1-3. Polar / Contour / 3D Surface: switch graph type and plot ---------- */
  function plotAs(type,label){
    const msgEl = document.getElementById('statMsg'), before = msgEl.textContent;
    const sel = document.getElementById('chartTypeSelect');
    sel.value = type; sel.dispatchEvent(new Event('change'));
    switchView('graph'); plotGraph();
    if(msgEl.textContent===before) setStatus('Plotted as '+label+'.');   /* keep the app's own message if it complained */
  }
  H.polar   = ()=>plotAs('polar','Polar Area (uses the first Y column)');
  H.contour = ()=>plotAs('contour','Contour (needs a 2-variable Custom Fit equation)');
  H.surface = ()=>plotAs('surface3d','3D Surface (needs a 2-variable Custom Fit equation)');

  /* ---------- 4. New Project ---------- */
  H.new = ()=>document.getElementById('mNewProject').click();

  /* ---------- 5. Save All: project file + the current graph as PNG ---------- */
  H.saveall = function(){
    saveProject();
    if(chart) setTimeout(exportPng, 500);
    else setStatus('Project saved (no graph is plotted, so no PNG was exported).');
  };

  /* ---------- 6. Pan tool: drag the graph to move around (after zooming in) ---------- */
  let pan = null;
  H.pan = function(){
    switchView('graph'); if(!chart) plotGraph();
    setTool('pan'); setStatus('Pan tool: drag the graph to move it. Zoom in first for room to move; Pointer turns this off.');
  };
  cv.addEventListener('touchstart', e=>{ if(window._psTool==='pan') e.preventDefault(); }, {passive:false});
  cv.addEventListener('pointerdown', e=>{
    if(window._psTool!=='pan') return;
    if(!chartIsZoomable()) return setStatus('Pan works on Line, Bar, Scatter and Bubble graphs.');
    const p = Chart.helpers.getRelativePosition(e, chart), xs=chart.scales.x, ys=chart.scales.y;
    pan = {x:p.x, y:p.y, xmin:xs.min, xmax:xs.max, ymin:ys.min, ymax:ys.max};
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    cv.style.cursor='grabbing';
  });
  cv.addEventListener('pointermove', e=>{
    const tool = window._psTool;
    if(!pan){ cv.style.cursor = tool==='pan' ? 'grab' : (tool ? 'crosshair' : ''); return; }
    const p = Chart.helpers.getRelativePosition(e, chart), ca = chart.chartArea;
    const dx = (pan.xmax-pan.xmin)*(p.x-pan.x)/(ca.right-ca.left);
    const dy = (pan.ymax-pan.ymin)*(p.y-pan.y)/(ca.bottom-ca.top);
    chart.options.scales.x.min = pan.xmin-dx; chart.options.scales.x.max = pan.xmax-dx;
    chart.options.scales.y.min = pan.ymin+dy; chart.options.scales.y.max = pan.ymax+dy;
    resampleDynamicFitCurves([pan.xmin-dx, pan.xmax-dx]);
    chart.update('none');
  });
  const endPan = ()=>{ if(pan){ pan=null; cv.style.cursor = window._psTool==='pan' ? 'grab' : ''; } };
  cv.addEventListener('pointerup', endPan); cv.addEventListener('pointercancel', endPan);

  /* ---------- 7. Ruler: click two points to measure ΔX, ΔY, distance and slope ---------- */
  let ruler = null;   // {a:{x,y}, b:{x,y}|null} in data coordinates
  Chart.register({
    id:'psRuler',
    afterDatasetsDraw(c){
      if(c.canvas.id!=='mainChart' || !ruler || window._psSkipSelectionHandles || (window._psCursors && window._psCursors.isOpen && window._psCursors.isOpen()) || !c.scales.x || !c.scales.y) return;
      const xs=c.scales.x, ys=c.scales.y, ctx=c.ctx;
      const ax=xs.getPixelForValue(ruler.a.x), ay=ys.getPixelForValue(ruler.a.y);
      ctx.save(); ctx.strokeStyle='#8a6a00'; ctx.fillStyle='#8a6a00'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(ax,ay,4,0,Math.PI*2); ctx.fill();
      if(ruler.b){
        const bx=xs.getPixelForValue(ruler.b.x), by=ys.getPixelForValue(ruler.b.y);
        ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx,by,4,0,Math.PI*2); ctx.fill();
        ctx.font='12px sans-serif';
        const t='Δx='+fmt4(ruler.b.x-ruler.a.x)+'  Δy='+fmt4(ruler.b.y-ruler.a.y), w=ctx.measureText(t).width+10;
        const mx=(ax+bx)/2, my=(ay+by)/2, bxp=Math.min(Math.max(mx-w/2,c.chartArea.left),c.chartArea.right-w);
        ctx.fillStyle='rgba(255,247,200,.95)'; ctx.fillRect(bxp,my-22,w,18); ctx.strokeRect(bxp,my-22,w,18);
        ctx.fillStyle='#222'; ctx.fillText(t,bxp+5,my-9);
      }
      ctx.restore();
    }
  });
  H.ruler = function(){
    if(window._psCursors && typeof window._psCursors.open === 'function'){
      window._psCursors.open({ mode:'ruler', clearPins:true });
      setTool('ruler');
      return;
    }
    switchView('graph'); if(!chart) plotGraph();
    ruler = null; if(chart) chart.draw();
    setTool('ruler'); setStatus('Ruler: click the first point, then the second point on the graph.');
  };

  /* ---------- 8. Mark: click to stamp a ★ label showing that point's coordinates ---------- */
  H.stamp = function(){
    switchView('graph'); if(!chart) plotGraph();
    setTool('stamp'); setStatus('Mark tool: click the graph to stamp a ★ with its coordinates (stays on; Pointer turns it off).');
  };

  /* dragging with the ruler measures from where the drag started to where it ended */
  let rulerDown = null;
  window.addEventListener('pointerdown', e=>{ rulerDown = window._psTool==='ruler' && e.target===cv ? {x:e.clientX, y:e.clientY} : null; }, true);
  window.addEventListener('click', e=>{
    const d = rulerDown; rulerDown = null;
    if(!d || e.target!==cv || window._psTool!=='ruler' || (ruler && !ruler.b) || Math.hypot(e.clientX-d.x, e.clientY-d.y) < 6) return;
    cv.dispatchEvent(new MouseEvent('click', {bubbles:true, clientX:d.x, clientY:d.y}));
  }, true);
  /* click handler for Ruler and Mark */
  cv.addEventListener('click', e=>{
    const tool = window._psTool; if(tool!=='ruler' && tool!=='stamp') return;
    if(!chart) return;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs || !ys || !ca) return setStatus('This tool needs an X/Y graph.');
    if(xs.type==='category' || ys.type==='category') return setStatus('This tool needs numeric X and Y axes (try Line or Scatter).');
    const p = Chart.helpers.getRelativePosition(e, chart);
    if(p.x<ca.left || p.x>ca.right || p.y<ca.top || p.y>ca.bottom) return;
    const x = xs.getValueForPixel(p.x), y = ys.getValueForPixel(p.y);
    if(tool==='ruler'){
      if(!ruler || ruler.b){ ruler = {a:{x,y}, b:null}; chart.draw(); return setStatus('Ruler: point A = ('+fmt4(x)+', '+fmt4(y)+'). Click point B.'); }
      ruler.b = {x,y}; chart.draw();
      const dx=ruler.b.x-ruler.a.x, dy=ruler.b.y-ruler.a.y;
      setStatus('Ruler: Δx='+fmt4(dx)+', Δy='+fmt4(dy)+', distance='+fmt4(Math.hypot(dx,dy))+', slope='+(dx===0?'∞':fmt4(dy/dx))+'. Click again to measure anew.');
    }else{
      const fx=fmt4(x), fy=fmt4(y);
      snapshotState(); graphAnnotations.push({id:'a'+Date.now(), type:'text', x:fx, y:fy, text:'★ ('+fx+', '+fy+')', color:'#a4372f'});
      renderAnnotationList(); chart.update();
      setStatus('Marked ('+fx+', '+fy+'). Delete marks in the Annotations panel.');
    }
  });
  const prevPointer = H.pointer;
  H.pointer = function(){ prevPointer(); ruler=null; pan=null; if(chart) chart.draw(); };

  /* ---------- 9. Layers: show / hide individual series (or slices) ---------- */
  H.layers = function(){
    if(!chart) return setStatus('Plot a graph first, then use Layers to show or hide its series.');
    const pieLike = ['pie','doughnut','polarArea'].includes(chart.config.type);
    const items = pieLike ? (chart.data.labels||[]).map((l,i)=>({name:String(l), on:chart.getDataVisibility(i)}))
                          : chart.data.datasets.map((d,i)=>({name:d.label||('Series '+(i+1)), on:chart.isDatasetVisible(i)}));
    if(!items.length) return setStatus('Nothing to show or hide on this graph.');
    showPrompt('Layers — show / hide',
      '<div style="max-height:220px;overflow:auto">'+items.map((it,i)=>
        '<label style="display:block;margin:4px 0"><input type="checkbox" class="pLayer" data-i="'+i+'"'+(it.on?' checked':'')+'> '+esc(it.name)+'</label>').join('')+'</div>',
      ()=>{
        document.querySelectorAll('.pLayer').forEach(cb=>{
          const i=+cb.dataset.i;
          if(pieLike){ if(chart.getDataVisibility(i)!==cb.checked) chart.toggleDataVisibility(i); }
          else chart.setDatasetVisibility(i, cb.checked);
        });
        chart.update();
        setStatus('Layers updated ('+document.querySelectorAll('.pLayer:checked').length+' of '+items.length+' visible).');
      });
  };

  /* ---------- 10. Line Color: recolor one series with a colour picker ---------- */
  H.linecol = function(){
    if(!chart) return setStatus('Plot a graph first, then use Line Color.');
    if(['pie','doughnut','polarArea'].includes(chart.config.type)) return setStatus('Line Color works on line, scatter and bar series.');
    const ds = chart.data.datasets;
    if(!ds.length) return;
    const hex = c=>/^#[0-9a-f]{6}/i.test(c||'') ? c.slice(0,7) : '#2C6E9E';
    showPrompt('Line Color',
      '<label>Series<br><select class="num" style="width:100%" id="pLcSeries">'+ds.map((d,i)=>'<option value="'+i+'">'+esc(d.label||('Series '+(i+1)))+'</option>').join('')+'</select></label><br><br>'+
      '<label>Color<br><input type="color" id="pLcColor" value="'+hex(ds[0].borderColor)+'" style="width:100%;height:34px"></label>'+
      '<p class="small">Re-plotting restores the theme colours.</p>',
      ()=>{
        const i=+document.getElementById('pLcSeries').value, col=document.getElementById('pLcColor').value, d=ds[i];
        d.borderColor=col; d.pointBackgroundColor=col; d.pointBorderColor=col;
        d.backgroundColor = d.type==='bar' ? col+'CC' : (d.fill ? col+'55' : col);
        chart.update();
        setStatus('Colored "'+(d.label||('Series '+(i+1)))+'" '+col+'.');
      });
  };
})();

/* ---- Real actions for 10 more icons: Arrow, Rectangle, Ellipse, Region of Interest, Data Selector, New Matrix, Merge Graphs, Bold, Italic, Flip ---- */
(function(){
  const H = window.__psIcons, cv = document.getElementById('mainChart');
  const f4 = v=>+Number(v).toPrecision(4);
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const NAMES = {arrow:'Arrow', rect:'Rectangle', ellipse:'Ellipse', roi:'Region of Interest'};
  const COLORS = {arrow:'#a4372f', rect:'#3366cc', ellipse:'#c0592b'};
  let pend = null, ov = null;   // pending first click / on-screen ROI or selector overlay (data coordinates)

  Chart.register({
    id:'psShapes',
    afterDatasetsDraw(c){
      if(c.canvas.id!=='mainChart' || !c.scales.x || !c.scales.y || !c.chartArea) return;
      const xs=c.scales.x, ys=c.scales.y, ca=c.chartArea, ctx=c.ctx;
      const X=v=>xs.getPixelForValue(+v), Y=v=>ys.getPixelForValue(+v);
      ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
      graphAnnotations.forEach(a=>{
        if(a.type!=='shape' || window._psHideAllAnnotations || a.visible===false) return;
        const x1=X(a.x1), y1=Y(a.y1), x2=X(a.x2), y2=Y(a.y2), L=Math.min(x1,x2), T=Math.min(y1,y2), W=Math.abs(x2-x1), Hh=Math.abs(y2-y1);
        ctx.save(); ctx.strokeStyle=ctx.fillStyle=a.color; ctx.lineWidth=a.lineWidth||2;
        if(typeof psAnnDashArr==='function') ctx.setLineDash(psAnnDashArr(a.dash||'solid'));
        if(a.kind==='rect'){ ctx.globalAlpha=.12; ctx.fillRect(L,T,W,Hh); ctx.globalAlpha=1; ctx.strokeRect(L,T,W,Hh); }
        else if(a.kind==='ellipse'){ ctx.beginPath(); ctx.ellipse((x1+x2)/2,(y1+y2)/2,W/2,Hh/2,0,0,Math.PI*2); ctx.globalAlpha=.12; ctx.fill(); ctx.globalAlpha=1; ctx.stroke(); }
        else{
          const g=Math.atan2(y2-y1,x2-x1), h=12;
          ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x2,y2); ctx.lineTo(x2-h*Math.cos(g-.4),y2-h*Math.sin(g-.4)); ctx.lineTo(x2-h*Math.cos(g+.4),y2-h*Math.sin(g+.4)); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      });
      if(ov){
        const x1=X(ov.x1), x2=X(ov.x2), y1=Y(ov.y1), y2=Y(ov.y2);
        ctx.setLineDash([5,3]); ctx.lineWidth=1.5;
        if(ov.kind==='roi'){ ctx.fillStyle='rgba(51,102,204,.12)'; ctx.strokeStyle='#3366cc'; ctx.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)); ctx.strokeRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)); }
        else{ ctx.fillStyle='rgba(242,201,76,.28)'; ctx.strokeStyle='#a67c00'; ctx.fillRect(Math.min(x1,x2),ca.top,Math.abs(x2-x1),ca.bottom-ca.top); ctx.strokeRect(Math.min(x1,x2),ca.top,Math.abs(x2-x1),ca.bottom-ca.top); }
      }
      if(pend){ ctx.fillStyle='#d33'; ctx.beginPath(); ctx.arc(X(pend.a.x),Y(pend.a.y),4,0,Math.PI*2); ctx.fill(); }
      ctx.restore();
    }
  });

  /* arm a two-click tool (the left-column button already highlights itself) */
  function arm(name){
    switchView('graph'); if(!chart) plotGraph();
    pend=null; window._psTool=name;
    setStatus(NAMES[name]+': click the first '+(name==='selector'?'X position':'corner')+' on the graph, then the second. Pointer turns it off.');
  }
  Object.keys(NAMES).forEach(k=>{ H[k]=()=>arm(k); });
  H.selector = ()=>{
    if(window._psTool==='selector'){ psHideSelBar(); window._psSetTool(null); return setStatus('Data Selector off.'); }
    switchView('graph'); if(!chart) plotGraph();
    pend=null; window._psSetTool('selector');
    setStatus('Data Selector: drag a rectangle around points to Mask, Unmask, Zoom or Copy.');
  };
  const prevPointer = H.pointer;
  H.pointer = function(){ prevPointer(); pend=null; ov=null; psHideSelBar(); if(chart) chart.draw(); };

  /* collect the visible data points that satisfy test(parsedPoint) */
  function collect(test){
    const out=[];
    chart.data.datasets.forEach((d,i)=>{
      if(!chart.isDatasetVisible(i) || /^(Trend|Fit)/.test(d.label||'')) return;
      const m=chart.getDatasetMeta(i), pts=[];
      for(let j=0;j<(d.data||[]).length;j++){ let q; try{ q=m.controller.getParsed(j); }catch(_){ q=null; } if(q && isFinite(q.x) && isFinite(q.y) && test(q)) pts.push({x:+q.x,y:+q.y}); }
      out.push({name:d.label||('Series '+(i+1)), pts});
    });
    return out;
  }
  const avg = a=>a.reduce((s,v)=>s+v,0)/a.length;
  function report(title, rows, head, note){
    showStub(title, '<table style="border-collapse:collapse;width:100%;font-size:12px"><tr>'+head.map(h=>'<th style="text-align:left;border-bottom:1px solid #999;padding:3px 6px">'+h+'</th>').join('')+'</tr>'+
      rows.map(r=>'<tr>'+r.map(c=>'<td style="padding:3px 6px;border-bottom:1px solid #ddd">'+esc(c)+'</td>').join('')+'</tr>').join('')+'</table><p class="small">'+note+'</p>');
  }

  cv.addEventListener('click', e=>{
    const tool=window._psTool; if(!NAMES[tool] || !chart) return;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs || !ys || !ca || xs.type==='category' || ys.type==='category') return setStatus(NAMES[tool]+' needs a numeric X/Y graph (try Line or Scatter).');
    const p=Chart.helpers.getRelativePosition(e,chart);
    if(p.x<ca.left||p.x>ca.right||p.y<ca.top||p.y>ca.bottom) return;
    const pt={x:xs.getValueForPixel(p.x), y:ys.getValueForPixel(p.y)};
    if(!pend || pend.tool!==tool){ pend={tool,a:pt}; chart.draw(); return setStatus(NAMES[tool]+': first point set — now click the second.'); }
    const a=pend.a; pend=null;
    const lo=Math.min(a.x,pt.x), hi=Math.max(a.x,pt.x), ylo=Math.min(a.y,pt.y), yhi=Math.max(a.y,pt.y);
    if(tool==='roi'){
      ov={kind:'roi',x1:a.x,y1:a.y,x2:pt.x,y2:pt.y}; chart.draw();
      const res=collect(q=>q.x>=lo&&q.x<=hi&&q.y>=ylo&&q.y<=yhi), rows=res.map(r=>r.pts.length?[r.name,r.pts.length,f4(avg(r.pts.map(q=>q.x))),f4(avg(r.pts.map(q=>q.y))),f4(r.pts.reduce((s,q)=>s+q.y,0))]:[r.name,0,'—','—','—']);
      const n=res.reduce((s,r)=>s+r.pts.length,0);
      report('Region of Interest',rows,['Series','N','Mean X','Mean Y','Sum Y'],'X '+f4(lo)+' → '+f4(hi)+', Y '+f4(ylo)+' → '+f4(yhi)+'. Click Pointer to clear the box.');
      setStatus('ROI: '+n+' point(s) inside the box.');
    }else if(tool==='selector'){
      ov={kind:'sel',x1:lo,y1:ylo,x2:hi,y2:yhi}; chart.draw();
      const res=collect(q=>q.x>=lo&&q.x<=hi), rows=res.map(r=>{
        if(!r.pts.length) return [r.name,0,'—','—','—','—'];
        const s=[...r.pts].sort((u,v)=>u.x-v.x), ys2=s.map(q=>q.y); let area=0;
        for(let k=1;k<s.length;k++) area+=(s[k].x-s[k-1].x)*(s[k].y+s[k-1].y)/2;
        return [r.name,s.length,f4(__psMin([...ys2])),f4(__psMax([...ys2])),f4(avg(ys2)),f4(area)];
      });
      report('Data Selector — X range',rows,['Series','N','Min Y','Max Y','Mean Y','Area (trapezoid)'],'X '+f4(lo)+' → '+f4(hi)+'. Click Pointer to clear the band.');
      setStatus('Selector: X '+f4(lo)+' → '+f4(hi)+', '+res.reduce((s,r)=>s+r.pts.length,0)+' point(s).');
    }else{
      snapshotState();
      graphAnnotations.push({id:'a'+Date.now(), type:'shape', kind:tool, x1:f4(a.x), y1:f4(a.y), x2:f4(pt.x), y2:f4(pt.y), color:COLORS[tool]});
      renderAnnotationList(); chart.update();
      setStatus(NAMES[tool]+' added (delete it in the Annotations panel; Undo works too).');
    }
  });

  /* ---------- New Matrix: a real matrix worksheet (zeros / identity / random / sin·cos surface) ---------- */
  H.matrix = function(){
    showPrompt('New Matrix',
      '<label>Rows (1–200)<br><input class="num" id="pMr" value="10" style="width:100%" inputmode="decimal"></label><br><br>'+
      '<label>Columns (1–50)<br><input class="num" id="pMc" value="10" style="width:100%" inputmode="decimal"></label><br><br>'+
      '<label>Fill<br><select class="num" id="pMf" style="width:100%"><option value="zero">Zeros</option><option value="eye">Identity</option><option value="rand">Random 0–1</option><option value="fn">z = sin(x)·cos(y) surface</option></select></label>',
      ()=>{
        const R=Math.min(200,Math.max(1,Math.round(+document.getElementById('pMr').value)||10)), C=Math.min(50,Math.max(1,Math.round(+document.getElementById('pMc').value)||10)), mode=document.getElementById('pMf').value;
        const val=(i,j)=> mode==='eye' ? (i===j?1:0) : mode==='rand' ? +Math.random().toFixed(4) : mode==='fn' ? +(Math.sin(2*Math.PI*j/C)*Math.cos(2*Math.PI*i/R)).toFixed(4) : 0;
        snapshotState(); syncActiveSheetFromState();
        const cols=[]; for(let j=0;j<C;j++) cols.push({name:colLetter(j%26)+(j>=26?Math.floor(j/26):''), longName:'c'+(j+1), type:'Y', values:Array.from({length:R},(_,i)=>String(val(i,j)))});
        let n=1; while(sheets.some(s=>s.name==='Matrix'+n)) n++;
        sheets.push({name:'Matrix'+n, columns:cols, numRows:R}); loadSheet(sheets.length-1); switchView('sheet');
        setStatus('New matrix Matrix'+n+': '+R+'×'+C+' ('+({zero:'zeros',eye:'identity',rand:'random',fn:'sin·cos surface'})[mode]+').');
      });
  };

  /* ---------- Merge Graphs: overlay every graph's Y columns on the active graph ---------- */
  H.merge = function(){
    if(graphs.length<2) return setStatus('Merge Graphs needs two or more graphs — add one with New Graph first.');
    syncActiveGraphFromUI();
    const u=new Set(); graphs.forEach(g=>(g.yCols||[]).forEach(c=>u.add(+c)));
    if(!u.size) return setStatus('No Y columns are selected in any graph yet.');
    snapshotState();
    document.querySelectorAll('.ycheck').forEach(cb=>{ cb.checked=u.has(+cb.value); });
    switchView('graph'); plotGraph();
    setStatus('Merged '+graphs.length+' graphs: '+u.size+' Y series now overlaid on '+graphs[activeGraphIdx].name+'.');
  };

  /* ---------- Bold / Italic: chart text (ticks, axis titles, legend) + the title box; sticks across re-plots ---------- */
  const fmtState = {bold:false, italic:false};
  function applyFont(key){
    fmtState[key] = !fmtState[key];
    window._psTextStyle = fmtState;
    Chart.defaults.font.weight = fmtState.bold ? 'bold' : 'normal';
    Chart.defaults.font.style  = fmtState.italic ? 'italic' : 'normal';
    const t=document.getElementById('chartTitle');
    if(t){ t.style.fontWeight = fmtState.bold ? '800' : ''; t.style.fontStyle = fmtState.italic ? 'italic' : ''; }
    if(chart) chart.update(); else if(psGraphShown()) plotGraph();
    setStatus((key==='bold'?'Bold':'Italic')+(fmtState[key]?' on':' off')+' for chart text'+(psGraphShown()?'.':' (applies when you plot).'));
  }
  H.bold = ()=>applyFont('bold');
  H.italic = ()=>applyFont('italic');

  /* ---------- Flip: mirror the X axis (horizontal bars flip the Y axis) ---------- */
  H.flip = function(){
    if(!chart) return setStatus('Plot a graph first, then use Flip.');
    const horiz = chart.options.indexAxis==='y', ax = horiz ? 'y' : 'x', sc = chart.options.scales && chart.options.scales[ax];
    if(!sc || !chart.scales[ax]) return setStatus('Flip works on graphs with X/Y axes.');
    sc.reverse = !sc.reverse; chart.update();
    setStatus(ax.toUpperCase()+' axis '+(sc.reverse?'flipped (reversed)':'back to normal')+'. Re-plotting restores the default.');
  };
})();

/* ---- Real actions for 10 more icons: Underline, Align Left/Center/Right, Fill Color, Polyline, Screen Reader, Open Template, New Workbook, Lock ---- */
(function(){
  const H = window.__psIcons, cv = document.getElementById('mainChart');
  const f4 = v=>+Number(v).toPrecision(4);
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const title = document.getElementById('chartTitle');

  /* ---------- Underline + Align Left / Center / Right: act on the graph title ---------- */
  let ul = false;
  H.underline = function(){
    ul = !ul; title.style.textDecoration = ul ? 'underline' : '';
    setStatus('Title underline '+(ul?'on.':'off.'));
  };
  const align = (a,n)=>()=>{ title.style.textAlign=a; setStatus('Graph title aligned '+n+'.'); };
  H.alignl = align('left','left'); H.alignc = align('center','center'); H.alignr = align('right','right');

  /* ---------- Fill Color: shade one series (area under lines, bar/point fill) ---------- */
  H.fill = function(){
    if(!chart) return setStatus('Plot a graph first, then use Fill Color.');
    if(['pie','doughnut','polarArea'].includes(chart.config.type)) return setStatus('Fill Color works on line, scatter and bar series (use Line Color for slices via re-theme).');
    const ds = chart.data.datasets; if(!ds.length) return;
    const hex = c=>/^#[0-9a-f]{6}/i.test(c||'') ? c.slice(0,7) : '#2C6E9E';
    showPrompt('Fill Color',
      '<label>Series<br><select class="num" style="width:100%" id="pFcS">'+ds.map((d,i)=>'<option value="'+i+'">'+esc(d.label||('Series '+(i+1)))+'</option>').join('')+'</select></label><br><br>'+
      '<label>Color<br><input type="color" id="pFcC" value="'+hex(ds[0].borderColor)+'" style="width:100%;height:34px"></label><br><br>'+
      '<label>Opacity: <span id="pFcV">40</span>%<br><input type="range" id="pFcO" min="5" max="100" value="40" style="width:100%" oninput="document.getElementById(\'pFcV\').textContent=this.value"></label>',
      ()=>{
        const i=+document.getElementById('pFcS').value, col=document.getElementById('pFcC').value, op=+document.getElementById('pFcO').value, d=ds[i];
        const a=Math.round(op/100*255).toString(16).padStart(2,'0');
        d.backgroundColor = col+a;
        if(d.type==='line' || chart.config.type==='line') d.fill = true;
        chart.update();
        setStatus('Filled "'+(d.label||('Series '+(i+1)))+'" with '+col+' at '+op+'% opacity.');
      });
  };

  /* ---------- Polyline: click points, double-click to finish; saved as an annotation ---------- */
  let poly = null;
  const finishLabel = 'Polyline: click points on the graph, double-click to finish. Pointer cancels.';
  Chart.register({
    id:'psPoly',
    afterDatasetsDraw(c){
      if(c.canvas.id!=='mainChart' || !c.scales.x || !c.scales.y || !c.chartArea) return;
      const xs=c.scales.x, ys=c.scales.y, ca=c.chartArea, ctx=c.ctx;
      const draw=(pts,col,dash)=>{
        if(!pts.length) return;
        ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
        ctx.strokeStyle=ctx.fillStyle=col; ctx.lineWidth=2; ctx.setLineDash(dash?[5,3]:[]);
        ctx.beginPath(); pts.forEach((p,k)=>{ const X=xs.getPixelForValue(+p.x), Y=ys.getPixelForValue(+p.y); k?ctx.lineTo(X,Y):ctx.moveTo(X,Y); }); ctx.stroke();
        pts.forEach(p=>{ ctx.beginPath(); ctx.arc(xs.getPixelForValue(+p.x),ys.getPixelForValue(+p.y),3,0,Math.PI*2); ctx.fill(); });
        ctx.restore();
      };
      graphAnnotations.forEach(a=>{ if(a.type==='poly' && !window._psHideAllAnnotations && a.visible!==false) draw(a.pts,a.color,false); });
      if(poly) draw(poly,'#d33',true);
    }
  });
  H.polyline = function(){
    switchView('graph'); if(!chart) plotGraph();
    poly=[]; window._psTool='polyline'; setStatus(finishLabel);
  };
  function polyPoint(e){
    if(!chart) return null;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs||!ys||!ca||xs.type==='category'||ys.type==='category'){ setStatus('This tool needs a numeric X/Y graph (try Line or Scatter).'); return null; }
    const p=Chart.helpers.getRelativePosition(e,chart);
    if(p.x<ca.left||p.x>ca.right||p.y<ca.top||p.y>ca.bottom) return null;
    return {x:f4(xs.getValueForPixel(p.x)), y:f4(ys.getValueForPixel(p.y)), px:p.x, py:p.y};
  }
  cv.addEventListener('click', e=>{
    if(window._psTool!=='polyline' || !poly) return;
    const q=polyPoint(e); if(!q) return;
    const last=poly[poly.length-1];
    if(last && Math.hypot(last.px-q.px,last.py-q.py)<5) return;   // second click of a double-click
    poly.push(q); chart.draw(); setStatus('Polyline: '+poly.length+' point(s). Double-click to finish.');
  });
  cv.addEventListener('dblclick', e=>{
    if(window._psTool!=='polyline' || !poly) return;
    if(poly.length<2){ poly=[]; chart.draw(); return setStatus('A polyline needs at least 2 points — keep clicking.'); }
    snapshotState();
    graphAnnotations.push({id:'a'+Date.now(), type:'poly', pts:poly.map(p=>({x:p.x,y:p.y})), color:'#2b8a3e'});
    const n=poly.length; poly=[]; renderAnnotationList(); chart.update();
    setStatus('Polyline added ('+n+' points). Click again to draw another; Pointer turns the tool off.');
  });
  const prevPointer = H.pointer;
  H.pointer = function(){ prevPointer(); poly=null; if(chart) chart.draw(); };

  /* ---------- Screen Reader: live X / Y under the cursor in the status bar; click copies "x, y" ---------- */
  function atEvent(e){
    if(!chart) return null;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs||!ys||!ca||xs.type==='category'||ys.type==='category') return null;
    const p=Chart.helpers.getRelativePosition(e,chart);
    if(p.x<ca.left||p.x>ca.right||p.y<ca.top||p.y>ca.bottom) return null;
    return {x:f4(xs.getValueForPixel(p.x)), y:f4(ys.getValueForPixel(p.y))};
  }
  H.screen = function(){
    if(window._psCursors && typeof window._psCursors.open === 'function'){
      if(window._psTool==='screen' && window._psCursors.isOpen()){ window._psCursors.close(); if(window._psSetTool) window._psSetTool(null); return; }
      window._psCursors.open({ mode:'free' });
      if(window._psSetTool) window._psSetTool('screen');
      return;
    }
    switchView('graph'); if(!chart) plotGraph();
    window._psTool='screen'; setStatus('Screen Reader: move over the graph to read X / Y; click to copy. Pointer turns it off.');
  };
  cv.addEventListener('pointermove', e=>{
    if(window._psTool!=='screen') return;
    const q=atEvent(e); if(q) setStatus('Screen Reader — X='+q.x+'   Y='+q.y);
  });
  cv.addEventListener('click', e=>{
    if(window._psTool!=='screen') return;
    const q=atEvent(e); if(!q) return;
    const t=q.x+', '+q.y;
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>setStatus('Copied ('+t+') to the clipboard.')).catch(()=>setStatus('Screen Reader — ('+t+') (clipboard blocked).'));
    else setStatus('Screen Reader — ('+t+')');
  });

  /* ---------- Open Template / New Workbook ---------- */
  H.tmpl = ()=>document.getElementById('mApplyTemplate').click();
  H.book = function(){
    addSheet(); addGraph(); switchView('sheet');
    setStatus('New workbook: a fresh worksheet and a linked blank graph were added.');
  };

  /* ---------- Lock: freeze the worksheet against edits (typing, paste, cut, delete, sort, transforms) ---------- */
  const st=document.createElement('style');
  st.textContent='#sheetWrap.psLocked input{pointer-events:none;} #sheetWrap.psLocked{outline:2px solid #f2c94c;outline-offset:-2px;}';
  document.head.appendChild(st);
  let locked=false;
  ['paste','del','cut','fx','transpose','sortasc','sortdesc','normalize','smooth','baseline','mask','filter','fft'].forEach(k=>{
    const orig=H[k]; if(typeof orig!=='function') return;
    H[k]=function(){ if(locked) return setStatus('Worksheet is locked — click the Lock icon to unlock.'); return orig.apply(this,arguments); };
  });
  H.setLock = function(v){
    locked=!!v;
    const sw=document.getElementById('sheetWrap'); if(sw) sw.classList.toggle('psLocked',locked);
  };
  H.lock = function(){
    H.setLock(!locked);
    setStatus(locked ? 'Worksheet locked: cell editing and data-changing icons are disabled.' : 'Worksheet unlocked.');
  };
})();

/* ---- Real actions for 10 more controls: Curve, Border Color, Bring to Front, Send to Back, Rotate, Zoom %, Line Style, Line Width, Font, Font Size ---- */
(function(){
  const H = window.__psIcons, cv = document.getElementById('mainChart');
  const f4 = v=>+Number(v).toPrecision(4);
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const noPie = ()=>chart && !['pie','doughnut','polarArea','radar'].includes(chart.config.type);
  const hex = c=>/^#[0-9a-f]{6}/i.test(c||'') ? c.slice(0,7) : '#2C6E9E';
  const seriesPicker = ()=>'<label>Series<br><select class="num" style="width:100%" id="pSerX">'+chart.data.datasets.map((d,i)=>'<option value="'+i+'">'+esc(d.label||('Series '+(i+1)))+'</option>').join('')+'</select></label>';

  /* ---------- Curve: click start, end, then a point the curve should pass through ---------- */
  let cur = null;
  Chart.register({
    id:'psCurve',
    afterDatasetsDraw(c){
      if(c.canvas.id!=='mainChart' || !c.scales.x || !c.scales.y || !c.chartArea) return;
      const xs=c.scales.x, ys=c.scales.y, ca=c.chartArea, ctx=c.ctx;
      const X=v=>xs.getPixelForValue(+v), Y=v=>ys.getPixelForValue(+v);
      ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip(); ctx.lineWidth=2;
      graphAnnotations.forEach(a=>{
        if(a.type!=='curve' || window._psHideAllAnnotations || a.visible===false) return;
        const ax=X(a.a.x), ay=Y(a.a.y), bx=X(a.b.x), by=Y(a.b.y), px=X(a.p.x), py=Y(a.p.y);
        ctx.strokeStyle=a.color; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(ax,ay); ctx.quadraticCurveTo(2*px-(ax+bx)/2, 2*py-(ay+by)/2, bx, by); ctx.stroke();
      });
      if(cur){ ctx.fillStyle='#d33'; cur.forEach(p=>{ ctx.beginPath(); ctx.arc(X(p.x),Y(p.y),4,0,Math.PI*2); ctx.fill(); }); }
      ctx.restore();
    }
  });
  H.curve = function(){
    switchView('graph'); if(!chart) plotGraph();
    cur=[]; window._psTool='curve'; setStatus('Curve: click the start, then the end, then a point the curve should pass through.');
  };
  cv.addEventListener('click', e=>{
    if(window._psTool!=='curve' || !cur || !chart) return;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs||!ys||!ca||xs.type==='category'||ys.type==='category') return setStatus('Curve needs a numeric X/Y graph (try Line or Scatter).');
    const p=Chart.helpers.getRelativePosition(e,chart);
    if(p.x<ca.left||p.x>ca.right||p.y<ca.top||p.y>ca.bottom) return;
    cur.push({x:xs.getValueForPixel(p.x), y:ys.getValueForPixel(p.y)});
    if(cur.length<3){ chart.draw(); return setStatus('Curve: point '+cur.length+' of 3 set.'); }
    const q=cur.map(v=>({x:f4(v.x),y:f4(v.y)}));
    snapshotState(); graphAnnotations.push({id:'a'+Date.now(), type:'curve', a:q[0], b:q[1], p:q[2], color:'#8e44ad'});
    cur=[]; renderAnnotationList(); chart.update();
    setStatus('Curve added. Click three more points for another; Pointer turns the tool off.');
  });
  const prevPointer=H.pointer; H.pointer=function(){ prevPointer(); cur=null; if(chart) chart.draw(); };

  /* ---------- Border Color: outline of bars / point markers ---------- */
  H.border = function(){
    if(!noPie()) return setStatus('Plot a line, scatter or bar graph first, then use Border Color.');
    showPrompt('Border Color',
      seriesPicker()+'<br><br><label>Color<br><input type="color" id="pBdC" value="#000000" style="width:100%;height:34px"></label><br><br>'+
      '<label>Width (px)<br><input class="num" id="pBdW" value="2" style="width:100%" inputmode="decimal"></label>',
      ()=>{
        const i=+document.getElementById('pSerX').value, d=chart.data.datasets[i], col=document.getElementById('pBdC').value, w=Math.max(0,Math.min(12,+document.getElementById('pBdW').value||0));
        if(d.type==='bar' || chart.config.type==='bar'){ d.borderColor=col; d.borderWidth=w; }
        else{ d.pointBorderColor=col; d.pointBorderWidth=w; d.pointRadius=Math.max(+d.pointRadius||0,4); }
        chart.update(); setStatus('Border of "'+(d.label||('Series '+(i+1)))+'" set to '+col+', '+w+'px.');
      });
  };

  /* ---------- Bring to Front / Send to Back: change a series' drawing order ---------- */
  function reorder(front){
    if(!noPie()) return setStatus('Plot a line, scatter or bar graph first.');
    if(chart.data.datasets.length<2) return setStatus('You need two or more series to change their order.');
    showPrompt(front?'Bring to Front':'Send to Back', seriesPicker(), ()=>{
      const i=+document.getElementById('pSerX').value, ds=chart.data.datasets, ord=ds.map(d=>+d.order||0);
      ds[i].order = front ? __psMin([...ord])-1 : __psMax([...ord])+1;
      chart.update(); setStatus('"'+(ds[i].label||('Series '+(i+1)))+'" '+(front?'brought to front.':'sent to back.')+' Re-plotting resets the order.');
    });
  }
  H.front=()=>reorder(true); H.back=()=>reorder(false);

  /* ---------- Rotate: Column <-> horizontal Bar ---------- */
  H.rot = function(){
    const sel=document.getElementById('chartTypeSelect'), t=sel.value;
    const to = t==='bar' ? 'barh' : t==='barh' ? 'bar' : null;
    if(!to) return setStatus('Rotate switches Column and Bar graphs — pick one of those graph types first.');
    sel.value=to; sel.dispatchEvent(new Event('change')); switchView('graph'); plotGraph();
    setStatus('Rotated to '+(to==='barh'?'horizontal Bar':'Column')+'.');
  };

  /* ---------- the five dropdowns: Zoom %, Line Style, Line Width, Font, Font Size ---------- */
  function quick(){ if(!chart) return; const an=chart.options.animation; chart.options.animation=false; try{ chart.stop(); chart.update(); chart.stop(); } finally{ chart.options.animation=an; } }
  function wire(){
    const all=[...document.querySelectorAll('#oIcons .oi-sel')];
    if(!all.length) return false;
    const by=t=>all.find(s=>s.options[0] && s.options[0].textContent===t);
    let s;
    if(s=by('100%')) s.onchange=function(){ const s=this;
      const pct=parseFloat(s.value);
      const sheetOn=(document.getElementById('view-sheet')||{}).classList&&document.getElementById('view-sheet').classList.contains('active');
      if(sheetOn || !chart){
        /* Worksheet zoom: scale the grid itself */
        const tb=document.getElementById('sheet'), fh=document.getElementById('fillHandle');
        if(tb){ tb.style.zoom=(pct/100); if(fh) fh.style.display=(pct===100?'':'none'); }
        return setStatus('Worksheet zoom '+s.value+'.');
      }
      if(!chartIsZoomable()) return setStatus('Zoom % works on Line, Bar, Scatter and Bubble graphs.');
      resetChartZoom(); chart.stop();
      if(pct!==100){
        const k=100/pct, xs=chart.scales.x, ys=chart.scales.y, sx=chart.options.scales.x, sy=chart.options.scales.y;
        const cx=(xs.min+xs.max)/2, cy=(ys.min+ys.max)/2, hx=(xs.max-xs.min)/2*k, hy=(ys.max-ys.min)/2*k;
        sx.min=cx-hx; sx.max=cx+hx; sy.min=cy-hy; sy.max=cy+hy;
        const y1s=chart.scales.y1, y1o=chart.options.scales.y1;
        if(y1s&&y1o){ const c1=(y1s.min+y1s.max)/2, h1=(y1s.max-y1s.min)/2*k; y1o.min=c1-h1; y1o.max=c1+h1; }
        quick();
      }
      if(pct===100) quick();
      setStatus('Zoom '+s.value+' (centered). Scroll or Reset Zoom to change.');
    };
    if(s=by('Solid')) s.onchange=function(){ const s=this;
      window._psDash = ({Solid:null,Dash:[8,5],Dot:[2,4],'Dash Dot':[8,4,2,4]})[s.value];
      if(chart) quick(); setStatus('Line style: '+s.value+(chart?'.':' (applies on next Plot).'));
    };
    if(s=by('0.5')){ s.innerHTML=''; for(let i=1;i<=30;i++){ const v=(i/10).toString(); s.add(new Option(v,v)); } s.add(new Option('Custom…','Custom…')); s.value='1'; s.dataset.cur='1'; }
    if(s) s.onchange=function(){ const s=this;
      const applyLW=val=>{
        s.dataset.cur=String(val);
        const w=Math.min(3,Math.max(0.1,parseFloat(val)||1)); window._psLW=w;
        const inp=document.getElementById('lineSizeSelect'); if(inp){ inp.min='0.1'; inp.step='0.1'; inp.max='20'; inp.value=String(w); }
        if(!window._psLWreg){ window._psLWreg=true; Chart.register({id:'psLineWidth',beforeUpdate(c){
          const lw=window._psLW; if(!lw||c.canvas.id!=='mainChart') return;
          c.data.datasets.forEach(d=>{ if(/^(Trend|Fit|Custom fit)/.test(d.label||'')) return;
            if(d.type==='bar'||(!d.type&&c.config.type==='bar')||c.config.type==='pie'||c.config.type==='doughnut') return;
            d.borderWidth=lw; });
        }}); }
        if(!chart) return setStatus('Line width '+s.value+' (applies on next Plot).');
        quick(); setStatus('Line width set to '+s.value+'.');
      };
      if(s.value==='Custom…'){
        const curVal=s.dataset.cur||'1';
        s.value=curVal;
        showPrompt('Custom Line Width','<label>Line width (0.1 to 3 px):<br><input class="num" id="psLwCustomInp" type="number" min="0.1" max="3" step="0.1" value="'+curVal+'" style="width:100%"></label>',()=>{
          const el=document.getElementById('psLwCustomInp');
          const v=parseFloat(el?el.value:'');
          if(!(v>=0.1)) return setStatus('Line width must be >= 0.1.');
          const c=Math.min(3,Math.round(v*100)/100);
          let o=[...s.options].find(x=>parseFloat(x.value)===c);
          if(!o){ o=new Option(String(c),String(c)); s.add(o,s.options[s.options.length-1]); }
          s.value=o.value;
          applyLW(s.value);
        });
        return;
      }
      applyLW(s.value);
    };
    const fontSel=by('Arial'), sizeSel=by('9');
    if(fontSel){ ['Verdana','Tahoma','Georgia','Trebuchet MS','Segoe UI','Roboto','Helvetica','Consolas','Comic Sans MS','Impact','Palatino Linotype','Cambria','Garamond','Lucida Console','Courier','monospace','serif','sans-serif'].forEach(f=>{ if(![...fontSel.options].some(o=>o.value===f)) fontSel.add(new Option(f,f)); }); }
    if(sizeSel){ [6,7,8,11,13,16,20,22,26,28,32,36,40,48,60,72].forEach(n=>{ if(![...sizeSel.options].some(o=>+o.value===n)) sizeSel.add(new Option(String(n),String(n))); });
      [...sizeSel.options].sort((a,b)=>a.value-b.value).forEach(o=>sizeSel.add(o)); }
    const sheetOn=()=>{ const v=document.getElementById('view-sheet'); return v&&v.classList.contains('active'); };
    function applyFont(){
      const fam=(fontSel?fontSel.value:'Arial')+', sans-serif', sz=sizeSel?+sizeSel.value:12;
      window._psFont={family:fam,size:sz};
      Chart.defaults.font.family=fam; Chart.defaults.font.size=sz;
      const tb=document.getElementById('sheet'); if(tb){ tb.style.fontFamily=fam; tb.style.fontSize=sz+'px'; }
      if(chart){
        const cfg=(chart.config&&chart.config.options)||chart.options;
        try{
          cfg.font={family:fam,size:sz};
          const sc=cfg.scales||{};
          Object.keys(sc).forEach(k=>{ const a=sc[k]; if(!a) return;
            if(!a.ticks) a.ticks={}; a.ticks.font={family:fam,size:sz};
            if(a.title&&a.title.display!==false) a.title.font={family:fam,size:sz+1}; });
          const pl=cfg.plugins||(cfg.plugins={});
          if(pl.title&&pl.title.display!==false) pl.title.font={family:fam,size:sz+4,weight:'bold'};
          if(pl.legend&&pl.legend.display!==false){ if(!pl.legend.labels) pl.legend.labels={}; pl.legend.labels.font={family:fam,size:sz}; }
        }catch(e){ console.warn('font apply',e); }
        quick();
      }
    }
    if(fontSel) fontSel.onchange=()=>{ applyFont(); setStatus('Font: '+fontSel.value+'.'); };
    if(sizeSel) sizeSel.onchange=()=>{ applyFont(); setStatus('Font size: '+sizeSel.value+' px.'); };
    return true;
  }
  if(!wire()){ let n=0; const t=setInterval(()=>{ if(wire()||++n>40) clearInterval(t); },250); }
})();

/* ---- Real actions for 12 more controls: Object Manager, Messages Log, Smart Hint Log, Project Explorer, Apps, Align L/R/T/B, Distribute, Group, Pattern ---- */
(function(){
  const H = window.__psIcons;
  const f4 = v=>+Number(v).toPrecision(4);
  const esc = s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const selIds = new Set();

  /* ----- annotation geometry helpers: every point as [object, xKey, yKey] ----- */
  function refs(a){
    if(a.type==='shape') return [[a,'x1','y1'],[a,'x2','y2']];
    if(a.type==='curve') return [[a.a,'x','y'],[a.b,'x','y'],[a.p,'x','y']];
    if(a.type==='poly')  return a.pts.map(p=>[p,'x','y']);
    if(a.type==='text')  return [[a,'x','y']];
    return [];
  }
  function bbox(a){
    const r=refs(a); if(!r.length) return null;
    const xs=r.map(q=>+q[0][q[1]]), ys=r.map(q=>+q[0][q[2]]);
    return {x0:__psMin([...xs]), x1:__psMax([...xs]), y0:__psMin([...ys]), y1:__psMax([...ys])};
  }
  function shift(a,dx,dy){ refs(a).forEach(q=>{ q[0][q[1]]=f4(+q[0][q[1]]+dx); q[0][q[2]]=f4(+q[0][q[2]]+dy); }); }
  const describe = a=>{
    const g=a.group?'⛓ ':'';
    if(a.type==='shape') return g+({arrow:'Arrow',rect:'Rectangle',ellipse:'Ellipse'})[a.kind]+' ('+a.x1+', '+a.y1+')→('+a.x2+', '+a.y2+')';
    if(a.type==='curve') return g+'Curve ('+a.a.x+', '+a.a.y+')→('+a.b.x+', '+a.b.y+')';
    if(a.type==='poly')  return g+'Polyline, '+a.pts.length+' points';
    if(a.type==='text')  return g+'Text "'+a.text+'" @ ('+a.x+', '+a.y+')';
    return a.type==='hline' ? 'H-line @ y='+a.value : 'V-line @ x='+a.value;
  };
  const movable = ()=>graphAnnotations.filter(a=>selIds.has(a.id) && refs(a).length);
  function refresh(){ renderAnnotationList(); if(chart) chart.update(); }

  /* ---------- Object Manager: tick annotations to select them, ✕ deletes ---------- */
  function objectManager(){
    const body = graphAnnotations.length
      ? graphAnnotations.map(a=>'<div class="psOm" style="display:flex;gap:6px;align-items:center;margin:3px 0"><label style="flex:1"><input type="checkbox" data-omid="'+a.id+'"'+(selIds.has(a.id)?' checked':'')+'> '+esc(describe(a))+'</label><span data-omdel="'+a.id+'" style="cursor:pointer;opacity:.7">✕</span></div>').join('')
      : '<p class="small">No annotations on this graph yet — draw an arrow, rectangle, curve, text label…</p>';
    showStub('Object Manager', '<div style="max-height:240px;overflow:auto">'+body+'</div><p class="small">Tick objects, then use Align, Distribute or Group in the bottom bar.</p>');
  }
  document.addEventListener('change', e=>{
    const id=e.target.dataset && e.target.dataset.omid; if(!id) return;
    const a=graphAnnotations.find(x=>x.id===id), set=a&&a.group ? graphAnnotations.filter(x=>x.group===a.group) : [a];
    set.forEach(x=>{ if(!x) return; e.target.checked ? selIds.add(x.id) : selIds.delete(x.id); });
    document.querySelectorAll('[data-omid]').forEach(cb=>{ cb.checked=selIds.has(cb.dataset.omid); });
    setStatus(selIds.size+' object(s) selected.');
  });
  document.addEventListener('click', e=>{
    const id=e.target.dataset && e.target.dataset.omdel; if(!id) return;
    snapshotState(); graphAnnotations=graphAnnotations.filter(a=>a.id!==id); selIds.delete(id); refresh(); objectManager();
  });

  /* ---------- Align Left / Right / Top / Bottom, Distribute, Group ---------- */
  function align(mode){
    const t=movable(); if(t.length<2) return setStatus('Pick 2 or more objects first: open Object Manager (right edge) and tick them.');
    const bb=t.map(bbox); let ref;
    if(mode==='l') ref=__psMin([...bb.map(b=>b.x0)]); if(mode==='r') ref=__psMax([...bb.map(b=>b.x1)]);
    if(mode==='t') ref=__psMax([...bb.map(b=>b.y1)]); if(mode==='b') ref=__psMin([...bb.map(b=>b.y0)]);
    snapshotState();
    t.forEach((a,i)=>{ const b=bb[i]; shift(a, mode==='l'?ref-b.x0 : mode==='r'?ref-b.x1 : 0, mode==='t'?ref-b.y1 : mode==='b'?ref-b.y0 : 0); });
    refresh(); setStatus('Aligned '+t.length+' objects ('+({l:'left',r:'right',t:'top',b:'bottom'})[mode]+').');
  }
  H.al_l=()=>align('l'); H.al_r=()=>align('r'); H.al_t=()=>align('t'); H.al_b=()=>align('b');
  H.dist = function(){
    const t=movable(); if(t.length<3) return setStatus('Distribute needs 3 or more selected objects (Object Manager).');
    const items=t.map(a=>({a,b:bbox(a)})).map(o=>({...o,c:(o.b.x0+o.b.x1)/2})).sort((p,q)=>p.c-q.c);
    const first=items[0].c, step=(items[items.length-1].c-first)/(items.length-1);
    snapshotState(); items.forEach((o,i)=>shift(o.a, first+i*step-o.c, 0));
    refresh(); setStatus('Distributed '+t.length+' objects evenly along X.');
  };
  H.group = function(){
    const t=graphAnnotations.filter(a=>selIds.has(a.id));
    if(t.length<2){
      const had=t.filter(a=>a.group); if(had.length){ snapshotState(); graphAnnotations.forEach(a=>{ if(had.some(h=>h.group===a.group)) delete a.group; }); refresh(); return setStatus('Ungrouped.'); }
      return setStatus('Pick 2 or more objects first (Object Manager), then click Group. Click it on a group to ungroup.');
    }
    const g='g'+Date.now(); snapshotState(); t.forEach(a=>{ a.group=g; }); refresh();
    setStatus('Grouped '+t.length+' objects — ticking one in Object Manager now selects them all.');
  };

  /* ---------- Pattern: hatch / cross / dot fill for a series ---------- */
  H.pattern = function(){
    if(!chart || ['pie','doughnut','polarArea','radar'].includes(chart.config.type)) return setStatus('Plot a line, scatter or bar graph first, then use Pattern.');
    const ds=chart.data.datasets;
    showPrompt('Pattern Fill',
      '<label>Series<br><select class="num" style="width:100%" id="pPtS">'+ds.map((d,i)=>'<option value="'+i+'">'+esc(d.label||('Series '+(i+1)))+'</option>').join('')+'</select></label><br><br>'+
      '<label>Pattern<br><select class="num" style="width:100%" id="pPtP"><option value="h">Diagonal hatch</option><option value="x">Cross-hatch</option><option value="d">Dots</option></select></label>',
      ()=>{
        const i=+document.getElementById('pPtS').value, kind=document.getElementById('pPtP').value, d=ds[i];
        const col=/^#[0-9a-f]{6}/i.test(d.borderColor||'') ? d.borderColor.slice(0,7) : '#2C6E9E';
        const c=document.createElement('canvas'); c.width=c.height=10; const g=c.getContext('2d');
        g.strokeStyle=g.fillStyle=col; g.lineWidth=1.5;
        if(kind==='d'){ g.beginPath(); g.arc(5,5,1.6,0,Math.PI*2); g.fill(); }
        else{ g.beginPath(); g.moveTo(0,10); g.lineTo(10,0); g.moveTo(-2,2); g.lineTo(2,-2); g.moveTo(8,12); g.lineTo(12,8); if(kind==='x'){ g.moveTo(0,0); g.lineTo(10,10); } g.stroke(); }
        d.backgroundColor=chart.ctx.createPattern(c,'repeat'); if(d.type==='line'||chart.config.type==='line') d.fill=true;
        chart.update(); setStatus('Pattern applied to "'+(d.label||('Series '+(i+1)))+'". Re-plotting restores the theme fill.');
      });
  };

  /* ---------- side panels ---------- */
  const log=[];
  const stat=document.getElementById('statMsg');
  if(stat) new MutationObserver(()=>{ const t=stat.textContent; if(t && t!==(log[0]&&log[0].t)){ log.unshift({t,time:new Date().toLocaleTimeString()}); if(log.length>200) log.pop(); } }).observe(stat,{childList:true,characterData:true,subtree:true});
  function messagesLog(){
    showStub('Messages Log', log.length ? '<div style="max-height:240px;overflow:auto;font-size:12px">'+log.map(m=>'<div style="border-bottom:1px solid #ddd;padding:3px 0"><b>'+esc(m.time)+'</b> '+esc(m.t)+'</div>').join('')+'</div>' : '<p class="small">No messages yet — status messages will collect here as you work.</p>');
  }
  function smartHints(){
    const h=[], n=graphAnnotations.length, nums=columns.filter(c=>c.values.some(v=>v!==''&&!isNaN(parseFloat(v)))).length;
    if(nums<2) h.push('Only '+nums+' column(s) hold numbers — add data (Import or paste) to plot anything useful.');
    if(!chart) h.push('Nothing is plotted yet: choose X and Y columns on the Graph tab and press ▶ Plot.');
    else{
      h.push('Active graph type: '+document.getElementById('chartTypeSelect').value+'. Try Line + Symbol or Scatter to compare points.');
      if(chart.data.datasets.length>1) h.push(chart.data.datasets.length+' series on one graph — Layers hides some, Bring to Front reorders them.');
      if(!n) h.push('Annotate: Arrow, Rectangle, Text or Mark tools add labels you can align from the bottom bar.');
    }
    if(n>=2) h.push(n+' annotations — tick them in Object Manager, then Align, Distribute or Group.');
    if(window._psTool) h.push('Tool "'+window._psTool+'" is armed — click Pointer (top of the left column) to turn it off.');
    h.push('Ctrl+Z undoes sorts, transforms and annotation changes; Save Project keeps everything.');
    showStub('Smart Hint Log','<ul style="padding-left:18px;font-size:13px">'+h.map(x=>'<li style="margin:4px 0">'+esc(x)+'</li>').join('')+'</ul>');
  }
  function togglePane(id,name){
    const p=document.getElementById(id); if(!p) return;
    const hide=p.style.display!=='none'; p.style.display=hide?'none':'';
    window.dispatchEvent(new Event('resize')); setStatus(name+(hide?' hidden — click the tab again to show it.':' shown.'));
  }
  const ACTIONS={'Project Explorer':()=>togglePane('leftpane','Project Explorer'),'Messages Log':messagesLog,'Smart Hint Log':smartHints,'Apps':()=>togglePane('rightpane','Apps (analysis panel)'),'Object Manager':objectManager};
  function wire(){
    const btns=[...document.querySelectorAll('#oVL button,#oVR button')]; if(!btns.length) return false;
    btns.forEach(b=>{ const k=Object.keys(ACTIONS).find(n=>b.textContent.startsWith(n)); if(k) b.onclick=ACTIONS[k]; });
    return true;
  }
  if(!wire()){ let n=0; const t=setInterval(()=>{ if(wire()||++n>40) clearInterval(t); },250); }
})();

/* ---- Last demo control: bottom-bar size dropdown = annotation text size ---- */
(function(){
  function wire(){
    const s=[...document.querySelectorAll('#oBot .oi-sel')].find(x=>x.options[0]&&x.options[0].textContent==='10');
    if(!s) return false;
    s.title='Annotation text size';
    s.onchange=()=>{
      window._psAnnSize=+s.value; if(chart) chart.update();
      setStatus('Annotation text size: '+s.value+' px (text labels, marks and line labels).');
    };
    return true;
  }
  if(!wire()){ let n=0; const t=setInterval(()=>{ if(wire()||++n>40) clearInterval(t); },250); }
})();

/* ---- Persistence: Save Project / Open Project now keep the formatting extras ---- */
(function(){
  const H = window.__psIcons, title = document.getElementById('chartTitle');
  const baseSave = serializeProject, baseRestore = restoreProjectFromObject;
  serializeProject = function(){
    const p = baseSave();
    p.psExtras = {
      bold: Chart.defaults.font.weight==='bold', italic: Chart.defaults.font.style==='italic',
      underline: title.style.textDecoration.indexOf('underline')>=0, align: title.style.textAlign||'',
      fontFamily: Chart.defaults.font.family, fontSize: Chart.defaults.font.size,
      psFont: window._psFont || null,
      dash: window._psDash||null, lw: window._psLW||null, annSize: window._psAnnSize||null,
      locked: document.getElementById('sheetWrap').classList.contains('psLocked')
    };
    return p;
  };
  restoreProjectFromObject = function(proj){
    const r = baseRestore(proj), x = proj && proj.psExtras;
    if(!x) return r;
    try{
      const gRaw = proj && Array.isArray(proj.graphs) && proj.graphs[activeGraphIdx];
      const hasGraphExt = !!(gRaw && gRaw.ext && gRaw.ext.typo);
      if(!hasGraphExt){
        if(x.bold !== (Chart.defaults.font.weight==='bold')) H.bold();
        if(x.italic !== (Chart.defaults.font.style==='italic')) H.italic();
        if(x.underline !== (title.style.textDecoration.indexOf('underline')>=0)) H.underline();
        title.style.textAlign = x.align || '';
        if(x.fontFamily) Chart.defaults.font.family = x.fontFamily;
        if(x.fontSize) Chart.defaults.font.size = x.fontSize;
        if(x.psFont) window._psFont = x.psFont;
        window._psDash = x.dash || null;
        window._psLW = x.lw || null;
        window._psAnnSize = x.annSize || null;
        if(graphs[activeGraphIdx]) graphs[activeGraphIdx].ext = _psCaptureGraphExt();
      }
      const sRaw = proj && Array.isArray(proj.sheets) && proj.sheets[activeSheetIdx];
      if(!(sRaw && typeof sRaw.locked === 'boolean')){
        if(x.locked !== document.getElementById('sheetWrap').classList.contains('psLocked')) H.lock();
        if(sheets[activeSheetIdx]) sheets[activeSheetIdx].locked = document.getElementById('sheetWrap').classList.contains('psLocked');
      }
      if(chart) chart.update();
    }catch(err){ console.warn('PlotStudio: could not restore formatting extras', err); }
    return r;
  };
})();

/* ---- Mobile: reach Object Manager, the logs and Lock from the "⋯" menu (the side tabs are hidden on narrow screens) ---- */
document.getElementById('mobileMoreBtn').addEventListener('click', ()=>{
  const body = document.getElementById('stubBody'); if(!body) return;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:8px;';
  const tab = name=>[...document.querySelectorAll('#oVL button,#oVR button')].find(b=>b.textContent.startsWith(name));
  [['🗂 Object Manager','Object Manager'],['💬 Messages Log','Messages Log'],['💡 Smart Hint Log','Smart Hint Log']].forEach(([label,name])=>{
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = label;
    b.onclick = ()=>{ const t = tab(name); if(t) t.click(); else setStatus(name+' is not available yet.'); };
    wrap.appendChild(b);
  });
  const lk = document.createElement('button'); lk.className = 'btn'; lk.textContent = '🔒 Lock / unlock worksheet';
  lk.onclick = ()=>{ document.getElementById('stubModal').classList.remove('show'); window.__psIcons.lock(); };
  wrap.appendChild(lk);
  body.appendChild(wrap);
});

/* ---- SVG export: draw every annotation (lines, text, arrows, shapes, curves, polylines) ---- */
function psSvgAnnotations(){
  if(!chart || !chart.scales.x || !chart.scales.y || !graphAnnotations.length) return '';
  const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea, sz=window._psAnnSize||12;
  const X=v=>xs.getPixelForValue(+v), Y=v=>ys.getPixelForValue(+v), r=n=>Math.round(n*10)/10;
  let o='<defs><clipPath id="psAnnClip"><rect x="'+ca.left+'" y="'+ca.top+'" width="'+(ca.right-ca.left)+'" height="'+(ca.bottom-ca.top)+'"/></clipPath></defs><g clip-path="url(#psAnnClip)" font-family="sans-serif">';
  if(window._psHideAllAnnotations) return o+'</g>';
  const svgDash = d => d==='dot' ? ' stroke-dasharray="2 3"' : (d==='solid'||d==='none') ? '' : ' stroke-dasharray="6 4"';
  graphAnnotations.forEach(a=>{
    if(a.visible===false) return;
    const c=a.color||'#a4372f', lw=a.lineWidth||1.5;
    if(a.type==='hband'){
      const yA=Y(a.y1), yB=Y(a.y2), top=r(Math.min(yA,yB)), h=r(Math.abs(yB-yA)), op=a.opacity!=null?a.opacity:.14;
      o+='<rect x="'+ca.left+'" y="'+top+'" width="'+r(ca.right-ca.left)+'" height="'+h+'" fill="'+c+'" fill-opacity="'+op+'" stroke="'+c+'" stroke-width="1"'+svgDash(a.dash||'dot')+'/>';
      if(a.text) o+='<text x="'+(ca.right-6)+'" y="'+(top+12)+'" text-anchor="end" font-size="'+(sz-1)+'" fill="'+c+'">'+svgEsc(a.text)+'</text>';
    }
    else if(a.type==='vband'){
      const xA=X(a.x1), xB=X(a.x2), left=r(Math.min(xA,xB)), w=r(Math.abs(xB-xA)), op=a.opacity!=null?a.opacity:.14;
      o+='<rect x="'+left+'" y="'+ca.top+'" width="'+w+'" height="'+r(ca.bottom-ca.top)+'" fill="'+c+'" fill-opacity="'+op+'" stroke="'+c+'" stroke-width="1"'+svgDash(a.dash||'dot')+'/>';
      if(a.text) o+='<text x="'+(left+5)+'" y="'+(ca.top+13)+'" font-size="'+(sz-1)+'" fill="'+c+'">'+svgEsc(a.text)+'</text>';
    }
    else if(a.type==='hline'){ const y=r(Y(a.value)); o+='<line x1="'+ca.left+'" x2="'+ca.right+'" y1="'+y+'" y2="'+y+'" stroke="'+c+'" stroke-width="'+lw+'"'+svgDash(a.dash||'dash')+'/><text x="'+(ca.left+4)+'" y="'+(y-4)+'" font-size="'+(sz-1)+'" fill="'+c+'">'+svgEsc(a.text||('y='+a.value))+'</text>'; }
    else if(a.type==='vline'){ const x=r(X(a.value)); o+='<line x1="'+x+'" x2="'+x+'" y1="'+ca.top+'" y2="'+ca.bottom+'" stroke="'+c+'" stroke-width="'+lw+'"'+svgDash(a.dash||'dash')+'/><text x="'+(x+4)+'" y="'+(ca.top+12)+'" font-size="'+(sz-1)+'" fill="'+c+'">'+svgEsc(a.text||('x='+a.value))+'</text>'; }
    else if(a.type==='text'){
      const lines=String(a.text||'').split(/\r?\n/), tsz=Number(a.fontSize)||sz, lh=Math.round(tsz*1.28), px=r(X(a.x)), py=r(Y(a.y));
      if(a.box){
        const mw=Math.max(...lines.map(l=>l.length))*tsz*0.62+14, mh=lines.length*lh+8;
        o+='<rect x="'+r(px-7)+'" y="'+r(py-tsz-3)+'" width="'+r(mw)+'" height="'+r(mh)+'" fill="'+(a.bg||'#ffffff')+'" fill-opacity=".92" stroke="'+(a.borderColor||c)+'" stroke-width="1.2"/>';
      }
      o+='<text x="'+px+'" y="'+py+'" font-size="'+tsz+'" font-weight="'+(a.bold!==false?'700':'400')+'" fill="'+c+'">'+lines.map((l,idx)=>'<tspan x="'+px+'" dy="'+(idx===0?0:lh)+'">'+svgEsc(l)+'</tspan>').join('')+'</text>';
    }
    else if(a.type==='shape'){
      const x1=X(a.x1), y1=Y(a.y1), x2=X(a.x2), y2=Y(a.y2);
      if(a.kind==='rect') o+='<rect x="'+r(Math.min(x1,x2))+'" y="'+r(Math.min(y1,y2))+'" width="'+r(Math.abs(x2-x1))+'" height="'+r(Math.abs(y2-y1))+'" fill="'+c+'" fill-opacity=".12" stroke="'+c+'" stroke-width="2"/>';
      else if(a.kind==='ellipse') o+='<ellipse cx="'+r((x1+x2)/2)+'" cy="'+r((y1+y2)/2)+'" rx="'+r(Math.abs(x2-x1)/2)+'" ry="'+r(Math.abs(y2-y1)/2)+'" fill="'+c+'" fill-opacity=".12" stroke="'+c+'" stroke-width="2"/>';
      else{ const g=Math.atan2(y2-y1,x2-x1), h=12;
        o+='<line x1="'+r(x1)+'" y1="'+r(y1)+'" x2="'+r(x2)+'" y2="'+r(y2)+'" stroke="'+c+'" stroke-width="2"/><polygon points="'+r(x2)+','+r(y2)+' '+r(x2-h*Math.cos(g-.4))+','+r(y2-h*Math.sin(g-.4))+' '+r(x2-h*Math.cos(g+.4))+','+r(y2-h*Math.sin(g+.4))+'" fill="'+c+'"/>'; }
    }
    else if(a.type==='curve'){
      const ax=X(a.a.x), ay=Y(a.a.y), bx=X(a.b.x), by=Y(a.b.y), px=X(a.p.x), py=Y(a.p.y);
      o+='<path d="M'+r(ax)+' '+r(ay)+' Q'+r(2*px-(ax+bx)/2)+' '+r(2*py-(ay+by)/2)+' '+r(bx)+' '+r(by)+'" fill="none" stroke="'+c+'" stroke-width="2"/>';
    }
    else if(a.type==='poly'){
      o+='<polyline points="'+a.pts.map(p=>r(X(p.x))+','+r(Y(p.y))).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2"/>';
    }
  });
  return o+'</g>';
}

/* ---- Step 6/10: Direct On-Canvas Graph Manipulation (Selectable/Draggable/Editable Annotations, Draggable Title, Delete key, Box Zoom UI) ---- */
function psSyncTitleModeUI(g){
  const row = document.getElementById('chartTitleRow'), btn = document.getElementById('psTitleModeBtn');
  const on = !!(g && g.titleOnCanvas);
  if(row) row.classList.toggle('in-canvas', on);
  if(btn) btn.classList.toggle('on', on);
}
function psAddStatBox(text, opts){
  const o = opts || {};
  if(!chart || !chart.scales || !chart.scales.x || !chart.scales.y) return null;
  const xs = chart.scales.x, ys = chart.scales.y;
  const x = (o.x !== undefined) ? o.x : +Number(xs.min + (xs.max - xs.min) * 0.06).toPrecision(4);
  const y = (o.y !== undefined) ? o.y : +Number(ys.max - (ys.max - ys.min) * 0.14).toPrecision(4);
  snapshotState();
  const id = 'a' + Date.now();
  const ann = {
    id, type:'text', x, y, text: String(text || 'Note'),
    color: o.color || undefined, box: true, bold: !!o.bold,
    fontSize: o.fontSize || 11.5, bg: o.bg || undefined, borderColor: o.borderColor || undefined
  };
  graphAnnotations.push(ann);
  window._psSelectedAnnId = id;
  renderAnnotationList();
  chart.update();
  scheduleAutosave();
  return ann;
}
function psEditAnnotationDialog(a){
  if(!a) return;
  const escV = v => String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  if(a.type === 'text'){
    showPrompt('Edit Annotation',
      '<label>Text (multi-line)<br><textarea class="num" id="eaTxt" rows="4" style="width:100%;font:12.5px sans-serif">'+escV(a.text||'')+'</textarea></label>'+
      '<div style="display:flex;gap:10px;align-items:center;margin-top:8px;flex-wrap:wrap">'+
      '<label>Color <input type="color" id="eaCol" value="'+(/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#1c2530')+'"></label>'+
      '<label>Size <input class="num" type="number" id="eaSz" min="8" max="36" value="'+(a.fontSize||window._psAnnSize||12)+'" style="width:56px"></label>'+
      '<label><input type="checkbox" id="eaBold"'+(a.bold!==false?' checked':'')+'> Bold</label>'+
      '<label><input type="checkbox" id="eaBox"'+(a.box?' checked':'')+'> Boxed note</label></div>'+
      '<div style="margin-top:10px"><button type="button" class="btn" id="eaDel" style="color:#b71c1c">🗑 Delete annotation</button></div>',
      ()=>{
        snapshotState();
        a.text = document.getElementById('eaTxt').value;
        a.color = document.getElementById('eaCol').value || a.color;
        a.fontSize = Math.max(8, Math.min(36, parseInt(document.getElementById('eaSz').value,10)||12));
        a.bold = !!document.getElementById('eaBold').checked;
        a.box = !!document.getElementById('eaBox').checked;
        renderAnnotationList(); chart.update(); scheduleAutosave();
        setStatus('Annotation updated.');
      });
  } else if(a.type === 'hline' || a.type === 'vline'){
    const axisNm = a.type==='hline' ? 'Y value' : 'X value';
    showPrompt('Edit Reference Line',
      '<label>'+axisNm+'<br><input class="num" id="eaVal" style="width:100%" value="'+escV(a.value)+'"></label><br><br>'+
      '<label>Label text<br><input class="num" id="eaTxt" style="width:100%" value="'+escV(a.text||'')+'"></label><br><br>'+
      '<label>Color <input type="color" id="eaCol" value="'+(/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#a4372f')+'"></label>'+
      '<div style="margin-top:10px"><button type="button" class="btn" id="eaDel" style="color:#b71c1c">🗑 Delete line</button></div>',
      ()=>{
        const v = parseFloat(document.getElementById('eaVal').value);
        if(!isFinite(v)) return setStatus('Enter a valid number.');
        snapshotState();
        a.value = v;
        a.text = document.getElementById('eaTxt').value.trim() || ((a.type==='hline'?'y=':'x=')+v);
        a.color = document.getElementById('eaCol').value || a.color;
        renderAnnotationList(); chart.update(); scheduleAutosave();
        setStatus('Reference line updated.');
      });
  } else if(a.type === 'hband' || a.type === 'vband'){
    const isH = a.type === 'hband';
    showPrompt(isH ? 'Edit Horizontal Y-Band' : 'Edit Vertical X-Band',
      '<label>'+(isH?'Y min':'X min')+'<br><input class="num" id="eaB1" style="width:100%" value="'+escV(isH?a.y1:a.x1)+'"></label><br><br>'+
      '<label>'+(isH?'Y max':'X max')+'<br><input class="num" id="eaB2" style="width:100%" value="'+escV(isH?a.y2:a.x2)+'"></label><br><br>'+
      '<label>Label text<br><input class="num" id="eaTxt" style="width:100%" value="'+escV(a.text||'')+'"></label><br><br>'+
      '<div style="display:flex;gap:10px;align-items:center"><label>Color <input type="color" id="eaCol" value="'+(/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#2b7de9')+'"></label>'+
      '<label>Opacity <input class="num" id="eaOp" type="number" step="0.05" min="0.05" max="0.6" style="width:60px" value="'+escV(a.opacity!=null?a.opacity:0.14)+'"></label></div>'+
      '<div style="margin-top:10px"><button type="button" class="btn" id="eaDel" style="color:#b71c1c">🗑 Delete band</button></div>',
      ()=>{
        const v1 = parseFloat(document.getElementById('eaB1').value), v2 = parseFloat(document.getElementById('eaB2').value);
        if(!isFinite(v1) || !isFinite(v2)) return setStatus('Enter valid numeric band bounds.');
        snapshotState();
        if(isH){ a.y1 = v1; a.y2 = v2; } else { a.x1 = v1; a.x2 = v2; }
        a.text = document.getElementById('eaTxt').value.trim();
        a.color = document.getElementById('eaCol').value || a.color;
        a.opacity = Math.max(0.03, Math.min(0.6, parseFloat(document.getElementById('eaOp').value) || 0.14));
        renderAnnotationList(); chart.update(); scheduleAutosave();
        setStatus('Band updated.');
      });
  } else {
    showPrompt('Edit Shape / Drawing',
      '<label>Stroke / Color <input type="color" id="eaCol" value="'+(/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#2C6E9E')+'"></label>'+
      '<div style="margin-top:10px"><button type="button" class="btn" id="eaDel" style="color:#b71c1c">🗑 Delete object</button></div>',
      ()=>{
        snapshotState();
        a.color = document.getElementById('eaCol').value || a.color;
        renderAnnotationList(); chart.update(); scheduleAutosave();
      });
  }
  setTimeout(()=>{
    const db = document.getElementById('eaDel');
    if(db) db.onclick = ()=>{
      const pm = document.getElementById('promptModal'); if(pm) pm.classList.remove('show');
      snapshotState();
      graphAnnotations = graphAnnotations.filter(x=>x.id!==a.id);
      if(window._psSelectedAnnId === a.id) window._psSelectedAnnId = null;
      renderAnnotationList(); chart.update(); scheduleAutosave();
      setStatus('Deleted annotation (Ctrl+Z undoes).');
    };
  }, 15);
}
function psEditCanvasTitleDialog(){
  const tEl = document.getElementById('chartTitle'), g = graphs[activeGraphIdx];
  if(!tEl || !g) return;
  const cur = tEl.value || '';
  showPrompt('Edit On-Canvas Title',
    '<label>Title text<br><input class="num" id="etVal" style="width:100%" value="'+cur.replace(/"/g,'&quot;')+'"></label>'+
    '<div style="margin-top:8px"><button type="button" class="btn" id="etResetPos">Reset position</button> <button type="button" class="btn" id="etDock">Dock title above chart</button></div>',
    ()=>{
      snapshotState();
      tEl.value = document.getElementById('etVal').value;
      g.title = tEl.value;
      chart.draw(); scheduleAutosave();
      setStatus('Graph title updated.');
    });
  setTimeout(()=>{
    const rp = document.getElementById('etResetPos'), dk = document.getElementById('etDock'), pm = document.getElementById('promptModal');
    if(rp) rp.onclick = ()=>{ g.titleXY = {x:0.5, y:0.045}; chart.draw(); scheduleAutosave(); setStatus('Title position centered at top.'); };
    if(dk) dk.onclick = ()=>{ if(pm) pm.classList.remove('show'); g.titleOnCanvas = false; psSyncTitleModeUI(g); chart.draw(); scheduleAutosave(); setStatus('Title docked above plot.'); };
  }, 15);
}
(function(){
  const cv = document.getElementById('mainChart');
  let drag = null;
  let titleDrag = null;
  const segD = (px,py,ax,ay,bx,by)=>{ const dx=bx-ax, dy=by-ay, L=dx*dx+dy*dy, t=L?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/L)):0; return Math.hypot(px-(ax+t*dx), py-(ay+t*dy)); };
  const pts = a=> a.type==='shape' ? [{x:a.x1,y:a.y1},{x:a.x2,y:a.y2}] : a.type==='curve' ? [a.a,a.b,a.p] : a.type==='poly' ? a.pts : a.type==='text' ? [a] : [];
  function hit(px,py){
    if(window._psHideAllAnnotations) return null;
    const xs=chart.scales.x, ys=chart.scales.y, T=8;
    const X=v=>psAnnXPixel(xs,chart,+v), Y=v=>ys.getPixelForValue(+v);
    for(let pass=0; pass<2; pass++){
      for(let i=graphAnnotations.length-1;i>=0;i--){
        const a=graphAnnotations[i];
        if(a.visible===false) continue;
        const isBand = (a.type==='hband' || a.type==='vband');
        if((pass===0 && isBand) || (pass===1 && !isBand)) continue;
        if(a.type==='hline'){ if(Math.abs(py-Y(a.value))<6) return a; }
        else if(a.type==='vline'){ if(Math.abs(px-X(a.value))<6) return a; }
        else if(isBand){
          const r = psAnnPixelRect(a, chart);
          if(r && px>=r.x0 && px<=r.x1 && py>=r.y0 && py<=r.y1) return a;
        }
        else if(a.type==='text'){
          const r = psAnnPixelRect(a, chart);
          if(r && px>=r.x0-3 && px<=r.x1+3 && py>=r.y0-3 && py<=r.y1+3) return a;
        }
        else if(a.type==='shape'){
          const x1=X(a.x1), y1=Y(a.y1), x2=X(a.x2), y2=Y(a.y2);
          if(a.kind==='arrow'){ if(segD(px,py,x1,y1,x2,y2)<T) return a; }
          else if(px>=Math.min(x1,x2)-T && px<=Math.max(x1,x2)+T && py>=Math.min(y1,y2)-T && py<=Math.max(y1,y2)+T) return a;
        }
        else if(a.type==='curve'){
          const ax=X(a.a.x), ay=Y(a.a.y), bx=X(a.b.x), by=Y(a.b.y), cx=2*X(a.p.x)-(ax+bx)/2, cy=2*Y(a.p.y)-(ay+by)/2;
          let px0=ax, py0=ay;
          for(let k=1;k<=24;k++){ const t=k/24, u=1-t, qx=u*u*ax+2*u*t*cx+t*t*bx, qy=u*u*ay+2*u*t*cy+t*t*by; if(segD(px,py,px0,py0,qx,qy)<T) return a; px0=qx; py0=qy; }
        }
        else if(a.type==='poly'){
          for(let k=1;k<a.pts.length;k++) if(segD(px,py,X(a.pts[k-1].x),Y(a.pts[k-1].y),X(a.pts[k].x),Y(a.pts[k].y))<T) return a;
        }
      }
    }
    return null;
  }
  function pos(e){
    if(!chart) return null;
    const xs=chart.scales.x, ys=chart.scales.y, ca=chart.chartArea;
    if(!xs||!ys||!ca) return null;
    const p=Chart.helpers.getRelativePosition(e,chart);
    return (p.x<ca.left||p.x>ca.right||p.y<ca.top||p.y>ca.bottom) ? null : p;
  }
  function relTitlePos(e){
    if(!chart) return null;
    return Chart.helpers.getRelativePosition(e, chart);
  }
  function hitTitle(p){
    const b = chart && chart._psTitleBox;
    return !!(b && p && p.x>=b.x0 && p.x<=b.x1 && p.y>=b.y0 && p.y<=b.y1);
  }
  window._psAnnHit = hit;

  cv.addEventListener('pointerdown', e=>{
    if(window._psTool || e.shiftKey || e.altKey) return;
    const tp = relTitlePos(e);
    if(hitTitle(tp)){
      e.stopImmediatePropagation(); e.preventDefault();
      const g = graphs[activeGraphIdx], xy = (g && g.titleXY) || {x:0.5, y:0.045};
      titleDrag = { startP: tp, baseX: xy.x, baseY: xy.y, moved: false };
      try{ cv.setPointerCapture(e.pointerId); }catch(_){}
      return;
    }
    const p = pos(e);
    if(!p){
      if(window._psSelectedAnnId){ window._psSelectedAnnId = null; renderAnnotationList(); if(chart) chart.draw(); }
      return;
    }
    const a = hit(p.x, p.y);
    if(!a){
      if(window._psSelectedAnnId){ window._psSelectedAnnId = null; renderAnnotationList(); if(chart) chart.draw(); }
      return;
    }
    window._psSelectedAnnId = a.id;
    renderAnnotationList();
    e.stopImmediatePropagation(); e.preventDefault();
    const set = a.group ? graphAnnotations.filter(x=>x.group===a.group) : [a];
    drag = {set, p, moved:false};
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    if(chart) chart.draw();
  }, true);
  cv.addEventListener('touchstart', e=>{ if(drag||titleDrag) e.preventDefault(); }, {passive:false});
  cv.addEventListener('pointermove', e=>{
    if(!chart) return;
    if(titleDrag){
      e.stopImmediatePropagation();
      const tp = relTitlePos(e), g = graphs[activeGraphIdx];
      if(!titleDrag.moved){ if(Math.hypot(tp.x-titleDrag.startP.x, tp.y-titleDrag.startP.y)<3) return; snapshotState(); titleDrag.moved=true; }
      const nx = Math.max(0.04, Math.min(0.96, titleDrag.baseX + (tp.x - titleDrag.startP.x)/Math.max(1,chart.width)));
      const ny = Math.max(0.03, Math.min(0.96, titleDrag.baseY + (tp.y - titleDrag.startP.y)/Math.max(1,chart.height)));
      if(g) g.titleXY = {x: nx, y: ny};
      chart.draw();
      return;
    }
    if(!drag){
      if(!window._psTool){
        const tp = relTitlePos(e), th = hitTitle(tp);
        if(th !== !!window._psTitleHover){ window._psTitleHover = th; chart.draw(); }
        if(th){ cv.style.cursor = 'move'; return; }
        const p = pos(e); cv.style.cursor = (p && hit(p.x,p.y)) ? 'move' : '';
      }
      return;
    }
    e.stopImmediatePropagation();
    const p=Chart.helpers.getRelativePosition(e,chart), xs=chart.scales.x, ys=chart.scales.y;
    const dx=xs.getValueForPixel(p.x)-xs.getValueForPixel(drag.p.x), dy=ys.getValueForPixel(p.y)-ys.getValueForPixel(drag.p.y);
    if(!drag.moved){ if(Math.hypot(p.x-drag.p.x,p.y-drag.p.y)<3) return; snapshotState(); drag.moved=true; }
    drag.set.forEach(a=>{
      if(a.type==='hline') a.value=+a.value+dy;
      else if(a.type==='vline') a.value=+a.value+dx;
      else if(a.type==='hband'){ a.y1=+a.y1+dy; a.y2=+a.y2+dy; }
      else if(a.type==='vband'){ a.x1=+a.x1+dx; a.x2=+a.x2+dx; }
      else if(a.type==='shape'){ a.x1=+a.x1+dx; a.x2=+a.x2+dx; a.y1=+a.y1+dy; a.y2=+a.y2+dy; }
      else pts(a).forEach(q=>{ q.x=+q.x+dx; q.y=+q.y+dy; });
    });
    drag.p=p; chart.draw();
  });
  const end = ()=>{
    if(titleDrag){
      const moved = titleDrag.moved; titleDrag = null;
      if(moved){ scheduleAutosave(); setStatus('Moved graph title (double-click to edit or dock).'); }
      return;
    }
    if(!drag) return;
    const f4=v=>+Number(v).toPrecision(4), moved=drag.moved;
    drag.set.forEach(a=>{
      if(a.type==='hline'||a.type==='vline'){ a.value=f4(a.value); if(a.text && /^[xy]=/.test(a.text)) a.text=a.text[0]+'='+a.value; }
      else if(a.type==='hband'){ a.y1=f4(a.y1); a.y2=f4(a.y2); }
      else if(a.type==='vband'){ a.x1=f4(a.x1); a.x2=f4(a.x2); }
      else if(a.type==='shape'){ ['x1','x2','y1','y2'].forEach(k=>{ a[k]=f4(a[k]); }); }
      else pts(a).forEach(q=>{ q.x=f4(q.x); q.y=f4(q.y); });
    });
    drag=null; if(moved){ renderAnnotationList(); chart.update(); scheduleAutosave(); setStatus('Moved annotation (Ctrl+Z undoes, Delete removes).'); }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('dblclick', e=>{
    if(!chart || window._psTool==='polyline') return;
    const tp = relTitlePos(e);
    if(hitTitle(tp)){
      e.stopImmediatePropagation(); e.preventDefault();
      psEditCanvasTitleDialog();
      return;
    }
    const p = pos(e); if(!p) return;
    const a = hit(p.x, p.y);
    if(a){
      e.stopImmediatePropagation(); e.preventDefault();
      window._psSelectedAnnId = a.id;
      psEditAnnotationDialog(a);
    }
  }, true);

  document.addEventListener('keydown', e=>{
    const t = e.target;
    if(t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
    if(!document.getElementById('view-graph').classList.contains('active')) return;
    if(e.key==='Escape' && window._psTool==='boxzoom'){
      if(window._psSetTool) window._psSetTool(null);
      cv.style.cursor=''; window._psMarqueeBox=null; if(chart) chart.draw();
      return;
    }
    if((e.key==='Delete'||e.key==='Backspace') && window._psSelectedAnnId && chart){
      const idx = graphAnnotations.findIndex(a=>a.id===window._psSelectedAnnId);
      if(idx >= 0){
        e.preventDefault();
        snapshotState();
        graphAnnotations.splice(idx, 1);
        window._psSelectedAnnId = null;
        renderAnnotationList(); chart.update(); scheduleAutosave();
        setStatus('Deleted selected annotation (Ctrl+Z undoes).');
      }
    }
  });
  const bzb = document.getElementById('boxZoomBtn');
  if(bzb) bzb.onclick = ()=>{ if(window.__psIcons && window.__psIcons.boxzoom) window.__psIcons.boxzoom(); };
  const tmb = document.getElementById('psTitleModeBtn');
  if(tmb) tmb.onclick = ()=>{
    const g = graphs[activeGraphIdx]; if(!g) return;
    snapshotState();
    g.titleOnCanvas = !g.titleOnCanvas;
    if(g.titleOnCanvas && !g.titleXY) g.titleXY = {x:0.5, y:0.045};
    psSyncTitleModeUI(g);
    if(chart) chart.draw();
    scheduleAutosave();
    setStatus(g.titleOnCanvas ? 'Title placed inside plot canvas — drag to move, double-click to edit, included in exports.' : 'Title docked above plot card.');
  };
  const ctInput = document.getElementById('chartTitle');
  if(ctInput) ctInput.addEventListener('input', ()=>{
    const g = graphs[activeGraphIdx]; if(g){ g.title = ctInput.value; if(g.titleOnCanvas && chart) chart.draw(); }
  });
})();


/* Bridge (step 23 fix): expose app internals to the v21 add-on scripts that run outside initPlotStudio() */
try{
  window.snapshotState=snapshotState;
  window.scheduleAutosave=scheduleAutosave;
  window.applyGraphStyle=applyGraphStyle; window.currentGraphStyle=currentGraphStyle; window.PALETTES=PALETTES;
  window.currentColors=currentColors;
  window.doAutosave=doAutosave;
  window.storeGet=storeGet; window.storeSet=storeSet; window.storeList=storeList; window.storeDelete=storeDelete;
  window.serializeProject=serializeProject; window.restoreProjectFromObject=restoreProjectFromObject;
  window.colLetter=colLetter;
  window.linreg=linreg; window.linregWeighted=linregWeighted; window.pairedXY=pairedXY; window.psComputeFitWeights=psComputeFitWeights; window.psUpdateWeightHint=psUpdateWeightHint; window.loadGraph=loadGraph; window.addGraph=addGraph; window.loadSheet=loadSheet; window.psColumnPairing=psColumnPairing; window.psPairedXForY=psPairedXForY; window.psPairedErrForCol=psPairedErrForCol; window.getXColForY=getXColForY; window.psSetColRole=psSetColRole; window.psToggleRowMaskRange=psToggleRowMaskRange; window.getMini3D=getMini3D; Object.defineProperty(window,'mini3d',{configurable:true,get:()=>mini3d,set:v=>{mini3d=v;}}); window.psGridXYZ=psGridXYZ; window.psMatrixFromSheet=psMatrixFromSheet; window.psResolveSurfaceData=psResolveSurfaceData; window.psMarchingSquares=psMarchingSquares; window.psStitchContourPolylines=psStitchContourPolylines; window.psSampleColormap=psSampleColormap; window.psOpenXYZMatrixDialog=psOpenXYZMatrixDialog; window.psOpenMatrixBoundsDialog=psOpenMatrixBoundsDialog; window.psOpenSurfaceOptDialog=psOpenSurfaceOptDialog; window.psGetSurfaceOpt=psGetSurfaceOpt; window.renderSurface3D=renderSurface3D; window.renderContour=renderContour; window.psApplyBoxZoomRect=psApplyBoxZoomRect; window.psZoomBack=psZoomBack; window.psPushZoomState=psPushZoomState; window.psAddStatBox=psAddStatBox; window.psEditAnnotationDialog=psEditAnnotationDialog; window.psTitleStyleSpec=psTitleStyleSpec; window.psAnnPixelRect=psAnnPixelRect; window.psLevenbergMarquardt=psLevenbergMarquardt; window.psFitMultiStart=psFitMultiStart; window.psSmartCustomGuesses=psSmartCustomGuesses; window.psComputeFitStats=psComputeFitStats; window.psRenderInlineResiduals=psRenderInlineResiduals; window.psFormatAnchorBoxText=psFormatAnchorBoxText; window.psSyncParamTableUI=psSyncParamTableUI; window.runFit=runFit; window.runCustomFit=runCustomFit; window.psSolveLinearSys=psSolveLinearSys; window.psInvertSymMatrix=psInvertSymMatrix; window.renderGraphTabs=renderGraphTabs; window.defaultGraphConfig=defaultGraphConfig; window._psCaptureGraphExt=_psCaptureGraphExt; window._psApplyGraphExt=_psApplyGraphExt; window._psSyncSheetMeta=_psSyncSheetMeta; window._psApplySheetMeta=_psApplySheetMeta; window.syncActiveSheetFromState=syncActiveSheetFromState; window.syncActiveGraphFromUI=syncActiveGraphFromUI; window.showConfirm=showConfirm; window.PS_JOURNAL_PRESETS=PS_JOURNAL_PRESETS; window.psApplyJournalPreset=psApplyJournalPreset; window.psOpenJournalPresetsDialog=psOpenJournalPresetsDialog; window.psCreateReportSheet=psCreateReportSheet; window.psCreateFitReportSheet=psCreateFitReportSheet; window.psCreateStatsReportSheet=psCreateStatsReportSheet; window.psExtractReportFromHtml=psExtractReportFromHtml; window.loadReport=loadReport; window.addReport=addReport; window.deleteReport=deleteReport; window.renderReportTabs=renderReportTabs; window.renderActiveReportSheet=renderActiveReportSheet; window.renderWorkbookBottomBar=renderWorkbookBottomBar; window.psAddMatrixSheet=psAddMatrixSheet; window.psDuplicateActiveSheet=psDuplicateActiveSheet; window.psReportToMarkdown=psReportToMarkdown; window.psSendReportToSheet=psSendReportToSheet; Object.defineProperty(window,'reports',{configurable:true,get:()=>reports,set:v=>{reports=Array.isArray(v)?v:[];}}); Object.defineProperty(window,'activeReportIdx',{configurable:true,get:()=>activeReportIdx,set:v=>{activeReportIdx=v;}});
  Object.defineProperty(window,'graphs',{configurable:true,get:()=>graphs,set:v=>{graphs=v;}});
  window.numeric=numeric;
  window.mean=mean;
  window.stdev=stdev;
  window.median=median;
  window.quantile=quantile;
  window.setStatus=setStatus;
  window.renderSheet=renderSheet;
  window.guessColumnType=guessColumnType; window.applyGraphToUI=applyGraphToUI; window.addSheet=addSheet; window.renderSheetTabs=renderSheetTabs;
  Object.defineProperty(window,'sheets',{configurable:true,get:()=>sheets,set:v=>{sheets=v;}});
  Object.defineProperty(window,'activeGraphIdx',{configurable:true,get:()=>activeGraphIdx,set:v=>{activeGraphIdx=v;}});
  Object.defineProperty(window,'activeSheetIdx',{configurable:true,get:()=>activeSheetIdx,set:v=>{activeSheetIdx=v;}});
  window.plotGraph=plotGraph; Object.defineProperty(window,'__psUndo',{configurable:true,get:()=>({undo:undoStack,redo:redoStack})});
  window.switchView=switchView;
  window.destroyChart=destroyChart;
  window.psMountMainChart=psMountMainChart;
  window.psExtraModels=psExtraModels;
  window.buildDatasetsForStandard=buildDatasetsForStandard;
  window.resetChartZoom=resetChartZoom;
  window.getSelectedYCols=getSelectedYCols;
  window.computeStats=computeStats;
  window.sortByColumn=sortByColumn;
  window.openColumnSettings=openColumnSettings;
  window.closeAllMenus=closeAllMenus;
  window.psIdb=psIdb;
  window.refreshColumnSelectors=refreshColumnSelectors;
  window.denseXGrid=denseXGrid;
  window.denseXGridRange=denseXGridRange;
  window.doUndo=doUndo;
  window.doRedo=doRedo;
  window.psfCompile=psfCompile;
  window.psfApply=psfApply;
  window.exportWorkbookXlsx=exportWorkbookXlsx;
  window.__psCoreReady=true;
  try{ window.dispatchEvent(new Event('ps-core-ready')); }catch(_){}
  window.show3D=show3D;
  window.showStub=showStub;
  window.showPrompt=showPrompt;
  window.showNotice=showNotice;
  window.triggerDownload=triggerDownload;
  window.gammln=gammln;
  window.betacf=betacf;
  window.betai=betai;
  window.fDistPValue=fDistPValue;
  Object.defineProperty(window,'columns',{configurable:true,get:()=>columns,set:v=>{columns=v;}});
  Object.defineProperty(window,'numRows',{configurable:true,get:()=>numRows,set:v=>{numRows=v;}});
  Object.defineProperty(window,'chart',{configurable:true,get:()=>chart,set:v=>{chart=v;}});
  Object.defineProperty(window,'annotationsPlugin',{configurable:true,get:()=>annotationsPlugin,set:v=>{annotationsPlugin=v;}});
  Object.defineProperty(window,'graphAnnotations',{configurable:true,get:()=>graphAnnotations,set:v=>{graphAnnotations=Array.isArray(v)?v:[];}});
  Object.defineProperty(window,'selAnchor',{configurable:true,get:()=>selAnchor,set:v=>{selAnchor=v;}});
  Object.defineProperty(window,'selFocus',{configurable:true,get:()=>selFocus,set:v=>{selFocus=v;}});
  Object.defineProperty(window,'sheetRowHeight',{configurable:true,get:()=>sheetRowHeight,set:v=>{sheetRowHeight=v;}});
  Object.defineProperty(window,'langIdx',{configurable:true,get:()=>langIdx,set:v=>{langIdx=v;}});
  Object.defineProperty(window,'langCycle',{configurable:true,get:()=>langCycle,set:v=>{langCycle=v;}});
}catch(e){ console.error('PlotStudio bridge failed',e); }
} // end initPlotStudio
window.__libsReady.then(ready=>{ if(ready) initPlotStudio(); });
