/* ===== PlotStudio Round 4 Step 3/10: Thermal Analysis (DSC / TGA / Kissinger-OFW Kinetics) Pro (PS_THERMAL_PRO) ===== */
(function(){
  if(window.PS_THERMAL_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 3 : d)).toString()) : '—';

  function ols(x, y){
    const n = x.length;
    if(n < 2) throw new Error('OLS needs at least 2 points.');
    let sx = 0, sy = 0; for(let i = 0; i < n; i++){ sx += x[i]; sy += y[i]; }
    const xm = sx / n, ym = sy / n;
    let sxx = 0, syy = 0, sxy = 0;
    for(let i = 0; i < n; i++){ const dx = x[i] - xm, dy = y[i] - ym; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const slope = sxx > 0 ? sxy / sxx : 0, intercept = ym - slope * xm;
    const sse = x.reduce((s, xv, i) => s + Math.pow(y[i] - (intercept + slope * xv), 2), 0);
    const syx = Math.sqrt(sse / Math.max(1, n - 2));
    const seSlope = sxx > 0 ? syx / Math.sqrt(sxx) : NaN;
    const r2 = syy > 0 ? Math.max(0, 1 - sse / syy) : 1;
    return { n, slope, intercept, seSlope, syx, r2 };
  }

  /* ---- 1. DSC GLASS TRANSITION (Tg, Onset, Endset, Delta Cp) ---- */
  function dscTgPro(tempC, heatFlow, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < tempC.length; i++){
      if(Number.isFinite(tempC[i]) && Number.isFinite(heatFlow[i])) pts.push([tempC[i], heatFlow[i]]);
    }
    const n = pts.length;
    if(n < 12) throw new Error('DSC Tg trace needs at least 12 points.');
    pts.sort((a, b) => a[0] - b[0]);
    const T = pts.map(p => p[0]), HF = pts.map(p => p[1]);

    // Derivatives to find inflection point in interior [15% .. 85%]
    let iStart = Math.max(1, Math.floor(n * 0.12)), iEnd = Math.min(n - 2, Math.floor(n * 0.88));
    let infIdx = iStart, maxAbsDeriv = -1;
    for(let i = iStart; i <= iEnd; i++){
      const d = (HF[i + 1] - HF[i - 1]) / Math.max(1e-9, T[i + 1] - T[i - 1]);
      if(Math.abs(d) > maxAbsDeriv){ maxAbsDeriv = Math.abs(d); infIdx = i; }
    }
    const infSlope = (HF[infIdx + 1] - HF[infIdx - 1]) / Math.max(1e-9, T[infIdx + 1] - T[infIdx - 1]);
    const tInf = T[infIdx], yInf = HF[infIdx];

    // Pre-step glassy baseline [0 .. min(infIdx-2, floor(0.28*n))] & Post-step rubbery baseline
    const preEnd = Math.max(3, Math.min(infIdx - 2, Math.floor(n * 0.25)));
    const postStart = Math.min(n - 4, Math.max(infIdx + 2, Math.ceil(n * 0.75)));
    const lPre = ols(T.slice(0, preEnd), HF.slice(0, preEnd));
    const lPost = ols(T.slice(postStart), HF.slice(postStart));

    // Line intersections: pre & inflection, post & inflection
    const denomOn = infSlope - lPre.slope;
    const tOnset = Math.abs(denomOn) > 1e-12 ? (lPre.intercept - (yInf - infSlope * tInf)) / denomOn : T[preEnd];
    const denomEnd = infSlope - lPost.slope;
    const tEndset = Math.abs(denomEnd) > 1e-12 ? (lPost.intercept - (yInf - infSlope * tInf)) / denomEnd : T[postStart];

    // Midpoint Tg: where HF(T) crosses 0.5 * (L_pre(T) + L_post(T))
    const midSlope = 0.5 * (lPre.slope + lPost.slope), midInt = 0.5 * (lPre.intercept + lPost.intercept);
    let tMid = tInf;
    const loScan = Math.max(0, preEnd - 1), hiScan = Math.min(n - 1, postStart + 1);
    for(let i = loScan; i < hiScan; i++){
      const d1 = HF[i] - (midInt + midSlope * T[i]);
      const d2 = HF[i + 1] - (midInt + midSlope * T[i + 1]);
      if(d1 * d2 <= 0){
        const frac = Math.abs(d1) / Math.max(1e-12, Math.abs(d1) + Math.abs(d2));
        tMid = T[i] + frac * (T[i + 1] - T[i]);
        break;
      }
    }
    const stepHeight = Math.abs((lPost.intercept + lPost.slope * tMid) - (lPre.intercept + lPre.slope * tMid));
    return {
      n, T, HF, tgMid: tMid, tgInflection: tInf, tOnset, tEndset,
      stepHeight, preLine: lPre, postLine: lPost, infLine: { slope: infSlope, intercept: yInf - infSlope * tInf }
    };
  }

  /* ---- 2. DSC MELTING / CRYSTALLIZATION ENTHALPY ---- */
  function dscEnthalpyPro(tempC, heatFlow, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < tempC.length; i++){
      if(Number.isFinite(tempC[i]) && Number.isFinite(heatFlow[i])) pts.push([tempC[i], heatFlow[i]]);
    }
    const n = pts.length;
    if(n < 10) throw new Error('DSC peak integration needs at least 10 points.');
    pts.sort((a, b) => a[0] - b[0]);
    const T = pts.map(p => p[0]), HF = pts.map(p => p[1]);

    // Initial linear baseline across outer 12% endpoints to locate main peak and sign
    const kBase = Math.max(2, Math.floor(n * 0.12));
    const tL0 = T.slice(0, kBase).reduce((a, b) => a + b, 0) / kBase;
    const yL0 = HF.slice(0, kBase).reduce((a, b) => a + b, 0) / kBase;
    const tR0 = T.slice(-kBase).reduce((a, b) => a + b, 0) / kBase;
    const yR0 = HF.slice(-kBase).reduce((a, b) => a + b, 0) / kBase;
    const blSlope0 = (yR0 - yL0) / Math.max(1e-9, tR0 - tL0), blInt0 = yL0 - blSlope0 * tL0;

    const corr0 = HF.map((y, i) => y - (blInt0 + blSlope0 * T[i]));
    let pkIdx = 0;
    for(let i = 1; i < n; i++) if(Math.abs(corr0[i]) > Math.abs(corr0[pkIdx])) pkIdx = i;
    const sign = corr0[pkIdx] >= 0 ? 1 : -1;
    const pkRough = Math.max(1e-12, corr0[pkIdx] * sign);

    // Bracket peak shoulders (bounded integration window rather than full trace)
    let lIdx = 0, rIdx = n - 1;
    for(let i = pkIdx; i > 0; i--){
      const cur = corr0[i] * sign, prev = corr0[i - 1] * sign;
      if(cur <= 0.015 * pkRough || (i < pkIdx - 2 && prev > cur && cur < 0.25 * pkRough)){ lIdx = i; break; }
    }
    for(let i = pkIdx; i < n - 1; i++){
      const cur = corr0[i] * sign, nxt = corr0[i + 1] * sign;
      if(cur <= 0.015 * pkRough || (i > pkIdx + 2 && nxt > cur && cur < 0.25 * pkRough)){ rIdx = i; break; }
    }
    const lAnchor0 = Math.max(0, lIdx - 2), lCnt = lIdx - lAnchor0 + 1;
    const rAnchor1 = Math.min(n - 1, rIdx + 2), rCnt = rAnchor1 - rIdx + 1;
    const tL = T.slice(lAnchor0, lIdx + 1).reduce((a, b) => a + b, 0) / lCnt;
    const yL = HF.slice(lAnchor0, lIdx + 1).reduce((a, b) => a + b, 0) / lCnt;
    const tR = T.slice(rIdx, rAnchor1 + 1).reduce((a, b) => a + b, 0) / rCnt;
    const yR = HF.slice(rIdx, rAnchor1 + 1).reduce((a, b) => a + b, 0) / rCnt;
    const blSlope = (yR - yL) / Math.max(1e-9, tR - tL), blInt = yL - blSlope * tL;

    const corr = HF.map((y, i) => y - (blInt + blSlope * T[i]));
    const oriented = corr.map((v, i) => (i >= lIdx && i <= rIdx) ? Math.max(0, v * sign) : 0);

    // Integrate corrected peak strictly over [lIdx .. rIdx]
    let areaT = 0;
    for(let i = lIdx + 1; i <= rIdx; i++) areaT += 0.5 * (oriented[i] + oriented[i - 1]) * (T[i] - T[i - 1]);

    const rateCmin = Math.max(0.01, Number(opts.rateCmin) || 10.0);
    const massMg = Math.max(0.01, Number(opts.massMg) || 5.0);
    const unitMode = opts.unitMode || 'mW'; // mW | W | uW | Wg | Wmg
    const dhJg = unitMode === 'Wmg' ? (60 * 1000 * areaT) / rateCmin
      : unitMode === 'Wg' ? (60 * areaT) / rateCmin
      : unitMode === 'W' ? (60 * 1000 * areaT) / (massMg * rateCmin)
      : unitMode === 'uW' ? (60 * 0.001 * areaT) / (massMg * rateCmin)
      : (60 * areaT) / (massMg * rateCmin);
    const dh100 = Math.max(1, Number(opts.dh100) || 293.0);
    const crystallinityPct = Math.min(100, 100 * dhJg / dh100);

    // Leading edge steepest tangent onset temperature
    let steepest = 0, stIdx = pkIdx;
    for(let i = Math.max(1, lIdx); i < pkIdx; i++){
      const g = (oriented[i + 1] - oriented[i - 1]) / Math.max(1e-9, T[i + 1] - T[i - 1]);
      if(g > steepest){ steepest = g; stIdx = i; }
    }
    const tOnset = steepest > 1e-12 ? T[stIdx] - oriented[stIdx] / steepest : T[lIdx];

    return {
      n, T, HF, blSlope, blInt, oriented, sign, lIdx, rIdx,
      tPeak: T[pkIdx], peakHeight: oriented[pkIdx], tOnset,
      areaDeg: areaT, dhJg, crystallinityPct, unitMode
    };
  }

  /* ---- 3. TGA STEP MASS LOSS & DTG PEAK TEMPERATURES ---- */
  function tgaDtgPro(tempC, massIn, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < tempC.length; i++){
      if(Number.isFinite(tempC[i]) && Number.isFinite(massIn[i])) pts.push([tempC[i], massIn[i]]);
    }
    const n = pts.length;
    if(n < 10) throw new Error('TGA analysis needs at least 10 temperature-mass samples.');
    pts.sort((a, b) => a[0] - b[0]);
    const T = pts.map(p => p[0]);
    const m0 = Math.max(1e-9, pts[0][1]);
    const massPct = pts.map(p => m0 > 105 || opts.normalize !== false ? 100 * p[1] / m0 : p[1]);

    // Compute DTG = -d(mass%)/dT
    const dtg = new Array(n).fill(0);
    for(let i = 1; i < n - 1; i++){
      dtg[i] = -(massPct[i + 1] - massPct[i - 1]) / Math.max(1e-9, T[i + 1] - T[i - 1]);
    }
    dtg[0] = dtg[1]; dtg[n - 1] = dtg[n - 2];

    const maxDtg = __psMax(dtg);
    const thresh = Math.max(0.02, 0.12 * maxDtg);
    const steps = [];
    for(let i = 2; i < n - 2; i++){
      if(dtg[i] >= thresh && dtg[i] > dtg[i - 1] && dtg[i] >= dtg[i + 1]){
        let l = i, r = i;
        while(l > 0 && dtg[l - 1] > 0.08 * dtg[i]) l--;
        while(r < n - 1 && dtg[r + 1] > 0.08 * dtg[i]) r++;
        const lossPct = Math.max(0, massPct[l] - massPct[r]);
        if(lossPct >= 1.0){
          steps.push({ index: steps.length + 1, tStart: T[l], tMaxDtg: T[i], tEnd: T[r], maxRate: dtg[i], lossPct });
        }
      }
    }
    const totalLossPct = Math.max(0, massPct[0] - massPct[n - 1]);
    const residuePct = massPct[n - 1];
    return { n, T, massPct, dtg, steps, totalLossPct, residuePct };
  }

  /* ---- 4. KISSINGER & OZAWA-FLYNN-WALL (OFW) KINETICS ---- */
  function thermalKineticsPro(betasCmin, peakTempsC){
    const pts = [];
    for(let i = 0; i < betasCmin.length; i++){
      if(betasCmin[i] > 0 && Number.isFinite(peakTempsC[i])){
        const Tk = peakTempsC[i] + 273.15;
        if(Tk > 50) pts.push({ beta: betasCmin[i], tc: peakTempsC[i], tk: Tk });
      }
    }
    const n = pts.length;
    if(n < 3) throw new Error('Kissinger/OFW kinetics need at least 3 heating rates.');
    const Rgas = 8.314462618;
    const invT = pts.map(p => 1 / p.tk);
    const yKiss = pts.map(p => Math.log(p.beta / (p.tk * p.tk)));
    const yOfw = pts.map(p => Math.log(p.beta));

    const rKiss = ols(invT, yKiss);
    const eaKissKj = (-rKiss.slope * Rgas) / 1000;
    const seKissKj = (rKiss.seSlope * Rgas) / 1000;

    const rOfw = ols(invT, yOfw);
    const eaOfwKj = (-rOfw.slope * Rgas) / (1.0516 * 1000);
    const seOfwKj = (rOfw.seSlope * Rgas) / (1.0516 * 1000);

    return {
      n, pts, invT, yKiss, yOfw,
      eaKissKj, seKissKj, kissR2: rKiss.r2, kissSlope: rKiss.slope, kissInt: rKiss.intercept,
      eaOfwKj, seOfwKj, ofwR2: rOfw.r2, ofwSlope: rOfw.slope, ofwInt: rOfw.intercept
    };
  }

  /* ---- SVG Renderers ---- */
  function thPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', sub: '#94a3b8', frame: '#475569', tg: '#f87171', enth: '#fb923c', tgaM: '#60a5fa', tgaD: '#f87171', kissLine: '#f87171', kissDot: '#60a5fa', on: '#34d399' }
      : { bg: '#ffffff', ink: '#334155', sub: '#94a3b8', frame: '#334155', tg: '#b91c1c', enth: '#ea580c', tgaM: '#1d4ed8', tgaD: '#dc2626', kissLine: '#b91c1c', kissDot: '#1d4ed8', on: '#059669' };
  }
  function svgWrap(w, h, inner){
    const p = thPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderTgSvg(tg){
    const p = thPal(), W = 450, H = 250, pad = { l: 46, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = tg.T[0], xHi = tg.T[tg.T.length - 1], yLo = __psMin(tg.HF), yHi = __psMax(tg.HF);
    const ys = Math.max(1e-9, yHi - yLo), y0 = yLo - 0.1 * ys, y1 = yHi + 0.1 * ys;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - y0) / (y1 - y0));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(tg.preLine.intercept+tg.preLine.slope*xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(tg.preLine.intercept+tg.preLine.slope*xHi).toFixed(1)+'" stroke="'+p.sub+'" stroke-dasharray="4,2"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(tg.postLine.intercept+tg.postLine.slope*xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(tg.postLine.intercept+tg.postLine.slope*xHi).toFixed(1)+'" stroke="'+p.sub+'" stroke-dasharray="4,2"/>';
    out += '<polyline fill="none" stroke="'+p.tg+'" stroke-width="2" points="'+tg.T.map((t,i)=>px(t).toFixed(1)+','+py(tg.HF[i]).toFixed(1)).join(' ')+'"/>';
    out += '<line x1="'+px(tg.tgMid).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(tg.tgMid).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.on+'" stroke-dasharray="4,3"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">DSC Tg = '+fmt(tg.tgMid,2)+' C (Onset='+fmt(tg.tOnset,1)+', Endset='+fmt(tg.tEndset,1)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderEnthSvg(en){
    const p = thPal(), W = 450, H = 250, pad = { l: 46, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = en.T[0], xHi = en.T[en.T.length - 1], yLo = __psMin(en.HF), yHi = __psMax(en.HF);
    const ys = Math.max(1e-9, yHi - yLo), y0 = yLo - 0.1 * ys, y1 = yHi + 0.1 * ys;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - y0) / (y1 - y0));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(en.blInt+en.blSlope*xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(en.blInt+en.blSlope*xHi).toFixed(1)+'" stroke="'+p.sub+'" stroke-dasharray="4,2"/>';
    out += '<polyline fill="none" stroke="'+p.enth+'" stroke-width="2" points="'+en.T.map((t,i)=>px(t).toFixed(1)+','+py(en.HF[i]).toFixed(1)).join(' ')+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">DSC Peak Tm='+fmt(en.tPeak,2)+' C, Enthalpy dH='+fmt(en.dhJg,2)+' J/g</text>';
    return svgWrap(W, H, out);
  }

  function renderTgaSvg(tg){
    const p = thPal(), W = 450, H = 250, pad = { l: 44, r: 44, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = tg.T[0], xHi = tg.T[tg.T.length - 1], mLo = Math.min(0, __psMin(tg.massPct)), mHi = Math.max(102, __psMax(tg.massPct));
    const dHi = Math.max(1e-6, __psMax(tg.dtg)) * 1.15;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const pyM = v => pad.t + ph * (1 - (v - mLo) / (mHi - mLo));
    const pyD = v => pad.t + ph * (1 - Math.max(0, v) / dHi);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<polyline fill="none" stroke="'+p.tgaM+'" stroke-width="2" points="'+tg.T.map((t,i)=>px(t).toFixed(1)+','+pyM(tg.massPct[i]).toFixed(1)).join(' ')+'"/>';
    out += '<polyline fill="none" stroke="'+p.tgaD+'" stroke-width="1.4" stroke-dasharray="3,2" points="'+tg.T.map((t,i)=>px(t).toFixed(1)+','+pyD(tg.dtg[i]).toFixed(1)).join(' ')+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">TGA Mass% (Blue) & DTG Rate (Red) — Steps='+tg.steps.length+', Residue='+fmt(tg.residuePct,1)+'%</text>';
    return svgWrap(W, H, out);
  }

  function renderKinSvg(kn){
    const p = thPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xs = kn.invT.map(v => v * 1000);
    const xLo = __psMin(xs) * 0.96, xHi = __psMax(xs) * 1.04;
    const yLo = __psMin(kn.yKiss) - 0.4, yHi = __psMax(kn.yKiss) + 0.4;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(kn.kissInt+kn.kissSlope*(xLo/1000)).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(kn.kissInt+kn.kissSlope*(xHi/1000)).toFixed(1)+'" stroke="'+p.kissLine+'" stroke-width="2"/>';
    xs.forEach((x, i) => out += '<circle cx="'+px(x).toFixed(1)+'" cy="'+py(kn.yKiss[i]).toFixed(1)+'" r="4.2" fill="'+p.kissDot+'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Kissinger Plot (Ea = '+fmt(kn.eaKissKj,2)+' kJ/mol, OFW = '+fmt(kn.eaOfwKj,2)+' kJ/mol)</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'tg', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psThermalProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psThermalProBack';
    d.innerHTML =
      '<div id="psThermalProBox" role="dialog" aria-label="PlotStudio Thermal Analysis (DSC/TGA/Kinetics) Pro">' +
        '<div id="psThHead"><span>PlotStudio Thermal Analysis (DSC / TGA / Isoconversional Kinetics) <span class="ps-th-badge">DSC Tg Half-Height · Melting Enthalpy dH · TGA/DTG · Kissinger &amp; OFW Ea</span></span><button id="psThClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psThTabs">' +
          '<button class="ps-th-tab active" data-tab="tg" type="button">DSC Glass Transition Tg</button>' +
          '<button class="ps-th-tab" data-tab="enth" type="button">DSC Melting Enthalpy dH</button>' +
          '<button class="ps-th-tab" data-tab="tga" type="button">TGA Steps &amp; DTG Peak</button>' +
          '<button class="ps-th-tab" data-tab="kin" type="button">Kissinger / OFW Ea</button>' +
        '</div>' +
        '<div id="psThBody">' +
          '<div class="ps-th-pane active" data-pane="tg">' +
            '<div class="ps-th-card"><div class="ps-th-grid">' +
              '<div class="ps-th-fld"><label>Temp (C) Col</label><select id="psThTgT"></select></div>' +
              '<div class="ps-th-fld"><label>Heat Flow Col</label><select id="psThTgY"></select></div>' +
              '<div class="ps-th-fld"><button id="psThTgRun" type="button" class="btn primary" style="height:27px">Detect Tg &amp; Step</button></div>' +
            '</div></div>' +
            '<div id="psThTgKpis" class="ps-th-kpis"></div>' +
            '<div class="ps-th-split"><div id="psThTgTbl" class="ps-th-tbl-wrap"></div><div id="psThTgSvg" class="ps-th-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-th-pane" data-pane="enth">' +
            '<div class="ps-th-card"><div class="ps-th-grid">' +
              '<div class="ps-th-fld"><label>Temp (C) Col</label><select id="psThEnT"></select></div>' +
              '<div class="ps-th-fld"><label>Heat Flow Col</label><select id="psThEnY"></select></div>' +
              '<div class="ps-th-fld"><label>Units (mW | mW/mg) / Rate / Mass(mg)</label><input id="psThEnMeta" type="text" value="mW, 10, 5"></div>' +
              '<div class="ps-th-fld"><label>dH 100% Cryst (J/g)</label><input id="psThEn100" type="number" min="1" value="293"></div>' +
              '<div class="ps-th-fld"><button id="psThEnRun" type="button" class="btn primary" style="height:27px">Integrate dH</button></div>' +
            '</div></div>' +
            '<div id="psThEnKpis" class="ps-th-kpis"></div>' +
            '<div class="ps-th-split"><div id="psThEnTbl" class="ps-th-tbl-wrap"></div><div id="psThEnSvg" class="ps-th-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-th-pane" data-pane="tga">' +
            '<div class="ps-th-card"><div class="ps-th-grid">' +
              '<div class="ps-th-fld"><label>Temp (C) Col</label><select id="psThTgaT"></select></div>' +
              '<div class="ps-th-fld"><label>Mass (mg or %) Col</label><select id="psThTgaM"></select></div>' +
              '<div class="ps-th-fld"><button id="psThTgaRun" type="button" class="btn primary" style="height:27px">Run TGA / DTG</button></div>' +
            '</div></div>' +
            '<div id="psThTgaKpis" class="ps-th-kpis"></div>' +
            '<div class="ps-th-split"><div id="psThTgaTbl" class="ps-th-tbl-wrap"></div><div id="psThTgaSvg" class="ps-th-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-th-pane" data-pane="kin">' +
            '<div class="ps-th-card"><div class="ps-th-grid">' +
              '<div class="ps-th-fld"><label>Heating Rate (C/min) Col</label><select id="psThKinB"></select></div>' +
              '<div class="ps-th-fld"><label>Peak Temp Tp (C) Col</label><select id="psThKinTp"></select></div>' +
              '<div class="ps-th-fld"><button id="psThKinRun" type="button" class="btn primary" style="height:27px">Solve Kissinger &amp; OFW</button></div>' +
            '</div></div>' +
            '<div id="psThKinKpis" class="ps-th-kpis"></div>' +
            '<div class="ps-th-split"><div id="psThKinTbl" class="ps-th-tbl-wrap"></div><div id="psThKinSvg" class="ps-th-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psThFoot">' +
          '<span id="psThStatus" class="ps-th-status">Ready — choose DSC, TGA, or heating-rate peak columns.</span>' +
          '<button id="psThReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psThClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psThTabs .ps-th-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psThTabs .ps-th-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psThBody .ps-th-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getPairs = (xi, yi) => {
      const cols = window.columns || [], nr = window.numRows || 0;
      const x = [], y = [];
      for(let r = 0; r < nr; r++){
        if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const a = parseFloat(cols[xi].values[r]), b = parseFloat(cols[yi].values[r]);
        if(Number.isFinite(a) && Number.isFinite(b)){ x.push(a); y.push(b); }
      }
      return { x, y };
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-th-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psThTgRun').onclick = () => {
      try{
        const p = getPairs(Number($('psThTgT').value), Number($('psThTgY').value));
        const tg = dscTgPro(p.x, p.y);
        renderKpis('psThTgKpis', [
          ['Half-Height Tg', fmt(tg.tgMid, 2) + ' C', 'ps-th-ok'],
          ['Onset / Endset', fmt(tg.tOnset, 2) + ' / ' + fmt(tg.tEndset, 2) + ' C'],
          ['Inflection Temp', fmt(tg.tgInflection, 2) + ' C'],
          ['Step Height dHF', fmt(tg.stepHeight, 4)]
        ]);
        lastResHtml = '<table class="ps-th-tbl"><thead><tr><th>DSC Tg Metric</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Midpoint Half-Height Tg</td><td>'+fmt(tg.tgMid,3)+' C</td></tr>' +
          '<tr><td>Extrapolated Onset</td><td>'+fmt(tg.tOnset,3)+' C</td></tr>' +
          '<tr><td>Extrapolated Endset</td><td>'+fmt(tg.tEndset,3)+' C</td></tr>' +
          '<tr><td>Inflection Max Slope</td><td>'+fmt(tg.tgInflection,3)+' C</td></tr>' +
          '<tr><td>Baseline Step Height</td><td>'+fmt(tg.stepHeight,5)+'</td></tr></tbody></table>';
        $('psThTgTbl').innerHTML = lastResHtml;
        $('psThTgSvg').innerHTML = renderTgSvg(tg);
        $('psThStatus').textContent = 'DSC Tg = ' + fmt(tg.tgMid, 2) + ' C (Onset=' + fmt(tg.tOnset, 1) + ' C).';
      }catch(e){ $('psThStatus').textContent = 'DSC Tg notice: ' + e.message; }
    };

    $('psThEnRun').onclick = () => {
      try{
        const p = getPairs(Number($('psThEnT').value), Number($('psThEnY').value));
        const mParts = ($('psThEnMeta').value || 'mW, 10, 5').split(',').map(s => s.trim());
        const uRaw = (mParts[0] || 'mW').trim().toLowerCase().replace(/\s+/g, '');
        let unitMode = 'mW';
        if(uRaw === 'w/mg') unitMode = 'Wmg';
        else if(uRaw === 'mw/mg' || uRaw === 'w/g') unitMode = 'Wg';
        else if(uRaw === 'w') unitMode = 'W';
        else if(uRaw === 'uw' || uRaw === '\u00b5w') unitMode = 'uW';
        const en = dscEnthalpyPro(p.x, p.y, {
          unitMode,
          rateCmin: Number(mParts[1]) || 10,
          massMg: Number(mParts[2]) || 5,
          dh100: Number($('psThEn100').value) || 293
        });
        renderKpis('psThEnKpis', [
          ['Enthalpy dH (J/g)', fmt(en.dhJg, 2) + ' J/g', 'ps-th-ok'],
          ['Peak Temp Tm', fmt(en.tPeak, 2) + ' C'],
          ['Onset Temp', fmt(en.tOnset, 2) + ' C'],
          ['Crystallinity %', en.crystallinityPct.toFixed(1) + '%']
        ]);
        lastResHtml = '<table class="ps-th-tbl"><thead><tr><th>DSC Enthalpy Metric</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Peak Temperature Tm</td><td>'+fmt(en.tPeak,3)+' C</td></tr>' +
          '<tr><td>Extrapolated Onset</td><td>'+fmt(en.tOnset,3)+' C</td></tr>' +
          '<tr><td>Enthalpy dH</td><td>'+fmt(en.dhJg,3)+' J/g</td></tr>' +
          '<tr><td>Crystallinity Xc</td><td>'+en.crystallinityPct.toFixed(2)+' %</td></tr></tbody></table>';
        $('psThEnTbl').innerHTML = lastResHtml;
        $('psThEnSvg').innerHTML = renderEnthSvg(en);
        $('psThStatus').textContent = 'DSC Enthalpy dH = ' + fmt(en.dhJg, 2) + ' J/g at Tm = ' + fmt(en.tPeak, 1) + ' C.';
      }catch(e){ $('psThStatus').textContent = 'Enthalpy notice: ' + e.message; }
    };

    $('psThTgaRun').onclick = () => {
      try{
        const p = getPairs(Number($('psThTgaT').value), Number($('psThTgaM').value));
        const tga = tgaDtgPro(p.x, p.y);
        const mainStep = tga.steps.length ? tga.steps.reduce((best, s) => s.maxRate > best.maxRate ? s : best, tga.steps[0]) : null;
        renderKpis('psThTgaKpis', [
          ['Decomposition Steps', String(tga.steps.length), 'ps-th-ok'],
          ['Total Mass Loss', tga.totalLossPct.toFixed(2) + '%'],
          ['Residual Char / Ash', tga.residuePct.toFixed(2) + '%'],
          ['Main DTG Tmax', mainStep ? fmt(mainStep.tMaxDtg, 1) + ' C' : '—']
        ]);
        let tbl = '<table class="ps-th-tbl"><thead><tr><th>Step</th><th>T_start</th><th>DTG Tmax</th><th>T_end</th><th>Loss %</th></tr></thead><tbody>';
        tga.steps.forEach(s => tbl += '<tr><td>#'+s.index+'</td><td>'+fmt(s.tStart,1)+'</td><td>'+fmt(s.tMaxDtg,1)+'</td><td>'+fmt(s.tEnd,1)+'</td><td>'+s.lossPct.toFixed(2)+'%</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psThTgaTbl').innerHTML = tbl;
        $('psThTgaSvg').innerHTML = renderTgaSvg(tga);
        $('psThStatus').textContent = 'TGA analyzed: ' + tga.steps.length + ' steps, Residual=' + tga.residuePct.toFixed(1) + '%.';
      }catch(e){ $('psThStatus').textContent = 'TGA notice: ' + e.message; }
    };

    $('psThKinRun').onclick = () => {
      try{
        const p = getPairs(Number($('psThKinB').value), Number($('psThKinTp').value));
        const kn = thermalKineticsPro(p.x, p.y);
        renderKpis('psThKinKpis', [
          ['Kissinger Ea (kJ/mol)', fmt(kn.eaKissKj, 2) + ' +/- ' + fmt(kn.seKissKj, 2), 'ps-th-ok'],
          ['OFW Ea (kJ/mol)', fmt(kn.eaOfwKj, 2) + ' +/- ' + fmt(kn.seOfwKj, 2)],
          ['Kissinger R^2', kn.kissR2.toFixed(5)],
          ['OFW R^2', kn.ofwR2.toFixed(5)]
        ]);
        lastResHtml = '<table class="ps-th-tbl"><thead><tr><th>Method</th><th>Activation Energy Ea (kJ/mol)</th><th>R^2</th></tr></thead><tbody>' +
          '<tr><td>Kissinger (ln(beta/Tp^2))</td><td>'+fmt(kn.eaKissKj,3)+' +/- '+fmt(kn.seKissKj,3)+'</td><td>'+kn.kissR2.toFixed(5)+'</td></tr>' +
          '<tr><td>Ozawa-Flynn-Wall (ln beta)</td><td>'+fmt(kn.eaOfwKj,3)+' +/- '+fmt(kn.seOfwKj,3)+'</td><td>'+kn.ofwR2.toFixed(5)+'</td></tr></tbody></table>';
        $('psThKinTbl').innerHTML = lastResHtml;
        $('psThKinSvg').innerHTML = renderKinSvg(kn);
        $('psThStatus').textContent = 'Thermal kinetics: Kissinger Ea = ' + fmt(kn.eaKissKj, 2) + ' kJ/mol.';
      }catch(e){ $('psThStatus').textContent = 'Kinetics notice: ' + e.message; }
    };

    $('psThReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Thermal Analysis Pro (' + activeTab.toUpperCase() + ')', category: 'THERMAL ANALYSIS', html: lastResHtml || '<p>Run a DSC/TGA tool first.</p>' });
      $('psThStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      [['psThTgT',0],['psThTgY',1],['psThEnT',0],['psThEnY',1],['psThTgaT',0],['psThTgaM',1],['psThKinB',0],['psThKinTp',1]].forEach(([id, def]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(def, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'tg';
    const b = document.querySelector('#psThTabs .ps-th-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psThermalProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psChromProBtn') || $('psDoeRsmBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psThermalProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psThermalProBtn'; b.className = 'btn';
      b.textContent = 'Thermal (DSC / TGA) Pro...';
      b.title = 'DSC Tg Half-Height, Melting Enthalpy dH, TGA Steps / DTG Peak & Kissinger / OFW Ea';
      b.onclick = () => open({ tab: 'tg' });
      prevBtn.parentElement.appendChild(b);
    }
    const fitDrop = $('mAnFitSub_drop');
    if(fitDrop && !$('mAnThermalPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnThermalPro';
      mb.textContent = 'Thermal Analysis (DSC Tg / dH / TGA / Kissinger)...';
      mb.onclick = () => open({ tab: 'tg' });
      fitDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psThermalMenuAdded){
      window.__psThermalMenuAdded = true;
      window._psAnalysis.add('Thermal Analysis (DSC Tg, dH, TGA DTG, Kissinger Ea)...', () => open({ tab: 'tg' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_THERMAL_PRO = {
    dscTgPro, dscEnthalpyPro, tgaDtgPro, thermalKineticsPro,
    open, installHooks
  };
  window.psOriginR4Step03Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v170', 280, 'PlotStudio Round 4 Step 3/10: Thermal Pro — DSC Tg Half-Height, Melting Enthalpy dH, TGA/DTG Steps & Kissinger / OFW Ea');
  }
})();
