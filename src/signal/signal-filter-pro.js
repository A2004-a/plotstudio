/* ===== PlotStudio Round 2 — Step 5/10: Signal, Filter & Spectral Pro (FFT + Zero-Phase Butterworth IIR FiltFilt, Savitzky-Golay / Hampel Despike / LOESS / Wavelet, Interactive Click-Anchor Baseline Pro, Hilbert Envelope & Transforms) ===== */
(function(){
  if(window.__psR2Step05Done) return;
  window.__psR2Step05Done = true;

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = (v, sig) => {
    if(!isFinite(v)) return '—';
    const av = Math.abs(v);
    if(av === 0) return '0';
    if(av >= 1e5 || (av > 0 && av < 1e-4)) return v.toExponential(Math.max(2, (sig || 5) - 2));
    return Number(v.toPrecision(sig || 6)).toString();
  };
  const minMax = a => {
    let mn = Infinity, mx = -Infinity;
    for(let i=0;i<a.length;i++){ const v=a[i]; if(isFinite(v)){ if(v<mn)mn=v; if(v>mx)mx=v; } }
    return { mn: isFinite(mn)?mn:0, mx: isFinite(mx)?mx:1 };
  };
  const nextPow2 = n => { let p=1; while(p<n) p<<=1; return p; };

  /* ---- 1. Fast Radix-2 Cooley-Tukey FFT / IFFT ---- */
  function fft(re, im, inverse){
    const n = re.length;
    if(n <= 1) return;
    for(let i=1, j=0; i<n; i++){
      let bit = n >> 1;
      for(; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if(i < j){
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const dir = inverse ? 1 : -1;
    for(let len=2; len<=n; len<<=1){
      const half = len >> 1;
      const ang = dir * 2 * Math.PI / len;
      const wReStep = Math.cos(ang), wImStep = Math.sin(ang);
      for(let i=0; i<n; i+=len){
        let wRe = 1, wIm = 0;
        for(let j=0; j<half; j++){
          const i1 = i + j, i2 = i1 + half;
          const tRe = re[i2] * wRe - im[i2] * wIm;
          const tIm = re[i2] * wIm + im[i2] * wRe;
          re[i2] = re[i1] - tRe;
          im[i2] = im[i1] - tIm;
          re[i1] += tRe;
          im[i1] += tIm;
          const nw = wRe * wReStep - wIm * wImStep;
          wIm = wRe * wImStep + wIm * wReStep;
          wRe = nw;
        }
      }
    }
    if(inverse){
      for(let i=0;i<n;i++){ re[i] /= n; im[i] /= n; }
    }
  }

  /* PCHIP / linear uniform grid resampling for irregular X */
  function pchipBuild(X, Y){
    const n = X.length, h = [], d = [], m = new Array(n);
    for(let i=0;i<n-1;i++){ h.push(Math.max(1e-18, X[i+1]-X[i])); d.push((Y[i+1]-Y[i])/h[i]); }
    if(n === 2){ m[0] = m[1] = d[0]; }
    else {
      for(let i=1;i<n-1;i++){
        if(d[i-1]*d[i] <= 0) m[i] = 0;
        else { const w1 = 2*h[i] + h[i-1], w2 = h[i] + 2*h[i-1]; m[i] = (w1+w2) / (w1/d[i-1] + w2/d[i]); }
      }
      const edge = (h0,h1,d0,d1) => {
        const q = ((2*h0 + h1)*d0 - h0*d1) / (h0 + h1);
        if(q * d0 <= 0) return 0;
        if(d0 * d1 <= 0 && Math.abs(q) > 3*Math.abs(d0)) return 3*d0;
        return q;
      };
      m[0] = edge(h[0], h[1], d[0], d[1]);
      m[n-1] = edge(h[n-2], h[n-3], d[n-2], d[n-3]);
    }
    return t => {
      if(t <= X[0]) return Y[0];
      if(t >= X[n-1]) return Y[n-1];
      let lo = 0, hi = n - 2;
      while(lo < hi){ const mid = (lo + hi + 1) >> 1; if(X[mid] <= t) lo = mid; else hi = mid - 1; }
      const s = (t - X[lo]) / h[lo], s2 = s*s, s3 = s2*s;
      return (2*s3 - 3*s2 + 1)*Y[lo] + (s3 - 2*s2 + s)*h[lo]*m[lo] + (-2*s3 + 3*s2)*Y[lo+1] + (s3 - s2)*h[lo]*m[lo+1];
    };
  }

  function prepareSeries(xsIn, ysIn){
    const pts = xsIn.map((x,i)=>({x:+x, y:+ysIn[i]})).filter(p=>isFinite(p.x)&&isFinite(p.y)).sort((a,b)=>a.x-b.x);
    const ux = [], uy = [];
    for(let i=0;i<pts.length;i++){
      if(ux.length && pts[i].x <= ux[ux.length-1]) continue;
      ux.push(pts[i].x); uy.push(pts[i].y);
    }
    if(ux.length < 4) throw new Error('Need at least 4 distinct finite (X, Y) points.');
    const n = ux.length;
    const dx = (ux[n-1] - ux[0]) / (n - 1);
    let uniform = true;
    for(let i=1;i<n;i++) if(Math.abs((ux[i]-ux[i-1]) - dx) > 1e-4 * Math.abs(dx)){ uniform = false; break; }
    if(uniform) return { x: ux, y: uy, xUni: ux, yUni: uy, dx, fs: 1/dx, resampled: false };
    const fn = pchipBuild(ux, uy);
    const xUni = Array.from({length: n}, (_, i) => ux[0] + dx * i);
    const yUni = xUni.map(fn);
    return { x: ux, y: uy, xUni, yUni, dx, fs: 1/dx, resampled: true };
  }

  /* Odd-symmetric boundary reflection pad to eliminate end-transients */
  function reflectPad(y, padLen){
    const n = y.length;
    const p = Math.min(padLen, n - 1);
    const out = new Float64Array(n + 2 * p);
    for(let i=0;i<p;i++) out[i] = 2 * y[0] - y[p - i];
    for(let i=0;i<n;i++) out[p + i] = y[i];
    for(let i=0;i<p;i++) out[p + n + i] = 2 * y[n - 1] - y[n - 2 - i];
    return { arr: out, pad: p };
  }

  /* ---- 2. Frequency-Domain FFT Digital Filter (LP / HP / BP / BS Notch) ---- */
  function fftFilter(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const ySrc = prep.yUni;
    const n = ySrc.length, fs = prep.fs, fNyq = fs * 0.5;
    const mode = opts.mode || 'lowpass'; // lowpass | highpass | bandpass | bandstop
    const fc1 = clamp(parseFloat(opts.fc1) || fNyq * 0.25, 1e-12, fNyq * 0.999);
    const fc2 = clamp(parseFloat(opts.fc2) || fNyq * 0.65, 1e-12, fNyq * 0.999);
    const fLow = Math.min(fc1, fc2), fHigh = Math.max(fc1, fc2);
    const taper = clamp(opts.taper != null ? +opts.taper : 0.12, 0, 0.5);

    const { arr: yPad, pad } = reflectPad(ySrc, Math.min(n - 1, Math.max(16, Math.round(n * 0.25))));
    const M = nextPow2(yPad.length);
    const re = new Float64Array(M), im = new Float64Array(M);
    for(let i=0;i<yPad.length;i++) re[i] = yPad[i];
    fft(re, im, false);

    // Before-filter magnitude on one-sided axis (original grid length -> N_orig padded spectrum)
    const df = fs / M;
    const half = M >> 1;
    const freqAxis = new Array(half + 1);
    const magBefore = new Array(half + 1);
    const magAfter = new Array(half + 1);

    const gainAtFreq = f => {
      const bandWidthLP = Math.max(df * 1.5, taper * fLow);
      const bandWidthHP = Math.max(df * 1.5, taper * fHigh);
      const rc = u => 0.5 * (1 + Math.cos(Math.PI * clamp(u, 0, 1))); // 1 at 0, 0 at 1
      if(mode === 'lowpass'){
        const bw = Math.max(df, taper * fc1);
        if(f <= fc1 - 0.5*bw) return 1;
        if(f >= fc1 + 0.5*bw) return 0;
        return rc((f - (fc1 - 0.5*bw)) / bw);
      }
      if(mode === 'highpass'){
        const bw = Math.max(df, taper * fc1);
        if(f <= fc1 - 0.5*bw) return 0;
        if(f >= fc1 + 0.5*bw) return 1;
        return 1 - rc((f - (fc1 - 0.5*bw)) / bw);
      }
      if(mode === 'bandpass'){
        const g1 = f <= fLow - 0.5*bandWidthLP ? 0 : (f >= fLow + 0.5*bandWidthLP ? 1 : 1 - rc((f - (fLow - 0.5*bandWidthLP)) / bandWidthLP));
        const g2 = f <= fHigh - 0.5*bandWidthHP ? 1 : (f >= fHigh + 0.5*bandWidthHP ? 0 : rc((f - (fHigh - 0.5*bandWidthHP)) / bandWidthHP));
        return g1 * g2;
      }
      // bandstop / notch
      const bwS1 = Math.max(df, taper * Math.max(fLow, df)), bwS2 = Math.max(df, taper * Math.max(fHigh, df)); const g1 = f <= fLow - bwS1 ? 1 : (f >= fLow - 0.25*df ? 0 : rc((f - (fLow - bwS1)) / Math.max(1e-12, bwS1 - 0.25*df)));
      const g2 = f <= fHigh + 0.25*df ? 0 : (f >= fHigh + bwS2 ? 1 : 1 - rc((f - (fHigh + 0.25*df)) / Math.max(1e-12, bwS2 - 0.25*df)));
      return (f >= fLow - 0.5*df && f <= fHigh + 0.5*df) ? 0 : clamp(Math.max(g1, g2), 0, 1);
    };

    for(let k=0;k<=half;k++){
      const f = k * df;
      const mag = Math.hypot(re[k], im[k]) * (k === 0 || k === half ? 1 : 2) / yPad.length;
      const g = gainAtFreq(f);
      freqAxis[k] = f;
      magBefore[k] = mag;
      magAfter[k] = mag * g;
      re[k] *= g; im[k] *= g;
      if(k > 0 && k < half){
        re[M - k] *= g;
        im[M - k] *= g;
      }
    }

    fft(re, im, true);
    const yFiltUni = Array.from({length: n}, (_, i) => re[pad + i]);
    let yFiltered = yFiltUni;
    if(prep.resampled){
      const interpBack = pchipBuild(prep.xUni, yFiltUni);
      yFiltered = prep.x.map(interpBack);
    }
    const yRemoved = prep.y.map((v, i) => v - yFiltered[i]);
    let pSig = 0, pNoise = 0;
    const meanF = yFiltered.reduce((s,v)=>s+v,0) / n;
    for(let i=0;i<n;i++){ pSig += (yFiltered[i] - meanF)**2; pNoise += yRemoved[i]**2; }
    const snrGainDb = pNoise > 1e-30 ? 10 * Math.log10(Math.max(1e-12, pSig / pNoise)) : Infinity;
    const noiseRms = Math.sqrt(pNoise / n);

    return {
      engine: 'fft', mode, x: prep.x, y: prep.y, yFiltered, yRemoved,
      fs, fNyquist: fNyq, freqAxis, magBefore, magAfter, snrGainDb, noiseRms, resampled: prep.resampled
    };
  }

  /* ---- 3. Zero-Phase IIR Butterworth Filter (SOS Biquad Cascade Forward-Backward FiltFilt) ---- */
  function biquadSections(mode, fc, fs, order){
    const N = clamp(Math.round((order || 4) / 2) * 2, 2, 8);
    const M = N >> 1;
    const wc = clamp(fc / fs, 1e-4, 0.499) * Math.PI;
    const K = Math.tan(wc);
    const K2 = K * K;
    const secs = [];
    for(let k=0;k<M;k++){
      const damp = 2 * Math.sin((2 * k + 1) * Math.PI / (2 * N));
      const norm = 1 / (1 + damp * K + K2);
      if(mode === 'highpass'){
        secs.push({ b0: norm, b1: -2 * norm, b2: norm, a1: 2 * (K2 - 1) * norm, a2: (1 - damp * K + K2) * norm });
      } else {
        const b0 = K2 * norm;
        secs.push({ b0, b1: 2 * b0, b2: b0, a1: 2 * (K2 - 1) * norm, a2: (1 - damp * K + K2) * norm });
      }
    }
    return secs;
  }

  function applyBiquadForward(sig, s){
    const n = sig.length, out = new Float64Array(n);
    // Steady-state initial conditions matching input at start to avoid step transient
    const dcGain = (s.b0 + s.b1 + s.b2) / (1 + s.a1 + s.a2);
    const x0 = sig[0];
    let z1 = x0 * (s.b1 + s.b2 - s.a1 * dcGain - s.a2 * dcGain);
    let z2 = x0 * (s.b2 - s.a2 * dcGain);
    if(!isFinite(z1) || !isFinite(z2)){ z1 = 0; z2 = 0; }
    for(let i=0;i<n;i++){
      const x = sig[i];
      const y = s.b0 * x + z1;
      z1 = s.b1 * x - s.a1 * y + z2;
      z2 = s.b2 * x - s.a2 * y;
      out[i] = y;
    }
    return out;
  }

  function butterPassZeroPhase(ySrc, mode, fc, fs, order){
    const padLen = Math.min(ySrc.length - 1, Math.max(12, (order || 4) * 6));
    const { arr, pad } = reflectPad(ySrc, padLen);
    const secs = biquadSections(mode, fc, fs, order);
    let cur = arr;
    for(let k=0;k<secs.length;k++) cur = applyBiquadForward(cur, secs[k]);
    cur = cur.slice().reverse();
    for(let k=0;k<secs.length;k++) cur = applyBiquadForward(cur, secs[k]);
    cur = cur.slice().reverse();
    return Array.from({length: ySrc.length}, (_, i) => cur[pad + i]);
  }

  function butterworthFiltFilt(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const ySrc = prep.yUni, fs = prep.fs, fNyq = fs * 0.5;
    const mode = opts.mode || 'lowpass'; // lowpass | highpass | bandpass | bandstop
    const order = clamp(parseInt(opts.order || 4, 10), 2, 8);
    const fc1 = clamp(parseFloat(opts.fc1) || fNyq * 0.25, fs * 1e-4, fNyq * 0.99);
    const fc2 = clamp(parseFloat(opts.fc2) || fNyq * 0.65, fs * 1e-4, fNyq * 0.99);
    const fLow = Math.min(fc1, fc2), fHigh = Math.max(fc1, fc2);

    let yFiltUni;
    if(mode === 'lowpass' || mode === 'highpass'){
      yFiltUni = butterPassZeroPhase(ySrc, mode, fc1, fs, order);
    } else if(mode === 'bandpass'){
      const hp = butterPassZeroPhase(ySrc, 'highpass', fLow, fs, order);
      yFiltUni = butterPassZeroPhase(hp, 'lowpass', fHigh, fs, order);
    } else {
      // Zero-phase Butterworth bandstop via exact LP->BS complex pole-zero bilinear cascade
      const fL = Math.max(fs * 1e-4, Math.min(fLow, fHigh - Math.max(fs * 2e-4, 0.002 * fNyq)));
      const fH = Math.min(fNyq * 0.995, Math.max(fHigh, fL + Math.max(fs * 2e-4, 0.002 * fNyq)));
      const w1 = Math.tan(Math.PI * fL / fs), w2 = Math.tan(Math.PI * fH / fs);
      const bw = Math.max(1e-8, w2 - w1), w02 = w1 * w2;
      const Nlp = clamp(Math.round(order / 2) * 2, 2, 8), Mlp = Nlp >> 1;
      const secsBS = [];
      for(let k = 0; k < Mlp; k++){
        const ang = Math.PI * (2 * k + Nlp + 1) / (2 * Nlp);
        const pkRe = Math.cos(ang), pkIm = Math.sin(ang); // |pk| = 1, pkRe < 0
        // Solve s^2 - B * conj(pk) * s + w02 = 0 (since 1/pk = conj(pk))
        const bRe = bw * pkRe, bIm = -bw * pkIm;
        const dRe = bRe * bRe - bIm * bIm - 4 * w02, dIm = 2 * bRe * bIm;
        const dMag = Math.hypot(dRe, dIm);
        const sqRe = Math.sqrt(0.5 * (dMag + dRe)), sqIm = (dIm >= 0 ? 1 : -1) * Math.sqrt(0.5 * Math.max(0, dMag - dRe));
        const r1Re = 0.5 * (bRe + sqRe), r1Im = 0.5 * (bIm + sqIm);
        const r2Re = 0.5 * (bRe - sqRe), r2Im = 0.5 * (bIm - sqIm);
        for(const [sr, si] of [[r1Re, r1Im], [r2Re, r2Im]]){
          const c1 = Math.max(1e-12, -2 * sr), c0 = sr * sr + si * si;
          const den = 1 + c1 + c0;
          secsBS.push({ b0: (1 + w02) / den, b1: 2 * (w02 - 1) / den, b2: (1 + w02) / den, a1: 2 * (c0 - 1) / den, a2: (1 - c1 + c0) / den });
        }
      }
      const padLen = Math.min(ySrc.length - 1, Math.max(16, Nlp * 8));
      const { arr: bsArr, pad: bsPad } = reflectPad(ySrc, padLen);
      let curBs = bsArr;
      for(let sIdx = 0; sIdx < secsBS.length; sIdx++) curBs = applyBiquadForward(curBs, secsBS[sIdx]);
      curBs = curBs.slice().reverse();
      for(let sIdx = 0; sIdx < secsBS.length; sIdx++) curBs = applyBiquadForward(curBs, secsBS[sIdx]);
      curBs = curBs.slice().reverse();
      yFiltUni = Array.from({length: ySrc.length}, (_, i) => curBs[bsPad + i]);
    }

    let yFiltered = yFiltUni;
    if(prep.resampled){
      const interpBack = pchipBuild(prep.xUni, yFiltUni);
      yFiltered = prep.x.map(interpBack);
    }
    const yRemoved = prep.y.map((v, i) => v - yFiltered[i]);
    const meanF = yFiltered.reduce((s,v)=>s+v,0) / prep.y.length;
    let pSig = 0, pNoise = 0;
    for(let i=0;i<prep.y.length;i++){ pSig += (yFiltered[i]-meanF)**2; pNoise += yRemoved[i]**2; }
    const snrGainDb = pNoise > 1e-30 ? 10 * Math.log10(Math.max(1e-12, pSig / pNoise)) : Infinity;
    const noiseRms = Math.sqrt(pNoise / prep.y.length);

    // Also evaluate FFT magnitude before vs after for diagnostic display
    const M = nextPow2(Math.max(16, prep.yUni.length));
    const df = fs / M, half = M >> 1;
    const reB = new Float64Array(M), imB = new Float64Array(M);
    const reA = new Float64Array(M), imA = new Float64Array(M);
    for(let i=0;i<ySrc.length;i++){ reB[i] = ySrc[i]; reA[i] = yFiltUni[i]; }
    fft(reB, imB, false); fft(reA, imA, false);
    const freqAxis = [], magBefore = [], magAfter = [];
    for(let k=0;k<=half;k++){
      freqAxis.push(k * df);
      const sc = (k===0||k===half?1:2) / ySrc.length;
      magBefore.push(Math.hypot(reB[k], imB[k]) * sc);
      magAfter.push(Math.hypot(reA[k], imA[k]) * sc);
    }

    return {
      engine: 'butterworth', mode, order, x: prep.x, y: prep.y, yFiltered, yRemoved,
      fs, fNyquist: fNyq, freqAxis, magBefore, magAfter, snrGainDb, noiseRms, resampled: prep.resampled
    };
  }

  /* ---- 4. Smooth & Hampel Despike Suite ---- */
  function solveLinear(A, b){
    const n = A.length;
    const M = A.map((r, i) => r.concat([b[i]]));
    for(let c=0;c<n;c++){
      let pv = c;
      for(let r=c+1;r<n;r++) if(Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r;
      const tmp = M[c]; M[c] = M[pv]; M[pv] = tmp;
      const d = M[c][c];
      if(Math.abs(d) < 1e-18) return null;
      for(let j=c;j<=n;j++) M[c][j] /= d;
      for(let r=0;r<n;r++) if(r !== c){ const f = M[r][c]; for(let j=c;j<=n;j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map(r => r[n]);
  }

  function savgolWeights(halfW, polyOrd){
    const p = Math.min(polyOrd, halfW * 2);
    const m = p + 1;
    const A = Array.from({length: m}, () => new Array(m).fill(0));
    const B = [];
    for(let k=-halfW;k<=halfW;k++){
      const row = [];
      let v = 1;
      for(let j=0;j<m;j++){ row.push(v); v *= k; }
      B.push(row);
      for(let a=0;a<m;a++) for(let b=0;b<m;b++) A[a][b] += row[a] * row[b];
    }
    const e0 = new Array(m).fill(0); e0[0] = 1;
    const c = solveLinear(A, e0) || e0;
    return B.map(r => {
      let w = 0; for(let j=0;j<m;j++) w += c[j] * r[j]; return w;
    });
  }

  function medianOf(arr){
    const s = arr.slice().sort((a,b)=>a-b);
    const n = s.length;
    return n % 2 ? s[(n-1)>>1] : 0.5*(s[n/2-1] + s[n/2]);
  }

  function smoothPro(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const x = prep.x, y = prep.y, n = y.length;
    const method = opts.method || 'savgol'; // savgol | hampel | gaussian | loess | wavelet | movavg
    const useUni = prep.resampled && (method === 'savgol' || method === 'gaussian' || method === 'wavelet' || method === 'movavg');
    const ySrc = useUni ? prep.yUni : y;
    let win = parseInt(opts.window || 7, 10);
    if(win % 2 === 0) win++;
    win = clamp(win, 3, Math.max(3, Math.min(n | 1, 99)));
    const halfW = (win - 1) >> 1;
    let out = new Array(n);
    let spikesFixed = 0;

    if(method === 'hampel'){
      const nSig = Math.max(1, parseFloat(opts.nsigma) || 3);
      for(let i=0;i<n;i++){
        const nbrs = [];
        for(let j=Math.max(0,i-halfW); j<=Math.min(n-1,i+halfW); j++) if(j !== i) nbrs.push(ySrc[j]);
        const med = medianOf(nbrs);
        const mad = 1.4826 * medianOf(nbrs.map(v => Math.abs(v - med)));
        if(mad > 1e-18 && Math.abs(ySrc[i] - med) > nSig * mad){
          out[i] = med; spikesFixed++;
        } else {
          out[i] = ySrc[i];
        }
      }
    } else if(method === 'savgol'){
      const p = clamp(parseInt(opts.poly || 3, 10), 1, Math.min(5, win - 1));
      const weights = savgolWeights(halfW, p);
      for(let i=0;i<n;i++){
        let sum = 0;
        for(let k=-halfW;k<=halfW;k++){
          let idx = i + k;
          if(idx < 0) idx = -idx;
          if(idx >= n) idx = 2 * n - 2 - idx;
          idx = clamp(idx, 0, n - 1);
          sum += weights[k + halfW] * ySrc[idx];
        }
        out[i] = sum;
      }
    } else if(method === 'gaussian'){
      const sig = Math.max(0.5, win / 4);
      const weights = Array.from({length: win}, (_, k) => Math.exp(-0.5 * ((k - halfW) / sig)**2));
      const wSum = weights.reduce((a,b)=>a+b, 0);
      for(let i=0;i<n;i++){
        let s = 0;
        for(let k=-halfW;k<=halfW;k++){
          let idx = clamp(i + k, 0, n - 1);
          s += (weights[k + halfW] / wSum) * ySrc[idx];
        }
        out[i] = s;
      }
    } else if(method === 'loess'){
      const spanPts = Math.max(4, Math.min(n, win));
      for(let i=0;i<n;i++){
        const dists = x.map((xv, j) => ({ j, d: Math.abs(xv - x[i]) })).sort((a,b)=>a.d-b.d).slice(0, spanPts);
        const maxD = dists[dists.length - 1].d || 1;
        let sw=0, sxw=0, syw=0, sxxw=0, sxyw=0;
        for(let m=0;m<dists.length;m++){
          const j = dists[m].j, u = clamp(dists[m].d / maxD, 0, 1);
          const w = Math.pow(1 - u*u*u, 3) + 1e-9;
          sw += w; sxw += w*x[j]; syw += w*y[j]; sxxw += w*x[j]*x[j]; sxyw += w*x[j]*y[j];
        }
        const den = sw * sxxw - sxw * sxw;
        if(Math.abs(den) > 1e-18){
          const sl = (sw * sxyw - sxw * syw) / den;
          const ic = (syw - sl * sxw) / sw;
          out[i] = ic + sl * x[i];
        } else {
          out[i] = syw / (sw || 1);
        }
      }
    } else if(method === 'wavelet'){
      // Multi-level Haar wavelet soft-threshold denoising on nearest power-of-2 padded mirror array
      const M = nextPow2(Math.max(4, n));
      const c = new Float64Array(M);
      for(let i=0;i<M;i++){
        const idx = i < n ? i : Math.max(0, 2 * n - 2 - i);
        c[i] = ySrc[clamp(idx, 0, n - 1)];
      }
      const levels = clamp(parseInt(opts.levels || 3, 10), 1, Math.max(1, Math.floor(Math.log2(M)) - 1));
      const invSqrt2 = Math.SQRT1_2;
      let len = M;
      for(let lv=0;lv<levels;lv++){
        const h = len >> 1, tmp = new Float64Array(len);
        for(let i=0;i<h;i++){
          tmp[i] = (c[2*i] + c[2*i+1]) * invSqrt2;
          tmp[h + i] = (c[2*i] - c[2*i+1]) * invSqrt2;
        }
        for(let i=0;i<len;i++) c[i] = tmp[i];
        len = h;
      }
      // Estimate detail noise MAD on finest detail coefficients (M/2..M)
      const fin = Array.from(c.subarray(M >> 1, M), Math.abs);
      const sigma = (medianOf(fin) / 0.6745) || 1e-12;
      const mult = opts.threshMul != null ? +opts.threshMul : 0.8;
      const thr = mult * sigma * Math.sqrt(2 * Math.log(Math.max(2, n)));
      for(let i=(M >> levels); i<M; i++){
        const v = c[i], av = Math.abs(v);
        c[i] = av <= thr ? 0 : Math.sign(v) * (av - thr);
      }
      len = M >> levels;
      for(let lv=0;lv<levels;lv++){
        const h = len, full = len << 1, tmp = new Float64Array(full);
        for(let i=0;i<h;i++){
          tmp[2*i] = (c[i] + c[h+i]) * invSqrt2;
          tmp[2*i+1] = (c[i] - c[h+i]) * invSqrt2;
        }
        for(let i=0;i<full;i++) c[i] = tmp[i];
        len = full;
      }
      for(let i=0;i<n;i++) out[i] = c[i];
    } else {
      for(let i=0;i<n;i++){
        let s=0, cnt=0;
        for(let j=Math.max(0,i-halfW);j<=Math.min(n-1,i+halfW);j++){ s+=ySrc[j]; cnt++; }
        out[i] = s / cnt;
      }
    }

    if(useUni){
      out = x.map(pchipBuild(prep.xUni, out));
    }
    const residual = y.map((v, i) => v - out[i]);
    const noiseRms = Math.sqrt(residual.reduce((s,v)=>s+v*v, 0) / n);
    return { method, window: win, x, y, ySmoothed: out, residual, noiseRms, spikesFixed };
  }

  /* ---- 5. Baseline Master Pro (O(N) Whittaker Cholesky + Interactive Anchors) ---- */
  function whitSolve(y, w, lam){
    const n = y.length;
    const a0 = new Array(n), a1 = new Array(n), L0 = new Array(n), L1 = new Array(n), L2 = new Array(n), z = new Array(n), x = new Array(n);
    for(let i=0;i<n;i++){
      const c0 = (i===0||i===n-1) ? 1 : ((i===1||i===n-2) ? 5 : 6);
      a0[i] = w[i] + lam * c0;
      a1[i] = lam * ((i===0||i===n-2) ? -2 : -4);
    }
    for(let i=0;i<n;i++){
      const l2 = i >= 2 ? lam / L0[i-2] : 0;
      const l1 = i >= 1 ? (a1[i-1] - (i>=2 ? l2*L1[i-1] : 0)) / L0[i-1] : 0;
      L2[i] = l2; L1[i] = l1;
      const d = a0[i] - l1*l1 - l2*l2;
      L0[i] = Math.sqrt(Math.max(1e-18, d));
    }
    for(let i=0;i<n;i++) z[i] = (w[i]*y[i] - (i>=1 ? L1[i]*z[i-1] : 0) - (i>=2 ? L2[i]*z[i-2] : 0)) / L0[i];
    for(let i=n-1;i>=0;i--) x[i] = (z[i] - (i+1<n ? L1[i+1]*x[i+1] : 0) - (i+2<n ? L2[i+2]*x[i+2] : 0)) / L0[i];
    return x;
  }

  function findBaselineValleys(xs, ys, count){
    const n = xs.length;
    const K = clamp(parseInt(count || 8, 10), 2, Math.max(2, Math.floor(n/2)));
    const out = [];
    for(let i=0;i<K;i++){
      const a = Math.floor(i * n / K), b = Math.min(n, Math.floor((i+1) * n / K));
      let bi = a;
      for(let j=a;j<b;j++) if(ys[j] < ys[bi]) bi = j;
      out.push({ x: xs[bi], y: ys[bi] });
    }
    if(out[0].x > xs[0]) out.unshift({ x: xs[0], y: ys[0] });
    if(out[out.length-1].x < xs[n-1]) out.push({ x: xs[n-1], y: ys[n-1] });
    return out;
  }

  function baselinePro(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const x = prep.x, y = prep.y, n = y.length;
    const method = opts.method || 'arpls'; // arpls | airpls | asls | anchors | snip | rolling
    const lam = Math.pow(10, clamp(parseFloat(opts.logLam != null ? opts.logLam : 5), 1, 9));
    const maxIt = clamp(parseInt(opts.iter || 35, 10), 3, 120);
    let baseline = new Array(n).fill(0);
    let anchorsUsed = null;

    if(method === 'anchors'){
      let pts = Array.isArray(opts.anchors) && opts.anchors.length >= 2
        ? opts.anchors.map(a => typeof a === 'number' ? { x: a, y: null } : { x: +a.x, y: a.y != null ? +a.y : null })
        : findBaselineValleys(x, y, opts.nAnchors || 8);
      pts = pts.filter(p => isFinite(p.x)).sort((a,b)=>a.x-b.x);
      // Snap missing y values to nearest data valley around x
      const resolved = pts.map(p => {
        if(isFinite(p.y)) return { x: p.x, y: p.y };
        let k = 0, bd = Infinity;
        for(let i=0;i<n;i++){ const d = Math.abs(x[i] - p.x); if(d < bd){ bd = d; k = i; } }
        return { x: p.x, y: y[k] };
      });
      // Deduplicate strictly ascending anchor X
      const uniq = [];
      for(let i=0;i<resolved.length;i++) if(!uniq.length || resolved[i].x > uniq[uniq.length-1].x) uniq.push(resolved[i]);
      if(uniq.length < 2) throw new Error('Need at least 2 distinct baseline anchors.');
      anchorsUsed = uniq;
      const ax = uniq.map(p=>p.x), ay = uniq.map(p=>p.y);
      const interpMode = opts.anchorInterp || 'pchip';
      if(interpMode === 'linear'){
        baseline = x.map(t => {
          if(t <= ax[0]) return ay[0]; if(t >= ax[ax.length-1]) return ay[ay.length-1];
          let lo=0, hi=ax.length-2;
          while(lo<hi){ const m=(lo+hi+1)>>1; if(ax[m]<=t) lo=m; else hi=m-1; }
          const s = (t - ax[lo]) / Math.max(1e-18, ax[lo+1] - ax[lo]);
          return ay[lo] + s * (ay[lo+1] - ay[lo]);
        });
      } else {
        const fn = pchipBuild(ax, ay);
        baseline = x.map(fn);
      }
    } else if(method === 'snip'){
      const yU = prep.yUni, mmY = minMax(yU);
      const shift = mmY.mn;
      let v = yU.map(q => Math.log(Math.log(Math.sqrt(Math.max(0, q - shift + 1)) + 1) + 1));
      const win = clamp(parseInt(opts.win || Math.max(8, Math.round(n/12)), 10), 2, Math.max(2, (n>>1)-1));
      for(let m=win;m>=1;m--){
        const nv = v.slice();
        for(let i=m;i<n-m;i++){ const a = 0.5*(v[i-m] + v[i+m]); if(a < nv[i]) nv[i] = a; }
        v = nv;
      }
      const z = v.map(q => { const e = Math.exp(Math.exp(q) - 1) - 1; return e*e - 1 + shift; });
      baseline = prep.resampled ? x.map(pchipBuild(prep.xUni, z)) : z;
    } else if(method === 'rolling'){
      const yU = prep.yUni;
      const h = clamp(parseInt(opts.win || Math.max(5, Math.round(n/14)), 10) >> 1, 1, n>>1);
      const er = new Array(n), op = new Array(n), z = new Array(n);
      for(let i=0;i<n;i++){ let mn=Infinity; for(let j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++) if(yU[j]<mn) mn=yU[j]; er[i]=mn; }
      for(let i=0;i<n;i++){ let mx=-Infinity; for(let j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++) if(er[j]>mx) mx=er[j]; op[i]=mx; }
      for(let i=0;i<n;i++){ let s=0,c=0; for(let j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++){ s+=op[j]; c++; } z[i]=s/c; }
      baseline = prep.resampled ? x.map(pchipBuild(prep.xUni, z)) : z;
    } else if(method === 'asls'){
      const yU = prep.yUni, pAsym = clamp(parseFloat(opts.p || 0.01), 1e-4, 0.5);
      let w = new Array(n).fill(1), z = yU.slice();
      for(let it=0;it<maxIt;it++){
        z = whitSolve(yU, w, lam);
        let ch = 0;
        for(let i=0;i<n;i++){ const wn = yU[i] > z[i] ? pAsym : 1 - pAsym; if(wn !== w[i]) ch++; w[i] = wn; }
        if(!ch) break;
      }
      baseline = prep.resampled ? x.map(pchipBuild(prep.xUni, z)) : z;
    } else if(method === 'airpls'){
      const yU = prep.yUni;
      let w = new Array(n).fill(1), z = yU.slice();
      const ay = yU.reduce((s,v)=>s+Math.abs(v), 0) || 1;
      for(let it=1;it<=maxIt;it++){
        z = whitSolve(yU, w, lam);
        let s = 0, mxn = 0;
        for(let i=0;i<n;i++){ const d = yU[i] - z[i]; if(d < 0){ s += -d; mxn = Math.max(mxn, -d); } }
        if(s < 0.001 * ay || it === maxIt) break;
        for(let i=0;i<n;i++){ const d2 = yU[i] - z[i]; w[i] = d2 >= 0 ? 0 : Math.exp(clamp(it * (-d2) / Math.max(1e-18, s), -50, 50)); }
        w[0] = Math.exp(clamp(it * mxn / Math.max(1e-18, s), -50, 50)); w[n-1] = w[0];
      }
      baseline = prep.resampled ? x.map(pchipBuild(prep.xUni, z)) : z;
    } else {
      // arPLS on uniform grid
      const yU = prep.yUni;
      let w = new Array(n).fill(1), z = yU.slice();
      for(let it=0;it<maxIt;it++){
        z = whitSolve(yU, w, lam);
        const d = yU.map((v, k) => v - z[k]);
        const dn = d.filter(v => v < 0);
        if(dn.length < 2) break;
        const m = dn.reduce((a,b)=>a+b, 0) / dn.length;
        let vv = 0; for(let i=0;i<dn.length;i++) vv += (dn[i] - m)**2;
        const sd = Math.sqrt(vv / Math.max(1, dn.length - 1)) || 1e-12;
        const wn = d.map(v => { const t = 2 * (v - (2*sd - m)) / sd; return t > 500 ? 0 : 1 / (1 + Math.exp(t)); });
        let num = 0, den = 0;
        for(let i=0;i<n;i++){ num += (wn[i] - w[i])**2; den += w[i]*w[i]; }
        w = wn;
        if(Math.sqrt(num / (den || 1)) < 1e-3) break;
      }
      baseline = prep.resampled ? x.map(pchipBuild(prep.xUni, z)) : z;
    }

    const corrected = y.map((v, i) => v - baseline[i]);
    let netArea = 0;
    for(let i=1;i<n;i++) netArea += 0.5 * (corrected[i] + corrected[i-1]) * (x[i] - x[i-1]);
    return { method, x, y, baseline, corrected, netArea, anchors: anchorsUsed };
  }

  /* ---- 6. Hilbert Analytic Envelope & Signal Transforms ---- */
  function envelopePro(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const mode = opts.mode || 'analytic'; // analytic | peak_upper | peak_lower
    if(mode === 'analytic'){
      const yU = prep.yUni, n = yU.length;
      const meanY = yU.reduce((s,v)=>s+v,0) / n;
      const M = nextPow2(Math.max(16, 2 * n));
      const re = new Float64Array(M), im = new Float64Array(M);
      for(let i=0;i<n;i++) re[i] = yU[i] - meanY;
      fft(re, im, false);
      for(let k=1;k<(M>>1);k++){ re[k] *= 2; im[k] *= 2; }
      for(let k=(M>>1)+1;k<M;k++){ re[k] = 0; im[k] = 0; }
      fft(re, im, true);
      const envUni = Array.from({length: n}, (_, i) => Math.hypot(re[i], im[i]));
      const env = prep.resampled ? prep.x.map(pchipBuild(prep.xUni, envUni)) : envUni;
      return { mode, x: prep.x, y: prep.y, upper: env.map(v => meanY + v), lower: env.map(v => meanY - v), envelope: env };
    }
    const x = prep.x, y = prep.y, n = y.length;
    const upPts = [{ x: x[0], y: y[0] }], loPts = [{ x: x[0], y: y[0] }];
    for(let i=1;i<n-1;i++){
      if(y[i] > y[i-1] && y[i] >= y[i+1]) upPts.push({ x: x[i], y: y[i] });
      if(y[i] < y[i-1] && y[i] <= y[i+1]) loPts.push({ x: x[i], y: y[i] });
    }
    if(upPts[upPts.length-1].x < x[n-1]) upPts.push({ x: x[n-1], y: y[n-1] });
    if(loPts[loPts.length-1].x < x[n-1]) loPts.push({ x: x[n-1], y: y[n-1] });
    const upper = upPts.length >= 2 ? x.map(pchipBuild(upPts.map(p=>p.x), upPts.map(p=>p.y))) : y.slice();
    const lower = loPts.length >= 2 ? x.map(pchipBuild(loPts.map(p=>p.x), loPts.map(p=>p.y))) : y.slice();
    return { mode, x, y, upper, lower, envelope: mode === 'peak_lower' ? lower : upper };
  }

  function transformPro(xsIn, ysIn, opts){
    opts = opts || {};
    const prep = prepareSeries(xsIn, ysIn);
    const x = prep.x, y = prep.y, n = y.length;
    const op = opts.op || 'norm01'; // norm01 | norm100 | zscore | area1 | l2 | deriv1 | integ | uniform
    const mm = minMax(y), rng = (mm.mx - mm.mn) || 1;
    if(op === 'uniform'){
      const N = clamp(parseInt(opts.points || n, 10), 4, 20000);
      const dx = (x[n-1] - x[0]) / (N - 1);
      const fn = pchipBuild(x, y);
      const nx = Array.from({length: N}, (_, i) => x[0] + dx * i);
      return { op, x: nx, yOut: nx.map(fn), label: 'Uniform PCHIP' };
    }
    let yOut;
    if(op === 'norm01') yOut = y.map(v => (v - mm.mn) / rng);
    else if(op === 'norm100') yOut = y.map(v => 100 * (v - mm.mn) / rng);
    else if(op === 'zscore'){
      const m = y.reduce((s,v)=>s+v,0) / n;
      const sd = Math.sqrt(y.reduce((s,v)=>s+(v-m)**2,0) / Math.max(1, n-1)) || 1;
      yOut = y.map(v => (v - m) / sd);
    } else if(op === 'l2'){
      const norm = Math.sqrt(y.reduce((s,v)=>s+v*v,0)) || 1;
      yOut = y.map(v => v / norm);
    } else if(op === 'area1'){
      let area = 0;
      for(let i=1;i<n;i++) area += 0.5 * (y[i] + y[i-1]) * (x[i] - x[i-1]);
      const sc = Math.abs(area) > 1e-18 ? area : 1;
      yOut = y.map(v => v / sc);
    } else if(op === 'integ'){
      yOut = new Array(n).fill(0);
      for(let i=1;i<n;i++) yOut[i] = yOut[i-1] + 0.5 * (y[i] + y[i-1]) * (x[i] - x[i-1]);
    } else {
      // deriv1 centered finite difference on X
      yOut = new Array(n);
      yOut[0] = (y[1] - y[0]) / Math.max(1e-18, x[1] - x[0]);
      for(let i=1;i<n-1;i++) yOut[i] = (y[i+1] - y[i-1]) / Math.max(1e-18, x[i+1] - x[i-1]);
      yOut[n-1] = (y[n-1] - y[n-2]) / Math.max(1e-18, x[n-1] - x[n-2]);
    }
    return { op, x, yOut, label: op };
  }

  /* ---- 7. Modal UI Controller ---- */
  let curFilterRes = null;
  let curSmoothRes = null;
  let curBaseRes = null;
  let curEnvRes = null;
  let manualAnchors = [];

  function ensureModal(){
    if($('psSigProBack')) return;
    const div = document.createElement('div');
    div.id = 'psSigProBack';
    div.innerHTML =
      '<div id="psSigProBox" role="dialog" aria-label="PlotStudio Signal, Filter and Baseline Pro">' +
        '<div id="psSigProHead">' +
          '<div>PlotStudio Signal, Filter &amp; Spectral Pro <span class="ps-sp-badge">FFT / Butterworth IIR / Hampel / Interactive Baseline</span></div>' +
          '<button type="button" id="psSigProClose" title="Close">x</button>' +
        '</div>' +
        '<div id="psSigProTabs">' +
          '<button type="button" class="ps-sp-tab active" data-tab="filter">1. FFT &amp; IIR Filter</button>' +
          '<button type="button" class="ps-sp-tab" data-tab="smooth">2. Smooth &amp; Despike</button>' +
          '<button type="button" class="ps-sp-tab" data-tab="baseline">3. Interactive Baseline</button>' +
          '<button type="button" class="ps-sp-tab" data-tab="env">4. Envelope &amp; Transform</button>' +
        '</div>' +
        '<div id="psSigProBody">' +
          '<div class="ps-sp-card">' +
            '<h4>Input Dataset</h4>' +
            '<div class="ps-sp-row">' +
              '<label>X Column <select id="psSpX"></select></label>' +
              '<label>Y Column <select id="psSpY"></select></label>' +
              '<span id="psSpMeta" style="font-size:11px;color:#64748b">fs = —, fNyq = —</span>' +
            '</div>' +
          '</div>' +

          '<div class="ps-sp-pane active" data-pane="filter">' +
            '<div class="ps-sp-card">' +
              '<h4>Digital Filter Parameters</h4>' +
              '<div class="ps-sp-row">' +
                '<label>Engine <select id="psSpFltEng"><option value="butter">Zero-Phase IIR Butterworth (filtfilt)</option><option value="fft">FFT Frequency Filter (Cosine Taper)</option></select></label>' +
                '<label>Type <select id="psSpFltType"><option value="lowpass">Low-Pass</option><option value="highpass">High-Pass</option><option value="bandpass">Band-Pass</option><option value="bandstop">Band-Stop (Notch)</option></select></label>' +
                '<label>fc1 (Cutoff / Low) <input type="number" step="any" id="psSpFc1" style="width:82px"></label>' +
                '<label>fc2 (High) <input type="number" step="any" id="psSpFc2" style="width:82px"></label>' +
                '<label>Order <select id="psSpOrder"><option value="2">2nd</option><option value="4" selected>4th</option><option value="6">6th</option><option value="8">8th</option></select></label>' +
                '<button type="button" class="btn" id="psSpNotch50">Notch 50 Hz</button>' +
                '<button type="button" class="btn" id="psSpNotch60">Notch 60 Hz</button>' +
              '</div>' +
            '</div>' +
            '<div class="ps-sp-canvases">' +
              '<div class="ps-sp-card"><h4>Time Domain: Raw vs Filtered</h4><canvas id="psSpFltTimeCv" class="ps-sp-cv" width="440" height="215"></canvas></div>' +
              '<div class="ps-sp-card"><h4>FFT Magnitude Spectrum (Before vs After)</h4><canvas id="psSpFltSpecCv" class="ps-sp-cv" width="360" height="215"></canvas></div>' +
            '</div>' +
            '<div class="ps-sp-kpi" id="psSpFltKpi"></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="smooth">' +
            '<div class="ps-sp-card">' +
              '<h4>Smoothing &amp; Glitch Despike</h4>' +
              '<div class="ps-sp-row">' +
                '<label>Method <select id="psSpSmMethod">' +
                  '<option value="savgol">Savitzky-Golay (Peak Preserving)</option>' +
                  '<option value="hampel">Hampel Despike (Spike / Glitch Remover)</option>' +
                  '<option value="gaussian">Gaussian Kernel</option>' +
                  '<option value="loess">LOESS Local Linear</option>' +
                  '<option value="wavelet">Haar Wavelet Denoising</option>' +
                  '<option value="movavg">Moving Average</option>' +
                '</select></label>' +
                '<label>Window (pts) <input type="number" id="psSpSmWin" value="9" min="3" max="99" step="2" style="width:60px"></label>' +
                '<label>Poly / Sigma / Levels <input type="number" id="psSpSmParam" value="3" step="0.5" style="width:62px"></label>' +
              '</div>' +
            '</div>' +
            '<div class="ps-sp-card"><h4>Raw vs Smoothed &amp; Removed Noise</h4><canvas id="psSpSmCv" class="ps-sp-cv" width="680" height="220"></canvas></div>' +
            '<div class="ps-sp-kpi" id="psSpSmKpi"></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="baseline">' +
            '<div class="ps-sp-card">' +
              '<h4>Baseline Master Pro (Click canvas below in Anchors mode to place/remove valley nodes)</h4>' +
              '<div class="ps-sp-row">' +
                '<label>Method <select id="psSpBlMethod">' +
                  '<option value="arpls">arPLS (Asymmetric Reweighted)</option>' +
                  '<option value="airpls">airPLS (Adaptive)</option>' +
                  '<option value="asls">AsLS (Eilers)</option>' +
                  '<option value="anchors">Interactive Anchors (Click Preview Canvas)</option>' +
                  '<option value="snip">SNIP Clipping</option>' +
                  '<option value="rolling">Rolling Ball Opening</option>' +
                '</select></label>' +
                '<label>log10(lam) <input type="number" id="psSpBlLam" value="5" min="1" max="9" step="0.5" style="width:58px"></label>' +
                '<label>p (AsLS) <input type="number" id="psSpBlP" value="0.01" step="0.005" style="width:64px"></label>' +
                '<button type="button" class="btn" id="psSpBlAutoAnc">Auto-Find Valleys</button>' +
                '<button type="button" class="btn" id="psSpBlClrAnc">Clear Anchors</button>' +
              '</div>' +
            '</div>' +
            '<div class="ps-sp-card"><h4>Original Signal, Fitted Baseline &amp; Baseline-Corrected Overlay</h4><canvas id="psSpBlCv" class="ps-sp-cv" width="680" height="225"></canvas></div>' +
            '<div class="ps-sp-kpi" id="psSpBlKpi"></div>' +
          '</div>' +

          '<div class="ps-sp-pane" data-pane="env">' +
            '<div class="ps-sp-card">' +
              '<h4>Hilbert Envelope, Normalization, Derivatives &amp; Uniform Resampling</h4>' +
              '<div class="ps-sp-row">' +
                '<label>Operation <select id="psSpTrOp">' +
                  '<option value="env_analytic">Hilbert Analytic Envelope (Upper &amp; Lower)</option>' +
                  '<option value="env_peaks">Peak Extrema Upper / Lower Envelope</option>' +
                  '<option value="norm01">Normalize [0, 1]</option>' +
                  '<option value="norm100">Normalize [0, 100%]</option>' +
                  '<option value="zscore">Standardize (Z-Score)</option>' +
                  '<option value="area1">Normalize Area = 1</option>' +
                  '<option value="l2">Unit L2 Vector</option>' +
                  '<option value="deriv1">First Derivative (dY/dX)</option>' +
                  '<option value="integ">Cumulative Integral</option>' +
                  '<option value="uniform">Uniform PCHIP Resample</option>' +
                '</select></label>' +
                '<label>Target Pts (Resample) <input type="number" id="psSpTrPts" value="200" min="10" max="10000" style="width:72px"></label>' +
              '</div>' +
            '</div>' +
            '<div class="ps-sp-card"><h4>Result Preview</h4><canvas id="psSpTrCv" class="ps-sp-cv" width="680" height="220"></canvas></div>' +
          '</div>' +
        '</div>' +
        '<div id="psSigProFoot">' +
          '<div id="psSigProStatus">Ready — adjust filter, smoothing, or baseline parameters to preview live.</div>' +
          '<div class="ps-sp-acts">' +
            '<button type="button" class="btn primary" id="psSpPreviewBtn">Apply Preview</button>' +
            '<button type="button" class="btn" id="psSpPlotBtn">Plot Result Overlay</button>' +
            '<button type="button" class="btn" id="psSpWriteBtn">Write Columns to Sheet</button>' +
            '<button type="button" class="btn" id="psSpDoneBtn">Close</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(div);

    const closeModal = () => div.classList.remove('open');
    $('psSigProClose').onclick = closeModal;
    $('psSpDoneBtn').onclick = closeModal;
    div.addEventListener('click', ev => { if(ev.target === div) closeModal(); });

    div.querySelectorAll('.ps-sp-tab').forEach(btn => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-tab');
        div.querySelectorAll('.ps-sp-tab').forEach(b => b.classList.toggle('active', b === btn));
        div.querySelectorAll('.ps-sp-pane').forEach(p => p.classList.toggle('active', p.getAttribute('data-pane') === t));
        runCurrentTabPreview();
      };
    });

    const getXYFromUI = () => {
      const cols = window.columns || [];
      const xi = +$('psSpX').value, yi = +$('psSpY').value;
      if(!cols[xi] || !cols[yi] || xi === yi) throw new Error('Select distinct valid X and Y columns.');
      const nR = typeof window.numRows === 'number' ? window.numRows : cols[yi].values.length;
      const xs = [], ys = [], rows = [];
      for(let r=0;r<nR;r++){
        if(window._excludedRowIndices && window._excludedRowIndices.has(r)) continue; const xv = parseFloat(cols[xi].values[r]), yv = parseFloat(cols[yi].values[r]);
        if(isFinite(xv) && isFinite(yv)){ xs.push(xv); ys.push(yv); rows.push(r); }
      }
      if(xs.length < 5) throw new Error('Need at least 5 finite numeric points.');
      return { xi, yi, name: cols[yi].longName || cols[yi].name, xs, ys, rows };
    };

    const drawLinesCanvas = (cv, x, seriesList, colors, anchors) => {
      if(!cv) return;
      const ctx = cv.getContext('2d');
      if(!ctx) return;
      const W = cv.width, H = cv.height, pad = 26;
      ctx.clearRect(0, 0, W, H);
      const sx = minMax(x);
      let yAll = []; seriesList.forEach(s => s.forEach(v => { if(isFinite(v)) yAll.push(v); }));
      const sy = minMax(yAll.length ? yAll : [0, 1]);
      const rx = (sx.mx - sx.mn) || 1, ry = (sy.mx - sy.mn) || 1;
      const px = v => pad + ((v - sx.mn) / rx) * (W - 2*pad);
      const py = v => H - pad - ((v - sy.mn) / ry) * (H - 2*pad);
      const dk = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark';
      ctx.strokeStyle = dk ? '#475569' : '#cbd5e1'; ctx.strokeRect(pad, pad, W - 2*pad, H - 2*pad);
      seriesList.forEach((ys, sIdx) => {
        ctx.strokeStyle = colors[sIdx % colors.length];
        ctx.lineWidth = sIdx === 0 ? 1.2 : 2.1;
        ctx.beginPath();
        for(let i=0;i<x.length;i++){
          const vx = px(x[i]), vy = py(ys[i]);
          if(i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      });
      if(Array.isArray(anchors) && anchors.length){
        ctx.fillStyle = '#dc2626';
        anchors.forEach(a => {
          ctx.beginPath(); ctx.arc(px(a.x), py(a.y), 4.5, 0, Math.PI * 2); ctx.fill();
        });
      }
      cv._xRange = sx; cv._yRange = sy; cv._pad = pad;
    };

    const activeTab = () => {
      const t = document.querySelector('#psSigProTabs .ps-sp-tab.active');
      return t ? t.getAttribute('data-tab') : 'filter';
    };

    function syncSampleRateInfo(){
      try{
        const d = getXYFromUI();
        const prep = prepareSeries(d.xs, d.ys);
        $('psSpMeta').textContent = 'n = ' + prep.x.length + ', fs = ' + fmt(prep.fs, 4) + ', Nyquist = ' + fmt(prep.fs*0.5, 4) + (prep.resampled ? ' (non-uniform -> PCHIP)' : '');
        if(!$('psSpFc1').value) $('psSpFc1').value = fmt(prep.fs * 0.12, 4);
        if(!$('psSpFc2').value) $('psSpFc2').value = fmt(prep.fs * 0.35, 4);
        return prep;
      }catch(e){
        $('psSpMeta').textContent = e.message;
        return null;
      }
    }

    function runCurrentTabPreview(){
      try{
        const tab = activeTab();
        const d = getXYFromUI();
        if(tab === 'filter'){
          const eng = $('psSpFltEng').value;
          const opts = {
            mode: $('psSpFltType').value,
            fc1: parseFloat($('psSpFc1').value),
            fc2: parseFloat($('psSpFc2').value),
            order: +$('psSpOrder').value || 4
          };
          const res = eng === 'fft' ? fftFilter(d.xs, d.ys, opts) : butterworthFiltFilt(d.xs, d.ys, opts);
          curFilterRes = Object.assign({ srcName: d.name, rows: d.rows }, res);
          drawLinesCanvas($('psSpFltTimeCv'), res.x, [res.y, res.yFiltered], ['#94a3b8', '#0f5c7a']);
          drawLinesCanvas($('psSpFltSpecCv'), res.freqAxis, [res.magBefore, res.magAfter], ['#94a3b8', '#dc2626']);
          $('psSpFltKpi').innerHTML = [
            ['Engine', eng === 'fft' ? 'FFT Taper' : 'Butter ' + opts.order + 'th FiltFilt'],
            ['Sampling fs', fmt(res.fs, 4)],
            ['Nyquist fN', fmt(res.fNyquist, 4)],
            ['Noise RMS Removed', fmt(res.noiseRms, 4)],
            ['Signal/Removed dB', isFinite(res.snrGainDb) ? res.snrGainDb.toFixed(2) + ' dB' : 'inf']
          ].map(([k,v]) => '<div class="ps-sp-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');
          $('psSigProStatus').textContent = 'Filter preview ready (' + opts.mode + ', zero phase distortion).';
        } else if(tab === 'smooth'){
          const res = smoothPro(d.xs, d.ys, {
            method: $('psSpSmMethod').value,
            window: +$('psSpSmWin').value || 9,
            poly: +$('psSpSmParam').value || 3,
            nsigma: +$('psSpSmParam').value || 3,
            levels: +$('psSpSmParam').value || 3
          });
          curSmoothRes = Object.assign({ srcName: d.name, rows: d.rows }, res);
          drawLinesCanvas($('psSpSmCv'), res.x, [res.y, res.ySmoothed], ['#94a3b8', '#15803d']);
          $('psSpSmKpi').innerHTML = [
            ['Method', res.method],
            ['Window', res.window + ' pts'],
            ['Removed RMS', fmt(res.noiseRms, 4)],
            ['Spikes Replaced', String(res.spikesFixed)]
          ].map(([k,v]) => '<div class="ps-sp-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');
          $('psSigProStatus').textContent = 'Smooth preview ready (' + res.method + ', noise RMS = ' + fmt(res.noiseRms, 4) + ').';
        } else if(tab === 'baseline'){
          const m = $('psSpBlMethod').value;
          const res = baselinePro(d.xs, d.ys, {
            method: m,
            logLam: parseFloat($('psSpBlLam').value),
            p: parseFloat($('psSpBlP').value),
            anchors: manualAnchors.length >= 2 ? manualAnchors : null
          });
          if(res.anchors && manualAnchors.length < 2) manualAnchors = res.anchors.slice();
          curBaseRes = Object.assign({ srcName: d.name, rows: d.rows }, res);
          drawLinesCanvas($('psSpBlCv'), res.x, [res.y, res.baseline, res.corrected], ['#94a3b8', '#dc2626', '#0f5c7a'], m === 'anchors' ? res.anchors : null);
          $('psSpBlKpi').innerHTML = [
            ['Baseline Method', m],
            ['Net Corrected Area', fmt(res.netArea, 5)],
            ['Anchors', res.anchors ? String(res.anchors.length) : 'auto']
          ].map(([k,v]) => '<div class="ps-sp-kpi-box"><div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div></div>').join('');
          $('psSigProStatus').textContent = 'Baseline preview ready (net integral area = ' + fmt(res.netArea, 5) + ').';
        } else {
          const op = $('psSpTrOp').value;
          if(op === 'env_analytic' || op === 'env_peaks'){
            const res = envelopePro(d.xs, d.ys, { mode: op === 'env_peaks' ? 'peak_upper' : 'analytic' });
            curEnvRes = Object.assign({ srcName: d.name, rows: d.rows, kind: 'env' }, res);
            drawLinesCanvas($('psSpTrCv'), res.x, [res.y, res.upper, res.lower], ['#94a3b8', '#dc2626', '#0f5c7a']);
          } else {
            const res = transformPro(d.xs, d.ys, { op, points: +$('psSpTrPts').value || 200 });
            curEnvRes = Object.assign({ srcName: d.name, rows: d.rows, kind: 'transform' }, res);
            drawLinesCanvas($('psSpTrCv'), res.x, [res.yOut], ['#0f5c7a']);
          }
          $('psSigProStatus').textContent = 'Transform/Envelope preview ready (' + op + ').';
        }
      }catch(err){
        $('psSigProStatus').textContent = 'Notice: ' + err.message;
      }
    }

    $('psSpX').onchange = () => { syncSampleRateInfo(); runCurrentTabPreview(); };
    $('psSpY').onchange = () => { manualAnchors = []; syncSampleRateInfo(); runCurrentTabPreview(); };
    ['psSpFltEng','psSpFltType','psSpOrder','psSpSmMethod','psSpBlMethod','psSpTrOp'].forEach(id => {
      $(id).onchange = runCurrentTabPreview;
    });
    ['psSpFc1','psSpFc2','psSpSmWin','psSpSmParam','psSpBlLam','psSpBlP','psSpTrPts'].forEach(id => {
      $(id).addEventListener('change', runCurrentTabPreview);
    });
    $('psSpNotch50').onclick = () => { $('psSpFltType').value = 'bandstop'; $('psSpFc1').value = '48'; $('psSpFc2').value = '52'; runCurrentTabPreview(); };
    $('psSpNotch60').onclick = () => { $('psSpFltType').value = 'bandstop'; $('psSpFc1').value = '58'; $('psSpFc2').value = '62'; runCurrentTabPreview(); };
    $('psSpBlAutoAnc').onclick = () => {
      try{
        const d = getXYFromUI();
        manualAnchors = findBaselineValleys(d.xs, d.ys, 8);
        $('psSpBlMethod').value = 'anchors';
        runCurrentTabPreview();
      }catch(_){}
    };
    $('psSpBlClrAnc').onclick = () => { manualAnchors = []; runCurrentTabPreview(); };
    $('psSpBlCv').addEventListener('click', ev => {
      const cv = $('psSpBlCv');
      if(!cv._xRange) return;
      $('psSpBlMethod').value = 'anchors';
      const rect = cv.getBoundingClientRect();
      const px = (ev.clientX - rect.left) * (cv.width / Math.max(1, rect.width));
      const pad = cv._pad || 26;
      const fx = clamp((px - pad) / Math.max(1, cv.width - 2*pad), 0, 1);
      const xClick = cv._xRange.mn + fx * ((cv._xRange.mx - cv._xRange.mn) || 1);
      // Remove if clicking near existing anchor, else add at nearest curve valley point
      const tol = 0.03 * ((cv._xRange.mx - cv._xRange.mn) || 1);
      const nearIdx = manualAnchors.findIndex(a => Math.abs(a.x - xClick) < tol);
      if(nearIdx >= 0){
        manualAnchors.splice(nearIdx, 1);
      } else {
        manualAnchors.push({ x: xClick, y: null });
      }
      runCurrentTabPreview();
    });

    $('psSpPreviewBtn').onclick = runCurrentTabPreview;

    $('psSpPlotBtn').onclick = () => {
      runCurrentTabPreview();
      const tab = activeTab();
      const activeObj = tab === 'filter' ? curFilterRes : (tab === 'smooth' ? curSmoothRes : (tab === 'baseline' ? curBaseRes : curEnvRes));
      if(!activeObj) return;
      if(typeof window.switchView === 'function') window.switchView('graph');
      if(typeof window.psPauseLivePlot === 'function') window.psPauseLivePlot(1500);
      if(!window.chart && typeof window.plotGraph === 'function') window.plotGraph();
      if(window.chart && window.chart.data){
        window.chart.data.datasets = window.chart.data.datasets.filter(d => !d._psSigProDs);
        const addLine = (lbl, xs, ys, col, dash) => {
          window.chart.data.datasets.push({
            type: 'line', label: lbl, data: xs.map((x,i)=>({x, y: ys[i]})),
            borderColor: col, borderWidth: dash ? 1.5 : 2.3, borderDash: dash || [],
            pointRadius: 0, fill: false, _psSigProDs: true
          });
        };
        if(tab === 'filter') addLine(activeObj.srcName + ' (' + activeObj.mode + ' filtered)', activeObj.x, activeObj.yFiltered, '#d62728');
        else if(tab === 'smooth') addLine(activeObj.srcName + ' (' + activeObj.method + ')', activeObj.x, activeObj.ySmoothed, '#15803d');
        else if(tab === 'baseline'){
          addLine(activeObj.srcName + ' baseline', activeObj.x, activeObj.baseline, '#d97706', [6,4]);
          addLine(activeObj.srcName + ' corrected', activeObj.x, activeObj.corrected, '#0f5c7a');
        } else if(activeObj.kind === 'env'){
          addLine(activeObj.srcName + ' upper env', activeObj.x, activeObj.upper, '#dc2626', [5,3]);
          addLine(activeObj.srcName + ' lower env', activeObj.x, activeObj.lower, '#0f5c7a', [5,3]);
        } else {
          addLine(activeObj.srcName + ' (' + activeObj.label + ')', activeObj.x, activeObj.yOut, '#0f5c7a');
        }
        window.chart.update();
        if(window._psSyncLiveSig) window._psSyncLiveSig();
      }
      $('psSigProStatus').textContent = 'Plotted processed trace on main graph.';
    };

    $('psSpWriteBtn').onclick = () => {
      runCurrentTabPreview();
      const H2 = window._psHelpers;
      if(!H2 || typeof H2.addCols !== 'function'){ $('psSigProStatus').textContent = 'Worksheet helper unavailable.'; return; }
      const tab = activeTab();
      const nR = typeof window.numRows === 'number' ? window.numRows : 20;
      const mapRows = (rows, vals) => {
        const out = new Array(nR).fill('');
        rows.forEach((r, i) => { if(r < nR) out[r] = vals[i]; });
        return out;
      };
      if(tab === 'filter' && curFilterRes){
        H2.addCols([
          ['Filtered(' + curFilterRes.srcName + ')', mapRows(curFilterRes.rows, curFilterRes.yFiltered)],
          ['Noise(' + curFilterRes.srcName + ')', mapRows(curFilterRes.rows, curFilterRes.yRemoved)]
        ], 'Filtered signal written to worksheet.');
      } else if(tab === 'smooth' && curSmoothRes){
        H2.addCols([
          ['Smooth(' + curSmoothRes.srcName + ')', mapRows(curSmoothRes.rows, curSmoothRes.ySmoothed)],
          ['SmResid(' + curSmoothRes.srcName + ')', mapRows(curSmoothRes.rows, curSmoothRes.residual)]
        ], 'Smoothed signal written to worksheet.');
      } else if(tab === 'baseline' && curBaseRes){
        H2.addCols([
          ['Baseline(' + curBaseRes.srcName + ')', mapRows(curBaseRes.rows, curBaseRes.baseline)],
          ['Corrected(' + curBaseRes.srcName + ')', mapRows(curBaseRes.rows, curBaseRes.corrected)]
        ], 'Baseline & corrected columns written to worksheet.');
      } else if(curEnvRes){
        if(curEnvRes.kind === 'env'){
          H2.addCols([
            ['EnvUpper(' + curEnvRes.srcName + ')', mapRows(curEnvRes.rows, curEnvRes.upper)],
            ['EnvLower(' + curEnvRes.srcName + ')', mapRows(curEnvRes.rows, curEnvRes.lower)]
          ], 'Signal envelopes written to worksheet.');
        } else if(curEnvRes.op === 'uniform'){
          H2.addCols([
            ['Uni_X', curEnvRes.x, 'X'],
            ['Uni_' + curEnvRes.srcName, curEnvRes.yOut]
          ], 'Uniform resampled columns written.');
        } else {
          H2.addCols([[curEnvRes.label + '(' + curEnvRes.srcName + ')', mapRows(curEnvRes.rows, curEnvRes.yOut)]], 'Transformed column written.');
        }
      }
      $('psSigProStatus').textContent = 'Columns written to active worksheet.';
    };

    ensureModal._syncCols = () => {
      const cols = window.columns || [];
      const H2 = window._psHelpers;
      const cur = H2 && H2.cur ? H2.cur() : -1;
      let xi = cols.findIndex(c => c.type === 'X'); if(xi < 0) xi = 0;
      let yi = cur >= 0 && cols[cur] && cols[cur].type !== 'X' ? cur : cols.findIndex(c => c.type !== 'X');
      if(yi < 0) yi = Math.min(1, cols.length - 1);
      const optsHtml = cols.map((c,i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      $('psSpX').innerHTML = optsHtml; $('psSpX').value = String(xi);
      $('psSpY').innerHTML = optsHtml; $('psSpY').value = String(yi);
      syncSampleRateInfo();
      runCurrentTabPreview();
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._syncCols) ensureModal._syncCols();
    const tab = (opts && opts.tab) ? opts.tab : 'filter';
    const btn = document.querySelector('#psSigProTabs .ps-sp-tab[data-tab="'+tab+'"]');
    if(btn) btn.click();
    $('psSigProBack').classList.add('open');
  }

  function installHooks(){
    const sigOut = $('sigOut');
    if(sigOut && sigOut.parentElement && !$('psSigProBtn')){
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'psSigProBtn';
      b.className = 'btn';
      b.textContent = 'Signal & Filter Pro...';
      b.title = 'Open PlotStudio Signal, FFT/IIR Filter, Smooth & Interactive Baseline Pro Studio';
      b.onclick = () => open({ tab: 'filter' });
      sigOut.parentElement.insertBefore(b, sigOut);
    }
    const sigDrop = $('mAnSigSub_drop');
    if(sigDrop && !$('mAnSigFilterPro')){
      const addMenuBtn = (id, text, fn, atTop) => {
        if($(id)) return;
        const mb = document.createElement('button');
        mb.type = 'button'; mb.id = id; mb.textContent = text;
        mb.onclick = fn;
        if(atTop) sigDrop.prepend(mb); else sigDrop.appendChild(mb);
      };
      addMenuBtn('mAnSigFilterPro', 'FFT / IIR Digital Filter & Signal Pro...', () => open({ tab: 'filter' }), true);
      addMenuBtn('mAnSigSpecPro', 'Spectrum Pro (Welch PSD / Windows)...', () => {
        const hit = (window._psAnalysisList || []).find(i => /^Spectrum Pro/i.test(i.label));
        if(hit) hit.fn();
      }, false);
      addMenuBtn('mAnSigStft', 'STFT Spectrogram...', () => { if($('aSpec')) $('aSpec').click(); else { const h=(window._psAnalysisList||[]).find(i=>/Spectrogram/i.test(i.label)); if(h) h.fn(); } }, false);
      addMenuBtn('mAnSigDiffPro', 'Differentiate (Savitzky-Golay / Spline)...', () => {
        const hit = (window._psAnalysisList || []).find(i => /^Differentiate/i.test(i.label));
        if(hit) hit.fn();
      }, false);
      addMenuBtn('mAnSigIntegPro', 'Integrate (Area & Baseline)...', () => {
        const hit = (window._psAnalysisList || []).find(i => /^Integrate \(Publication/i.test(i.label));
        if(hit) hit.fn();
      }, false);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psSigProMenuAdded){
      window.__psSigProMenuAdded = true;
      window._psAnalysis.add('FFT / IIR Digital Filter & Signal Pro (FiltFilt / Hampel / Baseline)...', () => open({ tab: 'filter' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 120);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_SIGNAL_PRO = {
    fft,
    prepareSeries,
    fftFilter,
    butterworthFiltFilt,
    smoothPro,
    baselinePro,
    findBaselineValleys,
    envelopePro,
    transformPro,
    open,
    installHooks
  };
  window.psOriginR2Step05Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v152', 262, 'PlotStudio Round 2 Step 5/10: Signal, Filter & Spectral Pro — Zero-phase IIR Butterworth filtfilt (2nd-8th order), FFT cosine-tapered LP/HP/BP/Notch filter, Savitzky-Golay / Hampel despike / LOESS / Haar wavelet denoising, Interactive Click-Anchor + arPLS/airPLS/AsLS/SNIP Baseline Master, Hilbert Analytic & Peak Envelopes');
  }
})();
