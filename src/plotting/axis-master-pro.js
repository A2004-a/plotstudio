(function psOriginR2Step02Init(){
  const $ = id => document.getElementById(id);
  const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const num = v => { v = String(v==null?'':v).trim(); if(v==='') return undefined; const n = parseFloat(v); return Number.isFinite(n) ? n : undefined; };
  const KEYS = ['x','y','y1'];
  const DASH_MAP = { solid:[], dash:[6,4], dot:[2,3], dashdot:[8,3,2,3] };
  const SUPERS = {'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'};
  const toSup = str => String(str).split('').map(ch => SUPERS[ch] || ch).join('');
  const niceBase = r => { if(!(r>0)||!Number.isFinite(r)) return 1; const e=Math.pow(10,Math.floor(Math.log10(r))), f=r/e; return (f<=1.2?1:f<=2.2?2:f<=5.2?5:10)*e; };

  window._psAxis = window._psAxis || {};
  window._psAxisFrame = window._psAxisFrame || { on: (typeof window._psToolbarFrameOn === 'function' ? window._psToolbarFrameOn() : false) };
  const NOFRAME_CHART_TYPES = ['pie','doughnut','polarArea','radar'];
  window._psAxisPro = window._psAxisPro || {};
  window._psAxisMasterActive = true;

  function ensurePro(k){
    const P = window._psAxisPro = window._psAxisPro || {};
    if(!P[k] || typeof P[k] !== 'object') P[k] = {};
    const pk = P[k];
    if(!Array.isArray(pk.breaks)) pk.breaks = [];
    if(!Array.isArray(pk.specialTicks)) pk.specialTicks = [];
    if(!Array.isArray(pk.refLines)) pk.refLines = [];
    return pk;
  }

  /* Pull legacy g.axisBreak[k] into _psAxisPro[k].breaks if _psAxisPro[k].breaks is empty */
  function getActiveBreaks(k){
    const pk = ensurePro(k);
    if(pk.breaks.length) return pk.breaks.filter(b => b && b.on && Number.isFinite(+b.from) && Number.isFinite(+b.to) && +b.from !== +b.to);
    const g = (window.graphs || [])[window.activeGraphIdx];
    const lb = g && g.axisBreak && g.axisBreak[k];
    if(lb && lb.on && Number.isFinite(+lb.from) && Number.isFinite(+lb.to) && +lb.from !== +lb.to){
      return [{ on:true, from:+lb.from, to:+lb.to, gap:Number.isFinite(+lb.gap)?+lb.gap:3, style:lb.style||'slant' }];
    }
    return [];
  }

  /* ---- Acklam inverse normal CDF + erf for Normal Probability Scale ---- */
  function normInvExact(p){
    if(!(p>0 && p<1)) return NaN;
    const a=[-3.969683028665376e+01,2.209460984245205e+02,-2.759285104469687e+02,1.383577518672690e+02,-3.066479806614716e+01,2.506628277459239e+00];
    const b=[-5.447609879822406e+01,1.615858368580409e+02,-1.556989798598866e+02,6.680131188771972e+01,-1.328068155288572e+01];
    const c=[-7.784894002430293e-03,-3.223964580411365e-01,-2.400758277161838e+00,-2.549732539343734e+00,4.374664141464968e+00,2.938163982698783e+00];
    const d=[7.784695709041462e-03,3.224671290700398e-01,2.445134137142996e+00,3.754408661907416e+00];
    const pLow = 0.02425, pHigh = 1 - pLow;
    if(p < pLow){
      const q = Math.sqrt(-2*Math.log(p));
      return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
    }
    if(p <= pHigh){
      const q = p - 0.5, r = q*q;
      return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    }
    const q = Math.sqrt(-2*Math.log(1-p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  function normCdf(z){
    if(!Number.isFinite(z)) return NaN;
    const x = z / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*Math.exp(-x*x);
    return 0.5 * (1 + (x < 0 ? -y : y));
  }

  /* ---- Nonlinear mathematical scale mapper (forward real -> monotonic chart coordinate u, and inverse) ---- */
  function makeMathScale(type, rawVals){
    if(!type || type==='linear') return { type:'linear', nonlinear:false, fwd:v=>v, inv:u=>u, inDomain:v=>Number.isFinite(v) };
    if(type==='log') return { type:'log', nonlinear:true, fwd:v=>v>0?Math.log10(v):NaN, inv:u=>Math.pow(10,u), inDomain:v=>v>0 };
    if(type==='ln') return { type:'ln', nonlinear:true, fwd:v=>v>0?Math.log(v):NaN, inv:u=>Math.exp(u), inDomain:v=>v>0 };
    if(type==='log2') return { type:'log2', nonlinear:true, fwd:v=>v>0?Math.log2(v):NaN, inv:u=>Math.pow(2,u), inDomain:v=>v>0 };
    if(type==='reciprocal') return {
      type:'reciprocal', nonlinear:true,
      /* Map u = -1/v on v!=0 so increasing positive values go left-to-right cleanly */
      fwd:v=>(Number.isFinite(v)&&v!==0)?(-1/v):NaN,
      inv:u=>(Number.isFinite(u)&&u!==0)?(-1/u):NaN,
      inDomain:v=>Number.isFinite(v)&&v!==0
    };
    if(type==='sqrt') return { type:'sqrt', nonlinear:true, fwd:v=>v>=0?Math.sqrt(v):NaN, inv:u=>u>=0?u*u:NaN, inDomain:v=>v>=0 };
    if(type==='square') return { type:'square', nonlinear:true, fwd:v=>Number.isFinite(v)?(v<0?-v*v:v*v):NaN, inv:u=>Number.isFinite(u)?(u<0?-Math.sqrt(-u):Math.sqrt(u)):NaN, inDomain:v=>Number.isFinite(v) };
    const isPct = rawVals && rawVals.some(v => Number.isFinite(v) && v > 1.0001 && v < 100);
    if(type==='logit') return {
      type:'logit', nonlinear:true, isPct,
      fwd:v=>{ const p=isPct?v/100:v; return (p>0&&p<1)?Math.log(p/(1-p)):NaN; },
      inv:u=>{ const p=1/(1+Math.exp(-u)); return isPct?p*100:p; },
      inDomain:v=>{ const p=isPct?v/100:v; return p>0&&p<1; }
    };
    if(type==='prob') return {
      type:'prob', nonlinear:true, isPct,
      fwd:v=>{ const p=isPct?v/100:v; return (p>0&&p<1)?normInvExact(p):NaN; },
      inv:u=>{ const p=normCdf(u); return isPct?p*100:p; },
      inDomain:v=>{ const p=isPct?v/100:v; return p>0&&p<1; }
    };
    return { type:'linear', nonlinear:false, fwd:v=>v, inv:u=>u, inDomain:v=>Number.isFinite(v) };
  }

  /* ---- Piecewise Multi-Break Mapper operating in mapped space u ---- */
  function buildAxisTransform(c, k){
    const o = window._psAxis[k] || {};
    const pk = ensurePro(k);
    const scaleType = o.scale || (k==='y' && $('logY') && $('logY').checked ? 'log' : 'linear');
    const brksRaw = getActiveBreaks(k);

    const rawVals = [];
    (c.data.datasets || []).forEach(ds=>{
      if(!ds) return;
      const onY1 = ds.yAxisID === 'y1';
      if(k==='y' && onY1) return;
      if(k==='y1' && !onY1) return;
      const arr = ds._psOrigScale || ds._psOrig || ds.data || [];
      for(let i=0;i<arr.length;i++){
        const e = arr[i];
        const v = (e&&typeof e==='object') ? +e[k==='y1'?'y':k] : (k==='y'?+e:NaN);
        if(Number.isFinite(v)) rawVals.push(v);
      }
    });
    if(Number.isFinite(o.min)) rawVals.push(o.min);
    if(Number.isFinite(o.max)) rawVals.push(o.max);

    const ms = makeMathScale(scaleType, rawVals);
    const uVals = rawVals.map(ms.fwd).filter(Number.isFinite);
    const hasBreaks = brksRaw.length > 0 && scaleType !== 'category' && uVals.length >= 2;
    const isNativeLog = (scaleType === 'log' && !hasBreaks);
    const needsCustomTransform = (ms.nonlinear && !isNativeLog) || hasBreaks;

    if(!needsCustomTransform){
      return {
        k, o, pk, scaleType, ms, isNativeLog, hasBreaks:false, needsCustomTransform:false,
        fwd:v=>v, fwdBound:v=>v, inv:t=>t, activeBreaks:[]
      };
    }

    const uMin = Math.min(...uVals), uMax = Math.max(...uVals);
    let brks = [];
    if(hasBreaks){
      const cand = brksRaw.map(b=>{
        const a = ms.fwd(Math.min(+b.from, +b.to)), b2 = ms.fwd(Math.max(+b.from, +b.to));
        const lo = Math.min(a,b2), hi = Math.max(a,b2);
        return { rawFrom:Math.min(+b.from,+b.to), rawTo:Math.max(+b.from,+b.to), lo, hi, gapPct:Math.max(0.5,Math.min(25,+b.gap||3)), style:b.style||'slant', stepAfter:num(b.stepAfter) };
      }).filter(b=>Number.isFinite(b.lo)&&Number.isFinite(b.hi)&&b.hi>b.lo&&b.lo>=uMin-1e-12&&b.hi<=uMax+1e-12&&(uMax>b.hi||uMin<b.lo))
        .sort((a,b)=>a.lo-b.lo);
      let prevHi = -Infinity;
      cand.forEach(b=>{ if(b.lo > prevHi + 1e-12){ brks.push(b); prevHi = b.hi; } });
    }

    const removedSpan = brks.reduce((s,b)=>s+(b.hi-b.lo), 0);
    const visSpan = Math.max(1e-9, (uMax - uMin) - removedSpan);
    let cumShift = 0;
    const segBreaks = brks.map(b=>{
      const g = visSpan * b.gapPct / 100;
      const tStart = b.lo + cumShift;
      const entry = Object.assign({}, b, { g, tStart, tEnd: tStart + g, shiftBefore: cumShift });
      cumShift += (g - (b.hi - b.lo));
      entry.shiftAfter = cumShift;
      return entry;
    });

    const fwdU = u => {
      if(!Number.isFinite(u)) return NaN;
      if(!segBreaks.length) return u;
      for(let i=0;i<segBreaks.length;i++){
        const sb = segBreaks[i];
        if(u <= sb.lo) return u + sb.shiftBefore;
        if(u < sb.hi) return NaN;
      }
      return u + segBreaks[segBreaks.length-1].shiftAfter;
    };
    const fwdUBound = u => {
      if(!Number.isFinite(u)) return NaN;
      if(!segBreaks.length) return u;
      for(let i=0;i<segBreaks.length;i++){
        const sb = segBreaks[i];
        if(u <= sb.lo) return u + sb.shiftBefore;
        if(u < sb.hi) return sb.tStart + ((u - sb.lo)/(sb.hi - sb.lo))*sb.g;
      }
      return u + segBreaks[segBreaks.length-1].shiftAfter;
    };
    const invU = t => {
      if(!Number.isFinite(t)) return NaN;
      if(!segBreaks.length) return t;
      for(let i=0;i<segBreaks.length;i++){
        const sb = segBreaks[i];
        if(t <= sb.tStart) return t - sb.shiftBefore;
        if(t < sb.tEnd) return sb.lo + ((t - sb.tStart)/sb.g)*(sb.hi - sb.lo);
      }
      return t - segBreaks[segBreaks.length-1].shiftAfter;
    };

    return {
      k, o, pk, scaleType, ms, isNativeLog:false,
      hasBreaks: segBreaks.length > 0,
      needsCustomTransform:true,
      activeBreaks: segBreaks,
      fwd: v => fwdU(ms.fwd(v)),
      fwdBound: v => fwdUBound(ms.fwd(v)),
      inv: t => ms.inv(invU(t)),
      fwdU, invU
    };
  }

  /* ---- Unified Tick Label Formatter (math expression + 10^n + pi multiples + SI/Sci/Fixed/HMS + Prefix/Suffix) ---- */
  function formatRatioPi(x, tol){
    if(Math.abs(x) < 1e-12) return '0';
    const r = x / Math.PI;
    const dens = [1,2,3,4,6,8,12];
    for(const d of dens){
      const n = Math.round(r * d);
      if(n !== 0 && Math.abs(r - n/d) < (tol || 1e-4)){
        const g = (a,b)=>{ a=Math.abs(a); b=Math.abs(b); while(b){ const t=a%b; a=b; b=t; } return a||1; };
        const div = g(n,d), nn = n/div, dd = d/div;
        const sign = nn < 0 ? '-' : '';
        const an = Math.abs(nn);
        const numPart = (an === 1 ? '' : String(an)) + 'π';
        return dd === 1 ? (sign + numPart) : (sign + numPart + '/' + dd);
      }
    }
    return null;
  }

  function formatAxisTick(k, rawVal, index, scaleObj){
    const tk = (window._psTick && window._psTick[k]) || {};
    const o = (window._psAxis && window._psAxis[k]) || {};
    const pk = ensurePro(k);

    if(k==='x' && tk.labelsCol!==undefined && tk.labelsCol!=='' && window.columns && columns[tk.labelsCol]){
      const lab = columns[tk.labelsCol].values;
      if(scaleObj && scaleObj.type==='category'){
        const t = lab[index];
        if(t!==undefined && t!=='') return (tk.prefix||'')+String(t)+(tk.suffix||'');
      } else {
        const xi = +(($('xColSelect')||{}).value);
        const xv = columns[xi] ? columns[xi].values.map(parseFloat) : [];
        const r = xv.findIndex(x => isFinite(x) && Math.abs(x-rawVal) <= Math.abs(rawVal)*1e-9 + 1e-12);
        if(r>=0 && lab[r]!==undefined && lab[r]!=='') return (tk.prefix||'')+String(lab[r])+(tk.suffix||'');
      }
    }

    if(scaleObj && scaleObj.type==='category' && typeof scaleObj.getLabelForValue==='function'){
      rawVal = scaleObj.getLabelForValue(rawVal);
    }

    let numVal = typeof rawVal==='number' ? rawVal : parseFloat(rawVal);
    if(Number.isFinite(numVal) && pk.specialTicks && pk.specialTicks.length){
      const sp = pk.specialTicks.find(s => Number.isFinite(+s.value) && Math.abs(+s.value - numVal) <= Math.max(1e-10, Math.abs(numVal)*1e-7));
      if(sp && sp.label) return sp.label;
    }

    if(!Number.isFinite(numVal)) return (tk.prefix||'')+String(rawVal)+(tk.suffix||'');

    const mul = Number.isFinite(+pk.labelMul) && +pk.labelMul !== 0 ? +pk.labelMul : 1;
    const add = Number.isFinite(+pk.labelAdd) ? +pk.labelAdd : 0;
    numVal = numVal * mul + add;

    const tr = (scaleObj && scaleObj.chart && scaleObj.chart._psTransforms && scaleObj.chart._psTransforms[k]) || null;
    const scType = tr ? tr.scaleType : (o.scale || (scaleObj && scaleObj.type) || 'linear');
    const isLogLike = (scaleObj && scaleObj.type === 'logarithmic') || ['log','ln','log2'].includes(scType);
    let axisSpan = 0;
    if(scaleObj && Number.isFinite(scaleObj.max) && Number.isFinite(scaleObj.min)){
      const rMin = (tr && tr.needsCustomTransform) ? tr.inv(scaleObj.min) : scaleObj.min;
      const rMax = (tr && tr.needsCustomTransform) ? tr.inv(scaleObj.max) : scaleObj.max;
      if(Number.isFinite(rMin) && Number.isFinite(rMax)) axisSpan = Math.abs(rMax - rMin);
      else axisSpan = Math.abs(scaleObj.max - scaleObj.min);
    }
    if(!isLogLike && axisSpan > 0 && Math.abs(numVal) <= axisSpan * 1e-11) numVal = 0;

    const fmt = (pk.fmt && pk.fmt !== 'inherit') ? pk.fmt : (tk.fmt || 'auto');
    const dec = (o.dec !== undefined) ? o.dec : (tk.dec !== undefined ? tk.dec : undefined);
    const prefix = pk.prefix !== undefined ? pk.prefix : (tk.prefix || '');
    const suffix = pk.suffix !== undefined ? pk.suffix : (tk.suffix || '');

    const fmtPow10Val = (val) => {
      if(val === 0) return '0';
      const sign = val < 0 ? '-' : '';
      const av = Math.abs(val);
      const e = Math.log10(av), re = Math.round(e);
      if(Math.abs(e - re) < 1e-6) return sign + '10' + toSup(re);
      const ef = Math.floor(e);
      const cRaw = av / Math.pow(10, ef);
      const cStr = (dec !== undefined) ? cRaw.toFixed(dec) : String(+cRaw.toPrecision(3));
      return sign + cStr + '×10' + toSup(ef);
    };

    let txt = null;
    if(fmt === 'pow10'){
      txt = fmtPow10Val(numVal);
    } else if(fmt === 'pi'){
      txt = formatRatioPi(numVal);
    } else if(fmt && fmt !== 'auto' && window._psTickUI && window._psTickUI.fmtNum){
      txt = window._psTickUI.fmtNum(numVal, { fmt, dec });
    }

    if(txt === null){
      if(dec !== undefined){
        txt = (numVal === 0 ? 0 : numVal).toFixed(dec);
      } else {
        const av = Math.abs(numVal);
        if(av === 0) txt = '0';
        else if((isLogLike && (av >= 1e4 || av < 1e-2)) || av >= 1e6 || av < 1e-4) txt = fmtPow10Val(numVal);
        else txt = String(+numVal.toPrecision(7));
      }
    }
    return prefix + txt + suffix;
  }

  /* ---- Build smart real-unit major ticks for transformed or broken scales ---- */
  function buildRealTicksForTransform(tr, sMinT, sMaxT, scaleObj){
    const ms = tr.ms;
    const entries = [];
    const pushReal = (v, prio, isBreakEdge) => {
      const t = tr.fwd(v);
      if(Number.isFinite(t) && t >= sMinT - 1e-9 && t <= sMaxT + 1e-9){
        const idx = entries.findIndex(x => Math.abs(x.v - v) <= Math.max(1e-11, Math.abs(v)*1e-8));
        if(idx < 0) entries.push({ v, t, prio: prio||1, isBreakEdge: !!isBreakEdge });
        else {
          if((prio||1) > entries[idx].prio) entries[idx].prio = prio||1;
          if(isBreakEdge) entries[idx].isBreakEdge = true;
        }
      }
    };

    const addSegTicks = (rLo, rHi, stepOverride) => {
      if(!(Number.isFinite(rLo) && Number.isFinite(rHi)) || rLo === rHi) return;
      const lo = Math.min(rLo, rHi), hi = Math.max(rLo, rHi);
      if(tr.scaleType === 'prob'){
        const pTicks = ms.isPct
          ? [0.01,0.1,0.5,1,2,5,10,20,30,40,50,60,70,80,90,95,98,99,99.5,99.9,99.99]
          : [0.0001,0.001,0.005,0.01,0.02,0.05,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.95,0.98,0.99,0.995,0.999,0.9999];
        const coreP = ms.isPct ? new Set([0.1,1,5,10,50,90,95,99,99.9]) : new Set([0.001,0.01,0.05,0.1,0.5,0.9,0.95,0.99,0.999]);
        pTicks.forEach(p=>{ if(p >= lo - 1e-12 && p <= hi + 1e-12) pushReal(p, coreP.has(p)?2:1); });
        return;
      }
      if(tr.scaleType === 'logit'){
        const lTicks = ms.isPct
          ? [0.1,0.5,1,2,5,10,25,50,75,90,95,98,99,99.5,99.9]
          : [0.001,0.005,0.01,0.02,0.05,0.1,0.25,0.5,0.75,0.9,0.95,0.98,0.99,0.995,0.999];
        const coreL = ms.isPct ? new Set([0.1,1,5,10,50,90,95,99,99.9]) : new Set([0.001,0.01,0.05,0.1,0.5,0.9,0.95,0.99,0.999]);
        lTicks.forEach(p=>{ if(p >= lo - 1e-12 && p <= hi + 1e-12) pushReal(p, coreL.has(p)?2:1); });
        return;
      }
      if(tr.scaleType === 'log' || tr.scaleType === 'ln' || tr.scaleType === 'log2'){
        if(!(lo > 0)) return;
        const base = tr.scaleType === 'log2' ? 2 : (tr.scaleType === 'ln' ? Math.E : 10);
        const eMin = Math.floor(Math.log(lo) / Math.log(base));
        const eMax = Math.ceil(Math.log(hi) / Math.log(base));
        const spanE = eMax - eMin;
        if(tr.scaleType === 'log'){
          for(let e=eMin; e<=eMax; e++){
            const p = Math.pow(10, e);
            if(p >= lo*(1-1e-9) && p <= hi*(1+1e-9)) pushReal(+p.toPrecision(12), 2);
            if(spanE <= 3) [2,5].forEach(m=>{ const mv=m*p; if(mv>=lo&&mv<=hi) pushReal(+mv.toPrecision(12), 1); });
          }
        } else if(tr.scaleType === 'log2'){
          const stride = Math.max(1, Math.ceil(spanE / 9));
          for(let e=eMin; e<=eMax; e+=stride){
            const p = Math.pow(2, e);
            if(p >= lo*(1-1e-9) && p <= hi*(1+1e-9)) pushReal(+p.toPrecision(12), 2);
          }
        } else {
          const dec0 = Math.floor(Math.log10(lo)), dec1 = Math.ceil(Math.log10(hi));
          const mults = (dec1 - dec0 <= 2) ? [1,2,3,5,7] : [1,2,5];
          for(let d=dec0; d<=dec1; d++){
            mults.forEach(m=>{ const mv=m*Math.pow(10,d); if(mv>=lo*(1-1e-9)&&mv<=hi*(1+1e-9)) pushReal(+mv.toPrecision(12), m===1?2:1); });
          }
        }
        return;
      }
      if(tr.scaleType === 'reciprocal'){
        const u0 = ms.fwd(lo), u1 = ms.fwd(hi);
        if(!(Number.isFinite(u0) && Number.isFinite(u1))) return;
        const count = 6;
        for(let i=0;i<=count;i++){
          const u = u0 + (u1-u0)*i/count;
          const rv = ms.inv(u);
          if(Number.isFinite(rv) && rv!==0) pushReal(+rv.toPrecision(3), 1);
        }
        return;
      }
      const anchor = Number.isFinite(+tr.pk.tickAnchor) ? +tr.pk.tickAnchor : 0;
      const step = (stepOverride > 0) ? stepOverride : niceBase((hi - lo) / (tr.hasBreaks ? 4 : 6));
      if(!(step > 0)) return;
      const k0 = Math.ceil((lo - anchor) / step - 1e-9);
      const k1 = Math.floor((hi - anchor) / step + 1e-9);
      for(let i=k0; i<=Math.min(k0+80, k1); i++){
        const vv = +(anchor + i*step).toPrecision(12);
        pushReal(vv, 1);
      }
    };

    if(!tr.hasBreaks){
      addSegTicks(ms.inv(sMinT), ms.inv(sMaxT), tr.o.step);
    } else {
      const sb = tr.activeBreaks;
      const tBounds = [sMinT];
      sb.forEach(b=>{ if(b.tStart > sMinT && b.tEnd < sMaxT){ tBounds.push(b.tStart, b.tEnd); } });
      tBounds.push(sMaxT);
      for(let i=0; i<tBounds.length; i+=2){
        const ta = tBounds[i], tb = tBounds[i+1];
        const segIdx = Math.floor(i/2);
        const stepOv = segIdx === 0 ? tr.o.step : (sb[segIdx-1] && sb[segIdx-1].stepAfter ? sb[segIdx-1].stepAfter : tr.o.step);
        const ra = tr.inv(ta), rb = tr.inv(tb);
        addSegTicks(ra, rb, stepOv);
        if(i>0 && Number.isFinite(ra)) pushReal(ra, 2, true);
        if(i+1 < tBounds.length-1 && Number.isFinite(rb)) pushReal(rb, 2, true);
      }
    }

    const spList = tr.pk.specialTicks || [];
    const spanT = Math.max(1e-9, Math.abs(sMaxT - sMinT));
    if(spList.length){
      const kept = [];
      entries.forEach(item=>{
        const conflict = spList.some(sp=>sp && sp.hideRegular && Number.isFinite(+sp.value) && Math.abs(tr.fwd(+sp.value) - item.t) < spanT*0.04);
        if(!conflict) kept.push(item);
      });
      entries.length = 0; kept.forEach(x=>entries.push(x));
      spList.forEach(sp=>{ if(sp && Number.isFinite(+sp.value)) pushReal(+sp.value, 3, false); });
    }

    let finalEntries = entries;
    if(!tr.pk.showAll && finalEntries.length > 2){
      const horiz = (tr.k === 'x' || tr.k === 'x2');
      const lSize = (tr.o && tr.o.lSize) || 11;
      const rotDeg = tr.o && tr.o.rot !== undefined ? tr.o.rot : (tr.pk.rot !== undefined ? tr.pk.rot : 0);
      const rotRad = (rotDeg * Math.PI) / 180;
      const ch = scaleObj && scaleObj.chart;
      const axisPx = scaleObj
        ? (horiz ? (scaleObj.width || (ch && ch.width ? ch.width * 0.78 : 560)) : (scaleObj.height || (ch && ch.height ? ch.height * 0.72 : 340)))
        : (horiz ? 560 : 340);
      const withPx = finalEntries.map((item, ord)=>{
        const lbl = String(formatAxisTick(tr.k, item.v, ord, scaleObj) || '');
        const rawW = Math.max(20, lbl.length * lSize * 0.62 + 8);
        const foot = horiz
          ? Math.max(20, Math.abs(Math.cos(rotRad)) * rawW + Math.abs(Math.sin(rotRad)) * lSize * 1.35)
          : Math.max(17, Math.abs(Math.sin(rotRad)) * rawW + Math.abs(Math.cos(rotRad)) * lSize * 1.45);
        const px = ((item.t - sMinT) / spanT) * axisPx;
        return { item, px, half: foot * 0.5 };
      });
      withPx.sort((a,b)=>(b.item.prio - a.item.prio) || (a.item.t - b.item.t));
      const kept = [];
      withPx.forEach(cand=>{
        const conflict = kept.some(ex => Math.abs(ex.px - cand.px) < (ex.half + cand.half + 5));
        if(!conflict) kept.push(cand);
      });
      kept.sort((a,b)=>a.item.t - b.item.t);
      finalEntries = kept.map(k2=>k2.item);
    } else {
      finalEntries.sort((a,b)=>a.t - b.t);
    }

    return finalEntries.map(it=>({ value:it.t, _psReal:it.v, _psBreakEdge:it.isBreakEdge })).filter(x=>Number.isFinite(x.value));
  }

  /* ---- Compute minor tick coordinates cleanly per scale/break ---- */
  function computeMinorPixels(c, s, k, count){
    const out = [];
    if(!s || !(count>0) || s.type==='category' || s.type==='time' || s.type==='timeseries') return out;
    const tr = c._psTransforms && c._psTransforms[k];
    const lo = Math.min(s.min, s.max), hi = Math.max(s.min, s.max);
    const majPx = (s.ticks||[]).map(t => s.getPixelForValue(t.value)).filter(Number.isFinite);
    const nearMajor = p => majPx.some(mp => Math.abs(mp - p) < 1.5);
    const insideBreakGap = t => tr && tr.hasBreaks && tr.activeBreaks.some(b => t > b.tStart + 1e-9 && t < b.tEnd - 1e-9);

    if(s.type === 'logarithmic' || (tr && (tr.scaleType==='log'||tr.scaleType==='ln'||tr.scaleType==='log2'))){
      const isLog2 = tr && tr.scaleType==='log2';
      const rLo = tr ? tr.inv(s.min) : s.min, rHi = tr ? tr.inv(s.max) : s.max;
      const a = Math.min(rLo,rHi), b = Math.max(rLo,rHi);
      if(!(a>0)) return out;
      if(isLog2){
        for(let e=Math.floor(Math.log2(a)); e<=Math.ceil(Math.log2(b)); e++){
          const p0=Math.pow(2,e), p1=p0*2;
          for(let m=1; m<=count; m++){
            const mv = p0 + (p1-p0)*m/(count+1);
            const t = tr ? tr.fwd(mv) : mv;
            if(insideBreakGap(t)) continue;
            const px = s.getPixelForValue(t);
            if(Number.isFinite(px) && !nearMajor(px)) out.push(px);
          }
        }
      } else {
        for(let d=Math.floor(Math.log10(a)); d<=Math.ceil(Math.log10(b)); d++){
          for(let m=2; m<=9; m++){
            const mv = m * Math.pow(10, d);
            if(mv<a || mv>b) continue;
            const t = tr ? tr.fwd(mv) : mv;
            if(insideBreakGap(t)) continue;
            const px = s.getPixelForValue(t);
            if(Number.isFinite(px) && !nearMajor(px)) out.push(px);
          }
        }
      }
      return out;
    }

    const tVals = (s.ticks||[]).map(t=>t.value).filter(Number.isFinite).sort((a,b)=>a-b);
    if(tVals.length < 2) return out;
    for(let i=0; i<tVals.length-1; i++){
      const t0 = tVals[i], t1 = tVals[i+1];
      if(tr && tr.hasBreaks && tr.activeBreaks.some(b => (t0 <= b.tStart+1e-9 && t1 >= b.tEnd-1e-9) || insideBreakGap((t0+t1)/2))) continue;
      for(let m=1; m<=count; m++){
        const mv = t0 + (t1 - t0) * m / (count + 1);
        if(mv < lo - 1e-9 || mv > hi + 1e-9 || insideBreakGap(mv)) continue;
        const px = s.getPixelForValue(mv);
        if(Number.isFinite(px) && !nearMajor(px)) out.push(px);
      }
    }
    return out;
  }

  /* ---- Helper: Check whether axis k needs nonlinear / break ownership ---- */
  window._psAxisMasterManaged = k => {
    const o = window._psAxis && window._psAxis[k];
    const br = getActiveBreaks(k);
    const st = o && o.scale;
    const pk = ensurePro(k);
    return !!(br.length || (st && st!=='linear' && st!=='log') || (o && (o.step!==undefined||o.dec!==undefined||o.min!==undefined||o.max!==undefined||o.minor||o.tickDir||o.mirrorMode||o.spineMode==='zero'||o.zeroLine)) || pk.specialTicks.length || pk.refLines.length || (pk.fmt&&pk.fmt!=='inherit') || pk.labelMul || pk.labelAdd || pk.tickAnchor!==undefined);
  };
  window._psAxisMasterUseLog10 = k => {
    const o = window._psAxis && window._psAxis[k];
    const br = getActiveBreaks(k);
    if(br.length) return false;
    const st = o ? o.scale : (k==='y' && $('logY') && $('logY').checked ? 'log' : 'linear');
    return st === 'log';
  };
  window._psAxisMasterOwnsBreak = c => {
    if(!c || !c.canvas || c.canvas.id!=='mainChart') return false;
    return KEYS.some(k => getActiveBreaks(k).length > 0 || (window._psAxis[k] && window._psAxis[k].scale && !['linear','log'].includes(window._psAxis[k].scale)));
  };
  window._psAxisMasterInv = (k, v, c) => {
    c = c || window.chart;
    const tr = c && c._psTransforms && c._psTransforms[k];
    if(tr && tr.needsCustomTransform) return tr.inv(v);
    if(window.PS83 && window.PS83._origInv) return window.PS83._origInv(k, v, c);
    return v;
  };
  window._psAxisMasterFwd = (k, v, c) => {
    c = c || window.chart;
    const tr = c && c._psTransforms && c._psTransforms[k];
    return (tr && tr.needsCustomTransform) ? tr.fwd(v) : v;
  };
  window._psAxisMasterFmt = (k, val, idx, sc) => formatAxisTick(k, val, idx, sc);
  if(window.PS83 && !window.PS83._origInv){
    window.PS83._origInv = window.PS83.inv;
    window.PS83.inv = (k,v,c) => window._psAxisMasterInv(k,v,c);
  }

  /* ---- Resolve effective tick & mirror configuration combining per-axis + global Graph Setup ---- */
  function resolvedStyle(k){
    const o = (window._psAxis && window._psAxis[k]) || {};
    const pk = ensurePro(k);
    const gs = window._psStyle || {};
    const frameOn = !!(window._psAxisFrame && window._psAxisFrame.on) || !!gs.frame;
    const tickDir = (pk.tickDir && pk.tickDir!=='inherit') ? pk.tickDir : (o.tickDir || gs.tickDir || ((gs.minor||gs.mirror)?'out':(frameOn?'in':undefined)));
    const minorCount = (o.minor !== undefined && o.minor > 0) ? o.minor : (gs.minor ? (gs.minorN || 4) : 0);
    const minorDir = (pk.minorDir && pk.minorDir!=='match') ? pk.minorDir : (tickDir || 'out');
    const tickLen = o.tickLen !== undefined ? o.tickLen : (gs.tickLen !== undefined ? gs.tickLen : 5);
    const minorLen = pk.minorLen !== undefined ? pk.minorLen : Math.max(2, Math.round(tickLen * 0.55));
    const mirrorMode = (pk.mirrorMode && pk.mirrorMode!=='inherit') ? pk.mirrorMode : (gs.mirror ? (tickDir==='in'?'ticksIn':(tickDir==='both'?'ticksBoth':'ticksOut')) : (frameOn ? 'ticksIn' : 'none'));
    let inkDef = '#333333';
    try{ inkDef = (window._psInkSet ? window._psInkSet().ink : (getComputedStyle(document.body).getPropertyValue('--ink') || '#333333').trim()) || '#333333'; }catch(_){}
    const spineColor = o.lineC || gs.axisColor || inkDef;
    const spineW = o.lineW !== undefined ? o.lineW : (gs.axisWidth || 1);
    return { o, pk, gs, frameOn, tickDir, minorCount, minorDir, tickLen, minorLen, mirrorMode, spineColor, spineW };
  }

  /* ---- Master Chart.js Plugin ---- */
  Chart.register({
    id: 'psAxisMasterPro',
    beforeInit(c){
      try{
        if(!c.canvas || c.canvas.id !== 'mainChart' || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
        const cfgOpts = c.config && c.config.options;
        const sc = cfgOpts && cfgOpts.scales;
        if(!sc) return;
        let anyTransform = false;
        KEYS.forEach(k=>{
          const s = sc[k], o = window._psAxis[k], pk = ensurePro(k);
          if(!s) return;
          if(s.type !== 'category'){
            if(window._psAxisMasterUseLog10(k)) s.type = 'logarithmic';
            else if(o && o.scale && o.scale !== 'log') s.type = 'linear';
          }
          if((o && o.scale && !['linear','log'].includes(o.scale)) || getActiveBreaks(k).length){
            anyTransform = true;
          }
          const { mirrorMode } = resolvedStyle(k);
          if(mirrorMode === 'labels' && !window._psLegendProReg){
            cfgOpts.layout = cfgOpts.layout || {};
            const curPad = (cfgOpts.layout.padding && typeof cfgOpts.layout.padding === 'object') ? cfgOpts.layout.padding : { top:6, right:6, bottom:6, left:6 };
            cfgOpts.layout.padding = Object.assign({ top:10, right:10, bottom:6, left:6 }, curPad);
            if(k==='x') cfgOpts.layout.padding.top = Math.max(cfgOpts.layout.padding.top || 0, 22);
            if(k==='y' && !sc.y1) cfgOpts.layout.padding.right = Math.max(cfgOpts.layout.padding.right || 0, 42);
          }
          if(pk.specialTicks && pk.specialTicks.length){
            s.ticks = s.ticks || {};
            const baseCol = (typeof s.ticks.color === 'string') ? s.ticks.color : '#444444';
            const baseFont = (s.ticks.font && typeof s.ticks.font === 'object') ? Object.assign({}, s.ticks.font) : { size: (o&&o.lSize)||11 };
            s.ticks.color = ctx => {
              const t = ctx && ctx.tick;
              if(!t) return baseCol;
              const tr = c._psTransforms && c._psTransforms[k];
              const rVal = t._psReal !== undefined ? t._psReal : (tr && tr.needsCustomTransform ? tr.inv(t.value) : t.value);
              const sp = pk.specialTicks.find(sp => Number.isFinite(+sp.value) && Math.abs(+sp.value - rVal) <= Math.max(1e-10, Math.abs(rVal)*1e-7));
              return (sp && sp.color) ? sp.color : baseCol;
            };
            s.ticks.font = ctx => {
              const t = ctx && ctx.tick;
              if(!t) return baseFont;
              const tr = c._psTransforms && c._psTransforms[k];
              const rVal = t._psReal !== undefined ? t._psReal : (tr && tr.needsCustomTransform ? tr.inv(t.value) : t.value);
              const sp = pk.specialTicks.find(sp => Number.isFinite(+sp.value) && Math.abs(+sp.value - rVal) <= Math.max(1e-10, Math.abs(rVal)*1e-7));
              return (sp && sp.bold) ? Object.assign({}, baseFont, { weight:'bold' }) : baseFont;
            };
          }
        });
        if(anyTransform){
          cfgOpts.plugins = cfgOpts.plugins || {};
          cfgOpts.plugins.tooltip = cfgOpts.plugins.tooltip || {};
          cfgOpts.plugins.tooltip.callbacks = Object.assign({}, cfgOpts.plugins.tooltip.callbacks || {}, {
            label(ctx){
              const ds = ctx.dataset || {};
              const orig = (ds._psOrigScale && ds._psOrigScale[ctx.dataIndex] !== undefined) ? ds._psOrigScale[ctx.dataIndex] : ctx.raw;
              const nm = (ds.label || '') + (ds.label ? ': ' : '');
              if(orig && typeof orig === 'object' && orig.x !== undefined && orig.y !== undefined){
                const fx = Number.isFinite(+orig.x) ? +Number(orig.x).toPrecision(6) : orig.x;
                const fy = Number.isFinite(+orig.y) ? +Number(orig.y).toPrecision(6) : orig.y;
                return `${nm}(${fx}, ${fy})`;
              }
              const v = (orig && typeof orig === 'object') ? orig.y : orig;
              return nm + (Number.isFinite(+v) ? +Number(v).toPrecision(6) : String(v));
            }
          });
        }
      }catch(e){}
    },
    beforeUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
      const sc = c.options && c.options.scales;
      if(!sc) return;
      const rxAll = resolvedStyle('x'), ryAll = resolvedStyle('y');
      const boxFrameAll = !!(rxAll.frameOn || ryAll.frameOn);

      const transforms = c._psTransforms = {};
      KEYS.forEach(k => { if(sc[k]) transforms[k] = buildAxisTransform(c, k); });

      const anyTransform = Object.values(transforms).some(t => t.needsCustomTransform);
      if(anyTransform){
        (c.data.datasets || []).forEach(ds=>{
          if(!ds._psOrigScale) ds._psOrigScale = ds.data;
          const src = ds._psOrigScale;
          if(!Array.isArray(src)) return;
          const yKey = (ds.yAxisID === 'y1' && transforms.y1) ? 'y1' : 'y';
          const tx = transforms.x, ty = transforms[yKey];
          ds.data = src.map(e=>{
            if(e === null || e === undefined) return e;
            if(typeof e !== 'object') return (ty && ty.needsCustomTransform) ? ty.fwd(+e) : e;
            const res = Object.assign({}, e);
            if(tx && tx.needsCustomTransform && Number.isFinite(+e.x)) res.x = tx.fwd(+e.x);
            if(ty && ty.needsCustomTransform && Number.isFinite(+e.y)) res.y = ty.fwd(+e.y);
            return res;
          });
          ds._psScaledData = ds.data;
        });
      } else {
        (c.data.datasets || []).forEach(ds=>{
          if(ds._psOrigScale){ ds.data = ds._psOrigScale; delete ds._psOrigScale; }
          if(ds._psScaledData) delete ds._psScaledData;
        });
      }

      KEYS.forEach(k=>{
        const s = sc[k], tr = transforms[k];
        if(!s || !tr) return;
        const { o, pk, gs, tickDir, tickLen, mirrorMode, spineColor, spineW } = resolvedStyle(k);
        const isCat = s.type === 'category';

        if(o.title !== undefined && o.title !== '' && s.title){ s.title.display = true; s.title.text = o.title; }
        if(!isCat){
          if(o.min !== undefined){
            const vMin = tr.needsCustomTransform ? tr.fwdBound(o.min) : o.min;
            if(Number.isFinite(vMin)) s.min = vMin;
          }
          if(o.max !== undefined){
            const vMax = tr.needsCustomTransform ? tr.fwdBound(o.max) : o.max;
            if(Number.isFinite(vMax)) s.max = vMax;
          }
          if(s.min !== undefined && s.max !== undefined && s.min > s.max){
            const tmp = s.min; s.min = s.max; s.max = tmp;
          }
          if(o.step !== undefined && !tr.needsCustomTransform && s.type !== 'logarithmic' && s.ticks){
            s.ticks.stepSize = o.step;
          }
        }
        if(o.reverse !== undefined) s.reverse = !!o.reverse;
        if(o.grid !== undefined && s.grid) s.grid.display = !!o.grid;

        const rot = o.rot !== undefined ? o.rot : (pk.rot !== undefined ? pk.rot : undefined);
        if(rot !== undefined && s.ticks){ s.ticks.minRotation = rot; s.ticks.maxRotation = rot; }
        if(pk.maxTicks !== undefined && s.ticks) s.ticks.maxTicksLimit = pk.maxTicks;
        if(s.ticks){
          if(pk.showAll) s.ticks.autoSkip = false;
          else {
            s.ticks.autoSkip = true;
            s.ticks.autoSkipPadding = (k==='x'||k==='x2') ? 8 : 5;
            if((k==='x'||k==='x2') && rot === undefined && s.ticks.maxRotation === undefined) s.ticks.maxRotation = 45;
          }
        }

        const spineSuppressed = boxFrameAll || (o.lineShow === false) || (pk.spineMode === 'none') || (pk.spineMode === 'zero') || !!(o.lineC || o.lineW !== undefined || gs.axisColor || gs.axisWidth);
        if(s.border) s.border.display = !spineSuppressed;
        if(s.grid) s.grid.drawTicks = !tickDir;
        if(s.ticks) s.ticks.padding = tickDir ? ((tickDir==='in'||tickDir==='none') ? 5 : (tickLen + 3)) : 3;

        const needCustomTicks = !isCat && (tr.needsCustomTransform || pk.tickAnchor !== undefined || (pk.specialTicks && pk.specialTicks.length));
        if(needCustomTicks){
          const abFn = function(scale){
            if(tr.needsCustomTransform || pk.tickAnchor !== undefined){
              scale.ticks = buildRealTicksForTransform(tr, scale.min, scale.max, scale);
              return;
            }
            const spList = pk.specialTicks || [];
            if(spList.length && scale.ticks){
              const span = Math.max(1e-9, scale.max - scale.min);
              const kept = scale.ticks.filter(t => !spList.some(sp => sp && sp.hideRegular && Number.isFinite(+sp.value) && Math.abs(+sp.value - t.value) < span*0.04));
              spList.forEach(sp => {
                if(sp && Number.isFinite(+sp.value) && +sp.value >= scale.min - 1e-9 && +sp.value <= scale.max + 1e-9){
                  if(!kept.some(t => Math.abs(t.value - +sp.value) < span*1e-6)) kept.push({ value: +sp.value });
                }
              });
              kept.sort((a,b)=>a.value-b.value);
              scale.ticks = kept;
            }
          };
          abFn._psAxisMasterTicks = true;
          s.afterBuildTicks = abFn;
        } else if(!isCat && s.type === 'logarithmic' && !pk.showAll){
          const logAbFn = function(scale){
            if(!scale || !Array.isArray(scale.ticks) || !(scale.max > 0) || !(scale.min > 0)) return;
            const decSpan = Math.log10(scale.max / scale.min);
            if(decSpan >= 3 && scale.ticks.length > 10){
              const decTicks = scale.ticks.filter(t=>{
                if(!(t.value > 0)) return false;
                const e = Math.log10(t.value);
                return Math.abs(e - Math.round(e)) < 1e-6;
              });
              if(decTicks.length >= 2) scale.ticks = decTicks;
            }
          };
          logAbFn._psAxisMasterTicks = true;
          s.afterBuildTicks = logAbFn;
        } else if(s.afterBuildTicks && s.afterBuildTicks._psAxisMasterTicks){
          delete s.afterBuildTicks;
        }

        const tk = (window._psTick && window._psTick[k]) || {};
        const curCb = s.ticks && s.ticks.callback;
        const hasForeignCb = (typeof curCb === 'function') && !curCb._psAxisMasterCb && !curCb._psTicksCb;
        const useCustomFmt = (!isCat && !hasForeignCb) || tr.needsCustomTransform || (pk.fmt && pk.fmt!=='inherit') || pk.labelMul || pk.labelAdd || pk.prefix || pk.suffix || pk.specialTicks.length || o.dec!==undefined || (tk.fmt&&tk.fmt!=='auto') || tk.dec!==undefined || tk.prefix || tk.suffix || (tk.labelsCol!==undefined&&tk.labelsCol!=='');
        if(useCustomFmt && s.ticks){
          const cbFn = function(v, idx){
            const tickObj = (this && this.ticks && this.ticks[idx]) || null;
            const realVal = (tickObj && tickObj._psReal !== undefined) ? tickObj._psReal : (tr.needsCustomTransform ? tr.inv(v) : v);
            return formatAxisTick(k, realVal, idx, this);
          };
          cbFn._psAxisMasterCb = true;
          s.ticks.callback = cbFn;
        }
      });
    },
    afterUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
      (c.data.datasets || []).forEach(ds=>{
        if(ds._psOrigScale){ ds._psScaledData = ds.data; ds.data = ds._psOrigScale; }
      });
      Object.values(c.scales || {}).forEach(scInst=>{
        if(!scInst || scInst._psSupDrawWrapped) return;
        const origDraw = scInst.draw;
        if(typeof origDraw !== 'function') return;
        scInst._psSupDrawWrapped = true;
        scInst.draw = function(){
          const ctx = this.ctx;
          if(!ctx || ctx._isSvgCtx || typeof window._psFillRichText !== 'function'){
            return origDraw.apply(this, arguments);
          }
          const hadOwn = Object.prototype.hasOwnProperty.call(ctx, 'fillText');
          const origFill = ctx.fillText;
          ctx.fillText = function(text, x, y){
            if(arguments.length <= 3) return window._psFillRichText(ctx, text, x, y, origFill);
            return origFill.apply(ctx, arguments);
          };
          try { return origDraw.apply(this, arguments); }
          finally { if(hadOwn) ctx.fillText = origFill; else delete ctx.fillText; }
        };
      });
    },
    beforeDatasetsUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
      (c.data.datasets || []).forEach(ds=>{
        if(ds._psScaledData && ds._psOrigScale){ ds.data = ds._psScaledData; }
      });
    },
    beforeDatasetsDraw(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || !c.chartArea) return;
      const ctx = c.ctx, ca = c.chartArea;
      const trs = c._psTransforms || {};

      KEYS.forEach(k=>{
        const s = c.scales && c.scales[k]; if(!s) return;
        const { o, pk, gs, minorCount } = resolvedStyle(k);
        const horiz = (k === 'x');
        const tr = trs[k];

        if(pk.refLines && pk.refLines.length){
          ctx.save();
          ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right-ca.left, ca.bottom-ca.top); ctx.clip();
          pk.refLines.forEach(rl=>{
            if(!rl || rl.on === false || !rl.isBand || !Number.isFinite(+rl.value) || !Number.isFinite(+rl.valueTo)) return;
            const v1 = tr && tr.needsCustomTransform ? tr.fwdBound(+rl.value) : +rl.value;
            const v2 = tr && tr.needsCustomTransform ? tr.fwdBound(+rl.valueTo) : +rl.valueTo;
            const p1 = s.getPixelForValue(v1), p2 = s.getPixelForValue(v2);
            if(!Number.isFinite(p1) || !Number.isFinite(p2)) return;
            ctx.fillStyle = (rl.color || '#2563eb') + '22';
            if(horiz) ctx.fillRect(Math.min(p1,p2), ca.top, Math.abs(p2-p1), ca.bottom-ca.top);
            else ctx.fillRect(ca.left, Math.min(p1,p2), ca.right-ca.left, Math.abs(p2-p1));
          });
          ctx.restore();
        }

        const mGridOn = !!o.minorGrid || (k!=='y1' && !!gs.minorGrid);
        if(mGridOn && minorCount > 0){
          const mPxs = computeMinorPixels(c, s, k, minorCount);
          if(mPxs.length){
            ctx.save();
            ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right-ca.left, ca.bottom-ca.top); ctx.clip();
            ctx.strokeStyle = pk.minorGridColor || o.gridC || gs.minorGridColor || 'rgba(128,128,128,0.16)';
            ctx.lineWidth = pk.minorGridW || 0.7;
            if(ctx.setLineDash) ctx.setLineDash(DASH_MAP[pk.minorGridD || 'dot'] || [2,3]);
            ctx.beginPath();
            mPxs.forEach(px=>{ if(horiz){ ctx.moveTo(px,ca.top); ctx.lineTo(px,ca.bottom); } else { ctx.moveTo(ca.left,px); ctx.lineTo(ca.right,px); } });
            ctx.stroke(); ctx.restore();
          }
        }

        if(o.zeroLine){
          const zVal = tr && tr.needsCustomTransform ? tr.fwd(0) : 0;
          const pz = Number.isFinite(zVal) ? s.getPixelForValue(zVal) : NaN;
          if(Number.isFinite(pz) && ((horiz && pz>=ca.left && pz<=ca.right) || (!horiz && pz>=ca.top && pz<=ca.bottom))){
            ctx.save();
            ctx.strokeStyle = o.zeroLineC || '#111827';
            ctx.lineWidth = o.zeroLineW || 1.3;
            ctx.beginPath();
            if(horiz){ ctx.moveTo(pz,ca.top); ctx.lineTo(pz,ca.bottom); } else { ctx.moveTo(ca.left,pz); ctx.lineTo(ca.right,pz); }
            ctx.stroke(); ctx.restore();
          }
        }
      });
    },
    afterDatasetsDraw(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || !c.chartArea || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
      const ctx = c.ctx, ca = c.chartArea;
      const trs = c._psTransforms || {};

      KEYS.forEach(k=>{
        const s = c.scales && c.scales[k]; if(!s) return;
        const pk = ensurePro(k); if(!pk.refLines || !pk.refLines.length) return;
        const tr = trs[k], horiz = k==='x';
        ctx.save();
        ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right-ca.left, ca.bottom-ca.top); ctx.clip();
        pk.refLines.forEach(rl=>{
          if(!rl || rl.on===false || !Number.isFinite(+rl.value)) return;
          const v1 = tr && tr.needsCustomTransform ? tr.fwdBound(+rl.value) : +rl.value;
          const p1 = s.getPixelForValue(v1);
          if(!Number.isFinite(p1)) return;
          ctx.strokeStyle = rl.color || '#dc2626';
          ctx.lineWidth = rl.width || 1.4;
          if(ctx.setLineDash) ctx.setLineDash(DASH_MAP[rl.dash || 'dash'] || [6,4]);
          const drawEdge = p => {
            ctx.beginPath();
            if(horiz){ ctx.moveTo(p,ca.top); ctx.lineTo(p,ca.bottom); } else { ctx.moveTo(ca.left,p); ctx.lineTo(ca.right,p); }
            ctx.stroke();
          };
          drawEdge(p1);
          if(rl.isBand && Number.isFinite(+rl.valueTo)){
            const v2 = tr && tr.needsCustomTransform ? tr.fwdBound(+rl.valueTo) : +rl.valueTo;
            const p2 = s.getPixelForValue(v2);
            if(Number.isFinite(p2)) drawEdge(p2);
          }
          if(rl.label){
            if(ctx.setLineDash) ctx.setLineDash([]);
            ctx.fillStyle = rl.color || '#dc2626';
            ctx.font = 'bold 11px sans-serif';
            const pos = rl.labelPos || 'end';
            if(horiz){
              ctx.textAlign = 'left'; ctx.textBaseline = 'top';
              const ly = pos==='start' ? ca.bottom-16 : (pos==='mid' ? (ca.top+ca.bottom)/2 : ca.top+6);
              ctx.fillText(rl.label, Math.min(ca.right-40, p1+5), ly);
            } else {
              ctx.textBaseline = 'bottom';
              const lx = pos==='start' ? ca.left+6 : (pos==='mid' ? (ca.left+ca.right)/2 : ca.right-6);
              ctx.textAlign = pos==='start' ? 'left' : (pos==='mid' ? 'center' : 'right');
              ctx.fillText(rl.label, lx, Math.max(ca.top+14, p1-4));
            }
          }
        });
        ctx.restore();
      });
    },
    afterDraw(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || !c.chartArea || NOFRAME_CHART_TYPES.includes(c.config && c.config.type)) return;
      const ctx = c.ctx, ca = c.chartArea;
      const trs = c._psTransforms || {};
      const sx = c.scales.x, sy = c.scales.y;
      const topAxisOn = !!(window._psTop && window._psTop.on && c.scales.x2);

      let bg = '#ffffff';
      const ovBg = window._psExportBgOverride;
      if(ovBg && ovBg !== 'transparent'){
        bg = ovBg;
      } else {
        try{
          for(let el=c.canvas; el; el=el.parentElement){
            const col = getComputedStyle(el).backgroundColor;
            if(col && col!=='transparent' && !/rgba\(.*,\s*0\)$/.test(col)){ bg = col; break; }
          }
        }catch(_){}
      }
      let ink = '#333333';
      try{ ink = (window._psInkSet ? window._psInkSet().ink : (getComputedStyle(document.body).getPropertyValue('--ink') || '#333333').trim()) || '#333333'; }catch(_){}

      const rx = resolvedStyle('x'), ry = resolvedStyle('y');
      const boxFrameActive = !!(rx.frameOn || ry.frameOn);
      const snapCoord = (v, lw) => (lw <= 1.6) ? (Math.round(v) + 0.5) : v;
      const fw = Math.max(rx.spineW||1, ry.spineW||1);
      const fx0 = snapCoord(ca.left, fw), fy0 = snapCoord(ca.top, fw), fx1 = snapCoord(ca.right, fw), fy1 = snapCoord(ca.bottom, fw);
      if(boxFrameActive){
        ctx.save();
        ctx.strokeStyle = rx.spineColor || ry.spineColor || ink;
        ctx.lineWidth = fw;
        ctx.setLineDash([]);
        ctx.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
        ctx.restore();
      }

      KEYS.forEach(k=>{
        const tr = trs[k], s = c.scales[k];
        if(!tr || !tr.hasBreaks || !s) return;
        const horiz = k==='x';
        const rs = resolvedStyle(k);
        tr.activeBreaks.forEach(b=>{
          const p1 = s.getPixelForValue(b.tStart), p2 = s.getPixelForValue(b.tEnd);
          if(!Number.isFinite(p1) || !Number.isFinite(p2)) return;
          ctx.save();
          ctx.fillStyle = bg;
          if(horiz) ctx.fillRect(Math.min(p1,p2), ca.top+1, Math.abs(p2-p1), ca.bottom-ca.top-2);
          else ctx.fillRect(ca.left+1, Math.min(p1,p2), ca.right-ca.left-2, Math.abs(p2-p1));

          const mid = (p1 + p2) / 2;
          const drawSym = (cx0, cy0, isHoriz) => {
            ctx.strokeStyle = rs.spineColor || ink; ctx.lineWidth = Math.max(1.2, rs.spineW||1.2);
            if(b.style === 'wave'){
              ctx.beginPath();
              if(isHoriz){
                ctx.moveTo(cx0-5, cy0+6); ctx.quadraticCurveTo(cx0-2, cy0+1, cx0, cy0); ctx.quadraticCurveTo(cx0+2, cy0-1, cx0+5, cy0-6);
              } else {
                ctx.moveTo(cx0-6, cy0+5); ctx.quadraticCurveTo(cx0-1, cy0+2, cx0, cy0); ctx.quadraticCurveTo(cx0+1, cy0-2, cx0+6, cy0-5);
              }
              ctx.stroke();
            } else {
              const half = b.style === 'straight' ? 0 : 4;
              [-3, 3].forEach(d=>{
                ctx.beginPath();
                if(isHoriz){ ctx.moveTo(cx0+d-half, cy0+6); ctx.lineTo(cx0+d+half, cy0-6); }
                else { ctx.moveTo(cx0-6, cy0+d+half); ctx.lineTo(cx0+6, cy0+d-half); }
                ctx.stroke();
              });
            }
          };
          if(horiz){
            ctx.fillStyle = bg; ctx.fillRect(Math.min(p1,p2)-2, ca.bottom-3, Math.abs(p2-p1)+4, 6);
            drawSym(mid, ca.bottom, true);
            if((rs.frameOn || rs.mirrorMode!=='none') && !topAxisOn){
              ctx.fillRect(Math.min(p1,p2)-2, ca.top-3, Math.abs(p2-p1)+4, 6);
              drawSym(mid, ca.top, true);
            }
          } else if(k === 'y'){
            ctx.fillStyle = bg; ctx.fillRect(ca.left-3, Math.min(p1,p2)-2, 6, Math.abs(p2-p1)+4);
            drawSym(ca.left, mid, false);
            if((rs.frameOn || rs.mirrorMode!=='none') && !c.scales.y1){
              ctx.fillRect(ca.right-3, Math.min(p1,p2)-2, 6, Math.abs(p2-p1)+4);
              drawSym(ca.right, mid, false);
            }
          } else if(k === 'y1'){
            ctx.fillStyle = bg; ctx.fillRect(ca.right-3, Math.min(p1,p2)-2, 6, Math.abs(p2-p1)+4);
            drawSym(ca.right, mid, false);
          }
          ctx.restore();
        });
      });

      KEYS.forEach(k=>{
        const s = c.scales[k]; if(!s) return;
        const { o, pk, gs, tickDir, minorCount, minorDir, tickLen, minorLen, mirrorMode, spineColor, spineW } = resolvedStyle(k);
        const horiz = (k === 'x');
        const hasOpposite = (k==='x' && !topAxisOn) || (k==='y' && !c.scales.y1);
        const tw = Math.min(2, spineW);

        if(!boxFrameActive && o.lineShow !== false && pk.spineMode !== 'none' && pk.spineMode !== 'zero' && !!(o.lineC || o.lineW !== undefined || gs.axisColor || gs.axisWidth)){
          ctx.save();
          ctx.strokeStyle = spineColor; ctx.lineWidth = spineW;
          ctx.beginPath();
          if(horiz){ const ySp = snapCoord(ca.bottom, spineW); ctx.moveTo(fx0, ySp); ctx.lineTo(fx1, ySp); }
          else { const xSp = snapCoord(k==='y1' ? ca.right : ca.left, spineW); ctx.moveTo(xSp, fy0); ctx.lineTo(xSp, fy1); }
          ctx.stroke(); ctx.restore();
        }

        const drawTickMark = (pxRaw, dir, len, onMirror) => {
          if(!dir || dir==='none' || !(len>0)) return;
          const px = snapCoord(pxRaw, tw);
          if(horiz && (px < fx0 - 0.5 || px > fx1 + 0.5)) return;
          if(!horiz && (px < fy0 - 0.5 || px > fy1 + 0.5)) return;
          const base = horiz ? (onMirror ? fy0 : fy1) : ((k==='y1' || onMirror) ? fx1 : fx0);
          const outSign = horiz ? (onMirror ? -1 : 1) : ((k==='y1' || onMirror) ? 1 : -1);
          const d0 = (dir==='out'||dir==='both') ? outSign * len : 0;
          const d1 = (dir==='in'||dir==='both') ? -outSign * len : 0;
          ctx.beginPath();
          if(horiz){ ctx.moveTo(px, base+d0); ctx.lineTo(px, base+d1); }
          else { ctx.moveTo(base+d0, px); ctx.lineTo(base+d1, px); }
          ctx.stroke();
        };

        if(hasOpposite && mirrorMode !== 'none' && !boxFrameActive){
          ctx.save();
          ctx.strokeStyle = spineColor; ctx.lineWidth = spineW;
          ctx.beginPath();
          if(horiz){ ctx.moveTo(fx0, fy0); ctx.lineTo(fx1, fy0); }
          else { ctx.moveTo(fx1, fy0); ctx.lineTo(fx1, fy1); }
          ctx.stroke(); ctx.restore();
        }

        const mirrorTickDir = mirrorMode==='ticksIn' ? 'in' : (mirrorMode==='ticksOut' ? 'out' : (mirrorMode==='ticksBoth' ? 'both' : (mirrorMode==='labels' ? (tickDir==='in'?'in':'out') : 'none')));
        const mirrorMinorDir = (mirrorTickDir!=='none') ? mirrorTickDir : 'none';

        ctx.save();
        ctx.strokeStyle = spineColor;
        ctx.lineWidth = tw;
        ctx.lineCap = 'butt';

        const tr = trs[k];
        const lSize = o.lSize || 11;
        let prevMirPx = null, prevMirHalf = 0;
        const tickPairs = [];
        (s.ticks || []).forEach((t, idx)=>{
          let px;
          try{ px = (s.type==='category') ? s.getPixelForTick(idx) : s.getPixelForValue(t.value); }catch(_){ return; }
          if(!Number.isFinite(px)) return;
          if(tickDir) drawTickMark(px, tickDir, tickLen, false);
          if(hasOpposite && mirrorTickDir !== 'none') drawTickMark(px, mirrorTickDir, tickLen, true);
          if(hasOpposite && mirrorMode === 'labels') tickPairs.push({ t, idx, px });
        });
        if(tickPairs.length){
          tickPairs.sort((a,b)=>a.px - b.px);
          tickPairs.forEach(({ t, idx, px })=>{
            if(horiz && (px < ca.left - 2 || px > ca.right + 2)) return;
            if(!horiz && (px < ca.top - 2 || px > ca.bottom + 2)) return;
            const rVal = (t._psReal !== undefined) ? t._psReal : (tr && tr.needsCustomTransform ? tr.inv(t.value) : t.value);
            const lbl = String(formatAxisTick(k, rVal, idx, s) || '');
            if(!lbl) return;
            const fCss = lSize + 'px sans-serif';
            ctx.font = fCss;
            const spanPx = horiz ? ((ctx.measureText(lbl).width || lbl.length * lSize * 0.6) + 8) : (lSize * 1.45);
            const curHalf = spanPx * 0.5;
            if(prevMirPx !== null && Math.abs(px - prevMirPx) < (prevMirHalf + curHalf + 4)) return;
            prevMirPx = px; prevMirHalf = curHalf;
            ctx.save();
            ctx.fillStyle = o.lColor || spineColor;
            ctx.font = fCss;
            const richDraw = (typeof window._psFillRichText === 'function')
              ? (str, lx, ly) => window._psFillRichText(ctx, str, lx, ly)
              : (str, lx, ly) => ctx.fillText(str, lx, ly);
            if(horiz){
              ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
              richDraw(lbl, px, fy0 - (mirrorTickDir==='out'||mirrorTickDir==='both' ? tickLen+3 : 4));
            } else {
              ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
              richDraw(lbl, fx1 + (mirrorTickDir==='out'||mirrorTickDir==='both' ? tickLen+4 : 5), px);
            }
            ctx.restore();
          });
        }

        if(minorCount > 0 && s.type !== 'category'){
          const mPxs = computeMinorPixels(c, s, k, minorCount);
          mPxs.forEach(px=>{
            drawTickMark(px, minorDir, minorLen, false);
            if(hasOpposite && mirrorMinorDir !== 'none') drawTickMark(px, mirrorMinorDir, minorLen, true);
          });
        }

        if(pk.spineMode === 'zero'){
          const orth = horiz ? sy : sx;
          const orthK = horiz ? 'y' : 'x';
          const orthTr = trs[orthK];
          if(orth){
            const zCoord = (orthTr && orthTr.needsCustomTransform) ? orthTr.fwd(0) : 0;
            const zPx = Number.isFinite(zCoord) ? orth.getPixelForValue(zCoord) : NaN;
            if(Number.isFinite(zPx) && (horiz ? (zPx>=ca.top && zPx<=ca.bottom) : (zPx>=ca.left && zPx<=ca.right))){
              ctx.save();
              ctx.strokeStyle = spineColor; ctx.fillStyle = spineColor; ctx.lineWidth = Math.max(1.2, spineW);
              ctx.beginPath();
              if(horiz){ ctx.moveTo(ca.left, zPx); ctx.lineTo(ca.right, zPx); }
              else { ctx.moveTo(zPx, ca.bottom); ctx.lineTo(zPx, ca.top); }
              ctx.stroke();
              if(pk.spineArrow){
                ctx.beginPath();
                if(horiz){
                  ctx.moveTo(ca.right, zPx); ctx.lineTo(ca.right-8, zPx-4); ctx.lineTo(ca.right-8, zPx+4);
                } else {
                  ctx.moveTo(zPx, ca.top); ctx.lineTo(zPx-4, ca.top+8); ctx.lineTo(zPx+4, ca.top+8);
                }
                ctx.closePath(); ctx.fill();
              }
              ctx.restore();
            }
          }
        }
        ctx.restore();
      });
    }
  });

  /* ---- Rescale engine helper ---- */
  function rescaleAxis(k, mode, padPct){
    if(!window.chart || !chart.scales || !chart.scales[k]) return;
    const sc = chart.scales[k];
    if(sc.type === 'category') return;
    const o = window._psAxis[k] = Object.assign({}, window._psAxis[k] || {});
    if(mode === 'auto'){ delete o.min; delete o.max; delete o.step; return; }
    if(mode === 'equal' && chart.scales.x && chart.scales.y){
      const sx = chart.scales.x, sy = chart.scales.y, ca = chart.chartArea;
      const w=ca.right-ca.left, h=ca.bottom-ca.top, xr=sx.max-sx.min, yr=sy.max-sy.min;
      if(xr>0 && yr>0){
        const ppu=Math.min(w/xr,h/yr), nxr=w/ppu, nyr=h/ppu, cx=(sx.max+sx.min)/2, cy=(sy.max+sy.min)/2;
        window._psAxis.x = Object.assign({}, window._psAxis.x, { min:cx-nxr/2, max:cx+nxr/2 });
        window._psAxis.y = Object.assign({}, window._psAxis.y, { min:cy-nyr/2, max:cy+nyr/2 });
      }
      return;
    }
    let lo=Infinity, hi=-Infinity;
    (chart.data.datasets || []).forEach(ds=>{
      if(!ds || ds._isDynamicFit || ds._isFit) return;
      const onY1 = ds.yAxisID === 'y1';
      if(k==='y' && onY1) return; if(k==='y1' && !onY1) return;
      const arr = ds._psOrigScale || ds._psOrig || ds.data || [];
      arr.forEach(pt=>{
        const v = (pt&&typeof pt==='object') ? +pt[k==='y1'?'y':k] : (k==='y'?+pt:NaN);
        if(Number.isFinite(v)){ if(v<lo) lo=v; if(v>hi) hi=v; }
      });
    });
    if(!(hi>lo)) return;
    const p = Math.max(0, Math.min(50, Number(padPct)||5));
    const tr = buildAxisTransform(chart, k);
    if(tr.scaleType==='log'||tr.scaleType==='ln'||tr.scaleType==='log2'){
      if(lo<=0) return;
      const f = Math.pow(hi/lo, p/100); o.min = +(lo/f).toPrecision(6); o.max = +(hi*f).toPrecision(6);
    } else if(mode==='nice'){
      const st = niceBase((hi-lo)/6); o.min = Math.floor(lo/st)*st; o.max = Math.ceil(hi/st)*st;
    } else {
      const d = (hi-lo)*p/100; o.min = +(lo-d).toPrecision(6); o.max = +(hi+d).toPrecision(6);
    }
  }

  /* ---- Suggest empty break gaps for current axis ---- */
  function suggestBreakForAxis(k){
    if(!window.chart || !chart.data) return null;
    const v = [];
    chart.data.datasets.forEach(ds=>{
      if(!ds || ds._isDynamicFit || ds._psBand) return;
      const onY1 = ds.yAxisID === 'y1';
      if(k==='y'&&onY1) return; if(k==='y1'&&!onY1) return;
      const arr = ds._psOrigScale || ds._psOrig || ds.data || [];
      arr.forEach(pt=>{
        const val = (pt&&typeof pt==='object') ? +pt[k==='y1'?'y':k] : (k==='y'?+pt:NaN);
        if(Number.isFinite(val)) v.push(val);
      });
    });
    if(v.length < 4) return null;
    v.sort((a,b)=>a-b);
    const span = v[v.length-1] - v[0]; if(!(span>0)) return null;
    const found = [];
    for(let i=1; i<v.length; i++){
      const g = v[i] - v[i-1];
      if(g >= span * 0.20) found.push({ g, from:+(v[i-1]+g*0.08).toPrecision(6), to:+(v[i]-g*0.08).toPrecision(6) });
    }
    found.sort((a,b)=>b.g-a.g);
    return found.slice(0, 3);
  }

  /* ---- Unified Axis Master Pro Modal ---- */
  function openAxisMasterDialog(focus){
    if(!window.chart || !chart.scales || !chart.scales.x || !chart.scales.y){
      return setStatus('Plot an X/Y graph first, then open Axis Master Pro.');
    }
    const avail = KEYS.filter(k => chart.scales[k]);
    let curAx = (focus && avail.includes(focus)) ? focus : 'x';
    let curTab = 'sc';

    const workAx = {}, workPro = {};
    avail.forEach(k => {
      workAx[k] = Object.assign({}, window._psAxis[k] || {});
      workPro[k] = JSON.parse(JSON.stringify(ensurePro(k)));
      if(!workPro[k].breaks.length){
        const activeB = getActiveBreaks(k);
        if(activeB.length) workPro[k].breaks = JSON.parse(JSON.stringify(activeB));
      }
    });
    let frameOn = !!(window._psAxisFrame && window._psAxisFrame.on);

    const AX_NAMES = { x:'Bottom X Axis', y:'Left Y Axis', y1:'Right Y Axis (Layer 2)' };
    const TABS = [['sc','Scale'],['tk','Ticks & Labels'],['ln','Line & Ticks'],['gr','Grid & Zero'],['bk','Breaks'],['sp','Special Ticks'],['rl','Ref Lines']];
    const SCALES = [['linear','Linear (x)'],['log','Log10 (base 10)'],['ln','Natural Log (ln x)'],['log2','Log2 (binary)'],['reciprocal','Reciprocal (1/x)'],['sqrt','Square Root (√x)'],['square','Square (x²)'],['logit','Logit ln(p/(1-p))'],['prob','Probability (Probit)']];
    const FMTS = [['inherit','(Inherit Tick Labels dialog)'],['auto','Auto'],['fixed','Fixed decimals'],['sci','Scientific (1.23e+3)'],['pow10','Power Notation (10² / 10⁻¹)'],['pi','π Multiples (0, π/2, π)'],['eng','Engineering (e+3)'],['si','SI Prefix (k, M, m, µ, n)'],['percent','Percent (×100 %)'],['thousands','Thousands (1,234)'],['hms','Time (h:mm:ss)']];

    const readCurrentPane = ()=>{
      const o = workAx[curAx] = workAx[curAx] || {};
      const pk = workPro[curAx] = workPro[curAx] || { breaks:[], specialTicks:[], refLines:[] };
      const g = id => $('axm_' + id);
      if(curTab === 'sc' && g('Sc')){
        o.min = num(g('Mn').value); o.max = num(g('Mx').value);
        if(!g('Sc').disabled){
          o.scale = g('Sc').value;
          o.step = num(g('St').value);
          o.minor = Math.max(0, Math.min(9, parseInt(g('Mi').value, 10) || 0));
          pk.tickAnchor = num(g('Anc').value);
        }
        o.reverse = !!g('Rv').checked;
        pk.rescaleMode = g('Rsc').value;
        pk.padPct = num(g('Pad').value);
      } else if(curTab === 'tk' && g('LS')){
        o.lShow = !!g('LS').checked;
        o.title = g('Ti').value.trim();
        o.tSize = num(g('TS').value);
        o.tBold = !!g('TB').checked;
        if(g('TC').dataset.t==='1') o.tColor = g('TC').value;
        o.lSize = num(g('LZ').value);
        if(g('LC').dataset.t==='1') o.lColor = g('LC').value;
        o.rot = num(g('Rot').value);
        pk.fmt = g('Fmt').value;
        o.dec = num(g('Dec').value);
        pk.prefix = g('Pre').value;
        pk.suffix = g('Suf').value;
        pk.labelMul = num(g('Mul').value);
        pk.labelAdd = num(g('Add').value);
        pk.maxTicks = num(g('MaxT').value);
        pk.showAll = !!g('AllT').checked;
      } else if(curTab === 'ln' && g('LnS')){
        o.lineShow = !!g('LnS').checked;
        o.lineW = num(g('LnW').value);
        if(g('LnC').dataset.t==='1') o.lineC = g('LnC').value;
        pk.tickDir = g('TD').value;
        o.tickLen = num(g('TL').value);
        pk.minorDir = g('MD').value;
        pk.minorLen = num(g('ML').value);
        pk.mirrorMode = g('Mir').value;
        pk.spineMode = g('SpM').value;
        pk.spineArrow = !!g('SpA').checked;
        if(g('FrC')) frameOn = !!g('FrC').checked;
      } else if(curTab === 'gr' && g('Gr')){
        o.grid = !!g('Gr').checked;
        if(g('GC').dataset.t==='1') o.gridC = g('GC').value;
        o.gridW = num(g('GW').value);
        o.gridD = g('GD').value==='solid' ? undefined : g('GD').value;
        o.minorGrid = !!g('MGr').checked;
        if(g('MGC').dataset.t==='1') pk.minorGridColor = g('MGC').value;
        pk.minorGridW = num(g('MGW').value);
        pk.minorGridD = g('MGD').value;
        o.zeroLine = !!g('ZL').checked;
        if(g('ZLC').dataset.t==='1') o.zeroLineC = g('ZLC').value;
        o.zeroLineW = num(g('ZLW').value);
      } else if(curTab === 'bk'){
        const rows = [...document.querySelectorAll('.axm-brk-row')];
        pk.breaks = rows.map(r=>({
          on: r.querySelector('.bk-on').checked,
          from: parseFloat(r.querySelector('.bk-f').value),
          to: parseFloat(r.querySelector('.bk-t').value),
          gap: parseFloat(r.querySelector('.bk-g').value) || 3,
          style: r.querySelector('.bk-s').value || 'slant',
          stepAfter: num(r.querySelector('.bk-sa').value)
        })).filter(b => Number.isFinite(b.from) && Number.isFinite(b.to) && b.from !== b.to);
      } else if(curTab === 'sp'){
        const rows = [...document.querySelectorAll('.axm-sp-row')];
        pk.specialTicks = rows.map(r=>({
          value: parseFloat(r.querySelector('.sp-v').value),
          label: r.querySelector('.sp-l').value.trim(),
          color: r.querySelector('.sp-c').dataset.t==='1' ? r.querySelector('.sp-c').value : (r.querySelector('.sp-c').dataset.init||''),
          bold: r.querySelector('.sp-b').checked,
          hideRegular: r.querySelector('.sp-h').checked
        })).filter(sp => Number.isFinite(sp.value));
      } else if(curTab === 'rl'){
        const rows = [...document.querySelectorAll('.axm-rl-row')];
        pk.refLines = rows.map(r=>({
          on: r.querySelector('.rl-on').checked,
          isBand: r.querySelector('.rl-bnd').checked,
          value: parseFloat(r.querySelector('.rl-v').value),
          valueTo: num(r.querySelector('.rl-v2').value),
          label: r.querySelector('.rl-l').value.trim(),
          labelPos: r.querySelector('.rl-lp').value,
          dash: r.querySelector('.rl-d').value,
          color: r.querySelector('.rl-c').value,
          width: parseFloat(r.querySelector('.rl-w').value) || 1.4
        })).filter(rl => Number.isFinite(rl.value));
      }
    };

    const commitToLive = (keepOpen) => {
      readCurrentPane();
      const errs = [];
      avail.forEach(k=>{
        const o = workAx[k] || {}, pk = workPro[k] || {};
        if(o.min!==undefined && o.max!==undefined && o.min>=o.max){ errs.push(k.toUpperCase()+': From must be < To'); return; }
        if(['log','ln','log2'].includes(o.scale) && ((o.min!==undefined&&o.min<=0)||(o.max!==undefined&&o.max<=0))){ errs.push(k.toUpperCase()+': log scale requires > 0'); return; }
        window._psAxis[k] = Object.assign({}, o);
        window._psAxisPro[k] = JSON.parse(JSON.stringify(pk));
        const g = (window.graphs || [])[window.activeGraphIdx];
        if(g){
          g.axisBreak = g.axisBreak || {};
          if(pk.breaks && pk.breaks.length) g.axisBreak[k] = { on:true, from:pk.breaks[0].from, to:pk.breaks[0].to, gap:pk.breaks[0].gap };
          else if(g.axisBreak[k]) delete g.axisBreak[k];
        }
        if(pk.rescaleMode === 'equal') rescaleAxis(k, 'equal');
      });
      window._psAxisFrame = { on: !!frameOn };
      if(typeof window._psSetToolbarFrame === 'function') window._psSetToolbarFrame(!!frameOn);
      if($('logY') && workAx.y) $('logY').checked = (workAx.y.scale === 'log');
      if(typeof snapshotState === 'function' && !keepOpen) snapshotState();
      if(typeof plotGraph === 'function') plotGraph();
      if(typeof scheduleAutosave === 'function' && !keepOpen) scheduleAutosave();
      setStatus(errs.length ? ('Applied with warnings: ' + errs.join('; ')) : 'Axis Master Pro settings applied.');
    };

    const renderBody = () => {
      const box = $('axmBody'); if(!box) return;
      const sc = chart.scales[curAx], cat = !sc || sc.type === 'category', dis = cat ? ' disabled' : '';
      const o = workAx[curAx] || {}, pk = workPro[curAx] || {};
      const curSc = o.scale || (curAx==='y' && $('logY') && $('logY').checked ? 'log' : (sc&&sc.type==='logarithmic'?'log':'linear'));

      $('axmRail').innerHTML = avail.map(k=>{
        const ok = workAx[k]||{}, pkk = workPro[k]||{};
        const scN = ok.scale || (k==='y'&&$('logY')&&$('logY').checked?'log':'linear');
        const badges = [scN, (pkk.breaks&&pkk.breaks.length?pkk.breaks.length+' brk':''), (pkk.specialTicks&&pkk.specialTicks.length?pkk.specialTicks.length+' sp':'')].filter(Boolean).join(' · ');
        return `<button type="button" class="axm-axbtn${k===curAx?' active':''}" data-ax="${k}">${AX_NAMES[k]}<span class="axm-axsub">${esc(badges)}</span></button>`;
      }).join('') +
      `<div style="margin-top:8px;border-top:1px solid var(--line,#cbd5e1);padding-top:8px;display:flex;flex-direction:column;gap:4px;">`+
      `<button type="button" class="btn" id="axmCopyAll" title="Copy Tick, Line, Grid & Mirror look from selected axis to all axes">⧉ Copy Look → All</button>`+
      `<button type="button" class="btn" id="axmOriginBtn" title="Black box frame, inward ticks + minor ticks + mirror ticks, bold titles">★ Publication Look</button>`+
      `<button type="button" class="btn" id="axmTopAxBtn">⇅ Top X2 Units…</button></div>`;

      $('axmTabs').innerHTML = TABS.map(([id,lbl])=>`<button type="button" class="axm-tab${id===curTab?' active':''}" data-tab="${id}">${lbl}</button>`).join('');

      let h = '';
      if(curTab === 'sc'){
        const rng = cat ? 'categories' : (`${Number.isFinite(sc.min)?+Number((window._psAxisMasterInv?window._psAxisMasterInv(curAx,sc.min,chart):sc.min)).toPrecision(5):'—'} to ${Number.isFinite(sc.max)?+Number((window._psAxisMasterInv?window._psAxisMasterInv(curAx,sc.max,chart):sc.max)).toPrecision(5):'—'}`);
        h = `<div class="axm-box"><h4>Mathematical Scale & Domain</h4>`+
          `<div class="axm-row"><div class="axm-fld"><label>Scale Type</label><select class="num" style="width:100%" id="axm_Sc"${dis}>${SCALES.map(([v,n])=>`<option value="${v}"${curSc===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Rescale Mode</label><select class="num" style="width:100%" id="axm_Rsc">${[['normal','Manual / Auto'],['fit','Fit to Data + Pad %'],['nice','Tidy Nice Ticks'],['equal','Equal 1:1 (X & Y)']].map(([v,n])=>`<option value="${v}"${(pk.rescaleMode||'normal')===v?' selected':''}>${n}</option>`).join('')}</select></div></div>`+
          `<div class="axm-row"><div class="axm-fld"><label>From</label><input class="num" style="width:100%" id="axm_Mn" value="${o.min===undefined?'':esc(o.min)}" placeholder="auto"${dis}></div>`+
          `<div class="axm-fld"><label>To</label><input class="num" style="width:100%" id="axm_Mx" value="${o.max===undefined?'':esc(o.max)}" placeholder="auto"${dis}></div>`+
          `<div class="axm-fld"><label>Margin Pad %</label><input class="num" style="width:100%" id="axm_Pad" value="${pk.padPct===undefined?5:pk.padPct}"></div></div>`+
          `<div class="small" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;"><span>Visible range (real units): <b>${esc(rng)}</b></span><button type="button" class="btn" id="axmRescaleNow">↻ Rescale Now</button></div></div>`+
          `<div class="axm-box"><h4>Tick Increments & Direction</h4>`+
          `<div class="axm-row"><div class="axm-fld"><label>Major Increment</label><input class="num" style="width:100%" id="axm_St" value="${o.step===undefined?'':esc(o.step)}" placeholder="auto"${dis}></div>`+
          `<div class="axm-fld"><label>Minor Ticks / Interval</label><select class="num" style="width:100%" id="axm_Mi"${dis}>${[0,1,2,3,4,5,8,9].map(n=>`<option value="${n}"${(o.minor||0)===n?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Tick Anchor Base</label><input class="num" style="width:100%" id="axm_Anc" value="${pk.tickAnchor===undefined?'':esc(pk.tickAnchor)}" placeholder="0"${dis}></div></div>`+
          `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="axm_Rv"${o.reverse?' checked':''}> Reverse axis direction</label></div>`;
      } else if(curTab === 'tk'){
        const curT = o.title!==undefined ? o.title : (sc&&sc.options&&sc.options.title&&sc.options.title.text||'');
        h = `<div class="axm-box"><h4>Axis Title</h4>`+
          `<div class="axm-row"><div class="axm-fld" style="grid-column:span 2"><label>Title Text</label><input class="num" style="width:100%" id="axm_Ti" value="${esc(curT)}" placeholder="(auto)"></div>`+
          `<div class="axm-fld"><label>Title Size</label><input class="num" style="width:100%" id="axm_TS" value="${o.tSize===undefined?'':o.tSize}" placeholder="12"></div>`+
          `<div class="axm-fld"><label>Color</label><input type="color" id="axm_TC" value="${o.tColor||'#222222'}" data-t="${o.tColor?1:0}" style="width:100%;height:26px;padding:0"></div></div>`+
          `<label><input type="checkbox" id="axm_TB"${o.tBold?' checked':''}> Bold axis title</label></div>`+
          `<div class="axm-box"><h4>Tick Labels & Scientific Format</h4>`+
          `<div class="axm-row"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="axm_LS"${o.lShow!==false?' checked':''}> Show tick labels</label>`+
          `<div class="axm-fld"><label>Size (px)</label><input class="num" style="width:100%" id="axm_LZ" value="${o.lSize===undefined?'':o.lSize}" placeholder="11"></div>`+
          `<div class="axm-fld"><label>Color</label><input type="color" id="axm_LC" value="${o.lColor||'#444444'}" data-t="${o.lColor?1:0}" style="width:100%;height:26px;padding:0"></div>`+
          `<div class="axm-fld"><label>Rotation ° (-90..90)</label><input class="num" style="width:100%" id="axm_Rot" value="${o.rot===undefined?'':o.rot}" placeholder="auto"></div></div>`+
          `<div class="axm-row"><div class="axm-fld" style="grid-column:span 2"><label>Display Format</label><select class="num" style="width:100%" id="axm_Fmt">${FMTS.map(([v,n])=>`<option value="${v}"${(pk.fmt||'inherit')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Decimals</label><input class="num" style="width:100%" id="axm_Dec" value="${o.dec===undefined?'':o.dec}" placeholder="auto"></div>`+
          `<div class="axm-fld"><label>Max Ticks</label><input class="num" style="width:100%" id="axm_MaxT" value="${pk.maxTicks===undefined?'':pk.maxTicks}" placeholder="auto"></div></div>`+
          `<div class="axm-row"><div class="axm-fld"><label>Prefix</label><input class="num" style="width:100%" id="axm_Pre" value="${esc(pk.prefix||'')}" placeholder="e.g. $"></div>`+
          `<div class="axm-fld"><label>Suffix / Unit</label><input class="num" style="width:100%" id="axm_Suf" value="${esc(pk.suffix||'')}" placeholder="e.g. %, ms"></div>`+
          `<div class="axm-fld"><label>Scale × factor</label><input class="num" style="width:100%" id="axm_Mul" value="${pk.labelMul===undefined?'':pk.labelMul}" placeholder="1 (e.g. 0.001)"></div>`+
          `<div class="axm-fld"><label>+ Offset</label><input class="num" style="width:100%" id="axm_Add" value="${pk.labelAdd===undefined?'':pk.labelAdd}" placeholder="0 (e.g. 273.15)"></div></div>`+
          `<label><input type="checkbox" id="axm_AllT"${pk.showAll?' checked':''}> Force show all ticks (no auto-skip)</label></div>`;
      } else if(curTab === 'ln'){
        h = `<div class="axm-box"><h4>Axis Spine & Tick Style</h4>`+
          `<div class="axm-row"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="axm_LnS"${o.lineShow!==false?' checked':''}> Show axis line</label>`+
          `<div class="axm-fld"><label>Line Width</label><input class="num" style="width:100%" id="axm_LnW" value="${o.lineW===undefined?'':o.lineW}" placeholder="1"></div>`+
          `<div class="axm-fld"><label>Spine Color</label><input type="color" id="axm_LnC" value="${o.lineC||'#333333'}" data-t="${o.lineC?1:0}" style="width:100%;height:26px;padding:0"></div></div>`+
          `<div class="axm-row"><div class="axm-fld"><label>Major Tick Direction</label><select class="num" style="width:100%" id="axm_TD">${[['inherit','Inherit Graph Setup'],['in','In (Scientific Classic)'],['out','Out'],['both','In + Out'],['none','None']].map(([v,n])=>`<option value="${v}"${(pk.tickDir||'inherit')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Major Length (px)</label><input class="num" style="width:100%" id="axm_TL" value="${o.tickLen===undefined?'':o.tickLen}" placeholder="5"></div>`+
          `<div class="axm-fld"><label>Minor Tick Direction</label><select class="num" style="width:100%" id="axm_MD">${[['match','Match Major'],['in','In'],['out','Out'],['both','In + Out'],['none','None']].map(([v,n])=>`<option value="${v}"${(pk.minorDir||'match')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Minor Length (px)</label><input class="num" style="width:100%" id="axm_ML" value="${pk.minorLen===undefined?'':pk.minorLen}" placeholder="3"></div></div></div>`+
          `<div class="axm-box"><h4>Opposite Mirroring & Spine Position</h4>`+
          `<div class="axm-row"><div class="axm-fld"><label>Opposite Mirror Axis</label><select class="num" style="width:100%" id="axm_Mir">${[['inherit','Inherit Graph Setup'],['none','None'],['line','Opposite Line Only'],['ticksIn','Line + Ticks In (Classic)'],['ticksOut','Line + Ticks Out'],['ticksBoth','Line + Ticks In & Out'],['labels','Line + Ticks + Opposite Labels']].map(([v,n])=>`<option value="${v}"${(pk.mirrorMode||'inherit')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div class="axm-fld"><label>Spine Position</label><select class="num" style="width:100%" id="axm_SpM">${[['border','Plot Border (Default)'],['zero','Cross at Zero (Value = 0)']].map(([v,n])=>`<option value="${v}"${(pk.spineMode||'border')===v?' selected':''}>${n}</option>`).join('')}</select></div></div>`+
          `<div class="axm-row"><label><input type="checkbox" id="axm_SpA"${pk.spineArrow?' checked':''}> Draw arrowhead on zero-crossing spine</label>`+
          `<label><input type="checkbox" id="axm_FrC"${frameOn?' checked':''}> Draw closed 4-sided frame box</label></div></div>`;
      } else if(curTab === 'gr'){
        h = `<div class="axm-box"><h4>Major & Minor Gridlines</h4>`+
          `<div class="axm-row"><label><input type="checkbox" id="axm_Gr"${o.grid!==false?' checked':''}> Major gridlines</label>`+
          `<div class="axm-fld"><label>Major Color</label><input type="color" id="axm_GC" value="${o.gridC||'#888888'}" data-t="${o.gridC?1:0}" style="width:100%;height:26px;padding:0"></div>`+
          `<div class="axm-fld"><label>Width</label><input class="num" style="width:100%" id="axm_GW" value="${o.gridW===undefined?'':o.gridW}" placeholder="1"></div>`+
          `<div class="axm-fld"><label>Style</label><select class="num" style="width:100%" id="axm_GD">${Object.keys(DASH_MAP).map(d=>`<option value="${d}"${(o.gridD||'solid')===d?' selected':''}>${d}</option>`).join('')}</select></div></div>`+
          `<div class="axm-row"><label><input type="checkbox" id="axm_MGr"${o.minorGrid?' checked':''}> Minor gridlines</label>`+
          `<div class="axm-fld"><label>Minor Color</label><input type="color" id="axm_MGC" value="${pk.minorGridColor||'#cccccc'}" data-t="${pk.minorGridColor?1:0}" style="width:100%;height:26px;padding:0"></div>`+
          `<div class="axm-fld"><label>Width</label><input class="num" style="width:100%" id="axm_MGW" value="${pk.minorGridW===undefined?'':pk.minorGridW}" placeholder="0.7"></div>`+
          `<div class="axm-fld"><label>Style</label><select class="num" style="width:100%" id="axm_MGD">${Object.keys(DASH_MAP).map(d=>`<option value="${d}"${(pk.minorGridD||'dot')===d?' selected':''}>${d}</option>`).join('')}</select></div></div></div>`+
          `<div class="axm-box"><h4>Zero Reference Line</h4>`+
          `<div class="axm-row"><label><input type="checkbox" id="axm_ZL"${o.zeroLine?' checked':''}> Highlight ${curAx.toUpperCase()} = 0 line</label>`+
          `<div class="axm-fld"><label>Zero Line Color</label><input type="color" id="axm_ZLC" value="${o.zeroLineC||'#111827'}" data-t="${o.zeroLineC?1:0}" style="width:100%;height:26px;padding:0"></div>`+
          `<div class="axm-fld"><label>Zero Line Width</label><input class="num" style="width:100%" id="axm_ZLW" value="${o.zeroLineW===undefined?'':o.zeroLineW}" placeholder="1.3"></div></div></div>`;
      } else if(curTab === 'bk'){
        const brks = pk.breaks || [];
        const rowHtml = (b,idx) => `<div class="axm-item axm-brk-row">`+
          `<label style="font-size:11px"><input type="checkbox" class="bk-on"${b.on!==false?' checked':''}> On</label>`+
          `<div><span class="small">From</span><input class="num bk-f" style="width:100%" value="${b.from===undefined?'':b.from}"></div>`+
          `<div><span class="small">To</span><input class="num bk-t" style="width:100%" value="${b.to===undefined?'':b.to}"></div>`+
          `<div><span class="small">Gap %</span><input class="num bk-g" style="width:100%" value="${b.gap||3}"></div>`+
          `<div><span class="small">Style</span><select class="num bk-s" style="width:100%">${[['slant','// Slanted'],['straight','|| Straight'],['wave','~ Wave']].map(([v,n])=>`<option value="${v}"${(b.style||'slant')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div><span class="small">Post Step</span><input class="num bk-sa" style="width:100%" placeholder="auto" value="${b.stepAfter===undefined?'':b.stepAfter}"></div>`+
          `<button type="button" class="btn axm-del-row" data-idx="${idx}" title="Remove break">✕</button></div>`;
        h = `<div class="axm-box"><h4>Multi-Break Regions on ${AX_NAMES[curAx]}</h4>`+
          `<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">`+
          `<button type="button" class="btn" id="axmAddBrk">＋ Add Break</button>`+
          `<button type="button" class="btn" id="axmSugBrk">✨ Auto-Suggest Gap(s)</button></div>`+
          `<div class="axm-list" id="axmBrkList">${brks.length ? brks.map(rowHtml).join('') : '<div class="small" style="opacity:.7">No break regions on this axis. Add one manually or click Auto-Suggest.</div>'}</div>`+
          `<div class="small" style="opacity:.75">Multiple disjoint breaks preserve real units in tick labels, tooltips, and nonlinear scales (Log10, Ln, 1/x).</div></div>`;
      } else if(curTab === 'sp'){
        const sps = pk.specialTicks || [];
        const spHtml = (sp,idx) => `<div class="axm-item axm-sp-row">`+
          `<div><span class="small">Value</span><input class="num sp-v" style="width:100%" value="${sp.value===undefined?'':sp.value}"></div>`+
          `<div style="grid-column:span 2"><span class="small">Label</span><input class="num sp-l" style="width:100%" placeholder="e.g. Mean, λ₀" value="${esc(sp.label||'')}"></div>`+
          `<div><span class="small">Color</span><input type="color" class="sp-c" value="${sp.color||'#dc2626'}" data-t="${sp.color?1:0}" data-init="${esc(sp.color||'')}" style="width:100%;height:24px;padding:0"></div>`+
          `<label style="font-size:11px"><input type="checkbox" class="sp-b"${sp.bold?' checked':''}> Bold</label>`+
          `<label style="font-size:11px"><input type="checkbox" class="sp-h"${sp.hideRegular!==false?' checked':''}> Replace nearby</label>`+
          `<button type="button" class="btn axm-del-row" data-idx="${idx}">✕</button></div>`;
        h = `<div class="axm-box"><h4>Special Ticks & Labels on ${AX_NAMES[curAx]}</h4>`+
          `<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">`+
          `<button type="button" class="btn" id="axmAddSp">＋ Custom Tick</button>`+
          `<button type="button" class="btn" id="axmSpZero">＋ 0 (Zero)</button>`+
          `<button type="button" class="btn" id="axmSpMean">＋ Data Mean ± SD</button></div>`+
          `<div class="axm-list">${sps.length ? sps.map(spHtml).join('') : '<div class="small" style="opacity:.7">Add highlighted milestone ticks (Zero (0), Mean, Threshold, Transition temp) with custom colors & labels.</div>'}</div></div>`;
      } else if(curTab === 'rl'){
        const rls = pk.refLines || [];
        const rlHtml = (rl,idx) => `<div class="axm-item axm-rl-row">`+
          `<label style="font-size:11px"><input type="checkbox" class="rl-on"${rl.on!==false?' checked':''}> On</label>`+
          `<label style="font-size:11px"><input type="checkbox" class="rl-bnd"${rl.isBand?' checked':''}> Band</label>`+
          `<div><span class="small">Value</span><input class="num rl-v" style="width:100%" value="${rl.value===undefined?'':rl.value}"></div>`+
          `<div><span class="small">Band To</span><input class="num rl-v2" style="width:100%" placeholder="—" value="${rl.valueTo===undefined?'':rl.valueTo}"></div>`+
          `<div><span class="small">Label</span><input class="num rl-l" style="width:100%" value="${esc(rl.label||'')}"></div>`+
          `<div><span class="small">Pos</span><select class="num rl-lp" style="width:100%">${[['start','Start'],['mid','Mid'],['end','End']].map(([v,n])=>`<option value="${v}"${(rl.labelPos||'end')===v?' selected':''}>${n}</option>`).join('')}</select></div>`+
          `<div><span class="small">Style</span><select class="num rl-d" style="width:100%">${Object.keys(DASH_MAP).map(d=>`<option value="${d}"${(rl.dash||'dash')===d?' selected':''}>${d}</option>`).join('')}</select></div>`+
          `<div><span class="small">Color</span><input type="color" class="rl-c" value="${rl.color||'#dc2626'}" style="width:100%;height:24px;padding:0"></div>`+
          `<div><span class="small">Width</span><input class="num rl-w" style="width:100%" value="${rl.width||1.4}"></div>`+
          `<button type="button" class="btn axm-del-row" data-idx="${idx}">✕</button></div>`;
        h = `<div class="axm-box"><h4>Axis Reference Lines & Shaded Bands (${curAx.toUpperCase()})</h4>`+
          `<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">`+
          `<button type="button" class="btn" id="axmAddRl">＋ Add Ref Line</button>`+
          `<button type="button" class="btn" id="axmAddBand">＋ Add Shaded Band</button></div>`+
          `<div class="axm-list">${rls.length ? rls.map(rlHtml).join('') : '<div class="small" style="opacity:.7">Draw crisp dashed thresholds or shaded confidence zones tied directly to this axis.</div>'}</div></div>`;
      }

      box.innerHTML = h;
      box.querySelectorAll('input[type=color]').forEach(el=>{ el.oninput=()=>{ el.dataset.t='1'; }; });

      document.querySelectorAll('.axm-axbtn').forEach(b=>b.onclick=()=>{ readCurrentPane(); curAx=b.dataset.ax; renderBody(); });
      document.querySelectorAll('.axm-tab').forEach(b=>b.onclick=()=>{ readCurrentPane(); curTab=b.dataset.tab; renderBody(); });

      if($('axmRescaleNow')) $('axmRescaleNow').onclick=()=>{
        readCurrentPane();
        window._psAxis[curAx] = Object.assign({}, workAx[curAx]);
        window._psAxisPro[curAx] = JSON.parse(JSON.stringify(workPro[curAx]));
        rescaleAxis(curAx, workPro[curAx].rescaleMode==='normal'?'fit':workPro[curAx].rescaleMode, workPro[curAx].padPct);
        workAx[curAx] = Object.assign({}, window._psAxis[curAx]);
        if(typeof plotGraph === 'function') plotGraph();
        renderBody();
      };

      if($('axmCopyAll')) $('axmCopyAll').onclick=()=>{
        readCurrentPane();
        const src = workAx[curAx], spk = workPro[curAx];
        avail.forEach(k=>{
          if(k === curAx) return;
          workAx[k] = Object.assign({}, workAx[k], {
            tSize:src.tSize, tBold:src.tBold, tColor:src.tColor, lShow:src.lShow, lSize:src.lSize, lColor:src.lColor,
            lineShow:src.lineShow, lineW:src.lineW, lineC:src.lineC, tickLen:src.tickLen, minor:src.minor,
            grid:src.grid, gridC:src.gridC, gridW:src.gridW, gridD:src.gridD, minorGrid:src.minorGrid
          });
          workPro[k] = Object.assign({}, workPro[k], {
            tickDir:spk.tickDir, minorDir:spk.minorDir, minorLen:spk.minorLen, mirrorMode:spk.mirrorMode,
            minorGridColor:spk.minorGridColor, minorGridW:spk.minorGridW, minorGridD:spk.minorGridD
          });
        });
        renderBody(); setStatus('Copied formatting from '+AX_NAMES[curAx]+' to all axes.');
      };

      if($('axmOriginBtn')) $('axmOriginBtn').onclick=()=>{
        readCurrentPane();
        frameOn = true;
        avail.forEach(k=>{
          workAx[k] = Object.assign({}, workAx[k], { lineShow:true, lineW:1.4, lineC:'#000000', tickLen:6, minor:4, tBold:true, lColor:'#000000', tColor:'#000000', grid:false });
          workPro[k] = Object.assign({}, workPro[k], { tickDir:'in', minorDir:'in', minorLen:3, mirrorMode:(k==='y1'?'none':'ticksIn') });
        });
        renderBody(); setStatus('Applied Scientific Classic Look (press Apply or OK to commit).');
      };

      if($('axmTopAxBtn')) $('axmTopAxBtn').onclick=()=>{
        if(window._psTopUI && window._psTopUI.open){ $('promptModal').classList.remove('show'); window._psTopUI.open(); }
      };

      if($('axmAddBrk')) $('axmAddBrk').onclick=()=>{
        readCurrentPane();
        const sc2 = chart.scales[curAx];
        const inv = v => window._psAxisMasterInv ? window._psAxisMasterInv(curAx, v, chart) : v;
        const r0 = inv(sc2.min), r1 = inv(sc2.max), mid = (r0+r1)/2, w = Math.abs(r1-r0)*0.2 || 1;
        workPro[curAx].breaks.push({ on:true, from:+(mid-w/2).toPrecision(5), to:+(mid+w/2).toPrecision(5), gap:3, style:'slant' });
        renderBody();
      };
      if($('axmSugBrk')) $('axmSugBrk').onclick=()=>{
        const sug = suggestBreakForAxis(curAx);
        if(!sug || !sug.length){ setStatus('No large (>20%) empty gap detected in '+curAx.toUpperCase()+' data.'); return; }
        workPro[curAx].breaks = sug.map(s=>({ on:true, from:s.from, to:s.to, gap:3, style:'slant' }));
        renderBody(); setStatus('Suggested '+sug.length+' break region(s) for '+curAx.toUpperCase()+'.');
      };
      if($('axmAddSp')) $('axmAddSp').onclick=()=>{ readCurrentPane(); workPro[curAx].specialTicks.push({ value:0, label:'Mark', color:'#dc2626', bold:true, hideRegular:true }); renderBody(); };
      if($('axmSpZero')) $('axmSpZero').onclick=()=>{ readCurrentPane(); workPro[curAx].specialTicks.push({ value:0, label:'0', color:'#111827', bold:true, hideRegular:true }); renderBody(); };
      if($('axmSpMean')) $('axmSpMean').onclick=()=>{
        readCurrentPane();
        const vals = [];
        chart.data.datasets.forEach(ds=>{
          if(!ds||ds._isDynamicFit) return;
          const onY1=ds.yAxisID==='y1'; if(curAx==='y'&&onY1) return; if(curAx==='y1'&&!onY1) return;
          (ds._psOrigScale||ds._psOrig||ds.data||[]).forEach(pt=>{ const v=(pt&&typeof pt==='object')?+pt[curAx==='y1'?'y':curAx]:(curAx==='y'?+pt:NaN); if(Number.isFinite(v)) vals.push(v); });
        });
        if(vals.length>=2){
          const m = vals.reduce((s,v)=>s+v,0)/vals.length;
          const sd = Math.sqrt(vals.reduce((s,v)=>s+(v-m)**2,0)/(vals.length-1));
          workPro[curAx].specialTicks.push({ value:+m.toPrecision(5), label:'Mean', color:'#1d4ed8', bold:true, hideRegular:true });
          workPro[curAx].specialTicks.push({ value:+(m+sd).toPrecision(5), label:'+SD', color:'#0284c7', bold:false, hideRegular:true });
          workPro[curAx].specialTicks.push({ value:+(m-sd).toPrecision(5), label:'-SD', color:'#0284c7', bold:false, hideRegular:true });
        }
        renderBody();
      };
      if($('axmAddRl')) $('axmAddRl').onclick=()=>{
        readCurrentPane();
        const sc2 = chart.scales[curAx];
        const mid = window._psAxisMasterInv ? window._psAxisMasterInv(curAx, (sc2.min+sc2.max)/2, chart) : (sc2.min+sc2.max)/2;
        workPro[curAx].refLines.push({ on:true, isBand:false, value:+Number(mid).toPrecision(5), label:'Ref', labelPos:'end', dash:'dash', color:'#dc2626', width:1.5 });
        renderBody();
      };
      if($('axmAddBand')) $('axmAddBand').onclick=()=>{
        readCurrentPane();
        const sc2 = chart.scales[curAx];
        const inv = v => window._psAxisMasterInv ? window._psAxisMasterInv(curAx, v, chart) : v;
        const r0 = inv(sc2.min), r1 = inv(sc2.max), m = (r0+r1)/2, w = Math.abs(r1-r0)*0.15||1;
        workPro[curAx].refLines.push({ on:true, isBand:true, value:+Number(m-w).toPrecision(5), valueTo:+Number(m+w).toPrecision(5), label:'Band', labelPos:'start', dash:'dot', color:'#2563eb', width:1 });
        renderBody();
      };
      box.querySelectorAll('.axm-del-row').forEach(btn=>{
        btn.onclick=()=>{
          readCurrentPane();
          const idx = +btn.dataset.idx;
          if(curTab==='bk') workPro[curAx].breaks.splice(idx,1);
          else if(curTab==='sp') workPro[curAx].specialTicks.splice(idx,1);
          else if(curTab==='rl') workPro[curAx].refLines.splice(idx,1);
          renderBody();
        };
      });
    };

    const modalHtml = `<div style="min-width:min(680px,88vw)">`+
      `<div class="axm-wrap"><div class="axm-rail" id="axmRail"></div>`+
      `<div class="axm-main"><div class="axm-tabs" id="axmTabs"></div><div class="axm-body" id="axmBody"></div></div></div>`+
      `<div class="axm-foot"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">`+
      `<button type="button" class="btn" id="axmResetAll">Reset All Axes</button>`+
      `<button type="button" class="btn" id="axmLiveApply">▶ Apply Preview</button></div>`+
      `<span class="small" style="opacity:.7">Double-click any axis spine/labels on graph to jump straight here</span></div></div>`;

    showPrompt('Axis Master Pro — Publication Scale & Axis Suite', modalHtml, ()=>commitToLive(false));
    setTimeout(()=>{
      renderBody();
      if($('axmLiveApply')) $('axmLiveApply').onclick = ()=>commitToLive(true);
      if($('axmResetAll')) $('axmResetAll').onclick = ()=>{
        window._psAxis = {}; window._psAxisPro = {}; window._psAxisFrame = { on:false };
        if(typeof window._psSetToolbarFrame === 'function') window._psSetToolbarFrame(false);
        const g = (window.graphs || [])[window.activeGraphIdx];
        if(g && g.axisBreak) g.axisBreak = {};
        if($('logY')) $('logY').checked = false;
        $('promptModal').classList.remove('show');
        if(typeof plotGraph === 'function') plotGraph();
        setStatus('All axis settings, scales, breaks, and special ticks reset to auto.');
      };
    }, 20);
  }

  if(window.__psIcons) window.__psIcons.axis = openAxisMasterDialog;
  if($('psAxisMasterQuickBtn')) $('psAxisMasterQuickBtn').onclick = ()=>openAxisMasterDialog('y');

  const hookDblClick = ()=>{
    const cv = $('mainChart'); if(!cv || cv._psR2S2) return; cv._psR2S2 = 1;
    cv.addEventListener('dblclick', e=>{
      if(!window.chart || !chart.chartArea || window._psTool==='polyline') return;
      const ca=chart.chartArea, r=cv.getBoundingClientRect(), x=(e.clientX-r.left)*(chart.width/r.width), y=(e.clientY-r.top)*(chart.height/r.height);
      if(y < ca.top && y >= ca.top - 48 && x >= ca.left && x <= ca.right && window._psTop && window._psTop.on && window._psTopUI && window._psTopUI.open){
        e.preventDefault(); window._psTopUI.open();
      }
    });
  };
  hookDblClick(); setTimeout(hookDblClick, 900);

  if(window._psFormat){
    window._psFormat.add('Axis Master Pro (Scales, Breaks, Ref Lines)…', ()=>openAxisMasterDialog('x'), true);
  }

  window.PS_AXIS_PRO = window.PS_AXIS_MASTER = {
    open: openAxisMasterDialog,
    makeMathScale,
    buildAxisTransform,
    formatAxisTick,
    formatRatioPi,
    buildRealTicksForTransform,
    computeMinorPixels,
    rescaleAxis,
    suggestBreakForAxis,
    normInv: normInvExact,
    normCdf,
    ensurePro,
    getActiveBreaks
  };

  if(window.PSX && PSX.bump){
    PSX.bump('v148', 258, 'PlotStudio Round 2 Step 2/10: Axis Master Pro — 9 mathematical scale transforms (Linear, Log10, Ln, Log2, 1/x, √x, x², Logit, Probability), unified multi-break axis engine (Slanted/Straight/Wave + preserves formatters), fixed per-axis tick & minor-tick direction + opposite mirroring with labels, 10^n superscript & π-multiple formatters, label math multiplier/offset, Special Ticks, Ref Lines/Bands, Zero-crossing origin spines, and per-graph save/load.');
  }
})();
