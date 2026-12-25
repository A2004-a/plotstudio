/* ===== PlotStudio Round 3 Step 6/10: Domain Science Fitting Pro (PS_DOMAIN_FIT_PRO) ===== */
(function(){
  if(window.PS_DOMAIN_FIT_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Linear Algebra & LM Helper ---- */
  function ols(x, y){
    const n = x.length;
    if(n < 2) throw new Error('OLS needs at least 2 points.');
    let sx = 0, sy = 0;
    for(let i = 0; i < n; i++){ sx += x[i]; sy += y[i]; }
    const xm = sx / n, ym = sy / n;
    let sxx = 0, syy = 0, sxy = 0;
    for(let i = 0; i < n; i++){
      const dx = x[i] - xm, dy = y[i] - ym;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    if(sxx <= 0) throw new Error('Zero X variance in regression.');
    const slope = sxy / sxx, intercept = ym - slope * xm;
    let sse = 0;
    for(let i = 0; i < n; i++) sse += Math.pow(y[i] - (intercept + slope * x[i]), 2);
    const df = Math.max(1, n - 2);
    const syx = Math.sqrt(sse / df);
    const seSlope = syx / Math.sqrt(sxx);
    const seInt = syx * Math.sqrt(1 / n + (xm * xm) / sxx);
    const r2 = syy > 0 ? Math.max(0, 1 - sse / syy) : 1;
    return { n, slope, intercept, seSlope, seInt, syx, sse, r2, xm, sxx };
  }

  function solveLinSys(A, b){
    const n = b.length;
    const M = A.map((row, i) => row.slice().concat([b[i]]));
    for(let c = 0; c < n; c++){
      let piv = c;
      for(let r = c + 1; r < n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      const pv = M[c][c];
      if(Math.abs(pv) < 1e-18) return null;
      for(let j = c; j <= n; j++) M[c][j] /= pv;
      for(let r = 0; r < n; r++){
        if(r === c) continue;
        const f = M[r][c];
        for(let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map(r => r[n]);
  }

  function invertMat(A){
    const n = A.length;
    const M = A.map((row, i) => {
      const id = new Array(n).fill(0); id[i] = 1;
      return row.slice().concat(id);
    });
    for(let c = 0; c < n; c++){
      let piv = c;
      for(let r = c + 1; r < n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      const pv = M[c][c];
      if(Math.abs(pv) < 1e-18) return null;
      for(let j = 0; j < 2 * n; j++) M[c][j] /= pv;
      for(let r = 0; r < n; r++){
        if(r === c) continue;
        const f = M[r][c];
        for(let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map(r => r.slice(n));
  }

  function lmFit(x, y, p0, fn, opts){
    opts = opts || {};
    const maxIter = opts.maxIter || 150, lb = opts.lb || null, ub = opts.ub || null;
    const n = x.length, k = p0.length;
    const clampP = p => p.map((v, j) => {
      let nv = Number.isFinite(v) ? v : p0[j];
      if(lb && Number.isFinite(lb[j])) nv = Math.max(lb[j], nv);
      if(ub && Number.isFinite(ub[j])) nv = Math.min(ub[j], nv);
      return nv;
    });
    let p = clampP(p0.slice()), lam = 1e-3;
    const evalSse = pr => {
      let s = 0;
      for(let i = 0; i < n; i++){
        const pred = fn(x[i], pr);
        if(!Number.isFinite(pred)) return 1e300;
        const r = y[i] - pred;
        s += r * r;
      }
      return s;
    };
    let sse = evalSse(p);
    for(let it = 0; it < maxIter; it++){
      const JtJ = Array.from({ length: k }, () => new Array(k).fill(0));
      const Jtr = new Array(k).fill(0);
      for(let i = 0; i < n; i++){
        const f0 = fn(x[i], p), r = y[i] - f0;
        const grad = new Array(k);
        for(let j = 0; j < k; j++){
          const h = Math.max(1e-7, Math.abs(p[j]) * 1e-6);
          const pp = p.slice(); pp[j] += h;
          grad[j] = (fn(x[i], pp) - f0) / h;
        }
        for(let a = 0; a < k; a++){
          Jtr[a] += grad[a] * r;
          for(let b = 0; b < k; b++) JtJ[a][b] += grad[a] * grad[b];
        }
      }
      let accepted = false;
      for(let t = 0; t < 8; t++){
        const A = JtJ.map((row, a) => row.map((v, b) => a === b ? v + lam * Math.max(1, v) : v));
        const dp = solveLinSys(A, Jtr);
        if(!dp){ lam *= 10; continue; }
        const cand = clampP(p.map((v, j) => v + dp[j]));
        const sse2 = evalSse(cand);
        if(sse2 < sse){
          const rel = Math.abs(sse - sse2) / Math.max(1e-15, sse);
          p = cand; sse = sse2; lam = Math.max(1e-9, lam * 0.35); accepted = true;
          if(rel < 1e-10) it = maxIter;
          break;
        }
        lam *= 5;
      }
      if(!accepted && lam > 1e12) break;
    }
    const ym = y.reduce((a, b) => a + b, 0) / n;
    const sst = y.reduce((s, v) => s + (v - ym) * (v - ym), 0);
    const df = Math.max(1, n - k);
    const rmse = Math.sqrt(sse / df);
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 1;
    // Covariance at converged p
    const JtJ = Array.from({ length: k }, () => new Array(k).fill(0));
    for(let i = 0; i < n; i++){
      const f0 = fn(x[i], p), grad = new Array(k);
      for(let j = 0; j < k; j++){
        const h = Math.max(1e-7, Math.abs(p[j]) * 1e-6);
        const pp = p.slice(); pp[j] += h;
        grad[j] = (fn(x[i], pp) - f0) / h;
      }
      for(let a = 0; a < k; a++) for(let b = 0; b < k; b++) JtJ[a][b] += grad[a] * grad[b] + (a === b ? 1e-12 : 0);
    }
    const covInv = invertMat(JtJ);
    const se = new Array(k).fill(NaN);
    if(covInv){
      const s2 = sse / df;
      for(let j = 0; j < k; j++) se[j] = Math.sqrt(Math.max(0, covInv[j][j] * s2));
    }
    return { params: p, se, sse, rmse, r2, n, df };
  }

  /* ---- 1. CYCLIC VOLTAMMETRY & RANDLES-SEVCIK ---- */
  function cvPro(E, I, opts){
    opts = opts || {};
    const n = E.length;
    if(n < 5) throw new Error('CV trace needs at least 5 potential/current samples.');
    const scanRateVs = Math.max(1e-6, opts.scanRateVs || 0.05);
    let idxMax = 0, idxMin = 0;
    for(let i = 1; i < n; i++){
      if(I[i] > I[idxMax]) idxMax = i;
      if(I[i] < I[idxMin]) idxMin = i;
    }
    const epa = E[idxMax], ipa = I[idxMax], epc = E[idxMin], ipc = I[idxMin];
    const deltaEp = Math.abs(epa - epc);
    const eSpan = Math.abs(__psMax(E) - __psMin(E)); const deltaEpmV = (opts.eUnit === 'V' || (opts.eUnit !== 'mV' && eSpan > 0 && eSpan < 15)) ? deltaEp * 1000 : deltaEp;
    const eHalf = 0.5 * (epa + epc);
    const ratio = Math.abs(ipc) > 1e-15 ? Math.abs(ipa / ipc) : NaN;
    let reversibility = 'Irreversible';
    if(deltaEpmV <= 75 && Number.isFinite(ratio) && ratio >= 0.8 && ratio <= 1.25) reversibility = 'Reversible (~59/n mV)';
    else if(deltaEpmV <= 220) reversibility = 'Quasi-reversible';
    let chargeC = 0;
    const eScaleV = (opts.eUnit === 'V' || (opts.eUnit !== 'mV' && eSpan > 0 && eSpan < 15)) ? 1 : 1e-3;
    for(let i = 1; i < n; i++) chargeC += 0.5 * (Math.abs(I[i]) + Math.abs(I[i - 1])) * Math.abs(E[i] - E[i - 1]) * eScaleV / scanRateVs;
    return { n, epa, ipa, epc, ipc, deltaEp, deltaEpmV, eHalf, ratio, reversibility, chargeC, E, I };
  }

  function randlesSevcikPro(scanRates, peakCurrents, opts){
    opts = opts || {};
    const m = scanRates.length;
    if(m < 3) throw new Error('Randles-Sevcik needs at least 3 scan rates.');
    const rateScale = opts.rateUnit === 'mVs' ? 1e-3 : 1; // -> V/s
    const currScale = opts.currUnit === 'uA' ? 1e-6 : (opts.currUnit === 'mA' ? 1e-3 : 1); // -> A
    const nElec = Math.max(1, Number(opts.nElectrons) || 1);
    const areaCm2 = Math.max(1e-6, Number(opts.areaCm2) || 0.070686); // 3mm GCE default
    const concMm = Math.max(1e-6, Number(opts.concMm) || 1.0);
    const concMolCm3 = concMm * 1e-6;
    const tempK = Math.max(150, Number(opts.tempK) || 298.15);

    const nuVs = scanRates.map(v => v * rateScale);
    const sqrtNu = nuVs.map(v => Math.sqrt(Math.max(0, v)));
    const ipA = peakCurrents.map(v => Math.abs(v) * currScale);
    const fit = ols(sqrtNu, ipA);
    // Log-log diagnostic: diffusion control => slope ~ 0.5, surface-confined => ~ 1.0
    const logNu = [], logIp = [];
    for(let i = 0; i < m; i++) if(nuVs[i] > 0 && ipA[i] > 0){ logNu.push(Math.log10(nuVs[i])); logIp.push(Math.log10(ipA[i])); }
    const logSlope = logNu.length >= 2 ? ols(logNu, logIp).slope : NaN;
    const kTempFactor = 0.4463 * Math.pow(nElec, 1.5) * 96485.33212 * Math.sqrt(96485.33212 / (8.314462618 * tempK));
    const denom = kTempFactor * areaCm2 * concMolCm3;
    const diffCoeff = denom > 0 ? Math.pow(Math.max(0, fit.slope) / denom, 2) : NaN;
    return {
      m, nuVs, sqrtNu, ipA, slope: fit.slope, intercept: fit.intercept, r2: fit.r2,
      logSlope, diffCoeff, nElec, areaCm2, concMm, tempK,
      mechanism: Number.isFinite(logSlope) ? (logSlope < 0.72 ? 'Diffusion-controlled' : 'Adsorption / Mixed') : '—'
    };
  }

  /* ---- 2. EIS NYQUIST & RANDLES SEMICIRCLE FIT ---- */
  function eisRandlesPro(zRealIn, zImagInput, freqHzIn, opts){
    opts = opts || {};
    const n0 = Math.min(zRealIn.length, zImagInput.length);
    if(n0 < 5) throw new Error('EIS Nyquist fit needs at least 5 impedance points.');
    const hasFreq = Array.isArray(freqHzIn) && freqHzIn.length >= n0 && freqHzIn.slice(0, n0).some(v => Number.isFinite(v) && v > 0);
    const items = [];
    for(let i = 0; i < n0; i++){
      if(Number.isFinite(zRealIn[i]) && Number.isFinite(zImagInput[i])){
        items.push({ zr: zRealIn[i], zi: zImagInput[i], f: hasFreq ? freqHzIn[i] : NaN });
      }
    }
    const n = items.length;
    if(n < 5) throw new Error('EIS Nyquist fit needs at least 5 impedance points.');
    if(hasFreq) items.sort((a, b) => (b.f || 0) - (a.f || 0));
    else if(items[n - 1].zr < items[0].zr) items.sort((a, b) => a.zr - b.zr);
    const zReal = items.map(it => it.zr), ziArr = items.map(it => it.zi), freqHz = hasFreq ? items.map(it => it.f) : null;
    const autoFlip = opts.negateZpp === 'auto' ? (ziArr.filter(v => v < 0).length > n / 2) : !!opts.negateZpp;
    const zNeg = ziArr.map(v => autoFlip ? -v : v);

    // Optional Warburg tail split: scan from left (high-freq low Z') for local minimum after semicircle peak
    let semiEnd = n;
    let peakIdx = 0;
    for(let i = 1; i < n - 2; i++) if(zNeg[i] > zNeg[peakIdx]) peakIdx = i;
    if(peakIdx > 1 && peakIdx < n - 3){
      let minAfter = peakIdx;
      for(let i = peakIdx + 1; i < n - 1; i++){
        if(zNeg[i] <= zNeg[minAfter]) minAfter = i;
        if(zNeg[i + 1] > zNeg[i] && zNeg[i] <= zNeg[peakIdx] * 0.75){ semiEnd = i + 1; break; }
      }
    }
    const useN = opts.fitAll ? n : Math.max(5, semiEnd);
    const sx = zReal.slice(0, useN), sy = zNeg.slice(0, useN);

    // Kasa algebraic circle fit centered at means for conditioning
    const xm = sx.reduce((a, b) => a + b, 0) / useN;
    const ym = sy.reduce((a, b) => a + b, 0) / useN;
    let su2 = 0, sv2 = 0, suv = 0, su3 = 0, sv3 = 0, suv2 = 0, svu2 = 0;
    for(let i = 0; i < useN; i++){
      const u = sx[i] - xm, v = sy[i] - ym;
      su2 += u * u; sv2 += v * v; suv += u * v;
      su3 += u * u * u; sv3 += v * v * v;
      suv2 += u * v * v; svu2 += v * u * u;
    }
    const sol = solveLinSys([[su2, suv], [suv, sv2]], [0.5 * (su3 + suv2), 0.5 * (sv3 + svu2)]);
    if(!sol) throw new Error('Collinear EIS data — circle undefined.');
    const uc = sol[0], vc = sol[1];
    const xc = xm + uc, yc = ym + vc;
    const r = Math.sqrt((uc * uc + vc * vc) + (su2 + sv2) / useN);

    const radDiff = Math.max(0, r * r - yc * yc);
    const chordHalf = Math.sqrt(radDiff);
    const rs = xc - chordHalf;
    const rct = 2 * chordHalf;
    const depAngleDeg = chordHalf > 1e-12 ? Math.atan2(-yc, chordHalf) * 180 / Math.PI : 0;
    const nCpe = Math.max(0.5, Math.min(1.0, 1 - 2 * Math.max(0, depAngleDeg) / 180));

    // Semicircle radial RMSE
    let radSse = 0;
    for(let i = 0; i < useN; i++){
      const ri = Math.hypot(sx[i] - xc, sy[i] - yc);
      radSse += Math.pow(ri - r, 2);
    }
    const rmse = Math.sqrt(radSse / Math.max(1, useN - 3));

    // Characteristic frequency & double-layer capacitance Cdl
    let fMax = NaN, cdl = NaN;
    if(Array.isArray(freqHz) && freqHz.length >= useN){
      let pIdx = 0;
      for(let i = 1; i < useN; i++) if(sy[i] > sy[pIdx]) pIdx = i;
      if(Number.isFinite(freqHz[pIdx]) && freqHz[pIdx] > 0){
        fMax = freqHz[pIdx];
        /* the peak lies between measured frequencies: refine with a parabola in log f */
        if(pIdx > 0 && pIdx < useN - 1 && freqHz[pIdx-1] > 0 && freqHz[pIdx+1] > 0){
          const a = Math.log(freqHz[pIdx-1]), b = Math.log(freqHz[pIdx]), c = Math.log(freqHz[pIdx+1]), ya = sy[pIdx-1], yb = sy[pIdx], yc = sy[pIdx+1];
          const den = (b-a)*(yb-yc) - (b-c)*(yb-ya), v = b - 0.5*((b-a)*(b-a)*(yb-yc) - (b-c)*(b-c)*(yb-ya))/den;
          if(isFinite(v) && v > Math.min(a, c) && v < Math.max(a, c)) fMax = Math.exp(v);
        }
        cdl = 1 / (2 * Math.PI * fMax * Math.max(1e-12, rct));
      }
    }
    return {
      n, semiPoints: useN, xc, yc, radius: r, rs, rct,
      depAngleDeg, nCpe, fMax, cdl, rmse,
      zReal, zNeg
    };
  }

  /* ---- 3. UV-VIS TAUC BANDGAP ---- */
  function taucBandgapPro(lambdaNm, absorb, opts){
    opts = opts || {};
    const expMap = { direct: 2, indirect: 0.5, direct_forb: 2 / 3, indirect_forb: 0.3333333 };
    const p = expMap[opts.transition || 'direct'] || Number(opts.taucExp) || 2;
    const pts = [];
    for(let i = 0; i < lambdaNm.length; i++){
      if(lambdaNm[i] > 0 && Number.isFinite(absorb[i])){
        const hv = 1239.84198 / lambdaNm[i];
        const a = Math.max(0, absorb[i]);
        pts.push({ hv, alpha: a, tauc: Math.pow(a * hv, p) });
      }
    }
    if(pts.length < 6) throw new Error('Tauc bandgap needs at least 6 valid UV-Vis points.');
    pts.sort((a, b) => a.hv - b.hv);

    const hvArr = pts.map(q => q.hv), tArr = pts.map(q => q.tauc);
    const tMax = __psMax(tArr);
    let best = null;
    const minWin = Math.max(5, Math.floor(pts.length * 0.14));
    const userLo = Number(opts.eLo), userHi = Number(opts.eHi);
    if(Number.isFinite(userLo) && Number.isFinite(userHi) && userHi > userLo){
      const subX = [], subY = [];
      for(let i = 0; i < pts.length; i++) if(hvArr[i] >= userLo && hvArr[i] <= userHi){ subX.push(hvArr[i]); subY.push(tArr[i]); }
      if(subX.length >= 4){
        const r = ols(subX, subY);
        best = { i0: 0, i1: pts.length - 1, r, eLo: userLo, eHi: userHi };
      }
    }
    if(!best){
      for(let i = 0; i <= pts.length - minWin; i++){
        for(let j = i + minWin - 1; j < Math.min(pts.length, i + Math.max(minWin + 6, Math.floor(pts.length * 0.45))); j++){
          const subX = hvArr.slice(i, j + 1), subY = tArr.slice(i, j + 1);
          if(__psMax(subY) < 0.08 * tMax) continue;
          const r = ols(subX, subY);
          if(r.slope <= 0 || r.r2 < 0.94) continue;
          const egCand = -r.intercept / r.slope;
          if(egCand < hvArr[0] * 0.5 || egCand > hvArr[pts.length - 1]) continue;
          const score = Math.pow(r.r2, 4) * Math.pow(r.slope, 0.22) * Math.sqrt(subX.length);
          if(!best || score > best.score) best = { i0: i, i1: j, r, score, eLo: hvArr[i], eHi: hvArr[j] };
        }
      }
      if(!best){
        const r = ols(hvArr.slice(-minWin), tArr.slice(-minWin));
        best = { i0: pts.length - minWin, i1: pts.length - 1, r, eLo: hvArr[pts.length - minWin], eHi: hvArr[pts.length - 1] };
      }
    }
    const eg = -best.r.intercept / best.r.slope;
    const sxx = Math.max(1e-18, best.r.sxx || 1); const xm = Number.isFinite(best.r.xm) ? best.r.xm : 0.5 * (best.eLo + best.eHi); const seEg = Math.abs(best.r.syx / best.r.slope) * Math.sqrt(1 / best.r.n + Math.pow(eg - xm, 2) / sxx);
    // Urbach tail just below Eg
    let urbachEu = NaN;
    const uX = [], uY = [];
    for(let i = 0; i < pts.length; i++){
      if(pts[i].hv < eg && pts[i].hv >= eg * 0.72 && pts[i].alpha > 1e-6){
        uX.push(pts[i].hv); uY.push(Math.log(pts[i].alpha));
      }
    }
    if(uX.length >= 4){
      const ur = ols(uX, uY);
      if(ur.slope > 1e-4) urbachEu = 1 / ur.slope;
    }
    return {
      n: pts.length, transition: opts.transition || 'direct', p,
      eg, seEg, r2: best.r.r2, slope: best.r.slope, intercept: best.r.intercept,
      winLo: best.eLo, winHi: best.eHi, urbachEu,
      hv: hvArr, tauc: tArr
    };
  }

  /* ---- 4. XRD SCHERRER & WILLIAMSON-HALL ---- */
  function xrdScherrerPro(twoThetaDeg, yOrFwhm, opts){
    opts = opts || {};
    const lambdaNm = Number(opts.lambdaNm) || 0.15406;
    const K = Number(opts.shapeK) || 0.9;
    const betaInstDeg = Math.max(0, Number(opts.betaInstDeg) || 0);
    const broadMode = opts.broadMode || 'gaussian';

    let peaks = [];
    if(opts.inputType === 'pattern'){
      const n = twoThetaDeg.length;
      if(n < 15) throw new Error('Raw XRD pattern needs at least 15 points for peak detection.');
      const baseline = yOrFwhm.slice().sort((a, b) => a - b)[Math.floor(n * 0.2)] || 0;
      const yMax = __psMax(yOrFwhm);
      const prom = baseline + 0.12 * (yMax - baseline);
      for(let i = 2; i < n - 2; i++){
        const yi = yOrFwhm[i];
        if(yi > prom && yi >= yOrFwhm[i - 1] && yi > yOrFwhm[i + 1] && yi >= yOrFwhm[i - 2] && yi >= yOrFwhm[i + 2]){
          const halfH = baseline + 0.5 * (yi - baseline);
          let xl = twoThetaDeg[i], xr = twoThetaDeg[i];
          for(let l = i; l > 0; l--) if(yOrFwhm[l - 1] <= halfH){
            const t = (halfH - yOrFwhm[l - 1]) / Math.max(1e-12, yOrFwhm[l] - yOrFwhm[l - 1]);
            xl = twoThetaDeg[l - 1] + t * (twoThetaDeg[l] - twoThetaDeg[l - 1]);
            break;
          }
          for(let r = i; r < n - 1; r++) if(yOrFwhm[r + 1] <= halfH){
            const t = (halfH - yOrFwhm[r + 1]) / Math.max(1e-12, yOrFwhm[r] - yOrFwhm[r + 1]);
            xr = twoThetaDeg[r + 1] - t * (twoThetaDeg[r + 1] - twoThetaDeg[r]);
            break;
          }
          const fw = Math.max(1e-4, xr - xl);
          peaks.push({ twoTheta: twoThetaDeg[i], fwhmObs: fw });
        }
      }
      if(!peaks.length) throw new Error('No diffraction peaks above prominence threshold found.');
    } else {
      for(let i = 0; i < twoThetaDeg.length; i++){
        if(twoThetaDeg[i] > 0 && twoThetaDeg[i] < 180 && yOrFwhm[i] > 0){
          peaks.push({ twoTheta: twoThetaDeg[i], fwhmObs: yOrFwhm[i] });
        }
      }
      if(!peaks.length) throw new Error('Supply valid 2theta (deg) and FWHM (deg) columns.');
    }

    const rows = peaks.map(pk => {
      const fwhmCorrDeg = broadMode === 'cauchy'
        ? Math.max(1e-5, pk.fwhmObs - betaInstDeg)
        : Math.sqrt(Math.max(1e-10, pk.fwhmObs * pk.fwhmObs - betaInstDeg * betaInstDeg));
      const thetaRad = (pk.twoTheta * Math.PI) / 360; // (2theta/2) in rad
      const betaRad = (fwhmCorrDeg * Math.PI) / 180;
      const cosT = Math.cos(thetaRad), sinT = Math.sin(thetaRad);
      const scherrerNm = (K * lambdaNm) / Math.max(1e-12, betaRad * cosT);
      return {
        twoTheta: pk.twoTheta, fwhmObs: pk.fwhmObs, fwhmCorrDeg,
        xWh: 4 * sinT, yWh: betaRad * cosT, scherrerNm
      };
    });
    const meanScherrerNm = rows.reduce((s, r) => s + r.scherrerNm, 0) / rows.length;
    let wh = null;
    if(rows.length >= 2){
      const reg = ols(rows.map(r => r.xWh), rows.map(r => r.yWh));
      const dWhNm = reg.intercept > 1e-8 ? (K * lambdaNm) / reg.intercept : Infinity;
      wh = { microstrain: reg.slope, intercept: reg.intercept, dWhNm, r2: reg.r2 };
    }
    return { lambdaNm, K, betaInstDeg, rows, meanScherrerNm, wh };
  }

  /* ---- 5. ENZYME KINETICS (MM / HILL) & 4PL DOSE-RESPONSE (EC50) ---- */
  function enzymeKineticsPro(x, y, opts){
    opts = opts || {};
    const model = opts.model || 'mm'; // mm | hill | 4pl
    const pts = [];
    for(let i = 0; i < x.length; i++) if(Number.isFinite(x[i]) && Number.isFinite(y[i])) pts.push([x[i], y[i]]);
    if(pts.length < 4) throw new Error('Nonlinear kinetics/EC50 needs at least 4 points.');
    pts.sort((a, b) => a[0] - b[0]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const yMin = __psMin(ys), yMax = __psMax(ys);

    if(model === 'mm'){
      const v0 = Math.max(1e-6, yMax * 1.15);
      let k0 = xs[Math.floor(xs.length / 2)] || 1;
      for(let i = 0; i < xs.length; i++) if(ys[i] >= 0.5 * yMax){ k0 = Math.max(1e-6, xs[i]); break; }
      const fn = (s, p) => (p[0] * s) / Math.max(1e-12, p[1] + s);
      const res = lmFit(xs, ys, [v0, k0], fn, { lb: [1e-9, 1e-9] });
      return {
        model: 'mm', vmax: res.params[0], km: res.params[1],
        seVmax: res.se[0], seKm: res.se[1],
        r2: res.r2, rmse: res.rmse, xs, ys,
        predict: s => fn(s, res.params)
      };
    }

    if(model === 'hill'){
      const v0 = Math.max(1e-6, yMax * 1.1);
      let k0 = xs[Math.floor(xs.length / 2)] || 1;
      for(let i = 0; i < xs.length; i++) if(ys[i] >= 0.5 * yMax){ k0 = Math.max(1e-6, xs[i]); break; }
      const fn = (s, p) => {
        if(s <= 0) return 0;
        const sp = Math.pow(s, p[2]), kp = Math.pow(p[1], p[2]);
        return (p[0] * sp) / Math.max(1e-15, kp + sp);
      };
      const res = lmFit(xs, ys, [v0, k0, 1.2], fn, { lb: [1e-9, 1e-9, 0.1], ub: [1e12, 1e12, 12] });
      return {
        model: 'hill', vmax: res.params[0], k05: res.params[1], hillN: res.params[2],
        seVmax: res.se[0], seK05: res.se[1], seHillN: res.se[2],
        r2: res.r2, rmse: res.rmse, xs, ys,
        predict: s => fn(s, res.params)
      };
    }

    // 4PL Dose-Response: use log10(conc) internally if concMode !== 'log10'
    const isLogX = opts.concMode === 'log10';
    const logX = isLogX ? xs.slice() : xs.map(v => Math.log10(Math.max(1e-15, v)));
    const midLog = 0.5 * (__psMin(logX) + __psMax(logX));
    const rising = ys[ys.length - 1] >= ys[0];
    const b0 = __psMin(ys), t0 = __psMax(ys), h0 = rising ? 1.0 : -1.0;
    const fnLog = (lx, p) => p[0] + (p[1] - p[0]) / (1 + Math.pow(10, (p[2] - lx) * p[3]));
    const res = lmFit(logX, ys, [b0, t0, midLog, h0], fnLog, { lb: [-1e12, -1e12, __psMin(logX) - 6, -12], ub: [1e12, 1e12, __psMax(logX) + 6, 12] });
    const logEC50 = res.params[2], ec50 = Math.pow(10, logEC50), seLog = res.se[2];
    const tMult = 1.96;
    return {
      model: '4pl', isLogX,
      bottom: res.params[0], top: res.params[1], logEC50, ec50, hillSlope: res.params[3],
      seLogEC50: seLog,
      ci95EC50: Number.isFinite(seLog) ? [Math.pow(10, logEC50 - tMult * seLog), Math.pow(10, logEC50 + tMult * seLog)] : [NaN, NaN],
      r2: res.r2, rmse: res.rmse, xs, logX, ys,
      predict: xv => fnLog(isLogX ? xv : Math.log10(Math.max(1e-15, xv)), res.params)
    };
  }

  /* ---- SVG Renderers ---- */
  function dfPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', grid: '#334155', pri: '#60a5fa', sec: '#34d399', fit: '#f87171', violet: '#a78bfa' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', grid: '#cbd5e1', pri: '#1e3a8a', sec: '#059669', fit: '#dc2626', violet: '#7c3aed' };
  }
  function svgWrap(w, h, inner){
    const p = dfPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderCvSvg(cv, rs){
    const p = dfPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    if(cv){
      const xLo = __psMin(cv.E), xHi = __psMax(cv.E), yLo = __psMin(cv.I), yHi = __psMax(cv.I);
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
      out += '<line x1="'+pad.l+'" y1="'+py(0).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(0).toFixed(1)+'" stroke="'+p.grid+'" stroke-dasharray="3,2"/>';
      const pts = cv.E.map((e, i) => px(e).toFixed(1)+','+py(cv.I[i]).toFixed(1)).join(' ');
      out += '<polyline fill="none" stroke="'+p.pri+'" stroke-width="1.9" points="'+pts+'"/>';
      out += '<circle cx="'+px(cv.epa).toFixed(1)+'" cy="'+py(cv.ipa).toFixed(1)+'" r="4.2" fill="'+p.fit+'"/>';
      out += '<circle cx="'+px(cv.epc).toFixed(1)+'" cy="'+py(cv.ipc).toFixed(1)+'" r="4.2" fill="'+p.sec+'"/>';
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">CV Trace (Delta Ep='+fmt(cv.deltaEpmV,1)+' mV, E1/2='+fmt(cv.eHalf,3)+')</text>';
    } else if(rs){
      const xLo = 0, xHi = __psMax(rs.sqrtNu) * 1.1, yLo = 0, yHi = __psMax(rs.ipA) * 1.15;
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
      out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(rs.intercept+rs.slope*xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(rs.intercept+rs.slope*xHi).toFixed(1)+'" stroke="'+p.violet+'" stroke-width="2"/>';
      rs.sqrtNu.forEach((s, i) => out += '<circle cx="'+px(s).toFixed(1)+'" cy="'+py(rs.ipA[i]).toFixed(1)+'" r="3.8" fill="'+p.pri+'"/>');
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Randles-Sevcik Ip vs sqrt(nu): D='+fmt(rs.diffCoeff,3)+' cm2/s</text>';
    }
    return svgWrap(W, H, out);
  }

  function renderEisSvg(eis){
    const p = dfPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = Math.min(0, eis.rs * 0.9, __psMin(eis.zReal)), xHi = Math.max(eis.rs + eis.rct * 1.15, __psMax(eis.zReal)) * 1.05;
    const yHi = Math.max(eis.radius * 1.25, __psMax(eis.zNeg)) * 1.1;
    const scale = Math.min(pw / Math.max(1e-9, xHi - xLo), ph / Math.max(1e-9, yHi));
    const px = v => pad.l + (v - xLo) * scale;
    const py = v => pad.t + ph - v * scale;
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    // Semicircle curve above Z''=0
    const arc = [];
    for(let a = Math.PI; a >= 0; a -= Math.PI / 48){
      const zx = eis.xc + eis.radius * Math.cos(a), zy = eis.yc + eis.radius * Math.sin(a);
      if(zy >= -0.02 * eis.radius) arc.push(px(zx).toFixed(1)+','+py(zy).toFixed(1));
    }
    if(arc.length > 1) out += '<polyline fill="none" stroke="'+p.fit+'" stroke-width="2" points="'+arc.join(' ')+'"/>';
    eis.zReal.forEach((zr, i) => out += '<circle cx="'+px(zr).toFixed(1)+'" cy="'+py(eis.zNeg[i]).toFixed(1)+'" r="3.2" fill="'+ (i < eis.semiPoints ? p.pri : p.sec) +'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Nyquist Semicircle (Rs='+fmt(eis.rs,2)+' Ohm, Rct='+fmt(eis.rct,2)+' Ohm)</text>';
    return svgWrap(W, H, out);
  }

  function renderTaucSvg(t){
    const p = dfPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = Math.min(t.eg * 0.92, __psMin(t.hv)), xHi = __psMax(t.hv) * 1.03;
    const yLo = 0, yHi = __psMax(t.tauc) * 1.08;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    const curve = t.hv.map((h, i) => px(h).toFixed(1)+','+py(t.tauc[i]).toFixed(1)).join(' ');
    out += '<polyline fill="none" stroke="'+p.pri+'" stroke-width="1.8" points="'+curve+'"/>';
    const xEnd = Math.min(xHi, t.winHi * 1.06);
    out += '<line x1="'+px(t.eg).toFixed(1)+'" y1="'+py(0).toFixed(1)+'" x2="'+px(xEnd).toFixed(1)+'" y2="'+py(t.intercept + t.slope * xEnd).toFixed(1)+'" stroke="'+p.fit+'" stroke-width="2" stroke-dasharray="5,3"/>';
    out += '<circle cx="'+px(t.eg).toFixed(1)+'" cy="'+py(0).toFixed(1)+'" r="4.5" fill="'+p.fit+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Tauc Plot (Bandgap Eg = '+fmt(t.eg,3)+' eV, R2 = '+t.r2.toFixed(4)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderXrdSvg(xrd){
    const p = dfPal(), W = 450, H = 250, pad = { l: 50, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    if(xrd.wh && xrd.rows.length >= 2){
      const xs = xrd.rows.map(r => r.xWh), ys = xrd.rows.map(r => r.yWh);
      const xLo = 0, xHi = __psMax(xs) * 1.12, yLo = Math.min(0, xrd.wh.intercept, __psMin(ys)) * 0.9, yHi = __psMax(ys) * 1.15;
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
      out += '<line x1="'+px(0).toFixed(1)+'" y1="'+py(xrd.wh.intercept).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(xrd.wh.intercept + xrd.wh.microstrain * xHi).toFixed(1)+'" stroke="'+p.violet+'" stroke-width="2"/>';
      xrd.rows.forEach(r => out += '<circle cx="'+px(r.xWh).toFixed(1)+'" cy="'+py(r.yWh).toFixed(1)+'" r="4" fill="'+p.pri+'"/>');
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Williamson-Hall (D_WH='+fmt(xrd.wh.dWhNm,1)+' nm, strain='+fmt(xrd.wh.microstrain,4)+')</text>';
    } else {
      const xLo = __psMin(xrd.rows.map(r => r.twoTheta)) - 5, xHi = __psMax(xrd.rows.map(r => r.twoTheta)) + 5;
      const yHi = __psMax(xrd.rows.map(r => r.scherrerNm)) * 1.2;
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - v / Math.max(1e-9, yHi));
      xrd.rows.forEach(r => out += '<rect x="'+(px(r.twoTheta)-8).toFixed(1)+'" y="'+py(r.scherrerNm).toFixed(1)+'" width="16" height="'+(pad.t+ph-py(r.scherrerNm)).toFixed(1)+'" fill="'+p.pri+'"/>');
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Scherrer Grain Size = '+fmt(xrd.meanScherrerNm,2)+' nm</text>';
    }
    return svgWrap(W, H, out);
  }

  function renderBioSvg(bio){
    const p = dfPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xPlot = bio.model === '4pl' ? bio.logX : bio.xs;
    const xLo = __psMin(xPlot), xHi = __psMax(xPlot);
    const yLo = __psMin(bio.ys), yHi = __psMax(bio.ys);
    const ySpan = Math.max(1e-9, yHi - yLo), y0 = yLo - 0.1 * ySpan, y1 = yHi + 0.1 * ySpan;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - y0) / (y1 - y0));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    const curvePts = [];
    for(let i = 0; i <= 80; i++){
      const xv = xLo + (i / 80) * (xHi - xLo);
      const yPred = bio.model === '4pl' ? bio.predict(bio.isLogX ? xv : Math.pow(10, xv)) : bio.predict(xv);
      curvePts.push(px(xv).toFixed(1)+','+py(yPred).toFixed(1));
    }
    out += '<polyline fill="none" stroke="'+p.fit+'" stroke-width="2" points="'+curvePts.join(' ')+'"/>';
    xPlot.forEach((xv, i) => out += '<circle cx="'+px(xv).toFixed(1)+'" cy="'+py(bio.ys[i]).toFixed(1)+'" r="3.6" fill="'+p.pri+'"/>');
    if(bio.model === '4pl'){
      out += '<line x1="'+px(bio.logEC50).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(bio.logEC50).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.sec+'" stroke-dasharray="4,3"/>';
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">4PL Dose-Response (EC50='+fmt(bio.ec50,4)+', Hill='+fmt(bio.hillSlope,2)+', R2='+bio.r2.toFixed(4)+')</text>';
    } else if(bio.model === 'mm'){
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Michaelis-Menten (Vmax='+fmt(bio.vmax,3)+', Km='+fmt(bio.km,3)+', R2='+bio.r2.toFixed(4)+')</text>';
    } else {
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Hill Kinetics (Vmax='+fmt(bio.vmax,3)+', K0.5='+fmt(bio.k05,3)+', n='+fmt(bio.hillN,2)+')</text>';
    }
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'cv', lastResHtml = '', lastCurveExport = null;

  function ensureModal(){
    if(modalBuilt && $('psDomainFitBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psDomainFitBack';
    d.innerHTML =
      '<div id="psDomainFitBox" role="dialog" aria-label="PlotStudio Domain Science Curve Fitting Pro">' +
        '<div id="psDfHead"><span>PlotStudio Domain Science Curve Fitting Pro <span class="ps-df-badge">CV / Randles-Sevcik · EIS Nyquist · Tauc Eg · XRD Scherrer/W-H · MM / Hill / 4PL EC50</span></span><button id="psDfClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psDfTabs">' +
          '<button class="ps-df-tab active" data-tab="cv" type="button">CV &amp; Randles-Sevcik</button>' +
          '<button class="ps-df-tab" data-tab="eis" type="button">EIS Nyquist / Randles</button>' +
          '<button class="ps-df-tab" data-tab="tauc" type="button">UV-Vis Tauc Eg</button>' +
          '<button class="ps-df-tab" data-tab="xrd" type="button">XRD Scherrer / W-H</button>' +
          '<button class="ps-df-tab" data-tab="bio" type="button">Enzyme MM / Hill / EC50</button>' +
        '</div>' +
        '<div id="psDfBody">' +
          '<div class="ps-df-pane active" data-pane="cv">' +
            '<div class="ps-df-card"><div class="ps-df-grid">' +
              '<div class="ps-df-fld"><label>Mode</label><select id="psDfCvMode"><option value="single" selected>Single CV Trace (E, I)</option><option value="randles">Multi-Scan Randles-Sevcik (nu, Ip)</option></select></div>' +
              '<div class="ps-df-fld"><label>X Col (E or Scan Rate)</label><select id="psDfCvX"></select></div>' +
              '<div class="ps-df-fld"><label>Y Col (I or Peak Ip)</label><select id="psDfCvY"></select></div>' +
              '<div class="ps-df-fld"><label>n e- / Area(cm2) / Conc(mM) / v(V/s)</label><input id="psDfCvMeta" type="text" value="1, 0.0707, 1.0, 0.05"></div>' +
              '<div class="ps-df-fld"><button id="psDfCvRun" type="button" class="btn primary" style="height:27px">Analyze CV / RS</button></div>' +
            '</div></div>' +
            '<div id="psDfCvKpis" class="ps-df-kpis"></div>' +
            '<div class="ps-df-split"><div id="psDfCvTbl" class="ps-df-tbl-wrap"></div><div id="psDfCvSvg" class="ps-df-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-df-pane" data-pane="eis">' +
            '<div class="ps-df-card"><div class="ps-df-grid">' +
              '<div class="ps-df-fld"><label>Z Real (Ohm)</label><select id="psDfEisXr"></select></div>' +
              '<div class="ps-df-fld"><label>Z Imag (-Z\'\' or Z\'\')</label><select id="psDfEisXi"></select></div>' +
              '<div class="ps-df-fld"><label>Freq Hz (optional)</label><select id="psDfEisFreq"></select></div>' +
              '<div class="ps-df-fld"><button id="psDfEisRun" type="button" class="btn primary" style="height:27px">Fit Randles Semicircle</button></div>' +
            '</div></div>' +
            '<div id="psDfEisKpis" class="ps-df-kpis"></div>' +
            '<div class="ps-df-split"><div id="psDfEisTbl" class="ps-df-tbl-wrap"></div><div id="psDfEisSvg" class="ps-df-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-df-pane" data-pane="tauc">' +
            '<div class="ps-df-card"><div class="ps-df-grid">' +
              '<div class="ps-df-fld"><label>Wavelength (nm)</label><select id="psDfTaucX"></select></div>' +
              '<div class="ps-df-fld"><label>Absorbance / alpha</label><select id="psDfTaucY"></select></div>' +
              '<div class="ps-df-fld"><label>Transition Type</label><select id="psDfTaucType"><option value="direct" selected>Direct Allowed (n=2)</option><option value="indirect">Indirect Allowed (n=1/2)</option><option value="direct_forb">Direct Forbidden (n=2/3)</option><option value="indirect_forb">Indirect Forbidden (n=1/3)</option></select></div>' +
              '<div class="ps-df-fld"><button id="psDfTaucRun" type="button" class="btn primary" style="height:27px">Solve Bandgap Eg</button></div>' +
            '</div></div>' +
            '<div id="psDfTaucKpis" class="ps-df-kpis"></div>' +
            '<div class="ps-df-split"><div id="psDfTaucTbl" class="ps-df-tbl-wrap"></div><div id="psDfTaucSvg" class="ps-df-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-df-pane" data-pane="xrd">' +
            '<div class="ps-df-card"><div class="ps-df-grid">' +
              '<div class="ps-df-fld"><label>Input Type</label><select id="psDfXrdMode"><option value="peaks" selected>Peak Table (2theta, FWHM)</option><option value="pattern">Raw Pattern (2theta, Counts)</option></select></div>' +
              '<div class="ps-df-fld"><label>2theta (deg)</label><select id="psDfXrdX"></select></div>' +
              '<div class="ps-df-fld"><label>FWHM (deg) / Counts</label><select id="psDfXrdY"></select></div>' +
              '<div class="ps-df-fld"><label>lambda(nm), K, beta_inst</label><input id="psDfXrdMeta" type="text" value="0.15406, 0.9, 0.0"></div>' +
              '<div class="ps-df-fld"><button id="psDfXrdRun" type="button" class="btn primary" style="height:27px">Run Scherrer &amp; W-H</button></div>' +
            '</div></div>' +
            '<div id="psDfXrdKpis" class="ps-df-kpis"></div>' +
            '<div class="ps-df-split"><div id="psDfXrdTbl" class="ps-df-tbl-wrap"></div><div id="psDfXrdSvg" class="ps-df-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-df-pane" data-pane="bio">' +
            '<div class="ps-df-card"><div class="ps-df-grid">' +
              '<div class="ps-df-fld"><label>Kinetic Model</label><select id="psDfBioModel"><option value="4pl" selected>4PL Dose-Response (EC50/IC50)</option><option value="mm">Michaelis-Menten (Vmax, Km)</option><option value="hill">Hill Equation (K0.5, n)</option></select></div>' +
              '<div class="ps-df-fld"><label>Conc / [S] Column</label><select id="psDfBioX"></select></div>' +
              '<div class="ps-df-fld"><label>Response / Rate Column</label><select id="psDfBioY"></select></div>' +
              '<div class="ps-df-fld"><label>X Scale (4PL)</label><select id="psDfBioScale"><option value="linear" selected>Linear Conc (&gt;0)</option><option value="log10">Already log10(Conc)</option></select></div>' +
              '<div class="ps-df-fld"><button id="psDfBioRun" type="button" class="btn primary" style="height:27px">Fit Kinetic / EC50</button></div>' +
            '</div></div>' +
            '<div id="psDfBioKpis" class="ps-df-kpis"></div>' +
            '<div class="ps-df-split"><div id="psDfBioTbl" class="ps-df-tbl-wrap"></div><div id="psDfBioSvg" class="ps-df-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psDfFoot">' +
          '<span id="psDfStatus" class="ps-df-status">Ready — select domain columns and run curve model.</span>' +
          '<button id="psDfExportBtn" type="button" class="btn">Export Fit Col</button>' +
          '<button id="psDfReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psDfClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psDfTabs .ps-df-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psDfTabs .ps-df-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psDfBody .ps-df-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return null;
      const out = [];
      for(let r = 0; r < nr; r++){
        if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const v = parseFloat(cols[ci].values[r]);
        if(Number.isFinite(v)) out.push(v);
      }
      return out;
    };
    const getPairs = (xi, yi) => {
      const cols = window.columns || [], nr = window.numRows || 0;
      const x = [], y = [];
      for(let r = 0; r < nr; r++){
        if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const a = parseFloat(cols[xi].values[r]), b = parseFloat(cols[yi].values[r]);
        if(Number.isFinite(a) && Number.isFinite(b)){ x.push(a); y.push(b); }
      }
      return { x, y };
    };
    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-df-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psDfCvRun').onclick = () => {
      try{
        const p = getPairs(Number($('psDfCvX').value), Number($('psDfCvY').value));
        const mode = $('psDfCvMode').value;
        const rawMeta = $('psDfCvMeta').value || ''; const parts = rawMeta.split(/[,\s]+/).map(s => parseFloat(s));
        if(mode === 'single'){
          const sr = (Number.isFinite(parts[3]) && parts[3] > 0) ? parts[3] : (Number.isFinite(parts[0]) && parts.filter(Number.isFinite).length === 1 && parts[0] > 0 ? parts[0] : 0.05); const cv = cvPro(p.x, p.y, { scanRateVs: /mV\/?s/i.test(rawMeta) ? sr * 1e-3 : sr });
          renderKpis('psDfCvKpis', [
            ['Epa / Ipa', fmt(cv.epa,3)+' / '+fmt(cv.ipa,4)],
            ['Epc / Ipc', fmt(cv.epc,3)+' / '+fmt(cv.ipc,4)],
            ['Delta Ep (mV)', fmt(cv.deltaEpmV,1)],
            ['Reversibility', cv.reversibility, cv.reversibility.startsWith('Rev') ? 'ps-df-ok' : '']
          ]);
          lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>CV Metric</th><th>Value</th></tr></thead><tbody>' +
            '<tr><td>Anodic Peak (Epa, Ipa)</td><td>'+fmt(cv.epa,4)+', '+fmt(cv.ipa,5)+'</td></tr>' +
            '<tr><td>Cathodic Peak (Epc, Ipc)</td><td>'+fmt(cv.epc,4)+', '+fmt(cv.ipc,5)+'</td></tr>' +
            '<tr><td>Peak Separation Delta Ep</td><td>'+fmt(cv.deltaEpmV,2)+' mV</td></tr>' +
            '<tr><td>Formal E1/2</td><td>'+fmt(cv.eHalf,4)+'</td></tr>' +
            '<tr><td>|Ipa/Ipc| Ratio / Q (C)</td><td>'+fmt(cv.ratio,3)+' / '+fmt(cv.chargeC,4)+'</td></tr></tbody></table>';
          $('psDfCvTbl').innerHTML = lastResHtml;
          $('psDfCvSvg').innerHTML = renderCvSvg(cv, null);
          lastCurveExport = { name: 'CV_Trace', x: cv.E, y: cv.I };
          $('psDfStatus').textContent = 'CV analyzed: Delta Ep = ' + fmt(cv.deltaEpmV, 1) + ' mV (' + cv.reversibility + ').';
        } else {
          const rs = randlesSevcikPro(p.x, p.y, { nElectrons: parts[0] || 1, areaCm2: parts[1] || 0.0707, concMm: parts[2] || 1.0, rateUnit: /mV/i.test(rawMeta) ? 'mVs' : 'Vs', currUnit: /uA/i.test(rawMeta) ? 'uA' : (/mA/i.test(rawMeta) ? 'mA' : 'A') });
          renderKpis('psDfCvKpis', [
            ['Diffusion D (cm2/s)', fmt(rs.diffCoeff, 4), 'ps-df-ok'],
            ['RS Slope', fmt(rs.slope, 5)],
            ['Log-Log Slope', fmt(rs.logSlope, 3) + ' (' + rs.mechanism + ')'],
            ['R^2', rs.r2.toFixed(5)]
          ]);
          lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>Randles-Sevcik</th><th>Value</th></tr></thead><tbody>' +
            '<tr><td>Diffusion Coeff D (cm2/s)</td><td>'+fmt(rs.diffCoeff,5)+'</td></tr>' +
            '<tr><td>Slope (A / (V/s)^0.5)</td><td>'+fmt(rs.slope,5)+'</td></tr>' +
            '<tr><td>d log(Ip)/d log(nu)</td><td>'+fmt(rs.logSlope,4)+' ('+rs.mechanism+')</td></tr>' +
            '<tr><td>R^2</td><td>'+rs.r2.toFixed(5)+'</td></tr></tbody></table>';
          $('psDfCvTbl').innerHTML = lastResHtml;
          $('psDfCvSvg').innerHTML = renderCvSvg(null, rs);
          lastCurveExport = { name: 'RS_Fit', x: rs.sqrtNu, y: rs.sqrtNu.map(s => rs.intercept + rs.slope * s) };
          $('psDfStatus').textContent = 'Randles-Sevcik: D = ' + fmt(rs.diffCoeff, 4) + ' cm2/s (' + rs.mechanism + ').';
        }
      }catch(e){ $('psDfStatus').textContent = 'CV notice: ' + e.message; }
    };

    $('psDfEisRun').onclick = () => {
      try{
        const p = getPairs(Number($('psDfEisXr').value), Number($('psDfEisXi').value));
        const fIdx = Number($('psDfEisFreq').value);
        const freq = fIdx >= 0 ? getCol(fIdx) : null;
        const eis = eisRandlesPro(p.x, p.y, freq, { negateZpp: 'auto' });
        renderKpis('psDfEisKpis', [
          ['Rs (Ohm)', fmt(eis.rs, 4)],
          ['Rct (Ohm)', fmt(eis.rct, 4), 'ps-df-ok'],
          ['Cdl (F)', Number.isFinite(eis.cdl) ? fmt(eis.cdl, 4) : 'Need Freq'],
          ['Depress / n_CPE', fmt(eis.depAngleDeg, 2) + ' deg / ' + fmt(eis.nCpe, 3)]
        ]);
        lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>EIS Randles Param</th><th>Estimate</th></tr></thead><tbody>' +
          '<tr><td>Solution Resistance Rs</td><td>'+fmt(eis.rs,4)+' Ohm</td></tr>' +
          '<tr><td>Charge Transfer Rct</td><td>'+fmt(eis.rct,4)+' Ohm</td></tr>' +
          '<tr><td>Circle Center (xc, yc)</td><td>('+fmt(eis.xc,3)+', '+fmt(eis.yc,3)+'), R='+fmt(eis.radius,3)+'</td></tr>' +
          '<tr><td>Apex Freq f_max / Cdl</td><td>'+(Number.isFinite(eis.fMax)?fmt(eis.fMax,3)+' Hz / '+fmt(eis.cdl,4)+' F':'—')+'</td></tr>' +
          '<tr><td>Depression Angle / n_CPE</td><td>'+fmt(eis.depAngleDeg,2)+' deg / '+fmt(eis.nCpe,3)+'</td></tr></tbody></table>';
        $('psDfEisTbl').innerHTML = lastResHtml;
        $('psDfEisSvg').innerHTML = renderEisSvg(eis);
        lastCurveExport = { name: 'EIS_Semi', x: eis.zReal, y: eis.zNeg };
        $('psDfStatus').textContent = 'EIS fitted: Rs=' + fmt(eis.rs, 3) + ' Ohm, Rct=' + fmt(eis.rct, 3) + ' Ohm.';
      }catch(e){ $('psDfStatus').textContent = 'EIS notice: ' + e.message; }
    };

    $('psDfTaucRun').onclick = () => {
      try{
        const p = getPairs(Number($('psDfTaucX').value), Number($('psDfTaucY').value));
        const t = taucBandgapPro(p.x, p.y, { transition: $('psDfTaucType').value });
        renderKpis('psDfTaucKpis', [
          ['Bandgap Eg (eV)', fmt(t.eg, 4) + ' +/- ' + fmt(t.seEg, 3), 'ps-df-ok'],
          ['Linear Window (eV)', fmt(t.winLo, 2) + ' .. ' + fmt(t.winHi, 2)],
          ['Urbach Tail Eu (eV)', Number.isFinite(t.urbachEu) ? fmt(t.urbachEu, 4) : '—'],
          ['Window R^2', t.r2.toFixed(5)]
        ]);
        lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>Tauc Parameter</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Bandgap Eg (eV)</td><td>'+fmt(t.eg,4)+' +/- '+fmt(t.seEg,4)+'</td></tr>' +
          '<tr><td>Transition (exponent p)</td><td>'+esc(t.transition)+' (p='+fmt(t.p,3)+')</td></tr>' +
          '<tr><td>Fit Window [hv_lo, hv_hi]</td><td>['+fmt(t.winLo,3)+', '+fmt(t.winHi,3)+'] eV</td></tr>' +
          '<tr><td>Urbach Energy Eu (eV)</td><td>'+fmt(t.urbachEu,4)+'</td></tr>' +
          '<tr><td>R^2</td><td>'+t.r2.toFixed(5)+'</td></tr></tbody></table>';
        $('psDfTaucTbl').innerHTML = lastResHtml;
        $('psDfTaucSvg').innerHTML = renderTaucSvg(t);
        lastCurveExport = { name: 'Tauc_Curve', x: t.hv, y: t.tauc };
        $('psDfStatus').textContent = 'Tauc bandgap: Eg = ' + fmt(t.eg, 4) + ' eV.';
      }catch(e){ $('psDfStatus').textContent = 'Tauc notice: ' + e.message; }
    };

    $('psDfXrdRun').onclick = () => {
      try{
        const p = getPairs(Number($('psDfXrdX').value), Number($('psDfXrdY').value));
        const meta = ($('psDfXrdMeta').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number);
        const xrd = xrdScherrerPro(p.x, p.y, { inputType: $('psDfXrdMode').value, lambdaNm: meta[0] || 0.15406, shapeK: meta[1] || 0.9, betaInstDeg: meta[2] || 0 });
        renderKpis('psDfXrdKpis', [
          ['Mean Scherrer D', fmt(xrd.meanScherrerNm, 2) + ' nm', 'ps-df-ok'],
          ['W-H D_WH', xrd.wh ? fmt(xrd.wh.dWhNm, 2) + ' nm' : 'Need >=2 peaks'],
          ['W-H Microstrain', xrd.wh ? fmt(xrd.wh.microstrain, 5) : '—'],
          ['Peaks / W-H R^2', xrd.rows.length + ' / ' + (xrd.wh ? xrd.wh.r2.toFixed(4) : '—')]
        ]);
        let tbl = '<table class="ps-df-tbl"><thead><tr><th>2theta (deg)</th><th>FWHM_corr</th><th>Scherrer D (nm)</th><th>4 sin(t)</th></tr></thead><tbody>';
        xrd.rows.forEach(r => tbl += '<tr><td>'+fmt(r.twoTheta,2)+'</td><td>'+fmt(r.fwhmCorrDeg,4)+'</td><td>'+fmt(r.scherrerNm,2)+'</td><td>'+fmt(r.xWh,4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psDfXrdTbl').innerHTML = tbl;
        $('psDfXrdSvg').innerHTML = renderXrdSvg(xrd);
        lastCurveExport = { name: 'XRD_WH', x: xrd.rows.map(r => r.xWh), y: xrd.rows.map(r => r.yWh) };
        $('psDfStatus').textContent = 'XRD complete: Mean Scherrer D = ' + fmt(xrd.meanScherrerNm, 2) + ' nm.';
      }catch(e){ $('psDfStatus').textContent = 'XRD notice: ' + e.message; }
    };

    $('psDfBioRun').onclick = () => {
      try{
        const p = getPairs(Number($('psDfBioX').value), Number($('psDfBioY').value));
        const model = $('psDfBioModel').value;
        const bio = enzymeKineticsPro(p.x, p.y, { model, concMode: $('psDfBioScale').value });
        if(model === '4pl'){
          renderKpis('psDfBioKpis', [
            ['EC50 / IC50', fmt(bio.ec50, 4), 'ps-df-ok'],
            ['log10(EC50)', fmt(bio.logEC50, 4) + ' +/- ' + fmt(bio.seLogEC50, 3)],
            ['Hill Slope', fmt(bio.hillSlope, 3)],
            ['R^2 / RMSE', bio.r2.toFixed(5) + ' / ' + fmt(bio.rmse, 3)]
          ]);
          lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>4PL Parameter</th><th>Estimate</th></tr></thead><tbody>' +
            '<tr><td>EC50 (95% CI)</td><td>'+fmt(bio.ec50,5)+' ['+fmt(bio.ci95EC50[0],4)+', '+fmt(bio.ci95EC50[1],4)+']</td></tr>' +
            '<tr><td>Bottom / Top</td><td>'+fmt(bio.bottom,4)+' / '+fmt(bio.top,4)+'</td></tr>' +
            '<tr><td>Hill Slope h</td><td>'+fmt(bio.hillSlope,4)+'</td></tr>' +
            '<tr><td>R^2 / RMSE</td><td>'+bio.r2.toFixed(5)+' / '+fmt(bio.rmse,4)+'</td></tr></tbody></table>';
        } else if(model === 'mm'){
          renderKpis('psDfBioKpis', [
            ['Vmax', fmt(bio.vmax, 4) + ' +/- ' + fmt(bio.seVmax, 3), 'ps-df-ok'],
            ['Km', fmt(bio.km, 4) + ' +/- ' + fmt(bio.seKm, 3)],
            ['k_cat proxy', fmt(bio.vmax / Math.max(1e-12, bio.km), 4)],
            ['R^2 / RMSE', bio.r2.toFixed(5) + ' / ' + fmt(bio.rmse, 3)]
          ]);
          lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>Michaelis-Menten</th><th>Estimate +/- SE</th></tr></thead><tbody>' +
            '<tr><td>Vmax</td><td>'+fmt(bio.vmax,5)+' +/- '+fmt(bio.seVmax,4)+'</td></tr>' +
            '<tr><td>Km</td><td>'+fmt(bio.km,5)+' +/- '+fmt(bio.seKm,4)+'</td></tr>' +
            '<tr><td>R^2 / RMSE</td><td>'+bio.r2.toFixed(5)+' / '+fmt(bio.rmse,4)+'</td></tr></tbody></table>';
        } else {
          renderKpis('psDfBioKpis', [
            ['Vmax', fmt(bio.vmax, 4), 'ps-df-ok'],
            ['K0.5', fmt(bio.k05, 4)],
            ['Hill Coeff n', fmt(bio.hillN, 3)],
            ['R^2 / RMSE', bio.r2.toFixed(5) + ' / ' + fmt(bio.rmse, 3)]
          ]);
          lastResHtml = '<table class="ps-df-tbl"><thead><tr><th>Hill Parameter</th><th>Estimate +/- SE</th></tr></thead><tbody>' +
            '<tr><td>Vmax</td><td>'+fmt(bio.vmax,5)+' +/- '+fmt(bio.seVmax,4)+'</td></tr>' +
            '<tr><td>K0.5</td><td>'+fmt(bio.k05,5)+' +/- '+fmt(bio.seK05,4)+'</td></tr>' +
            '<tr><td>Hill n</td><td>'+fmt(bio.hillN,4)+' +/- '+fmt(bio.seHillN,4)+'</td></tr></tbody></table>';
        }
        $('psDfBioTbl').innerHTML = lastResHtml;
        $('psDfBioSvg').innerHTML = renderBioSvg(bio);
        lastCurveExport = { name: 'BioFit_' + model, x: bio.xs, y: bio.xs.map(xv => bio.predict(xv)) };
        $('psDfStatus').textContent = 'Fitted ' + model.toUpperCase() + ' model (R^2 = ' + bio.r2.toFixed(4) + ').';
      }catch(e){ $('psDfStatus').textContent = 'Bio/Kinetics notice: ' + e.message; }
    };

    $('psDfExportBtn').onclick = () => {
      if(!lastCurveExport || !window.columns) return;
      const nr = Math.max(window.numRows || 0, lastCurveExport.y.length);
      window.numRows = nr;
      const vals = new Array(nr).fill('');
      for(let i = 0; i < lastCurveExport.y.length; i++) vals[i] = String(Number(lastCurveExport.y[i].toPrecision(6)));
      window.columns.push({ name: 'Fit' + (window.columns.length + 1), longName: lastCurveExport.name, type: 'Y', values: vals });
      if(typeof window.renderSheet === 'function') window.renderSheet();
      $('psDfStatus').textContent = 'Exported fitted column "' + lastCurveExport.name + '" to worksheet.';
    };

    $('psDfReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Domain Science Fit (' + activeTab.toUpperCase() + ')', category: 'DOMAIN FIT', html: lastResHtml || '<p>Run a model fit first.</p>' });
      $('psDfStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const pairs = [['psDfCvX',0],['psDfCvY',1],['psDfEisXr',0],['psDfEisXi',1],['psDfTaucX',0],['psDfTaucY',1],['psDfXrdX',0],['psDfXrdY',1],['psDfBioX',0],['psDfBioY',1]];
      pairs.forEach(([id, defIdx]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(defIdx, cols.length - 1)); }
      });
      if($('psDfEisFreq')){
        $('psDfEisFreq').innerHTML = '<option value="-1" selected>None</option>' + opts;
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'cv';
    const b = document.querySelector('#psDfTabs .ps-df-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psDomainFitBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psChemProBtn') || $('psLayerLinkBtn') || $('psReshapeProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psDomainFitBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psDomainFitBtn'; b.className = 'btn';
      b.textContent = 'Domain Science Fit...';
      b.title = 'CV Randles-Sevcik, EIS Nyquist, UV-Vis Tauc Bandgap, XRD Scherrer / W-H & MM / 4PL EC50';
      b.onclick = () => open({ tab: 'cv' });
      prevBtn.parentElement.appendChild(b);
    }
    const fitDrop = $('mAnFitSub_drop');
    if(fitDrop && !$('mAnDomainFitPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnDomainFitPro';
      mb.textContent = 'Domain Science (CV / EIS / Tauc / XRD / EC50)...';
      mb.onclick = () => open({ tab: 'cv' });
      fitDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psDomainFitMenuAdded){
      window.__psDomainFitMenuAdded = true;
      window._psAnalysis.add('Domain Curve Fitting (CV / EIS / Tauc / XRD / EC50)...', () => open({ tab: 'cv' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_DOMAIN_FIT_PRO = {
    cvPro, randlesSevcikPro, eisRandlesPro, taucBandgapPro, xrdScherrerPro, enzymeKineticsPro,
    open, installHooks
  };
  window.psOriginR3Step06Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v163', 273, 'PlotStudio Round 3 Step 6/10: Domain Science Pro — CV Randles-Sevcik, EIS Nyquist Semicircle, Tauc Bandgap Eg, XRD Scherrer / W-H & MM / Hill / 4PL EC50');
  }
})();
