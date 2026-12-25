/* ===== PlotStudio Round 2 — Step 4/10: PlotStudio NLFit Pro (Global Multi-Curve Fit, Orthogonal X+Y Effective Variance Weighting, Delta-Method CI/PI Bands, Asymmetric EMG Peak Deconvolution & Residual Diagnostics) ===== */
(function(){
  if(window.__psR2Step04Done) return;
  window.__psR2Step04Done = true;

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, sig) => {
    if(!isFinite(v)) return '—';
    const av = Math.abs(v);
    if(av === 0) return '0';
    if(av >= 1e5 || (av > 0 && av < 1e-4)) return v.toExponential(Math.max(2, (sig || 5) - 2));
    return Number(v.toPrecision(sig || 6)).toString();
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* Abramowitz & Stegun erfcx(z) = exp(z^2)*erfc(z) for z >= 0 (max err < 1.5e-7) */
  function erfcxPos(z){
    const t = 1 / (1 + 0.3275911 * z);
    return t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  }
  function emgKernel(x, xc, sig, tau){
    const s = Math.max(Math.abs(sig), 1e-9);
    const tAbs = Math.max(Math.abs(tau), 1e-9);
    const dx = tau >= 0 ? (x - xc) : (xc - x);
    const u = dx / s;
    const r = s / tAbs;
    const z = (r - u) / Math.SQRT2;
    const pref = 1 / (2 * tAbs);
    if(z >= 0){
      return pref * Math.exp(-0.5 * u * u) * erfcxPos(z);
    }
    const arg = clamp(0.5 * r * r - dx / tAbs, -700, 700);
    return pref * (2 * Math.exp(arg) - Math.exp(-0.5 * u * u) * erfcxPos(-z));
  }

  /* Inverse normal quantile (Beasley-Springer / Acklam) for Residual QQ Plot */
  function normInv(p){
    if(p <= 0) return -6;
    if(p >= 1) return 6;
    if(window.PSX && PSX.stat && typeof PSX.stat.qt === 'function'){
      try{ return Math.sign(p - 0.5) * PSX.stat.qt(0.5 + Math.abs(p - 0.5), 1e7); }catch(_){}
    }
    const a = p < 0.5 ? p : 1 - p;
    const t = Math.sqrt(-2 * Math.log(a));
    const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
    return p < 0.5 ? -z : z;
  }

  function tCrit(confLevel, dof){
    const alpha = 1 - (confLevel || 0.95);
    const q = 1 - alpha / 2;
    if(dof < 1) return 1.959964;
    if(window.PSX && PSX.stat && typeof PSX.stat.qt === 'function'){
      try{ const v = PSX.stat.qt(q, dof); if(isFinite(v) && v > 0) return v; }catch(_){}
    }
    return normInv(q) * (1 + 1.2 / Math.max(1, dof));
  }

  function statsMinMax(arr){
    let mn = Infinity, mx = -Infinity;
    for(let i = 0; i < arr.length; i++){
      const v = arr[i];
      if(v < mn) mn = v;
      if(v > mx) mx = v;
    }
    return { mn: isFinite(mn) ? mn : 0, mx: isFinite(mx) ? mx : 1 };
  }

  /* ---- Scientific Nonlinear Model Registry (18 PlotStudio models + Custom) ---- */
  const MODELS = {
    linear: {
      cat: 'Polynomial', name: 'Linear (y = a*x + b)',
      formula: 'y = a*x + b', params: ['a', 'b'], defaultShared: [true, false],
      f: (p, x) => p[0] * x + p[1],
      bounds: () => [[-Infinity, -Infinity], [Infinity, Infinity]],
      guess: (xs, ys) => {
        const n = xs.length || 1;
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        for(let i=0;i<n;i++){ sx+=xs[i]; sy+=ys[i]; sxx+=xs[i]*xs[i]; sxy+=xs[i]*ys[i]; }
        const den = n * sxx - sx * sx;
        const a = Math.abs(den) > 1e-18 ? (n * sxy - sx * sy) / den : 0;
        return [a, (sy - a * sx) / n];
      },
      derived: p => ({ Slope: p[0], Intercept: p[1], 'X-Intercept': Math.abs(p[0]) > 1e-15 ? -p[1]/p[0] : NaN })
    },
    poly2: {
      cat: 'Polynomial', name: 'Quadratic (a*x^2 + b*x + c)',
      formula: 'y = a*x^2 + b*x + c', params: ['a', 'b', 'c'], defaultShared: [true, false, false],
      f: (p, x) => (p[0] * x + p[1]) * x + p[2],
      bounds: () => [[-Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = (sX.mx - sX.mn) || 1;
        return [0, (ys[ys.length-1] - ys[0]) / rx, ys[0] || sY.mn];
      },
      derived: p => {
        const vx = Math.abs(p[0]) > 1e-15 ? -p[1] / (2 * p[0]) : NaN;
        return { 'Vertex X': vx, 'Vertex Y': isFinite(vx) ? (p[0]*vx+p[1])*vx+p[2] : NaN };
      }
    },
    poly3: {
      cat: 'Polynomial', name: 'Cubic (a*x^3 + b*x^2 + c*x + d)',
      formula: 'y = a*x^3 + b*x^2 + c*x + d', params: ['a', 'b', 'c', 'd'], defaultShared: [true, true, false, false],
      f: (p, x) => ((p[0] * x + p[1]) * x + p[2]) * x + p[3],
      bounds: () => [[-Infinity,-Infinity,-Infinity,-Infinity], [Infinity,Infinity,Infinity,Infinity]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), rx = (sX.mx - sX.mn) || 1;
        return [0, 0, (ys[ys.length-1] - ys[0]) / rx, ys[0] || 0];
      }
    },
    exp1: {
      cat: 'Exponential / Kinetics', name: 'ExpDecay1 (y0 + A*exp(-x/tau))',
      formula: 'y = y0 + A*exp(-x/tau)', params: ['y0', 'A', 'tau'], defaultShared: [false, false, true],
      f: (p, x) => p[0] + p[1] * Math.exp(clamp(-x / (Math.abs(p[2]) < 1e-12 ? 1e-12 : p[2]), -700, 700)),
      bounds: () => [[-Infinity, -Infinity, 1e-9], [Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [ys[ys.length - 1], ys[0] - ys[ys.length - 1] || 1, rx / 3];
      },
      derived: p => ({ 'Half-Life t1/2': p[2] * Math.LN2, 'Rate k (1/tau)': 1 / p[2], Span: Math.abs(p[1]) })
    },
    exp2: {
      cat: 'Exponential / Kinetics', name: 'ExpDecay2 Biexponential (2-Phase)',
      formula: 'y = y0 + A1*exp(-x/tau1) + A2*exp(-x/tau2)', params: ['y0', 'A1', 'tau1', 'A2', 'tau2'], defaultShared: [false, false, true, false, true],
      f: (p, x) => p[0] + p[1] * Math.exp(clamp(-x / Math.max(1e-12, p[2]), -700, 700)) + p[3] * Math.exp(clamp(-x / Math.max(1e-12, p[4]), -700, 700)),
      bounds: () => [[-Infinity, -Infinity, 1e-9, -Infinity, 1e-9], [Infinity, Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        const amp = (ys[0] - ys[ys.length - 1]) || 1;
        return [ys[ys.length - 1], 0.6 * amp, rx / 8, 0.4 * amp, rx / 2];
      },
      derived: p => {
        const aSum = Math.abs(p[1]) + Math.abs(p[3]) || 1;
        return {
          't1/2 (fast)': Math.min(p[2], p[4]) * Math.LN2,
          't1/2 (slow)': Math.max(p[2], p[4]) * Math.LN2,
          'Tau_avg (amp-wtd)': (Math.abs(p[1]) * p[2] + Math.abs(p[3]) * p[4]) / aSum
        };
      }
    },
    kww: {
      cat: 'Exponential / Kinetics', name: 'Stretched Exponential (KWW)',
      formula: 'y = y0 + A*exp(-(x/tau)^beta)', params: ['y0', 'A', 'tau', 'beta'], defaultShared: [false, false, true, true],
      f: (p, x) => p[0] + p[1] * Math.exp(-Math.pow(Math.max(0, x) / Math.max(1e-12, p[2]), clamp(p[3], 0.05, 5))),
      bounds: () => [[-Infinity, -Infinity, 1e-9, 0.05], [Infinity, Infinity, Infinity, 5]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [ys[ys.length - 1], ys[0] - ys[ys.length - 1] || 1, rx / 3, 0.8];
      }
    },
    boltzmann: {
      cat: 'Growth / Sigmoidal', name: 'Boltzmann Sigmoid',
      formula: 'y = A2 + (A1 - A2)/(1 + exp((x - x0)/dx))', params: ['A1', 'A2', 'x0', 'dx'], defaultShared: [false, false, true, true],
      f: (p, x) => p[1] + (p[0] - p[1]) / (1 + Math.exp(clamp((x - p[2]) / (Math.abs(p[3]) < 1e-12 ? 1e-12 : p[3]), -700, 700))),
      bounds: () => [[-Infinity, -Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [ys[0], ys[ys.length - 1], 0.5 * (sX.mn + sX.mx), rx / 10];
      },
      derived: p => ({ Span: Math.abs(p[1] - p[0]), 'Max Slope at x0': (p[1] - p[0]) / (4 * p[3]) })
    },
    logistic: {
      cat: 'Growth / Sigmoidal', name: 'Logistic Sigmoid (y0 + A/(1+exp(-k(x-x0))))',
      formula: 'y = y0 + A/(1 + exp(-k*(x - x0)))', params: ['y0', 'A', 'k', 'x0'], defaultShared: [false, false, true, true],
      f: (p, x) => p[0] + p[1] / (1 + Math.exp(clamp(-p[2] * (x - p[3]), -700, 700))),
      bounds: () => [[-Infinity, -Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sX = statsMinMax(xs), sY = statsMinMax(ys), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [sY.mn, sY.mx - sY.mn || 1, 4 / rx, 0.5 * (sX.mn + sX.mx)];
      },
      derived: p => ({ Asymptote: p[0] + p[1], 'Max Rate': 0.25 * p[1] * p[2] })
    },
    dose4pl: {
      cat: 'Growth / Sigmoidal', name: 'Dose-Response 4PL (Bottom + (Top-Bottom)/(1+(x/EC50)^h))',
      formula: 'y = Bottom + (Top - Bottom)/(1 + (x/EC50)^h)', params: ['Bottom', 'Top', 'EC50', 'h'], defaultShared: [false, false, true, true],
      f: (p, x) => p[0] + (p[1] - p[0]) / (1 + Math.pow(Math.max(x, 1e-18) / Math.max(p[2], 1e-18), p[3])),
      bounds: () => [[-Infinity, -Infinity, 1e-12, -10], [Infinity, Infinity, Infinity, 10]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sortedX = xs.slice().sort((a,b)=>a-b);
        const midX = sortedX[sortedX.length >> 1] || 1;
        const slope = ys[ys.length - 1] >= ys[0] ? -1.2 : 1.2;
        return [sY.mn, sY.mx, Math.max(1e-6, Math.abs(midX)), slope];
      },
      derived: p => ({ EC50: p[2], pEC50: -Math.log10(Math.max(1e-30, p[2])), Span: Math.abs(p[1] - p[0]) })
    },
    gompertz: {
      cat: 'Growth / Sigmoidal', name: 'Gompertz Growth',
      formula: 'y = a*exp(-exp(-k*(x - xc)))', params: ['a', 'k', 'xc'], defaultShared: [false, true, true],
      f: (p, x) => p[0] * Math.exp(-Math.exp(clamp(-p[1] * (x - p[2]), -700, 700))),
      bounds: () => [[-Infinity, 1e-9, -Infinity], [Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [sY.mx * 1.05, 3 / rx, sX.mn + 0.4 * rx];
      }
    },
    weibull: {
      cat: 'Growth / Sigmoidal', name: 'Weibull CDF (y0 + A*(1-exp(-(x/lam)^k)))',
      formula: 'y = y0 + A*(1 - exp(-(x/lam)^k))', params: ['y0', 'A', 'lam', 'k'], defaultShared: [false, false, true, true],
      f: (p, x) => p[0] + p[1] * (1 - Math.exp(-Math.pow(Math.max(0, x) / Math.max(1e-12, p[2]), Math.max(0.05, p[3])))),
      bounds: () => [[-Infinity, -Infinity, 1e-9, 0.05], [Infinity, Infinity, Infinity, 20]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [sY.mn, sY.mx - sY.mn || 1, Math.max(1e-4, 0.5 * (sX.mn + sX.mx)), 1.8];
      }
    },
    mm: {
      cat: 'Enzymes & Binding', name: 'Michaelis-Menten (Vmax*x/(Km + x))',
      formula: 'y = Vmax*x/(Km + x)', params: ['Vmax', 'Km'], defaultShared: [false, true],
      f: (p, x) => (p[0] * x) / (p[1] + x),
      bounds: () => [[0, 1e-12], [Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sortedX = xs.slice().sort((a,b)=>a-b);
        return [Math.max(1e-4, sY.mx * 1.15), Math.max(1e-4, Math.abs(sortedX[sortedX.length >> 1]) || 1)];
      },
      derived: p => ({ 'Vmax/Km': p[0] / Math.max(1e-15, p[1]) })
    },
    hill: {
      cat: 'Enzymes & Binding', name: 'Hill Saturation (y0 + Vmax*x^n/(K^n+x^n))',
      formula: 'y = y0 + Vmax*x^n/(K^n + x^n)', params: ['y0', 'Vmax', 'K', 'n'], defaultShared: [false, false, true, true],
      f: (p, x) => {
        const ax = Math.max(0, x), k = Math.max(1e-12, p[2]), nn = clamp(p[3], 0.05, 15);
        const xn = Math.pow(ax, nn), kn = Math.pow(k, nn);
        return p[0] + p[1] * xn / (kn + xn + 1e-300);
      },
      bounds: () => [[-Infinity, 0, 1e-12, 0.05], [Infinity, Infinity, Infinity, 15]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sortedX = xs.slice().sort((a,b)=>a-b);
        return [sY.mn, Math.max(1e-4, sY.mx - sY.mn), Math.max(1e-4, Math.abs(sortedX[sortedX.length >> 1]) || 1), 1.5];
      }
    },
    subinh: {
      cat: 'Enzymes & Binding', name: 'Substrate Inhibition (Vmax*x/(Km+x*(1+x/Ki)))',
      formula: 'y = Vmax*x/(Km + x*(1 + x/Ki))', params: ['Vmax', 'Km', 'Ki'], defaultShared: [false, true, true],
      f: (p, x) => (p[0] * x) / (p[1] + x * (1 + x / Math.max(1e-12, p[2]))),
      bounds: () => [[0, 1e-12, 1e-12], [Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs);
        return [sY.mx * 1.5, Math.max(1e-4, sX.mx * 0.2), Math.max(1e-4, sX.mx * 0.8)];
      },
      derived: p => ({ 'Optimum [S]': Math.sqrt(p[1] * p[2]) })
    },
    gauss: {
      cat: 'Spectroscopy / Peaks', name: 'Gaussian Peak (FWHM param w)',
      formula: 'y = y0 + A*exp(-4*ln(2)*((x-xc)/w)^2)', params: ['y0', 'A', 'xc', 'w'], defaultShared: [false, false, true, true],
      f: (p, x) => { const u = (x - p[2]) / Math.max(1e-9, p[3]); return p[0] + p[1] * Math.exp(-4 * Math.LN2 * u * u); },
      bounds: () => [[-Infinity, -Infinity, -Infinity, 1e-9], [Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        let im = 0; for(let i=1;i<ys.length;i++) if(ys[i] > ys[im]) im = i;
        return [sY.mn, ys[im] - sY.mn || 1, xs[im], rx / 6];
      },
      derived: p => ({ FWHM: Math.abs(p[3]), Sigma: Math.abs(p[3]) / 2.354820045, Area: p[1] * Math.abs(p[3]) * Math.sqrt(Math.PI / (4 * Math.LN2)) })
    },
    lorentz: {
      cat: 'Spectroscopy / Peaks', name: 'Lorentzian Peak (FWHM param w)',
      formula: 'y = y0 + A/(1 + 4*((x-xc)/w)^2)', params: ['y0', 'A', 'xc', 'w'], defaultShared: [false, false, true, true],
      f: (p, x) => { const u = (x - p[2]) / Math.max(1e-9, p[3]); return p[0] + p[1] / (1 + 4 * u * u); },
      bounds: () => [[-Infinity, -Infinity, -Infinity, 1e-9], [Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        let im = 0; for(let i=1;i<ys.length;i++) if(ys[i] > ys[im]) im = i;
        return [sY.mn, ys[im] - sY.mn || 1, xs[im], rx / 8];
      },
      derived: p => ({ FWHM: Math.abs(p[3]), Area: 0.5 * Math.PI * p[1] * Math.abs(p[3]) })
    },
    pvoigt: {
      cat: 'Spectroscopy / Peaks', name: 'Pseudo-Voigt Peak (FWHM w, eta)',
      formula: 'y = y0 + A*(eta*L(x) + (1-eta)*G(x))', params: ['y0', 'A', 'xc', 'w', 'eta'], defaultShared: [false, false, true, true, true],
      f: (p, x) => {
        const m = clamp(p[4], 0, 1), u = (x - p[2]) / Math.max(1e-9, p[3]);
        return p[0] + p[1] * (m / (1 + 4 * u * u) + (1 - m) * Math.exp(-4 * Math.LN2 * u * u));
      },
      bounds: () => [[-Infinity, -Infinity, -Infinity, 1e-9, 0], [Infinity, Infinity, Infinity, Infinity, 1]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        let im = 0; for(let i=1;i<ys.length;i++) if(ys[i] > ys[im]) im = i;
        return [sY.mn, ys[im] - sY.mn || 1, xs[im], rx / 7, 0.5];
      },
      derived: p => {
        const m = clamp(p[4], 0, 1), w = Math.abs(p[3]);
        return { FWHM: w, Area: p[1] * w * (m * Math.PI * 0.5 + (1 - m) * Math.sqrt(Math.PI / (4 * Math.LN2))) };
      }
    },
    emg: {
      cat: 'Spectroscopy / Peaks', name: 'Asymmetric EMG Peak (Chromatography / XPS)',
      formula: 'y = y0 + Area * EMG(x; xc, sigma, tau)', params: ['y0', 'Area', 'xc', 'sigma', 'tau'], defaultShared: [false, false, true, true, true],
      f: (p, x) => p[0] + p[1] * emgKernel(x, p[2], p[3], p[4]),
      bounds: () => [[-Infinity, -Infinity, -Infinity, 1e-9, 1e-9], [Infinity, Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        let im = 0; for(let i=1;i<ys.length;i++) if(ys[i] > ys[im]) im = i;
        const sig = rx / 10;
        const amp = ys[im] - sY.mn || 1;
        return [sY.mn, amp * sig * 2.5, xs[im], sig, sig * 0.8];
      },
      derived: p => ({ Area: p[1], MeanRetention: p[2] + p[4], Variance: p[3]*p[3] + p[4]*p[4], SkewRatio: p[4] / Math.max(1e-12, p[3]) })
    },
    dampsine: {
      cat: 'Waveform', name: 'Damped Sine (y0 + A*exp(-x/tau)*sin(2*pi*(x-x0)/T))',
      formula: 'y = y0 + A*exp(-x/tau)*sin(2*pi*(x-x0)/T)', params: ['y0', 'A', 'tau', 'x0', 'T'], defaultShared: [false, false, true, true, true],
      f: (p, x) => p[0] + p[1] * Math.exp(clamp(-x / Math.max(1e-9, p[2]), -700, 700)) * Math.sin(2 * Math.PI * (x - p[3]) / (Math.abs(p[4]) < 1e-9 ? 1e-9 : p[4])),
      bounds: () => [[-Infinity, 0, 1e-9, -Infinity, 1e-9], [Infinity, Infinity, Infinity, Infinity, Infinity]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys), sX = statsMinMax(xs), rx = Math.max(1e-6, sX.mx - sX.mn);
        return [0.5 * (sY.mn + sY.mx), 0.5 * (sY.mx - sY.mn) || 1, rx * 0.8, sX.mn, rx / 3];
      },
      derived: p => ({ Frequency: 1 / p[4], QFactor: Math.PI * p[2] / p[4] })
    },
    power: {
      cat: 'Polynomial', name: 'Power Allometric (y0 + a*x^b)',
      formula: 'y = y0 + a*x^b', params: ['y0', 'a', 'b'], defaultShared: [false, false, true],
      f: (p, x) => p[0] + p[1] * Math.pow(Math.max(1e-18, x), p[2]),
      bounds: () => [[-Infinity, -Infinity, -20], [Infinity, Infinity, 20]],
      guess: (xs, ys) => {
        const sY = statsMinMax(ys);
        return [sY.mn, (ys[ys.length - 1] - ys[0]) || 1, 1];
      }
    },
    custom: {
      cat: 'Custom', name: 'Custom Equation y = f(x; p1, p2, ...)',
      formula: 'y = a*x/(b+x) + c', params: ['a', 'b', 'c'], defaultShared: [false, true, false],
      f: (p, x) => p[0] * x / (p[1] + x) + p[2],
      bounds: () => [[-Infinity,-Infinity,-Infinity], [Infinity,Infinity,Infinity]],
      guess: (xs, ys) => [1, 1, ys[0] || 0]
    }
  };

  /* Compile custom expression string safely and extract free parameter names */
  function powTransform(s){
    // Convert `^` and JS-hostile `-x^2` into right-associative Math.pow(left, right) cleanly
    let str = String(s).replace(/\^/g, '**');
    const isIdCh = ch => /[A-Za-z0-9_.$]/.test(ch);
    let guard = 0;
    while(str.includes('**') && guard++ < 64){
      const idx = str.lastIndexOf('**');
      // Scan left operand atom (balanced (...) or number/identifier/property chain)
      let lEnd = idx;
      while(lEnd > 0 && /\s/.test(str[lEnd - 1])) lEnd--;
      let lStart = lEnd;
      if(lEnd > 0 && str[lEnd - 1] === ')'){
        let depth = 0;
        while(lStart > 0){
          lStart--;
          if(str[lStart] === ')') depth++;
          else if(str[lStart] === '(' && --depth === 0) break;
        }
        while(lStart > 0 && isIdCh(str[lStart - 1])) lStart--;
      } else {
        while(lStart > 0 && isIdCh(str[lStart - 1])) lStart--;
      }
      // Scan right operand atom (optional leading +/-, balanced (...) or number/identifier)
      let rStart = idx + 2;
      while(rStart < str.length && /\s/.test(str[rStart])) rStart++;
      let rEnd = rStart;
      if(rEnd < str.length && (str[rEnd] === '+' || str[rEnd] === '-')) rEnd++;
      while(rEnd < str.length && /\s/.test(str[rEnd])) rEnd++;
      while(rEnd < str.length && isIdCh(str[rEnd])) rEnd++;
      if(rEnd < str.length && str[rEnd] === '('){
        let depth = 0;
        while(rEnd < str.length){
          if(str[rEnd] === '(') depth++;
          else if(str[rEnd] === ')' && --depth === 0){ rEnd++; break; }
          rEnd++;
        }
      }
      if(lStart >= lEnd || rStart >= rEnd) break;
      const lhs = str.slice(lStart, lEnd), rhs = str.slice(rStart, rEnd);
      str = str.slice(0, lStart) + 'Math.pow(' + lhs + ',' + rhs + ')' + str.slice(rEnd);
    }
    return str;
  }
  function compileCustomExpr(exprRaw){
    const expr = String(exprRaw || 'a*x + b').trim();
    const preNorm = expr
      .replace(/\bln\s*\(/g, 'Math.log(')
      .replace(/\blog10\s*\(/g, 'Math.log10(')
      .replace(/\bpi\b/gi, 'Math.PI')
      .replace(/(?<!Math\.)\b(sin|cos|tan|asin|acos|atan|exp|log|log10|sqrt|abs|pow|min|max|tanh|sinh|cosh|floor|ceil|round)\s*\(/g, 'Math.$1(');
    const norm = powTransform(preNorm);
    const reserved = new Set(['x','Math','Number','isFinite','Infinity','NaN','e','E','PI',
      'sin','cos','tan','asin','acos','atan','exp','log','log10','sqrt','abs','pow','min','max','tanh','sinh','cosh','floor','ceil','round','ln','pi']);
    const exprNoSci = expr.replace(/\b\d+(?:\.\d*)?(?:[eE][+\-]?\d+)\b/g, '0');
    const tokens = exprNoSci.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) || [];
    const params = [];
    for(let i=0;i<tokens.length;i++){
      const t = tokens[i];
      if(!reserved.has(t) && params.indexOf(t) < 0) params.push(t);
    }
    if(params.length === 0) params.push('c0');
    const body = 'return (' + norm + ');';
    const fn = new Function('x', params.join(','), body);
    return {
      params,
      expr,
      f: (p, x) => {
        try{ return Number(fn(x, ...p)); }catch(_){ return NaN; }
      }
    };
  }

  /* ---- Build unified NLFit + Global + Orthogonal Weighting Solver ---- */
  function runFitEngine(cfg){
    cfg = cfg || {};
    let mDef = MODELS[cfg.modelKey || 'exp1'] || MODELS.exp1;
    let params = mDef.params.slice();
    let evalModel = mDef.f;
    let formulaStr = mDef.formula;
    let baseGuessFn = mDef.guess;
    let derivedFn = mDef.derived || null;
    let modelName = mDef.name;

    if(cfg.modelKey === 'custom'){
      const compiled = compileCustomExpr(cfg.customExpr || 'a*x/(b+x)+c');
      params = compiled.params;
      evalModel = compiled.f;
      formulaStr = 'y = ' + compiled.expr;
      modelName = 'Custom (' + params.join(', ') + ')';
      baseGuessFn = (xs, ys) => {
        if(typeof window.psSmartCustomGuesses === 'function'){
          const g = window.psSmartCustomGuesses(evalModel, params, xs, ys);
          if(g && g[1]) return g[1];
        }
        return params.map(() => 1);
      };
    }

    const rawSeries = Array.isArray(cfg.series) ? cfg.series.filter(s => s && Array.isArray(s.xs) && Array.isArray(s.ys) && s.xs.length >= 2) : [];
    if(!rawSeries.length) throw new Error('Select at least one valid X/Y series with >= 2 points.');

    const D = rawSeries.length;
    const k = params.length;
    const isGlobal = D > 1;
    const shared = params.map((_, j) => isGlobal ? !!(cfg.shared ? cfg.shared[j] : (mDef.defaultShared ? mDef.defaultShared[j] : j > 0)) : false);

    const sIdx = [], iIdx = [];
    for(let j=0;j<k;j++) (shared[j] ? sIdx : iIdx).push(j);

    // Flat global vector q layout: [shared params..., curve0 independent..., curve1 independent..., ...]
    const qNames = [];
    const qMap = []; // metadata { paramIdx, curveIdx (-1 if shared), label }
    sIdx.forEach(j => {
      qNames.push(params[j] + ' (shared)');
      qMap.push({ j, c: -1, name: params[j], shared: true });
    });
    for(let d=0;d<D;d++){
      const sLbl = rawSeries[d].name || ('Series ' + (d+1));
      iIdx.forEach(j => {
        qNames.push(D > 1 ? (sLbl + ':' + params[j]) : params[j]);
        qMap.push({ j, c: d, name: params[j], seriesName: sLbl, shared: false });
      });
    }
    const qLen = qMap.length;

    const paramsForCurve = (q, d) => {
      const p = new Array(k);
      for(let a=0;a<sIdx.length;a++) p[sIdx[a]] = q[a];
      const off = sIdx.length + d * iIdx.length;
      for(let a=0;a<iIdx.length;a++) p[iIdx[a]] = q[off + a];
      return p;
    };

    // Initial guesses per curve
    const curveGuesses = rawSeries.map(s => {
      try{
        const g = baseGuessFn(s.xs, s.ys);
        if(Array.isArray(g) && g.length === k && g.every(isFinite)) return g.slice();
      }catch(_){}
      return params.map(() => 1);
    });

    const defBounds = typeof mDef.bounds === 'function' ? mDef.bounds() : [params.map(()=>-Infinity), params.map(()=>Infinity)];
    const lower = new Array(qLen).fill(-Infinity);
    const upper = new Array(qLen).fill(Infinity);
    const fixed = new Array(qLen).fill(false);
    const fixedVals = new Array(qLen).fill(NaN);
    const q0 = new Array(qLen).fill(1);

    for(let qi=0;qi<qLen;qi++){
      const meta = qMap[qi];
      let val0 = 1;
      if(meta.shared){
        let sum = 0;
        for(let d=0;d<D;d++) sum += curveGuesses[d][meta.j];
        val0 = sum / D;
      } else {
        val0 = curveGuesses[meta.c][meta.j];
      }
      const loDef = defBounds[0][meta.j] != null ? defBounds[0][meta.j] : -Infinity;
      const hiDef = defBounds[1][meta.j] != null ? defBounds[1][meta.j] : Infinity;
      lower[qi] = (cfg.lower && isFinite(cfg.lower[qi])) ? cfg.lower[qi] : loDef;
      upper[qi] = (cfg.upper && isFinite(cfg.upper[qi])) ? cfg.upper[qi] : hiDef;
      if(cfg.fixed && cfg.fixed[qi]) fixed[qi] = true;
      if(cfg.starts && isFinite(cfg.starts[qi])) val0 = cfg.starts[qi];
      val0 = clamp(isFinite(val0) ? val0 : 1, lower[qi], upper[qi]);
      q0[qi] = val0;
      if(fixed[qi]) fixedVals[qi] = isFinite(cfg.fixedVals && cfg.fixedVals[qi]) ? cfg.fixedVals[qi] : val0;
    }

    // Flatten observations
    const xsAll = [], ysAll = [], curveIdxAll = [], sigXAll = [], sigYAll = [];
    const perCurveSpread = rawSeries.map(s => {
      const n = s.ys.length || 1;
      let my = 0; for(let i=0;i<n;i++) my += s.ys[i]; my /= n;
      let vv = 0; for(let i=0;i<n;i++) vv += (s.ys[i] - my) ** 2;
      return Math.sqrt(vv / Math.max(1, n - 1)) || 1;
    });

    for(let d=0;d<D;d++){
      const s = rawSeries[d];
      for(let i=0;i<s.xs.length;i++){
        xsAll.push(s.xs[i]);
        ysAll.push(s.ys[i]);
        curveIdxAll.push(d);
        sigXAll.push(s.xErr && isFinite(s.xErr[i]) && s.xErr[i] > 0 ? s.xErr[i] : 0);
        sigYAll.push(s.yErr && isFinite(s.yErr[i]) && s.yErr[i] > 0 ? s.yErr[i] : 0);
      }
    }
    const N = ysAll.length;
    if(N < 2) throw new Error('Not enough finite points to fit.');

    const wMode = cfg.weightMode || 'none';
    const hasYErr = sigYAll.some(v => v > 0);
    const hasXErr = sigXAll.some(v => v > 0);

    const posY = ysAll.map(Math.abs).filter(v => isFinite(v) && v > 0).sort((a,b)=>a-b);
    const yFloor = Math.max(1e-12, (posY.length ? posY[Math.floor(posY.length / 2)] : 1) * 1e-4);
    const posSy = sigYAll.filter(v => isFinite(v) && v > 0).sort((a,b)=>a-b);
    const medSy = posSy.length ? posSy[Math.floor(posSy.length / 2)] : 1;
    const buildWeights = (qCur) => {
      if(wMode === 'none') return new Array(N).fill(1);
      if(wMode === 'y_poisson') return ysAll.map(y => 1 / Math.max(Math.abs(y), yFloor));
      if(wMode === 'y_rel2') return ysAll.map(y => { const u = Math.max(Math.abs(y), yFloor); return 1 / (u * u); });
      if(wMode === 'y_spread'){
        return curveIdxAll.map(d => { const sp = perCurveSpread[d]; return 1 / Math.max(1e-18, sp * sp); });
      }
      if(wMode === 'y_err' || (wMode === 'orthogonal_xy' && !qCur)){
        return sigYAll.map(sy => { const s = sy > 0 ? sy : medSy; return 1 / Math.max(1e-24, s * s); });
      }
      // Effective Variance (Orthogonal X + Y errors): 1 / (sy^2 + (f'(x)*sx)^2)
      const wOut = new Array(N);
      for(let i=0;i<N;i++){
        const d = curveIdxAll[i];
        const x = xsAll[i];
        const pC = paramsForCurve(qCur, d);
        const h = Math.max(Math.abs(x), 1e-4) * 1e-5;
        const dfdx = (evalModel(pC, x + h) - evalModel(pC, x - h)) / (2 * h);
        const sx = sigXAll[i];
        const sy = sigYAll[i] > 0 ? sigYAll[i] : 1;
        const effVar = sy * sy + (dfdx * sx) * (dfdx * sx);
        wOut[i] = 1 / Math.max(1e-24, effVar);
      }
      return wOut;
    };

    const evalAt = (q, i) => {
      const pC = paramsForCurve(q, curveIdxAll[i]);
      return evalModel(pC, xsAll[i]);
    };

    // Build multi-start guesses
    const seeds = [q0.slice()];
    if(!(cfg.starts && cfg.starts.some(isFinite))){
      [0.5, 2.0, 0.25].forEach(mul => {
        seeds.push(q0.map((v, qi) => {
          if(fixed[qi]) return fixedVals[qi];
          const nm = qMap[qi].name.toLowerCase();
          if(/^(y0|xc|x0|bottom|eta)$/.test(nm)) return v;
          return clamp(v * mul, lower[qi], upper[qi]);
        }));
      });
    }

    const solverOpts = {
      maxIter: Math.max(30, cfg.maxIter || 400),
      lower, upper, fixed, fixedVals, evalAt
    };

    let weights = buildWeights(null);
    let lmRes = window.psFitMultiStart
      ? psFitMultiStart(null, seeds, xsAll, ysAll, Object.assign({ weights }, solverOpts))
      : psLevenbergMarquardt(null, q0, xsAll, ysAll, Object.assign({ weights }, solverOpts));

    // Orthogonal X+Y IRLS outer passes (Deming / Effective Variance exactness)
    let irlsIters = 1;
    if(wMode === 'orthogonal_xy' && (hasXErr || hasYErr) && lmRes && isFinite(lmRes.sse)){
      for(let pass = 0; pass < 4; pass++){
        const prevQ = lmRes.p.slice();
        weights = buildWeights(prevQ);
        const nextRes = psLevenbergMarquardt(null, prevQ, xsAll, ysAll, Object.assign({ weights }, solverOpts));
        if(nextRes && isFinite(nextRes.sse)){
          lmRes = nextRes;
          irlsIters++;
          let maxRel = 0;
          for(let j=0;j<qLen;j++) maxRel = Math.max(maxRel, Math.abs(lmRes.p[j] - prevQ[j]) / Math.max(1, Math.abs(lmRes.p[j])));
          if(maxRel < 1e-6) break;
        }
      }
    }

    if(!lmRes || !isFinite(lmRes.sse)) throw new Error('Fit did not converge — adjust Start values or Bounds.');

    const qFit = lmRes.p.slice();
    const freeIdx = lmRes.freeIdx || qMap.map((_, i)=>i).filter(i=>!fixed[i]);
    const kFree = freeIdx.length;
    const dof = N - kFree;
    const confLevel = cfg.confLevel || 0.95;
    const tc = tCrit(confLevel, Math.max(1, dof));

    // Residuals (raw + weighted), Goodness-of-Fit & Diagnostics
    const predAll = new Array(N), resRaw = new Array(N), resWeighted = new Array(N);
    let sseRaw = 0, sseW = 0, sumW = 0, sumInvW = 0;
    for(let i=0;i<N;i++){
      const yh = evalAt(qFit, i);
      const r = ysAll[i] - yh;
      predAll[i] = yh;
      resRaw[i] = r;
      resWeighted[i] = r * Math.sqrt(weights[i]);
      sseRaw += r * r;
      sseW += weights[i] * r * r;
      sumW += weights[i];
      sumInvW += 1 / Math.max(1e-12, weights[i]);
    }
    const meanW = sumW / N;
    const meanInvW = sumInvW / N;
    const chi2Red = dof > 0 ? sseW / dof : NaN;
    const rmse = dof > 0 ? Math.sqrt(sseRaw / dof) : NaN;

    let myAll = 0; for(let i=0;i<N;i++) myAll += ysAll[i]; myAll /= N;
    let ssTotAll = 0; for(let i=0;i<N;i++) ssTotAll += (ysAll[i] - myAll) ** 2;
    const r2 = ssTotAll > 0 ? 1 - sseRaw / ssTotAll : 1;
    const adjR2 = dof > 0 && N > 1 ? 1 - (1 - r2) * (N - 1) / dof : NaN;
    const effP = kFree + 1;
    const aic = N * Math.log(Math.max(sseW, 1e-300) / N) + 2 * effP;
    const aicc = (N - effP - 1) > 0 ? aic + (2 * effP * (effP + 1)) / (N - effP - 1) : NaN;
    const bic = N * Math.log(Math.max(sseW, 1e-300) / N) + effP * Math.log(N);

    // Covariance matrix, Parameter SE, 95% CI & Dependency
    const invFun = window.psInvertSymMatrix || (PSX && PSX.stat && PSX.stat.invert);
    const covFree = (dof > 0 && kFree > 0 && lmRes.normalFree && invFun) ? invFun(lmRes.normalFree) : null;
    const se = new Array(qLen).fill(NaN);
    const ciHalf = new Array(qLen).fill(NaN);
    const dependency = new Array(qLen).fill(NaN);

    if(covFree && isFinite(chi2Red)){
      for(let c=0;c<kFree;c++){
        const gi = freeIdx[c];
        const v = covFree[c][c] * chi2Red;
        se[gi] = v >= 0 ? Math.sqrt(v) : NaN;
        ciHalf[gi] = isFinite(se[gi]) ? tc * se[gi] : NaN;
        if(kFree > 1 && lmRes.normalFree[c] && covFree[c][c] > 0 && lmRes.normalFree[c][c] > 0){
          const prod = covFree[c][c] * lmRes.normalFree[c][c];
          dependency[gi] = prod >= 1 ? 1 - 1 / prod : 0;
        } else {
          dependency[gi] = 0;
        }
      }
    }

    // Residual Diagnostics (sorted along X for Durbin-Watson)
    const orderIdx = Array.from({length: N}, (_, i) => i).sort((a, b) => xsAll[a] - xsAll[b]);
    const rSorted = orderIdx.map(i => resWeighted[i]);
    let dwNum = 0, dwDen = 0, lag1Num = 0;
    for(let i=0;i<N;i++) dwDen += rSorted[i] * rSorted[i];
    for(let i=1;i<N;i++){
      const d = rSorted[i] - rSorted[i-1];
      dwNum += d * d;
      lag1Num += rSorted[i] * rSorted[i-1];
    }
    const durbinWatson = dwDen > 1e-30 ? dwNum / dwDen : NaN;
    const lag1Auto = dwDen > 1e-30 ? lag1Num / dwDen : NaN;

    const rMean = resWeighted.reduce((s,v)=>s+v, 0) / N;
    const rVar = resWeighted.reduce((s,v)=>s+(v-rMean)**2, 0) / Math.max(1, N);
    const rStd = Math.sqrt(rVar) || 1;
    let m3 = 0, m4 = 0;
    for(let i=0;i<N;i++){
      const z = (resWeighted[i] - rMean) / rStd;
      m3 += z*z*z; m4 += z*z*z*z;
    }
    const skewness = m3 / N;
    const excessKurtosis = (m4 / N) - 3;

    // QQ pairs (theoretical N(0,1) vs standardized residual)
    const stdSorted = resWeighted.map(v => (v - rMean) / rStd).sort((a,b) => a - b);
    const qqPoints = stdSorted.map((sr, i) => ({ x: normInv((i + 0.5) / N), y: sr }));

    // Nonlinear Delta-Method Confidence & Prediction Band builder per curve
    const bandVarianceAt = (d, x) => {
      if(!covFree || !isFinite(chi2Red)) return NaN;
      const g = new Array(kFree).fill(0);
      const pBase = paramsForCurve(qFit, d);
      const y0 = evalModel(pBase, x);
      for(let c=0;c<kFree;c++){
        const gi = freeIdx[c];
        const meta = qMap[gi];
        if(meta.c !== -1 && meta.c !== d) continue; // independent param of another curve
        const qMod = qFit.slice();
        const h = Math.max(Math.abs(qFit[gi]), 1e-4) * 1e-5;
        qMod[gi] = qFit[gi] + h;
        const y1 = evalModel(paramsForCurve(qMod, d), x);
        g[c] = (y1 - y0) / h;
      }
      let qf = 0;
      for(let a=0;a<kFree;a++){
        let rowSum = 0;
        for(let b=0;b<kFree;b++) rowSum += covFree[a][b] * g[b];
        qf += g[a] * rowSum;
      }
      return Math.max(0, qf * chi2Red);
    };

    const perSeries = rawSeries.map((s, d) => {
      const pC = paramsForCurve(qFit, d);
      const fv = s.xs.map(x => evalModel(pC, x));
      const rC = s.ys.map((y, i) => y - fv[i]);
      let sseC = 0, my = 0;
      for(let i=0;i<s.ys.length;i++){ sseC += rC[i]*rC[i]; my += s.ys[i]; }
      my /= s.ys.length;
      let sstC = 0; for(let i=0;i<s.ys.length;i++) sstC += (s.ys[i] - my)**2;
      const r2C = sstC > 0 ? 1 - sseC / sstC : 1;
      const sx = statsMinMax(s.xs);
      const nGrid = 220;
      const grid = [];
      for(let i=0;i<nGrid;i++){
        const gx = sx.mn + (sx.mx - sx.mn) * i / (nGrid - 1);
        const gy = evalModel(pC, gx);
        const vf = bandVarianceAt(d, gx);
        const seFit = isFinite(vf) ? Math.sqrt(vf) : (isFinite(rmse) ? rmse / Math.sqrt(s.xs.length) : 0);
        const ciH = tc * seFit;
        const piH = isFinite(chi2Red) ? tc * Math.sqrt(Math.max(0, chi2Red * meanInvW + (isFinite(vf) ? vf : 0))) : ciH;
        grid.push({ x: gx, y: gy, ciLo: gy - ciH, ciHi: gy + ciH, piLo: gy - piH, piHi: gy + piH });
      }
      let derived = null;
      if(typeof derivedFn === 'function'){
        try{ derived = derivedFn(pC); }catch(_){}
      }
      return {
        name: s.name || ('Series ' + (d+1)),
        xs: s.xs.slice(), ys: s.ys.slice(), fitted: fv, residuals: rC,
        p: pC, sse: sseC, r2: r2C, grid, derived, xColIdx: s.xColIdx, yColIdx: s.yColIdx, rowIndices: s.rowIndices
      };
    });

    // Global vs Separate F-test when D >= 2 and >= 1 parameter is shared
    let globalFTest = null;
    if(isGlobal && sIdx.length > 0 && kFree < D * k){
      let sseSep = 0, okSep = true;
      for(let d=0;d<D;d++){
        const s = rawSeries[d];
        const wSub = [];
        for(let i=0;i<N;i++) if(curveIdxAll[i] === d) wSub.push(weights[i]);
        const loSub = params.map((_, j) => {
          const idx = sIdx.includes(j) ? sIdx.indexOf(j) : (sIdx.length + d * iIdx.length + iIdx.indexOf(j));
          return lower[idx];
        });
        const hiSub = params.map((_, j) => {
          const idx = sIdx.includes(j) ? sIdx.indexOf(j) : (sIdx.length + d * iIdx.length + iIdx.indexOf(j));
          return upper[idx];
        });
        const pSub0 = paramsForCurve(qFit, d);
        let rSub = psLevenbergMarquardt(evalModel, pSub0, s.xs, s.ys, { weights: wSub, lower: loSub, upper: hiSub, maxIter: 250 });
        if(typeof baseGuessFn === 'function' && (!rSub || !isFinite(rSub.sse) || rSub.sse > sseW)){
          try{
            const gSub = baseGuessFn(s.xs, s.ys);
            const rSub2 = psLevenbergMarquardt(evalModel, gSub, s.xs, s.ys, { weights: wSub, lower: loSub, upper: hiSub, maxIter: 250 });
            if(rSub2 && isFinite(rSub2.sse) && (!rSub || rSub2.sse < rSub.sse)) rSub = rSub2;
          }catch(_){}
        }
        if(!rSub || !isFinite(rSub.sse)){ okSep = false; break; }
        sseSep += rSub.sse;
      }
      const dfSep = N - D * k;
      const d1 = dof - dfSep;
      if(okSep && dfSep > 0 && d1 > 0 && sseSep > 0){
        const F = Math.max(0, ((sseW - sseSep) / d1) / (sseSep / dfSep));
        const pF = (window.PSX && PSX.stat && PSX.stat.pF) ? PSX.stat.pF(Math.max(0, F), d1, dfSep) : NaN;
        globalFTest = { F, pF, d1, d2: dfSep, sseGlobal: sseW, sseSeparate: sseSep, favorGlobal: isFinite(pF) ? pF >= 0.05 : null };
      }
    }

    return {
      modelKey: cfg.modelKey || 'exp1', modelName, formulaStr, wMode, params, shared, isGlobal, D, N,
      q: qFit, qNames, qMap, se, ciHalf, dependency, fixed, lower, upper, atBound: lmRes.atBound || [],
      iterations: lmRes.iterations, irlsIters, converged: lmRes.converged,
      kFree, dof, confLevel, tCrit: tc,
      sseRaw, sseW, chi2Red, rmse, r2, adjR2, aic, aicc, bic,
      durbinWatson, lag1Auto, skewness, excessKurtosis,
      xsAll, ysAll, predAll, resRaw, resWeighted, qqPoints, weights,
      perSeries, globalFTest, evalModel, paramsForCurve
    };
  }

  /* ---- 2nd-Derivative (-d^2y/dx^2) Hidden Shoulder Detector + Peak Deconvolution Pro (with EMG & Tie-FWHM) ---- */
  function savitzkyGolay7D2(ys, hMean){
    const n = ys.length;
    const out = new Array(n).fill(0);
    if(n < 7) return out;
    // 7-point quadratic/cubic Savitzky-Golay 2nd-derivative weights: [5, 0, -3, -4, -3, 0, 5] / (42 * h^2)
    const denom = 42 * Math.max(1e-18, hMean * hMean);
    const w = [5, 0, -3, -4, -3, 0, 5];
    for(let i=3;i<n-3;i++){
      let s = 0;
      for(let m=-3;m<=3;m++) s += w[m+3] * ys[i+m];
      out[i] = -s / denom; // negative d2y/dx2 -> maxima correspond to peaks & hidden shoulders!
    }
    return out;
  }

  function findHiddenPeaks(xs, ys, nPeaks, mode){
    const pts = xs.map((x, i)=>({x, y: ys[i]})).filter(p=>isFinite(p.x)&&isFinite(p.y)).sort((a,b)=>a.x-b.x);
    const n = pts.length;
    if(n < 5) return [];
    const xArr = pts.map(p=>p.x), yArr = pts.map(p=>p.y);
    const sY = statsMinMax(yArr), sX = statsMinMax(xArr);
    const xRange = Math.max(1e-9, sX.mx - sX.mn);
    const yRange = Math.max(1e-12, sY.mx - sY.mn);
    const dxMean = xRange / Math.max(1, n - 1);

    let score = yArr.slice();
    if(mode === 'second_deriv' && n >= 7){
      // Smooth once with 5-pt moving window first so noise doesn't dominate 2nd derivative
      const sm = yArr.map((v, i) => {
        if(i < 2 || i >= n - 2) return v;
        return 0.1*yArr[i-2] + 0.2*yArr[i-1] + 0.4*yArr[i] + 0.2*yArr[i+1] + 0.1*yArr[i+2];
      });
      score = savitzkyGolay7D2(sm, dxMean);
    }

    const candidates = [];
    for(let i=1;i<n-1;i++){
      if(score[i] > score[i-1] && score[i] >= score[i+1] && score[i] > 0){
        candidates.push({ idx: i, x: xArr[i], h: Math.max(1e-6, yArr[i] - sY.mn), sc: score[i] });
      }
    }
    candidates.sort((a, b) => b.sc - a.sc);
    const chosen = [];
    const minSep = xRange / Math.max(3, (nPeaks || 2) * 3.5);
    for(let i=0;i<candidates.length;i++){
      const c = candidates[i];
      if(chosen.every(p => Math.abs(p.x - c.x) >= minSep)){
        // Estimate local FWHM or fraction of range
        const hm = sY.mn + 0.5 * c.h;
        let l = c.idx, r = c.idx;
        while(l > 0 && yArr[l] > hm) l--;
        while(r < n - 1 && yArr[r] > hm) r++;
        const wEst = clamp(Math.max(dxMean * 2, xArr[r] - xArr[l]), xRange * 0.03, xRange * 0.6);
        chosen.push({ x: c.x, h: c.h, w: wEst });
        if(chosen.length >= (nPeaks || 2)) break;
      }
    }
    while(chosen.length < (nPeaks || 1)){
      const k = chosen.length + 1;
      chosen.push({ x: sX.mn + (xRange * k) / ((nPeaks || 1) + 1), h: 0.4 * yRange, w: xRange / ((nPeaks || 1) * 4) });
    }
    chosen.sort((a, b) => a.x - b.x);
    return chosen;
  }

  function fitMultiPeakPro(xsIn, ysIn, opts){
    opts = opts || {};
    const shape = opts.shape || 'gauss'; // gauss | lorentz | pvoigt | emg
    const baseMode = opts.baseline || 'const'; // none | const | linear
    const tieFWHM = !!opts.tieFWHM;
    const neg = !!opts.negative;
    const sgn = neg ? -1 : 1;

    const paired = xsIn.map((x, i)=>({x, y: sgn * ysIn[i]})).filter(p=>isFinite(p.x)&&isFinite(p.y)).sort((a,b)=>a.x-b.x);
    if(paired.length < 5) throw new Error('Need at least 5 finite points for Multi-Peak Pro.');
    const xs = paired.map(p=>p.x), ys = paired.map(p=>p.y);
    const N = xs.length;
    const sX = statsMinMax(xs), sY = statsMinMax(ys);
    const xRange = Math.max(1e-9, sX.mx - sX.mn);
    const yRange = Math.max(1e-12, sY.mx - sY.mn);
    const dxMean = xRange / Math.max(1, N - 1);
    const nPk = Math.max(1, Math.min(8, parseInt(opts.n || 2, 10)));

    const seeds = (Array.isArray(opts.seeds) && opts.seeds.length === nPk)
      ? opts.seeds
      : findHiddenPeaks(xs, ys, nPk, opts.autoSeedMode || 'second_deriv');

    const nb = baseMode === 'none' ? 0 : (baseMode === 'linear' ? 2 : 1);
    // Width layout: if tieFWHM && (gauss||lorentz||pvoigt), 1 shared width at q[nb], else per peak!
    const tieWidthParam = tieFWHM && shape !== 'emg' && nPk > 1;
    const perPk = shape === 'pvoigt' ? (tieWidthParam ? 3 : 4)
      : shape === 'emg' ? 4
      : (tieWidthParam ? 2 : 3); // [A, xc, (w), (eta|tau)]

    const evalBase = (q, x) => nb === 0 ? 0 : (nb === 1 ? q[0] : q[0] + q[1] * (x - sX.mn));
    const evalComp = (q, pkIdx, x) => {
      const baseOff = nb + (tieWidthParam ? 1 : 0);
      const off = baseOff + pkIdx * perPk;
      const A = q[off], xc = q[off + 1];
      if(shape === 'emg'){
        const sig = Math.max(1e-9, q[off + 2]), tau = q[off + 3];
        return A * emgKernel(x, xc, sig, tau);
      }
      const w = Math.max(1e-9, tieWidthParam ? q[nb] : q[off + 2]);
      const u = (x - xc) / w;
      if(shape === 'lorentz') return A / (1 + 4 * u * u);
      if(shape === 'pvoigt'){
        const eta = clamp(tieWidthParam ? q[off + 2] : q[off + 3], 0, 1);
        return A * (eta / (1 + 4 * u * u) + (1 - eta) * Math.exp(-4 * Math.LN2 * u * u));
      }
      return A * Math.exp(-4 * Math.LN2 * u * u);
    };
    const evalModel = (q, x) => {
      let s = evalBase(q, x);
      for(let i=0;i<nPk;i++) s += evalComp(q, i, x);
      return s;
    };

    const wLo = Math.max(dxMean * 0.4, xRange * 1e-4);
    const lo = [], hi = [];
    if(nb >= 1){ lo.push(-Infinity); hi.push(Infinity); }
    if(nb >= 2){ lo.push(-Infinity); hi.push(Infinity); }
    if(tieWidthParam){ lo.push(wLo); hi.push(xRange); }

    const mkGuess = wMul => {
      const q = [];
      if(nb >= 1) q.push(sY.mn);
      if(nb >= 2) q.push(0);
      if(tieWidthParam){
        const avgW = seeds.reduce((s, p)=>s + p.w, 0) / seeds.length;
        q.push(clamp(avgW * wMul, wLo * 1.05, xRange * 0.9));
      }
      for(let k=0;k<nPk;k++){
        const sd = seeds[k];
        if(shape === 'emg'){
          const sig = clamp(sd.w * 0.42 * wMul, wLo, xRange * 0.6);
          q.push(Math.max(1e-5, sd.h * sig * 2.5), sd.x, sig, Math.max(wLo * 0.2, sig * 0.6));
        } else {
          q.push(sd.h, sd.x);
          if(!tieWidthParam) q.push(clamp(sd.w * wMul, wLo * 1.05, xRange * 0.9));
          if(shape === 'pvoigt') q.push(0.5);
        }
      }
      return q;
    };

    for(let k=0;k<nPk;k++){
      if(shape === 'emg'){
        lo.push(0, sX.mn, wLo * 0.4, wLo * 0.05);
        hi.push(10 * yRange * xRange, sX.mx, xRange, xRange);
      } else {
        lo.push(0, sX.mn);
        hi.push(3.5 * yRange, sX.mx);
        if(!tieWidthParam){ lo.push(wLo); hi.push(xRange); }
        if(shape === 'pvoigt'){ lo.push(0); hi.push(1); }
      }
    }

    const qLen = lo.length;
    const fixed = new Array(qLen).fill(false);
    const fixedVals = new Array(qLen).fill(NaN);
    if(Array.isArray(opts.fixedCenters)){
      const baseOff = nb + (tieWidthParam ? 1 : 0);
      opts.fixedCenters.forEach((fc, idx) => {
        if(idx < nPk && isFinite(fc)){
          const cIdx = baseOff + idx * perPk + 1;
          fixed[cIdx] = true; fixedVals[cIdx] = fc;
        }
      });
    }

    const guesses = [1, 0.55, 1.8].map(mkGuess);
    const lm = window.psFitMultiStart
      ? psFitMultiStart(evalModel, guesses, xs, ys, { lower: lo, upper: hi, fixed, fixedVals, maxIter: opts.maxIter || 300 })
      : psLevenbergMarquardt(evalModel, guesses[0], xs, ys, { lower: lo, upper: hi, fixed, fixedVals, maxIter: opts.maxIter || 300 });

    if(!lm || !isFinite(lm.sse)) throw new Error('Multi-peak fit did not converge.');
    const qFit = lm.p.slice();
    const kFree = (lm.freeIdx ? lm.freeIdx.length : qLen);
    const dof = Math.max(1, N - kFree);
    const rmse = Math.sqrt(lm.sse / dof);
    const invFun = window.psInvertSymMatrix || (PSX && PSX.stat && PSX.stat.invert);
    const covFree = (lm.normalFree && invFun) ? invFun(lm.normalFree) : null;
    const se = new Array(qLen).fill(NaN);
    if(covFree && lm.freeIdx){
      const s2 = lm.sse / dof;
      lm.freeIdx.forEach((gi, c) => { const v = covFree[c][c] * s2; se[gi] = v >= 0 ? Math.sqrt(v) : NaN; });
    }

    let my = 0; for(let i=0;i<N;i++) my += ys[i]; my /= N;
    let ssTot = 0; for(let i=0;i<N;i++) ssTot += (ys[i] - my)**2;
    const r2 = ssTot > 0 ? 1 - lm.sse / ssTot : 1;

    const peaks = [];
    let totArea = 0;
    const baseOff = nb + (tieWidthParam ? 1 : 0);
    for(let k=0;k<nPk;k++){
      const off = baseOff + k * perPk;
      const xc = qFit[off + 1];
      let height = qFit[off], fwhm = 0, area = 0, extra = NaN;
      if(shape === 'emg'){
        area = qFit[off];
        const sig = Math.max(1e-9, Math.abs(qFit[off + 2])), tau = Math.max(1e-9, Math.abs(qFit[off + 3]));
        const spanL = 4 * sig, spanR = 4 * sig + 6 * tau;
        const loScan = xc - spanL, hiScan = xc + spanR, nScan = 240;
        let xPk = xc, yPk = -Infinity, iPk = 0;
        const scanY = new Float64Array(nScan + 1);
        for(let si = 0; si <= nScan; si++){
          const xx = loScan + (hiScan - loScan) * (si / nScan);
          const yy = evalComp(qFit, k, xx);
          scanY[si] = yy;
          if(yy > yPk){ yPk = yy; xPk = xx; iPk = si; }
        }
        // Golden-section apex refinement around iPk bracket
        let ga = loScan + (hiScan - loScan) * (Math.max(0, iPk - 1) / nScan);
        let gb = loScan + (hiScan - loScan) * (Math.min(nScan, iPk + 1) / nScan);
        const phiG = 0.6180339887498949;
        for(let gi = 0; gi < 28; gi++){
          const g1 = gb - phiG * (gb - ga), g2 = ga + phiG * (gb - ga);
          if(evalComp(qFit, k, g1) > evalComp(qFit, k, g2)){ gb = g2; } else { ga = g1; }
        }
        xPk = 0.5 * (ga + gb);
        yPk = Math.max(yPk, evalComp(qFit, k, xPk));
        height = yPk;
        const halfH = 0.5 * yPk;
        const bisectHalf = (a0, b0) => {
          let a = a0, b = b0;
          for(let bi = 0; bi < 32; bi++){
            const mid = 0.5 * (a + b);
            if((evalComp(qFit, k, mid) - halfH) * (evalComp(qFit, k, a) - halfH) <= 0) b = mid;
            else a = mid;
          }
          return 0.5 * (a + b);
        };
        let xLeft = loScan, xRight = hiScan;
        for(let si = iPk; si > 0; si--) if(scanY[si] >= halfH && scanY[si - 1] < halfH){
          xLeft = bisectHalf(loScan + (hiScan - loScan) * ((si - 1) / nScan), loScan + (hiScan - loScan) * (si / nScan));
          break;
        }
        for(let si = iPk; si < nScan; si++) if(scanY[si] >= halfH && scanY[si + 1] < halfH){
          xRight = bisectHalf(loScan + (hiScan - loScan) * (si / nScan), loScan + (hiScan - loScan) * ((si + 1) / nScan));
          break;
        }
        fwhm = Math.max(1e-9, xRight - xLeft);
        extra = tau;
      } else {
        const w = tieWidthParam ? qFit[nb] : qFit[off + 2];
        fwhm = w;
        if(shape === 'lorentz'){ area = 0.5 * Math.PI * height * w; }
        else if(shape === 'pvoigt'){
          extra = clamp(tieWidthParam ? qFit[off + 2] : qFit[off + 3], 0, 1);
          area = height * w * (extra * Math.PI * 0.5 + (1 - extra) * Math.sqrt(Math.PI / (4 * Math.LN2)));
        } else {
          area = height * w * Math.sqrt(Math.PI / (4 * Math.LN2));
        }
      }
      totArea += Math.abs(area);
      peaks.push({
        idx: k, xc, fwhm, height: sgn * height, area: sgn * area, extra,
        seXc: se[off + 1], seH: shape === 'emg' ? NaN : se[off], seW: tieWidthParam ? se[nb] : se[off + 2]
      });
    }
    peaks.forEach(p => p.pct = totArea > 0 ? 100 * Math.abs(p.area) / totArea : NaN);
    peaks.sort((a, b) => a.xc - b.xc);

    return {
      shape, baseline: baseMode, tieFWHM: tieWidthParam, nPk, n: N, dof, r2, rmse, sse: lm.sse,
      iterations: lm.iterations, peaks, q: qFit, xmin: sX.mn, xmax: sX.mx, xs, ys: ys.map(v=>sgn*v),
      evalTotal: x => sgn * evalModel(qFit, x),
      evalBase: x => sgn * evalBase(qFit, x),
      evalComp: (pkIdx, x) => sgn * evalComp(qFit, pkIdx, x)
    };
  }

  /* ---- UI Modal Builder & Wiring ---- */
  let currentRes = null;
  let currentPeakRes = null;

  function ensureModal(){
    if($('psNlfitBack')) return;
    const div = document.createElement('div');
    div.id = 'psNlfitBack';
    div.innerHTML =
      '<div id="psNlfitBox" role="dialog" aria-label="PlotStudio NLFit Pro">' +
        '<div id="psNlfitHead">' +
          '<div>PlotStudio NLFit Pro <span class="ps-nl-badge">Global + ODR + Diagnostics</span></div>' +
          '<button type="button" id="psNlfitClose" title="Close">x</button>' +
        '</div>' +
        '<div id="psNlfitTabs">' +
          '<button type="button" class="ps-nl-tab active" data-tab="model">1. Model &amp; Data</button>' +
          '<button type="button" class="ps-nl-tab" data-tab="params">2. Parameters &amp; Bounds</button>' +
          '<button type="button" class="ps-nl-tab" data-tab="diag">3. Residuals &amp; Diagnostics</button>' +
          '<button type="button" class="ps-nl-tab" data-tab="peaks">4. Peak Deconv Pro (EMG / Tie-FWHM)</button>' +
        '</div>' +
        '<div id="psNlfitBody">' +
          '<div class="ps-nl-pane active" data-pane="model">' +
            '<div class="ps-nl-grid2">' +
              '<div class="ps-nl-card">' +
                '<h4>Function Catalog</h4>' +
                '<div class="ps-nl-row"><label>Category <select id="psNlCat" style="width:160px"></select></label><label>Model <select id="psNlModel" style="flex:1;min-width:180px"></select></label></div>' +
                '<div class="ps-nl-formula" id="psNlFormula">y = ...</div>' +
                '<div id="psNlCustomRow" class="ps-nl-row" style="display:none"><label style="width:100%">Custom f(x) <input type="text" id="psNlCustomExpr" value="a*x/(b+x) + c" style="flex:1;font-family:Consolas,monospace;padding:4px 6px"></label></div>' +
                '<div class="ps-nl-row">' +
                  '<label>Weighting <select id="psNlWeight">' +
                    '<option value="none">No Weighting (OLS)</option>' +
                    '<option value="y_err">Instrumental 1/yEr^2 (Y error)</option>' +
                    '<option value="y_poisson">Statistical 1/|y| (Poisson)</option>' +
                    '<option value="y_rel2">Relative 1/y^2 (Const % err)</option>' +
                    '<option value="orthogonal_xy">Orthogonal X+Y (Effective Variance IRLS)</option>' +
                    '<option value="y_spread">Equal Series Spread (1/SD^2)</option>' +
                  '</select></label>' +
                  '<label>Confidence <select id="psNlConf"><option value="0.90">90%</option><option value="0.95" selected>95%</option><option value="0.99">99%</option></select></label>' +
                  '<label>Max Iter <input type="number" id="psNlMaxIter" value="400" min="20" max="5000" style="width:62px"></label>' +
                '</div>' +
              '</div>' +
              '<div class="ps-nl-card">' +
                '<h4>Input Data &amp; Global Multi-Curve Pairing</h4>' +
                '<div class="ps-nl-row"><label>X Column <select id="psNlXCol"></select></label><label>Y Err (yEr) <select id="psNlYErr"></select></label><label>X Err (xEr) <select id="psNlXErr"></select></label></div>' +
                '<div class="ps-nl-series-list" id="psNlSeriesList"></div>' +
                '<div style="font-size:11px;color:#64748b">Tick 1 Y series for single-curve fit, or 2+ series for <b>Global Multi-Curve Fit</b> with Shared parameters.</div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-nl-pane" data-pane="params">' +
            '<div class="ps-nl-card">' +
              '<h4>Parameter Sharing, Constraints, Start Guesses &amp; Errors</h4>' +
              '<div class="ps-nl-row">' +
                '<button type="button" class="btn" id="psNlAutoGuessBtn">Auto-Guess Parameters</button>' +
                '<button type="button" class="btn" id="psNlClearBndBtn">Clear Fixed / Bounds</button>' +
                '<label><input type="checkbox" id="psNlPlotCI" checked> Draw 95% Confidence Band</label>' +
                '<label><input type="checkbox" id="psNlPlotPI" checked> Draw 95% Prediction Band</label>' +
              '</div>' +
              '<div style="max-height:310px;overflow:auto">' +
                '<table class="ps-nl-tbl" id="psNlParamTbl">' +
                  '<thead><tr><th>Parameter</th><th>Share</th><th>Fix</th><th>Value / Start</th><th>± SE</th><th>CI Half-Width</th><th>Lower</th><th>Upper</th><th>Dependency</th></tr></thead>' +
                  '<tbody></tbody>' +
                '</table>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-nl-pane" data-pane="diag">' +
            '<div class="ps-nl-kpi" id="psNlKpiGrid"></div>' +
            '<div class="ps-nl-diag-canvases">' +
              '<div class="ps-nl-card"><h4>Fit Curve &amp; Confidence / Prediction Bands</h4><canvas id="psNlFitCv" class="ps-nl-cv" width="420" height="220"></canvas></div>' +
              '<div class="ps-nl-card"><h4>Residuals vs X &amp; Normal Q-Q</h4><div class="ps-nl-row" style="font-size:11px"><label><input type="radio" name="psNlDiagView" value="resid" checked> Residuals vs X</label><label><input type="radio" name="psNlDiagView" value="qq"> Normal Probability Q-Q</label></div><canvas id="psNlResidCv" class="ps-nl-cv" width="420" height="220"></canvas></div>' +
            '</div>' +
            '<div class="ps-nl-card" id="psNlExtraDiagBox"><h4>Derived Physical Constants &amp; Global F-Test</h4><div id="psNlDerivedHtml" style="font-size:11.5px">Run a fit to inspect derived parameters, Durbin-Watson autocorrelation, and model selection criteria.</div></div>' +
          '</div>' +

          '<div class="ps-nl-pane" data-pane="peaks">' +
            '<div class="ps-nl-card">' +
              '<h4>Multi-Peak Deconvolution Pro (Gauss / Lorentz / Pseudo-Voigt / Asymmetric EMG)</h4>' +
              '<div class="ps-nl-row">' +
                '<label>X <select id="psNlPkX"></select></label>' +
                '<label>Y <select id="psNlPkY"></select></label>' +
                '<label>Shape <select id="psNlPkShape"><option value="gauss">Gaussian</option><option value="lorentz">Lorentzian</option><option value="pvoigt">Pseudo-Voigt</option><option value="emg">Asymmetric EMG</option></select></label>' +
                '<label>Baseline <select id="psNlPkBase"><option value="const">Constant</option><option value="linear">Linear</option><option value="none">None</option></select></label>' +
              '</div>' +
              '<div class="ps-nl-row">' +
                '<label>Peaks <input type="number" id="psNlPkN" value="2" min="1" max="8" style="width:50px"></label>' +
                '<label>Detection <select id="psNlPkDetect"><option value="second_deriv">2nd-Derivative (-d2y/dx2) Hidden Peaks</option><option value="maxima">Local Maxima</option></select></label>' +
                '<label><input type="checkbox" id="psNlPkTie"> Tie Shared FWHM Across Peaks</label>' +
                '<label><input type="checkbox" id="psNlPkNeg"> Negative Peaks (Dips)</label>' +
                '<label><input type="checkbox" id="psNlPkUsePicked"> Use Graph Picked Seeds</label>' +
                '<button type="button" class="btn" id="psNlPkUseGraphBtn" title="Close dialog and open interactive Peak Picker on Graph">⛰ Pick on Graph…</button>' +
                '<button type="button" class="btn primary" id="psNlPkRunBtn">Deconvolve Peaks</button>' +
                '<button type="button" class="btn" id="psNlPkPlotBtn">Plot on Graph</button>' +
                '<button type="button" class="btn" id="psNlPkWriteBtn">Write Peaks to Sheet</button>' +
              '</div>' +
              '<div id="psNlPkSummary" style="font-size:11.5px;color:#475569">Select X and Y columns and click Deconvolve Peaks.</div>' +
              '<div style="max-height:220px;overflow:auto"><table class="ps-nl-tbl" id="psNlPkTbl"><thead><tr><th>Peak #</th><th>Center (xc)</th><th>FWHM</th><th>Height</th><th>Area</th><th>Area %</th></tr></thead><tbody></tbody></table></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div id="psNlfitFoot">' +
          '<div id="psNlfitStatusMsg">Ready — choose a model and datasets, or switch to Peak Deconv Pro.</div>' +
          '<div class="ps-nl-acts">' +
            '<button type="button" class="btn primary" id="psNlRunFitBtn">Run NLFit</button>' +
            '<button type="button" class="btn" id="psNlPlotBtn">Plot + Bands</button>' +
            '<button type="button" class="btn" id="psNlWriteBtn">Write Fit + Resid</button>' +
            '<button type="button" class="btn" id="psNlAnchorBtn">Anchor Stats</button>' +
            '<button type="button" class="btn" id="psNlDoneBtn">Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(div);

    // Tab switching
    div.querySelectorAll('.ps-nl-tab').forEach(btn => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-tab');
        div.querySelectorAll('.ps-nl-tab').forEach(b => b.classList.toggle('active', b === btn));
        div.querySelectorAll('.ps-nl-pane').forEach(p => p.classList.toggle('active', p.getAttribute('data-pane') === t));
        if(t === 'diag' && currentRes) renderDiagCanvases(currentRes);
      };
    });

    const closeModal = () => div.classList.remove('open');
    $('psNlfitClose').onclick = closeModal;
    $('psNlDoneBtn').onclick = closeModal;
    div.addEventListener('click', ev => { if(ev.target === div) closeModal(); });

    // Populate Category & Model dropdowns
    const cats = ['All'];
    Object.keys(MODELS).forEach(k => { if(!cats.includes(MODELS[k].cat)) cats.push(MODELS[k].cat); });
    $('psNlCat').innerHTML = cats.map(c => '<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
    const refreshModelList = () => {
      const cat = $('psNlCat').value;
      const keys = Object.keys(MODELS).filter(k => cat === 'All' || MODELS[k].cat === cat);
      const prev = $('psNlModel').value;
      $('psNlModel').innerHTML = keys.map(k => '<option value="'+k+'">'+esc(MODELS[k].name)+'</option>').join('');
      if(keys.includes(prev)) $('psNlModel').value = prev;
      else if(keys.includes('exp1')) $('psNlModel').value = 'exp1';
      syncModelMeta();
    };
    $('psNlCat').onchange = refreshModelList;
    $('psNlModel').onchange = syncModelMeta;
    $('psNlCustomExpr').oninput = syncModelMeta;
    $('psNlSeriesList').addEventListener('change', () => buildParamTable());
    $('psNlParamTbl').addEventListener('change', ev => {
      if(ev.target && ev.target.classList.contains('ps-nl-sh')) buildParamTable(true);
    });
    $('psNlAutoGuessBtn').onclick = () => { buildParamTable(false, true); $('psNlfitStatusMsg').textContent = 'Initial values estimated from active dataset(s).'; };
    $('psNlClearBndBtn').onclick = () => {
      $('psNlParamTbl').querySelectorAll('.ps-nl-lo,.ps-nl-hi').forEach(i => i.value = '');
      $('psNlParamTbl').querySelectorAll('.ps-nl-fx').forEach(c => c.checked = false);
      $('psNlfitStatusMsg').textContent = 'Cleared parameter bounds and locks.';
    };

    $('psNlRunFitBtn').onclick = () => executeModalFit(false);
    $('psNlPlotBtn').onclick = () => {
      if(!currentRes) executeModalFit(true);
      else plotResultToGraph(currentRes);
    };
    $('psNlWriteBtn').onclick = () => {
      if(!currentRes){ $('psNlfitStatusMsg').textContent = 'Run a fit first.'; return; }
      writeResultToSheet(currentRes);
    };
    $('psNlAnchorBtn').onclick = () => {
      if(!currentRes){ $('psNlfitStatusMsg').textContent = 'Run a fit first.'; return; }
      anchorFitBox(currentRes);
    };
    div.querySelectorAll('input[name="psNlDiagView"]').forEach(r => {
      r.onchange = () => { if(currentRes) renderDiagCanvases(currentRes); };
    });

    // Peak Deconv Pro actions
    if($('psNlPkUseGraphBtn')) $('psNlPkUseGraphBtn').onclick = () => {
      closeModal();
      if(window._psPeakBase) window._psPeakBase.open({ tab: 'peaks' });
    };
    $('psNlPkRunBtn').onclick = () => executeModalPeaks();
    $('psNlPkPlotBtn').onclick = () => {
      if(!currentPeakRes) executeModalPeaks();
      if(currentPeakRes) plotPeakProToGraph(currentPeakRes);
    };
    $('psNlPkWriteBtn').onclick = () => {
      if(!currentPeakRes){ $('psNlfitStatusMsg').textContent = 'Deconvolve peaks first.'; return; }
      writePeakProToSheet(currentPeakRes);
    };

    refreshModelList();
  }

  function syncModelMeta(){
    const mk = $('psNlModel').value || 'exp1';
    const M = MODELS[mk] || MODELS.exp1;
    $('psNlCustomRow').style.display = mk === 'custom' ? 'flex' : 'none';
    if(mk === 'custom'){
      try{
        const cmp = compileCustomExpr($('psNlCustomExpr').value);
        $('psNlFormula').textContent = 'y = ' + cmp.expr + '   [' + cmp.params.join(', ') + ']';
      }catch(_){
        $('psNlFormula').textContent = 'Custom syntax pending...';
      }
    } else {
      $('psNlFormula').textContent = M.formula;
    }
    buildParamTable();
  }

  function getSelectedSeriesFromUI(){
    const cols = window.columns || [];
    const xi = +($('psNlXCol') ? $('psNlXCol').value : 0);
    const yiErr = +($('psNlYErr') ? $('psNlYErr').value : -1);
    const xiErr = +($('psNlXErr') ? $('psNlXErr').value : -1);
    const checked = Array.from(document.querySelectorAll('#psNlSeriesList input[type="checkbox"]:checked')).map(c => +c.value);
    const excl = window._excludedRowIndices || new Set();
    const out = [];
    checked.forEach(yi => {
      if(!cols[yi] || !cols[xi] || yi === xi) return;
      const xs = [], ys = [], xErr = [], yErr = [], rowIndices = [];
      const nR = typeof window.numRows === 'number' ? window.numRows : cols[yi].values.length;
      for(let r=0;r<nR;r++){
        if(excl.has(r)) continue;
        const xv = parseFloat(cols[xi].values[r]), yv = parseFloat(cols[yi].values[r]);
        if(!isFinite(xv) || !isFinite(yv)) continue;
        xs.push(xv); ys.push(yv); rowIndices.push(r);
        xErr.push(xiErr >= 0 && cols[xiErr] ? parseFloat(cols[xiErr].values[r]) : NaN);
        yErr.push(yiErr >= 0 && cols[yiErr] ? parseFloat(cols[yiErr].values[r]) : NaN);
      }
      if(xs.length >= 2){
        out.push({ name: cols[yi].longName || cols[yi].name, xs, ys, xErr, yErr, xColIdx: xi, yColIdx: yi, rowIndices });
      }
    });
    return out;
  }

  function buildParamTable(preserveShare, forceAutoGuess){
    const tbody = $('psNlParamTbl') && $('psNlParamTbl').querySelector('tbody');
    if(!tbody) return;
    const mk = $('psNlModel').value || 'exp1';
    const M = MODELS[mk] || MODELS.exp1;
    let params = M.params.slice();
    let guessFn = M.guess;
    if(mk === 'custom'){
      try{
        const cmp = compileCustomExpr($('psNlCustomExpr').value);
        params = cmp.params;
        guessFn = (xs, ys) => (window.psSmartCustomGuesses ? psSmartCustomGuesses(cmp.f, params, xs, ys)[1] : params.map(()=>1));
      }catch(_){}
    }
    const series = getSelectedSeriesFromUI();
    const D = Math.max(1, series.length);
    const isGlobal = series.length > 1;

    // Preserve previous share checkboxes if toggled
    const prevShare = {};
    if(preserveShare){
      tbody.querySelectorAll('.ps-nl-sh').forEach(cb => { prevShare[+cb.dataset.j] = cb.checked; });
    }
    const shared = params.map((_, j) => {
      if(!isGlobal) return false;
      if(preserveShare && prevShare[j] !== undefined) return prevShare[j];
      return M.defaultShared ? !!M.defaultShared[j] : j > 0;
    });

    const defBnd = typeof M.bounds === 'function' ? M.bounds() : [params.map(()=>-Infinity), params.map(()=>Infinity)];
    const curveGuesses = series.length
      ? series.map(s => { try{ const g = guessFn(s.xs, s.ys); return Array.isArray(g) && g.length === params.length ? g : params.map(()=>1); }catch(_){ return params.map(()=>1); } })
      : [params.map(()=>1)];

    const rows = [];
    const addRow = (j, curveIdx, label, val0, isShared) => {
      const loDef = isFinite(defBnd[0][j]) ? defBnd[0][j] : '';
      const hiDef = isFinite(defBnd[1][j]) ? defBnd[1][j] : '';
      const shCell = isGlobal && curveIdx <= 0
        ? '<input type="checkbox" class="ps-nl-sh" data-j="'+j+'"'+(isShared?' checked':'')+'>'
        : (isGlobal ? '<span style="color:#94a3b8">indiv</span>' : '—');
      rows.push('<tr data-j="'+j+'" data-c="'+curveIdx+'">' +
        '<td><b>'+esc(label)+'</b></td>' +
        '<td style="text-align:center">'+shCell+'</td>' +
        '<td style="text-align:center"><input type="checkbox" class="ps-nl-fx"></td>' +
        '<td><input type="number" step="any" class="ps-nl-val" value="'+esc(isFinite(val0)?fmt(val0,6):'1')+'"></td>' +
        '<td class="ps-nl-se">—</td>' +
        '<td class="ps-nl-ci">—</td>' +
        '<td><input type="number" step="any" class="ps-nl-lo" placeholder="-inf" value="'+esc(loDef)+'"></td>' +
        '<td><input type="number" step="any" class="ps-nl-hi" placeholder="+inf" value="'+esc(hiDef)+'"></td>' +
        '<td class="ps-nl-dep">—</td>' +
      '</tr>');
    };

    params.forEach((p, j) => {
      if(shared[j]){
        const meanG = curveGuesses.reduce((s, g) => s + (isFinite(g[j]) ? g[j] : 1), 0) / curveGuesses.length;
        addRow(j, -1, p + ' (shared)', meanG, true);
      } else if(isGlobal){
        series.forEach((s, d) => {
          addRow(j, d, s.name.slice(0, 14) + ':' + p, curveGuesses[d][j], false);
        });
      } else {
        addRow(j, 0, p, curveGuesses[0][j], false);
      }
    });
    tbody.innerHTML = rows.join('');
    if(forceAutoGuess && currentRes) currentRes = null;
  }

  function executeModalFit(andPlot){
    try{
      const mk = $('psNlModel').value || 'exp1';
      const series = getSelectedSeriesFromUI();
      if(!series.length){ $('psNlfitStatusMsg').textContent = 'Select at least one Y dataset.'; return; }
      const trs = Array.from(document.querySelectorAll('#psNlParamTbl tbody tr'));
      const M = MODELS[mk] || MODELS.exp1;
      let params = M.params;
      if(mk === 'custom') params = compileCustomExpr($('psNlCustomExpr').value).params;
      const shared = params.map((_, j) => {
        const cb = document.querySelector('#psNlParamTbl .ps-nl-sh[data-j="'+j+'"]');
        return series.length > 1 && !!(cb && cb.checked);
      });

      const starts = [], lower = [], upper = [], fixed = [], fixedVals = [];
      trs.forEach(tr => {
        const sv = parseFloat(tr.querySelector('.ps-nl-val').value);
        const lv = parseFloat(tr.querySelector('.ps-nl-lo').value);
        const hv = parseFloat(tr.querySelector('.ps-nl-hi').value);
        const fx = tr.querySelector('.ps-nl-fx').checked;
        starts.push(isFinite(sv) ? sv : NaN);
        lower.push(isFinite(lv) ? lv : -Infinity);
        upper.push(isFinite(hv) ? hv : Infinity);
        fixed.push(fx);
        fixedVals.push(isFinite(sv) ? sv : 1);
      });

      const res = runFitEngine({
        modelKey: mk,
        customExpr: $('psNlCustomExpr').value,
        series, shared,
        weightMode: $('psNlWeight').value,
        confLevel: parseFloat($('psNlConf').value) || 0.95,
        maxIter: parseInt($('psNlMaxIter').value, 10) || 400,
        starts, lower, upper, fixed, fixedVals
      });
      currentRes = res;

      // Update Parameter table cells with fitted values, SE, CI, Dependency
      trs.forEach((tr, idx) => {
        if(idx >= res.q.length) return;
        tr.querySelector('.ps-nl-val').value = fmt(res.q[idx], 6);
        tr.querySelector('.ps-nl-se').textContent = isFinite(res.se[idx]) ? fmt(res.se[idx], 4) : (res.fixed[idx] ? '(fixed)' : '—');
        tr.querySelector('.ps-nl-ci').textContent = isFinite(res.ciHalf[idx]) ? ('±' + fmt(res.ciHalf[idx], 4)) : '—';
        const depEl = tr.querySelector('.ps-nl-dep');
        const dv = res.dependency[idx];
        depEl.textContent = isFinite(dv) ? dv.toFixed(4) : '—';
        depEl.classList.toggle('ps-nl-dep-warn', isFinite(dv) && dv > 0.99);
      });

      updateDiagSummary(res);
      renderDiagCanvases(res);
      // Sync window._lastFit for compatibility with chart / Fit Bands
      const s0 = res.perSeries[0];
      const pred0 = x => res.evalModel(s0.p, x);
      window._lastFitModel = { f: res.evalModel, p: s0.p.slice() };
      window._lastFit = {
        xs: s0.xs, ys: s0.ys, ws: null, predictFn: pred0, type: res.modelKey,
        modelLabel: res.modelName, r2: res.r2, paramNames: res.params, params: s0.p.slice(),
        se: res.se.slice(0, res.params.length), kFree: res.kFree,
        stats: { n: res.N, k: res.kFree, dof: res.dof, ssRes: res.sseRaw, ssResW: res.sseW, r2: res.r2, adjR2: res.adjR2, rmse: res.rmse, chi2Red: res.chi2Red, aic: res.aic, aicc: res.aicc }
      };
      if(typeof window.psRenderInlineResiduals === 'function') try{ window.psRenderInlineResiduals(window._lastFit); }catch(_){}

      $('psNlfitStatusMsg').innerHTML =
        '<b>Converged ('+res.iterations+' iters'+(res.irlsIters>1?', '+res.irlsIters+' IRLS':'')+')</b> — R² = '+res.r2.toFixed(5)+', Reduced chi2 = '+fmt(res.chi2Red,4)+', AICc = '+fmt(res.aicc,5);
      // If user clicked Run Fit from Model tab, switch to Parameters tab to display Value / ±SE / CI / Dependency
      const curTab = document.querySelector('#psNlfitTabs .ps-nl-tab.active');
      if(curTab && curTab.getAttribute('data-tab') === 'model'){
        const pBtn = document.querySelector('#psNlfitTabs .ps-nl-tab[data-tab="params"]');
        if(pBtn) pBtn.click();
      }
      if(andPlot) plotResultToGraph(res);
    }catch(err){
      $('psNlfitStatusMsg').textContent = 'Fit error: ' + err.message;
    }
  }

  function updateDiagSummary(res){
    const kpi = $('psNlKpiGrid');
    if(!kpi) return;
    const boxes = [
      ['R²', res.r2.toFixed(5)],
      ['Adj. R²', isFinite(res.adjR2) ? res.adjR2.toFixed(5) : '—'],
      ['Reduced chi2', fmt(res.chi2Red, 4)],
      ['RMSE', fmt(res.rmse, 4)],
      ['AICc / BIC', fmt(res.aicc, 4) + ' / ' + fmt(res.bic, 4)],
      ['Durbin-Watson d', isFinite(res.durbinWatson) ? res.durbinWatson.toFixed(3) : '—'],
      ['Lag-1 Auto r1', isFinite(res.lag1Auto) ? res.lag1Auto.toFixed(3) : '—'],
      ['Skewness', isFinite(res.skewness) ? res.skewness.toFixed(3) : '—']
    ];
    kpi.innerHTML = boxes.map(([k,v]) => '<div class="ps-nl-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');

    const parts = [];
    res.perSeries.forEach(s => {
      if(s.derived){
        const ds = Object.keys(s.derived).filter(k => isFinite(s.derived[k])).map(k => '<b>'+esc(k)+'</b> = '+fmt(s.derived[k], 5)).join(' · ');
        if(ds) parts.push('<div><i>'+esc(s.name)+'</i> (R²='+s.r2.toFixed(4)+'): ' + ds + '</div>');
      }
    });
    if(res.globalFTest){
      const ft = res.globalFTest;
      const verdict = ft.favorGlobal === true ? '<span style="color:#15803d;font-weight:700">Sharing statistically justified (p >= 0.05)</span>'
        : (ft.favorGlobal === false ? '<span style="color:#b91c1c;font-weight:700">Separate fits significantly lower SSE (p < 0.05)</span>' : '');
      parts.push('<div style="margin-top:4px"><b>Global vs Separate F-Test:</b> F('+ft.d1+', '+ft.d2+') = '+ft.F.toFixed(3)+', p = '+(isFinite(ft.pF)?ft.pF.toFixed(4):'—')+' — '+verdict+'</div>');
    }
    $('psNlDerivedHtml').innerHTML = parts.length ? parts.join('') : 'No extra derived constants for this model.';
  }

  function renderDiagCanvases(res){
    const fc = $('psNlFitCv'), rc = $('psNlResidCv');
    if(!fc || !rc) return;
    const PAL = ['#1b5e7a', '#d62728', '#2ca02c', '#9467bd', '#ff7f0e', '#0e7490'];
    const fitCtx = fc.getContext('2d');
    if(fitCtx){
      const W = fc.width, H = fc.height, pad = 28;
      fitCtx.clearRect(0, 0, W, H);
      const sx = statsMinMax(res.xsAll);
      const allY = res.ysAll.slice();
      res.perSeries.forEach(s => s.grid.forEach(g => { if(isFinite(g.piLo)) allY.push(g.piLo, g.piHi); }));
      const sy = statsMinMax(allY);
      const rx = (sx.mx - sx.mn) || 1, ry = (sy.mx - sy.mn) || 1;
      const px = x => pad + ((x - sx.mn) / rx) * (W - 2 * pad);
      const py = y => H - pad - ((y - sy.mn) / ry) * (H - 2 * pad);

      fitCtx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#334155' : '#cbd5e1'); fitCtx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
      res.perSeries.forEach((s, d) => {
        const col = PAL[d % PAL.length];
        // PI & CI bands for curve
        if(s.grid.length > 2){
          fitCtx.fillStyle = col + '18';
          fitCtx.beginPath();
          s.grid.forEach((g, i) => i ? fitCtx.lineTo(px(g.x), py(g.piHi)) : fitCtx.moveTo(px(g.x), py(g.piHi)));
          for(let i=s.grid.length-1;i>=0;i--) fitCtx.lineTo(px(s.grid[i].x), py(s.grid[i].piLo));
          fitCtx.closePath(); fitCtx.fill();

          fitCtx.fillStyle = col + '2e';
          fitCtx.beginPath();
          s.grid.forEach((g, i) => i ? fitCtx.lineTo(px(g.x), py(g.ciHi)) : fitCtx.moveTo(px(g.x), py(g.ciHi)));
          for(let i=s.grid.length-1;i>=0;i--) fitCtx.lineTo(px(s.grid[i].x), py(s.grid[i].ciLo));
          fitCtx.closePath(); fitCtx.fill();

          fitCtx.strokeStyle = col; fitCtx.lineWidth = 2;
          fitCtx.beginPath();
          s.grid.forEach((g, i) => i ? fitCtx.lineTo(px(g.x), py(g.y)) : fitCtx.moveTo(px(g.x), py(g.y)));
          fitCtx.stroke();
        }
        fitCtx.fillStyle = col;
        for(let i=0;i<s.xs.length;i++){
          fitCtx.beginPath(); fitCtx.arc(px(s.xs[i]), py(s.ys[i]), 3, 0, Math.PI * 2); fitCtx.fill();
        }
      });
    }

    const resCtx = rc.getContext('2d');
    if(resCtx){
      const W = rc.width, H = rc.height, pad = 28;
      resCtx.clearRect(0, 0, W, H);
      resCtx.strokeStyle = (document.documentElement.dataset.theme === 'dark' ? '#334155' : '#cbd5e1'); resCtx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
      const modeEl = document.querySelector('input[name="psNlDiagView"]:checked');
      const mode = modeEl ? modeEl.value : 'resid';
      if(mode === 'qq' && res.qqPoints.length){
        const sx = statsMinMax(res.qqPoints.map(p=>p.x)), sy = statsMinMax(res.qqPoints.map(p=>p.y));
        const mn = Math.min(sx.mn, sy.mn), mx = Math.max(sx.mx, sy.mx) || 1, rng = (mx - mn) || 1;
        const px = v => pad + ((v - mn) / rng) * (W - 2*pad);
        const py = v => H - pad - ((v - mn) / rng) * (H - 2*pad);
        resCtx.strokeStyle = '#94a3b8'; resCtx.setLineDash([4, 3]);
        resCtx.beginPath(); resCtx.moveTo(px(mn), py(mn)); resCtx.lineTo(px(mx), py(mx)); resCtx.stroke();
        resCtx.setLineDash([]);
        resCtx.fillStyle = '#0f766e';
        res.qqPoints.forEach(p => { resCtx.beginPath(); resCtx.arc(px(p.x), py(p.y), 3, 0, Math.PI*2); resCtx.fill(); });
      } else {
        const sx = statsMinMax(res.xsAll);
        const sr = statsMinMax(res.resRaw.concat([0]));
        const rx = (sx.mx - sx.mn) || 1, ry = (sr.mx - sr.mn) || 1;
        const px = x => pad + ((x - sx.mn) / rx) * (W - 2*pad);
        const py = y => H - pad - ((y - sr.mn) / ry) * (H - 2*pad);
        resCtx.strokeStyle = '#94a3b8'; resCtx.setLineDash([4, 3]);
        resCtx.beginPath(); resCtx.moveTo(pad, py(0)); resCtx.lineTo(W - pad, py(0)); resCtx.stroke();
        resCtx.setLineDash([]);
        res.perSeries.forEach((s, d) => {
          resCtx.fillStyle = PAL[d % PAL.length];
          for(let i=0;i<s.xs.length;i++){
            resCtx.beginPath(); resCtx.arc(px(s.xs[i]), py(s.residuals[i]), 3, 0, Math.PI*2); resCtx.fill();
          }
        });
      }
    }
  }

  function plotResultToGraph(res){
    if(typeof window.switchView === 'function') window.switchView('graph');
    if(typeof window.psClearFitLines === 'function') window.psClearFitLines();
    if(typeof window.psPauseLivePlot === 'function') window.psPauseLivePlot(1500);

    const PAL = ['#d62728', '#1b5e7a', '#2ca02c', '#9467bd', '#ff7f0e', '#0e7490'];
    const wantCI = $('psNlPlotCI') ? $('psNlPlotCI').checked : true;
    const wantPI = $('psNlPlotPI') ? $('psNlPlotPI').checked : true;
    if(!window.chart && typeof window.plotGraph === 'function') window.plotGraph();

    if(window.chart && window.chart.data){
      window.chart.data.datasets = window.chart.data.datasets.filter(d => !d._psNlFit && !d._psBand);
      res.perSeries.forEach((s, d) => {
        const col = PAL[d % PAL.length];
        const fn = x => res.evalModel(s.p, x);
        if(wantPI){
          window.chart.data.datasets.push({
            type:'line', label: (res.isGlobal ? s.name + ' ' : '') + Math.round(res.confLevel*100)+'% PI upper',
            data: s.grid.map(g=>({x:g.x,y:g.piHi})), borderColor: col + '66', borderWidth: 1, borderDash:[4,3],
            pointRadius:0, fill:'+1', backgroundColor: col + '16', _psNlFit:true, _psBand:true
          });
          window.chart.data.datasets.push({
            type:'line', label: (res.isGlobal ? s.name + ' ' : '') + Math.round(res.confLevel*100)+'% PI lower',
            _psHide:true, data: s.grid.map(g=>({x:g.x,y:g.piLo})), borderColor: col + '66', borderWidth: 1, borderDash:[4,3],
            pointRadius:0, fill:false, _psNlFit:true, _psBand:true
          });
        }
        if(wantCI){
          window.chart.data.datasets.push({
            type:'line', label: (res.isGlobal ? s.name + ' ' : '') + Math.round(res.confLevel*100)+'% CI upper',
            data: s.grid.map(g=>({x:g.x,y:g.ciHi})), borderColor: 'transparent', borderWidth: 0,
            pointRadius:0, fill:'+1', backgroundColor: col + '2e', _psNlFit:true, _psBand:true
          });
          window.chart.data.datasets.push({
            type:'line', label: (res.isGlobal ? s.name + ' ' : '') + Math.round(res.confLevel*100)+'% CI lower',
            _psHide:true, data: s.grid.map(g=>({x:g.x,y:g.ciLo})), borderColor: 'transparent', borderWidth: 0,
            pointRadius:0, fill:false, _psNlFit:true, _psBand:true
          });
        }
        window.chart.data.datasets.push({
          type:'line', label: s.name + ' fit (R²=' + s.r2.toFixed(4) + ')',
          data: s.grid.map(g=>({x:g.x, y:g.y})), borderColor: col, borderWidth: 2.3,
          pointRadius:0, fill:false, _isDynamicFit:true, _fitFn:fn, _fitN:220, _psNlFit:true
        });
      });
      window.chart.update();
      if(window._psSyncLiveSig) window._psSyncLiveSig();
      try{
        const s0 = res.perSeries[0];
        if(s0){
          const wLbl = res.wMode === 'none' ? 'OLS' : (res.wMode || 'NLFit');
          window._lastFit = {
            xs: s0.xs, ys: s0.ys, ws: res.weights && res.weights.length === s0.xs.length ? res.weights : null,
            weightMode: res.wMode || 'none', weightLabel: wLbl,
            rowIndices: s0.rowIndices, predictFn: x => res.evalModel(s0.p, x),
            type: res.modelKey || 'nlfit', modelLabel: res.modelName || 'NLFit Pro',
            r2: s0.r2, paramNames: res.qNames, params: res.q, se: res.se,
            kFree: res.kFree, residuals: s0.residuals,
            stats: { r2: res.r2, adjR2: res.adjR2, rmse: res.rmse, chi2Red: res.chi2Red, ssRes: res.sseRaw }
          };
          if(typeof window.psRenderInlineResiduals === 'function') window.psRenderInlineResiduals(window._lastFit);
        }
      }catch(_){}
    }
    window.setStatus && setStatus('NLFit Pro curve(s) + bands plotted ('+res.D+' series, R² = '+res.r2.toFixed(4)+').');
  }

  function writeResultToSheet(res){
    const H2 = window._psHelpers;
    if(!H2 || typeof H2.addCols !== 'function'){ $('psNlfitStatusMsg').textContent = 'Worksheet helper unavailable.'; return; }
    const colsToAdd = [];
    const nR = typeof window.numRows === 'number' ? window.numRows : res.N;
    res.perSeries.forEach(s => {
      const fitCol = new Array(nR).fill('');
      const resCol = new Array(nR).fill('');
      s.rowIndices.forEach((rowIdx, i) => {
        fitCol[rowIdx] = s.fitted[i];
        resCol[rowIdx] = s.residuals[i];
      });
      colsToAdd.push(['Fit(' + s.name + ')', fitCol]);
      colsToAdd.push(['Resid(' + s.name + ')', resCol]);
    });
    if(res.perSeries.length === 1){
      const s0 = res.perSeries[0];
      colsToAdd.push(['FitGrid_X', s0.grid.map(g=>g.x), 'X']);
      colsToAdd.push(['FitGrid_Y', s0.grid.map(g=>g.y)]);
      colsToAdd.push(['CI_Lo', s0.grid.map(g=>g.ciLo)]);
      colsToAdd.push(['CI_Hi', s0.grid.map(g=>g.ciHi)]);
      colsToAdd.push(['PI_Lo', s0.grid.map(g=>g.piLo)]);
      colsToAdd.push(['PI_Hi', s0.grid.map(g=>g.piHi)]);
    }
    H2.addCols(colsToAdd, 'NLFit Pro columns written to worksheet.');
    $('psNlfitStatusMsg').textContent = 'Added ' + colsToAdd.length + ' fit/residual/band columns to worksheet.';
  }

  function anchorFitBox(res){
    if(typeof window.psAddStatBox !== 'function') return;
    const lines = [res.modelName + (res.isGlobal ? ' [Global x'+res.D+']' : '')];
    lines.push('R² = ' + res.r2.toFixed(5) + '   Adj.R² = ' + (isFinite(res.adjR2)?res.adjR2.toFixed(5):'—'));
    lines.push('chi2_red = ' + fmt(res.chi2Red, 4) + '   AICc = ' + fmt(res.aicc, 4) + '   DW = ' + (isFinite(res.durbinWatson)?res.durbinWatson.toFixed(2):'—'));
    res.qNames.slice(0, 8).forEach((nm, i) => {
      lines.push(nm + ' = ' + fmt(res.q[i], 5) + (isFinite(res.se[i]) ? ' ± ' + fmt(res.se[i], 3) : ''));
    });
    window.psAddStatBox(lines.join('\n'), { fontSize: 10.5 });
    $('psNlfitStatusMsg').textContent = 'Anchored statistics box onto graph.';
  }

  function executeModalPeaks(){
    try{
      const cols = window.columns || [];
      const xi = +$('psNlPkX').value, yi = +$('psNlPkY').value;
      if(!cols[xi] || !cols[yi] || xi === yi) throw new Error('Choose two distinct X and Y columns.');
      const nR = typeof window.numRows === 'number' ? window.numRows : cols[yi].values.length;
      const ex = window._excludedRowIndices;
      const xs = [], ys = [], rowIndices = [];
      for(let r=0;r<nR;r++){
        if(ex && ex.has && ex.has(r)) continue;
        const xv = parseFloat(cols[xi].values[r]), yv = parseFloat(cols[yi].values[r]);
        if(isFinite(xv) && isFinite(yv)){ xs.push(xv); ys.push(yv); rowIndices.push(r); }
      }
      const picked = ($('psNlPkUsePicked') && $('psNlPkUsePicked').checked && window._psPeakBase) ? window._psPeakBase.getPeakSeeds() : [];
      const res = fitMultiPeakPro(xs, ys, {
        shape: $('psNlPkShape').value,
        baseline: $('psNlPkBase').value,
        n: picked.length ? picked.length : (+$('psNlPkN').value || 2),
        seeds: picked.length ? picked : undefined,
        autoSeedMode: $('psNlPkDetect').value,
        tieFWHM: $('psNlPkTie').checked,
        negative: $('psNlPkNeg').checked
      });
      res.rowIndices = rowIndices;
      currentPeakRes = res;
      const tbody = $('psNlPkTbl').querySelector('tbody');
      tbody.innerHTML = res.peaks.map((p, i) =>
        '<tr><td>'+(i+1)+'</td><td>'+fmt(p.xc,5)+(isFinite(p.seXc)?' ± '+fmt(p.seXc,3):'')+'</td>' +
        '<td>'+fmt(p.fwhm,4)+(isFinite(p.seW)?' ± '+fmt(p.seW,3):'')+'</td>' +
        '<td>'+fmt(p.height,5)+'</td><td>'+fmt(p.area,5)+'</td><td>'+fmt(p.pct,3)+'%</td></tr>'
      ).join('');
      $('psNlPkSummary').innerHTML = '<b>'+esc(res.shape.toUpperCase())+' x'+res.nPk+'</b>'+(res.tieFWHM?' [Tie-FWHM]':'')+' — R² = <b>'+res.r2.toFixed(5)+'</b>, RMSE = '+fmt(res.rmse,4)+', '+res.iterations+' iters';
      $('psNlfitStatusMsg').textContent = 'Peak Deconv Pro converged: ' + res.nPk + ' peak(s), R² = ' + res.r2.toFixed(4);
    }catch(err){
      $('psNlfitStatusMsg').textContent = 'Peak Deconv error: ' + err.message;
    }
  }

  function plotPeakProToGraph(res){
    if(typeof window.switchView === 'function') window.switchView('graph');
    if(!window.chart && typeof window.plotGraph === 'function') window.plotGraph();
    if(!window.chart || !window.chart.data) return;
    const COL = ['#2b7a3d','#c0592b','#6a3d9a','#1f78b4','#b8860b','#d6336c'];
    window.chart.data.datasets = window.chart.data.datasets.filter(d => !d._psMP && !d._psNlFit);
    const gridN = 320;
    const gridX = Array.from({length: gridN}, (_, i) => res.xmin + (res.xmax - res.xmin) * i / (gridN - 1));
    window.chart.data.datasets.push({
      type:'line', label: res.shape.toUpperCase() + ' Total Fit (R²=' + res.r2.toFixed(4) + ')',
      data: gridX.map(x => ({x, y: res.evalTotal(x)})), borderColor: '#d62728', borderWidth: 2.4, pointRadius: 0, fill: false, _psMP: true
    });
    res.peaks.forEach((p, i) => {
      window.chart.data.datasets.push({
        type:'line', label: 'Peak ' + (i + 1) + ' (' + p.pct.toFixed(1) + '%)',
        data: gridX.map(x => ({x, y: res.evalBase(x) + res.evalComp(p.idx, x)})),
        borderColor: COL[i % COL.length], borderWidth: 1.5, borderDash: [6, 3], pointRadius: 0, fill: false, _psMP: true
      });
    });
    window.chart.update();
    if(window._psSyncLiveSig) window._psSyncLiveSig();
    try{
      window._lastFit = {
        xs: res.xs, ys: res.ys, ws: null, weightMode: 'none', weightLabel: 'Peaks',
        rowIndices: res.rowIndices, predictFn: res.evalTotal, type: 'peakpro_' + res.shape,
        modelLabel: res.shape.toUpperCase() + ' x' + res.nPk,
        r2: res.r2, paramNames: ['nPk'], params: [res.nPk], se: [NaN], kFree: res.q ? res.q.length : res.nPk * 3,
        stats: { r2: res.r2, rmse: res.rmse, ssRes: res.sse }
      };
      if(typeof window.psRenderInlineResiduals === 'function') window.psRenderInlineResiduals(window._lastFit);
    }catch(_){}
  }

  function writePeakProToSheet(res){
    const H2 = window._psHelpers;
    if(!H2 || typeof H2.addCols !== 'function') return;
    const N = 300;
    const X = Array.from({length: N}, (_, i) => res.xmin + (res.xmax - res.xmin) * i / (N - 1));
    const cols = [['PeakPro_X', X, 'X'], ['PeakPro_Total', X.map(res.evalTotal)]];
    res.peaks.forEach((p, i) => cols.push(['PeakPro_P' + (i + 1), X.map(x => res.evalBase(x) + res.evalComp(p.idx, x))]));
    cols.push(['PeakPro_Resid', res.xs.map((x, i) => res.ys[i] - res.evalTotal(x))]);
    H2.addCols(cols, 'Peak Deconvolution Pro curves written to worksheet.');
  }

  function populateColumnsUI(defaultTab){
    const cols = window.columns || [];
    const H2 = window._psHelpers;
    const cur = H2 && H2.cur ? H2.cur() : -1;
    let xiDef = cols.findIndex(c => c.type === 'X');
    if(xiDef < 0) xiDef = 0;
    const yCols = cols.map((c, i) => ({c, i})).filter(o => o.c.type !== 'X');
    const colOpts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
    const errOpts = '<option value="-1">(none)</option>' + cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');

    $('psNlXCol').innerHTML = colOpts;
    $('psNlXCol').value = String(xiDef);
    $('psNlYErr').innerHTML = errOpts;
    $('psNlXErr').innerHTML = errOpts;
    const autoYErr = cols.findIndex(c => c.type === 'yEr±' || /yEr/i.test(c.type || c.name));
    const autoXErr = cols.findIndex(c => c.type === 'xEr±' || /xEr/i.test(c.type || c.name));
    if(autoYErr >= 0) $('psNlYErr').value = String(autoYErr);
    if(autoXErr >= 0) $('psNlXErr').value = String(autoXErr);

    const defY = cur >= 0 && cols[cur] && cols[cur].type !== 'X' ? cur : (yCols[0] ? yCols[0].i : Math.min(1, cols.length - 1));
    $('psNlSeriesList').innerHTML = yCols.map(o =>
      '<div class="ps-nl-series-item">' +
        '<label><input type="checkbox" value="'+o.i+'"'+(o.i === defY ? ' checked' : '')+'> '+esc(o.c.longName || o.c.name)+'</label>' +
        '<span style="font-size:10.5px;color:#64748b">'+esc(o.c.units || o.c.type)+'</span>' +
      '</div>'
    ).join('') || '<div style="padding:6px;color:#64748b">Add Y columns to fit.</div>';

    $('psNlPkX').innerHTML = colOpts; $('psNlPkX').value = String(xiDef);
    $('psNlPkY').innerHTML = colOpts; $('psNlPkY').value = String(defY >= 0 ? defY : Math.min(1, cols.length - 1));

    buildParamTable();
    if(defaultTab){
      const btn = document.querySelector('#psNlfitTabs .ps-nl-tab[data-tab="'+defaultTab+'"]');
      if(btn) btn.click();
    }
  }

  function open(opts){
    ensureModal();
    populateColumnsUI(opts && opts.tab ? opts.tab : 'model');
    const up = $('psNlPkUsePicked');
    if(up){
      const picked = window._psPeakBase ? window._psPeakBase.getPeakSeeds() : [];
      up.checked = picked.length > 0;
      const nEl = $('psNlPkN'); if(picked.length && nEl) nEl.value = String(picked.length);
    }
    $('psNlfitBack').classList.add('open');
  }

  function installHooks(){
    const doFit = $('doFitBtn');
    if(doFit){
      const have = $('psNlfitProBtn'), b = have || document.createElement('button'); /* the page may already hold the button */
      b.type = 'button';
      b.id = 'psNlfitProBtn';
      b.className = 'btn';
      b.title = 'Open PlotStudio NLFit Pro (Global Multi-Curve Fit, Orthogonal Weighting, Bounds & Diagnostics)';
      b.textContent = 'NLFit Pro...';
      b.onclick = () => open({ tab: 'model' });
      if(!have) doFit.after(b);
    }
    const fitDrop = $('mAnFitSub_drop');
    if(fitDrop && !$('mAnNlfitPro')){
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.id = 'mAnNlfitPro';
      mb.textContent = 'NLFit Pro (Global / Orthogonal / Diagnostics)...';
      mb.onclick = () => open({ tab: 'model' });
      fitDrop.prepend(mb);
    }
    const sigDrop = $('mAnSigSub_drop');
    if(sigDrop && !$('mAnPeakDeconvPro')){
      const pb = document.createElement('button');
      pb.type = 'button';
      pb.id = 'mAnPeakDeconvPro';
      pb.textContent = 'Peak Deconv Pro (EMG / Tie-FWHM / 2nd-Deriv)...';
      pb.onclick = () => open({ tab: 'peaks' });
      sigDrop.appendChild(pb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psNlfitMenuAdded){
      window.__psNlfitMenuAdded = true;
      window._psAnalysis.add('PlotStudio NLFit Pro (Global / ODR / Diagnostics)...', () => open({ tab: 'model' }));
      window._psAnalysis.add('Peak Deconvolution Pro (EMG / Tie-FWHM / 2nd-Deriv)...', () => open({ tab: 'peaks' }));
    }
  }

  function init(){
    installHooks();
    if(typeof window.MutationObserver === 'function'){
      setTimeout(installHooks, 120);
    }
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_NLFIT_PRO = {
    MODELS,
    emgKernel,
    compileCustomExpr,
    runFitEngine,
    findHiddenPeaks,
    fitMultiPeakPro,
    open,
    plotResultToGraph,
    writeResultToSheet,
    installHooks
  };
  window.psOriginR2Step04Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v151', 261, 'PlotStudio Round 2 Step 4/10: PlotStudio NLFit Pro — 20 scientific models, Global multi-curve fit with shared parameters & F-test, Orthogonal X+Y effective-variance IRLS, Delta-method CI/PI bands, Asymmetric EMG & Tie-FWHM Peak Deconvolution Pro, Residual & QQ Diagnostics');
  }
})();
