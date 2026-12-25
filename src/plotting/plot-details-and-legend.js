(function psOriginR2Step03Init(){
  const $ = id => document.getElementById(id);
  const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const num = v => { v = String(v==null?'':v).trim(); if(v==='') return undefined; const n = parseFloat(v); return Number.isFinite(n) ? n : undefined; };
  const isDark = () => { try{ return window._psEffectiveDark ? window._psEffectiveDark() : (document.body.getAttribute('data-theme')==='dark'); }catch(_){ return false; } };
  const paperColor = () => isDark() ? '#1e242c' : '#ffffff';

  window._psDetails = window._psDetails || {};
  window._psPlotGroup = window._psPlotGroup || {};
  window._psLegend = window._psLegend || { names:{}, hidden:[] };

  const DASH = { solid:[], dash:[8,5], dot:[2,4], dashdot:[8,4,2,4], none:[] };
  const COLORMAPS = {
    viridis: [[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]],
    plasma:  [[13,8,135],[126,3,168],[204,71,120],[248,149,64],[240,249,33]],
    coolwarm:[[59,76,192],[141,176,254],[221,221,221],[244,154,123],[180,4,38]],
    jet:     [[0,0,143],[0,159,255],[127,255,127],[255,175,0],[143,0,0]],
    gray:    [[30,30,30],[95,95,95],[155,155,155],[210,210,210],[245,245,245]]
  };

  function toHex(col){
    if(!col || typeof col !== 'string') return '#2c6e9e';
    const c = col.trim();
    if(c[0] === '#'){
      if(c.length === 4) return '#' + c[1]+c[1]+c[2]+c[2]+c[3]+c[3];
      return c.slice(0, 7);
    }
    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if(m) return '#' + [m[1],m[2],m[3]].map(v=>(+v).toString(16).padStart(2,'0')).join('');
    return '#2c6e9e';
  }
  function hexRgba(hex, a){
    const h = toHex(hex).slice(1);
    const r = parseInt(h.slice(0,2),16)||0, g = parseInt(h.slice(2,4),16)||0, b = parseInt(h.slice(4,6),16)||0;
    return `rgba(${r},${g},${b},${Math.max(0,Math.min(1,a))})`;
  }
  function sampleColormap(name, t){
    const stops = COLORMAPS[name] || COLORMAPS.viridis;
    const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0.5)) * (stops.length - 1);
    const i0 = Math.floor(x), i1 = Math.min(stops.length - 1, i0 + 1), f = x - i0;
    const c0 = stops[i0], c1 = stops[i1];
    const r = Math.round(c0[0] + (c1[0]-c0[0])*f);
    const g = Math.round(c0[1] + (c1[1]-c0[1])*f);
    const b = Math.round(c0[2] + (c1[2]-c0[2])*f);
    return '#' + [r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
  }

  function niceColorbarTicks(lo, hi, maxTicks){
    if(!Number.isFinite(lo) || !Number.isFinite(hi)) return { major:[0,1], minor:[] };
    if(Math.abs(hi - lo) <= 1e-12) return { major:[lo], minor:[] };
    const span = Math.abs(hi - lo), target = Math.max(2, maxTicks || 5);
    const raw = span / target, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
    const major = [];
    const s0 = Math.ceil((lo - step * 1e-6) / step) * step;
    for(let v = s0; v <= hi + step * 1e-6; v += step) major.push(+Number(v).toPrecision(10));
    if(major.length < 2){ major.length = 0; major.push(lo, (lo+hi)/2, hi); }
    const minor = [], mStep = step / 2;
    const m0 = Math.ceil((lo - mStep * 1e-6) / mStep) * mStep;
    for(let v = m0; v <= hi + mStep * 1e-6; v += mStep){
      const nv = +Number(v).toPrecision(10);
      if(!major.some(m => Math.abs(m - nv) < step * 0.05)) minor.push(nv);
    }
    return { major, minor };
  }
  function defaultFmtCb(v){
    if(!Number.isFinite(v)) return '';
    if(v === 0) return '0';
    const a = Math.abs(v);
    if(a >= 1e5 || a < 1e-3) return v.toExponential(1);
    return String(+Number(v).toPrecision(4));
  }
  window.psDrawColorbar = function(ctx, opts){
    if(!ctx || !opts) return;
    const x = opts.x, y = opts.y, w = opts.w || 13, h = Math.max(36, opts.h || 120);
    const lo = Number(opts.lo), hi = Number(opts.hi);
    const span = (hi > lo) ? (hi - lo) : 1;
    const ink = opts.ink || (isDark() ? '#e2e8f0' : '#1e293b');
    const dim = opts.dim || (isDark() ? '#94a3b8' : '#475569');
    const fmtFn = opts.fmtFn || defaultFmtCb;
    ctx.save();
    // Smooth gradient bar (compatible with both Canvas 2D and SvgCtx2D)
    if(typeof ctx.createLinearGradient === 'function'){
      const grad = ctx.createLinearGradient(0, y + h, 0, y);
      const stops = Array.isArray(opts.stops) && opts.stops.length >= 2 ? opts.stops : null;
      if(stops){
        stops.forEach((c, idx) => grad.addColorStop(idx / (stops.length - 1), c));
      } else if(typeof opts.sampleFn === 'function'){
        for(let i = 0; i <= 10; i++) grad.addColorStop(i / 10, opts.sampleFn(i / 10));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
    } else if(typeof opts.sampleFn === 'function'){
      const nSt = 32;
      for(let s = 0; s < nSt; s++){
        ctx.fillStyle = opts.sampleFn(1 - (s + 0.5) / nSt);
        ctx.fillRect(x, y + s * (h / nSt), w, h / nSt + 0.8);
      }
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);

    const maxTicks = Math.max(3, Math.min(7, Math.floor(h / 34)));
    const ticks = niceColorbarTicks(lo, hi, maxTicks);
    const yFor = v => y + h - Math.max(0, Math.min(1, (v - lo) / span)) * h;
    ctx.font = '10.5px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let maxLblW = 0;

    // Minor ticks
    ctx.beginPath();
    ticks.minor.forEach(v => {
      const yy = Math.round(yFor(v)) + 0.5;
      if(yy >= y && yy <= y + h){ ctx.moveTo(x + w, yy); ctx.lineTo(x + w + 2.5, yy); }
    });
    // Major ticks
    ticks.major.forEach(v => {
      const yy = Math.round(yFor(v)) + 0.5;
      if(yy >= y - 1 && yy <= y + h + 1){
        ctx.moveTo(x + w, yy); ctx.lineTo(x + w + 4.5, yy);
        const lbl = fmtFn(v);
        if(ctx.measureText) maxLblW = Math.max(maxLblW, ctx.measureText(lbl).width);
        const clampedY = Math.max(y + 5, Math.min(y + h - 5, yy));
        ctx.fillStyle = ink;
        ctx.fillText(lbl, x + w + 7, clampedY);
      }
    });
    ctx.stroke();

    if(opts.title){
      const ttlX = Math.min((ctx.canvas ? ctx.canvas.width - 8 : x + w + maxLblW + 22), x + w + Math.max(24, maxLblW + 18));
      ctx.save();
      ctx.translate(ttlX, y + h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = dim;
      ctx.font = '11px sans-serif';
      ctx.fillText(String(opts.title), 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  /* ---- Hatch CanvasPattern Generator for PlotStudio Bar/Area Patterns ---- */
  function makeHatchPattern(ctx, colorHex, patternType, alpha){
    if(!ctx || typeof ctx.createPattern !== 'function' || !patternType || patternType==='solid') return null;
    try{
      const tile = document.createElement('canvas');
      tile.width = 12; tile.height = 12;
      const tctx = tile.getContext && tile.getContext('2d');
      if(!tctx || !tctx.strokeRect) return null;
      const stroke = hexRgba(colorHex, Math.max(0.2, Math.min(1, alpha ?? 0.92)));
      tctx.fillStyle = hexRgba(colorHex, 0.08);
      if(tctx.fillRect) tctx.fillRect(0, 0, 12, 12);
      tctx.strokeStyle = stroke;
      tctx.fillStyle = stroke;
      tctx.lineWidth = 1.8;
      if(patternType === 'diag'){
        tctx.beginPath(); tctx.moveTo(-2,14); tctx.lineTo(14,-2); tctx.moveTo(-2,2); tctx.lineTo(2,-2); tctx.moveTo(10,14); tctx.lineTo(14,10); tctx.stroke();
      } else if(patternType === 'rdiag'){
        tctx.beginPath(); tctx.moveTo(-2,-2); tctx.lineTo(14,14); tctx.moveTo(10,-2); tctx.lineTo(14,2); tctx.moveTo(-2,10); tctx.lineTo(2,14); tctx.stroke();
      } else if(patternType === 'cross'){
        tctx.beginPath(); tctx.moveTo(-2,14); tctx.lineTo(14,-2); tctx.moveTo(-2,-2); tctx.lineTo(14,14); tctx.stroke();
      } else if(patternType === 'horiz'){
        tctx.beginPath(); tctx.moveTo(0,3); tctx.lineTo(12,3); tctx.moveTo(0,9); tctx.lineTo(12,9); tctx.stroke();
      } else if(patternType === 'vert'){
        tctx.beginPath(); tctx.moveTo(3,0); tctx.lineTo(3,12); tctx.moveTo(9,0); tctx.lineTo(9,12); tctx.stroke();
      } else if(patternType === 'dots'){
        tctx.beginPath();
        if(tctx.arc){ tctx.arc(3,3,1.6,0,Math.PI*2); tctx.arc(9,9,1.6,0,Math.PI*2); tctx.fill(); }
      }
      return ctx.createPattern(tile, 'repeat');
    }catch(_){ return null; }
  }

  /* ---- Shared PlotStudio Legend Swatch Renderer (box, outline, pill, dash, open/tint/solid symbol, line+symbol) ---- */
  function drawRoundPath(ctx, x, y, w, h, rad){
    const r = Math.max(0, Math.min(rad || 0, Math.min(w, h) * 0.5));
    ctx.beginPath();
    if(r > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  window._psDrawLegendSwatch = function(ctx, item, x, cy, bw, fs, symOpt){
    if(!ctx) return;
    const strokeCol = item.borderColor || item.strokeStyle || item.fillStyle || '#2c6e9e';
    const fillCol = item.fillColor || item.fillStyle || item.strokeStyle || '#2c6e9e';
    const lineCol = item.strokeStyle || strokeCol;
    const isOpen = !!item.isOpen;
    const dash = Array.isArray(item.lineDash) ? item.lineDash : [];
    const shape = symOpt || item.shape || '';
    if(shape === 'none') return;

    ctx.save();
    const boxRad = Number.isFinite(+item.boxRadius) ? +item.boxRadius : 2;
    const hh = Math.max(7, item.boxH || (fs * 0.72));

    if(shape === 'box' || shape === 'outline' || (!shape && item.isBar)){
      ctx.fillStyle = (shape === 'outline') ? hexRgba(toHex(fillCol), 0.14) : fillCol;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = (shape === 'outline') ? 1.8 : 1.3;
      drawRoundPath(ctx, x, cy - hh/2, bw, hh, boxRad);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    const symOnly = ['circle','rect','triangle','rectRot'].includes(shape);
    const showLine = (shape === 'line' || shape === 'linesym') || (!symOnly && shape !== 'pill' && item.hasLine !== false);
    const showPt = (shape === 'linesym' || shape === 'pill' || symOnly) || (shape !== 'line' && item.hasPoint !== false && (item.pointStyle || 'none') !== 'none');

    if(showLine){
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = Math.max(1.6, Math.min(3.2, item.lineWidth || 2));
      if(ctx.setLineDash) ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + bw, cy); ctx.stroke();
      if(ctx.setLineDash) ctx.setLineDash([]);
    }

    if(showPt){
      const cx = (shape === 'pill') ? (x + Math.min(bw, fs) * 0.5) : (x + bw / 2);
      const r = Math.max(3, Math.min(bw, fs) * 0.34);
      ctx.fillStyle = isOpen ? paperColor() : (item.pointBg || fillCol);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.6;
      const st = symOnly ? shape : (item.pointStyle && item.pointStyle !== 'line' ? item.pointStyle : 'circle');
      if(st === 'rect' || st === 'rectRounded'){
        drawRoundPath(ctx, cx-r, cy-r, r*2, r*2, st==='rectRounded'?2:0);
        ctx.fill(); ctx.stroke();
      } else if(st === 'triangle' || st === 'triangleDown'){
        const sgn = (st === 'triangleDown' || item.rot === 180) ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - sgn*r*1.15);
        ctx.lineTo(cx + r*1.05, cy + sgn*r*0.95);
        ctx.lineTo(cx - r*1.05, cy + sgn*r*0.95);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if(st === 'rectRot'){
        ctx.beginPath(); ctx.moveTo(cx, cy-r*1.2); ctx.lineTo(cx+r*1.2, cy); ctx.lineTo(cx, cy+r*1.2); ctx.lineTo(cx-r*1.2, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if(st === 'cross' || st === 'crossRot'){
        ctx.beginPath();
        if(st==='cross'){ ctx.moveTo(cx-r,cy); ctx.lineTo(cx+r,cy); ctx.moveTo(cx,cy-r); ctx.lineTo(cx,cy+r); }
        else { ctx.moveTo(cx-r*.85,cy-r*.85); ctx.lineTo(cx+r*.85,cy+r*.85); ctx.moveTo(cx-r*.85,cy+r*.85); ctx.lineTo(cx+r*.85,cy-r*.85); }
        ctx.stroke();
      } else {
        ctx.beginPath();
        if(ctx.arc){ ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill(); ctx.stroke(); }
      }
    }
    ctx.restore();
  };

  /* ---- Compute Waterfall Stack Y-Offset Step for Graph ---- */
  function resolveWaterfallStep(c){
    const grp = window._psPlotGroup || {};
    if(!grp.stackYMode || grp.stackYMode === 'none') return 0;
    if(grp.stackYMode === 'fixed' && Number.isFinite(+grp.stackYVal)) return +grp.stackYVal;
    if(grp.stackYMode === 'auto'){
      let maxSpan = 0;
      (c.data.datasets || []).forEach(ds=>{
        if(!ds || ds._isDynamicFit || ds._isFit) return;
        const arr = ds._psOrigStack || ds._psOrigScale || ds._psOrig || ds.data || [];
        let lo = Infinity, hi = -Infinity;
        arr.forEach(e=>{
          const v = (e&&typeof e==='object') ? +e.y : +e;
          if(Number.isFinite(v)){ if(v<lo) lo=v; if(v>hi) hi=v; }
        });
        if(hi > lo) maxSpan = Math.max(maxSpan, hi - lo);
      });
      return maxSpan > 0 ? +(maxSpan * 1.15).toPrecision(4) : 0;
    }
    return 0;
  }

  /* ---- Resolve Colormap Data Values & Range for a Dataset ---- */
  function resolveColormappedPoints(d, cmMode, cmScheme, cmColIdx, fillMode, edgeW, baseCol){
    const rawPts = d._psOrigStack || d._psOrigScale || d._psOrig || d.data || [];
    const n = rawPts.length;
    const extCol = (cmMode === 'col' && cmColIdx !== undefined && window.columns && columns[cmColIdx]) ? columns[cmColIdx].values : null;
    const vals = [];
    for(let i=0; i<n; i++){
      let v = NaN;
      if(cmMode === 'index') v = i;
      else if(cmMode === 'y'){
        const e = rawPts[i];
        v = (e && typeof e === 'object') ? +e.y : +e;
      } else if(extCol){
        const rIdx = (rawPts[i] && typeof rawPts[i]==='object' && rawPts[i]._r !== undefined) ? rawPts[i]._r : i;
        v = parseFloat(extCol[rIdx]);
      }
      vals.push(v);
    }
    const fin = vals.filter(Number.isFinite);
    const lo = fin.length ? (typeof __psMin === 'function' ? __psMin(fin) : Math.min.apply(null, fin)) : 0;
    const hi = fin.length ? (typeof __psMax === 'function' ? __psMax(fin) : Math.max.apply(null, fin)) : 1;
    const span = (hi > lo) ? (hi - lo) : 1;
    const bgs = [], bds = [], ews = [];
    const paper = paperColor();
    for(let i=0; i<n; i++){
      const cHex = Number.isFinite(vals[i]) ? sampleColormap(cmScheme || 'viridis', (vals[i] - lo) / span) : baseCol;
      if(fillMode === 'open'){ bgs.push(paper); bds.push(cHex); }
      else if(fillMode === 'tint'){ bgs.push(hexRgba(cHex, 0.38)); bds.push(cHex); }
      else { bgs.push(cHex); bds.push(cHex); }
      ews.push(edgeW);
    }
    return { lo, hi, scheme: cmScheme || 'viridis', label: (extCol ? (columns[cmColIdx].longName||columns[cmColIdx].name) : cmMode.toUpperCase()), bgs, bds, ews };
  }

  /* ---- Main Chart.js Plugin: Plot Details Pro + Waterfall Offset + Bar Patterns + Colorbar + Data Labels ---- */
  Chart.register({
    id: 'psPlotDetailsPro',
    beforeUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart') return;
      const dss = c.data.datasets || [];
      const stackStep = resolveWaterfallStep(c);
      c._psActiveColorbars = [];

      let curveIdx = 0;
      dss.forEach((d, di)=>{
        if(!d) return;
        if(d._psKey === undefined) d._psKey = d.label;
        const o = (window._psDetails && window._psDetails[d._psKey]) || {};
        const baseCol = toHex(o.color || d.borderColor || '#2c6e9e');

        /* 1. Stacked Y-Offset (Waterfall curve shift preserving original data cleanly even with Step 2 scale/breaks) */
        if(stackStep !== 0 && !d._isDynamicFit && !d._isFit && d.type !== 'bar' && c.config.type !== 'bar'){
          const hasScaleOrig = Array.isArray(d._psOrigScale);
          if(!hasScaleOrig && !d._psOrigStack) d._psOrigStack = d.data;
          const src = hasScaleOrig ? d._psOrigScale : d._psOrigStack;
          const off = curveIdx * stackStep;
          const fwdY = (window._psAxisMasterFwd && hasScaleOrig) ? (v => window._psAxisMasterFwd('y', v, c)) : (v => v);
          if(Array.isArray(src)){
            d.data = src.map(e=>{
              if(e === null || e === undefined) return e;
              if(typeof e !== 'object') return Number.isFinite(+e) ? fwdY(+e + off) : e;
              return Object.assign({}, e, { y: Number.isFinite(+e.y) ? fwdY(+e.y + off) : e.y });
            });
            d._psStackedOffsetData = d.data;
          }
          curveIdx++;
        } else if(d._psOrigStack || d._psStackedOffsetData){
          if(d._psOrigScale) d.data = d._psOrigScale;
          else if(d._psOrigStack) d.data = d._psOrigStack;
          delete d._psOrigStack;
          delete d._psStackedOffsetData;
        }

        /* 2. Triangle Down rotation & Line Opacity & Span Gaps & Tension */
        if(o.marker === 'triangleDown'){
          d.pointStyle = 'triangle';
          d.pointRotation = 180;
        } else if(o.marker && o.marker !== 'none'){
          d.pointRotation = 0;
        }
        if(o.tension !== undefined && o.connect === 'smooth') d.tension = o.tension;
        if(o.spanGaps !== undefined) d.spanGaps = !!o.spanGaps;
        if(o.lineAlpha !== undefined && o.lineAlpha < 1 && !o.colorMap){
          d.borderColor = hexRgba(baseCol, o.lineAlpha);
        }

        /* 3. Fill modes: To Baseline ('origin'), To Next/Prev Curve ('-1'), Fill Opacity */
        if(o.fillMode === 'next' && di > 0){
          d.fill = '-1';
          d.backgroundColor = hexRgba(baseCol, o.fillAlpha !== undefined ? o.fillAlpha : 0.24);
        } else if(o.fillMode === 'origin' || o.fillArea === true){
          d.fill = 'origin';
          d.backgroundColor = hexRgba(baseCol, o.fillAlpha !== undefined ? o.fillAlpha : 0.22);
        } else if(o.fillMode === 'none' || o.fillArea === false){
          d.fill = false;
        }

        /* 4. Skip Points (every N-th marker + last endpoint) & Size-by-Value */
        const nPts = (d.data || []).length;
        const skipN = Math.max(1, parseInt(o.pointSkip, 10) || 1);
        const baseR = (o.marker === 'none') ? 0 : (o.radius !== undefined ? o.radius : (typeof d.pointRadius==='number' ? d.pointRadius : 4));
        const hasSizeMap = o.sizeCol !== undefined && o.sizeCol !== '' && window.columns && columns[+o.sizeCol];

        if(hasSizeMap){
          const svCol = columns[+o.sizeCol].values.map(parseFloat);
          const finS = svCol.filter(Number.isFinite);
          const sLo = finS.length ? (typeof __psMin === 'function' ? __psMin(finS) : Math.min.apply(null, finS)) : 0, sHi = finS.length ? (typeof __psMax === 'function' ? __psMax(finS) : Math.max.apply(null, finS)) : 1;
          const sSpan = sHi > sLo ? (sHi - sLo) : 1;
          const rMin = Math.max(1.5, Number(o.sizeMin) || 3), rMax = Math.max(rMin + 1, Number(o.sizeMax) || 12);
          const origArr = d._psOrigStack || d._psOrigScale || d._psOrig || d.data || [];
          const radArr = [];
          for(let i=0; i<nPts; i++){
            if(skipN > 1 && i % skipN !== 0 && i !== nPts - 1){ radArr.push(0); continue; }
            const rIdx = (origArr[i] && typeof origArr[i]==='object' && origArr[i]._r !== undefined) ? origArr[i]._r : i;
            const sv = svCol[rIdx];
            radArr.push(Number.isFinite(sv) ? +(rMin + ((sv - sLo)/sSpan)*(rMax - rMin)).toFixed(2) : baseR);
          }
          d.pointRadius = radArr;
          d.pointHoverRadius = radArr.map(r => r > 0 ? r + 2 : 0);
        } else if(skipN > 1 && o.marker !== 'none'){
          const radArr = [];
          for(let i=0; i<nPts; i++) radArr.push((i % skipN === 0 || i === nPts - 1) ? baseR : 0);
          d.pointRadius = radArr;
          d.pointHoverRadius = radArr.map(r => r > 0 ? r + 2 : 0);
        }

        /* 5. Point Color Mapping */
        const fillMode = o.symbolFill || 'solid';
        const edgeW = (o.edgeWidth !== undefined && isFinite(o.edgeWidth)) ? o.edgeWidth : (fillMode === 'open' ? 1.8 : 1.2);
        if(o.colorMap && o.colorMap !== 'none'){
          const cm = resolveColormappedPoints(d, o.colorMap, o.cmScheme || 'viridis', o.cmCol, fillMode, edgeW, baseCol);
          d.pointBackgroundColor = cm.bgs;
          d.pointBorderColor = cm.bds;
          d.pointBorderWidth = cm.ews;
          if(o.showColorbar !== false) c._psActiveColorbars.push(cm);
        }
      });
      if(c._psActiveColorbars.length && c.options && c.options.layout){
        const hasY1 = !!(c.scales && c.scales.y1);
        c.options.layout.padding = Object.assign({ top:12, bottom:10, left:10, right:12 }, c.options.layout.padding || {});
        c.options.layout.padding.right = Math.max(Number(c.options.layout.padding.right) || 0, hasY1 ? 118 : 74);
      }
      dss.forEach((d)=>{
        if(!d) return;
        const o = (window._psDetails && window._psDetails[d._psKey]) || {};

        /* 6. Bar Width & Hatch Pattern Fill & Bar Border */
        if(c.config.type === 'bar' || d.type === 'bar'){
          if(o.barPct !== undefined && o.barPct >= 0.1 && o.barPct <= 1) d.barPercentage = o.barPct;
          if(o.barBorderW !== undefined) d.borderWidth = o.barBorderW;
          if(o.barPattern && o.barPattern !== 'solid'){
            const pat = makeHatchPattern(c.ctx, toHex(o.color || (typeof d.borderColor === 'string' && d.borderColor) || (typeof d.backgroundColor === 'string' && d.backgroundColor) || '#2c6e9e'), o.barPattern, o.fillAlpha !== undefined ? o.fillAlpha : 0.9);
            if(pat) d.backgroundColor = pat;
          }
        }
      });
    },
    afterUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart') return;
      (c.data.datasets || []).forEach(d=>{
        if(d && d._psStackedOffsetData){
          if(d._psOrigScale) d.data = d._psOrigScale;
          else if(d._psOrigStack) d.data = d._psOrigStack;
        }
      });
    },
    beforeDatasetsUpdate(c){
      if(!c.canvas || c.canvas.id !== 'mainChart') return;
      (c.data.datasets || []).forEach(d=>{
        if(d && d._psStackedOffsetData && (d._psOrigStack || d._psOrigScale)){ d.data = d._psStackedOffsetData; }
      });
    },
    afterDatasetsDraw(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || !c.chartArea) return;
      const ctx = c.ctx, ca = c.chartArea;
      const dark = isDark();

      /* Draw Data Value Labels above bars/points when enabled */
      (c.data.datasets || []).forEach((d, di)=>{
        if(!c.isDatasetVisible(di)) return;
        const o = window._psDetails && window._psDetails[d._psKey || d.label];
        if(!o || !o.dataLabels || o.dataLabels === 'none') return;
        const meta = c.getDatasetMeta(di);
        if(!meta || !meta.data) return;
        const origArr = d._psOrigStack || d._psOrigScale || d._psOrig || d.data || [];
        const skip = Math.max(1, parseInt(o.pointSkip, 10) || 1);
        const dec = o.labelDec !== undefined ? o.labelDec : 2;
        ctx.save();
        ctx.fillStyle = dark ? '#e2e8f0' : '#1e293b';
        ctx.font = '10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const step = Math.max(skip, meta.data.length > 40 ? Math.ceil(meta.data.length / 25) : 1);
        for(let i=0; i<meta.data.length; i+=step){
          const el = meta.data[i];
          if(!el || !Number.isFinite(el.x) || !Number.isFinite(el.y)) continue;
          const raw = origArr[i];
          let txt = '';
          if(raw && typeof raw === 'object'){
            const yv = Number.isFinite(+raw.y) ? Number(+raw.y.toFixed(dec)) : raw.y;
            const xv = Number.isFinite(+raw.x) ? Number(+raw.x.toFixed(dec)) : raw.x;
            txt = (o.dataLabels === 'xy') ? `(${xv}, ${yv})` : String(yv);
          } else if(Number.isFinite(+raw)){
            txt = String(Number((+raw).toFixed(dec)));
          }
          if(txt) ctx.fillText(txt, el.x, Math.max(ca.top + 11, el.y - 5));
        }
        ctx.restore();
      });

      /* Draw Right-Side Publication Colorbar when any dataset uses Colormapping (clear of Y1 axis) */
      const cbs = c._psActiveColorbars || [];
      if(cbs.length && typeof window.psDrawColorbar === 'function'){
        const cb = cbs[0];
        const y1Right = (c.scales && c.scales.y1 && Number.isFinite(c.scales.y1.right)) ? c.scales.y1.right : ca.right;
        const barX = Math.min((c.width ? c.width - 52 : y1Right + 10), y1Right + 10), barW = 12, barY = ca.top + 6, barH = Math.max(44, (ca.bottom - ca.top) - 12);
        window.psDrawColorbar(ctx, {
          x: barX, y: barY, w: barW, h: barH,
          lo: cb.lo, hi: cb.hi,
          sampleFn: t => sampleColormap(cb.scheme, t),
          ink: dark ? '#e2e8f0' : '#1e293b',
          dim: dark ? '#94a3b8' : '#475569',
          title: cb.label || ''
        });
      }
    }
  });

  /* ---- Unified Legend, Per-Item Color-Box Studio & Named Preset Persistence ---- */
  function upgradeLegendHooks(){
    const getLeg = () => {
      const S = (window._psLegend = window._psLegend || { names:{}, hidden:[], items:{} });
      if(!S.names) S.names = {};
      if(!Array.isArray(S.hidden)) S.hidden = [];
      if(!S.items) S.items = {};
      return S;
    };
    const persist = ()=>{
      const S = getLeg();
      try{ if(typeof storeSet==='function') storeSet('style:legend', JSON.stringify(S), false); }catch(_){}
      try{ if(typeof syncActiveGraphFromUI==='function') syncActiveGraphFromUI(); }catch(_){}
      try{ if(typeof scheduleAutosave==='function') scheduleAutosave(); }catch(_){}
    };

    const BUILTIN_LEG_PRESETS = {
      auto:       { name:'Default Auto (Clean Strip)', data:{ position:'', direction:'', symbol:'', labelMode:'full', itemBox:false, frame:undefined, cols:1, size:'', box:'', boxH:'', boxRadius:2, bg:'', borderCol:'', textColor:'', hideEmpty:false } },
      colorboxes: { name:'Color Boxes ■ (Top)',       data:{ position:'top', direction:'row', symbol:'box', labelMode:'full', itemBox:false, frame:false, size:11.5, box:18, boxH:10, boxRadius:2 } },
      nameonly:   { name:'Short Name Only (Y1, Y2)',  data:{ position:'top', direction:'row', symbol:'linesym', labelMode:'long', itemBox:false, frame:false, hideEmpty:true, size:11.5, box:22 } },
      colorpills: { name:'Color Pill Badges (Framed)',data:{ position:'top', direction:'row', symbol:'pill', labelMode:'long', itemBox:true, frame:false, boxRadius:8, size:11.5, box:14, gap:8 } },
      outlinebox: { name:'Outlined Color Boxes □',    data:{ position:'in-tr', direction:'col', symbol:'outline', labelMode:'full', itemBox:false, frame:true, cols:1, size:11.5, box:18, boxH:10, boxRadius:2 } },
      pubinside:  { name:'Publication Inside Box',    data:{ position:'in-tr', direction:'col', symbol:'linesym', labelMode:'long', itemBox:false, frame:true, cols:1, size:11, box:20, bg:'', bgAlpha:0.94, borderCol:'', radius:4 } }
    };
    const PRESET_LS = 'ps_legend_presets_v1';
    const loadUserPresets = ()=>{ try{ return JSON.parse(localStorage.getItem(PRESET_LS)||'{}')||{}; }catch(_){ return {}; } };
    const saveUserPresets = obj=>{ try{ localStorage.setItem(PRESET_LS, JSON.stringify(obj)); }catch(_){} };

    function isLegendVisibleNow(){
      const ov = window._psExportLegendOverride;
      if(ov === 'hide') return false;
      if(ov === 'show') return true;
      const cb = $('showLegend');
      return cb ? !!cb.checked : true;
    }

    function formatItemLabel(origKey, ds, it, S){
      if(S.names && S.names[origKey]) return S.names[origKey];
      const mode = S.labelMode || 'full';
      const raw = String(it.text || ds.label || origKey || '');
      if(mode === 'long'){
        if(ds._psColLongName) return ds._psColLongName;
        const p = origKey.indexOf(' — ');
        return p >= 0 ? origKey.slice(p + 3) : raw;
      }
      if(mode === 'short'){
        if(ds._psColName) return ds._psColName;
        const p = origKey.indexOf(' — ');
        return p >= 0 ? origKey.slice(0, p) : raw;
      }
      return raw;
    }

    function isDatasetEmptyForLegend(ds){
      if(!ds || !Array.isArray(ds.data) || !ds.data.length) return true;
      for(let i=0;i<ds.data.length;i++){
        const e = ds.data[i];
        const v = (e && typeof e === 'object') ? (e.y !== undefined ? +e.y : +e.x) : +e;
        if(Number.isFinite(v)) return false;
      }
      return true;
    }

    function resolveLegendModel(c){
      const S = getLeg();
      const gen = Chart.defaults && Chart.defaults.plugins && Chart.defaults.plugins.legend && Chart.defaults.plugins.legend.labels && Chart.defaults.plugins.legend.labels.generateLabels;
      if(!gen) return null;
      const g = (window.graphs && window.activeGraphIdx !== undefined) ? graphs[activeGraphIdx] : null;
      const dss = (c.data && c.data.datasets) || [];
      let rawItems = [];
      const isPieLike = ['pie','doughnut','polarArea'].includes(c.config && c.config.type);
      /* pies list their slices, not the column name */
      const pieGen = isPieLike && (((((Chart.overrides || {})[c.config.type] || {}).plugins || {}).legend || {}).labels || {}).generateLabels;
      try{ rawItems = (pieGen || gen)(c) || []; }catch(_){ return null; }
      const resolved = [];
      rawItems.forEach(it=>{
        const ds = dss[it.datasetIndex] || {};
        if(ds._psHide) return;
        if(S.hideEmpty && !isPieLike && isDatasetEmptyForLegend(ds)) return;
        const origKey = isPieLike ? String(it.text || ('Item '+((it.index||0)+1))) : String(ds._psOrigLabel || ds._psKey || it.text || ds.label || '');
        if(!origKey) return;
        if((S.hidden || []).includes(origKey) || (S.hidden || []).includes(String(it.text))) return;

        const det = (window._psDetails && (window._psDetails[ds._psKey] || window._psDetails[origKey])) || {};
        const ic = (S.items && S.items[origKey]) || {};
        const baseStroke = toHex(ic.color || det.color || ds.borderColor || it.strokeStyle || it.fillStyle || '#2c6e9e');
        const baseFill = toHex(ic.fillColor || ic.color || det.color || ds.backgroundColor || it.fillStyle || it.strokeStyle || baseStroke);
        const shape = ic.shape || S.symbol || '';
        const isLineDash = Array.isArray(ds.borderDash) && ds.borderDash.length > 0;
        resolved.push({
          origKey,
          datasetIndex: it.datasetIndex,
          index: it.index,
          text: formatItemLabel(origKey, ds, it, S),
          hidden: !!it.hidden,
          strokeStyle: baseStroke,
          fillStyle: baseFill,
          borderColor: ic.borderColor ? toHex(ic.borderColor) : baseStroke,
          fillColor: ic.fillColor ? toHex(ic.fillColor) : baseFill,
          shape,
          boxRadius: Number.isFinite(+ic.boxRadius) ? +ic.boxRadius : (Number.isFinite(+S.boxRadius) ? +S.boxRadius : 2),
          boxH: Number(S.boxH) || 0,
          isOpen: det.symbolFill === 'open',
          hasLine: (det.dash !== 'none' && ds.showLine !== false && !isPieLike && ds.type!=='bar' && c.config.type!=='bar') || isLineDash,
          hasPoint: (det.marker !== 'none' && ds.pointRadius !== 0) || (c.config.type==='scatter' && ds.pointRadius === undefined),
          pointStyle: (typeof ds.pointStyle==='string' ? ds.pointStyle : '') || 'circle',
          rot: det.marker === 'triangleDown' ? 180 : 0,
          lineDash: Array.isArray(ds.borderDash) ? ds.borderDash : [],
          lineWidth: ds.borderWidth || 2,
          isBar: ds.type==='bar' || c.config.type==='bar' || isPieLike
        });
      });
      if(S.reverse) resolved.reverse();
      if(!resolved.length) return null;

      const ctx = c.ctx;
      const fs = Math.max(8, Math.min(28, Number(S.size) || 11.5));
      const bw = Math.max(4, Math.min(60, Number(S.box) || 18));
      const fam = S.fontFamily || (Chart.defaults && Chart.defaults.font && Chart.defaults.font.family) || 'Segoe UI, Arial, sans-serif';
      const pad = Number.isFinite(+S.pad) ? Math.max(2, +S.pad) : 7;
      const gapX = Number.isFinite(+S.gap) ? Math.max(4, +S.gap) : 9;
      const hasAnyItemBox = !!S.itemBox || resolved.some(r => r.shape === 'pill');
      const rowH = Math.max(fs + 6, (S.boxH || 10) + 6) + (hasAnyItemBox ? 4 : 0);

      const pos = S.position || (window.PSX && PSX.legendPos && PSX.legendPos !== 'auto' && PSX.legendPos !== 'none' ? PSX.legendPos : (isPieLike && rawItems.length > 6 ? 'right' : 'top'));
      if(!S.position && window.PSX && PSX.legendPos === 'none') return null;
      const isDragged = !!(g && g.legendXY);
      const isInside = pos.indexOf('in-') === 0;
      const forceGrid = isInside || isDragged || pos === 'left' || pos === 'right' || S.direction === 'col' || (parseInt(S.cols,10)||1) > 1;

      ctx.save();
      ctx.font = fs + 'px ' + fam;
      const titleW = S.title ? (ctx.measureText ? ctx.measureText(S.title).width : S.title.length*fs*0.6) : 0;
      const itemWidths = resolved.map(it=>{
        const tw = ctx.measureText ? ctx.measureText(it.text).width : it.text.length*fs*0.58;
        const hideSw = (it.shape === 'none');
        const swW = hideSw ? 0 : (bw + 6);
        const chipPad = (S.itemBox || it.shape === 'pill') ? 12 : 0;
        return Math.ceil(swW + tw + chipPad);
      });
      ctx.restore();

      const placements = [];
      let boxW = 0, boxH = 0;
      const titleH = S.title ? rowH : 0;

      if(!forceGrid){
        // Horizontal wrapped strip across available chart width
        const maxW = Math.max(140, (c.width || 560) - 20);
        const rows = [];
        let curRow = [], curW = 0;
        resolved.forEach((it, idx)=>{
          const w = itemWidths[idx];
          if(curRow.length && (pad*2 + curW + gapX + w) > maxW){
            rows.push({ items: curRow, contentW: curW });
            curRow = [{ it, idx, w }]; curW = w;
          } else {
            curW += (curRow.length ? gapX : 0) + w;
            curRow.push({ it, idx, w });
          }
        });
        if(curRow.length) rows.push({ items: curRow, contentW: curW });
        const maxRowW = Math.max(titleW, ...rows.map(r=>r.contentW));
        boxW = Math.min(maxW, Math.ceil(pad*2 + maxRowW));
        boxH = Math.ceil(pad*2 + titleH + rows.length * rowH - 2);
        rows.forEach((row, rIdx)=>{
          let rx = pad;
          const al = S.align || 'center';
          if(al === 'center') rx = Math.max(pad, (boxW - row.contentW)/2);
          else if(al === 'end') rx = Math.max(pad, boxW - pad - row.contentW);
          row.items.forEach(entry=>{
            placements.push({ it: entry.it, relX: rx, relY: pad + titleH + rIdx*rowH + rowH/2 - 1, w: entry.w, h: rowH - 2 });
            rx += entry.w + gapX;
          });
        });
      } else {
        const cols = Math.max(1, Math.min(3, parseInt(S.cols, 10) || 1));
        const rowsPerCol = Math.ceil(resolved.length / cols);
        const maxItemW = Math.max(titleW / cols, ...itemWidths);
        const colW = Math.ceil(maxItemW + (cols > 1 ? gapX : 0));
        boxW = Math.ceil(pad*2 + colW*cols - (cols > 1 ? gapX : 0));
        boxH = Math.ceil(pad*2 + titleH + rowsPerCol * rowH - 2);
        resolved.forEach((it, idx)=>{
          const ci = Math.floor(idx / rowsPerCol), ri = idx % rowsPerCol;
          placements.push({ it, relX: pad + ci*colW, relY: pad + titleH + ri*rowH + rowH/2 - 1, w: itemWidths[idx], h: rowH - 2 });
        });
      }

      return { S, g, resolved, placements, fs, bw, fam, pad, rowH, titleH, boxW, boxH, pos, isInside, isDragged };
    }

    function computeOrigin(c, model){
      const cw = c.width || 500, ch = c.height || 340;
      const a = c.chartArea || { left: 42, top: 30, right: cw - 16, bottom: ch - 30 };
      const { boxW, boxH, pos, isDragged, g, S } = model;
      let x0 = 0, y0 = 0;
      if(isDragged && g && g.legendXY){
        x0 = Math.max(2, Math.min(cw - boxW - 2, g.legendXY.x * cw));
        y0 = Math.max(2, Math.min(ch - boxH - 2, g.legendXY.y * ch));
      } else if(pos === 'top'){
        const al = S.align || 'center';
        x0 = al === 'start' ? a.left : (al === 'end' ? Math.max(4, a.right - boxW) : Math.max(4, (a.left + a.right - boxW)/2));
        y0 = 7;
      } else if(pos === 'bottom'){
        const al = S.align || 'center';
        x0 = al === 'start' ? a.left : (al === 'end' ? Math.max(4, a.right - boxW) : Math.max(4, (a.left + a.right - boxW)/2));
        y0 = Math.max(6, ch - boxH - 6);
      } else if(pos === 'left'){
        x0 = 6; y0 = Math.max(6, (a.top + a.bottom - boxH)/2);
      } else if(pos === 'right'){
        x0 = Math.max(6, cw - boxW - 6); y0 = Math.max(6, (a.top + a.bottom - boxH)/2);
      } else {
        const right = pos.endsWith('r'), bottom = pos.includes('-b');
        x0 = right ? Math.max(a.left+2, a.right - boxW - 8) : a.left + 8;
        y0 = bottom ? Math.max(a.top+2, a.bottom - boxH - 8) : a.top + 8;
      }
      return { x0, y0 };
    }

    function applyLegendPadding(c){
      if(!c.canvas || c.canvas.id !== 'mainChart' || !c.config || !c.config.options) return;
      const cfgOpts = c.config.options;
      cfgOpts.plugins = cfgOpts.plugins || {};
      if(!cfgOpts.plugins.legend || typeof cfgOpts.plugins.legend !== 'object') cfgOpts.plugins.legend = {};
      cfgOpts.plugins.legend.display = false;
      if(c.options && c.options.plugins && c.options.plugins.legend) c.options.plugins.legend.display = false;
      if(!c.ctx && c.canvas.getContext) c.ctx = c.canvas.getContext('2d');
      if(!c.ctx) return;
      if(!cfgOpts.layout || typeof cfgOpts.layout !== 'object') cfgOpts.layout = {};
      const prevP = cfgOpts.layout.padding;
      const base = (typeof prevP === 'number')
        ? { top:prevP, right:prevP, bottom:prevP, left:prevP }
        : {
            top: (prevP && Number.isFinite(+prevP.top)) ? +prevP.top : 6,
            right: (prevP && Number.isFinite(+prevP.right)) ? +prevP.right : 6,
            bottom: (prevP && Number.isFinite(+prevP.bottom)) ? +prevP.bottom : 6,
            left: (prevP && Number.isFinite(+prevP.left)) ? +prevP.left : 6
          };
      const lastL = c._psLastLegPad || { top:0, right:0, bottom:0, left:0 };
      base.top = Math.max(4, base.top - lastL.top);
      base.right = Math.max(4, base.right - lastL.right);
      base.bottom = Math.max(4, base.bottom - lastL.bottom);
      base.left = Math.max(4, base.left - lastL.left);

      const addPad = { top:0, right:0, bottom:0, left:0 };
      const proDis = !!(c._psDisableProLegend || (c.options && c.options._psDisableProLegend) || (c.config && (c.config._psDisableProLegend || (c.config._config && c.config._config._psDisableProLegend))));
      if(isLegendVisibleNow() && !proDis){
        const m = resolveLegendModel(c);
        if(m && !m.isDragged && !m.isInside){
          if(m.pos === 'top') addPad.top = m.boxH + 16;
          else if(m.pos === 'bottom') addPad.bottom = m.boxH + 14;
          else if(m.pos === 'left') addPad.left = m.boxW + 12;
          else if(m.pos === 'right') addPad.right = m.boxW + 12;
        }
      }
      const needBarPad = (c.data && c.data.datasets || []).some((d, di) => {
        if(!d || (c.isDatasetVisible && !c.isDatasetVisible(di))) return false;
        const key = d._psKey !== undefined ? d._psKey : d.label;
        const o = window._psDetails && window._psDetails[key];
        return !!(o && o.colorMap && o.colorMap !== 'none' && o.showColorbar !== false);
      });
      if(needBarPad) addPad.right += 74;
      const ap = window._psAxisPro || {};
      if(ap.x && ap.x.mirrorMode === 'labels') addPad.top += 20;
      if(ap.y && ap.y.mirrorMode === 'labels' && !(cfgOpts.scales && cfgOpts.scales.y1)) addPad.right += 36;
      c._psLastLegPad = addPad;
      cfgOpts.layout.padding = {
        top: base.top + addPad.top,
        right: base.right + addPad.right,
        bottom: base.bottom + addPad.bottom,
        left: base.left + addPad.left
      };
    }

    if(!window._psLegendProReg){
      window._psLegendProReg = true;
      Chart.register({
        id: 'psLegendProRenderer',
        beforeInit(c){
          applyLegendPadding(c);
        },
        beforeUpdate(c){
          applyLegendPadding(c);
        },
        beforeLayout(c){
          applyLegendPadding(c);
        },
        afterDraw(c){
          if(!c.canvas || c.canvas.id !== 'mainChart' || !c.chartArea) return;
          c._psLegendHitBoxes = [];
          c._psLegendBoxRect = null;
          if(c._psDisableProLegend || (c.options && c.options._psDisableProLegend) || (c.config && (c.config._psDisableProLegend || (c.config._config && c.config._config._psDisableProLegend)))) return;
          if(!isLegendVisibleNow()) return;
          const m = resolveLegendModel(c);
          if(!m) return;
          const { S, placements, fs, bw, fam, pad, rowH, boxW, boxH, isInside, isDragged } = m;
          const { x0, y0 } = computeOrigin(c, m);
          const ctx = c.ctx;
          const dark = isDark();
          const showFrame = (S.frame !== undefined) ? !!S.frame : (isInside || isDragged || !!S.bg);

          ctx.save();
          if(showFrame){
            const alpha = Number.isFinite(+S.bgAlpha) ? Math.max(0.05, Math.min(1, +S.bgAlpha)) : 0.92;
            const bgCol = S.bg ? hexRgba(toHex(S.bg), alpha) : (dark ? `rgba(30,36,44,${alpha})` : `rgba(255,255,255,${alpha})`);
            const rad = Number.isFinite(+S.radius) ? +S.radius : 4;
            drawRoundPath(ctx, x0, y0, boxW, boxH, rad);
            ctx.fillStyle = bgCol;
            ctx.fill();
            const bwOuter = Number.isFinite(+S.borderW) ? +S.borderW : 1;
            if(bwOuter > 0){
              ctx.strokeStyle = S.borderCol || (dark ? '#475569' : '#64748b');
              ctx.lineWidth = bwOuter;
              ctx.stroke();
            }
          }

          let effBgDark = dark;
          if(showFrame && S.bg){
            const bh = toHex(S.bg).slice(1);
            const br = parseInt(bh.slice(0,2),16)||0, bgG = parseInt(bh.slice(2,4),16)||0, bb = parseInt(bh.slice(4,6),16)||0;
            effBgDark = (0.299*br + 0.587*bgG + 0.114*bb) < 138;
          }
          const inkCol = S.textColor || (effBgDark ? '#e2e8f0' : '#1e293b');
          ctx.textBaseline = 'middle';
          if(S.title){
            ctx.fillStyle = inkCol;
            ctx.textAlign = 'left';
            ctx.font = 'bold ' + fs + 'px ' + fam;
            ctx.fillText(S.title, x0 + pad, y0 + pad + rowH/2 - 1);
          }

          ctx.font = fs + 'px ' + fam;
          placements.forEach(p=>{
            const it = p.it;
            const ix = x0 + p.relX, iy = y0 + p.relY;
            const isPill = !!S.itemBox || it.shape === 'pill';
            ctx.save();
            ctx.globalAlpha = it.hidden ? 0.36 : 1;
            if(isPill){
              const chipH = p.h - 2, chipY = iy - chipH/2;
              const pillFill = S.itemBg ? hexRgba(toHex(S.itemBg), 0.85) : hexRgba(toHex(it.fillColor || it.strokeStyle), dark ? 0.22 : 0.12);
              const pillBd = S.itemBorderCol ? toHex(S.itemBorderCol) : (it.borderColor || it.strokeStyle);
              drawRoundPath(ctx, ix, chipY, p.w, chipH, Math.max(2, it.boxRadius ?? 4));
              ctx.fillStyle = pillFill;
              ctx.fill();
              ctx.strokeStyle = pillBd;
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }
            const swX = ix + (isPill ? 6 : 0);
            const txtOff = (it.shape === 'none') ? 0 : (bw + 6);
            if(it.shape !== 'none') window._psDrawLegendSwatch(ctx, it, swX, iy, bw, fs, it.shape);
            ctx.fillStyle = inkCol;
            ctx.textAlign = 'left';
            ctx.fillText(it.text, swX + txtOff, iy);
            ctx.restore();
            c._psLegendHitBoxes.push({ x: ix, y: iy - p.h/2, w: p.w, h: p.h, datasetIndex: it.datasetIndex, index: it.index, origKey: it.origKey, dispText: it.text });
          });

          c._psLegendBoxRect = { x: x0, y: y0, w: boxW, h: boxH };
          ctx.restore();
        }
      });
    }

    window.PS_LEGEND_PRO = {
      open(focusKey){
        const S = getLeg();
        const cdt = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart, dss = (cdt && cdt.data && cdt.data.datasets) || [];
        if(!cdt || !dss.length) return setStatus('Plot a graph first before customizing Legend & Color Boxes.');
        const isPieLike = ['pie','doughnut','polarArea'].includes(cdt.config && cdt.config.type);
        const origEntries = [];
        const seen = new Set();
        if(isPieLike && cdt.data && Array.isArray(cdt.data.labels)){
          cdt.data.labels.forEach((lbl, idx)=>{
            const k = String(lbl || ('Item '+(idx+1)));
            if(seen.has(k)) return; seen.add(k);
            const ds0 = dss[0] || {};
            const colArr = Array.isArray(ds0.backgroundColor) ? ds0.backgroundColor : [ds0.backgroundColor || '#2c6e9e'];
            origEntries.push({ origKey:k, defaultColor: toHex(colArr[idx % colArr.length]), empty:false, ds:ds0 });
          });
        } else {
          dss.forEach(d=>{
            if(d._psHide) return;
            const k = String(d._psOrigLabel || d._psKey || d.label || '');
            if(!k || seen.has(k)) return; seen.add(k);
            const det = (window._psDetails && (window._psDetails[d._psKey] || window._psDetails[k])) || {};
            origEntries.push({ origKey:k, defaultColor: toHex(det.color || d.borderColor || d.backgroundColor || '#2c6e9e'), empty: isDatasetEmptyForLegend(d), ds:d });
          });
        }

        const sel = (id, opts, cur, cls) => `<select class="num ${cls||''}" style="width:100%" id="${id}">${opts.map(([v,n])=>`<option value="${v}"${String(v)===String(cur??'')?' selected':''}>${n}</option>`).join('')}</select>`;
        const shpOpts = [['','Auto'],['box','Filled Box ■'],['outline','Outline Box □'],['pill','Color Pill'],['line','Line —'],['linesym','Line + Sym'],['circle','Circle ●'],['triangle','Triangle ▲'],['rectRot','Diamond ◆'],['none','Text Only']];

        const g = (window.graphs && window.activeGraphIdx !== undefined) ? graphs[activeGraphIdx] : null;
        const _snapLeg = JSON.stringify(S);
        const _snapDet = JSON.stringify(window._psDetails || {});
        const _snapShow = $('showLegend') ? !!$('showLegend').checked : true;
        const _snapPos = g && g.legendXY ? JSON.stringify(g.legendXY) : null;

        const buildEntriesHtml = ()=>{
          return `<div class="lgp-tbl"><div class="lgp-tr hdr"><span>On</span><span>Series</span><span>Fill</span><span>Box Bd</span><span>Swatch</span><span>Custom Label</span></div>` +
          origEntries.map((e, idx)=>{
            const k = e.origKey;
            const ic = (S.items && S.items[k]) || {};
            const fillCol = toHex(ic.color || e.defaultColor);
            const bdCol = toHex(ic.borderColor || ic.color || e.defaultColor);
            const vis = !(S.hidden || []).includes(k);
            const nm = (S.names && S.names[k]) || '';
            const shp = ic.shape || '';
            const empTag = e.empty ? ' <span style="opacity:.55">(empty)</span>' : '';
            const focusBg = (focusKey && focusKey === k) ? ' style="background:var(--sel)"' : '';
            return `<div class="lgp-tr"${focusBg} data-k="${esc(k)}" data-i="${idx}">`+
              `<input type="checkbox" class="lgpVis"${vis?' checked':''} title="Show in legend">`+
              `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(k)}">${esc(k)}${empTag}</span>`+
              `<input type="color" class="lgpCol" value="${fillCol}" title="Swatch / curve color">`+
              `<input type="color" class="lgpBCol" value="${bdCol}" data-custom="${ic.borderColor?'1':'0'}" title="Swatch border color">`+
              `<select class="num lgpShp" style="width:100%">${shpOpts.map(([v,n])=>`<option value="${v}"${v===shp?' selected':''}>${n}</option>`).join('')}</select>`+
              `<input class="num lgpNm" style="width:100%" placeholder="${esc(formatItemLabel(k, e.ds, {text:k}, S))}" value="${esc(nm)}">`+
            `</div>`;
          }).join('') + `</div>`;
        };

        const userPresets = loadUserPresets();
        const presetOptions = () => {
          const ups = loadUserPresets();
          return [['','Apply saved / built-in style…']]
            .concat(Object.keys(BUILTIN_LEG_PRESETS).map(k=>['b:'+k, '★ '+BUILTIN_LEG_PRESETS[k].name]))
            .concat(Object.keys(ups).map(k=>['u:'+k, '💾 '+k]));
        };
        const dirVal = S.cols > 1 ? ('col'+S.cols) : (S.direction || '');
        const hasDragged = !!(g && g.legendXY);

        const html = `<div class="lgp-wrap">`+
          `<div class="lgp-bar">`+
            `<label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" id="lgpShow"${isLegendVisibleNow()?' checked':''}> <b>Show Legend</b></label>`+
            `<label style="display:flex;gap:4px;align-items:center;cursor:pointer" title="Automatically hide columns with 0 plotted numbers"><input type="checkbox" id="lgpHideEmp"${S.hideEmpty?' checked':''}> Hide empty</label>`+
            `<label style="display:flex;gap:4px;align-items:center;cursor:pointer" title="Updating an item color also colors its curve/bars"><input type="checkbox" id="lgpSyncCol" checked> Sync series colors</label>`+
            `<label style="display:flex;gap:4px;align-items:center;cursor:pointer" title="Preview updates live on the graph"><input type="checkbox" id="lgpLive" checked> Live</label>`+
            (hasDragged ? `<button type="button" class="btn" id="lgpRstPos" style="margin-left:auto;padding:2px 6px;font-size:11px">↺ Dock Pos</button>` : '')+
          `</div>`+

          `<fieldset class="lgp-sec"><legend>Saved Legend &amp; Color-Box Styles</legend>`+
            `<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">`+
              sel('lgpPresetSel', presetOptions(), '') +
              `<input class="num" id="lgpSaveName" placeholder="Style name…" style="width:120px">`+
              `<button type="button" class="btn" id="lgpSavePresetBtn" style="padding:3px 8px">💾 Save Style</button>`+
              `<button type="button" class="btn" id="lgpDelPresetBtn" title="Delete selected custom saved style" style="padding:3px 7px">🗑</button>`+
            `</div>`+
          `</fieldset>`+

          `<fieldset class="lgp-sec"><legend>Per-Series Color Boxes, Shapes &amp; Labels</legend>`+
            `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap">`+
              `<span class="small">Auto Label Format:</span>`+
              sel('lgpLblMode', [['full','Full (B — Y1)'],['long','Name Only (Y1)'],['short','Short (B)']], S.labelMode||'full') +
            `</div>`+
            `<div id="lgpEntriesWrap">${buildEntriesHtml()}</div>`+
          `</fieldset>`+

          `<fieldset class="lgp-sec"><legend>Position, Layout &amp; Outer Box Frame</legend>`+
            `<div class="lgp-grid">`+
              `<div class="lgp-fld"><label>Placement</label>${sel('lgpPos',[['top','Top (Outside)'],['bottom','Bottom (Outside)'],['left','Left (Outside)'],['right','Right (Outside)'],['in-tr','Inside Top-Right'],['in-tl','Inside Top-Left'],['in-br','Inside Bottom-Right'],['in-bl','Inside Bottom-Left']], S.position||'top')}</div>`+
              `<div class="lgp-fld"><label>Flow / Columns</label>${sel('lgpFlow',[['','Auto Strip'],['row','Horizontal Row'],['col','Vertical 1-Col'],['col2','Grid 2-Col'],['col3','Grid 3-Col']], dirVal)}</div>`+
              `<div class="lgp-fld"><label>Global Swatch</label>${sel('lgpSym', shpOpts, S.symbol||'')}</div>`+
              `<div class="lgp-fld"><label>Align (Top/Bottom)</label>${sel('lgpAl',[['center','Center'],['start','Left'],['end','Right']], S.align||'center')}</div>`+
              `<div class="lgp-fld"><label>Font Family</label>${sel('lgpFam',[['','Auto'],['Segoe UI, Arial, sans-serif','Segoe UI / Sans'],['Arial, sans-serif','Arial'],['Georgia, serif','Georgia Serif'],['Times New Roman, serif','Times New Roman'],['Consolas, monospace','Monospace']], S.fontFamily||'')}</div>`+
              `<div class="lgp-fld"><label>Font Size (px)</label><input class="num" type="number" id="lgpSz" min="8" max="26" step="0.5" value="${S.size||''}" placeholder="11.5"></div>`+
              `<div class="lgp-fld"><label>Swatch W × H (px)</label><div style="display:flex;gap:4px"><input class="num" type="number" id="lgpBx" min="4" max="60" value="${S.box||''}" placeholder="18" style="width:50%"><input class="num" type="number" id="lgpBxH" min="4" max="30" value="${S.boxH||''}" placeholder="10" style="width:50%"></div></div>`+
              `<div class="lgp-fld"><label>Header Title</label><input class="num" id="lgpTi" value="${esc(S.title||'')}" placeholder="optional"></div>`+
              `<div class="lgp-fld"><label>Box Corner Radius</label><input class="num" type="number" id="lgpRad" min="0" max="20" value="${S.radius!==undefined?S.radius:4}"></div>`+
            `</div>`+
            `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:11px">`+
              `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="lgpItemBox"${S.itemBox?' checked':''}> Box each item</label>`+
              `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="lgpFr"${S.frame===true||((S.frame===undefined)&&((S.position||'').startsWith('in-')||hasDragged))?' checked':''}> Outer frame box</label>`+
              `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="lgpRev"${S.reverse?' checked':''}> Reverse</label>`+
              `<button type="button" class="btn" id="lgpRstAll" style="margin-left:auto;color:#b71c1c;padding:2px 8px;font-size:11px">↺ Reset Defaults</button>`+
            `</div>`+
            `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px;padding-top:5px;border-top:1px dashed var(--border);font-size:11px">`+
              `<div class="lgp-cbox"><label>Fill</label><input type="color" id="lgpBg" value="${toHex(S.bg||'#ffffff')}" data-set="${S.bg?'1':'0'}"><input type="number" class="num" id="lgpBgA" min="0.1" max="1" step="0.05" style="width:58px" value="${S.bgAlpha!==undefined?S.bgAlpha:0.92}" title="Box fill opacity"></div>`+
              `<div class="lgp-cbox"><label>Border</label><input type="color" id="lgpBdC" value="${toHex(S.borderCol||'#64748b')}" data-set="${S.borderCol?'1':'0'}"><input type="number" class="num" id="lgpBdW" min="0" max="6" step="0.5" style="width:54px" value="${S.borderW!==undefined?S.borderW:1}" title="Border width (px)"></div>`+
              `<div class="lgp-cbox"><label>Text</label><input type="color" id="lgpTxtC" value="${toHex(S.textColor||'#1e293b')}" data-set="${S.textColor?'1':'0'}"></div>`+
            `</div>`+
          `</fieldset>`+
        `</div>`;

        const readAndApply = (shouldSave) => {
          S.position = $('lgpPos').value || undefined;
          const fv = $('lgpFlow').value;
          if(fv==='col2'||fv==='col3'){ S.cols=+fv.slice(3); S.direction='col'; }
          else if(fv==='col'){ S.cols=1; S.direction='col'; }
          else if(fv==='row'){ S.cols=1; S.direction='row'; }
          else { S.cols=1; S.direction=undefined; }

          S.symbol = $('lgpSym').value || undefined;
          S.align = $('lgpAl').value || 'center';
          S.fontFamily = $('lgpFam').value || undefined;
          S.size = num($('lgpSz').value);
          S.box = num($('lgpBx').value);
          S.boxH = num($('lgpBxH').value);
          S.title = $('lgpTi').value.trim() || undefined;
          S.radius = num($('lgpRad').value);
          S.labelMode = $('lgpLblMode').value || 'full';
          S.hideEmpty = !!$('lgpHideEmp').checked;
          S.itemBox = !!$('lgpItemBox').checked;
          S.frame = !!$('lgpFr').checked;
          S.reverse = !!$('lgpRev').checked;
          if($('lgpBg').dataset.set === '1') S.bg = $('lgpBg').value;
          S.bgAlpha = num($('lgpBgA').value);
          if($('lgpBdC').dataset.set === '1') S.borderCol = $('lgpBdC').value;
          S.borderW = num($('lgpBdW').value);
          if($('lgpTxtC').dataset.set === '1') S.textColor = $('lgpTxtC').value;

          const syncCurveCols = !!($('lgpSyncCol') && $('lgpSyncCol').checked);
          S.names = {}; S.hidden = []; S.items = {};
          document.querySelectorAll('#lgpEntriesWrap .lgp-tr[data-k]').forEach(row=>{
            const k = row.dataset.k;
            const vis = row.querySelector('.lgpVis').checked;
            const col = row.querySelector('.lgpCol').value;
            const bColEl = row.querySelector('.lgpBCol');
            const shp = row.querySelector('.lgpShp').value;
            const nm = row.querySelector('.lgpNm').value.trim();
            if(!vis) S.hidden.push(k);
            if(nm) S.names[k] = nm;
            const obj = {};
            if(row.querySelector('.lgpCol').dataset.dirty === '1' || col !== (origEntries[+row.dataset.i]||{}).defaultColor){
              obj.color = col;
              if(syncCurveCols){
                window._psDetails = window._psDetails || {};
                const dObj = origEntries[+row.dataset.i] && origEntries[+row.dataset.i].ds;
                const dKey = (dObj && dObj._psKey) || k;
                window._psDetails[dKey] = Object.assign({}, window._psDetails[dKey]||{}, { color: col });
                if(dObj && !Array.isArray(dObj.backgroundColor)){
                  dObj.borderColor = col;
                  if(dObj.type==='bar' || cdt.config.type==='bar') dObj.backgroundColor = col;
                }
              }
            }
            if(bColEl.dataset.custom === '1') obj.borderColor = bColEl.value;
            if(shp) obj.shape = shp;
            if(Object.keys(obj).length) S.items[k] = obj;
          });

          if($('showLegend')) $('showLegend').checked = $('lgpShow').checked;
          if(shouldSave) persist();
          const liveCh1 = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
          if(liveCh1){ liveCh1.stop(); liveCh1.update('none'); liveCh1.draw(); }
          else if(typeof plotGraph === 'function') plotGraph();
        };

        let _lgpCommitted = false;
        showPrompt('Legend & Color-Box Customizer', html, ()=>{
          _lgpCommitted = true;
          if(typeof snapshotState === 'function') snapshotState();
          readAndApply(true);
          setStatus('Legend & Color Boxes customized and saved.');
        });

        setTimeout(()=>{
          const onCancelRestore = ()=>{
            const cEl = $('promptCancel');
            if(!cEl) return;
            cEl.addEventListener('click', ()=>{
              if(_lgpCommitted) return;
              _lgpCommitted = true;
              try{
                const pLeg = JSON.parse(_snapLeg);
                Object.keys(S).forEach(k=>delete S[k]);
                Object.assign(S, pLeg);
                if(window._psDetails){
                  const pDet = JSON.parse(_snapDet);
                  Object.keys(window._psDetails).forEach(k=>delete window._psDetails[k]);
                  Object.assign(window._psDetails, pDet);
                }
                if($('showLegend')) $('showLegend').checked = _snapShow;
                if(g){ if(_snapPos) g.legendXY = JSON.parse(_snapPos); else delete g.legendXY; }
                const liveCh2 = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
                if(liveCh2){ liveCh2.stop(); liveCh2.update('none'); liveCh2.draw(); }
              }catch(_){}
            }, { once: true });
          };
          onCancelRestore();
          const onLive = ()=>{ if($('lgpLive') && $('lgpLive').checked) readAndApply(false); };
          ['lgpShow','lgpHideEmp','lgpSyncCol','lgpPos','lgpFlow','lgpSym','lgpAl','lgpFam','lgpSz','lgpBx','lgpBxH','lgpTi','lgpRad','lgpLblMode','lgpItemBox','lgpFr','lgpRev','lgpBgA','lgpBdW'].forEach(id=>{
            const el=$(id); if(el){ el.addEventListener('change', onLive); if(el.tagName==='INPUT' && el.type!=='checkbox') el.addEventListener('input', onLive); }
          });
          ['lgpBg','lgpBdC','lgpTxtC'].forEach(id=>{ const el=$(id); if(el) el.addEventListener('input', ()=>{ el.dataset.set='1'; onLive(); }); });
          document.querySelectorAll('#lgpEntriesWrap input, #lgpEntriesWrap select').forEach(el=>{
            el.addEventListener('input', ()=>{ if(el.classList.contains('lgpCol')) el.dataset.dirty='1'; if(el.classList.contains('lgpBCol')) el.dataset.custom='1'; onLive(); });
            el.addEventListener('change', ()=>{ if(el.classList.contains('lgpCol')) el.dataset.dirty='1'; if(el.classList.contains('lgpBCol')) el.dataset.custom='1'; onLive(); });
          });
          if($('lgpRstPos')) $('lgpRstPos').onclick = ()=>{
            if(g) delete g.legendXY;
            onLive();
            setStatus('Legend docked back to placement slot.');
          };
          if($('lgpPresetSel')) $('lgpPresetSel').onchange = e=>{
            const val = e.target.value; if(!val) return;
            const [kind, key] = [val.slice(0,2), val.slice(2)];
            let pData = null;
            if(kind==='b:' && BUILTIN_LEG_PRESETS[key]) pData = BUILTIN_LEG_PRESETS[key].data;
            else if(kind==='u:'){ const ups = loadUserPresets(); pData = ups[key]; }
            if(pData){
              const cl = JSON.parse(JSON.stringify(pData));
              Object.assign(S, cl);
              if(Array.isArray(pData.paletteCols)){
                S.items = S.items || {};
                origEntries.forEach((ent, i)=>{
                  const c = pData.paletteCols[i % pData.paletteCols.length];
                  S.items[ent.origKey] = Object.assign({}, S.items[ent.origKey]||{}, { color:c });
                });
              }
              _lgpCommitted = true;
              persist();
              $('promptModal').classList.remove('show');
              const liveCh = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
              if(liveCh) liveCh.update('none');
              window.PS_LEGEND_PRO.open();
              setStatus('Applied Legend style preset.');
            }
          };
          if($('lgpSavePresetBtn')) $('lgpSavePresetBtn').onclick = ()=>{
            readAndApply(true);
            const nm = ($('lgpSaveName').value || '').trim();
            if(!nm) return setStatus('Enter a name for this saved Legend style.');
            const ups = loadUserPresets();
            const saved = JSON.parse(JSON.stringify(S));
            saved.paletteCols = origEntries.map(e => ((S.items||{})[e.origKey]||{}).color || e.defaultColor);
            delete saved.names; delete saved.hidden;
            ups[nm] = saved;
            saveUserPresets(ups);
            const pSel = $('lgpPresetSel');
            if(pSel){
              pSel.innerHTML = presetOptions().map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
              pSel.value = 'u:' + nm;
            }
            $('lgpSaveName').value = '';
            setStatus(`Saved Legend & Color-Box style "${nm}".`);
          };
          if($('lgpDelPresetBtn')) $('lgpDelPresetBtn').onclick = ()=>{
            const pSel = $('lgpPresetSel');
            const val = pSel ? pSel.value : '';
            if(!val.startsWith('u:')) return setStatus('Select a custom 💾 saved style first to delete.');
            const nm = val.slice(2), ups = loadUserPresets();
            delete ups[nm]; saveUserPresets(ups);
            pSel.innerHTML = presetOptions().map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('');
            setStatus(`Deleted saved style "${nm}".`);
          };
          if($('lgpRstAll')) $('lgpRstAll').onclick = ()=>{
            _lgpCommitted = true;
            if(typeof snapshotState === 'function') snapshotState();
            Object.keys(S).forEach(k=>delete S[k]);
            S.names = {}; S.hidden = []; S.items = {};
            if(g) delete g.legendXY;
            if($('showLegend')) $('showLegend').checked = true;
            persist();
            $('promptModal').classList.remove('show');
            const liveCh = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
            if(liveCh) liveCh.update('none'); else if(typeof plotGraph==='function') plotGraph();
            setStatus('Reset all legend customizations to defaults.');
          };
        }, 20);
      }
    };
  }
  upgradeLegendHooks();

  /* ---- Unified Publication Plot Details Pro Modal ---- */
  const ORIGIN_CYCLE_COLS = ['#000000','#dc2626','#1d4ed8','#15803d','#9333ea','#ea580c','#0891b2','#be185d'];
  const ORIGIN_CYCLE_SYMS = ['circle','rect','triangle','triangleDown','rectRot','star','cross','crossRot'];
  const ORIGIN_CYCLE_DASH = ['solid','dash','dot','dashdot'];

  function openPlotDetailsProDialog(initialIdx){
    if(!window.chart || !chart.data || !chart.data.datasets || !chart.data.datasets.length){
      return setStatus('Plot a graph first, then open Plot Details Pro.');
    }
    const dss = chart.data.datasets;
    let curIdx = (initialIdx >= 0 && initialIdx < dss.length) ? initialIdx : 0;
    let curTab = 'ln';

    const ax2 = window._axis2Cols = window._axis2Cols || new Set();
    const workDet = {}, workAx = {};
    dss.forEach((d, i)=>{
      const key = d._psKey !== undefined ? d._psKey : d.label;
      workDet[i] = Object.assign({ key }, window._psDetails[key] || {});
      if(!workDet[i].color) workDet[i].color = toHex(d.borderColor);
      workAx[i] = d._ci !== undefined ? (ax2.has(d._ci) ? 'R' : 'L') : (d.yAxisID==='y1' ? 'R' : 'L');
    });
    const workGrp = Object.assign({ stackYMode:'none', stackYVal:'' }, window._psPlotGroup || {});

    const TABS = [['ln','Line & Fill'],['sym','Symbol & Map'],['bar','Bar & Labels'],['drp','Drop Lines'],['lg','Group & Legend']];

    const readPane = ()=>{
      const o = workDet[curIdx] = workDet[curIdx] || {};
      const g = id => $('pdp_' + id);
      if(curTab === 'ln' && g('D')){
        o.hidden = !g('Vis').checked;
        const nm = g('Nm').value.trim();
        o.label = (nm && nm !== o.key) ? nm : undefined;
        o.color = g('Col').value;
        o.dash = g('D').value;
        o.width = num(g('W').value);
        o.connect = g('Con').value || undefined;
        o.tension = num(g('Ten').value);
        o.lineAlpha = num(g('LAlp').value);
        o.spanGaps = !!g('Gap').checked;
        o.fillMode = g('FM').value;
        o.fillArea = (o.fillMode === 'origin');
        o.fillAlpha = num(g('FAlp').value);
        if(g('Ax')) workAx[curIdx] = g('Ax').value;
      } else if(curTab === 'sym' && g('Mk')){
        o.marker = g('Mk').value || undefined;
        o.radius = num(g('R').value);
        o.symbolFill = g('Sf').value || 'solid';
        o.edgeWidth = num(g('Ew').value);
        o.pointSkip = Math.max(1, parseInt(g('Sk').value, 10) || 1);
        o.colorMap = g('Cm').value;
        o.cmScheme = g('Cms').value;
        o.cmCol = g('Cmc').value;
        o.showColorbar = !!g('Cmb').checked;
        o.sizeCol = g('Szc').value;
        o.sizeMin = num(g('Sz0').value);
        o.sizeMax = num(g('Sz1').value);
      } else if(curTab === 'bar' && g('Pat')){
        o.barPattern = g('Pat').value;
        o.barPct = num(g('Bw').value);
        o.barBorderW = num(g('Bbw').value);
        o.dataLabels = g('Dl').value;
        o.labelDec = num(g('Ldc').value);
      } else if(curTab === 'drp' && g('Drp')){
        o.dropLine = g('Drp').value;
        o.dropDash = g('DrD').value;
        o.dropWidth = num(g('DrW').value);
      } else if(curTab === 'lg' && g('StkM')){
        workGrp.stackYMode = g('StkM').value;
        workGrp.stackYVal = num(g('StkV').value);
      }
    };

    const commit = keepOpen => {
      readPane();
      let layerChanged = false;
      window._psPlotGroup = Object.assign({}, workGrp);
      dss.forEach((d, i)=>{
        const o = Object.assign({}, workDet[i]);
        const key = o.key || d.label;
        delete o.key;
        window._psDetails[key] = o;
        if(d._ci !== undefined){
          const wantR = workAx[i] === 'R', hadR = ax2.has(d._ci);
          if(wantR !== hadR){ if(wantR) ax2.add(d._ci); else ax2.delete(d._ci); layerChanged = true; }
        }
      });
      if(typeof snapshotState === 'function' && !keepOpen) snapshotState();
      if(typeof plotGraph === 'function') plotGraph();
      else chart.update();
      if(!keepOpen && typeof syncActiveGraphFromUI === 'function') syncActiveGraphFromUI();
      if(!keepOpen && typeof scheduleAutosave === 'function') scheduleAutosave();
      setStatus('Plot Details Pro applied.');
    };

    const renderBody = () => {
      const d = dss[curIdx], o = workDet[curIdx] || {};
      const sel = (id, opts, cur) => `<select class="num" style="width:100%" id="pdp_${id}">${opts.map(([v,n])=>`<option value="${v}"${String(v)===String(cur??'')?' selected':''}>${n}</option>`).join('')}</select>`;
      const colsOpts = [['','(none)'].concat()].length ? [['','(None)']].concat((window.columns||[]).map((c,i)=>[String(i), esc(c.longName||c.name)])) : [['','(None)']];

      $('pdpRail').innerHTML = dss.map((ds, i)=>{
        const oi = workDet[i] || {};
        return `<button type="button" class="pdp-sbtn${i===curIdx?' active':''}" data-si="${i}"><span class="pdp-dot" style="background:${esc(oi.color||'#2c6e9e')}"></span><span class="pdp-snm">${esc(oi.label||ds.label||('Series '+(i+1)))}</span><span class="pdp-ax">${workAx[i]}</span></button>`;
      }).join('') +
      `<div style="margin-top:8px;border-top:1px solid var(--line,#cbd5e1);padding-top:8px;display:flex;flex-direction:column;gap:4px">`+
      `<button type="button" class="btn" id="pdpCopyAll">⧉ Copy Style → All</button>`+
      `<button type="button" class="btn" id="pdpGrpOrigin">★ Increment Symbols</button>`+
      `<button type="button" class="btn" id="pdpGrpBW">▤ B&amp;W Print Cycle</button></div>`;

      $('pdpTabs').innerHTML = TABS.map(([id,lbl])=>`<button type="button" class="pdp-tab${id===curTab?' active':''}" data-tab="${id}">${lbl}</button>`).join('');

      let h = '';
      if(curTab === 'ln'){
        const fm = o.fillMode || (o.fillArea ? 'origin' : 'none');
        h = `<div class="pdp-box"><h4>Series Identity &amp; Layer</h4>`+
          `<div class="pdp-row"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pdp_Vis"${o.hidden?'':' checked'}> Show series</label>`+
          `<div class="pdp-fld"><label>Legend Label</label><input class="num" style="width:100%" id="pdp_Nm" value="${esc(o.label||d.label||'')}"></div>`+
          (d._ci!==undefined?`<div class="pdp-fld"><label>Y Layer</label>${sel('Ax',[['L','Left Y (Layer 1)'],['R','Right Y2 (Layer 2)']], workAx[curIdx])}</div>`:'')+`</div></div>`+
          `<div class="pdp-box"><h4>Line &amp; Connection</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Base Color</label><input type="color" id="pdp_Col" value="${toHex(o.color)}" style="width:100%;height:26px;padding:0"></div>`+
          `<div class="pdp-fld"><label>Line Style</label>${sel('D',[['solid','Solid'],['dash','Dash'],['dot','Dot'],['dashdot','Dash-dot'],['none','None (Scatter only)']], o.dash||(d.showLine===false?'none':'solid'))}</div>`+
          `<div class="pdp-fld"><label>Width (px)</label><input class="num" type="number" min="0" max="15" step="0.5" style="width:100%" id="pdp_W" value="${o.width!==undefined?o.width:(d.borderWidth!==undefined?d.borderWidth:2)}"></div></div>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Connect</label>${sel('Con',[['','Auto'],['linear','Linear'],['smooth','Smooth Spline'],['step','Stepped']], o.connect||'')}</div>`+
          `<div class="pdp-fld"><label>Spline Tension (0..0.5)</label><input class="num" type="number" min="0" max="0.5" step="0.05" style="width:100%" id="pdp_Ten" value="${o.tension!==undefined?o.tension:0.35}"></div>`+
          `<div class="pdp-fld"><label>Line Opacity (0..1)</label><input class="num" type="number" min="0.05" max="1" step="0.05" style="width:100%" id="pdp_LAlp" value="${o.lineAlpha!==undefined?o.lineAlpha:1}"></div></div>`+
          `<label><input type="checkbox" id="pdp_Gap"${o.spanGaps?' checked':''}> Connect across blank / masked data gaps (spanGaps)</label></div>`+
          `<div class="pdp-box"><h4>Area Shading &amp; Fill-to-Next</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Fill Mode</label>${sel('FM',[['none','None'],['origin','Fill to Axis Baseline (0)'],['next','Fill Between Previous Curve']], fm)}</div>`+
          `<div class="pdp-fld"><label>Fill Opacity (0..1)</label><input class="num" type="number" min="0.05" max="1" step="0.05" style="width:100%" id="pdp_FAlp" value="${o.fillAlpha!==undefined?o.fillAlpha:0.25}"></div></div></div>`;
      } else if(curTab === 'sym'){
        h = `<div class="pdp-box"><h4>PlotStudio Marker Shape, Fill &amp; Skip Points</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Shape</label>${sel('Mk',[['','Auto'],['circle','Circle ●'],['rect','Square ■'],['triangle','Triangle Up ▲'],['triangleDown','Triangle Down ▼'],['rectRot','Diamond ◆'],['cross','Plus +'],['crossRot','Cross ×'],['star','Star ★'],['line','Dash —'],['none','None']], o.marker||'')}</div>`+
          `<div class="pdp-fld"><label>Size (px)</label><input class="num" type="number" min="0" max="24" step="0.5" style="width:100%" id="pdp_R" value="${o.radius!==undefined?o.radius:4}"></div>`+
          `<div class="pdp-fld"><label>Fill Mode</label>${sel('Sf',[['solid','Solid'],['open','Open / Hollow'],['tint','Tint (35%)']], o.symbolFill||'solid')}</div>`+
          `<div class="pdp-fld"><label>Edge Width</label><input class="num" type="number" min="0.5" max="6" step="0.5" style="width:100%" id="pdp_Ew" placeholder="auto" value="${o.edgeWidth!==undefined?o.edgeWidth:''}"></div></div>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Skip Points (Every N-th)</label><input class="num" type="number" min="1" max="500" style="width:100%" id="pdp_Sk" value="${o.pointSkip||1}"></div>`+
          `<div class="pdp-fld"><label>Variable Size Col</label>${sel('Szc', colsOpts, o.sizeCol||'')}</div>`+
          `<div class="pdp-fld"><label>Min → Max px</label><div style="display:flex;gap:4px"><input class="num" style="width:50%" id="pdp_Sz0" value="${o.sizeMin||3}"><input class="num" style="width:50%" id="pdp_Sz1" value="${o.sizeMax||12}"></div></div></div></div>`+
          `<div class="pdp-box"><h4>Colormap Points by Data / Y Value</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Color Mapping</label>${sel('Cm',[['none','None (Single Color)'],['y','Map to Y Value'],['index','Map to Row Index'],['col','Map to Column…']], o.colorMap||'none')}</div>`+
          `<div class="pdp-fld"><label>Palette</label>${sel('Cms',[['viridis','Viridis'],['plasma','Plasma'],['coolwarm','Coolwarm'],['jet','Jet'],['gray','Grayscale']], o.cmScheme||'viridis')}</div>`+
          `<div class="pdp-fld"><label>Source Column</label>${sel('Cmc', colsOpts, o.cmCol||'')}</div></div>`+
          `<label><input type="checkbox" id="pdp_Cmb"${o.showColorbar!==false?' checked':''}> Draw colorbar scale on right edge</label></div>`;
      } else if(curTab === 'bar'){
        h = `<div class="pdp-box"><h4>Bar / Column Hatching &amp; Width</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Hatch Pattern</label>${sel('Pat',[['solid','Solid Fill'],['diag','Diagonal /'],['rdiag','Reverse Diagonal \\'],['cross','Crosshatch X'],['horiz','Horizontal —'],['vert','Vertical |'],['dots','Polka Dots •']], o.barPattern||'solid')}</div>`+
          `<div class="pdp-fld"><label>Bar Width (0.1..1.0)</label><input class="num" type="number" min="0.1" max="1" step="0.05" style="width:100%" id="pdp_Bw" value="${o.barPct!==undefined?o.barPct:0.8}"></div>`+
          `<div class="pdp-fld"><label>Border Width</label><input class="num" type="number" min="0" max="6" step="0.5" style="width:100%" id="pdp_Bbw" value="${o.barBorderW!==undefined?o.barBorderW:1}"></div></div></div>`+
          `<div class="pdp-box"><h4>Data Point / Bar Value Labels</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Label Content</label>${sel('Dl',[['none','None (Off)'],['y','Y Value'],['xy','(X, Y) Coordinate']], o.dataLabels||'none')}</div>`+
          `<div class="pdp-fld"><label>Decimal Places</label><input class="num" type="number" min="0" max="6" style="width:100%" id="pdp_Ldc" value="${o.labelDec!==undefined?o.labelDec:2}"></div></div></div>`;
      } else if(curTab === 'drp'){
        h = `<div class="pdp-box"><h4>PlotStudio Drop Lines to Axes</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Drop Line Direction</label>${sel('Drp',[['none','None'],['v','Vertical ↓ to X / 0'],['h','Horizontal ← to Y / 0'],['vh','Both (Crosshair)']], o.dropLine||'none')}</div>`+
          `<div class="pdp-fld"><label>Line Style</label>${sel('DrD',[['dash','Dash'],['dot','Dot'],['solid','Solid']], o.dropDash||'dash')}</div>`+
          `<div class="pdp-fld"><label>Width (px)</label><input class="num" type="number" min="0.5" max="6" step="0.5" style="width:100%" id="pdp_DrW" value="${o.dropWidth||1.1}"></div></div></div>`;
      } else if(curTab === 'lg'){
        h = `<div class="pdp-box"><h4>Curve Stacking / Waterfall Y-Offset</h4>`+
          `<div class="pdp-row"><div class="pdp-fld"><label>Stack Y Offset Mode</label>${sel('StkM',[['none','None (Overlaid)'],['auto','Auto Offset (Spectra Stack)'],['fixed','Fixed ΔY per Curve']], workGrp.stackYMode||'none')}</div>`+
          `<div class="pdp-fld"><label>Fixed ΔY Step</label><input class="num" style="width:100%" id="pdp_StkV" value="${workGrp.stackYVal===undefined?'':workGrp.stackYVal}" placeholder="e.g. 10"></div></div>`+
          `<div class="small" style="opacity:.78">Shifts series N vertically by N×ΔY so overlapping NMR/IR/XRD traces separate cleanly.</div></div>`+
          `<div class="pdp-box"><h4>Multi-Column Legend Pro</h4>`+
          `<button type="button" class="btn primary" id="pdpOpenLegendPro">🏷 Open Legend Pro Editor…</button></div>`;
      }

      $('pdpBody').innerHTML = h;
      document.querySelectorAll('.pdp-sbtn').forEach(b=>b.onclick=()=>{ readPane(); curIdx=+b.dataset.si; renderBody(); });
      document.querySelectorAll('.pdp-tab').forEach(b=>b.onclick=()=>{ readPane(); curTab=b.dataset.tab; renderBody(); });

      if($('pdpCopyAll')) $('pdpCopyAll').onclick=()=>{
        readPane();
        const s = workDet[curIdx];
        dss.forEach((_, i)=>{
          if(i === curIdx) return;
          workDet[i] = Object.assign({}, workDet[i], {
            width:s.width, dash:s.dash, connect:s.connect, tension:s.tension, marker:s.marker, radius:s.radius,
            symbolFill:s.symbolFill, edgeWidth:s.edgeWidth, pointSkip:s.pointSkip, dropLine:s.dropLine,
            barPattern:s.barPattern, barPct:s.barPct, dataLabels:s.dataLabels, fillAlpha:s.fillAlpha
          });
        });
        renderBody(); setStatus('Copied styling from Series '+(curIdx+1)+' to all series.');
      };
      if($('pdpGrpOrigin')) $('pdpGrpOrigin').onclick=()=>{
        readPane();
        dss.forEach((_, i)=>{
          workDet[i].color = ORIGIN_CYCLE_COLS[i % ORIGIN_CYCLE_COLS.length];
          workDet[i].marker = ORIGIN_CYCLE_SYMS[i % ORIGIN_CYCLE_SYMS.length];
          workDet[i].symbolFill = (i % 2 === 1) ? 'open' : 'solid';
          if(!workDet[i].radius) workDet[i].radius = 4.5;
        });
        renderBody(); setStatus('Applied Publication color + open/solid symbol cycle across all series.');
      };
      if($('pdpGrpBW')) $('pdpGrpBW').onclick=()=>{
        readPane();
        dss.forEach((_, i)=>{
          workDet[i].color = '#000000';
          workDet[i].dash = ORIGIN_CYCLE_DASH[i % ORIGIN_CYCLE_DASH.length];
          workDet[i].marker = ORIGIN_CYCLE_SYMS[i % ORIGIN_CYCLE_SYMS.length];
          workDet[i].symbolFill = (i % 2 === 1) ? 'open' : 'solid';
        });
        renderBody(); setStatus('Applied B&W Print Cycle (distinct dashes + open/closed symbols).');
      };
      if($('pdpOpenLegendPro')) $('pdpOpenLegendPro').onclick=()=>{
        commit(true);
        $('promptModal').classList.remove('show');
        window.PS_LEGEND_PRO.open();
      };
    };

    const modalHtml = `<div class="pdp-shell">`+
      `<div class="pdp-wrap"><div class="pdp-rail" id="pdpRail"></div>`+
      `<div class="pdp-main"><div class="pdp-tabs" id="pdpTabs"></div><div class="pdp-body" id="pdpBody"></div></div></div>`+
      `<div class="pdp-foot"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">`+
      `<button type="button" class="btn" id="pdpRstAll">Reset Series Styling</button>`+
      `<button type="button" class="btn" id="pdpLiveBtn">▶ Apply Preview</button></div>`+
      `<span class="small" style="opacity:.75">Includes Colormaps, Hatch Fills, Waterfall ΔY Stack &amp; Skip Points</span></div></div>`;

    showPrompt(`Plot Details Pro (Publication Symbol/Fill/Pattern) — ${dss.length} series`, modalHtml, ()=>commit(false));
    setTimeout(()=>{
      renderBody();
      if($('pdpLiveBtn')) $('pdpLiveBtn').onclick = ()=>commit(true);
      if($('pdpRstAll')) $('pdpRstAll').onclick = ()=>{
        if(typeof snapshotState === 'function') snapshotState();
        dss.forEach(d=>{ const key=d._psKey!==undefined?d._psKey:d.label; if(key) delete window._psDetails[key]; });
        window._psPlotGroup = { stackYMode:'none', stackYVal:'' };
        $('promptModal').classList.remove('show');
        if(typeof plotGraph === 'function') plotGraph();
        setStatus('Reset Plot Details Pro styling.');
      };
    }, 20);
  }

  /* Hook into Unified Plot Details button, H.layers, and Graph Format Legend */
  if(window.__psIcons) window.__psIcons.layers = openPlotDetailsProDialog;
  if($('psPlotDetailsQuickBtn')) $('psPlotDetailsQuickBtn').onclick = ()=>openPlotDetailsProDialog(0);
  if($('legendCustBtn')) $('legendCustBtn').onclick = ()=>{ if(window.PS_LEGEND_PRO&&PS_LEGEND_PRO.open) PS_LEGEND_PRO.open(); };
  if($('mGrPlotDet')) $('mGrPlotDet').onclick = ()=>{ if(window.PS_MENU_OPT) window.PS_MENU_OPT.closeEverything(); openPlotDetailsProDialog(0); };
  const pdpMc = $('mainChart');
  if(pdpMc && !pdpMc._psPlotDetDblHooked){
    pdpMc._psPlotDetDblHooked = true;
    pdpMc.addEventListener('dblclick', (e)=>{
      const c = window.chart;
      if(!c || !c.chartArea || window._psTool === 'polyline' || typeof c.getElementsAtEventForMode !== 'function') return;
      const r = pdpMc.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const a = c.chartArea;
      if(px < a.left || px > a.right || py < a.top || py > a.bottom) return;
      if(c._psLegendBoxRect){
        const b = c._psLegendBoxRect;
        if(px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return;
      }
      if(c._psStatBox){
        const sb = c._psStatBox;
        if(px >= sb.x && px <= sb.x + sb.w && py >= sb.y && py <= sb.y + sb.h) return;
      }
      let hitIdx = -1;
      const hits = c.getElementsAtEventForMode(e, 'nearest', { intersect: true }, true);
      if(hits && hits.length) hitIdx = hits[0].datasetIndex;
      if(hitIdx < 0 && c.data && Array.isArray(c.data.datasets)){
        let bestD = 9;
        for(let di = 0; di < c.data.datasets.length; di++){
          if(typeof c.isDatasetVisible === 'function' && !c.isDatasetVisible(di)) continue;
          const ds = c.data.datasets[di];
          if(!ds || ds.showLine === false && ds.type !== 'line' && c.config.type !== 'line') continue;
          const meta = c.getDatasetMeta(di);
          const pts = (meta && meta.data) || [];
          for(let k = 0; k < pts.length; k++){
            const pt = pts[k];
            if(!pt || !isFinite(pt.x) || !isFinite(pt.y)) continue;
            const dp = Math.hypot(px - pt.x, py - pt.y);
            if(dp < bestD){ bestD = dp; hitIdx = di; }
            if(k > 0){
              const q = pts[k - 1];
              if(q && isFinite(q.x) && isFinite(q.y)){
                const dx = pt.x - q.x, dy = pt.y - q.y, L2 = dx*dx + dy*dy;
                if(L2 > 0){
                  const t = Math.max(0, Math.min(1, ((px - q.x)*dx + (py - q.y)*dy) / L2));
                  const dseg = Math.hypot(px - (q.x + t*dx), py - (q.y + t*dy));
                  if(dseg < bestD){ bestD = dseg; hitIdx = di; }
                }
              }
            }
          }
        }
      }
      if(hitIdx >= 0 && c.data && c.data.datasets && c.data.datasets[hitIdx]){
        e.preventDefault();
        e.stopPropagation();
        openPlotDetailsProDialog(hitIdx);
      }
    });
  }

  /* Wire Legend Pro into Graph Format menu cleanly */
  if(window._psFormatList){
    const lgItem = window._psFormatList.find(x=>x.label==='Legend…');
    if(lgItem) lgItem.fn = ()=>window.PS_LEGEND_PRO.open();
  }
  if(window._psFormat){
    window._psFormat.add('Plot Details Pro (Symbols, Hatch, Colormap)…', ()=>openPlotDetailsProDialog(0));
  }

  window.PS_PLOT_PRO = {
    open: openPlotDetailsProDialog,
    sampleColormap,
    makeHatchPattern,
    resolveWaterfallStep,
    resolveColormappedPoints,
    legendPro: window.PS_LEGEND_PRO
  };

  if(window.PSX && PSX.bump){
    PSX.bump('v150', 260, 'PlotStudio Round 2 Step 3/10: Plot Details Pro & Legend Pro — Colormaps (Viridis/Plasma/Coolwarm/Jet/Gray) + Colorbar, Variable Size-by-Column, Skip Every N-th Marker, Bar Hatch Patterns, Fill-to-Next Curve, Waterfall Curve Stack Offset (ΔY), Publication Symbol/B&W Group Cycles, Data Value Labels, and Multi-Column Line+Symbol Legend Swatches.');
  }
})();
