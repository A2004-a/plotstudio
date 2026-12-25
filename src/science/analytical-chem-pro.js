/* ===== PlotStudio Round 3 Step 5/10: Analytical Chemistry & Method Validation Pro (PS_ANALYTICAL_CHEM_PRO) ===== */
(function(){
  if(window.PS_ANALYTICAL_CHEM_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  /* ---- Exact Distributions ---- */
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betacf(a, b, x){
    const MAXIT = 180, EPS = 3e-12, FPMIN = 1e-30;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if(Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for(let m = 1; m <= MAXIT; m++){
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del; if(Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function regBetaI(x, a, b){
    if(x <= 0) return 0; if(x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function tCdf(t, df){
    if(!Number.isFinite(t) || df <= 0) return NaN; if(t === 0) return 0.5;
    const ib = regBetaI(df / (df + t * t), 0.5 * df, 0.5);
    return t > 0 ? 1 - 0.5 * ib : 0.5 * ib;
  }
  function tPval2(t, df){ return Math.max(0, Math.min(1, 2 * (1 - tCdf(Math.abs(t), df)))); }
  function tInv(p, df){
    if(p <= 0.5) return -tInv(1 - p, df);
    let lo = 0, hi = 60;
    for(let i = 0; i < 60; i++){ const m = 0.5 * (lo + hi); if(tCdf(m, df) < p) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }
  const fP = (f, d1, d2) => (f <= 0 || d1 <= 0 || d2 <= 0) ? 1 : Math.max(0, Math.min(1, 1 - regBetaI((d1 * f) / (d1 * f + d2), 0.5 * d1, 0.5 * d2)));

  /* ---- 1. STANDARD ADDITION METHOD & SPIKE CI ---- */
  function standardAdditionPro(cAdded, signalY){
    const n = cAdded.length;
    if(n < 3) throw new Error('Standard addition needs at least 3 calibration points.');
    const cm = cAdded.reduce((a, b) => a + b, 0) / n;
    const ym = signalY.reduce((a, b) => a + b, 0) / n;
    let scc = 0, syy = 0, scy = 0;
    for(let i = 0; i < n; i++){ const dc = cAdded[i] - cm, dy = signalY[i] - ym; scc += dc * dc; syy += dy * dy; scy += dc * dy; }
    if(scc <= 0) throw new Error('Added concentration must vary.');
    const b1 = scy / scc, b0 = ym - b1 * cm;
    if(Math.abs(b1) < 1e-15) throw new Error('Zero calibration slope.');
    const sse = cAdded.reduce((s, c, i) => s + Math.pow(signalY[i] - (b0 + b1 * c), 2), 0);
    const syx = Math.sqrt(sse / (n - 2));
    const r2 = syy > 0 ? Math.max(0, 1 - sse / syy) : 1;
    const cx = b0 / b1;
    const seCx = (syx / Math.abs(b1)) * Math.sqrt(1 / n + (ym * ym) / (b1 * b1 * scc));
    const tCrit = tInv(0.975, n - 2);
    const gFiel = (tCrit * tCrit * syx * syx) / Math.max(1e-30, b1 * b1 * scc);
    let ciLo = cx - tCrit * seCx, ciHi = cx + tCrit * seCx;
    if(gFiel < 0.99){
      const cxCenter = -cm + (ym / b1) / (1 - gFiel);
      const hw = (tCrit * syx / (Math.abs(b1) * (1 - gFiel))) * Math.sqrt((1 - gFiel) / n + (ym * ym) / (b1 * b1 * scc));
      ciLo = cxCenter - hw; ciHi = cxCenter + hw;
    }
    return {
      n, b0, b1, syx, r2,
      cx, seCx, ciLo, ciHi,
      cAdded, signalY
    };
  }

  /* ---- 2. CALIBRATION CURVE, MANDEL LINEARITY, ICH Q2 LOD/LOQ & INVERSE X ---- */
  function calibrationIchPro(x, y, unknownYs, opts){
    opts = opts || {};
    const n = x.length;
    if(n < 4) throw new Error('Calibration needs at least 4 standards for Mandel/ICH analysis.');
    const weightMode = opts.weight || 'none'; // none | invX | invX2
    const posX = x.filter(v => v > 0);
    const xFloor = posX.length ? __psMin(posX) : 1;
    const wOfX = xv => {
      const ax = Math.max(Math.abs(xv), xFloor);
      if(weightMode === 'invX') return 1 / ax;
      if(weightMode === 'invX2') return 1 / (ax * ax);
      return 1;
    };
    const w = x.map(wOfX);
    const sw = w.reduce((a, b) => a + b, 0);
    const xw = w.reduce((s, wi, i) => s + wi * x[i], 0) / sw;
    const yw = w.reduce((s, wi, i) => s + wi * y[i], 0) / sw;
    let sxx = 0, syy = 0, sxy = 0;
    for(let i = 0; i < n; i++){
      const dx = x[i] - xw, dy = y[i] - yw;
      sxx += w[i] * dx * dx; syy += w[i] * dy * dy; sxy += w[i] * dx * dy;
    }
    const slope = sxy / sxx, intercept = yw - slope * xw;
    let sseLin = 0, sseUnw = 0;
    for(let i = 0; i < n; i++){
      const r = y[i] - (intercept + slope * x[i]);
      sseLin += w[i] * r * r;
      sseUnw += r * r;
    }
    const syx = Math.sqrt(sseLin / (n - 2));
    const syxUnw = Math.sqrt(sseUnw / (n - 2));
    const r2 = syy > 0 ? Math.max(0, 1 - sseLin / syy) : 1;

    // Mandel Linearity F-test (compare deg-2 weighted poly vs linear)
    let mandelF = 0, mandelP = 1;
    if(n >= 4){
      const S00 = sw, S10 = w.reduce((s, wi, i) => s + wi * x[i], 0);
      const S20 = w.reduce((s, wi, i) => s + wi * x[i] * x[i], 0);
      const S30 = w.reduce((s, wi, i) => s + wi * Math.pow(x[i], 3), 0);
      const S40 = w.reduce((s, wi, i) => s + wi * Math.pow(x[i], 4), 0);
      const T0 = w.reduce((s, wi, i) => s + wi * y[i], 0);
      const T1 = w.reduce((s, wi, i) => s + wi * x[i] * y[i], 0);
      const T2 = w.reduce((s, wi, i) => s + wi * x[i] * x[i] * y[i], 0);
      const M = [[S00, S10, S20, T0], [S10, S20, S30, T1], [S20, S30, S40, T2]];
      for(let c = 0; c < 3; c++){
        let piv = c;
        for(let r = c + 1; r < 3; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
        const t = M[c]; M[c] = M[piv]; M[piv] = t;
        const inv = 1 / (M[c][c] || 1e-15);
        for(let j = c; j <= 3; j++) M[c][j] *= inv;
        for(let r = 0; r < 3; r++) if(r !== c){ const f = M[r][c]; for(let j = c; j <= 3; j++) M[r][j] -= f * M[c][j]; }
      }
      const q0 = M[0][3], q1 = M[1][3], q2 = M[2][3];
      let sseQuad = 0;
      for(let i = 0; i < n; i++) sseQuad += w[i] * Math.pow(y[i] - (q0 + q1 * x[i] + q2 * x[i] * x[i]), 2);
      const msQuad = sseQuad / Math.max(1, n - 3);
      mandelF = msQuad > 0 ? Math.max(0, (sseLin - sseQuad) / msQuad) : 0;
      mandelP = fP(mandelF, 1, n - 3);
    }

    const sigmaRef = Number.isFinite(opts.blankSd) && opts.blankSd > 0 ? opts.blankSd : syxUnw;
    const lod = (3.3 * sigmaRef) / Math.max(1e-15, Math.abs(slope));
    const loq = (10.0 * sigmaRef) / Math.max(1e-15, Math.abs(slope));
    const tCrit = tInv(0.975, n - 2);
    const gFiel = (tCrit * tCrit * syx * syx) / Math.max(1e-30, slope * slope * sxx);

    const unknowns = (unknownYs || []).filter(Number.isFinite).map(y0 => {
      const xHat = (y0 - intercept) / slope;
      const wPred = wOfX(xHat);
      const vBase = (1 / wPred + 1 / sw);
      const seX = (syx / Math.abs(slope)) * Math.sqrt(vBase + Math.pow(y0 - yw, 2) / (slope * slope * sxx));
      let ciLo = xHat - tCrit * seX, ciHi = xHat + tCrit * seX;
      if(gFiel < 0.99){
        const xC = xw + ((y0 - yw) / slope) / (1 - gFiel);
        const hw = (tCrit * syx / (Math.abs(slope) * (1 - gFiel))) * Math.sqrt((1 - gFiel) * vBase + Math.pow(y0 - yw, 2) / (slope * slope * sxx));
        ciLo = xC - hw; ciHi = xC + hw;
      }
      return { y0, xHat, seX, ciLo, ciHi };
    });

    return { n, weightMode, slope, intercept, syx, r2, mandelF, mandelP, lod, loq, unknowns, x, y };
  }

  /* ---- 3. BLAND-ALTMAN METHOD AGREEMENT ---- */
  function blandAltmanPro(a, b){
    const n = a.length;
    if(n < 3) throw new Error('Bland-Altman needs at least 3 paired measurements.');
    const diffs = [], means = [];
    for(let i = 0; i < n; i++){ diffs.push(a[i] - b[i]); means.push(0.5 * (a[i] + b[i])); }
    const bias = diffs.reduce((s, v) => s + v, 0) / n;
    const sdDiff = Math.sqrt(diffs.reduce((s, v) => s + (v - bias) * (v - bias), 0) / (n - 1));
    const loaHi = bias + 1.959964 * sdDiff, loaLo = bias - 1.959964 * sdDiff;
    const tCrit = tInv(0.975, n - 1);
    const seBias = sdDiff / Math.sqrt(n);
    const seLoa = sdDiff * Math.sqrt(3 / n);
    // Proportional bias check: linear regression of diff vs mean
    const mm = means.reduce((s, v) => s + v, 0) / n;
    let sxx = 0, sxy = 0;
    for(let i = 0; i < n; i++){ sxx += Math.pow(means[i] - mm, 2); sxy += (means[i] - mm) * (diffs[i] - bias); }
    const propSlope = sxx > 0 ? sxy / sxx : 0;
    const propInt = bias - propSlope * mm;
    const sse = means.reduce((s, m, i) => s + Math.pow(diffs[i] - (propInt + propSlope * m), 2), 0);
    const seSlope = sxx > 0 && n > 2 ? Math.sqrt((sse / (n - 2)) / sxx) : 1;
    const propP = tPval2(propSlope / Math.max(1e-12, seSlope), Math.max(1, n - 2));

    return {
      n, diffs, means, bias, sdDiff, loaLo, loaHi,
      biasCI: [bias - tCrit * seBias, bias + tCrit * seBias],
      loaLoCI: [loaLo - tCrit * seLoa, loaLo + tCrit * seLoa],
      loaHiCI: [loaHi - tCrit * seLoa, loaHi + tCrit * seLoa],
      propSlope, propP
    };
  }

  /* ---- 4. PASSING-BABLOK & DEMING ORTHOGONAL REGRESSION ---- */
  function passingBablokPro(x, y){
    const n = x.length;
    if(n < 5) throw new Error('Passing-Bablok needs at least 5 paired samples.');
    const slopes = [];
    for(let i = 0; i < n; i++){
      for(let j = i + 1; j < n; j++){
        const dx = x[j] - x[i], dy = y[j] - y[i];
        if(Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) continue;
        const s = Math.abs(dx) < 1e-12 ? (dy > 0 ? 1e9 : -1e9) : (dy / dx);
        if(Math.abs(s + 1) < 1e-9) continue; // exclude exact S = -1
        slopes.push(s);
      }
    }
    slopes.sort((a, b) => a - b);
    const N = slopes.length;
    const K = slopes.filter(s => s < -1).length;
    const idxMid = Math.floor(N / 2) + K;
    const slope = N % 2 === 1 ? slopes[Math.min(N - 1, idxMid)] : 0.5 * (slopes[Math.min(N - 1, idxMid - 1)] + slopes[Math.min(N - 1, idxMid)]);
    const resInts = x.map((xv, i) => y[i] - slope * xv).sort((a, b) => a - b);
    const med = arr => arr.length % 2 ? arr[(arr.length - 1) >> 1] : 0.5 * (arr[arr.length / 2 - 1] + arr[arr.length / 2]);
    const intercept = med(resInts);

    // Passing-Bablok 1983 large-sample rank CI
    const w = 1.959964 * Math.sqrt((n * (n - 1) * (2 * n + 5)) / 18);
    const M1 = Math.max(0, Math.round((N - w) / 2));
    const M2 = Math.min(N - 1, N - M1 - 1);
    const slopeLo = slopes[Math.min(N - 1, Math.max(0, M1 + K - 1))];
    const slopeHi = slopes[Math.min(N - 1, M2 + K + 1)];
    const intLo = med(x.map((xv, i) => y[i] - slopeHi * xv).sort((a, b) => a - b));
    const intHi = med(x.map((xv, i) => y[i] - slopeLo * xv).sort((a, b) => a - b));

    return {
      n, nSlopes: N, slope, slopeLo, slopeHi,
      intercept, intLo, intHi,
      noPropBias: slopeLo <= 1 && slopeHi >= 1,
      noConstBias: intLo <= 0 && intHi >= 0,
      x, y
    };
  }

  function demingPro(x, y, lambdaRatio){
    const n = x.length, lam = Math.max(1e-6, lambdaRatio || 1);
    const xm = x.reduce((a, b) => a + b, 0) / n, ym = y.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for(let i = 0; i < n; i++){
      const dx = x[i] - xm, dy = y[i] - ym;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    const q = syy - lam * sxx;
    const slope = sxy !== 0 ? (q + Math.sqrt(q * q + 4 * lam * sxy * sxy)) / (2 * sxy) : 1;
    const intercept = ym - slope * xm;
    return { n, lambdaRatio: lam, slope, intercept, x, y };
  }

  /* ---- SVG Renderers ---- */
  function chPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', sub: '#94a3b8', frame: '#475569', fit: '#34d399', red: '#f87171', blue: '#60a5fa', warn: '#fbbf24', unk: '#f472b6', ring: '#0f172a' }
      : { bg: '#ffffff', ink: '#334155', sub: '#94a3b8', frame: '#334155', fit: '#065f46', red: '#dc2626', blue: '#1d4ed8', warn: '#f59e0b', unk: '#be185d', ring: '#ffffff' };
  }
  function svgWrap(w, h, inner){
    const p = chPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderStdAddSvg(sa){
    const p = chPal(), W = 440, H = 248, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = Math.min(-sa.cx * 1.2, 0), xHi = __psMax(sa.cAdded) * 1.1;
    const yLo = 0, yHi = __psMax(sa.signalY) * 1.15;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+px(0).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(0).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.sub+'" stroke-dasharray="3,2"/>';
    out += '<line x1="'+px(-sa.cx).toFixed(1)+'" y1="'+py(0).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(sa.b0 + sa.b1 * xHi).toFixed(1)+'" stroke="'+p.red+'" stroke-width="2"/>';
    sa.cAdded.forEach((c, i) => out += '<circle cx="'+px(c).toFixed(1)+'" cy="'+py(sa.signalY[i]).toFixed(1)+'" r="3.8" fill="'+p.blue+'"/>');
    out += '<circle cx="'+px(-sa.cx).toFixed(1)+'" cy="'+py(0).toFixed(1)+'" r="4.5" fill="'+p.fit+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Added Conc (Intercept -Cx = -'+fmt(sa.cx,3)+' +/- '+fmt(sa.seCx,3)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderCalSvg(cal){
    const p = chPal(), W = 440, H = 248, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = Math.min(0, __psMin(cal.x)), xHi = Math.max(__psMax(cal.x), cal.loq * 1.1) * 1.08;
    const yLo = Math.min(0, __psMin(cal.y)), yHi = __psMax(cal.y) * 1.12;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(cal.intercept + cal.slope * xLo).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(cal.intercept + cal.slope * xHi).toFixed(1)+'" stroke="'+p.fit+'" stroke-width="2"/>';
    out += '<line x1="'+px(cal.lod).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(cal.lod).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.warn+'" stroke-dasharray="4,3"/>';
    out += '<line x1="'+px(cal.loq).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(cal.loq).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.red+'" stroke-dasharray="4,3"/>';
    cal.x.forEach((xv, i) => out += '<circle cx="'+px(xv).toFixed(1)+'" cy="'+py(cal.y[i]).toFixed(1)+'" r="3.6" fill="'+p.blue+'"/>');
    cal.unknowns.forEach(u => out += '<circle cx="'+px(u.xHat).toFixed(1)+'" cy="'+py(u.y0).toFixed(1)+'" r="4.8" fill="'+p.unk+'" stroke="'+p.ring+'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Calibration (LOD='+fmt(cal.lod,3)+', LOQ='+fmt(cal.loq,3)+', Mandel p='+fmtP(cal.mandelP)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderBaSvg(ba){
    const p = chPal(), W = 440, H = 248, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = __psMin(ba.means), xHi = __psMax(ba.means);
    const yLo = Math.min(ba.loaLo, __psMin(ba.diffs)), yHi = Math.max(ba.loaHi, __psMax(ba.diffs));
    const ys = Math.max(1e-9, yHi - yLo), loY = yLo - 0.14 * ys, hiY = yHi + 0.14 * ys;
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - loY) / (hiY - loY));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(ba.bias).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(ba.bias).toFixed(1)+'" stroke="'+p.blue+'" stroke-width="1.8"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(ba.loaHi).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(ba.loaHi).toFixed(1)+'" stroke="'+p.red+'" stroke-dasharray="4,3"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(ba.loaLo).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(ba.loaLo).toFixed(1)+'" stroke="'+p.red+'" stroke-dasharray="4,3"/>';
    ba.means.forEach((m, i) => out += '<circle cx="'+px(m).toFixed(1)+'" cy="'+py(ba.diffs[i]).toFixed(1)+'" r="3.6" fill="'+p.fit+'" opacity="0.85"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Bland-Altman Mean (Bias='+fmt(ba.bias,3)+', LoA=['+fmt(ba.loaLo,2)+', '+fmt(ba.loaHi,2)+'])</text>';
    return svgWrap(W, H, out);
  }

  function renderPbSvg(pb, dm){
    const p = chPal(), W = 440, H = 248, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const lo = Math.min(__psMin(pb.x), __psMin(pb.y)), hi = Math.max(__psMax(pb.x), __psMax(pb.y)), sp = Math.max(1e-9, hi - lo);
    const px = v => pad.l + ((v - lo) / sp) * pw, py = v => pad.t + ph * (1 - (v - lo) / sp);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+pad.t+'" stroke="'+p.sub+'" stroke-dasharray="4,3"/>';
    out += '<line x1="'+px(lo).toFixed(1)+'" y1="'+py(pb.intercept + pb.slope * lo).toFixed(1)+'" x2="'+px(hi).toFixed(1)+'" y2="'+py(pb.intercept + pb.slope * hi).toFixed(1)+'" stroke="'+p.fit+'" stroke-width="2"/>';
    if(dm) out += '<line x1="'+px(lo).toFixed(1)+'" y1="'+py(dm.intercept + dm.slope * lo).toFixed(1)+'" x2="'+px(hi).toFixed(1)+'" y2="'+py(dm.intercept + dm.slope * hi).toFixed(1)+'" stroke="'+p.red+'" stroke-width="1.6" stroke-dasharray="5,2"/>';
    pb.x.forEach((xv, i) => out += '<circle cx="'+px(xv).toFixed(1)+'" cy="'+py(pb.y[i]).toFixed(1)+'" r="3.6" fill="'+p.blue+'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Passing-Bablok Slope='+fmt(pb.slope,3)+' (Green) vs Deming (Red) vs Y=X</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'std', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psChemProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psChemProBack';
    d.innerHTML =
      '<div id="psChemProBox" role="dialog" aria-label="PlotStudio Analytical Chemistry & Method Validation Pro">' +
        '<div id="psChHead"><span>PlotStudio Analytical Chemistry &amp; Method Validation Pro <span class="ps-ch-badge">Std Addition · ICH LOD/LOQ · Bland-Altman · Passing-Bablok/Deming</span></span><button id="psChClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psChTabs">' +
          '<button class="ps-ch-tab active" data-tab="std" type="button">Standard Addition &amp; CI</button>' +
          '<button class="ps-ch-tab" data-tab="cal" type="button">ICH LOD/LOQ &amp; Unknown X</button>' +
          '<button class="ps-ch-tab" data-tab="ba" type="button">Bland-Altman Agreement</button>' +
          '<button class="ps-ch-tab" data-tab="pb" type="button">Passing-Bablok &amp; Deming</button>' +
        '</div>' +
        '<div id="psChBody">' +
          '<div class="ps-ch-pane active" data-pane="std">' +
            '<div class="ps-ch-card"><div class="ps-ch-grid">' +
              '<div class="ps-ch-fld"><label>Added Conc (C_std)</label><select id="psChSaX"></select></div>' +
              '<div class="ps-ch-fld"><label>Signal Response (Y)</label><select id="psChSaY"></select></div>' +
              '<div class="ps-ch-fld"><button id="psChSaRun" type="button" class="btn primary" style="height:27px">Solve Unknown C_x</button></div>' +
            '</div></div>' +
            '<div id="psChSaKpis" class="ps-ch-kpis"></div>' +
            '<div class="ps-ch-split"><div id="psChSaTbl" class="ps-ch-tbl-wrap"></div><div id="psChSaSvg" class="ps-ch-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ch-pane" data-pane="cal">' +
            '<div class="ps-ch-card"><div class="ps-ch-grid">' +
              '<div class="ps-ch-fld"><label>Standard X</label><select id="psChCalX"></select></div>' +
              '<div class="ps-ch-fld"><label>Response Y</label><select id="psChCalY"></select></div>' +
              '<div class="ps-ch-fld"><label>Weighting</label><select id="psChCalW"><option value="none" selected>Unweighted OLS</option><option value="invX">1 / X</option><option value="invX2">1 / X^2</option></select></div>' +
              '<div class="ps-ch-fld"><label>Unknown Y_0 list (comma)</label><input id="psChCalUnk" type="text" value="5, 12"></div>' +
              '<div class="ps-ch-fld"><button id="psChCalRun" type="button" class="btn primary" style="height:27px">Compute LOD/LOQ &amp; X</button></div>' +
            '</div></div>' +
            '<div id="psChCalKpis" class="ps-ch-kpis"></div>' +
            '<div class="ps-ch-split"><div id="psChCalTbl" class="ps-ch-tbl-wrap"></div><div id="psChCalSvg" class="ps-ch-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ch-pane" data-pane="ba">' +
            '<div class="ps-ch-card"><div class="ps-ch-grid">' +
              '<div class="ps-ch-fld"><label>Method A</label><select id="psChBaA"></select></div>' +
              '<div class="ps-ch-fld"><label>Method B</label><select id="psChBaB"></select></div>' +
              '<div class="ps-ch-fld"><button id="psChBaRun" type="button" class="btn primary" style="height:27px">Analyze Agreement</button></div>' +
            '</div></div>' +
            '<div id="psChBaKpis" class="ps-ch-kpis"></div>' +
            '<div class="ps-ch-split"><div id="psChBaTbl" class="ps-ch-tbl-wrap"></div><div id="psChBaSvg" class="ps-ch-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ch-pane" data-pane="pb">' +
            '<div class="ps-ch-card"><div class="ps-ch-grid">' +
              '<div class="ps-ch-fld"><label>Reference Method X</label><select id="psChPbX"></select></div>' +
              '<div class="ps-ch-fld"><label>Test Method Y</label><select id="psChPbY"></select></div>' +
              '<div class="ps-ch-fld"><label>Deming Variance Ratio (lam)</label><input id="psChDmLam" type="number" min="0.01" step="0.1" value="1"></div>' +
              '<div class="ps-ch-fld"><button id="psChPbRun" type="button" class="btn primary" style="height:27px">Run Passing-Bablok &amp; Deming</button></div>' +
            '</div></div>' +
            '<div id="psChPbKpis" class="ps-ch-kpis"></div>' +
            '<div class="ps-ch-split"><div id="psChPbTbl" class="ps-ch-tbl-wrap"></div><div id="psChPbSvg" class="ps-ch-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psChFoot">' +
          '<span id="psChStatus" class="ps-ch-status">Ready — choose calibration or method comparison columns.</span>' +
          '<button id="psChReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psChClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psChTabs .ps-ch-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psChTabs .ps-ch-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psChBody .ps-ch-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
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
    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-ch-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psChSaRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChSaX').value), Number($('psChSaY').value));
        const sa = standardAdditionPro(p.x, p.y);
        renderKpis('psChSaKpis', [
          ['Unknown C_x', fmt(sa.cx, 5), 'ps-ch-ok'],
          ['SE(C_x)', fmt(sa.seCx, 4)],
          ['95% CI', '[' + fmt(sa.ciLo, 3) + ', ' + fmt(sa.ciHi, 3) + ']'],
          ['R^2 / Syx', sa.r2.toFixed(5) + ' / ' + fmt(sa.syx, 3)]
        ]);
        lastResHtml = '<table class="ps-ch-tbl"><thead><tr><th>Parameter</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Unknown Conc C_x = b0/b1</td><td>'+fmt(sa.cx,5)+' +/- '+fmt(sa.seCx,4)+'</td></tr>' +
          '<tr><td>95% Fiducial CI</td><td>['+fmt(sa.ciLo,4)+', '+fmt(sa.ciHi,4)+']</td></tr>' +
          '<tr><td>Slope b1 / Intercept b0</td><td>'+fmt(sa.b1,5)+' / '+fmt(sa.b0,5)+'</td></tr>' +
          '<tr><td>R^2 / Syx</td><td>'+sa.r2.toFixed(5)+' / '+fmt(sa.syx,4)+'</td></tr></tbody></table>';
        $('psChSaTbl').innerHTML = lastResHtml;
        $('psChSaSvg').innerHTML = renderStdAddSvg(sa);
        $('psChStatus').textContent = 'Standard Addition: C_x = ' + fmt(sa.cx, 4) + ' +/- ' + fmt(sa.seCx, 4);
      }catch(e){ $('psChStatus').textContent = 'Std Add notice: ' + e.message; }
    };

    $('psChCalRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChCalX').value), Number($('psChCalY').value));
        const unks = ($('psChCalUnk').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        const cal = calibrationIchPro(p.x, p.y, unks, { weight: $('psChCalW').value });
        renderKpis('psChCalKpis', [
          ['ICH LOD (3.3 s/S)', fmt(cal.lod, 4)],
          ['ICH LOQ (10 s/S)', fmt(cal.loq, 4)],
          ['Mandel p (Linear?)', fmtP(cal.mandelP), cal.mandelP >= 0.05 ? 'ps-ch-ok' : 'ps-ch-warn'],
          ['R^2 / Slope', cal.r2.toFixed(5) + ' / ' + fmt(cal.slope, 4)]
        ]);
        let tbl = '<table class="ps-ch-tbl"><thead><tr><th>Unknown Y0</th><th>Predicted X</th><th>SE(X)</th><th>95% CI</th></tr></thead><tbody>';
        cal.unknowns.forEach(u => tbl += '<tr><td>'+fmt(u.y0,3)+'</td><td>'+fmt(u.xHat,4)+'</td><td>'+fmt(u.seX,4)+'</td><td>['+fmt(u.ciLo,3)+', '+fmt(u.ciHi,3)+']</td></tr>');
        if(!cal.unknowns.length) tbl += '<tr><td colspan="4">Slope='+fmt(cal.slope,4)+', Intercept='+fmt(cal.intercept,4)+'</td></tr>';
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psChCalTbl').innerHTML = tbl;
        $('psChCalSvg').innerHTML = renderCalSvg(cal);
        $('psChStatus').textContent = 'ICH Calibration: LOD=' + fmt(cal.lod, 4) + ', LOQ=' + fmt(cal.loq, 4);
      }catch(e){ $('psChStatus').textContent = 'Calibration notice: ' + e.message; }
    };

    $('psChBaRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChBaA').value), Number($('psChBaB').value));
        const ba = blandAltmanPro(p.x, p.y);
        renderKpis('psChBaKpis', [
          ['Mean Bias d', fmt(ba.bias, 4)],
          ['95% LoA', '[' + fmt(ba.loaLo, 3) + ', ' + fmt(ba.loaHi, 3) + ']'],
          ['SD(diff)', fmt(ba.sdDiff, 4)],
          ['Prop Bias p', fmtP(ba.propP), ba.propP >= 0.05 ? 'ps-ch-ok' : 'ps-ch-warn']
        ]);
        lastResHtml = '<table class="ps-ch-tbl"><thead><tr><th>Metric</th><th>Estimate</th><th>95% CI</th></tr></thead><tbody>' +
          '<tr><td>Mean Bias (A - B)</td><td>'+fmt(ba.bias,4)+'</td><td>['+fmt(ba.biasCI[0],3)+', '+fmt(ba.biasCI[1],3)+']</td></tr>' +
          '<tr><td>Lower LoA (-1.96 SD)</td><td>'+fmt(ba.loaLo,4)+'</td><td>['+fmt(ba.loaLoCI[0],3)+', '+fmt(ba.loaLoCI[1],3)+']</td></tr>' +
          '<tr><td>Upper LoA (+1.96 SD)</td><td>'+fmt(ba.loaHi,4)+'</td><td>['+fmt(ba.loaHiCI[0],3)+', '+fmt(ba.loaHiCI[1],3)+']</td></tr>' +
          '<tr><td>Proportional Bias Slope</td><td>'+fmt(ba.propSlope,4)+'</td><td>p = '+fmtP(ba.propP)+'</td></tr></tbody></table>';
        $('psChBaTbl').innerHTML = lastResHtml;
        $('psChBaSvg').innerHTML = renderBaSvg(ba);
        $('psChStatus').textContent = 'Bland-Altman complete: Bias=' + fmt(ba.bias, 3) + ', LoA=[' + fmt(ba.loaLo, 3) + ', ' + fmt(ba.loaHi, 3) + ']';
      }catch(e){ $('psChStatus').textContent = 'Bland-Altman notice: ' + e.message; }
    };

    $('psChPbRun').onclick = () => {
      try{
        const p = getPairs(Number($('psChPbX').value), Number($('psChPbY').value));
        const pb = passingBablokPro(p.x, p.y);
        const dm = demingPro(p.x, p.y, Number($('psChDmLam').value) || 1);
        renderKpis('psChPbKpis', [
          ['PB Slope (95%CI)', fmt(pb.slope, 3) + ' [' + fmt(pb.slopeLo, 2) + ',' + fmt(pb.slopeHi, 2) + ']'],
          ['PB Intercept', fmt(pb.intercept, 3) + ' [' + fmt(pb.intLo, 2) + ',' + fmt(pb.intHi, 2) + ']'],
          ['Deming Slope', fmt(dm.slope, 4)],
          ['Agreement Check', pb.noPropBias && pb.noConstBias ? 'NO BIAS' : 'BIAS DETECTED', pb.noPropBias && pb.noConstBias ? 'ps-ch-ok' : 'ps-ch-warn']
        ]);
        lastResHtml = '<table class="ps-ch-tbl"><thead><tr><th>Method</th><th>Slope (95%CI)</th><th>Intercept (95%CI)</th></tr></thead><tbody>' +
          '<tr><td>Passing-Bablok</td><td>'+fmt(pb.slope,4)+' ['+fmt(pb.slopeLo,3)+', '+fmt(pb.slopeHi,3)+']</td><td>'+fmt(pb.intercept,4)+' ['+fmt(pb.intLo,3)+', '+fmt(pb.intHi,3)+']</td></tr>' +
          '<tr><td>Deming (lam='+fmt(dm.lambdaRatio,2)+')</td><td>'+fmt(dm.slope,4)+'</td><td>'+fmt(dm.intercept,4)+'</td></tr></tbody></table>';
        $('psChPbTbl').innerHTML = lastResHtml;
        $('psChPbSvg').innerHTML = renderPbSvg(pb, dm);
        $('psChStatus').textContent = 'Method comparison complete: PB slope = ' + fmt(pb.slope, 4) + '.';
      }catch(e){ $('psChStatus').textContent = 'PB/Deming notice: ' + e.message; }
    };

    $('psChReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Analytical Chem Pro (' + activeTab.toUpperCase() + ')', category: 'ANALYTICAL CHEM', html: lastResHtml || '<p>Run an analysis first.</p>' });
      $('psChStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      ['psChSaX','psChSaY','psChCalX','psChCalY','psChBaA','psChBaB','psChPbX','psChPbY'].forEach((id, idx) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(idx % 2 === 0 ? 0 : Math.min(1, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'std';
    const b = document.querySelector('#psChTabs .ps-ch-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psChemProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psLayerLinkBtn') || $('psReshapeProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psChemProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psChemProBtn'; b.className = 'btn';
      b.textContent = 'Analytical Chem Pro...';
      b.title = 'Standard Addition, ICH LOD/LOQ, Inverse X, Bland-Altman & Passing-Bablok / Deming';
      b.onclick = () => open({ tab: 'std' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnChemPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnChemPro';
      mb.textContent = 'Analytical Chem (Std Add / LOD / Bland-Altman)...';
      mb.onclick = () => open({ tab: 'std' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psChemMenuAdded){
      window.__psChemMenuAdded = true;
      window._psAnalysis.add('Analytical Chem (Std Addition / ICH LOD / PB)...', () => open({ tab: 'std' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_ANALYTICAL_CHEM_PRO = {
    standardAdditionPro, calibrationIchPro, blandAltmanPro, passingBablokPro, demingPro,
    open, installHooks
  };
  window.psOriginR3Step05Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v162', 272, 'PlotStudio Round 3 Step 5/10: Analytical Chemistry Pro — Standard Addition + CI, ICH Q2 LOD/LOQ + Mandel Test, Bland-Altman LoA & Passing-Bablok / Deming');
  }
})();
