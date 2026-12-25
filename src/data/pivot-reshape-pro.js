/* ===== PlotStudio Round 3 Step 3/10: Pivot Table, Stack/Unstack Tidy Reshape, Split/Impute & Conditional Cell Formatting ===== */
(function(){
  if(window.PS_DATA_RESHAPE_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Aggregation Helper ---- */
  function aggArr(arr, fn){
    const n = arr.length;
    if(!n) return fn === 'count' ? 0 : NaN;
    if(fn === 'count') return n;
    const sum = arr.reduce((a, b) => a + b, 0);
    if(fn === 'sum') return sum;
    const mean = sum / n;
    if(fn === 'mean') return mean;
    const srt = arr.slice().sort((a, b) => a - b);
    if(fn === 'min') return srt[0];
    if(fn === 'max') return srt[n - 1];
    const q = p => {
      const idx = p * (n - 1), lo = Math.floor(idx), hi = Math.ceil(idx);
      return srt[lo] + (idx - lo) * (srt[hi] - srt[lo]);
    };
    if(fn === 'median') return q(0.5);
    if(fn === 'iqr') return q(0.75) - q(0.25);
    const sd = n > 1 ? Math.sqrt(arr.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1)) : 0;
    if(fn === 'sd') return sd;
    if(fn === 'sem') return sd / Math.sqrt(n);
    return mean;
  }

  /* ---- 1. MULTI-WAY PIVOT TABLE ---- */
  function pivotTablePro(rowKeys, colKeys, values, opts){
    opts = opts || {};
    const agg = opts.agg || 'mean';
    const hasCol = Array.isArray(colKeys) && colKeys.some(k => k != null && String(k).trim() !== '');
    const rLevels = Array.from(new Set(rowKeys.map(k => String(k ?? '').trim()).filter(Boolean)));
    const cLevels = hasCol ? Array.from(new Set(colKeys.map(k => String(k ?? '').trim()).filter(Boolean))) : ['Value'];
    const map = new Map();
    for(let i = 0; i < values.length; i++){
      const rk = String(rowKeys[i] ?? '').trim();
      const ck = hasCol ? String(colKeys[i] ?? '').trim() : 'Value';
      const _rv = String(values[i] ?? '').trim();
      const v = _rv === '' ? NaN : Number(_rv);
      if(!rk || !ck || !Number.isFinite(v)) continue;
      const key = rk + '\u0001' + ck;
      if(!map.has(key)) map.set(key, []);
      map.get(key).push(v);
    }
    const matrix = rLevels.map(rk =>
      cLevels.map(ck => aggArr(map.get(rk + '\u0001' + ck) || [], agg))
    );
    const rowTotals = rLevels.map(rk => {
      const all = [];
      cLevels.forEach(ck => (map.get(rk + '\u0001' + ck) || []).forEach(v => all.push(v)));
      return aggArr(all, agg);
    });
    const colTotals = cLevels.map(ck => {
      const all = [];
      rLevels.forEach(rk => (map.get(rk + '\u0001' + ck) || []).forEach(v => all.push(v)));
      return aggArr(all, agg);
    });
    return { agg, hasCol, rLevels, cLevels, matrix, rowTotals, colTotals };
  }

  /* ---- 2. WIDE <-> LONG TIDY RESHAPE (STACK / UNSTACK) ---- */
  function stackColumnsPro(colsData, idColsData, opts){
    opts = opts || {};
    const groupOut = [], valOut = [];
    const idOuts = idColsData.map(() => []);
    const nRows = Math.max(0, ...colsData.map(c => c.values.length));
    for(let r = 0; r < nRows; r++){
      for(const c of colsData){
        const raw = c.values[r];
        if(raw === undefined || raw === null || String(raw).trim() === '') continue;
        groupOut.push(c.name);
        valOut.push(raw);
        idColsData.forEach((idC, k) => idOuts[k].push(idC.values[r] ?? ''));
      }
    }
    return {
      cols: [
        { name: opts.groupColName || 'Group', type: 'none', values: groupOut },
        { name: opts.valColName || 'Value', type: 'Y', values: valOut }
      ].concat(idColsData.map((idC, k) => ({ name: idC.name, type: k === 0 ? 'X' : 'none', values: idOuts[k] })))
    };
  }

  function unstackColumnsPro(groupVals, valVals, keyVals){
    const groups = Array.from(new Set(groupVals.map(v => String(v ?? '').trim()).filter(Boolean)));
    if(!groups.length) throw new Error('No group labels found to unstack.');
    const hasKey = Array.isArray(keyVals) && keyVals.some(k => String(k ?? '').trim() !== '');
    if(!hasKey){
      const cols = groups.map(g => ({ name: g, type: 'Y', values: [] }));
      for(let i = 0; i < valVals.length; i++){
        const g = String(groupVals[i] ?? '').trim();
        const gi = groups.indexOf(g);
        if(gi >= 0 && valVals[i] !== undefined && String(valVals[i]).trim() !== ''){
          cols[gi].values.push(valVals[i]);
        }
      }
      const maxLen = Math.max(0, ...cols.map(c => c.values.length));
      cols.forEach(c => { while(c.values.length < maxLen) c.values.push(''); });
      return { aligned: false, cols };
    }
    const keys = Array.from(new Set(keyVals.map(v => String(v ?? '').trim()).filter(Boolean)));
    const outCols = [{ name: 'Key_X', type: 'X', values: keys }].concat(groups.map(g => ({ name: g, type: 'Y', values: new Array(keys.length).fill('') })));
    const kMap = new Map(keys.map((k, idx) => [k, idx]));
    const gMap = new Map(groups.map((g, idx) => [g, 1 + idx]));
    for(let i = 0; i < valVals.length; i++){
      const ri = kMap.get(String(keyVals[i] ?? '').trim());
      const ci = gMap.get(String(groupVals[i] ?? '').trim());
      if(ri !== undefined && ci !== undefined) outCols[ci].values[ri] = valVals[i];
    }
    return { aligned: true, cols: outCols };
  }

  function joinSheetsPro(sheetAIdx, keyAIdx, sheetBIdx, keyBIdx, opts){ opts = opts || {}; const mode = opts.mode || 'inner'; const shList = (typeof window.sheets !== 'undefined' && Array.isArray(window.sheets)) ? window.sheets : []; const getSh = si => { if(si === window.activeSheetIdx) return { name: (shList[si] && shList[si].name) || 'Active', cols: window.columns || [], nr: window.numRows || 0 }; const s = shList[si]; return s ? { name: s.name || ('Sheet'+(si+1)), cols: s.columns || [], nr: s.numRows || 0 } : null; }; const A = getSh(sheetAIdx), B = getSh(sheetBIdx); if(!A || !B || !A.cols[keyAIdx] || !B.cols[keyBIdx]) throw new Error('Select valid sheets and key columns to merge.'); const bMap = new Map(); for(let r = 0; r < B.nr; r++){ const k = String(B.cols[keyBIdx].values[r] ?? '').trim(); if(k && !bMap.has(k)) bMap.set(k, r); } const outCols = [], usedNames = new Set(), uniqName = nm => { let base = nm || 'Col', cur = base, k = 2; while(usedNames.has(cur)) cur = base + '_' + (k++); usedNames.add(cur); return cur; }; A.cols.forEach((c, ci) => outCols.push({ name: uniqName(c.longName || c.name), type: ci === keyAIdx ? 'X' : (c.type || 'Y'), values: [] })); const bCopyIdx = []; B.cols.forEach((c, ci) => { if(ci !== keyBIdx){ bCopyIdx.push(ci); outCols.push({ name: uniqName(c.longName || c.name), type: c.type || 'Y', values: [] }); } }); const seenB = new Set(); for(let r = 0; r < A.nr; r++){ const k = String(A.cols[keyAIdx].values[r] ?? '').trim(); const br = k ? bMap.get(k) : undefined; if(br === undefined && mode === 'inner') continue; if(br !== undefined) seenB.add(br); let outCi = 0; A.cols.forEach(c => outCols[outCi++].values.push(c.values[r] ?? '')); bCopyIdx.forEach(bi => outCols[outCi++].values.push(br !== undefined ? (B.cols[bi].values[br] ?? '') : '')); } if(mode === 'outer'){ for(let r = 0; r < B.nr; r++){ if(seenB.has(r)) continue; let outCi = 0; A.cols.forEach((_, ai) => outCols[outCi++].values.push(ai === keyAIdx ? (B.cols[keyBIdx].values[r] ?? '') : '')); bCopyIdx.forEach(bi => outCols[outCi++].values.push(B.cols[bi].values[r] ?? '')); } } if(!outCols.length || !outCols[0].values.length) throw new Error('No matching rows found for ' + mode + ' join.'); return { mode, cols: outCols, rowCount: outCols[0].values.length }; }
  /* ---- 3. CONDITION FILTERING & SCIENTIFIC IMPUTATION ---- */
  function evalCondition(rawVal, op, v1, v2){
    if(op === 'eq' || op === '==') return String(rawVal ?? '').trim() === String(v1).trim();
    if(op === 'neq' || op === '!=') return String(rawVal ?? '').trim() !== String(v1).trim();
    const num = parseFloat(rawVal), a = parseFloat(v1), b = parseFloat(v2);
    if(!Number.isFinite(num)) return false;
    if(op === 'gt' || op === '>') return num > a;
    if(op === 'gte' || op === '>=') return num >= a;
    if(op === 'lt' || op === '<') return num < a;
    if(op === 'lte' || op === '<=') return num <= a;
    if(op === 'between') return num >= Math.min(a, b) && num <= Math.max(a, b);
    return true;
  }

  function filterRowsIndices(colValues, op, v1, v2){
    const keep = [];
    for(let i = 0; i < colValues.length; i++){
      if(evalCondition(colValues[i], op, v1, v2)) keep.push(i);
    }
    return keep;
  }

  function imputeColumnPro(rawVals, method){
    const n = rawVals.length;
    const nums = rawVals.map(v => {
      if(v === '' || v === null || v === undefined) return NaN;
      const x = Number(v);
      return Number.isFinite(x) ? x : NaN;
    });
    const valid = nums.filter(Number.isFinite);
    if(!valid.length) return { values: rawVals.slice(), replaced: 0 };
    const meanVal = valid.reduce((a, b) => a + b, 0) / valid.length;
    const srt = valid.slice().sort((a, b) => a - b);
    const medVal = srt.length % 2 ? srt[(srt.length - 1) >> 1] : 0.5 * (srt[srt.length / 2 - 1] + srt[srt.length / 2]);

    const out = rawVals.slice();
    let replaced = 0;
    for(let i = 0; i < n; i++){
      if(Number.isFinite(nums[i])) continue;
      replaced++;
      if(method === 'mean') out[i] = String(+meanVal.toPrecision(10));
      else if(method === 'median') out[i] = String(+medVal.toPrecision(10));
      else if(method === 'zero') out[i] = '0';
      else if(method === 'locf'){
        let prev = NaN;
        for(let k = i - 1; k >= 0; k--) if(Number.isFinite(nums[k])){ prev = nums[k]; break; }
        if(!Number.isFinite(prev)) prev = valid[0];
        out[i] = String(+prev.toPrecision(10));
      } else { // linear neighbor interpolation
        let li = -1, ri = -1;
        for(let k = i - 1; k >= 0; k--) if(Number.isFinite(nums[k])){ li = k; break; }
        for(let k = i + 1; k < n; k++) if(Number.isFinite(nums[k])){ ri = k; break; }
        let val = meanVal;
        if(li >= 0 && ri >= 0) val = nums[li] + ((i - li) / (ri - li)) * (nums[ri] - nums[li]);
        else if(li >= 0) val = nums[li];
        else if(ri >= 0) val = nums[ri];
        out[i] = String(+val.toPrecision(10));
      }
    }
    return { values: out, replaced };
  }

  /* ---- 4. CONDITIONAL WORKSHEET CELL HIGHLIGHTING ---- */
  const cellRules = new Map(); // colIdx -> { type, a, b }

  function computeCellBg(colIdx, ri){
    const rule = cellRules.get(colIdx);
    const cols = window.columns || [];
    if(!rule || !cols[colIdx]) return '';
    const raw = cols[colIdx].values[ri];
    if(raw === undefined || raw === null || String(raw).trim() === '') return '';

    if(rule.type === 'dups'){
      const s = String(raw).trim();
      let cnt = 0;
      for(let i = 0; i < cols[colIdx].values.length; i++) if(String(cols[colIdx].values[i] ?? '').trim() === s) cnt++;
      return cnt > 1 ? 'rgba(168, 85, 247, 0.22)' : '';
    }
    const v = parseFloat(raw);
    if(!Number.isFinite(v)) return '';
    if(rule.type === 'gt') return v > rule.a ? 'rgba(16, 185, 129, 0.24)' : '';
    if(rule.type === 'lt') return v < rule.a ? 'rgba(239, 68, 68, 0.22)' : '';
    if(rule.type === 'outside') return (v < rule.a || v > rule.b) ? 'rgba(245, 158, 11, 0.28)' : '';

    const nums = cols[colIdx].values.map(v => { const s = String(v ?? '').trim(); return s === '' ? NaN : Number(s); }).filter(Number.isFinite);
    if(nums.length < 2) return '';
    if(rule.type === 'zscore'){
      const m = nums.reduce((a, b) => a + b, 0) / nums.length;
      const sd = Math.sqrt(nums.reduce((s, x) => s + (x - m) * (x - m), 0) / (nums.length - 1)) || 1;
      return Math.abs((v - m) / sd) > (rule.a || 2.5) ? 'rgba(239, 68, 68, 0.28)' : '';
    }
    if(rule.type === 'heatmap'){
      const lo = __psMin(nums), hi = __psMax(nums), sp = hi - lo || 1;
      const t = Math.max(0, Math.min(1, (v - lo) / sp));
      const r = Math.round(59 + t * 185), g = Math.round(130 + (1 - Math.abs(t - 0.5) * 2) * 90), b = Math.round(246 - t * 180);
      return 'rgba(' + r + ',' + g + ',' + b + ',0.28)';
    }
    return '';
  }

  function applySheetFormatting(){
    const tbl = document.getElementById('sheet');
    if(!tbl) return;
    tbl.querySelectorAll('td input[data-ci][data-ri]').forEach(inp => {
      const ci = Number(inp.dataset.ci), ri = Number(inp.dataset.ri);
      const bg = computeCellBg(ci, ri);
      inp.style.backgroundColor = bg || '';
      if(inp.parentElement) inp.parentElement.style.backgroundColor = bg || '';
    });
  }

  /* called after a scroll swaps the visible rows */
  window.psPaintCellFormats = ()=>{
    if(cellRules.size > 0) applySheetFormatting();
    if(window.PS80 && PS80.repaint && (window.columns||[]).some(c=>c && ((c.cf && c.cf.length) || c.dv))) PS80.repaint();
  };
  function wrapRenderSheetOnce(){
    if(typeof window.renderSheet === 'function' && !window.renderSheet.__psFmtWrapped){
      const orig = window.renderSheet;
      const wr = function(){
        const ret = orig.apply(this, arguments);
        if(cellRules.size > 0) applySheetFormatting();
        return ret;
      };
      wr.__psFmtWrapped = true;
      window.renderSheet = wr;
    }
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'pivot', lastPivot = null, lastReshape = null;

  function pushColsToNewSheet(sheetTitle, colsArr){
    if(typeof window.addSheet === 'function'){
      window.addSheet(sheetTitle, colsArr.map(c => c.name), colsArr);
      return;
    }
    if(window._psHelpers && typeof window._psHelpers.addCols === 'function'){
      window._psHelpers.addCols(colsArr.map(c => [c.name, c.values, c.type || 'Y']), 'Columns added to worksheet.');
    }
  }

  function ensureModal(){
    if(modalBuilt && $('psReshapeProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psReshapeProBack';
    d.innerHTML =
      '<div id="psReshapeProBox" role="dialog" aria-label="PlotStudio Pivot, Stack/Unstack & Conditional Format Pro">' +
        '<div id="psRsHead"><span>PlotStudio Pivot Table, Reshape &amp; Conditional Formatting Pro <span class="ps-rs-badge">Pivot · Stack/Unstack · Filter/Impute · Heatmap Cells</span></span><button id="psRsClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psRsTabs">' +
          '<button class="ps-rs-tab active" data-tab="pivot" type="button">Pivot Table Pro</button>' +
          '<button class="ps-rs-tab" data-tab="stack" type="button">Stack / Unstack / Merge</button>' +
          '<button class="ps-rs-tab" data-tab="impute" type="button">Filter Rows &amp; Impute Missing</button>' +
          '<button class="ps-rs-tab" data-tab="fmt" type="button">Conditional Sheet Highlight</button>' +
        '</div>' +
        '<div id="psRsBody">' +
          '<div class="ps-rs-pane active" data-pane="pivot">' +
            '<div class="ps-rs-card"><div class="ps-rs-grid">' +
              '<div class="ps-rs-fld"><label>Row Factor</label><select id="psRsPvRow"></select></div>' +
              '<div class="ps-rs-fld"><label>Column Factor (optional)</label><select id="psRsPvCol"></select></div>' +
              '<div class="ps-rs-fld"><label>Numeric Value</label><select id="psRsPvVal"></select></div>' +
              '<div class="ps-rs-fld"><label>Aggregation</label><select id="psRsPvAgg"><option value="mean" selected>Mean</option><option value="sd">SD</option><option value="sem">SEM</option><option value="median">Median</option><option value="iqr">IQR</option><option value="sum">Sum</option><option value="count">Count (N)</option><option value="min">Min</option><option value="max">Max</option></select></div>' +
              '<div class="ps-rs-fld"><button id="psRsPvRun" type="button" class="btn primary" style="height:27px">Build Pivot Table</button></div>' +
            '</div></div>' +
            '<div id="psRsPvTbl" class="ps-rs-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-rs-pane" data-pane="stack">' +
            '<div class="ps-rs-card"><div class="ps-rs-grid">' +
              '<div class="ps-rs-fld"><label>Direction</label><select id="psRsStDir"><option value="stack" selected>Stack (Wide -> Long)</option><option value="unstack">Unstack (Long -> Wide)</option></select></div>' +
              '<div class="ps-rs-fld"><label>Unstack Group Col</label><select id="psRsUnGrp"></select></div>' +
              '<div class="ps-rs-fld"><label>Unstack Value Col</label><select id="psRsUnVal"></select></div>' +
              '<div class="ps-rs-fld"><label>Align Key X Col (optional)</label><select id="psRsUnKey"></select></div>' +
              '<div class="ps-rs-fld"><button id="psRsStRun" type="button" class="btn primary" style="height:27px">Reshape &amp; Preview</button></div>' +
            '</div><div style="margin-top:6px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Columns to Stack (Wide -> Long):</div><div id="psRsStCols" class="ps-rs-cols-box"></div><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569);margin-top:6px">ID / X Columns to Preserve:</div><div id="psRsStIdCols" class="ps-rs-cols-box"></div></div></div><div class="ps-rs-card" style="margin-top:8px"><div class="ps-rs-grid"><div class="ps-rs-fld"><label>Sheet A</label><select id="psRsJnS1"></select></div><div class="ps-rs-fld"><label>Key A</label><select id="psRsJnK1"></select></div><div class="ps-rs-fld"><label>Sheet B</label><select id="psRsJnS2"></select></div><div class="ps-rs-fld"><label>Key B</label><select id="psRsJnK2"></select></div><div class="ps-rs-fld"><label>Join Mode</label><select id="psRsJnMode"><option value="inner" selected>Inner Join</option><option value="left">Left Join</option><option value="outer">Outer Join</option></select></div><div class="ps-rs-fld"><button id="psRsJnRun" type="button" class="btn primary" style="height:27px">Merge Sheets</button></div></div></div>' +
            '<div id="psRsStTbl" class="ps-rs-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-rs-pane" data-pane="impute">' +
            '<div class="ps-rs-card"><div class="ps-rs-grid">' +
              '<div class="ps-rs-fld"><label>Target Column</label><select id="psRsImCol"></select></div>' +
              '<div class="ps-rs-fld"><label>Imputation Method</label><select id="psRsImMeth"><option value="linear" selected>Linear Interpolation</option><option value="mean">Column Mean</option><option value="median">Column Median</option><option value="locf">Forward Fill (LOCF)</option><option value="zero">Fill Zero</option></select></div>' +
              '<div class="ps-rs-fld"><button id="psRsImRun" type="button" class="btn primary" style="height:27px">Impute Missing Cells</button></div>' +
            '</div></div>' +
            '<div class="ps-rs-card"><div class="ps-rs-grid">' +
              '<div class="ps-rs-fld"><label>Filter Column</label><select id="psRsFlCol"></select></div>' +
              '<div class="ps-rs-fld"><label>Condition</label><select id="psRsFlOp"><option value="gt">&gt; Greater Than</option><option value="lt">&lt; Less Than</option><option value="between">Between [A, B]</option><option value="eq">== Equals</option><option value="neq">!= Not Equals</option></select></div>' +
              '<div class="ps-rs-fld"><label>Value A</label><input id="psRsFlA" type="text" value="0"></div>' +
              '<div class="ps-rs-fld"><label>Value B (between)</label><input id="psRsFlB" type="text" value="10"></div>' +
              '<div class="ps-rs-fld"><button id="psRsFlRun" type="button" class="btn primary" style="height:27px">Extract Matching Rows</button></div>' +
            '</div></div>' +
          '</div>' +

          '<div class="ps-rs-pane" data-pane="fmt">' +
            '<div class="ps-rs-card"><div class="ps-rs-grid">' +
              '<div class="ps-rs-fld"><label>Sheet Column</label><select id="psRsFmCol"></select></div>' +
              '<div class="ps-rs-fld"><label>Highlight Rule</label><select id="psRsFmType"><option value="heatmap" selected>Heatmap Gradient Scale</option><option value="zscore">Z-Score Outliers (|Z| &gt; A)</option><option value="gt">Greater Than A</option><option value="lt">Less Than A</option><option value="outside">Outside [A, B]</option><option value="dups">Duplicate Cells</option></select></div>' +
              '<div class="ps-rs-fld"><label>Param A (Z / Min)</label><input id="psRsFmA" type="number" step="any" value="2.5"></div>' +
              '<div class="ps-rs-fld"><label>Param B (Max)</label><input id="psRsFmB" type="number" step="any" value="10"></div>' +
              '<div class="ps-rs-fld"><button id="psRsFmApply" type="button" class="btn primary" style="height:27px">Highlight Column</button></div>' +
              '<div class="ps-rs-fld"><button id="psRsFmClear" type="button" class="btn" style="height:27px">Clear All Highlights</button></div>' +
            '</div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psRsFoot">' +
          '<span id="psRsStatus" class="ps-rs-status">Ready — build a pivot table, reshape columns, impute gaps, or highlight anomalies.</span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="psRsToSheetBtn" type="button" class="btn">\u2192 Push Output to Sheet</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psRsClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psRsTabs .ps-rs-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psRsTabs .ps-rs-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psRsBody .ps-rs-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    $('psRsPvRun').onclick = () => {
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const ri = Number($('psRsPvRow').value), ci = Number($('psRsPvCol').value), vi = Number($('psRsPvVal').value);
        const rKeys = [], cKeys = [], vals = [];
        for(let r = 0; r < nr; r++){
          if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; rKeys.push(cols[ri].values[r]);
          cKeys.push(ci >= 0 && cols[ci] ? cols[ci].values[r] : '');
          vals.push(cols[vi].values[r]);
        }
        const pv = pivotTablePro(rKeys, ci >= 0 ? cKeys : null, vals, { agg: $('psRsPvAgg').value });
        lastPivot = pv; lastReshape = null;
        let tbl = '<table class="ps-rs-tbl"><thead><tr><th>Row \\ Col ('+esc(pv.agg)+')</th>'+pv.cLevels.map(c=>'<th>'+esc(c)+'</th>').join('')+'<th>Row All</th></tr></thead><tbody>';
        pv.rLevels.forEach((rk, i) => {
          tbl += '<tr><td>'+esc(rk)+'</td>'+pv.matrix[i].map(v=>'<td>'+fmt(v,4)+'</td>').join('')+'<td><b>'+fmt(pv.rowTotals[i],4)+'</b></td></tr>';
        });
        tbl += '<tr><td><b>Col All</b></td>'+pv.colTotals.map(v=>'<td><b>'+fmt(v,4)+'</b></td>').join('')+'<td>—</td></tr></tbody></table>';
        $('psRsPvTbl').innerHTML = tbl;
        $('psRsStatus').textContent = 'Pivot built: ' + pv.rLevels.length + ' rows x ' + pv.cLevels.length + ' cols.';
      }catch(e){ $('psRsStatus').textContent = 'Pivot notice: ' + e.message; }
    };

    $('psRsStRun').onclick = () => {
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const dir = $('psRsStDir').value;
        let res = null;
        if(dir === 'stack'){
          const idxs = [...$('psRsStCols').querySelectorAll('input:checked')].map(i => Number(i.value));
          if(!idxs.length) throw new Error('Check at least 1 column to stack.');
          const idIdxs = $('psRsStIdCols') ? [...$('psRsStIdCols').querySelectorAll('input:checked')].map(i => Number(i.value)).filter(i => !idxs.includes(i)) : []; res = stackColumnsPro(idxs.map(i => ({ name: cols[i].longName || cols[i].name, values: cols[i].values })), idIdxs.map(i => ({ name: cols[i].longName || cols[i].name, values: cols[i].values })));
        } else {
          const gi = Number($('psRsUnGrp').value), vi = Number($('psRsUnVal').value), ki = Number($('psRsUnKey').value);
          const gVals = cols[gi].values, vVals = cols[vi].values, kVals = ki >= 0 && cols[ki] ? cols[ki].values : null;
          res = unstackColumnsPro(gVals, vVals, kVals);
        }
        lastReshape = res; lastPivot = null;
        const previewN = Math.min(12, Math.max(0, ...res.cols.map(c => c.values.length)));
        let tbl = '<table class="ps-rs-tbl"><thead><tr>'+res.cols.map(c=>'<th>'+esc(c.name)+'</th>').join('')+'</tr></thead><tbody>';
        for(let r = 0; r < previewN; r++){
          tbl += '<tr>'+res.cols.map(c=>'<td>'+esc(c.values[r] ?? '')+'</td>').join('')+'</tr>';
        }
        tbl += '</tbody></table>';
        $('psRsStTbl').innerHTML = tbl;
        $('psRsStatus').textContent = 'Reshaped ' + res.cols.length + ' columns cleanly — click Push Output to Sheet.';
      }catch(e){ $('psRsStatus').textContent = 'Reshape notice: ' + e.message; }
    };

    if($('psRsJnRun')) $('psRsJnRun').onclick = () => { try{ const res = joinSheetsPro(Number($('psRsJnS1').value), Number($('psRsJnK1').value), Number($('psRsJnS2').value), Number($('psRsJnK2').value), { mode: $('psRsJnMode').value }); lastReshape = res; lastPivot = null; const previewN = Math.min(12, res.rowCount); let tbl = '<table class="ps-rs-tbl"><thead><tr>'+res.cols.map(c=>'<th>'+esc(c.name)+'</th>').join('')+'</tr></thead><tbody>'; for(let r = 0; r < previewN; r++) tbl += '<tr>'+res.cols.map(c=>'<td>'+esc(c.values[r] ?? '')+'</td>').join('')+'</tr>'; tbl += '</tbody></table>'; $('psRsStTbl').innerHTML = tbl; $('psRsStatus').textContent = 'Merged ('+res.mode+') into '+res.cols.length+' cols x '+res.rowCount+' rows — click Push Output to Sheet.'; }catch(e){ $('psRsStatus').textContent = 'Merge notice: ' + e.message; } };
    $('psRsImRun').onclick = () => {
      const ci = Number($('psRsImCol').value), m = $('psRsImMeth').value;
      const cols = window.columns || [];
      if(!cols[ci]) return;
      if(typeof window.snapshotState === 'function') window.snapshotState();
      const imp = imputeColumnPro(cols[ci].values, m);
      cols[ci].values = imp.values;
      if(typeof window.renderSheet === 'function') window.renderSheet();
      $('psRsStatus').textContent = 'Imputed ' + imp.replaced + ' missing cell(s) using ' + m + '.';
    };

    $('psRsFlRun').onclick = () => {
      const cols = window.columns || [], fi = Number($('psRsFlCol').value);
      const keep = filterRowsIndices(cols[fi].values, $('psRsFlOp').value, $('psRsFlA').value, $('psRsFlB').value);
      if(!keep.length){ $('psRsStatus').textContent = 'Filter matched 0 rows.'; return; }
      const newCols = cols.map(c => ({ name: c.longName || c.name, type: c.type, values: keep.map(i => c.values[i] ?? '') }));
      if(window._psHelpers && typeof window._psHelpers.addCols === 'function'){
        newCols.forEach(nc => nc.name = 'Filt_' + nc.name);
        window._psHelpers.addCols(newCols.map(c => [c.name, c.values, c.type]), 'Filtered ' + keep.length + ' rows written as new columns.');
      }
      $('psRsStatus').textContent = 'Extracted ' + keep.length + ' matching row(s).';
    };

    $('psRsFmApply').onclick = () => {
      wrapRenderSheetOnce();
      const ci = Number($('psRsFmCol').value);
      cellRules.set(ci, { type: $('psRsFmType').value, a: Number($('psRsFmA').value) || 0, b: Number($('psRsFmB').value) || 0 });
      applySheetFormatting();
      $('psRsStatus').textContent = 'Applied conditional highlight rule to Column ' + (ci + 1) + '.';
    };
    $('psRsFmClear').onclick = () => {
      cellRules.clear();
      applySheetFormatting();
      $('psRsStatus').textContent = 'Cleared all conditional sheet highlighting.';
    };

    $('psRsToSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(lastPivot){
        const defs = [['Pivot_Row', lastPivot.rLevels, 'X']];
        lastPivot.cLevels.forEach((ck, j) => defs.push(['Pivot_' + ck, lastPivot.matrix.map(r => Number.isFinite(r[j]) ? r[j] : ''), 'Y']));
        H2.addCols(defs, 'Pivot table written to worksheet.');
      } else if(lastReshape){
        H2.addCols(lastReshape.cols.map(c => [c.name, c.values, c.type]), 'Reshaped columns written to worksheet.');
      }
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const noneOpt = '<option value="-1">(none)</option>';
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      ['psRsPvRow','psRsPvVal','psRsUnGrp','psRsUnVal','psRsImCol','psRsFlCol','psRsFmCol'].forEach((id, idx) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(idx % cols.length, cols.length - 1)); }
      });
      if($('psRsPvCol')) $('psRsPvCol').innerHTML = noneOpt + opts;
      if($('psRsUnKey')) $('psRsUnKey').innerHTML = noneOpt + opts;
      if($('psRsStCols')){
        $('psRsStCols').innerHTML = cols.map((c, i) => '<label><input type="checkbox" value="'+i+'"'+(c.type!=='X'?' checked':'')+'> '+esc(c.longName||c.name)+'</label>').join(''); if($('psRsStIdCols')) $('psRsStIdCols').innerHTML = cols.map((c, i) => '<label><input type="checkbox" value="'+i+'"'+(c.type==='X'?' checked':'')+'> '+esc(c.longName||c.name)+'</label>').join(''); const shList = (typeof window.sheets !== 'undefined' && Array.isArray(window.sheets)) ? window.sheets : []; const syncKeySel = (shId, kId) => { if(!$(shId) || !$(kId)) return; const si = Number($(shId).value); const sCols = (si === window.activeSheetIdx ? window.columns : (shList[si] && shList[si].columns)) || []; $(kId).innerHTML = sCols.map((c, i) => '<option value="'+i+'">'+esc(c.longName||c.name)+' ('+c.type+')</option>').join(''); }; if($('psRsJnS1') && $('psRsJnS2')){ const sOpts = (shList.length ? shList : [{ name: 'Sheet1' }]).map((s, i) => '<option value="'+i+'">'+esc(s.name || ('Sheet'+(i+1)))+'</option>').join(''); $('psRsJnS1').innerHTML = sOpts; $('psRsJnS2').innerHTML = sOpts; $('psRsJnS1').value = String(window.activeSheetIdx || 0); $('psRsJnS2').value = String(shList.length > 1 ? ((window.activeSheetIdx === 0) ? 1 : 0) : 0); syncKeySel('psRsJnS1', 'psRsJnK1'); syncKeySel('psRsJnS2', 'psRsJnK2'); $('psRsJnS1').onchange = () => syncKeySel('psRsJnS1', 'psRsJnK1'); $('psRsJnS2').onchange = () => syncKeySel('psRsJnS2', 'psRsJnK2'); }
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'pivot';
    const b = document.querySelector('#psRsTabs .ps-rs-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psReshapeProBack').classList.add('open');
  }

  function installHooks(){
    wrapRenderSheetOnce();
    const prevBtn = $('psTypoSigBtn') || $('psGadgetsProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psReshapeProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psReshapeProBtn'; b.className = 'btn';
      b.textContent = 'Pivot & Reshape Pro...';
      b.title = 'Pivot Table, Wide<->Long Stack/Unstack, Filter/Impute & Conditional Cell Highlighting';
      b.onclick = () => open({ tab: 'pivot' });
      prevBtn.parentElement.appendChild(b);
    }
    const wksDrop = document.querySelector('#menubar .m-item[data-menu="edit"] .m-drop');
    if(wksDrop && !$('mWksReshapePro')){
      const wb = document.createElement('button');
      wb.type = 'button'; wb.id = 'mWksReshapePro';
      wb.textContent = 'Pivot Table, Stack/Unstack & Highlight...';
      wb.onclick = () => open({ tab: 'pivot' });
      wksDrop.appendChild(wb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psReshapeMenuAdded){
      window.__psReshapeMenuAdded = true;
      window._psAnalysis.add('Pivot Table & Wide<->Long Reshape Pro...', () => open({ tab: 'pivot' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_DATA_RESHAPE_PRO = {
    pivotTablePro, stackColumnsPro, unstackColumnsPro, joinSheetsPro,
    evalCondition, filterRowsIndices, imputeColumnPro,
    applySheetFormatting, cellRules,
    open, installHooks
  };
  window.psOriginR3Step03Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v160', 270, 'PlotStudio Round 3 Step 3/10: Pivot Table, Stack/Unstack Tidy Reshape, Row Filter/Imputation & Conditional Sheet Formatting');
  }
})();
