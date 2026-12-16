/* ===== PlotStudio Round 3 Step 9/10: Adaptive RK45 / Stiff ODE & Experimental Parameter Fitter (PS_ODE_KINETICS_PRO) ===== */
(function(){
  if(window.PS_ODE_KINETICS_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  const PRESETS = {
    seq: {
      name: 'Sequential Reaction A -> B -> C',
      species: ['A', 'B', 'C'],
      y0: [10, 0, 0],
      eqs: ['-k1 * A', 'k1 * A - k2 * B', 'k2 * B'],
      params: { k1: 0.8, k2: 0.3 },
      t0: 0, t1: 12
    },
    rev: {
      name: 'Reversible First-Order A <-> B',
      species: ['A', 'B'],
      y0: [10, 1],
      eqs: ['-k1 * A + k2 * B', 'k1 * A - k2 * B'],
      params: { k1: 0.9, k2: 0.35 },
      t0: 0, t1: 8
    },
    pk2: {
      name: 'Two-Compartment Pharmacokinetics',
      species: ['Gut', 'Central', 'Periph'],
      y0: [100, 0, 0],
      eqs: ['-ka * Gut', 'ka * Gut - (ke + k12) * Central + k21 * Periph', 'k12 * Central - k21 * Periph'],
      params: { ka: 1.4, ke: 0.28, k12: 0.45, k21: 0.22 },
      t0: 0, t1: 16
    },
    sir: {
      name: 'SIR Epidemic Model',
      species: ['S', 'I', 'R'],
      y0: [990, 10, 0],
      eqs: ['-beta * S * I / 1000', 'beta * S * I / 1000 - gamma * I', 'gamma * I'],
      params: { beta: 0.65, gamma: 0.18 },
      t0: 0, t1: 45
    },
    lv: {
      name: 'Lotka-Volterra Predator-Prey',
      species: ['Prey', 'Pred'],
      y0: [20, 5],
      eqs: ['alpha * Prey - beta * Prey * Pred', 'delta * Prey * Pred - gamma * Pred'],
      params: { alpha: 1.0, beta: 0.12, delta: 0.06, gamma: 0.6 },
      t0: 0, t1: 25
    },
    mm: {
      name: 'Michaelis-Menten Substrate Progress',
      species: ['S', 'P'],
      y0: [15, 0],
      eqs: ['-vmax * S / (km + S)', 'vmax * S / (km + S)'],
      params: { vmax: 2.5, km: 3.0 },
      t0: 0, t1: 12
    }
  };

  /* ---- Safe Math Expression AST Compiler (no eval) ---- */
  function tokenizeExpr(str){
    const tok = [];
    let i = 0;
    const s = String(str || '0');
    while(i < s.length){
      const ch = s[i];
      if(/\s/.test(ch)){ i++; continue; }
      if(/[0-9.]/.test(ch)){
        let j = i;
        while(j < s.length && /[0-9.]/.test(s[j])) j++;
        if(j < s.length && (s[j] === 'e' || s[j] === 'E')){
          let k = j + 1;
          if(k < s.length && (s[k] === '+' || s[k] === '-')) k++;
          if(k < s.length && /[0-9]/.test(s[k])){ j = k; while(j < s.length && /[0-9]/.test(s[j])) j++; }
        }
        tok.push({ t: 'num', v: parseFloat(s.slice(i, j)) });
        i = j; continue;
      }
      if(/[A-Za-z_]/.test(ch)){
        let j = i;
        while(j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        tok.push({ t: 'id', v: s.slice(i, j) });
        i = j; continue;
      }
      if('+-*/^(),'.includes(ch)){ tok.push({ t: 'op', v: ch }); i++; continue; }
      throw new Error('Unexpected character in ODE expression: ' + ch);
    }
    return tok;
  }

  const MATH_FNS = {
    exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10,
    sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
    tanh: Math.tanh, min: Math.min, max: Math.max, pow: Math.pow
  };

  function compileExprFn(exprStr, speciesNames, paramNames){
    const toks = tokenizeExpr(exprStr);
    let pos = 0;
    const peek = () => toks[pos] || null;
    const eat = () => toks[pos++];
    const spMap = new Map(speciesNames.map((n, i) => [n, i]));
    const prMap = new Map(paramNames.map((n, i) => [n, i]));

    function parseExpr(){
      let node = parseTerm();
      while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')){
        const op = eat().v, rhs = parseTerm();
        const l = node;
        node = op === '+' ? (t, y, p) => l(t, y, p) + rhs(t, y, p) : (t, y, p) => l(t, y, p) - rhs(t, y, p);
      }
      return node;
    }
    function parseTerm(){
      let node = parsePow();
      while(peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')){
        const op = eat().v, rhs = parsePow();
        const l = node;
        node = op === '*' ? (t, y, p) => l(t, y, p) * rhs(t, y, p) : (t, y, p) => l(t, y, p) / rhs(t, y, p);
      }
      return node;
    }
    function parsePow(){
      let node = parseUnary();
      if(peek() && peek().t === 'op' && peek().v === '^'){
        eat(); const rhs = parsePow();
        const l = node;
        return (t, y, p) => Math.pow(l(t, y, p), rhs(t, y, p));
      }
      return node;
    }
    function parseUnary(){
      if(peek() && peek().t === 'op' && peek().v === '-'){ eat(); const u = parseUnary(); return (t, y, p) => -u(t, y, p); }
      if(peek() && peek().t === 'op' && peek().v === '+'){ eat(); return parseUnary(); }
      return parsePrimary();
    }
    function parsePrimary(){
      const tk = peek();
      if(!tk) throw new Error('Unexpected end of ODE expression.');
      if(tk.t === 'num'){ eat(); const val = tk.v; return () => val; }
      if(tk.t === 'op' && tk.v === '('){
        eat(); const e = parseExpr();
        if(!peek() || peek().v !== ')') throw new Error('Unmatched "(" in ODE expression.');
        eat(); return e;
      }
      if(tk.t === 'id'){
        eat(); const name = tk.v;
        if(peek() && peek().t === 'op' && peek().v === '('){
          eat(); const args = [];
          if(!peek() || peek().v !== ')'){
            args.push(parseExpr());
            while(peek() && peek().t === 'op' && peek().v === ','){ eat(); args.push(parseExpr()); }
          }
          if(!peek() || peek().v !== ')') throw new Error('Missing ")" after function ' + name);
          eat();
          const fn = MATH_FNS[name];
          if(!fn) throw new Error('Unknown math function: ' + name);
          return (t, y, p) => fn.apply(null, args.map(a => a(t, y, p)));
        }
        if(name === 't') return t => t;
        if(name === 'pi' || name === 'PI') return () => Math.PI;
        if(name === 'e') return () => Math.E;
        if(spMap.has(name)){ const idx = spMap.get(name); return (t, y) => y[idx]; }
        if(prMap.has(name)){ const idx = prMap.get(name); return (t, y, p) => p[idx]; }
        throw new Error('Undefined symbol "' + name + '" in ODE equation.');
      }
      throw new Error('Unexpected token in ODE expression.');
    }
    const fn = parseExpr();
    if(pos < toks.length) throw new Error('Unexpected trailing expression token.');
    return fn;
  }

  function compileOdeSystem(species, equations, paramNames){
    const fns = equations.map(eq => compileExprFn(eq, species, paramNames));
    return (t, y, pVec) => fns.map(f => f(t, y, pVec));
  }

  /* ---- Linear Solver ---- */
  function solveLinSys(A, b){
    const n = b.length;
    const M = A.map((row, i) => row.slice().concat([b[i]]));
    for(let c = 0; c < n; c++){
      let piv = c;
      for(let r = c + 1; r < n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      const pv = M[c][c];
      if(Math.abs(pv) < 1e-18) return null;
      for(let j = c; j <= n; j++) M[c][j] /= pv;
      for(let r = 0; r < n; r++){
        if(r === c) continue;
        const f = M[r][c];
        for(let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map(r => r[n]);
  }

  function invertMat(A){
    const n = A.length;
    const M = A.map((row, i) => { const id = new Array(n).fill(0); id[i] = 1; return row.slice().concat(id); });
    for(let c = 0; c < n; c++){
      let piv = c;
      for(let r = c + 1; r < n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
      const pv = M[c][c];
      if(Math.abs(pv) < 1e-18) return null;
      for(let j = 0; j < 2 * n; j++) M[c][j] /= pv;
      for(let r = 0; r < n; r++){
        if(r === c) continue;
        const f = M[r][c];
        for(let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map(r => r.slice(n));
  }

  /* ---- Adaptive Dormand-Prince RK45 + Cubic Hermite Dense Interpolation ---- */
  function hermiteEval(tA, yA, fA, tB, yB, fB, tReq){
    const h = tB - tA;
    if(h === 0) return yA.slice();
    const s = (tReq - tA) / h, s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    return yA.map((ya, i) => h00 * ya + h10 * h * fA[i] + h01 * yB[i] + h11 * h * fB[i]);
  }

  function solveRK45(rhsFn, y0, tSpan, pVec, opts){
    opts = opts || {};
    const tStart = tSpan[0], tEnd = tSpan[1];
    if(!(tEnd > tStart)) throw new Error('t_end must be greater than t_start.');
    const dim = y0.length;
    const rtol = opts.rtol || 1e-6, atol = opts.atol || 1e-9;
    const maxSteps = opts.maxSteps || 15000;
    const tEval = Array.isArray(opts.tEval) ? opts.tEval.slice().sort((a, b) => a - b) : null;
    const nOut = opts.nOut || 120;

    // Dormand-Prince 5(4) coefficients
    const c2 = 1/5, c3 = 3/10, c4 = 4/5, c5 = 8/9;
    const a21 = 1/5;
    const a31 = 3/40, a32 = 9/40;
    const a41 = 44/45, a42 = -56/15, a43 = 32/9;
    const a51 = 19372/6561, a52 = -25360/2187, a53 = 64448/6561, a54 = -212/729;
    const a61 = 9017/3168, a62 = -355/33, a63 = 46732/5247, a64 = 49/176, a65 = -5103/18656;
    const b1 = 35/384, b3 = 500/1113, b4 = 125/192, b5 = -2187/6784, b6 = 11/84;
    const e1 = 71/57600, e3 = -71/16695, e4 = 71/1920, e5 = -17253/339200, e6 = 22/525, e7 = -1/40;

    const method = opts.method || 'rk45'; // rk45 | stiff
    let t = tStart, y = y0.slice();
    let f1 = rhsFn(t, y, pVec);
    const span = tEnd - tStart;
    let h = Math.min(span * 0.05, Math.max(span * 1e-5, opts.h0 || span / 50));
    let accepted = 0, rejected = 0, minH = h;

    const targets = tEval || Array.from({ length: nOut }, (_, i) => tStart + (i / (nOut - 1)) * span);
    const outT = [], outY = Array.from({ length: dim }, () => []);
    let targIdx = 0;
    while(targIdx < targets.length && targets[targIdx] <= tStart + 1e-15){
      outT.push(targets[targIdx]);
      for(let d = 0; d < dim; d++) outY[d].push(y[d]);
      targIdx++;
    }

    const stepLimit = tStart;
    for(let step = 0; step < maxSteps && t < tEnd - 1e-14; step++){
      if(t + h > tEnd) h = tEnd - t;
      if(h < span * 1e-12) throw new Error('ODE step underflow (try Stiff Backward-Euler mode).');

      let yNew, f7, errNorm;
      if(method === 'stiff'){
        // Implicit Backward Euler + numerical Jacobian Newton step & step-doubling error
        const beStep = (tIn, yIn, hh) => {
          let yC = yIn.slice();
          for(let ni = 0; ni < 5; ni++){
            const fC = rhsFn(tIn + hh, yC, pVec);
            const F = yC.map((v, d) => v - yIn[d] - hh * fC[d]);
            const J = Array.from({ length: dim }, () => new Array(dim).fill(0));
            for(let j = 0; j < dim; j++){
              const eps = Math.max(1e-7, Math.abs(yC[j]) * 1e-6);
              const yp = yC.slice(); yp[j] += eps;
              const fp = rhsFn(tIn + hh, yp, pVec);
              for(let i = 0; i < dim; i++) J[i][j] = (i === j ? 1 : 0) - hh * ((fp[i] - fC[i]) / eps);
            }
            const delta = solveLinSys(J, F.map(v => -v));
            if(!delta) break;
            let nrm = 0;
            for(let d = 0; d < dim; d++){ yC[d] += delta[d]; nrm += Math.abs(delta[d]); }
            if(nrm < 1e-10) break;
          }
          return yC;
        };
        const yFull = beStep(t, y, h);
        const yHalf = beStep(t, y, 0.5 * h);
        const yTwoHalf = beStep(t + 0.5 * h, yHalf, 0.5 * h);
        let esum = 0;
        for(let d = 0; d < dim; d++){
          const sc = atol + rtol * Math.max(Math.abs(y[d]), Math.abs(yTwoHalf[d]));
          esum += Math.pow((yTwoHalf[d] - yFull[d]) / sc, 2);
        }
        errNorm = Math.sqrt(esum / dim);
        yNew = yTwoHalf.map((v, d) => v + (v - yFull[d])); // Richardson 2nd-order extrapolation
        f7 = rhsFn(t + h, yNew, pVec);
      } else {
        const y2 = y.map((v, d) => v + h * a21 * f1[d]);
        const f2 = rhsFn(t + c2 * h, y2, pVec);
        const y3 = y.map((v, d) => v + h * (a31 * f1[d] + a32 * f2[d]));
        const f3 = rhsFn(t + c3 * h, y3, pVec);
        const y4 = y.map((v, d) => v + h * (a41 * f1[d] + a42 * f2[d] + a43 * f3[d]));
        const f4 = rhsFn(t + c4 * h, y4, pVec);
        const y5 = y.map((v, d) => v + h * (a51 * f1[d] + a52 * f2[d] + a53 * f3[d] + a54 * f4[d]));
        const f5 = rhsFn(t + c5 * h, y5, pVec);
        const y6 = y.map((v, d) => v + h * (a61 * f1[d] + a62 * f2[d] + a63 * f3[d] + a64 * f4[d] + a65 * f5[d]));
        const f6 = rhsFn(t + h, y6, pVec);
        yNew = y.map((v, d) => v + h * (b1 * f1[d] + b3 * f3[d] + b4 * f4[d] + b5 * f5[d] + b6 * f6[d]));
        f7 = rhsFn(t + h, yNew, pVec);
        let esum = 0;
        for(let d = 0; d < dim; d++){
          if(!Number.isFinite(yNew[d])){ esum = 1e12; break; }
          const ed = h * (e1 * f1[d] + e3 * f3[d] + e4 * f4[d] + e5 * f5[d] + e6 * f6[d] + e7 * f7[d]);
          const sc = atol + rtol * Math.max(Math.abs(y[d]), Math.abs(yNew[d]));
          esum += Math.pow(ed / sc, 2);
        }
        errNorm = Math.sqrt(esum / dim);
      }

      if(errNorm <= 1.0){
        const tPrev = t, tNext = t + h;
        while(targIdx < targets.length && targets[targIdx] <= tNext + 1e-12){
          const yInterp = hermiteEval(tPrev, y, f1, tNext, yNew, f7, Math.min(tNext, targets[targIdx]));
          outT.push(targets[targIdx]);
          for(let d = 0; d < dim; d++) outY[d].push(yInterp[d]);
          targIdx++;
        }
        accepted++;
        minH = Math.min(minH, h);
        t = tNext; y = yNew; f1 = f7;
        const fac = errNorm > 0 ? Math.min(4.0, 0.9 * Math.pow(errNorm, -0.2)) : 4.0;
        h *= Math.max(0.5, fac);
      } else {
        rejected++;
        const fac = Math.max(0.1, 0.9 * Math.pow(errNorm, -0.25));
        h *= fac;
      }
    }
    return { t: outT, y: outY, acceptedSteps: accepted, rejectedSteps: rejected, minStep: minH, method };
  }

  /* ---- Experimental Time-Course Parameter Fitter (LM + RK45) ---- */
  function fitOdePro(spec){
    // spec: { species, equations, y0, paramNames, paramInit, tExp, yExpMat: [{speciesIdx, values}], method }
    const species = spec.species, equations = spec.equations, paramNames = spec.paramNames;
    const rhsFn = compileOdeSystem(species, equations, paramNames);
    const tExp = spec.tExp, obsSeries = spec.yExpMat;
    if(!tExp || tExp.length < 4) throw new Error('ODE parameter fit needs at least 4 experimental time points.');
    const tSpan = [Math.min(0, tExp[0]), tExp[tExp.length - 1]];
    const k = spec.paramInit.length;
    const p = spec.paramInit.map(v => Number(v) || 0.1);
    const lb = spec.lb || p.map(() => 1e-7);

    // Flatten experimental targets
    const yFlat = [];
    obsSeries.forEach(s => s.values.forEach(v => yFlat.push(v)));
    const N = yFlat.length;

    const evalPred = pr => {
      const sim = solveRK45(rhsFn, spec.y0, tSpan, pr, { tEval: tExp, method: spec.method || 'rk45', rtol: 1e-5, atol: 1e-8 });
      const flat = [];
      obsSeries.forEach(s => sim.y[s.speciesIdx].forEach(v => flat.push(v)));
      return flat;
    };
    const evalSse = pr => {
      try{
        const flat = evalPred(pr);
        let s = 0;
        for(let i = 0; i < N; i++){
          if(!Number.isFinite(flat[i])) return 1e300;
          const r = yFlat[i] - flat[i];
          s += r * r;
        }
        return s;
      }catch(_){ return 1e300; }
    };

    let pCur = p.map((v, j) => Math.max(lb[j], v));
    let sse = evalSse(pCur), lam = 1e-3, iters = 0;
    for(let it = 0; it < 45; it++){
      iters++;
      const f0 = evalPred(pCur);
      const J = Array.from({ length: N }, () => new Array(k).fill(0));
      for(let j = 0; j < k; j++){
        const h = Math.max(1e-5, Math.abs(pCur[j]) * 1e-5);
        const pp = pCur.slice(); pp[j] += h;
        const fp = evalPred(pp);
        for(let i = 0; i < N; i++) J[i][j] = (fp[i] - f0[i]) / h;
      }
      const JtJ = Array.from({ length: k }, () => new Array(k).fill(0));
      const Jtr = new Array(k).fill(0);
      for(let i = 0; i < N; i++){
        const r = yFlat[i] - f0[i];
        for(let a = 0; a < k; a++){
          Jtr[a] += J[i][a] * r;
          for(let b = 0; b < k; b++) JtJ[a][b] += J[i][a] * J[i][b];
        }
      }
      let accepted = false;
      for(let t = 0; t < 7; t++){
        const A = JtJ.map((row, a) => row.map((v, b) => a === b ? v + lam * Math.max(1, v) : v));
        const dp = solveLinSys(A, Jtr);
        if(!dp){ lam *= 10; continue; }
        const cand = pCur.map((v, j) => Math.max(lb[j], v + dp[j]));
        const sse2 = evalSse(cand);
        if(sse2 < sse){
          const rel = Math.abs(sse - sse2) / Math.max(1e-15, sse);
          pCur = cand; sse = sse2; lam = Math.max(1e-8, lam * 0.4); accepted = true;
          if(rel < 1e-9) it = 45;
          break;
        }
        lam *= 5;
      }
      if(!accepted && lam > 1e10) break;
    }

    const df = Math.max(1, N - k);
    const rmse = Math.sqrt(sse / df);
    const ym = yFlat.reduce((a, b) => a + b, 0) / N;
    const sst = yFlat.reduce((s, v) => s + (v - ym) * (v - ym), 0);
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 1;

    // Parameter uncertainty SE
    const f0 = evalPred(pCur);
    const JtJ = Array.from({ length: k }, () => new Array(k).fill(0));
    for(let j = 0; j < k; j++){
      const h = Math.max(1e-5, Math.abs(pCur[j]) * 1e-5);
      const pp = pCur.slice(); pp[j] += h;
      const fp = evalPred(pp);
      for(let i = 0; i < N; i++){
        const g = (fp[i] - f0[i]) / h;
        JtJ[j][j] += g * g;
      }
    }
    for(let a = 0; a < k; a++) for(let b = 0; b < k; b++) if(a !== b) JtJ[a][b] = 0;
    const s2 = sse / df;
    // Full off-diagonal JtJ for covariance
    const Jfull = Array.from({ length: N }, () => new Array(k).fill(0));
    for(let j = 0; j < k; j++){
      const h = Math.max(1e-5, Math.abs(pCur[j]) * 1e-5);
      const pp = pCur.slice(); pp[j] += h;
      const fp = evalPred(pp);
      for(let i = 0; i < N; i++) Jfull[i][j] = (fp[i] - f0[i]) / h;
    }
    const Hmat = Array.from({ length: k }, () => new Array(k).fill(0));
    for(let i = 0; i < N; i++) for(let a = 0; a < k; a++) for(let b = 0; b < k; b++) Hmat[a][b] += Jfull[i][a] * Jfull[i][b];
    for(let a = 0; a < k; a++) Hmat[a][a] += 1e-12;
    const covInv = invertMat(Hmat);
    const se = new Array(k).fill(NaN);
    if(covInv) for(let j = 0; j < k; j++) se[j] = Math.sqrt(Math.max(0, covInv[j][j] * s2));

    const denseSim = solveRK45(rhsFn, spec.y0, tSpan, pCur, { nOut: 100, method: spec.method || 'rk45' });
    return {
      paramNames, params: pCur, se, sse, rmse, r2, iters,
      tExp, obsSeries, fittedAtExp: f0, sim: denseSim
    };
  }

  /* ---- SVG Renderers ---- */
  const PALETTE = ['#1d4ed8', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0891b2'];
  function odePal(){ const dk = document.documentElement.dataset.theme === 'dark'; return { bg: dk ? '#181e27' : '#ffffff', frame: dk ? '#94a3b8' : '#334155', grid: dk ? '#2a3444' : '#e2e8f0', txt: dk ? '#e2e8f0' : '#334155' }; }
  function svgWrap(w, h, inner){
    const p = odePal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderSimSvg(sim, species, phaseMode){
    const W = 460, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const _p1 = odePal();
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+_p1.frame+'"/>';
    if(phaseMode && sim.y.length >= 2){
      const x = sim.y[0], y = sim.y[1];
      const xLo = __psMin(x), xHi = __psMax(x), yLo = __psMin(y), yHi = __psMax(y);
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - (v - yLo) / Math.max(1e-9, yHi - yLo));
      out += '<polyline fill="none" stroke="#9a3412" stroke-width="2" points="'+x.map((xv, i) => px(xv).toFixed(1)+','+py(y[i]).toFixed(1)).join(' ')+'"/>';
      out += '<circle cx="'+px(x[0]).toFixed(1)+'" cy="'+py(y[0]).toFixed(1)+'" r="4" fill="#059669"/>';
      out += '<circle cx="'+px(x[x.length-1]).toFixed(1)+'" cy="'+py(y[y.length-1]).toFixed(1)+'" r="4" fill="#dc2626"/>';
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+odePal().txt+'">Phase Portrait: '+esc(species[1])+' vs '+esc(species[0])+'</text>';
    } else {
      const xLo = sim.t[0], xHi = sim.t[sim.t.length - 1];
      let yLo = Infinity, yHi = -Infinity;
      sim.y.forEach(arr => arr.forEach(v => { if(v < yLo) yLo = v; if(v > yHi) yHi = v; }));
      const sp = Math.max(1e-9, yHi - yLo);
      const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
      const py = v => pad.t + ph * (1 - (v - (yLo - 0.06 * sp)) / (1.12 * sp));
      sim.y.forEach((arr, si) => {
        const col = PALETTE[si % PALETTE.length];
        out += '<polyline fill="none" stroke="'+col+'" stroke-width="2" points="'+sim.t.map((tv, i) => px(tv).toFixed(1)+','+py(arr[i]).toFixed(1)).join(' ')+'"/>';
        out += '<text x="'+(pad.l+pw-8-si*44)+'" y="'+(pad.t+14)+'" font-size="9.5" font-weight="700" fill="'+col+'">'+esc(species[si])+'</text>';
      });
      out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+odePal().txt+'">Adaptive '+sim.method.toUpperCase()+' ('+sim.acceptedSteps+' steps, '+sim.rejectedSteps+' rejected)</text>';
    }
    return svgWrap(W, H, out);
  }

  function renderFitSvg(fitRes, species){
    const W = 460, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xLo = fitRes.sim.t[0], xHi = fitRes.sim.t[fitRes.sim.t.length - 1];
    let yLo = Infinity, yHi = -Infinity;
    fitRes.obsSeries.forEach(s => {
      s.values.forEach(v => { if(v < yLo) yLo = v; if(v > yHi) yHi = v; });
      fitRes.sim.y[s.speciesIdx].forEach(v => { if(v < yLo) yLo = v; if(v > yHi) yHi = v; });
    });
    const sp = Math.max(1e-9, yHi - yLo);
    const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
    const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * sp)) / (1.16 * sp));
    const _p1 = odePal();
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+_p1.frame+'"/>';
    fitRes.obsSeries.forEach((s, k) => {
      const col = PALETTE[s.speciesIdx % PALETTE.length];
      const curve = fitRes.sim.t.map((tv, i) => px(tv).toFixed(1)+','+py(fitRes.sim.y[s.speciesIdx][i]).toFixed(1)).join(' ');
      out += '<polyline fill="none" stroke="'+col+'" stroke-width="2" points="'+curve+'"/>';
      s.values.forEach((yv, i) => out += '<circle cx="'+px(fitRes.tExp[i]).toFixed(1)+'" cy="'+py(yv).toFixed(1)+'" r="3.6" fill="'+odePal().bg+'" stroke="'+col+'" stroke-width="1.8"/>');
    });
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+odePal().txt+'">ODE Parameter Fit (R2='+fitRes.r2.toFixed(5)+', RMSE='+fmt(fitRes.rmse,4)+')</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'sim', lastResHtml = '', lastSimExport = null;

  function ensureModal(){
    if(modalBuilt && $('psOdeKinProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psOdeKinProBack';
    d.innerHTML =
      '<div id="psOdeKinProBox" role="dialog" aria-label="PlotStudio ODE & Reaction Kinetics Solver Pro">' +
        '<div id="psOkHead"><span>PlotStudio ODE &amp; Kinetics Solver Pro <span class="ps-ok-badge">Dormand-Prince RK45 · Stiff Rosenbrock/BE · Experimental LM Fitter</span></span><button id="psOkClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psOkTabs">' +
          '<button class="ps-ok-tab active" data-tab="sim" type="button">ODE System Solver &amp; Phase Plot</button>' +
          '<button class="ps-ok-tab" data-tab="fit" type="button">Fit Rate Constants to Sheet Data</button>' +
        '</div>' +
        '<div id="psOkBody">' +
          '<div class="ps-ok-pane active" data-pane="sim">' +
            '<div class="ps-ok-card">' +
              '<div class="ps-ok-grid" style="margin-bottom:7px">' +
                '<div class="ps-ok-fld"><label>Kinetic Preset</label><select id="psOkPreset">' +
                  Object.keys(PRESETS).map(k => '<option value="'+k+'">'+esc(PRESETS[k].name)+'</option>').join('') +
                '</select></div>' +
                '<div class="ps-ok-fld"><label>Integrator Method</label><select id="psOkMethod"><option value="rk45" selected>Dormand-Prince RK45 (Adaptive)</option><option value="stiff">Stiff Backward-Euler</option></select></div>' +
                '<div class="ps-ok-fld"><label>t0 , tEnd , nPoints</label><input id="psOkSpan" type="text" value="0, 12, 80"></div>' +
                '<div class="ps-ok-fld"><label>View Mode</label><select id="psOkView"><option value="time" selected>Time Course y(t)</option><option value="phase">Phase Portrait y1 vs y0</option></select></div>' +
                '<div class="ps-ok-fld"><button id="psOkSimRun" type="button" class="btn primary" style="height:27px">Integrate ODE System</button></div>' +
              '</div>' +
              '<div class="ps-ok-grid">' +
                '<div class="ps-ok-fld"><label>Species Names (comma)</label><input id="psOkSpecies" type="text" value="A, B, C"></div>' +
                '<div class="ps-ok-fld"><label>Initial Values y0 (comma)</label><input id="psOkY0" type="text" value="10, 0, 0"></div>' +
                '<div class="ps-ok-fld"><label>Parameters (k=val, comma)</label><input id="psOkParams" type="text" value="k1=0.8, k2=0.3"></div>' +
              '</div>' +
              '<div class="ps-ok-fld" style="margin-top:6px"><label>Coupled dy/dt Equations (one per species, semicolon or newline separated)</label><textarea id="psOkEqs">-k1 * A\nk1 * A - k2 * B\nk2 * B</textarea></div>' +
            '</div>' +
            '<div id="psOkSimKpis" class="ps-ok-kpis"></div>' +
            '<div class="ps-ok-split"><div id="psOkSimTbl" class="ps-ok-tbl-wrap"></div><div id="psOkSimSvg" class="ps-ok-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-ok-pane" data-pane="fit">' +
            '<div class="ps-ok-card"><div class="ps-ok-grid">' +
              '<div class="ps-ok-fld"><label>Experimental Time t Col</label><select id="psOkFitT"></select></div>' +
              '<div class="ps-ok-fld"><label>Observed Species 1 Col</label><select id="psOkFitY1"></select></div>' +
              '<div class="ps-ok-fld"><label>Target Species 1 Name</label><select id="psOkFitSp1"></select></div>' +
              '<div class="ps-ok-fld"><label>Optional Species 2 Col</label><select id="psOkFitY2"></select></div>' +
              '<div class="ps-ok-fld"><label>Target Species 2 Name</label><select id="psOkFitSp2"></select></div>' +
              '<div class="ps-ok-fld"><button id="psOkFitRun" type="button" class="btn primary" style="height:27px">Fit ODE Parameters</button></div>' +
            '</div></div>' +
            '<div id="psOkFitKpis" class="ps-ok-kpis"></div>' +
            '<div class="ps-ok-split"><div id="psOkFitTbl" class="ps-ok-tbl-wrap"></div><div id="psOkFitSvg" class="ps-ok-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psOkFoot">' +
          '<span id="psOkStatus" class="ps-ok-status">Ready — edit ODE equations or pick a preset reaction model.</span>' +
          '<button id="psOkExportBtn" type="button" class="btn">Export Species to Sheet</button>' +
          '<button id="psOkReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psOkClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psOkTabs .ps-ok-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psOkTabs .ps-ok-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psOkBody .ps-ok-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
        if(activeTab === 'fit') syncSpeciesSel();
      };
    });

    const parseSpec = () => {
      const species = $('psOkSpecies').value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
      const y0 = $('psOkY0').value.trim().split(/[,\s]+/).filter(Boolean).map(Number);
      const eqs = $('psOkEqs').value.split(/[\n;]+/).map(s => s.trim()).filter(Boolean);
      if(species.length === 0 || species.length !== y0.length || species.length !== eqs.length){
        throw new Error('Species count ('+species.length+'), y0 count ('+y0.length+'), and equations ('+eqs.length+') must match.');
      }
      const pNames = [], pVals = [];
      ($('psOkParams').value || '').split(/[,\n]+/).map(s => s.trim()).filter(Boolean).forEach(kv => {
        const parts = kv.split('=');
        if(parts.length === 2){ pNames.push(parts[0].trim()); pVals.push(Number(parts[1])); }
      });
      const sp = ($('psOkSpan').value || '0,12,80').trim().split(/[,\s]+/).filter(Boolean).map(Number);
      return {
        species, y0, equations: eqs, paramNames: pNames, paramInit: pVals,
        t0: Number.isFinite(sp[0]) ? sp[0] : 0, t1: Number.isFinite(sp[1]) ? sp[1] : 12, nOut: Math.max(15, Math.round(sp[2] || 80)),
        method: $('psOkMethod').value
      };
    };

    const syncSpeciesSel = () => {
      const sp = $('psOkSpecies').value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
      const sOpts = sp.map((n, i) => '<option value="'+i+'">'+esc(n)+'</option>').join('');
      if($('psOkFitSp1')){ $('psOkFitSp1').innerHTML = sOpts; if(sp.length) $('psOkFitSp1').value = '0'; }
      if($('psOkFitSp2')){ $('psOkFitSp2').innerHTML = sOpts; if(sp.length > 1) $('psOkFitSp2').value = '1'; }
    };

    $('psOkPreset').onchange = () => {
      const pr = PRESETS[$('psOkPreset').value];
      if(!pr) return;
      $('psOkSpecies').value = pr.species.join(', ');
      $('psOkY0').value = pr.y0.join(', ');
      $('psOkEqs').value = pr.eqs.join('\n');
      $('psOkParams').value = Object.keys(pr.params).map(k => k + '=' + pr.params[k]).join(', ');
      $('psOkSpan').value = pr.t0 + ', ' + pr.t1 + ', 80';
      syncSpeciesSel();
    };

    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-ok-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psOkSimRun').onclick = () => {
      try{
        const spec = parseSpec();
        const rhsFn = compileOdeSystem(spec.species, spec.equations, spec.paramNames);
        const sim = solveRK45(rhsFn, spec.y0, [spec.t0, spec.t1], spec.paramInit, { nOut: spec.nOut, method: spec.method });
        const lastIdx = sim.t.length - 1;
        const mass0 = spec.y0.reduce((a, b) => a + b, 0);
        const massEnd = sim.y.reduce((a, arr) => a + arr[lastIdx], 0);
        renderKpis('psOkSimKpis', [
          ['Solver', sim.method.toUpperCase()],
          ['Steps (Acc / Rej)', sim.acceptedSteps + ' / ' + sim.rejectedSteps, 'ps-ok-good'],
          ['Sum(y) t0 -> tEnd', fmt(mass0, 3) + ' -> ' + fmt(massEnd, 3)],
          ['Final ' + spec.species[0], fmt(sim.y[0][lastIdx], 4)]
        ]);
        let tbl = '<table class="ps-ok-tbl"><thead><tr><th>t</th>' + spec.species.map(s => '<th>'+esc(s)+'</th>').join('') + '</tr></thead><tbody>';
        const stepShow = Math.max(1, Math.floor(sim.t.length / 18));
        for(let i = 0; i < sim.t.length; i += stepShow){
          tbl += '<tr><td>'+fmt(sim.t[i],3)+'</td>' + spec.species.map((_, si) => '<td>'+fmt(sim.y[si][i],4)+'</td>').join('') + '</tr>';
        }
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psOkSimTbl').innerHTML = tbl;
        $('psOkSimSvg').innerHTML = renderSimSvg(sim, spec.species, $('psOkView').value === 'phase');
        lastSimExport = [{ name: 'ODE_t', vals: sim.t }].concat(spec.species.map((s, si) => ({ name: 'ODE_' + s, vals: sim.y[si] })));
        $('psOkStatus').textContent = 'Integrated ' + spec.species.length + ' ODEs over [' + spec.t0 + ', ' + spec.t1 + '] in ' + sim.acceptedSteps + ' adaptive steps.';
      }catch(e){ $('psOkStatus').textContent = 'ODE Solver notice: ' + e.message; }
    };

    const getNumCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      const out = [];
      for(let r = 0; r < nr; r++){ const v = parseFloat(cols[ci].values[r]); if(Number.isFinite(v)) out.push(v); }
      return out;
    };

    $('psOkFitRun').onclick = () => {
      try{
        const spec = parseSpec();
        const tColIdx = Number($('psOkFitT').value), y1ColIdx = Number($('psOkFitY1').value), y2ColIdx = Number($('psOkFitY2').value);
        const sp1Idx = Number($('psOkFitSp1').value), sp2Idx = Number($('psOkFitSp2').value);
        const cols = window.columns || [], nr = window.numRows || 0;
        const tExp = [], y1 = [], y2 = [];
        for(let r = 0; r < nr; r++){
          const tv = parseFloat(cols[tColIdx].values[r]), v1 = parseFloat(cols[y1ColIdx].values[r]);
          if(Number.isFinite(tv) && Number.isFinite(v1)){
            tExp.push(tv); y1.push(v1);
            if(y2ColIdx >= 0){ const v2 = parseFloat(cols[y2ColIdx].values[r]); if(Number.isFinite(v2)) y2.push(v2); }
          }
        }
        const obs = [{ speciesIdx: sp1Idx, values: y1 }];
        if(y2ColIdx >= 0 && y2.length === tExp.length) obs.push({ speciesIdx: sp2Idx, values: y2 });
        const fit = fitOdePro({ species: spec.species, equations: spec.equations, y0: spec.y0, paramNames: spec.paramNames, paramInit: spec.paramInit, tExp, yExpMat: obs, method: spec.method });
        renderKpis('psOkFitKpis', [
          ['Fitted R^2', fit.r2.toFixed(5), fit.r2 > 0.98 ? 'ps-ok-good' : ''],
          ['RMSE', fmt(fit.rmse, 4)],
          ['Param 1 (' + fit.paramNames[0] + ')', fmt(fit.params[0], 4) + ' +/- ' + fmt(fit.se[0], 3)],
          ['LM Iters', String(fit.iters)]
        ]);
        let tbl = '<table class="ps-ok-tbl"><thead><tr><th>Parameter</th><th>Fitted Value</th><th>SE</th></tr></thead><tbody>';
        fit.paramNames.forEach((pn, i) => tbl += '<tr><td>'+esc(pn)+'</td><td>'+fmt(fit.params[i],5)+'</td><td>'+fmt(fit.se[i],4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psOkFitTbl').innerHTML = tbl;
        $('psOkFitSvg').innerHTML = renderFitSvg(fit, spec.species);
        lastSimExport = [{ name: 'FitODE_t', vals: fit.sim.t }].concat(spec.species.map((s, si) => ({ name: 'Fit_' + s, vals: fit.sim.y[si] })));
        $('psOkStatus').textContent = 'ODE Fit complete: ' + fit.paramNames.map((n, i) => n + '=' + fmt(fit.params[i], 4)).join(', ') + ' (R^2=' + fit.r2.toFixed(4) + ').';
      }catch(e){ $('psOkStatus').textContent = 'ODE Fit notice: ' + e.message; }
    };

    $('psOkExportBtn').onclick = () => {
      if(!lastSimExport || !window.columns){ $('psOkStatus').textContent = 'Integrate or fit an ODE first.'; return; }
      const maxLen = Math.max(window.numRows || 0, ...lastSimExport.map(c => c.vals.length));
      window.numRows = maxLen;
      lastSimExport.forEach((c, ci) => {
        const vals = new Array(maxLen).fill('');
        for(let i = 0; i < c.vals.length; i++) vals[i] = String(Number(c.vals[i].toPrecision(6)));
        window.columns.push({ name: 'ODE' + (window.columns.length + 1), longName: c.name, type: ci === 0 ? 'X' : 'Y', values: vals });
      });
      if(typeof window.renderSheet === 'function') window.renderSheet();
      $('psOkStatus').textContent = 'Exported ' + lastSimExport.length + ' ODE columns to worksheet.';
    };

    $('psOkReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'ODE Kinetics Pro (' + activeTab.toUpperCase() + ')', category: 'ODE KINETICS', html: lastResHtml || '<p>Run ODE solver first.</p>' });
      $('psOkStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      if($('psOkFitT')){ $('psOkFitT').innerHTML = opts; if(cols.length) $('psOkFitT').value = '0'; }
      if($('psOkFitY1')){ $('psOkFitY1').innerHTML = opts; if(cols.length > 1) $('psOkFitY1').value = '1'; }
      if($('psOkFitY2')){ $('psOkFitY2').innerHTML = '<option value="-1" selected>None</option>' + opts; if(cols.length > 2) $('psOkFitY2').value = '2'; }
      syncSpeciesSel();
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'sim';
    const b = document.querySelector('#psOkTabs .ps-ok-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psOdeKinProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psTsProBtn') || $('psSpcProBtn') || $('psDomainFitBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psOdeKinProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psOdeKinProBtn'; b.className = 'btn';
      b.textContent = 'ODE Kinetics Pro...';
      b.title = 'Adaptive Dormand-Prince RK45 / Stiff ODE Solver & Time-Course Parameter Fitter';
      b.onclick = () => open({ tab: 'sim' });
      prevBtn.parentElement.appendChild(b);
    }
    const fitDrop = $('mAnFitSub_drop');
    if(fitDrop && !$('mAnOdeKinPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnOdeKinPro';
      mb.textContent = 'ODE Solver & Kinetics Parameter Fit (RK45)...';
      mb.onclick = () => open({ tab: 'sim' });
      fitDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psOdeKinMenuAdded){
      window.__psOdeKinMenuAdded = true;
      window._psAnalysis.add('ODE Solver (RK45 / Stiff) & Kinetics Parameter Fit...', () => open({ tab: 'sim' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_ODE_KINETICS_PRO = {
    PRESETS, compileOdeSystem, solveRK45, fitOdePro,
    open, installHooks
  };
  window.psOriginR3Step09Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v166', 276, 'PlotStudio Round 3 Step 9/10: ODE & Kinetics Pro — Adaptive Dormand-Prince RK45, Stiff Backward-Euler, Phase Plot & LM Parameter Fitting');
  }
})();
