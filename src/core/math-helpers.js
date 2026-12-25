/* Where the browser offers no clipboard (plain http pages, older web views), copy the classic way so every Copy button still works. */
(function(){ try{ if(navigator.clipboard) return; Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: t => { const a = document.createElement('textarea'), f = document.activeElement; a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try{ ok = document.execCommand('copy'); }catch(_){} a.remove(); if(f && f.focus) f.focus(); return ok ? Promise.resolve() : Promise.reject(new Error('Copying is blocked here.')); }, write: () => Promise.reject(new Error('Copying images is not available here.'))}}); }catch(_){} })();
/* step 184: spread-safe min/max — Math.max(...bigArray) throws "Maximum call stack size exceeded" above ~120 000 values */
function __psMax(a){let m=-Infinity;for(let i=0;i<a.length;i++){const v=+a[i];if(v!==v)return NaN;if(v>m)m=v}return m}
function __psMin(a){let m=Infinity;for(let i=0;i<a.length;i++){const v=+a[i];if(v!==v)return NaN;if(v<m)m=v}return m}
function __psSafeCompile(exprStr, argNames){
  const src = String(exprStr == null ? '' : exprStr).trim();
  if(!src) throw new Error('Empty expression.');
  const toks = [];
  let i = 0;
  while(i < src.length){
    const c = src[i];
    if(/\s/.test(c)){ i++; continue; }
    if((c >= '0' && c <= '9') || (c === '.' && src[i+1] >= '0' && src[i+1] <= '9')){
      let j = i;
      while(j < src.length && /[0-9.]/.test(src[j])) j++;
      if(j < src.length && (src[j] === 'e' || src[j] === 'E')){
        j++; if(src[j] === '+' || src[j] === '-') j++;
        while(j < src.length && /[0-9]/.test(src[j])) j++;
      }
      const num = Number(src.slice(i, j));
      if(!Number.isFinite(num)) throw new Error('Invalid number near: ' + src.slice(i, j));
      toks.push({ t: 'num', v: num }); i = j; continue;
    }
    if((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_'){
      let j = i + 1;
      while(j < src.length && /\w/.test(src[j])) j++;
      toks.push({ t: 'id', v: src.slice(i, j) }); i = j; continue;
    }
    const tri = src.slice(i, i + 3), two = src.slice(i, i + 2);
    if(tri === '===' || tri === '!=='){ toks.push({ t: 'op', v: tri.slice(0, 2) }); i += 3; continue; }
    if(two === '**' || two === '<=' || two === '>=' || two === '==' || two === '!=' || two === '&&' || two === '||'){
      toks.push({ t: 'op', v: two }); i += 2; continue;
    }
    if('+-*/%^<>!?:(),'.indexOf(c) >= 0){ toks.push({ t: 'op', v: c === '^' ? '**' : c }); i++; continue; }
    throw new Error('Unsupported token "' + c + '" in expression.');
  }
  const FNS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, pow: Math.pow,
    abs: Math.abs, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
    min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, trunc: Math.trunc, hypot: Math.hypot
  };
  const CONSTS = { PI: Math.PI, E: Math.E, LN2: Math.LN2, LN10: Math.LN10, SQRT2: Math.SQRT2, true: 1, false: 0 };
  const argIdx = Object.create(null);
  (argNames || []).forEach((n, idx) => { argIdx[n] = idx; });
  let pos = 0;
  const peek = () => toks[pos], eat = () => toks[pos++];
  const parseCond = () => {
    const c = parseOr();
    if(peek() && peek().t === 'op' && peek().v === '?'){
      eat(); const t = parseCond();
      if(!peek() || peek().t !== 'op' || peek().v !== ':') throw new Error('Expected ":" in conditional expression.');
      eat(); const f = parseCond();
      return s => c(s) ? t(s) : f(s);
    }
    return c;
  };
  const parseOr = () => { let l = parseAnd(); while(peek() && peek().t === 'op' && peek().v === '||'){ eat(); const r = parseAnd(); const l0 = l; l = s => (l0(s) || r(s)) ? 1 : 0; } return l; };
  const parseAnd = () => { let l = parseEq(); while(peek() && peek().t === 'op' && peek().v === '&&'){ eat(); const r = parseEq(); const l0 = l; l = s => (l0(s) && r(s)) ? 1 : 0; } return l; };
  const parseEq = () => {
    let l = parseRel();
    while(peek() && peek().t === 'op' && (peek().v === '==' || peek().v === '!=')){
      const op = eat().v, r = parseRel(), l0 = l;
      l = op === '==' ? (s => l0(s) == r(s) ? 1 : 0) : (s => l0(s) != r(s) ? 1 : 0);
    }
    return l;
  };
  const parseRel = () => {
    let l = parseAdd();
    while(peek() && peek().t === 'op' && (peek().v === '<' || peek().v === '>' || peek().v === '<=' || peek().v === '>=')){
      const op = eat().v, r = parseAdd(), l0 = l;
      l = op === '<' ? (s => l0(s) < r(s) ? 1 : 0) : op === '>' ? (s => l0(s) > r(s) ? 1 : 0) : op === '<=' ? (s => l0(s) <= r(s) ? 1 : 0) : (s => l0(s) >= r(s) ? 1 : 0);
    }
    return l;
  };
  const parseAdd = () => {
    let l = parseMul();
    while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')){
      const op = eat().v, r = parseMul(), l0 = l;
      l = op === '+' ? (s => l0(s) + r(s)) : (s => l0(s) - r(s));
    }
    return l;
  };
  const parseMul = () => {
    let l = parseUnary();
    while(peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/' || peek().v === '%')){
      const op = eat().v, r = parseUnary(), l0 = l;
      l = op === '*' ? (s => l0(s) * r(s)) : op === '/' ? (s => l0(s) / r(s)) : (s => l0(s) % r(s));
    }
    return l;
  };
  const parseUnary = () => {
    if(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-' || peek().v === '!')){
      const op = eat().v, sub = parseUnary();
      return op === '-' ? (s => -sub(s)) : op === '!' ? (s => sub(s) ? 0 : 1) : sub;
    }
    return parsePow();
  };
  const parsePow = () => {
    const l = parsePrimary();
    if(peek() && peek().t === 'op' && peek().v === '**'){ eat(); const r = parseUnary(); return s => Math.pow(l(s), r(s)); }
    return l;
  };
  const parsePrimary = () => {
    const tk = peek();
    if(!tk) throw new Error('Unexpected end of expression.');
    if(tk.t === 'num'){ eat(); const v = tk.v; return () => v; }
    if(tk.t === 'op' && tk.v === '('){
      eat(); const e = parseCond();
      if(!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Missing closing parenthesis.');
      eat(); return e;
    }
    if(tk.t === 'id'){
      eat(); const name = tk.v;
      const nxt = peek();
      if(nxt && nxt.t === 'op' && nxt.v === '('){
        eat(); const args = [];
        if(!(peek() && peek().t === 'op' && peek().v === ')')){
          while(true){
            args.push(parseCond());
            if(peek() && peek().t === 'op' && peek().v === ','){ eat(); continue; }
            break;
          }
        }
        if(!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Expected ")" after arguments of ' + name);
        eat();
        const fn = FNS[name];
        if(!fn) throw new Error('Unknown function: ' + name);
        if(args.length === 1){ const a0 = args[0]; return s => fn(a0(s)); }
        if(args.length === 2){ const a0 = args[0], a1 = args[1]; return s => fn(a0(s), a1(s)); }
        return s => fn.apply(null, args.map(a => a(s)));
      }
      if(name in argIdx){ const k = argIdx[name]; return s => Array.isArray(s) ? s[k] : s[name]; }
      if(name in CONSTS){ const cv = CONSTS[name]; return () => cv; }
      return s => {
        if(s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(s, name)) return s[name];
        throw new Error('Unknown identifier: ' + name);
      };
    }
    throw new Error('Unexpected token: ' + tk.v);
  };
  const root = parseCond();
  if(pos < toks.length) throw new Error('Unexpected trailing token: ' + toks[pos].v);
  return function(){
    if(arguments.length === 1 && arguments[0] && typeof arguments[0] === 'object') return root(arguments[0]);
    if(arguments.length === 0) return root({});
    return root(Array.prototype.slice.call(arguments));
  };
}
/* Columns that hold groups, raters or conditions: numeric columns, leaving out the X column when enough others remain. */
function psGroupCols(minN, need){
  const all = columns.map((c, i) => i).filter(i => columns[i].values.slice(0, numRows).filter(v => String(v ?? '').trim() !== '' && isFinite(+v)).length >= (minN || 2));
  const noX = all.filter(i => columns[i].type !== 'X');
  return noX.length >= (need || 2) ? noX : all;
}
/* Exact two-sided p-values for rank tests without ties. Null distributions by dynamic programming. */
const psExact = {
  mwu(U, n1, n2){ /* number of ways to reach each U: coefficients of the Gaussian binomial */
    if(!(n1 > 0 && n2 > 0) || n1 > 50 || n2 > 50 || U % 1) return null;
    const M = n1 * n2, c = new Float64Array(M + 1); c[0] = 1;
    for(let i = 1; i <= n1; i++){
      for(let k = M; k >= n2 + i; k--) c[k] -= c[k - n2 - i];
      for(let k = i; k <= M; k++) c[k] += c[k - i];
    }
    const u = Math.min(U, M - U); let a = 0, t = 0; for(let k = 0; k <= M; k++){ t += c[k]; if(k <= u) a += c[k]; }
    return Math.min(1, 2 * a / t);
  },
  wsr(W, n){
    if(!(n > 0) || n > 60 || W % 1) return null;
    const M = n * (n + 1) / 2, c = new Float64Array(M + 1); c[0] = 1;
    for(let i = 1; i <= n; i++) for(let k = M; k >= i; k--) c[k] += c[k - i];
    const w = Math.min(W, M - W); let a = 0; for(let k = 0; k <= w; k++) a += c[k];
    return Math.min(1, 2 * a / Math.pow(2, n));
  }
};
window.psGroupCols=psGroupCols;window.psExact=psExact;
window.__psMax=__psMax;window.__psMin=__psMin;window.__psSafeCompile=__psSafeCompile;
