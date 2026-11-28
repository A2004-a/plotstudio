(function psOriginR2Step01Init(){
  const $ = id => document.getElementById(id);
  try{
    const savedStats = localStorage.getItem('ps_sheet_stats');
    window._psShowSheetStats = savedStats === '0' ? false : true;
  }catch(_){ window._psShowSheetStats = true; }

  const genColNames = (n, takenExtra)=>{
    const taken = new Set(columns.map(c=>c.name).concat(takenExtra||[]));
    const out = [];
    for(let idx=0; out.length<n; idx++){
      let nm = '', x = idx;
      do { nm = String.fromCharCode(65 + (x % 26)) + nm; x = Math.floor(x/26) - 1; } while(x >= 0);
      if(!taken.has(nm)){ taken.add(nm); out.push(nm); }
    }
    return out;
  };

  function psFillColumnOp(opts){
    opts = opts || {};
    const nRows = Math.max(1, parseInt(opts.count, 10) || numRows || 10);
    let targetIdx = (opts.ci !== undefined && opts.ci >= 0 && columns[opts.ci]) ? opts.ci : -1;
    const mode = opts.mode || 'row';
    const randNormal = (mu, sd) => {
      let u=0, v=0; while(!u) u=Math.random(); while(!v) v=Math.random();
      return mu + sd * Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);
    };
    const vals = new Array(nRows);
    if(mode === 'row'){
      const st = isFinite(+opts.start) ? +opts.start : 1;
      const step = isFinite(+opts.step) ? +opts.step : 1;
      for(let r=0; r<nRows; r++) vals[r] = String(Number((st + r*step).toPrecision(12)));
    } else if(mode === 'linspace'){
      const a = isFinite(+opts.start) ? +opts.start : 0;
      const b = isFinite(+opts.end) ? +opts.end : 10;
      for(let r=0; r<nRows; r++) vals[r] = String(Number((nRows<=1 ? a : a + (b-a)*r/(nRows-1)).toPrecision(12)));
    } else if(mode === 'uniform'){
      const lo = isFinite(+opts.min) ? +opts.min : 0;
      const hi = isFinite(+opts.max) ? +opts.max : 1;
      for(let r=0; r<nRows; r++) vals[r] = String(Number((lo + Math.random()*(hi-lo)).toPrecision(8)));
    } else if(mode === 'normal'){
      const mu = isFinite(+opts.mean) ? +opts.mean : 0;
      const sd = (isFinite(+opts.sd) && +opts.sd >= 0) ? +opts.sd : 1;
      for(let r=0; r<nRows; r++) vals[r] = String(Number(randNormal(mu, sd).toPrecision(8)));
    } else if(mode === 'pattern'){
      const items = String(opts.pattern || '1, 2, 3').split(/[,;\t]+/).map(s=>s.trim()).filter(Boolean);
      const seq = items.length ? items : ['1'];
      for(let r=0; r<nRows; r++) vals[r] = seq[r % seq.length];
    } else {
      throw new Error('Unknown fill mode: ' + mode);
    }
    snapshotState();
    if(targetIdx < 0){
      const nm = (opts.newName && !columns.some(c=>c.name===opts.newName)) ? opts.newName : genColNames(1)[0];
      columns.push({ name: nm, longName: opts.longName || ('Filled ' + mode), type: opts.role || 'Y', values: new Array(Math.max(numRows, nRows)).fill('') });
      targetIdx = columns.length - 1;
    }
    if(nRows > numRows){
      numRows = nRows;
      columns.forEach(c=>{ while(c.values.length < numRows) c.values.push(''); });
    }
    const tgt = columns[targetIdx];
    for(let r=0; r<nRows; r++) tgt.values[r] = vals[r];
    if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; }
    renderSheet();
    scheduleAutosave();
    if(typeof setStatus === 'function') setStatus(`Filled column ${tgt.name} with ${nRows} value(s) [${mode}].`);
    return { ci: targetIdx, name: tgt.name, count: nRows };
  }

  function psStackColumnsOp(opts){
    opts = opts || {};
    const yCis = (opts.yCis || []).filter(i => columns[i]);
    if(yCis.length < 1) throw new Error('Select at least 1 Y column to stack.');
    const carryX = (opts.carryXCi !== undefined && opts.carryXCi >= 0 && columns[opts.carryXCi]) ? columns[opts.carryXCi] : null;
    const grpVals = [], outVals = [], xOutVals = [];
    for(let yi=0; yi<yCis.length; yi++){
      const c = columns[yCis[yi]];
      const gLabel = c.longName || c.name;
      for(let r=0; r<numRows; r++){
        const raw = c.values[r];
        if(raw === undefined || String(raw).trim() === '') continue;
        grpVals.push(gLabel);
        outVals.push(String(raw));
        if(carryX) xOutVals.push(carryX.values[r] !== undefined ? String(carryX.values[r]) : '');
      }
    }
    if(!outVals.length) throw new Error('Selected columns contain no non-empty rows to stack.');
    snapshotState();
    const newCols = [];
    if(carryX){
      newCols.push({ name:'A', longName: carryX.longName || carryX.name, units: carryX.units||'', type:'X', values: xOutVals });
      newCols.push({ name:'B', longName: opts.groupName || 'Group', type:'none', values: grpVals });
      newCols.push({ name:'C', longName: opts.valueName || 'Stacked Value', type:'Y', values: outVals });
    } else {
      newCols.push({ name:'A', longName: opts.groupName || 'Group', type:'none', values: grpVals });
      newCols.push({ name:'B', longName: opts.valueName || 'Stacked Value', type:'Y', values: outVals });
    }
    if(opts.newSheet !== false){
      if(typeof syncActiveSheetFromState === 'function') syncActiveSheetFromState();
      const shName = 'Stacked_' + (sheets.length + 1);
      sheets.push({ name: shName, columns: newCols, numRows: outVals.length, nextColSeq: newCols.length });
      if(typeof loadSheet === 'function'){ loadSheet(sheets.length - 1); }
      else {
        activeSheetIdx = sheets.length - 1; columns = newCols; numRows = outVals.length;
        renderSheetTabs(); renderSheet();
      }
      if(typeof setStatus === 'function') setStatus(`Stacked ${yCis.length} column(s) into ${outVals.length} rows on "${shName}".`);
      return { sheetIdx: activeSheetIdx, rows: outVals.length, cols: newCols };
    } else {
      const names = genColNames(newCols.length);
      if(outVals.length > numRows){ numRows = outVals.length; columns.forEach(c=>{ while(c.values.length<numRows) c.values.push(''); }); }
      newCols.forEach((nc, idx)=>{
        nc.name = names[idx];
        while(nc.values.length < numRows) nc.values.push('');
        columns.push(nc);
      });
      if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; }
      renderSheet(); scheduleAutosave();
      if(typeof setStatus === 'function') setStatus(`Stacked ${yCis.length} column(s) as appended long-format columns.`);
      return { sheetIdx: activeSheetIdx, rows: outVals.length, cols: newCols };
    }
  }

  function psUnstackColumnOp(opts){
    opts = opts || {};
    const valCol = columns[opts.valCi], grpCol = columns[opts.grpCi];
    if(!valCol || !grpCol) throw new Error('Choose both a Value column and a Group column.');
    const carryX = (opts.carryXCi !== undefined && opts.carryXCi >= 0 && columns[opts.carryXCi]) ? columns[opts.carryXCi] : null;
    const order = [];
    const byGrp = new Map();
    for(let r=0; r<numRows; r++){
      const gRaw = String(grpCol.values[r] === undefined ? '' : grpCol.values[r]).trim();
      const vRaw = valCol.values[r];
      if(!gRaw || vRaw === undefined || String(vRaw).trim() === '') continue;
      if(!byGrp.has(gRaw)){ byGrp.set(gRaw, []); order.push(gRaw); }
      byGrp.get(gRaw).push({ r, val: String(vRaw), x: carryX ? (carryX.values[r] || '') : '' });
    }
    if(!order.length) throw new Error('No non-empty grouped values found to unstack.');
    const maxLen = Math.max(...order.map(g => byGrp.get(g).length));
    const genNames = [];
    const startIdx = opts.newSheet !== false ? 0 : columns.length;
    for(let i=0; i<order.length + (carryX?1:0); i++){
      let nm='', x = startIdx + i;
      do{ nm=String.fromCharCode(65+(x%26))+nm; x=Math.floor(x/26)-1; } while(x>=0);
      genNames.push(nm);
    }
    snapshotState();
    const resCols = [];
    let ni = 0;
    if(carryX){
      const firstGrp = byGrp.get(order[0]);
      const xVals = new Array(maxLen).fill('');
      firstGrp.forEach((it, idx)=>{ xVals[idx] = it.x; });
      resCols.push({ name: opts.newSheet!==false ? 'A' : genNames[ni++], longName: carryX.longName || carryX.name, units: carryX.units||'', type:'X', values: xVals });
    }
    order.forEach(g => {
      const entries = byGrp.get(g);
      const vals = new Array(maxLen).fill('');
      entries.forEach((it, idx)=>{ vals[idx] = it.val; });
      const nm = opts.newSheet!==false ? genColNamesFrom(resCols.length) : genNames[ni++];
      resCols.push({ name: nm, longName: g, units: valCol.units||'', type:'Y', values: vals });
    });
    function genColNamesFrom(k){ let nm='', x=k; do{ nm=String.fromCharCode(65+(x%26))+nm; x=Math.floor(x/26)-1; }while(x>=0); return nm; }
    if(opts.newSheet !== false){
      if(typeof syncActiveSheetFromState === 'function') syncActiveSheetFromState();
      const shName = 'Unstacked_' + (sheets.length + 1);
      sheets.push({ name: shName, columns: resCols, numRows: maxLen, nextColSeq: resCols.length });
      if(typeof loadSheet === 'function') loadSheet(sheets.length - 1);
      else { activeSheetIdx=sheets.length-1; columns=resCols; numRows=maxLen; renderSheetTabs(); renderSheet(); }
      if(typeof setStatus === 'function') setStatus(`Unstacked "${valCol.name}" into ${order.length} group column(s) on "${shName}".`);
      return { sheetIdx: activeSheetIdx, groups: order, cols: resCols };
    } else {
      const freshNames = genColNames(resCols.length);
      if(maxLen > numRows){ numRows = maxLen; columns.forEach(c=>{ while(c.values.length<numRows) c.values.push(''); }); }
      resCols.forEach((rc, idx)=>{
        rc.name = freshNames[idx];
        while(rc.values.length < numRows) rc.values.push('');
        columns.push(rc);
      });
      if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; }
      renderSheet(); scheduleAutosave();
      if(typeof setStatus === 'function') setStatus(`Unstacked ${order.length} group column(s) into active sheet.`);
      return { sheetIdx: activeSheetIdx, groups: order, cols: resCols };
    }
  }

  function psMaskByConditionOp(opts){
    opts = opts || {};
    const action = opts.action || 'mask';
    if(action === 'unmaskAll'){
      snapshotState();
      window._excludedRowIndices = new Set();
      renderSheet(); if(chart) plotGraph(); scheduleAutosave();
      if(typeof setStatus === 'function') setStatus('Unmasked all worksheet rows.');
      return { changed: true, maskedCount: 0 };
    }
    if(action === 'deleteMasked'){
      const excl = window._excludedRowIndices;
      if(!excl || !excl.size) throw new Error('No rows are currently masked.');
      snapshotState();
      const keep = [];
      for(let r=0; r<numRows; r++) if(!excl.has(r)) keep.push(r);
      columns.forEach(c=>{ c.values = keep.map(r=>c.values[r]); });
      numRows = keep.length;
      window._excludedRowIndices = new Set();
      if(sheets[activeSheetIdx]){ sheets[activeSheetIdx].columns = columns; sheets[activeSheetIdx].numRows = numRows; }
      renderSheet(); if(chart) plotGraph(); scheduleAutosave();
      if(typeof setStatus === 'function') setStatus(`Deleted ${excl.size} masked row(s).`);
      return { changed: true, deleted: excl.size, numRows };
    }
    const ci = +opts.ci;
    const col = columns[ci];
    if(!col) throw new Error('Select a valid column.');
    const op = opts.op || 'missing';
    const thr = parseFloat(opts.threshold);
    let mu = 0, sd = 1;
    if(op === 'zscore'){
      const nums = col.values.map(v=>parseFloat(v)).filter(v=>isFinite(v));
      if(nums.length < 2) throw new Error('Need at least 2 numeric values for outlier detection.');
      mu = mean(nums); sd = stdev(nums) || 1;
    }
    let fnCustom = null;
    if(op === 'custom'){
      const expr = String(opts.expr || '').trim();
      if(!expr) throw new Error('Enter a custom condition, e.g. B < 0 || A > 10');
      const norm = expr.replace(/\bcol\s*\(\s*([^)]+?)\s*\)/gi, (_, r)=>{
        const q = r.trim().replace(/^(['"])(.*)\1$/, '$2');
        const hit = columns.find(c=>c.name===q||c.name.toLowerCase()===q.toLowerCase()||(c.longName&&c.longName.toLowerCase()===q.toLowerCase()));
        if(!hit) throw new Error('Unknown column in Col(' + q + ')');
        return hit.name;
      });
      const cNames = columns.map(c=>c.name);
      fnCustom = new Function(...cNames, 'i', `'use strict'; return Boolean(${norm});`);
    }
    const hits = [];
    for(let r=0; r<numRows; r++){
      const raw = col.values[r];
      const str = raw===undefined ? '' : String(raw).trim();
      const v = parseFloat(str);
      let match = false;
      if(op === 'missing') match = (str === '' || !isFinite(v));
      else if(op === 'gt') match = isFinite(v) && isFinite(thr) && v > thr;
      else if(op === 'lt') match = isFinite(v) && isFinite(thr) && v < thr;
      else if(op === 'zscore') match = isFinite(v) && isFinite(thr) && Math.abs((v - mu)/sd) > thr;
      else if(op === 'custom'){
        const args = columns.map(c=>{ const n=parseFloat(c.values[r]); return isFinite(n)?n:c.values[r]; });
        try{ match = !!fnCustom(...args, r+1); }catch(_){ match = false; }
      }
      if(match) hits.push(r);
    }
    snapshotState();
    if(!(window._excludedRowIndices instanceof Set)) window._excludedRowIndices = new Set();
    hits.forEach(r => { if(action === 'unmask') window._excludedRowIndices.delete(r); else window._excludedRowIndices.add(r); });
    renderSheet(); if(chart) plotGraph(); scheduleAutosave();
    if(typeof setStatus === 'function') setStatus(`${action==='unmask'?'Unmasked':'Masked'} ${hits.length} matching row(s) (${window._excludedRowIndices.size} total masked).`);
    return { matched: hits.length, totalMasked: window._excludedRowIndices.size };
  }

  const colSelectHtml = (id, defIdx, allowNew)=> `<select class="num" style="width:100%" id="${id}">${allowNew?'<option value="-1">＋ Create New Column</option>':''}${columns.map((c,i)=>`<option value="${i}"${i===defIdx?' selected':''}>${psEsc(c.name)} — ${psEsc(c.longName||c.name)} (${psEsc(c.type)})</option>`).join('')}</select>`;

  const openFillModal = (defCi)=>{
    const curCi = defCi!==undefined ? defCi : ((typeof selFocus!=='undefined'&&selFocus)?selFocus.ci:0);
    showPrompt('Fill Column With…', `
      <label>Target Column<br>${colSelectHtml('pFillCol', curCi, true)}</label><br><br>
      <label>Pattern / Generator<br>
        <select class="num" style="width:100%" id="pFillMode">
          <option value="row">Row Numbers / Arithmetic Sequence (start + i·step)</option>
          <option value="linspace">Uniform Linear Grid — linspace(start, end)</option>
          <option value="normal">Random Normal Distribution N(μ, σ)</option>
          <option value="uniform">Random Uniform [min, max]</option>
          <option value="pattern">Repeating Cycle (comma-separated values)</option>
        </select>
      </label><br><br>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <label>Start / Min / Mean (μ)<br><input class="num" style="width:100%" id="pFillA" value="1" inputmode="decimal"></label>
        <label>Step / End / Max / SD (σ)<br><input class="num" style="width:100%" id="pFillB" value="1" inputmode="decimal"></label>
      </div><br>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <label>Rows to fill<br><input class="num" type="number" min="1" max="20000" style="width:100%" id="pFillN" value="${numRows}"></label>
        <label>Repeating values (cycle mode)<br><input class="num" style="width:100%" id="pFillPat" value="Ctrl, Treat A, Treat B"></label>
      </div>
    `, ()=>{
      try{
        const ci = +$('pFillCol').value;
        const mode = $('pFillMode').value;
        const a = parseFloat($('pFillA').value), b = parseFloat($('pFillB').value);
        psFillColumnOp({
          ci, mode, count: +$('pFillN').value || numRows,
          start: a, step: b, end: b, min: a, max: b, mean: a, sd: b,
          pattern: $('pFillPat').value
        });
      }catch(err){ setStatus('Fill Column: ' + err.message); }
    });
  };

  const openStackModal = ()=>{
    const checks = columns.map((c,i)=>`<label style="display:flex;gap:6px;align-items:center;"><input type="checkbox" class="pStkChk" value="${i}" ${c.type==='Y'?'checked':''}> ${psEsc(c.name)} — ${psEsc(c.longName||c.name)}</label>`).join('');
    showPrompt('Stack Columns (Wide → Long Tidy)', `
      <div>Columns to stack into a single Value column:</div>
      <div class="checklist" style="max-height:130px;margin:4px 0 8px;">${checks}</div>
      <label>Carry X / ID column (optional)<br><select class="num" style="width:100%" id="pStkX"><option value="-1">(none)</option>${columns.map((c,i)=>`<option value="${i}"${c.type==='X'?' selected':''}>${psEsc(c.name)} — ${psEsc(c.longName||c.name)}</option>`).join('')}</select></label><br><br>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <label>Group column name<br><input class="num" style="width:100%" id="pStkGrp" value="Group"></label>
        <label>Value column name<br><input class="num" style="width:100%" id="pStkVal" value="Value"></label>
      </div><br>
      <label><input type="checkbox" id="pStkNewSh" checked> Output to a new worksheet</label>
    `, ()=>{
      try{
        const yCis = [...document.querySelectorAll('.pStkChk:checked')].map(el=>+el.value);
        psStackColumnsOp({
          yCis, carryXCi: +$('pStkX').value,
          groupName: $('pStkGrp').value.trim() || 'Group',
          valueName: $('pStkVal').value.trim() || 'Value',
          newSheet: $('pStkNewSh').checked
        });
      }catch(err){ setStatus('Stack Columns: ' + err.message); }
    });
  };

  const openUnstackModal = ()=>{
    const defVal = Math.max(0, columns.findIndex(c=>c.type==='Y'));
    const defGrp = Math.max(0, columns.findIndex(c=>c.type==='none'));
    showPrompt('Unstack / Split by Group', `
      <label>Value column (Y)<br>${colSelectHtml('pUnVal', defVal, false)}</label><br><br>
      <label>Group / Category column<br>${colSelectHtml('pUnGrp', defGrp, false)}</label><br><br>
      <label>Optional X column<br><select class="num" style="width:100%" id="pUnX"><option value="-1">(none)</option>${columns.map((c,i)=>`<option value="${i}">${psEsc(c.name)} — ${psEsc(c.longName||c.name)}</option>`).join('')}</select></label><br><br>
      <label><input type="checkbox" id="pUnNewSh" checked> Create a new worksheet for unstacked columns</label>
    `, ()=>{
      try{
        psUnstackColumnOp({
          valCi: +$('pUnVal').value, grpCi: +$('pUnGrp').value,
          carryXCi: +$('pUnX').value, newSheet: $('pUnNewSh').checked
        });
      }catch(err){ setStatus('Unstack: ' + err.message); }
    });
  };

  const openMaskModal = (defCi)=>{
    const curCi = defCi!==undefined ? defCi : Math.max(0, columns.findIndex(c=>c.type==='Y'));
    showPrompt('Mask / Filter Rows by Condition', `
      <label>Test Column<br>${colSelectHtml('pMskCol', curCi, false)}</label><br><br>
      <label>Condition<br>
        <select class="num" style="width:100%" id="pMskOp">
          <option value="missing">Blank or Non-Numeric cells</option>
          <option value="zscore">Outliers (|z-score| &gt; threshold SD)</option>
          <option value="gt">Value &gt; threshold</option>
          <option value="lt">Value &lt; threshold</option>
          <option value="custom">Custom JS/Col expression…</option>
        </select>
      </label><br><br>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <label>Threshold (SD or value)<br><input class="num" style="width:100%" id="pMskThr" value="3" inputmode="decimal"></label>
        <label>Action<br>
          <select class="num" style="width:100%" id="pMskAct">
            <option value="mask">Mask matching rows (⊘ exclude)</option>
            <option value="unmask">Unmask matching rows</option>
            <option value="unmaskAll">Unmask ALL rows in sheet</option>
            <option value="deleteMasked">Delete currently masked rows</option>
          </select>
        </label>
      </div><br>
      <label>Custom condition (when Custom selected)<br><input class="num" style="width:100%;font-family:monospace;" id="pMskExpr" placeholder="e.g. Col(B) &lt; 0 || i &gt; 50"></label>
    `, ()=>{
      try{
        psMaskByConditionOp({
          ci: +$('pMskCol').value, op: $('pMskOp').value,
          threshold: $('pMskThr').value, expr: $('pMskExpr').value,
          action: $('pMskAct').value
        });
      }catch(err){ setStatus('Row Mask: ' + err.message); }
    });
  };

  if($('mFillCol')) $('mFillCol').onclick = ()=>{ if(typeof closeAllMenus==='function') closeAllMenus(); openFillModal(); };
  if($('mStackCols')) $('mStackCols').onclick = ()=>{ if(typeof closeAllMenus==='function') closeAllMenus(); openStackModal(); };
  if($('mUnstackCol')) $('mUnstackCol').onclick = ()=>{ if(typeof closeAllMenus==='function') closeAllMenus(); openUnstackModal(); };
  if($('mMaskCond')) $('mMaskCond').onclick = ()=>{ if(typeof closeAllMenus==='function') closeAllMenus(); openMaskModal(); };
  const msrBtn = $('mSheetStatsRow');
  if(msrBtn){
    const syncMsr = ()=>{ msrBtn.textContent = (window._psShowSheetStats!==false?'☑ ':'☐ ') + 'Summary Row (Mean ± SD / N)'; };
    syncMsr();
    msrBtn.onclick = ()=>{
      if(typeof closeAllMenus==='function') closeAllMenus();
      window._psShowSheetStats = !(window._psShowSheetStats !== false);
      try{ localStorage.setItem('ps_sheet_stats', window._psShowSheetStats?'1':'0'); }catch(_){}
      syncMsr();
      const sb = $('psFxStatsBtn'); if(sb) sb.textContent = (window._psShowSheetStats?'☑ ':'☐ ') + 'Stats';
      renderSheet();
    };
  }

  // Right-click Context Menu on Worksheet column headers + Ctrl+Q Set Column Values shortcut
  const sheetTbl = $('sheet');
  if(sheetTbl){
    sheetTbl.addEventListener('contextmenu', e=>{
      const th = e.target && e.target.closest ? e.target.closest('th.colhead') : null;
      if(!th) return;
      e.preventDefault();
      const ci = +th.dataset.ci;
      if(!columns[ci]) return;
      const old = $('psColCtxPop'); if(old) old.remove();
      const pop = document.createElement('div'); pop.id = 'psColCtxPop';
      const addItem = (label, fn, rightTxt)=>{
        const it = document.createElement('div'); it.className = 'rp-it';
        it.innerHTML = `<span>${psEsc(label)}</span>${rightTxt?`<span style="opacity:.65;font-size:11px;">${psEsc(rightTxt)}</span>`:''}`;
        it.onclick = ()=>{ pop.remove(); fn(); };
        pop.appendChild(it);
      };
      const addSep = ()=>{ const s=document.createElement('div'); s.className='rp-sep'; pop.appendChild(s); };
      addItem('ƒ(x) Set Column Values…', ()=>{ if(typeof selFocus!=='undefined'){ selAnchor={ci,ri:0}; selFocus={ci,ri:0}; } if(window.__psIcons&&window.__psIcons.fx) window.__psIcons.fx(); else $('mSetFormula')?.click(); }, 'Ctrl+Q');
      addItem('🔢 Fill Column With…', ()=>openFillModal(ci));
      addItem('⊘ Mask Rows by Condition…', ()=>openMaskModal(ci));
      addSep();
      addItem('▲ Sort Ascending', ()=>{ if(typeof sortByColumn==='function') sortByColumn(ci, 'asc'); });
      addItem('▼ Sort Descending', ()=>{ if(typeof sortByColumn==='function') sortByColumn(ci, 'desc'); });
      addSep();
      addItem('📚 Stack Columns…', ()=>openStackModal());
      addItem('⚙ Column Settings…', ()=>{ if(typeof openColumnSettings==='function') openColumnSettings(ci); });
      document.body.appendChild(pop);
      pop.style.left = Math.min((window.innerWidth||1024)-225, Math.max(4, e.clientX)) + 'px';
      pop.style.top = Math.min((window.innerHeight||768)-250, Math.max(4, e.clientY)) + 'px';
      const dismiss = ev=>{ if(!ev.target||!ev.target.closest||!ev.target.closest('#psColCtxPop')){ pop.remove(); document.removeEventListener('mousedown', dismiss, true); } };
      setTimeout(()=>document.addEventListener('mousedown', dismiss, true), 0);
    });
  }

  document.addEventListener('keydown', e=>{
    if((e.ctrlKey||e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='q'){
      const sheetView = $('view-sheet');
      const modalOpen = $('promptModal') && $('promptModal').classList.contains('show');
      if(sheetView && sheetView.classList.contains('active') && !modalOpen){
        e.preventDefault();
        if(window.__psIcons && window.__psIcons.fx) window.__psIcons.fx();
        else if($('mSetFormula')) $('mSetFormula').click();
      }
    }
  });

  window.PS_WS_PRO = {
    fillColumn: psFillColumnOp,
    stackColumns: psStackColumnsOp,
    unstackColumn: psUnstackColumnOp,
    maskByCondition: psMaskByConditionOp
  };
  try{ if(typeof renderSheet === 'function') renderSheet(); }catch(_){}
  if(window.PSX && PSX.bump){
    PSX.bump('v147', 257, 'PlotStudio Round 2 Step 1/10: PlotStudio Worksheet Pro — Col(A)/Col("Name") formula syntax & linspace/seq generators (Ctrl+Q), first-class Sparklines header row (default ON + full checksum + stats tooltip), live pinned Mean ± SD / N Summary Footer, Column Header Context Menu, and Fill / Stack / Unstack / Conditional Masking suite');
  }
})();
