/* ===== PlotStudio Round 2 Step 8/10: Two-Way / RM ANOVA, KM / Cox PH Survival, Logistic / DeLong ROC & Contingency Pro ===== */
(function(){
  if(window.PS_BIOSTAT_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL = ['#2563eb','#be185d','#0f766e','#d97706','#7c3aed','#0891b2','#dc2626','#4f46e5'];
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  /* ---- Core Distributions ---- */
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function logFact(n){ return logGamma(n + 1); }
  function erf(x){
    const sg = x < 0 ? -1 : 1, ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
    return sg * y;
  }
  function normCdf(z){ return 0.5 * (1 + erf(z / Math.SQRT2)); }
  function normP2(z){ return !Number.isFinite(z) ? NaN : Math.max(0, Math.min(1, 2 * (1 - normCdf(Math.abs(z))))); }

  function betacf(a, b, x){
    const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-30;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if(Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d;
    let h = d;
    for(let m = 1; m <= MAXIT; m++){
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c; h *= del;
      if(Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function regBetaI(x, a, b){
    if(x <= 0) return 0;
    if(x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if(x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
    return 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function gammaQ(a, x){
    if(x <= 0) return 1;
    if(x < a + 1){
      let ap = a, sum = 1 / a, del = sum;
      for(let n = 0; n < 300; n++){
        ap++; del *= x / ap; sum += del;
        if(Math.abs(del) < Math.abs(sum) * 1e-12) break;
      }
      return 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    }
    let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for(let i = 1; i < 300; i++){
      const an = -i * (i - a); b += 2;
      d = an * d + b; if(Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if(Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; const del = d * c; h *= del;
      if(Math.abs(del - 1) < 1e-12) break;
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
  }
  const chi2P = (x, df) => (x <= 0 || df <= 0) ? 1 : Math.max(0, Math.min(1, gammaQ(0.5 * df, 0.5 * x)));
  const fCdf = (f, d1, d2) => (f <= 0 || d1 <= 0 || d2 <= 0) ? 0 : regBetaI((d1 * f) / (d1 * f + d2), 0.5 * d1, 0.5 * d2);
  const fP = (f, d1, d2) => Math.max(0, Math.min(1, 1 - fCdf(f, d1, d2)));

  function invertMatrix(M){
    const n = M.length;
    const A = M.map(r => r.slice());
    const I = Array.from({length: n}, (_, i) => { const r = new Array(n).fill(0); r[i] = 1; return r; });
    for(let col = 0; col < n; col++){
      let piv = col, best = Math.abs(A[col][col]);
      for(let r = col + 1; r < n; r++){ const v = Math.abs(A[r][col]); if(v > best){ best = v; piv = r; } }
      if(best < 1e-12) return null;
      if(piv !== col){ let t = A[col]; A[col] = A[piv]; A[piv] = t; t = I[col]; I[col] = I[piv]; I[piv] = t; }
      const invD = 1 / A[col][col];
      for(let j = 0; j < n; j++){ A[col][j] *= invD; I[col][j] *= invD; }
      for(let r = 0; r < n; r++){
        if(r === col) continue;
        const fac = A[r][col]; if(fac === 0) continue;
        for(let j = 0; j < n; j++){ A[r][j] -= fac * A[col][j]; I[r][j] -= fac * I[col][j]; }
      }
    }
    return I;
  }
  function dot(a, b){ let s = 0; for(let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  /* ---- 1. UNBALANCED TWO-WAY ANOVA (TYPE III) & REPEATED-MEASURES ANOVA ---- */
  function fitLinSS(D, y){
    const n = y.length, p = D[0].length;
    const XtX = Array.from({length: p}, () => new Array(p).fill(0));
    const Xty = new Array(p).fill(0);
    for(let i = 0; i < n; i++){
      const di = D[i], yi = y[i];
      for(let a = 0; a < p; a++){
        Xty[a] += di[a] * yi;
        for(let b = a; b < p; b++){ const v = di[a] * di[b]; XtX[a][b] += v; if(b !== a) XtX[b][a] += v; }
      }
    }
    const inv = invertMatrix(XtX);
    if(!inv) throw new Error('Design matrix rank deficient (empty cell or missing factor combination).');
    const beta = inv.map(row => dot(row, Xty));
    let sse = 0;
    for(let i = 0; i < n; i++){
      const r = y[i] - dot(D[i], beta);
      sse += r * r;
    }
    return { beta, inv, sse };
  }

  function twoWayAnovaPro(y, factorA, factorB){
    const n = y.length;
    if(n < 5) throw new Error('Two-Way ANOVA needs at least 5 observations.');
    const levA = Array.from(new Set(factorA.map(String)));
    const levB = Array.from(new Set(factorB.map(String)));
    const a = levA.length, b = levB.length;
    if(a < 2 || b < 2) throw new Error('Factor A and Factor B each need at least 2 distinct levels.');
    const dfA = a - 1, dfB = b - 1, dfAB = dfA * dfB;

    // Effect coding (-1 for last level, +1 for level k) -> marginal equal weights = Type III SS
    const rows = [], idxA = [], idxB = [], idxAB = [];
    for(let k = 0; k < dfA; k++) idxA.push(1 + k);
    for(let l = 0; l < dfB; l++) idxB.push(1 + dfA + l);
    for(let m = 0; m < dfAB; m++) idxAB.push(1 + dfA + dfB + m);

    const cellMap = new Map();
    for(let i = 0; i < n; i++){
      const sa = String(factorA[i]), sb = String(factorB[i]);
      const ia = levA.indexOf(sa), ib = levB.indexOf(sb);
      const key = ia + '||' + ib;
      if(!cellMap.has(key)) cellMap.set(key, { a: sa, b: sb, vals: [] });
      cellMap.get(key).vals.push(y[i]);

      const eA = Array.from({length: dfA}, (_, k) => (ia === k ? 1 : (ia === a - 1 ? -1 : 0)));
      const eB = Array.from({length: dfB}, (_, l) => (ib === l ? 1 : (ib === b - 1 ? -1 : 0)));
      const eAB = [];
      for(let k = 0; k < dfA; k++) for(let l = 0; l < dfB; l++) eAB.push(eA[k] * eB[l]);
      rows.push([1].concat(eA, eB, eAB));
    }

    const ym = y.reduce((s, v) => s + v, 0) / n;
    const ssTot = y.reduce((s, v) => s + (v - ym) * (v - ym), 0);
    const full = fitLinSS(rows, y);
    const sse = full.sse;
    const dfErr = n - 1 - dfA - dfB - dfAB;
    if(dfErr <= 0) throw new Error('Insufficient error degrees of freedom (need replicates per cell).');
    const msErr = sse / dfErr;

    const dropCols = skip => rows.map(r => r.filter((_, j) => !skip.includes(j)));
    const ssA = Math.max(0, fitLinSS(dropCols(idxA), y).sse - sse);
    const ssB = Math.max(0, fitLinSS(dropCols(idxB), y).sse - sse);
    const ssAB = Math.max(0, fitLinSS(dropCols(idxAB), y).sse - sse);

    const mkEff = (name, ss, df) => {
      const ms = ss / df;
      const F = msErr > 0 ? ms / msErr : 0;
      const p = fP(F, df, dfErr);
      const partEta2 = (ss + sse) > 0 ? ss / (ss + sse) : 0;
      return { name, ss, df, ms, F, p, partEta2 };
    };

    const cells = [];
    levA.forEach((la, ia) => {
      levB.forEach((lb, ib) => {
        const c = cellMap.get(ia + '||' + ib);
        if(!c || !c.vals.length) return;
        const m = c.vals.reduce((s, v) => s + v, 0) / c.vals.length;
        const sd = c.vals.length > 1 ? Math.sqrt(c.vals.reduce((s, v) => s + (v - m) * (v - m), 0) / (c.vals.length - 1)) : 0;
        cells.push({ a: la, b: lb, ia, ib, n: c.vals.length, mean: m, sd, sem: sd / Math.sqrt(c.vals.length) });
      });
    });

    const balanced = cells.length === a * b && cells.every(c => c.n === cells[0].n);
    return {
      n, a, b, balanced, ssType: 'Type III',
      levA, levB,
      effects: [mkEff('Factor A', ssA, dfA), mkEff('Factor B', ssB, dfB), mkEff('A × B Interaction', ssAB, dfAB)],
      error: { name: 'Residual Error', ss: sse, df: dfErr, ms: msErr },
      total: { name: 'Total (Corrected)', ss: ssTot, df: n - 1 },
      cells
    };
  }

  function rmAnovaPro(rowsMat, condNames){
    const n = rowsMat.length, k = condNames.length;
    if(n < 3 || k < 2) throw new Error('Repeated-Measures ANOVA needs at least 3 subjects and 2 conditions.');
    const grand = rowsMat.reduce((s, r) => s + r.reduce((a, b) => a + b, 0), 0) / (n * k);
    const subjMeans = rowsMat.map(r => r.reduce((a, b) => a + b, 0) / k);
    const condMeans = Array.from({length: k}, (_, j) => rowsMat.reduce((s, r) => s + r[j], 0) / n);
    let ssTot = 0, ssSubj = 0, ssCond = 0;
    for(let i = 0; i < n; i++){
      ssSubj += k * Math.pow(subjMeans[i] - grand, 2);
      for(let j = 0; j < k; j++) ssTot += Math.pow(rowsMat[i][j] - grand, 2);
    }
    for(let j = 0; j < k; j++) ssCond += n * Math.pow(condMeans[j] - grand, 2);
    const ssErr = Math.max(0, ssTot - ssSubj - ssCond);
    const dfCond = k - 1, dfErr = (n - 1) * (k - 1);
    const msCond = ssCond / dfCond, msErr = ssErr / dfErr;
    const F = msErr > 0 ? msCond / msErr : 0;

    // Covariance matrix of conditions S (k x k) -> Double-centered E = S - rmean - cmean + gmean
    const S = Array.from({length: k}, () => new Array(k).fill(0));
    for(let a = 0; a < k; a++){
      for(let b = a; b < k; b++){
        let sum = 0;
        for(let i = 0; i < n; i++) sum += (rowsMat[i][a] - condMeans[a]) * (rowsMat[i][b] - condMeans[b]);
        S[a][b] = S[b][a] = sum / (n - 1);
      }
    }
    const rowM = S.map(r => r.reduce((a, b) => a + b, 0) / k);
    const gM = rowM.reduce((a, b) => a + b, 0) / k;
    const E = Array.from({length: k}, (_, a) => Array.from({length: k}, (_, b) => S[a][b] - rowM[a] - rowM[b] + gM));
    let trE = 0, trE2 = 0;
    for(let a = 0; a < k; a++){
      trE += E[a][a];
      for(let b = 0; b < k; b++) trE2 += E[a][b] * E[a][b];
    }
    const epsGG = trE2 > 0 ? Math.max(1 / dfCond, Math.min(1, (trE * trE) / (dfCond * trE2))) : 1;
    const hfDen = dfCond * (n - 1 - dfCond * epsGG);
    const epsHF = hfDen > 0 ? Math.max(epsGG, Math.min(1, (n * dfCond * epsGG - 2) / hfDen)) : 1;

    const pRaw = fP(F, dfCond, dfErr);
    const pGG = fP(F, dfCond * epsGG, dfErr * epsGG);
    const pHF = fP(F, dfCond * epsHF, dfErr * epsHF);
    const condStats = condNames.map((nm, j) => {
      const m = condMeans[j];
      const sd = Math.sqrt(rowsMat.reduce((s, r) => s + Math.pow(r[j] - m, 2), 0) / (n - 1));
      return { name: nm, n, mean: m, sd, sem: sd / Math.sqrt(n) };
    });
    return {
      n, k, ssSubj, ssCond, ssErr, ssTot, dfCond, dfErr, msCond, msErr, F,
      epsGG, epsHF, pRaw, pGG, pHF,
      partEta2: (ssCond + ssErr) > 0 ? ssCond / (ssCond + ssErr) : 0,
      condStats, rowsMat
    };
  }

  /* ---- 2. KAPLAN-MEIER + LOG-RANK + COX PROPORTIONAL HAZARDS ---- */
  function kaplanMeierPro(times, events, groupStrs){
    const n = times.length;
    if(n < 2) throw new Error('Survival analysis needs at least 2 observations.');
    const gNames = Array.from(new Set(groupStrs.map(String)));
    const G = gNames.length;
    const curves = gNames.map((gName, gi) => {
      const pts = [];
      for(let i = 0; i < n; i++){
        if(String(groupStrs[i]) === gName) pts.push({ t: times[i], e: events[i] ? 1 : 0 });
      }
      pts.sort((a, b) => a.t - b.t);
      const steps = [{ t: 0, nRisk: pts.length, d: 0, c: 0, S: 1, se: 0, ciLo: 1, ciHi: 1 }];
      const censMarks = [];
      let S = 1, gwSum = 0, atRisk = pts.length, medianT = NaN, medLo = NaN, medHi = NaN;
      let idx = 0;
      while(idx < pts.length){
        const curT = pts[idx].t;
        let d = 0, c = 0;
        while(idx < pts.length && pts[idx].t === curT){
          if(pts[idx].e) d++; else c++;
          idx++;
        }
        if(c > 0 && d === 0) censMarks.push({ t: curT, S });
        if(d > 0 && atRisk > 0){
          S *= (1 - d / atRisk);
          if(atRisk > d) gwSum += d / (atRisk * (atRisk - d));
          const se = S * Math.sqrt(gwSum);
          let ciLo = S, ciHi = S;
          if(S > 0 && S < 1 && gwSum > 0){
            const seLL = Math.sqrt(gwSum) / Math.abs(Math.log(S));
            const ll = Math.log(-Math.log(S));
            ciLo = Math.pow(S, Math.exp(1.959964 * seLL));
            ciHi = Math.pow(S, Math.exp(-1.959964 * seLL));
          } else if(S === 0){ ciLo = 0; ciHi = 0; }
          if(c > 0) censMarks.push({ t: curT, S });
          steps.push({ t: curT, nRisk: atRisk, d, c, S, se, ciLo, ciHi });
          if(Number.isNaN(medianT) && S <= 0.5) medianT = curT;
        }
        atRisk -= (d + c);
      }
      // Brookmeyer-Crowley CI for median
      for(const st of steps){ if(Number.isNaN(medLo) && st.ciLo <= 0.5) medLo = st.t; if(Number.isNaN(medHi) && st.ciHi <= 0.5) medHi = st.t; }
      const totalEvents = pts.reduce((a, b) => a + b.e, 0);
      return { group: gName, gi, n: pts.length, events: totalEvents, steps, censMarks, median: medianT, medLo, medHi };
    });

    // Exact G-group Log-Rank Test (O - E)' V^-1 (O - E)
    let logRankChi2 = NaN, logRankP = NaN;
    if(G >= 2){
      const allT = Array.from(new Set(times.filter((_, i) => events[i] ? true : false))).sort((a, b) => a - b);
      const obs = new Array(G).fill(0), exp = new Array(G).fill(0);
      const V = Array.from({length: G - 1}, () => new Array(G - 1).fill(0));
      for(const t of allT){
        const rG = new Array(G).fill(0), dG = new Array(G).fill(0);
        let R = 0, D = 0;
        for(let i = 0; i < n; i++){
          if(times[i] >= t){
            const g = gNames.indexOf(String(groupStrs[i]));
            rG[g]++; R++;
            if(times[i] === t && events[i]){ dG[g]++; D++; }
          }
        }
        if(R <= 1 || D === 0) continue;
        for(let g = 0; g < G; g++){ obs[g] += dG[g]; exp[g] += D * (rG[g] / R); }
        const fac = (R > D) ? (D * (R - D)) / (R * R * (R - 1)) : 0;
        for(let a = 0; a < G - 1; a++){
          for(let b = 0; b < G - 1; b++){
            V[a][b] += fac * rG[a] * ((a === b ? R : 0) - rG[b]);
          }
        }
      }
      const diff = obs.slice(0, G - 1).map((o, i) => o - exp[i]);
      const Vinv = invertMatrix(V);
      if(Vinv){
        let chi2 = 0;
        for(let a = 0; a < G - 1; a++) chi2 += diff[a] * dot(Vinv[a], diff);
        logRankChi2 = Math.max(0, chi2);
        logRankP = chi2P(logRankChi2, G - 1);
      }
    }
    return { curves, logRankChi2, logRankDf: G - 1, logRankP, maxTime: Math.max(...times) };
  }

  function coxPhPro(times, events, Xrows, xNames){
    const n = times.length, p = xNames.length;
    if(n < 4 || p < 1) throw new Error('Cox PH needs at least 4 observations and 1 covariate.');
    const order = Array.from({length: n}, (_, i) => i).sort((a, b) => times[b] - times[a]);
    const tS = order.map(i => times[i]), eS = order.map(i => events[i] ? 1 : 0), XS = order.map(i => Xrows[i]);
    const nEvents = eS.reduce((a, b) => a + b, 0);
    if(nEvents < 2) throw new Error('Need at least 2 events for Cox PH.');

    function evalBreslow(beta){
      const eta = XS.map(r => Math.max(-25, Math.min(25, dot(r, beta))));
      const w = eta.map(Math.exp);
      let ll = 0;
      const grad = new Array(p).fill(0);
      const info = Array.from({length: p}, () => new Array(p).fill(0));
      let s0 = 0;
      const s1 = new Array(p).fill(0);
      const s2 = Array.from({length: p}, () => new Array(p).fill(0));

      let idx = 0;
      while(idx < n){
        const curT = tS[idx];
        let tieEvents = 0;
        while(idx < n && tS[idx] === curT){
          const wi = w[idx], xi = XS[idx];
          s0 += wi;
          for(let a = 0; a < p; a++){
            s1[a] += wi * xi[a];
            for(let b = 0; b < p; b++) s2[a][b] += wi * xi[a] * xi[b];
          }
          if(eS[idx]){ ll += eta[idx]; for(let a = 0; a < p; a++) grad[a] += xi[a]; tieEvents++; }
          idx++;
        }
        if(tieEvents > 0 && s0 > 0){
          ll -= tieEvents * Math.log(s0);
          const meanX = s1.map(v => v / s0);
          for(let a = 0; a < p; a++){
            grad[a] -= tieEvents * meanX[a];
            for(let b = 0; b < p; b++){
              info[a][b] += tieEvents * (s2[a][b] / s0 - meanX[a] * meanX[b]);
            }
          }
        }
      }
      return { ll, grad, info, lp: eta };
    }

    const ll0 = evalBreslow(new Array(p).fill(0)).ll;
    let beta = new Array(p).fill(0);
    let state = evalBreslow(beta);
    for(let iter = 0; iter < 40; iter++){
      const H = state.info.map((r, i) => r.map((v, j) => v + (i === j ? 1e-6 : 0)));
      const Hinv = invertMatrix(H);
      if(!Hinv) break;
      const step = Hinv.map(row => dot(row, state.grad));
      let stepNorm = Math.sqrt(dot(step, step));
      if(stepNorm < 1e-8) break;
      let alpha = 1, nextBeta = beta.map((b, j) => b + alpha * step[j]);
      let nextState = evalBreslow(nextBeta);
      let halving = 0;
      while((!Number.isFinite(nextState.ll) || nextState.ll < state.ll - 1e-7) && halving < 12){
        alpha *= 0.5;
        nextBeta = beta.map((b, j) => b + alpha * step[j]);
        nextState = evalBreslow(nextBeta);
        halving++;
      }
      beta = nextBeta; state = nextState;
    }

    const HinvFinal = invertMatrix(state.info.map((r, i) => r.map((v, j) => v + (i === j ? 1e-8 : 0)))) || Array.from({length: p}, (_, i) => { const r = new Array(p).fill(0); r[i] = 1; return r; });
    const lrChi2 = Math.max(0, 2 * (state.ll - ll0));
    const lrP = chi2P(lrChi2, p);
    const terms = xNames.map((nm, j) => {
      const b = beta[j], se = Math.sqrt(Math.max(0, HinvFinal[j][j]));
      const z = se > 0 ? b / se : 0;
      return {
        name: nm, beta: b, se, hr: Math.exp(b),
        hrLo: Math.exp(b - 1.959964 * se), hrHi: Math.exp(b + 1.959964 * se),
        z, p: normP2(z)
      };
    });

    // Harrell's C-index across all comparable pairs
    let conc = 0, perm = 0;
    const lpAll = Xrows.map(r => dot(r, beta));
    for(let i = 0; i < n; i++){
      if(!events[i]) continue;
      for(let j = 0; j < n; j++){
        if(i === j) continue;
        if(times[j] > times[i] || (times[j] === times[i] && !events[j])){
          perm++;
          if(lpAll[i] > lpAll[j]) conc += 1;
          else if(lpAll[i] === lpAll[j]) conc += 0.5;
        }
      }
    }
    const cIndex = perm > 0 ? conc / perm : 0.5;

    return { n, p, nEvents, ll: state.ll, ll0, lrChi2, lrP, aic: -2 * state.ll + 2 * p, cIndex, terms, riskScores: lpAll.map(Math.exp) };
  }

  /* ---- 3. LOGISTIC REGRESSION & DELONG ROC PRO ---- */
  function logisticPro(y01, Xrows, xNames){
    const n = y01.length, p = xNames.length;
    if(n < 5 || p < 1) throw new Error('Logistic regression needs at least 5 rows and 1 predictor.');
    const D = Array.from({length: n}, (_, i) => [1].concat(Xrows[i]));
    const k = p + 1;
    let beta = new Array(k).fill(0);
    const yBar = Math.max(1e-4, Math.min(1 - 1e-4, y01.reduce((a, b) => a + b, 0) / n));
    beta[0] = Math.log(yBar / (1 - yBar));
    const llNull = y01.reduce((s, y) => s + y * Math.log(yBar) + (1 - y) * Math.log(1 - yBar), 0);

    function evalLogit(b){
      let ll = 0;
      const g = new Array(k).fill(0);
      const H = Array.from({length: k}, () => new Array(k).fill(0));
      const probs = new Array(n);
      for(let i = 0; i < n; i++){
        const eta = Math.max(-25, Math.min(25, dot(D[i], b)));
        const pr = 1 / (1 + Math.exp(-eta));
        probs[i] = pr;
        ll += y01[i] * Math.log(Math.max(1e-15, pr)) + (1 - y01[i]) * Math.log(Math.max(1e-15, 1 - pr));
        const r = y01[i] - pr, wt = Math.max(1e-9, pr * (1 - pr));
        for(let a = 0; a < k; a++){
          g[a] += D[i][a] * r;
          for(let c = a; c < k; c++){ const v = wt * D[i][a] * D[i][c]; H[a][c] += v; if(c !== a) H[c][a] += v; }
        }
      }
      return { ll, g, H, probs };
    }

    let st = evalLogit(beta);
    for(let it = 0; it < 35; it++){
      const Hreg = st.H.map((r, i) => r.map((v, j) => v + (i === j ? 1e-6 : 0)));
      const Hinv = invertMatrix(Hreg);
      if(!Hinv) break;
      const step = Hinv.map(row => dot(row, st.g));
      if(Math.sqrt(dot(step, step)) < 1e-7) break;
      let alpha = 1, nb = beta.map((v, j) => v + alpha * step[j]), nst = evalLogit(nb);
      let hl = 0;
      while((!Number.isFinite(nst.ll) || nst.ll < st.ll - 1e-7) && hl < 10){
        alpha *= 0.5; nb = beta.map((v, j) => v + alpha * step[j]); nst = evalLogit(nb); hl++;
      }
      beta = nb; st = nst;
    }
    const cov = invertMatrix(st.H.map((r, i) => r.map((v, j) => v + (i === j ? 1e-7 : 0)))) || Array.from({length: k}, () => new Array(k).fill(0));
    const terms = ['Intercept'].concat(xNames).map((nm, j) => {
      const b = beta[j], se = Math.sqrt(Math.max(0, cov[j][j])), z = se > 0 ? b / se : 0;
      return {
        name: nm, beta: b, se, z, p: normP2(z),
        or: j === 0 ? NaN : Math.exp(b),
        orLo: j === 0 ? NaN : Math.exp(b - 1.959964 * se),
        orHi: j === 0 ? NaN : Math.exp(b + 1.959964 * se)
      };
    });
    const lrChi2 = Math.max(0, 2 * (st.ll - llNull));
    const lrP = chi2P(lrChi2, p);
    const pseudoR2 = llNull !== 0 ? Math.max(0, 1 - st.ll / llNull) : 0;
    const roc = rocPro(st.probs, y01);
    return { n, p, ll: st.ll, llNull, lrChi2, lrP, pseudoR2, aic: -2 * st.ll + 2 * k, terms, probs: st.probs, roc };
  }

  /* DeLong placements + empirical AUC/SE/Youden J* */
  function delongPlacements(scores, labels01){
    const pos = [], neg = [];
    for(let i = 0; i < scores.length; i++){ if(labels01[i]) pos.push(scores[i]); else neg.push(scores[i]); }
    const m = pos.length, k = neg.length;
    if(!m || !k) throw new Error('ROC needs both positive (1) and negative (0) cases.');
    const V10 = new Array(m).fill(0), V01 = new Array(k).fill(0);
    let sum = 0;
    for(let i = 0; i < m; i++){
      for(let j = 0; j < k; j++){
        const psi = pos[i] > neg[j] ? 1 : (pos[i] === neg[j] ? 0.5 : 0);
        V10[i] += psi; V01[j] += psi; sum += psi;
      }
    }
    const auc = sum / (m * k);
    for(let i = 0; i < m; i++) V10[i] /= k;
    for(let j = 0; j < k; j++) V01[j] /= m;
    const s10 = m > 1 ? V10.reduce((s, v) => s + (v - auc) * (v - auc), 0) / (m - 1) : 0;
    const s01 = k > 1 ? V01.reduce((s, v) => s + (v - auc) * (v - auc), 0) / (k - 1) : 0;
    const se = Math.sqrt(Math.max(0, s10 / m + s01 / k));
    return { m, k, auc, se, V10, V01 };
  }

  function rocPro(scores, labels01){
    const dl = delongPlacements(scores, labels01);
    const uniqT = Array.from(new Set(scores)).sort((a, b) => b - a);
    const pts = [{ fpr: 0, tpr: 0, thresh: Infinity }];
    let bestJ = -2, bestCut = null;
    for(const t of uniqT){
      let tp = 0, fp = 0, fn = 0, tn = 0;
      for(let i = 0; i < scores.length; i++){
        const predPos = scores[i] >= t;
        if(labels01[i]){ if(predPos) tp++; else fn++; }
        else { if(predPos) fp++; else tn++; }
      }
      const tpr = tp / dl.m, fpr = fp / dl.k, spec = 1 - fpr, J = tpr + spec - 1;
      pts.push({ fpr, tpr, thresh: t });
      if(J > bestJ){
        bestJ = J;
        const ppv = (tp + fp) > 0 ? tp / (tp + fp) : 1;
        const npv = (tn + fn) > 0 ? tn / (tn + fn) : 1;
        const acc = (tp + tn) / (dl.m + dl.k);
        const f1 = (2 * tp + fp + fn) > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0;
        bestCut = { thresh: t, youdenJ: J, sens: tpr, spec, fpr, ppv, npv, acc, f1, tp, fp, fn, tn };
      }
    }
    pts.push({ fpr: 1, tpr: 1, thresh: -Infinity });
    return {
      nPos: dl.m, nNeg: dl.k,
      auc: dl.auc, se: dl.se,
      ciLo: Math.max(0, dl.auc - 1.959964 * dl.se),
      ciHi: Math.min(1, dl.auc + 1.959964 * dl.se),
      pVsHalf: normP2(dl.se > 0 ? (dl.auc - 0.5) / dl.se : 0),
      points: pts, optimal: bestCut,
      V10: dl.V10, V01: dl.V01
    };
  }

  function rocCompareDeLong(scoresA, scoresB, labels01){
    const rA = rocPro(scoresA, labels01), rB = rocPro(scoresB, labels01);
    const m = rA.nPos, k = rA.nNeg;
    let s10ab = 0, s01ab = 0;
    if(m > 1) for(let i = 0; i < m; i++) s10ab += (rA.V10[i] - rA.auc) * (rB.V10[i] - rB.auc); s10ab /= Math.max(1, m - 1);
    if(k > 1) for(let j = 0; j < k; j++) s01ab += (rA.V01[j] - rA.auc) * (rB.V01[j] - rB.auc); s01ab /= Math.max(1, k - 1);
    const varDiff = Math.max(1e-15, rA.se * rA.se + rB.se * rB.se - 2 * (s10ab / m + s01ab / k));
    const seDiff = Math.sqrt(varDiff);
    const diff = rA.auc - rB.auc, z = diff / seDiff;
    return { rocA: rA, rocB: rB, diff, seDiff, z, p: normP2(z) };
  }

  /* ---- 4. CONTINGENCY, TWO-SIDED FISHER'S EXACT, ODDS RATIO, RR & MCNEMAR ---- */
  function fisherExact2x2(a, b, c, d){
    const r1 = a + b, r2 = c + d, c1 = a + c, n = a + b + c + d;
    if(n === 0) return 1;
    const hyper = x => Math.exp(logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n) - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x));
    const pObs = hyper(a);
    const lo = Math.max(0, c1 - r2), hi = Math.min(r1, c1);
    let pTwo = 0;
    for(let x = lo; x <= hi; x++){
      const px = hyper(x);
      if(px <= pObs * (1 + 1e-10)) pTwo += px;
    }
    return Math.min(1, pTwo);
  }

  function contingencyPro(matrix, rowLabels, colLabels){
    const R = matrix.length, C = matrix[0].length;
    const rowSum = matrix.map(r => r.reduce((a, b) => a + b, 0));
    const colSum = Array.from({length: C}, (_, j) => matrix.reduce((s, r) => s + r[j], 0));
    const total = rowSum.reduce((a, b) => a + b, 0);
    if(total <= 0) throw new Error('Contingency table total must be > 0.');
    let chi2 = 0, g2 = 0;
    for(let i = 0; i < R; i++){
      for(let j = 0; j < C; j++){
        const E = (rowSum[i] * colSum[j]) / total;
        const O = matrix[i][j];
        if(E > 0){
          chi2 += Math.pow(O - E, 2) / E;
          if(O > 0) g2 += 2 * O * Math.log(O / E);
        }
      }
    }
    const df = (R - 1) * (C - 1);
    const cramersV = Math.sqrt(chi2 / (total * Math.max(1, Math.min(R - 1, C - 1))));
    const res = { R, C, total, matrix, rowLabels, colLabels, rowSum, colSum, chi2, g2, df, pChi2: chi2P(chi2, df), pG2: chi2P(g2, df), cramersV };
    if(R === 2 && C === 2){
      const [[a, b], [c, d]] = matrix;
      const yates = Math.pow(Math.max(0, Math.abs(a * d - b * c) - total / 2), 2) * total / Math.max(1, rProd(rowSum, colSum));
      function rProd(rs, cs){ return rs[0] * rs[1] * cs[0] * cs[1]; }
      const aa = (a === 0 || b === 0 || c === 0 || d === 0) ? a + 0.5 : a;
      const bb = (a === 0 || b === 0 || c === 0 || d === 0) ? b + 0.5 : b;
      const cc = (a === 0 || b === 0 || c === 0 || d === 0) ? c + 0.5 : c;
      const dd = (a === 0 || b === 0 || c === 0 || d === 0) ? d + 0.5 : d;
      const or = (aa * dd) / (bb * cc);
      const seLnOr = Math.sqrt(1 / aa + 1 / bb + 1 / cc + 1 / dd);
      const risk1 = (a + b) > 0 ? a / (a + b) : 0, risk2 = (c + d) > 0 ? c / (c + d) : 0;
      const rr = (a === 0 || b === 0 || c === 0 || d === 0) ? ((aa / (aa + bb)) / (cc / (cc + dd))) : (risk2 > 0 ? (risk1 / risk2) : NaN);
      const seLnRr = Math.sqrt(Math.max(0, 1 / aa - 1 / (aa + bb) + 1 / cc - 1 / (cc + dd)));
      const rd = risk1 - risk2;
      const mcnemarChi2 = (b + c) > 0 ? Math.pow(b - c, 2) / (b + c) : 0;
      res.twoByTwo = {
        fisherP: fisherExact2x2(a, b, c, d),
        yatesChi2: yates, yatesP: chi2P(yates, 1),
        or, orLo: Math.exp(Math.log(or) - 1.959964 * seLnOr), orHi: Math.exp(Math.log(or) + 1.959964 * seLnOr),
        rr, rrLo: Number.isFinite(rr) ? Math.exp(Math.log(rr) - 1.959964 * seLnRr) : NaN, rrHi: Number.isFinite(rr) ? Math.exp(Math.log(rr) + 1.959964 * seLnRr) : NaN,
        rd, nnt: Math.abs(rd) > 1e-6 ? 1 / rd : Infinity,
        mcnemarChi2, mcnemarP: chi2P(mcnemarChi2, 1)
      };
    }
    return res;
  }

  /* ---- SVG Visualizers ---- */
  function bsPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', grid: '#334155', diag: '#94a3b8', dotFill: '#0f172a', cellBorder: '#334155', pri: '#a78bfa', mA: '#f472b6', mB: '#60a5fa' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', grid: '#cbd5e1', diag: '#94a3b8', dotFill: '#ffffff', cellBorder: '#ffffff', pri: '#7c3aed', mA: '#be185d', mB: '#2563eb' };
  }
  function svgWrap(w, h, inner){
    const p = bsPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderInteractionSvg(res){
    const p = bsPal(), W = 450, H = 250, pad = { l: 48, r: 18, t: 22, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const ys = res.cells.flatMap(c => [c.mean - c.sem, c.mean + c.sem]);
    const yMin = __psMin(ys), yMax = __psMax(ys), yr = Math.max(1e-9, yMax - yMin);
    const lo = yMin - 0.12 * yr, hi = yMax + 0.14 * yr;
    const px = ia => pad.l + ((ia + 0.5) / res.a) * pw;
    const py = v => pad.t + ph * (1 - (v - lo) / (hi - lo));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    res.levA.forEach((la, ia) => {
      out += '<text x="'+px(ia).toFixed(1)+'" y="'+(pad.t+ph+14)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">'+esc(la.slice(0,10))+'</text>';
    });
    res.levB.forEach((lb, ib) => {
      const col = PAL[ib % PAL.length];
      let pts = '';
      res.levA.forEach((_, ia) => {
        const c = res.cells.find(x => x.ia === ia && x.ib === ib);
        if(!c) return;
        const x = px(ia), y = py(c.mean), yT = py(c.mean + c.sem), yB = py(c.mean - c.sem);
        pts += (pts ? ' ' : '') + x.toFixed(1) + ',' + y.toFixed(1);
        out += '<line x1="'+x.toFixed(1)+'" y1="'+yT.toFixed(1)+'" x2="'+x.toFixed(1)+'" y2="'+yB.toFixed(1)+'" stroke="'+col+'" stroke-width="1.3"/>';
        out += '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="4" fill="'+col+'"/>';
      });
      if(pts) out += '<polyline fill="none" stroke="'+col+'" stroke-width="2" points="'+pts+'"/>';
      out += '<text x="'+(pad.l+8+ib*85)+'" y="'+(pad.t+11)+'" font-size="9.5" font-weight="600" fill="'+col+'">'+esc(lb.slice(0,10))+'</text>';
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-6)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Interaction Plot (Factor A × Factor B, Mean ± SEM)</text>';
    return svgWrap(W, H, out);
  }

  function renderRmSvg(res){
    const p = bsPal(), W = 450, H = 250, pad = { l: 48, r: 18, t: 20, b: 34 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const flat = res.rowsMat.flat();
    const yMin = __psMin(flat), yMax = __psMax(flat), sp = Math.max(1e-9, yMax - yMin);
    const px = j => pad.l + ((j + 0.5) / res.k) * pw;
    const py = v => pad.t + ph * (1 - (v - (yMin - 0.1 * sp)) / (1.2 * sp));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    res.rowsMat.forEach(r => {
      const pts = r.map((v, j) => px(j).toFixed(1) + ',' + py(v).toFixed(1)).join(' ');
      out += '<polyline fill="none" stroke="'+p.grid+'" stroke-width="1" points="'+pts+'"/>';
    });
    const mPts = res.condStats.map((c, j) => px(j).toFixed(1) + ',' + py(c.mean).toFixed(1)).join(' ');
    out += '<polyline fill="none" stroke="'+p.pri+'" stroke-width="2.5" points="'+mPts+'"/>';
    res.condStats.forEach((c, j) => {
      const x = px(j), y = py(c.mean);
      out += '<line x1="'+x.toFixed(1)+'" y1="'+py(c.mean+c.sem).toFixed(1)+'" x2="'+x.toFixed(1)+'" y2="'+py(c.mean-c.sem).toFixed(1)+'" stroke="'+p.pri+'" stroke-width="1.5"/>';
      out += '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="4" fill="'+p.pri+'"/>';
      out += '<text x="'+x.toFixed(1)+'" y="'+(pad.t+ph+13)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">'+esc(c.name.slice(0,10))+'</text>';
    });
    return svgWrap(W, H, out);
  }

  function renderKmSvg(km){
    const p = bsPal(), W = 450, H = 250, pad = { l: 44, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const maxT = Math.max(1e-6, km.maxTime);
    const px = t => pad.l + (t / maxT) * pw;
    const py = s => pad.t + ph * (1 - s);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(0.5).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(0.5).toFixed(1)+'" stroke="'+p.grid+'" stroke-dasharray="4,3"/>';
    km.curves.forEach(c => {
      const col = PAL[c.gi % PAL.length];
      let d = 'M' + px(0).toFixed(1) + ',' + py(1).toFixed(1);
      for(let i = 1; i < c.steps.length; i++){
        const prev = c.steps[i - 1], cur = c.steps[i];
        d += ' H' + px(cur.t).toFixed(1) + ' V' + py(cur.S).toFixed(1);
      }
      const lastT = c.steps[c.steps.length - 1].t;
      const lastS = c.steps[c.steps.length - 1].S;
      if(lastT < maxT) d += ' H' + px(maxT).toFixed(1);
      out += '<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="2.1"/>';
      c.censMarks.forEach(cm => {
        const cx = px(cm.t), cy = py(cm.S);
        out += '<line x1="'+(cx-3).toFixed(1)+'" y1="'+cy.toFixed(1)+'" x2="'+(cx+3).toFixed(1)+'" y2="'+cy.toFixed(1)+'" stroke="'+col+'" stroke-width="1.3"/>';
        out += '<line x1="'+cx.toFixed(1)+'" y1="'+(cy-3).toFixed(1)+'" x2="'+cx.toFixed(1)+'" y2="'+(cy+3).toFixed(1)+'" stroke="'+col+'" stroke-width="1.3"/>';
      });
      out += '<text x="'+(pad.l+8+c.gi*92)+'" y="'+(pad.t+11)+'" font-size="9.5" font-weight="600" fill="'+col+'">'+esc(c.group.slice(0,11))+' (n='+c.n+')</text>';
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Time'+(Number.isFinite(km.logRankP)?' (Log-Rank p = '+fmtP(km.logRankP)+')':'')+'</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Survival S(t)</text>';
    return svgWrap(W, H, out);
  }

  function renderRocSvg(rocA, rocB){
    const p = bsPal(), W = 450, H = 250, pad = { l: 44, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const px = v => pad.l + v * pw, py = v => pad.t + ph * (1 - v);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+pad.t+'" stroke="'+p.diag+'" stroke-dasharray="4,3"/>';
    const drawCurve = (r, col, lbl, yOff) => {
      const pts = r.points.map(pt => px(pt.fpr).toFixed(1) + ',' + py(pt.tpr).toFixed(1)).join(' ');
      out += '<polyline fill="none" stroke="'+col+'" stroke-width="2.2" points="'+pts+'"/>';
      if(r.optimal){
        out += '<circle cx="'+px(r.optimal.fpr).toFixed(1)+'" cy="'+py(r.optimal.sens).toFixed(1)+'" r="4.5" fill="'+p.dotFill+'" stroke="'+col+'" stroke-width="2"/>';
      }
      out += '<text x="'+(pad.l+pw-6)+'" y="'+(pad.t+ph-8-yOff)+'" font-size="9.5" font-weight="600" text-anchor="end" fill="'+col+'">'+esc(lbl)+' AUC = '+r.auc.toFixed(3)+' ['+r.ciLo.toFixed(3)+', '+r.ciHi.toFixed(3)+']</text>';
    };
    drawCurve(rocA, p.mA, rocB ? 'Model A' : 'Classifier', rocB ? 13 : 0);
    if(rocB) drawCurve(rocB, p.mB, 'Model B', 0);
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">1 - Specificity (FPR)</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Sensitivity (TPR)</text>';
    return svgWrap(W, H, out);
  }

  function renderMosaicSvg(res){
    const p = bsPal(), W = 450, H = 250, pad = { l: 50, r: 16, t: 22, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    let curX = pad.l;
    res.matrix.forEach((row, i) => {
      const rw = (res.rowSum[i] / res.total) * pw;
      let curY = pad.t;
      row.forEach((cnt, j) => {
        const ch = res.rowSum[i] > 0 ? (cnt / res.rowSum[i]) * ph : 0;
        if(rw > 0 && ch > 0){
          out += '<rect x="'+curX.toFixed(1)+'" y="'+curY.toFixed(1)+'" width="'+Math.max(1, rw - 1).toFixed(1)+'" height="'+Math.max(1, ch - 0.8).toFixed(1)+'" fill="'+PAL[j % PAL.length]+'" opacity="0.82" stroke="'+p.cellBorder+'"/>';
          if(rw > 26 && ch > 16) out += '<text x="'+(curX+rw/2).toFixed(1)+'" y="'+(curY+ch/2+3).toFixed(1)+'" font-size="9.5" font-weight="600" text-anchor="middle" fill="#fff">'+cnt+'</text>';
        }
        curY += ch;
      });
      out += '<text x="'+(curX+rw/2).toFixed(1)+'" y="'+(pad.t+ph+14)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">'+esc(res.rowLabels[i].slice(0,9))+'</text>';
      curX += rw;
    });
    res.colLabels.forEach((cl, j) => {
      out += '<text x="'+(pad.l+6+j*95)+'" y="'+(pad.t-6)+'" font-size="9.5" font-weight="600" fill="'+PAL[j % PAL.length]+'">'+esc(cl.slice(0,11))+'</text>';
    });
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'twoway', lastTwoWay = null, lastRm = null, lastKm = null, lastCox = null, lastLog = null, lastRoc = null, lastCont = null;

  function ensureModal(){
    if(modalBuilt && $('psBiostatProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psBiostatProBack';
    d.innerHTML =
      '<div id="psBiostatProBox" role="dialog" aria-label="PlotStudio Biostat, Survival & ROC Pro">' +
        '<div id="psBsHead"><span>PlotStudio Two-Way ANOVA, Survival &amp; Clinical Pro <span class="ps-bs-badge">Type III · RM-GG · KM/Cox · DeLong ROC · Fisher</span></span><button id="psBsClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psBsTabs">' +
          '<button class="ps-bs-tab active" data-tab="twoway" type="button">Two-Way &amp; RM ANOVA</button>' +
          '<button class="ps-bs-tab" data-tab="surv" type="button">KM &amp; Cox PH Survival</button>' +
          '<button class="ps-bs-tab" data-tab="roc" type="button">Logistic &amp; DeLong ROC</button>' +
          '<button class="ps-bs-tab" data-tab="cont" type="button">Contingency, Fisher &amp; OR</button>' +
        '</div>' +
        '<div id="psBsBody">' +
          '<div class="ps-bs-pane active" data-pane="twoway">' +
            '<div class="ps-bs-card"><div class="ps-bs-grid">' +
              '<div class="ps-bs-field"><label>Design</label><select id="psBsAnMode"><option value="twoway" selected>Two-Way ANOVA (Unbalanced Type III)</option><option value="rm">Repeated-Measures One-Way (GG/HF)</option></select></div>' +
              '<div class="ps-bs-field"><label>Response Y</label><select id="psBsAnY"></select></div>' +
              '<div class="ps-bs-field"><label>Factor A</label><select id="psBsAnFA"></select></div>' +
              '<div class="ps-bs-field"><label>Factor B</label><select id="psBsAnFB"></select></div>' +
              '<div class="ps-bs-field"><button id="psBsAnRun" type="button" class="btn primary" style="height:27px">Run ANOVA</button></div>' +
            '</div><div style="margin-top:6px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Repeated-Measures Columns (for RM mode):</div><div id="psBsRmCols" class="ps-bs-cols-box"></div></div></div>' +
            '<div id="psBsAnKpis" class="ps-bs-kpis"></div>' +
            '<div class="ps-bs-split"><div id="psBsAnTbl" class="ps-bs-tbl-wrap"></div><div id="psBsAnSvg" class="ps-bs-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-bs-pane" data-pane="surv">' +
            '<div class="ps-bs-card"><div class="ps-bs-grid">' +
              '<div class="ps-bs-field"><label>Analysis</label><select id="psBsSvMode"><option value="km" selected>Kaplan-Meier + Log-Rank</option><option value="cox">Cox Proportional Hazards (HR)</option></select></div>' +
              '<div class="ps-bs-field"><label>Time Column</label><select id="psBsSvT"></select></div>' +
              '<div class="ps-bs-field"><label>Event (1=Event, 0=Cens)</label><select id="psBsSvE"></select></div>' +
              '<div class="ps-bs-field"><label>Strata / Group</label><select id="psBsSvG"></select></div>' +
              '<div class="ps-bs-field"><button id="psBsSvRun" type="button" class="btn primary" style="height:27px">Run Survival</button></div>' +
            '</div><div style="margin-top:6px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Covariates (for Cox PH):</div><div id="psBsCoxCols" class="ps-bs-cols-box"></div></div></div>' +
            '<div id="psBsSvKpis" class="ps-bs-kpis"></div>' +
            '<div class="ps-bs-split"><div id="psBsSvTbl" class="ps-bs-tbl-wrap"></div><div id="psBsSvSvg" class="ps-bs-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-bs-pane" data-pane="roc">' +
            '<div class="ps-bs-card"><div class="ps-bs-grid">' +
              '<div class="ps-bs-field"><label>Mode</label><select id="psBsRcMode"><option value="roc" selected>ROC Curve &amp; DeLong 95% CI</option><option value="delong2">Paired DeLong Comparison (A vs B)</option><option value="logit">Multivariate Logistic Regression</option></select></div>' +
              '<div class="ps-bs-field"><label>Binary Outcome (0 / 1)</label><select id="psBsRcY"></select></div>' +
              '<div class="ps-bs-field"><label>Score / Marker A</label><select id="psBsRcA"></select></div>' +
              '<div class="ps-bs-field"><label>Marker B (for Paired DeLong)</label><select id="psBsRcB"></select></div>' +
              '<div class="ps-bs-field"><button id="psBsRcRun" type="button" class="btn primary" style="height:27px">Compute Model / ROC</button></div>' +
            '</div><div style="margin-top:6px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Logistic Regression Predictors:</div><div id="psBsLgCols" class="ps-bs-cols-box"></div></div></div>' +
            '<div id="psBsRcKpis" class="ps-bs-kpis"></div>' +
            '<div class="ps-bs-split"><div id="psBsRcTbl" class="ps-bs-tbl-wrap"></div><div id="psBsRcSvg" class="ps-bs-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-bs-pane" data-pane="cont">' +
            '<div class="ps-bs-card"><div class="ps-bs-grid">' +
              '<div class="ps-bs-field"><label>Input Source</label><select id="psBsCtSrc"><option value="manual" selected>Manual 2x2 Matrix (a, b / c, d)</option><option value="cols">Sheet Categorical Columns</option></select></div>' +
              '<div class="ps-bs-field"><label>2x2 Top Row (a, b)</label><input id="psBsCtR1" type="text" value="18, 6"></div>' +
              '<div class="ps-bs-field"><label>2x2 Bottom Row (c, d)</label><input id="psBsCtR2" type="text" value="7, 19"></div>' +
              '<div class="ps-bs-field"><label>Row Var (Sheet mode)</label><select id="psBsCtC1"></select></div>' +
              '<div class="ps-bs-field"><label>Col Var (Sheet mode)</label><select id="psBsCtC2"></select></div>' +
              '<div class="ps-bs-field"><button id="psBsCtRun" type="button" class="btn primary" style="height:27px">Run Contingency Test</button></div>' +
            '</div></div>' +
            '<div id="psBsCtKpis" class="ps-bs-kpis"></div>' +
            '<div class="ps-bs-split"><div id="psBsCtTbl" class="ps-bs-tbl-wrap"></div><div id="psBsCtSvg" class="ps-bs-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psBsFoot">' +
          '<span id="psBsStatus" class="ps-bs-status">Ready — select columns or parameters and click Run.</span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="psBsToSheetBtn" type="button" class="btn">\u2192 Write Results to Sheet</button>' +
            '<button id="psBsReportBtn" type="button" class="btn">Report Sheet</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psBsClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psBsTabs .ps-bs-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psBsTabs .ps-bs-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psBsBody .ps-bs-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getChecked = boxId => [...$(boxId).querySelectorAll('input[type="checkbox"]:checked')].map(i => Number(i.value));
    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-bs-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    function runAnovaTab(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const mode = $('psBsAnMode').value;
        if(mode === 'rm'){
          const idxs = getChecked('psBsRmCols');
          const rows = [], names = idxs.map(i => cols[i].longName || cols[i].name);
          for(let r = 0; r < nr; r++){
            const row = []; let ok = true;
            for(const ci of idxs){ const v = parseFloat(cols[ci].values[r]); if(!Number.isFinite(v)){ ok = false; break; } row.push(v); }
            if(ok) rows.push(row);
          }
          const res = rmAnovaPro(rows, names);
          lastRm = res; lastTwoWay = null;
          renderKpis('psBsAnKpis', [
            ['Subjects / Conds', res.n + ' / ' + res.k],
            ['F(' + res.dfCond + ', ' + res.dfErr + ')', fmt(res.F, 3)],
            ['GG p-value', fmtP(res.pGG), res.pGG < 0.05 ? 'ps-bs-sig' : ''],
            ['GG / HF eps', res.epsGG.toFixed(3) + ' / ' + res.epsHF.toFixed(3)],
            ['Partial eta2', res.partEta2.toFixed(4)]
          ]);
          let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Condition</th><th>n</th><th>Mean</th><th>SD</th><th>SEM</th></tr></thead><tbody>';
          res.condStats.forEach(c => { tbl += '<tr><td>'+esc(c.name)+'</td><td>'+c.n+'</td><td>'+fmt(c.mean,4)+'</td><td>'+fmt(c.sd,4)+'</td><td>'+fmt(c.sem,4)+'</td></tr>'; });
          tbl += '</tbody></table>';
          $('psBsAnTbl').innerHTML = tbl;
          $('psBsAnSvg').innerHTML = renderRmSvg(res);
          $('psBsStatus').textContent = 'RM-ANOVA complete: GG p = ' + fmtP(res.pGG) + ', eps_GG = ' + res.epsGG.toFixed(3) + '.';
        } else {
          const yi = Number($('psBsAnY').value), ai = Number($('psBsAnFA').value), bi = Number($('psBsAnFB').value);
          const y = [], fA = [], fB = [];
          for(let r = 0; r < nr; r++){
            const v = parseFloat(cols[yi].values[r]);
            const sa = String(cols[ai].values[r] ?? '').trim(), sb = String(cols[bi].values[r] ?? '').trim();
            if(Number.isFinite(v) && sa && sb){ y.push(v); fA.push(sa); fB.push(sb); }
          }
          const res = twoWayAnovaPro(y, fA, fB);
          lastTwoWay = res; lastRm = null;
          renderKpis('psBsAnKpis', [
            ['Design (Type III)', res.balanced ? 'Balanced' : 'Unbalanced'],
            ['Factor A p-val', fmtP(res.effects[0].p), res.effects[0].p < 0.05 ? 'ps-bs-sig' : ''],
            ['Factor B p-val', fmtP(res.effects[1].p), res.effects[1].p < 0.05 ? 'ps-bs-sig' : ''],
            ['A × B Inter p', fmtP(res.effects[2].p), res.effects[2].p < 0.05 ? 'ps-bs-sig' : ''],
            ['Error df / MS', res.error.df + ' / ' + fmt(res.error.ms, 3)]
          ]);
          let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Source (Type III)</th><th>SS</th><th>df</th><th>MS</th><th>F</th><th>p</th><th>part eta2</th></tr></thead><tbody>';
          res.effects.forEach(ef => { tbl += '<tr><td>'+esc(ef.name)+'</td><td>'+fmt(ef.ss,4)+'</td><td>'+ef.df+'</td><td>'+fmt(ef.ms,4)+'</td><td>'+fmt(ef.F,3)+'</td><td>'+fmtP(ef.p)+'</td><td>'+ef.partEta2.toFixed(4)+'</td></tr>'; });
          tbl += '<tr><td>Residual Error</td><td>'+fmt(res.error.ss,4)+'</td><td>'+res.error.df+'</td><td>'+fmt(res.error.ms,4)+'</td><td>—</td><td>—</td><td>—</td></tr>';
          tbl += '</tbody></table>';
          $('psBsAnTbl').innerHTML = tbl;
          $('psBsAnSvg').innerHTML = renderInteractionSvg(res);
          $('psBsStatus').textContent = 'Two-Way Type III ANOVA complete (n=' + res.n + ').';
        }
      }catch(e){ $('psBsStatus').textContent = 'ANOVA notice: ' + e.message; }
    }

    function runSurvTab(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const ti = Number($('psBsSvT').value), ei = Number($('psBsSvE').value), gi = Number($('psBsSvG').value);
        const mode = $('psBsSvMode').value;
        if(mode === 'cox'){
          const covs = getChecked('psBsCoxCols').filter(c => c !== ti && c !== ei);
          const t = [], ev = [], X = [], cNames = covs.map(i => cols[i].longName || cols[i].name);
          for(let r = 0; r < nr; r++){
            if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const tv = parseFloat(cols[ti].values[r]), eVal = parseFloat(cols[ei].values[r]);
            if(!Number.isFinite(tv) || !Number.isFinite(eVal)) continue;
            const xr = []; let ok = true;
            for(const ci of covs){ const v = parseFloat(cols[ci].values[r]); if(!Number.isFinite(v)){ ok = false; break; } xr.push(v); }
            if(ok){ t.push(tv); ev.push(eVal > 0 ? 1 : 0); X.push(xr); }
          }
          const res = coxPhPro(t, ev, X, cNames);
          lastCox = res; lastKm = null;
          renderKpis('psBsSvKpis', [
            ['N / Events', res.n + ' / ' + res.nEvents],
            ['LR chi2', fmt(res.lrChi2, 3)],
            ['LR p-value', fmtP(res.lrP), res.lrP < 0.05 ? 'ps-bs-sig' : ''],
            ['C-index', res.cIndex.toFixed(4)],
            ['AIC', res.aic.toFixed(2)]
          ]);
          let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Covariate</th><th>beta</th><th>SE</th><th>HR</th><th>95% CI</th><th>p</th></tr></thead><tbody>';
          res.terms.forEach(tr => { tbl += '<tr><td>'+esc(tr.name)+'</td><td>'+fmt(tr.beta,4)+'</td><td>'+fmt(tr.se,4)+'</td><td>'+fmt(tr.hr,3)+'</td><td>['+fmt(tr.hrLo,2)+', '+fmt(tr.hrHi,2)+']</td><td>'+fmtP(tr.p)+'</td></tr>'; });
          tbl += '</tbody></table>';
          $('psBsSvTbl').innerHTML = tbl;
          const kmFallback = kaplanMeierPro(t, ev, t.map(() => 'All'));
          $('psBsSvSvg').innerHTML = renderKmSvg(kmFallback);
          $('psBsStatus').textContent = 'Cox PH converged: C-index = ' + res.cIndex.toFixed(3) + ', LR p = ' + fmtP(res.lrP) + '.';
        } else {
          const t = [], ev = [], g = [];
          for(let r = 0; r < nr; r++){
            if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const tv = parseFloat(cols[ti].values[r]), eVal = parseFloat(cols[ei].values[r]);
            if(!Number.isFinite(tv) || !Number.isFinite(eVal)) continue;
            t.push(tv); ev.push(eVal > 0 ? 1 : 0);
            g.push(gi >= 0 && cols[gi] ? (String(cols[gi].values[r] ?? '').trim() || 'Group1') : 'Cohort');
          }
          const res = kaplanMeierPro(t, ev, g);
          lastKm = res; lastCox = null;
          renderKpis('psBsSvKpis', [
            ['Groups', String(res.curves.length)],
            ['Log-Rank chi2', Number.isFinite(res.logRankChi2) ? fmt(res.logRankChi2, 3) : '—'],
            ['Log-Rank p', fmtP(res.logRankP), res.logRankP < 0.05 ? 'ps-bs-sig' : ''],
            ['G1 Median Surv', Number.isFinite(res.curves[0].median) ? fmt(res.curves[0].median, 2) : 'NR']
          ]);
          let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Stratum</th><th>n</th><th>Events</th><th>Median Surv</th><th>95% CI</th></tr></thead><tbody>';
          res.curves.forEach(c => { tbl += '<tr><td>'+esc(c.group)+'</td><td>'+c.n+'</td><td>'+c.events+'</td><td>'+(Number.isFinite(c.median)?fmt(c.median,3):'NR')+'</td><td>'+(Number.isFinite(c.medLo)&&Number.isFinite(c.medHi)?'['+fmt(c.medLo,2)+', '+fmt(c.medHi,2)+']':'—')+'</td></tr>'; });
          tbl += '</tbody></table>';
          $('psBsSvTbl').innerHTML = tbl;
          $('psBsSvSvg').innerHTML = renderKmSvg(res);
          $('psBsStatus').textContent = 'Kaplan-Meier computed across ' + res.curves.length + ' stratum(s).';
        }
      }catch(e){ $('psBsStatus').textContent = 'Survival notice: ' + e.message; }
    }

    function encodeBinaryOutcome(vals, nr){ const ex = window._excludedRowIndices, raw = [], posWords = /^(1|true|yes|y|pos|positive|case|event|dead|deceased|fail|failed|malignant|disease)$/i, negWords = /^(0|false|no|n|neg|negative|ctrl|control|alive|censored|pass|passed|benign|healthy)$/i; const uniq = new Set(); for(let r = 0; r < nr; r++){ if(ex && ex.has && ex.has(r)){ raw.push(null); continue; } const t = String(vals[r] ?? '').trim(); raw.push(t || null); if(t) uniq.add(t); } const toks = Array.from(uniq); const numMap = new Map(); const allNum = toks.length > 0 && toks.every(t => Number.isFinite(Number(t))); if(allNum){ const nums = toks.map(Number).sort((a, b) => a - b); if(nums.length === 2){ numMap.set(String(nums[0]), 0); numMap.set(String(nums[1]), 1); } return raw.map(t => t == null ? NaN : (numMap.has(String(Number(t))) ? numMap.get(String(Number(t))) : (Number(t) > 0 ? 1 : 0))); } if(toks.length === 2){ const t0Pos = posWords.test(toks[0]) || negWords.test(toks[1]), t1Pos = posWords.test(toks[1]) || negWords.test(toks[0]); const [negTok, posTok] = (t1Pos && !t0Pos) ? [toks[0], toks[1]] : ((t0Pos && !t1Pos) ? [toks[1], toks[0]] : toks.slice().sort()); return raw.map(t => t == null ? NaN : (t === posTok ? 1 : (t === negTok ? 0 : NaN))); } return raw.map(t => t == null ? NaN : (posWords.test(t) ? 1 : (negWords.test(t) ? 0 : NaN))); }
    function runRocTab(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const mode = $('psBsRcMode').value, yi = Number($('psBsRcY').value);
        if(mode === 'logit'){
          const xi = getChecked('psBsLgCols').filter(c => c !== yi);
          const _yBL = encodeBinaryOutcome(cols[yi].values, nr); const y = [], X = [], xNames = xi.map(i => cols[i].longName || cols[i].name);
          for(let r = 0; r < nr; r++){
            const yv = _yBL[r];
            if(!Number.isFinite(yv)) continue;
            const row = []; let ok = true;
            for(const ci of xi){ const v = parseFloat(cols[ci].values[r]); if(!Number.isFinite(v)){ ok = false; break; } row.push(v); }
            if(ok){ y.push(yv); X.push(row); }
          }
          const res = logisticPro(y, X, xNames);
          lastLog = res; lastRoc = null;
          renderKpis('psBsRcKpis', [
            ['AUC (Model)', res.roc.auc.toFixed(4)],
            ['McFadden R2', res.pseudoR2.toFixed(4)],
            ['LR p-value', fmtP(res.lrP), res.lrP < 0.05 ? 'ps-bs-sig' : ''],
            ['AIC', res.aic.toFixed(2)]
          ]);
          let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Term</th><th>beta</th><th>SE</th><th>OR</th><th>95% CI</th><th>p</th></tr></thead><tbody>';
          res.terms.forEach(tr => { tbl += '<tr><td>'+esc(tr.name)+'</td><td>'+fmt(tr.beta,4)+'</td><td>'+fmt(tr.se,4)+'</td><td>'+(Number.isFinite(tr.or)?fmt(tr.or,3):'—')+'</td><td>'+(Number.isFinite(tr.orLo)?'['+fmt(tr.orLo,2)+', '+fmt(tr.orHi,2)+']':'—')+'</td><td>'+fmtP(tr.p)+'</td></tr>'; });
          tbl += '</tbody></table>';
          $('psBsRcTbl').innerHTML = tbl;
          $('psBsRcSvg').innerHTML = renderRocSvg(res.roc, null);
          $('psBsStatus').textContent = 'Logistic model fit: AUC = ' + res.roc.auc.toFixed(3) + ', Pseudo-R2 = ' + res.pseudoR2.toFixed(3) + '.';
        } else if(mode === 'delong2'){
          const _yB2 = encodeBinaryOutcome(cols[yi].values, nr);
          const ai = Number($('psBsRcA').value), bi = Number($('psBsRcB').value);
          const y = [], sA = [], sB = [];
          for(let r = 0; r < nr; r++){
            const yv = _yB2[r], va = parseFloat(cols[ai].values[r]), vb = parseFloat(cols[bi].values[r]);
            if(Number.isFinite(yv) && Number.isFinite(va) && Number.isFinite(vb)){ y.push(yv); sA.push(va); sB.push(vb); }
          }
          const cmp = rocCompareDeLong(sA, sB, y);
          lastRoc = cmp.rocA; lastLog = null;
          renderKpis('psBsRcKpis', [
            ['AUC A / B', cmp.rocA.auc.toFixed(3) + ' / ' + cmp.rocB.auc.toFixed(3)],
            ['Delta AUC', fmt(cmp.diff, 4)],
            ['DeLong z', fmt(cmp.z, 3)],
            ['Paired p-val', fmtP(cmp.p), cmp.p < 0.05 ? 'ps-bs-sig' : '']
          ]);
          const tbl = '<table class="ps-bs-tbl"><thead><tr><th>Classifier</th><th>AUC</th><th>DeLong 95% CI</th><th>Youden Cut</th><th>Sens / Spec</th></tr></thead><tbody>' +
            '<tr><td>Marker A</td><td>'+cmp.rocA.auc.toFixed(4)+'</td><td>['+cmp.rocA.ciLo.toFixed(3)+', '+cmp.rocA.ciHi.toFixed(3)+']</td><td>'+fmt(cmp.rocA.optimal.thresh,3)+'</td><td>'+cmp.rocA.optimal.sens.toFixed(2)+' / '+cmp.rocA.optimal.spec.toFixed(2)+'</td></tr>' +
            '<tr><td>Marker B</td><td>'+cmp.rocB.auc.toFixed(4)+'</td><td>['+cmp.rocB.ciLo.toFixed(3)+', '+cmp.rocB.ciHi.toFixed(3)+']</td><td>'+fmt(cmp.rocB.optimal.thresh,3)+'</td><td>'+cmp.rocB.optimal.sens.toFixed(2)+' / '+cmp.rocB.optimal.spec.toFixed(2)+'</td></tr>' +
            '</tbody></table>';
          $('psBsRcTbl').innerHTML = tbl;
          $('psBsRcSvg').innerHTML = renderRocSvg(cmp.rocA, cmp.rocB);
          $('psBsStatus').textContent = 'Paired DeLong test: diff = ' + cmp.diff.toFixed(4) + ', p = ' + fmtP(cmp.p) + '.';
        } else {
          const _yB1 = encodeBinaryOutcome(cols[yi].values, nr);
          const ai = Number($('psBsRcA').value);
          const y = [], sA = [];
          for(let r = 0; r < nr; r++){
            const yv = _yB1[r], va = parseFloat(cols[ai].values[r]);
            if(Number.isFinite(yv) && Number.isFinite(va)){ y.push(yv); sA.push(va); }
          }
          const roc = rocPro(sA, y);
          lastRoc = roc; lastLog = null;
          renderKpis('psBsRcKpis', [
            ['AUC (DeLong)', roc.auc.toFixed(4)],
            ['95% CI', '[' + roc.ciLo.toFixed(3) + ', ' + roc.ciHi.toFixed(3) + ']'],
            ['Youden J*', roc.optimal.youdenJ.toFixed(3)],
            ['Optimal Cutoff', fmt(roc.optimal.thresh, 3)],
            ['p vs 0.5', fmtP(roc.pVsHalf), roc.pVsHalf < 0.05 ? 'ps-bs-sig' : '']
          ]);
          const o = roc.optimal;
          $('psBsRcTbl').innerHTML = '<table class="ps-bs-tbl"><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>' +
            '<tr><td>Sensitivity (TPR)</td><td>'+(o.sens*100).toFixed(1)+'%</td></tr>' +
            '<tr><td>Specificity (TNR)</td><td>'+(o.spec*100).toFixed(1)+'%</td></tr>' +
            '<tr><td>PPV / NPV</td><td>'+(o.ppv*100).toFixed(1)+'% / '+(o.npv*100).toFixed(1)+'%</td></tr>' +
            '<tr><td>Accuracy / F1</td><td>'+(o.acc*100).toFixed(1)+'% / '+o.f1.toFixed(3)+'</td></tr>' +
            '<tr><td>TP / FP / FN / TN</td><td>'+o.tp+' / '+o.fp+' / '+o.fn+' / '+o.tn+'</td></tr></tbody></table>';
          $('psBsRcSvg').innerHTML = renderRocSvg(roc, null);
          $('psBsStatus').textContent = 'ROC curve complete: AUC = ' + roc.auc.toFixed(4) + ' (n=' + y.length + ').';
        }
      }catch(e){ $('psBsStatus').textContent = 'ROC/Logistic notice: ' + e.message; }
    }

    function runContTab(){
      try{
        const src = $('psBsCtSrc').value;
        let mat, rLab, cLab;
        if(src === 'manual'){
          const r1 = ($('psBsCtR1').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
          const r2 = ($('psBsCtR2').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
          if(r1.length < 2 || r2.length < 2) throw new Error('Enter at least 2 counts per row.');
          mat = [r1.slice(0, 2), r2.slice(0, 2)];
          rLab = ['Row 1 (Exposed)', 'Row 2 (Control)']; cLab = ['Event (+)', 'No Event (-)'];
        } else {
          const cols = window.columns || [], nr = window.numRows || 0;
          const ci1 = Number($('psBsCtC1').value), ci2 = Number($('psBsCtC2').value);
          const pairs = [];
          for(let r = 0; r < nr; r++){
            const a = String(cols[ci1].values[r] ?? '').trim(), b = String(cols[ci2].values[r] ?? '').trim();
            if(a && b) pairs.push([a, b]);
          }
          rLab = Array.from(new Set(pairs.map(p => p[0])));
          cLab = Array.from(new Set(pairs.map(p => p[1])));
          mat = Array.from({length: rLab.length}, () => new Array(cLab.length).fill(0));
          pairs.forEach(([a, b]) => { mat[rLab.indexOf(a)][cLab.indexOf(b)]++; });
        }
        const res = contingencyPro(mat, rLab, cLab);
        lastCont = res;
        const t2 = res.twoByTwo;
        renderKpis('psBsCtKpis', t2 ? [
          ['Fisher Exact p', fmtP(t2.fisherP), t2.fisherP < 0.05 ? 'ps-bs-sig' : ''],
          ['Odds Ratio (95%CI)', fmt(t2.or, 2) + ' [' + fmt(t2.orLo, 2) + ',' + fmt(t2.orHi, 2) + ']'],
          ['Relative Risk', Number.isFinite(t2.rr) ? fmt(t2.rr, 3) : '—'],
          ['Pearson chi2 p', fmtP(res.pChi2)],
          ['Cramer V', res.cramersV.toFixed(3)]
        ] : [
          ['Table Shape', res.R + ' × ' + res.C + ' (N=' + res.total + ')'],
          ['Pearson chi2', fmt(res.chi2, 3)],
          ['Pearson p-val', fmtP(res.pChi2), res.pChi2 < 0.05 ? 'ps-bs-sig' : ''],
          ['Cramer V', res.cramersV.toFixed(4)]
        ]);
        let tbl = '<table class="ps-bs-tbl"><thead><tr><th>Row \\ Col</th>'+cLab.map(c=>'<th>'+esc(c)+'</th>').join('')+'<th>Total</th></tr></thead><tbody>';
        res.matrix.forEach((row, i) => { tbl += '<tr><td>'+esc(rLab[i])+'</td>'+row.map(v=>'<td>'+v+'</td>').join('')+'<td><b>'+res.rowSum[i]+'</b></td></tr>'; });
        tbl += '</tbody></table>';
        if(t2){
          tbl += '<table class="ps-bs-tbl" style="margin-top:6px"><thead><tr><th>2x2 Exact Test</th><th>Estimate</th><th>p / 95% CI</th></tr></thead><tbody>' +
            '<tr><td>Fisher Exact (2-sided)</td><td>—</td><td>p = '+fmtP(t2.fisherP)+'</td></tr>' +
            '<tr><td>Yates chi2 (df=1)</td><td>'+fmt(t2.yatesChi2,3)+'</td><td>p = '+fmtP(t2.yatesP)+'</td></tr>' +
            '<tr><td>Odds Ratio (Woolf CI)</td><td>'+fmt(t2.or,3)+'</td><td>['+fmt(t2.orLo,2)+', '+fmt(t2.orHi,2)+']</td></tr>' +
            '<tr><td>McNemar Paired chi2</td><td>'+fmt(t2.mcnemarChi2,3)+'</td><td>p = '+fmtP(t2.mcnemarP)+'</td></tr></tbody></table>';
        }
        $('psBsCtTbl').innerHTML = tbl;
        $('psBsCtSvg').innerHTML = renderMosaicSvg(res);
        $('psBsStatus').textContent = 'Contingency test complete (N=' + res.total + ', chi2 p=' + fmtP(res.pChi2) + ').';
      }catch(e){ $('psBsStatus').textContent = 'Contingency notice: ' + e.message; }
    }

    $('psBsAnRun').onclick = runAnovaTab;
    $('psBsSvRun').onclick = runSurvTab;
    $('psBsRcRun').onclick = runRocTab;
    $('psBsCtRun').onclick = runContTab;

    $('psBsToSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(activeTab === 'roc' && (lastLog || lastRoc)){
        const r = lastLog ? lastLog.roc : lastRoc;
        H2.addCols([['ROC_FPR', r.points.map(pt => pt.fpr), 'X'], ['ROC_TPR', r.points.map(pt => pt.tpr)]], 'ROC curve coordinates written to worksheet.');
      } else if(activeTab === 'surv' && lastKm){
        const c = lastKm.curves[0];
        const _kmC = lastKm.curves || []; if(_kmC.length === 1){ const c = _kmC[0]; H2.addCols([['KM_Time', c.steps.map(s => s.t), 'X'], ['KM_Survival', c.steps.map(s => s.S)], ['KM_CI_Lo', c.steps.map(s => s.lo)], ['KM_CI_Hi', c.steps.map(s => s.hi)]], 'Kaplan-Meier curve written to worksheet.'); } else if(_kmC.length > 1){ const maxL = Math.max(..._kmC.map(c => c.steps.length)), padC = a => { const o = a.slice(); while(o.length < maxL) o.push(''); return o; }, defs = []; _kmC.forEach((c, idx) => { const gnm = String(c.group || ('G' + (idx + 1))).replace(/[^\w-]+/g, '_'); defs.push(['KM_T_' + gnm, padC(c.steps.map(s => s.t)), idx === 0 ? 'X' : 'none']); defs.push(['KM_S_' + gnm, padC(c.steps.map(s => s.S))]); defs.push(['KM_Lo_' + gnm, padC(c.steps.map(s => s.lo))]); defs.push(['KM_Hi_' + gnm, padC(c.steps.map(s => s.hi))]); }); H2.addCols(defs, 'All ' + _kmC.length + ' Kaplan-Meier strata written to worksheet.'); }
      } else if(activeTab === 'twoway' && lastTwoWay){
        H2.addCols([
          ['Factor_A', lastTwoWay.cells.map(c => c.a), 'none'],
          ['Factor_B', lastTwoWay.cells.map(c => c.b), 'none'],
          ['Cell_Mean', lastTwoWay.cells.map(c => c.mean)],
          ['Cell_SEM', lastTwoWay.cells.map(c => c.sem)]
        ], 'Two-Way ANOVA cell means written to worksheet.');
      }
    };

    $('psBsReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      const htmlMap = { twoway: $('psBsAnTbl').innerHTML, surv: $('psBsSvTbl').innerHTML, roc: $('psBsRcTbl').innerHTML, cont: $('psBsCtTbl').innerHTML };
      window.psCreateReportSheet({ title: 'Biostat Pro (' + activeTab.toUpperCase() + ')', category: 'BIOSTAT PRO', html: htmlMap[activeTab] || '<p>Run an analysis first.</p>' });
      $('psBsStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const noneOpt = '<option value="-1">(none)</option>';
      const opts = cols.map((c,i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const isNum = c => c && Array.isArray(c.values) && c.values.some(v => Number.isFinite(parseFloat(v)));
      const numChk = cols.map((c,i) => isNum(c) ? '<label><input type="checkbox" value="'+i+'"'+(c.type!=='X'&&c.type!=='none'?' checked':'')+'> '+esc(c.longName || c.name)+'</label>' : '').join('');
      $('psBsRmCols').innerHTML = numChk;
      $('psBsCoxCols').innerHTML = numChk;
      $('psBsLgCols').innerHTML = numChk;
      ['psBsAnY','psBsAnFA','psBsAnFB','psBsSvT','psBsSvE','psBsRcY','psBsRcA','psBsRcB','psBsCtC1','psBsCtC2'].forEach((id, idx) => {
        if($(id)) $(id).innerHTML = opts;
        if($(id) && cols.length) $(id).value = String(Math.min(idx % cols.length, cols.length - 1));
      });
      if($('psBsSvG')){ $('psBsSvG').innerHTML = noneOpt + opts; }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'twoway';
    const b = document.querySelector('#psBsTabs .ps-bs-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psBiostatProBack').classList.add('open');
  }

  function installHooks(){
    const mvBtn = $('psMvarProBtn') || $('psStatProBtn');
    if(mvBtn && mvBtn.parentElement && !$('psBiostatProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psBiostatProBtn'; b.className = 'btn';
      b.textContent = 'Two-Way / Survival / ROC Pro...';
      b.title = 'Open PlotStudio Biostat Pro (Type III Two-Way/RM ANOVA, KM/Cox PH, Logistic & DeLong ROC, Fisher Exact)';
      b.onclick = () => open({ tab: 'twoway' });
      mvBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnBiostatPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnBiostatPro';
      mb.textContent = 'Two-Way ANOVA / Survival / ROC Pro...';
      mb.onclick = () => open({ tab: 'twoway' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psBiostatProMenuAdded){
      window.__psBiostatProMenuAdded = true;
      window._psAnalysis.add('Two-Way / RM ANOVA (Type III & GG) Pro...', () => open({ tab: 'twoway' }));
      window._psAnalysis.add('Survival Analysis Pro (KM & Cox PH)...', () => open({ tab: 'surv' }));
      window._psAnalysis.add('ROC / DeLong Comparison & Logistic Pro...', () => open({ tab: 'roc' }));
      window._psAnalysis.add('Contingency, Fisher Exact & OR / RR Pro...', () => open({ tab: 'cont' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 150);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_BIOSTAT_PRO = {
    twoWayAnovaPro, rmAnovaPro,
    kaplanMeierPro, coxPhPro,
    logisticPro, rocPro, rocCompareDeLong,
    fisherExact2x2, contingencyPro,
    open, installHooks
  };
  window.psOriginR2Step08Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v155', 265, 'PlotStudio Round 2 Step 8/10: Two-Way / RM ANOVA, KM & Cox Survival, DeLong ROC / Logistic & Contingency Pro');
  }
})();
