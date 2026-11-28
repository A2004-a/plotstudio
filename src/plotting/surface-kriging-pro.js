/* ===== PlotStudio Round 2 Step 9/10: 2D Ordinary Kriging, Thin-Plate Spline, Contour Colorbar, Volume & Slicer Pro ===== */
(function(){
  if(window.PS_SURFACE_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Scientific Colormaps ---- */
  const CMAPS = {
    viridis: [[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]],
    plasma: [[13,8,135],[126,3,168],[204,71,120],[248,149,64],[240,249,33]],
    inferno: [[0,0,4],[87,16,110],[188,55,84],[249,142,9],[252,255,164]],
    turbo: [[48,18,59],[40,188,235],[164,252,60],[251,126,33],[122,4,3]],
    rdbu: [[178,24,43],[239,138,98],[247,247,247],[103,169,207],[33,102,172]],
    terrain: [[51,102,153],[34,139,34],[210,180,100],[139,90,43],[245,245,245]],
    gray: [[20,20,20],[100,100,100],[180,180,180],[245,245,245]]
  };
  function sampleCmap(name, t){
    const stops = CMAPS[name] || CMAPS.viridis;
    const clamped = Math.max(0, Math.min(1, t));
    const x = clamped * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    const f = x - i;
    const c0 = stops[i], c1 = stops[i + 1];
    return 'rgb(' + Math.round(c0[0] + f * (c1[0] - c0[0])) + ',' +
      Math.round(c0[1] + f * (c1[1] - c0[1])) + ',' +
      Math.round(c0[2] + f * (c1[2] - c0[2])) + ')';
  }

  /* ---- Dense Matrix Solver ---- */
  function invertMatrix(M){
    const n = M.length;
    const A = M.map(r => r.slice());
    const I = Array.from({length: n}, (_, i) => { const r = new Array(n).fill(0); r[i] = 1; return r; });
    for(let col = 0; col < n; col++){
      let piv = col, best = Math.abs(A[col][col]);
      for(let r = col + 1; r < n; r++){ const v = Math.abs(A[r][col]); if(v > best){ best = v; piv = r; } }
      if(best < 1e-13) return null;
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

  /* ---- 1. EMPIRICAL SEMIVARIOGRAM & VARIOGRAM FITTING ---- */
  function variogramEval(model, h, nugget, psill, range){
    if(h <= 1e-12) return 0;
    const r = Math.max(1e-9, range);
    if(model === 'exponential') return nugget + psill * (1 - Math.exp(-3 * h / r));
    if(model === 'gaussian') return nugget + psill * (1 - Math.exp(-3 * (h / r) * (h / r)));
    // Spherical default
    if(h >= r) return nugget + psill;
    const u = h / r;
    return nugget + psill * (1.5 * u - 0.5 * u * u * u);
  }

  function empiricalVariogram(xs, ys, zs, nBins){
    const n = xs.length;
    if(n < 4) throw new Error('Variogram needs at least 4 XYZ points.');
    const pairs = [];
    let maxD = 0;
    for(let i = 0; i < n; i++){
      for(let j = i + 1; j < n; j++){
        const h = Math.hypot(xs[i] - xs[j], ys[i] - ys[j]);
        const g = 0.5 * (zs[i] - zs[j]) * (zs[i] - zs[j]);
        pairs.push({ h, g });
        if(h > maxD) maxD = h;
      }
    }
    const maxLag = maxD * 0.72;
    const kBins = Math.max(4, Math.min(nBins || 10, Math.floor(pairs.length / 3) || 4));
    const bw = maxLag / kBins || 1;
    const sums = new Array(kBins).fill(0), hSums = new Array(kBins).fill(0), cnts = new Array(kBins).fill(0);
    for(const pr of pairs){
      if(pr.h > maxLag) continue;
      const bi = Math.min(kBins - 1, Math.floor(pr.h / bw));
      sums[bi] += pr.g; hSums[bi] += pr.h; cnts[bi]++;
    }
    const bins = [];
    for(let b = 0; b < kBins; b++){
      if(cnts[b] > 0) bins.push({ h: hSums[b] / cnts[b], gamma: sums[b] / cnts[b], count: cnts[b] });
    }
    if(!bins.length) bins.push({ h: maxD * 0.5, gamma: pairs.reduce((s, p) => s + p.g, 0) / pairs.length, count: pairs.length });

    // Grid-search fit for Spherical / Exponential / Gaussian variogram parameters
    const zMean = zs.reduce((a, b) => a + b, 0) / n;
    const zVar = Math.max(1e-8, zs.reduce((s, z) => s + (z - zMean) * (z - zMean), 0) / (n - 1));
    const totSillCand = [zVar * 0.85, zVar, zVar * 1.15, Math.max(...bins.map(b => b.gamma))];
    const nugFrac = [0, 0.05, 0.15];
    const rangeCand = [maxLag * 0.35, maxLag * 0.6, maxLag * 0.85, maxLag * 1.15];
    let best = { model: 'spherical', nugget: 0.02 * zVar, psill: 0.98 * zVar, range: maxLag * 0.7, sse: Infinity };
    for(const mdl of ['spherical', 'exponential', 'gaussian']){
      for(const ts of totSillCand){
        for(const nf of nugFrac){
          const nug = nf * ts, ps = (1 - nf) * ts;
          for(const rng of rangeCand){
            let sse = 0;
            for(const b of bins){
              const pred = variogramEval(mdl, b.h, nug, ps, rng);
              sse += b.count * (pred - b.gamma) * (pred - b.gamma);
            }
            if(sse < best.sse) best = { model: mdl, nugget: nug, psill: ps, range: rng, sse };
          }
        }
      }
    }
    return { bins, maxLag, zVar, fit: best };
  }

  /* ---- 2. ORDINARY KRIGING, THIN-PLATE SPLINE & IDW 2D GRIDDING ---- */
  function buildAxesGrid(xs, ys, opts){
    const nx = Math.max(8, Math.min(90, opts.nx || 36));
    const ny = Math.max(8, Math.min(90, opts.ny || 36));
    const xMin = opts.xMin !== undefined ? opts.xMin : Math.min(...xs);
    const xMax = opts.xMax !== undefined ? opts.xMax : Math.max(...xs);
    const yMin = opts.yMin !== undefined ? opts.yMin : Math.min(...ys);
    const yMax = opts.yMax !== undefined ? opts.yMax : Math.max(...ys);
    const xSpan = Math.max(1e-9, xMax - xMin), ySpan = Math.max(1e-9, yMax - yMin);
    const xGrid = Array.from({length: nx}, (_, ix) => xMin + (ix / (nx - 1)) * xSpan);
    const yGrid = Array.from({length: ny}, (_, iy) => yMin + (iy / (ny - 1)) * ySpan);
    return { nx, ny, xMin, xMax, yMin, yMax, xGrid, yGrid };
  }

  function rippaLooMetrics(invM, rhs, zs){
    // Exact O(n) Rippa (1999) Leave-One-Out residual formula: e_{-i} = alpha_i / invM[i][i]
    const n = zs.length;
    const coef = invM.map(row => dot(row, rhs));
    const predLoo = new Array(n), errLoo = new Array(n);
    let sse = 0, sst = 0;
    const ym = zs.reduce((a, b) => a + b, 0) / n;
    for(let i = 0; i < n; i++){
      const diag = invM[i][i];
      const e = Math.abs(diag) > 1e-13 ? (coef[i] / diag) : 0;
      errLoo[i] = e;
      predLoo[i] = zs[i] - e;
      sse += e * e;
      sst += (zs[i] - ym) * (zs[i] - ym);
    }
    return {
      coef,
      looPred: predLoo,
      looErr: errLoo,
      looRmse: Math.sqrt(sse / n),
      looR2: sst > 0 ? Math.max(-1, 1 - sse / sst) : 0
    };
  }

  function krigingGrid(xs, ys, zs, opts){
    opts = opts || {};
    const n = xs.length;
    if(n < 4) throw new Error('Ordinary Kriging needs at least 4 XYZ points.');
    const vInfo = empiricalVariogram(xs, ys, zs, opts.nBins || 10);
    const mdl = opts.variogramModel && opts.variogramModel !== 'auto' ? opts.variogramModel : vInfo.fit.model;
    const nugget = opts.nugget !== undefined ? opts.nugget : vInfo.fit.nugget;
    const psill = opts.psill !== undefined ? opts.psill : vInfo.fit.psill;
    const range = opts.range !== undefined ? opts.range : vInfo.fit.range;
    const totSill = Math.max(1e-10, nugget + psill);

    // Covariance K_ij = totSill - gamma(h_ij) -> strictly positive definite + 1 Lagrange multiplier row/col
    const M = Array.from({length: n + 1}, () => new Array(n + 1).fill(0));
    for(let i = 0; i < n; i++){
      M[i][n] = M[n][i] = 1;
      for(let j = i; j < n; j++){
        const h = Math.hypot(xs[i] - xs[j], ys[i] - ys[j]);
        const c = (i === j) ? totSill + Math.max(1e-7, 1e-5 * totSill) : (totSill - variogramEval(mdl, h, nugget, psill, range));
        M[i][j] = M[j][i] = c;
      }
    }
    const invM = invertMatrix(M);
    if(!invM) throw new Error('Kriging system singular (duplicate XYZ coordinates).');
    const rhs = zs.concat([0]);
    const loo = rippaLooMetrics(invM, rhs, zs);

    const axes = buildAxesGrid(xs, ys, opts);
    const zMat = Array.from({length: axes.ny}, () => new Array(axes.nx));
    const seMat = Array.from({length: axes.ny}, () => new Array(axes.nx));

    // Dual Kriging formulation: Z(x0) = sum_{i<n} alpha_i * C(h_i0) + mu (stored in loo.coef[n])!
    // Kriging variance sigma^2_OK = C(0) - k0' invM k0
    for(let iy = 0; iy < axes.ny; iy++){
      const y0 = axes.yGrid[iy];
      for(let ix = 0; ix < axes.nx; ix++){
        const x0 = axes.xGrid[ix];
        const k0 = new Array(n + 1);
        let zEst = loo.coef[n];
        for(let i = 0; i < n; i++){
          const h = Math.hypot(x0 - xs[i], y0 - ys[i]);
          const c0 = h < 1e-12 ? totSill : (totSill - variogramEval(mdl, h, nugget, psill, range));
          k0[i] = c0;
          zEst += loo.coef[i] * c0;
        }
        k0[n] = 1;
        let quad = 0;
        for(let a = 0; a <= n; a++) quad += k0[a] * dot(invM[a], k0);
        zMat[iy][ix] = zEst;
        seMat[iy][ix] = Math.sqrt(Math.max(0, totSill - quad));
      }
    }
    const flatZ = zMat.flat();
    return {
      method: 'Ordinary Kriging (' + mdl + ')',
      ...axes, zMat, seMat,
      zMin: Math.min(...flatZ), zMax: Math.max(...flatZ),
      xs: xs.slice(), ys: ys.slice(), zs: zs.slice(),
      variogram: vInfo, modelUsed: mdl, nugget, psill, range,
      looRmse: loo.looRmse, looR2: loo.looR2, looPred: loo.looPred
    };
  }

  function tpsGrid(xs, ys, zs, opts){
    opts = opts || {};
    const n = xs.length;
    if(n < 4) throw new Error('Thin-Plate Spline needs at least 4 non-collinear points.');
    const lam = Math.max(0, opts.smoothing || 0);
    // Normalize x, y to [0, 1] for crisp TPS numerical conditioning
    const x0 = Math.min(...xs), x1 = Math.max(...xs), xr = Math.max(1e-9, x1 - x0);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), yr = Math.max(1e-9, y1 - y0);
    const xn = xs.map(v => (v - x0) / xr), yn = ys.map(v => (v - y0) / yr);

    const phi = r2 => r2 > 1e-18 ? 0.5 * r2 * Math.log(r2) : 0;
    const M = Array.from({length: n + 3}, () => new Array(n + 3).fill(0));
    for(let i = 0; i < n; i++){
      M[i][n] = M[n][i] = 1;
      M[i][n + 1] = M[n + 1][i] = xn[i];
      M[i][n + 2] = M[n + 2][i] = yn[i];
      M[i][i] = lam + 1e-8;
      for(let j = i + 1; j < n; j++){
        const d2 = (xn[i] - xn[j]) * (xn[i] - xn[j]) + (yn[i] - yn[j]) * (yn[i] - yn[j]);
        M[i][j] = M[j][i] = phi(d2);
      }
    }
    const invM = invertMatrix(M);
    if(!invM) throw new Error('TPS matrix singular (collinear points).');
    const rhs = zs.concat([0, 0, 0]);
    const loo = rippaLooMetrics(invM, rhs, zs);
    const c = loo.coef;

    const axes = buildAxesGrid(xs, ys, opts);
    const zMat = Array.from({length: axes.ny}, () => new Array(axes.nx));
    for(let iy = 0; iy < axes.ny; iy++){
      const yq = (axes.yGrid[iy] - y0) / yr;
      for(let ix = 0; ix < axes.nx; ix++){
        const xq = (axes.xGrid[ix] - x0) / xr;
        let v = c[n] + c[n + 1] * xq + c[n + 2] * yq;
        for(let i = 0; i < n; i++){
          const d2 = (xq - xn[i]) * (xq - xn[i]) + (yq - yn[i]) * (yq - yn[i]);
          v += c[i] * phi(d2);
        }
        zMat[iy][ix] = v;
      }
    }
    const flatZ = zMat.flat();
    return {
      method: 'Thin-Plate Spline (lam=' + lam + ')',
      ...axes, zMat, seMat: null,
      zMin: Math.min(...flatZ), zMax: Math.max(...flatZ),
      xs: xs.slice(), ys: ys.slice(), zs: zs.slice(),
      looRmse: loo.looRmse, looR2: loo.looR2, looPred: loo.looPred
    };
  }

  function idwGrid(xs, ys, zs, opts){
    opts = opts || {};
    const n = xs.length, pow = opts.power || 2;
    const axes = buildAxesGrid(xs, ys, opts);
    const evalIdw = (qx, qy, skipIdx) => {
      let num = 0, den = 0;
      for(let i = 0; i < n; i++){
        if(i === skipIdx) continue;
        const d = Math.hypot(qx - xs[i], qy - ys[i]);
        if(d < 1e-11) return zs[i];
        const w = 1 / Math.pow(d, pow);
        num += w * zs[i]; den += w;
      }
      return den > 0 ? num / den : 0;
    };
    const zMat = Array.from({length: axes.ny}, (_, iy) =>
      Array.from({length: axes.nx}, (__, ix) => evalIdw(axes.xGrid[ix], axes.yGrid[iy], -1))
    );
    const looPred = xs.map((x, i) => evalIdw(x, ys[i], i));
    const zm = zs.reduce((a, b) => a + b, 0) / n;
    let sse = 0, sst = 0;
    for(let i = 0; i < n; i++){ sse += (zs[i] - looPred[i]) ** 2; sst += (zs[i] - zm) ** 2; }
    const flatZ = zMat.flat();
    return {
      method: 'Shepard IDW (p=' + pow + ')',
      ...axes, zMat, seMat: null,
      zMin: Math.min(...flatZ), zMax: Math.max(...flatZ),
      xs: xs.slice(), ys: ys.slice(), zs: zs.slice(),
      looRmse: Math.sqrt(sse / n), looR2: sst > 0 ? 1 - sse / sst : 0, looPred
    };
  }

  /* ---- 3. MARCHING SQUARES ISOLINES, BILINEAR SLICE & SURFACE VOLUME ---- */
  function extractIsolines(grid, level){
    const { nx, ny, xGrid, yGrid, zMat } = grid;
    const segs = [];
    const interp = (p1, v1, p2, v2) => {
      const dv = v2 - v1;
      const t = Math.abs(dv) > 1e-12 ? (level - v1) / dv : 0.5;
      return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
    };
    const EDGE_MAP = {
      1:[[3,2]], 2:[[2,1]], 3:[[3,1]], 4:[[0,1]], 5:[[3,0],[1,2]], 6:[[0,2]], 7:[[3,0]],
      8:[[3,0]], 9:[[0,2]], 10:[[3,2],[0,1]], 11:[[0,1]], 12:[[3,1]], 13:[[2,1]], 14:[[3,2]]
    };
    for(let iy = 0; iy < ny - 1; iy++){
      const y0 = yGrid[iy], y1 = yGrid[iy + 1];
      for(let ix = 0; ix < nx - 1; ix++){
        const x0 = xGrid[ix], x1 = xGrid[ix + 1];
        const z00 = zMat[iy][ix], z10 = zMat[iy][ix + 1], z11 = zMat[iy + 1][ix + 1], z01 = zMat[iy + 1][ix];
        const code = (z01 >= level ? 8 : 0) | (z11 >= level ? 4 : 0) | (z10 >= level ? 2 : 0) | (z00 >= level ? 1 : 0);
        if(code === 0 || code === 15) continue;
        const pts = [
          interp([x0, y1], z01, [x1, y1], z11), // top edge 0
          interp([x1, y0], z10, [x1, y1], z11), // right edge 1
          interp([x0, y0], z00, [x1, y0], z10), // bottom edge 2
          interp([x0, y0], z00, [x0, y1], z01)  // left edge 3
        ];
        (EDGE_MAP[code] || []).forEach(([eA, eB]) => segs.push([pts[eA], pts[eB]]));
      }
    }
    return segs;
  }

  function interpGridBilinear(grid, qx, qy){
    const { nx, ny, xGrid, yGrid, zMat } = grid;
    const fx = ((qx - xGrid[0]) / Math.max(1e-12, xGrid[nx - 1] - xGrid[0])) * (nx - 1);
    const fy = ((qy - yGrid[0]) / Math.max(1e-12, yGrid[ny - 1] - yGrid[0])) * (ny - 1);
    const ix = Math.max(0, Math.min(nx - 2, Math.floor(fx)));
    const iy = Math.max(0, Math.min(ny - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - ix)), ty = Math.max(0, Math.min(1, fy - iy));
    const z00 = zMat[iy][ix], z10 = zMat[iy][ix + 1], z01 = zMat[iy + 1][ix], z11 = zMat[iy + 1][ix + 1];
    return (1 - tx) * (1 - ty) * z00 + tx * (1 - ty) * z10 + (1 - tx) * ty * z01 + tx * ty * z11;
  }

  function surfaceSlice(grid, x0, y0, x1, y1, mSamples){
    const m = Math.max(12, mSamples || 64);
    const totalLen = Math.hypot(x1 - x0, y1 - y0);
    const s = [], x = [], y = [], z = [];
    for(let i = 0; i < m; i++){
      const t = i / (m - 1);
      const qx = x0 + t * (x1 - x0), qy = y0 + t * (y1 - y0);
      s.push(t * totalLen); x.push(qx); y.push(qy); z.push(interpGridBilinear(grid, qx, qy));
    }
    let area = 0;
    for(let i = 1; i < m; i++) area += 0.5 * (z[i - 1] + z[i]) * (s[i] - s[i - 1]);
    return { x0, y0, x1, y1, totalLen, s, x, y, z, zMin: Math.min(...z), zMax: Math.max(...z), sliceArea: area };
  }

  function surfaceVolume(grid, baseZ){
    const { nx, ny, xGrid, yGrid, zMat } = grid;
    const bZ = Number.isFinite(baseZ) ? baseZ : 0;
    const dx = (xGrid[nx - 1] - xGrid[0]) / (nx - 1);
    const dy = (yGrid[ny - 1] - yGrid[0]) / (ny - 1);
    const cellA = dx * dy;
    let volPos = 0, volNeg = 0, surfArea = 0, maxZ = -Infinity, minZ = Infinity, maxXY = [0, 0], minXY = [0, 0];
    for(let iy = 0; iy < ny; iy++){
      for(let ix = 0; ix < nx; ix++){
        const z = zMat[iy][ix];
        if(z > maxZ){ maxZ = z; maxXY = [xGrid[ix], yGrid[iy]]; }
        if(z < minZ){ minZ = z; minXY = [xGrid[ix], yGrid[iy]]; }
        if(iy < ny - 1 && ix < nx - 1){
          const zAvg = 0.25 * (zMat[iy][ix] + zMat[iy][ix + 1] + zMat[iy + 1][ix] + zMat[iy + 1][ix + 1]) - bZ;
          if(zAvg >= 0) volPos += zAvg * cellA; else volNeg += (-zAvg) * cellA;
          const dzx = 0.5 * ((zMat[iy][ix + 1] - zMat[iy][ix]) + (zMat[iy + 1][ix + 1] - zMat[iy + 1][ix])) / Math.max(1e-12, dx);
          const dzy = 0.5 * ((zMat[iy + 1][ix] - zMat[iy][ix]) + (zMat[iy + 1][ix + 1] - zMat[iy][ix + 1])) / Math.max(1e-12, dy);
          surfArea += cellA * Math.sqrt(1 + dzx * dzx + dzy * dzy);
        }
      }
    }
    return {
      baseZ: bZ, positiveVol: volPos, negativeVol: volNeg, netVol: volPos - volNeg,
      planarArea: (xGrid[nx - 1] - xGrid[0]) * (yGrid[ny - 1] - yGrid[0]),
      surfaceArea: surfArea,
      maxZ, maxXY, minZ, minXY
    };
  }

  /* ---- 4. 2D MATRIX SMOOTHING, MEDIAN DESPIKE, GRADIENT SLOPE & LAPLACIAN ---- */
  function matrixFilterPro(grid, op, param){
    const { nx, ny, xGrid, yGrid, zMat } = grid;
    const dx = Math.max(1e-12, (xGrid[nx - 1] - xGrid[0]) / (nx - 1));
    const dy = Math.max(1e-12, (yGrid[ny - 1] - yGrid[0]) / (ny - 1));
    const out = Array.from({length: ny}, () => new Array(nx).fill(0));
    if(op === 'gaussian'){
      const sigma = Math.max(0.4, Math.min(4, param || 1.2));
      const rad = Math.ceil(sigma * 2.5);
      const kern = []; let kSum = 0;
      for(let k = -rad; k <= rad; k++){ const w = Math.exp(-0.5 * (k / sigma) * (k / sigma)); kern.push(w); kSum += w; }
      const tmp = Array.from({length: ny}, () => new Array(nx).fill(0));
      for(let iy = 0; iy < ny; iy++){
        for(let ix = 0; ix < nx; ix++){
          let s = 0;
          for(let k = -rad; k <= rad; k++) s += kern[k + rad] * zMat[iy][Math.max(0, Math.min(nx - 1, ix + k))];
          tmp[iy][ix] = s / kSum;
        }
      }
      for(let iy = 0; iy < ny; iy++){
        for(let ix = 0; ix < nx; ix++){
          let s = 0;
          for(let k = -rad; k <= rad; k++) s += kern[k + rad] * tmp[Math.max(0, Math.min(ny - 1, iy + k))][ix];
          out[iy][ix] = s / kSum;
        }
      }
    } else if(op === 'median'){
      for(let iy = 0; iy < ny; iy++){
        for(let ix = 0; ix < nx; ix++){
          const win = [];
          for(let dyi = -1; dyi <= 1; dyi++){
            for(let dxi = -1; dxi <= 1; dxi++) win.push(zMat[Math.max(0, Math.min(ny - 1, iy + dyi))][Math.max(0, Math.min(nx - 1, ix + dxi))]);
          }
          win.sort((a, b) => a - b);
          out[iy][ix] = win[4];
        }
      }
    } else if(op === 'gradient'){
      for(let iy = 0; iy < ny; iy++){
        const ym = Math.max(0, iy - 1), yp = Math.min(ny - 1, iy + 1);
        for(let ix = 0; ix < nx; ix++){
          const xm = Math.max(0, ix - 1), xp = Math.min(nx - 1, ix + 1);
          const gx = (zMat[iy][xp] - zMat[iy][xm]) / Math.max(1e-12, (xp - xm) * dx);
          const gy = (zMat[yp][ix] - zMat[ym][ix]) / Math.max(1e-12, (yp - ym) * dy);
          out[iy][ix] = Math.hypot(gx, gy);
        }
      }
    } else { // Laplacian curvature
      for(let iy = 0; iy < ny; iy++){
        const ym = Math.max(0, iy - 1), yp = Math.min(ny - 1, iy + 1);
        for(let ix = 0; ix < nx; ix++){
          const xm = Math.max(0, ix - 1), xp = Math.min(nx - 1, ix + 1);
          const d2x = (zMat[iy][xp] - 2 * zMat[iy][ix] + zMat[iy][xm]) / (dx * dx);
          const d2y = (zMat[yp][ix] - 2 * zMat[iy][ix] + zMat[ym][ix]) / (dy * dy);
          out[iy][ix] = d2x + d2y;
        }
      }
    }
    const flat = out.flat();
    return {
      ...grid,
      method: grid.method + ' -> ' + op,
      zMat: out, zMin: Math.min(...flat), zMax: Math.max(...flat)
    };
  }

  /* ---- SVG Renderers (Variogram, Publication Contour+Colorbar, Slice Profile) ---- */
  function sfPal(d){ return d ? {bg:'#181e27',ink:'#e2e8f0',sub:'#94a3b8',border:'#64748b',iso:'rgba(241,245,249,0.52)',ptFill:'#0f172a',ptStroke:'#e2e8f0',curve:'#2dd4bf',dot:'#38bdf8'} : {bg:'#fff',ink:'#1e293b',sub:'#334155',border:'#1e293b',iso:'rgba(15,23,42,0.52)',ptFill:'#fff',ptStroke:'#0f172a',curve:'#0d9488',dot:'#0369a1'}; }
  function svgWrap(w, h, inner, dark){
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+(dark?'#181e27':'#fff')+'"/>'+inner+'</svg>';
  }

  function renderContourSvg(grid, opt){
    opt = opt || {};
    const d = opt.dark !== undefined ? !!opt.dark : (document.body.getAttribute('data-theme')==='dark');
    const T = sfPal(d);
    const W = 520, H = 266, pad = { l: 46, r: 78, t: 18, b: 34 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const { nx, ny, xGrid, yGrid, zMat, zMin, zMax } = grid;
    const zSpan = Math.max(1e-12, zMax - zMin);
    const x0 = xGrid[0], xr = Math.max(1e-12, xGrid[nx - 1] - x0);
    const y0 = yGrid[0], yr = Math.max(1e-12, yGrid[ny - 1] - y0);
    const px = x => pad.l + ((x - x0) / xr) * pw;
    const py = y => pad.t + ph * (1 - (y - y0) / yr);

    let out = '';
    const cw = pw / (nx - 1), ch = ph / (ny - 1);
    const cmap = opt.cmap || 'viridis';
    for(let iy = 0; iy < ny - 1; iy++){
      for(let ix = 0; ix < nx - 1; ix++){
        const zc = 0.25 * (zMat[iy][ix] + zMat[iy][ix + 1] + zMat[iy + 1][ix] + zMat[iy + 1][ix + 1]);
        const rx = pad.l + ix * cw, ry = pad.t + ph - (iy + 1) * ch;
        out += '<rect x="'+rx.toFixed(1)+'" y="'+ry.toFixed(1)+'" width="'+(cw + 0.6).toFixed(1)+'" height="'+(ch + 0.6).toFixed(1)+'" fill="'+sampleCmap(cmap, (zc - zMin) / zSpan)+'"/>';
      }
    }

    // Isolines
    const nLev = Math.max(3, Math.min(18, opt.nLevels || 8));
    if(opt.isolines !== false){
      for(let k = 1; k < nLev; k++){
        const lev = zMin + (k / nLev) * zSpan;
        const segs = extractIsolines(grid, lev);
        let d = '';
        segs.forEach(([a, b]) => { d += 'M'+px(a[0]).toFixed(1)+','+py(a[1]).toFixed(1)+' L'+px(b[0]).toFixed(1)+','+py(b[1]).toFixed(1)+' '; });
        if(d) out += '<path d="'+d+'" fill="none" stroke="'+T.iso+'" stroke-width="0.9"/>';
      }
    }

    // Scattered sample points overlay
    if(opt.showPts !== false && grid.xs){
      for(let i = 0; i < grid.xs.length; i++){
        out += '<circle cx="'+px(grid.xs[i]).toFixed(1)+'" cy="'+py(grid.ys[i]).toFixed(1)+'" r="2.6" fill="'+T.ptFill+'" stroke="'+T.ptStroke+'" stroke-width="1"/>';
      }
    }

    // Slice cutline if active
    if(opt.cut){
      out += '<line x1="'+px(opt.cut.x0).toFixed(1)+'" y1="'+py(opt.cut.y0).toFixed(1)+'" x2="'+px(opt.cut.x1).toFixed(1)+'" y2="'+py(opt.cut.y1).toFixed(1)+'" stroke="#f43f5e" stroke-width="2" stroke-dasharray="5,3"/>';
    }

    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+T.border+'"/>';

    // Publication vertical Colorbar
    const cbX = pad.l + pw + 14, cbW = 14, cbH = ph, nSteps = 32;
    for(let s = 0; s < nSteps; s++){
      const t = 1 - s / (nSteps - 1);
      const cy = pad.t + (s / nSteps) * cbH;
      out += '<rect x="'+cbX+'" y="'+cy.toFixed(1)+'" width="'+cbW+'" height="'+(cbH/nSteps + 0.6).toFixed(1)+'" fill="'+sampleCmap(cmap, t)+'"/>';
    }
    out += '<rect x="'+cbX+'" y="'+pad.t+'" width="'+cbW+'" height="'+cbH+'" fill="none" stroke="'+T.border+'"/>';
    for(let t = 0; t <= 4; t++){
      const f = t / 4, val = zMax - f * zSpan, yt = pad.t + f * cbH;
      out += '<text x="'+(cbX+cbW+4)+'" y="'+(yt+3).toFixed(1)+'" font-size="8.8" fill="'+T.sub+'">'+fmt(val, 2)+'</text>';
    }
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-7)+'" font-size="9.5" text-anchor="middle" fill="'+T.sub+'">X ['+fmt(x0,2)+' .. '+fmt(xGrid[nx-1],2)+']  |  Y ['+fmt(y0,2)+' .. '+fmt(yGrid[ny-1],2)+']</text>';
    return svgWrap(W, H, out, d);
  }

  function renderVariogramSvg(grid, viewMode, opt){
    const d = (opt && opt.dark !== undefined) ? !!opt.dark : (document.body.getAttribute('data-theme')==='dark'), T = sfPal(d);
    const W = 520, H = 266, pad = { l: 48, r: 18, t: 20, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    let out = '';
    if(viewMode === 'cv' || !grid.variogram){
      const lo = Math.min(...grid.zs, ...grid.looPred), hi = Math.max(...grid.zs, ...grid.looPred);
      const sp = Math.max(1e-9, hi - lo);
      const px = v => pad.l + ((v - lo) / sp) * pw, py = v => pad.t + ph * (1 - (v - lo) / sp);
      out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+T.border+'"/>';
      out += '<line x1="'+pad.l+'" y1="'+(pad.t+ph)+'" x2="'+(pad.l+pw)+'" y2="'+pad.t+'" stroke="#dc2626" stroke-dasharray="4,3"/>';
      grid.zs.forEach((z, i) => {
        out += '<circle cx="'+px(z).toFixed(1)+'" cy="'+py(grid.looPred[i]).toFixed(1)+'" r="3.4" fill="'+T.dot+'" opacity="0.85"/>';
      });
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+T.sub+'">LOO Cross-Val (RMSE='+fmt(grid.looRmse,3)+', R\u00b2='+grid.looR2.toFixed(3)+')</text>';
      return svgWrap(W, H, out, d);
    }
    const v = grid.variogram;
    const hMax = Math.max(v.maxLag, ...v.bins.map(b => b.h)) * 1.05;
    const gMax = Math.max(grid.nugget + grid.psill, ...v.bins.map(b => b.gamma)) * 1.15;
    const px = h => pad.l + (h / hMax) * pw, py = g => pad.t + ph * (1 - g / gMax);
    out += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+T.border+'"/>';
    let pts = '';
    for(let i = 0; i <= 50; i++){
      const h = (i / 50) * hMax;
      pts += (i ? ' ' : '') + px(h).toFixed(1) + ',' + py(variogramEval(grid.modelUsed, h, grid.nugget, grid.psill, grid.range)).toFixed(1);
    }
    out += '<polyline fill="none" stroke="'+T.curve+'" stroke-width="2" points="'+pts+'"/>';
    v.bins.forEach(b => {
      out += '<circle cx="'+px(b.h).toFixed(1)+'" cy="'+py(b.gamma).toFixed(1)+'" r="4" fill="'+T.dot+'"/>';
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+T.sub+'">Lag Distance h ('+grid.modelUsed+' range='+fmt(grid.range,2)+')</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+T.sub+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Semivariance gamma(h)</text>';
    return svgWrap(W, H, out, d);
  }

  function renderSliceSvg(sl, baseZ, opt){
    const d = (opt && opt.dark !== undefined) ? !!opt.dark : (document.body.getAttribute('data-theme')==='dark'), T = sfPal(d);
    const W = 520, H = 266, pad = { l: 48, r: 18, t: 20, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const lo = Math.min(sl.zMin, baseZ), hi = Math.max(sl.zMax, baseZ), sp = Math.max(1e-9, hi - lo);
    const px = s => pad.l + (s / Math.max(1e-9, sl.totalLen)) * pw;
    const py = z => pad.t + ph * (1 - (z - (lo - 0.08 * sp)) / (1.16 * sp));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+T.border+'"/>';
    const yb = py(baseZ);
    out += '<line x1="'+pad.l+'" y1="'+yb.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+yb.toFixed(1)+'" stroke="#dc2626" stroke-dasharray="4,3"/>';
    const pts = sl.s.map((sv, i) => px(sv).toFixed(1) + ',' + py(sl.z[i]).toFixed(1)).join(' ');
    out += '<polyline fill="none" stroke="'+T.dot+'" stroke-width="2.2" points="'+pts+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="10" text-anchor="middle" fill="'+T.sub+'">Cross-Section Path Distance s (Area = '+fmt(sl.sliceArea,3)+')</text>';
    out += '<text x="13" y="'+(pad.t+ph/2)+'" font-size="10" text-anchor="middle" fill="'+T.sub+'" transform="rotate(-90 13 '+(pad.t+ph/2)+')">Z(s)</text>';
    return svgWrap(W, H, out, d);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'grid', lastGrid = null, lastFilteredGrid = null, lastSlice = null, lastVol = null;
  let gridSvgMode = 'contour';

  function ensureModal(){
    if(modalBuilt && $('psSurfProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psSurfProBack';
    d.innerHTML =
      '<div id="psSurfProBox" role="dialog" aria-label="PlotStudio 2D Kriging, Contour & Surface Pro">' +
        '<div id="psSfHead"><span>PlotStudio 2D Kriging, Contour &amp; Surface Pro <span class="ps-sf-badge">Kriging · TPS · Isolines · Colorbar · Volume · 2D Smooth</span></span><button id="psSfClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psSfTabs">' +
          '<button class="ps-sf-tab active" data-tab="grid" type="button">XYZ Gridding (Kriging / TPS)</button>' +
          '<button class="ps-sf-tab" data-tab="contour" type="button">Filled Contour &amp; Colorbar</button>' +
          '<button class="ps-sf-tab" data-tab="slice" type="button">Cross-Section &amp; Volume</button>' +
          '<button class="ps-sf-tab" data-tab="filt" type="button">2D Filter &amp; Gradient</button>' +
        '</div>' +
        '<div id="psSfBody">' +
          '<div class="ps-sf-pane active" data-pane="grid">' +
            '<div class="ps-sf-card"><div class="ps-sf-grid">' +
              '<div class="ps-sf-field"><label>X Column</label><select id="psSfX"></select></div>' +
              '<div class="ps-sf-field"><label>Y Column</label><select id="psSfY"></select></div>' +
              '<div class="ps-sf-field"><label>Z Column</label><select id="psSfZ"></select></div>' +
              '<div class="ps-sf-field"><label>Interpolator</label><select id="psSfMethod"><option value="kriging" selected>Ordinary Kriging (Auto-Variogram)</option><option value="tps">Thin-Plate Spline (Duchon TPS)</option><option value="idw">Modified Shepard IDW</option></select></div>' +
              '<div class="ps-sf-field"><label>Grid Res (NxN)</label><input id="psSfN" type="number" min="10" max="80" value="32"></div>' +
              '<div class="ps-sf-field"><label>TPS Smooth / IDW p</label><input id="psSfParam" type="number" step="0.1" value="0"></div>' +
              '<div class="ps-sf-field"><button id="psSfGridRun" type="button" class="btn primary" style="height:27px">Compute Grid</button></div>' +
            '</div></div>' +
            '<div id="psSfGridKpis" class="ps-sf-kpis"></div>' +
            '<div class="ps-sf-split"><div id="psSfGridTbl" class="ps-sf-tbl-wrap"></div>' +
              '<div class="ps-sf-svgbox"><div class="ps-sf-subbar"><button class="ps-sf-pill active" data-sfsvg="contour" type="button">Contour + Data</button><button class="ps-sf-pill" data-sfsvg="vario" type="button">Semivariogram</button><button class="ps-sf-pill" data-sfsvg="cv" type="button">LOO Cross-Val</button></div><div id="psSfGridSvg" style="width:100%"></div></div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-sf-pane" data-pane="contour">' +
            '<div class="ps-sf-card"><div class="ps-sf-grid">' +
              '<div class="ps-sf-field"><label>Colormap</label><select id="psSfCmap"><option value="viridis" selected>Viridis (Perceptual)</option><option value="plasma">Plasma</option><option value="inferno">Inferno</option><option value="turbo">Turbo</option><option value="rdbu">RdBu Diverging</option><option value="terrain">Terrain</option><option value="gray">Grayscale</option></select></div>' +
              '<div class="ps-sf-field"><label>Contour Levels</label><input id="psSfLevs" type="number" min="3" max="18" value="9"></div>' +
              '<div class="ps-sf-field"><label>Isolines</label><select id="psSfIso"><option value="1" selected>Show Crisp Isolines</option><option value="0">Heatmap Only</option></select></div>' +
              '<div class="ps-sf-field"><button id="psSfContDraw" type="button" class="btn primary" style="height:27px">Render Publication Map</button></div>' +
            '</div></div>' +
            '<div id="psSfContSvg" class="ps-sf-svgbox" style="min-height:285px"></div>' +
          '</div>' +

          '<div class="ps-sf-pane" data-pane="slice">' +
            '<div class="ps-sf-card"><div class="ps-sf-grid">' +
              '<div class="ps-sf-field"><label>Cutline Mode</label><select id="psSfSlMode"><option value="diag" selected>Diagonal Corner-to-Corner</option><option value="horiz">Horizontal Center Cut</option><option value="vert">Vertical Center Cut</option><option value="custom">Custom (X0,Y0 -> X1,Y1)</option></select></div>' +
              '<div class="ps-sf-field"><label>Custom Endpoints (x0,y0,x1,y1)</label><input id="psSfSlPts" type="text" placeholder="0, 0, 1, 1"></div>' +
              '<div class="ps-sf-field"><label>Reference Base Plane Z0</label><input id="psSfBaseZ" type="number" step="0.1" value="0"></div>' +
              '<div class="ps-sf-field"><button id="psSfSlRun" type="button" class="btn primary" style="height:27px">Slice &amp; Volume</button></div>' +
            '</div></div>' +
            '<div id="psSfSlKpis" class="ps-sf-kpis"></div>' +
            '<div class="ps-sf-split"><div id="psSfSlTbl" class="ps-sf-tbl-wrap"></div><div id="psSfSlSvg" class="ps-sf-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sf-pane" data-pane="filt">' +
            '<div class="ps-sf-card"><div class="ps-sf-grid">' +
              '<div class="ps-sf-field"><label>2D Surface Operation</label><select id="psSfFlOp"><option value="gaussian" selected>2D Gaussian Smooth</option><option value="median">3x3 Median Despike</option><option value="gradient">Gradient Magnitude (Slope)</option><option value="laplacian">Laplacian Curvature</option></select></div>' +
              '<div class="ps-sf-field"><label>Sigma / Kernel Scale</label><input id="psSfFlSig" type="number" min="0.4" max="4" step="0.2" value="1.2"></div>' +
              '<div class="ps-sf-field"><button id="psSfFlRun" type="button" class="btn primary" style="height:27px">Apply 2D Filter</button></div>' +
            '</div></div>' +
            '<div id="psSfFlKpis" class="ps-sf-kpis"></div>' +
            '<div id="psSfFlSvg" class="ps-sf-svgbox" style="min-height:275px"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psSfFoot">' +
          '<span id="psSfStatus" class="ps-sf-status">Ready — choose XYZ columns and compute grid.</span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button id="psSfDockBtn" type="button" class="btn">📌 Dock to Graph</button>' +
            '<button id="psSfSheetBtn" type="button" class="btn">\u2192 Write Slice / XYZ to Sheet</button>' +
            '<button id="psSfReportBtn" type="button" class="btn">Report Sheet</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psSfClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psSfTabs .ps-sf-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psSfTabs .ps-sf-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psSfBody .ps-sf-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderKpis = (targetId, pairs) => {
      $(targetId).innerHTML = pairs.map(([k, v]) => '<div class="ps-sf-kpi"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');
    };

    function drawGridSvg(){
      if(!lastGrid) return;
      if(gridSvgMode === 'contour') $('psSfGridSvg').innerHTML = renderContourSvg(lastGrid, { cmap: $('psSfCmap').value, nLevels: Number($('psSfLevs').value) || 9 });
      else $('psSfGridSvg').innerHTML = renderVariogramSvg(lastGrid, gridSvgMode);
    }

    function runGrid(){
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const xi = Number($('psSfX').value), yi = Number($('psSfY').value), zi = Number($('psSfZ').value);
        const xs = [], ys = [], zs = [];
        for(let r = 0; r < nr; r++){
          const x = parseFloat(cols[xi].values[r]), y = parseFloat(cols[yi].values[r]), z = parseFloat(cols[zi].values[r]);
          if(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)){ xs.push(x); ys.push(y); zs.push(z); }
        }
        const m = $('psSfMethod').value, nG = Math.max(10, Math.min(72, Number($('psSfN').value) || 32)), param = Number($('psSfParam').value) || 0;
        const grid = m === 'tps' ? tpsGrid(xs, ys, zs, { nx: nG, ny: nG, smoothing: Math.max(0, param) })
          : m === 'idw' ? idwGrid(xs, ys, zs, { nx: nG, ny: nG, power: param > 0 ? param : 2 })
          : krigingGrid(xs, ys, zs, { nx: nG, ny: nG });
        lastGrid = grid; lastFilteredGrid = grid;
        renderKpis('psSfGridKpis', [
          ['Points -> Grid', xs.length + ' -> ' + grid.nx + 'x' + grid.ny],
          ['LOO RMSE', fmt(grid.looRmse, 4)],
          ['LOO Q2 / R2', grid.looR2.toFixed(4)],
          ['Z Min .. Max', fmt(grid.zMin, 2) + ' .. ' + fmt(grid.zMax, 2)]
        ]);
        let tbl = '<table class="ps-sf-tbl"><thead><tr><th>Parameter</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Interpolator</td><td>'+esc(grid.method)+'</td></tr>' +
          '<tr><td>LOO Cross-Val RMSE</td><td>'+fmt(grid.looRmse,4)+'</td></tr>' +
          '<tr><td>LOO Cross-Val R2</td><td>'+grid.looR2.toFixed(4)+'</td></tr>';
        if(grid.variogram){
          tbl += '<tr><td>Variogram Nugget / Sill</td><td>'+fmt(grid.nugget,3)+' / '+fmt(grid.nugget+grid.psill,3)+'</td></tr>' +
                 '<tr><td>Variogram Range</td><td>'+fmt(grid.range,3)+'</td></tr>';
        }
        tbl += '</tbody></table>';
        $('psSfGridTbl').innerHTML = tbl;
        drawGridSvg();
        $('psSfContSvg').innerHTML = renderContourSvg(grid, { cmap: $('psSfCmap').value, nLevels: Number($('psSfLevs').value) || 9, isolines: $('psSfIso').value === '1' });
        $('psSfStatus').textContent = grid.method + ' built cleanly (LOO R2 = ' + grid.looR2.toFixed(3) + ').';
      }catch(e){ $('psSfStatus').textContent = 'Gridding notice: ' + e.message; }
    }

    function runContourDraw(){
      if(!lastGrid){ runGrid(); if(!lastGrid) return; }
      $('psSfContSvg').innerHTML = renderContourSvg(lastFilteredGrid || lastGrid, {
        cmap: $('psSfCmap').value,
        nLevels: Number($('psSfLevs').value) || 9,
        isolines: $('psSfIso').value === '1'
      });
    }

    function runSliceVol(){
      if(!lastGrid){ runGrid(); if(!lastGrid) return; }
      const g = lastFilteredGrid || lastGrid;
      const mode = $('psSfSlMode').value;
      const baseZ = Number($('psSfBaseZ').value) || 0;
      let x0 = g.xMin, y0 = g.yMin, x1 = g.xMax, y1 = g.yMax;
      if(mode === 'horiz'){ y0 = y1 = 0.5 * (g.yMin + g.yMax); }
      else if(mode === 'vert'){ x0 = x1 = 0.5 * (g.xMin + g.xMax); }
      else if(mode === 'custom'){
        const p = $('psSfSlPts').value.split(/[,\s]+/).map(Number).filter(Number.isFinite);
        if(p.length >= 4){ x0 = p[0]; y0 = p[1]; x1 = p[2]; y1 = p[3]; }
      }
      const sl = surfaceSlice(g, x0, y0, x1, y1, 64);
      const vol = surfaceVolume(g, baseZ);
      lastSlice = sl; lastVol = vol;
      renderKpis('psSfSlKpis', [
        ['+Volume (> Z0)', fmt(vol.positiveVol, 3)],
        ['Net Volume', fmt(vol.netVol, 3)],
        ['True Surface Area', fmt(vol.surfaceArea, 3)],
        ['Peak Max Z', fmt(vol.maxZ, 3)],
        ['Slice Integral', fmt(sl.sliceArea, 3)]
      ]);
      $('psSfSlTbl').innerHTML = '<table class="ps-sf-tbl"><thead><tr><th>Metric</th><th>Estimate</th></tr></thead><tbody>' +
        '<tr><td>Volume Above Z0 ('+fmt(baseZ,2)+')</td><td>'+fmt(vol.positiveVol,5)+'</td></tr>' +
        '<tr><td>Volume Below Z0</td><td>'+fmt(vol.negativeVol,5)+'</td></tr>' +
        '<tr><td>Net Integral Volume</td><td>'+fmt(vol.netVol,5)+'</td></tr>' +
        '<tr><td>Surface / Planar Area</td><td>'+fmt(vol.surfaceArea,4)+' / '+fmt(vol.planarArea,4)+'</td></tr>' +
        '<tr><td>Peak (X, Y, Z)</td><td>('+fmt(vol.maxXY[0],2)+', '+fmt(vol.maxXY[1],2)+', '+fmt(vol.maxZ,3)+')</td></tr>' +
        '<tr><td>Slice Z Range</td><td>['+fmt(sl.zMin,3)+', '+fmt(sl.zMax,3)+']</td></tr></tbody></table>';
      $('psSfSlSvg').innerHTML = renderSliceSvg(sl, baseZ);
      $('psSfContSvg').innerHTML = renderContourSvg(g, { cmap: $('psSfCmap').value, nLevels: Number($('psSfLevs').value) || 9, cut: sl });
      $('psSfStatus').textContent = 'Volume & slice integrated cleanly (Net V = ' + fmt(vol.netVol, 3) + ').';
    }

    function runFilter2D(){
      if(!lastGrid){ runGrid(); if(!lastGrid) return; }
      const op = $('psSfFlOp').value, sig = Number($('psSfFlSig').value) || 1.2;
      const fg = matrixFilterPro(lastGrid, op, sig);
      lastFilteredGrid = fg;
      renderKpis('psSfFlKpis', [
        ['Operation', op],
        ['Filtered Z Min', fmt(fg.zMin, 4)],
        ['Filtered Z Max', fmt(fg.zMax, 4)],
        ['Span Reduction', ((1 - (fg.zMax - fg.zMin) / Math.max(1e-9, lastGrid.zMax - lastGrid.zMin)) * 100).toFixed(1) + '%']
      ]);
      $('psSfFlSvg').innerHTML = renderContourSvg(fg, { cmap: $('psSfCmap').value, nLevels: Number($('psSfLevs').value) || 9, showPts: false });
      $('psSfStatus').textContent = '2D matrix operation applied: ' + op + '.';
    }

    document.querySelectorAll('[data-sfsvg]').forEach(b => b.onclick = () => {
      gridSvgMode = b.dataset.sfsvg;
      document.querySelectorAll('[data-sfsvg]').forEach(x => x.classList.toggle('active', x === b));
      drawGridSvg();
    });
    $('psSfGridRun').onclick = runGrid;
    $('psSfContDraw').onclick = runContourDraw;
    $('psSfSlRun').onclick = runSliceVol;
    $('psSfFlRun').onclick = runFilter2D;

    $('psSfDockBtn').onclick = () => {
      if(!lastGrid || !window.PSK || !window.PSK.dockSvg) return;
      const cmap=$('psSfCmap').value, nLev=Number($('psSfLevs').value)||9, iso=$('psSfIso').value==='1', curTab=activeTab, vMode=gridSvgMode;
      const fn = curTab==='slice' && lastSlice
        ? ({dark}) => renderSliceSvg(lastSlice, Number($('psSfBaseZ').value)||0, {dark})
        : (curTab==='grid' && vMode!=='contour')
          ? ({dark}) => renderVariogramSvg(lastGrid, vMode, {dark})
          : ({dark}) => renderContourSvg(curTab==='filt'&&lastFilteredGrid?lastFilteredGrid:lastGrid, {cmap, nLevels:nLev, isolines:iso, dark});
      window.PSK.dockSvg('surface_' + curTab, 'Surface Pro — ' + curTab.toUpperCase(), fn);
      d.classList.remove('open');
    };
    $('psSfSheetBtn').onclick = () => {
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function') return;
      if(activeTab === 'slice' && lastSlice){
        H2.addCols([['Slice_Dist', lastSlice.s, 'X'], ['Slice_X', lastSlice.x], ['Slice_Y', lastSlice.y], ['Slice_Z', lastSlice.z]], 'Cross-section profile written to worksheet.');
      } else if(lastGrid){
        const xsOut = [], ysOut = [], zsOut = [];
        const g = lastFilteredGrid || lastGrid;
        for(let iy = 0; iy < g.ny; iy++) for(let ix = 0; ix < g.nx; ix++){ xsOut.push(g.xGrid[ix]); ysOut.push(g.yGrid[iy]); zsOut.push(g.zMat[iy][ix]); }
        H2.addCols([['Grid_X', xsOut, 'X'], ['Grid_Y', ysOut], ['Grid_Z', zsOut]], 'Gridded surface XYZ columns written to worksheet.');
      }
    };

    $('psSfReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      const body = activeTab === 'slice' ? $('psSfSlTbl').innerHTML : $('psSfGridTbl').innerHTML;
      window.psCreateReportSheet({ title: '2D Surface & Kriging Pro', category: 'SURFACE PRO', html: body || '<p>Compute a 2D surface grid first.</p>' });
      $('psSfStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const opts = cols.map((c,i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      ['psSfX','psSfY','psSfZ'].forEach((id, idx) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(idx, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'grid';
    const b = document.querySelector('#psSfTabs .ps-sf-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psSurfProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psBiostatProBtn') || $('psMvarProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psSurfProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psSurfProBtn'; b.className = 'btn';
      b.textContent = 'Kriging & Contour Pro...';
      b.title = 'Open PlotStudio 2D Kriging, Thin-Plate Spline, Contour Colorbar, Volume & Slicer Pro';
      b.onclick = () => open({ tab: 'grid' });
      prevBtn.parentElement.appendChild(b);
    }
    const g3d = $('mGr3dSub_drop');
    if(g3d && !$('mGrSurfPro')){
      const gb = document.createElement('button');
      gb.type = 'button'; gb.id = 'mGrSurfPro';
      gb.textContent = 'Kriging, Contour & Slicer Pro...';
      gb.onclick = () => open({ tab: 'grid' });
      g3d.appendChild(gb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psSurfProMenuAdded){
      window.__psSurfProMenuAdded = true;
      window._psAnalysis.add('2D Kriging / TPS Gridding & Contour Pro...', () => open({ tab: 'grid' }));
      window._psAnalysis.add('Surface Volume & Cross-Section Slicer...', () => open({ tab: 'slice' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 150);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_SURFACE_PRO = {
    variogramEval, empiricalVariogram,
    krigingGrid, tpsGrid, idwGrid,
    extractIsolines, interpGridBilinear, surfaceSlice, surfaceVolume, matrixFilterPro,
    open, installHooks
  };
  window.psOriginR2Step09Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v156', 266, 'PlotStudio Round 2 Step 9/10: 2D Ordinary Kriging (Variogram fit + uncertainty + Rippa LOO), Thin-Plate Spline, Marching-Squares Filled Contour + Colorbar SVG, Surface Volume/Area Integration & Cross-Section Slicer');
  }
})();
