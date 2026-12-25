/* ===== PlotStudio Round 4 Step 7/10: Bayesian Inference, MCMC & BCa Bootstrap Pro (PS_BAYESIAN_MCMC_PRO) ===== */
(function(){
  if(window.PS_BAYESIAN_MCMC_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- PRNG, Gamma, Normal Quantiles & HDI ---- */
  function makeRng(seed){
    let s = (Number(seed) || 1337) >>> 0;
    const u = () => {
      s += 0x6D2B79F5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const norm = () => {
      const a = Math.max(1e-12, u()), b = u();
      return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
    };
    const gamma = shape => {
      if(shape < 1) return gamma(shape + 1) * Math.pow(Math.max(1e-12, u()), 1 / shape);
      const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
      for(;;){
        let x, v;
        do { x = norm(); v = 1 + c * x; } while(v <= 0);
        v = v * v * v;
        const r = u();
        if(r < 1 - 0.0331 * x * x * x * x) return d * v;
        if(Math.log(Math.max(1e-12, r)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
      }
    };
    const beta = (a, b) => { const g1 = gamma(a), g2 = gamma(b); return g1 / Math.max(1e-18, g1 + g2); };
    return { u, norm, gamma, beta };
  }

  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  const logBeta = (a, b) => logGamma(a) + logGamma(b) - logGamma(a + b);

  function erf(x){
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function normInv(p){
    if(p <= 0) return -8; if(p >= 1) return 8;
    let lo = -8, hi = 8;
    for(let i = 0; i < 48; i++){ const m = 0.5 * (lo + hi); if(normCdf(m) < p) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }

  function hdi95(samples, credMass){
    const m = credMass || 0.95;
    const s = samples.slice().sort((a, b) => a - b);
    const n = s.length, ciLen = Math.max(1, Math.floor(m * n));
    if(ciLen >= n) return [s[0], s[n - 1]];
    let minW = Infinity, bestLo = s[0], bestHi = s[n - 1];
    for(let i = 0; i <= n - ciLen; i++){
      const w = s[i + ciLen - 1] - s[i];
      if(w < minW){ minW = w; bestLo = s[i]; bestHi = s[i + ciLen - 1]; }
    }
    return [bestLo, bestHi];
  }

  function computeEss(chain){
    const n = chain.length; if(n < 10) return n;
    const mn = chain.reduce((a, b) => a + b, 0) / n;
    let c0 = 0; for(let i = 0; i < n; i++) c0 += Math.pow(chain[i] - mn, 2);
    if(c0 <= 0) return n;
    let sumRho = 0;
    for(let k = 1; k < Math.min(80, Math.floor(n / 4)); k++){
      let ck = 0; for(let i = k; i < n; i++) ck += (chain[i] - mn) * (chain[i - k] - mn);
      const r = ck / c0;
      if(r <= 0.02) break;
      sumRho += r;
    }
    return Math.max(1, Math.round(n / (1 + 2 * sumRho)));
  }

  /* ---- 1. ADAPTIVE METROPOLIS-HASTINGS BAYESIAN LINEAR REGRESSION ---- */
  function bayesianMcmcPro(x, y, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < x.length; i++) if(Number.isFinite(x[i]) && Number.isFinite(y[i])) pts.push([x[i], y[i]]);
    const n = pts.length;
    if(n < 4) throw new Error('Bayesian MCMC regression needs at least 4 (X, Y) points.');
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);

    // Initialize via OLS & center X internally for uncorrelated slope/intercept mixing!
    const xm = xs.reduce((a, b) => a + b, 0) / n, ym = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, sxy = 0; for(let i = 0; i < n; i++){ sxx += Math.pow(xs[i] - xm, 2); sxy += (xs[i] - xm) * (ys[i] - ym); }
    const b1Ols = sxx > 0 ? sxy / sxx : 0, b0COls = ym;
    const sse0 = xs.reduce((s, xi, i) => s + Math.pow(ys[i] - (b0COls + b1Ols * (xi - xm)), 2), 0);
    const sigOls = Math.max(1e-4, Math.sqrt(sse0 / Math.max(1, n - 2)));

    const priorSlopeMean = Number(opts.priorSlopeMean) || 0;
    const priorSlopeSd = Number(opts.priorSlopeSd) > 0 ? Number(opts.priorSlopeSd) : 1e3;
    const rng = makeRng(opts.seed || 4242);

    const logPost = (b0c, b1, logSig) => {
      const sig = Math.exp(Math.max(-12, Math.min(12, logSig)));
      const inv2s2 = 0.5 / (sig * sig);
      let sse = 0;
      for(let i = 0; i < n; i++){
        const res = ys[i] - (b0c + b1 * (xs[i] - xm));
        sse += res * res;
      }
      const ll = -n * Math.log(sig) - sse * inv2s2;
      const lp = -0.5 * Math.pow((b1 - priorSlopeMean) / priorSlopeSd, 2) - 0.5 * Math.pow(b0c / 1e4, 2);
      return ll + lp;
    };

    const burn = Math.max(200, Number(opts.burnIn) || 800);
    const nDraws = Math.max(500, Number(opts.nSamples) || 2500);
    let b0c = b0COls, b1 = b1Ols, lSig = Math.log(sigOls);
    let curLp = logPost(b0c, b1, lSig);

    const seB0 = sigOls / Math.sqrt(n), seB1 = sigOls / Math.sqrt(Math.max(1e-12, sxx)), seLS = 1 / Math.sqrt(2 * n);
    let sB0 = 2.0 * seB0, sB1 = 2.0 * seB1, sLS = 2.0 * seLS;
    let a0 = 0, a1 = 0, a2 = 0;
    const drawsB0 = [], drawsB1 = [], drawsSig = [];

    const totalIters = burn + nDraws;
    for(let it = 0; it < totalIters; it++){
      const p0 = b0c + sB0 * rng.norm();
      const lp0 = logPost(p0, b1, lSig);
      if(Math.log(Math.max(1e-12, rng.u())) < (lp0 - curLp)){ b0c = p0; curLp = lp0; a0++; }

      const p1 = b1 + sB1 * rng.norm();
      const lp1 = logPost(b0c, p1, lSig);
      if(Math.log(Math.max(1e-12, rng.u())) < (lp1 - curLp)){ b1 = p1; curLp = lp1; a1++; }

      const p2 = lSig + sLS * rng.norm();
      const lp2 = logPost(b0c, b1, p2);
      if(Math.log(Math.max(1e-12, rng.u())) < (lp2 - curLp)){ lSig = p2; curLp = lp2; a2++; }

      if(it < burn && (it + 1) % 100 === 0){
        if(a0 < 30) sB0 *= 0.72; else if(a0 > 55) sB0 *= 1.32;
        if(a1 < 30) sB1 *= 0.72; else if(a1 > 55) sB1 *= 1.32;
        if(a2 < 30) sLS *= 0.72; else if(a2 > 55) sLS *= 1.32;
        a0 = 0; a1 = 0; a2 = 0;
      }
      if(it >= burn){
        drawsB0.push(b0c - b1 * xm);
        drawsB1.push(b1);
        drawsSig.push(Math.exp(lSig));
      }
    }

    const stats = arr => {
      const mn = arr.reduce((a, b) => a + b, 0) / arr.length;
      const sd = Math.sqrt(arr.reduce((s, v) => s + (v - mn) * (v - mn), 0) / (arr.length - 1));
      const sr = arr.slice().sort((a, b) => a - b);
      const h = sr.length >> 1, med = sr.length % 2 ? sr[h] : (sr[h - 1] + sr[h]) / 2;
      return { mean: mn, median: med, sd, hdi95: hdi95(arr, 0.95), ess: computeEss(arr) };
    };

    const pSlopeNeg = drawsB1.filter(v => v > 0).length / drawsB1.length;
    return {
      n, nDraws, xs, ys,
      intercept: stats(drawsB0),
      slope: stats(drawsB1),
      sigma: stats(drawsSig),
      probSlopeGt0: pSlopeNeg,
      drawsB0, drawsB1, drawsSig
    };
  }

  /* ---- 2. BETA-BINOMIAL BAYESIAN A/B PROPORTION & BAYES FACTOR ---- */
  function bayesBetaAbPro(succA, totA, succB, totB, opts){
    opts = opts || {};
    const a0 = Number(opts.priorAlpha) || 1.0, b0 = Number(opts.priorBeta) || 1.0;
    const kA = Math.max(0, Math.round(succA)), nA = Math.max(kA, Math.round(totA));
    const kB = Math.max(0, Math.round(succB)), nB = Math.max(kB, Math.round(totB));
    if(nA < 1 || nB < 1) throw new Error('Beta-Binomial trials nA, nB must be >= 1.');

    const alA = a0 + kA, beA = b0 + (nA - kA);
    const alB = a0 + kB, beB = b0 + (nB - kB);
    const rng = makeRng(opts.seed || 777);
    const nSim = 12000;
    const diffs = [];
    let bWins = 0;
    for(let i = 0; i < nSim; i++){
      const pA = rng.beta(alA, beA), pB = rng.beta(alB, beB);
      if(pB > pA) bWins++;
      diffs.push(pB - pA);
    }
    const probBGtA = bWins / nSim;
    const diffMean = diffs.reduce((a, b) => a + b, 0) / nSim;
    const bf10 = Math.exp(logBeta(alA, beA) + logBeta(alB, beB) - logBeta(a0, b0) - logBeta(a0 + kA + kB, b0 + (nA - kA) + (nB - kB)));

    return {
      meanA: alA / (alA + beA), meanB: alB / (alB + beB),
      alA, beA, alB, beB,
      probBGtA, diffMean, diffHdi95: hdi95(diffs, 0.95), bf10, diffs
    };
  }

  /* ---- 3. BCa NONPARAMETRIC BOOTSTRAP ---- */
  function bcaBootstrapPro(values, opts){
    opts = opts || {};
    const x = values.filter(Number.isFinite);
    const n = x.length;
    if(n < 5) throw new Error('BCa Bootstrap needs at least 5 observations.');
    const statKey = opts.stat || 'mean'; // mean | median | sd
    const statFn = arr => {
      const m = arr.length;
      if(statKey === 'median'){ const sr = arr.slice().sort((a, b) => a - b); return m % 2 ? sr[(m - 1) >> 1] : 0.5 * (sr[m / 2 - 1] + sr[m / 2]); }
      const mn = arr.reduce((a, b) => a + b, 0) / m;
      if(statKey === 'sd') return Math.sqrt(arr.reduce((s, v) => s + (v - mn) * (v - mn), 0) / Math.max(1, m - 1));
      return mn;
    };

    const thetaHat = statFn(x);
    const B = Math.max(300, Math.min(8000, Number(opts.nBoot) || 2000));
    const rng = makeRng(opts.seed || 9001);
    const boots = [];
    for(let b = 0; b < B; b++){
      const samp = new Array(n);
      for(let i = 0; i < n; i++) samp[i] = x[Math.floor(rng.u() * n)];
      boots.push(statFn(samp));
    }
    const bootMean = boots.reduce((a, b) => a + b, 0) / B;
    const bootSe = Math.sqrt(boots.reduce((s, v) => s + (v - bootMean) * (v - bootMean), 0) / (B - 1));

    // Bias-correction z0
    const propLess = boots.filter(v => v < thetaHat).length / B;
    const z0 = normInv(Math.max(1e-4, Math.min(1 - 1e-4, propLess)));

    // Jackknife acceleration a
    const jack = [];
    for(let i = 0; i < n; i++) jack.push(statFn(x.slice(0, i).concat(x.slice(i + 1))));
    const jMean = jack.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for(let i = 0; i < n; i++){
      const d = jMean - jack[i];
      num += d * d * d; den += d * d;
    }
    const accelA = den > 1e-18 ? num / (6 * Math.pow(den, 1.5)) : 0;

    const adjAlpha = zA => {
      const t = z0 + zA;
      return normCdf(z0 + t / Math.max(0.05, 1 - accelA * t));
    };
    const pLo = Math.max(0.001, Math.min(0.49, adjAlpha(-1.95996)));
    const pHi = Math.max(0.51, Math.min(0.999, adjAlpha(1.95996)));
    const sBoot = boots.slice().sort((a, b) => a - b);
    return {
      n, B, stat: statKey, est: thetaHat, bootMean, bootSe, bias: bootMean - thetaHat,
      z0, accelA, ci95BCa: [sBoot[Math.floor(pLo * (B - 1))], sBoot[Math.floor(pHi * (B - 1))]],
      boots
    };
  }

  /* ---- SVG Renderers ---- */
  function byPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#64748b', inHdi: '#8b5cf6', outHdi: '#475569', mean: '#f87171', hdi: '#34d399' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', inHdi: '#6d28d9', outHdi: '#cbd5e1', mean: '#dc2626', hdi: '#059669' };
  }
  function svgWrap(w, h, inner){
    const p = byPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderPostHistSvg(arr, hdi, mean, title){
    const p = byPal(), W = 450, H = 250, pad = { l: 42, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = __psMin(arr), xHi = __psMax(arr), sp = Math.max(1e-12, xHi - xLo);
    const nBins = 24, bins = new Array(nBins).fill(0);
    arr.forEach(v => { const b = Math.min(nBins - 1, Math.max(0, Math.floor(((v - xLo) / sp) * nBins))); bins[b]++; });
    const yMax = Math.max(__psMax(bins), 1) * 1.1;
    const px = v => pad.l + ((v - xLo) / sp) * pw, py = c => pad.t + ph * (1 - c / yMax);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    const bw = pw / nBins;
    bins.forEach((c, i) => {
      const xc = xLo + (i + 0.5) * (sp / nBins);
      const inHdi = xc >= hdi[0] && xc <= hdi[1];
      out += '<rect x="'+(pad.l + i * bw + 0.5).toFixed(1)+'" y="'+py(c).toFixed(1)+'" width="'+Math.max(2, bw - 1).toFixed(1)+'" height="'+(pad.t + ph - py(c)).toFixed(1)+'" fill="'+(inHdi ? p.inHdi : p.outHdi)+'"/>';
    });
    out += '<line x1="'+px(mean).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(mean).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="'+p.mean+'" stroke-width="1.8"/>';
    out += '<line x1="'+px(hdi[0]).toFixed(1)+'" y1="'+(pad.t+ph-6)+'" x2="'+px(hdi[1]).toFixed(1)+'" y2="'+(pad.t+ph-6)+'" stroke="'+p.hdi+'" stroke-width="3.5"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">'+esc(title)+' (Mean='+fmt(mean,4)+', 95% HDI=['+fmt(hdi[0],3)+', '+fmt(hdi[1],3)+'])</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'mcmc', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psBayesProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psBayesProBack';
    d.innerHTML =
      '<div id="psBayesProBox" role="dialog" aria-label="PlotStudio Bayesian MCMC & BCa Bootstrap Pro">' +
        '<div id="psByHead"><span>PlotStudio Bayesian Inference, MCMC &amp; BCa Bootstrap Pro <span class="ps-by-badge">Metropolis-Hastings 95% HDI · Beta-Binomial A/B BF10 · BCa Jackknife Bootstrap</span></span><button id="psByClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psByTabs">' +
          '<button class="ps-by-tab active" data-tab="mcmc" type="button">Bayesian MCMC Regression</button>' +
          '<button class="ps-by-tab" data-tab="ab" type="button">Beta-Binomial A/B Bayes Factor</button>' +
          '<button class="ps-by-tab" data-tab="boot" type="button">BCa Bootstrap CI</button>' +
        '</div>' +
        '<div id="psByBody">' +
          '<div class="ps-by-pane active" data-pane="mcmc">' +
            '<div class="ps-by-card"><div class="ps-by-grid">' +
              '<div class="ps-by-fld"><label>Predictor X Col</label><select id="psByMcX"></select></div>' +
              '<div class="ps-by-fld"><label>Response Y Col</label><select id="psByMcY"></select></div>' +
              '<div class="ps-by-fld"><label>MCMC Draws</label><input id="psByMcN" type="number" min="500" max="10000" step="500" value="2500"></div>' +
              '<div class="ps-by-fld"><label>Prior Slope SD</label><input id="psByMcPr" type="number" min="0.1" step="1" value="100"></div>' +
              '<div class="ps-by-fld"><button id="psByMcRun" type="button" class="btn primary" style="height:27px">Sample Posterior</button></div>' +
            '</div></div>' +
            '<div id="psByMcKpis" class="ps-by-kpis"></div>' +
            '<div class="ps-by-split"><div id="psByMcTbl" class="ps-by-tbl-wrap"></div><div id="psByMcSvg" class="ps-by-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-by-pane" data-pane="ab">' +
            '<div class="ps-by-card"><div class="ps-by-grid">' +
              '<div class="ps-by-fld"><label>Successes A / Trials A</label><input id="psByAbA" type="text" value="42, 200"></div>' +
              '<div class="ps-by-fld"><label>Successes B / Trials B</label><input id="psByAbB" type="text" value="65, 200"></div>' +
              '<div class="ps-by-fld"><label>Prior Beta(a, b)</label><input id="psByAbP" type="text" value="1, 1"></div>' +
              '<div class="ps-by-fld"><button id="psByAbRun" type="button" class="btn primary" style="height:27px">Compute A/B Posterior</button></div>' +
            '</div></div>' +
            '<div id="psByAbKpis" class="ps-by-kpis"></div>' +
            '<div class="ps-by-split"><div id="psByAbTbl" class="ps-by-tbl-wrap"></div><div id="psByAbSvg" class="ps-by-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-by-pane" data-pane="boot">' +
            '<div class="ps-by-card"><div class="ps-by-grid">' +
              '<div class="ps-by-fld"><label>Sample Column</label><select id="psByBtCol"></select></div>' +
              '<div class="ps-by-fld"><label>Statistic</label><select id="psByBtStat"><option value="mean" selected>Mean</option><option value="median">Median</option><option value="sd">Std Dev (s)</option></select></div>' +
              '<div class="ps-by-fld"><label>Resamples B</label><input id="psByBtB" type="number" min="300" max="8000" step="200" value="2000"></div>' +
              '<div class="ps-by-fld"><button id="psByBtRun" type="button" class="btn primary" style="height:27px">Run BCa Bootstrap</button></div>' +
            '</div></div>' +
            '<div id="psByBtKpis" class="ps-by-kpis"></div>' +
            '<div class="ps-by-split"><div id="psByBtTbl" class="ps-by-tbl-wrap"></div><div id="psByBtSvg" class="ps-by-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psByFoot">' +
          '<span id="psByStatus" class="ps-by-status">Ready — run Bayesian MCMC, Beta-Binomial A/B, or BCa Bootstrap.</span>' +
          '<button id="psByReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psByClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psByTabs .ps-by-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psByTabs .ps-by-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psByBody .ps-by-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getNumCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      const out = []; for(let r = 0; r < nr; r++){ const v = parseFloat(cols[ci].values[r]); if(Number.isFinite(v)) out.push(v); }
      return out;
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-by-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psByMcRun').onclick = () => {
      try{
        const mc = bayesianMcmcPro(getNumCol(Number($('psByMcX').value)), getNumCol(Number($('psByMcY').value)), { nSamples: $('psByMcN').value, priorSlopeSd: $('psByMcPr').value });
        renderKpis('psByMcKpis', [
          ['Slope Mean', fmt(mc.slope.mean, 4) + ' (ESS ' + mc.slope.ess + ')', 'ps-by-ok'],
          ['Slope 95% HDI', '[' + fmt(mc.slope.hdi95[0], 3) + ', ' + fmt(mc.slope.hdi95[1], 3) + ']'],
          ['Intercept Mean', fmt(mc.intercept.mean, 4)],
          ['P(Slope > 0)', (100 * mc.probSlopeGt0).toFixed(1) + '%']
        ]);
        lastResHtml = '<table class="ps-by-tbl"><thead><tr><th>Parameter</th><th>Posterior Mean</th><th>95% HDI</th><th>ESS</th></tr></thead><tbody>' +
          '<tr><td>Slope b1</td><td>'+fmt(mc.slope.mean,4)+'</td><td>['+fmt(mc.slope.hdi95[0],3)+', '+fmt(mc.slope.hdi95[1],3)+']</td><td>'+mc.slope.ess+'</td></tr>' +
          '<tr><td>Intercept b0</td><td>'+fmt(mc.intercept.mean,4)+'</td><td>['+fmt(mc.intercept.hdi95[0],3)+', '+fmt(mc.intercept.hdi95[1],3)+']</td><td>'+mc.intercept.ess+'</td></tr>' +
          '<tr><td>Noise sigma</td><td>'+fmt(mc.sigma.mean,4)+'</td><td>['+fmt(mc.sigma.hdi95[0],3)+', '+fmt(mc.sigma.hdi95[1],3)+']</td><td>'+mc.sigma.ess+'</td></tr></tbody></table>';
        $('psByMcTbl').innerHTML = lastResHtml;
        $('psByMcSvg').innerHTML = renderPostHistSvg(mc.drawsB1, mc.slope.hdi95, mc.slope.mean, 'Posterior Slope b1');
        $('psByStatus').textContent = 'MCMC sampled ' + mc.nDraws + ' draws (Slope 95% HDI [' + fmt(mc.slope.hdi95[0], 3) + ', ' + fmt(mc.slope.hdi95[1], 3) + ']).';
      }catch(e){ $('psByStatus').textContent = 'MCMC notice: ' + e.message; }
    };

    $('psByAbRun').onclick = () => {
      try{
        const [kA, nA] = ($('psByAbA').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number);
        const [kB, nB] = ($('psByAbB').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number);
        const [a0, b0] = ($('psByAbP').value || '1,1').trim().split(/[,\s]+/).filter(Boolean).map(Number);
        const ab = bayesBetaAbPro(kA, nA, kB, nB, { priorAlpha: a0 || 1, priorBeta: b0 || 1 });
        renderKpis('psByAbKpis', [
          ['P(p_B > p_A)', (100 * ab.probBGtA).toFixed(2) + '%', 'ps-by-ok'],
          ['Bayes Factor BF10', fmt(ab.bf10, 3)],
          ['Uplift Mean', fmt(ab.diffMean, 4)],
          ['Uplift 95% HDI', '[' + fmt(ab.diffHdi95[0], 3) + ', ' + fmt(ab.diffHdi95[1], 3) + ']']
        ]);
        lastResHtml = '<table class="ps-by-tbl"><thead><tr><th>Metric</th><th>Posterior Value</th></tr></thead><tbody>' +
          '<tr><td>Posterior p_A / p_B</td><td>'+(100*ab.meanA).toFixed(2)+'% / '+(100*ab.meanB).toFixed(2)+'%</td></tr>' +
          '<tr><td>P(p_B &gt; p_A)</td><td>'+(100*ab.probBGtA).toFixed(2)+'%</td></tr>' +
          '<tr><td>Uplift (p_B - p_A) 95% HDI</td><td>['+fmt(ab.diffHdi95[0],4)+', '+fmt(ab.diffHdi95[1],4)+']</td></tr>' +
          '<tr><td>Exact Bayes Factor BF10</td><td>'+fmt(ab.bf10,4)+'</td></tr></tbody></table>';
        $('psByAbTbl').innerHTML = lastResHtml;
        $('psByAbSvg').innerHTML = renderPostHistSvg(ab.diffs, ab.diffHdi95, ab.diffMean, 'Uplift (p_B - p_A)');
        $('psByStatus').textContent = 'Beta-Binomial A/B complete: P(p_B > p_A) = ' + (100 * ab.probBGtA).toFixed(1) + '%.';
      }catch(e){ $('psByStatus').textContent = 'A/B notice: ' + e.message; }
    };

    $('psByBtRun').onclick = () => {
      try{
        const bt = bcaBootstrapPro(getNumCol(Number($('psByBtCol').value)), { stat: $('psByBtStat').value, nBoot: $('psByBtB').value });
        renderKpis('psByBtKpis', [
          ['Estimate', fmt(bt.est, 4), 'ps-by-ok'],
          ['Boot SE / Bias', fmt(bt.bootSe, 4) + ' / ' + fmt(bt.bias, 4)],
          ['95% BCa CI', '[' + fmt(bt.ci95BCa[0], 4) + ', ' + fmt(bt.ci95BCa[1], 4) + ']'],
          ['z0 / Accel a', fmt(bt.z0, 3) + ' / ' + fmt(bt.accelA, 4)]
        ]);
        lastResHtml = '<table class="ps-by-tbl"><thead><tr><th>BCa Bootstrap ('+esc(bt.stat)+')</th><th>Value</th></tr></thead><tbody>' +
          '<tr><td>Observed Statistic</td><td>'+fmt(bt.est,5)+'</td></tr>' +
          '<tr><td>Bootstrap SE / Bias</td><td>'+fmt(bt.bootSe,5)+' / '+fmt(bt.bias,5)+'</td></tr>' +
          '<tr><td>95% BCa Confidence Interval</td><td>['+fmt(bt.ci95BCa[0],5)+', '+fmt(bt.ci95BCa[1],5)+']</td></tr>' +
          '<tr><td>Bias z0 / Acceleration a</td><td>'+fmt(bt.z0,4)+' / '+fmt(bt.accelA,5)+'</td></tr></tbody></table>';
        $('psByBtTbl').innerHTML = lastResHtml;
        $('psByBtSvg').innerHTML = renderPostHistSvg(bt.boots, bt.ci95BCa, bt.est, 'BCa Bootstrap (' + bt.stat + ')');
        $('psByStatus').textContent = 'BCa Bootstrap complete (B=' + bt.B + ').';
      }catch(e){ $('psByStatus').textContent = 'Bootstrap notice: ' + e.message; }
    };

    $('psByReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Bayesian / BCa Pro (' + activeTab.toUpperCase() + ')', category: 'BAYESIAN MCMC', html: lastResHtml || '<p>Run an inference first.</p>' });
      $('psByStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      [['psByMcX',0],['psByMcY',1],['psByBtCol',Math.min(1, Math.max(0, cols.length - 1))]].forEach(([id, def]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(def, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'mcmc';
    const b = document.querySelector('#psByTabs .ps-by-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psBayesProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psOptSolverBtn') || $('psSpecPlotsBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psBayesProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psBayesProBtn'; b.className = 'btn';
      b.textContent = 'Bayesian / MCMC / BCa...';
      b.title = 'Metropolis-Hastings Bayesian Regression (95% HDI), Beta-Binomial A/B BF10 & BCa Bootstrap';
      b.onclick = () => open({ tab: 'mcmc' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnBayesPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnBayesPro';
      mb.textContent = 'Bayesian MCMC Regression & BCa Bootstrap...';
      mb.onclick = () => open({ tab: 'mcmc' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psBayesMenuAdded){
      window.__psBayesMenuAdded = true;
      window._psAnalysis.add('Bayesian Inference (MCMC 95% HDI, A/B Bayes Factor, BCa)...', () => open({ tab: 'mcmc' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_BAYESIAN_MCMC_PRO = {
    bayesianMcmcPro, bayesBetaAbPro, bcaBootstrapPro, hdi95,
    open, installHooks
  };
  window.psOriginR4Step07Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v174', 284, 'PlotStudio Round 4 Step 7/10: Bayesian Pro — Metropolis-Hastings 95% HDI, Beta-Binomial BF10 & BCa Bootstrap');
  }
})();
