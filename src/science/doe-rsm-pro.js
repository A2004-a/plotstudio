/* ===== PlotStudio Round 4 Step 1/10: Design of Experiments (DOE) & Response Surface Optimization Pro (PS_DOE_RSM_PRO) ===== */
(function(){
  if(window.PS_DOE_RSM_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  /* ---- Exact Statistics Helpers ---- */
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

  function invertMat(A){
    const n = A.length;
    const M = A.map((row, i) => { const id = new Array(n).fill(0); id[i] = 1; return row.slice().concat(id); });
    for(let c = 0; c < n; c++){
      let piv = c;
      for(let r = c + 1; r < n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      const pv = M[c][c];
      if(Math.abs(pv) < 1e-16) return null;
      for(let j = 0; j < 2 * n; j++) M[c][j] /= pv;
      for(let r = 0; r < n; r++){
        if(r === c) continue;
        const f = M[r][c];
        for(let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map(r => r.slice(n));
  }

  /* ---- 1. DOE DESIGN GENERATORS (2^k, BBD, CCD, Taguchi) ---- */
  const TAGUCHI_OAS = {
    L4: [[1,1,1],[1,2,2],[2,1,2],[2,2,1]],
    L8: [[1,1,1,1,1,1,1],[1,1,1,2,2,2,2],[1,2,2,1,1,2,2],[1,2,2,2,2,1,1],[2,1,2,1,2,1,2],[2,1,2,2,1,2,1],[2,2,1,1,2,2,1],[2,2,1,2,1,1,2]],
    L9: [[1,1,1,1],[1,2,2,2],[1,3,3,3],[2,1,2,3],[2,2,3,1],[2,3,1,2],[3,1,3,2],[3,2,1,3],[3,3,2,1]]
  };

  function generateDoeDesign(opts){
    opts = opts || {};
    const type = opts.type || 'bbd'; // ff2 | bbd | ccd | taguchi
    const k = Math.max(2, Math.min(5, Math.round(Number(opts.kFactors) || 3)));
    const nCenter = Math.max(0, Math.min(8, Math.round(opts.nCenter == null ? 3 : opts.nCenter)));
    const bounds = Array.isArray(opts.bounds) && opts.bounds.length >= k
      ? opts.bounds.slice(0, k)
      : Array.from({ length: k }, () => [-1, 1]);
    const names = Array.isArray(opts.names) && opts.names.length >= k
      ? opts.names.slice(0, k)
      : Array.from({ length: k }, (_, i) => 'X' + (i + 1));

    const codedRows = [];
    if(type === 'ff2'){
      const nCube = 1 << k;
      for(let m = 0; m < nCube; m++){
        const row = [];
        for(let j = 0; j < k; j++) row.push((m & (1 << j)) ? 1 : -1);
        codedRows.push(row);
      }
      for(let c = 0; c < nCenter; c++) codedRows.push(new Array(k).fill(0));
    } else if(type === 'bbd'){
      if(k < 3) throw new Error('Box-Behnken Design requires at least 3 factors.');
      for(let i = 0; i < k; i++){
        for(let j = i + 1; j < k; j++){
          [-1, 1].forEach(si => [-1, 1].forEach(sj => {
            const r = new Array(k).fill(0);
            r[i] = si; r[j] = sj;
            codedRows.push(r);
          }));
        }
      }
      for(let c = 0; c < nCenter; c++) codedRows.push(new Array(k).fill(0));
    } else if(type === 'ccd'){
      const nCube = 1 << k;
      const alpha = opts.faceCentered ? 1.0 : Math.pow(nCube, 0.25);
      for(let m = 0; m < nCube; m++){
        const row = [];
        for(let j = 0; j < k; j++) row.push((m & (1 << j)) ? 1 : -1);
        codedRows.push(row);
      }
      for(let j = 0; j < k; j++){
        const lo = new Array(k).fill(0); lo[j] = -alpha;
        const hi = new Array(k).fill(0); hi[j] = alpha;
        codedRows.push(lo, hi);
      }
      for(let c = 0; c < nCenter; c++) codedRows.push(new Array(k).fill(0));
    } else if(type === 'taguchi'){
      const oaKey = opts.taguchiArray || (k <= 3 ? 'L4' : (k <= 4 ? 'L9' : 'L8'));
      const oa = TAGUCHI_OAS[oaKey] || TAGUCHI_OAS.L9;
      const maxLvl = oaKey === 'L9' ? 3 : 2;
      oa.forEach(r => {
        const mapped = [];
        for(let j = 0; j < Math.min(k, r.length); j++){
          mapped.push(maxLvl === 3 ? (r[j] - 2) : (r[j] === 1 ? -1 : 1));
        }
        while(mapped.length < k) mapped.push(0);
        codedRows.push(mapped);
      });
    } else {
      throw new Error('Unknown DOE type: ' + type);
    }

    const realRows = codedRows.map(rc => rc.map((cVal, j) => {
      const mid = 0.5 * (bounds[j][0] + bounds[j][1]);
      const half = 0.5 * (bounds[j][1] - bounds[j][0]);
      return mid + cVal * half;
    }));
    return { type, k, nRuns: codedRows.length, names, bounds, codedRows, realRows };
  }

  /* ---- 2. RESPONSE SURFACE MODELING & LENTH PSE ---- */
  function buildRsmBasis(xRow, names, modelOrder){
    const k = xRow.length;
    const cols = [1], labels = ['Intercept'], kinds = ['intercept'], idxs = [[-1]];
    for(let i = 0; i < k; i++){ cols.push(xRow[i]); labels.push(names[i]); kinds.push('lin'); idxs.push([i]); }
    if(modelOrder === '2fi' || modelOrder === 'quadratic'){
      for(let i = 0; i < k; i++){
        for(let j = i + 1; j < k; j++){
          cols.push(xRow[i] * xRow[j]);
          labels.push(names[i] + '*' + names[j]);
          kinds.push('int');
          idxs.push([i, j]);
        }
      }
    }
    if(modelOrder === 'quadratic'){
      for(let i = 0; i < k; i++){
        cols.push(xRow[i] * xRow[i]);
        labels.push(names[i] + '^2');
        kinds.push('quad');
        idxs.push([i, i]);
      }
    }
    return { cols, labels, kinds, idxs };
  }

  function fitRsmPro(Xraw, yRaw, opts){
    opts = opts || {};
    const N = Xraw.length;
    const k = Xraw[0] ? Xraw[0].length : 0;
    if(N < 4 || k < 2) throw new Error('RSM fitting needs at least 4 runs and 2 factors.');
    const names = Array.isArray(opts.names) && opts.names.length >= k
      ? opts.names.slice(0, k)
      : Array.from({ length: k }, (_, i) => 'X' + (i + 1));

    // Scale to coded [-1, 1] unless already coded
    const mins = [], maxs = [];
    for(let j = 0; j < k; j++){
      const col = Xraw.map(r => r[j]);
      mins.push(__psMin(col)); maxs.push(__psMax(col));
    }
    const Xcoded = Xraw.map(row => row.map((v, j) => {
      const half = 0.5 * (maxs[j] - mins[j]);
      return half > 1e-12 ? (v - 0.5 * (mins[j] + maxs[j])) / half : 0;
    }));

    // Auto-detect quadratic support (requires >= 3 distinct levels on factors)
    let order = opts.modelOrder || 'auto';
    if(order === 'auto'){
      const hasMid = mins.some((mn, j) => {
        const distinct = new Set(Xcoded.map(r => Number(r[j].toFixed(3))));
        return distinct.size >= 3;
      });
      const quadCount = 1 + 2 * k + (k * (k - 1)) / 2;
      order = (hasMid && N > quadCount) ? 'quadratic' : (N > (1 + k + (k * (k - 1)) / 2) ? '2fi' : 'linear');
    }

    const firstBasis = buildRsmBasis(Xcoded[0], names, order);
    const p = firstBasis.cols.length;
    const D = Xcoded.map(r => buildRsmBasis(r, names, order).cols);

    // Normal equations X'X b = X'y
    const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
    const Xty = new Array(p).fill(0);
    for(let i = 0; i < N; i++){
      for(let a = 0; a < p; a++){
        Xty[a] += D[i][a] * yRaw[i];
        for(let b = 0; b < p; b++) XtX[a][b] += D[i][a] * D[i][b];
      }
    }
    for(let a = 0; a < p; a++) XtX[a][a] += 1e-10;
    const inv = invertMat(XtX);
    if(!inv) throw new Error('Rank-deficient DOE design matrix for chosen model order.');

    const beta = new Array(p).fill(0);
    for(let a = 0; a < p; a++) for(let b = 0; b < p; b++) beta[a] += inv[a][b] * Xty[b];

    const yHat = D.map(row => row.reduce((s, v, j) => s + v * beta[j], 0));
    const ym = yRaw.reduce((a, b) => a + b, 0) / N;
    const residuals = yRaw.map((v, i) => v - yHat[i]);
    const ssRes = residuals.reduce((s, r) => s + r * r, 0);
    const ssTot = yRaw.reduce((s, v) => s + (v - ym) * (v - ym), 0);
    const ssReg = Math.max(0, ssTot - ssRes);
    const dfReg = Math.max(1, p - 1), dfResRaw = N - p, isSaturated = dfResRaw <= 0, dfRes = Math.max(1, dfResRaw);
    const msReg = ssReg / dfReg, msRes = isSaturated ? 0 : ssRes / dfRes;
    const fStat = msRes > 0 ? msReg / msRes : 0;
    const pModel = fP(fStat, dfReg, dfRes);
    const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;
    const adjR2 = isSaturated ? NaN : (ssTot > 0 && N > p ? Math.max(0, 1 - (ssRes / dfRes) / (ssTot / (N - 1))) : r2);

    // PRESS Q^2 via hat matrix diagonal h_ii = x_i^T (X'X)^-1 x_i
    let press = 0;
    for(let i = 0; i < N; i++){
      let hii = 0;
      for(let a = 0; a < p; a++) for(let b = 0; b < p; b++) hii += D[i][a] * inv[a][b] * D[i][b];
      const denom = Math.max(1e-4, 1 - hii);
      press += Math.pow(residuals[i] / denom, 2);
    }
    const predR2 = isSaturated ? NaN : (ssTot > 0 ? Math.max(-1, 1 - press / ssTot) : 1);

    // Lenth PSE on non-intercept absolute coefficients (helpful for saturated designs)
    const nonIntAbs = beta.slice(1).map(Math.abs).sort((a, b) => a - b);
    const med = arr => !arr.length ? 1e-6 : (arr.length % 2 ? arr[(arr.length - 1) >> 1] : 0.5 * (arr[arr.length / 2 - 1] + arr[arr.length / 2]));
    const s0 = 1.5 * med(nonIntAbs);
    const trimmed = nonIntAbs.filter(v => v <= 2.5 * s0);
    const lenthPse = 1.5 * med(trimmed.length ? trimmed : nonIntAbs);
    const lenthDf = Math.max(1, Math.floor((p - 1) / 3)); const tCrit = tInv(0.975, isSaturated ? lenthDf : dfRes);

    const terms = firstBasis.labels.map((lbl, j) => {
      const se = isSaturated ? lenthPse : Math.sqrt(Math.max(0, inv[j][j] * msRes));
      const tVal = se > 1e-12 ? beta[j] / se : (N === p && lenthPse > 1e-12 ? beta[j] / lenthPse : 0);
      const pVal = tPval2(tVal, isSaturated ? lenthDf : dfRes);
      return { name: lbl, kind: firstBasis.kinds[j], coef: beta[j], se, tVal, absT: Math.abs(tVal), pVal };
    });

    const predictCoded = xC => buildRsmBasis(xC, names, order).cols.reduce((s, v, j) => s + v * beta[j], 0);
    const predictReal = xR => {
      const xc = xR.map((v, j) => {
        const half = 0.5 * (maxs[j] - mins[j]);
        return half > 1e-12 ? (v - 0.5 * (mins[j] + maxs[j])) / half : 0;
      });
      return predictCoded(xc);
    };

    return {
      n: N, k, modelOrder: order, names, mins, maxs,
      r2, adjR2, predR2, press, rmse: Math.sqrt(msRes), saturated: isSaturated,
      fStat, pModel, dfReg, dfRes, tCrit, lenthPse,
      terms, beta, yRaw, yHat, residuals, Xcoded,
      predictCoded, predictReal
    };
  }

  /* ---- 3. DERRINGER-SUICH DESIRABILITY OPTIMIZER ---- */
  function optimizeDesirabilityPro(rsm, spec){
    spec = spec || {}; // { goal: 'max'|'min'|'target', low, high, target, weight }
    const goal = spec.goal || 'max';
    const yMin = Number.isFinite(Number(spec.low)) ? Number(spec.low) : __psMin(rsm.yRaw);
    const yMax = Number.isFinite(Number(spec.high)) ? Number(spec.high) : __psMax(rsm.yRaw);
    const yTar = Number.isFinite(Number(spec.target)) ? Number(spec.target) : 0.5 * (yMin + yMax);
    const w = Math.max(0.1, Number(spec.weight) || 1.0);

    const calcD = y => {
      if(goal === 'max'){
        if(y <= yMin) return 0; if(y >= yMax) return 1;
        return Math.pow((y - yMin) / Math.max(1e-12, yMax - yMin), w);
      }
      if(goal === 'min'){
        if(y >= yMax) return 0; if(y <= yMin) return 1;
        return Math.pow((yMax - y) / Math.max(1e-12, yMax - yMin), w);
      }
      if(y < yMin || y > yMax) return 0;
      if(y <= yTar) return Math.pow((y - yMin) / Math.max(1e-12, yTar - yMin), w);
      return Math.pow((yMax - y) / Math.max(1e-12, yMax - yTar), w);
    };

    const k = rsm.k;
    // Grid scan (seeded by random/lattice directions) + Coordinate Powell refinement over [-1, 1]^k
    let bestC = new Array(k).fill(0), bestY = rsm.predictCoded(bestC), bestD = calcD(bestY);
    const gridPts = k <= 3 ? 7 : 5;
    function walk(dim, cur){
      if(dim === k){
        const y = rsm.predictCoded(cur), d = calcD(y);
        const better = d > bestD + 1e-12 || (Math.abs(d - bestD) <= 1e-12 && (goal === 'min' ? y < bestY : (goal === 'max' ? y > bestY : Math.abs(y - yTar) < Math.abs(bestY - yTar))));
        if(better){ bestC = cur.slice(); bestY = y; bestD = d; }
        return;
      }
      for(let g = 0; g < gridPts; g++){
        cur[dim] = -1 + (2 * g) / (gridPts - 1);
        walk(dim + 1, cur);
      }
    }
    walk(0, new Array(k).fill(0));

    // Local golden/coordinate polish
    let step = 0.25;
    for(let round = 0; round < 10; round++){
      for(let dIdx = 0; dIdx < k; dIdx++){
        for(const dir of [-1, 1]){
          const cand = bestC.slice();
          cand[dIdx] = Math.max(-1, Math.min(1, cand[dIdx] + dir * step));
          const y = rsm.predictCoded(cand), d = calcD(y);
          const better = d > bestD + 1e-12 || (Math.abs(d - bestD) <= 1e-12 && (goal === 'min' ? y < bestY : (goal === 'max' ? y > bestY : Math.abs(y - yTar) < Math.abs(bestY - yTar))));
          if(better){ bestC = cand; bestY = y; bestD = d; }
        }
      }
      step *= 0.5;
    }

    const bestReal = bestC.map((c, j) => 0.5 * (rsm.mins[j] + rsm.maxs[j]) + c * 0.5 * (rsm.maxs[j] - rsm.mins[j]));
    return { goal, bestCoded: bestC, bestReal, bestY, desirability: bestD };
  }

  /* ---- SVG Renderers ---- */
  function dePal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', barSig: '#8b5cf6', barNs: '#64748b', tLine: '#f87171', optDot: '#0f172a' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', barSig: '#5b21b6', barNs: '#94a3b8', tLine: '#dc2626', optDot: '#ffffff' };
  }
  function svgWrap(w, h, inner){
    const p = dePal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderParetoSvg(rsm){
    const p = dePal(), terms = rsm.terms.filter(t => t.kind !== 'intercept').sort((a, b) => b.absT - a.absT).slice(0, 12);
    const W = 450, H = 250, pad = { l: 86, r: 22, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xMax = Math.max(rsm.tCrit * 1.15, terms.length ? __psMax(terms.map(t => t.absT)) : 0, 1);
    const px = v => pad.l + (v / xMax) * pw;
    const rowH = ph / Math.max(1, terms.length);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    terms.forEach((t, i) => {
      const y = pad.t + i * rowH + 3, bh = Math.max(6, rowH - 6), bw = (t.absT / xMax) * pw;
      const sig = t.absT >= rsm.tCrit;
      out += '<text x="'+(pad.l-5)+'" y="'+(y+bh*0.75).toFixed(1)+'" font-size="9.5" text-anchor="end" fill="'+p.ink+'">'+esc(t.name)+'</text>';
      out += '<rect x="'+pad.l+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+bh.toFixed(1)+'" fill="'+(sig?p.barSig:p.barNs)+'" rx="1.5"/>';
    });
    out += '<line x1="'+px(rsm.tCrit).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(rsm.tCrit).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.tLine+'" stroke-width="1.6" stroke-dasharray="4,2"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Pareto of |t|-Effects (Red Line alpha=0.05 t='+fmt(rsm.tCrit,2)+', Adj R2='+rsm.adjR2.toFixed(3)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderSliceSvg(rsm, opt, fA, fB){
    const p = dePal(), W = 450, H = 250, pad = { l: 48, r: 18, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const Ngrid = 18;
    const zVals = [];
    for(let r = 0; r < Ngrid; r++){
      for(let c = 0; c < Ngrid; c++){
        const cc = opt ? opt.bestCoded.slice() : new Array(rsm.k).fill(0);
        cc[fA] = -1 + (2 * c) / (Ngrid - 1);
        cc[fB] = -1 + (2 * (Ngrid - 1 - r)) / (Ngrid - 1);
        zVals.push(rsm.predictCoded(cc));
      }
    }
    const zMin = __psMin(zVals), zMax = __psMax(zVals), zSp = Math.max(1e-9, zMax - zMin);
    const cellW = pw / Ngrid, cellH = ph / Ngrid;
    let out = '';
    for(let r = 0; r < Ngrid; r++){
      for(let c = 0; c < Ngrid; c++){
        const t = (zVals[r * Ngrid + c] - zMin) / zSp;
        const R = Math.round(30 + 215 * t), G = Math.round(60 + 170 * Math.sin(Math.PI * t)), B = Math.round(210 * (1 - t));
        out += '<rect x="'+(pad.l + c * cellW).toFixed(1)+'" y="'+(pad.t + r * cellH).toFixed(1)+'" width="'+(cellW + 0.6).toFixed(1)+'" height="'+(cellH + 0.6).toFixed(1)+'" fill="rgb('+R+','+G+','+B+')"/>';
      }
    }
    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    if(opt){
      const ox = pad.l + ((opt.bestCoded[fA] + 1) / 2) * pw, oy = pad.t + ((1 - opt.bestCoded[fB]) / 2) * ph;
      out += '<circle cx="'+ox.toFixed(1)+'" cy="'+oy.toFixed(1)+'" r="5.5" fill="'+p.optDot+'" stroke="'+p.tLine+'" stroke-width="2"/>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">RSM Surface Slice: '+esc(rsm.names[fA])+' vs '+esc(rsm.names[fB])+' (Opt Y='+fmt(opt?opt.bestY:NaN,3)+')</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'gen', lastDesign = null, lastRsm = null, lastOpt = null, lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psDoeRsmBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psDoeRsmBack';
    d.innerHTML =
      '<div id="psDoeRsmBox" role="dialog" aria-label="Publication DOE & Response Surface Optimization Pro">' +
        '<div id="psDeHead"><span>PlotStudio Design of Experiments (DOE) &amp; RSM Optimizer <span class="ps-de-badge">2^k Factorial · Box-Behnken · CCD · Taguchi · RSM ANOVA &amp; Desirability</span></span><button id="psDeClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psDeTabs">' +
          '<button class="ps-de-tab active" data-tab="gen" type="button">DOE Matrix Generator</button>' +
          '<button class="ps-de-tab" data-tab="rsm" type="button">Response Surface ANOVA</button>' +
          '<button class="ps-de-tab" data-tab="opt" type="button">Desirability &amp; Surface Slice</button>' +
        '</div>' +
        '<div id="psDeBody">' +
          '<div class="ps-de-pane active" data-pane="gen">' +
            '<div class="ps-de-card"><div class="ps-de-grid">' +
              '<div class="ps-de-fld"><label>Design Type</label><select id="psDeType"><option value="bbd" selected>Box-Behnken (BBD)</option><option value="ccd">Central Composite (CCD)</option><option value="ff2">2^k Full Factorial</option><option value="taguchi">Taguchi Orthogonal</option></select></div>' +
              '<div class="ps-de-fld"><label>Factors k (2..5)</label><input id="psDeK" type="number" min="2" max="5" value="3"></div>' +
              '<div class="ps-de-fld"><label>Center Runs</label><input id="psDeCtr" type="number" min="0" max="8" value="3"></div>' +
              '<div class="ps-de-fld"><label>Factor Bounds lo:hi (comma)</label><input id="psDeBnd" type="text" value="10:50, 20:80, 1:5"></div>' +
              '<div class="ps-de-fld"><button id="psDeGenBtn" type="button" class="btn primary" style="height:27px">Generate DOE</button></div>' +
              '<div class="ps-de-fld"><button id="psDePushBtn" type="button" class="btn" style="height:27px">Write -> Sheet</button></div>' +
            '</div></div>' +
            '<div id="psDeGenKpis" class="ps-de-kpis"></div>' +
            '<div id="psDeGenTbl" class="ps-de-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-de-pane" data-pane="rsm">' +
            '<div class="ps-de-card"><div class="ps-de-grid">' +
              '<div class="ps-de-fld"><label>Factor Cols (indices comma)</label><input id="psDeXCols" type="text" value="0, 1, 2"></div>' +
              '<div class="ps-de-fld"><label>Response Y Column</label><select id="psDeYCol"></select></div>' +
              '<div class="ps-de-fld"><label>Model Terms</label><select id="psDeOrder"><option value="auto" selected>Auto (Quad / 2FI)</option><option value="quadratic">Full Quadratic RSM</option><option value="2fi">2-Factor Interactions</option><option value="linear">Main Effects Linear</option></select></div>' +
              '<div class="ps-de-fld"><button id="psDeFitBtn" type="button" class="btn primary" style="height:27px">Fit RSM &amp; Pareto</button></div>' +
            '</div></div>' +
            '<div id="psDeRsmKpis" class="ps-de-kpis"></div>' +
            '<div class="ps-de-split"><div id="psDeRsmTbl" class="ps-de-tbl-wrap"></div><div id="psDeRsmSvg" class="ps-de-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-de-pane" data-pane="opt">' +
            '<div class="ps-de-card"><div class="ps-de-grid">' +
              '<div class="ps-de-fld"><label>Goal</label><select id="psDeGoal"><option value="max" selected>Maximize Response</option><option value="min">Minimize Response</option><option value="target">Hit Target Value</option></select></div>' +
              '<div class="ps-de-fld"><label>Target Y (for Target goal)</label><input id="psDeTar" type="number" step="any" placeholder="auto mid"></div>' +
              '<div class="ps-de-fld"><label>Slice X Factor Index</label><input id="psDeSlA" type="number" min="0" value="0"></div>' +
              '<div class="ps-de-fld"><label>Slice Y Factor Index</label><input id="psDeSlB" type="number" min="0" value="1"></div>' +
              '<div class="ps-de-fld"><button id="psDeOptBtn" type="button" class="btn primary" style="height:27px">Optimize Desirability</button></div>' +
            '</div></div>' +
            '<div id="psDeOptKpis" class="ps-de-kpis"></div>' +
            '<div class="ps-de-split"><div id="psDeOptTbl" class="ps-de-tbl-wrap"></div><div id="psDeOptSvg" class="ps-de-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psDeFoot">' +
          '<span id="psDeStatus" class="ps-de-status">Ready — generate a DOE matrix or fit an existing experimental worksheet.</span>' +
          '<button id="psDeReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psDeClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psDeTabs .ps-de-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psDeTabs .ps-de-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psDeBody .ps-de-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-de-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psDeGenBtn').onclick = () => {
      try{
        const k = Number($('psDeK').value) || 3;
        const bParts = ($('psDeBnd').value || '').split(',').map(s => {
          const ab = s.trim().split(':').map(t => t.trim()).filter(Boolean).map(Number);
          return (ab.length === 2 && Number.isFinite(ab[0]) && Number.isFinite(ab[1])) ? ab : [-1, 1];
        });
        while(bParts.length < k) bParts.push([-1, 1]);
        lastDesign = generateDoeDesign({ type: $('psDeType').value, kFactors: k, nCenter: Number($('psDeCtr').value), bounds: bParts });
        renderKpis('psDeGenKpis', [
          ['Design Type', lastDesign.type.toUpperCase()],
          ['Total Runs', String(lastDesign.nRuns), 'ps-de-ok'],
          ['Factors k', String(lastDesign.k)]
        ]);
        let tbl = '<table class="ps-de-tbl"><thead><tr><th>Run</th>' + lastDesign.names.map(n => '<th>'+esc(n)+' (Real)</th>').join('') + '</tr></thead><tbody>';
        lastDesign.realRows.forEach((r, i) => tbl += '<tr><td>#'+(i+1)+'</td>'+r.map(v => '<td>'+fmt(v,3)+'</td>').join('')+'</tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psDeGenTbl').innerHTML = tbl;
        $('psDeStatus').textContent = 'Generated ' + lastDesign.nRuns + '-run ' + lastDesign.type.toUpperCase() + ' design.';
      }catch(e){ $('psDeStatus').textContent = 'DOE notice: ' + e.message; }
    };

    $('psDePushBtn').onclick = () => {
      if(!lastDesign) $('psDeGenBtn').click();
      if(!lastDesign || !window.columns) return;
      if(typeof window.snapshotState === 'function') window.snapshotState();
      const hasData = window.columns.some(c => Array.isArray(c.values) && c.values.some(v => String(v ?? '').trim() !== ''));
      if(hasData && typeof window.addSheet === 'function'){
        window.addSheet();
        if(window.sheets && window.sheets[window.activeSheetIdx]){
          window.sheets[window.activeSheetIdx].name = ('DOE_' + lastDesign.type.toUpperCase()).slice(0, 24);
        }
      }
      window.columns.length = 0;
      window.numRows = lastDesign.nRuns;
      for(let j = 0; j < lastDesign.k; j++){
        window.columns.push({ name: 'X'+(j+1), longName: lastDesign.names[j], type: j === 0 ? 'X' : 'Y', values: lastDesign.realRows.map(r => String(Number(r[j].toPrecision(5)))) });
      }
      window.columns.push({ name: 'Resp', longName: 'Response_Y', type: 'Y', values: new Array(lastDesign.nRuns).fill('') });
      if(typeof window.renderSheet === 'function') window.renderSheet(); if(typeof window.renderSheetTabs === 'function') window.renderSheetTabs(); if(typeof window.scheduleAutosave === 'function') window.scheduleAutosave();
      if(ensureModal._sync) ensureModal._sync();
      $('psDeStatus').textContent = 'Wrote ' + lastDesign.nRuns + ' DOE runs + Response_Y column' + (hasData ? ' to new sheet.' : ' to worksheet.');
    };

    $('psDeFitBtn').onclick = () => {
      try{
        const xIdxs = ($('psDeXCols').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        const yIdx = Number($('psDeYCol').value);
        const cols = window.columns || [], nr = window.numRows || 0;
        if(!xIdxs.length || yIdx < 0 || yIdx >= cols.length) throw new Error('Check factor indices and Response Y column.');
        const Xraw = [], yRaw = [];
        for(let r = 0; r < nr; r++){
          if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const row = xIdxs.map(ci => parseFloat(cols[ci].values[r]));
          const yv = parseFloat(cols[yIdx].values[r]);
          if(row.every(Number.isFinite) && Number.isFinite(yv)){ Xraw.push(row); yRaw.push(yv); }
        }
        const names = xIdxs.map(ci => cols[ci].longName || cols[ci].name);
        lastRsm = fitRsmPro(Xraw, yRaw, { names, modelOrder: $('psDeOrder').value });
        renderKpis('psDeRsmKpis', [
          ['R^2 / Adj R^2', lastRsm.r2.toFixed(4) + ' / ' + (Number.isFinite(lastRsm.adjR2) ? lastRsm.adjR2.toFixed(4) : 'Sat.'), lastRsm.r2 > 0.9 ? 'ps-de-ok' : ''],
          ['PRESS Q^2', Number.isFinite(lastRsm.predR2) ? lastRsm.predR2.toFixed(4) : 'Sat. (df=0)'],
          ['ANOVA F / p', fmt(lastRsm.fStat, 2) + ' / ' + fmtP(lastRsm.pModel), lastRsm.pModel < 0.05 ? 'ps-de-ok' : 'ps-de-warn'],
          ['RMSE / Order', fmt(lastRsm.rmse, 3) + ' (' + lastRsm.modelOrder + ')']
        ]);
        let tbl = '<table class="ps-de-tbl"><thead><tr><th>Term</th><th>Coef (Coded)</th><th>|t|</th><th>p-val</th></tr></thead><tbody>';
        lastRsm.terms.forEach(t => tbl += '<tr><td>'+esc(t.name)+'</td><td>'+fmt(t.coef,4)+'</td><td>'+fmt(t.absT,2)+'</td><td class="'+(t.pVal<0.05?'ps-de-ok':'')+'">'+fmtP(t.pVal)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psDeRsmTbl').innerHTML = tbl;
        $('psDeRsmSvg').innerHTML = renderParetoSvg(lastRsm);
        $('psDeStatus').textContent = 'RSM ANOVA complete (' + lastRsm.modelOrder + ', R^2=' + lastRsm.r2.toFixed(4) + ', Q^2=' + lastRsm.predR2.toFixed(4) + ').';
      }catch(e){ $('psDeStatus').textContent = 'RSM notice: ' + e.message; }
    };

    $('psDeOptBtn').onclick = () => {
      try{
        if(!lastRsm) $('psDeFitBtn').click();
        if(!lastRsm) throw new Error('Fit an RSM model first.');
        lastOpt = optimizeDesirabilityPro(lastRsm, { goal: $('psDeGoal').value, target: $('psDeTar').value });
        const fA = Math.max(0, Math.min(lastRsm.k - 1, Number($('psDeSlA').value) || 0));
        const fB = Math.max(0, Math.min(lastRsm.k - 1, Number($('psDeSlB').value) || Math.min(1, lastRsm.k - 1)));
        renderKpis('psDeOptKpis', [
          ['Composite Desirability D', lastOpt.desirability.toFixed(4), 'ps-de-ok'],
          ['Predicted Optimum Y', fmt(lastOpt.bestY, 4)],
          ['Goal', lastOpt.goal.toUpperCase()]
        ]);
        let tbl = '<table class="ps-de-tbl"><thead><tr><th>Factor</th><th>Coded Opt</th><th>Real Value Opt</th></tr></thead><tbody>';
        lastRsm.names.forEach((n, j) => tbl += '<tr><td>'+esc(n)+'</td><td>'+fmt(lastOpt.bestCoded[j],3)+'</td><td>'+fmt(lastOpt.bestReal[j],4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psDeOptTbl').innerHTML = tbl;
        $('psDeOptSvg').innerHTML = renderSliceSvg(lastRsm, lastOpt, fA, fB);
        $('psDeStatus').textContent = 'Desirability optimum D=' + lastOpt.desirability.toFixed(4) + ', Y=' + fmt(lastOpt.bestY, 4) + '.';
      }catch(e){ $('psDeStatus').textContent = 'Optimizer notice: ' + e.message; }
    };

    $('psDeReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'DOE / RSM Pro (' + activeTab.toUpperCase() + ')', category: 'DOE / RSM', html: lastResHtml || '<p>Run DOE or RSM first.</p>' });
      $('psDeStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      if($('psDeYCol')){
        $('psDeYCol').innerHTML = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
        if(cols.length) $('psDeYCol').value = String(cols.length - 1);
      }
      if(cols.length >= 2 && $('psDeXCols')){
        const xs = []; for(let i = 0; i < Math.min(cols.length - 1, 4); i++) xs.push(i);
        $('psDeXCols').value = xs.join(', ');
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'gen';
    const b = document.querySelector('#psDeTabs .ps-de-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psDoeRsmBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psLabPolishBtn') || $('psOdeKinProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psDoeRsmBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psDoeRsmBtn'; b.className = 'btn';
      b.textContent = 'DOE & RSM Pro...';
      b.title = '2^k Factorial, Box-Behnken, CCD, Taguchi, RSM ANOVA, Pareto & Desirability Optimizer';
      b.onclick = () => open({ tab: 'gen' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnDoeRsmPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnDoeRsmPro';
      mb.textContent = 'DOE & Response Surface Optimizer...';
      mb.onclick = () => open({ tab: 'gen' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psDoeRsmMenuAdded){
      window.__psDoeRsmMenuAdded = true;
      window._psAnalysis.add('Design of Experiments (DOE / BBD / CCD) & Desirability...', () => open({ tab: 'gen' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_DOE_RSM_PRO = {
    generateDoeDesign, fitRsmPro, optimizeDesirabilityPro,
    open, installHooks
  };
  window.psOriginR4Step01Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v168', 278, 'PlotStudio Round 4 Step 1/10: DOE & Response Surface Pro — 2^k/BBD/CCD/Taguchi, RSM ANOVA + PRESS Q^2 + Pareto & Desirability');
  }
})();
