/* ===== PlotStudio Round 2 Step 10/10: Batch Curve Processor, Reproducible Pipeline Builder & Workbench Audit Suite ===== */
(function(){
  if(window.PS_WORKFLOW_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL = ['#1d4ed8','#0f766e','#be185d','#d97706','#7c3aed','#0284c7','#dc2626','#059669'];
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- 1. BATCH MULTI-CURVE PROCESSOR ENGINE ---- */
  function linearStats(x, y){
    const n = x.length;
    if(n < 2) throw new Error('Need at least 2 points.');
    const mx = x.reduce((a, b) => a + b, 0) / n;
    const my = y.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for(let i = 0; i < n; i++){
      const dx = x[i] - mx, dy = y[i] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = my - slope * mx;
    let sse = 0;
    for(let i = 0; i < n; i++){ const e = y[i] - (intercept + slope * x[i]); sse += e * e; }
    const r2 = syy > 0 ? Math.max(0, 1 - sse / syy) : 1;
    const rmse = Math.sqrt(sse / Math.max(1, n - 2));
    return { slope, intercept, r2, rmse };
  }

  function peakMetrics(x, y){
    const n = x.length;
    if(n < 3) throw new Error('Peak metrics need >= 3 points.');
    // Linear end-to-end baseline
    const x0 = x[0], x1 = x[n - 1], dxT = x1 - x0 || 1;
    const yb = x.map((xv, i) => y[i] - (y[0] + (y[n - 1] - y[0]) * ((xv - x0) / dxT)));
    let maxIdx = 0, maxVal = -Infinity;
    for(let i = 0; i < n; i++) if(yb[i] > maxVal){ maxVal = yb[i]; maxIdx = i; }
    const halfMax = 0.5 * maxVal;
    let xLeft = x[0], xRight = x[n - 1];
    for(let i = maxIdx; i > 0; i--){
      if(yb[i - 1] <= halfMax && yb[i] >= halfMax){
        const frac = (halfMax - yb[i - 1]) / Math.max(1e-12, yb[i] - yb[i - 1]);
        xLeft = x[i - 1] + frac * (x[i] - x[i - 1]);
        break;
      }
    }
    for(let i = maxIdx; i < n - 1; i++){
      if(yb[i] >= halfMax && yb[i + 1] <= halfMax){
        const frac = (yb[i] - halfMax) / Math.max(1e-12, yb[i] - yb[i + 1]);
        xRight = x[i] + frac * (x[i + 1] - x[i]);
        break;
      }
    }
    let area = 0;
    for(let i = 1; i < n; i++) area += 0.5 * (yb[i - 1] + yb[i]) * (x[i] - x[i - 1]);
    return { apexX: x[maxIdx], height: maxVal, fwhm: Math.max(0, xRight - xLeft), area };
  }

  function fftPeakMetric(x, y){
    const n = y.length;
    const my = y.reduce((a, b) => a + b, 0) / n;
    const yc = y.map(v => v - my);
    const dt = Math.abs(x[n - 1] - x[0]) / Math.max(1, n - 1) || 1;
    const kMax = Math.floor(n / 2);
    let bestK = 1, bestAmp = 0, sumPow = 0;
    for(let k = 1; k <= kMax; k++){
      let re = 0, im = 0;
      for(let t = 0; t < n; t++){
        const ph = (2 * Math.PI * k * t) / n;
        re += yc[t] * Math.cos(ph); im -= yc[t] * Math.sin(ph);
      }
      const amp = (2 * Math.hypot(re, im)) / n;
      const pwr = amp * amp;
      sumPow += pwr;
      if(amp > bestAmp){ bestAmp = amp; bestK = k; }
    }
    const domFreq = bestK / (n * dt);
    const otherPow = Math.max(1e-18, sumPow - bestAmp * bestAmp);
    const snrDb = 10 * Math.log10((bestAmp * bestAmp) / (otherPow / Math.max(1, kMax - 1)));
    return { domFreq, peakAmp: bestAmp, snrDb };
  }

  function batchAnalyzeCurves(datasets, op, opts){
    opts = opts || {};
    const r2Min = Number.isFinite(opts.qcR2Min) ? opts.qcR2Min : 0.90;
    const results = datasets.map(ds => {
      const n = Math.min(ds.x.length, ds.y.length);
      const pairs = [];
      for(let i = 0; i < n; i++) if(Number.isFinite(ds.x[i]) && Number.isFinite(ds.y[i])) pairs.push([ds.x[i], ds.y[i]]);
      pairs.sort((a, b) => a[0] - b[0]);
      const x = pairs.map(p => p[0]), y = pairs.map(p => p[1]);
      if(op === 'peak'){
        const pk = peakMetrics(x, y);
        return { name: ds.name, n: x.length, op, ...pk, metricVal: pk.area, qcPass: pk.height > 0 && pk.area > 0 };
      } else if(op === 'fft'){
        const ff = fftPeakMetric(x, y);
        return { name: ds.name, n: x.length, op, ...ff, metricVal: ff.domFreq, qcPass: ff.snrDb > 3 };
      } else if(op === 'stats'){
        const m = y.reduce((a, b) => a + b, 0) / x.length;
        const sd = Math.sqrt(y.reduce((s, v) => s + (v - m) * (v - m), 0) / Math.max(1, x.length - 1));
        const srt = y.slice().sort((a, b) => a - b);
        const med = srt.length % 2 ? srt[(srt.length - 1) >> 1] : 0.5 * (srt[srt.length / 2 - 1] + srt[srt.length / 2]);
        return { name: ds.name, n: x.length, op, mean: m, sd, median: med, min: srt[0], max: srt[srt.length - 1], metricVal: m, qcPass: true };
      } else { // linear default
        const ln = linearStats(x, y);
        return { name: ds.name, n: x.length, op: 'linear', ...ln, metricVal: ln.slope, qcPass: ln.r2 >= r2Min };
      }
    });
    const passCount = results.filter(r => r.qcPass).length;
    return { op, r2Min, count: results.length, passCount, failCount: results.length - passCount, results };
  }

  /* ---- 2. REPRODUCIBLE PIPELINE RUNNER & PORTABLE RECIPE JSON ---- */
  function runPipeline(xIn, yIn, steps){
    let x = xIn.slice(), y = yIn.slice();
    const trace = [];
    for(const st of (steps || [])){
      const type = st.type;
      if(type === 'trim'){
        const lo = Number.isFinite(st.xMin) ? st.xMin : -Infinity;
        const hi = Number.isFinite(st.xMax) ? st.xMax : Infinity;
        const nx = [], ny = [];
        for(let i = 0; i < x.length; i++){ if(x[i] >= lo && x[i] <= hi){ nx.push(x[i]); ny.push(y[i]); } }
        x = nx; y = ny;
        trace.push({ step: 'Trim [' + lo + ', ' + hi + ']', n: x.length });
      } else if(type === 'smooth'){
        const win = Math.max(3, (st.window || 5) | 1);
        const half = (win - 1) >> 1;
        const out = y.map((_, i) => {
          let s = 0, c = 0;
          for(let k = -half; k <= half; k++){
            const idx = i + k;
            if(idx >= 0 && idx < y.length){ s += y[idx]; c++; }
          }
          return s / c;
        });
        y = out;
        trace.push({ step: 'Smooth (w=' + win + ')', n: y.length });
      } else if(type === 'baseline'){
        if(window.PS_SIGNAL_PRO && typeof window.PS_SIGNAL_PRO.arplsBaseline === 'function' && st.mode === 'arpls'){
          const bl = window.PS_SIGNAL_PRO.arplsBaseline(y, st.lambda || 1e4);
          y = y.map((v, i) => v - bl[i]);
        } else {
          const x0 = x[0], x1 = x[x.length - 1], dxT = x1 - x0 || 1;
          y = y.map((v, i) => v - (y[0] + (y[y.length - 1] - y[0]) * ((x[i] - x0) / dxT)));
        }
        trace.push({ step: 'Baseline Subtract (' + (st.mode || 'linear') + ')', n: y.length });
      } else if(type === 'normalize'){
        const ym = __psMin(y), yM = __psMax(y), span = yM - ym || 1;
        if(st.mode === 'zscore'){
          const mu = y.reduce((a, b) => a + b, 0) / y.length;
          const sd = Math.sqrt(y.reduce((s, v) => s + (v - mu) * (v - mu), 0) / Math.max(1, y.length - 1)) || 1;
          y = y.map(v => (v - mu) / sd);
        } else if(st.mode === 'area'){
          let area = 0; for(let i = 1; i < x.length; i++) area += 0.5 * (y[i - 1] + y[i]) * (x[i] - x[i - 1]);
          const fac = Math.abs(area) > 1e-12 ? area : 1;
          y = y.map(v => v / fac);
        } else {
          y = y.map(v => (v - ym) / span);
        }
        trace.push({ step: 'Normalize (' + (st.mode || '0-1') + ')', n: y.length });
      } else if(type === 'deriv'){
        const d = y.map((_, i) => {
          const a = Math.max(0, i - 1), b = Math.min(y.length - 1, i + 1);
          const dx = x[b] - x[a];
          return dx !== 0 ? (y[b] - y[a]) / dx : 0;
        });
        y = d;
        trace.push({ step: 'Derivative dY/dX', n: y.length });
      }
    }
    let finalArea = 0;
    for(let i = 1; i < x.length; i++) finalArea += 0.5 * (y[i - 1] + y[i]) * (x[i] - x[i - 1]);
    return {
      x, y, trace,
      n: x.length,
      min: y.length ? __psMin(y) : NaN,
      max: y.length ? __psMax(y) : NaN,
      integral: finalArea
    };
  }

  /* ---- 3. SELF-DIAGNOSTICS ENGINE FOR ALL 10 PLOTSTUDIO PRO MODULES ---- */
  function runSuiteSelfAudit(){
    const checks = [
      ['PS_PLOT_PRO (Step 3 Publication Styles)', !!window.PS_PLOT_PRO],
      ['PS_AXIS_PRO (Scales & Axis Breaks)', !!window.PS_AXIS_PRO],
      ['PS_MENU_OPT (Unified Menubar & Popups)', !!window.PS_MENU_OPT],
      ['PS_NLFIT_PRO (Step 4 Nonlinear & Peak Fit)', !!window.PS_NLFIT_PRO],
      ['PS_SIGNAL_PRO (Step 5 Filter, arPLS, Hilbert)', !!window.PS_SIGNAL_PRO],
      ['PS_STATS_PRO (Step 6 t/ANOVA/Grubbs/Power)', !!window.PS_STATS_PRO],
      ['PS_MULTIVAR_PRO (Step 7 PCA/MLR/Cluster/LDA)', !!window.PS_MULTIVAR_PRO],
      ['PS_BIOSTAT_PRO (Step 8 TwoWay/KM/Cox/ROC)', !!window.PS_BIOSTAT_PRO],
      ['PS_SURFACE_PRO (Step 9 Kriging/TPS/Contour)', !!window.PS_SURFACE_PRO],
      ['PS_WORKFLOW_PRO (Step 10 Batch & Pipeline)', true],
      ['Header Single-Line Merge (#menubar in #titlebar)', !!(document.getElementById('menubar') && document.getElementById('titlebar') && document.getElementById('menubar').parentNode === document.getElementById('titlebar'))],
      ['Zero Runtime Toast Errors', !document.querySelector('.psToast')]
    ];
    const passCount = checks.filter(c => c[1]).length;
    return { total: checks.length, passCount, allPassed: passCount === checks.length, checks };
  }

  /* ---- SVG Renderers ---- */
  function bwPal(){ const dk = document.documentElement.dataset.theme === 'dark'; return { bg: dk ? '#181e27' : '#ffffff', frame: dk ? '#94a3b8' : '#334155', txt: dk ? '#e2e8f0' : '#334155', line: dk ? '#60a5fa' : '#1d4ed8' }; }
  function svgWrap(w, h, inner){
    return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+bwPal().bg+'"/>'+inner+'</svg>';
  }
  function renderBatchSvg(batchRes){
    const W = 450, H = 248, pad = { l: 48, r: 16, t: 18, b: 40 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const vals = batchRes.results.map(r => Number.isFinite(r.metricVal) ? r.metricVal : 0);
    const vMin = Math.min(0, __psMin(vals)), vMax = Math.max(1e-9, __psMax(vals));
    const sp = Math.max(1e-9, vMax - vMin);
    const bw = Math.max(10, Math.min(38, (pw / Math.max(1, vals.length)) * 0.6));
    const px = i => pad.l + ((i + 0.5) / Math.max(1, vals.length)) * pw;
    const py = v => pad.t + ph * (1 - (v - vMin) / sp);
    const y0 = py(0);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+bwPal().frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+y0.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+y0.toFixed(1)+'" stroke="#64748b"/>';
    batchRes.results.forEach((r, i) => {
      const xc = px(i), yv = py(vals[i]);
      const col = r.qcPass ? '#0f766e' : '#dc2626';
      out += '<rect x="'+(xc - bw/2).toFixed(1)+'" y="'+Math.min(y0, yv).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(2, Math.abs(y0 - yv)).toFixed(1)+'" fill="'+col+'" opacity="0.85"/>';
      out += '<text x="'+xc.toFixed(1)+'" y="'+(pad.t+ph+13)+'" font-size="8.8" text-anchor="middle" fill="'+bwPal().txt+'">'+esc(r.name.slice(0,8))+'</text>';
    });
    const labelMap = { linear: 'Slope', peak: 'Peak Area', fft: 'Dom Freq', stats: 'Mean' };
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-7)+'" font-size="9.5" text-anchor="middle" fill="'+bwPal().txt+'">Batch Comparison: '+(labelMap[batchRes.op]||'Metric')+' (Teal=Pass, Red=QC Flag)</text>';
    return svgWrap(W, H, out);
  }
  function renderPipeSvg(xRaw, yRaw, out){
    const W = 450, H = 248, pad = { l: 46, r: 16, t: 18, b: 34 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = __psMin(out.x), xHi = __psMax(out.x), xr = Math.max(1e-9, xHi - xLo);
    const yLo = __psMin(out.y), yHi = __psMax(out.y), yr = Math.max(1e-9, yHi - yLo);
    const px = v => pad.l + ((v - xLo) / xr) * pw;
    const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * yr)) / (1.16 * yr));
    const pts = out.x.map((xv, i) => px(xv).toFixed(1) + ',' + py(out.y[i]).toFixed(1)).join(' ');
    let inner = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="#334155"/>';
    inner += '<polyline fill="none" stroke="'+bwPal().line+'" stroke-width="2" points="'+pts+'"/>';
    inner += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+bwPal().txt+'">Processed Output ('+out.n+' pts, Integral='+fmt(out.integral,3)+')</text>';
    return svgWrap(W, H, inner);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'batch', lastBatch = null, lastPipe = null;

  function ensureModal(){
    if(modalBuilt && $('psWfProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psWfProBack';
    d.innerHTML =
      '<div id="psWfProBox" role="dialog" aria-label="PlotStudio Batch Analysis & Workflow Pro">' +
        '<div id="psWfHead"><span>PlotStudio Batch Processing, Pipeline &amp; Suite Audit Pro <span class="ps-wf-badge">Batch Curves · Reproducible Recipes · QC · Diagnostics</span></span><button id="psWfClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psWfTabs">' +
          '<button class="ps-wf-tab active" data-tab="batch" type="button">Batch Multi-Curve Analyzer</button>' +
          '<button class="ps-wf-tab" data-tab="pipe" type="button">Pipeline Recipe Builder</button>' +
          '<button class="ps-wf-tab" data-tab="pub" type="button">Report &amp; Recipe Bundle</button>' +
          '<button class="ps-wf-tab" data-tab="audit" type="button">Workbench Diagnostics</button>' +
        '</div>' +
        '<div id="psWfBody">' +
          '<div class="ps-wf-pane active" data-pane="batch">' +
            '<div class="ps-wf-card"><div class="ps-wf-grid">' +
              '<div class="ps-wf-field"><label>Shared X Column</label><select id="psWfBx"></select></div>' +
              '<div class="ps-wf-field"><label>Batch Operation</label><select id="psWfBop"><option value="linear" selected>Linear Calibration (Slope, R\u00b2, RMSE)</option><option value="peak">Peak Height, FWHM &amp; Area</option><option value="fft">FFT Dominant Freq &amp; SNR</option><option value="stats">Mean, SD, Median &amp; Range</option></select></div>' +
              '<div class="ps-wf-field"><label>Min QC R\u00b2 Threshold</label><input id="psWfBqcr2" type="number" step="0.02" min="0" max="1" value="0.90"></div>' +
              '<div class="ps-wf-field"><button id="psWfBRun" type="button" class="btn primary" style="height:27px">Run Batch Analysis</button></div>' +
            '</div><div style="margin-top:6px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Target Y Curves:</div><div id="psWfByCols" class="ps-wf-cols-box"></div></div></div>' +
            '<div id="psWfBKpis" class="ps-wf-kpis"></div>' +
            '<div class="ps-wf-split"><div id="psWfBTbl" class="ps-wf-tbl-wrap"></div><div id="psWfBSvg" class="ps-wf-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-wf-pane" data-pane="pipe">' +
            '<div class="ps-wf-card"><div class="ps-wf-grid">' +
              '<div class="ps-wf-field"><label>Input X</label><select id="psWfPx"></select></div>' +
              '<div class="ps-wf-field"><label>Input Y</label><select id="psWfPy"></select></div>' +
              '<div class="ps-wf-field"><label>Smooth Window</label><input id="psWfPwin" type="number" min="3" max="51" step="2" value="5"></div>' +
              '<div class="ps-wf-field"><label>Baseline / Normalize</label><select id="psWfPnorm"><option value="0-1" selected>Linear Baseline + [0,1] Norm</option><option value="zscore">Linear Baseline + Z-Score</option><option value="area">arPLS + Unit-Area Norm</option></select></div>' +
              '<div class="ps-wf-field"><button id="psWfPRun" type="button" class="btn primary" style="height:27px">Execute Pipeline</button></div>' +
            '</div><div style="margin-top:6px"><label style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Portable Pipeline Recipe JSON:</label><textarea id="psWfPjson" rows="3" style="width:100%;font-family:var(--mono,Consolas,monospace);font-size:11px;margin-top:3px"></textarea></div></div>' +
            '<div id="psWfPKpis" class="ps-wf-kpis"></div>' +
            '<div id="psWfPSvg" class="ps-wf-svgbox" style="min-height:255px"></div>' +
          '</div>' +

          '<div class="ps-wf-pane" data-pane="pub">' +
            '<div class="ps-wf-card">' +
              '<p style="margin:0 0 8px">Compile all open Report Sheets, active Batch / Pipeline recipes, and column summaries into one portable publication report or copyable Markdown summary.</p>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                '<button id="psWfCompileRep" type="button" class="btn primary">Compile Master Lab Report Sheet</button>' +
                '<button id="psWfCopyMd" type="button" class="btn">Copy Summary Markdown</button>' +
              '</div>' +
              '<pre id="psWfPubOut" style="margin:8px 0 0;padding:8px;background:var(--o-sub,#f1f5f9);border:1px solid var(--o-line-soft,#cbd5e1);border-radius:4px;max-height:260px;overflow:auto;font:11.5px var(--mono,Consolas,monospace)"></pre>' +
            '</div>' +
          '</div>' +

          '<div class="ps-wf-pane" data-pane="audit">' +
            '<div class="ps-wf-card"><div style="display:flex;gap:8px;align-items:center;justify-content:space-between">' +
              '<span>Verify all Round 1 + Round 2 PlotStudio Pro engines, menu wiring, unified bars, and runtime health in one check.</span>' +
              '<button id="psWfAuditRun" type="button" class="btn primary">Run Full Self-Test</button>' +
            '</div></div>' +
            '<div id="psWfAKpis" class="ps-wf-kpis"></div>' +
            '<div id="psWfATbl" class="ps-wf-tbl-wrap"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psWfFoot">' +
          '<span id="psWfStatus" class="ps-wf-status">Ready — select target curves for Batch Analysis or run Workbench Diagnostics.</span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="psWfToSheetBtn" type="button" class="btn">\u2192 Write Results to Sheet</button>' +
            '<button id="psWfReportBtn" type="button" class="btn">Report Sheet</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psWfClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psWfTabs .ps-wf-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psWfTabs .ps-wf-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psWfBody .ps-wf-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
        if(activeTab === 'audit') runAuditUI();
      };
    });

    const getChecked = boxId => [...$(boxId).querySelectorAll('input[type="checkbox"]:checked')].map(i => Number(i.value));
    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-wf-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    function runBatchUI(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const xi = Number($('psWfBx').value), op = $('psWfBop').value;
        const yIdxs = getChecked('psWfByCols').filter(i => i !== xi);
        if(!yIdxs.length) throw new Error('Select at least 1 numeric Y curve.');
        const datasets = yIdxs.map(yi => {
          const x = [], y = [];
          for(let r = 0; r < nr; r++){
            const xv = xi >= 0 ? parseFloat(cols[xi].values[r]) : (r + 1);
            const yv = parseFloat(cols[yi].values[r]);
            if(Number.isFinite(xv) && Number.isFinite(yv)){ x.push(xv); y.push(yv); }
          }
          return { name: cols[yi].longName || cols[yi].name, x, y };
        });
        const qcR2 = Number($('psWfBqcr2').value) || 0.90;
        const res = batchAnalyzeCurves(datasets, op, { qcR2Min: qcR2 });
        lastBatch = res;
        renderKpis('psWfBKpis', [
          ['Curves Processed', String(res.count)],
          ['QC Passed', String(res.passCount), 'ps-wf-pass'],
          ['QC Flagged', String(res.failCount), res.failCount ? 'ps-wf-fail' : 'ps-wf-pass'],
          ['Operation', op.toUpperCase()]
        ]);
        let tbl = '<table class="ps-wf-tbl"><thead><tr><th>Curve</th><th>n</th>';
        if(op === 'peak') tbl += '<th>Apex X</th><th>Height</th><th>FWHM</th><th>Area</th>';
        else if(op === 'fft') tbl += '<th>Dom Freq</th><th>Peak Amp</th><th>SNR (dB)</th>';
        else if(op === 'stats') tbl += '<th>Mean</th><th>SD</th><th>Median</th>';
        else tbl += '<th>Slope</th><th>Intercept</th><th>R\u00b2</th><th>RMSE</th>';
        tbl += '<th>QC</th></tr></thead><tbody>';
        res.results.forEach(r => {
          tbl += '<tr><td>'+esc(r.name)+'</td><td>'+r.n+'</td>';
          if(op === 'peak') tbl += '<td>'+fmt(r.apexX,3)+'</td><td>'+fmt(r.height,3)+'</td><td>'+fmt(r.fwhm,3)+'</td><td>'+fmt(r.area,4)+'</td>';
          else if(op === 'fft') tbl += '<td>'+fmt(r.domFreq,4)+'</td><td>'+fmt(r.peakAmp,3)+'</td><td>'+fmt(r.snrDb,2)+'</td>';
          else if(op === 'stats') tbl += '<td>'+fmt(r.mean,4)+'</td><td>'+fmt(r.sd,4)+'</td><td>'+fmt(r.median,4)+'</td>';
          else tbl += '<td>'+fmt(r.slope,4)+'</td><td>'+fmt(r.intercept,4)+'</td><td>'+r.r2.toFixed(4)+'</td><td>'+fmt(r.rmse,4)+'</td>';
          tbl += '<td class="'+(r.qcPass?'ps-wf-pass':'ps-wf-fail')+'">'+(r.qcPass?'PASS':'FLAG')+'</td></tr>';
        });
        tbl += '</tbody></table>';
        $('psWfBTbl').innerHTML = tbl;
        $('psWfBSvg').innerHTML = renderBatchSvg(res);
        $('psWfStatus').textContent = 'Batch ' + op + ' finished: ' + res.passCount + '/' + res.count + ' passed QC.';
      }catch(e){ $('psWfStatus').textContent = 'Batch notice: ' + e.message; }
    }

    function runPipeUI(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const xi = Number($('psWfPx').value), yi = Number($('psWfPy').value);
        const x = [], y = [];
        for(let r = 0; r < nr; r++){
          const xv = xi >= 0 ? parseFloat(cols[xi].values[r]) : (r + 1);
          const yv = parseFloat(cols[yi].values[r]);
          if(Number.isFinite(xv) && Number.isFinite(yv)){ x.push(xv); y.push(yv); }
        }
        let steps = null;
        try{
          const parsed = JSON.parse($('psWfPjson').value || 'null');
          if(Array.isArray(parsed) && parsed.length) steps = parsed;
        }catch(_){}
        if(!steps){
          const nmMode = $('psWfPnorm').value;
          steps = [
            { type: 'smooth', window: Number($('psWfPwin').value) || 5 },
            { type: 'baseline', mode: nmMode === 'area' ? 'arpls' : 'linear', lambda: 1e4 },
            { type: 'normalize', mode: nmMode }
          ];
          $('psWfPjson').value = JSON.stringify(steps);
        }
        const out = runPipeline(x, y, steps);
        lastPipe = out;
        renderKpis('psWfPKpis', [
          ['Steps Run', String(out.trace.length)],
          ['Points Out', String(out.n)],
          ['Output Range', fmt(out.min, 3) + ' .. ' + fmt(out.max, 3)],
          ['Final Integral', fmt(out.integral, 4)]
        ]);
        $('psWfPSvg').innerHTML = renderPipeSvg(x, y, out);
        $('psWfStatus').textContent = 'Pipeline completed (' + out.trace.map(t => t.step).join(' -> ') + ').';
      }catch(e){ $('psWfStatus').textContent = 'Pipeline notice: ' + e.message; }
    }

    function runAuditUI(){
      const a = runSuiteSelfAudit();
      renderKpis('psWfAKpis', [
        ['Checks Total', String(a.total)],
        ['Checks Passed', String(a.passCount), a.allPassed ? 'ps-wf-pass' : 'ps-wf-fail'],
        ['Health Status', a.allPassed ? 'ALL GREEN' : 'WARNING', a.allPassed ? 'ps-wf-pass' : 'ps-wf-fail']
      ]);
      let tbl = '<table class="ps-wf-tbl"><thead><tr><th>Component / Check</th><th>Status</th></tr></thead><tbody>';
      a.checks.forEach(([nm, ok]) => {
        tbl += '<tr><td>'+esc(nm)+'</td><td class="'+(ok?'ps-wf-pass':'ps-wf-fail')+'">'+(ok?'PASS':'FAIL')+'</td></tr>';
      });
      tbl += '</tbody></table>';
      $('psWfATbl').innerHTML = tbl;
    }

    $('psWfBRun').onclick = runBatchUI;
    $('psWfPRun').onclick = runPipeUI;
    $('psWfAuditRun').onclick = runAuditUI;

    $('psWfCompileRep').onclick = () => {
      const a = runSuiteSelfAudit();
      const lines = [
        '# PlotStudio Pro Master Report',
        'Generated: ' + new Date().toISOString(),
        'Workbook Rows: ' + (window.numRows || 0) + ' | Columns: ' + ((window.columns || []).length),
        'Module Self-Test: ' + a.passCount + '/' + a.total + ' PASS',
        lastBatch ? ('Batch (' + lastBatch.op + '): ' + lastBatch.passCount + '/' + lastBatch.count + ' QC PASS') : 'Batch: not run',
        lastPipe ? ('Pipeline Steps: ' + lastPipe.trace.length + ', Final Integral = ' + fmt(lastPipe.integral, 4)) : 'Pipeline: not run'
      ];
      $('psWfPubOut').textContent = lines.join('\n');
      if(typeof window.psCreateReportSheet === 'function'){
        window.psCreateReportSheet({
          title: 'Master PlotStudio Workflow Report',
          category: 'WORKFLOW PRO',
          html: '<pre style="font:12px Consolas,monospace;margin:0">' + esc(lines.join('\n')) + '</pre>' + (lastBatch ? $('psWfBTbl').innerHTML : '')
        });
      }
      $('psWfStatus').textContent = 'Master Lab Report compiled & saved.';
    };

    $('psWfCopyMd').onclick = () => {
      const txt = $('psWfPubOut').textContent || 'Run Compile Master Lab Report Sheet first.';
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(()=>{});
      $('psWfStatus').textContent = 'Copied summary text (' + txt.length + ' chars).';
    };

    $('psWfToSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(activeTab === 'pipe' && lastPipe){
        H2.addCols([['Pipe_X', lastPipe.x, 'X'], ['Pipe_Y', lastPipe.y]], 'Pipeline processed curve written to worksheet.');
      } else if(lastBatch){
        H2.addCols([
          ['Batch_Curve', lastBatch.results.map(r => r.name), 'none'],
          ['Batch_Metric', lastBatch.results.map(r => r.metricVal)],
          ['Batch_QC', lastBatch.results.map(r => r.qcPass ? 'PASS' : 'FLAG'), 'none']
        ], 'Batch summary written to worksheet.');
      }
    };

    $('psWfReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({
        title: 'Workflow Pro (' + activeTab.toUpperCase() + ')',
        category: 'WORKFLOW PRO',
        html: lastBatch ? $('psWfBTbl').innerHTML : '<p>Run Batch or Audit first.</p>'
      });
      $('psWfStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const isNum = c => c && Array.isArray(c.values) && c.values.some(v => Number.isFinite(parseFloat(v)));
      const opts = cols.map((c,i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const xOpts = '<option value="-1">(row index)</option>' + opts;
      if($('psWfBx')) $('psWfBx').innerHTML = xOpts;
      if($('psWfPx')) $('psWfPx').innerHTML = xOpts;
      if($('psWfPy')) $('psWfPy').innerHTML = opts;
      const xIdx = cols.findIndex(c => c.type === 'X');
      if(xIdx >= 0){ $('psWfBx').value = String(xIdx); $('psWfPx').value = String(xIdx); }
      const yIdx = cols.findIndex(c => c.type !== 'X' && isNum(c));
      if(yIdx >= 0) $('psWfPy').value = String(yIdx);
      $('psWfByCols').innerHTML = cols.map((c,i) => isNum(c) ? '<label><input type="checkbox" value="'+i+'"'+(c.type!=='X'&&c.type!=='none'?' checked':'')+'> '+esc(c.longName || c.name)+'</label>' : '').join('');
      if(!$('psWfPjson').value){
        $('psWfPjson').value = JSON.stringify([
          { type: 'smooth', window: 5 },
          { type: 'baseline', mode: 'linear' },
          { type: 'normalize', mode: '0-1' }
        ]);
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'batch';
    const b = document.querySelector('#psWfTabs .ps-wf-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psWfProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psSurfProBtn') || $('psBiostatProBtn') || $('psMvarProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psWfProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psWfProBtn'; b.className = 'btn';
      b.textContent = 'Batch & Workflow Pro...';
      b.title = 'Open PlotStudio Batch Curve Analyzer, Pipeline Builder & Suite Self-Test';
      b.onclick = () => open({ tab: 'batch' });
      prevBtn.parentElement.appendChild(b);
    }
    const autoDrop = document.querySelector('#menubar .m-item[data-menu="tools"] .m-drop');
    if(autoDrop && !$('mAutoWfPro')){
      const ab = document.createElement('button');
      ab.type = 'button'; ab.id = 'mAutoWfPro';
      ab.textContent = 'Batch Curve & Pipeline Pro...';
      ab.onclick = () => open({ tab: 'batch' });
      autoDrop.appendChild(ab);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psWfProMenuAdded){
      window.__psWfProMenuAdded = true;
      window._psAnalysis.add('Batch Multi-Curve & Pipeline Pro...', () => open({ tab: 'batch' }));
      window._psAnalysis.add('PlotStudio Pro Workbench Diagnostics & Self-Test...', () => open({ tab: 'audit' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 150);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_WORKFLOW_PRO = {
    linearStats, peakMetrics, fftPeakMetric,
    batchAnalyzeCurves, runPipeline, runSuiteSelfAudit,
    open, installHooks
  };
  window.psOriginR2Step10Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v157', 267, 'PlotStudio Round 2 Step 10/10 (Finale): Batch Curve Analyzer, Portable Pipeline JSON Builder, Report Compiler & Workbench Diagnostics');
  }
})();
