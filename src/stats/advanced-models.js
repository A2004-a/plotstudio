/* Advanced models: linear mixed model (REML, Satterthwaite), ANCOVA, robust and quantile regression, PLS, t-SNE, DBSCAN,
   and the tests used by the Test Advisor. Pure functions on arrays; the windows are in ui/advanced-tools.js. */
(function(){
  const S = window.PS_STATS_PRO, sum = a => { let s = 0; for(const v of a) s += v; return s; }, mean = a => sum(a) / a.length;
  const vari = a => { const m = mean(a); let s = 0; for(const v of a) s += (v - m) * (v - m); return s / (a.length - 1); }, sd = a => Math.sqrt(vari(a));
  const quant = (a, p) => { const s = Float64Array.from(a).sort(), h = (s.length - 1) * p, i = Math.floor(h); return s[i] + ((s[i+1] ?? s[i]) - s[i]) * (h - i); };
  const fP = (F, a, b) => F > 0 ? (isFinite(F) ? fDistPValue(F, a, b) : 0) : 1, tP = (t, df) => fP(t * t, 1, df), tQ = df => S.tInv(.975, df), chiP = (x, df) => PSX.gammaQ(df / 2, x / 2), nP = z => PSX.gammaQ(.5, z * z / 2);
  const holm = p => { const o = p.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), r = []; let m = 0; o.forEach(([v, i], k) => { m = Math.max(m, Math.min(1, v * (p.length - k))); r[i] = m; }); return r; };
  function inv(M){ /* Gauss-Jordan with pivoting; also returns log|det| */
    const n = M.length, A = M.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]), d = M.map((r, i) => Math.sqrt(Math.abs(r[i])) || 1); let ld = 0;
    for(let c = 0; c < n; c++){
      let p = c; for(let r = c + 1; r < n; r++) if(Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if(!(Math.abs(A[p][c]) > 1e-11 * d[c] * d[c])) throw new Error('Two of the chosen columns carry the same information. Remove one.');
      [A[c], A[p]] = [A[p], A[c]]; const v = A[c][c]; ld += Math.log(Math.abs(v)); for(let j = 0; j < 2 * n; j++) A[c][j] /= v;
      for(let r = 0; r < n; r++) if(r !== c){ const f = A[r][c]; if(f) for(let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
    }
    return {m: A.map(r => r.slice(n)), ld};
  }
  const mv = (M, v) => M.map(r => { let s = 0; for(let i = 0; i < v.length; i++) s += r[i] * v[i]; return s; }), dot = (a, b) => { let s = 0; for(let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const quad = (L, C) => dot(L, mv(C, L));
  function gram(X, y, w){ const p = X[0].length, G = Array.from({length: p}, () => new Array(p).fill(0)), g = new Array(p).fill(0); X.forEach((r, i) => { const k = w ? w[i] : 1; for(let a = 0; a < p; a++){ g[a] += k * r[a] * y[i]; for(let b = a; b < p; b++) G[a][b] += k * r[a] * r[b]; } }); for(let a = 0; a < p; a++) for(let b = 0; b < a; b++) G[a][b] = G[b][a]; return {G, g}; }
  function ols(X, y, w){ const {G, g} = gram(X, y, w), C = inv(G).m, b = mv(C, g), fit = mv(X, b), res = y.map((v, i) => v - fit[i]); let rss = 0; res.forEach((r, i) => { rss += (w ? w[i] : 1) * r * r; }); return {b, C, fit, res, rss, df: y.length - b.length}; }
  const levels = a => { const u = [...new Set(a)]; return u.every(v => String(v).trim() !== '' && isFinite(+v)) ? u.sort((x, y) => x - y) : u; }; /* numbers in order; names as they first appear, so a control listed first stays the reference */

  /* fixed-effects design: treatment-coded factor, centred covariates, optional factor x covariate */
  function design(n, factor, covs, inter){
    const cols = [new Array(n).fill(1)], names = ['Intercept'], terms = [], lv = factor ? levels(factor.v) : [];
    if(factor){ const ix = []; lv.slice(1).forEach(l => { ix.push(cols.length); names.push(factor.name + ': ' + l + ' vs ' + lv[0]); cols.push(factor.v.map(v => +(v === l))); }); terms.push({name: factor.name, ix}); }
    const mu = covs.map(c => mean(c.v));
    covs.forEach((c, k) => { terms.push({name: c.name, ix: [cols.length]}); names.push(c.name); cols.push(c.v.map(v => v - mu[k])); });
    if(factor && inter && covs.length){ const ix = [], c0 = covs[0].v; lv.slice(1).forEach(l => { ix.push(cols.length); names.push(l + ' × ' + covs[0].name); cols.push(factor.v.map((v, i) => +(v === l) * (c0[i] - mu[0]))); }); terms.push({name: factor.name + ' × ' + covs[0].name, ix}); }
    return {X: Array.from({length: n}, (_, i) => cols.map(c => c[i])), names, terms, lv, mu};
  }

  /* ---------- linear mixed model with a random intercept ---------- */
  function lmm(y, subject, factor, covs, inter){
    const n = y.length, D = design(n, factor, covs, inter), X = D.X, p = X[0].length, ids = levels(subject), at = new Map(ids.map((s, i) => [s, i]));
    if(ids.length < 2) throw new Error('The subject column needs at least 2 different subjects.');
    if(ids.length === n) throw new Error('Every row has its own subject. A mixed model needs repeated rows for the same subject.');
    if(n <= p + 1) throw new Error('There are too few rows for this many terms.');
    const g = subject.map(s => at.get(s)), ni = new Array(ids.length).fill(0), sx = ids.map(() => new Array(p).fill(0)), sy = new Array(ids.length).fill(0), {G, g: Xy} = gram(X, y), yy = dot(y, y);
    y.forEach((v, i) => { const k = g[i]; ni[k]++; sy[k] += v; for(let j = 0; j < p; j++) sx[k][j] += X[i][j]; });
    /* everything needed at variances a (subject) and e (residual) */
    const at2 = (a, e) => {
      const M = G.map(r => r.map(v => v / e)), v = Xy.map(q => q / e); let q = yy / e, ld = 0;
      ni.forEach((m, k) => { const c = a / (e * (e + m * a)); ld += m * Math.log(e) + Math.log1p(m * a / e); q -= c * sy[k] * sy[k]; for(let i = 0; i < p; i++){ v[i] -= c * sx[k][i] * sy[k]; for(let j = 0; j < p; j++) M[i][j] -= c * sx[k][i] * sx[k][j]; } });
      const I = inv(M), b = mv(I.m, v), Q = q - dot(b, v); return {C: I.m, b, Q, dev: ld + I.ld + Q + (n - p) * Math.log(2 * Math.PI)};
    };
    const prof = lam => { const r = at2(lam, 1), s2 = r.Q / (n - p); return {s2, dev: at2(lam * s2, s2).dev}; };
    let lo = -12, hi = 12, best = 0, bd = prof(0).dev; const d0 = bd;
    for(let l = lo; l <= hi; l += .5){ const d = prof(Math.exp(l)).dev; if(d < bd - 1e-10){ bd = d; best = l; } }
    let lam = 0;
    if(bd < d0 - 1e-10){ let a = best - .5, b = best + .5; const gr = (Math.sqrt(5) - 1) / 2; for(let k = 0; k < 70; k++){ const c = b - gr * (b - a), d = a + gr * (b - a); if(prof(Math.exp(c)).dev < prof(Math.exp(d)).dev) b = d; else a = c; } lam = Math.exp((a + b) / 2); }
    const e = prof(lam).s2, a = lam * e, M = at2(a, e), edge = a < 1e-8 * e;
    /* Satterthwaite: uncertainty of the two variances from the curvature of the REML criterion */
    let A = null, dC = null;
    if(!edge){ const h = [a * 1e-3, e * 1e-3], f = (i, j) => at2(a + i * h[0], e + j * h[1]).dev, f0 = M.dev, Haa = (f(1,0) - 2*f0 + f(-1,0)) / h[0]**2, Hee = (f(0,1) - 2*f0 + f(0,-1)) / h[1]**2, Hae = (f(1,1) - f(1,-1) - f(-1,1) + f(-1,-1)) / (4*h[0]*h[1]);
      try{ A = inv([[Haa, Hae], [Hae, Hee]]).m.map(r => r.map(v => 2 * v)); }catch(_){}
      const c = [at2(a + h[0], e).C, at2(a - h[0], e).C, at2(a, e + h[1]).C, at2(a, e - h[1]).C]; dC = L => [(quad(L, c[0]) - quad(L, c[1])) / (2*h[0]), (quad(L, c[2]) - quad(L, c[3])) / (2*h[1])]; }
    const dfOf = L => { if(!A) return n - p; const v = quad(L, M.C), d = dC(L), q = quad(d, A); return q > 0 ? Math.min(n - p, Math.max(1, 2 * v * v / q)) : n - p; };
    const est = L => { const v = dot(L, M.b), se = Math.sqrt(quad(L, M.C)), df = dfOf(L), t = v / se, q = tQ(df); return {est: v, se, df, t, p: tP(t, df), lo: v - q * se, hi: v + q * se}; };
    const unit = i => X[0].map((_, j) => +(i === j));
    const terms = D.terms.map(t => { const q = t.ix.length; if(q === 1){ const r = est(unit(t.ix[0])); return {name: t.name, df1: 1, df2: r.df, F: r.t * r.t, p: r.p}; }
      const V = t.ix.map(i => t.ix.map(j => M.C[i][j])), E = PS_MULTIVAR_PRO.jacobiEigenSym(V), val = E.values || E.eigenvalues || E.vals, vec = E.vectors || E.eigenvectors || E.vecs; let Fs = 0, Es = 0; const nu = [];
      for(let k = 0; k < q; k++){ const L = new Array(p).fill(0); t.ix.forEach((i, r) => { L[i] = vec[r][k]; }); Fs += dot(L, M.b) ** 2 / val[k]; const d = dfOf(L); nu.push(d); if(d > 2) Es += d / (d - 2); }
      const F = Fs / q, same = Math.max(...nu) - Math.min(...nu) < 1e-6 * nu[0], df2 = same ? nu[0] : Es > q ? 2 * Es / (Es - q) : 2; return {name: t.name, df1: q, df2, F, p: fP(F, q, df2)}; });
    const means = D.lv.map((l, k) => { const L = new Array(p).fill(0); L[0] = 1; if(k) L[k] = 1; return {level: l, L, ...est(L)}; });
    const pairs = []; means.forEach((m, i) => { for(let j = i + 1; j < means.length; j++) pairs.push({a: means[j].level, b: m.level, ...est(means[j].L.map((v, k) => v - m.L[k]))}); }); holm(pairs.map(q => q.p)).forEach((v, i) => { pairs[i].padj = v; });
    const re = ni.map((m, k) => a / (e + m * a) * (sy[k] - dot(sx[k], M.b))), lr = Math.max(0, d0 - M.dev);
    return {n, subjects: ids.length, coef: D.names.map((nm, i) => ({name: nm, ...est(unit(i))})), terms, means, pairs, varSubject: a, varResid: e, icc: a / (a + e), reml: M.dev, lrt: lr, lrtP: lr > 0 ? nP(Math.sqrt(lr)) / 2 : 1, edge, re, ids, fit: y.map((_, i) => dot(X[i], M.b) + re[g[i]])};
  }

  /* ---------- ANCOVA ---------- */
  function ancova(y, factor, cov){
    const n = y.length, full = design(n, factor, [cov], true), add = design(n, factor, [cov], false), k = add.lv.length; if(k < 2) throw new Error('The group column needs at least 2 groups.');
    if(n <= 2 * k) throw new Error('There are too few rows: each group needs at least 3.');
    const F = ols(full.X, y), A = ols(add.X, y), noG = ols(design(n, null, [cov], false).X, y), noC = ols(design(n, factor, [], false).X, y), s2 = A.rss / A.df, test = (rss, d, base, s) => { const f = (rss - base) / d / s; return f; };
    const fs = test(A.rss, k - 1, F.rss, F.rss / F.df), fg = test(noG.rss, k - 1, A.rss, s2), fc = test(noC.rss, 1, A.rss, s2), q = tQ(A.df), est = L => { const v = dot(L, A.b), se = Math.sqrt(s2 * quad(L, A.C)), t = v / se; return {est: v, se, t, df: A.df, p: tP(t, A.df), lo: v - q * se, hi: v + q * se}; };
    const means = add.lv.map((l, i) => { const L = new Array(k + 1).fill(0); L[0] = 1; if(i) L[i] = 1; const own = y.filter((_, r) => factor.v[r] === l); return {level: l, n: own.length, raw: mean(own), L, ...est(L)}; }), pairs = [];
    means.forEach((m, i) => { for(let j = i + 1; j < k; j++) pairs.push({a: means[j].level, b: m.level, ...est(means[j].L.map((v, r) => v - m.L[r]))}); }); holm(pairs.map(v => v.p)).forEach((v, i) => { pairs[i].padj = v; });
    return {n, k, df: A.df, slopes: {F: fs, df1: k - 1, df2: F.df, p: fP(fs, k - 1, F.df)}, group: {F: fg, df1: k - 1, df2: A.df, p: fP(fg, k - 1, A.df), eta: (noG.rss - A.rss) / noG.rss}, cov: {F: fc, df1: 1, df2: A.df, p: fP(fc, 1, A.df)}, slope: A.b[k], mu: add.mu[0], b: A.b, means, pairs, lv: add.lv};
  }

  /* ---------- robust regression: M-estimation, scale from the MAD, as in the usual textbook IRLS ---------- */
  function robust(X, y, kind){
    const n = y.length, p = X[0].length, c = kind === 'huber' ? 1.345 : 4.685; if(n < p + 3) throw new Error('Robust regression needs more rows.');
    const wf = kind === 'huber' ? u => Math.abs(u) <= c ? 1 : c / Math.abs(u) : u => Math.abs(u) < c ? (1 - (u/c)**2) ** 2 : 0, dpsi = kind === 'huber' ? u => +(Math.abs(u) <= c) : u => { const q = (u/c)**2; return q < 1 ? (1 - q) * (1 - 5*q) : 0; };
    let R = ols(X, y), s = 1, w, it = 0; if(kind !== 'huber'){ const h = robust(X, y, 'huber'); R = {b: h.b, res: h.res}; }
    const ls = ols(X, y), tiny = 1e-9 * (Math.max(...y.map(Math.abs)) || 1);
    for(; it < 300; it++){ s = quant(R.res.map(Math.abs), .5) / .6744897501960817; if(!(s > tiny)) throw new Error('More than half of the points lie exactly on the line, so there is no scatter to estimate.'); w = R.res.map(r => wf(r / s)); const N = ols(X, y, w), d = Math.max(...N.b.map((v, i) => Math.abs(v - R.b[i]) / (Math.abs(v) + 1e-9))); R = N; if(d < 1e-10) break; }
    const u = R.res.map(r => r / s), m = mean(u.map(dpsi)), k = 1 + p / n * (mean(u.map(v => (dpsi(v) - m) ** 2))) / (m * m), sp = sum(u.map(v => (v * wf(v) * s) ** 2)) / (n - p), C = inv(gram(X, y).G).m, q = 1.959963984540054;
    return {b: R.b, res: R.res, s, w, it, ols: ls.b, coef: R.b.map((v, i) => { const se = Math.sqrt(k * k * sp / (m * m) * C[i][i]); return {est: v, se, z: v / se, p: nP(v / se), lo: v - q * se, hi: v + q * se}; })};
  }

  /* ---------- quantile regression, one predictor: for each slope the best intercept is a quantile, leaving a convex search ---------- */
  function quantReg(x, y, tau){
    const n = x.length, mx = mean(x), xc = x.map(v => v - mx), r = new Float64Array(n), kth = Math.min(n - 1, Math.max(0, Math.ceil(n * tau) - 1)), loss = b => { for(let i = 0; i < n; i++) r[i] = y[i] - b * xc[i]; const s = r.slice().sort(), a = s[kth]; let L = 0; for(let i = 0; i < n; i++){ const d = r[i] - a; L += d >= 0 ? tau * d : (tau - 1) * d; } return [L, a]; };
    const o = ols(xc.map(v => [1, v]), y), sx = sd(x); if(!(sx > 0)) throw new Error('All X values are the same.'); let w = (3 * sd(y) + 1e-12) / sx, a = o.b[1] - w, b = o.b[1] + w; for(let g = 0; g < 30 && (loss(a)[0] < loss(a + w/10)[0] || loss(b)[0] < loss(b - w/10)[0]); g++){ a -= w; b += w; w *= 2; }
    const G = (Math.sqrt(5) - 1) / 2; let c = b - G*(b-a), d = a + G*(b-a), fc = loss(c)[0], fd = loss(d)[0]; for(let k = 0; k < 90; k++){ if(fc <= fd){ b = d; d = c; fd = fc; c = b - G*(b-a); fc = loss(c)[0]; } else { a = c; c = d; fc = fd; d = a + G*(b-a); fd = loss(d)[0]; } }
    const sl = (a + b) / 2, [L, ic] = loss(sl), res = y.map((v, i) => v - ic - sl * xc[i]);
    /* kernel (sandwich) standard errors */
    const z = S.normInv(tau), ph = Math.exp(-z*z/2) / Math.sqrt(2*Math.PI), hs = n ** (-1/3) * 1.959964 ** (2/3) * (1.5 * ph*ph / (2*z*z + 1)) ** (1/3), t1 = Math.min(.999, tau + hs), t0 = Math.max(.001, tau - hs), h = Math.min(sd(res), (quant(res, .75) - quant(res, .25)) / 1.34 || sd(res)) * (S.normInv(t1) - S.normInv(t0)) || 1e-9, D = [[0,0],[0,0]];
    let sxx = 0; for(let i = 0; i < n; i++){ sxx += xc[i]**2; const u = res[i] / h, k = Math.abs(u) < 1 ? .75 * (1 - u*u) / (n*h) : 0; D[0][0] += k; D[0][1] += k*xc[i]; D[1][1] += k*xc[i]**2; } D[1][0] = D[0][1];
    let se = NaN; try{ const I = inv(D).m; se = Math.sqrt(tau * (1 - tau) / n / n * (I[1][0]**2 * n + I[1][1]**2 * sxx)); }catch(_){}
    return {tau, slope: sl, intercept: ic - sl * mx, loss: L, se, lo: sl - 1.959964 * se, hi: sl + 1.959964 * se, p: nP(sl / se)};
  }

  /* ---------- partial least squares (one response), NIPALS with cross-validation ---------- */
  function pls(X, y, maxA, folds){
    const n = X.length, p = X[0].length; maxA = Math.min(maxA, p, n - 2); if(maxA < 1) throw new Error('PLS needs at least 3 complete rows.');
    const fitK = (X, y, A) => { const m = X.length, mu = X[0].map((_, j) => mean(X.map(r => r[j]))), s = X[0].map((_, j) => sd(X.map(r => r[j])) || 1), ym = mean(y), E = X.map(r => r.map((v, j) => (v - mu[j]) / s[j])), f = y.map(v => v - ym), W = [], Pl = [], Q = [], T = [];
      for(let a = 0; a < A; a++){ const w = new Array(p).fill(0); for(let i = 0; i < m; i++) for(let j = 0; j < p; j++) w[j] += E[i][j] * f[i]; const nw = Math.sqrt(dot(w, w)); if(nw < 1e-12) break; for(let j = 0; j < p; j++) w[j] /= nw; const t = mv(E, w), tt = dot(t, t); if(tt < 1e-12) break; const pl = new Array(p).fill(0); for(let i = 0; i < m; i++) for(let j = 0; j < p; j++) pl[j] += E[i][j] * t[i] / tt; const q = dot(f, t) / tt; for(let i = 0; i < m; i++){ f[i] -= q * t[i]; for(let j = 0; j < p; j++) E[i][j] -= t[i] * pl[j]; } W.push(w); Pl.push(pl); Q.push(q); T.push(t); }
      const B = []; for(let a = 1; a <= W.length; a++){ const PW = Array.from({length: a}, (_, i) => Array.from({length: a}, (_, j) => dot(Pl[i], W[j]))), z = mv(inv(PW).m, Q.slice(0, a)); B.push(X[0].map((_, j) => { let v = 0; for(let k = 0; k < a; k++) v += W[k][j] * z[k]; return v / s[j]; })); } /* coefficients for 1..A components, original units */
      return {B, mu, s, ym, W, Q, T}; };
    const pred = (M, a, r) => { let v = M.ym; const b = M.B[Math.min(a, M.B.length) - 1]; for(let j = 0; j < p; j++) v += b[j] * (r[j] - M.mu[j]); return v; }, press = new Array(maxA).fill(0), K = Math.min(folds, n), cvp = Array.from({length: maxA}, () => new Array(n));
    for(let k = 0; k < K; k++){ const tr = X.map((_, i) => i).filter(i => i % K !== k); if(tr.length < 3) continue; const M = fitK(tr.map(i => X[i]), tr.map(i => y[i]), Math.min(maxA, tr.length - 2)); for(let i = k; i < n; i += K) for(let a = 0; a < maxA; a++){ const v = pred(M, a + 1, X[i]); cvp[a][i] = v; press[a] += (y[i] - v) ** 2; } }
    const M = fitK(X, y, maxA), sst = vari(y) * (n - 1), rows = M.B.map((_, a) => { const r = X.map((v, i) => y[i] - pred(M, a + 1, v)); return {a: a + 1, r2: 1 - dot(r, r) / sst, q2: 1 - press[a] / sst, rmsecv: Math.sqrt(press[a] / n)}; }); let A = 1; rows.forEach(r => { if(r.rmsecv < rows[A-1].rmsecv * .98) A = r.a; });
    const ss = M.T.slice(0, A).map((t, k) => M.Q[k] ** 2 * dot(t, t)), tot = sum(ss), b = M.B[A-1];
    return {n, p, rows, A, b, intercept: M.ym - dot(b, M.mu), vip: b.map((_, j) => Math.sqrt(p * sum(ss.map((v, k) => v * M.W[k][j] ** 2)) / tot)), fit: X.map(r => pred(M, A, r)), cv: cvp[A-1]};
  }

  /* ---------- maps and density clusters ---------- */
  const zs = X => { const p = X[0].length, m = [], s = []; for(let j = 0; j < p; j++){ const c = X.map(r => r[j]); m.push(mean(c)); s.push(sd(c) || 1); } return X.map(r => r.map((v, j) => (v - m[j]) / s[j])); };
  function dist2(X){ const n = X.length, D = new Float64Array(n * n); for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++){ let s = 0; const a = X[i], b = X[j]; for(let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2; D[i*n+j] = D[j*n+i] = s; } return D; }
  function affinities(D, n, perp){ const P = new Float64Array(n * n), H = Math.log(perp), row = new Float64Array(n);
    for(let i = 0; i < n; i++){ let b = 1, lo = 0, hi = Infinity, mn = Infinity; for(let j = 0; j < n; j++) if(j !== i && D[i*n+j] < mn) mn = D[i*n+j]; for(let k = 0; k < 80; k++){ let Z = 0, e = 0; for(let j = 0; j < n; j++){ const d = D[i*n+j] - mn, v = j === i ? 0 : Math.exp(-d * b); row[j] = v; Z += v; e += d * v; } const h = Math.log(Z) + b * e / Z; for(let j = 0; j < n; j++) row[j] /= Z; if(Math.abs(h - H) < 1e-5) break; if(h > H){ lo = b; b = hi === Infinity ? b * 2 : (b + hi) / 2; } else { hi = b; b = (b + lo) / 2; } } for(let j = 0; j < n; j++) P[i*n+j] = row[j]; }
    for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++) P[i*n+j] = P[j*n+i] = Math.max(1e-12, (P[i*n+j] + P[j*n+i]) / (2 * n)); return P; }
  async function tsne(X, opt){
    opt = opt || {}; const n = X.length, perp = Math.min(opt.perplexity || 30, (n - 1) / 3), P = affinities(dist2(X), n, perp), iters = opt.iters || 700, eta = Math.max(n / 12, 50);
    const pc = PS_MULTIVAR_PRO.pcaPro(X, X[0].map((_, j) => 'v' + j), {scale: 'cov'}).scores, s0 = sd(pc.map(r => r[0])) || 1, Y = new Float64Array(2 * n), V = new Float64Array(2 * n), gn = new Float64Array(2 * n).fill(1), g = new Float64Array(2 * n), q = new Float64Array(n * n); pc.forEach((r, i) => { Y[2*i] = r[0] / s0 * 1e-4; Y[2*i+1] = (r[1] || 0) / s0 * 1e-4; });
    let kl = 0, tick = performance.now();
    for(let it = 0; it < iters; it++){ const ex = it < 250 ? 12 : 1, mo = it < 250 ? .5 : .8; let Z = 0; g.fill(0); for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++){ const a = Y[2*i] - Y[2*j], b = Y[2*i+1] - Y[2*j+1], v = 1 / (1 + a*a + b*b); q[i*n+j] = v; Z += 2 * v; }
      kl = 0; for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++){ const v = q[i*n+j], pij = P[i*n+j], m = 4 * (ex * pij - v / Z) * v, a = m * (Y[2*i] - Y[2*j]), b = m * (Y[2*i+1] - Y[2*j+1]); g[2*i] += a; g[2*j] -= a; g[2*i+1] += b; g[2*j+1] -= b; if(it === iters - 1) kl += 2 * pij * Math.log(pij * Z / v); }
      for(let k = 0; k < 2 * n; k++){ gn[k] = Math.max(.01, g[k] * V[k] < 0 ? gn[k] + .2 : gn[k] * .8); V[k] = mo * V[k] - eta * gn[k] * g[k]; Y[k] += V[k]; }
      if(performance.now() - tick > 30){ if(opt.progress && opt.progress(it / iters) === false) return null; await new Promise(r => setTimeout(r)); tick = performance.now(); } }
    return {xy: Array.from({length: n}, (_, i) => [Y[2*i], Y[2*i+1]]), kl, perp};
  }
  function dbscan(X, eps, minPts){ const n = X.length, D = dist2(X); /* automatic radius: the bend in the sorted distance to the k-th neighbour */
    if(!(eps > 0)){ const k = []; for(let i = 0; i < n; i++) k.push(Math.sqrt(D.slice(i*n, i*n+n).sort()[Math.min(n - 1, minPts - 1)])); k.sort((a, b) => a - b); let bd = -1; for(let i = 0; i < n; i++){ const d = i / (n - 1) - (k[i] - k[0]) / (k[n-1] - k[0] || 1); if(d > bd){ bd = d; eps = k[i]; } } if(!(eps > 0)) eps = 1e-9; }
    const e2 = eps * eps * (1 + 1e-12), nb = i => { const r = []; for(let j = 0; j < n; j++) if(D[i*n+j] <= e2) r.push(j); return r; }, lab = new Array(n).fill(0); let c = 0; /* 0 unseen, -1 noise */
    for(let i = 0; i < n; i++){ if(lab[i]) continue; const s = nb(i); if(s.length < minPts){ lab[i] = -1; continue; } lab[i] = ++c; for(let k = 0; k < s.length; k++){ const j = s[k]; if(lab[j] === -1) lab[j] = c; if(lab[j]) continue; lab[j] = c; const m = nb(j); if(m.length >= minPts) for(const v of m) s.push(v); if(s.length > 4e6) throw new Error('This radius joins almost every point. Try a smaller one.'); } }
    return {labels: lab.map(v => Math.max(0, v)), k: c, eps, noise: lab.filter(v => v < 0).length}; }

  /* ---------- tests used by the advisor ---------- */
  const rank = a => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = []; let ties = 0; for(let i = 0; i < o.length;){ let j = i; while(j < o.length && o[j][0] === o[i][0]) j++; for(let k = i; k < j; k++) r[o[k][1]] = (i + j + 1) / 2; ties += (j - i) ** 3 - (j - i); i = j; } return {r, ties}; };
  function welchAnova(G){ const k = G.length, w = G.map(g => g.length / vari(g)), W = sum(w), m = G.map(mean), gm = sum(m.map((v, i) => v * w[i])) / W, l = sum(w.map((v, i) => (1 - v/W) ** 2 / (G[i].length - 1))), F = sum(m.map((v, i) => w[i] * (v - gm) ** 2)) / (k - 1) / (1 + 2 * (k - 2) / (k*k - 1) * l), df2 = (k*k - 1) / (3 * l); return {F, df1: k - 1, df2, p: fP(F, k - 1, df2)}; }
  function kruskal(G){ const all = G.flat(), N = all.length, {r, ties} = rank(all); let at = 0; const R = G.map(g => { const v = mean(r.slice(at, at + g.length)); at += g.length; return v; }), C = 1 - ties / (N**3 - N), H = 12 / (N * (N + 1)) * sum(G.map((g, i) => g.length * (R[i] - (N + 1) / 2) ** 2)) / C, pairs = [];
    for(let i = 0; i < G.length; i++) for(let j = i + 1; j < G.length; j++){ const z = (R[i] - R[j]) / Math.sqrt(N * (N + 1) / 12 * C * (1 / G[i].length + 1 / G[j].length)); pairs.push({iA: i, iB: j, stat: z, p0: nP(z)}); } holm(pairs.map(q => q.p0)).forEach((v, i) => { pairs[i].p = v; }); return {H, df: G.length - 1, p: chiP(H, G.length - 1), eps2: H / (N - 1), pairs}; }
  function friedman(rows){ const n = rows.length, k = rows[0].length, R = new Array(k).fill(0); let T = 0; rows.forEach(r => { const q = rank(r); T += q.ties; q.r.forEach((v, j) => { R[j] += v; }); }); const Q = (12 / (n * k * (k + 1)) * sum(R.map(v => v * v)) - 3 * n * (k + 1)) / (1 - T / (n * (k**3 - k))); return {Q, df: k - 1, p: chiP(Q, k - 1), W: Q / (n * (k - 1)), meanRank: R.map(v => v / n)}; }
  const corr = (x, y) => { const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); const r = a / Math.sqrt(b * c), n = x.length, t = r * Math.sqrt((n - 2) / Math.max(1e-300, 1 - r*r)), z = Math.atanh(Math.max(-.9999999999, Math.min(.9999999999, r))), h = 1.959964 / Math.sqrt(n - 3); return {r, n, t, df: n - 2, p: tP(t, n - 2), lo: Math.tanh(z - h), hi: Math.tanh(z + h)}; };

  window.PS_ADV = {lmm, ancova, robust, quantReg, pls, tsne, dbscan, zs, welchAnova, kruskal, friedman, corr, rank, holm, ols, levels, mean, sd, quant, vari};
})();
