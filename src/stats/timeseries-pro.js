/* ===== PlotStudio Round 3 Step 8/10: Time-Series Pro (PS_TIMESERIES_PRO) ===== */
(function(){
  if(window.PS_TIMESERIES_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e6 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  /* ---- Distributions ---- */
  function erf(x){
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function gammaUpperQ(a, x){
    if(x <= 0) return 1;
    if(x < a + 1){
      let ap = a, sum = 1 / a, del = sum;
      for(let n = 1; n <= 160; n++){
        ap += 1; del *= x / ap; sum += del;
        if(Math.abs(del) < Math.abs(sum) * 1e-12) break;
      }
      return Math.max(0, Math.min(1, 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a))));
    }
    let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
    for(let i = 1; i <= 160; i++){
      const an = -i * (i - a);
      b += 2; d = an * d + b; if(Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c; if(Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; const del = d * c; h *= del;
      if(Math.abs(del - 1) < 1e-12) break;
    }
    return Math.max(0, Math.min(1, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
  }
  const chi2P = (x, df) => x <= 0 || df <= 0 ? 1 : gammaUpperQ(0.5 * df, 0.5 * x);

  /* ---- 1. ACF / PACF & LJUNG-BOX ---- */
  function acfPacfPro(values, opts){
    opts = opts || {};
    const y = values.filter(Number.isFinite);
    const n = y.length;
    if(n < 8) throw new Error('ACF/PACF needs at least 8 time-series observations.');
    const maxLag = Math.max(2, Math.min(Math.floor(n / 2), Math.round(Number(opts.maxLag) || Math.min(24, Math.floor(n / 2)))));
    const ym = y.reduce((a, b) => a + b, 0) / n;
    let c0 = 0;
    for(let i = 0; i < n; i++) c0 += Math.pow(y[i] - ym, 2);
    if(c0 <= 0) throw new Error('Constant time series has zero variance.');

    const acf = [1];
    for(let k = 1; k <= maxLag; k++){
      let ck = 0;
      for(let t = k; t < n; t++) ck += (y[t] - ym) * (y[t - k] - ym);
      acf.push(ck / c0);
    }

    // Exact Durbin-Levinson recursion for PACF
    const pacf = [1];
    let phiPrev = [];
    for(let k = 1; k <= maxLag; k++){
      let num = acf[k], den = 1;
      for(let j = 1; j < k; j++){
        num -= phiPrev[j - 1] * acf[k - j];
        den -= phiPrev[j - 1] * acf[j];
      }
      const phiKK = Math.abs(den) > 1e-12 ? Math.max(-0.999, Math.min(0.999, num / den)) : 0;
      const phiCurr = new Array(k);
      for(let j = 1; j < k; j++) phiCurr[j - 1] = phiPrev[j - 1] - phiKK * phiPrev[k - j - 1];
      phiCurr[k - 1] = phiKK;
      pacf.push(phiKK);
      phiPrev = phiCurr;
    }

    // Bartlett 95% bands for ACF and 1.96/sqrt(N) for PACF
    const bartlett95 = [0];
    let sumSq = 0;
    for(let k = 1; k <= maxLag; k++){
      bartlett95.push(1.959964 * Math.sqrt((1 + 2 * sumSq) / n));
      sumSq += acf[k] * acf[k];
    }
    const pacfBand95 = 1.959964 / Math.sqrt(n);

    // Ljung-Box Q statistic
    const qLag = Math.min(maxLag, Math.max(1, Math.round(Number(opts.lbLag) || Math.min(10, maxLag))));
    let qStat = 0;
    for(let k = 1; k <= qLag; k++) qStat += (acf[k] * acf[k]) / Math.max(1, n - k);
    qStat *= n * (n + 2);
    const ljungBoxP = chi2P(qStat, qLag);

    const sigAcfLags = [], sigPacfLags = [];
    for(let k = 1; k <= maxLag; k++){
      if(Math.abs(acf[k]) > bartlett95[k]) sigAcfLags.push(k);
      if(Math.abs(pacf[k]) > pacfBand95) sigPacfLags.push(k);
    }
    return {
      n, maxLag, acf, pacf, bartlett95, pacfBand95,
      qLag, ljungBoxQ: qStat, ljungBoxP,
      sigAcfLags, sigPacfLags
    };
  }

  /* ---- 2. CLASSICAL SEASONAL DECOMPOSITION ---- */
  function decomposePro(values, opts){
    opts = opts || {};
    const y = values.filter(Number.isFinite);
    const n = y.length;
    const m = Math.max(2, Math.min(Math.floor(n / 2), Math.round(Number(opts.period) || 4)));
    const mode = opts.mode === 'multiplicative' ? 'multiplicative' : 'additive';
    if(n < 2 * m) throw new Error('Seasonal decomposition needs at least 2 full periods (' + (2 * m) + ' points).');
    if(mode === 'multiplicative' && y.some(v => v <= 0)) throw new Error('Multiplicative decomposition requires strictly positive values.');

    // Centered moving average trend (2 x m when even)
    const trend = new Array(n).fill(NaN);
    if(m % 2 === 1){
      const half = (m - 1) / 2;
      for(let t = half; t < n - half; t++){
        let s = 0;
        for(let k = -half; k <= half; k++) s += y[t + k];
        trend[t] = s / m;
      }
    } else {
      const half = m / 2;
      for(let t = half; t < n - half; t++){
        let s = 0.5 * y[t - half] + 0.5 * y[t + half];
        for(let k = -half + 1; k <= half - 1; k++) s += y[t + k];
        trend[t] = s / m;
      }
    }

    const detrended = y.map((v, i) => !Number.isFinite(trend[i]) ? NaN : (mode === 'multiplicative' ? v / trend[i] : v - trend[i]));
    const seasonBuckets = Array.from({ length: m }, () => []);
    for(let i = 0; i < n; i++) if(Number.isFinite(detrended[i])) seasonBuckets[i % m].push(detrended[i]);

    let seasonIndices = seasonBuckets.map(arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : (mode === 'multiplicative' ? 1 : 0));
    if(mode === 'multiplicative'){
      const meanIdx = seasonIndices.reduce((a, b) => a + b, 0) / m;
      seasonIndices = seasonIndices.map(v => v / (meanIdx || 1));
    } else {
      const meanIdx = seasonIndices.reduce((a, b) => a + b, 0) / m;
      seasonIndices = seasonIndices.map(v => v - meanIdx);
    }

    const seasonal = y.map((_, i) => seasonIndices[i % m]);
    const residual = y.map((v, i) => !Number.isFinite(trend[i]) ? NaN : (mode === 'multiplicative' ? v / (trend[i] * seasonal[i]) : v - trend[i] - seasonal[i]));
    const deseasonalized = y.map((v, i) => mode === 'multiplicative' ? v / seasonal[i] : v - seasonal[i]);

    const validIdx = [];
    for(let i = 0; i < n; i++) if(Number.isFinite(residual[i])) validIdx.push(i);
    const vari = arr => {
      if(arr.length < 2) return 0;
      const mn = arr.reduce((a, b) => a + b, 0) / arr.length;
      return arr.reduce((s, v) => s + (v - mn) * (v - mn), 0) / (arr.length - 1);
    };
    const rArr = validIdx.map(i => residual[i]);
    const vR = vari(rArr);
    const vTR = vari(validIdx.map(i => mode === 'multiplicative' ? Math.log(y[i] / seasonal[i]) : trend[i] + residual[i]));
    const vSR = vari(validIdx.map(i => mode === 'multiplicative' ? Math.log(y[i] / trend[i]) : seasonal[i] + residual[i]));
    const vRlog = mode === 'multiplicative' ? vari(rArr.map(v => Math.log(Math.max(1e-12, v)))) : vR;
    const trendStrength = Math.max(0, Math.min(1, 1 - vRlog / Math.max(1e-12, vTR)));
    const seasonalStrength = Math.max(0, Math.min(1, 1 - vRlog / Math.max(1e-12, vSR)));

    return { n, period: m, mode, y, trend, seasonal, residual, deseasonalized, seasonIndices, trendStrength, seasonalStrength };
  }

  /* ---- 3. HOLT-WINTERS EXPONENTIAL SMOOTHING & FORECAST FAN ---- */
  function evalHW(y, m, h, mode, alpha, beta, gamma){
    const n = y.length;
    const hasSeason = m >= 2 && n >= 2 * m && mode !== 'trend';
    const isMult = mode === 'multiplicative' && hasSeason;
    let L = hasSeason ? y.slice(0, m).reduce((a, b) => a + b, 0) / m : y[0];
    let B = 0;
    if(hasSeason){
      for(let i = 0; i < m; i++) B += (y[i + m] - y[i]) / m;
      B /= m;
    } else if(n >= 2){
      B = y[1] - y[0];
    }
    const S = hasSeason ? y.slice(0, m).map(v => isMult ? (v / Math.max(1e-9, L)) : (v - L)) : [0];
    const fitted = [];
    let sse = 0;
    for(let t = 0; t < n; t++){
      const sPrev = hasSeason ? S[t % m] : 0;
      const yHat = isMult ? (L + B) * sPrev : (L + B + sPrev);
      fitted.push(yHat);
      const err = y[t] - yHat;
      sse += err * err;
      const prevL = L;
      if(hasSeason){
        if(isMult){
          L = alpha * (y[t] / Math.max(1e-9, sPrev)) + (1 - alpha) * (L + B);
          B = beta * (L - prevL) + (1 - beta) * B;
          S[t % m] = gamma * (y[t] / Math.max(1e-9, L)) + (1 - gamma) * sPrev;
        } else {
          L = alpha * (y[t] - sPrev) + (1 - alpha) * (L + B);
          B = beta * (L - prevL) + (1 - beta) * B;
          S[t % m] = gamma * (y[t] - L) + (1 - gamma) * sPrev;
        }
      } else {
        L = alpha * y[t] + (1 - alpha) * (L + B);
        B = beta * (L - prevL) + (1 - beta) * B;
      }
    }
    const rmse = Math.sqrt(sse / n);
    const forecasts = [], lo80 = [], hi80 = [], lo95 = [], hi95 = [];
    for(let step = 1; step <= h; step++){
      const sIdx = hasSeason ? S[(n + step - 1) % m] : 0;
      const fc = isMult ? (L + step * B) * sIdx : (L + step * B + sIdx);
      const sigH = rmse * Math.sqrt(1 + (step - 1) * (alpha * alpha + (hasSeason ? gamma * gamma * 0.2 : 0) + step * beta * beta * 0.25));
      forecasts.push(fc);
      lo80.push(fc - 1.28155 * sigH); hi80.push(fc + 1.28155 * sigH);
      lo95.push(fc - 1.95996 * sigH); hi95.push(fc + 1.95996 * sigH);
    }
    return { rmse, sse, alpha, beta, gamma, level: L, trend: B, season: S.slice(), fitted, forecasts, lo80, hi80, lo95, hi95 };
  }

  function holtWintersPro(values, opts){
    opts = opts || {};
    const y = values.filter(Number.isFinite);
    const n = y.length;
    if(n < 6) throw new Error('Holt-Winters needs at least 6 observations.');
    const m = Math.max(1, Math.round(Number(opts.period) || 4));
    const h = Math.max(1, Math.min(60, Math.round(Number(opts.horizon) || 8)));
    const mode = opts.mode || (m >= 2 && n >= 2 * m ? 'additive' : 'trend');
    if(mode === 'multiplicative' && y.some(v => v <= 0)) throw new Error('Multiplicative Holt-Winters requires strictly positive series.');

    let best = null;
    if(opts.autoTune !== false){
      const aGrid = [0.15, 0.3, 0.5, 0.75], bGrid = [0.05, 0.2, 0.45], gGrid = (m >= 2 && mode !== 'trend') ? [0.1, 0.35, 0.65] : [0];
      for(const a of aGrid) for(const b of bGrid) for(const g of gGrid){
        const cand = evalHW(y, m, h, mode, a, b, g);
        if(Number.isFinite(cand.rmse) && (!best || cand.rmse < best.rmse)) best = cand;
      }
    } else {
      best = evalHW(y, m, h, mode, Number(opts.alpha) || 0.3, Number(opts.beta) || 0.1, Number(opts.gamma) || 0.2);
    }
    best.n = n; best.period = m; best.horizon = h; best.mode = mode; best.y = y;
    return best;
  }

  /* ---- 4. MANN-KENDALL TREND, SEN'S SLOPE & CHANGE-POINT DETECTION ---- */
  function trendChangepointPro(values, timeVec, opts){
    opts = opts || {};
    const pairs = [];
    for(let i = 0; i < values.length; i++){
      const yv = values[i], tv = Array.isArray(timeVec) && Number.isFinite(timeVec[i]) ? timeVec[i] : (i + 1);
      if(Number.isFinite(yv)) pairs.push([tv, yv]);
    }
    const n = pairs.length;
    if(n < 5) throw new Error('Trend/Change-point needs at least 5 observations.');
    const t = pairs.map(p => p[0]), y = pairs.map(p => p[1]);

    // Mann-Kendall S statistic and tie-adjusted variance
    let S = 0;
    const slopes = [];
    for(let i = 0; i < n - 1; i++){
      for(let j = i + 1; j < n; j++){
        const dy = y[j] - y[i], dt = t[j] - t[i];
        if(dy > 0) S++; else if(dy < 0) S--;
        if(Math.abs(dt) > 1e-12) slopes.push(dy / dt);
      }
    }
    const counts = new Map();
    y.forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
    let tieTerm = 0;
    counts.forEach(tp => { if(tp > 1) tieTerm += tp * (tp - 1) * (2 * tp + 5); });
    const varS = Math.max(1e-12, (n * (n - 1) * (2 * n + 5) - tieTerm) / 18);
    const sdS = Math.sqrt(varS);
    const mkZ = S > 0 ? (S - 1) / sdS : (S < 0 ? (S + 1) / sdS : 0);
    const mkP = Math.max(0, Math.min(1, 2 * (1 - normCdf(Math.abs(mkZ)))));
    const tau = S / (0.5 * n * (n - 1));

    // Theil-Sen slope & 95% confidence bounds
    slopes.sort((a, b) => a - b);
    const M = slopes.length;
    const med = arr => arr.length % 2 ? arr[(arr.length - 1) >> 1] : 0.5 * (arr[arr.length / 2 - 1] + arr[arr.length / 2]);
    const senSlope = med(slopes);
    const senIntercept = med(y.map((v, i) => v - senSlope * t[i]).sort((a, b) => a - b));
    const C = 1.959964 * sdS;
    const iLo = Math.max(0, Math.floor((M - C) / 2)), iHi = Math.min(M - 1, Math.ceil((M + C) / 2) - 1);
    const senLo = slopes[iLo], senHi = slopes[iHi];

    // Binary segmentation mean-shift detection with BIC penalty
    const minSeg = Math.max(3, Math.round(Number(opts.minSeg) || 4));
    const sseSeg = (a, b) => {
      const len = b - a;
      let mn = 0; for(let i = a; i < b; i++) mn += y[i]; mn /= len;
      let s = 0; for(let i = a; i < b; i++) s += (y[i] - mn) * (y[i] - mn);
      return { mn, sse: s };
    };
    const totVar = Math.max(1e-12, sseSeg(0, n).sse / n);
    const pen = 2.5 * Math.log(n) * totVar;
    const cps = [];
    function splitSeg(a, b){
      if(b - a < 2 * minSeg) return;
      const full = sseSeg(a, b);
      let bestIdx = -1, bestGain = 0, bestM1 = 0, bestM2 = 0;
      for(let k = a + minSeg; k <= b - minSeg; k++){
        const l = sseSeg(a, k), r = sseSeg(k, b);
        const gain = full.sse - (l.sse + r.sse);
        if(gain > bestGain){ bestGain = gain; bestIdx = k; bestM1 = l.mn; bestM2 = r.mn; }
      }
      if(bestIdx > 0 && bestGain > pen){
        cps.push({ index: bestIdx, tVal: t[bestIdx], meanBefore: bestM1, meanAfter: bestM2, delta: bestM2 - bestM1, sseReduction: bestGain });
        splitSeg(a, bestIdx);
        splitSeg(bestIdx, b);
      }
    }
    splitSeg(0, n);
    cps.sort((a, b) => a.index - b.index);

    return {
      n, t, y, mkS: S, mkZ, mkP, tau,
      direction: mkP < 0.05 ? (S > 0 ? 'Significant Increasing' : 'Significant Decreasing') : 'No Significant Trend',
      senSlope, senIntercept, senLo, senHi, changepoints: cps
    };
  }

  /* ---- SVG Renderers ---- */
  function tsPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', grid: '#334155', acf: '#818cf8', pacf: '#38bdf8', red: '#f87171', obs: '#e2e8f0', seas: '#38bdf8', res: '#34d399', fan: 'rgba(59,130,246,0.28)', hwBase: '#60a5fa', fitDash: '#94a3b8', fc: '#a78bfa' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', grid: '#cbd5e1', acf: '#4338ca', pacf: '#0284c7', red: '#dc2626', obs: '#1e293b', seas: '#0284c7', res: '#059669', fan: '#bfdbfe', hwBase: '#1e3a8a', fitDash: '#94a3b8', fc: '#7c3aed' };
  }
  function svgWrap(w, h, inner){
    const p = tsPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderAcfSvg(ap){
    const p = tsPal(), W = 450, H = 250, pad = { l: 42, r: 14, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const py = v => pad.t + 0.5 * ph * (1 - Math.max(-1, Math.min(1, v)));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(0).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(0).toFixed(1)+'" stroke="'+p.frame+'"/>';
    const bPtsHi = [], bPtsLo = [];
    const bw = pw / ap.maxLag;
    for(let k = 1; k <= ap.maxLag; k++){
      const xc = pad.l + (k - 0.5) * bw;
      const yA = py(ap.acf[k]), yP = py(ap.pacf[k]), y0 = py(0);
      out += '<rect x="'+(xc-bw*0.28).toFixed(1)+'" y="'+Math.min(y0,yA).toFixed(1)+'" width="'+(bw*0.28).toFixed(1)+'" height="'+Math.abs(yA-y0).toFixed(1)+'" fill="'+p.acf+'"/>';
      out += '<rect x="'+(xc+0.5).toFixed(1)+'" y="'+Math.min(y0,yP).toFixed(1)+'" width="'+(bw*0.28).toFixed(1)+'" height="'+Math.abs(yP-y0).toFixed(1)+'" fill="'+p.pacf+'"/>';
      bPtsHi.push(xc.toFixed(1)+','+py(ap.bartlett95[k]).toFixed(1));
      bPtsLo.push(xc.toFixed(1)+','+py(-ap.bartlett95[k]).toFixed(1));
    }
    out += '<polyline fill="none" stroke="'+p.red+'" stroke-dasharray="4,2" points="'+bPtsHi.join(' ')+'"/>';
    out += '<polyline fill="none" stroke="'+p.red+'" stroke-dasharray="4,2" points="'+bPtsLo.join(' ')+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">ACF (Indigo) / PACF (Blue) + Bartlett 95% Band (LB Q='+fmt(ap.ljungBoxQ,2)+', p='+fmtP(ap.ljungBoxP)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderDecompSvg(dc){
    const p = tsPal(), W = 450, H = 250, pad = { l: 42, r: 12, t: 10, b: 22 };
    const pw = W - pad.l - pad.r, trackH = (H - pad.t - pad.b) / 3 - 4;
    const panels = [
      { label: 'Obs+Trend', data: dc.y, overlay: dc.trend, col: p.obs, ovCol: p.red },
      { label: 'Seasonal', data: dc.seasonal, col: p.seas },
      { label: 'Residual', data: dc.residual, col: p.res }
    ];
    let out = '';
    panels.forEach((pn, pi) => {
      const yTop = pad.t + pi * (trackH + 5);
      const valid = pn.data.filter(Number.isFinite);
      const lo = __psMin(valid), hi = __psMax(valid), sp = Math.max(1e-9, hi - lo);
      const px = i => pad.l + (i / Math.max(1, dc.n - 1)) * pw;
      const py = v => yTop + trackH * (1 - (v - lo) / sp);
      out += '<rect x="'+pad.l+'" y="'+yTop.toFixed(1)+'" width="'+pw+'" height="'+trackH.toFixed(1)+'" fill="none" stroke="'+p.grid+'"/>';
      const pts = []; pn.data.forEach((v, i) => { if(Number.isFinite(v)) pts.push(px(i).toFixed(1)+','+py(v).toFixed(1)); });
      if(pts.length > 1) out += '<polyline fill="none" stroke="'+pn.col+'" stroke-width="1.4" points="'+pts.join(' ')+'"/>';
      if(pn.overlay){
        const oPts = []; pn.overlay.forEach((v, i) => { if(Number.isFinite(v)) oPts.push(px(i).toFixed(1)+','+py(v).toFixed(1)); });
        if(oPts.length > 1) out += '<polyline fill="none" stroke="'+pn.ovCol+'" stroke-width="1.6" points="'+oPts.join(' ')+'"/>';
      }
      out += '<text x="'+(pad.l+4)+'" y="'+(yTop+10).toFixed(1)+'" font-size="8.5" fill="'+p.ink+'">'+pn.label+'</text>';
    });
    return svgWrap(W, H, out);
  }

  function renderHwSvg(hw){
    const p = tsPal(), W = 450, H = 250, pad = { l: 46, r: 14, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const totN = hw.n + hw.horizon;
    const yLo = Math.min(__psMin(hw.y), __psMin(hw.lo95)), yHi = Math.max(__psMax(hw.y), __psMax(hw.hi95));
    const sp = Math.max(1e-9, yHi - yLo);
    const px = i => pad.l + (i / Math.max(1, totN - 1)) * pw;
    const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * sp)) / (1.16 * sp));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    // 95% forecast polygon
    const upper = hw.hi95.map((v, k) => px(hw.n + k).toFixed(1)+','+py(v).toFixed(1));
    const lower = hw.lo95.map((v, k) => px(hw.n + k).toFixed(1)+','+py(v).toFixed(1)).reverse();
    out += '<polygon fill="'+p.fan+'" opacity="0.7" points="'+upper.concat(lower).join(' ')+'"/>';
    out += '<polyline fill="none" stroke="'+p.hwBase+'" stroke-width="1.7" points="'+hw.y.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
    out += '<polyline fill="none" stroke="'+p.fitDash+'" stroke-width="1.2" stroke-dasharray="3,2" points="'+hw.fitted.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
    const fcPts = [px(hw.n-1).toFixed(1)+','+py(hw.y[hw.n-1]).toFixed(1)].concat(hw.forecasts.map((v,k)=>px(hw.n+k).toFixed(1)+','+py(v).toFixed(1)));
    out += '<polyline fill="none" stroke="'+p.fc+'" stroke-width="2" points="'+fcPts.join(' ')+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Holt-Winters ('+hw.mode+', RMSE='+fmt(hw.rmse,3)+', +'+hw.horizon+' Forecast & 95% Fan)</text>';
    return svgWrap(W, H, out);
  }

  function renderTrendSvg(tr){
    const p = tsPal(), W = 450, H = 250, pad = { l: 46, r: 14, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = __psMin(tr.t), xHi = __psMax(tr.t), yLo = __psMin(tr.y), yHi = __psMax(tr.y);
    const spY = Math.max(1e-9, yHi - yLo);
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * spY)) / (1.16 * spY));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<polyline fill="none" stroke="'+p.pacf+'" stroke-width="1.6" points="'+tr.t.map((tv,i)=>px(tv).toFixed(1)+','+py(tr.y[i]).toFixed(1)).join(' ')+'"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(tr.senIntercept + tr.senSlope * xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(tr.senIntercept + tr.senSlope * xHi).toFixed(1)+'" stroke="'+p.red+'" stroke-width="1.8" stroke-dasharray="5,3"/>';
    tr.changepoints.forEach(cp => {
      out += '<line x1="'+px(cp.tVal).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(cp.tVal).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.fc+'" stroke-width="1.8" stroke-dasharray="3,2"/>';
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Sen Slope='+fmt(tr.senSlope,4)+' (MK p='+fmtP(tr.mkP)+', Change-Points='+tr.changepoints.length+')</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'acf', lastResHtml = '', lastExportCols = null;

  function ensureModal(){
    if(modalBuilt && $('psTsProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psTsProBack';
    d.innerHTML =
      '<div id="psTsProBox" role="dialog" aria-label="PlotStudio Time-Series Analysis Pro">' +
        '<div id="psTsHead"><span>PlotStudio Time-Series Analysis &amp; Forecasting Pro <span class="ps-ts-badge">ACF/PACF · Seasonal Decomp · Holt-Winters Fan · Mann-Kendall &amp; Change-Points</span></span><button id="psTsClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psTsTabs">' +
          '<button class="ps-ts-tab active" data-tab="acf" type="button">ACF / PACF Correlogram</button>' +
          '<button class="ps-ts-tab" data-tab="decomp" type="button">Seasonal Decomposition</button>' +
          '<button class="ps-ts-tab" data-tab="hw" type="button">Holt-Winters Forecast</button>' +
          '<button class="ps-ts-tab" data-tab="trend" type="button">Mann-Kendall &amp; Change-Points</button>' +
        '</div>' +
        '<div id="psTsBody">' +
          '<div class="ps-ts-pane active" data-pane="acf">' +
            '<div class="ps-ts-card"><div class="ps-ts-grid">' +
              '<div class="ps-ts-fld"><label>Time-Series Column</label><select id="psTsAcfCol"></select></div>' +
              '<div class="ps-ts-fld"><label>Max Lag</label><input id="psTsAcfLag" type="number" min="2" max="60" value="16"></div>' +
              '<div class="ps-ts-fld"><button id="psTsAcfRun" type="button" class="btn primary" style="height:27px">Compute ACF / PACF</button></div>' +
            '</div></div>' +
            '<div id="psTsAcfKpis" class="ps-ts-kpis"></div>' +
            '<div class="ps-ts-split"><div id="psTsAcfTbl" class="ps-ts-tbl-wrap"></div><div id="psTsAcfSvg" class="ps-ts-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ts-pane" data-pane="decomp">' +
            '<div class="ps-ts-card"><div class="ps-ts-grid">' +
              '<div class="ps-ts-fld"><label>Time-Series Column</label><select id="psTsDecCol"></select></div>' +
              '<div class="ps-ts-fld"><label>Seasonal Period m</label><input id="psTsDecPer" type="number" min="2" max="365" value="4"></div>' +
              '<div class="ps-ts-fld"><label>Model Mode</label><select id="psTsDecMode"><option value="additive" selected>Additive (Y = T + S + R)</option><option value="multiplicative">Multiplicative (Y = T*S*R)</option></select></div>' +
              '<div class="ps-ts-fld"><button id="psTsDecRun" type="button" class="btn primary" style="height:27px">Decompose Series</button></div>' +
            '</div></div>' +
            '<div id="psTsDecKpis" class="ps-ts-kpis"></div>' +
            '<div class="ps-ts-split"><div id="psTsDecTbl" class="ps-ts-tbl-wrap"></div><div id="psTsDecSvg" class="ps-ts-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ts-pane" data-pane="hw">' +
            '<div class="ps-ts-card"><div class="ps-ts-grid">' +
              '<div class="ps-ts-fld"><label>Time-Series Column</label><select id="psTsHwCol"></select></div>' +
              '<div class="ps-ts-fld"><label>Period m</label><input id="psTsHwPer" type="number" min="1" max="365" value="4"></div>' +
              '<div class="ps-ts-fld"><label>Forecast Horizon h</label><input id="psTsHwHor" type="number" min="1" max="60" value="6"></div>' +
              '<div class="ps-ts-fld"><label>Smoothing Type</label><select id="psTsHwMode"><option value="additive" selected>Additive Holt-Winters</option><option value="multiplicative">Multiplicative H-W</option><option value="trend">Holt Linear Trend</option></select></div>' +
              '<div class="ps-ts-fld"><button id="psTsHwRun" type="button" class="btn primary" style="height:27px">Fit &amp; Forecast</button></div>' +
            '</div></div>' +
            '<div id="psTsHwKpis" class="ps-ts-kpis"></div>' +
            '<div class="ps-ts-split"><div id="psTsHwTbl" class="ps-ts-tbl-wrap"></div><div id="psTsHwSvg" class="ps-ts-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ts-pane" data-pane="trend">' +
            '<div class="ps-ts-card"><div class="ps-ts-grid">' +
              '<div class="ps-ts-fld"><label>Time / X (optional)</label><select id="psTsTrX"></select></div>' +
              '<div class="ps-ts-fld"><label>Series Y Column</label><select id="psTsTrY"></select></div>' +
              '<div class="ps-ts-fld"><label>Min Segment Len</label><input id="psTsTrSeg" type="number" min="3" max="100" value="4"></div>' +
              '<div class="ps-ts-fld"><button id="psTsTrRun" type="button" class="btn primary" style="height:27px">Detect Trend &amp; Shifts</button></div>' +
            '</div></div>' +
            '<div id="psTsTrKpis" class="ps-ts-kpis"></div>' +
            '<div class="ps-ts-split"><div id="psTsTrTbl" class="ps-ts-tbl-wrap"></div><div id="psTsTrSvg" class="ps-ts-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psTsFoot">' +
          '<span id="psTsStatus" class="ps-ts-status">Ready — choose a time-series column to analyze.</span>' +
          '<button id="psTsExportBtn" type="button" class="btn">Export Output Cols</button>' +
          '<button id="psTsReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psTsClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psTsTabs .ps-ts-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psTsTabs .ps-ts-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psTsBody .ps-ts-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getNumCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      const out = [];
      for(let r = 0; r < nr; r++){ const v = parseFloat(cols[ci].values[r]); if(Number.isFinite(v)) out.push(v); }
      return out;
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-ts-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psTsAcfRun').onclick = () => {
      try{
        const y = getNumCol(Number($('psTsAcfCol').value));
        const ap = acfPacfPro(y, { maxLag: $('psTsAcfLag').value });
        renderKpis('psTsAcfKpis', [
          ['Lag-1 ACF / PACF', fmt(ap.acf[1], 4) + ' / ' + fmt(ap.pacf[1], 4)],
          ['Ljung-Box Q(k=' + ap.qLag + ')', fmt(ap.ljungBoxQ, 3)],
          ['White Noise p', fmtP(ap.ljungBoxP), ap.ljungBoxP >= 0.05 ? 'ps-ts-ok' : 'ps-ts-warn'],
          ['Sig Lags (ACF/PACF)', ap.sigAcfLags.length + ' / ' + ap.sigPacfLags.length]
        ]);
        let tbl = '<table class="ps-ts-tbl"><thead><tr><th>Lag</th><th>ACF</th><th>Bartlett 95%</th><th>PACF</th></tr></thead><tbody>';
        for(let k = 1; k <= ap.maxLag; k++) tbl += '<tr><td>'+k+'</td><td>'+fmt(ap.acf[k],4)+'</td><td>+/- '+fmt(ap.bartlett95[k],3)+'</td><td>'+fmt(ap.pacf[k],4)+'</td></tr>';
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psTsAcfTbl').innerHTML = tbl;
        $('psTsAcfSvg').innerHTML = renderAcfSvg(ap);
        lastExportCols = [{ name: 'ACF', vals: ap.acf.slice(1) }, { name: 'PACF', vals: ap.pacf.slice(1) }];
        $('psTsStatus').textContent = 'Correlogram computed (Ljung-Box Q=' + fmt(ap.ljungBoxQ, 2) + ', p=' + fmtP(ap.ljungBoxP) + ').';
      }catch(e){ $('psTsStatus').textContent = 'ACF notice: ' + e.message; }
    };

    $('psTsDecRun').onclick = () => {
      try{
        const y = getNumCol(Number($('psTsDecCol').value));
        const dc = decomposePro(y, { period: $('psTsDecPer').value, mode: $('psTsDecMode').value });
        renderKpis('psTsDecKpis', [
          ['Period / Mode', dc.period + ' (' + dc.mode + ')'],
          ['Trend Strength F_T', (dc.trendStrength * 100).toFixed(1) + '%', dc.trendStrength > 0.6 ? 'ps-ts-ok' : ''],
          ['Season Strength F_S', (dc.seasonalStrength * 100).toFixed(1) + '%', dc.seasonalStrength > 0.6 ? 'ps-ts-ok' : ''],
          ['Valid Residuals', String(dc.residual.filter(Number.isFinite).length)]
        ]);
        let tbl = '<table class="ps-ts-tbl"><thead><tr><th>Phase</th><th>Seasonal Index</th></tr></thead><tbody>';
        dc.seasonIndices.forEach((v, i) => tbl += '<tr><td>S['+(i+1)+']</td><td>'+fmt(v,4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psTsDecTbl').innerHTML = tbl;
        $('psTsDecSvg').innerHTML = renderDecompSvg(dc);
        lastExportCols = [{ name: 'Trend', vals: dc.trend }, { name: 'Seasonal', vals: dc.seasonal }, { name: 'Residual', vals: dc.residual }];
        $('psTsStatus').textContent = 'Seasonal decomposition complete (F_S = ' + (dc.seasonalStrength * 100).toFixed(1) + '%).';
      }catch(e){ $('psTsStatus').textContent = 'Decomp notice: ' + e.message; }
    };

    $('psTsHwRun').onclick = () => {
      try{
        const y = getNumCol(Number($('psTsHwCol').value));
        const hw = holtWintersPro(y, { period: $('psTsHwPer').value, horizon: $('psTsHwHor').value, mode: $('psTsHwMode').value });
        renderKpis('psTsHwKpis', [
          ['Opt (a, b, g)', fmt(hw.alpha,2)+', '+fmt(hw.beta,2)+', '+fmt(hw.gamma,2)],
          ['In-Sample RMSE', fmt(hw.rmse, 4), 'ps-ts-ok'],
          ['Next Forecast +1', fmt(hw.forecasts[0], 4)],
          ['End Forecast +' + hw.horizon, fmt(hw.forecasts[hw.horizon - 1], 4)]
        ]);
        let tbl = '<table class="ps-ts-tbl"><thead><tr><th>Step</th><th>Forecast</th><th>95% Lo</th><th>95% Hi</th></tr></thead><tbody>';
        hw.forecasts.forEach((f, i) => tbl += '<tr><td>h+'+(i+1)+'</td><td>'+fmt(f,4)+'</td><td>'+fmt(hw.lo95[i],3)+'</td><td>'+fmt(hw.hi95[i],3)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psTsHwTbl').innerHTML = tbl;
        $('psTsHwSvg').innerHTML = renderHwSvg(hw);
        lastExportCols = [{ name: 'HW_Forecast', vals: hw.fitted.concat(hw.forecasts) }];
        $('psTsStatus').textContent = 'Holt-Winters forecast (+' + hw.horizon + ' steps, RMSE=' + fmt(hw.rmse, 3) + ').';
      }catch(e){ $('psTsStatus').textContent = 'Holt-Winters notice: ' + e.message; }
    };

    $('psTsTrRun').onclick = () => {
      try{
        const xIdx = Number($('psTsTrX').value);
        const y = getNumCol(Number($('psTsTrY').value));
        const t = xIdx >= 0 ? getNumCol(xIdx) : null;
        const tr = trendChangepointPro(y, t, { minSeg: $('psTsTrSeg').value });
        renderKpis('psTsTrKpis', [
          ['Sen Slope', fmt(tr.senSlope, 4) + ' [' + fmt(tr.senLo, 3) + ',' + fmt(tr.senHi, 3) + ']'],
          ['Mann-Kendall tau', fmt(tr.tau, 4)],
          ['MK Z / p-val', fmt(tr.mkZ, 2) + ' / ' + fmtP(tr.mkP), tr.mkP < 0.05 ? 'ps-ts-warn' : 'ps-ts-ok'],
          ['Change-Points', String(tr.changepoints.length) + ' (' + tr.direction + ')']
        ]);
        let tbl = '<table class="ps-ts-tbl"><thead><tr><th>Change Index</th><th>Before Mean</th><th>After Mean</th><th>Shift</th></tr></thead><tbody>';
        if(!tr.changepoints.length) tbl += '<tr><td colspan="4">No BIC change-points detected (Trend: '+esc(tr.direction)+')</td></tr>';
        else tr.changepoints.forEach(c => tbl += '<tr><td>#'+(c.index+1)+' (t='+fmt(c.tVal,2)+')</td><td>'+fmt(c.meanBefore,3)+'</td><td>'+fmt(c.meanAfter,3)+'</td><td>'+fmt(c.delta,3)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psTsTrTbl').innerHTML = tbl;
        $('psTsTrSvg').innerHTML = renderTrendSvg(tr);
        lastExportCols = null;
        $('psTsStatus').textContent = 'Mann-Kendall p=' + fmtP(tr.mkP) + ', Change-points=' + tr.changepoints.length + '.';
      }catch(e){ $('psTsStatus').textContent = 'Trend notice: ' + e.message; }
    };

    $('psTsExportBtn').onclick = () => {
      if(!lastExportCols || !window.columns){ $('psTsStatus').textContent = 'Run ACF, Decomp, or Forecast first to export columns.'; return; }
      const maxLen = Math.max(window.numRows || 0, ...lastExportCols.map(c => c.vals.length));
      window.numRows = maxLen;
      lastExportCols.forEach(c => {
        const vals = new Array(maxLen).fill('');
        for(let i = 0; i < c.vals.length; i++) if(Number.isFinite(c.vals[i])) vals[i] = String(Number(c.vals[i].toPrecision(6)));
        window.columns.push({ name: 'TS' + (window.columns.length + 1), longName: c.name, type: 'Y', values: vals });
      });
      if(typeof window.renderSheet === 'function') window.renderSheet();
      $('psTsStatus').textContent = 'Exported ' + lastExportCols.length + ' time-series column(s) to worksheet.';
    };

    $('psTsReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Time-Series Pro (' + activeTab.toUpperCase() + ')', category: 'TIME SERIES', html: lastResHtml || '<p>Run a time-series tool first.</p>' });
      $('psTsStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const defY = String(Math.min(Math.max(0, cols.length - 1), cols.length > 1 ? 1 : 0));
      ['psTsAcfCol','psTsDecCol','psTsHwCol','psTsTrY'].forEach(id => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = defY; }
      });
      if($('psTsTrX')) $('psTsTrX').innerHTML = '<option value="-1" selected>Row Index 1..N</option>' + opts;
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'acf';
    const b = document.querySelector('#psTsTabs .ps-ts-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psTsProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psSpcProBtn') || $('psDomainFitBtn') || $('psChemProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psTsProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psTsProBtn'; b.className = 'btn';
      b.textContent = 'Time-Series Pro...';
      b.title = 'ACF/PACF Ljung-Box, Seasonal Decomposition, Holt-Winters Forecast & Mann-Kendall / Change-Points';
      b.onclick = () => open({ tab: 'acf' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnTsPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnTsPro';
      mb.textContent = 'Time-Series (ACF/PACF, Decomp, Forecast)...';
      mb.onclick = () => open({ tab: 'acf' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psTsMenuAdded){
      window.__psTsMenuAdded = true;
      window._psAnalysis.add('Time-Series Pro (ACF/PACF, Decomp, Holt-Winters, Mann-Kendall)...', () => open({ tab: 'acf' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_TIMESERIES_PRO = {
    acfPacfPro, decomposePro, holtWintersPro, trendChangepointPro,
    open, installHooks
  };
  window.psOriginR3Step08Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v165', 275, 'PlotStudio Round 3 Step 8/10: Time-Series Pro — ACF/PACF Bartlett & Ljung-Box, Classical Decomp, Holt-Winters Fan & Mann-Kendall / Sen / Change-Points');
  }
})();
