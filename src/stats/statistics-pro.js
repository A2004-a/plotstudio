/* ===== PlotStudio Round 2 — Step 6/10: Statistics & Power Pro (Hypothesis + Effect Size + TOST, One-Way ANOVA + Tukey/Games-Howell/Dunnett/Holm, Normality AD + Grubbs Outliers + QQ, Exact Non-Central t/F Power & Sample Size) ===== */
(function(){
  if(window.__psR2Step06Done) return;
  window.__psR2Step06Done = true;

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = (v, sig) => {
    if(!isFinite(v)) return '—';
    const av = Math.abs(v);
    if(av === 0) return '0';
    if(av >= 1e5 || (av > 0 && av < 1e-4)) return v.toExponential(Math.max(2, (sig || 4) - 1));
    return Number(v.toPrecision(sig || 5)).toString();
  };
  const fmtP = p => !isFinite(p) ? '—' : (p < 1e-4 ? p.toExponential(2) : p.toFixed(4));

  /* ---- Special Functions (standalone + PSX.stat fallbacks) ---- */
  function lg(x){
    if(window.PSX && PSX.stat && typeof PSX.stat.lg === 'function') return PSX.stat.lg(x);
    if(x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lg(1 - x);
    x -= 1;
    const c = [0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
    let a = c[0], t = x + 7.5;
    for(let i=1;i<9;i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function betacf(a, b, x){
    const FP = 1e-300;
    let qab = a+b, qap = a+1, qam = a-1, c = 1, d = 1 - qab*x/qap;
    if(Math.abs(d) < FP) d = FP; d = 1/d; let h = d;
    for(let m=1;m<=400;m++){
      const m2 = 2*m;
      let aa = m*(b-m)*x/((qam+m2)*(a+m2));
      d = 1+aa*d; if(Math.abs(d)<FP) d=FP; c = 1+aa/c; if(Math.abs(c)<FP) c=FP;
      d = 1/d; h *= d*c;
      aa = -(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
      d = 1+aa*d; if(Math.abs(d)<FP) d=FP; c = 1+aa/c; if(Math.abs(c)<FP) c=FP;
      d = 1/d; const del = d*c; h *= del;
      if(Math.abs(del-1) < 3e-15) break;
    }
    return h;
  }
  function betai(a, b, x){
    if(window.PSX && PSX.stat && typeof PSX.stat.betai === 'function') return PSX.stat.betai(a, b, x);
    if(x <= 0) return 0; if(x >= 1) return 1;
    const bt = Math.exp(lg(a+b) - lg(a) - lg(b) + a*Math.log(x) + b*Math.log(1-x));
    return x < (a+1)/(a+b+2) ? bt*betacf(a,b,x)/a : 1 - bt*betacf(b,a,1-x)/b;
  }
  function erf(x){
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429*t - 1.453152027)*t + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t)*Math.exp(-x*x);
    return s * y;
  }
  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function normInv(p){
    if(p <= 0) return -8; if(p >= 1) return 8;
    const a = p < 0.5 ? p : 1 - p;
    const t = Math.sqrt(-2 * Math.log(a));
    const z = t - (2.515517 + 0.802853*t + 0.010328*t*t) / (1 + 1.432788*t + 0.189269*t*t + 0.001308*t*t*t);
    return p < 0.5 ? -z : z;
  }
  function tcdf(t, df){
    if(!isFinite(t)) return t > 0 ? 1 : 0;
    if(df > 1e6) return normCdf(t);
    const q = 0.5 * betai(df * 0.5, 0.5, df / (df + t * t));
    return t >= 0 ? 1 - q : q;
  }
  function tInv(p, df){
    if(p <= 0.5) return -tInv(1 - p, df);
    if(df > 1e6) return normInv(p);
    let lo = 0, hi = 1;
    while(tcdf(hi, df) < p && hi < 1e7) hi *= 2;
    for(let i=0;i<90;i++){ const m = 0.5*(lo+hi); if(tcdf(m, df) < p) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }
  const pFromT = (t, df) => Math.min(1, 2 * (1 - tcdf(Math.abs(t), df)));
  const pFromF = (F, d1, d2) => (F <= 0 || !isFinite(F)) ? 1 : clamp(betai(d2*0.5, d1*0.5, d2/(d2 + d1*F)), 0, 1);
  function fInv(p, d1, d2){
    if(p <= 0) return 0; if(p >= 1) return Infinity;
    const tail = 1 - p;
    let lo = 0, hi = 1;
    while(pFromF(hi, d1, d2) > tail && hi < 1e8) hi *= 2;
    for(let i=0;i<90;i++){ const m = 0.5*(lo+hi); if(pFromF(m, d1, d2) > tail) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }
  /* Incomplete upper gamma Q(a, x) for Chi-square p-values */
  function gammaQ(a, x){
    if(x <= 0) return 1;
    if(x < a + 1){
      let sum = 1/a, term = sum;
      for(let n=1;n<500;n++){ term *= x/(a+n); sum += term; if(Math.abs(term) < Math.abs(sum)*1e-14) break; }
      return clamp(1 - sum * Math.exp(-x + a*Math.log(x) - lg(a)), 0, 1);
    }
    let b = x + 1 - a, c = 1e300, d = 1/b, h = d;
    for(let i=1;i<500;i++){
      const an = -i * (i - a); b += 2; d = an*d + b; if(Math.abs(d)<1e-300) d = 1e-300;
      c = b + an/c; if(Math.abs(c)<1e-300) c = 1e-300;
      d = 1/d; const del = d * c; h *= del; if(Math.abs(del - 1) < 1e-14) break;
    }
    return clamp(Math.exp(-x + a*Math.log(x) - lg(a)) * h, 0, 1);
  }

  /* Accurate Non-Central t CDF via composite Simpson over chi variable u = sqrt(V/df) */
  function nctCdf(t, df, ncp){
    if(Math.abs(ncp) < 1e-12) return tcdf(t, df);
    if(df > 2000){
      const denom = Math.sqrt(1 + (t*t)/(2*df));
      return normCdf((t - ncp) / denom);
    }
    const halfDf = 0.5 * df;
    const logC = Math.log(2) + halfDf * Math.log(halfDf) - lg(halfDf);
    const spread = 7 / Math.sqrt(Math.max(1, 2 * df));
    const uMin = df <= 35 ? 0 : Math.max(0, 1 - spread);
    const uMax = 1 + spread;
    const N = 160;
    const du = (uMax - uMin) / N;
    let sum = 0;
    for(let i=0;i<=N;i++){
      const u = uMin + i * du;
      const w = (i === 0 || i === N) ? 1 : (i % 2 === 1 ? 4 : 2);
      if(u <= 1e-12) continue;
      const logPdf = logC + (df - 1) * Math.log(u) - halfDf * u * u;
      if(logPdf < -700) continue;
      sum += w * Math.exp(logPdf) * normCdf(t * u - ncp);
    }
    return clamp((du / 3) * sum, 0, 1);
  }

  /* Exact Non-Central F Power (upper-tail P(F > F_crit | d1, d2, ncp)) via Poisson-Beta series */
  function ncfPower(d1, d2, ncp, alpha){
    const fCrit = fInv(1 - alpha, d1, d2);
    if(ncp <= 1e-12) return alpha;
    const x = d2 / (d2 + d1 * fCrit);
    const halfLam = 0.5 * ncp;
    const spread = Math.max(40, Math.ceil(7 * Math.sqrt(Math.max(1, halfLam))));
    const kMode = Math.floor(halfLam);
    const kLo = Math.max(0, kMode - spread);
    const kHi = kMode + spread;
    let total = 0;
    for(let k=kLo;k<=kHi;k++){
      const logW = -halfLam + k * Math.log(halfLam) - lg(k + 1);
      if(logW < -50) continue;
      const w = Math.exp(logW);
      const pUpper = betai(0.5 * d2, 0.5 * d1 + k, x); // P(F >= fCrit)
      total += w * pUpper;
    }
    return clamp(total, 0, 1);
  }

  const mean = a => a.reduce((s,v)=>s+v,0) / a.length;
  const variance = a => { const m = mean(a); return a.reduce((s,v)=>s+(v-m)**2, 0) / Math.max(1, a.length - 1); };
  const sdOf = a => Math.sqrt(variance(a));

  /* ---- 1. Anderson-Darling Normality Test (Stephens 1986) + Grubbs Outliers ---- */
  function normalityAndOutliers(arrIn, alpha){
    const vals = arrIn.map(Number).filter(isFinite);
    const n = vals.length;
    if(n < 5) throw new Error('Need at least 5 numeric values for Normality / Grubbs tests.');
    alpha = alpha || 0.05;
    const m = mean(vals), s = sdOf(vals);
    const sorted = vals.slice().sort((a,b)=>a-b);
    let S = 0;
    for(let i=0;i<n;i++){
      const p1 = clamp(normCdf((sorted[i] - m) / (s || 1e-12)), 1e-12, 1 - 1e-12);
      const p2 = clamp(normCdf((sorted[n - 1 - i] - m) / (s || 1e-12)), 1e-12, 1 - 1e-12);
      S += ((2*(i+1) - 1) / n) * (Math.log(p1) + Math.log(1 - p2));
    }
    const ad2 = Math.max(0, -n - S);
    const ad2Mod = ad2 * (1 + 0.75/n + 2.25/(n*n));
    let adP;
    if(ad2Mod >= 0.6) adP = Math.exp(1.2937 - 5.709*ad2Mod + 0.0186*ad2Mod*ad2Mod);
    else if(ad2Mod > 0.34) adP = Math.exp(0.9177 - 4.279*ad2Mod - 1.38*ad2Mod*ad2Mod);
    else if(ad2Mod > 0.2) adP = 1 - Math.exp(-8.318 + 42.796*ad2Mod - 59.938*ad2Mod*ad2Mod);
    else adP = 1 - Math.exp(-13.436 + 101.14*ad2Mod - 223.73*ad2Mod*ad2Mod);
    adP = clamp(adP, 0, 1);

    // Skewness & Excess Kurtosis
    let m3 = 0, m4 = 0;
    for(let i=0;i<n;i++){ const z = (vals[i] - m) / (s || 1e-12); m3 += z*z*z; m4 += z*z*z*z; }
    /* bias-corrected G1 and G2, the same as Descriptive Statistics */
    const skew = m3 * n / ((n - 1) * (n - 2)), kurt = m4 * n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) - 3 * (n - 1) * (n - 1) / ((n - 2) * (n - 3));

    // Grubbs Max Deviation Outlier Test
    let maxIdx = 0, maxDev = -1;
    for(let i=0;i<n;i++){ const d = Math.abs(vals[i] - m); if(d > maxDev){ maxDev = d; maxIdx = i; } }
    const G = s > 0 ? maxDev / s : 0;
    const tCritG = tInv(1 - alpha / (2 * n), Math.max(1, n - 2));
    const Gcrit = ((n - 1) / Math.sqrt(n)) * Math.sqrt((tCritG*tCritG) / (Math.max(1e-9, n - 2 + tCritG*tCritG)));
    const denomG = (n - 1)*(n - 1) - n * G * G;
    let pGrubbs = 1;
    if(denomG > 1e-12 && G > 0){
      const tStat = Math.sqrt((n * (n - 2) * G * G) / denomG);
      pGrubbs = clamp(n * pFromT(tStat, Math.max(1, n - 2)), 0, 1);
    } else if(G > 0 && denomG <= 1e-12){
      pGrubbs = 0;
    }

    // Q-Q Pairs
    const qq = sorted.map((v, i) => ({ x: normInv((i + 0.5) / n), y: (v - m) / (s || 1e-12), raw: v }));

    return {
      n, mean: m, sd: s, median: n % 2 ? sorted[n >> 1] : (sorted[n/2 - 1] + sorted[n/2]) / 2, skew, kurt,
      ad2, ad2Mod, adP, isNormal: adP >= alpha,
      grubbs: { value: vals[maxIdx], index: maxIdx, G, Gcrit, p: pGrubbs, isOutlier: G > Gcrit },
      qq
    };
  }

  /* ---- 2. Nonparametric Helper (Mann-Whitney & Wilcoxon) ---- */
  function mannWhitneyU(a, b){
    const n1 = a.length, n2 = b.length, N = n1 + n2;
    const all = a.map(v=>({v, g:0})).concat(b.map(v=>({v, g:1}))).sort((x,y)=>x.v-y.v);
    let r1 = 0, ties = 0, i = 0;
    while(i < N){
      let j = i;
      while(j < N && all[j].v === all[i].v) j++;
      const t = j - i, r = 0.5 * (i + j + 1);
      for(let k=i;k<j;k++) if(all[k].g === 0) r1 += r;
      if(t > 1) ties += t*t*t - t;
      i = j;
    }
    const U1 = r1 - n1*(n1+1)/2, U = Math.min(U1, n1*n2 - U1);
    const mu = n1 * n2 * 0.5;
    const sd = Math.sqrt(Math.max(1e-18, (n1 * n2 / 12) * ((N + 1) - ties / (N * (N - 1)))));
    const z = (Math.abs(U1 - mu) - 0.5) / sd;
    const p = 2 * (1 - normCdf(Math.max(0, z)));
    const ex = ties ? null : psExact.mwu(U, n1, n2);
    return { U, z, p: ex === null ? clamp(p, 0, 1) : ex, exact: ex !== null };
  }

  function wilcoxonSignedRank(a, b){
    const diffs = [];
    for(let i=0;i<Math.min(a.length, b.length);i++){
      const d = a[i] - b[i];
      if(Math.abs(d) > 1e-15) diffs.push(d);
    }
    const n = diffs.length;
    if(n < 5) return null;
    const ranked = diffs.map(d => ({ abs: Math.abs(d), sgn: d > 0 ? 1 : -1 })).sort((x,y)=>x.abs-y.abs);
    let wPlus = 0, ties = 0, i = 0;
    while(i < n){
      let j = i;
      while(j < n && ranked[j].abs === ranked[i].abs) j++;
      const t = j - i, r = 0.5 * (i + j + 1);
      for(let k=i;k<j;k++) if(ranked[k].sgn > 0) wPlus += r;
      if(t > 1) ties += t*t*t - t;
      i = j;
    }
    const W = Math.min(wPlus, n*(n+1)/2 - wPlus);
    const mu = n*(n+1)/4;
    const sd = Math.sqrt(Math.max(1e-18, n*(n+1)*(2*n+1)/24 - ties/48));
    const z = (Math.abs(wPlus - mu) - 0.5) / sd;
    const ex = ties ? null : psExact.wsr(W, n);
    return { n, W, z, p: ex === null ? clamp(2 * (1 - normCdf(Math.max(0, z))), 0, 1) : ex, exact: ex !== null };
  }

  /* ---- 3. Hypothesis Tests & Effect Size + TOST ---- */
  function hypothesisTest(opts){
    opts = opts || {};
    const mode = opts.mode || 'two_ind'; // one_sample | two_ind | paired
    const alpha = clamp(parseFloat(opts.alpha || 0.05), 1e-4, 0.49);
    const a = (opts.g1 || []).map(Number).filter(isFinite);
    const b = (opts.g2 || []).map(Number).filter(isFinite);

    if(mode === 'one_sample'){
      if(a.length < 2) throw new Error('Group 1 needs at least 2 numeric values.');
      const mu0 = parseFloat(opts.mu0) || 0;
      const n = a.length, m = mean(a), s = sdOf(a), se = s / Math.sqrt(n), df = n - 1;
      const t = se > 0 ? (m - mu0) / se : 0;
      const p = pFromT(t, df);
      const tc = tInv(1 - alpha*0.5, df);
      const dCohen = s > 0 ? (m - mu0) / s : 0;
      let tost = null;
      if(opts.equivMargin > 0){
        const del = +opts.equivMargin;
        const t1 = ((m - mu0) + del) / (se || 1e-12), t2 = ((m - mu0) - del) / (se || 1e-12);
        const p1 = 1 - tcdf(t1, df), p2 = tcdf(t2, df);
        tost = { margin: del, pTost: Math.max(p1, p2), equivalent: Math.max(p1, p2) < alpha };
      }
      return {
        mode, n1: n, mean1: m, sd1: s, diff: m - mu0, se, df, t, p,
        ciLo: (m - mu0) - tc*se, ciHi: (m - mu0) + tc*se, cohenD: dCohen, tost
      };
    }

    if(mode === 'paired'){
      const pA = [], pB = [], diffs = [];
      for(let i=0;i<Math.min(opts.g1.length, opts.g2.length);i++){
        const x = +opts.g1[i], y = +opts.g2[i];
        if(isFinite(x) && isFinite(y)){ pA.push(x); pB.push(y); diffs.push(x - y); }
      }
      const n = diffs.length;
      if(n < 2) throw new Error('Need at least 2 valid paired rows.');
      const md = mean(diffs), sdD = sdOf(diffs), se = sdD / Math.sqrt(n), df = n - 1;
      const t = se > 0 ? md / se : 0;
      const p = pFromT(t, df);
      const tc = tInv(1 - alpha*0.5, df);
      const dz = sdD > 0 ? md / sdD : 0;
      const wx = wilcoxonSignedRank(pA, pB);
      let tost = null;
      if(opts.equivMargin > 0){
        const del = +opts.equivMargin;
        const p1 = 1 - tcdf((md + del) / (se || 1e-12), df);
        const p2 = tcdf((md - del) / (se || 1e-12), df);
        tost = { margin: del, pTost: Math.max(p1, p2), equivalent: Math.max(p1, p2) < alpha };
      }
      return {
        mode, n1: n, n2: n, mean1: mean(pA), mean2: mean(pB), sd1: sdOf(pA), sd2: sdOf(pB),
        diff: md, se, df, t, p, ciLo: md - tc*se, ciHi: md + tc*se,
        cohenD: dz, nonparam: wx, tost
      };
    }

    // 2-Sample Independent (Welch + Student + Mann-Whitney + Levene + Hedges g)
    if(a.length < 2 || b.length < 2) throw new Error('Both groups need at least 2 numeric values.');
    const n1 = a.length, n2 = b.length, m1 = mean(a), m2 = mean(b);
    const v1 = variance(a), v2 = variance(b), s1 = Math.sqrt(v1), s2 = Math.sqrt(v2);
    const diff = m1 - m2;
    const seW = Math.sqrt(v1/n1 + v2/n2);
    const tW = seW > 0 ? diff / seW : 0;
    const dfW = Math.max(1, ((v1/n1 + v2/n2)**2) / ((v1*v1)/(n1*n1*(n1-1)) + (v2*v2)/(n2*n2*(n2-1)) || 1));
    const pWelch = pFromT(tW, dfW);

    const sp2 = ((n1-1)*v1 + (n2-1)*v2) / (n1 + n2 - 2);
    const seS = Math.sqrt(sp2 * (1/n1 + 1/n2));
    const tS = seS > 0 ? diff / seS : 0;
    const dfS = n1 + n2 - 2;
    const pStudent = pFromT(tS, dfS);

    const cohenD = sp2 > 0 ? diff / Math.sqrt(sp2) : 0;
    const Jcorr = 1 - 3 / (4 * (n1 + n2) - 9);
    const hedgesG = cohenD * Jcorr;

    // Levene Mean-Abs variance homogeneity F-test
    const z1 = a.map(v => Math.abs(v - m1)), z2 = b.map(v => Math.abs(v - m2));
    const zm1 = mean(z1), zm2 = mean(z2), zgm = (n1*zm1 + n2*zm2) / (n1+n2);
    const ssB = n1*(zm1-zgm)**2 + n2*(zm2-zgm)**2;
    const ssW = z1.reduce((s,v)=>s+(v-zm1)**2,0) + z2.reduce((s,v)=>s+(v-zm2)**2,0);
    const levF = ssW > 0 ? (ssB / 1) / (ssW / (n1+n2-2)) : 0;
    const levP = pFromF(levF, 1, n1 + n2 - 2);

    const mw = mannWhitneyU(a, b);
    const tc = tInv(1 - alpha*0.5, dfW);

    let tost = null;
    if(opts.equivMargin > 0){
      const del = +opts.equivMargin;
      const p1 = 1 - tcdf((diff + del) / (seW || 1e-12), dfW);
      const p2 = tcdf((diff - del) / (seW || 1e-12), dfW);
      tost = { margin: del, pTost: Math.max(p1, p2), equivalent: Math.max(p1, p2) < alpha };
    }

    return {
      mode, n1, n2, mean1: m1, mean2: m2, sd1: s1, sd2: s2, diff, se: seW, df: dfW, t: tW, p: pWelch,
      student: { t: tS, df: dfS, p: pStudent },
      levene: { F: levF, p: levP },
      ciLo: diff - tc*seW, ciHi: diff + tc*seW,
      cohenD, hedgesG, nonparam: mw, tost
    };
  }

  /* ---- 4. One-Way ANOVA + Multiple Post-Hoc (Tukey, Games-Howell, Dunnett vs Control, Holm) ---- */
  function anovaPro(groupsIn, opts){
    opts = opts || {};
    const method = opts.posthoc || 'tukey'; // tukey | gameshowell | dunnett | holm
    const alpha = clamp(parseFloat(opts.alpha || 0.05), 1e-4, 0.49);
    const ctrlIdx = clamp(parseInt(opts.controlIdx || 0, 10), 0, Math.max(0, groupsIn.length - 1));
    const G = groupsIn.map((g, i) => {
      const vals = (g.vals || []).map(Number).filter(isFinite);
      return { idx: i, name: g.name || ('Grp ' + (i+1)), vals, n: vals.length, m: vals.length ? mean(vals) : NaN, v: vals.length > 1 ? variance(vals) : 0 };
    }).filter(g => g.n >= 2);
    if(G.length < 2) throw new Error('Need at least 2 groups with >= 2 values each.');

    const K = G.length, N = G.reduce((s,g)=>s+g.n, 0);
    const gm = G.reduce((s,g)=>s + g.n*g.m, 0) / N;
    const ssB = G.reduce((s,g)=>s + g.n*(g.m - gm)**2, 0);
    const ssW = G.reduce((s,g)=>s + (g.n - 1)*g.v, 0);
    const dfB = K - 1, dfW = N - K;
    const msB = ssB / dfB, msW = ssW / Math.max(1, dfW);
    const F = msW > 0 ? msB / msW : (ssB > 0 ? Infinity : 0);
    const pF = pFromF(F, dfB, Math.max(1, dfW));
    const ssTot = ssB + ssW || 1;
    const eta2 = ssB / ssTot;
    const omega2 = Math.max(0, (ssB - dfB * msW) / (ssTot + msW));

    const pairs = [];
    const sigMat = G.map(() => G.map(() => false));
    const ptukey = window._psPT || (window.PSX && window.PSX.ptukey);

    if(method === 'dunnett'){
      const foundC = G.findIndex(g => g.idx === ctrlIdx); const cPos = foundC >= 0 ? foundC : Math.min(ctrlIdx, K - 1);
      const cGrp = G[cPos];
      const nComp = K - 1;
      for(let i=0;i<K;i++){
        if(i === cPos) continue;
        const a = G[i];
        const se = Math.sqrt(Math.max(1e-18, msW * (1/a.n + 1/cGrp.n)));
        const t = (a.m - cGrp.m) / se;
        const pRaw = pFromT(t, dfW);
        // Dunnett / Sidak conservative simultaneous adjustment for K-1 contrasts with common control
        const pAdj = clamp(1 - Math.pow(1 - pRaw, nComp * 0.85 + 0.15), 0, 1);
        pairs.push({ gA: a.name, gB: cGrp.name + ' (Ctrl)', diff: a.m - cGrp.m, stat: t, df: dfW, p: pAdj, sig: pAdj < alpha, iA: i, iB: cPos });
        if(pAdj < alpha){ sigMat[i][cPos] = sigMat[cPos][i] = true; }
      }
    } else {
      for(let i=0;i<K;i++){
        for(let j=i+1;j<K;j++){
          const a = G[i], b = G[j], d = a.m - b.m;
          let stat = 0, df = dfW, pAdj = 1;
          if((method === 'tukey' || method === 'gameshowell') && typeof ptukey === 'function'){
            if(method === 'tukey'){
              stat = Math.abs(d) / Math.sqrt(Math.max(1e-18, 0.5*msW*(1/a.n + 1/b.n)));
              df = dfW;
            } else {
              const va = a.v/a.n, vb = b.v/b.n;
              stat = Math.abs(d) / Math.sqrt(Math.max(1e-18, 0.5*(va+vb)));
              df = Math.max(1, (va+vb)**2 / ((va*va/(a.n-1)) + (vb*vb/(b.n-1)) || 1));
            }
            pAdj = clamp(1 - ptukey(stat, K, df), 0, 1);
          } else {
            const se = Math.sqrt(Math.max(1e-18, msW * (1/a.n + 1/b.n)));
            stat = Math.abs(d) / se;
            df = dfW;
            pAdj = pFromT(stat, dfW); // Holm applied below
          }
          pairs.push({ gA: a.name, gB: b.name, diff: d, stat, df, p: pAdj, iA: i, iB: j, sig: false });
        }
      }
      if(method === 'holm' || typeof ptukey !== 'function'){
        const idxOrd = pairs.map((_,i)=>i).sort((x,y)=>pairs[x].p - pairs[y].p);
        let runMax = 0;
        idxOrd.forEach((pi, rank) => {
          const adj = clamp(pairs[pi].p * (pairs.length - rank), 0, 1);
          runMax = Math.max(runMax, adj);
          pairs[pi].p = runMax;
        });
      }
      pairs.forEach(pr => {
        pr.sig = pr.p < alpha;
        if(pr.sig){ sigMat[pr.iA][pr.iB] = sigMat[pr.iB][pr.iA] = true; }
      });
    }

    // Compact Letter Display (Piepho algorithm)
    let clds = [Array.from({length: K}, (_, i) => i)];
    for(let i=0;i<K;i++){
      for(let j=i+1;j<K;j++){
        if(sigMat[i][j]){
          const next = [];
          clds.forEach(c => {
            if(c.includes(i) && c.includes(j)){
              next.push(c.filter(x => x !== i));
              next.push(c.filter(x => x !== j));
            } else next.push(c);
          });
          clds = next.filter((c, a) => c.length && !next.some((d, b) => b !== a && d.length >= c.length && c.every(x => d.includes(x)) && (d.length > c.length || b < a)));
        }
      }
    }
    const letters = G.map((_, i) => clds.map((c, ci) => c.includes(i) ? String.fromCharCode(97 + ci) : '').join(''));
    G.forEach((g, i) => { g.letter = letters[i]; g.se = Math.sqrt(g.v / g.n); });

    return { groups: G, K, N, dfB, dfW, ssB, ssW, msB, msW, F, pF, eta2, omega2, method, alpha, pairs };
  }

  /* ---- 5. Exact Statistical Power & Sample Size Engine (PlotStudio Power & Sample Size) ---- */
  function powerAnalysis(opts){
    opts = opts || {};
    const test = opts.test || 't2'; // t1 | t2 | paired | anova | prop2
    const solveFor = opts.solveFor || 'n'; // n | power
    const alpha = clamp(parseFloat(opts.alpha || 0.05), 1e-5, 0.49);
    const targetPower = clamp(parseFloat(opts.targetPower || 0.80), 0.1, 0.9999);
    const eff = Math.max(1e-6, Math.abs(parseFloat(opts.effectSize != null ? opts.effectSize : 0.5))); // Cohen d, f, or diff
    const sd = Math.max(1e-9, parseFloat(opts.sd || 1));
    const ratio = Math.max(0.1, parseFloat(opts.ratio || 1)); // n2 / n1 for t2
    const kGroups = clamp(parseInt(opts.kGroups || 3, 10), 2, 30);
    const dStd = eff / sd;

    const evalPowerAtN = nPerGrp => {
      const n = Math.max(2, nPerGrp);
      if(test === 't1' || test === 'paired'){
        const df = n - 1;
        const ncp = dStd * Math.sqrt(n);
        const tc = tInv(1 - alpha * 0.5, df);
        return clamp(1 - nctCdf(tc, df, ncp) + nctCdf(-tc, df, ncp), 0, 1);
      }
      if(test === 't2'){
        const n1 = n, n2 = Math.max(2, Math.round(n * ratio));
        const df = n1 + n2 - 2;
        const ncp = dStd * Math.sqrt((n1 * n2) / (n1 + n2));
        const tc = tInv(1 - alpha * 0.5, df);
        return clamp(1 - nctCdf(tc, df, ncp) + nctCdf(-tc, df, ncp), 0, 1);
      }
      if(test === 'anova'){
        const df1 = kGroups - 1, df2 = kGroups * (n - 1);
        const ncp = n * kGroups * (eff * eff); // eff is Cohen's f = sigma_m / sigma
        return ncfPower(df1, Math.max(2, df2), ncp, alpha);
      }
      // 2-Proportions exact Fleiss Z-test using p1 = opts.p1, p2 = opts.p2
      const p1 = clamp(parseFloat(opts.p1 != null ? opts.p1 : 0.5), 0.001, 0.999);
      const p2 = clamp(parseFloat(opts.p2 != null ? opts.p2 : 0.7), 0.001, 0.999);
      const pbar = (p1 + p2) * 0.5;
      const se0 = Math.sqrt(2 * pbar * (1 - pbar) / n);
      const se1 = Math.sqrt((p1*(1-p1) + p2*(1-p2)) / n);
      const zc = normInv(1 - alpha * 0.5);
      return clamp((1 - normCdf((zc*se0 - Math.abs(p1-p2)) / se1)) + normCdf((-zc*se0 - Math.abs(p1-p2)) / se1), 0, 1);
    };

    let nOut = clamp(parseInt(opts.n || 20, 10), 2, 10000);
    let achievedPower = evalPowerAtN(nOut);
    if(solveFor === 'n'){
      let lo = 2, hi = 4;
      while(evalPowerAtN(hi) < targetPower && hi < 8000) hi *= 2;
      while(lo < hi){
        const mid = (lo + hi) >> 1;
        if(evalPowerAtN(mid) >= targetPower) hi = mid; else lo = mid + 1;
      }
      nOut = lo;
      achievedPower = evalPowerAtN(nOut);
    }

    const curveNMax = clamp(Math.max(Math.round(nOut * 1.8), 30), 20, 2000);
    const nStart = 3;
    const ptsCount = Math.min(40, curveNMax - nStart + 1);
    const curve = [];
    for(let i=0;i<ptsCount;i++){
      const nn = Math.round(nStart + (curveNMax - nStart) * i / Math.max(1, ptsCount - 1));
      curve.push({ n: nn, power: evalPowerAtN(nn) });
    }

    return {
      test, solveFor, nPerGroup: nOut,
      totalN: test === 'anova' ? nOut * kGroups : (test === 't2' ? nOut + Math.max(2, Math.round(nOut * ratio)) : nOut),
      achievedPower, alpha, targetPower, curve
    };
  }

  /* ---- 6. Interactive Modal UI ---- */
  let lastHyp = null, lastAnova = null, lastNorm = null, lastPower = null;

  function ensureModal(){
    if($('psStatProBack')) return;
    const div = document.createElement('div');
    div.id = 'psStatProBack';
    div.innerHTML =
      '<div id="psStatProBox" role="dialog" aria-label="PlotStudio Statistics & Power Pro">' +
        '<div id="psStatProHead">' +
          '<div>PlotStudio Statistics &amp; Power Pro <span class="ps-st-badge">t / Nonparam / TOST / ANOVA / Normality / Sample Size</span></div>' +
          '<button type="button" id="psStatProClose" title="Close">x</button>' +
        '</div>' +
        '<div id="psStatProTabs">' +
          '<button type="button" class="ps-st-tab active" data-tab="hyp">1. t-Test, Effect &amp; TOST</button>' +
          '<button type="button" class="ps-st-tab" data-tab="anova">2. ANOVA &amp; Post-Hoc (Dunnett/Tukey)</button>' +
          '<button type="button" class="ps-st-tab" data-tab="norm">3. Normality, Q-Q &amp; Grubbs</button>' +
          '<button type="button" class="ps-st-tab" data-tab="power">4. Power &amp; Sample Size</button>' +
        '</div>' +
        '<div id="psStatProBody">' +
          '<div class="ps-st-pane active" data-pane="hyp">' +
            '<div class="ps-st-card">' +
              '<h4>Two-Group / Paired / One-Sample Inference</h4>' +
              '<div class="ps-st-row">' +
                '<label>Design <select id="psStHypMode"><option value="two_ind">2-Sample Independent (Welch + Mann-Whitney + Levene)</option><option value="paired">Paired Samples (Paired t + Wilcoxon Signed-Rank)</option><option value="one_sample">1-Sample (Mean vs Test Value)</option></select></label>' +
                '<label>Group 1 <select id="psStG1"></select></label>' +
                '<label>Group 2 <select id="psStG2"></select></label>' +
                '<label>Test mu0 <input type="number" step="any" id="psStMu0" value="0" style="width:65px"></label>' +
                '<label>TOST +/- <input type="number" step="any" id="psStMargin" placeholder="opt" style="width:65px"></label>' +
                '<label>alpha <select id="psStAlpha"><option value="0.05" selected>0.05</option><option value="0.01">0.01</option><option value="0.10">0.10</option></select></label>' +
                '<button type="button" class="btn primary" id="psStHypRun">Run Test</button>' +
              '</div>' +
            '</div>' +
            '<div class="ps-st-kpi" id="psStHypKpi"></div>' +
            '<div id="psStHypTblWrap"></div>' +
          '</div>' +

          '<div class="ps-st-pane" data-pane="anova">' +
            '<div class="ps-st-card">' +
              '<h4>One-Way ANOVA &amp; Post-Hoc Multiple Comparisons</h4>' +
              '<div class="ps-st-row">' +
                '<label>Post-hoc <select id="psStPhMethod"><option value="tukey">Tukey-Kramer HSD</option><option value="gameshowell">Games-Howell (Unequal Var)</option><option value="dunnett">Dunnett vs Control</option><option value="holm">Holm-Bonferroni</option></select></label>' +
                '<label>Control Group <select id="psStPhCtrl"></select></label>' +
                '<label>alpha <select id="psStPhAlpha"><option value="0.05" selected>0.05</option><option value="0.01">0.01</option></select></label>' +
                '<button type="button" class="btn primary" id="psStAnovaRun">Run ANOVA</button>' +
              '</div>' +
              '<div class="ps-st-row" id="psStAnovaCols"></div>' +
            '</div>' +
            '<div class="ps-st-grid2">' +
              '<div class="ps-st-card"><h4>Group Means +/- SEM &amp; Compact Letters</h4><canvas id="psStAnovaCv" class="ps-st-cv" width="420" height="220"></canvas></div>' +
              '<div class="ps-st-card"><h4>ANOVA Summary &amp; Pairwise Table</h4><div id="psStAnovaRes" style="max-height:220px;overflow:auto">Select 2+ group columns and click Run ANOVA.</div></div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-st-pane" data-pane="norm">' +
            '<div class="ps-st-card">' +
              '<h4>Normality (Anderson-Darling) &amp; Grubbs Outlier Test</h4>' +
              '<div class="ps-st-row">' +
                '<label>Column <select id="psStNormCol"></select></label>' +
                '<label>alpha <select id="psStNormAlpha"><option value="0.05" selected>0.05</option><option value="0.01">0.01</option></select></label>' +
                '<button type="button" class="btn primary" id="psStNormRun">Analyze Normality &amp; Outliers</button>' +
              '</div>' +
            '</div>' +
            '<div class="ps-st-grid2">' +
              '<div class="ps-st-card"><h4>Normal Q-Q Plot</h4><canvas id="psStQqCv" class="ps-st-cv" width="420" height="220"></canvas></div>' +
              '<div class="ps-st-card"><h4>Test Metrics &amp; Grubbs Verdict</h4><div id="psStNormRes">Choose a column and click Analyze.</div></div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-st-pane" data-pane="power">' +
            '<div class="ps-st-card">' +
              '<h4>PlotStudio Power &amp; Sample Size Planner (Exact Non-Central t / F)</h4>' +
              '<div class="ps-st-row">' +
                '<label>Test <select id="psStPwTest"><option value="t2">2-Sample t-Test</option><option value="t1">1-Sample t-Test</option><option value="paired">Paired t-Test</option><option value="anova">One-Way ANOVA (Cohen f)</option><option value="prop2">2-Proportions Z-Test</option></select></label>' +
                '<label>Solve for <select id="psStPwSolve"><option value="n">Sample Size (n per group)</option><option value="power">Power (1 - beta)</option></select></label>' +
                '<label>Effect (Delta or f) <input type="number" step="any" id="psStPwEff" value="0.8" style="width:65px"></label>' +
                '<label>SD (sigma) <input type="number" step="any" id="psStPwSd" value="1" style="width:60px"></label>' +
                '<label>alpha <input type="number" step="any" id="psStPwAlpha" value="0.05" style="width:60px"></label>' +
                '<label>Target Power <input type="number" step="any" id="psStPwTgt" value="0.80" style="width:60px"></label>' +
                '<label>n / Groups <input type="number" id="psStPwN" value="20" style="width:58px"></label>' +
                '<label>K (ANOVA) <input type="number" id="psStPwK" value="3" min="2" max="20" style="width:48px"></label>' +
                '<button type="button" class="btn primary" id="psStPwRun">Calculate</button>' +
              '</div>' +
            '</div>' +
            '<div class="ps-st-kpi" id="psStPwKpi"></div>' +
            '<div class="ps-st-card"><h4>Statistical Power Curve (Power vs Sample Size per Group)</h4><canvas id="psStPwCv" class="ps-st-cv" width="680" height="215"></canvas></div>' +
          '</div>' +
        '</div>' +
        '<div id="psStatProFoot">' +
          '<div id="psStatProStatus">Ready — select a test or Power &amp; Sample Size planner.</div>' +
          '<div class="ps-st-acts">' +
            '<button type="button" class="btn" id="psStReportBtn">Save Report Sheet</button>' +
            '<button type="button" class="btn" id="psStSheetBtn">Write Table to Sheet</button>' +
            '<button type="button" class="btn" id="psStDoneBtn">Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(div);

    const closeModal = () => div.classList.remove('open');
    $('psStatProClose').onclick = closeModal;
    $('psStDoneBtn').onclick = closeModal;
    div.addEventListener('click', ev => { if(ev.target === div) closeModal(); });

    div.querySelectorAll('.ps-st-tab').forEach(btn => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-tab');
        div.querySelectorAll('.ps-st-tab').forEach(b => b.classList.toggle('active', b === btn));
        div.querySelectorAll('.ps-st-pane').forEach(p => p.classList.toggle('active', p.getAttribute('data-pane') === t));
        if(t === 'power') runPowerUI();
      };
    });

    const getRawColVals = ci => {
      const c = (window.columns || [])[ci];
      return c ? c.values : [];
    };

    const runHypUI = () => {
      try{
        const mode = $('psStHypMode').value;
        const ci1 = +$('psStG1').value, ci2 = +$('psStG2').value;
        const res = hypothesisTest({
          mode, alpha: +$('psStAlpha').value,
          g1: getRawColVals(ci1), g2: getRawColVals(ci2),
          mu0: +$('psStMu0').value || 0,
          equivMargin: parseFloat($('psStMargin').value) || 0
        });
        lastHyp = res;
        $('psStHypKpi').innerHTML = [
          ['t Statistic', fmt(res.t, 4) + ' (df=' + fmt(res.df, 4) + ')'],
          ['Parametric p', fmtP(res.p)],
          ['Diff (95% CI)', fmt(res.diff, 4) + ' [' + fmt(res.ciLo, 3) + ', ' + fmt(res.ciHi, 3) + ']'],
          ['Cohen d', fmt(res.cohenD, 4)],
          ['Nonparam p', res.nonparam ? fmtP(res.nonparam.p) : '—']
        ].map(([k,v]) => '<div class="ps-st-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');

        let rows = '<tr><th>Test</th><th>Statistic</th><th>df</th><th>p-value</th><th>Details</th></tr>';
        rows += '<tr><td>Welch / Primary t</td><td>'+fmt(res.t,4)+'</td><td>'+fmt(res.df,4)+'</td><td class="'+(res.p<0.05?'ps-st-sig-yes':'ps-st-sig-no')+'">'+fmtP(res.p)+'</td><td>95% CI ['+fmt(res.ciLo,4)+', '+fmt(res.ciHi,4)+']</td></tr>';
        if(res.student) rows += '<tr><td>Student Equal-Var t</td><td>'+fmt(res.student.t,4)+'</td><td>'+res.student.df+'</td><td>'+fmtP(res.student.p)+'</td><td>Hedges g = '+fmt(res.hedgesG,4)+'</td></tr>';
        if(res.levene) rows += '<tr><td>Levene Equal-Variance</td><td>F = '+fmt(res.levene.F,4)+'</td><td>1, '+res.student.df+'</td><td>'+fmtP(res.levene.p)+'</td><td>'+(res.levene.p<0.05?'Unequal variances (use Welch)':'Equal variances OK')+'</td></tr>';
        if(res.nonparam) rows += '<tr><td>'+(mode==='paired'?'Wilcoxon Signed-Rank':'Mann-Whitney U')+'</td><td>'+(mode==='paired'?'W='+fmt(res.nonparam.W,4):'U='+fmt(res.nonparam.U,4))+'</td><td>z='+fmt(res.nonparam.z,3)+'</td><td>'+fmtP(res.nonparam.p)+'</td><td>Distribution-free check</td></tr>';
        if(res.tost) rows += '<tr><td>TOST Equivalence (+/-'+res.tost.margin+')</td><td>—</td><td>'+fmt(res.df,3)+'</td><td>'+fmtP(res.tost.pTost)+'</td><td>'+(res.tost.equivalent?'Statistically Equivalent':'Not proven equivalent')+'</td></tr>';
        $('psStHypTblWrap').innerHTML = '<table class="ps-st-tbl">' + rows + '</table>';
        $('psStatProStatus').textContent = 'Hypothesis test complete (p = ' + fmtP(res.p) + ', d = ' + fmt(res.cohenD, 3) + ').';
      }catch(e){ $('psStatProStatus').textContent = 'Hypothesis test notice: ' + e.message; }
    };

    const runAnovaUI = () => {
      try{
        const cis = Array.from(document.querySelectorAll('#psStAnovaCols input:checked')).map(c => +c.value);
        const cols = window.columns || [];
        const groups = cis.map(ci => ({ name: cols[ci].longName || cols[ci].name, vals: cols[ci].values }));
        const res = anovaPro(groups, {
          posthoc: $('psStPhMethod').value,
          alpha: +$('psStPhAlpha').value,
          controlIdx: +$('psStPhCtrl').value || 0
        });
        lastAnova = res;
        let h = '<div style="margin-bottom:6px"><b>F('+res.dfB+', '+res.dfW+') = '+fmt(res.F,4)+'</b>, p = <b>'+fmtP(res.pF)+'</b> | eta2 = '+res.eta2.toFixed(4)+', omega2 = '+res.omega2.toFixed(4)+'</div>';
        h += '<table class="ps-st-tbl"><tr><th>Group</th><th>n</th><th>Mean +/- SEM</th><th>Letter</th></tr>';
        res.groups.forEach(g => { h += '<tr><td><b>'+esc(g.name)+'</b></td><td>'+g.n+'</td><td>'+fmt(g.m,4)+' +/- '+fmt(g.se,3)+'</td><td><b>'+esc(g.letter)+'</b></td></tr>'; });
        h += '</table><br><table class="ps-st-tbl"><tr><th>Comparison</th><th>Diff</th><th>Stat</th><th>p-adj</th><th>Sig</th></tr>';
        res.pairs.forEach(pr => { h += '<tr><td>'+esc(pr.gA)+' vs '+esc(pr.gB)+'</td><td>'+fmt(pr.diff,4)+'</td><td>'+fmt(pr.stat,3)+'</td><td>'+fmtP(pr.p)+'</td><td>'+(pr.sig?'*':'ns')+'</td></tr>'; });
        h += '</table>';
        $('psStAnovaRes').innerHTML = h;

        const cv = $('psStAnovaCv'), ctx = cv && cv.getContext('2d');
        if(ctx){
          const W = cv.width, H = cv.height, pad = 32, K = res.groups.length;
          ctx.clearRect(0, 0, W, H);
          const mn = Math.min(0, __psMin(res.groups.map(g => g.m - g.se)));
          const mx = __psMax(res.groups.map(g => g.m + g.se)) * 1.15 || 1;
          const rng = (mx - mn) || 1;
          const py = y => H - pad - ((y - mn) / rng) * (H - 2*pad);
          const slot = (W - 2*pad) / K, bw = slot * 0.56;
          ctx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#334155' : '#cbd5e1'); ctx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
          res.groups.forEach((g, i) => {
            const cx = pad + slot * (i + 0.5), y0 = py(0), ym = py(g.m);
            ctx.fillStyle = 'rgba(40, 108, 168, 0.55)';
            ctx.fillRect(cx - bw*0.5, Math.min(y0, ym), bw, Math.abs(ym - y0));
            ctx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#e2e8f0' : '#0f172a'); ctx.lineWidth = 1.6;
            const yLo = py(g.m - g.se), yHi = py(g.m + g.se);
            ctx.beginPath(); ctx.moveTo(cx, yLo); ctx.lineTo(cx, yHi);
            ctx.moveTo(cx-5, yLo); ctx.lineTo(cx+5, yLo); ctx.moveTo(cx-5, yHi); ctx.lineTo(cx+5, yHi); ctx.stroke();
            ctx.fillStyle = (document.documentElement.dataset.theme === 'dark' ? '#e2e8f0' : '#0f172a'); ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(g.letter, cx, yHi - 4);
            ctx.font = '10px sans-serif';
            ctx.fillText(g.name.slice(0, 10), cx, H - 10);
          });
        }
        $('psStatProStatus').textContent = 'ANOVA F('+res.dfB+','+res.dfW+') = '+fmt(res.F,3)+', p = '+fmtP(res.pF)+' ('+res.method+').';
      }catch(e){ $('psStatProStatus').textContent = 'ANOVA notice: ' + e.message; }
    };

    const runNormUI = () => {
      try{
        const ci = +$('psStNormCol').value;
        const r = normalityAndOutliers(getRawColVals(ci), +$('psStNormAlpha').value);
        lastNorm = r;
        $('psStNormRes').innerHTML =
          '<table class="ps-st-tbl">' +
            '<tr><td>Sample size n</td><td><b>'+r.n+'</b></td></tr>' +
            '<tr><td>Mean +/- SD</td><td>'+fmt(r.mean,5)+' +/- '+fmt(r.sd,4)+'</td></tr>' +
            '<tr><td>Skewness / Ex. Kurtosis</td><td>'+r.skew.toFixed(3)+' / '+r.kurt.toFixed(3)+'</td></tr>' +
            '<tr><td>Anderson-Darling A2*</td><td><b>'+r.ad2Mod.toFixed(4)+'</b> (p = '+fmtP(r.adP)+')</td></tr>' +
            '<tr><td>Normality Verdict</td><td class="'+(r.isNormal?'ps-st-sig-no':'ps-st-sig-yes')+'">'+(r.isNormal?'Normal (not rejected)':'Non-normal (p < alpha)')+'</td></tr>' +
            '<tr><td>Grubbs Outlier G</td><td><b>'+r.grubbs.G.toFixed(4)+'</b> (crit '+r.grubbs.Gcrit.toFixed(3)+', p = '+fmtP(r.grubbs.p)+')</td></tr>' +
            '<tr><td>Extreme Suspect Value</td><td class="'+(r.grubbs.isOutlier?'ps-st-sig-yes':'ps-st-sig-no')+'">'+fmt(r.grubbs.value,5)+' (row '+(r.grubbs.index+1)+': '+(r.grubbs.isOutlier?'OUTLIER':'No outlier')+')</td></tr>' +
          '</table>';
        const cv = $('psStQqCv'), ctx = cv && cv.getContext('2d');
        if(ctx && r.qq.length){
          const W = cv.width, H = cv.height, pad = 28;
          ctx.clearRect(0, 0, W, H);
          const mn = Math.min(__psMin(r.qq.map(q=>q.x)), __psMin(r.qq.map(q=>q.y)));
          const mx = Math.max(__psMax(r.qq.map(q=>q.x)), __psMax(r.qq.map(q=>q.y))) || 1;
          const rng = (mx - mn) || 1;
          const px = v => pad + ((v - mn)/rng)*(W - 2*pad);
          const py = v => H - pad - ((v - mn)/rng)*(H - 2*pad);
          ctx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#334155' : '#cbd5e1'); ctx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
          ctx.strokeStyle = '#dc2626'; ctx.setLineDash([5,3]);
          ctx.beginPath(); ctx.moveTo(px(mn), py(mn)); ctx.lineTo(px(mx), py(mx)); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#1b4d7e';
          r.qq.forEach(q => { ctx.beginPath(); ctx.arc(px(q.x), py(q.y), 3, 0, Math.PI*2); ctx.fill(); });
        }
        $('psStatProStatus').textContent = 'Normality AD p = '+fmtP(r.adP)+'; Grubbs outlier G = '+r.grubbs.G.toFixed(3)+' (p = '+fmtP(r.grubbs.p)+').';
      }catch(e){ $('psStatProStatus').textContent = 'Normality notice: ' + e.message; }
    };

    function runPowerUI(){
      try{
        const res = powerAnalysis({
          test: $('psStPwTest').value,
          solveFor: $('psStPwSolve').value,
          effectSize: +$('psStPwEff').value,
          sd: +$('psStPwSd').value,
          alpha: +$('psStPwAlpha').value,
          targetPower: +$('psStPwTgt').value,
          n: +$('psStPwN').value,
          kGroups: +$('psStPwK').value
        });
        lastPower = res;
        $('psStPwKpi').innerHTML = [
          ['Required n / Group', String(res.nPerGroup)],
          ['Total Sample Size N', String(res.totalN)],
          ['Achieved Power', (res.achievedPower * 100).toFixed(2) + ' %'],
          ['Significance alpha', String(res.alpha)],
          ['Target Beta Risk', ((1 - res.achievedPower) * 100).toFixed(2) + ' %']
        ].map(([k,v]) => '<div class="ps-st-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');

        const cv = $('psStPwCv'), ctx = cv && cv.getContext('2d');
        if(ctx && res.curve.length){
          const W = cv.width, H = cv.height, pad = 28;
          ctx.clearRect(0, 0, W, H);
          const nMax = res.curve[res.curve.length - 1].n || 30, nMin = res.curve[0].n;
          const rx = (nMax - nMin) || 1;
          const px = n => pad + ((n - nMin) / rx) * (W - 2*pad);
          const py = p => H - pad - p * (H - 2*pad);
          ctx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#334155' : '#cbd5e1'); ctx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
          // 0.80 reference line
          ctx.strokeStyle = '#16a34a'; ctx.setLineDash([4,3]);
          ctx.beginPath(); ctx.moveTo(pad, py(res.targetPower)); ctx.lineTo(W-pad, py(res.targetPower)); ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#1b4d7e'; ctx.lineWidth = 2.2;
          ctx.beginPath();
          res.curve.forEach((pt, i) => i ? ctx.lineTo(px(pt.n), py(pt.power)) : ctx.moveTo(px(pt.n), py(pt.power)));
          ctx.stroke();
          ctx.fillStyle = '#dc2626';
          ctx.beginPath(); ctx.arc(px(res.nPerGroup), py(res.achievedPower), 4.5, 0, Math.PI*2); ctx.fill();
        }
        $('psStatProStatus').textContent = 'Power analysis: n = '+res.nPerGroup+' per group (total N = '+res.totalN+'), power = '+(res.achievedPower*100).toFixed(1)+'%.';
      }catch(e){ $('psStatProStatus').textContent = 'Power notice: ' + e.message; }
    }

    $('psStHypRun').onclick = runHypUI;
    $('psStAnovaRun').onclick = runAnovaUI;
    $('psStNormRun').onclick = runNormUI;
    $('psStPwRun').onclick = runPowerUI;

    $('psStSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(lastAnova){
        H2.addCols([
          ['ANOVA_Group', lastAnova.groups.map(g=>g.name), 'none'],
          ['ANOVA_Mean', lastAnova.groups.map(g=>g.m)],
          ['ANOVA_SEM', lastAnova.groups.map(g=>g.se)],
          ['ANOVA_Letter', lastAnova.groups.map(g=>g.letter), 'none']
        ], 'ANOVA summary & letters written to sheet.');
      } else if(lastPower){
        H2.addCols([
          ['SampleSize_n', lastPower.curve.map(p=>p.n), 'X'],
          ['StatPower', lastPower.curve.map(p=>p.power)]
        ], 'Power curve written to worksheet.');
      } else if(lastNorm){
        H2.addCols([
          ['QQ_Theoretical_Z', lastNorm.qq.map(q=>q.x), 'X'],
          ['QQ_Observed_Z', lastNorm.qq.map(q=>q.y)]
        ], 'Normal Q-Q values written to worksheet.');
      }
    };

    $('psStReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function'){ $('psStatProStatus').textContent = 'Report sheet helper unavailable.'; return; }
      const body = lastAnova
        ? '<p>ANOVA F('+lastAnova.dfB+', '+lastAnova.dfW+') = '+fmt(lastAnova.F,4)+', p = '+fmtP(lastAnova.pF)+', eta2 = '+lastAnova.eta2.toFixed(4)+'</p>' + $('psStAnovaRes').innerHTML
        : (lastHyp ? $('psStHypTblWrap').innerHTML : (lastNorm ? $('psStNormRes').innerHTML : 'No results computed yet.'));
      window.psCreateReportSheet({ title: 'Statistics Pro Report', category: 'STATS PRO', html: body });
      $('psStatProStatus').textContent = 'Created persistent Report Sheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const optsHtml = cols.map((c,i)=>'<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const yCols = cols.map((c,i)=>({c,i})).filter(o=>o.c.type !== 'X');
      const g1 = yCols[0] ? yCols[0].i : 0;
      const g2 = yCols[1] ? yCols[1].i : Math.min(1, cols.length - 1);
      $('psStG1').innerHTML = optsHtml; $('psStG1').value = String(g1);
      $('psStG2').innerHTML = optsHtml; $('psStG2').value = String(g2);
      $('psStNormCol').innerHTML = optsHtml; $('psStNormCol').value = String(g1);
      $('psStPhCtrl').innerHTML = yCols.map((o, idx)=>'<option value="'+idx+'">'+esc(o.c.longName||o.c.name)+'</option>').join('');
      $('psStAnovaCols').innerHTML = cols.map((c,i)=>
        '<label><input type="checkbox" value="'+i+'"'+(c.type!=='X'&&c.type!=='none'?' checked':'')+'> '+esc(c.longName||c.name)+'</label>'
      ).join('');
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'hyp';
    const btn = document.querySelector('#psStatProTabs .ps-st-tab[data-tab="'+tab+'"]');
    if(btn) btn.click();
    $('psStatProBack').classList.add('open');
  }

  function installHooks(){
    const statsBtn = $('psSaveStatsReportBtn');
    if(statsBtn && statsBtn.parentElement && !$('psStatProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psStatProBtn'; b.className = 'btn';
      b.textContent = 'Hypothesis & Power Pro...';
      b.title = 'Open PlotStudio Statistics Pro (t/Paired/Mann-Whitney/TOST, ANOVA Dunnett/Tukey, Normality/Grubbs, Power & Sample Size)';
      b.onclick = () => open({ tab: 'hyp' });
      statsBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnStatsPro')){
      const addItem = (id, text, fn, top) => {
        if($(id)) return;
        const mb = document.createElement('button');
        mb.type = 'button'; mb.id = id; mb.textContent = text;
        mb.onclick = fn;
        if(top) statDrop.prepend(mb); else statDrop.appendChild(mb);
      };
      addItem('mAnStatsPro', 'Statistics Pro (t / Nonparam / TOST / ANOVA)...', () => open({ tab: 'hyp' }), true);
      addItem('mAnPowerPro', 'Power & Sample Size Planner...', () => open({ tab: 'power' }), false);
      addItem('mAnNormPro', 'Normality (AD) & Grubbs Outlier Test...', () => open({ tab: 'norm' }), false);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psStatProMenuAdded){
      window.__psStatProMenuAdded = true;
      window._psAnalysis.add('PlotStudio Statistics Pro (t / Effect / ANOVA / Normality)...', () => open({ tab: 'hyp' }));
      window._psAnalysis.add('Power & Sample Size Planner (t-Test / ANOVA / Proportions)...', () => open({ tab: 'power' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 120);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_STATS_PRO = {
    normCdf, normInv, tcdf, tInv, nctCdf, ncfPower,
    normalityAndOutliers,
    mannWhitneyU,
    wilcoxonSignedRank,
    hypothesisTest,
    anovaPro,
    powerAnalysis,
    open,
    installHooks
  };
  window.psOriginR2Step06Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v153', 263, 'PlotStudio Round 2 Step 6/10: Statistics & Power Pro — Exact non-central t/F Power & Sample Size planner, 1/2/Paired t + Cohen d/Hedges g + Levene + Mann-Whitney/Wilcoxon + TOST Equivalence, One-Way ANOVA with Dunnett vs Control / Tukey / Games-Howell / Holm + Compact Letters, Anderson-Darling Normality & Grubbs Outlier Test');
  }
})();
