/* ===== PlotStudio Round 2 Step 7/10: Multivariate, Multiple Regression & Clustering Pro (PS_MULTIVAR_PRO) ===== */
(function(){
  if(window.PS_MULTIVAR_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL = ['#1f77b4','#d62728','#2ca02c','#9467bd','#ff7f0e','#17becf','#8c564b','#e377c2','#7f7f7f','#bcbd22'];
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  /* ---- Core Special Functions & Distributions ---- */
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betacf(a, b, x){
    const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-30;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if(Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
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
  function tCdf(t, df){
    if(!Number.isFinite(t) || df <= 0) return NaN;
    if(t === 0) return 0.5;
    const x = df / (df + t * t);
    const ib = regBetaI(x, df / 2, 0.5);
    return t > 0 ? 1 - 0.5 * ib : 0.5 * ib;
  }
  function tPval2(t, df){
    if(!Number.isFinite(t) || df <= 0) return NaN;
    const c = tCdf(Math.abs(t), df);
    return Math.max(0, Math.min(1, 2 * (1 - c)));
  }
  function tInv(p, df){
    let lo = 0, hi = 60;
    if(p <= 0.5) return -tInv(1 - p, df);
    for(let i = 0; i < 60; i++){
      const mid = 0.5 * (lo + hi);
      if(tCdf(mid, df) < p) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  function fCdf(f, d1, d2){
    if(f <= 0 || d1 <= 0 || d2 <= 0) return 0;
    const x = (d1 * f) / (d1 * f + d2);
    return regBetaI(x, 0.5 * d1, 0.5 * d2);
  }
  function fInv(p, d1, d2){
    if(p <= 0) return 0;
    if(p >= 1) return Infinity;
    let lo = 0, hi = 1;
    while(fCdf(hi, d1, d2) < p && hi < 1e7) hi *= 2;
    for(let i = 0; i < 65; i++){
      const mid = 0.5 * (lo + hi);
      if(fCdf(mid, d1, d2) < p) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  /* ---- Linear Algebra Helpers (Dense, Double-Precision) ---- */
  function meanArr(a){ let s = 0; for(let i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function dot(a, b){ let s = 0; for(let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  function matMul(A, B){
    const m = A.length, k = A[0].length, n = B[0].length;
    const C = Array.from({length: m}, () => new Array(n).fill(0));
    for(let i = 0; i < m; i++){
      const ai = A[i], ci = C[i];
      for(let l = 0; l < k; l++){
        const ail = ai[l], bl = B[l];
        if(ail === 0) continue;
        for(let j = 0; j < n; j++) ci[j] += ail * bl[j];
      }
    }
    return C;
  }
  function transpose(A){
    const m = A.length, n = A[0].length;
    const T = Array.from({length: n}, () => new Array(m));
    for(let i = 0; i < m; i++) for(let j = 0; j < n; j++) T[j][i] = A[i][j];
    return T;
  }

  /* Gauss-Jordan matrix inverse with partial pivoting */
  function invertMatrix(M){
    const n = M.length;
    const A = M.map(r => r.slice());
    const I = Array.from({length: n}, (_, i) => {
      const r = new Array(n).fill(0); r[i] = 1; return r;
    });
    for(let col = 0; col < n; col++){
      let piv = col, best = Math.abs(A[col][col]);
      for(let r = col + 1; r < n; r++){
        const v = Math.abs(A[r][col]);
        if(v > best){ best = v; piv = r; }
      }
      if(best < 1e-13) return null;
      if(piv !== col){
        let t = A[col]; A[col] = A[piv]; A[piv] = t;
        t = I[col]; I[col] = I[piv]; I[piv] = t;
      }
      const invD = 1 / A[col][col];
      for(let j = 0; j < n; j++){ A[col][j] *= invD; I[col][j] *= invD; }
      for(let r = 0; r < n; r++){
        if(r === col) continue;
        const fac = A[r][col];
        if(fac === 0) continue;
        for(let j = 0; j < n; j++){
          A[r][j] -= fac * A[col][j];
          I[r][j] -= fac * I[col][j];
        }
      }
    }
    return I;
  }

  /* Jacobi eigenvalue decomposition for real symmetric matrix S (p x p) */
  function jacobiEigenSym(S){
    const p = S.length;
    const A = S.map(r => r.slice());
    const V = Array.from({length: p}, (_, i) => { const r = new Array(p).fill(0); r[i] = 1; return r; });
    const maxIter = Math.max(80, 60 * p * p);
    for(let it = 0; it < maxIter; it++){
      let maxV = 0, r = 0, c = 1;
      for(let i = 0; i < p; i++){
        for(let j = i + 1; j < p; j++){
          const av = Math.abs(A[i][j]);
          if(av > maxV){ maxV = av; r = i; c = j; }
        }
      }
      if(maxV < 1e-13) break;
      const app = A[r][r], aqq = A[c][c], apq = A[r][c];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const cs = 1 / Math.sqrt(1 + t * t), sn = t * cs;
      A[r][r] = app - t * apq;
      A[c][c] = aqq + t * apq;
      A[r][c] = A[c][r] = 0;
      for(let k = 0; k < p; k++){
        if(k === r || k === c) continue;
        const ark = A[r][k], ack = A[c][k];
        A[r][k] = A[k][r] = cs * ark - sn * ack;
        A[c][k] = A[k][c] = sn * ark + cs * ack;
      }
      for(let k = 0; k < p; k++){
        const vrk = V[k][r], vck = V[k][c];
        V[k][r] = cs * vrk - sn * vck;
        V[k][c] = sn * vrk + cs * vck;
      }
    }
    const pairs = Array.from({length: p}, (_, k) => ({
      val: Math.max(0, A[k][k]),
      vec: V.map(row => row[k])
    })).sort((a, b) => b.val - a.val);

    // Deterministic sign convention: largest absolute component of eigenvector is positive
    const values = pairs.map(pr => pr.val);
    const vectors = Array.from({length: p}, () => new Array(p));
    pairs.forEach((pr, k) => {
      let maxAbs = -1, sgn = 1;
      for(let i = 0; i < p; i++){
        if(Math.abs(pr.vec[i]) > maxAbs){ maxAbs = Math.abs(pr.vec[i]); sgn = pr.vec[i] < 0 ? -1 : 1; }
      }
      for(let i = 0; i < p; i++) vectors[i][k] = pr.vec[i] * sgn;
    });
    return { values, vectors };
  }

  /* ---- 1. PCA & BIPLOT PRO ---- */
  function pcaPro(rawRows, colNames, opts){
    opts = opts || {};
    const n = rawRows.length, p = colNames.length;
    if(n < 3 || p < 2) throw new Error('PCA needs at least 3 rows and 2 numeric columns.');
    const scaleType = opts.scale === 'cov' ? 'cov' : 'corr';
    const means = new Array(p).fill(0), sds = new Array(p).fill(1);
    for(let j = 0; j < p; j++){
      let s = 0; for(let i = 0; i < n; i++) s += rawRows[i][j];
      means[j] = s / n;
      let ss = 0; for(let i = 0; i < n; i++){ const d = rawRows[i][j] - means[j]; ss += d * d; }
      sds[j] = Math.sqrt(ss / (n - 1)) || 1;
    }
    const Xs = rawRows.map(r => r.map((v, j) => scaleType === 'corr' ? (v - means[j]) / sds[j] : (v - means[j])));
    const C = Array.from({length: p}, () => new Array(p).fill(0));
    for(let j = 0; j < p; j++){
      for(let k = j; k < p; k++){
        let s = 0; for(let i = 0; i < n; i++) s += Xs[i][j] * Xs[i][k];
        C[j][k] = C[k][j] = s / (n - 1);
      }
    }
    const eig = jacobiEigenSym(C);
    const totalVar = eig.values.reduce((a, b) => a + b, 0) || 1;
    const varPct = eig.values.map(v => 100 * v / totalVar);
    const cumVarPct = [];
    let cum = 0;
    for(let k = 0; k < p; k++){ cum += varPct[k]; cumVarPct.push(cum); }
    const brokenStickPct = [];
    for(let k = 0; k < p; k++){
      let bs = 0;
      for(let m = k + 1; m <= p; m++) bs += 1 / m;
      brokenStickPct.push(100 * bs / p);
    }

    const scores = matMul(Xs, eig.vectors); // n x p
    const loadings = Array.from({length: p}, (_, j) =>
      Array.from({length: p}, (_, k) => eig.vectors[j][k] * Math.sqrt(eig.values[k]))
    );

    const nComp = Math.max(1, Math.min(p, opts.nComp || Math.min(p, 2)));
    // Hotelling T^2 and Q-residual (SPE) based on first nComp retained PCs
    const hotellingT2 = new Array(n).fill(0);
    const qResidual = new Array(n).fill(0);
    for(let i = 0; i < n; i++){
      let t2 = 0, q = 0;
      for(let k = 0; k < p; k++){
        if(k < nComp){
          const lam = Math.max(1e-12, eig.values[k]);
          t2 += (scores[i][k] * scores[i][k]) / lam;
        } else {
          q += scores[i][k] * scores[i][k];
        }
      }
      hotellingT2[i] = t2;
      qResidual[i] = q;
    }
    const dof2 = Math.max(1, n - nComp - 1);
    const betaInv = (pVal, aB, bB) => {
      let lo = 0, hi = 1;
      for(let bi = 0; bi < 50; bi++){
        const mid = 0.5 * (lo + hi);
        if(regBetaI(mid, aB, bB) < pVal) lo = mid; else hi = mid;
      }
      return 0.5 * (lo + hi);
    };
    const t2Crit95 = n > nComp + 1
      ? ((n - 1) * (n - 1) / n) * betaInv(0.95, 0.5 * nComp, 0.5 * dof2)
      : (nComp * (n - 1) / Math.max(1, n - nComp)) * fInv(0.95, nComp, Math.max(1, n - nComp));
    const t2Crit99 = n > nComp + 1
      ? ((n - 1) * (n - 1) / n) * betaInv(0.99, 0.5 * nComp, 0.5 * dof2)
      : (nComp * (n - 1) / Math.max(1, n - nComp)) * fInv(0.99, nComp, Math.max(1, n - nComp));
    // Jackson-Mudholkar Q threshold
    let th1 = 0, th2 = 0, th3 = 0;
    for(let k = nComp; k < p; k++){ const l = eig.values[k]; th1 += l; th2 += l * l; th3 += l * l * l; }
    let qCrit95 = Infinity;
    if(th1 > 1e-12 && th2 > 1e-24){
      const h0 = 1 - (2 * th1 * th3) / (3 * th2 * th2);
      const ca = 1.6448536;
      const inside = ca * Math.sqrt(2 * th2 * h0 * h0) / th1 + 1 + th2 * h0 * (h0 - 1) / (th1 * th1);
      qCrit95 = th1 * Math.pow(Math.max(0.01, inside), 1 / (Math.abs(h0) < 0.05 ? 0.05 : h0));
    }

    const outliers = [];
    for(let i = 0; i < n; i++){
      if(hotellingT2[i] > t2Crit95 || qResidual[i] > qCrit95){
        outliers.push({ index: i, t2: hotellingT2[i], q: qResidual[i] });
      }
    }
    return {
      n, p, colNames, scaleType, nComp,
      means, sds,
      eigenvalues: eig.values,
      eigenvectors: eig.vectors,
      varPct, cumVarPct, brokenStickPct,
      scores, loadings,
      hotellingT2, qResidual, t2Crit95, t2Crit99, qCrit95,
      outliers
    };
  }

  /* ---- 2. MULTIPLE LINEAR REGRESSION, VIF, PRESS Q^2, COOK'S D & STEPWISE ---- */
  function fitOlsCore(y, Xmat, names, colSds, ySd){
    const n = y.length, k = names.length;
    if(n <= k + 1) throw new Error('Need more rows (n=' + n + ') than parameters (p+1=' + (k + 1) + ').');
    const D = Array.from({length: n}, (_, i) => [1].concat(Xmat[i]));
    const DT = transpose(D);
    const XtX = matMul(DT, D);
    const XtXinv = invertMatrix(XtX);
    if(!XtXinv) throw new Error('Predictor matrix is singular or perfectly collinear.');
    const Xty = new Array(k + 1).fill(0);
    for(let j = 0; j <= k; j++){
      let s = 0; for(let i = 0; i < n; i++) s += D[i][j] * y[i];
      Xty[j] = s;
    }
    const beta = XtXinv.map(row => dot(row, Xty));
    const yMean = meanArr(y);
    const yhat = new Array(n), resid = new Array(n), leverage = new Array(n);
    let sse = 0, sst = 0, press = 0, absErrSum = 0, dwNum = 0;
    for(let i = 0; i < n; i++){
      let yh = 0; for(let j = 0; j <= k; j++) yh += D[i][j] * beta[j];
      yhat[i] = yh;
      const e = y[i] - yh;
      resid[i] = e;
      sse += e * e;
      absErrSum += Math.abs(e);
      sst += (y[i] - yMean) * (y[i] - yMean);
      if(i > 0) dwNum += Math.pow(e - resid[i - 1], 2);
      // leverage h_ii = d_i' (X'X)^-1 d_i
      let h = 0;
      for(let a = 0; a <= k; a++){
        const t = dot(XtXinv[a], D[i]);
        h += D[i][a] * t;
      }
      leverage[i] = Math.min(0.9999, Math.max(0, h));
      const looE = e / Math.max(1e-6, 1 - leverage[i]);
      press += looE * looE;
    }
    const dof = n - k - 1;
    const mse = sse / dof;
    const rmse = Math.sqrt(mse);
    const mae = absErrSum / n;
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 0;
    const adjR2 = sst > 0 ? 1 - (sse / dof) / (sst / (n - 1)) : 0;
    const pressR2 = sst > 0 ? 1 - press / sst : 0;
    const fStat = k > 0 && mse > 0 ? ((sst - sse) / k) / mse : 0;
    const fP = k > 0 ? Math.max(0, 1 - fCdf(fStat, k, dof)) : 1;
    const durbinWatson = sse > 0 ? dwNum / sse : 2;
    const aic = n * Math.log(Math.max(1e-18, sse / n)) + 2 * (k + 2);
    const bic = n * Math.log(Math.max(1e-18, sse / n)) + Math.log(n) * (k + 2);

    // Exact VIF from inverse correlation matrix of predictors
    let vifs = new Array(k).fill(1);
    if(k >= 2){
      const xMeans = Array.from({length: k}, (_, j) => {
        let s = 0; for(let i = 0; i < n; i++) s += Xmat[i][j]; return s / n;
      });
      const xSds = Array.from({length: k}, (_, j) => {
        let s = 0; for(let i = 0; i < n; i++){ const d = Xmat[i][j] - xMeans[j]; s += d * d; }
        return Math.sqrt(s / (n - 1)) || 1;
      });
      const Rxx = Array.from({length: k}, () => new Array(k).fill(0));
      for(let a = 0; a < k; a++){
        for(let b = a; b < k; b++){
          let s = 0;
          for(let i = 0; i < n; i++) s += ((Xmat[i][a] - xMeans[a]) / xSds[a]) * ((Xmat[i][b] - xMeans[b]) / xSds[b]);
          Rxx[a][b] = Rxx[b][a] = s / (n - 1);
        }
      }
      const Rinv = invertMatrix(Rxx);
      if(Rinv) vifs = Rinv.map((r, j) => Math.max(1, r[j]));
    }

    const tCrit = tInv(0.975, dof);
    const terms = ['Intercept'].concat(names).map((nm, j) => {
      const b = beta[j];
      const se = Math.sqrt(Math.max(0, mse * XtXinv[j][j]));
      const t = se > 0 ? b / se : 0;
      const p = tPval2(t, dof);
      const betaStd = j === 0 ? NaN : (ySd > 0 ? b * colSds[j - 1] / ySd : 0);
      return {
        name: nm, beta: b, se, t, p,
        ciLo: b - tCrit * se, ciHi: b + tCrit * se,
        betaStd, vif: j === 0 ? NaN : vifs[j - 1]
      };
    });

    const cooksD = resid.map((e, i) => {
      const h = leverage[i];
      const omh = Math.max(1e-6, 1 - h);
      return (e * e / ((k + 1) * Math.max(1e-15, mse))) * (h / (omh * omh));
    });
    const studResid = resid.map((e, i) => e / (rmse * Math.sqrt(Math.max(1e-6, 1 - leverage[i]))));

    return {
      n, k, dof, xNames: names.slice(), beta, XtXinv, mse, rmse, mae, sse, sst, press,
      r2, adjR2, pressR2, fStat, fP, durbinWatson, aic, bic,
      terms, yhat, resid, leverage, cooksD, studResid, tCrit,
      cookThresh: 4 / n
    };
  }

  function mlrPro(y, Xrows, xNames, opts){
    opts = opts || {};
    const n = y.length, p = xNames.length;
    if(n < 4 || p < 1) throw new Error('Multiple regression needs at least 4 rows and 1 predictor.');
    const ym = meanArr(y);
    const ySd = Math.sqrt(y.reduce((s, v) => s + (v - ym) * (v - ym), 0) / (n - 1)) || 1;
    const colSds = Array.from({length: p}, (_, j) => {
      let m = 0; for(let i = 0; i < n; i++) m += Xrows[i][j]; m /= n;
      let ss = 0; for(let i = 0; i < n; i++) ss += (Xrows[i][j] - m) * (Xrows[i][j] - m);
      return Math.sqrt(ss / (n - 1)) || 1;
    });

    const subsetFit = idxs => {
      const subX = Xrows.map(r => idxs.map(j => r[j]));
      const subNames = idxs.map(j => xNames[j]);
      const subSds = idxs.map(j => colSds[j]);
      const mod = fitOlsCore(y, subX, subNames, subSds, ySd);
      mod.selectedIndices = idxs.slice();
      return mod;
    };

    const mode = opts.stepwise || 'none';
    if(mode === 'none' || p === 1) return subsetFit(Array.from({length: p}, (_, j) => j));

    const critKey = mode === 'bic' ? 'bic' : 'aic';
    if(mode === 'forward_aic' || mode === 'aic' || mode === 'forward'){
      let sel = [];
      let bestScore = n * Math.log(Math.max(1e-18, y.reduce((s, v) => s + (v - ym) * (v - ym), 0) / n)) + 4;
      while(sel.length < p && sel.length < n - 3){
        let bestIdx = -1, bestCandScore = bestScore;
        for(let j = 0; j < p; j++){
          if(sel.includes(j)) continue;
          try{
            const cand = subsetFit(sel.concat([j]));
            if(cand[critKey] < bestCandScore - 1e-6){ bestCandScore = cand[critKey]; bestIdx = j; }
          }catch(_){}
        }
        if(bestIdx < 0) break;
        sel.push(bestIdx);
        bestScore = bestCandScore;
      }
      if(!sel.length) sel = [0];
      return subsetFit(sel);
    }

    // Backward AIC or BIC elimination
    let sel = Array.from({length: p}, (_, j) => j);
    let cur = subsetFit(sel);
    while(sel.length > 1){
      let bestDrop = -1, bestCand = null;
      for(let pos = 0; pos < sel.length; pos++){
        const nextIdx = sel.filter((_, idx) => idx !== pos);
        try{
          const cand = subsetFit(nextIdx);
          if(cand[critKey] < cur[critKey] - 1e-6){
            if(!bestCand || cand[critKey] < bestCand[critKey]){ bestCand = cand; bestDrop = pos; }
          }
        }catch(_){}
      }
      if(bestDrop < 0) break;
      sel = sel.filter((_, idx) => idx !== bestDrop);
      cur = bestCand;
    }
    return cur;
  }

  function mlrPredict(mod, xVec){
    const d = [1].concat(xVec);
    const yhat = dot(mod.beta, d);
    let h0 = 0;
    for(let a = 0; a < d.length; a++) h0 += d[a] * dot(mod.XtXinv[a], d);
    const seFit = Math.sqrt(Math.max(0, mod.mse * h0));
    const sePred = Math.sqrt(Math.max(0, mod.mse * (1 + h0)));
    return {
      yhat, seFit, sePred,
      ciLo: yhat - mod.tCrit * seFit, ciHi: yhat + mod.tCrit * seFit,
      piLo: yhat - mod.tCrit * sePred, piHi: yhat + mod.tCrit * sePred
    };
  }

  /* ---- 3. HIERARCHICAL & K-MEANS CLUSTERING PRO ---- */
  function pairDistMatrix(X, metric){
    const n = X.length, p = X[0].length;
    const D = Array.from({length: n}, () => new Float64Array(n));
    let rowMeans = null, rowNorms = null;
    if(metric === 'correlation'){
      rowMeans = X.map(r => meanArr(r));
      rowNorms = X.map((r, i) => {
        let s = 0; for(let j = 0; j < p; j++){ const v = r[j] - rowMeans[i]; s += v * v; }
        return Math.sqrt(s) || 1;
      });
    }
    for(let i = 0; i < n; i++){
      for(let j = i + 1; j < n; j++){
        let d = 0;
        if(metric === 'manhattan'){
          for(let k = 0; k < p; k++) d += Math.abs(X[i][k] - X[j][k]);
        } else if(metric === 'sqeuclidean'){
          for(let k = 0; k < p; k++){ const diff = X[i][k] - X[j][k]; d += diff * diff; }
        } else if(metric === 'correlation'){
          let num = 0;
          for(let k = 0; k < p; k++) num += (X[i][k] - rowMeans[i]) * (X[j][k] - rowMeans[j]);
          d = 1 - Math.max(-1, Math.min(1, num / (rowNorms[i] * rowNorms[j])));
        } else {
          for(let k = 0; k < p; k++){ const diff = X[i][k] - X[j][k]; d += diff * diff; }
          d = Math.sqrt(d);
        }
        D[i][j] = D[j][i] = d;
      }
    }
    return D;
  }

  function hclustPro(X, opts){
    opts = opts || {};
    const n = X.length;
    if(n < 3) throw new Error('Hierarchical clustering needs at least 3 rows.');
    const metric = opts.metric || 'euclidean';
    const linkage = opts.linkage || 'ward';
    const rawD = pairDistMatrix(X, metric);
    // For Ward's method use Euclidean D (if sqeuclidean chosen, store sqrt internally for Lance-Williams OR work cleanly on D^2)
    const euclidD = metric === 'sqeuclidean' ? pairDistMatrix(X, 'euclidean') : rawD; const wardSrc = (linkage === 'ward' && metric === 'sqeuclidean') ? euclidD : rawD; const D = Array.from({length: n}, (_, i) => Array.from(wardSrc[i]));
    const nodes = Array.from({length: n}, (_, i) => ({ id: i, leaf: true, size: 1, height: 0, left: null, right: null }));
    const active = Array.from({length: n}, (_, i) => i);
    const merges = [];
    const coph = Array.from({length: n}, () => new Float64Array(n));
    const leafSets = Array.from({length: n}, (_, i) => [i]);

    for(let step = 0; step < n - 1; step++){
      let bi = 0, bj = 1, best = Infinity;
      for(let a = 0; a < active.length; a++){
        const ia = active[a];
        for(let b = a + 1; b < active.length; b++){
          const ib = active[b];
          if(D[ia][ib] < best){ best = D[ia][ib]; bi = a; bj = b; }
        }
      }
      const idA = active[bi], idB = active[bj];
      const nA = nodes[idA].size, nB = nodes[idB].size, nNew = nA + nB;
      const newId = nodes.length;
      const height = best;
      nodes.push({ id: newId, leaf: false, size: nNew, height, left: nodes[idA], right: nodes[idB] });
      merges.push({ idA, idB, newId, height, size: nNew });

      const leavesA = leafSets[idA], leavesB = leafSets[idB];
      for(const la of leavesA) for(const lb of leavesB){ coph[la][lb] = coph[lb][la] = height; }
      leafSets.push(leavesA.concat(leavesB));

      // Resize D with new row/col using Lance-Williams recurrence
      D.push(new Array(newId + 1).fill(0));
      for(let r = 0; r < newId; r++) D[r].push(0);

      for(let a = 0; a < active.length; a++){
        if(a === bi || a === bj) continue;
        const idC = active[a], nC = nodes[idC].size;
        const dAC = D[idA][idC], dBC = D[idB][idC], dAB = D[idA][idB];
        let dNew = 0;
        if(linkage === 'single') dNew = Math.min(dAC, dBC);
        else if(linkage === 'complete') dNew = Math.max(dAC, dBC);
        else if(linkage === 'average') dNew = (nA * dAC + nB * dBC) / nNew;
        else { // Ward D2 Lance-Williams
          const tot = nA + nB + nC;
          const sq = ((nA + nC) * dAC * dAC + (nB + nC) * dBC * dBC - nC * dAB * dAB) / tot;
          dNew = Math.sqrt(Math.max(0, sq));
        }
        D[newId][idC] = D[idC][newId] = dNew;
      }

      // Remove bj first (higher index) then bi, push newId
      const hi = Math.max(bi, bj), lo = Math.min(bi, bj);
      active.splice(hi, 1);
      active.splice(lo, 1);
      active.push(newId);
    }

    const root = nodes[nodes.length - 1];
    const leafOrder = [];
    (function walk(nd){
      if(nd.leaf){ leafOrder.push(nd.id); return; }
      walk(nd.left); walk(nd.right);
    })(root);

    // Cophenetic correlation r_coph
    const dVec = [], cVec = [];
    for(let i = 0; i < n; i++){
      for(let j = i + 1; j < n; j++){
        dVec.push(wardSrc[i][j]); cVec.push(coph[i][j]);
      }
    }
    const dm = meanArr(dVec), cm = meanArr(cVec);
    let num = 0, sdd = 0, sdc = 0;
    for(let i = 0; i < dVec.length; i++){
      const da = dVec[i] - dm, ca = cVec[i] - cm;
      num += da * ca; sdd += da * da; sdc += ca * ca;
    }
    const copheneticR = (sdd > 0 && sdc > 0) ? num / Math.sqrt(sdd * sdc) : 1;

    function cutTree(k){
      const kk = Math.max(1, Math.min(n, k));
      const labels = new Array(n).fill(0);
      // Split highest kk-1 merges
      let groups = [root];
      while(groups.length < kk){
        let bestIdx = -1, bestH = -1;
        for(let i = 0; i < groups.length; i++){
          if(!groups[i].leaf && groups[i].height >= bestH){ bestH = groups[i].height; bestIdx = i; }
        }
        if(bestIdx < 0) break;
        const g = groups.splice(bestIdx, 1)[0];
        groups.push(g.left, g.right);
      }
      // Order groups by first appearance in leafOrder
      const posMap = new Array(n); leafOrder.forEach((lf, idx) => { posMap[lf] = idx; });
      const getMinPos = nd => {
        if(nd.leaf) return posMap[nd.id];
        return Math.min(getMinPos(nd.left), getMinPos(nd.right));
      };
      groups.sort((a, b) => getMinPos(a) - getMinPos(b));
      groups.forEach((g, cid) => {
        (function mark(nd){
          if(nd.leaf){ labels[nd.id] = cid; return; }
          mark(nd.left); mark(nd.right);
        })(g);
      });
      return labels;
    }

    return { n, root, merges, leafOrder, copheneticR, rawD, euclidD, cutTree };
  }

  /* Deterministic-seed PRNG + K-Means++ with Silhouette & Elbow Sweep */
  function kmeansRunSingle(X, k, restarts, seedVal){
    const n = X.length, p = X[0].length;
    let rng = (seedVal || 1234567) >>> 0;
    const rand = () => { rng = (1664525 * rng + 1013904223) >>> 0; return rng / 4294967296; };

    let bestWcss = Infinity, bestAssign = new Array(n).fill(0), bestCentroids = null;
    for(let rep = 0; rep < (restarts || 12); rep++){
      const centroids = [];
      const first = Math.floor(rand() * n);
      centroids.push(X[first].slice());
      const minD2 = new Array(n).fill(Infinity);
      while(centroids.length < k){
        const cLast = centroids[centroids.length - 1];
        let sumD2 = 0;
        for(let i = 0; i < n; i++){
          let d2 = 0; for(let j = 0; j < p; j++){ const d = X[i][j] - cLast[j]; d2 += d * d; }
          if(d2 < minD2[i]) minD2[i] = d2;
          sumD2 += minD2[i];
        }
        if(sumD2 <= 0){ centroids.push(X[centroids.length % n].slice()); continue; }
        let target = rand() * sumD2, chosen = n - 1;
        for(let i = 0; i < n; i++){ target -= minD2[i]; if(target <= 0){ chosen = i; break; } }
        centroids.push(X[chosen].slice());
      }

      const assign = new Array(n).fill(-1);
      for(let iter = 0; iter < 60; iter++){
        let changed = false;
        for(let i = 0; i < n; i++){
          let bc = 0, bd = Infinity;
          for(let c = 0; c < k; c++){
            let d2 = 0; for(let j = 0; j < p; j++){ const d = X[i][j] - centroids[c][j]; d2 += d * d; }
            if(d2 < bd){ bd = d2; bc = c; }
          }
          if(assign[i] !== bc){ assign[i] = bc; changed = true; }
        }
        if(!changed) break;
        const sums = Array.from({length: k}, () => new Array(p).fill(0));
        const cnts = new Array(k).fill(0);
        for(let i = 0; i < n; i++){
          const c = assign[i]; cnts[c]++;
          for(let j = 0; j < p; j++) sums[c][j] += X[i][j];
        }
        for(let c = 0; c < k; c++){
          if(cnts[c] > 0) for(let j = 0; j < p; j++) centroids[c][j] = sums[c][j] / cnts[c];
        }
      }
      let wcss = 0;
      for(let i = 0; i < n; i++){
        const c = centroids[assign[i]];
        for(let j = 0; j < p; j++){ const d = X[i][j] - c[j]; wcss += d * d; }
      }
      if(wcss < bestWcss){
        bestWcss = wcss;
        bestAssign = assign.slice();
        bestCentroids = centroids.map(r => r.slice());
      }
    }
    return { k, wcss: bestWcss, labels: bestAssign, centroids: bestCentroids };
  }

  function silhouetteScores(rawD, labels){
    const n = rawD.length;
    const clusters = {};
    for(let i = 0; i < n; i++){
      const c = labels[i];
      if(!clusters[c]) clusters[c] = [];
      clusters[c].push(i);
    }
    const keys = Object.keys(clusters);
    if(keys.length < 2) return { scores: new Array(n).fill(0), meanSil: 0 };
    const sil = new Array(n).fill(0);
    for(let i = 0; i < n; i++){
      const myC = labels[i], myList = clusters[myC];
      if(myList.length <= 1){ sil[i] = 0; continue; }
      let a = 0;
      for(const j of myList) if(j !== i) a += rawD[i][j];
      a /= (myList.length - 1);
      let b = Infinity;
      for(const kc of keys){
        if(Number(kc) === myC) continue;
        const lst = clusters[kc];
        let s = 0; for(const j of lst) s += rawD[i][j];
        const meanO = s / lst.length;
        if(meanO < b) b = meanO;
      }
      const mx = Math.max(a, b);
      sil[i] = mx > 0 ? (b - a) / mx : 0;
    }
    return { scores: sil, meanSil: meanArr(sil) };
  }

  function clusterPro(rawRows, opts){
    opts = opts || {};
    const n = rawRows.length, p = rawRows[0].length;
    const standardize = opts.standardize !== false;
    let X = rawRows.map(r => r.slice());
    if(standardize){
      for(let j = 0; j < p; j++){
        let s = 0; for(let i = 0; i < n; i++) s += X[i][j];
        const m = s / n;
        let ss = 0; for(let i = 0; i < n; i++) ss += (X[i][j] - m) * (X[i][j] - m);
        const sd = Math.sqrt(ss / (n - 1)) || 1;
        for(let i = 0; i < n; i++) X[i][j] = (X[i][j] - m) / sd;
      }
    }
    const hc = hclustPro(X, { metric: opts.metric || 'euclidean', linkage: opts.linkage || 'ward' });
    const kMax = Math.min(Math.max(2, opts.kMax || 6), n - 1);
    const sweep = [];
    let optK = 2, bestSil = -2;
    for(let k = 2; k <= kMax; k++){
      const km = kmeansRunSingle(X, k, 15, 2026 + k * 37);
      const lblK = opts.method === 'hc' ? hc.cutTree(k) : km.labels; const sInfo = silhouetteScores(hc.euclidD || hc.rawD, lblK);
      sweep.push({ k, wcss: km.wcss, meanSil: sInfo.meanSil });
      if(sInfo.meanSil > bestSil){ bestSil = sInfo.meanSil; optK = k; }
    }
    const chosenK = opts.k ? Math.max(2, Math.min(n - 1, opts.k)) : optK;
    const kmFinal = kmeansRunSingle(X, chosenK, 20, 777 + chosenK * 13);
    const hcLabels = hc.cutTree(chosenK);
    const activeLabels = opts.method === 'kmeans' ? kmFinal.labels : hcLabels;
    const silObj = silhouetteScores(hc.euclidD || hc.rawD, activeLabels);
    return {
      n, p, standardize, X,
      hc,
      kmeans: kmFinal,
      hcLabels,
      activeLabels,
      silhouette: silObj.scores,
      meanSilhouette: silObj.meanSil,
      sweep,
      optimalK: optK,
      chosenK
    };
  }

  /* ---- 4. CORRELATION MATRIX (PEARSON / SPEARMAN / PARTIAL) & LDA ---- */
  function averageRanks(arr){
    const n = arr.length;
    const idx = Array.from({length: n}, (_, i) => i).sort((a, b) => arr[a] - arr[b]);
    const r = new Array(n);
    for(let i = 0; i < n; ){
      let j = i;
      while(j + 1 < n && arr[idx[j + 1]] === arr[idx[i]]) j++;
      const avg = 0.5 * (i + j) + 1;
      for(let k = i; k <= j; k++) r[idx[k]] = avg;
      i = j + 1;
    }
    return r;
  }

  function corrMatrixPro(rawRows, colNames, opts){
    opts = opts || {};
    const n = rawRows.length, p = colNames.length;
    if(n < 3 || p < 2) throw new Error('Correlation matrix needs at least 3 rows and 2 columns.');
    const mode = opts.mode || 'pearson';
    const dataCols = Array.from({length: p}, (_, j) => rawRows.map(r => r[j]));
    const procCols = mode === 'spearman' ? dataCols.map(c => averageRanks(c)) : dataCols;
    const R = Array.from({length: p}, () => new Array(p).fill(1));
    const P = Array.from({length: p}, () => new Array(p).fill(0));
    const means = procCols.map(c => meanArr(c));
    const sds = procCols.map((c, j) => {
      let s = 0; for(let i = 0; i < n; i++){ const d = c[i] - means[j]; s += d * d; }
      return Math.sqrt(s) || 1;
    });
    for(let a = 0; a < p; a++){
      for(let b = a + 1; b < p; b++){
        let s = 0;
        for(let i = 0; i < n; i++) s += (procCols[a][i] - means[a]) * (procCols[b][i] - means[b]);
        const r = Math.max(-1, Math.min(1, s / (sds[a] * sds[b])));
        R[a][b] = R[b][a] = r;
        const dof = n - 2;
        const t = Math.abs(r) >= 1 - 1e-12 ? 1e6 : r * Math.sqrt(dof / Math.max(1e-12, 1 - r * r));
        P[a][b] = P[b][a] = tPval2(t, dof);
      }
    }
    if(mode === 'partial'){
      const Rreg = R.map((row, i) => row.map((v, j) => v + (i === j ? 1e-11 : 0)));
      const Prec = invertMatrix(Rreg);
      if(!Prec) throw new Error('Partial correlation precision matrix is singular.');
      const partialR = Array.from({length: p}, () => new Array(p).fill(1));
      const partialP = Array.from({length: p}, () => new Array(p).fill(0));
      const dof = Math.max(1, n - p);
      for(let a = 0; a < p; a++){
        for(let b = a + 1; b < p; b++){
          const pr = Math.max(-1, Math.min(1, -Prec[a][b] / Math.sqrt(Math.max(1e-18, Prec[a][a] * Prec[b][b]))));
          partialR[a][b] = partialR[b][a] = pr;
          const t = Math.abs(pr) >= 1 - 1e-12 ? 1e6 : pr * Math.sqrt(dof / Math.max(1e-12, 1 - pr * pr));
          partialP[a][b] = partialP[b][a] = tPval2(t, dof);
        }
      }
      return { n, p, colNames, mode, R: partialR, P: partialP, rawPearsonR: R };
    }
    return { n, p, colNames, mode, R, P };
  }

  function fitLdaCore(X, gIdx, G, p){
    const n = X.length;
    const grand = new Array(p).fill(0);
    const counts = new Array(G).fill(0);
    const gMeans = Array.from({length: G}, () => new Array(p).fill(0));
    for(let i = 0; i < n; i++){
      const g = gIdx[i]; counts[g]++;
      for(let j = 0; j < p; j++){ grand[j] += X[i][j]; gMeans[g][j] += X[i][j]; }
    }
    for(let j = 0; j < p; j++) grand[j] /= n;
    for(let g = 0; g < G; g++) if(counts[g] > 0) for(let j = 0; j < p; j++) gMeans[g][j] /= counts[g];

    const W = Array.from({length: p}, () => new Array(p).fill(0));
    const B = Array.from({length: p}, () => new Array(p).fill(0));
    for(let i = 0; i < n; i++){
      const g = gIdx[i], m = gMeans[g];
      for(let a = 0; a < p; a++){
        const da = X[i][a] - m[a];
        for(let b = a; b < p; b++){
          const v = da * (X[i][b] - m[b]);
          W[a][b] += v; if(b !== a) W[b][a] += v;
        }
      }
    }
    const dofW = Math.max(1, n - G);
    let trW = 0;
    for(let a = 0; a < p; a++){
      for(let b = 0; b < p; b++) W[a][b] /= dofW;
      trW += W[a][a];
    }
    const ridge = Math.max(1e-7, 1e-4 * (trW / p || 1));
    for(let a = 0; a < p; a++) W[a][a] += ridge;

    for(let g = 0; g < G; g++){
      if(!counts[g]) continue;
      for(let a = 0; a < p; a++){
        const da = gMeans[g][a] - grand[a];
        for(let b = a; b < p; b++){
          const v = counts[g] * da * (gMeans[g][b] - grand[b]);
          B[a][b] += v; if(b !== a) B[b][a] += v;
        }
      }
    }
    const Winv = invertMatrix(W);
    return { grand, counts, gMeans, W, B, Winv };
  }

  function predictLdaPoint(core, G, xRow){
    let bestG = 0, bestScore = -Infinity;
    const totalN = core.counts.reduce((a, b) => a + b, 0) || 1;
    for(let g = 0; g < G; g++){
      if(!core.counts[g]) continue;
      const m = core.gMeans[g];
      const wInvM = core.Winv.map(r => dot(r, m));
      const d2 = dot(xRow, wInvM) - 0.5 * dot(m, wInvM) + Math.log(core.counts[g] / totalN);
      if(d2 > bestScore){ bestScore = d2; bestG = g; }
    }
    return bestG;
  }

  function ldaPro(rawRows, groupStrs, colNames){
    const n = rawRows.length, p = colNames.length;
    if(n < 4 || p < 1) throw new Error('LDA needs at least 4 rows and 1 predictor.');
    const groupNames = Array.from(new Set(groupStrs));
    const G = groupNames.length;
    if(G < 2) throw new Error('LDA needs at least 2 distinct groups.');
    const gMap = new Map(groupNames.map((nm, idx) => [nm, idx]));
    const gIdx = groupStrs.map(s => gMap.get(s));
    const core = fitLdaCore(rawRows, gIdx, G, p);
    if(!core.Winv) throw new Error('Within-class covariance is singular.');

    // Whitened eigendecomposition: W^(-1/2) B W^(-1/2)
    const wEig = jacobiEigenSym(core.W);
    const Wmh = Array.from({length: p}, () => new Array(p).fill(0));
    for(let a = 0; a < p; a++){
      for(let b = 0; b < p; b++){
        let s = 0;
        for(let k = 0; k < p; k++){
          const invSqrt = 1 / Math.sqrt(Math.max(1e-9, wEig.values[k]));
          s += wEig.vectors[a][k] * invSqrt * wEig.vectors[b][k];
        }
        Wmh[a][b] = s;
      }
    }
    const Msym = matMul(matMul(Wmh, core.B), Wmh);
    const bEig = jacobiEigenSym(Msym);
    const axesRaw = matMul(Wmh, bEig.vectors);
    const nAxes = Math.min(p, G - 1);
    const eigSum = bEig.values.slice(0, nAxes).reduce((a, b) => a + b, 0) || 1;
    const ldVarPct = bEig.values.slice(0, nAxes).map(v => 100 * v / eigSum);

    const ldScores = rawRows.map(r => {
      const centered = r.map((v, j) => v - core.grand[j]);
      return Array.from({length: nAxes}, (_, k) => {
        let s = 0; for(let j = 0; j < p; j++) s += centered[j] * axesRaw[j][k];
        return s;
      });
    });

    // Training accuracy & Leave-One-Out CV
    const predTrain = rawRows.map(r => predictLdaPoint(core, G, r));
    let trainCorrect = 0, looCorrect = 0;
    const confLoo = Array.from({length: G}, () => new Array(G).fill(0));
    for(let i = 0; i < n; i++){
      if(predTrain[i] === gIdx[i]) trainCorrect++;
      const subX = [], subG = [];
      for(let r = 0; r < n; r++){ if(r !== i){ subX.push(rawRows[r]); subG.push(gIdx[r]); } }
      const looCore = fitLdaCore(subX, subG, G, p);
      const pLoo = looCore.Winv ? predictLdaPoint(looCore, G, rawRows[i]) : predTrain[i];
      confLoo[gIdx[i]][pLoo]++;
      if(pLoo === gIdx[i]) looCorrect++;
    }

    return {
      n, p, G, groupNames, colNames, gIdx,
      nAxes, eigValues: bEig.values.slice(0, nAxes), ldVarPct,
      axes: axesRaw, ldScores,
      trainAcc: trainCorrect / n,
      looAcc: looCorrect / n,
      confLoo, predTrain
    };
  }

  /* ---- Sheet Column Extraction Helper ---- */
  function extractMatrixFromIndices(indices, groupIdx, labelIdx){
    const cols = window.columns || [];
    const nRows = window.numRows || (cols[0] ? cols[0].values.length : 0);
    const names = indices.map(i => cols[i].longName || cols[i].name);
    const rows = [], groups = [], labels = [], rowOrigIdx = [];
    for(let r = 0; r < nRows; r++){
      const vals = [];
      let valid = true;
      for(const ci of indices){
        const v = parseFloat(cols[ci].values[r]);
        if(!Number.isFinite(v)){ valid = false; break; }
        vals.push(v);
      }
      if(!valid) continue;
      rows.push(vals);
      groups.push(groupIdx >= 0 && cols[groupIdx] ? (String(cols[groupIdx].values[r] ?? '').trim() || 'G1') : 'All');
      labels.push(labelIdx >= 0 && cols[labelIdx] ? (String(cols[labelIdx].values[r] ?? '').trim() || ('#' + (r + 1))) : ('#' + (r + 1)));
      rowOrigIdx.push(r);
    }
    return { rows, names, groups, labels, rowOrigIdx };
  }

  /* ---- SVG Visualizers ---- */
  function mvPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', dim: '#94a3b8', frame: '#475569', grid: '#283242', blue: '#60a5fa', red: '#f87171', teal: '#2dd4bf', warn: '#fbbf24', loadTxt: '#fca5a5' }
      : { bg: '#ffffff', ink: '#334155', dim: '#475569', frame: '#334155', grid: '#e2e8f0', blue: '#2563eb', red: '#dc2626', teal: '#0f766e', warn: '#f59e0b', loadTxt: '#991b1b' };
  }
  function buildBoxSvg(w, h, inner){
    const p = mvPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>' + inner + '</svg>';
  }

  function renderPcaBiplotSvg(res, groups, viewMode){
    const mp = mvPal(), W = 450, H = 250, pad = { l: 44, r: 18, t: 22, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '';

    if(viewMode === 'scree'){
      const m = Math.min(res.p, 10);
      const barW = Math.max(12, Math.min(34, (pw / m) * 0.56));
      const xAt = i => pad.l + (i + 0.5) * (pw / m);
      const yAt = v => pad.t + ph * (1 - Math.max(0, Math.min(100, v)) / 100);
      out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.frame+'"/>';
      out += '<line x1="'+pad.l+'" y1="'+pad.t+'" x2="'+pad.l+'" y2="'+(pad.t+ph)+'" stroke="'+mp.frame+'"/>';
      for(let g = 0; g <= 100; g += 25){
        const yg = yAt(g);
        out += '<line x1="'+pad.l+'" y1="'+yg.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+yg.toFixed(1)+'" stroke="'+mp.grid+'" stroke-dasharray="3,2"/>';
        out += '<text x="'+(pad.l-5)+'" y="'+(yg+3).toFixed(1)+'" font-size="9.5" text-anchor="end" fill="'+mp.dim+'">'+g+'%</text>';
      }
      let cumPts = '', bsPts = '';
      for(let i = 0; i < m; i++){
        const xc = xAt(i), yv = yAt(res.varPct[i]);
        out += '<rect x="'+(xc - barW/2).toFixed(1)+'" y="'+yv.toFixed(1)+'" width="'+barW.toFixed(1)+'" height="'+(pad.t + ph - yv).toFixed(1)+'" fill="'+mp.blue+'" opacity="0.82"/>';
        out += '<text x="'+xc.toFixed(1)+'" y="'+(pad.t+ph+13)+'" font-size="9.5" text-anchor="middle" fill="'+mp.ink+'">PC'+(i+1)+'</text>';
        cumPts += (i ? ' ' : '') + xc.toFixed(1) + ',' + yAt(res.cumVarPct[i]).toFixed(1);
        bsPts += (i ? ' ' : '') + xc.toFixed(1) + ',' + yAt(res.brokenStickPct[i]).toFixed(1);
      }
      out += '<polyline fill="none" stroke="'+mp.red+'" stroke-width="2" points="'+cumPts+'"/>';
      out += '<polyline fill="none" stroke="'+mp.teal+'" stroke-width="1.5" stroke-dasharray="4,3" points="'+bsPts+'"/>';
      out += '<text x="'+(pad.l+6)+'" y="'+(pad.t+10)+'" font-size="9.5" fill="'+mp.red+'">Red: Cumul % Var</text>';
      out += '<text x="'+(pad.l+115)+'" y="'+(pad.t+10)+'" font-size="9.5" fill="'+mp.teal+'">Teal: Broken-Stick</text>';
      return buildBoxSvg(W, H, out);
    }

    if(viewMode === 't2q'){
      const tMax = Math.max(res.t2Crit99 * 1.15, __psMax(res.hotellingT2) * 1.1, 1);
      const qMax = Math.max((Number.isFinite(res.qCrit95) ? res.qCrit95 : 1) * 1.3, __psMax(res.qResidual) * 1.1, 0.05);
      const px = v => pad.l + (v / tMax) * pw;
      const py = v => pad.t + ph * (1 - v / qMax);
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
      const x95 = px(res.t2Crit95), x99 = px(res.t2Crit99);
      out += '<line x1="'+x95.toFixed(1)+'" y1="'+pad.t+'" x2="'+x95.toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.warn+'" stroke-dasharray="4,3"/>';
      if(x99 <= pad.l + pw) out += '<line x1="'+x99.toFixed(1)+'" y1="'+pad.t+'" x2="'+x99.toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.red+'" stroke-dasharray="4,3"/>';
      if(Number.isFinite(res.qCrit95)){
        const yq = py(res.qCrit95);
        out += '<line x1="'+pad.l+'" y1="'+yq.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+yq.toFixed(1)+'" stroke="'+mp.teal+'" stroke-dasharray="4,3"/>';
      }
      for(let i = 0; i < res.n; i++){
        const xi = px(res.hotellingT2[i]), yi = py(res.qResidual[i]);
        const isOut = res.hotellingT2[i] > res.t2Crit95 || res.qResidual[i] > res.qCrit95;
        out += '<circle cx="'+xi.toFixed(1)+'" cy="'+yi.toFixed(1)+'" r="'+(isOut?4.2:3)+'" fill="'+(isOut?mp.red:mp.blue)+'" opacity="0.85"/>';
        if(isOut) out += '<text x="'+(xi+5).toFixed(1)+'" y="'+(yi+3).toFixed(1)+'" font-size="8.5" fill="'+mp.loadTxt+'">#'+(i+1)+'</text>';
      }
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">Hotelling T\u00b2 (95% / 99% bounds)</text>';
      out += '<text x="12" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 12 '+(pad.t+ph/2)+')">Q-Residual (SPE)</text>';
      return buildBoxSvg(W, H, out);
    }

    // Default: 2D Biplot (Scores + Scaled Loadings)
    const sx = res.scores.map(r => r[0]), sy = res.scores.map(r => res.p > 1 ? r[1] : 0);
    const lx = res.loadings.map(r => r[0]), ly = res.loadings.map(r => res.p > 1 ? r[1] : 0);
    const maxS = Math.max(1e-6, __psMax(sx.map(Math.abs)), __psMax(sy.map(Math.abs))) * 1.18;
    const maxL = Math.max(1e-6, __psMax(lx.map(Math.abs)), __psMax(ly.map(Math.abs)));
    const loadScale = (maxS * 0.78) / maxL;
    const px = v => pad.l + ((v + maxS) / (2 * maxS)) * pw;
    const py = v => pad.t + ph * (1 - (v + maxS) / (2 * maxS));
    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
    out += '<line x1="'+px(0).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(0).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.grid+'" stroke-dasharray="3,2"/>';
    out += '<line x1="'+pad.l+'" y1="'+py(0).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(0).toFixed(1)+'" stroke="'+mp.grid+'" stroke-dasharray="3,2"/>';
    const uniqG = Array.from(new Set(groups));
    for(let i = 0; i < res.n; i++){
      const gi = Math.max(0, uniqG.indexOf(groups[i]));
      out += '<circle cx="'+px(sx[i]).toFixed(1)+'" cy="'+py(sy[i]).toFixed(1)+'" r="3.4" fill="'+PAL[gi % PAL.length]+'" opacity="0.82"/>';
    }
    const cx0 = px(0), cy0 = py(0);
    for(let j = 0; j < res.p; j++){
      const ex = px(lx[j] * loadScale), ey = py(ly[j] * loadScale);
      out += '<line x1="'+cx0.toFixed(1)+'" y1="'+cy0.toFixed(1)+'" x2="'+ex.toFixed(1)+'" y2="'+ey.toFixed(1)+'" stroke="'+mp.red+'" stroke-width="1.4"/>';
      out += '<text x="'+(ex + (ex >= cx0 ? 4 : -4)).toFixed(1)+'" y="'+(ey - 2).toFixed(1)+'" font-size="9" font-weight="600" text-anchor="'+(ex >= cx0 ? 'start' : 'end')+'" fill="'+mp.loadTxt+'">'+esc(res.colNames[j].slice(0,12))+'</text>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">PC1 ('+res.varPct[0].toFixed(1)+'%)</text>';
    out += '<text x="12" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 12 '+(pad.t+ph/2)+')">PC2 ('+(res.varPct[1] ? res.varPct[1].toFixed(1) : '0')+'%)</text>';
    return buildBoxSvg(W, H, out);
  }

  function renderMlrDiagSvg(y, mod, viewMode){
    const mp = mvPal(), W = 450, H = 250, pad = { l: 46, r: 18, t: 20, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '';
    if(viewMode === 'cooks'){
      const maxC = Math.max(mod.cookThresh * 2, __psMax(mod.cooksD), 0.05);
      const px = i => pad.l + ((i + 0.5) / mod.n) * pw;
      const py = v => pad.t + ph * (1 - v / maxC);
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
      const yt = py(mod.cookThresh);
      out += '<line x1="'+pad.l+'" y1="'+yt.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+yt.toFixed(1)+'" stroke="'+mp.red+'" stroke-dasharray="4,3"/>';
      for(let i = 0; i < mod.n; i++){
        const xi = px(i), yi = py(mod.cooksD[i]), hi = mod.cooksD[i] > mod.cookThresh;
        out += '<line x1="'+xi.toFixed(1)+'" y1="'+(pad.t+ph)+'" x2="'+xi.toFixed(1)+'" y2="'+yi.toFixed(1)+'" stroke="'+(hi?mp.red:mp.blue)+'" stroke-width="2"/>';
        out += '<circle cx="'+xi.toFixed(1)+'" cy="'+yi.toFixed(1)+'" r="2.8" fill="'+(hi?mp.red:mp.blue)+'"/>';
      }
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">Observation (4/n = '+mod.cookThresh.toFixed(3)+')</text>';
      out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Cook\'s D</text>';
      return buildBoxSvg(W, H, out);
    }
    if(viewMode === 'resid'){
      const xLo = __psMin(mod.yhat), xHi = __psMax(mod.yhat);
      const xr = Math.max(1e-9, xHi - xLo);
      const rMax = Math.max(1e-6, __psMax(mod.resid.map(Math.abs))) * 1.15;
      const px = v => pad.l + ((v - xLo) / xr) * pw;
      const py = v => pad.t + ph * (1 - (v + rMax) / (2 * rMax));
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
      out += '<line x1="'+pad.l+'" y1="'+py(0).toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+py(0).toFixed(1)+'" stroke="'+mp.red+'" stroke-dasharray="4,3"/>';
      for(let i = 0; i < mod.n; i++){
        out += '<circle cx="'+px(mod.yhat[i]).toFixed(1)+'" cy="'+py(mod.resid[i]).toFixed(1)+'" r="3.2" fill="'+mp.teal+'" opacity="0.82"/>';
      }
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">Fitted Values</text>';
      out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Residuals</text>';
      return buildBoxSvg(W, H, out);
    }
    // Predicted vs Observed
    const lo = Math.min(__psMin(y), __psMin(mod.yhat)), hi = Math.max(__psMax(y), __psMax(mod.yhat));
    const sp = Math.max(1e-9, hi - lo);
    const px = v => pad.l + ((v - lo) / sp) * pw;
    const py = v => pad.t + ph * (1 - (v - lo) / sp);
    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+pad.t+'" stroke="'+mp.red+'" stroke-dasharray="4,3"/>';
    for(let i = 0; i < mod.n; i++){
      out += '<circle cx="'+px(y[i]).toFixed(1)+'" cy="'+py(mod.yhat[i]).toFixed(1)+'" r="3.3" fill="'+mp.blue+'" opacity="0.82"/>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">Observed Y (R\u00b2='+mod.r2.toFixed(3)+', Q\u00b2='+mod.pressR2.toFixed(3)+')</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Predicted Y</text>';
    return buildBoxSvg(W, H, out);
  }

  function renderClusterSvg(res, rowLabels, viewMode){
    const mp = mvPal(), W = 450, H = 250, pad = { l: 42, r: 16, t: 18, b: 32 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '';

    if(viewMode === 'silhouette'){
      const items = res.silhouette.map((s, i) => ({ s, c: res.activeLabels[i] })).sort((a, b) => a.c - b.c || b.s - a.s);
      const bh = Math.max(1.5, ph / items.length);
      const px = v => pad.l + ((Math.max(-0.5, Math.min(1, v)) + 0.5) / 1.5) * pw;
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
      out += '<line x1="'+px(0).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(0).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.dim+'"/>';
      const xm = px(res.meanSilhouette);
      out += '<line x1="'+xm.toFixed(1)+'" y1="'+pad.t+'" x2="'+xm.toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.red+'" stroke-dasharray="4,3"/>';
      items.forEach((it, idx) => {
        const y0 = pad.t + idx * bh;
        const x0 = px(0), x1 = px(it.s);
        out += '<rect x="'+Math.min(x0, x1).toFixed(1)+'" y="'+y0.toFixed(1)+'" width="'+Math.max(1, Math.abs(x1 - x0)).toFixed(1)+'" height="'+Math.max(1, bh - 0.6).toFixed(1)+'" fill="'+PAL[it.c % PAL.length]+'"/>';
      });
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">Silhouette Width (mean = '+res.meanSilhouette.toFixed(3)+')</text>';
      return buildBoxSvg(W, H, out);
    }

    if(viewMode === 'elbow'){
      const sw = res.sweep;
      const wMax = Math.max(__psMax(sw.map(r => r.wcss)), 1);
      const px = i => pad.l + (sw.length > 1 ? (i / (sw.length - 1)) * pw : pw / 2);
      const pyW = v => pad.t + ph * (1 - v / wMax);
      const pyS = v => pad.t + ph * (1 - Math.max(0, v));
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
      let ptsW = '', ptsS = '';
      sw.forEach((r, i) => {
        const x = px(i);
        ptsW += (i ? ' ' : '') + x.toFixed(1) + ',' + pyW(r.wcss).toFixed(1);
        ptsS += (i ? ' ' : '') + x.toFixed(1) + ',' + pyS(r.meanSil).toFixed(1);
        out += '<text x="'+x.toFixed(1)+'" y="'+(pad.t+ph+13)+'" font-size="9.5" text-anchor="middle" fill="'+mp.ink+'">k='+r.k+'</text>';
      });
      out += '<polyline fill="none" stroke="'+mp.blue+'" stroke-width="2" points="'+ptsW+'"/>';
      out += '<polyline fill="none" stroke="'+mp.teal+'" stroke-width="2" stroke-dasharray="4,2" points="'+ptsS+'"/>';
      out += '<text x="'+(pad.l+8)+'" y="'+(pad.t+12)+'" font-size="9.5" fill="'+mp.blue+'">Blue: WCSS (Elbow)</text>';
      out += '<text x="'+(pad.l+135)+'" y="'+(pad.t+12)+'" font-size="9.5" fill="'+mp.teal+'">Teal: Silhouette (opt k='+res.optimalK+')</text>';
      return buildBoxSvg(W, H, out);
    }

    // Default: Dendrogram using hc.root & leafOrder
    const ord = res.hc.leafOrder;
    const xPos = new Map();
    ord.forEach((lf, i) => xPos.set(lf, pad.l + ((i + 0.5) / ord.length) * pw));
    const maxH = Math.max(1e-6, res.hc.root.height * 1.08);
    const yAt = h => pad.t + ph * (1 - h / maxH);
    out += '<line x1="'+pad.l+'" y1="'+pad.t+'" x2="'+pad.l+'" y2="'+(pad.t+ph)+'" stroke="'+mp.frame+'"/>';
    out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+(pad.t+ph)+'" stroke="'+mp.grid+'"/>';
    (function drawNd(nd){
      if(nd.leaf) return { x: xPos.get(nd.id), y: pad.t + ph, c: PAL[res.hcLabels[nd.id] % PAL.length] };
      const L = drawNd(nd.left), R = drawNd(nd.right);
      const y = yAt(nd.height);
      const col = L.c === R.c ? L.c : mp.ink;
      out += '<path d="M'+L.x.toFixed(1)+','+L.y.toFixed(1)+' V'+y.toFixed(1)+' H'+R.x.toFixed(1)+' V'+R.y.toFixed(1)+'" fill="none" stroke="'+col+'" stroke-width="1.4"/>';
      return { x: 0.5 * (L.x + R.x), y, c: col };
    })(res.hc.root);
    if(ord.length <= 28){
      ord.forEach(lf => {
        out += '<text x="'+xPos.get(lf).toFixed(1)+'" y="'+(pad.t+ph+11)+'" font-size="7.5" text-anchor="middle" fill="'+PAL[res.hcLabels[lf] % PAL.length]+'">'+esc(String(rowLabels[lf]||'').slice(0,5))+'</text>';
      });
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-4)+'" font-size="9.5" text-anchor="middle" fill="'+mp.ink+'">Dendrogram (Cophenetic r = '+res.hc.copheneticR.toFixed(3)+', k = '+res.chosenK+')</text>';
    return buildBoxSvg(W, H, out);
  }

  function renderCorrHeatSvg(res){
    const mp = mvPal(), W = 450, H = 250, p = res.p;
    const m = Math.min(p, 10);
    const pad = { l: 64, r: 12, t: 22, b: 14 };
    const sz = Math.min((W - pad.l - pad.r) / m, (H - pad.t - pad.b) / m);
    let out = '';
    for(let i = 0; i < m; i++){
      const x0 = pad.l + i * sz, y0 = pad.t + i * sz;
      out += '<text x="'+(x0+sz/2).toFixed(1)+'" y="'+(pad.t-5)+'" font-size="9" text-anchor="middle" fill="'+mp.ink+'">'+esc(res.colNames[i].slice(0,7))+'</text>';
      out += '<text x="'+(pad.l-4)+'" y="'+(y0+sz/2+3).toFixed(1)+'" font-size="9" text-anchor="end" fill="'+mp.ink+'">'+esc(res.colNames[i].slice(0,9))+'</text>';
      for(let j = 0; j < m; j++){
        const r = res.R[i][j], pv = res.P[i][j];
        const intensity = Math.min(1, Math.abs(r));
        const fill = r >= 0
          ? 'rgb(' + Math.round(255 - 190 * intensity) + ',' + Math.round(255 - 110 * intensity) + ',255)'
          : 'rgb(255,' + Math.round(255 - 175 * intensity) + ',' + Math.round(255 - 175 * intensity) + ')';
        const cx = pad.l + j * sz, cy = pad.t + i * sz;
        out += '<rect x="'+cx.toFixed(1)+'" y="'+cy.toFixed(1)+'" width="'+sz.toFixed(1)+'" height="'+sz.toFixed(1)+'" fill="'+fill+'" stroke="'+mp.grid+'" stroke-width="0.6"/>';
        const star = (i !== j && pv < 0.001) ? '***' : (i !== j && pv < 0.01) ? '**' : (i !== j && pv < 0.05) ? '*' : '';
        out += '<text x="'+(cx+sz/2).toFixed(1)+'" y="'+(cy+sz/2+3).toFixed(1)+'" font-size="'+(sz>34?8.8:7.5)+'" text-anchor="middle" fill="#0f172a">'+r.toFixed(2)+star+'</text>';
      }
    }
    return buildBoxSvg(W, H, out);
  }

  function renderLdaSvg(res){
    const mp = mvPal(), W = 450, H = 250, pad = { l: 42, r: 18, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '';
    const sx = res.ldScores.map(r => r[0]);
    const sy = res.ldScores.map((r, i) => res.nAxes > 1 ? r[1] : ((res.gIdx[i] - (res.G - 1) / 2) * 0.6));
    const xMin = __psMin(sx), xMax = __psMax(sx), xr = Math.max(1e-6, xMax - xMin);
    const yMin = __psMin(sy) - 0.3, yMax = __psMax(sy) + 0.3, yr = Math.max(1e-6, yMax - yMin);
    const px = v => pad.l + ((v - xMin) / xr) * pw;
    const py = v => pad.t + ph * (1 - (v - yMin) / yr);
    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+mp.frame+'"/>';
    for(let i = 0; i < res.n; i++){
      const c = PAL[res.gIdx[i] % PAL.length];
      out += '<circle cx="'+px(sx[i]).toFixed(1)+'" cy="'+py(sy[i]).toFixed(1)+'" r="3.4" fill="'+c+'" opacity="0.82"/>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'">LD1 ('+res.ldVarPct[0].toFixed(1)+'%, LOO-CV = '+(res.looAcc*100).toFixed(1)+'%)</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+mp.ink+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">'+(res.nAxes>1?'LD2 ('+res.ldVarPct[1].toFixed(1)+'%)':'Group')+'</text>';
    return buildBoxSvg(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, lastPca = null, lastMlr = null, lastClust = null, lastCorr = null, lastLda = null;
  let activeMainTab = 'pca', pcaSvgMode = 'biplot', mlrSvgMode = 'pred', clustSvgMode = 'dendro';

  function ensureModal(){
    if(modalBuilt && $('psMvarProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psMvarProBack';
    d.innerHTML =
      '<div id="psMvarProBox" role="dialog" aria-label="PlotStudio Multivariate & Regression Pro">' +
        '<div id="psMvHead"><span>PlotStudio Multivariate, Regression &amp; Clustering Pro <span class="ps-mv-badge">PCA · MLR/VIF · HClust/K-Means · Corr/LDA</span></span><button id="psMvClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psMvTabs">' +
          '<button class="ps-mv-tab active" data-tab="pca" type="button">PCA &amp; Biplot Pro</button>' +
          '<button class="ps-mv-tab" data-tab="mlr" type="button">Multiple Regression (VIF / PRESS)</button>' +
          '<button class="ps-mv-tab" data-tab="clust" type="button">Hierarchical &amp; K-Means Pro</button>' +
          '<button class="ps-mv-tab" data-tab="corr" type="button">Corr Matrix &amp; LDA Pro</button>' +
        '</div>' +
        '<div id="psMvBody">' +
          '<div class="ps-mv-pane active" data-pane="pca">' +
            '<div class="ps-mv-card">' +
              '<div class="ps-mv-grid">' +
                '<div class="ps-mv-field"><label>Matrix Mode</label><select id="psMvPcaScale"><option value="corr" selected>Correlation (Z-standardized)</option><option value="cov">Covariance (centered only)</option></select></div>' +
                '<div class="ps-mv-field"><label>Retained PCs for T\u00b2 / Q</label><input id="psMvPcaNComp" type="number" min="1" max="10" value="2"></div>' +
                '<div class="ps-mv-field"><label>Group Column (optional)</label><select id="psMvPcaGrp"></select></div>' +
                '<div class="ps-mv-field"><button id="psMvPcaRun" type="button" class="btn primary" style="height:27px">Run PCA &amp; T\u00b2/Q</button></div>' +
              '</div>' +
              '<div style="margin-top:7px"><div style="font-size:11px;font-weight:600;margin-bottom:3px;color:var(--o-ink-dim,#475569)">Numeric Variables:</div><div id="psMvPcaCols" class="ps-mv-cols-box"></div></div>' +
            '</div>' +
            '<div id="psMvPcaKpis" class="ps-mv-kpis"></div>' +
            '<div class="ps-mv-split">' +
              '<div id="psMvPcaTbl" class="ps-mv-tbl-wrap"></div>' +
              '<div class="ps-mv-svgbox">' +
                '<div class="ps-mv-subbar"><button class="ps-mv-pill active" data-mvsvg="biplot" type="button">Biplot</button><button class="ps-mv-pill" data-mvsvg="scree" type="button">Scree + Broken-Stick</button><button class="ps-mv-pill" data-mvsvg="t2q" type="button">Hotelling T\u00b2 vs Q</button></div>' +
                '<div id="psMvPcaSvg" style="width:100%"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-mv-pane" data-pane="mlr">' +
            '<div class="ps-mv-card">' +
              '<div class="ps-mv-grid">' +
                '<div class="ps-mv-field"><label>Response Y</label><select id="psMvMlrY"></select></div>' +
                '<div class="ps-mv-field"><label>Variable Selection</label><select id="psMvMlrStep"><option value="none" selected>Full Model (Enter all)</option><option value="forward_aic">Forward Stepwise (AIC)</option><option value="backward_aic">Backward Elimination (AIC)</option><option value="backward_bic">Backward Elimination (BIC)</option></select></div>' +
                '<div class="ps-mv-field"><label>Predict New X (comma-sep)</label><input id="psMvMlrPredIn" type="text" placeholder="e.g. 1.5, 4.2"></div>' +
                '<div class="ps-mv-field"><button id="psMvMlrRun" type="button" class="btn primary" style="height:27px">Fit Multiple Regression</button></div>' +
              '</div>' +
              '<div style="margin-top:7px"><div style="font-size:11px;font-weight:600;margin-bottom:3px;color:var(--o-ink-dim,#475569)">Predictors (X):</div><div id="psMvMlrCols" class="ps-mv-cols-box"></div></div>' +
            '</div>' +
            '<div id="psMvMlrKpis" class="ps-mv-kpis"></div>' +
            '<div id="psMvMlrPredOut" style="font-size:11.5px"></div>' +
            '<div class="ps-mv-split">' +
              '<div id="psMvMlrTbl" class="ps-mv-tbl-wrap"></div>' +
              '<div class="ps-mv-svgbox">' +
                '<div class="ps-mv-subbar"><button class="ps-mv-pill active" data-mlrsvg="pred" type="button">Observed vs Predicted</button><button class="ps-mv-pill" data-mlrsvg="resid" type="button">Residuals vs Fitted</button><button class="ps-mv-pill" data-mlrsvg="cooks" type="button">Cook\'s D Influence</button></div>' +
                '<div id="psMvMlrSvg" style="width:100%"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-mv-pane" data-pane="clust">' +
            '<div class="ps-mv-card">' +
              '<div class="ps-mv-grid">' +
                '<div class="ps-mv-field"><label>Method</label><select id="psMvClMethod"><option value="hclust" selected>Hierarchical + Auto-k</option><option value="kmeans">K-Means++ (Multi-restart)</option></select></div>' +
                '<div class="ps-mv-field"><label>Linkage</label><select id="psMvClLink"><option value="ward" selected>Ward D2</option><option value="average">Average (UPGMA)</option><option value="complete">Complete</option><option value="single">Single</option></select></div>' +
                '<div class="ps-mv-field"><label>Distance Metric</label><select id="psMvClDist"><option value="euclidean" selected>Euclidean</option><option value="sqeuclidean">Squared Euclidean</option><option value="manhattan">Manhattan (L1)</option><option value="correlation">Correlation (1 - r)</option></select></div>' +
                '<div class="ps-mv-field"><label>Clusters k (0 = Auto Silhouette)</label><input id="psMvClK" type="number" min="0" max="12" value="0"></div>' +
                '<div class="ps-mv-field"><button id="psMvClRun" type="button" class="btn primary" style="height:27px">Run Clustering</button></div>' +
              '</div>' +
              '<div style="margin-top:7px"><div style="font-size:11px;font-weight:600;margin-bottom:3px;color:var(--o-ink-dim,#475569)">Variables:</div><div id="psMvClCols" class="ps-mv-cols-box"></div></div>' +
            '</div>' +
            '<div id="psMvClKpis" class="ps-mv-kpis"></div>' +
            '<div class="ps-mv-split">' +
              '<div id="psMvClTbl" class="ps-mv-tbl-wrap"></div>' +
              '<div class="ps-mv-svgbox">' +
                '<div class="ps-mv-subbar"><button class="ps-mv-pill active" data-clsvg="dendro" type="button">Dendrogram</button><button class="ps-mv-pill" data-clsvg="silhouette" type="button">Silhouette</button><button class="ps-mv-pill" data-clsvg="elbow" type="button">Elbow &amp; Opt-k</button></div>' +
                '<div id="psMvClSvg" style="width:100%"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-mv-pane" data-pane="corr">' +
            '<div class="ps-mv-card">' +
              '<div class="ps-mv-grid">' +
                '<div class="ps-mv-field"><label>Mode</label><select id="psMvCoMode"><option value="pearson" selected>Pearson r + p-values</option><option value="spearman">Spearman rank rho</option><option value="partial">Partial Correlation r | others</option><option value="lda">Linear Discriminant Analysis (LDA)</option></select></div>' +
                '<div class="ps-mv-field"><label>Class / Group Column (for LDA)</label><select id="psMvCoGrp"></select></div>' +
                '<div class="ps-mv-field"><button id="psMvCoRun" type="button" class="btn primary" style="height:27px">Compute Analysis</button></div>' +
              '</div>' +
              '<div style="margin-top:7px"><div style="font-size:11px;font-weight:600;margin-bottom:3px;color:var(--o-ink-dim,#475569)">Variables:</div><div id="psMvCoCols" class="ps-mv-cols-box"></div></div>' +
            '</div>' +
            '<div id="psMvCoKpis" class="ps-mv-kpis"></div>' +
            '<div class="ps-mv-split">' +
              '<div id="psMvCoTbl" class="ps-mv-tbl-wrap"></div>' +
              '<div id="psMvCoSvg" class="ps-mv-svgbox"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div id="psMvFoot">' +
          '<span id="psMvStatus" class="ps-mv-status">Ready — choose variables and click Run.</span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="psMvToSheetBtn" type="button" class="btn">\u2192 Output Columns to Sheet</button>' +
            '<button id="psMvReportBtn" type="button" class="btn">Report Sheet</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psMvClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psMvTabs .ps-mv-tab').forEach(btn => {
      btn.onclick = () => {
        activeMainTab = btn.dataset.tab;
        document.querySelectorAll('#psMvTabs .ps-mv-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psMvBody .ps-mv-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeMainTab));
      };
    });

    const getChecked = boxId => [...$(boxId).querySelectorAll('input[type="checkbox"]:checked')].map(i => Number(i.value));
    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v, cls]) =>
        '<div class="ps-mv-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>'
      ).join('');
    };

    function runPcaUI(){
      try{
        const idxs = getChecked('psMvPcaCols');
        const grpIdx = Number($('psMvPcaGrp').value);
        const ext = extractMatrixFromIndices(idxs, grpIdx, -1);
        const scale = $('psMvPcaScale').value;
        const nComp = Math.max(1, Number($('psMvPcaNComp').value) || 2);
        const res = pcaPro(ext.rows, ext.names, { scale, nComp });
        lastPca = { res, groups: ext.groups };
        renderKpis('psMvPcaKpis', [
          ['Observations / Vars', res.n + ' / ' + res.p],
          ['PC1 Variance', res.varPct[0].toFixed(2) + '%'],
          ['PC1+PC2 Cumul', (res.cumVarPct[1] || res.cumVarPct[0]).toFixed(2) + '%'],
          ['T\u00b2 Crit (95%)', fmt(res.t2Crit95, 3)],
          ['T\u00b2/Q Outliers', String(res.outliers.length), res.outliers.length ? 'ps-mv-warn' : 'ps-mv-ok']
        ]);
        let th = '<table class="ps-mv-tbl"><thead><tr><th>Component</th><th>Eigenval</th><th>Var %</th><th>Cumul %</th><th>Broken-Stick %</th></tr></thead><tbody>';
        for(let k = 0; k < res.p; k++){
          th += '<tr><td>PC'+(k+1)+'</td><td>'+fmt(res.eigenvalues[k],4)+'</td><td>'+res.varPct[k].toFixed(2)+'%</td><td>'+res.cumVarPct[k].toFixed(2)+'%</td><td>'+res.brokenStickPct[k].toFixed(2)+'%</td></tr>';
        }
        th += '</tbody></table>';
        th += '<table class="ps-mv-tbl" style="margin-top:6px"><thead><tr><th>Variable</th><th>Load PC1</th><th>Load PC2</th></tr></thead><tbody>';
        for(let j = 0; j < res.p; j++){
          th += '<tr><td>'+esc(res.colNames[j])+'</td><td>'+fmt(res.loadings[j][0],4)+'</td><td>'+fmt(res.loadings[j][1],4)+'</td></tr>';
        }
        th += '</tbody></table>';
        $('psMvPcaTbl').innerHTML = th;
        $('psMvPcaSvg').innerHTML = renderPcaBiplotSvg(res, ext.groups, pcaSvgMode);
        $('psMvStatus').textContent = 'PCA done (' + scale + '): ' + res.outliers.length + ' T\u00b2/Q outlier(s) flagged at 95%.';
      }catch(e){ $('psMvStatus').textContent = 'PCA notice: ' + e.message; }
    }

    function runMlrUI(){
      try{
        const yi = Number($('psMvMlrY').value);
        const xi = getChecked('psMvMlrCols').filter(c => c !== yi);
        const allIdx = [yi].concat(xi);
        const ext = extractMatrixFromIndices(allIdx, -1, -1);
        const y = ext.rows.map(r => r[0]);
        const X = ext.rows.map(r => r.slice(1));
        const xNames = ext.names.slice(1);
        const stepwise = $('psMvMlrStep').value;
        const mod = mlrPro(y, X, xNames, { stepwise });
        lastMlr = { mod, y, yName: ext.names[0] };
        renderKpis('psMvMlrKpis', [
          ['R\u00b2 / Adj R\u00b2', mod.r2.toFixed(4) + ' / ' + mod.adjR2.toFixed(4)],
          ['LOO Q\u00b2 (PRESS)', mod.pressR2.toFixed(4), mod.pressR2 > 0.5 ? 'ps-mv-ok' : ''],
          ['RMSE / MAE', fmt(mod.rmse,3) + ' / ' + fmt(mod.mae,3)],
          ['F-test p-val', fmtP(mod.fP), mod.fP < 0.05 ? 'ps-mv-ok' : ''],
          ['AIC / DW d', mod.aic.toFixed(1) + ' / ' + mod.durbinWatson.toFixed(2)]
        ]);
        let tbl = '<table class="ps-mv-tbl"><thead><tr><th>Term</th><th>\u03b2</th><th>SE</th><th>t</th><th>p-val</th><th>Std \u03b2*</th><th>VIF</th></tr></thead><tbody>';
        mod.terms.forEach(t => {
          const vifCls = Number.isFinite(t.vif) && t.vif > 10 ? 'ps-mv-warn' : '';
          tbl += '<tr><td>'+esc(t.name)+'</td><td>'+fmt(t.beta,4)+'</td><td>'+fmt(t.se,4)+'</td><td>'+fmt(t.t,3)+'</td><td>'+fmtP(t.p)+'</td><td>'+(Number.isFinite(t.betaStd)?fmt(t.betaStd,3):'—')+'</td><td class="'+vifCls+'">'+(Number.isFinite(t.vif)?fmt(t.vif,2):'—')+'</td></tr>';
        });
        tbl += '</tbody></table>';
        $('psMvMlrTbl').innerHTML = tbl;
        $('psMvMlrSvg').innerHTML = renderMlrDiagSvg(y, mod, mlrSvgMode);

        const rawPred = ($('psMvMlrPredIn').value || '').trim();
        if(rawPred){
          const pv = rawPred.trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
          if(pv.length === mod.k){
            const pr = mlrPredict(mod, pv);
            $('psMvMlrPredOut').innerHTML = '<b>Prediction:</b> Y\u0302 = ' + fmt(pr.yhat, 5) + ' &nbsp;|&nbsp; 95% CI [' + fmt(pr.ciLo, 4) + ', ' + fmt(pr.ciHi, 4) + '] &nbsp;|&nbsp; 95% PI [' + fmt(pr.piLo, 4) + ', ' + fmt(pr.piHi, 4) + ']';
          } else {
            $('psMvMlrPredOut').textContent = 'Enter ' + mod.k + ' comma-separated predictor value(s) for active model (' + mod.xNames.join(', ') + ').';
          }
        } else {
          const hiCook = mod.cooksD.filter(v => v > mod.cookThresh).length;
          $('psMvMlrPredOut').textContent = 'High-influence observations (Cook\'s D > ' + mod.cookThresh.toFixed(3) + '): ' + hiCook + ' row(s).';
        }
        $('psMvStatus').textContent = 'MLR (' + stepwise + '): R\u00b2=' + mod.r2.toFixed(4) + ', PRESS Q\u00b2=' + mod.pressR2.toFixed(4) + '.';
      }catch(e){ $('psMvStatus').textContent = 'MLR notice: ' + e.message; }
    }

    function runClustUI(){
      try{
        const idxs = getChecked('psMvClCols');
        const ext = extractMatrixFromIndices(idxs, -1, -1);
        const kIn = Number($('psMvClK').value) || 0;
        const res = clusterPro(ext.rows, {
          method: $('psMvClMethod').value,
          linkage: $('psMvClLink').value,
          metric: $('psMvClDist').value,
          k: kIn > 1 ? kIn : 0,
          standardize: true
        });
        lastClust = { res, labels: ext.labels, colNames: ext.names };
        renderKpis('psMvClKpis', [
          ['Rows / Vars', res.n + ' / ' + res.p],
          ['Chosen / Opt k', res.chosenK + ' / ' + res.optimalK],
          ['Mean Silhouette', res.meanSilhouette.toFixed(4), res.meanSilhouette > 0.4 ? 'ps-mv-ok' : ''],
          ['Cophenetic r', res.hc.copheneticR.toFixed(4)],
          ['K-Means WCSS', fmt(res.kmeans.wcss, 3)]
        ]);
        const counts = new Array(res.chosenK).fill(0), silSums = new Array(res.chosenK).fill(0);
        res.activeLabels.forEach((c, i) => { counts[c]++; silSums[c] += res.silhouette[i]; });
        let tbl = '<table class="ps-mv-tbl"><thead><tr><th>Cluster</th><th>Size</th><th>Mean Sil</th></tr></thead><tbody>';
        for(let c = 0; c < res.chosenK; c++){
          tbl += '<tr><td>C'+(c+1)+'</td><td>'+counts[c]+'</td><td>'+(counts[c]?(silSums[c]/counts[c]).toFixed(4):'—')+'</td></tr>';
        }
        tbl += '</tbody></table>';
        tbl += '<table class="ps-mv-tbl" style="margin-top:6px"><thead><tr><th>k Sweep</th><th>WCSS</th><th>Silhouette</th></tr></thead><tbody>';
        res.sweep.forEach(s => {
          tbl += '<tr><td>k = '+s.k+'</td><td>'+fmt(s.wcss,2)+'</td><td>'+s.meanSil.toFixed(4)+'</td></tr>';
        });
        tbl += '</tbody></table>';
        $('psMvClTbl').innerHTML = tbl;
        $('psMvClSvg').innerHTML = renderClusterSvg(res, ext.labels, clustSvgMode);
        $('psMvStatus').textContent = 'Clustering complete: k=' + res.chosenK + ', mean silhouette=' + res.meanSilhouette.toFixed(3) + '.';
      }catch(e){ $('psMvStatus').textContent = 'Clustering notice: ' + e.message; }
    }

    function runCorrUI(){
      try{
        const idxs = getChecked('psMvCoCols');
        const mode = $('psMvCoMode').value;
        if(mode === 'lda'){
          const gIdx = Number($('psMvCoGrp').value);
          if(gIdx < 0) throw new Error('Select a Group / Class column for LDA.');
          const ext = extractMatrixFromIndices(idxs.filter(c => c !== gIdx), gIdx, -1);
          const res = ldaPro(ext.rows, ext.groups, ext.names);
          lastLda = res; lastCorr = null;
          renderKpis('psMvCoKpis', [
            ['Classes G', String(res.G)],
            ['Train Accuracy', (res.trainAcc * 100).toFixed(1) + '%'],
            ['LOO-CV Accuracy', (res.looAcc * 100).toFixed(1) + '%', res.looAcc > 0.7 ? 'ps-mv-ok' : ''],
            ['LD1 Variance', res.ldVarPct[0].toFixed(1) + '%']
          ]);
          let tbl = '<table class="ps-mv-tbl"><thead><tr><th>True \\ Pred (LOO)</th>'+res.groupNames.map(g=>'<th>'+esc(g)+'</th>').join('')+'</tr></thead><tbody>';
          res.confLoo.forEach((row, r) => {
            tbl += '<tr><td>'+esc(res.groupNames[r])+'</td>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
          });
          tbl += '</tbody></table>';
          $('psMvCoTbl').innerHTML = tbl;
          $('psMvCoSvg').innerHTML = renderLdaSvg(res);
          $('psMvStatus').textContent = 'LDA complete: LOO-CV accuracy = ' + (res.looAcc * 100).toFixed(1) + '%.';
        } else {
          const ext = extractMatrixFromIndices(idxs, -1, -1);
          const res = corrMatrixPro(ext.rows, ext.names, { mode });
          lastCorr = res; lastLda = null;
          let maxAbs = 0, minP = 1;
          for(let a = 0; a < res.p; a++){
            for(let b = a + 1; b < res.p; b++){
              if(Math.abs(res.R[a][b]) > maxAbs) maxAbs = Math.abs(res.R[a][b]);
              if(res.P[a][b] < minP) minP = res.P[a][b];
            }
          }
          renderKpis('psMvCoKpis', [
            ['Observations / Vars', res.n + ' / ' + res.p],
            ['Mode', mode],
            ['Max |r|', maxAbs.toFixed(4)],
            ['Min off-diag p', fmtP(minP), minP < 0.05 ? 'ps-mv-ok' : '']
          ]);
          let tbl = '<table class="ps-mv-tbl"><thead><tr><th>Var \\ Var</th>'+res.colNames.map(nm=>'<th>'+esc(nm.slice(0,8))+'</th>').join('')+'</tr></thead><tbody>';
          res.R.forEach((row, i) => {
            tbl += '<tr><td>'+esc(res.colNames[i])+'</td>'+row.map((v, j) => '<td>'+v.toFixed(3)+(i!==j&&res.P[i][j]<0.05?'*':'')+'</td>').join('')+'</tr>';
          });
          tbl += '</tbody></table>';
          $('psMvCoTbl').innerHTML = tbl;
          $('psMvCoSvg').innerHTML = renderCorrHeatSvg(res);
          $('psMvStatus').textContent = 'Correlation (' + mode + ') matrix computed across ' + res.p + ' variables.';
        }
      }catch(e){ $('psMvStatus').textContent = 'Correlation/LDA notice: ' + e.message; }
    }

    document.querySelectorAll('[data-mvsvg]').forEach(b => b.onclick = () => {
      pcaSvgMode = b.dataset.mvsvg;
      document.querySelectorAll('[data-mvsvg]').forEach(x => x.classList.toggle('active', x === b));
      if(lastPca) $('psMvPcaSvg').innerHTML = renderPcaBiplotSvg(lastPca.res, lastPca.groups, pcaSvgMode);
    });
    document.querySelectorAll('[data-mlrsvg]').forEach(b => b.onclick = () => {
      mlrSvgMode = b.dataset.mlrsvg;
      document.querySelectorAll('[data-mlrsvg]').forEach(x => x.classList.toggle('active', x === b));
      if(lastMlr) $('psMvMlrSvg').innerHTML = renderMlrDiagSvg(lastMlr.y, lastMlr.mod, mlrSvgMode);
    });
    document.querySelectorAll('[data-clsvg]').forEach(b => b.onclick = () => {
      clustSvgMode = b.dataset.clsvg;
      document.querySelectorAll('[data-clsvg]').forEach(x => x.classList.toggle('active', x === b));
      if(lastClust) $('psMvClSvg').innerHTML = renderClusterSvg(lastClust.res, lastClust.labels, clustSvgMode);
    });

    $('psMvPcaRun').onclick = runPcaUI;
    $('psMvMlrRun').onclick = runMlrUI;
    $('psMvClRun').onclick = runClustUI;
    $('psMvCoRun').onclick = runCorrUI;

    $('psMvToSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(activeMainTab === 'pca' && lastPca){
        const r = lastPca.res;
        const defs = [
          ['PCA_PC1', r.scores.map(s => s[0]), 'X'],
          ['PCA_PC2', r.scores.map(s => s[1] || 0)],
          ['PCA_HotellingT2', r.hotellingT2],
          ['PCA_Q_Resid', r.qResidual]
        ];
        H2.addCols(defs, 'PCA scores, T\u00b2, and Q written to worksheet.');
      } else if(activeMainTab === 'mlr' && lastMlr){
        const m = lastMlr.mod;
        H2.addCols([
          ['MLR_Fitted', m.yhat],
          ['MLR_Resid', m.resid],
          ['MLR_CooksD', m.cooksD]
        ], 'MLR fitted, residuals, and Cook\'s D written to worksheet.');
      } else if(activeMainTab === 'clust' && lastClust){
        H2.addCols([
          ['Cluster_ID', lastClust.res.activeLabels.map(c => c + 1), 'none'],
          ['Silhouette_Width', lastClust.res.silhouette]
        ], 'Cluster assignments and silhouette scores written to worksheet.');
      } else if(lastLda){
        H2.addCols([
          ['LDA_LD1', lastLda.ldScores.map(s => s[0]), 'X'],
          ['LDA_Pred', lastLda.predTrain.map(g => lastLda.groupNames[g]), 'none']
        ], 'LDA canonical scores written to worksheet.');
      } else window.setStatus && setStatus('Press the calculate button on this tab first; then its columns can be written.');
    };

    $('psMvReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      const bodyMap = {
        pca: $('psMvPcaTbl').innerHTML,
        mlr: $('psMvMlrTbl').innerHTML,
        clust: $('psMvClTbl').innerHTML,
        corr: $('psMvCoTbl').innerHTML
      };
      window.psCreateReportSheet({
        title: 'Multivariate Pro (' + activeMainTab.toUpperCase() + ')',
        category: 'MULTIVARIATE',
        html: bodyMap[activeMainTab] || '<p>Run an analysis first.</p>'
      });
      $('psMvStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const isNumCol = c => c && Array.isArray(c.values) && c.values.some(v => Number.isFinite(parseFloat(v)));
      const numIndices = cols.map((c,i)=>({c,i})).filter(o => isNumCol(o.c));
      const noneOpt = '<option value="-1">(none)</option>';
      const allOpts = cols.map((c,i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const numOpts = numIndices.map(({c,i}) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      const yCount = numIndices.filter(({c}) => c.type !== 'X' && c.type !== 'none').length;
      const chkHtml = numIndices.map(({c,i}) => '<label><input type="checkbox" value="'+i+'"'+((c.type !== 'X' && c.type !== 'none') || yCount < 2 ? ' checked' : '')+'> '+esc(c.longName || c.name)+'</label>').join('');
      const chkAllNum = numIndices.map(({c,i}) => '<label><input type="checkbox" value="'+i+'" checked> '+esc(c.longName || c.name)+'</label>').join('');
      $('psMvPcaCols').innerHTML = chkHtml;
      $('psMvClCols').innerHTML = chkHtml;
      $('psMvCoCols').innerHTML = chkAllNum;
      $('psMvMlrCols').innerHTML = chkAllNum;
      $('psMvPcaGrp').innerHTML = noneOpt + allOpts;
      $('psMvCoGrp').innerHTML = noneOpt + allOpts;
      const grpColIdx = cols.findIndex(c => c && (c.type === 'none' || !isNumCol(c)));
      if(grpColIdx >= 0){ $('psMvPcaGrp').value = String(grpColIdx); $('psMvCoGrp').value = String(grpColIdx); }
      const yIdx = (numIndices.find(({c}) => c.type !== 'X') || numIndices[0] || {}).i;
      $('psMvMlrY').innerHTML = numOpts || allOpts;
      if(yIdx !== undefined) $('psMvMlrY').value = String(yIdx);
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'pca';
    const b = document.querySelector('#psMvTabs .ps-mv-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psMvarProBack').classList.add('open');
  }

  function installHooks(){
    const statBtn = $('psStatProBtn');
    if(statBtn && statBtn.parentElement && !$('psMvarProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psMvarProBtn'; b.className = 'btn';
      b.textContent = 'Multivariate Pro...';
      b.title = 'Open Multivariate Pro (PCA Biplot, Multiple Regression & VIF, Hierarchical & K-Means++, Correlation/Partial/LDA)';
      b.onclick = () => open({ tab: 'pca' });
      statBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnMvarPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnMvarPro';
      mb.textContent = 'Multivariate Pro (PCA / MLR / Cluster / LDA)...';
      mb.onclick = () => open({ tab: 'pca' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psMvarProMenuAdded){
      window.__psMvarProMenuAdded = true;
      window._psAnalysis.add('Multivariate Pro (PCA Biplot / MLR / HClust / LDA)...', () => open({ tab: 'pca' }));
      window._psAnalysis.add('Multiple Regression & VIF Diagnostics...', () => open({ tab: 'mlr' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 150);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_MULTIVAR_PRO = {
    jacobiEigenSym, invertMatrix,
    pcaPro, mlrPro, mlrPredict,
    hclustPro, kmeansRunSingle, silhouetteScores, clusterPro,
    corrMatrixPro, ldaPro,
    open, installHooks
  };
  window.psOriginR2Step07Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v154', 264, 'PlotStudio Round 2 Step 7/10: Multivariate, Regression & Clustering Pro — PCA Biplot + Hotelling T2/Q, Multiple Linear Regression (VIF, PRESS Q2, Cook D, AIC/BIC Stepwise), Hierarchical (Ward/UPGMA/Complete/Single + Cophenetic r) & K-Means++ Silhouette, Partial Correlation & LDA LOO-CV');
  }
})();
