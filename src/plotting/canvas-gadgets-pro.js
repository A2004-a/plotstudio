/* ===== PlotStudio Round 3 Step 1/10: Canvas ROI Gadgets & Live Dual-Curve Crosshair Pro (PS_GADGETS_PRO) ===== */
(function(){
  if(window.PS_GADGETS_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Pure Math Engines for Canvas Gadgets ---- */
  function quickFitLinear(pts){
    const n = pts.length;
    if(n < 2) return { ok: false, reason: 'Need >= 2 points in ROI' };
    let mx = 0, my = 0;
    for(const p of pts){ mx += p.x; my += p.y; }
    mx /= n; my /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for(const p of pts){ const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = my - slope * mx;
    let sse = 0;
    for(const p of pts){ const e = p.y - (intercept + slope * p.x); sse += e * e; }
    const rmse = Math.sqrt(sse / Math.max(1, n - 2));
    const seSlope = (sxx > 0 && n > 2) ? rmse / Math.sqrt(sxx) : NaN;
    const r2 = syy > 0 ? Math.max(0, 1 - sse / syy) : 1;
    const xLo = pts[0].x, xHi = pts[n - 1].x;
    return {
      ok: true, model: 'linear', n, slope, seSlope, intercept, r2, rmse,
      curvePts: [{ x: xLo, y: intercept + slope * xLo }, { x: xHi, y: intercept + slope * xHi }]
    };
  }

  function quickFitGaussian(pts){
    const n = pts.length;
    if(n < 4) return { ok: false, reason: 'Need >= 4 points in ROI for Gaussian' };
    let y0 = typeof __psMin === 'function' ? __psMin(pts.map(p => p.y)) : pts.reduce((m, p) => Math.min(m, p.y), Infinity);
    let iMax = 0, yMax = -Infinity;
    pts.forEach((p, i) => { if(p.y > yMax){ yMax = p.y; iMax = i; } });
    const amp0 = Math.max(1e-6, yMax - y0), xc0 = pts[iMax].x;
    // Half-height width estimate
    const halfH = y0 + 0.5 * amp0;
    let xl = pts[0].x, xr = pts[n - 1].x;
    for(let i = iMax; i > 0; i--) if(pts[i - 1].y <= halfH && pts[i].y >= halfH){ xl = pts[i].x; break; }
    for(let i = iMax; i < n - 1; i++) if(pts[i].y >= halfH && pts[i + 1].y <= halfH){ xr = pts[i].x; break; }
    const span = pts[n - 1].x - pts[0].x || 1;
    let sig0 = Math.max(span * 0.04, Math.min(span * 0.6, Math.abs(xr - xl) / 2.35482 || span * 0.15));

    // Damped Levenberg-Marquardt (4 params: [y0, A, xc, sig])
    let p = [y0, amp0, xc0, sig0], lam = 1e-2;
    const evalY = (par, x) => par[0] + par[1] * Math.exp(-0.5 * Math.pow((x - par[2]) / Math.max(1e-9, par[3]), 2));
    const calcSse = par => pts.reduce((s, q) => { const d = q.y - evalY(par, q.x); return s + d * d; }, 0);
    let sse = calcSse(p);
    for(let it = 0; it < 35; it++){
      const H = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], g = [0,0,0,0];
      for(const q of pts){
        const sg = Math.max(1e-9, p[3]), u = (q.x - p[2]) / sg, ex = Math.exp(-0.5 * u * u);
        const res = q.y - (p[0] + p[1] * ex);
        const J = [1, ex, p[1] * ex * u / sg, p[1] * ex * u * u / sg];
        for(let a = 0; a < 4; a++){
          g[a] += J[a] * res;
          for(let b = a; b < 4; b++){ const v = J[a] * J[b]; H[a][b] += v; if(b !== a) H[b][a] += v; }
        }
      }
      for(let a = 0; a < 4; a++) H[a][a] += lam * Math.max(1e-6, H[a][a]) + 1e-8;
      const step = solve4x4(H, g);
      if(!step) break;
      const cand = p.map((v, i) => v + step[i]);
      cand[3] = Math.max(1e-6, Math.abs(cand[3]));
      const cSse = calcSse(cand);
      if(cSse < sse){
        const rel = Math.abs(sse - cSse) / (sse + 1e-12);
        p = cand; sse = cSse; lam *= 0.4;
        if(rel < 1e-8) break;
      } else { lam *= 5; }
    }
    const ym = pts.reduce((s, q) => s + q.y, 0) / n;
    const sst = pts.reduce((s, q) => s + (q.y - ym) * (q.y - ym), 0);
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 1;
    const fwhm = 2.354820045 * p[3];
    const area = p[1] * p[3] * Math.sqrt(2 * Math.PI);
    const xLo = pts[0].x, xHi = pts[n - 1].x, M = 64;
    const curvePts = Array.from({length: M}, (_, i) => {
      const x = xLo + (i / (M - 1)) * (xHi - xLo);
      return { x, y: evalY(p, x) };
    });
    return {
      ok: true, model: 'gaussian', n,
      y0: p[0], amp: p[1], xc: p[2], sigma: p[3], fwhm, area, r2,
      rmse: Math.sqrt(sse / Math.max(1, n - 4)),
      curvePts
    };
  }

  function solve4x4(A, b){
    const M = A.map((r, i) => r.slice().concat([b[i]]));
    for(let col = 0; col < 4; col++){
      let piv = col, best = Math.abs(M[col][col]);
      for(let r = col + 1; r < 4; r++) if(Math.abs(M[r][col]) > best){ best = Math.abs(M[r][col]); piv = r; }
      if(best < 1e-14) return null;
      if(piv !== col){ const t = M[col]; M[col] = M[piv]; M[piv] = t; }
      const inv = 1 / M[col][col];
      for(let j = col; j <= 4; j++) M[col][j] *= inv;
      for(let r = 0; r < 4; r++){
        if(r === col) continue;
        const f = M[r][col];
        for(let j = col; j <= 4; j++) M[r][j] -= f * M[col][j];
      }
    }
    return [M[0][4], M[1][4], M[2][4], M[3][4]];
  }

  function quickIntegrate(pts, baseMode){
    const n = pts.length;
    if(n < 2) return { ok: false, reason: 'Need >= 2 points in ROI' };
    const sorted = pts.slice().sort((a, b) => a.x - b.x);
    const x0 = sorted[0].x, x1 = sorted[n - 1].x, span = (x1 - x0) || 1;
    const baseY = sorted.map((p, i) => {
      if(baseMode === 'zero') return 0;
      if(baseMode === 'min') return typeof __psMin === 'function' ? __psMin(sorted.map(q => q.y)) : sorted.reduce((m, q) => Math.min(m, q.y), Infinity);
      return sorted[0].y + (sorted[n - 1].y - sorted[0].y) * ((p.x - x0) / span);
    });
    const yNet = sorted.map((p, i) => p.y - baseY[i]);
    let netArea = 0, rawArea = 0, numX = 0, peakIdx = 0, peakH = -Infinity;
    for(let i = 0; i < n; i++){
      if(yNet[i] > peakH){ peakH = yNet[i]; peakIdx = i; }
      if(i > 0){
        const dx = sorted[i].x - sorted[i - 1].x;
        rawArea += 0.5 * (sorted[i - 1].y + sorted[i].y) * dx;
        const seg = 0.5 * (yNet[i - 1] + yNet[i]) * dx;
        netArea += seg;
        numX += 0.5 * (sorted[i - 1].x + sorted[i].x) * seg;
      }
    }
    const halfH = 0.5 * peakH;
    let xl = sorted[0].x, xr = sorted[n - 1].x;
    for(let i = peakIdx; i > 0; i--){
      if(yNet[i - 1] <= halfH && yNet[i] >= halfH){
        const f = (halfH - yNet[i - 1]) / Math.max(1e-12, yNet[i] - yNet[i - 1]);
        xl = sorted[i - 1].x + f * (sorted[i].x - sorted[i - 1].x);
        break;
      }
    }
    for(let i = peakIdx; i < n - 1; i++){
      if(yNet[i] >= halfH && yNet[i + 1] <= halfH){
        const f = (yNet[i] - halfH) / Math.max(1e-12, yNet[i] - yNet[i + 1]);
        xr = sorted[i].x + f * (sorted[i + 1].x - sorted[i].x);
        break;
      }
    }
    const ys = sorted.map(p => p.y);
    const mean = ys.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(ys.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1)) : 0;
    return {
      ok: true, n, baseMode,
      sorted, baseY, yNet,
      rawArea, netArea,
      centroidX: Math.abs(netArea) > 1e-12 ? numX / netArea : sorted[peakIdx].x,
      apexX: sorted[peakIdx].x, apexY: sorted[peakIdx].y, peakHeight: peakH,
      fwhm: Math.max(0, xr - xl),
      mean, sd, minY: (typeof __psMin === 'function' ? __psMin(ys) : Math.min.apply(null, ys)), maxY: (typeof __psMax === 'function' ? __psMax(ys) : Math.max.apply(null, ys))
    };
  }

  function stepRiseTime(pts){
    const n = pts.length;
    if(n < 4) return { ok: false, reason: 'Need >= 4 points in ROI' };
    const sorted = pts.slice().sort((a, b) => a.x - b.x);
    const qEdge = Math.max(1, Math.floor(n * 0.12));
    const yStart = sorted.slice(0, qEdge).reduce((s, p) => s + p.y, 0) / qEdge;
    const yEnd = sorted.slice(-qEdge).reduce((s, p) => s + p.y, 0) / qEdge;
    const stepH = yEnd - yStart;
    if(Math.abs(stepH) < 1e-12) return { ok: false, reason: 'Flat region (no step change)' };
    const rising = stepH > 0;
    const y10 = yStart + 0.1 * stepH, y50 = yStart + 0.5 * stepH, y90 = yStart + 0.9 * stepH;
    const findCross = lvl => {
      for(let i = 1; i < n; i++){
        const a = sorted[i - 1].y, b = sorted[i].y;
        const hit = rising ? (a <= lvl && b >= lvl) : (a >= lvl && b <= lvl);
        if(hit){
          const f = (lvl - a) / Math.max(1e-12, Math.abs(b - a)) * Math.sign(b - a);
          return sorted[i - 1].x + Math.max(0, Math.min(1, Math.abs((lvl - a) / (b - a)))) * (sorted[i].x - sorted[i - 1].x);
        }
      }
      return NaN;
    };
    const t10 = findCross(y10), t50 = findCross(y50), t90 = findCross(y90);
    const riseTime = (Number.isFinite(t10) && Number.isFinite(t90)) ? Math.abs(t90 - t10) : NaN;
    const slewRate = (Number.isFinite(riseTime) && riseTime > 0) ? (0.8 * Math.abs(stepH)) / riseTime : NaN;
    return { ok: true, n, rising, yStart, yEnd, stepH, y10, y50, y90, t10, t50, t90, riseTime, slewRate };
  }

  function rawDatasetArr(ds){ return (ds && (ds._psOrigStack || ds._psOrigScale || ds._psOrig || ds.data)) || []; }
  function trFwd(c, axKey, val){ const tr = c && c._psTransforms && c._psTransforms[axKey]; return (tr && tr.needsCustomTransform && typeof tr.fwd === 'function') ? tr.fwd(val) : val; }
  function trInv(c, axKey, val){ const tr = c && c._psTransforms && c._psTransforms[axKey]; return (tr && tr.needsCustomTransform && typeof tr.inv === 'function') ? tr.inv(val) : val; }
  function resolveSeriesYScale(c, sIdx){ const ds = c && c.data && c.data.datasets && c.data.datasets[sIdx]; const yKey = (ds && ds.yAxisID && c.scales && c.scales[ds.yAxisID]) ? ds.yAxisID : 'y'; return { yKey, ys: c && c.scales ? c.scales[yKey] : null }; }

  function evalCrosshairAtX(datasets, xVal){
    const rows = [];
    for(let si = 0; si < datasets.length; si++){
      const ds = datasets[si];
      if(!ds || !Array.isArray(rawDatasetArr(ds)) || !rawDatasetArr(ds).length) continue;
      const pts = [];
      for(let i = 0; i < rawDatasetArr(ds).length; i++){
        const d = rawDatasetArr(ds)[i]; if(d === null || d === undefined) continue;
        const px = typeof d === 'number' ? i : Number(d && d.x);
        const py = typeof d === 'number' ? d : Number(d && d.y);
        if(Number.isFinite(px) && Number.isFinite(py)) pts.push({ x: px, y: py });
      }
      if(!pts.length) continue;
      pts.sort((a, b) => a.x - b.x);
      if(xVal < pts[0].x || xVal > pts[pts.length - 1].x) continue;
      let yInterp = pts[0].y, slope = 0;
      for(let i = 1; i < pts.length; i++){
        if(pts[i].x >= xVal){
          const dx = pts[i].x - pts[i - 1].x;
          const t = dx > 0 ? (xVal - pts[i - 1].x) / dx : 0;
          yInterp = pts[i - 1].y + t * (pts[i].y - pts[i - 1].y);
          slope = dx > 0 ? (pts[i].y - pts[i - 1].y) / dx : 0;
          break;
        }
      }
      rows.push({ seriesIdx: si, yAxisID: (ds.yAxisID || 'y'), label: ds.label || ('Series ' + (si + 1)), color: ds.borderColor || '#2563eb', x: xVal, y: yInterp, slope });
    }
    return { x: xVal, rows, deltaY: rows.length >= 2 ? (rows[1].y - rows[0].y) : NaN };
  }

  /* ---- Live State + Chart.js Canvas Overlay Plugin ---- */
  const state = {
    open: false,
    mode: 'fit_lin', // fit_lin | fit_gauss | int_lin | int_zero | cursor | step
    seriesIdx: 0,
    xMin: 0,
    xMax: 1,
    cursorX: 0.5,
    cursorLocked: false,
    dragging: null, // 'left' | 'right' | 'move' | 'cursor'
    dragOffset: 0,
    lastResult: null
  };

  function getSeriesPoints(c, sIdx){
    if(!c || !c.data || !c.data.datasets) return [];
    const ds = c.data.datasets[sIdx] || c.data.datasets[0];
    if(!ds || !Array.isArray(rawDatasetArr(ds))) return [];
    const pts = [];
    for(let i = 0; i < rawDatasetArr(ds).length; i++){
      const d = rawDatasetArr(ds)[i]; if(d === null || d === undefined) continue;
      const x = typeof d === 'number' ? i : Number(d && d.x);
      const y = typeof d === 'number' ? d : Number(d && d.y);
      if(Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y });
    }
    return pts.sort((a, b) => a.x - b.x);
  }

  function initDefaultRoi(){
    const c = window.chart;
    if(!c || !c.scales || !c.scales.x) return;
    const xs = c.scales.x;
    const _rawMin = trInv(c, 'x', xs.min), _rawMax = trInv(c, 'x', xs.max);
    const lo = Number.isFinite(_rawMin) ? _rawMin : (Number.isFinite(xs.min) ? xs.min : 0), hi = Number.isFinite(_rawMax) ? _rawMax : (Number.isFinite(xs.max) ? xs.max : 10);
    const span = hi - lo || 1;
    state.xMin = lo + 0.2 * span;
    state.xMax = lo + 0.8 * span;
    state.cursorX = lo + 0.5 * span;
    syncInputsFromState();
  }

  function computeActiveGadget(){
    const c = window.chart;
    if(!c || !c.data || !c.data.datasets) return null;
    if(state.mode === 'cursor'){
      const cr = evalCrosshairAtX(c.data.datasets, state.cursorX);
      state.lastResult = { type: 'cursor', data: cr };
      return state.lastResult;
    }
    const ptsAll = getSeriesPoints(c, state.seriesIdx);
    const lo = Math.min(state.xMin, state.xMax), hi = Math.max(state.xMin, state.xMax);
    const pts = ptsAll.filter(p => p.x >= lo && p.x <= hi);
    let res = null;
    if(state.mode === 'fit_lin') res = { type: 'fit_lin', data: quickFitLinear(pts) };
    else if(state.mode === 'fit_gauss') res = { type: 'fit_gauss', data: quickFitGaussian(pts) };
    else if(state.mode === 'int_lin') res = { type: 'int', data: quickIntegrate(pts, 'linear') };
    else if(state.mode === 'int_zero') res = { type: 'int', data: quickIntegrate(pts, 'zero') };
    else if(state.mode === 'step') res = { type: 'step', data: stepRiseTime(pts) };
    state.lastResult = res;
    return res;
  }

  if(window.Chart && typeof window.Chart.register === 'function'){
    window.Chart.register({
      id: 'psOriginGadgets',
      afterDatasetsDraw(c){
        if(!state.open || !c || !c.canvas || c.canvas.id !== 'mainChart') return;
        const { yKey, ys } = resolveSeriesYScale(c, state.seriesIdx);
        const xs = c.scales.x, ca = c.chartArea;
        const pxForX = raw => xs.getPixelForValue(trFwd(c, 'x', raw));
        const pyForY = (raw, k, s) => s.getPixelForValue(trFwd(c, k, raw));
        if(!xs || !ys || !ca) return;
        const ctx = c.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top);
        ctx.clip();

        const res = computeActiveGadget();
        if(state.mode === 'cursor'){
          const cx = pxForX(state.cursorX);
          ctx.strokeStyle = state.cursorLocked ? '#dc2626' : '#0f766e';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(cx, ca.top); ctx.lineTo(cx, ca.bottom); ctx.stroke();
          ctx.setLineDash([]);
          if(res && res.data && res.data.rows){
            res.data.rows.forEach(rw => {
              const rKey = (rw.yAxisID && c.scales[rw.yAxisID]) ? rw.yAxisID : 'y';
              const rScale = c.scales[rKey] || ys;
              const py = pyForY(rw.y, rKey, rScale);
              if(!Number.isFinite(py)) return;
              ctx.fillStyle = rw.color || '#2563eb';
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.6;
              ctx.beginPath(); ctx.arc(cx, py, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            });
          }
          ctx.restore();
          renderHudReadout();
          return;
        }

        // Draw ROI translucent window & boundary drag handles
        const pL = pxForX(Math.min(state.xMin, state.xMax));
        const pR = pxForX(Math.max(state.xMin, state.xMax));
        ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
        ctx.fillRect(pL, ca.top, pR - pL, ca.bottom - ca.top);
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(pL, ca.top); ctx.lineTo(pL, ca.bottom);
        ctx.moveTo(pR, ca.top); ctx.lineTo(pR, ca.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw Grip Knobs at top of ROI lines
        [pL, pR].forEach(px => {
          ctx.fillStyle = '#0f766e';
          ctx.fillRect(px - 4, ca.top + 4, 8, 16);
        });

        // Overlay Gadget Specific Geometry (Fit curve / Integrated Polygon / Step Levels)
        if(res && res.data && res.data.ok){
          const d = res.data;
          if((res.type === 'fit_lin' || res.type === 'fit_gauss') && d.curvePts){
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            d.curvePts.forEach((pt, idx) => {
              const px = pxForX(pt.x), py = pyForY(pt.y, yKey, ys);
              if(idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            });
            ctx.stroke();
          } else if(res.type === 'int' && d.sorted && d.sorted.length >= 2){
            ctx.fillStyle = 'rgba(13, 148, 136, 0.25)';
            ctx.beginPath();
            d.sorted.forEach((pt, i) => {
              const px = pxForX(pt.x), py = pyForY(pt.y, yKey, ys);
              if(i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            });
            for(let i = d.sorted.length - 1; i >= 0; i--){
              ctx.lineTo(pxForX(d.sorted[i].x), pyForY(d.baseY[i], yKey, ys));
            }
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#be185d';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(pxForX(d.sorted[0].x), pyForY(d.baseY[0], yKey, ys));
            ctx.lineTo(pxForX(d.sorted[d.sorted.length - 1].x), pyForY(d.baseY[d.sorted.length - 1], yKey, ys));
            ctx.stroke();
            ctx.setLineDash([]);
          } else if(res.type === 'step'){
            [[d.y10, '#f59e0b'], [d.y50, '#2563eb'], [d.y90, '#0f766e']].forEach(([yv, col]) => {
              const py = pyForY(yv, yKey, ys);
              ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.setLineDash([4, 2]);
              ctx.beginPath(); ctx.moveTo(pL, py); ctx.lineTo(pR, py); ctx.stroke();
            });
            ctx.setLineDash([]);
          }
        }
        ctx.restore();
        renderHudReadout();
      }
    });
  }

  /* ---- Interactive HUD Modal ---- */
  let hudBuilt = false;
  function syncInputsFromState(){
    if($('psGdX0')) $('psGdX0').value = Number(state.xMin.toPrecision(5));
    if($('psGdX1')) $('psGdX1').value = Number(state.xMax.toPrecision(5));
  }

  function renderHudReadout(){
    const el = $('psGdReadout');
    if(!el) return;
    const res = state.lastResult;
    if(!res || !res.data){ el.innerHTML = '<span class="gd-k">Plot data first to inspect ROI.</span>'; return; }
    const d = res.data;
    if(res.type === 'cursor'){
      let h = '<div><span class="gd-k">Cursor X:</span> <span class="gd-v">' + fmt(d.x, 4) + '</span> ' + (state.cursorLocked ? '<b>[LOCKED]</b>' : '(move/click)') + '</div>';
      d.rows.forEach(r => {
        h += '<div><span style="color:'+esc(r.color)+'">\u25cf</span> <b>'+esc(r.label.slice(0,14))+':</b> Y='+fmt(r.y,4)+' <span class="gd-k">(slope '+fmt(r.slope,3)+')</span></div>';
      });
      if(Number.isFinite(d.deltaY)) h += '<div><span class="gd-k">\u0394Y (S2 - S1):</span> <span class="gd-v">' + fmt(d.deltaY, 4) + '</span></div>';
      el.innerHTML = h;
      return;
    }
    if(!d.ok){ el.innerHTML = '<span style="color:#b91c1c">' + esc(d.reason || 'Adjust ROI window') + '</span>'; return; }
    if(res.type === 'fit_lin'){
      el.innerHTML =
        '<div><span class="gd-k">Points in ROI:</span> <span class="gd-v">' + d.n + '</span></div>' +
        '<div><span class="gd-k">Slope:</span> <span class="gd-v">' + fmt(d.slope, 5) + ' \u00b1 ' + fmt(d.seSlope, 3) + '</span></div>' +
        '<div><span class="gd-k">Intercept:</span> <span class="gd-v">' + fmt(d.intercept, 5) + '</span></div>' +
        '<div><span class="gd-k">R\u00b2 / RMSE:</span> <span class="gd-v">' + d.r2.toFixed(5) + ' / ' + fmt(d.rmse, 4) + '</span></div>';
    } else if(res.type === 'fit_gauss'){
      el.innerHTML =
        '<div><span class="gd-k">Center xc:</span> <span class="gd-v">' + fmt(d.xc, 4) + '</span> | <span class="gd-k">Amp:</span> <span class="gd-v">' + fmt(d.amp, 4) + '</span></div>' +
        '<div><span class="gd-k">FWHM:</span> <span class="gd-v">' + fmt(d.fwhm, 4) + '</span> | <span class="gd-k">Area:</span> <span class="gd-v">' + fmt(d.area, 4) + '</span></div>' +
        '<div><span class="gd-k">Baseline y0:</span> <span class="gd-v">' + fmt(d.y0, 4) + '</span> | <span class="gd-k">R\u00b2:</span> <span class="gd-v">' + d.r2.toFixed(5) + '</span></div>';
    } else if(res.type === 'int'){
      el.innerHTML =
        '<div><span class="gd-k">Net Area ('+d.baseMode+'):</span> <span class="gd-v">' + fmt(d.netArea, 5) + '</span></div>' +
        '<div><span class="gd-k">Apex (X, H):</span> <span class="gd-v">(' + fmt(d.apexX, 3) + ', ' + fmt(d.peakHeight, 3) + ')</span></div>' +
        '<div><span class="gd-k">FWHM / Centroid:</span> <span class="gd-v">' + fmt(d.fwhm, 3) + ' / ' + fmt(d.centroidX, 3) + '</span></div>' +
        '<div><span class="gd-k">Mean \u00b1 SD:</span> <span class="gd-v">' + fmt(d.mean, 3) + ' \u00b1 ' + fmt(d.sd, 3) + '</span></div>';
    } else if(res.type === 'step'){
      el.innerHTML =
        '<div><span class="gd-k">Step \u0394Y:</span> <span class="gd-v">' + fmt(d.stepH, 4) + '</span> (' + (d.rising ? 'Rising' : 'Falling') + ')</div>' +
        '<div><span class="gd-k">10-90% Rise Time:</span> <span class="gd-v">' + fmt(d.riseTime, 4) + '</span></div>' +
        '<div><span class="gd-k">t10 / t50 / t90:</span> <span class="gd-v">' + fmt(d.t10, 2) + ' / ' + fmt(d.t50, 2) + ' / ' + fmt(d.t90, 2) + '</span></div>' +
        '<div><span class="gd-k">Slew Rate:</span> <span class="gd-v">' + fmt(d.slewRate, 4) + '</span></div>';
    }
  }

  function ensureHud(){
    if(hudBuilt && $('psGadgetHud')) return;
    hudBuilt = true;
    const h = document.createElement('div');
    h.id = 'psGadgetHud';
    h.innerHTML =
      '<div id="psGdHead"><span>\u2699 PlotStudio Canvas Gadget Pro</span><button id="psGdClose" type="button" title="Close">\u00d7</button></div>' +
      '<div id="psGdBody">' +
        '<div class="ps-gd-row">' +
          '<div class="ps-gd-fld"><label>Gadget Tool</label><select id="psGdMode">' +
            '<option value="fit_lin" selected>Quick Fit: Linear</option>' +
            '<option value="fit_gauss">Quick Fit: Gaussian Peak</option>' +
            '<option value="int_lin">Quick Integrate (Linear Base)</option>' +
            '<option value="int_zero">Quick Integrate (Zero Base)</option>' +
            '<option value="step">Step / Rise Time (10-90%)</option>' +
            '<option value="cursor">Dual-Curve Vertical Cursor</option>' +
          '</select></div>' +
          '<div class="ps-gd-fld"><label>Target Series</label><select id="psGdSeries"></select></div>' +
        '</div>' +
        '<div class="ps-gd-row">' +
          '<div class="ps-gd-fld"><label>ROI X Min</label><input id="psGdX0" type="number" step="any"></div>' +
          '<div class="ps-gd-fld"><label>ROI X Max</label><input id="psGdX1" type="number" step="any"></div>' +
        '</div>' +
        '<div id="psGdReadout"></div>' +
        '<div class="ps-gd-btns">' +
          '<button id="psGdTagBtn" type="button" class="btn">Tag Readout to Graph</button>' +
          '<button id="psGdSheetBtn" type="button" class="btn">\u2192 Write ROI to Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(h);

    // Draggable HUD header
    const hd = $('psGdHead');
    let dragD = null;
    hd.addEventListener('mousedown', e => {
      if(e.target === $('psGdClose')) return;
      const r = h.getBoundingClientRect();
      dragD = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      h.style.right = 'auto'; h.style.left = r.left + 'px'; h.style.top = r.top + 'px';
    });
    window.addEventListener('mousemove', e => {
      if(!dragD) return;
      h.style.left = Math.max(4, Math.min(window.innerWidth - h.offsetWidth - 4, e.clientX - dragD.dx)) + 'px';
      h.style.top = Math.max(30, Math.min(window.innerHeight - 60, e.clientY - dragD.dy)) + 'px';
    });
    window.addEventListener('mouseup', () => { dragD = null; });

    $('psGdClose').onclick = () => close();
    $('psGdMode').onchange = e => { state.mode = e.target.value; if(window.chart) window.chart.draw(); else computeActiveGadget(); renderHudReadout(); };
    $('psGdSeries').onchange = e => { state.seriesIdx = Number(e.target.value) || 0; if(window.chart) window.chart.draw(); else computeActiveGadget(); renderHudReadout(); };
    const onBoundsChange = () => {
      const a = parseFloat($('psGdX0').value), b = parseFloat($('psGdX1').value);
      if(Number.isFinite(a)) state.xMin = a;
      if(Number.isFinite(b)) state.xMax = b;
      if(window.chart) window.chart.draw(); else computeActiveGadget();
      renderHudReadout();
    };
    $('psGdX0').onchange = onBoundsChange;
    $('psGdX1').onchange = onBoundsChange;

    $('psGdTagBtn').onclick = () => {
      const el = $('psGdReadout');
      if(typeof window.psAddStatBox === 'function' && el){
        const txt = 'Gadget (' + state.mode + ')\n' + el.innerText.trim();
        window.psAddStatBox(txt, { fontSize: 10.5 });
        if(typeof window.setStatus === 'function') window.setStatus('Pinned Gadget readout box onto graph canvas.');
      }
    };
    $('psGdSheetBtn').onclick = () => {
      const H2 = window._psHelpers, r = state.lastResult;
      if(!H2 || typeof H2.addCols !== 'function' || !r || !r.data) return;
      if((r.type === 'fit_lin' || r.type === 'fit_gauss') && r.data.curvePts){
        H2.addCols([['GadgetFit_X', r.data.curvePts.map(p => p.x), 'X'], ['GadgetFit_Y', r.data.curvePts.map(p => p.y)]], 'Gadget fit curve written to worksheet.');
      } else if(r.type === 'int' && r.data.sorted){
        H2.addCols([['ROI_X', r.data.sorted.map(p => p.x), 'X'], ['ROI_NetY', r.data.yNet]], 'ROI baseline-subtracted signal written to worksheet.');
      }
    };

    // Canvas direct pointer dragging for ROI edges / interior / cursor
    const cv = $('mainChart');
    if(cv && !cv.dataset.psGadgetBound){
      cv.dataset.psGadgetBound = '1';
      cv.addEventListener('pointerdown', e => {
        if(!state.open || !window.chart || !window.chart.scales.x) return;
        const xs = window.chart.scales.x, ca = window.chart.chartArea;
        const p = window.Chart.helpers.getRelativePosition(e, window.chart);
        if(p.x < ca.left || p.x > ca.right || p.y < ca.top || p.y > ca.bottom) return;
        const xVal = trInv(window.chart, 'x', xs.getValueForPixel(p.x));
        if(state.mode === 'cursor'){
          state.cursorLocked = !state.cursorLocked;
          state.cursorX = xVal;
          window.chart.draw();
          return;
        }
        const pxForX = raw => xs.getPixelForValue(trFwd(window.chart, 'x', raw));
        const pL = pxForX(Math.min(state.xMin, state.xMax));
        const pR = pxForX(Math.max(state.xMin, state.xMax));
        if(Math.abs(p.x - pL) < 10){ state.dragging = 'left'; window._psGadgetDrag = true; e.stopImmediatePropagation(); }
        else if(Math.abs(p.x - pR) < 10){ state.dragging = 'right'; window._psGadgetDrag = true; e.stopImmediatePropagation(); }
        else if(p.x > pL && p.x < pR){ state.dragging = 'move'; state.dragOffset = xVal - Math.min(state.xMin, state.xMax); window._psGadgetDrag = true; e.stopImmediatePropagation(); }
      }, true);

      window.addEventListener('pointermove', e => {
        if(!state.open || !window.chart || !window.chart.scales.x) return;
        const xs = window.chart.scales.x, ca = window.chart.chartArea;
        const p = window.Chart.helpers.getRelativePosition(e, window.chart);
        if(state.mode === 'cursor' && !state.cursorLocked && p.x >= ca.left && p.x <= ca.right){
          state.cursorX = trInv(window.chart, 'x', xs.getValueForPixel(p.x));
          window.chart.draw();
          return;
        }
        if(!state.dragging) return;
        const xv = trInv(window.chart, 'x', xs.getValueForPixel(Math.max(ca.left, Math.min(ca.right, p.x))));
        const lo = Math.min(state.xMin, state.xMax), hi = Math.max(state.xMin, state.xMax);
        if(state.dragging === 'left'){ state.xMin = xv; state.xMax = hi; }
        else if(state.dragging === 'right'){ state.xMin = lo; state.xMax = xv; }
        else if(state.dragging === 'move'){ const w = hi - lo; state.xMin = xv - state.dragOffset; state.xMax = state.xMin + w; }
        syncInputsFromState();
        window.chart.draw();
      });
      ['pointerup','pointercancel'].forEach(t => window.addEventListener(t, () => { state.dragging = null; window._psGadgetDrag = false; }));
    }
  }

  function syncSeriesSelect(){
    const sel = $('psGdSeries');
    if(!sel || !window.chart || !window.chart.data) return;
    const dss = window.chart.data.datasets || [];
    sel.innerHTML = dss.map((d, i) => '<option value="'+i+'">'+esc(d.label || ('Series ' + (i + 1)))+'</option>').join('');
    if(state.seriesIdx >= dss.length) state.seriesIdx = 0;
    sel.value = String(state.seriesIdx);
  }

  function open(opts){
    if(typeof window.switchView === 'function') window.switchView('graph');
    if(!window.chart && typeof window.plotGraph === 'function') window.plotGraph();
    ensureHud();
    syncSeriesSelect();
    if(opts && opts.mode){ state.mode = opts.mode; $('psGdMode').value = opts.mode; }
    state.open = true;
    initDefaultRoi();
    $('psGadgetHud').classList.add('open');
    if(window.chart) window.chart.draw(); else computeActiveGadget();
    renderHudReadout();
  }

  function close(){
    state.open = false;
    state.dragging = null;
    if($('psGadgetHud')) $('psGadgetHud').classList.remove('open');
    if(window.chart) window.chart.draw();
  }

  function installHooks(){
    const prevBtn = $('psWfProBtn') || $('psSurfProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psGadgetsProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psGadgetsProBtn'; b.className = 'btn';
      b.textContent = 'Canvas Gadgets & Cursor...';
      b.title = 'Interactive Graph ROI Quick Fit, Quick Integrate, 10-90% Rise Time & Dual-Curve Crosshair';
      b.onclick = () => open({ mode: 'fit_lin' });
      prevBtn.parentElement.appendChild(b);
    }
    const graphDrop = $('graphTypeMenu');
    if(graphDrop && !$('mGrGadgetsPro')){
      const gb = document.createElement('button');
      gb.type = 'button'; gb.id = 'mGrGadgetsPro';
      gb.textContent = 'Canvas Gadgets (Quick Fit / Integrate / Cursor)...';
      gb.onclick = () => open({ mode: 'fit_lin' });
      graphDrop.appendChild(gb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psGadgetsProMenuAdded){
      window.__psGadgetsProMenuAdded = true;
      window._psAnalysis.add('Gadget: Quick Fit / Integrate / Rise Time on Graph...', () => open({ mode: 'fit_lin' }));
      window._psAnalysis.add('Gadget: Dual-Curve Vertical Crosshair Cursor...', () => open({ mode: 'cursor' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_GADGETS_PRO = {
    quickFitLinear, quickFitGaussian, quickIntegrate, stepRiseTime, evalCrosshairAtX,
    open, close, isActive: () => state.open, getState: () => state, installHooks
  };
  window.psOriginR3Step01Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v158', 268, 'PlotStudio Round 3 Step 1/10: Canvas Gadgets Pro — Live Draggable ROI Quick Fit (Linear/Gaussian), Baseline Quick Integrate, 10-90% Step Rise Time & Dual-Curve Vertical Cursor on Graph');
  }
})();
