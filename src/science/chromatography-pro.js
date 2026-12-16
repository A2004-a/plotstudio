/* ===== PlotStudio Round 4 Step 2/10: Chromatography & Separations Workbench (PS_CHROM_PRO) ===== */
(function(){
  if(window.PS_CHROM_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e6 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 3 : d)).toString()) : '—';

  function invert3(M){
    const A = M.map(r => r.slice());
    const I = [[1,0,0],[0,1,0],[0,0,1]];
    for(let c = 0; c < 3; c++){
      let piv = c;
      for(let r = c + 1; r < 3; r++) if(Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      const t = A[c]; A[c] = A[piv]; A[piv] = t;
      const ti = I[c]; I[c] = I[piv]; I[piv] = ti;
      const pv = A[c][c];
      if(Math.abs(pv) < 1e-16) return null;
      for(let j = 0; j < 3; j++){ A[c][j] /= pv; I[c][j] /= pv; }
      for(let r = 0; r < 3; r++){
        if(r === c) continue;
        const f = A[r][c];
        for(let j = 0; j < 3; j++){ A[r][j] -= f * A[c][j]; I[r][j] -= f * I[c][j]; }
      }
    }
    return I;
  }

  function interpCross(tArr, yArr, idxPeak, targetY, dir){
    let i = idxPeak;
    while(i + dir >= 0 && i + dir < tArr.length){
      const next = i + dir;
      if(yArr[next] <= targetY){
        const y1 = yArr[i], y2 = yArr[next], frac = (targetY - y1) / (y2 - y1 || -1e-12);
        return tArr[i] + Math.max(0, Math.min(1, frac)) * (tArr[next] - tArr[i]);
      }
      if(dir < 0 && next > 0 && yArr[next - 1] > yArr[next] && yArr[next] < yArr[idxPeak] * 0.5 && yArr[next] > targetY){
        // Valley hit before target level
        const slope = (yArr[i] - yArr[next]) / Math.max(1e-9, Math.abs(tArr[i] - tArr[next]));
        return slope > 0 ? tArr[next] - (yArr[next] - targetY) / slope : tArr[next];
      }
      if(dir > 0 && next + 1 < tArr.length && yArr[next + 1] > yArr[next] && yArr[next] < yArr[idxPeak] * 0.5 && yArr[next] > targetY){
        const slope = (yArr[i] - yArr[next]) / Math.max(1e-9, Math.abs(tArr[next] - tArr[i]));
        return slope > 0 ? tArr[next] + (yArr[next] - targetY) / slope : tArr[next];
      }
      i = next;
    }
    return tArr[Math.max(0, Math.min(tArr.length - 1, i))];
  }

  /* ---- 1. CHROMATOGRAM SYSTEM SUITABILITY (N, T_USP, A_s, k', R_s, Area%) ---- */
  function analyzeChromatogramPro(timeArr, sigArr, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < timeArr.length; i++){
      if(Number.isFinite(timeArr[i]) && Number.isFinite(sigArr[i])) pts.push([timeArr[i], sigArr[i]]);
    }
    if(pts.length < 15) throw new Error('Chromatogram needs at least 15 samples.');
    pts.sort((a, b) => a[0] - b[0]);
    const t = pts.map(p => p[0]), yRaw = pts.map(p => p[1]);
    const ySorted = yRaw.slice().sort((a, b) => a - b);
    const baseline = Number.isFinite(Number(opts.baseline)) ? Number(opts.baseline) : ySorted[Math.floor(pts.length * 0.1)];
    const y = yRaw.map(v => Math.max(0, v - baseline));
    const yMax = __psMax(y);
    const prom = (Math.max(0.5, Number(opts.promPct) || 3) / 100) * yMax;
    const t0 = Math.max(0, Number(opts.t0) || 0);
    const colLenMm = Math.max(1, Number(opts.colLenMm) || 150);

    // Local maxima peak detection with valley integration bounds
    const rawPeaks = [];
    for(let i = 1; i < y.length - 1; i++){
      if(y[i] >= prom && y[i] > y[i - 1] && y[i] >= y[i + 1]){
        // Sub-sample parabolic refinement for exact apex tR and height
        const denom = y[i - 1] - 2 * y[i] + y[i + 1];
        const delta = Math.abs(denom) > 1e-12 ? 0.5 * (y[i - 1] - y[i + 1]) / denom : 0;
        const dtAvg = 0.5 * ((t[i] - t[Math.max(0, i - 1)]) + (t[Math.min(t.length - 1, i + 1)] - t[i]));
        const tR = t[i] + Math.max(-0.5, Math.min(0.5, delta)) * dtAvg;
        const hPeak = y[i] - 0.25 * (y[i - 1] - y[i + 1]) * Math.max(-0.5, Math.min(0.5, delta));
        rawPeaks.push({ idx: i, tR, height: Math.max(y[i], hPeak) });
      }
    }
    if(!rawPeaks.length) throw new Error('No chromatographic peaks found above prominence threshold.');

    // Determine integration start/end valleys and compute USP/EP parameters
    const bounds = rawPeaks.map((pk, pi) => {
      let lIdx = 0;
      if(pi > 0){
        lIdx = rawPeaks[pi - 1].idx;
        for(let j = rawPeaks[pi - 1].idx + 1; j < pk.idx; j++) if(y[j] < y[lIdx]) lIdx = j;
      } else {
        for(let j = pk.idx; j > 0; j--) if(y[j] <= pk.height * 0.005){ lIdx = j; break; }
      }
      let rIdx = y.length - 1;
      if(pi < rawPeaks.length - 1){
        rIdx = pk.idx;
        for(let j = pk.idx + 1; j < rawPeaks[pi + 1].idx; j++) if(y[j] < y[rIdx]) rIdx = j;
      } else {
        for(let j = pk.idx; j < y.length; j++) if(y[j] <= pk.height * 0.005){ rIdx = j; break; }
      }
      return [lIdx, rIdx];
    });

    const peaks = rawPeaks.map((pk, pi) => {
      const [lIdx, rIdx] = bounds[pi];
      let area = 0;
      for(let j = lIdx + 1; j <= rIdx; j++) area += 0.5 * (y[j] + y[j - 1]) * (t[j] - t[j - 1]);
      const t50L = interpCross(t, y, pk.idx, 0.50 * pk.height, -1);
      const t50R = interpCross(t, y, pk.idx, 0.50 * pk.height, 1);
      const w50 = Math.max(1e-6, t50R - t50L);

      const t10L = interpCross(t, y, pk.idx, 0.10 * pk.height, -1);
      const t10R = interpCross(t, y, pk.idx, 0.10 * pk.height, 1);
      const asymA = Math.max(1e-6, pk.tR - t10L), asymB = Math.max(1e-6, t10R - pk.tR);
      const asymFactor = asymB / asymA;

      const t05L = interpCross(t, y, pk.idx, 0.05 * pk.height, -1);
      const t05R = interpCross(t, y, pk.idx, 0.05 * pk.height, 1);
      const f05 = Math.max(1e-6, pk.tR - t05L);
      const w05 = Math.max(1e-6, t05R - t05L);
      const uspTailing = w05 / (2 * f05);

      const platesEP = 5.54 * Math.pow(pk.tR / w50, 2);
      const hetpMm = colLenMm / Math.max(1, platesEP);
      const kPrime = t0 > 0 ? Math.max(0, (pk.tR - t0) / t0) : NaN;

      return {
        index: pi + 1, tR: pk.tR, height: pk.height, area, areaPct: 0,
        w50, w05, uspTailing, asymFactor, platesEP, hetpMm, kPrime,
        resolution: NaN, selectivity: NaN,
        t05L, t05R, lTime: t[lIdx], rTime: t[rIdx]
      };
    });

    const totArea = peaks.reduce((s, p) => s + p.area, 0) || 1;
    peaks.forEach((p, i) => {
      p.areaPct = 100 * p.area / totArea;
      if(i > 0){
        const prev = peaks[i - 1];
        p.resolution = 1.18 * (p.tR - prev.tR) / Math.max(1e-6, p.w50 + prev.w50);
        if(Number.isFinite(p.kPrime) && Number.isFinite(prev.kPrime) && prev.kPrime > 1e-6){
          p.selectivity = p.kPrime / prev.kPrime;
        }
      }
    });

    return { n: pts.length, t, y, baseline, t0, colLenMm, totalArea: totArea, peaks };
  }

  /* ---- 2. VAN DEEMTER EQUATION: H = A + B/u + C*u ---- */
  function vanDeemterPro(uVec, hVec){
    const pts = [];
    for(let i = 0; i < uVec.length; i++){
      if(uVec[i] > 0 && Number.isFinite(hVec[i])) pts.push([uVec[i], hVec[i]]);
    }
    const n = pts.length;
    if(n < 4) throw new Error('Van Deemter fit needs at least 4 (u, H) points.');
    const u = pts.map(p => p[0]), H = pts.map(p => p[1]);
    const X = u.map(ui => [1, 1 / ui, ui]);
    const XtX = [[0,0,0],[0,0,0],[0,0,0]], Xty = [0,0,0];
    for(let i = 0; i < n; i++){
      for(let a = 0; a < 3; a++){
        Xty[a] += X[i][a] * H[i];
        for(let b = 0; b < 3; b++) XtX[a][b] += X[i][a] * X[i][b];
      }
    }
    const inv = invert3(XtX);
    if(!inv) throw new Error('Singular Van Deemter velocity matrix.');
    const beta = [0,1,2].map(a => inv[a][0]*Xty[0] + inv[a][1]*Xty[1] + inv[a][2]*Xty[2]);
    const A = beta[0], B = beta[1], C = beta[2];
    const hPred = u.map(ui => A + B / ui + C * ui);
    const hm = H.reduce((a, b) => a + b, 0) / n;
    const sse = H.reduce((s, v, i) => s + Math.pow(v - hPred[i], 2), 0);
    const sst = H.reduce((s, v) => s + Math.pow(v - hm, 2), 0);
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 1;
    const rmse = Math.sqrt(sse / Math.max(1, n - 3));
    const uOpt = (B > 0 && C > 0) ? Math.sqrt(B / C) : NaN;
    const hMin = Number.isFinite(uOpt) ? A + 2 * Math.sqrt(B * C) : __psMin(hPred);
    return { n, u, H, A, B, C, uOpt, hMin, r2, rmse, predict: ui => A + B / ui + C * ui };
  }

  /* ---- 3. KOVATS RETENTION INDEX (ISOTHERMAL LOG & LINEAR VAN DEN DOOL-KRATZ) ---- */
  function kovatsIndexPro(tSample, alkaneTable, opts){
    opts = opts || {};
    const t0 = Math.max(0, Number(opts.t0) || 0);
    const mode = opts.mode || 'isothermal'; // isothermal | linear
    const ref = alkaneTable.slice().filter(r => Number.isFinite(r.carbon) && Number.isFinite(r.tR)).sort((a, b) => a.tR - b.tR);
    if(ref.length < 2) throw new Error('Provide at least 2 n-alkane standards (carbon number & tR).');

    let idx = -1;
    for(let i = 0; i < ref.length - 1; i++){
      if(tSample >= ref[i].tR && tSample <= ref[i + 1].tR){ idx = i; break; }
    }
    if(idx < 0) idx = tSample < ref[0].tR ? 0 : ref.length - 2;
    const lo = ref[idx], hi = ref[idx + 1];
    let ri;
    if(mode === 'linear'){
      ri = 100 * (lo.carbon + (hi.carbon - lo.carbon) * (tSample - lo.tR) / Math.max(1e-12, hi.tR - lo.tR));
    } else {
      const tpS = tSample - t0, tpL = lo.tR - t0, tpH = hi.tR - t0;
      if(tpS <= 0 || tpL <= 0 || tpH <= 0) throw new Error('Adjusted retention times (tR - t0) must be positive for Kovats log formula.');
      ri = 100 * (lo.carbon + (hi.carbon - lo.carbon) * (Math.log10(tpS) - Math.log10(tpL)) / Math.max(1e-12, Math.log10(tpH) - Math.log10(tpL)));
    }
    return { tSample, t0, mode, carbonLow: lo.carbon, carbonHigh: hi.carbon, retentionIndex: ri };
  }

  /* ---- SVG Renderers ---- */
  function chmPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', sub: '#94a3b8', frame: '#475569', trace: '#22d3ee', fit: '#f87171', dot: '#34d399', vdDot: '#38bdf8' }
      : { bg: '#ffffff', ink: '#334155', sub: '#94a3b8', frame: '#334155', trace: '#0e7490', fit: '#dc2626', dot: '#059669', vdDot: '#0e7490' };
  }
  function svgWrap(w, h, inner){
    const p = chmPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderChromSvg(ch){
    const p0 = chmPal(), W = 450, H = 250, pad = { l: 46, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = ch.t[0], xHi = ch.t[ch.t.length - 1], yHi = __psMax(ch.y) * 1.12;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - v / Math.max(1e-9, yHi));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p0.frame+'"/>';
    if(ch.t0 > xLo && ch.t0 < xHi) out += '<line x1="'+px(ch.t0).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(ch.t0).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p0.sub+'" stroke-dasharray="3,2"/>';
    out += '<polyline fill="none" stroke="'+p0.trace+'" stroke-width="1.8" points="'+ch.t.map((tv, i) => px(tv).toFixed(1)+','+py(ch.y[i]).toFixed(1)).join(' ')+'"/>';
    ch.peaks.forEach(p => {
      out += '<line x1="'+px(p.t05L).toFixed(1)+'" y1="'+py(0.05*p.height).toFixed(1)+'" x2="'+px(p.t05R).toFixed(1)+'" y2="'+py(0.05*p.height).toFixed(1)+'" stroke="'+p0.fit+'" stroke-width="1.4"/>';
      out += '<circle cx="'+px(p.tR).toFixed(1)+'" cy="'+py(p.height).toFixed(1)+'" r="3.8" fill="'+p0.dot+'"/>';
      out += '<text x="'+px(p.tR).toFixed(1)+'" y="'+Math.max(pad.t+11, py(p.height)-5).toFixed(1)+'" font-size="9" text-anchor="middle" fill="'+p0.ink+'">P'+p.index+'</text>';
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p0.ink+'">Chromatogram ('+ch.peaks.length+' peaks, T_avg='+fmt(ch.peaks.reduce((s,p)=>s+p.uspTailing,0)/ch.peaks.length,2)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderVdSvg(vd){
    const p0 = chmPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = __psMin(vd.u) * 0.85, xHi = __psMax(vd.u) * 1.1;
    const gridU = Array.from({ length: 50 }, (_, i) => xLo + (i / 49) * (xHi - xLo));
    const curveH = gridU.map(u => vd.predict(u));
    const yLo = Math.min(0, __psMin(vd.H), __psMin(curveH)), yHi = Math.max(__psMax(vd.H), __psMax(curveH)) * 1.12;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p0.frame+'"/>';
    out += '<polyline fill="none" stroke="'+p0.fit+'" stroke-width="2" points="'+gridU.map((u, i) => px(u).toFixed(1)+','+py(curveH[i]).toFixed(1)).join(' ')+'"/>';
    vd.u.forEach((u, i) => out += '<circle cx="'+px(u).toFixed(1)+'" cy="'+py(vd.H[i]).toFixed(1)+'" r="4" fill="'+p0.vdDot+'"/>');
    if(Number.isFinite(vd.uOpt) && vd.uOpt >= xLo && vd.uOpt <= xHi){
      out += '<line x1="'+px(vd.uOpt).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(vd.uOpt).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p0.dot+'" stroke-dasharray="4,3"/>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p0.ink+'">Van Deemter (u_opt='+fmt(vd.uOpt,3)+', H_min='+fmt(vd.hMin,4)+', R2='+vd.r2.toFixed(4)+')</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'sys', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psChromProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psChromProBack';
    d.innerHTML =
      '<div id="psChromProBox" role="dialog" aria-label="PlotStudio Chromatography & Separations Pro">' +
        '<div id="psChmHead"><span>PlotStudio Chromatography &amp; Separations Pro <span class="ps-chm-badge">USP/EP Plates N · Tailing T · Asymmetry As · Resolution Rs · Van Deemter · Kovats</span></span><button id="psChmClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psChmTabs">' +
          '<button class="ps-chm-tab active" data-tab="sys" type="button">Chromatogram System Suitability</button>' +
          '<button class="ps-chm-tab" data-tab="vd" type="button">Van Deemter H(u) Optimizer</button>' +
          '<button class="ps-chm-tab" data-tab="kov" type="button">Kovats Retention Index</button>' +
        '</div>' +
        '<div id="psChmBody">' +
          '<div class="ps-chm-pane active" data-pane="sys">' +
            '<div class="ps-chm-card"><div class="ps-chm-grid">' +
              '<div class="ps-chm-fld"><label>Retention Time t</label><select id="psChmTCol"></select></div>' +
              '<div class="ps-chm-fld"><label>Detector Signal Y</label><select id="psChmYCol"></select></div>' +
              '<div class="ps-chm-fld"><label>Void Time t0</label><input id="psChmT0" type="number" min="0" step="0.1" value="1.0"></div>' +
              '<div class="ps-chm-fld"><label>Column Length (mm)</label><input id="psChmLen" type="number" min="1" value="150"></div>' +
              '<div class="ps-chm-fld"><label>Prominence (%)</label><input id="psChmProm" type="number" min="0.5" max="50" step="0.5" value="3"></div>' +
              '<div class="ps-chm-fld"><button id="psChmSysRun" type="button" class="btn primary" style="height:27px">Analyze Peaks</button></div>' +
            '</div></div>' +
            '<div id="psChmSysKpis" class="ps-chm-kpis"></div>' +
            '<div class="ps-chm-split"><div id="psChmSysTbl" class="ps-chm-tbl-wrap"></div><div id="psChmSysSvg" class="ps-chm-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-chm-pane" data-pane="vd">' +
            '<div class="ps-chm-card"><div class="ps-chm-grid">' +
              '<div class="ps-chm-fld"><label>Velocity u Column</label><select id="psChmVdU"></select></div>' +
              '<div class="ps-chm-fld"><label>Plate Height H Column</label><select id="psChmVdH"></select></div>' +
              '<div class="ps-chm-fld"><button id="psChmVdRun" type="button" class="btn primary" style="height:27px">Fit Van Deemter</button></div>' +
            '</div></div>' +
            '<div id="psChmVdKpis" class="ps-chm-kpis"></div>' +
            '<div class="ps-chm-split"><div id="psChmVdTbl" class="ps-chm-tbl-wrap"></div><div id="psChmVdSvg" class="ps-chm-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-chm-pane" data-pane="kov">' +
            '<div class="ps-chm-card"><div class="ps-chm-grid">' +
              '<div class="ps-chm-fld"><label>Alkane C-Num Col</label><select id="psChmKvC"></select></div>' +
              '<div class="ps-chm-fld"><label>Alkane tR Col</label><select id="psChmKvT"></select></div>' +
              '<div class="ps-chm-fld"><label>Analyte tR (comma)</label><input id="psChmKvSamp" type="text" value="5.2, 7.8"></div>' +
              '<div class="ps-chm-fld"><label>Void Time t0</label><input id="psChmKvT0" type="number" min="0" step="0.1" value="1.0"></div>' +
              '<div class="ps-chm-fld"><label>Mode</label><select id="psChmKvMode"><option value="isothermal" selected>Isothermal Log (Kovats)</option><option value="linear">Temp Programmed (LRI)</option></select></div>' +
              '<div class="ps-chm-fld"><button id="psChmKvRun" type="button" class="btn primary" style="height:27px">Compute RI</button></div>' +
            '</div></div>' +
            '<div id="psChmKvTbl" class="ps-chm-tbl-wrap"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psChmFoot">' +
          '<span id="psChmStatus" class="ps-chm-status">Ready — select chromatogram columns or Van Deemter velocity/height series.</span>' +
          '<button id="psChmReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psChmClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psChmTabs .ps-chm-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psChmTabs .ps-chm-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psChmBody .ps-chm-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getPairs = (xi, yi) => {
      const cols = window.columns || [], nr = window.numRows || 0;
      const x = [], y = [];
      for(let r = 0; r < nr; r++){
        if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue;
        const a = parseFloat(cols[xi].values[r]), b = parseFloat(cols[yi].values[r]);
        if(Number.isFinite(a) && Number.isFinite(b)){ x.push(a); y.push(b); }
      }
      return { x, y };
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-chm-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psChmSysRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChmTCol').value), Number($('psChmYCol').value));
        const ch = analyzeChromatogramPro(p.x, p.y, { t0: $('psChmT0').value, colLenMm: $('psChmLen').value, promPct: $('psChmProm').value });
        const maxN = __psMax(ch.peaks.map(pk => pk.platesEP));
        const minRs = ch.peaks.filter(pk => Number.isFinite(pk.resolution)).reduce((m, pk) => Math.min(m, pk.resolution), Infinity);
        renderKpis('psChmSysKpis', [
          ['Peaks Found', String(ch.peaks.length), 'ps-chm-ok'],
          ['Max Plates N', Math.round(maxN).toLocaleString()],
          ['Min Resolution Rs', Number.isFinite(minRs) ? fmt(minRs, 2) : '—', Number.isFinite(minRs) && minRs < 1.5 ? 'ps-chm-warn' : 'ps-chm-ok'],
          ['Total Area', fmt(ch.totalArea, 2)]
        ]);
        let tbl = '<table class="ps-chm-tbl"><thead><tr><th>Peak</th><th>tR</th><th>Area%</th><th>k\'</th><th>Plates N</th><th>T_USP</th><th>As</th><th>Rs</th></tr></thead><tbody>';
        ch.peaks.forEach(pk => tbl += '<tr><td>#'+pk.index+'</td><td>'+fmt(pk.tR,2)+'</td><td>'+pk.areaPct.toFixed(1)+'%</td><td>'+fmt(pk.kPrime,2)+'</td><td>'+Math.round(pk.platesEP)+'</td><td>'+fmt(pk.uspTailing,2)+'</td><td>'+fmt(pk.asymFactor,2)+'</td><td>'+fmt(pk.resolution,2)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psChmSysTbl').innerHTML = tbl;
        $('psChmSysSvg').innerHTML = renderChromSvg(ch);
        $('psChmStatus').textContent = 'Analyzed ' + ch.peaks.length + ' chromatographic peaks (Max N=' + Math.round(maxN) + ').';
      }catch(e){ $('psChmStatus').textContent = 'Chromatography notice: ' + e.message; }
    };

    $('psChmVdRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChmVdU').value), Number($('psChmVdH').value));
        const vd = vanDeemterPro(p.x, p.y);
        renderKpis('psChmVdKpis', [
          ['Opt Velocity u_opt', fmt(vd.uOpt, 4), 'ps-chm-ok'],
          ['Min Plate H_min', fmt(vd.hMin, 5)],
          ['Eddy (A) / Long (B)', fmt(vd.A, 4) + ' / ' + fmt(vd.B, 4)],
          ['Mass Trans (C) / R^2', fmt(vd.C, 5) + ' / ' + vd.r2.toFixed(4)]
        ]);
        lastResHtml = '<table class="ps-chm-tbl"><thead><tr><th>Van Deemter Param</th><th>Estimate</th></tr></thead><tbody>' +
          '<tr><td>Eddy Diffusion A</td><td>'+fmt(vd.A,5)+'</td></tr>' +
          '<tr><td>Longitudinal Diffusion B</td><td>'+fmt(vd.B,5)+'</td></tr>' +
          '<tr><td>Mass Transfer C</td><td>'+fmt(vd.C,6)+'</td></tr>' +
          '<tr><td>Optimum u_opt = sqrt(B/C)</td><td>'+fmt(vd.uOpt,4)+'</td></tr>' +
          '<tr><td>H_min / R^2</td><td>'+fmt(vd.hMin,5)+' / '+vd.r2.toFixed(5)+'</td></tr></tbody></table>';
        $('psChmVdTbl').innerHTML = lastResHtml;
        $('psChmVdSvg').innerHTML = renderVdSvg(vd);
        $('psChmStatus').textContent = 'Van Deemter fit: u_opt=' + fmt(vd.uOpt, 3) + ', H_min=' + fmt(vd.hMin, 4) + '.';
      }catch(e){ $('psChmStatus').textContent = 'Van Deemter notice: ' + e.message; }
    };

    $('psChmKvRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChmKvC').value), Number($('psChmKvT').value));
        const table = p.x.map((c, i) => ({ carbon: c, tR: p.y[i] }));
        const samps = ($('psChmKvSamp').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        const t0 = Number($('psChmKvT0').value) || 0, mode = $('psChmKvMode').value;
        let tbl = '<table class="ps-chm-tbl"><thead><tr><th>Analyte tR</th><th>Bracket C_n .. C_{n+1}</th><th>Mode</th><th>Retention Index RI</th></tr></thead><tbody>';
        samps.forEach(ts => {
          const kv = kovatsIndexPro(ts, table, { t0, mode });
          tbl += '<tr><td>'+fmt(ts,3)+'</td><td>C'+kv.carbonLow+'..C'+kv.carbonHigh+'</td><td>'+esc(mode)+'</td><td class="ps-chm-ok">'+kv.retentionIndex.toFixed(1)+'</td></tr>';
        });
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psChmKvTbl').innerHTML = tbl;
        $('psChmStatus').textContent = 'Computed ' + samps.length + ' Kovats Retention Index value(s).';
      }catch(e){ $('psChmStatus').textContent = 'Kovats notice: ' + e.message; }
    };

    $('psChmReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Chromatography Pro (' + activeTab.toUpperCase() + ')', category: 'CHROMATOGRAPHY', html: lastResHtml || '<p>Run chromatography analysis first.</p>' });
      $('psChmStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      [['psChmTCol',0],['psChmYCol',1],['psChmVdU',0],['psChmVdH',1],['psChmKvC',0],['psChmKvT',1]].forEach(([id, def]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(def, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'sys';
    const b = document.querySelector('#psChmTabs .ps-chm-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psChromProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psDoeRsmBtn') || $('psLabPolishBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psChromProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psChromProBtn'; b.className = 'btn';
      b.textContent = 'Chromatography Pro...';
      b.title = 'USP/EP Theoretical Plates, Tailing T, Asymmetry As, Resolution Rs, Van Deemter & Kovats Index';
      b.onclick = () => open({ tab: 'sys' });
      prevBtn.parentElement.appendChild(b);
    }
    const fitDrop = $('mAnFitSub_drop');
    if(fitDrop && !$('mAnChromPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnChromPro';
      mb.textContent = 'Chromatography (USP Plates / Tailing / Van Deemter)...';
      mb.onclick = () => open({ tab: 'sys' });
      fitDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psChromMenuAdded){
      window.__psChromMenuAdded = true;
      window._psAnalysis.add('Chromatography (USP Plates, Tailing, Rs, Van Deemter)...', () => open({ tab: 'sys' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_CHROM_PRO = {
    analyzeChromatogramPro, vanDeemterPro, kovatsIndexPro,
    open, installHooks
  };
  window.psOriginR4Step02Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v169', 279, 'PlotStudio Round 4 Step 2/10: Chromatography Pro — USP/EP Plates N, Tailing T, Asymmetry As, Resolution Rs, Van Deemter & Kovats RI');
  }
})();
