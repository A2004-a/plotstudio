/* ===== PlotStudio Round 4 Step 8/10: Vector Macro Vector Script Console & Dependency Formula Engine (PS_SCRIPT_FORMULA_PRO) ===== */
(function(){
  if(window.PS_SCRIPT_FORMULA_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- Column Accessors ---- */
  function resolveColIdx(refStr, cols){
    const k = String(refStr || '').trim().replace(/^["']|["']$/g, '');
    if(/^\d+$/.test(k)){
      const n1 = Number(k) - 1;
      if(n1 >= 0 && n1 < cols.length) return n1;
    }
    let idx = cols.findIndex(c => c.name === k || c.longName === k);
    if(idx < 0) idx = cols.findIndex(c => String(c.name || '').toLowerCase() === k.toLowerCase() || String(c.longName || '').toLowerCase() === k.toLowerCase());
    return idx;
  }

  function resolveSheetAndCol(refStr, defaultCols){
    const raw = String(refStr || '').trim();
    const qm = raw.match(/^(['"])(.*?)\1\s*!\s*(.+)$/);
    const um = !qm && raw.match(/^([A-Za-z0-9_.-]+)\s*!\s*(.+)$/);
    let cols = defaultCols, colSpec = raw;
    if(qm || um){
      const shName = (qm ? qm[2] : um[1]).trim();
      colSpec = (qm ? qm[3] : um[2]).trim();
      const wrapM = colSpec.match(/^col\s*\(\s*([^)]+)\s*\)$/i);
      if(wrapM) colSpec = wrapM[1].trim();
      if(Array.isArray(window.sheets)){
        const sh = window.sheets.find(s => s && s.name === shName) || window.sheets.find(s => s && String(s.name || '').toLowerCase() === shName.toLowerCase());
        if(!sh) throw new Error('Sheet not found: ' + shName);
        cols = (window.sheets[window.activeSheetIdx] === sh && Array.isArray(window.columns)) ? window.columns : (sh.columns || []);
      }
    }
    return { cols, idx: resolveColIdx(colSpec, cols) };
  }

  function getColVec(refStr, env){
    const { cols, idx } = resolveSheetAndCol(refStr, env.cols);
    if(idx < 0) throw new Error('Column not found: ' + refStr);
    const parseVal = v => {
      if(typeof window.psParseCellNumeric === 'function') return window.psParseCellNumeric(v);
      const x = parseFloat(v); return Number.isFinite(x) ? x : NaN;
    };
    return (cols[idx].values || []).slice(0, Math.max(env.numRows(), cols[idx].values.length)).map(parseVal);
  }

  function setColVec(refStr, val, env){
    const cols = env.cols;
    const key = String(refStr || '').trim().replace(/^["']|["']$/g, '');
    let idx = resolveColIdx(key, cols);
    const arr = Array.isArray(val) ? val : new Array(Math.max(1, env.numRows())).fill(val);
    if(arr.length > env.numRows()) env.setNumRows(arr.length);
    const strVals = new Array(env.numRows()).fill('');
    for(let i = 0; i < arr.length; i++){
      strVals[i] = Number.isFinite(arr[i]) ? String(Number(arr[i].toPrecision(7))) : '';
    }
    if(idx < 0){
      cols.push({ name: key.length <= 4 ? key.toUpperCase() : ('F' + (cols.length + 1)), longName: key, type: cols.length === 0 ? 'X' : 'Y', values: strVals });
      idx = cols.length - 1;
    } else {
      cols[idx].values = strVals;
    }
    return idx;
  }

  /* ---- Vectorized Math Operations ---- */
  const bOp = (a, b, fn) => {
    const aArr = Array.isArray(a), bArr = Array.isArray(b);
    if(!aArr && !bArr) return fn(a, b);
    const len = Math.max(aArr ? a.length : 0, bArr ? b.length : 0);
    const out = new Array(len);
    for(let i = 0; i < len; i++) out[i] = fn(aArr ? a[i] : a, bArr ? b[i] : b);
    return out;
  };
  const uMap = (a, fn) => Array.isArray(a) ? a.map(fn) : fn(a);

  const VEC_FNS = {
    sin: a => uMap(a, Math.sin), cos: a => uMap(a, Math.cos), tan: a => uMap(a, Math.tan),
    exp: a => uMap(a, Math.exp), log: a => uMap(a, Math.log), ln: a => uMap(a, Math.log), log10: a => uMap(a, Math.log10),
    sqrt: a => uMap(a, Math.sqrt), abs: a => uMap(a, Math.abs), round: a => uMap(a, Math.round),
    pow: (a, b) => bOp(a, b, Math.pow),
    mean: a => { const v = (Array.isArray(a)?a:[a]).filter(Number.isFinite); return v.reduce((s,x)=>s+x,0)/Math.max(1,v.length); },
    sum: a => (Array.isArray(a)?a:[a]).filter(Number.isFinite).reduce((s,x)=>s+x,0),
    min: a => Math.min(...(Array.isArray(a)?a:[a]).filter(Number.isFinite)),
    max: a => Math.max(...(Array.isArray(a)?a:[a]).filter(Number.isFinite)),
    sd: a => { const v=(Array.isArray(a)?a:[a]).filter(Number.isFinite); const m=v.reduce((s,x)=>s+x,0)/Math.max(1,v.length); return Math.sqrt(v.reduce((s,x)=>s+(x-m)*(x-m),0)/Math.max(1,v.length-1)); },
    std: a => VEC_FNS.sd(a),
    len: a => Array.isArray(a) ? a.length : 1,
    norm: a => {
      const v = Array.isArray(a) ? a : [a]; const f = v.filter(Number.isFinite);
      const lo = Math.min(...f), hi = Math.max(...f), sp = Math.max(1e-12, hi - lo);
      return v.map(x => Number.isFinite(x) ? (x - lo) / sp : NaN);
    },
    zscore: a => {
      const v = Array.isArray(a) ? a : [a], m = VEC_FNS.mean(v), s = Math.max(1e-12, VEC_FNS.sd(v));
      return v.map(x => Number.isFinite(x) ? (x - m) / s : NaN);
    },
    diff: a => {
      const v = Array.isArray(a) ? a : [a];
      return v.map((x, i) => i === 0 ? 0 : x - v[i - 1]);
    },
    cumsum: a => {
      const v = Array.isArray(a) ? a : [a]; let acc = 0;
      return v.map(x => { if(Number.isFinite(x)) acc += x; return acc; });
    },
    lag: (a, k) => {
      const v = Array.isArray(a) ? a : [a], s = Math.max(1, Math.round(Number(k) || 1));
      return v.map((_, i) => i - s >= 0 ? v[i - s] : NaN);
    },
    lead: (a, k) => {
      const v = Array.isArray(a) ? a : [a], s = Math.max(1, Math.round(Number(k) || 1));
      return v.map((_, i) => i + s < v.length ? v[i + s] : NaN);
    },
    diff2: a => {
      const v = Array.isArray(a) ? a : [a];
      return v.map((x, i) => i < 2 ? NaN : x - 2 * v[i - 1] + v[i - 2]);
    },
    pctchange: (a, k) => {
      const v = Array.isArray(a) ? a : [a], s = Math.max(1, Math.round(Number(k) || 1));
      return v.map((x, i) => (i - s < 0 || !Number.isFinite(v[i - s]) || v[i - s] === 0) ? NaN : ((x - v[i - s]) / v[i - s]) * 100);
    },
    movavg: (a, w) => {
      const v = Array.isArray(a) ? a : [a], win = Math.max(1, Math.round(Number(w) || 3));
      return v.map((_, i) => { const sl = v.slice(Math.max(0, i - win + 1), i + 1).filter(Number.isFinite); return sl.length ? sl.reduce((p, c) => p + c, 0) / sl.length : NaN; });
    },
    rollstd: (a, w) => {
      const v = Array.isArray(a) ? a : [a], win = Math.max(2, Math.round(Number(w) || 3));
      return v.map((_, i) => { const sl = v.slice(Math.max(0, i - win + 1), i + 1).filter(Number.isFinite); if(sl.length < 2) return NaN; const m = sl.reduce((p, c) => p + c, 0) / sl.length; return Math.sqrt(sl.reduce((p, c) => p + (c - m) * (c - m), 0) / (sl.length - 1)); });
    },
    rollmin: (a, w) => {
      const v = Array.isArray(a) ? a : [a], win = Math.max(1, Math.round(Number(w) || 3));
      return v.map((_, i) => { const sl = v.slice(Math.max(0, i - win + 1), i + 1).filter(Number.isFinite); return sl.length ? Math.min(...sl) : NaN; });
    },
    rollmax: (a, w) => {
      const v = Array.isArray(a) ? a : [a], win = Math.max(1, Math.round(Number(w) || 3));
      return v.map((_, i) => { const sl = v.slice(Math.max(0, i - win + 1), i + 1).filter(Number.isFinite); return sl.length ? Math.max(...sl) : NaN; });
    },
    linspace: (a, b, n) => {
      const cnt = Math.max(2, Math.round(Number(n) || 10));
      return Array.from({ length: cnt }, (_, i) => Number(a) + (i / (cnt - 1)) * (Number(b) - Number(a)));
    }
  };

  /* ---- Vector AST Expression Evaluator ---- */
  function evalVecExpr(exprStr, env){
    const s = String(exprStr || '0');
    const tok = [];
    let i = 0;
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
      if(ch === '"' || ch === '\''){
        const q = ch; let j = i + 1;
        while(j < s.length && s[j] !== q) j++;
        tok.push({ t: 'str', v: s.slice(i + 1, j) }); i = j + 1; continue;
      }
      if(/[A-Za-z_]/.test(ch)){
        let j = i; while(j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        if(j < s.length && s[j] === '!' && s[j + 1] !== '='){
          j++; while(j < s.length && /[A-Za-z0-9_.]/.test(s[j])) j++;
          tok.push({ t: 'xref', v: s.slice(i, j) }); i = j; continue;
        }
        tok.push({ t: 'id', v: s.slice(i, j) }); i = j; continue;
      }
      if('+-*/^(),'.includes(ch)){ tok.push({ t: 'op', v: ch }); i++; continue; }
      throw new Error('Unexpected token in script expression: ' + ch);
    }

    let pos = 0;
    const peek = () => tok[pos] || null, eat = () => tok[pos++];
    function pExpr(){
      let n = pTerm();
      while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')){
        const op = eat().v, r = pTerm();
        n = op === '+' ? bOp(n, r, (a, b) => a + b) : bOp(n, r, (a, b) => a - b);
      }
      return n;
    }
    function pTerm(){
      let n = pPow();
      while(peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')){
        const op = eat().v, r = pPow();
        n = op === '*' ? bOp(n, r, (a, b) => a * b) : bOp(n, r, (a, b) => a / b);
      }
      return n;
    }
    function pPow(){
      let n = pUn();
      if(peek() && peek().t === 'op' && peek().v === '^'){ eat(); const r = pPow(); return bOp(n, r, Math.pow); }
      return n;
    }
    function pUn(){
      if(peek() && peek().t === 'op' && peek().v === '-'){ eat(); return uMap(pUn(), v => -v); }
      if(peek() && peek().t === 'op' && peek().v === '+'){ eat(); return pUn(); }
      return pPrim();
    }
    function pPrim(){
      const tk = peek(); if(!tk) throw new Error('Incomplete expression.');
      if(tk.t === 'num'){ eat(); return tk.v; }
      if(tk.t === 'str'){ eat(); return tk.v; }
      if(tk.t === 'xref'){ eat(); return getColVec(tk.v, env); }
      if(tk.t === 'op' && tk.v === '('){
        eat(); const v = pExpr();
        if(!peek() || peek().v !== ')') throw new Error('Unmatched "("');
        eat(); return v;
      }
      if(tk.t === 'id'){
        eat(); const id = tk.v;
        if(peek() && peek().t === 'op' && peek().v === '('){
          eat();
          if(id.toLowerCase() === 'col'){
            // col(A) or col("ColName") -> capture token inside parens directly if identifier
            const next = peek();
            let argRef;
            if(next && (next.t === 'id' || next.t === 'num' || next.t === 'str' || next.t === 'xref')){ argRef = eat().v; }
            else throw new Error('Expected column name inside col(...)');
            if(!peek() || peek().v !== ')') throw new Error('Missing ")" after col(...)');
            eat();
            return getColVec(argRef, env);
          }
          const args = [];
          if(!peek() || peek().v !== ')'){ args.push(pExpr()); while(peek() && peek().t === 'op' && peek().v === ','){ eat(); args.push(pExpr()); } }
          if(!peek() || peek().v !== ')') throw new Error('Missing ")" after ' + id + '()');
          eat();
          const fn = VEC_FNS[id.toLowerCase()];
          if(!fn) throw new Error('Unknown script function: ' + id);
          return fn.apply(null, args);
        }
        if(id === 'pi' || id === 'PI') return Math.PI;
        if(env.vars && Object.prototype.hasOwnProperty.call(env.vars, id)) return env.vars[id];
        throw new Error('Undefined variable: ' + id);
      }
      throw new Error('Invalid syntax in script.');
    }
    const res = pExpr();
    if(pos < tok.length) throw new Error('Unexpected trailing token: ' + tok[pos].v);
    return res;
  }

  /* ---- Script Runner & Dependency Formula DAG ---- */
  function runScript(code, opts){
    opts = opts || {};
    const cols = opts.columns || window.columns || [];
    let nRowsLocal = opts.numRows != null ? opts.numRows : (window.numRows || 0);
    const env = {
      cols,
      vars: Object.assign({}, opts.vars || {}),
      numRows: () => (opts.columns ? nRowsLocal : (window.numRows || nRowsLocal)),
      setNumRows: n => { nRowsLocal = n; if(!opts.columns) window.numRows = n; }
    };
    const lines = String(code || '').split(/[\n;]+/);
    const logs = [];
    let executed = 0;

    for(let raw of lines){
      const line = raw.replace(/\/\/.*$/, '').trim();
      if(!line || line.startsWith('#')) continue;
      executed++;
      if(/^print\s+/i.test(line)){
        const v = evalVecExpr(line.replace(/^print\s+/i, ''), env);
        logs.push(Array.isArray(v) ? '[' + v.slice(0, 6).map(x => Number(x.toFixed(4))).join(', ') + (v.length > 6 ? ', ...' : '') + ']' : String(v));
        continue;
      }
      const colAssign = line.match(/^col\(\s*([^)]+)\s*\)\s*=\s*(.+)$/i);
      if(colAssign){
        const val = evalVecExpr(colAssign[2], env);
        const cIdx = setColVec(colAssign[1], val, env);
        logs.push('Updated col(' + cols[cIdx].name + ') [' + env.numRows() + ' rows]');
        continue;
      }
      const varAssign = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
      if(varAssign){
        env.vars[varAssign[1]] = evalVecExpr(varAssign[2], env);
        const v = env.vars[varAssign[1]];
        logs.push(varAssign[1] + ' = ' + (Array.isArray(v) ? '<vec[' + v.length + ']>' : Number(v).toPrecision(6)));
        continue;
      }
      const exprVal = evalVecExpr(line, env);
      logs.push('= ' + (Array.isArray(exprVal) ? '<vec[' + exprVal.length + ']>' : exprVal));
    }
    if(!opts.columns && typeof window.renderSheet === 'function') window.renderSheet();
    return { executed, logs, vars: env.vars, numRows: env.numRows() };
  }

  const formulaRegistry = []; // [{ targetCol, expr, deps }]
  function extractDeps(expr){
    const deps = [];
    const re = /\bcol\(\s*["']?([^)"'\s]+)["']?\s*\)/gi;
    let m; while((m = re.exec(expr)) !== null) deps.push(m[1]);
    return Array.from(new Set(deps));
  }

  function registerFormula(targetCol, expr){
    const key = String(targetCol).trim();
    const deps = extractDeps(expr);
    if(deps.some(d => d.toLowerCase() === key.toLowerCase())) throw new Error('Self-referential column formula on ' + key);
    const idx = formulaRegistry.findIndex(f => f.targetCol.toLowerCase() === key.toLowerCase());
    const entry = { targetCol: key, expr, deps };
    if(idx >= 0) formulaRegistry[idx] = entry; else formulaRegistry.push(entry);
    return entry;
  }

  function recalcAll(opts){
    // Kahn topological ordering of registered formula columns
    const nodes = formulaRegistry.map(f => f.targetCol);
    const inDeg = new Map(nodes.map(n => [n.toLowerCase(), 0]));
    const adj = new Map(nodes.map(n => [n.toLowerCase(), []]));
    formulaRegistry.forEach(f => {
      const dst = f.targetCol.toLowerCase();
      f.deps.forEach(srcRaw => {
        const src = srcRaw.toLowerCase();
        if(inDeg.has(src)){
          adj.get(src).push(dst);
          inDeg.set(dst, inDeg.get(dst) + 1);
        }
      });
    });
    const q = [];
    inDeg.forEach((deg, k) => { if(deg === 0) q.push(k); });
    const order = [];
    while(q.length){
      const cur = q.shift();
      order.push(cur);
      (adj.get(cur) || []).forEach(nxt => {
        inDeg.set(nxt, inDeg.get(nxt) - 1);
        if(inDeg.get(nxt) === 0) q.push(nxt);
      });
    }
    if(order.length < nodes.length) throw new Error('Circular dependency cycle detected in column formulas.');

    const byKey = new Map(formulaRegistry.map(f => [f.targetCol.toLowerCase(), f]));
    const scriptLines = order.map(k => { const f = byKey.get(k); return 'col(' + f.targetCol + ') = ' + f.expr; }).join('\n');
    return runScript(scriptLines, opts);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'console', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psScriptProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psScriptProBack';
    d.innerHTML =
      '<div id="psScriptProBox" role="dialog" aria-label="PlotStudio Vector Script Console & Dependency Formulas">' +
        '<div id="psScHead"><span>PlotStudio Vector Macro Script Console &amp; Formula DAG <span class="ps-sc-badge">col() Vector Algebra · zscore / diff / cumsum · Topo Recalc</span></span><button id="psScClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psScTabs">' +
          '<button class="ps-sc-tab active" data-tab="console" type="button">Vector Script Console</button>' +
          '<button class="ps-sc-tab" data-tab="dag" type="button">Column Formula DAG &amp; Recalc</button>' +
        '</div>' +
        '<div id="psScBody">' +
          '<div class="ps-sc-pane active" data-pane="console">' +
            '<div class="ps-sc-card">' +
              '<div class="ps-sc-grid" style="margin-bottom:7px">' +
                '<div class="ps-sc-fld"><label>Snippet Preset</label><select id="psScPreset"><option value="z">Z-Score &amp; Diff Transform</option><option value="gen">Generate Sine + Noise Signal</option><option value="norm">Min-Max Normalize + CumSum</option></select></div>' +
                '<div class="ps-sc-fld"><button id="psScLoadPre" type="button" class="btn" style="height:27px">Load Snippet</button></div>' +
                '<div class="ps-sc-fld"><button id="psScRunBtn" type="button" class="btn primary" style="height:27px">Execute Script</button></div>' +
              '</div>' +
              '<div class="ps-sc-fld"><label>Vector Macro Script</label><textarea id="psScCode">mu = mean(col(A))\ncol(Centered) = col(A) - mu\ncol(Z) = zscore(col(A))\nprint mu</textarea></div>' +
            '</div>' +
            '<div id="psScLog" class="ps-sc-log">Console ready.</div>' +
          '</div>' +

          '<div class="ps-sc-pane" data-pane="dag">' +
            '<div class="ps-sc-card"><div class="ps-sc-grid">' +
              '<div class="ps-sc-fld"><label>Target Column (e.g. C or Energy)</label><input id="psScDagCol" type="text" value="C"></div>' +
              '<div class="ps-sc-fld"><label>Formula Expression</label><input id="psScDagExpr" type="text" value="col(A) * 2 + col(B)"></div>' +
              '<div class="ps-sc-fld"><button id="psScDagAdd" type="button" class="btn" style="height:27px">Register Formula</button></div>' +
              '<div class="ps-sc-fld"><button id="psScDagRun" type="button" class="btn primary" style="height:27px">Topological Recalc All</button></div>' +
            '</div></div>' +
            '<div id="psScDagTbl" class="ps-sc-tbl-wrap"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psScFoot">' +
          '<span id="psScStatus" class="ps-sc-status">Ready — run col(X) expressions or manage linked formula columns.</span>' +
          '<button id="psScReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psScClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psScTabs .ps-sc-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psScTabs .ps-sc-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psScBody .ps-sc-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderDagTbl = () => {
      let tbl = '<table class="ps-sc-tbl"><thead><tr><th>Target Column</th><th>Formula Expression</th><th>Upstream Dependencies</th></tr></thead><tbody>';
      if(!formulaRegistry.length) tbl += '<tr><td colspan="3">No linked column formulas registered yet.</td></tr>';
      else formulaRegistry.forEach(f => tbl += '<tr><td class="ps-sc-ok">'+esc(f.targetCol)+'</td><td>'+esc(f.expr)+'</td><td>'+esc(f.deps.join(', ') || 'None')+'</td></tr>');
      tbl += '</tbody></table>';
      lastResHtml = tbl;
      $('psScDagTbl').innerHTML = tbl;
    };

    $('psScLoadPre').onclick = () => {
      const k = $('psScPreset').value;
      if(k === 'gen') $('psScCode').value = 'col(T) = linspace(0, 10, 40)\ncol(Sig) = 2.5 * sin(col(T)) + 0.1 * col(T)\nprint max(col(Sig))';
      else if(k === 'norm') $('psScCode').value = 'col(NormA) = norm(col(A))\ncol(CumA) = cumsum(col(A))';
      else $('psScCode').value = 'mu = mean(col(A))\ncol(Centered) = col(A) - mu\ncol(Z) = zscore(col(A))\nprint mu';
    };

    $('psScRunBtn').onclick = () => {
      try{
        const res = runScript($('psScCode').value);
        $('psScLog').textContent = res.logs.join('\n') || 'Executed ' + res.executed + ' statement(s).';
        lastResHtml = '<pre>' + esc($('psScLog').textContent) + '</pre>';
        $('psScStatus').textContent = 'Executed ' + res.executed + ' script statements (' + res.numRows + ' rows).';
      }catch(e){
        $('psScLog').textContent = 'Error: ' + e.message;
        $('psScStatus').textContent = 'Script error: ' + e.message;
      }
    };

    $('psScDagAdd').onclick = () => {
      try{
        registerFormula($('psScDagCol').value, $('psScDagExpr').value);
        renderDagTbl();
        $('psScStatus').textContent = 'Registered formula for col(' + $('psScDagCol').value + ').';
      }catch(e){ $('psScStatus').textContent = 'Formula notice: ' + e.message; }
    };

    $('psScDagRun').onclick = () => {
      try{
        const r = recalcAll();
        renderDagTbl();
        $('psScStatus').textContent = 'Recalculated ' + r.executed + ' formula column(s) in topological order.';
      }catch(e){ $('psScStatus').textContent = 'Recalc notice: ' + e.message; }
    };

    $('psScReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Script Console Log', category: 'SCRIPTING', html: lastResHtml || '<p>No script log yet.</p>' });
      $('psScStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = renderDagTbl;
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'console';
    const b = document.querySelector('#psScTabs .ps-sc-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psScriptProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psBayesProBtn') || $('psOptSolverBtn') || $('psSpecPlotsBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psScriptProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psScriptProBtn'; b.className = 'btn';
      b.textContent = 'Script Console (Vector)...';
      b.title = 'Vector Macro Script Console & Topological Sheet Formula Dependency Engine';
      b.onclick = () => open({ tab: 'console' });
      prevBtn.parentElement.appendChild(b);
    }
    const toolsDrop = document.querySelector('[data-menu="tools"] .m-drop');
    if(toolsDrop && !$('mTlScriptPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mTlScriptPro';
      mb.textContent = 'Vector Script Console & Formula DAG...';
      mb.onclick = () => open({ tab: 'console' });
      toolsDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psScriptMenuAdded){
      window.__psScriptMenuAdded = true;
      window._psAnalysis.add('Vector Macro Script Console & Formula DAG...', () => open({ tab: 'console' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_SCRIPT_FORMULA_PRO = {
    evalVecExpr, runScript, registerFormula, recalcAll, formulaRegistry,
    open, installHooks
  };
  window.psOriginR4Step08Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v175', 285, 'PlotStudio Round 4 Step 8/10: Vector Macro Script Console & Topological Column Formula DAG Engine');
  }
})();
