/* ===== PlotStudio Round 4 Step 6/10: Optimization, Linear Programming & Pareto Pro (PS_OPT_SOLVER_PRO) ===== */
(function(){
  if(window.PS_OPT_SOLVER_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- Safe Objective Expression Parser (no eval) ---- */
  function compileScalarExpr(exprStr, varNames){
    const tok = [];
    let i = 0;
    const s = String(exprStr || '0');
    while(i < s.length){
      const ch = s[i];
      if(/\s/.test(ch)){ i++; continue; }
      if(/[0-9.]/.test(ch)){
        let j = i; while(j < s.length && /[0-9.]/.test(s[j])) j++;
        if(j < s.length && (s[j] === 'e' || s[j] === 'E')){
          let k = j + 1; if(k < s.length && (s[k] === '+' || s[k] === '-')) k++;
          if(k < s.length && /[0-9]/.test(s[k])){ j = k; while(j < s.length && /[0-9]/.test(s[j])) j++; }
        }
        tok.push({ t: 'num', v: parseFloat(s.slice(i, j)) }); i = j; continue;
      }
      if(/[A-Za-z_]/.test(ch)){
        let j = i; while(j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        tok.push({ t: 'id', v: s.slice(i, j) }); i = j; continue;
      }
      if('+-*/^(),'.includes(ch)){ tok.push({ t: 'op', v: ch }); i++; continue; }
      throw new Error('Unexpected character in objective expression: ' + ch);
    }
    const fns = { exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, pow: Math.pow, min: Math.min, max: Math.max };
    const vMap = new Map(varNames.map((n, idx) => [n, idx]));
    let pos = 0;
    const peek = () => tok[pos] || null, eat = () => tok[pos++];
    function pExpr(){
      let n = pTerm();
      while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')){
        const op = eat().v, r = pTerm(), l = n;
        n = op === '+' ? x => l(x) + r(x) : x => l(x) - r(x);
      }
      return n;
    }
    function pTerm(){
      let n = pPow();
      while(peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')){
        const op = eat().v, r = pPow(), l = n;
        n = op === '*' ? x => l(x) * r(x) : x => l(x) / r(x);
      }
      return n;
    }
    function pPow(){
      let n = pUn();
      if(peek() && peek().t === 'op' && peek().v === '^'){
        eat(); const r = pPow(), l = n;
        return x => Math.pow(l(x), r(x));
      }
      return n;
    }
    function pUn(){
      if(peek() && peek().t === 'op' && peek().v === '-'){ eat(); const u = pUn(); return x => -u(x); }
      if(peek() && peek().t === 'op' && peek().v === '+'){ eat(); return pUn(); }
      return pPrim();
    }
    function pPrim(){
      const tk = peek(); if(!tk) throw new Error('Incomplete objective formula.');
      if(tk.t === 'num'){ eat(); const val = tk.v; return () => val; }
      if(tk.t === 'op' && tk.v === '('){
        eat(); const e = pExpr();
        if(!peek() || peek().v !== ')') throw new Error('Unmatched "("');
        eat(); return e;
      }
      if(tk.t === 'id'){
        eat(); const name = tk.v;
        if(peek() && peek().t === 'op' && peek().v === '('){
          eat(); const args = [];
          if(!peek() || peek().v !== ')'){ args.push(pExpr()); while(peek() && peek().t === 'op' && peek().v === ','){ eat(); args.push(pExpr()); } }
          if(!peek() || peek().v !== ')') throw new Error('Missing ")" for ' + name);
          eat(); const fn = fns[name]; if(!fn) throw new Error('Unknown function: ' + name);
          return x => fn.apply(null, args.map(a => a(x)));
        }
        if(name === 'pi' || name === 'PI') return () => Math.PI;
        if(vMap.has(name)){ const idx = vMap.get(name); return x => x[idx]; }
        throw new Error('Undefined variable "' + name + '" (use x1, x2, ...)');
      }
      throw new Error('Syntax error in objective formula.');
    }
    return pExpr();
  }

  /* ---- 1. TWO-PHASE REVISED/TABLEAU SIMPLEX LINEAR PROGRAMMING ---- */
  function solveLinearProgramPro(spec){
    // spec: { sense: 'max'|'min', c: [...], constraints: [{ a: [...], op: '<='|'='|'>=', b: num }] }
    const nVars = spec.c.length;
    const senseMult = spec.sense === 'min' ? -1 : 1; // convert min c'x -> max (-c')x
    const cObj = spec.c.map(v => v * senseMult);
    const cons = (spec.constraints || []).map(cn => {
      let a = cn.a.slice(), b = Number(cn.b), op = cn.op || '<=';
      if(b < 0){ a = a.map(v => -v); b = -b; op = op === '<=' ? '>=' : (op === '>=' ? '<=' : '='); }
      return { a, op, b };
    });
    const m = cons.length;
    if(!m) throw new Error('LP needs at least 1 constraint.');

    // Build tableau columns: x_0..x_{n-1}, slacks/surpluses, artificials, RHS
    let nSlack = 0, nArt = 0;
    const rowSlack = [], rowArt = [];
    cons.forEach(cn => {
      if(cn.op === '<='){ rowSlack.push({ idx: nVars + nSlack++, sign: 1 }); rowArt.push(-1); }
      else if(cn.op === '>='){ rowSlack.push({ idx: nVars + nSlack++, sign: -1 }); rowArt.push(nArt++); }
      else { rowSlack.push(null); rowArt.push(nArt++); }
    });
    const artOffset = nVars + nSlack;
    const totalCols = nVars + nSlack + nArt;
    const T = Array.from({ length: m + 1 }, () => new Array(totalCols + 1).fill(0));
    const basis = new Array(m).fill(-1);

    for(let i = 0; i < m; i++){
      for(let j = 0; j < nVars; j++) T[i][j] = cons[i].a[j];
      if(rowSlack[i]) T[i][rowSlack[i].idx] = rowSlack[i].sign;
      if(rowArt[i] >= 0){
        const ac = artOffset + rowArt[i];
        T[i][ac] = 1;
        basis[i] = ac;
      } else {
        basis[i] = rowSlack[i].idx;
      }
      T[i][totalCols] = cons[i].b;
    }

    const pivot = (pivR, pivC, activeCols) => {
      const pv = T[pivR][pivC];
      for(let j = 0; j <= totalCols; j++) T[pivR][j] /= pv;
      for(let r = 0; r <= m; r++){
        if(r === pivR) continue;
        const fac = T[r][pivC];
        if(Math.abs(fac) < 1e-15) continue;
        for(let j = 0; j <= totalCols; j++) T[r][j] -= fac * T[pivR][j];
      }
      basis[pivR] = pivC;
    };

    const runSimplex = (numDecisionCols) => {
      for(let it = 0; it < 500; it++){
        // Bland's rule: smallest index with strictly negative reduced cost in objective row (maximizing)
        let pivC = -1;
        for(let j = 0; j < numDecisionCols; j++){
          if(T[m][j] < -1e-9){ pivC = j; break; }
        }
        if(pivC < 0) return 'OPTIMAL';
        let pivR = -1, minRatio = Infinity;
        for(let i = 0; i < m; i++){
          if(T[i][pivC] > 1e-9){
            const ratio = T[i][totalCols] / T[i][pivC];
            if(ratio < minRatio - 1e-11 || (Math.abs(ratio - minRatio) <= 1e-11 && basis[i] < basis[pivR])){
              minRatio = ratio; pivR = i;
            }
          }
        }
        if(pivR < 0) return 'UNBOUNDED';
        pivot(pivR, pivC, numDecisionCols);
      }
      return 'MAX_ITER';
    };

    // Phase I if artificial variables exist: maximize (- sum a_i) -> obj row has +1 at art cols, then subtract basic art rows
    if(nArt > 0){
      for(let j = 0; j < nArt; j++) T[m][artOffset + j] = 1;
      for(let i = 0; i < m; i++){
        if(basis[i] >= artOffset){
          for(let j = 0; j <= totalCols; j++) T[m][j] -= T[i][j];
        }
      }
      const p1St = runSimplex(totalCols); if(p1St === 'MAX_ITER') return { status: 'MAX_ITER', sense: spec.sense || 'max', objective: NaN, x: new Array(nVars).fill(NaN), slacks: [] };
      if(Math.abs(T[m][totalCols]) > 1e-6){
        return { status: 'INFEASIBLE', objective: NaN, x: new Array(nVars).fill(NaN), slacks: [] };
      }
      // Pivot out any remaining degenerate zero-valued artificial variable from basis
      for(let i = 0; i < m; i++){
        if(basis[i] >= artOffset){
          for(let j = 0; j < artOffset; j++){
            if(Math.abs(T[i][j]) > 1e-9){ pivot(i, j, artOffset); break; }
          }
        }
      }
    }

    // Phase II: set true objective row (-c_j) and eliminate basic variables
    for(let j = 0; j <= totalCols; j++) T[m][j] = 0;
    for(let j = 0; j < nVars; j++) T[m][j] = -cObj[j];
    for(let i = 0; i < m; i++){
      const bv = basis[i];
      if(bv < artOffset && Math.abs(T[m][bv]) > 1e-12){
        const fac = T[m][bv];
        for(let j = 0; j <= totalCols; j++) T[m][j] -= fac * T[i][j];
      }
    }
    const st = runSimplex(artOffset);
    if(st === 'UNBOUNDED') return { status: 'UNBOUNDED', objective: spec.sense === 'min' ? -Infinity : Infinity, x: new Array(nVars).fill(NaN), slacks: [] }; if(st === 'MAX_ITER') return { status: 'MAX_ITER', sense: spec.sense || 'max', objective: NaN, x: new Array(nVars).fill(NaN), slacks: [] };

    const x = new Array(nVars).fill(0);
    const slacks = new Array(m).fill(0);
    for(let i = 0; i < m; i++){
      const bv = basis[i];
      if(bv >= 0 && bv < nVars) x[bv] = T[i][totalCols];
      else if(bv >= nVars && bv < artOffset){
        const ci = rowSlack.findIndex(rs => rs && rs.idx === bv);
        if(ci >= 0) slacks[ci] = T[i][totalCols];
      }
    }
    const shadowPrices = rowSlack.map(rs => rs ? T[m][rs.idx] * rs.sign * senseMult : 0);
    const objVal = T[m][totalCols] * senseMult;
    return { status: 'OPTIMAL', sense: spec.sense || 'max', objective: objVal, x, slacks, shadowPrices };
  }

  /* ---- 2. BOUNDED NELDER-MEAD DERIVATIVE-FREE OPTIMIZER ---- */
  function nelderMeadPro(exprOrFn, x0, opts){
    opts = opts || {};
    const d = x0.length;
    const names = opts.varNames || Array.from({ length: d }, (_, i) => 'x' + (i + 1));
    const fnRaw = typeof exprOrFn === 'function' ? exprOrFn : compileScalarExpr(exprOrFn, names);
    const lb = Array.isArray(opts.lb) ? opts.lb : new Array(d).fill(-Infinity);
    const ub = Array.isArray(opts.ub) ? opts.ub : new Array(d).fill(Infinity);
    const clamp = x => x.map((v, j) => Math.max(lb[j], Math.min(ub[j], v)));
    const evalF = x => { const xc = clamp(x); const val = fnRaw(xc); return Number.isFinite(val) ? val : 1e200; };
    const maxIter = Math.max(40, Number(opts.maxIter) || 500), tol = opts.tol || 1e-8;

    let simplex = [clamp(x0)];
    for(let j = 0; j < d; j++){
      const v = simplex[0].slice();
      v[j] += Math.abs(v[j]) > 1e-4 ? 0.1 * Math.abs(v[j]) : 0.25;
      simplex.push(clamp(v));
    }
    let vals = simplex.map(evalF);
    const historyF = [];

    for(let it = 0; it < maxIter; it++){
      const order = simplex.map((_, i) => i).sort((a, b) => vals[a] - vals[b]);
      simplex = order.map(i => simplex[i]);
      vals = order.map(i => vals[i]);
      if(it % 4 === 0) historyF.push({ iter: it, f: vals[0] });
      const spread = (typeof __psMax==='function'?__psMax(vals):Math.max.apply(null,vals)) - vals[0];
      if(it > 10 && spread < tol){
        const maxDist = (a => typeof __psMax==='function'?__psMax(a):Math.max.apply(null,a))(simplex.slice(1).map(v => Math.hypot.apply(null, v.map((c, j) => c - simplex[0][j]))));
        if(maxDist < tol) break;
      }

      const cent = new Array(d).fill(0);
      for(let i = 0; i < d; i++) for(let j = 0; j < d; j++) cent[j] += simplex[i][j] / d;
      const worst = simplex[d];
      const xr = clamp(cent.map((c, j) => c + (c - worst[j])));
      const fr = evalF(xr);

      if(fr >= vals[0] && fr < vals[d - 1]){
        simplex[d] = xr; vals[d] = fr;
      } else if(fr < vals[0]){
        const xe = clamp(cent.map((c, j) => c + 2 * (xr[j] - c)));
        const fe = evalF(xe);
        if(fe < fr){ simplex[d] = xe; vals[d] = fe; }
        else { simplex[d] = xr; vals[d] = fr; }
      } else {
        const xc = clamp(cent.map((c, j) => c + 0.5 * (fr < vals[d] ? (xr[j] - c) : (worst[j] - c))));
        const fc = evalF(xc);
        if(fc < Math.min(fr, vals[d])){
          simplex[d] = xc; vals[d] = fc;
        } else {
          for(let i = 1; i <= d; i++){
            simplex[i] = clamp(simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j])));
            vals[i] = evalF(simplex[i]);
          }
        }
      }
    }
    historyF.push({ iter: historyF.length * 4, f: vals[0] });
    return { xOpt: simplex[0], fOpt: vals[0], varNames: names, historyF };
  }

  /* ---- 3. NON-DOMINATED PARETO FRONTIER & UTOPIA RANKER ---- */
  function paretoFrontierPro(colsData, goals, names){
    // colsData: array of arrays [obj0Vals, obj1Vals, ...], goals: ['min'|'max', ...]
    const m = colsData.length;
    const n = colsData[0] ? colsData[0].length : 0;
    if(m < 2 || n < 2) throw new Error('Pareto analysis needs at least 2 objectives and 2 rows.');
    const pts = [];
    for(let r = 0; r < n; r++){
      const vals = colsData.map(c => { const s = String(c[r] ?? '').trim(); return s === '' ? NaN : Number(s); });
      if(vals.every(Number.isFinite)) pts.push({ row: r, vals, rank: 0, utopiaDist: 0 });
    }
    const dominates = (a, b) => {
      let betterInAny = false;
      for(let j = 0; j < m; j++){
        const va = a.vals[j], vb = b.vals[j];
        if(goals[j] === 'max'){ if(va < vb) return false; if(va > vb) betterInAny = true; }
        else { if(va > vb) return false; if(va < vb) betterInAny = true; }
      }
      return betterInAny;
    };

    const remaining = pts.slice();
    let curRank = 1;
    while(remaining.length){
      const front = remaining.filter(p => !remaining.some(q => q !== p && dominates(q, p)));
      front.forEach(p => p.rank = curRank);
      for(let i = remaining.length - 1; i >= 0; i--) if(remaining[i].rank === curRank) remaining.splice(i, 1);
      curRank++;
    }

    // Utopia distance in min-max normalized space
    const mins = [], maxs = [];
    for(let j = 0; j < m; j++){ const arr = pts.map(p => p.vals[j]); mins.push(typeof __psMin==='function'?__psMin(arr):Math.min.apply(null,arr)); maxs.push(typeof __psMax==='function'?__psMax(arr):Math.max.apply(null,arr)); }
    pts.forEach(p => {
      let d2 = 0;
      for(let j = 0; j < m; j++){
        const sp = Math.max(1e-12, maxs[j] - mins[j]);
        const target = goals[j] === 'max' ? maxs[j] : mins[j];
        d2 += Math.pow((p.vals[j] - target) / sp, 2);
      }
      p.utopiaDist = Math.sqrt(d2 / m);
    });
    const paretoFront = pts.filter(p => p.rank === 1).sort((a, b) => a.vals[0] - b.vals[0]);
    const bestUtopia = paretoFront.slice().sort((a, b) => a.utopiaDist - b.utopiaDist)[0];
    return { n: pts.length, m, names, goals, pts, paretoFront, bestUtopia };
  }

  /* ---- SVG Renderers ---- */
  function osPal(){
    const dk = typeof document !== 'undefined' && (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark');
    return dk
      ? { bg: '#181e27', ink: '#e2e8f0', frame: '#475569', nm: '#c084fc', muted: '#64748b', pareto: '#f87171', ok: '#34d399' }
      : { bg: '#ffffff', ink: '#334155', frame: '#334155', nm: '#7e22ce', muted: '#94a3b8', pareto: '#dc2626', ok: '#059669' };
  }
  function svgWrap(w, h, inner){
    const p = osPal();
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+p.bg+'"/>'+inner+'</svg>';
  }

  function renderNmSvg(nm){
    const p = osPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const fs = nm.historyF.map(h => h.f), yLo = __psMin(fs), yHi = __psMax(fs), sp = Math.max(1e-9, yHi - yLo);
    const px = i => pad.l + (i / Math.max(1, nm.historyF.length - 1)) * pw;
    const py = f => pad.t + ph * (1 - (f - (yLo - 0.08 * sp)) / (1.16 * sp));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+p.frame+'"/>';
    out += '<polyline fill="none" stroke="'+p.nm+'" stroke-width="2" points="'+nm.historyF.map((h, i) => px(i).toFixed(1)+','+py(h.f).toFixed(1)).join(' ')+'"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+p.ink+'">Nelder-Mead Convergence (min f = '+fmt(nm.fOpt,4)+')</text>';
    return svgWrap(W, H, out);
  }

  function renderParetoSvg(pr){
    const op = osPal(), W = 450, H = 250, pad = { l: 48, r: 16, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const xs = pr.pts.map(p => p.vals[0]), ys = pr.pts.map(p => p.vals[1]);
    const xLo = __psMin(xs), xHi = __psMax(xs), yLo = __psMin(ys), yHi = __psMax(ys);
    const spX = Math.max(1e-9, xHi - xLo), spY = Math.max(1e-9, yHi - yLo);
    const px = v => pad.l + ((v - (xLo - 0.08 * spX)) / (1.16 * spX)) * pw;
    const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * spY)) / (1.16 * spY));
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+op.frame+'"/>';
    pr.pts.forEach(p => { if(p.rank > 1) out += '<circle cx="'+px(p.vals[0]).toFixed(1)+'" cy="'+py(p.vals[1]).toFixed(1)+'" r="3.4" fill="'+op.muted+'"/>'; });
    if(pr.paretoFront.length > 1){
      out += '<polyline fill="none" stroke="'+op.pareto+'" stroke-width="2" points="'+pr.paretoFront.map(p=>px(p.vals[0]).toFixed(1)+','+py(p.vals[1]).toFixed(1)).join(' ')+'"/>';
    }
    pr.paretoFront.forEach(p => out += '<circle cx="'+px(p.vals[0]).toFixed(1)+'" cy="'+py(p.vals[1]).toFixed(1)+'" r="4.5" fill="'+op.pareto+'"/>');
    if(pr.bestUtopia) out += '<circle cx="'+px(pr.bestUtopia.vals[0]).toFixed(1)+'" cy="'+py(pr.bestUtopia.vals[1]).toFixed(1)+'" r="6" fill="none" stroke="'+op.ok+'" stroke-width="2"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+op.ink+'">Pareto Frontier ('+pr.paretoFront.length+' Non-Dominated, Green=Utopia Best)</text>';
    return svgWrap(W, H, out);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'lp', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psOptSolverBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psOptSolverBack';
    d.innerHTML =
      '<div id="psOptSolverBox" role="dialog" aria-label="PlotStudio Optimization, Linear Programming & Pareto Pro">' +
        '<div id="psOsHead"><span>PlotStudio Optimization &amp; Mathematical Solver Pro <span class="ps-os-badge">Two-Phase LP Simplex · Bounded Nelder-Mead · Multi-Objective Pareto</span></span><button id="psOsClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psOsTabs">' +
          '<button class="ps-os-tab active" data-tab="lp" type="button">Linear Programming (Simplex)</button>' +
          '<button class="ps-os-tab" data-tab="nm" type="button">Nonlinear Nelder-Mead</button>' +
          '<button class="ps-os-tab" data-tab="pareto" type="button">Pareto Frontier &amp; Utopia</button>' +
        '</div>' +
        '<div id="psOsBody">' +
          '<div class="ps-os-pane active" data-pane="lp">' +
            '<div class="ps-os-card">' +
              '<div class="ps-os-grid" style="margin-bottom:7px">' +
                '<div class="ps-os-fld"><label>Sense</label><select id="psOsLpSense"><option value="max" selected>Maximize c^T x</option><option value="min">Minimize c^T x</option></select></div>' +
                '<div class="ps-os-fld"><label>Objective Coeffs c (comma)</label><input id="psOsLpC" type="text" value="40, 30"></div>' +
                '<div class="ps-os-fld"><button id="psOsLpRun" type="button" class="btn primary" style="height:27px">Solve LP Simplex</button></div>' +
              '</div>' +
              '<div class="ps-os-fld"><label>Constraints (one per line: c1,c2 &lt;= b | = b | &gt;= b)</label><textarea id="psOsLpCons">1, 1 <= 12\n2, 1 <= 16</textarea></div>' +
            '</div>' +
            '<div id="psOsLpKpis" class="ps-os-kpis"></div>' +
            '<div id="psOsLpTbl" class="ps-os-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-os-pane" data-pane="nm">' +
            '<div class="ps-os-card">' +
              '<div class="ps-os-grid" style="margin-bottom:7px">' +
                '<div class="ps-os-fld"><label>Objective f(x1, x2, ...) to Minimize</label><input id="psOsNmExpr" type="text" value="pow(1 - x1, 2) + 100 * pow(x2 - x1*x1, 2)"></div>' +
                '<div class="ps-os-fld"><label>Start x0 (comma)</label><input id="psOsNmX0" type="text" value="-1.2, 1.0"></div>' +
                '<div class="ps-os-fld"><label>Lower / Upper (opt)</label><input id="psOsNmBnd" type="text" placeholder="e.g. -5,-5 ; 5,5"></div>' +
                '<div class="ps-os-fld"><button id="psOsNmRun" type="button" class="btn primary" style="height:27px">Minimize Function</button></div>' +
              '</div>' +
            '</div>' +
            '<div id="psOsNmKpis" class="ps-os-kpis"></div>' +
            '<div class="ps-os-split"><div id="psOsNmTbl" class="ps-os-tbl-wrap"></div><div id="psOsNmSvg" class="ps-os-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-os-pane" data-pane="pareto">' +
            '<div class="ps-os-card"><div class="ps-os-grid">' +
              '<div class="ps-os-fld"><label>Objective 1 Col</label><select id="psOsPaC1"></select></div>' +
              '<div class="ps-os-fld"><label>Goal 1</label><select id="psOsPaG1"><option value="min" selected>Minimize</option><option value="max">Maximize</option></select></div>' +
              '<div class="ps-os-fld"><label>Objective 2 Col</label><select id="psOsPaC2"></select></div>' +
              '<div class="ps-os-fld"><label>Goal 2</label><select id="psOsPaG2"><option value="min" selected>Minimize</option><option value="max">Maximize</option></select></div>' +
              '<div class="ps-os-fld"><button id="psOsPaRun" type="button" class="btn primary" style="height:27px">Extract Pareto Front</button></div>' +
            '</div></div>' +
            '<div id="psOsPaKpis" class="ps-os-kpis"></div>' +
            '<div class="ps-os-split"><div id="psOsPaTbl" class="ps-os-tbl-wrap"></div><div id="psOsPaSvg" class="ps-os-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psOsFoot">' +
          '<span id="psOsStatus" class="ps-os-status">Ready — solve LP programs, custom expressions, or extract worksheet Pareto fronts.</span>' +
          '<button id="psOsReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psOsClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psOsTabs .ps-os-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psOsTabs .ps-os-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psOsBody .ps-os-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-os-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psOsLpRun').onclick = () => {
      try{
        const c = ($('psOsLpC').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite); if(!c.length) throw new Error('Enter objective coefficients c.');
        const cons = ($('psOsLpCons').value || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(line => {
          const m = line.match(/^(.*?)(<=|>=|=)(.*)$/);
          if(!m) throw new Error('Constraint must use <=, >=, or = : ' + line);
          return { a: m[1].trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite), op: m[2], b: parseFloat(m[3]) };
        });
        if(!cons.length) throw new Error('Enter at least one linear constraint.'); const res = solveLinearProgramPro({ sense: $('psOsLpSense').value, c, constraints: cons });
        renderKpis('psOsLpKpis', [
          ['LP Status', res.status, res.status === 'OPTIMAL' ? 'ps-os-ok' : 'ps-os-warn'],
          ['Optimal z*', fmt(res.objective, 5)],
          ['Solution x*', res.x.map(v => fmt(v, 3)).join(', ')]
        ]);
        let tbl = '<table class="ps-os-tbl"><thead><tr><th>Variable / Constraint</th><th>Optimal Value</th><th>Dual / Slack</th></tr></thead><tbody>';
        res.x.forEach((v, i) => tbl += '<tr><td>x'+(i+1)+'</td><td>'+fmt(v,4)+'</td><td>Decision</td></tr>');
        res.slacks.forEach((s, i) => tbl += '<tr><td>Constraint #'+(i+1)+'</td><td>Slack '+fmt(s,4)+'</td><td>Shadow '+fmt(res.shadowPrices[i],4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psOsLpTbl').innerHTML = tbl;
        $('psOsStatus').textContent = 'Simplex ' + res.status + ': z* = ' + fmt(res.objective, 4);
      }catch(e){ $('psOsStatus').textContent = 'LP notice: ' + e.message; }
    };

    $('psOsNmRun').onclick = () => {
      try{
        const x0 = ($('psOsNmX0').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        if(!x0.length) throw new Error('Enter comma-separated initial values x0.');
        let lb, ub;
        const bTxt = ($('psOsNmBnd').value || '').trim();
        if(bTxt.includes(';')){
          const [lS, uS] = bTxt.split(';');
          const splitB = (s, def) => (s.includes(',') ? s.split(',') : s.trim().split(/\s+/)).map(t => { const q = t.trim(); if(!q || /^(-?inf|none|null)$/i.test(q)) return def; const v = Number(q); return Number.isFinite(v) ? v : def; }); lb = splitB(lS, -Infinity); ub = splitB(uS, Infinity); while(lb.length < x0.length) lb.push(-Infinity); while(ub.length < x0.length) ub.push(Infinity);
        }
        const nm = nelderMeadPro($('psOsNmExpr').value, x0, { lb, ub });
        renderKpis('psOsNmKpis', [
          ['Minimum f(x*)', fmt(nm.fOpt, 6), 'ps-os-ok'],
          ['Optimal x*', nm.xOpt.map(v => fmt(v, 4)).join(', ')]
        ]);
        let tbl = '<table class="ps-os-tbl"><thead><tr><th>Variable</th><th>Optimal Value</th></tr></thead><tbody>';
        nm.xOpt.forEach((v, i) => tbl += '<tr><td>'+esc(nm.varNames[i])+'</td><td>'+fmt(v,5)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psOsNmTbl').innerHTML = tbl;
        $('psOsNmSvg').innerHTML = renderNmSvg(nm);
        $('psOsStatus').textContent = 'Nelder-Mead complete: f(x*) = ' + fmt(nm.fOpt, 5);
      }catch(e){ $('psOsStatus').textContent = 'Nelder-Mead notice: ' + e.message; }
    };

    $('psOsPaRun').onclick = () => {
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const c1 = Number($('psOsPaC1').value), c2 = Number($('psOsPaC2').value); if(!cols[c1] || !cols[c2] || c1 === c2) throw new Error('Select two distinct numeric columns.'); if(nr < 2) throw new Error('Pareto frontier requires at least 2 rows.');
        const toNum = v => { const s = String(v ?? '').trim(); return s === '' ? NaN : Number(s); };
        const arr1 = (cols[c1].values || []).slice(0, nr).map(toNum), arr2 = (cols[c2].values || []).slice(0, nr).map(toNum);
        const pr = paretoFrontierPro([arr1, arr2], [$('psOsPaG1').value, $('psOsPaG2').value], [cols[c1].longName || cols[c1].name, cols[c2].longName || cols[c2].name]);
        renderKpis('psOsPaKpis', [
          ['Non-Dominated Front', pr.paretoFront.length + ' / ' + pr.n, 'ps-os-ok'],
          ['Utopia Best Row', '#' + (pr.bestUtopia.row + 1) + ' (dist ' + pr.bestUtopia.utopiaDist.toFixed(3) + ')']
        ]);
        let tbl = '<table class="ps-os-tbl"><thead><tr><th>Row</th><th>'+esc(pr.names[0])+'</th><th>'+esc(pr.names[1])+'</th><th>Utopia Dist</th></tr></thead><tbody>';
        pr.paretoFront.forEach(p => tbl += '<tr><td>#'+(p.row+1)+'</td><td>'+fmt(p.vals[0],3)+'</td><td>'+fmt(p.vals[1],3)+'</td><td>'+p.utopiaDist.toFixed(4)+'</td></tr>');
        tbl += '</tbody></table>';
        lastResHtml = tbl;
        $('psOsPaTbl').innerHTML = tbl;
        $('psOsPaSvg').innerHTML = renderParetoSvg(pr);
        $('psOsStatus').textContent = 'Pareto Frontier extracted: ' + pr.paretoFront.length + ' non-dominated candidates.';
      }catch(e){ $('psOsStatus').textContent = 'Pareto notice: ' + e.message; }
    };

    $('psOsReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Optimization Pro (' + activeTab.toUpperCase() + ')', category: 'OPTIMIZATION', html: lastResHtml || '<p>Run an optimization first.</p>' });
      $('psOsStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      if($('psOsPaC1')){ $('psOsPaC1').innerHTML = opts; if(cols.length) $('psOsPaC1').value = '0'; }
      if($('psOsPaC2')){ $('psOsPaC2').innerHTML = opts; if(cols.length > 1) $('psOsPaC2').value = '1'; }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'lp';
    const b = document.querySelector('#psOsTabs .ps-os-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psOptSolverBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psSpecPlotsBtn') || $('psLayoutCompBtn') || $('psThermalProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psOptSolverBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psOptSolverBtn'; b.className = 'btn';
      b.textContent = 'Opt / LP / Pareto...';
      b.title = 'Two-Phase Simplex Linear Programming, Nelder-Mead Optimizer & Pareto Frontier';
      b.onclick = () => open({ tab: 'lp' });
      prevBtn.parentElement.appendChild(b);
    }
    const statDrop = $('mAnStatSub_drop');
    if(statDrop && !$('mAnOptSolverPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mAnOptSolverPro';
      mb.textContent = 'Optimization (LP Simplex / Nelder-Mead / Pareto)...';
      mb.onclick = () => open({ tab: 'lp' });
      statDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psOptSolverMenuAdded){
      window.__psOptSolverMenuAdded = true;
      window._psAnalysis.add('Optimization Solver (LP Simplex, Nelder-Mead, Pareto)...', () => open({ tab: 'lp' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_OPT_SOLVER_PRO = {
    solveLinearProgramPro, nelderMeadPro, paretoFrontierPro,
    open, installHooks
  };
  window.psOriginR4Step06Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v173', 283, 'PlotStudio Round 4 Step 6/10: Optimization Solver Pro — Two-Phase Simplex LP, Nelder-Mead & Non-Dominated Pareto Frontier');
  }
})();
