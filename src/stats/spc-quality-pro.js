/* ===== PlotStudio Round 3 Step 7/10: SPC, Process Capability, Weibull & Gage R&R Pro (PS_SPC_QC_PRO) ===== */
(function(){
  if(window.PS_SPC_QC_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e6 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Special Functions ---- */
  function erf(x){
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function gammaVal(z){
    if(z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaVal(1 - z));
    const g = 7, p = [0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
    z -= 1; let x = p[0];
    for(let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }
  function logGamma(z){ return Math.log(gammaVal(z)); }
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
  const fP = (f, d1, d2) => (f <= 0 || d1 <= 0 || d2 <= 0) ? 1 : Math.max(0, Math.min(1, 1 - regBetaI((d1 * f) / (d1 * f + d2), 0.5 * d1, 0.5 * d2)));

  // Standard ASTM/AIAG subgroup constants (n = 2..10)
  const SPC_CONST = {
    2:  { A2: 1.880, D3: 0.000, D4: 3.267, d2: 1.128 },
    3:  { A2: 1.023, D3: 0.000, D4: 2.574, d2: 1.693 },
    4:  { A2: 0.729, D3: 0.000, D4: 2.282, d2: 2.059 },
    5:  { A2: 0.577, D3: 0.000, D4: 2.114, d2: 2.326 },
    6:  { A2: 0.483, D3: 0.000, D4: 2.004, d2: 2.534 },
    7:  { A2: 0.419, D3: 0.076, D4: 1.924, d2: 2.704 },
    8:  { A2: 0.373, D3: 0.136, D4: 1.864, d2: 2.847 },
    9:  { A2: 0.337, D3: 0.184, D4: 1.816, d2: 2.970 },
    10: { A2: 0.308, D3: 0.223, D4: 1.777, d2: 3.078 }
  };

  /* ---- 1. CONTROL CHARTS + NELSON RULES ---- */
  function detectNelsonRules(series, cl, ucl, lcl){
    const sigma = Math.max(1e-12, (ucl - cl) / 3);
    const out = [], seen = new Set();
    const flag = (idx, rule, detail) => {
      const key = idx + ':' + rule;
      if(!seen.has(key)){ seen.add(key); out.push({ index: idx, rule, detail }); }
    };
    const n = series.length;
    for(let i = 0; i < n; i++){
      const v = series[i];
      if(v > ucl || v < lcl) flag(i, 'Rule 1', 'Point beyond 3-sigma control limit');
      if(i >= 8){
        const sl = series.slice(i - 8, i + 1);
        if(sl.every(x => x > cl) || sl.every(x => x < cl)) flag(i, 'Rule 2', '9 consecutive points on same side of CL');
      }
      if(i >= 5){
        let inc = true, dec = true;
        for(let k = i - 4; k <= i; k++){
          if(!(series[k] > series[k - 1])) inc = false;
          if(!(series[k] < series[k - 1])) dec = false;
        }
        if(inc || dec) flag(i, 'Rule 3', '6 points strictly trending up/down');
      }
      if(i >= 13){
        let alt = true;
        for(let k = i - 12; k <= i; k++){
          const dPrev = series[k - 1] - series[k - 2], dCur = series[k] - series[k - 1];
          if(!(dPrev * dCur < 0)) { alt = false; break; }
        }
        if(alt) flag(i, 'Rule 4', '14 points alternating up and down');
      }
      if(i >= 2){
        const sl = series.slice(i - 2, i + 1);
        const hi2 = sl.filter(x => (x - cl) > 2 * sigma).length;
        const lo2 = sl.filter(x => (cl - x) > 2 * sigma).length;
        if((hi2 >= 2 && (v - cl) > 2 * sigma) || (lo2 >= 2 && (cl - v) > 2 * sigma)) flag(i, 'Rule 5', '2 of 3 points beyond 2-sigma on same side');
      }
      if(i >= 4){
        const sl = series.slice(i - 4, i + 1);
        const hi1 = sl.filter(x => (x - cl) > sigma).length;
        const lo1 = sl.filter(x => (cl - x) > sigma).length;
        if((hi1 >= 4 && (v - cl) > sigma) || (lo1 >= 4 && (cl - v) > sigma)) flag(i, 'Rule 6', '4 of 5 points beyond 1-sigma on same side');
      }
    }
    return out;
  }

  function controlChartPro(values, opts){
    opts = opts || {};
    const type = opts.type || 'imr'; // imr | xbar | ewma | cusum
    const x = values.filter(Number.isFinite);
    const n = x.length;
    if(n < 4) throw new Error('Control chart needs at least 4 numeric observations.');

    const mrs = [];
    for(let i = 1; i < n; i++) mrs.push(Math.abs(x[i] - x[i - 1]));
    const mrBar = mrs.reduce((a, b) => a + b, 0) / mrs.length;
    const sigmaWithin = mrBar / 1.128;
    const mean = x.reduce((a, b) => a + b, 0) / n;

    if(type === 'imr'){
      const cl = mean, ucl = cl + 2.660 * mrBar, lcl = cl - 2.660 * mrBar;
      const uclMr = 3.267 * mrBar, lclMr = 0;
      const violations = detectNelsonRules(x, cl, ucl, lcl);
      return { type: 'imr', primary: x, secondary: mrs, cl, ucl, lcl, secCl: mrBar, secUcl: uclMr, secLcl: lclMr, sigmaWithin, violations };
    }

    if(type === 'xbar'){
      const m = Math.max(2, Math.min(10, Math.round(Number(opts.subgroupSize) || 5)));
      const kGroups = Math.floor(n / m);
      if(kGroups < 2) throw new Error('Need at least 2 full subgroups of size ' + m + ' (' + (2 * m) + ' points).');
      const xbars = [], ranges = [];
      for(let g = 0; g < kGroups; g++){
        const sub = x.slice(g * m, (g + 1) * m);
        xbars.push(sub.reduce((a, b) => a + b, 0) / m);
        ranges.push((typeof __psMax==='function'?__psMax(sub):Math.max.apply(null,sub)) - (typeof __psMin==='function'?__psMin(sub):Math.min.apply(null,sub)));
      }
      const c = SPC_CONST[m];
      const cl = xbars.reduce((a, b) => a + b, 0) / kGroups;
      const rBar = ranges.reduce((a, b) => a + b, 0) / kGroups;
      const ucl = cl + c.A2 * rBar, lcl = cl - c.A2 * rBar;
      const secUcl = c.D4 * rBar, secLcl = c.D3 * rBar;
      const violations = detectNelsonRules(xbars, cl, ucl, lcl);
      return { type: 'xbar', subgroupSize: m, primary: xbars, secondary: ranges, cl, ucl, lcl, secCl: rBar, secUcl, secLcl, sigmaWithin: rBar / c.d2, violations };
    }

    if(type === 'ewma'){
      const lam = Math.max(0.05, Math.min(1.0, Number(opts.lambda) || 0.2));
      const L = Math.max(1.0, Number(opts.L) || 3.0);
      const z = [], uclArr = [], lclArr = [];
      let zi = mean;
      for(let i = 0; i < n; i++){
        zi = lam * x[i] + (1 - lam) * zi;
        z.push(zi);
        const factor = Math.sqrt((lam / (2 - lam)) * (1 - Math.pow(1 - lam, 2 * (i + 1))));
        uclArr.push(mean + L * sigmaWithin * factor);
        lclArr.push(mean - L * sigmaWithin * factor);
      }
      const violations = [];
      for(let i = 0; i < n; i++) if(z[i] > uclArr[i] || z[i] < lclArr[i]) violations.push({ index: i, rule: 'EWMA Limit', detail: 'EWMA statistic outside +/- ' + L + ' sigma limit' });
      return { type: 'ewma', lambda: lam, L, primary: z, cl: mean, uclArr, lclArr, ucl: uclArr[n - 1], lcl: lclArr[n - 1], sigmaWithin, violations };
    }

    // Tabular CUSUM (C+ and C- in sigma units, default k=0.5, h=5.0)
    const kParam = Number(opts.kSigma) || 0.5, hParam = Number(opts.hSigma) || 5.0;
    const sig = Math.max(1e-12, sigmaWithin);
    const cPlus = [], cMinus = [];
    let cp = 0, cm = 0;
    const violations = [];
    for(let i = 0; i < n; i++){
      const z = (x[i] - mean) / sig;
      cp = Math.max(0, z - kParam + cp);
      cm = Math.max(0, -z - kParam + cm);
      cPlus.push(cp); cMinus.push(-cm);
      if(cp > hParam || cm > hParam) violations.push({ index: i, rule: 'CUSUM', detail: 'Cumulative sum exceeded h = ' + hParam });
    }
    return { type: 'cusum', kSigma: kParam, hSigma: hParam, primary: cPlus, secondary: cMinus, cl: 0, ucl: hParam, lcl: -hParam, sigmaWithin, violations };
  }

  /* ---- 2. PROCESS CAPABILITY (Cp, Cpk, Pp, Ppk, Cpm, PPM) ---- */
  function capabilityPro(values, opts){
    opts = opts || {};
    const x = values.filter(Number.isFinite);
    const n = x.length;
    if(n < 5) throw new Error('Process capability needs at least 5 observations.');
    const lsl = Number.isFinite(Number(opts.lsl)) && opts.lsl !== '' ? Number(opts.lsl) : NaN;
    const usl = Number.isFinite(Number(opts.usl)) && opts.usl !== '' ? Number(opts.usl) : NaN;
    if(!Number.isFinite(lsl) && !Number.isFinite(usl)) throw new Error('Provide at least one finite LSL or USL.');

    const mean = x.reduce((a, b) => a + b, 0) / n;
    const sigmaOverall = Math.sqrt(x.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1));
    const m = Math.max(1, Math.min(10, Math.round(Number(opts.subgroupSize) || 1)));
    let sigmaWithin = sigmaOverall;
    if(m === 1){
      let mr = 0;
      for(let i = 1; i < n; i++) mr += Math.abs(x[i] - x[i - 1]);
      sigmaWithin = (mr / Math.max(1, n - 1)) / 1.128;
    } else {
      const kG = Math.floor(n / m);
      if(kG >= 2){
        let rSum = 0;
        for(let g = 0; g < kG; g++){
          const sub = x.slice(g * m, (g + 1) * m);
          rSum += (typeof __psMax==='function'?__psMax(sub):Math.max.apply(null,sub)) - (typeof __psMin==='function'?__psMin(sub):Math.min.apply(null,sub));
        }
        sigmaWithin = (rSum / kG) / SPC_CONST[m].d2;
      }
    }
    sigmaWithin = Math.max(1e-12, sigmaWithin);
    const sigO = Math.max(1e-12, sigmaOverall);

    const cpu = Number.isFinite(usl) ? (usl - mean) / (3 * sigmaWithin) : Infinity;
    const cpl = Number.isFinite(lsl) ? (mean - lsl) / (3 * sigmaWithin) : Infinity;
    const ppu = Number.isFinite(usl) ? (usl - mean) / (3 * sigO) : Infinity;
    const ppl = Number.isFinite(lsl) ? (mean - lsl) / (3 * sigO) : Infinity;
    const cpk = Math.min(cpu, cpl), ppk = Math.min(ppu, ppl);
    const cp = (Number.isFinite(lsl) && Number.isFinite(usl)) ? (usl - lsl) / (6 * sigmaWithin) : NaN;
    const pp = (Number.isFinite(lsl) && Number.isFinite(usl)) ? (usl - lsl) / (6 * sigO) : NaN;
    const target = Number.isFinite(Number(opts.target)) && opts.target !== '' ? Number(opts.target) : (Number.isFinite(lsl) && Number.isFinite(usl) ? 0.5 * (lsl + usl) : NaN);
    const cpm = (Number.isFinite(cp) && Number.isFinite(target)) ? (usl - lsl) / (6 * Math.sqrt(sigO * sigO + Math.pow(mean - target, 2))) : NaN;

    const pOutW = (Number.isFinite(lsl) ? normCdf((lsl - mean) / sigmaWithin) : 0) + (Number.isFinite(usl) ? (1 - normCdf((usl - mean) / sigmaWithin)) : 0);
    const pOutO = (Number.isFinite(lsl) ? normCdf((lsl - mean) / sigO) : 0) + (Number.isFinite(usl) ? (1 - normCdf((usl - mean) / sigO)) : 0);

    return {
      n, mean, sigmaWithin, sigmaOverall: sigO, lsl, usl, target,
      cp, cpk, cpl, cpu, pp, ppk, cpm,
      sigmaLevel: 3 * cpk,
      ppmWithin: pOutW * 1e6, ppmOverall: pOutO * 1e6,
      values: x
    };
  }

  /* ---- 3. WEIBULL RELIABILITY ANALYSIS (RANK REGRESSION + CENSORED MLE) ---- */
  function weibullPro(times, censors){
    const items = [];
    for(let i = 0; i < times.length; i++){
      const t = times[i];
      if(Number.isFinite(t) && t > 0){
        const fail = !censors || censors[i] == null ? true : (Number(censors[i]) === 1 || censors[i] === true || String(censors[i]).toLowerCase() === 'fail' || String(censors[i]).toLowerCase() === 'f');
        items.push({ t, fail });
      }
    }
    const N = items.length;
    items.sort((a, b) => a.t - b.t || (a.fail ? -1 : 1));
    const fails = items.filter(d => d.fail);
    const m = fails.length;
    if(m < 2) throw new Error('Weibull analysis needs at least 2 failed units.');

    // Benard median ranks adjusted for right censoring
    let prevAdjRank = 0;
    const probPts = [];
    for(let i = 0; i < N; i++){
      if(!items[i].fail) continue;
      const revRank = N - i;
      const incr = ((N + 1) - prevAdjRank) / (1 + revRank);
      const adjRank = prevAdjRank + incr;
      prevAdjRank = adjRank;
      const fRank = (adjRank - 0.3) / (N + 0.4);
      probPts.push({
        t: items[i].t, lnT: Math.log(items[i].t),
        f: fRank, yWeib: Math.log(-Math.log(1 - fRank))
      });
    }
    // Rank regression X-on-Y initial guess: ln(t) = ln(eta) + (1/beta) * yWeib
    const ym = probPts.reduce((s, p) => s + p.yWeib, 0) / m;
    const xm = probPts.reduce((s, p) => s + p.lnT, 0) / m;
    let syy = 0, sxy = 0, sxx = 0;
    for(let i = 0; i < m; i++){
      const dy = probPts[i].yWeib - ym, dx = probPts[i].lnT - xm;
      syy += dy * dy; sxy += dx * dy; sxx += dx * dx;
    }
    const rrxSlope = sxy / Math.max(1e-12, syy);
    let beta = rrxSlope > 0 ? Math.max(0.1, Math.min(50, 1 / rrxSlope)) : 1.5;

    // Censored MLE profile score f(beta) = 0 solved by bisection + Newton
    const _tScale = fails[Math.floor(m / 2)].t || 1;
    const sumLnFail = fails.reduce((s, d) => s + Math.log(d.t / _tScale), 0) / m;
    const scoreFn = b => {
      let sumTb = 0, sumTbLn = 0;
      for(let i = 0; i < N; i++){
        const tb = Math.pow(items[i].t / _tScale, b);
        const lt = Math.log(items[i].t / _tScale);
        sumTb += tb; sumTbLn += tb * lt;
      }
      return (!Number.isFinite(sumTb) || !Number.isFinite(sumTbLn) || sumTb <= 0) ? -1 : ((1 / b) + sumLnFail - (sumTbLn / sumTb));
    };
    let lo = 0.05, hi = 60;
    while(scoreFn(lo) < 0 && lo > 1e-4) lo *= 0.5;
    while(scoreFn(hi) > 0 && hi < 500) hi *= 2;
    for(let it = 0; it < 65; it++){
      const mid = 0.5 * (lo + hi);
      if(scoreFn(mid) > 0) lo = mid; else hi = mid;
    }
    beta = 0.5 * (lo + hi);
    let sumTb = 0;
    for(let i = 0; i < N; i++) sumTb += Math.pow(items[i].t / _tScale, beta);
    const eta = _tScale * Math.pow(sumTb / m, 1 / beta);
    const mttf = eta * gammaVal(1 + 1 / beta);
    const b10 = eta * Math.pow(-Math.log(0.9), 1 / beta);
    const b50 = eta * Math.pow(Math.LN2, 1 / beta);
    const r2 = sxx > 0 && syy > 0 ? Math.pow(sxy, 2) / (sxx * syy) : 1;

    return {
      nTotal: N, nFailures: m, nCensored: N - m,
      beta, eta, mttf, b10, b50, r2,
      regime: beta < 0.85 ? 'Infant Mortality (beta<1)' : (beta > 1.15 ? 'Wear-Out (beta>1)' : 'Random / Constant Hazard (beta~1)'),
      probPts
    };
  }

  /* ---- 4. GAGE R&R CROSSED TWO-WAY ANOVA (AIAG) ---- */
  function gageRRPro(partsRaw, opsRaw, valsRaw, opts){
    opts = opts || {};
    const obs = [];
    for(let i = 0; i < valsRaw.length; i++){
      const y = Number(valsRaw[i]);
      if(partsRaw[i] != null && opsRaw[i] != null && Number.isFinite(y)){
        const _ps = String(partsRaw[i]).trim(), _os = String(opsRaw[i]).trim(); if(_ps && _os) obs.push({ p: _ps, o: _os, y });
      }
    }
    const N = obs.length;
    if(N < 6) throw new Error('Gage R&R needs at least 6 measurements.');
    const parts = Array.from(new Set(obs.map(d => d.p)));
    const ops = Array.from(new Set(obs.map(d => d.o)));
    const P = parts.length, O = ops.length;
    if(P < 2 || O < 2) throw new Error('Gage R&R requires at least 2 parts and 2 operators.');

    const grandMean = obs.reduce((s, d) => s + d.y, 0) / N;
    const pSum = {}, pCnt = {}, oSum = {}, oCnt = {}, poSum = {}, poCnt = {};
    obs.forEach(d => {
      pSum[d.p] = (pSum[d.p] || 0) + d.y; pCnt[d.p] = (pCnt[d.p] || 0) + 1;
      oSum[d.o] = (oSum[d.o] || 0) + d.y; oCnt[d.o] = (oCnt[d.o] || 0) + 1;
      const k = d.p + '\x00' + d.o;
      poSum[k] = (poSum[k] || 0) + d.y; poCnt[k] = (poCnt[k] || 0) + 1;
    });

    const ssTot = obs.reduce((s, d) => s + Math.pow(d.y - grandMean, 2), 0);
    const ssP = parts.reduce((s, p) => s + pCnt[p] * Math.pow(pSum[p] / pCnt[p] - grandMean, 2), 0);
    const ssO = ops.reduce((s, o) => s + oCnt[o] * Math.pow(oSum[o] / oCnt[o] - grandMean, 2), 0);
    let ssErr = 0;
    obs.forEach(d => {
      const k = d.p + '\x00' + d.o;
      ssErr += Math.pow(d.y - poSum[k] / poCnt[k], 2);
    });
    const ssPO = Math.max(0, ssTot - ssP - ssO - ssErr);

    const dfP = P - 1, dfO = O - 1, dfPO = Math.max(1, dfP * dfO), dfErr = Math.max(1, N - P * O);
    if(N === P * O) throw new Error('Gage R&R requires replicate measurements per Part × Operator cell (N > P × O).');
    const msP = ssP / dfP, msO = ssO / dfO, msPO = ssPO / dfPO, msErr = ssErr / dfErr;
    const fPO = msErr > 0 ? msPO / msErr : 0;
    const pPO = fP(fPO, dfPO, dfErr);

    const rEff = N / (P * O);
    const pooled = pPO > 0.25 && (N > P * O);
    let varRepeat, varInt, msErrRef;
    if(pooled){
      varRepeat = (ssErr + ssPO) / (dfErr + dfPO);
      varInt = 0;
      msErrRef = varRepeat;
    } else {
      varRepeat = msErr;
      varInt = Math.max(0, (msPO - msErr) / rEff);
      msErrRef = msPO;
    }
    const varOp = Math.max(0, (msO - msErrRef) / (P * rEff));
    const varReprod = varOp + varInt;
    const varGrr = varRepeat + varReprod;
    const varPart = Math.max(0, (msP - msErrRef) / (O * rEff));
    const varTotal = Math.max(1e-18, varGrr + varPart);

    const sdRepeat = Math.sqrt(varRepeat), sdReprod = Math.sqrt(varReprod);
    const sdGrr = Math.sqrt(varGrr), sdPart = Math.sqrt(varPart), sdTotal = Math.sqrt(varTotal);
    const pctGrrSV = 100 * (sdGrr / sdTotal);
    const pctContrib = 100 * (varGrr / varTotal);
    const tol = Number(opts.tolerance);
    const pctGrrTol = Number.isFinite(tol) && tol > 0 ? 100 * (6 * sdGrr) / tol : NaN;
    const ndc = sdGrr > 1e-12 ? Math.max(1, Math.floor(1.41 * (sdPart / sdGrr))) : 99;
    const grade = pctGrrSV < 10 ? 'Acceptable (<10%)' : (pctGrrSV <= 30 ? 'Marginal (10-30%)' : 'Unacceptable (>30%)');

    return {
      n: N, partsCount: P, opsCount: O, reps: rEff,
      msP, msO, msPO, msErr, fPO, pPO, pooled,
      varRepeat, varReprod, varGrr, varPart, varTotal,
      sdRepeat, sdReprod, sdGrr, sdPart, sdTotal,
      pctGrrSV, pctContrib, pctGrrTol, ndc, grade
    };
  }

  /* ---- SVG Renderers ---- */
  function spPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', teal: '#2dd4bf', red: '#f87171', blue: '#38bdf8', violet: '#a78bfa', hist: '#3b82f6', ok: '#34d399' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', teal: '#0f766e', red: '#dc2626', blue: '#0369a1', violet: '#7c3aed', hist: '#93c5fd', ok: '#059669' };
  }
  function svgWrap(w, h, inner){
    const p = spPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderCtrlSvg(cc){
    const p = spPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const s = cc.primary;
    let yLo = Math.min(cc.lcl, __psMin(s)), yHi = Math.max(cc.ucl, __psMax(s));
    if(cc.secondary && cc.type === 'cusum'){ yLo = Math.min(cc.lcl, __psMin(cc.secondary)); yHi = Math.max(cc.ucl, __psMax(cc.secondary), __psMax(s)); }
    const sp = Math.max(1e-9, yHi - yLo), y0 = yLo - 0.1 * sp, y1 = yHi + 0.1 * sp;
    const px = i => pad.l + (i / Math.max(1, s.length - 1)) * pw;
    const py = v => pad.t + ph * (1 - (v - y0) / (y1 - y0));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(cc.cl).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(cc.cl).toFixed(1)+'" stroke="'+p.teal+'" stroke-width="1.4"/>';
    if(cc.type === 'ewma'){
      out += '<polyline fill="none" stroke="'+p.red+'" stroke-dasharray="4,2" points="'+cc.uclArr.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
      out += '<polyline fill="none" stroke="'+p.red+'" stroke-dasharray="4,2" points="'+cc.lclArr.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
    } else {
      out += '<line x1="'+pad.l+'" y1="'+py(cc.ucl).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(cc.ucl).toFixed(1)+'" stroke="'+p.red+'" stroke-dasharray="4,3"/>';
      out += '<line x1="'+pad.l+'" y1="'+py(cc.lcl).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(cc.lcl).toFixed(1)+'" stroke="'+p.red+'" stroke-dasharray="4,3"/>';
    }
    const vIdx = new Set(cc.violations.map(v => v.index));
    out += '<polyline fill="none" stroke="'+p.blue+'" stroke-width="1.8" points="'+s.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
    if(cc.type === 'cusum') out += '<polyline fill="none" stroke="'+p.violet+'" stroke-width="1.6" points="'+cc.secondary.map((v,i)=>px(i).toFixed(1)+','+py(v).toFixed(1)).join(' ')+'"/>';
    s.forEach((v, i) => out += '<circle cx="'+px(i).toFixed(1)+'" cy="'+py(v).toFixed(1)+'" r="'+(vIdx.has(i)?'4.4':'3')+'" fill="'+(vIdx.has(i)?p.red:p.blue)+'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">'+cc.type.toUpperCase()+' Chart (CL='+fmt(cc.cl,3)+', Violations='+cc.violations.length+')</text>';
    return svgWrap(W, H, out);
  }

  function renderCapSvg(cap){
    const p = spPal(), W = 450, H = 250, pad = { l: 44, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = Math.min(__psMin(cap.values), Number.isFinite(cap.lsl) ? cap.lsl : Infinity, cap.mean - 3.5 * cap.sigmaOverall);
    const xHi = Math.max(__psMax(cap.values), Number.isFinite(cap.usl) ? cap.usl : -Infinity, cap.mean + 3.5 * cap.sigmaOverall);
    const sp = Math.max(1e-9, xHi - xLo);
    const nBins = Math.min(14, Math.max(6, Math.round(Math.sqrt(cap.n))));
    const bins = new Array(nBins).fill(0), bw = sp / nBins;
    cap.values.forEach(v => { const b = Math.min(nBins - 1, Math.max(0, Math.floor((v - xLo) / bw))); bins[b]++; });
    const pdfW = x => Math.exp(-0.5 * Math.pow((x - cap.mean) / cap.sigmaWithin, 2)) / (cap.sigmaWithin * Math.sqrt(2 * Math.PI));
    const maxDens = Math.max(__psMax(bins.map(c => c / (cap.n * bw))), pdfW(cap.mean)) * 1.12;
    const px = v => pad.l + ((v - xLo) / sp) * pw, py = d => pad.t + ph * (1 - d / maxDens);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    bins.forEach((c, i) => {
      const dens = c / (cap.n * bw);
      out += '<rect x="'+(px(xLo+i*bw)+1).toFixed(1)+'" y="'+py(dens).toFixed(1)+'" width="'+Math.max(2,(pw/nBins)-2).toFixed(1)+'" height="'+(pad.t+ph-py(dens)).toFixed(1)+'" fill="'+p.hist+'" stroke="'+p.blue+'" stroke-width="0.7" opacity="0.85"/>';
    });
    const curve = [];
    for(let i = 0; i <= 70; i++){ const xv = xLo + (i / 70) * sp; curve.push(px(xv).toFixed(1)+','+py(pdfW(xv)).toFixed(1)); }
    out += '<polyline fill="none" stroke="'+p.teal+'" stroke-width="2" points="'+curve.join(' ')+'"/>';
    if(Number.isFinite(cap.lsl)) out += '<line x1="'+px(cap.lsl).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(cap.lsl).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.red+'" stroke-width="1.8" stroke-dasharray="4,2"/>';
    if(Number.isFinite(cap.usl)) out += '<line x1="'+px(cap.usl).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(cap.usl).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.red+'" stroke-width="1.8" stroke-dasharray="4,2"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Capability Histogram (Cpk='+fmt(cap.cpk,3)+', Ppk='+fmt(cap.ppk,3)+', PPM='+fmt(cap.ppmWithin,1)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderWeibSvg(wb){
    const p = spPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xs = wb.probPts.map(pt => pt.lnT), ys = wb.probPts.map(pt => pt.yWeib);
    const xLo = __psMin(xs) - 0.2, xHi = __psMax(xs) + 0.2, yLo = Math.min(__psMin(ys), -3), yHi = Math.max(__psMax(ys), 1.2);
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    const y0 = wb.beta * (xLo - Math.log(wb.eta)), y1 = wb.beta * (xHi - Math.log(wb.eta));
    out += '<line x1="'+px(xLo).toFixed(1)+'" y1="'+py(y0).toFixed(1)+'" x2="'+px(xHi).toFixed(1)+'" y2="'+py(y1).toFixed(1)+'" stroke="'+p.red+'" stroke-width="2"/>';
    wb.probPts.forEach(pt => out += '<circle cx="'+px(pt.lnT).toFixed(1)+'" cy="'+py(pt.yWeib).toFixed(1)+'" r="3.8" fill="'+p.blue+'"/>');
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Weibull Probability (beta='+fmt(wb.beta,3)+', eta='+fmt(wb.eta,2)+', B10='+fmt(wb.b10,2)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderGageSvg(grr){
    const p = spPal(), W = 450, H = 250, pad = { l: 95, r: 24, t: 22, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const bars = [
      ['Total Gage R&R', grr.pctGrrSV, '#dc2626'],
      ['Repeatability', 100 * (grr.sdRepeat / grr.sdTotal), '#f59e0b'],
      ['Reproducibility', 100 * (grr.sdReprod / grr.sdTotal), '#8b5cf6'],
      ['Part-to-Part', 100 * (grr.sdPart / grr.sdTotal), '#059669']
    ];
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    const rowH = ph / bars.length;
    bars.forEach(([lbl, val, col], idx) => {
      const y = pad.t + idx * rowH + 8, bh = Math.max(10, rowH - 16), bw = (Math.min(100, val) / 100) * pw;
      out += '<text x="'+(pad.l-6)+'" y="'+(y+bh*0.72).toFixed(1)+'" font-size="10" text-anchor="end" fill="'+p.ink+'">'+lbl+'</text>';
      out += '<rect x="'+pad.l+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+bh.toFixed(1)+'" fill="'+col+'" rx="2"/>';
      out += '<text x="'+(pad.l+bw+4).toFixed(1)+'" y="'+(y+bh*0.72).toFixed(1)+'" font-size="9.5" fill="'+p.ink+'">'+val.toFixed(1)+'%</text>';
    });
    out += '<line x1="'+(pad.l+0.1*pw).toFixed(1)+'" y1="'+pad.t+'" x2="'+(pad.l+0.1*pw).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.ok+'" stroke-dasharray="3,2"/>';
    out += '<line x1="'+(pad.l+0.3*pw).toFixed(1)+'" y1="'+pad.t+'" x2="'+(pad.l+0.3*pw).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.red+'" stroke-dasharray="3,2"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">AIAG %StudyVar (GRR='+grr.pctGrrSV.toFixed(1)+'%, ndc='+grr.ndc+', '+grr.grade+')</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'ctrl', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psSpcProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psSpcProBack';
    d.innerHTML =
      '<div id="psSpcProBox" role="dialog" aria-label="PlotStudio SPC, Capability, Weibull & Gage R&R Pro">' +
        '<div id="psSpHead"><span>PlotStudio SPC &amp; Quality Reliability Pro <span class="ps-sp-badge">I-MR / Xbar-R / EWMA / CUSUM · Cp/Cpk/PPM · Weibull MLE · Gage R&amp;R</span></span><button id="psSpClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psSpTabs">' +
          '<button class="ps-sp-tab active" data-tab="ctrl" type="button">Control Charts + Nelson</button>' +
          '<button class="ps-sp-tab" data-tab="cap" type="button">Process Capability Cp/Cpk</button>' +
          '<button class="ps-sp-tab" data-tab="weib" type="button">Weibull Reliability MLE</button>' +
          '<button class="ps-sp-tab" data-tab="grr" type="button">Gage R&amp;R ANOVA</button>' +
        '</div>' +
        '<div id="psSpBody">' +
          '<div class="ps-sp-pane active" data-pane="ctrl">' +
            '<div class="ps-sp-card"><div class="ps-sp-grid">' +
              '<div class="ps-sp-fld"><label>Data Column</label><select id="psSpCcCol"></select></div>' +
              '<div class="ps-sp-fld"><label>Chart Type</label><select id="psSpCcType"><option value="imr" selected>I-MR (Individuals)</option><option value="xbar">Xbar-R (Subgroups)</option><option value="ewma">EWMA</option><option value="cusum">Tabular CUSUM</option></select></div>' +
              '<div class="ps-sp-fld"><label>Subgroup n / EWMA lam</label><input id="psSpCcParam" type="number" step="0.1" value="5"></div>' +
              '<div class="ps-sp-fld"><button id="psSpCcRun" type="button" class="btn primary" style="height:27px">Run Control Chart</button></div>' +
            '</div></div>' +
            '<div id="psSpCcKpis" class="ps-sp-kpis"></div>' +
            '<div class="ps-sp-split"><div id="psSpCcTbl" class="ps-sp-tbl-wrap"></div><div id="psSpCcSvg" class="ps-sp-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="cap">' +
            '<div class="ps-sp-card"><div class="ps-sp-grid">' +
              '<div class="ps-sp-fld"><label>Measurement Column</label><select id="psSpCapCol"></select></div>' +
              '<div class="ps-sp-fld"><label>LSL</label><input id="psSpCapLsl" type="number" step="any" value="9.5"></div>' +
              '<div class="ps-sp-fld"><label>USL</label><input id="psSpCapUsl" type="number" step="any" value="10.5"></div>' +
              '<div class="ps-sp-fld"><label>Subgroup Size (1=I-MR)</label><input id="psSpCapSub" type="number" min="1" max="10" value="1"></div>' +
              '<div class="ps-sp-fld"><button id="psSpCapRun" type="button" class="btn primary" style="height:27px">Compute Cp / Cpk / PPM</button></div>' +
            '</div></div>' +
            '<div id="psSpCapKpis" class="ps-sp-kpis"></div>' +
            '<div class="ps-sp-split"><div id="psSpCapTbl" class="ps-sp-tbl-wrap"></div><div id="psSpCapSvg" class="ps-sp-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="weib">' +
            '<div class="ps-sp-card"><div class="ps-sp-grid">' +
              '<div class="ps-sp-fld"><label>Failure Time Column</label><select id="psSpWbTime"></select></div>' +
              '<div class="ps-sp-fld"><label>Censor Col (1=Fail, 0=Cens)</label><select id="psSpWbCens"></select></div>' +
              '<div class="ps-sp-fld"><button id="psSpWbRun" type="button" class="btn primary" style="height:27px">Fit Weibull MLE</button></div>' +
            '</div></div>' +
            '<div id="psSpWbKpis" class="ps-sp-kpis"></div>' +
            '<div class="ps-sp-split"><div id="psSpWbTbl" class="ps-sp-tbl-wrap"></div><div id="psSpWbSvg" class="ps-sp-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="grr">' +
            '<div class="ps-sp-card"><div class="ps-sp-grid">' +
              '<div class="ps-sp-fld"><label>Part ID Column</label><select id="psSpGrrPart"></select></div>' +
              '<div class="ps-sp-fld"><label>Operator Column</label><select id="psSpGrrOp"></select></div>' +
              '<div class="ps-sp-fld"><label>Measurement Column</label><select id="psSpGrrVal"></select></div>' +
              '<div class="ps-sp-fld"><label>Tolerance (optional)</label><input id="psSpGrrTol" type="number" step="any" placeholder="e.g. 2.0"></div>' +
              '<div class="ps-sp-fld"><button id="psSpGrrRun" type="button" class="btn primary" style="height:27px">Run Gage R&amp;R ANOVA</button></div>' +
            '</div></div>' +
            '<div id="psSpGrrKpis" class="ps-sp-kpis"></div>' +
            '<div class="ps-sp-split"><div id="psSpGrrTbl" class="ps-sp-tbl-wrap"></div><div id="psSpGrrSvg" class="ps-sp-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psSpFoot">' +
          '<span id="psSpStatus" class="ps-sp-status">Ready — select QC / reliability / MSA columns.</span>' +
          '<button id="psSpReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psSpClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psSpTabs .ps-sp-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psSpTabs .ps-sp-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psSpBody .ps-sp-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getNumCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      const out = [];
      for(let r = 0; r < nr; r++){ const v = parseFloat(cols[ci].values[r]); if(Number.isFinite(v)) out.push(v); }
      return out;
    };
    const getRawCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      return (cols[ci].values || []).slice(0, nr);
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-sp-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psSpCcRun').onclick = () => {
      try{
        const vals = getNumCol(Number($('psSpCcCol').value));
        const type = $('psSpCcType').value;
        const param = Number($('psSpCcParam').value);
        const cc = controlChartPro(vals, { type, subgroupSize: param, lambda: param > 0 && param <= 1 ? param : 0.2 });
        renderKpis('psSpCcKpis', [
          ['Centerline (CL)', fmt(cc.cl, 4)],
          ['UCL / LCL', fmt(cc.ucl, 3) + ' / ' + fmt(cc.lcl, 3)],
          ['Sigma_within', fmt(cc.sigmaWithin, 4)],
          ['Nelson Alerts', String(cc.violations.length), cc.violations.length === 0 ? 'ps-sp-ok' : 'ps-sp-warn']
        ]);
        let tbl = '<table class="ps-sp-tbl"><thead><tr><th>Index</th><th>Rule</th><th>Detail</th></tr></thead><tbody>';
        if(!cc.violations.length) tbl += '<tr><td colspan="3">Process In Statistical Control (0 Nelson rule triggers)</td></tr>';
        else cc.violations.forEach(v => tbl += '<tr><td>#'+(v.index+1)+'</td><td>'+esc(v.rule)+'</td><td>'+esc(v.detail)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psSpCcTbl').innerHTML = tbl;
        $('psSpCcSvg').innerHTML = renderCtrlSvg(cc);
        $('psSpStatus').textContent = type.toUpperCase() + ' complete: ' + cc.violations.length + ' Nelson alerts.';
      }catch(e){ $('psSpStatus').textContent = 'Control Chart notice: ' + e.message; }
    };

    $('psSpCapRun').onclick = () => {
      try{
        const vals = getNumCol(Number($('psSpCapCol').value));
        const cap = capabilityPro(vals, { lsl: $('psSpCapLsl').value, usl: $('psSpCapUsl').value, subgroupSize: $('psSpCapSub').value });
        renderKpis('psSpCapKpis', [
          ['Cp / Cpk', fmt(cap.cp, 3) + ' / ' + fmt(cap.cpk, 3), cap.cpk >= 1.33 ? 'ps-sp-ok' : 'ps-sp-warn'],
          ['Pp / Ppk', fmt(cap.pp, 3) + ' / ' + fmt(cap.ppk, 3)],
          ['Sigma Level', fmt(cap.sigmaLevel, 2) + ' sig'],
          ['Expected PPM', fmt(cap.ppmWithin, 1) + ' (O: ' + fmt(cap.ppmOverall, 1) + ')']
        ]);
        lastResHtml = '<table class="ps-sp-tbl"><thead><tr><th>Metric</th><th>Within</th><th>Overall</th></tr></thead><tbody>' +
          '<tr><td>Std Dev</td><td>'+fmt(cap.sigmaWithin,5)+'</td><td>'+fmt(cap.sigmaOverall,5)+'</td></tr>' +
          '<tr><td>Potential (Cp / Pp)</td><td>'+fmt(cap.cp,4)+'</td><td>'+fmt(cap.pp,4)+'</td></tr>' +
          '<tr><td>Actual (Cpk / Ppk)</td><td>'+fmt(cap.cpk,4)+'</td><td>'+fmt(cap.ppk,4)+'</td></tr>' +
          '<tr><td>Taguchi Cpm</td><td>—</td><td>'+fmt(cap.cpm,4)+'</td></tr>' +
          '<tr><td>Defect Rate (PPM)</td><td>'+fmt(cap.ppmWithin,2)+'</td><td>'+fmt(cap.ppmOverall,2)+'</td></tr></tbody></table>';
        $('psSpCapTbl').innerHTML = lastResHtml;
        $('psSpCapSvg').innerHTML = renderCapSvg(cap);
        $('psSpStatus').textContent = 'Capability: Cpk = ' + fmt(cap.cpk, 3) + ', Expected PPM = ' + fmt(cap.ppmWithin, 1);
      }catch(e){ $('psSpStatus').textContent = 'Capability notice: ' + e.message; }
    };

    $('psSpWbRun').onclick = () => {
      try{
        const t = getNumCol(Number($('psSpWbTime').value));
        const cIdx = Number($('psSpWbCens').value);
        const cens = cIdx >= 0 ? getRawCol(cIdx) : null;
        const wb = weibullPro(t, cens);
        renderKpis('psSpWbKpis', [
          ['Shape beta (MLE)', fmt(wb.beta, 4)],
          ['Scale eta (B63.2)', fmt(wb.eta, 4)],
          ['MTTF / B10 Life', fmt(wb.mttf, 2) + ' / ' + fmt(wb.b10, 2), 'ps-sp-ok'],
          ['Regime', wb.regime]
        ]);
        lastResHtml = '<table class="ps-sp-tbl"><thead><tr><th>Weibull MLE</th><th>Estimate</th></tr></thead><tbody>' +
          '<tr><td>Failures / Censored</td><td>'+wb.nFailures+' / '+wb.nCensored+'</td></tr>' +
          '<tr><td>Shape (beta)</td><td>'+fmt(wb.beta,5)+' ('+esc(wb.regime)+')</td></tr>' +
          '<tr><td>Characteristic Life (eta)</td><td>'+fmt(wb.eta,4)+'</td></tr>' +
          '<tr><td>B10 / B50 / MTTF</td><td>'+fmt(wb.b10,3)+' / '+fmt(wb.b50,3)+' / '+fmt(wb.mttf,3)+'</td></tr>' +
          '<tr><td>Median Rank R^2</td><td>'+wb.r2.toFixed(5)+'</td></tr></tbody></table>';
        $('psSpWbTbl').innerHTML = lastResHtml;
        $('psSpWbSvg').innerHTML = renderWeibSvg(wb);
        $('psSpStatus').textContent = 'Weibull MLE: beta = ' + fmt(wb.beta, 3) + ', eta = ' + fmt(wb.eta, 2) + '.';
      }catch(e){ $('psSpStatus').textContent = 'Weibull notice: ' + e.message; }
    };

    $('psSpGrrRun').onclick = () => {
      try{
        const grr = gageRRPro(
          getRawCol(Number($('psSpGrrPart').value)),
          getRawCol(Number($('psSpGrrOp').value)),
          getRawCol(Number($('psSpGrrVal').value)),
          { tolerance: $('psSpGrrTol').value }
        );
        renderKpis('psSpGrrKpis', [
          ['%GRR (Study Var)', grr.pctGrrSV.toFixed(2) + '%', grr.pctGrrSV < 10 ? 'ps-sp-ok' : 'ps-sp-warn'],
          ['%Contribution', grr.pctContrib.toFixed(2) + '%'],
          ['Distinct Cat (ndc)', String(grr.ndc), grr.ndc >= 5 ? 'ps-sp-ok' : 'ps-sp-warn'],
          ['AIAG Grade', grr.grade]
        ]);
        lastResHtml = '<table class="ps-sp-tbl"><thead><tr><th>Component</th><th>StdDev</th><th>%StudyVar</th></tr></thead><tbody>' +
          '<tr><td>Total Gage R&amp;R</td><td>'+fmt(grr.sdGrr,5)+'</td><td>'+grr.pctGrrSV.toFixed(2)+'%</td></tr>' +
          '<tr><td>Repeatability (EV)</td><td>'+fmt(grr.sdRepeat,5)+'</td><td>'+(100*grr.sdRepeat/grr.sdTotal).toFixed(2)+'%</td></tr>' +
          '<tr><td>Reproducibility (AV)</td><td>'+fmt(grr.sdReprod,5)+'</td><td>'+(100*grr.sdReprod/grr.sdTotal).toFixed(2)+'%</td></tr>' +
          '<tr><td>Part-to-Part (PV)</td><td>'+fmt(grr.sdPart,5)+'</td><td>'+(100*grr.sdPart/grr.sdTotal).toFixed(2)+'%</td></tr>' +
          '<tr><td>Part x Op p / ndc</td><td>p = '+fmt(grr.pPO,4)+'</td><td>ndc = '+grr.ndc+'</td></tr></tbody></table>';
        $('psSpGrrTbl').innerHTML = lastResHtml;
        $('psSpGrrSvg').innerHTML = renderGageSvg(grr);
        $('psSpStatus').textContent = 'Gage R&R complete: %GRR=' + grr.pctGrrSV.toFixed(1) + '%, ndc=' + grr.ndc + ' (' + grr.grade + ').';
      }catch(e){ $('psSpStatus').textContent = 'Gage R&R notice: ' + e.message; }
    };

    $('psSpReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'SPC & Quality Pro (' + activeTab.toUpperCase() + ')', category: 'SPC / QUALITY', html: lastResHtml || '<p>Run an SPC / Reliability analysis first.</p>' });
      $('psSpStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const pairs = [['psSpCcCol',0],['psSpCapCol',0],['psSpWbTime',0],['psSpGrrPart',0],['psSpGrrOp',1],['psSpGrrVal',2]];
      pairs.forEach(([id, defIdx]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(defIdx, cols.length - 1)); }
      });
      if($('psSpWbCens')) $('psSpWbCens').innerHTML = '<option value="-1" selected>All Uncensored (Failures)</option>' + opts;
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'ctrl';
    const b = document.querySelector('#psSpTabs .ps-sp-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psSpcProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psDomainFitBtn') || $('psChemProBtn') || $('psLayerLinkBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psSpcProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psSpcProBtn'; b.className = 'btn';
      b.textContent = 'SPC / Quality Pro...';
      b.title = 'Control Charts (I-MR, Xbar-R, EWMA, CUSUM + Nelson Rules), Cp/Cpk, Weibull MLE & Gage R&R';
      b.onclick = () => open({ tab: 'ctrl' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnSpcPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnSpcPro';
      mb.textContent = 'SPC / Capability / Weibull / Gage R&R...';
      mb.onclick = () => open({ tab: 'ctrl' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psSpcMenuAdded){
      window.__psSpcMenuAdded = true;
      window._psAnalysis.add('SPC Control Charts, Capability & Weibull / Gage R&R...', () => open({ tab: 'ctrl' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_SPC_QC_PRO = {
    controlChartPro, capabilityPro, weibullPro, gageRRPro,
    open, installHooks
  };
  window.psOriginR3Step07Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v164', 274, 'PlotStudio Round 3 Step 7/10: SPC & Quality Pro — I-MR/Xbar-R/EWMA/CUSUM + Nelson Rules, Cp/Cpk/PPM, Weibull MLE & Gage R&R ANOVA');
  }
})();
